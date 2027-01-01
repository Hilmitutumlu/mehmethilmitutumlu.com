/* Metraj Aracı – sayfa davranışı */
(function () {
  'use strict';
  const C = window.MetrajCore;
  // sürüm eki: tarayıcı eski dosyayı önbellekten vermesin
  const VER = (() => { try { return new URL(document.currentScript.src).search; } catch (_) { return ''; } })();
  const $ = s => document.querySelector(s);
  const fmt = (v, d = 2) => C.fmt(v, d);
  const escA = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const parseNum = s => { const v = parseFloat(String(s ?? '').trim().replace(/\s/g, '').replace(',', '.')); return Number.isFinite(v) ? v : NaN; };
  const COLORS = ['#1f6feb', '#1a7f37', '#bf3989', '#9a6700', '#8250df', '#cf222e', '#0a7ea4', '#d4570b', '#57606a', '#116329', '#953800', '#6639ba'];
  // yabancı çizimde katman adının başına konan Türkçe karşılık ("DUVAR·WAND") ekranda ve Excel'de gösterilmez
  const KATON = window.MetrajSozluk ? new RegExp('(^|[^A-ZÇĞİÖŞÜ])(?:' + window.MetrajSozluk.KATMAN.map(k => k[0]).join('|') + ')·', 'g') : null;
  const kAd = s => KATON && S && !yurtici(S.ulke) && typeof s === 'string' ? s.replace(KATON, '$1') : s, yurtici = k => !k || k === 'tr';
  const escH = s => escA(kAd(String(s ?? '')));
  // oda sayısı: şaft, asansör, hava boşluğu ve eni 85 cm'den dar yer oda değildir
  const tabanA = r => r.altVar ? 0 : r.area || 0; // iki kat yüksek salonun döşemesi altta bir kez sayılır
  const boslukMi = r => !!(r.bosluk || r.boslukTur) || /^(saft|havabosluk|asansor)$/.test((r.tahmin || {}).tur || ''), odaMi = r => !r.dar && !boslukMi(r);
  const odaSayim = L => { const b = L.filter(boslukMi).length, d = L.filter(r => r.dar).length; return `${L.filter(odaMi).length} oda${b ? ` · ${b} şaft ve boşluk` : ''}${d ? ` · ${d} dar yer` : ''}`; };
  const odaSayisi = pl => { const K = new Set(pl.rooms); return S.model.rooms.filter(r => K.has(r.key) && odaMi(r)).length; };
  const LS = 'metraj.';

  const DZM = window.MetrajDuzelt, DZ = { ek: null, gecmis: [] }; // 3 boyutluda elle ekleme ve çıkarma
  const S = {
    fileName: '', fileKey: '', doc: null, prep: null, model: null, res: null,
    roles: {}, unit: 'cm', mode: 'auto', H: NaN, doorH: 2.1, winH: 1.5, t: 0.15, yanak: 0.10, yanakDuvar: true, sade: true,
    roomOv: {}, itemMove: {}, planOv: {}, tesOv: {}, sel: null, view: null, colorOf: {}, manual: [], duzelt: DZM.bos()
  };

  const TUR = { on: false, i: 0, el: null };
  // ---------------- dosya ----------------
  const drop = $('#drop'), fileIn = $('#dosya'), msgEl = $('#dosyaMsg');
  function msg(t, cls) { msgEl.textContent = t || ''; msgEl.className = 'msg' + (cls ? ' ' + cls : ''); }

  fileIn.addEventListener('change', () => { const fs = [...fileIn.files]; fileIn.value = ''; if (fs.length) kuyrugaEkle(fs); });
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  // yönetim listesinden açılan kayıtlı proje (giris.js)
  document.addEventListener('metraj:ac', e => { kuyrugaEkle(e.detail.dosyalar); if (S.ulkeSecili) $('#girisKart').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  let ulkeBekleyen = null; // ülke seçilmeden açılmak istenen dosya, ülke seçilince açılır
  drop.addEventListener('drop', e => { const fs = [...e.dataTransfer.files]; if (fs.length) kuyrugaEkle(fs); });
  // ---------------- birden çok dosya: önce hepsinin türüne bakılır, sonra birbirine yarayan sırayla okunur (statik önce, mimari sonda) ----------------
  // Hangi dosyanın hangisiyle aynı bina olduğuna ad ya da sıra değil, kolonların üst üste gelmesi karar verir. Mimari önce okunmuşsa ve sonradan gelen statik
  // ona oturuyorsa mimari kirişlerle yeniden hesaplanır; böylece yükleme sırası sonucu değiştirmez.
  const TOPLU = { kuyruk: [], calisiyor: false, dur: false, liste: [], okuma: 0, kullan: new Map(), elle: new Map() };
  const KIMLIK = f => f.name + '|' + f.size, UZANTI = ad => (String(ad).split('.').pop() || '').toLowerCase();
  const TURLER = [['', 'Kendiliğinden'], ['mimari', 'Mimari'], ['statik', 'Statik'], ['mekanik', 'Mekanik tesisat'], ['elektrik', 'Elektrik'], ['vaziyet', 'Vaziyet, peyzaj']];
  const TANI_DXF = 250 * 1048576, TANI_DWG = 25 * 1048576; // bundan büyük çizimde tür ayrıca aranmaz, adına bakılır ve bir kez okunur
  /** alan: her dosyanın konduğu giriş alanı (alanlar.js); boşsa türü yalnız çizimden anlaşılır. */
  function kuyrugaEkle(files, alan) {
    if (!S.ulkeSecili) { ulkeBekleyen = [[...files], alan]; ulkeSor(); return; }
    const parti = TOPLU.parti = (TOPLU.parti || 0) + 1; // birlikte yüklenenler: plan üstündeki sekmeler yalnız bunları gösterir
    for (const f of files) { const id = KIMLIK(f); let k = TOPLU.liste.find(x => x.id === id); if (!k) TOPLU.liste.push(k = { id, no: TOPLU.liste.length }); Object.assign(k, { file: f, ad: f.name, parti, durum: 'sırada', on: null, denendi: null, uyusmaz: '' }); if (alan) { k.alan = alan.get(f) || ''; k.alanDenendi = false; } if (!TOPLU.kuyruk.includes(k)) TOPLU.kuyruk.push(k); }
    topluCiz(); kuyrukIsle();
  }
  document.addEventListener('metraj:yukle', e => { const L = e.detail.dosyalar; kuyrugaEkle(L.map(x => x.file), new Map(L.map(x => [x.file, x.alan]))); });
  /** Dosyanın konduğu alan ile çizimden anlaşılan tür: çizimden emin olunamazsa alan geçerlidir; açıkça başka tür görünüyorsa çizim geçerli kalır ve kullanıcıya sorulur. */
  function alanUygula(k, t) {
    k.uyusmaz = ''; if (!k.alan || k.alan === 'karisik' || TOPLU.elle.has(k.id)) return false; if (t.tur === k.alan) return false;
    if (t.tur === 'bilinmiyor' || t.guven < 0.35) { TOPLU.elle.set(k.id, k.alan); return true; } k.uyusmaz = t.tur; return false;
  }
  document.addEventListener('metraj:alan-turu', e => { const k = TOPLU.liste.find(x => x.id === e.detail.id); if (!k || TOPLU.calisiyor) return; if (e.detail.alan) { k.uyusmaz = ''; turDegis(k.id, k.alan); } else { k.alan = k.tur; k.uyusmaz = ''; topluCiz(); } });
  /** Bekleyen dosyaların türüne bakar; oda ve metraj hesabı yapılmaz. */
  async function turlereBak() {
    const L = TOPLU.kuyruk.filter(k => !k.on); let i = 0;
    for (const k of L) {
      const ext = UZANTI(k.ad), f = k.file; i++;
      const addan = () => Object.assign(C.projeTuru(k.ad, null), { addan: true });
      if (!['dxf', 'dwg', 'qr'].includes(ext) || f.size > (ext === 'dwg' ? TANI_DWG : TANI_DXF)) { k.on = addan(); alanUygula(k, k.on); continue; }
      k.durum = 'türüne bakılıyor'; topluCiz(); BZ.size = f.size; BZ.on = `${k.ad} türüne bakılıyor (${i}/${L.length})`; busy(true, { stage: 'read', pct: 0 });
      try { k.on = await ENG.tani({ file: f, name: k.ad, ext, size: f.size, ulke: S.ulkeSecili }, p => busy(true, p)); }
      catch (e) { if (e && e.code === 'CANCEL') TOPLU.dur = true; else k.on = addan(); } // okuma hatası, sırası gelip açılınca kullanıcıya söylenir
      if (k.on) alanUygula(k, k.on);
      BZ.on = ''; busy(false); if (TOPLU.dur) return;
      k.durum = 'sırada'; topluCiz();
    }
  }
  const siraNo = k => { if (UZANTI(k.ad) === 'json') return 9; const v = C.OKUMA_SIRASI[TOPLU.elle.get(k.id) || (k.durum === 'tamam' && k.tur) || (k.on && k.on.tur) || k.tur || 'bilinmiyor']; return v === undefined ? 2 : v; };
  async function kuyrukIsle() {
    if (TOPLU.calisiyor) return; TOPLU.calisiyor = true; TOPLU.dur = false;
    try {
      while (!TOPLU.dur) {
        if (TOPLU.kuyruk.length > 1) await turlereBak(); if (TOPLU.dur) break;
        TOPLU.kuyruk.sort((a, b) => siraNo(a) - siraNo(b) || a.no - b.no);
        const k = TOPLU.kuyruk.shift() || tazelenecek(true); if (!k) break;
        await birOku(k);
      }
    } finally {
      for (const k of TOPLU.kuyruk.splice(0)) k.durum = 'iptal edildi';
      TOPLU.calisiyor = false; topluCiz();
    }
  }
  /** Tek dosyayı açar ve listedeki satırını doldurur. */
  async function birOku(k) {
    // işçi yeniden başladıysa bellekteki statikler gitmiştir: mimariden önce onlar yeniden okunur
    if (k.mode !== 'kalip') for (const q of TOPLU.liste) if (q !== k && q.mode === 'kalip' && q.durum === 'tamam' && q.nesil !== ENG.nesil() && !TOPLU.dur) await birOku(q);
    if (TOPLU.dur) { k.durum = 'iptal edildi'; return; }
    k.durum = 'okunuyor'; topluCiz();
    if (UZANTI(k.ad) === 'json') { await calismaAc(k.file); k.durum = 'tamam'; k.is = true; return; }
    const t0 = performance.now(), eski = S.model, eskiK = S.kimlik; S.model = null;
    await handleFile(k.file);
    if (!S.model || S.kimlik !== k.id) { if (!S.model && S.kimlik === eskiK) S.model = eski; k.durum = TOPLU.dur ? 'iptal edildi' : 'okunamadı'; k.mode = ''; topluCiz(); return; }
    k.durum = 'tamam'; k.sure = performance.now() - t0; k.okuma = ++TOPLU.okuma; k.nesil = ENG.nesil(); satirDoldur(k);
    if (!k.alanDenendi) { k.alanDenendi = true; if (alanUygula(k, k.belirsiz ? { tur: 'bilinmiyor' } : { tur: k.tur, guven: 1 })) { await birOku(k); return; } }
    topluCiz();
  }
  /** Açık dosyanın satırı: ne sayıldığı, ne bulunduğu ve öbür dosyalarla ilişkisi. */
  function satirDoldur(k) {
    const t = S.tur || {}, m = S.model, K = m.kirisler;
    Object.assign(k, { tur: t.tur || 'bilinmiyor', turAd: t.ad || '', belirsiz: !t.elle && (t.tur === 'bilinmiyor' || (t.guven < 0.35 && !['kalip', 'tesisat'].includes(m.mode) && m.rooms.length < 5)), blok: t.blok, grup: t.grup || 'Diğer', oda: m.rooms.length, kat: m.plans.length, kalip: (m.kalip && m.kalip.plans || []).length, kiris: (m.kalip && m.kalip.plans || []).reduce((n, p) => n + (p.els || []).filter(e => e.k === 'beam' && !e.foot).length, 0), mode: m.mode, kalem: m.tesisat ? m.tesisat.satir.length : 0, iliski: m.iliski || [], kaynak: K ? K.kaynak : '', kirisKat: K ? K.kat.length : 0 });
  }
  const cift = (m, s) => m.id + '\n' + s.id, mimariMi = k => k.durum === 'tamam' && k.mode && !['kalip', 'tesisat'].includes(k.mode) && k.oda >= 3 && k.tur !== 'vaziyet', statikMi = k => k.durum === 'tamam' && k.mode === 'kalip';
  /** Mimari ile statiğin ilişkisi: hangisi sonra okunduysa onun gördüğü geçerlidir. */
  function bag(m, s) { const q = (m.okuma > s.okuma ? m : s), o = q === m ? s : m, i = (q.iliski || []).find(e => e.id === o.id); if (!i) return null; const sec = TOPLU.kullan.get(cift(m, s)); return { kat: i.kat, bloklar: i.bloklar, sec, kullan: i.kat > 0 && (sec === undefined ? !i.bloklar : sec) }; }
  /** Bu mimarinin duvarlarında kullanılması gereken statikler. */
  const beklenen = m => TOPLU.liste.filter(s => s !== m && statikMi(s) && s.kiris > 0).filter(s => { const b = bag(m, s); return b && b.kullan; });
  /** Hesap motoruna: açılan dosya hangi dosyayla birleştirilsin ya da birleştirilmesin (yalnız kullanıcının seçtikleri). */
  const kullanimi = id => { const o = {}; for (const [k, v] of TOPLU.kullan) { const [m, s] = k.split('\n'); if (m === id) o[s] = v; else if (s === id) o[m] = v; } return o; };
  /** Hesabı bekleneni tutmayan mimari (statiği sonradan geldi, türü değişti ya da kullanımı açılıp kapandı). kendi: uzun süren dosya kendiliğinden açılmaz, düğmesi çıkar. */
  function tazelenecek(kendi) {
    for (const m of TOPLU.liste) { if (!mimariMi(m) || m.kaynak === 'dosya' || m.kaynak === 'ust') { m.bekleyen = false; continue; }
      const ist = beklenen(m).map(s => s.id).sort().join('\n'), var1 = (m.iliski || []).filter(q => q.kullan && q.kirisli).map(q => q.id).sort().join('\n'); m.bekleyen = ist !== var1 && m.denendi !== ist; if (!m.bekleyen) continue;
      if (kendi && m.sure > 120000) continue; if (kendi) { m.denendi = ist; m.bekleyen = false; return m; } }
    return null;
  }
  function turDegis(id, v) {
    if (v) TOPLU.elle.set(id, v); else TOPLU.elle.delete(id); const k = TOPLU.liste.find(x => x.id === id);
    if (S.kimlik === id) { S.turElle = v; save(); }
    if (k) { k.denendi = null; if (!TOPLU.kuyruk.includes(k)) TOPLU.kuyruk.push(k); k.durum = 'sırada'; TOPLU.liste.forEach(q => { q.denendi = null; }); topluCiz(); kuyrukIsle(); } else if (S.kimlik === id) rebuild();
  }
  const turSecenek = v => TURLER.map(([k, a]) => `<option value="${k}"${k === v ? ' selected' : ''}>${a}</option>`).join('');
  /** Dosyanın öbür dosyalara neye yaradığı: ekranda satırının altında. */
  function yaradi(k) {
    if (k.durum !== 'tamam' || k.is) return []; const son = [], dg = (m, s, v, ad) => ` <button type="button" class="linklike" data-kullan="${m.no},${s.no},${v}">${ad}</button>`;
    if (k.belirsiz) son.push(['Türünden emin olunamadı; doğrusunu yandaki listeden seçin.', '', 'uyari']);
    if (mimariMi(k)) {
      const S1 = TOPLU.liste.filter(s => s !== k && statikMi(s)), used = (k.iliski || []).filter(q => q.kiris > 0);
      if (k.kaynak === 'dosya' || k.kaynak === 'ust') son.push([`Duvarları bu dosyanın kendi kalıp planındaki kirişlere göre sayıldı (${k.kirisKat} kat).`, '']);
      for (const s of S1) { const b = bag(k, s), u = used.find(q => q.id === s.id); if (!b || !b.kat || k.kaynak === 'dosya' || k.kaynak === 'ust') continue;
        if (u) son.push([`Duvarları ${s.ad} dosyasındaki kirişlere göre sayıldı (${u.kiris} kat).`, dg(k, s, 0, 'Kullanma')]);
        else if (b.sec === false) son.push([`${s.ad} dosyasındaki kirişler sizin isteğinizle kullanılmadı.`, dg(k, s, 1, 'Kullan')]);
        else if (b.bloklar && !b.kullan) son.push([`${s.ad} bu binanın kolonlarına oturuyor ama blok harfi farklı (${b.bloklar.join(' ve ')}); kendiliğinden birleştirilmedi.`, dg(k, s, 1, 'Yine de kullan'), 'uyari']);
        else if (k.bekleyen) son.push([`${s.ad} sonradan okundu, duvarlar henüz onun kirişlerine göre değil.`, ` <button type="button" class="btn small" data-tazele="${k.no}">Kirişlerle yeniden hesapla</button>`, 'uyari']); }
      if (S1.length && !used.length && k.kaynak !== 'dosya' && k.kaynak !== 'ust' && !S1.some(s => { const b = bag(k, s); return b && b.kat; })) son.push(['Yüklenen statiklerin hiçbiri bu binanın kolonlarına oturmadı; duvarlar döşeme altına kadar sayıldı.', '']);
    } else if (statikMi(k)) {
      const M = TOPLU.liste.filter(m => m !== k && mimariMi(m)); let n = 0;
      for (const m of M) { const b = bag(m, k), u = (m.iliski || []).find(q => q.id === k.id && q.kiris > 0); if (!b || !b.kat) continue; n++; if (u) son.push([`Kirişleri ${m.ad} duvarlarında kullanıldı (${u.kiris} kat).`, '']); else if (!k.kiris) son.push([`Kolonları ${m.ad} ile oturuyor ama bu dosyada kiriş ölçüsü yazmıyor.`, '']); else if (b.kullan && !m.bekleyen && m.kaynak !== 'dosya' && m.kaynak !== 'ust') son.push([`Kolonları ${m.ad} ile oturuyor ama kirişlerinin yeri bulunamadı.`, '']); }
      if (M.length && !n) son.push(['Kolonları yüklenen mimarilerin hiçbirine oturmadı; tek başına sayıldı.', 'uyari']);
    } else if (['mekanik', 'elektrik', 'vaziyet'].includes(k.tur)) son.push(['Tek başına sayıldı, öbür dosyaların metrajını değiştirmez.', '']);
    return son;
  }
  function topluCiz() {
    tazelenecek(false); turSecCiz();
    duyur('liste', { calisiyor: TOPLU.calisiyor, dosyalar: TOPLU.liste.filter(k => !k.is).map(k => ({ id: k.id, ad: k.ad, alan: k.alan || '', durum: k.durum, tur: k.durum === 'tamam' ? k.tur : '', turAd: k.durum === 'tamam' ? k.turAd : '', uyusmaz: k.uyusmaz || '', ozet: k.durum !== 'tamam' ? '' : k.mode === 'kalip' || (!k.oda && k.kalip) ? k.kalip + ' kalıp ve temel planı' : k.mode === 'tesisat' ? k.kalem + ' kalem' : k.oda ? k.oda + ' oda, ' + k.kat + ' kat planı' : '' })) });
    projeSekCiz(); const kart = $('#topluKart'); if (!kart) return; const L = TOPLU.liste;
    kart.classList.toggle('hidden', L.length < 2);
    if (L.length < 2) return;
    // aynı bina: adı ya da parseli aynı olanlar ve kolonları birbirine oturanlar tek başlık altında
    const kok = L.map((_, i) => i), bul = i => kok[i] === i ? i : (kok[i] = bul(kok[i])), ad = x => x.durum === 'tamam' && !x.is ? x.grup || 'Diğer' : 'Bekleyenler';
    L.forEach((a, i) => L.forEach((b, j) => { if (j <= i) return; const m = mimariMi(a) ? a : mimariMi(b) ? b : null, s = statikMi(a) ? a : statikMi(b) ? b : null, q = m && s && m !== s ? bag(m, s) : null; if (ad(a) === ad(b) || (q && q.kullan)) kok[bul(j)] = bul(i); }));
    const gruplar = new Map(); L.forEach((x, i) => { const g = bul(i); if (!gruplar.has(g)) gruplar.set(g, []); gruplar.get(g).push(x); });
    let h = '';
    for (const xs of gruplar.values()) {
      const b = xs.find(mimariMi) || xs[0]; h += `<div class="toplu-grup"><b${ad(b) === 'Bekleyenler' || ad(b) === 'Diğer' ? '' : ' data-cevirme'}>${escH(ad(b))}</b><ul>`;
      xs.slice().sort((p, q) => (q.durum === 'tamam') - (p.durum === 'tamam') || siraNo(q) - siraNo(p) || p.no - q.no).forEach(x => {
        const ayr = x.is ? 'kayıtlı çalışma' : x.durum === 'tamam' ? `${x.blok ? x.blok + ' Blok · ' : ''}${x.mode === 'kalip' ? x.kalip + ' kalıp ve temel planı' : x.mode === 'tesisat' ? x.kalem + ' kalem' : x.oda + ' oda, ' + x.kat + ' kat planı'}` : x.durum;
        const sec = UZANTI(x.ad) === 'json' ? '' : `<label class="turSec"><span>Türü</span> <select data-tur="${x.no}"${TOPLU.calisiyor ? ' disabled' : ''}>${turSecenek(TOPLU.elle.get(x.id) || '')}</select></label>`;
        h += `<li${S.kimlik === x.id && S.model ? ' class="acik"' : ''}><button type="button" class="linklike" data-toplu="${x.no}" data-cevirme>${escH(x.ad)}</button> <strong>${escH(x.durum === 'tamam' ? (x.turAd || '') : x.on && !x.on.addan ? x.on.ad : '')}</strong> <small>${escH(ayr)}</small> ${sec}${yaradi(x).map(([t, d, c]) => `<div class="iliski${c ? ' ' + c : ''}"><span>${escH(t)}</span>${d}</div>`).join('')}</li>`;
      });
      h += '</ul></div>';
    }
    const E = $('#topluListe'); E.innerHTML = h; const sat = v => L.find(x => x.no === +v);
    E.querySelectorAll('[data-toplu]').forEach(b => { b.disabled = TOPLU.calisiyor; b.onclick = () => { const x = sat(b.dataset.toplu); if (x) ac(x); }; });
    E.querySelectorAll('[data-tazele]').forEach(b => { b.disabled = TOPLU.calisiyor; b.onclick = () => { const x = sat(b.dataset.tazele); if (x) ac(x); }; });
    E.querySelectorAll('[data-tur]').forEach(e => e.onchange = () => { const x = sat(e.dataset.tur); if (x) turDegis(x.id, e.value); });
    E.querySelectorAll('[data-kullan]').forEach(b => { b.disabled = TOPLU.calisiyor; b.onclick = () => { const [m, s, v] = b.dataset.kullan.split(',').map(Number), M = sat(m), X = sat(s); if (!M || !X) return; TOPLU.kullan.set(cift(M, X), !!v); M.denendi = null; ac(M); }; });
  }
  const ac = k => { if (TOPLU.calisiyor) return; k.denendi = null; TOPLU.kuyruk.push(k); kuyrukIsle(); };
  /** Tek dosyada tür seçimi, tür notunun yanında; birden çok dosyada her satırın kendi seçimi vardır. */
  function turSecCiz() { const e = $('#turSecKutu'); if (!e) return; const var1 = !!S.model && TOPLU.liste.length < 2 && !!S.kimlik; e.classList.toggle('hidden', !var1); if (var1) { $('#turSec').innerHTML = turSecenek(S.turElle || ''); $('#turSec').disabled = TOPLU.calisiyor; } }
  { const e = $('#turSec'); if (e) e.addEventListener('change', () => turDegis(S.kimlik, e.value)); }
  /** Kayıtlı çalışma hangi çizimin ise önce o açılır. */
  async function calismaAc(file) { try { const d = JSON.parse(await file.text()), k = d && d.dosya && TOPLU.liste.find(x => x.ad === d.dosya && x.durum === 'tamam'); if (k) await birOku(k); } catch (_) { /* okunamayan dosyayı openWork söyler */ } await openWork(file); }
  document.querySelectorAll('[data-ornek]').forEach(b => b.addEventListener('click', async () => {
    const url = b.dataset.ornek;
    try {
      if (!S.ulkeSecili) { ulkeSor(); return; }
      msg('Örnek çizim açılıyor…'); duyur('ornek');
      const r = await fetch(url);
      if (!r.ok) throw new Error('indirilemedi');
      const buf = await r.arrayBuffer();
      await openBytes(url.split('/').pop(), new Uint8Array(buf), 'dxf', 0, 'tr'); // örnekler Türkiye çizimi
    } catch (e) {
      msg('Örnek dosya açılamadı. Sayfa dosyaya çift tıklanarak açıldıysa örnekler çalışmaz; siteden ya da yerel sunucudan açın.', 'err');
    }
  }));

  const MAX_DXF = 1024 * 1048576, MAX_DWG = 150 * 1048576, MAX_PDF = 200 * 1048576;
  const duyur = (ad, detail) => { try { document.dispatchEvent(new CustomEvent('metraj:' + ad, { detail })); } catch (_) { /* eski tarayıcı */ } };
  async function handleFile(file) {
    if (!S.ulkeSecili) { ulkeSor(); return; }
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (['pdf', 'dxf', 'dwg'].includes(ext)) duyur('dosya', { dosya: file }); // giris.js: projenin kaydı
    if (ext === 'pdf') {
      if (file.size > MAX_PDF) { msg(`PDF dosyası çok büyük (${mb(file.size)} MB, sınır 200 MB). Yalnız metrajı alınacak paftaları ayrı PDF olarak kaydedin.`, 'err'); return; }
      S.pdfFile = file;
      await openPdf(file, 0, '');
      return;
    }
    if (ext === 'json') { openWork(file); return; }
    if (!['dxf', 'dwg', 'qr'].includes(ext)) { msg('Yalnızca .dwg, .dxf ve .pdf dosyaları okunur.', 'err'); return; }
    S.pdfFile = null; S.pdfInfo = null;
    if (ext === 'dwg' && file.size > MAX_DWG) { msg(`DWG dosyası çok büyük (${mb(file.size)} MB). Tarayıcıdaki DWG okuyucu en çok 150 MB açabilir. Aynı çizimi AutoCAD'de Farklı Kaydet (SAVEAS) ile "AutoCAD 2013 DXF" olarak kaydedin: DXF dosyaları parça parça okunduğu için 1 GB'a kadar açılabilir.`, 'err'); return; }
    if (file.size > MAX_DXF) { msg(`Dosya çok büyük (${mb(file.size)} MB, sınır 1 GB). AutoCAD'de gereksiz katmanları ve xref'leri silip PURGE (TEMİZLE) yapın ya da yalnız gereken paftaları WBLOCK ile ayrı dosyaya alın.`, 'err'); return; }
    await openInput({ file, name: file.name, ext, size: file.size });
  }
  const mb = n => (n / 1048576).toLocaleString('tr-TR', { maximumFractionDigits: 1 });

  // ---------------- hesap motoru (arka plan işçisi) ----------------
  // Ağır işler (okuma, çözümleme, oda bulma) Web Worker'da yapılır; sayfa donmaz.
  // İşçi kurulamazsa (ör. sayfa dosyadan açıldıysa) aynı motor sayfada çalışır.
  const ENG = (() => {
    let w, seq = 0, nesil = 0; // nesil: işçi her yeniden başladığında artar, bellekteki eski modeller artık yoktur
    const pend = new Map();
    function worker() {
      if (w !== undefined) return w;
      w = null;
      if (location.protocol === 'file:' || typeof Worker === 'undefined') return w;
      try { w = new Worker('metraj-worker.js' + VER); } catch (_) { w = null; return w; }
      w.onmessage = e => {
        const m = e.data || {}, p = pend.get(m.id);
        if (!p) return;
        if (m.type === 'progress') { if (p.onp) p.onp(m.p); return; }
        pend.delete(m.id);
        if (m.type === 'done') p.res(m.r);
        else p.rej(Object.assign(new Error(m.message), { code: m.code, dwgImport: m.dwgImport }));
      };
      w.onerror = e => {
        if (e && e.preventDefault) e.preventDefault();
        const err = new Error('Hesap durdu: ' + ((e && e.message) || 'tarayıcının belleği yetmemiş olabilir') + '. Dosya çok büyükse AutoCAD\'de gereksiz katmanları silip PURGE (TEMİZLE) yapın ya da paftaları ayrı dosyalara bölün.');
        err.code = 'WORKER';
        pend.forEach(p => p.rej(err)); pend.clear();
        try { w.terminate(); } catch (_) { /* yok */ }
        w = undefined; nesil++;
      };
      return w;
    }
    function call(cmd, data, onp, transfer) {
      const wk = worker();
      if (!wk) return local(cmd, data, onp);
      const id = ++seq;
      return new Promise((res, rej) => {
        pend.set(id, { res, rej, onp });
        wk.postMessage(Object.assign({ id, cmd }, data), transfer || []);
      });
    }
    async function local(cmd, data, onp) {
      const E = window.MetrajEngine;
      const tick = () => new Promise(r => setTimeout(r, 0));
      const prog = p => { if (onp) onp(p); };
      if (cmd === 'open') {
        prog({ stage: 'read', pct: 0 }); await tick();
        return E.open(data.req, prog, async b => { prog({ stage: 'dwg' }); await tick(); return dwgToDxf(b); });
      }
      if (cmd === 'tani') { prog({ stage: 'read', pct: 0 }); await tick(); return E.tani(data.req, prog, async b => { prog({ stage: 'dwg' }); await tick(); return dwgToDxf(b); }); }
      if (cmd === 'build') { prog({ stage: 'build', step: 0, of: 8 }); await tick(); return E.build(data.opts, prog); }
      if (cmd === 'danis') { await tick(); return E.danis(data.o); }
      if (cmd === 'esya') { await tick(); return E.esya(data.o); }
      if (cmd === 'kopya') { await tick(); return E.kopya(data.req, prog, async b => dwgToDxf(b)); }
      throw new Error('Bilinmeyen komut');
    }
    function cancel() {
      if (w) { try { w.terminate(); } catch (_) { /* yok */ } nesil++; }
      w = undefined;
      const err = new Error('İptal edildi.'); err.code = 'CANCEL';
      pend.forEach(p => p.rej(err)); pend.clear();
    }
    return { nesil: () => nesil, tani: (req, onp) => call('tani', { req }, onp), open: (req, onp) => call('open', { req }, onp), build: (opts, onp) => call('build', { opts }, onp), danis: o => call('danis', { o }), esya: o => call('esya', { o }), kopya: req => call('kopya', { req }), cancel, usesWorker: () => !!worker() };
  })();

  // meşgul göstergesi
  const busyEl = $('#mesgul');
  const STAGE_TXT = { read: 'Dosya okunuyor', parse: 'Çizim çözümleniyor', prepare: 'Katmanlar hazırlanıyor', draw: 'Plan çizimi hazırlanıyor', dwglib: 'DWG okuyucu yükleniyor (ilk seferde yaklaşık 8 MB)', dwg: 'DWG çözülüyor', dwglib2: 'İkinci DWG okuyucu yükleniyor (ilk seferde yaklaşık 1,3 MB)', dwg2: 'DWG ikinci okuyucuyla çözülüyor', pdflib: 'PDF okuyucu yükleniyor (ilk seferde yaklaşık 2 MB)', pdf: 'PDF çizgileri ölçeğe göre çevriliyor', build: 'Odalar ve kalemler çıkarılıyor', tur: 'Projenin türü bulunuyor' };
  // kalan süre: aşama başladığından beri geçen süre ve yüzdeye göre; yüzde yoksa geçen süre
  const BZ = { stage: null, t0: 0, last: null, timer: null, size: 0, all0: 0, pc: null, on: '', gizli: 0, gz0: 0, tik: 0, kilit: null };
  // telefon başka uygulama öndeyken sayfayı yavaşlatır ya da durdurur: bu süre "geçti" sayılmaz, ayrı yazılır; hesap sürerken ekranın kapanması da istenmez
  const bzAtla = ms => { if (ms > 0 && BZ.all0) { BZ.all0 += ms; BZ.t0 += ms; BZ.gizli += ms; } };
  async function kilitAl() { try { if (!navigator.wakeLock || BZ.kilit || document.visibilityState !== 'visible') return; const k = await navigator.wakeLock.request('screen'); if (!BZ.all0) { k.release(); return; } BZ.kilit = k; k.addEventListener('release', () => { if (BZ.kilit === k) BZ.kilit = null; }); } catch (_) { /* pil tasarrufunda ya da eski tarayıcıda verilmez */ } }
  document.addEventListener('visibilitychange', () => { if (!BZ.all0) return; const z = performance.now(); if (document.visibilityState === 'hidden') BZ.gz0 = z; else { if (BZ.gz0) bzAtla(z - BZ.gz0); BZ.gz0 = 0; BZ.tik = z; kilitAl(); } });
  const sure = sn => sn < 60 ? `${Math.max(1, Math.round(sn))} sn` : `${Math.floor(sn / 60)} dk ${String(Math.round(sn % 60)).padStart(2, '0')} sn`;
  function busyText(p) {
    let t = STAGE_TXT[p.stage] || 'Hesaplanıyor', pct = null;
    if (p.pct !== undefined) pct = p.pct;
    if (p.stage === 'build' && p.of) pct = Math.round(p.step / p.of * 100);
    const now = performance.now(), el = (now - BZ.t0) / 1000, all = (now - BZ.all0) / 1000;
    const parts = [];
    if (pct !== null) parts.push(`%${pct}`);
    if (p.stage === 'read' && BZ.size > 5e6 && pct !== null) parts.push(`${(BZ.size * pct / 100 / 1048576).toLocaleString('tr-TR', { maximumFractionDigits: 0 })} / ${(BZ.size / 1048576).toLocaleString('tr-TR', { maximumFractionDigits: 0 })} MB`);
    if ((p.stage === 'read' || p.stage === 'parse') && pct !== null && pct >= 3 && pct < 100 && el > 1.5) parts.push(`kalan yaklaşık ${sure(el * (100 - pct) / pct)}`);
    else if (all > 3) parts.push(`${sure(all)} geçti`);
    if (BZ.gizli > 5000) parts.push(`sayfa ${sure(BZ.gizli / 1000)} arka planda kaldı`);
    if (p.stage === 'build' && all > 8 && window.matchMedia && matchMedia('(pointer: coarse)').matches) parts.push('bitene kadar bu sayfada kalın');
    if (p.stage === 'build' && all > 20) parts.push('hesap yarıda kesilmez, bitince eksiksiz sonuç çıkar');
    return { t: (BZ.on ? BZ.on + ' · ' : '') + t + (parts.length ? ' · ' + parts.join(' · ') : '') + '…', pct };
  }
  // bekleme animasyonu (bekleme.js): iş 1,2 saniyeyi geçince açılır, iş sürdükçe oynar, bitince kapanış sahnesini oynatıp kendiliğinden kapanır; sonucu bekletmez
  const BKL = { el: $('#bekleme'), t0: 0, son: 0, bit: null, acik: false, kare: 0, tip: 'cizgi' };
  if (window.Bekleme && window.Bekleme.renk) window.Bekleme.renk({ koyu: '#d8d2c5', ekran: '#fff', goz: '#161512', uzuv: '#161512', kenar: '#161512', iz: '#b93a1f', gozluk: '#b93a1f', esya2: '#d8d2c5', koltuk2: '#d8d2c5', kizgin: '#b93a1f', ter: '#7f9ca3', kalem: '#161512' }); // sitenin renkleri
  const bekleOrta = v => { const e = $('#bekleEkran'); if (e) e.classList.toggle('orta', v); document.documentElement.classList.toggle('bekliyor', v); if (!v && BKL.el) BKL.el.firstElementChild.setAttribute('viewBox', '0 0 640 160'); };
  const ADIM = { read: 0, parse: 0, dwglib: 0, dwg: 0, dwglib2: 0, dwg2: 0, pdflib: 0, pdf: 0, tur: 0, prepare: 1, draw: 1, build: 2 };
  const bekleKapat = () => { bekleOrta(false); BKL.acik = false; BKL.t0 = 0; BKL.bit = null; clearTimeout(BKL.son); if (BKL.el) BKL.el.classList.add('hidden'); };
  function bekleCiz(z) {
    if (!BKL.acik) return;
    requestAnimationFrame(bekleCiz);
    const az = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (z - BKL.kare < (az ? 2500 : 32)) return;
    BKL.kare = z;
    const t = Math.max(0, (performance.now() - BKL.t0) / 1000);
    if (BKL.bit !== null && t - BKL.bit > 9) { bekleKapat(); return; }
    BKL.el.firstElementChild.innerHTML = window.Bekleme.svg(t, BKL.bit, BKL.tip);
    if (BKL.bit === null && window.Bekleme.yer) { const g = window.innerWidth < 760 ? 280 : 400, h = window.Bekleme.yer(); BKL.kx = BKL.kx === undefined ? h : BKL.kx + (h - BKL.kx) * .08; BKL.el.firstElementChild.setAttribute('viewBox', `${Math.round(Math.max(0, Math.min(640 - g, BKL.kx - g / 2)))} 0 ${g} 160`); } // kamera bilgisayarı izler: hep ekranın ortasında ve büyük
  }
  function bekle(on) {
    if (!BKL.el || !window.Bekleme) return;
    clearTimeout(BKL.son);
    if (on) {
      if (BKL.bit !== null) bekleKapat(); // kapanış oynarken yeni iş başladı
      if (BKL.acik) return;
      if (!BKL.t0) BKL.t0 = performance.now();
      BKL.son = setTimeout(() => { BKL.t0 = performance.now(); BKL.acik = true; BKL.kare = 0; BKL.el.classList.remove('hidden'); bekleOrta(true); requestAnimationFrame(bekleCiz); }, Math.max(0, 1200 - (performance.now() - BKL.t0)));
    } else BKL.son = setTimeout(() => { if (BKL.acik && performance.now() - BKL.t0 > 2500) { BKL.bit = (performance.now() - BKL.t0) / 1000; bekleOrta(false); } else bekleKapat(); }, 350); // aşama aralarında bir an kapanıp açılırsa sürer
  }
  function busy(on, p) {
    if (!busyEl) return;
    if (on === busyEl.classList.contains('hidden')) bekle(on);
    busyEl.classList.toggle('hidden', !on);
    if (!on) { clearInterval(BZ.timer); BZ.timer = null; BZ.stage = null; BZ.all0 = 0; BZ.gizli = 0; BZ.gz0 = 0; if (BZ.kilit) { const k = BZ.kilit; BZ.kilit = null; k.release().catch(() => { /* zaten bırakılmış */ }); } return; }
    if (!p) return;
    const now = performance.now();
    if (!BZ.all0) { BZ.all0 = now; BZ.gizli = 0; BZ.tik = now; kilitAl(); }
    const pc = p.pct !== undefined ? p.pct : (p.of ? p.step / p.of * 100 : null);
    if (p.stage !== BZ.stage || (pc !== null && BZ.pc !== null && pc < BZ.pc - 5)) { BZ.stage = p.stage; BZ.t0 = now; }
    BZ.pc = pc;
    BZ.last = p;
    const { t, pct } = busyText(p);
    busyEl.querySelector('span').textContent = t;
    busyEl.querySelector('i').style.width = (pct !== null ? pct : 30) + '%';
    busyEl.classList.toggle('belirsiz', pct === null);
    { const n = ADIM[p.stage]; document.querySelectorAll('#bekleAdim li').forEach((li, i) => { li.classList.toggle('bitti', i < n); li.classList.toggle('simdi', i === n); }); }
    if (!BZ.timer) BZ.timer = setInterval(() => { const z = performance.now(); if (!BZ.gz0 && z - BZ.tik > 10000) bzAtla(z - BZ.tik - 1000); /* görünürken de telefon sayfayı dondurmuş */ BZ.tik = z; if (BZ.last && !busyEl.classList.contains('hidden')) busyEl.querySelector('span').textContent = busyText(BZ.last).t; }, 1000);
  }
  document.addEventListener('metraj:mesgul', e => busy(!!e.detail, e.detail)); // yalnız önizleme: bekleme ekranını dosyasız gösterir (onizleme.js)
  if (busyEl) busyEl.querySelector('button').addEventListener('click', () => { TOPLU.dur = true; ENG.cancel(); busy(false); bekleKapat(); msg('İşlem iptal edildi.', 'err'); });

  let dwgLib = null;
  async function dwgToDxf(bytes) {
    if (location.protocol === 'file:') throw new Error('DWG okuyucu, sayfa dosyaya çift tıklanarak açıldığında çalışmaz. Sayfayı siteden açın ya da çizimi DXF kaydedin.');
    if (!dwgLib) {
      busy(true, { stage: 'dwglib' });
      const mod = await import('./lib/libredwg/dist/libredwg-web.js');
      dwgLib = await mod.LibreDwg.create();
    }
    busy(true, { stage: 'dwg' });
    await new Promise(r => setTimeout(r, 30));
    let out = null;
    try { out = dwgLib.dwg_write_dxf(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)); } catch (e) { out = null; }
    if (!out || !out.length) out = await dwgToDxfAlt(bytes);
    return out;
  }
  // yedek DWG okuyucu (acad-ts): LibreDWG'nin okuyamadığı DWG'ler için
  let altLib = null;
  async function dwgToDxfAlt(bytes) {
    if (!altLib) { busy(true, { stage: 'dwglib2' }); altLib = await import('./lib/acadts/dwg2dxf.js' + VER); }
    busy(true, { stage: 'dwg2' });
    await new Promise(r => setTimeout(r, 30));
    return altLib.dwgToDxf(bytes);
  }

  // PDF: çizgiler ve yazılar pafta ölçeğiyle gerçek ölçüye çevrilip DXF gibi okunur
  let pdfLib = null;
  async function openPdf(file, scale, why) {
    S.pdfScale = scale || 0; S.pdfWhy = why || '';
    if (location.protocol === 'file:') { msg('PDF okuyucu, sayfa dosyaya çift tıklanarak açıldığında çalışmaz. Sayfayı siteden açın.', 'err'); return; }
    msg(''); BZ.size = file.size;
    busy(true, { stage: 'pdflib' });
    let r;
    try {
      if (!pdfLib) {
        const [pdfjs, conv] = await Promise.all([import('./lib/pdfjs/pdf.min.mjs'), import('./pdf2dxf.js' + VER)]);
        pdfjs.GlobalWorkerOptions.workerSrc = new URL('lib/pdfjs/pdf.worker.min.mjs', location.href).href;
        pdfLib = { pdfjs, conv };
      }
      busy(true, { stage: 'pdf', pct: 0 });
      const bytes = new Uint8Array(await file.arrayBuffer());
      r = await pdfLib.conv.pdfToDxf(bytes, { pdfjs: pdfLib.pdfjs, scale, onProgress: (i, n) => busy(true, { stage: 'pdf', pct: Math.round((i - 1) / n * 100) }) });
    } catch (e) {
      busy(false);
      const pw = e && (e.name === 'PasswordException' || /password/i.test(e.message || '')); duyur('okunamadi', { ad: file.name, metin: pw ? 'PDF parola korumalı' : 'PDF: ' + ((e && e.message) || e) });
      msg(pw ? 'Bu PDF parola korumalı. Parolasız kaydedip tekrar yükleyin.' : 'Bu PDF okunamadı (' + ((e && e.message) || e) + '). Çizimin DWG ya da DXF dosyasını deneyin.', 'err');
      return;
    }
    if (!r.nCizgi) { busy(false); duyur('okunamadi', { ad: file.name, metin: 'PDF\'te çizgi yok (taranmış resim)' }); msg('Bu PDF\'te çizgi bulunamadı: büyük olasılıkla taranmış (resim) bir PDF. Resimden metraj çıkarılamaz; çizimin kendisini (DWG, DXF ya da AutoCAD\'den alınmış PDF) yükleyin.', 'err'); return; }
    S.pdfInfo = r;
    const dxf = new TextEncoder().encode(r.dxf);
    await openInput({ bytes: dxf.buffer, name: file.name, ext: 'dxf', size: file.size, pdf: r });
  }

  function pdfNot(r) {
    const N = [...new Set(r.sayfalar.map(p => p.N))];
    const bulundu = r.sayfalar.every(p => p.bulundu);
    const sy = r.sayfalar.length;
    let t = `PDF: ${sy} sayfa${r.toplamSayfa > sy ? ` (ilk ${sy} sayfa okundu, toplam ${r.toplamSayfa})` : ''}, ölçek ${N.map(n => '1/' + n).join(', ')}`;
    if (S.pdfWhy === 'alan') t += ' (çizimdeki oda alanı yazılarına göre bulundu: çizilen alanlar yazılan alanları ancak bu ölçekte tutuyor).';
    else if (S.pdfScale) t += ' (sizin seçtiğiniz).';
    else if (bulundu) t += ' (pafta yazısından okundu). Bir ölçü rakamını çizimle karşılaştırarak doğrulayın.';
    else t += '. Ölçek yazısı bulunamadı, 1/50 varsayıldı: Ayarlar\'daki "PDF pafta ölçeği" ile düzeltin, yanlış ölçek bütün metrajı yanlış yapar.';
    if (r.duvarsiz) t += ' PDF\'te katman bilgisi yok. Oda bulunamadığı ve paftada hazır betonarme cetveli olduğu için kalın çizgiler duvar sayılmadı; gerekirse Katmanlar listesinden duvar seçebilirsiniz.';
    else if (!r.katmanli) t += ' PDF\'te katman bilgisi yok: en kalın çizgiler ve koyu dolgular duvar sayıldı, Katmanlar listesinden değiştirebilirsiniz.';
    return t;
  }
  function pdfKutu(r) {
    const k = $('#pdfOlcekKutu');
    if (!k) return;
    k.classList.toggle('hidden', !r);
    if (r) $('#pdfOlcek').value = String(S.pdfScale || r.sayfalar[0].N);
  }

  async function openBytes(name, bytes, ext, size, ulke) { return openInput({ ulke, bytes: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), name, ext, size: size || bytes.length }); }

  async function openInput(req0) {
    const req = Object.assign({}, req0, { ulke: req0.ulke || S.ulkeSecili || 'tr' });
    const name = req.name, size = req.size; $('#ulkeUyari').classList.add('hidden'); cizimSakla(); bakKapat();
    // bu dosyada birimi kullanıcı elle seçmişse çizim baştan o birimle okunur (başka ölçekteki paftalar da ona göre düzeltilir)
    if (req0.birim === undefined && !req.pdf) { try { const v = JSON.parse(localStorage.getItem(LS + 'f.' + name + '.' + size) || 'null'); if (v && v.birimElle && v.unit) req.birim = v.unit; } catch (_) { /* yok say */ } }
    msg('');
    busy(false); BZ.size = size || 0;
    busy(true, { stage: 'read', pct: 0 });
    try {
      let r;
      try {
        r = await ENG.open(req, p => busy(true, p));
      } catch (e) {
        if (!e.dwgImport) throw e;
        // işçi DWG okuyucusunu yükleyemedi: DWG'yi sayfada DXF'e çevir, okumayı yine işçiye ver
        const bytes = req.bytes ? new Uint8Array(req.bytes) : new Uint8Array(await req.file.arrayBuffer());
        const dxf = await dwgToDxf(bytes);
        r = await ENG.open({ bytes: dxf.buffer.slice(dxf.byteOffset, dxf.byteOffset + dxf.byteLength), name, ext: 'dxf', size, ulke: req.ulke, birim: req.birim }, p => busy(true, p));
      }
      const info = r.info;
      S.fileName = name; S.kimlik = name + '|' + size; S.sonReq = req; S.ulke = req.ulke; S.ulkeBilgi = info.ulke || null; if (window.MetrajDil) window.MetrajDil.yabanci = !yurtici(S.ulke);
      S.fileKey = LS + 'f.' + name + '.' + size;
      S.prep = { unitInfo: info.unitInfo, stats: info.stats, layerNames: info.layerNames, roles: info.roles, why: info.why || {} };
      S.draw = r.draw; S.extras = r.extras; S.donati = null;
      S.roles = Object.assign({}, info.roles);
      S.unit = info.unitInfo.unit; S.birimElle = !!req.birim;
      if (req.pdf) { S.unit = 'm'; Object.assign(S.roles, req.pdf.roller || {}); }
      S.mode = 'auto'; S.roomOv = {}; S.itemMove = {}; S.planOv = {}; S.katRep = {}; S.tesOv = {}; S.catiEgim = undefined; S.altlik = false; S.manual = []; S.duzelt = DZM.bos(); DZ.gecmis.length = 0; S.blokMal = {}; S.donatiOff = {}; S.donatiKat = {}; S.ekAyar = {}; S.yasal = {}; S.finAd = {}; S.butce = {}; S.turElle = ''; S.donati = null; S.sadeSaved = undefined; S.savedH = undefined; S.sel = null; S.view = null; S.hl = null;
      // bu dosya için daha önce yapılan düzeltmeler
      try { applySaved(JSON.parse(localStorage.getItem(S.fileKey) || 'null')); } catch (_) { /* yok say */ }
      if (TOPLU.elle.has(S.kimlik)) S.turElle = TOPLU.elle.get(S.kimlik); else if (S.turElle) TOPLU.elle.set(S.kimlik, S.turElle);
      S.doorH = parseNum(localStorage.getItem(LS + 'doorH' + ulkeEk())) || ulkeKapi();
      S.winH = parseNum(localStorage.getItem(LS + 'winH')) || 1.5;
      { const t = parseNum(localStorage.getItem(LS + 't')); S.t = t >= 0 && t <= 1 ? t : 0.15; }
      { const y = parseNum(localStorage.getItem(LS + 'yanak')); S.yanak = y >= 0 && y <= 1 ? y : 0.10; }
      S.yanakDuvar = localStorage.getItem(LS + 'yanakMod') !== 'sabit';
      { const y = parseNum(localStorage.getItem(LS + 'supH')); S.supH = y >= 0 && y <= 1 ? y : 0.10; }
      { const y = parseNum(localStorage.getItem(LS + 'fayansH')); S.fayansH = y >= 0 && y <= 5 ? y : 0; }
      S.kural = localStorage.getItem(LS + 'kural') || 'oto';
      const ents = info.nPrims;
      $('#dosyaAdi').textContent = '· ' + name;
      await buildOnly();
      // katmansız PDF'te duvar çizgi kalınlığından tahmin edilir; tek oda bulunamayan ve üstünde hazır betonarme cetveli olan pafta kalıp planıdır, kalın çizgisi duvar sayılmaz (kullanıcının elle verdiği rol kalır)
      if (req.pdf && !req.pdf.katmanli && S.extras.cetvel && !S.model.rooms.length) {
        let el = {}; try { el = (JSON.parse(localStorage.getItem(S.fileKey) || 'null') || {}).roles || {}; } catch (_) { /* yok say */ }
        const L = Object.keys(req.pdf.roller || {}).filter(l => S.roles[l] === 'wall' && !(l in el)); if (L.length) { L.forEach(l => { S.roles[l] = info.roles[l] && info.roles[l] !== 'wall' ? info.roles[l] : 'auto'; }); req.pdf.duvarsiz = true; await buildOnly(); }
      }
      // PDF: ölçeği oda alanı yazılarıyla doğrula (ör. 1/50 yazıyor ama alanlar 1/100'de tutuyor)
      if (req.pdf && S.pdfWhy !== 'secim' && S.pdfWhy !== 'alan' && S.pdfFile) {
        const Ns = [...new Set(req.pdf.sayfalar.map(p => p.N))];
        const q = Ns.length === 1 ? S.model.rooms.filter(r => r.drawnArea > 0 && r.area > 0).map(r => Math.sqrt(r.drawnArea / r.area) * Ns[0]).sort((a, b) => a - b) : [];
        if (q.length) {
          const med = q[Math.floor(q.length / 2)];
          const aday = [20, 25, 50, 100, 200, 250, 500, 1000].find(n => Math.abs(med / n - 1) < 0.03);
          const uyan = aday ? q.filter(v => Math.abs(v / aday - 1) < 0.05).length : 0;
          const gerek = req.pdf.sayfalar.every(p => p.bulundu) ? 2 : 1;
          if (aday && aday !== Ns[0] && uyan >= gerek && uyan >= q.length * 0.6) { busy(false); await openPdf(S.pdfFile, aday, 'alan'); return; }
        }
      }
      busy(false);
      let okMsg = (S.model.mode === 'tesisat' ? `${name} okundu: ${info.layerNames.length} katman, ${ents.toLocaleString('tr-TR')} çizim öğesi. Tesisat projesi: ${S.model.tesisat.gorunum.filter(v => v.say).length} pafta, ${S.model.tesisat.satir.length} kalem okundu.` : S.model.mode === 'kalip' ? `${name} okundu: ${info.layerNames.length} katman, ${ents.toLocaleString('tr-TR')} çizim öğesi. Statik proje: ${S.model.kalip.plans.length} plan (kalıp ve temel) okundu.` : `${name} okundu: ${info.layerNames.length} katman, ${ents.toLocaleString('tr-TR')} çizim öğesi, ${S.model.rooms.length} oda${S.model.plans.length ? ', ' + S.model.plans.length + ' kat planı' : ''}.`);
      { const K = S.model.kirisler; if (K && K.kaynak === 'statik' && K.dosya) okMsg += ` Duvarlar ${K.dosya} dosyasındaki kirişlere göre sayıldı (${K.kat.length} kat).`; }
      if (req.pdf) okMsg += ' ' + pdfNot(req.pdf);
      msg(okMsg, 'ok');
      pdfKutu(req.pdf);
      S.sade = S.sadeSaved !== undefined ? S.sadeSaved : S.model.plans.length > 0;
      // kat yüksekliği projede varsa sorma
      const plans = S.model.plans || [];
      const missing = plans.filter(pl => !(pl.H > 0) && !(S.planOv[pl.id] && S.planOv[pl.id].H > 0));
      const kp = (S.model.kalip && S.model.kalip.plans || []).filter(p => !p.temel);
      if (plans.length && !missing.length) {
        const hs = plans.map(pl => pl.H).sort((a, b) => a - b);
        S.H = hs[Math.floor(hs.length / 2)];
      } else if (kp.length && kp.every(p => p.H > 0) && S.model.rooms.length < 3) {
        // statik/kalıp projesi: kat yükseklikleri kotlardan bulundu, sorulmaz
        const hs = kp.map(p => p.H).sort((a, b) => a - b);
        S.H = hs[Math.floor(hs.length / 2)];
      } else if (S.savedH > 0) {
        S.H = S.savedH;
      } else if (S.model.tesisat && S.model.tesisat.satir.length) {
        S.H = 3; // tesisat metrajı kat yüksekliğine bağlı değildir; sorulmaz
      } else {
        S.H = await askHeight(plans.length ? missing.map(pl => pl.name) : null);
      }
      $('#sonuc').classList.remove('hidden'); ulkeUyar();
      fillSettings();
      renderLayers();
      renderBlocks();
      renderManual();
      setTool('pan');
      afterBuild();
      try { document.dispatchEvent(new CustomEvent('metraj:hesaplandi', { detail: { ad: name } })); } catch (_) { /* eski tarayıcı */ }
      $('#ayarKart').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) {
      busy(false);
      console.error(e);
      if (e && e.code === 'CANCEL') return;
      let t = e && e.message ? e.message : String(e);
      if (e && e.code === 'BINARY_DXF') t = 'Bu DXF ikili (binary) biçimde. AutoCAD\'de Farklı Kaydet → DXF seçerken Araçlar → Seçenekler\'den "ASCII" biçimini seçin ya da dosyayı DWG olarak yükleyin.';
      else if (/allocation|out of memory|Invalid array length|Invalid string length/i.test(t)) t = 'Tarayıcının belleği bu çizime yetmedi. AutoCAD\'de gereksiz katmanları ve xref\'leri silip PURGE (TEMİZLE) yapın ya da paftaları WBLOCK ile ayrı dosyalara bölüp tek tek yükleyin.';
      msg(t, 'err'); duyur('okunamadi', { ad: name, metin: ((e && e.message) || String(e)) + (e && e.stack ? ' | ' + String(e.stack).split('\n').slice(1, 3).join(' ') : '') });
    }
  }

  /** Dosyanın türü: çizimin içinden bulunur, kullanıcı elle seçtiyse onunki. */
  function turYaz() {
    try {
      S.tur = C.projeTuru ? C.projeTuru(S.fileName, S.model.projeIpucu, S.turElle) : null; const tn = $('#projeTuruNot'); if (!tn || !S.tur) return; const t = S.tur;
      tn.textContent = kAd(t.tur === 'bilinmiyor' ? 'Proje türü anlaşılamadı.' : `Bu dosya: ${t.ad}${t.blok ? ' · ' + t.blok + ' Blok' : ''}${t.adaParsel ? ' · ' + t.adaParsel.replace('/', ' ada ') + ' parsel' : ''} (${t.nedenler.slice(0, 3).join('; ')}).`);
      tn.classList.remove('hidden'); turSecCiz();
    } catch (e) { console.warn(e); }
  }

  function applySaved(saved) {
    if (!saved) return;
    if (typeof saved.tur === 'string' && /^(mimari|statik|mekanik|elektrik|vaziyet|)$/.test(saved.tur)) S.turElle = saved.tur;
    // Eski kayıtlar bütün katman rollerini tutuyordu; o zamanki otomatik tahminler yeni sürümün daha iyi
    // tahminlerini eziyordu. Artık yalnız kullanıcının elle değiştirdiği roller saklanıyor (rolesV 2).
    if (saved.rolesV === 2) {
      Object.keys(saved.roles || {}).forEach(l => { if (l in S.roles) S.roles[l] = saved.roles[l]; });
      if (saved.mode) S.mode = saved.mode;
    } else if (saved.roles) S.legacyRoles = true;
    // birim yalnız kullanıcı elle seçtiyse saklanır; eski kayıtlardaki birim ülkenin ölçü sistemine uymuyorsa kullanılmaz
    if (saved.unit && (saved.birimElle || birimUyar(saved.unit))) S.unit = saved.unit; if (saved.birimElle) S.birimElle = true;
    S.roomOv = saved.roomOv || {}; S.itemMove = saved.itemMove || {}; S.planOv = saved.planOv || {}; S.katRep = saved.katRep || {}; S.butce = saved.butce || {}; S.tesOv = saved.tesOv || {}; S.catiEgim = saved.catiEgim;
    S.manual = Array.isArray(saved.manual) ? saved.manual : []; S.duzelt = DZM.duzgun(saved.duzelt); DZ.gecmis.length = 0;
    S.blokMal = saved.blokMal || {};
    S.donatiOff = saved.donatiOff || {}; S.donatiKat = saved.donatiKat || {}; S.ekAyar = saved.ekAyar || {}; S.yasal = saved.yasal || {};
    S.finAd = saved.finAd || {};
    if (saved.sade !== undefined) S.sadeSaved = saved.sade;
    if (saved.H > 0) S.savedH = saved.H;
  }

  // ---------------- projenin yapılacağı ülke ----------------
  // Sayfaya ilk giren önce ülkeyi seçer; seçim cihazda hatırlanır, yüklemenin üstünde ve ayarlarda değiştirilir. 'xx' = listede olmayan ülke
  const UL = window.MetrajUlke, ulkeKayit = k => UL.LISTE.find(u => u.kod === k), ulkeVar = k => k === 'xx' || !!ulkeKayit(k), XX = 'Listede olmayan ülke';
  const ulkeAdi = k => k === 'xx' ? XX : (ulkeKayit(k) || {}).ad || '', ulkeEk = () => yurtici(S.ulke) ? '' : '.' + S.ulke, ulkeKapi = () => (UL.PROFIL[S.ulke] || {}).kapiBoy || 2.1;
  const para = () => { if (S.ulke === 'xx') return ''; const u = ulkeKayit(S.ulke); return ` (${u && u.para !== 'TRY' ? u.para : 'TL'})`; };
  const DILAD = { tr: 'Türkçe', en: 'İngilizce', de: 'Almanca', fr: 'Fransızca', es: 'İspanyolca', pt: 'Portekizce', it: 'İtalyanca', nl: 'Felemenkçe', pl: 'Lehçe', id: 'Endonezce', zh: 'Çince', ja: 'Japonca', ko: 'Korece', ar: 'Arapça' };
  const dilde = s => window.MetrajDil ? String(window.MetrajDil.t(s)) : s;
  /** Tarayıcının bölgesinden öneri: tr-TR → Türkiye, en-GB → İngiltere. Yalnız öneridir, seçim kullanıcınındır. */
  function ulkeTahmin() { const B = { GB: 'uk', AT: 'de', CH: 'de', PT: 'br' }, D = { tr: 'tr', de: 'de', ja: 'jp', fr: 'fr', id: 'id', it: 'it', ko: 'kr', nl: 'nl', pl: 'pl', zh: 'cn' }; { const y = window.QR_ULKE && window.QR_ULKE.ulke, q = y && (B[y] || (y === 'KK' ? 'tr' : y.toLowerCase())); if (q && ulkeKayit(q)) return q; } const L = (navigator.languages && navigator.languages.length ? [...navigator.languages] : [navigator.language || '']).map(String); for (const l of L) { const b = (l.match(/[-_]([A-Z]{2})\b/) || [])[1]; if (b) { const k = B[b] || b.toLowerCase(); if (ulkeKayit(k)) return k; } } for (const l of L) { const k = D[l.slice(0, 2).toLowerCase()]; if (k) return k; } return ''; }
  function ulkeListe() {
    const son = S.ulkeSecili || ulkeTahmin(), ara = UL.kat($('#ulkeAra').value), dg = k => { const u = ulkeKayit(k), yerel = u && u.yerel !== u.ad ? u.yerel : ''; return `<button type="button" class="ulke${k === S.ulkeSecili ? ' secili' : ''}" data-ulke="${k}"><b>${escA(ulkeAdi(k))}</b>${yerel ? `<small data-cevirme>${escA(yerel)}</small>` : ''}</button>`; };
    $('#ulkeOneri').innerHTML = son && !ara ? dg(son) : '';
    const L = UL.LISTE.filter(u => (ara || u.kod !== son) && (!ara || [u.ad, u.yerel, dilde(u.ad), u.kod].some(x => UL.kat(x).includes(ara)))).sort((a, b) => dilde(a.ad).localeCompare(dilde(b.ad), window.MetrajDil ? window.MetrajDil.dil : 'tr'));
    $('#ulkeListe').innerHTML = L.map(u => dg(u.kod)).join('') + (son === 'xx' && !ara ? '' : dg('xx')); $('#ulkeYok').classList.toggle('hidden', !ara || L.length > 0);
    document.querySelectorAll('[data-ulke]').forEach(b => b.onclick = () => ulkeSec(b.dataset.ulke));
  }
  function ulkeCiz(ac) { const secili = !!S.ulkeSecili; $('#ulkeKart').classList.toggle('hidden', secili && !ac); $('#girisKart').classList.toggle('hidden', !secili); $('#ulkeAdi').textContent = ulkeAdi(S.ulkeSecili); if (!secili || ac) { $('#ulkeAra').value = ''; ulkeListe(); } }
  function ulkeSor() { ulkeCiz(true); $('#ulkeKart').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  /** Ülke değişince açık çizim yeniden okunur: yazılar, kapı ölçüleri ve kurallar o ülkeye göre çözülür. Elle yapılan düzeltmeler dosyayla birlikte saklıdır. */
  async function ulkeSec(k) {
    if (!ulkeVar(k)) return; S.ulkeSecili = k; try { localStorage.setItem(LS + 'ulke', k); } catch (_) { /* yok */ } ulkeCiz(false);
    if (ulkeBekleyen) { const [f, a] = ulkeBekleyen; ulkeBekleyen = null; kuyrugaEkle(f, a); }
    if (S.kural && S.kural !== 'oto' && S.ulke !== k) { S.kural = 'oto'; localStorage.setItem(LS + 'kural', 'oto'); }
    if (S.model && S.sonReq && S.ulke !== k) { save(); await openInput(Object.assign({}, S.sonReq, { ulke: k })); }
  }
  /** Çizimdeki yazıların dili seçilen ülkeninkine uymuyorsa sorar; kendiliğinden değiştirmez. İngilizce yazı ülkeyi ayırmaz. */
  const birimSistemi = () => S.ulke && S.ulke !== 'xx' ? UL.birimSistem(S.ulke) : 'iki', birimUyar = u => { const s = birimSistemi(), inc = /^(inch|ft)$/.test(u); return s === 'iki' || (s === 'inc') === inc; };
  const BIRIMAD = { m: 'metre', cm: 'santimetre', mm: 'milimetre', inch: 'inç', ft: 'ayak' };
  /** Seçilen ülkenin ölçü sistemi çizimin yazılarıyla tutmuyorsa: birim değişmez, kullanıcıya söylenir. */
  function birimUyarisi() {
    const u = S.prep && S.prep.unitInfo && S.prep.unitInfo.uyari, kutu = $('#ulkeUyari'); if (!u || S.birimElle || !kutu.classList.contains('hidden')) return;
    const ad = ulkeAdi(S.ulke), oku = BIRIMAD[S.unit] || S.unit; kutu.querySelector('p').textContent = u.tur === 'alan' ? `Çizim ${oku} ile okundu, çünkü ${ad} seçili. Ama odalarda yazan alanlar ancak ${BIRIMAD[u.birim]} ile tutuyor (${u.oda} oda). Ülke yanlış seçilmiş olabilir.` : u.tur === 'ayak' ? `Çizim ${oku} ile okundu, çünkü ${ad} seçili. Ama çizimde ayak ve inçle yazılmış ${u.oda} ölçü var. Ülke yanlış seçilmiş olabilir.` : `Çizim ${oku} ile okundu, çünkü ${ad} seçili. Ama dosyada birim ${BIRIMAD[u.birim] || u.birim} yazıyor. Ülke yanlış seçilmiş olabilir.`;
    const evet = $('#ulkeUyariEvet'); evet.textContent = 'Ülkeyi seç'; evet.onclick = () => { kutu.classList.add('hidden'); ulkeSor(); }; $('#ulkeUyariHayir').onclick = () => kutu.classList.add('hidden'); kutu.classList.remove('hidden');
  }
  function ulkeUyar() { ulkeDilUyar(); birimUyarisi(); }
  function ulkeDilUyar() {
    const kutu = $('#ulkeUyari'), t = S.ulkeBilgi && S.ulkeBilgi.tahmin, p = UL.PROFIL[S.ulke]; kutu.classList.add('hidden'); if (!t || !t.kod || !p || p.dil.includes(t.dil) || t.guven < 0.7 || !ulkeKayit(t.kod)) return;
    const belirsiz = t.dil === 'en'; kutu.querySelector('p').textContent = `${ulkeAdi(S.ulke)} seçili, ama çizimdeki yazılar ${DILAD[t.dil] || t.dil} görünüyor.`; const evet = $('#ulkeUyariEvet'); evet.textContent = belirsiz ? 'Ülkeyi seç' : `${ulkeAdi(t.kod)} olarak oku`;
    evet.onclick = () => { kutu.classList.add('hidden'); if (belirsiz) ulkeSor(); else ulkeSec(t.kod); }; $('#ulkeUyariHayir').onclick = () => kutu.classList.add('hidden'); kutu.classList.remove('hidden');
  }
  /** Türkiye dışındaki kuralın kısa açıklaması ve ne kadar doğrulandığı */
  function kuralNotu(K) { const e = $('#kuralNot'); if (!e) return; const yok = yurtici(S.ulke) && K.kod === 'tr'; e.classList.toggle('hidden', yok); if (yok) return; const d = { eksik: 'Bu ülkenin boşluk eşiği doğrulanmadı, bütün boşluklar düşüldü.', ikincil: 'Eşik resmî metinden değil, ikincil kaynaktan alındı; sözleşmenizdeki kuralla karşılaştırın.' }[K.dogru] || ''; e.innerHTML = [S.ulke === 'xx' && K.oto ? 'Listede olmayan ülke seçili: bütün boşluklar düşüldü. Ülkenizin kuralı farklıysa yukarıdaki kutudan benzer bir kural seçin.' : K.not, K.oto && S.ulke === 'xx' ? '' : d].filter(Boolean).map(q => `<span>${escH(q)}</span>`).join(' '); }
  function ulkeSecKutusu() { const s = $('#ulkeSec'); if (!s.options.length) s.innerHTML = UL.LISTE.slice().sort((a, b) => a.ad.localeCompare(b.ad, 'tr')).map(u => `<option value="${u.kod}">${escA(u.ad)}</option>`).join('') + `<option value="xx">${XX}</option>`; s.value = S.ulke || S.ulkeSecili || 'tr'; }
  { const E = v => fmt(v).replace(/[.,]00$/, ''), s = $('#kural'); s.insertAdjacentHTML('beforeend', UL.VERI.slice().sort((a, b) => (b.kod === 'tr') - (a.kod === 'tr') || a.ad.localeCompare(b.ad, 'tr')).map(u => `<option value="${u.kod}">${escA(u.ad)}: ${u.olcme.siva > 0 ? E(u.olcme.siva) + ' m²’ye kadar boşluk düşülmez' : 'bütün boşluklar düşülür'}</option>`).join('')); }
  $('#ulkeSec').addEventListener('change', e => ulkeSec(e.target.value)); $('#ulkeDegis').addEventListener('click', () => { const acik = !$('#ulkeKart').classList.contains('hidden'); ulkeCiz(!acik); if (!acik) $('#ulkeKart').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  $('#ulkeAra').addEventListener('input', ulkeListe); $('#ulkeAra').addEventListener('keydown', e => { if (e.key !== 'Enter') return; e.preventDefault(); const b = document.querySelectorAll('#ulkeListe [data-ulke]'); if (b.length && $('#ulkeAra').value.trim() && b[0].dataset.ulke !== 'xx') b[0].click(); });
  window.addEventListener('metraj-dil', () => { if (!$('#ulkeKart').classList.contains('hidden')) ulkeListe(); });
  { let k = ''; try { k = localStorage.getItem(LS + 'ulke') || ''; } catch (_) { /* yok */ } S.ulkeSecili = ulkeVar(k) ? k : ''; S.ulke = S.ulkeSecili; ulkeCiz(false); }

  // ---------------- kat yüksekliği sorusu ----------------
  function askHeight(missingPlans) {
    return new Promise(resolve => {
      const dlg = $('#yukseklikSor'), inp = $('#soruH'), m = $('#soruMsg');
      $('#soruNot').textContent = missingPlans && missingPlans.length
        ? `Şu paftalarda kat kotu bulunamadı: ${missingPlans.slice(0, 8).join(', ')}${missingPlans.length > 8 ? ` ve ${missingPlans.length - 8} pafta daha` : ''}. Bunlar için kat yüksekliğini (döşeme üstünden bir üst döşemenin üstüne) yazın; duvar yüksekliği bundan döşeme kalınlığı düşülerek bulunur.`
        : 'Çizimde kat kotları bulunamadı. Döşeme üstünden bir üst döşemenin üstüne kat yüksekliğini yazın; duvar yüksekliği bundan döşeme kalınlığı düşülerek bulunur. Farklı yükseklikteki kat ya da odaları sonra tek tek değiştirebilirsiniz.';
      const last = localStorage.getItem(LS + 'H');
      inp.value = last ? fmtIn(parseNum(last)) : '';
      if (TUR.on) inp.value = '2,80';
      $('#soruTur').classList.toggle('hidden', !TUR.on);
      m.textContent = '';
      const form = $('#yukseklikForm');
      const onSubmit = e => {
        const v = parseNum(inp.value);
        if (!(v >= 0.5 && v <= 20)) { e.preventDefault(); m.textContent = 'Lütfen 0,5 ile 20 m arasında bir yükseklik yazın.'; inp.focus(); return; }
        form.removeEventListener('submit', onSubmit);
        dlg.removeEventListener('cancel', onCancel);
        if (!TUR.on) localStorage.setItem(LS + 'H', String(v));
        $('#soruTur').classList.add('hidden');
        resolve(v);
      };
      const onCancel = e => { e.preventDefault(); m.textContent = 'Hesap için kat yüksekliği gerekli.'; };
      form.addEventListener('submit', onSubmit);
      dlg.addEventListener('cancel', onCancel);
      if (typeof dlg.showModal === 'function') { if (!dlg.open) dlg.showModal(); }
      else { // çok eski tarayıcı
        const v = parseNum(window.prompt('Kat yüksekliği kaç metre?', inp.value || '2,80'));
        resolve(v >= 0.5 && v <= 20 ? v : 2.8);
        return;
      }
      setTimeout(() => { inp.focus(); inp.select(); }, 30);
    });
  }
  const fmtIn = v => Number.isFinite(v) ? String(Math.round(v * 1000) / 1000).replace('.', ',') : '';

  // ---------------- ayarlar ----------------
  function fillSettings() {
    $('#katH').value = fmtIn(S.H);
    $('#birim').value = S.unit;
    $('#kapiH').value = fmtIn(S.doorH);
    $('#pencereH').value = fmtIn(S.winH);
    $('#yontem').value = S.mode;
    $('#dosemeT').value = fmtIn(S.t);
    $('#yanak').value = fmtIn(S.yanak * 100);
    $('#yanakMod').value = S.yanakDuvar ? 'duvar' : 'sabit';
    $('#supH').value = fmtIn(S.supH * 100);
    if ($('#fayansH')) $('#fayansH').value = fmtIn((S.fayansH || 0) * 100);
    $('#kural').value = S.kural || 'oto'; ulkeSecKutusu();
    $('#sade').checked = S.sade;
    const ui = S.prep.unitInfo;
    $('#birimNot').textContent = ui.note || (ui.fromFile ? `Birim dosyadan okundu: ${ui.fromFile}.` : '');
  }
  function save() {
    try { localStorage.setItem(S.fileKey, JSON.stringify(workState())); } catch (_) { /* dolu */ }
    duyur('degisti');
  }
  function workState() {
    const userRoles = {}; Object.keys(S.roles || {}).forEach(l => { if (!S.prep || !S.prep.roles || S.roles[l] !== S.prep.roles[l]) userRoles[l] = S.roles[l]; });
    return { rolesV: 2, roles: userRoles, unit: S.birimElle ? S.unit : undefined, birimElle: S.birimElle || undefined, mode: S.mode, roomOv: S.roomOv, itemMove: S.itemMove, planOv: S.planOv, katRep: S.katRep, tesOv: S.tesOv, catiEgim: S.catiEgim, sade: S.sade, manual: S.manual, duzelt: S.duzelt && DZM.varMi(S.duzelt) ? S.duzelt : undefined, blokMal: S.blokMal, donatiOff: S.donatiOff, donatiKat: S.donatiKat && Object.keys(S.donatiKat).length ? S.donatiKat : undefined, ekAyar: S.ekAyar && Object.keys(S.ekAyar).length ? S.ekAyar : undefined, yasal: S.yasal && Object.keys(S.yasal).length ? S.yasal : undefined, finAd: S.finAd, butce: S.butce || {}, tur: S.turElle || '', H: S.H };
  }
  $('#katH').addEventListener('change', e => {
    const v = parseNum(e.target.value);
    if (!(v >= 0.5 && v <= 20)) { e.target.value = fmtIn(S.H); return; }
    S.H = v; localStorage.setItem(LS + 'H', String(v)); e.target.value = fmtIn(v); save(); recompute();
  });
  $('#kapiH').addEventListener('change', e => { const v = parseNum(e.target.value); if (v >= 0 && v <= 10) { S.doorH = v; localStorage.setItem(LS + 'doorH' + ulkeEk(), String(v)); } e.target.value = fmtIn(S.doorH); recompute(); });
  $('#pencereH').addEventListener('change', e => { const v = parseNum(e.target.value); if (v >= 0 && v <= 10) { S.winH = v; localStorage.setItem(LS + 'winH', String(v)); } e.target.value = fmtIn(S.winH); recompute(); });
  $('#dosemeT').addEventListener('change', e => { const v = parseNum(e.target.value); if (v >= 0 && v <= 1) { S.t = v; localStorage.setItem(LS + 't', String(v)); } e.target.value = fmtIn(S.t); recompute(); });
  if ($('#fayansH')) $('#fayansH').addEventListener('change', e => { const v = parseNum(e.target.value); if (v >= 0 && v <= 500) { S.fayansH = v / 100; localStorage.setItem(LS + 'fayansH', String(v / 100)); } e.target.value = fmtIn((S.fayansH || 0) * 100); recompute(); });
  $('#supH').addEventListener('change', e => { const v = parseNum(e.target.value); if (v >= 0 && v <= 100) { S.supH = v / 100; localStorage.setItem(LS + 'supH', String(v / 100)); } e.target.value = fmtIn(S.supH * 100); recompute(); });
  $('#yanak').addEventListener('change', e => { const v = parseNum(e.target.value); if (v >= 0 && v <= 100) { S.yanak = v / 100; localStorage.setItem(LS + 'yanak', String(v / 100)); } e.target.value = fmtIn(S.yanak * 100); recompute(); });
  $('#kural').addEventListener('change', e => { S.kural = e.target.value; localStorage.setItem(LS + 'kural', S.kural); recompute(); danisCalistir(); });
  // dil değişince sayılar yeni biçimle yazılsın
  window.addEventListener('metraj-dil', () => { if (S.model) recompute(); });
  $('#yanakMod').addEventListener('change', e => { S.yanakDuvar = e.target.value !== 'sabit'; localStorage.setItem(LS + 'yanakMod', e.target.value); recompute(); });
  $('#sade').addEventListener('change', e => { S.sade = e.target.checked; save(); recompute(); });
  { const o = $('#pdfOlcek'); if (o) o.addEventListener('change', e => { if (!S.pdfFile) return; openPdf(S.pdfFile, +e.target.value || 0, 'secim'); }); }
  $('#birim').addEventListener('change', async e => { S.unit = e.target.value; S.birimElle = true; S.view = null; save(); if (S.sonReq && !S.sonReq.pdf) await openInput(Object.assign({}, S.sonReq, { birim: S.unit })); else rebuild(); });
  $('#yontem').addEventListener('change', e => { S.mode = e.target.value; S.view = null; save(); rebuild(); });

  function renderLayers() {
    const tb = $('#katmanTablo tbody');
    const st = S.prep.stats;
    const names = S.prep.layerNames.slice().sort((a, b) => a.localeCompare(b, 'tr'));
    $('#katmanSay').textContent = `(${names.length})`;
    tb.innerHTML = names.map(n => {
      const s = st[n];
      const parts = [];
      if (s.closed) parts.push(`${s.closed} kapalı`);
      if (s.open) parts.push(`${s.open} açık çizgi`);
      if (s.text) parts.push(`${s.text} yazı`);
      const opts = Object.entries(C.ROLE_LABELS).map(([k, v]) => `<option value="${k}"${S.roles[n] === k ? ' selected' : ''}>${escH(v)}</option>`).join('');
      const why = (S.prep.why || {})[n];
      const whyH = why && S.roles[n] === S.prep.roles[n] ? `<div class="kucuk">Adından değil, içeriğinden anlaşıldı: ${escH(why.replace(/^çizimden: /, ''))}</div>` : '';
      return `<tr><td>${escH(n)}</td><td>${parts.join(', ')}</td><td><select data-layer="${escA(n)}">${opts}</select>${whyH}</td></tr>`;
    }).join('');
    tb.querySelectorAll('select').forEach(sel => sel.addEventListener('change', () => {
      S.roles[sel.dataset.layer] = sel.value; save(); rebuild();
    }));
  }

  // ---------------- hesap ----------------
  let buildSeq = 0;
  async function buildOnly() {
    const my = ++buildSeq;
    const m = window.MetrajEngine.expandItems(await ENG.build({ unit: S.unit, roles: S.roles, mode: S.mode, altlik: !!S.altlik, katRep: S.katRep || {}, dosya: S.fileName, kimlik: S.kimlik, tur: S.turElle || '', kullan: kullanimi(S.kimlik) }, p => busy(true, p)));
    if (my !== buildSeq) { const e = new Error('eski'); e.code = 'STALE'; throw e; }
    S.model = m;
  }
  async function rebuild() {
    try { busy(true, { stage: 'build', step: 0, of: 8 }); await buildOnly(); busy(false); afterBuild(); }
    catch (e) { if (e.code === 'STALE') return; busy(false); if (e.code !== 'CANCEL') msg(e.message || String(e), 'err'); }
  }
  function afterBuild() {
    S.colorOf = {};
    S.model.rooms.forEach((r, i) => { S.colorOf[r.key] = COLORS[i % COLORS.length]; });
    const w = $('#uyarilar');
    const ws = S.model.warnings.slice();
    if (S.model.mode === 'face' && S.model.rooms.length) ws.unshift('Çizimde oda sınırı katmanı bulunamadı; odalar duvar çizgileri ve oda adı yazılarından çıkarıldı. Planı kontrol edin.');
    w.innerHTML = ws.map(t => `<li>${escH(t)}</li>`).join('');
    renderPlans();
    renderChecks();
    oturumaEkle();
    renderPlan();
    recompute();
    renderBirlesik();
    renderGez();
    turYaz();
    danisCalistir();
  }

  // elle çizilen duvarlar (3 nokta): eksik boy modele eklenir; metrajda zaten sayılmış boy ikinci kez girmez
  const UC = window.UCNOKTA, ELLE = { ek: null, rapor: new Map() };
  const elleDuvar = () => (UC && S.manual || []).filter(m => m.tip === 'duvar' && m.t > 0 && m.pts && m.pts.length > 1);
  function elleDuvarEkle() {
    if (ELLE.ek) { ELLE.ek.geriAl(); ELLE.ek = null; } ELLE.rapor.clear(); const D = elleDuvar(); if (!D.length) return;
    const parca = [], kimin = []; for (const m of D) for (const p of UC.zincir(m.pts, m.t, m.yan, m.kapali, { layer: 'elle', mat: m.mat || '', grup: m.id })) { parca.push(p); kimin.push(m.id); }
    ELLE.ek = UC.modeleEkle(S.model, parca, C.openingOnWall, C.duvarSupheli);
    ELLE.ek.rapor.forEach((r, i) => { const o = ELLE.rapor.get(kimin[i]) || { boy: 0, eklenen: 0, var: 0, aciklik: 0, kat: 0, disi: 0 }; o.boy += r.boy; o.eklenen += r.eklenen; o.var += r.var; o.aciklik += r.aciklik; o.kat = Math.max(o.kat, r.kat); if (r.disi) o.disi += r.boy; ELLE.rapor.set(kimin[i], o); });
  }
  // 3 boyutluda elle yapılan ekleme ve çıkarmalar (duzelt.js): her hesaptan önce modele işlenir, sonra geri alınır; çizimden okunan model değişmez
  function duzeltIsle() {
    if (DZ.ek) { DZ.ek.geriAl(); DZ.ek = null; } elleDuvarEkle(); const yuzlu = new Set((S.manual || []).filter(m => m.tip === 'duvar' && m.yuz).map(m => m.id)), D = S.duzelt || (S.duzelt = DZM.bos());
    if (!yuzlu.size && !D.acik.length && !D.acikSil.length && !D.duvarSil.length) return false; DZ.ek = DZM.uygula(S.model, D, { bagla: C.openingOnWall, elle: (S.model.walls || []).filter(w => w.elle && yuzlu.has(w.grup)) }); return true;
  }
  const duzIz = () => { DZ.gecmis.push(JSON.stringify([S.duzelt, S.manual])); if (DZ.gecmis.length > 60) DZ.gecmis.shift(); };
  /** Elle yapılan değişikliklerin özeti: ['2 kapı eklendi', ...] */
  function duzOzet() {
    const D = S.duzelt || DZM.bos(), L = [], ek = (n, t) => { if (n) L.push(`${n} ${t}`); }, dv = (S.manual || []).filter(m => m.tip === 'duvar' && m.yuz).length; ek(dv, 'duvar eklendi'); ek(D.duvarSil.length, 'duvar çıkarıldı'); ek(D.acik.filter(q => q.kapi).length, 'kapı eklendi'); ek(D.acikSil.filter(q => q.kapi).length, 'kapı çıkarıldı'); ek(D.acik.filter(q => !q.kapi).length, 'pencere eklendi'); ek(D.acikSil.filter(q => !q.kapi).length, 'pencere çıkarıldı'); ek(D.yuzey.length, 'yüzeyde boya ya da kaplama değişti'); return L;
  }
  function duzYaz() { const p = $('#duzOzet'); if (!p) return; const L = duzOzet(); p.classList.toggle('hidden', !L.length); if (L.length) { p.innerHTML = `<b>Elle yapılan değişiklik:</b> <span>${L.map(escH).join(', ')}.</span> <button type="button" class="linklike" id="duzSifirla">Hepsini kaldır</button>`; $('#duzSifirla').onclick = () => { if (!confirm(dilde('3 boyutluda yaptığınız bütün ekleme ve çıkarmalar kaldırılsın mı?'))) return; duzIz(); S.duzelt = DZM.bos(); S.manual = S.manual.filter(m => !(m.tip === 'duvar' && m.yuz)); duvarDegisti(); }; } }
  const duzeltApi = {
    geriVar: () => DZ.gecmis.length > 0, cevrili: y => (S.duzelt.yuzey || []).some(q => q.oda === y.oda && q.kalem === y.kalem && (y.tum ? !!q.tum : !q.tum && DZM.ayniYuz(q, y.a, y.b))),
    deger: y => { const q = S.res.rooms.find(x => x.key === y.oda); return q && q.yuz ? q.yuz(y.kalem, y) : null; },
    cevir: y => { duzIz(); const L = S.duzelt.yuzey, i = L.findIndex(q => q.oda === y.oda && q.kalem === y.kalem && (y.tum ? !!q.tum : !q.tum && DZM.ayniYuz(q, y.a, y.b))); if (i >= 0) L.splice(i, 1); else L.push(y); save(); recompute(); },
    geriAl: () => { const q = DZ.gecmis.pop(); if (!q) return ''; const e = JSON.stringify([S.duzelt.acik, S.duzelt.acikSil, S.duzelt.duvarSil, S.manual]); [S.duzelt, S.manual] = JSON.parse(q); if (e === JSON.stringify([S.duzelt.acik, S.duzelt.acikSil, S.duzelt.duvarSil, S.manual])) { save(); recompute(); return 'yuzey'; } duvarDegisti(); return 'yapi'; },
    kalinlik: () => { const L = ((S.res.walls && S.res.walls.totals) || []).filter(t => !t.doubt && t.t >= 0.05 && t.t <= 0.6).sort((a, b) => b.len - a.len).slice(0, 6).map(t => +t.t.toFixed(3)); for (const t of [0.1, 0.15, 0.2, 0.25]) if (!L.some(q => Math.abs(q - t) < 0.006)) L.push(t); return L; },
    duvarKal: (plan, p, ux, uy, nx, ny) => { let e = 0, eu = 0.45; for (const w of S.model.walls || []) { if (w.plan !== plan || !(w.len > 0)) continue; const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1, vx = (w.b.x - w.a.x) / L, vy = (w.b.y - w.a.y) / L; if (Math.abs(vx * uy - vy * ux) > 0.1) continue; const s = (p.x - w.a.x) * vx + (p.y - w.a.y) * vy; if (s < -0.1 || s > L + 0.1) continue; const d = (w.a.x + vx * s - p.x) * nx + (w.a.y + vy * s - p.y) * ny; if (d > -0.03 && Math.abs(d - w.t / 2) < eu) { eu = Math.abs(d - w.t / 2); e = w.t; } } return e; },
    yap: o => { duzIz(); const D = S.duzelt, id = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
      if (o.tur === 'duvar') { const L = Math.hypot(o.b.x - o.a.x, o.b.y - o.a.y), kx = -(o.b.y - o.a.y) / L * o.t / 2, ky = (o.b.x - o.a.x) / L * o.t / 2, k = p => ({ x: p.x - kx, y: p.y - ky }); S.manual.push({ id, tip: 'duvar', ad: `${dilde('Duvar')} ${elleDuvar().length + 1}`, pts: [k(o.a), k(o.b)], t: o.t, yan: 1, kapali: false, mat: '', dus: false, yuz: true }); }
      else if (o.tur === 'acik') D.acik.push({ id, kapi: o.kapi, w: o.w, h: o.h, sill: o.sill, mid: o.mid, ux: o.ux, uy: o.uy, t: o.t, odalar: o.odalar, ic: o.ic || undefined, plan: o.plan }); else if (o.tur === 'acSil') { const i = o.id ? D.acik.findIndex(q => q.id === o.id) : -1; if (i >= 0) D.acik.splice(i, 1); else D.acikSil.push({ kapi: o.kapi, x: o.x, y: o.y, plan: o.plan }); }
      else if (o.tur === 'elleSil') S.manual = S.manual.filter(m => m.id !== o.id); else if (o.tur === 'duvarSil') D.duvarSil.push({ a: o.a, b: o.b, t: o.t, plan: o.plan, kapak: o.kapak || undefined }); duvarDegisti(); }
  };
  function duvarDegisti() { save(); recompute(); renderManual(); renderManualOnPlan(); applyView(); if (GEZ.acik) gezKur(false); }

  function recompute() {
    if (!S.model) return;
    { const once = !!ELLE.ek || !!DZ.ek; duzeltIsle(); if ((once || ELLE.ek || DZ.ek) && S.model.kirisler && window.MetrajKiris) window.MetrajKiris.yenile(S.model); } // elle eklenen duvar da kirişin altında kalabilir
    S.res = C.compute(S.model, { H: S.H, t: S.t, yanak: S.yanak, yanakDuvar: S.yanakDuvar, supH: S.supH, fayansH: S.fayansH || 0, kural: S.kural || 'oto', ulke: S.ulke === 'xx' ? 'tr' : S.ulke, onlyExplicit: S.sade, plans: S.planOv, doorH: S.doorH, winH: S.winH, catiEgim: S.catiEgim, rooms: S.roomOv, itemMove: S.itemMove, tesisat: S.tesOv, yuzey: S.duzelt && S.duzelt.yuzey.length ? S.duzelt.yuzey : undefined }, S.roles);
    { const po = id => { const k = (S.model.plans || []).findIndex(p => p.id === id); return k < 0 ? 999 : k; };
      S.res.rooms.sort((a, b) => po(a.plan) - po(b.plan) || (a.code ? 0 : 1) - (b.code ? 0 : 1) || String(a.code || a.name).localeCompare(String(b.code || b.name), 'tr', { numeric: true })); }
    { const kb = $('#kuralBilgi'), K = S.res.kural; if (kb && K) { kb.textContent = K.oto ? K.ad : ''; kb.title = (K.oto ? K.why + ' · ' : '') + K.not; } kuralNotu(K); }
    renderRooms();
    renderTesisat();
    renderKalip();
    renderDonati();
    renderDuvar();
    renderCephe(); renderCati();
    renderKapanis();
    renderDograma();
    renderMahal(); renderEk(); renderHazir();
    renderTotals();
    renderCost();
    renderMerdKol();
    if (ELLE.rapor.size) renderManual();
    duzYaz(); updatePlanLabels();
  }


  // ---------------- katlar ve proje kontrolü ----------------
  const fmtKot = v => v === null || v === undefined ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '±') + fmt(Math.abs(v));
  function renderPlans() {
    const box = $('#katlar');
    const pls = S.model.plans || [];
    if (!pls.length) { box.innerHTML = ''; return; }
    box.innerHTML = `<table><thead><tr><th>Kat planı</th><th>Oda</th><th>Döşeme kotu</th><th>Kat yüksekliği (m)</th><th title="Aynı çizilmiş katlar tek paftadaysa (2.,3. kat, normal kat) kaç kat sayılacağı">Kaç kat</th><th>Nereden</th></tr></thead><tbody>${pls.map(pl => {
      const ov = S.planOv[pl.id] && S.planOv[pl.id].H;
      return `<tr><td>${escH(pl.name)}${pl.yerelAd && !yurtici(S.ulke) ? `<br><small data-cevirme>${escA(pl.yerelAd)}</small>` : ''}</td><td>${odaSayisi(pl)}</td><td>${pl.kotPair ? fmtKot(pl.kotPair[0]) + ' / ' + fmtKot(pl.kotPair[1]) : fmtKot(pl.kot)}</td>
        <td><input type="text" inputmode="decimal" data-plan="${pl.id}" value="${ov ? fmtIn(ov) : (pl.H ? fmtIn(pl.H) : '')}" placeholder="${fmtIn(S.H)}"></td>
        <td>${pl.kopyaOf ? '<small>aynı pafta</small>' : `<input type="number" min="1" max="60" step="1" data-krep="${pl.id}" value="${pl.katSay || 1}" aria-label="Kaç kat">`}</td>
        <td class="note">${escH(ov ? 'elle girildi' : pl.H ? pl.Hsrc : 'bulunamadı, üstteki kat yüksekliği kullanılıyor')}</td></tr>`;
    }).join('')}</tbody></table><p class="hint">Duvar yüksekliği = kat yüksekliği − döşeme kalınlığı (${fmt(S.t)} m). Kotlar planlardaki kot yazılarından okunur; çift yazılan kotlarda (kaba/bitmiş) küçük olan alınır.</p>`;
    box.querySelectorAll('input[data-krep]').forEach(inp => inp.addEventListener('change', () => {
      const id = inp.dataset.krep, v = Math.round(parseNum(inp.value)), pl = pls.find(q => q.id === id); S.katRep = S.katRep || {};
      if (v >= 1 && v <= 60 && !(pl && v === pl.katOto)) S.katRep[id] = v; else delete S.katRep[id];
      save(); rebuild();
    }));
    box.querySelectorAll('input[data-plan]').forEach(inp => inp.addEventListener('change', () => {
      const id = inp.dataset.plan, v = parseNum(inp.value);
      const pl = pls.find(q => q.id === id);
      if (v >= 0.5 && v <= 20 && !(pl && pl.H && Math.abs(v - pl.H) < 1e-6)) S.planOv[id] = { H: v }; else delete S.planOv[id];
      save(); renderPlans(); recompute();
    }));
  }
  /** Hayali gezginin bulduğu yerler: içeride kapıdan kapıya, dışarıda bina çevresinde. */
  function gezginSatir() {
    const G = S.model && S.model.gezgin, iyi = [], kotu = []; if (!G) return { iyi, kotu };
    G.kat.forEach(k => { iyi.push(`${k.ad}: ${k.gezilen} / ${k.oda} odaya kapıdan girildi${k.cevre > 0 ? `, dışarıdan ${fmt(k.cevre, 0)} m dolaşıldı` : ''}`);
      (k.cizgi || []).forEach(c => kotu.push(`${k.ad}, ${c.oda}: ${fmt(c.uz)} m boyunca duvar da kapı da olmayan kenar${c.kom ? ` (arkası ${c.kom})` : ''}`));
      (k.icte || []).forEach(c => kotu.push(`${k.ad}, ${c.oda}: odanın içinden ${fmt(c.uz)} m duvar çizgisi geçiyor`));
      if ((k.kopuk || []).length) kotu.push(`${k.ad}: kapıdan ulaşılamayan yer: ${k.kopuk.map(c => c.oda).slice(0, 8).join(', ')}${k.kopuk.length > 8 ? ` ve ${k.kopuk.length - 8} yer daha` : ''}`);
      if ((k.kapisiz || []).length) iyi.push(`${k.ad}: kapısı okunamadığı halde dışarıdan dolaşırken ${k.kapisiz.length} balkon ya da teras bulundu`); });
    const M = G.markiz || []; if (M.length) iyi.push(`Giriş saçağı (markiz): ${M.length} adet, ${fmt(M.reduce((t, q) => t + q.area, 0))} m²`); return { iyi, kotu };
  }
  function gezginHtml() { const g = gezginSatir(); if (!g.iyi.length && !g.kotu.length) return ''; return `<strong>Hayali gezgin (içeride kapıdan kapıya, dışarıda bina çevresinde)</strong><ul>${g.iyi.map(t => `<li class="good">${escH(t)}</li>`).join('')}${g.kotu.slice(0, 30).map(t => `<li class="bad">${escH(t)}</li>`).join('')}${g.kotu.length > 30 ? `<li>… ve ${g.kotu.length - 30} yer daha</li>` : ''}</ul>`; }
  /** Proje kontrolü sayfasının satırları: Excel'de ve geliştirme kaydında aynı liste kullanılır. Bakılması gereken satırlar { s: 'dt' }. */
  function kontrolSatir() {
    const kontrol = [[{ v: 'Proje kontrolü', s: 'b' }]];
    const ch = S.model.checks; if (ch) {
      ch.summary.forEach(t => kontrol.push([t]));
      (S.model.plans || []).forEach(pl => kontrol.push([`${pl.name}: ${odaSayisi(pl)} oda, döşeme kotu ${fmtKot(pl.kot)}, kat yüksekliği ${pl.H ? fmt(pl.H) + ' m (' + pl.Hsrc + ')' : 'bulunamadı'}`]));
      const sec = (title, arr) => { if (arr.length) { kontrol.push([]); kontrol.push([{ v: title, s: 'b' }]); arr.forEach(t => kontrol.push([{ v: typeof t === 'string' ? t : t.text, s: 'dt' }])); } };
      sec('Aracın kendi sonucunu denetimi (bakılması gereken yer aracın okumasıdır)', (S.res && S.res.denetim) || []); sec('Kat adedi', ch.katIssues || []); sec('Akslar', ch.axisIssues); sec('Mahal numaraları', ch.codeIssues); sec('Yazılı alan ile hesaplanan alan farklı, nedeni bulunamadı', ch.areaIssues); sec('Elle değiştirilmiş ölçü yazıları', ch.dimIssues); sec('Ölçü çizgisi ile oda kenarı farklı', ch.roomDimIssues || []);
      const sec2 = (title, arr) => { if (arr && arr.length) { kontrol.push([]); kontrol.push([{ v: title, s: 'b' }]); arr.forEach(t => kontrol.push([typeof t === 'string' ? t : t.text])); } }, gz = gezginSatir(); sec2('Hayali gezgin (içeride kapıdan kapıya, dışarıda bina çevresinde)', gz.iyi); if (gz.kotu.length) gz.kotu.forEach(t => kontrol.push([{ v: t, s: 'dt' }]));
      sec2('Projedeki yazı hatalı görünüyor, metraj çizimden alındı', ch.areaYazi); sec2('Yazılı alanla fark var ama nedeni bulundu', ch.areaNeden);
    }
    return kontrol;
  }
  function katSatir() {
    const kontrol = [];
    { const B = S.model.birlesik, D = S.dosyaDenetim || []; if (B && (B.kat.filter(k => k.bagli).length > 1 || D.length)) {
      kontrol.push([]); kontrol.push([{ v: 'Katlar üst üste denetimi', s: 'b' }]); B.hiza.filter(q => q.iyi).forEach(q => kontrol.push([`${q.alt} ↔ ${q.ust}: ${q.kolonN ? `${q.kolonN} kolonun ${q.kolon} tanesi tam üst üste` : `duvarların %${Math.round(q.oran * 100)} kadarı üst üste`}`]));
      if (!B.bulgu.length) kontrol.push(['Katlar arasında uyumsuzluk bulunmadı.']); B.bulgu.forEach(b => kontrol.push([b.onem > 1 ? { v: b.metin, s: 'dt' } : b.metin]));
      D.forEach(d => { kontrol.push([]); kontrol.push([{ v: `Mimari ile statik: ${d.m.dosya} ile ${d.s.dosya}`, s: 'b' }]); d.hiza.forEach(q => kontrol.push([`${q.alt} ↔ ${q.ust}: ${q.kolonN} kolonun ${q.kolon} tanesi aynı yerde`])); d.bulgu.forEach(b => kontrol.push([{ v: b.metin, s: 'dt' }])); if (!d.bulgu.length) kontrol.push(['Mimari ile statikte kolon yerleri ve kesitleri aynı.']); }); } }
    return kontrol;
  }
  /** Excel sayfası: danışmanın bulguları ve metrajda ayrı satırı olmayan kalemler. */
  const danisSatir = () => { const D = S.danis; if (!D || (!D.bulgu.length && !D.toplam.length)) return []; const R = [['Önem', 'Konu', 'Açıklama', 'Öneri', 'Kaynak ve madde'].map(v => ({ v, s: 'h' }))], AD = { 3: 'Önemli', 2: 'Bakılması iyi olur' };
    D.bulgu.map(b => ({ b, o: danisOnem(b, D) })).sort((p, q) => q.o - p.o).forEach(({ b, o }) => R.push([o === 3 ? { v: 'Önemli', s: 'dt' } : AD[o] || 'Bilgi', b.baslik + '.', b.metin, b.cozum || '', danisDayanak(b, D)])); if (R.length === 1) R.push(['', 'Sorun bulunmadı.', '', '', '']);
    const ek = D.toplam.filter(t => DANIS_KALEM.test(t.kalem)), dos = D.toplam.filter(t => DANIS_DOSEME.test(t.kalem)); for (const [ad, K] of [['Metrajda ayrı satırı olmayan kalemler', ek], ['Döşeme kaplaması türüne göre', dos.length > 1 ? dos : []]]) if (K.length) { R.push([], ['', { v: ad, s: 'b' }]); K.forEach(t => R.push(['', t.kalem, num(t.miktar), t.birim === 'm' ? 'mtül' : t.birim])); }
    return R; };
  /** Geliştirme kaydı: hata listesi, okunan sonuç ve kullanıcının düzeltmeleri. Çizimin kendisi ayrıca saklandığı için oda köşeleri yazılmaz. */
  window.__metrajKayit = () => {
    const m = S.model; if (!m) return null; const duz = L => L.map(r => r[0]).filter(c => c !== undefined && c !== '').map(c => typeof c === 'string' ? { t: c } : c.s === 'dt' ? { t: c.v, k: 1 } : { t: c.v, b: 1 }), y2 = v => v > 0 ? Math.round(v * 100) / 100 : v, kat = new Map((m.plans || []).map(p => [p.id, p.name]));
    // sürüm ve bütçe de saklanır: aynı çizimin iki yüklemesi arasında fiyat değişirse nedeni bulunabilsin
    const para2 = (() => { try { const C2 = costCalc(), B = butceCalc(C2), t = v => Math.round(v || 0); return { olculen: t(C2.genel), bina: B ? t(B.bina) : undefined, butce: B ? t(B.toplam) : undefined, alan: B && B.g ? y2(B.g.alan) : undefined, elleFiyat: C2.rows.filter(r => r.elle).length, satir: B ? B.satir.map(q => [q.k, t(q.tutar)]) : undefined }; } catch (_) { return undefined; } })();
    const kontrol = duz(kontrolSatir()).concat(duz(katSatir())), K = kapanisKat(), gz = GEZ.acik && GEZ.dosya === S.fileName && GEZ.acik.bulgu ? GEZ.acik.bulgu() : null;
    return {
      surum: VER.replace('?v=', ''), maliyet: para2,
      ozet: { tur: S.tur ? S.tur.ad : '', mod: m.mode, oda: m.rooms.length, kat: (m.plans || []).length, kapi: (m.doors || []).length, pencere: (m.windows || []).length, hata: kontrol.filter(q => q.k).length, uyumsuz: m.rooms.filter(r => r.drawnArea > 0 && r.areaVerdict !== 'eksen' && Math.abs(r.area - (r.nisPay || 0) - r.drawnArea) > 0.03 * r.drawnArea).length },
      kontrol, kapanis: K ? kapanisNotlar(K) : [], gezinti: gz, uyari: m.warnings || [], birim: S.unit, katlar: (m.plans || []).map(p => ({ ad: p.name, kot: p.kot, H: p.H, nereden: p.Hsrc, oda: p.rooms.length })),
      odalar: m.rooms.slice(0, 3000).map(r => ({ ad: r.autoName, kat: kat.get(r.plan) || '', alan: y2(r.area), yazi: r.drawnArea || undefined, cevre: y2(r.perim), not: r.note || undefined, tahmin: r.tahmin ? r.tahmin.tur : undefined })),
      danisman: S.danis ? S.danis.bulgu.slice(0, 60).map(b => ({ id: b.id, onem: b.onem, metin: b.metin })) : undefined, roller: S.roles, ayar: workState(), dil: window.MetrajDil ? window.MetrajDil.dil : 'tr', ulke: S.ulke, ulkeOkuma: S.ulkeBilgi || undefined, tarih: new Date().toISOString() };
  };
  function renderChecks() {
    const box = $('#kontrol');
    const ch = S.model.checks;
    if (!ch || !(S.model.plans || []).length) { box.innerHTML = ''; return; }
    const li = (arr, cls) => arr.map(t => `<li class="${cls}">${escH(typeof t === 'string' ? t : t.text)}</li>`).join('');
    const rdi = ch.roomDimIssues || []; const katI = ch.katIssues || [], den = (S.res && S.res.denetim) || [], bad = den.length + katI.length + ch.axisIssues.length + ch.codeIssues.length + ch.areaIssues.length + ch.dimIssues.length + rdi.length;
    box.innerHTML = `<div class="kontrol"><h3>Proje kontrolü ${bad ? `· ${bad} nokta kontrol edilmeli` : '· sorun bulunmadı'}</h3>
      <ul>${li(ch.summary, 'good')}${(S.model.plans || []).map(pl => `<li class="good">${escH(pl.name)}: ${odaSayisi(pl)} oda${pl.kot !== null ? ', döşeme kotu ' + fmtKot(pl.kot) : ''}${pl.H ? ', kat yüksekliği ' + fmt(pl.H) + ' m' : ''}</li>`).join('')}</ul>
      ${den.length ? `<strong>Aracın kendi sonucunu denetimi (bakılması gereken yer aracın okumasıdır)</strong><ul>${li(den, 'bad')}</ul>` : ''}
      ${katI.length ? `<strong>Kat adedi</strong><ul>${li(katI, 'bad')}</ul>` : ''}
      ${ch.axisIssues.length ? `<strong>Akslar</strong><ul>${li(ch.axisIssues, 'bad')}</ul>` : ''}
      ${ch.codeIssues.length ? `<strong>Mahal numaraları</strong><ul>${li(ch.codeIssues, 'bad')}</ul>` : ''}
      ${ch.areaIssues.length ? `<strong>Yazılı alan ile hesaplanan alan farklı, nedeni bulunamadı</strong><ul>${li(ch.areaIssues, 'bad')}</ul>` : ''}
      ${rdi.length ? `<strong>Ölçü çizgisi ile oda kenarı farklı</strong><ul>${li(rdi.slice(0, 30), 'bad')}${rdi.length > 30 ? `<li>… ve ${rdi.length - 30} oda daha</li>` : ''}</ul>` : ''}
      ${gezginHtml()}
      ${(ch.areaYazi || []).length ? `<details><summary>Projedeki yazı hatalı görünüyor, metraj çizimden alındı (${ch.areaYazi.length})</summary><ul>${li(ch.areaYazi, '')}</ul></details>` : ''}
      ${(ch.areaNeden || []).length ? `<details><summary>Yazılı alanla fark var ama nedeni bulundu (${ch.areaNeden.length})</summary><ul>${li(ch.areaNeden, 'good')}</ul></details>` : ''}
      ${ch.dimIssues.length ? `<strong>Elle değiştirilmiş ölçü yazıları</strong><ul>${li(ch.dimIssues.slice(0, 30), 'bad')}${ch.dimIssues.length > 30 ? `<li>… ve ${ch.dimIssues.length - 30} ölçü daha</li>` : ''}</ul>` : ''}
    </div>`;
  }

  // ---------------- katlar üst üste: 3 boyutlu denetim, mimari ile statiğin karşılaştırması ----------------
  const OTURUM = []; // bu oturumda açılan dosyaların katları (yalnız kolon yerleri); mimari ve statik ayrı dosyalardaysa karşılaştırmak için
  const K3 = { aci: 35, ara: 1 };
  function oturumaEkle() {
    const B = S.model && S.model.birlesik; if (!B || !B.kat.some(k => k.kolon.length >= 4)) return;
    const k = { dosya: S.fileName, tur: B.tur, kat: B.kat.map(q => ({ id: q.id, ad: q.ad, kot: q.kot, kotTahmin: q.kotTahmin, H: q.H, kolon: q.kolon, uzun: q.uzun, L: [], oda: [] })) };
    // kat sayısı: adı okunan katlar bir kez, adsız planlar ayrı ayrı; çatı katı statikte çoğu zaman ayrı pafta olmadığı için sayılmaz
    { const kt = window.MetrajMekan.katlar, ad = new Set(), adsiz = []; const L = B.tur === 'mimari' ? S.model.plans.filter(p => !p.cati && !p.kopyaOf && p.rooms.length >= 2) : B.kat; for (const p of L) { const t = p.title || p.ad || '', z = kt(t).filter(x => x !== 'C'); if (z.length) z.forEach(x => ad.add(x)); else if (!/CATI/.test(C.norm(t))) adsiz.push(p.name || p.ad || ''); } k.sayi = { ad: [...ad], adsiz }; }
    const i = OTURUM.findIndex(o => o.dosya === k.dosya); if (i >= 0) OTURUM[i] = k; else OTURUM.push(k);
  }
  /** Mimari ve statik dosyalardan aynı binaya ait olanlar: kolonların çoğu üst üste geliyorsa aynı binadır. */
  function dosyaKarsilastir() {
    const B = window.MetrajBirlesik, son = []; if (!B) return son;
    for (const m of OTURUM) if (m.tur === 'mimari') for (const s of OTURUM) if (s.tur === 'statik') {
      const r = B.karsilastir(m.kat.map(k => Object.assign({}, k, { kolon: k.kolon.map(z => Object.assign({}, z)) })), s.kat); const iyi = r.hiza.filter(h => h.kolon >= 6 && h.kolon >= 0.6 * h.kolonN || h.kolon >= 4 && h.kolon === h.kolonN);
      if (!iyi.length) continue; const bulgu = r.bulgu.filter(b => iyi.some(h => h.alt === b.kat)), a = m.sayi, b = s.sayi;
      if (a && b && b.ad.length && !b.adsiz.length) { const f = a.ad.filter(x => !b.ad.includes(x)), nM = a.ad.length + a.adsiz.length; if (nM > b.ad.length && (a.adsiz.length || f.length > 1)) bulgu.unshift({ tip: 'kat-sayisi', onem: 3, metin: `Mimaride ${nM} kat sayıldı, statikte ${b.ad.length} kat var.${a.adsiz.length ? ` Fazla görünen plan: ${a.adsiz.join(', ')}.` : ''} Fazla plan kat değilse katman tablosundan çıkarın; alan ve bütçe ona göre düşer.` }); }
      son.push({ m, s, hiza: iyi, bulgu }); }
    return son;
  }
  function kat3B(B) {
    const K = B.kat.filter(k => k.bagli); if (K.length < 2) return '';
    const rm = new Map(); S.model.rooms.forEach(r => { if (!r.off && r.pts && r.pts.length > 2) { if (!rm.has(r.plan)) rm.set(r.plan, []); rm.get(r.plan).push(r); } });
    const yer3 = (k, q) => { const p = k.don ? window.MetrajBirlesik.yere(k, q) : { x: q.x - k.ox, y: q.y - k.oy }; return [p.x, p.y]; };
    const kt = K.map(k => ({ k, P: (rm.get(k.id) || []).map(r => ({ r, p: r.pts.map(q => yer3(k, q)) })), C: k.kolon.map(z => [...yer3(k, z), k.don % 2 ? z.h : z.w, k.don % 2 ? z.w : z.h]) }));
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; const gen = (x, y) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
    kt.forEach(q => { q.P.forEach(o => o.p.forEach(p => gen(p[0], p[1]))); q.C.forEach(c => gen(c[0], c[1])); }); if (!(x1 > x0)) return '';
    const a = K3.aci * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), mx = (x0 + x1) / 2, my = (y0 + y1) / 2, R = Math.hypot(x1 - x0, y1 - y0), W = 680, sc = (W - 40) / R, EG = 0.45;
    // kat aralığı: gerçek kot farkı, katlar birbirini örtmesin diye açılır
    const altta = i => { const j = window.MetrajBirlesik ? window.MetrajBirlesik.altKat(K, i) : i - 1; return j; }, z = [0]; for (let i = 1; i < K.length; i++) { const j = altta(i); z.push(j < 0 ? 0 : z[j] + Math.max(2.5, Math.min(6, K[i].kot - K[j].kot || 3)) * sc * K3.ara * Math.max(1, 0.3 * R / 3.2 / Math.sqrt(K.length))); }
    const top = Math.max(...z), Hh = R * sc * EG + top + 40, Y0 = Hh - 20 - R * sc * EG / 2;
    const pr = (x, y, h) => { const u = x - mx, v = y - my; return (W / 2 + (u * ca - v * sa) * sc).toFixed(1) + ',' + (Y0 - (u * sa + v * ca) * sc * EG - h).toFixed(1); };
    let g = '';
    const isaret = []; (B.bulgu || []).forEach((b, i) => (b.yer || []).slice(0, 20).forEach(q => { const j = kt.findIndex(o => q.x > o.k.b.x0 - 1 && q.x < o.k.b.x1 + 1 && q.y > o.k.b.y0 - 1 && q.y < o.k.b.y1 + 1); if (j >= 0) isaret.push({ j, x: yer3(kt[j].k, q)[0], y: yer3(kt[j].k, q)[1], onem: b.onem, i }); }));
    kt.forEach((q, i) => {
      if (i) g += '<g stroke="#0f766e" stroke-width=".8" opacity=".45">' + q.C.map(c => { const ai = altta(i); if (ai < 0) return ''; const e = kt[ai].C.find(d => Math.abs(d[0] - c[0]) < 0.6 && Math.abs(d[1] - c[1]) < 0.6); if (!e) return ''; const p = pr(e[0], e[1], z[ai]).split(','), r = pr(c[0], c[1], z[i]).split(','); return `<line x1="${p[0]}" y1="${p[1]}" x2="${r[0]}" y2="${r[1]}"/>`; }).join('') + '</g>';
      g += '<g fill="#eef4ff" fill-opacity=".82" stroke="#64748b" stroke-width=".6">' + q.P.map(o => `<polygon points="${o.p.map(p => pr(p[0], p[1], z[i])).join(' ')}"${o.r.boslukTur || (o.r.tahmin && o.r.tahmin.bosluk) ? ' fill="#fde68a"' : ''}><title>${escH(o.r.autoName || '')}</title></polygon>`).join('') + '</g>';
      g += '<g fill="#0f766e">' + q.C.map(c => `<polygon points="${[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(e => pr(c[0] + e[0] * c[2] / 2, c[1] + e[1] * c[3] / 2, z[i])).join(' ')}"/>`).join('') + '</g>';
      g += isaret.filter(m => m.j === i).map(m => { const p = pr(m.x, m.y, z[i]).split(','); return `<circle cx="${p[0]}" cy="${p[1]}" r="${m.onem > 1 ? 6 : 4}" fill="${m.onem > 2 ? '#dc2626' : m.onem > 1 ? '#ea580c' : '#ca8a04'}" stroke="#fff" stroke-width="1.5" data-bul="${m.i}" style="cursor:pointer"/>`; }).join('');
      g += `<text x="6" y="${(Y0 - z[i]).toFixed(1)}" font-size="12" fill="#334155" stroke="#fff" stroke-width="3" paint-order="stroke">${escH(q.k.ad.slice(0, 26))}</text>`; });
    return `<svg viewBox="0 0 ${W} ${Hh.toFixed(0)}" role="img" aria-label="Katlar üst üste, 3 boyutlu görünüm" style="width:100%;max-height:560px">${g}</svg>`;
  }
  function bulguGoster(b) { const y = (b.yer || []).slice(); if (!y.length) return; S.hl = { ad: 'denetim', pts: y }; renderHighlight(); const q = C.bbox(y); zoomTo([{ x: q.x0 - 4, y: q.y0 - 4 }, { x: q.x1 + 4, y: q.y1 + 4 }]); planEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  function renderBirlesik() {
    const box = $('#katBindir'); if (!box) return; const B = S.model && S.model.birlesik; const D = dosyaKarsilastir().filter(d => d.m.dosya === S.fileName || d.s.dosya === S.fileName); S.dosyaDenetim = D;
    const n = B ? B.kat.filter(k => k.bagli).length : 0; if (!B || (n < 2 && !D.length)) { box.innerHTML = ''; return; }
    const uy = B.bulgu.filter(b => b.onem > 1), bil = B.bulgu.filter(b => b.onem < 2), nd = D.reduce((a, d) => a + d.bulgu.length, 0), tum = uy.length + nd;
    const li = (b, i, sinif, h) => `<li class="${sinif}">${escH(b.metin)}${b.tahmin ? ' <small>(mekân adı tahmin)</small>' : ''}${(b.yer || []).length ? ` <button type="button" class="linklike" data-${h}="${i}">planda göster</button>` : ''}</li>`;
    let h = `<div class="kontrol"><h3>Katlar üst üste ${tum ? `· ${tum} nokta kontrol edilmeli` : '· uyumsuzluk bulunmadı'}</h3>`;
    if (n > 1) { const hz = B.hiza.filter(q => q.iyi), kk = hz.reduce((a, q) => a + q.kolon, 0), kn = hz.reduce((a, q) => a + q.kolonN, 0);
      h += `<p class="hint">${n} kat, ${kn ? 'ortak kolonlarından' : 'ortak duvarlarından'} üst üste oturtuldu${kn ? ` (${kn} kolonun ${kk} tanesi tam üst üste)` : ''}. Yeşil çizgiler alttaki kolonla üstteki kolonu bağlar; kırmızı ve turuncu noktalar tutmayan yerlerdir.</p><div id="kat3b">${kat3B(B)}</div>
      <div class="kat3b-ayar"><label>Çevir <input type="range" id="k3aci" min="0" max="355" step="5" value="${K3.aci}"></label> <label>Kat arası <input type="range" id="k3ara" min="0.4" max="2.4" step="0.1" value="${K3.ara}"></label> <button type="button" class="btn small" id="k3gez">Binanın içinde gez</button></div>`; }
    if (uy.length) h += `<ul>${B.bulgu.map((b, i) => b.onem > 1 ? li(b, i, 'bad', 'bul') : '').join('')}</ul>`;
    if (bil.length) h += `<details${uy.length ? '' : ' open'}><summary>Katlar arasındaki farklar (${bil.length})</summary><ul>${B.bulgu.map((b, i) => b.onem < 2 ? li(b, i, '', 'bul') : '').join('')}</ul></details>`;
    D.forEach((d, j) => { h += `<strong>Mimari ile statik karşılaştırması</strong><p class="hint">${escH(d.m.dosya)} ile ${escH(d.s.dosya)}: ${d.hiza.map(q => `${escH(q.alt)} ↔ ${escH(q.ust)}, ${q.kolonN} kolonun ${q.kolon} tanesi aynı yerde`).join('; ')}.</p>${d.bulgu.length ? `<ul>${d.bulgu.map((b, i) => li({ metin: b.metin, yer: d.m.dosya === S.fileName ? b.yer : b.yerS }, j + ':' + i, 'bad', 'dos')).join('')}</ul>` : '<ul><li class="good">Mimari ile statikte kolon yerleri ve kesitleri aynı.</li></ul>'}`; });
    if (!D.length && n > 1) h += `<p class="hint">${B.tur === 'statik' ? 'Mimari projeyi' : 'Statik projeyi'} de yüklerseniz ikisinin kolonları karşılaştırılır.</p>`;
    box.innerHTML = h + '</div>';
    const ciz = () => { const k = $('#kat3b'); if (k) { k.innerHTML = kat3B(B); k.querySelectorAll('[data-bul]').forEach(e => e.addEventListener('click', () => bulguGoster(B.bulgu[+e.dataset.bul]))); } };
    if ($('#k3gez')) $('#k3gez').addEventListener('click', gezeGit);
    const ac = $('#k3aci'), ar = $('#k3ara'); if (ac) { ac.addEventListener('input', () => { K3.aci = +ac.value; ciz(); }); ar.addEventListener('input', () => { K3.ara = +ar.value; ciz(); }); }
    box.querySelectorAll('[data-bul]').forEach(e => e.addEventListener('click', () => bulguGoster(B.bulgu[+e.dataset.bul])));
    box.querySelectorAll('[data-dos]').forEach(e => e.addEventListener('click', () => { const [j, i] = e.dataset.dos.split(':').map(Number), d = D[j], b = d.bulgu[i]; bulguGoster({ yer: d.m.dosya === S.fileName ? b.yer : b.yerS }); }));
  }

  // ---------------- proje danışmanı ----------------
  const DANIS_KALEM = /^(Mermer eşik|Korkuluk|Merdiven korkuluğu|Pencere korkuluğu)$/, DANIS_DOSEME = /^Döşeme: /;
  const DURUM_NOT = { ikincil: 'Kesin sınır değildir: resmî metinden okunamadı.', uygulama: 'Yaygın uygulamadır, yasal sınır değildir.', belirsiz: 'Doğrulanmadı, bilgi içindir.' };
  let danisSira = 0;
  /** Danışman hesaptan sonra arka planda çalışır; metraj onu beklemez. */
  async function danisCalistir() {
    const my = ++danisSira, box = $('#danisman'); S.danis = null; if (box) box.innerHTML = ''; if (!S.model || !box) return;
    try { const r = await ENG.danis({ ulke: S.ulke || 'tr', roles: S.roles, dosya: S.fileName, ayar: { H: S.H, t: S.t, doorH: S.doorH, winH: S.winH, fayansH: S.fayansH || 0 } }); if (my !== danisSira) return; S.danis = r; renderDanis(); renderYasal(); }
    catch (_) { /* danışman çalışmazsa metraj etkilenmez */ }
  }
  const DANIS_CAPRAZ = /^(konsol-balkonsuz|balkon-konsolsuz|saft-kalipta-yok|kolon-kapida)$/; // iki projenin birbirini tutmaması sınır değil çelişkidir, önemi düşürülmez
  /** Türkiye'de her bulgunun kaynağı ve maddesi (atif-tr.js); öbür ülkelerde kuralın kendi kaynağı. */
  const danisAtif = (b, D) => D.ulke === 'tr' && window.MetrajAtif && window.MetrajAtif.tr ? window.MetrajAtif.tr.bul(b.id) : [];
  const danisDayanak = (b, D) => { const A = danisAtif(b, D); if (A.length) return A.map(a => `${a.ad}, ${a.madde}: ${a.ozet}.`).join(' '); const k = D.kural[b.kural]; if (!k) return ''; return [k.kaynak ? `${k.kaynak}${k.madde ? `, madde ${k.madde}` : ''}.` : '', DANIS_CAPRAZ.test(b.id) ? '' : DURUM_NOT[k.durum] || ''].filter(Boolean).join(' '); };
  const danisDayanakH = (b, D) => { const A = danisAtif(b, D); if (!A.length) { const d = danisDayanak(b, D); return d ? `<br><small class="atif">Kaynak: ${escH(d)}</small>` : ''; } return `<br><small class="atif">Kaynak: ${A.map(a => { const n = escH(`${a.ad}, ${a.madde}`); return `${a.url ? `<a href="${escH(a.url)}" target="_blank" rel="noopener">${n}</a>` : n} <span>(${escH(a.ozet)})</span>`; }).join('; ')}</small>`; };
  /** Resmî metinden okunamayan bir sınır "önemli" diye gösterilmez. */
  const danisOnem = (b, D) => { const k = D.kural[b.kural]; return k && k.durum && k.durum !== 'metin' && !DANIS_CAPRAZ.test(b.id) && !danisAtif(b, D).length ? Math.min(b.onem, 1) : b.onem; };
  function renderDanis() {
    const box = $('#danisman'), D = S.danis; if (!box) return; if (!D || (!D.bulgu.length && !D.toplam.length && !D.capraz)) { box.innerHTML = ''; return; }
    const L = D.bulgu.map((b, i) => ({ b, i, o: danisOnem(b, D) })), n3 = L.filter(q => q.o === 3).length, n2 = L.filter(q => q.o === 2).length, bil = L.filter(q => q.o < 2);
    const li = q => { return `<li class="${q.o === 3 ? 'bad' : ''}"><b>${escH(q.b.baslik)}.</b> <span>${escH(q.b.metin)}</span>${q.b.cozum ? ` <span>${escH(q.b.cozum)}</span>` : ''}${q.b.yer.length && !D.statik ? ` <button type="button" class="linklike" data-dan="${q.i}">planda göster</button>` : ''}${danisDayanakH(q.b, D)}</li>`; };
    let h = `<div class="kontrol"><h3>Proje danışmanı ${n3 + n2 ? `· ${n3 + n2} noktaya bakılmalı` : '· sorun bulunmadı'}</h3><p class="hint">Çizimi bir proje uzmanı gibi okur: çizimin kendi içindeki çelişkiler, ${D.ulke === 'tr' ? 'Türkiye’deki yönetmelik sınırları' : D.ulkeOzet ? 'seçilen ülkenin özet kaynaklardan alınan yasal sınırları' : 'yönetmelik sınırları (bu ülke için henüz eklenmedi)'} ve statik de yüklüyse iki projenin uyumu. ${D.ulke === 'tr' ? 'Her maddenin altında kaynağı ve madde numarası yazar; belediyenizin kendi imar yönetmeliği varsa ona da bakın. ' : ''}Metraj sayılarını değiştirmez; son söz projeyi yapanındır.</p>`;
    if (D.capraz > 0) h += `<p class="hint">${escH(D.mimari)} ile ${escH(D.statikAd)} kolonlarından üst üste oturtuldu (${D.capraz} kat).</p>`; else if (D.capraz < 0) h += `<p class="hint">${escH(D.mimari)} ile ${escH(D.statikAd)} kolonlarından üst üste oturmadı; iki proje karşılaştırılamadı. İki ayrı binanın dosyalarıysa bu olağandır.</p>`;
    for (const [o, ad] of [[3, 'Önemli'], [2, 'Bakılması iyi olur']]) { const Q = L.filter(q => q.o === o); if (Q.length) h += `<strong>${ad} (${Q.length})</strong><ul>${Q.map(li).join('')}</ul>`; }
    if (bil.length) h += `<details><summary>Bilgi (${bil.length})</summary><ul>${bil.map(li).join('')}</ul></details>`;
    const ek = D.toplam.filter(t => DANIS_KALEM.test(t.kalem)), dos = D.toplam.filter(t => DANIS_DOSEME.test(t.kalem)), tablo = K => `<div class="tablewrap"><table><tbody>${K.map(t => `<tr><td>${escH(t.kalem)}</td><td class="n">${fmt(t.miktar)}</td><td>${t.birim === 'm' ? 'mtül' : escH(t.birim)}</td></tr>`).join('')}</tbody></table></div>`;
    if (ek.length) h += `<strong>Metrajda ayrı satırı olmayan kalemler</strong>${tablo(ek)}<p class="hint">Eşik: ıslak hacim, balkon ve daire kapılarının altı. Korkuluk: balkonun açık kenarları. Ön keşif içindir.</p>`;
    if (dos.length > 1) h += `<details><summary>Döşeme kaplaması türüne göre (${dos.length})</summary>${tablo(dos)}<p class="hint">Çizimde kaplama yazıyorsa o, yazmıyorsa odanın türüne göre yaygın kaplama alındı. Şartnameniz farklıysa ona göre değiştirin.</p></details>`;
    box.innerHTML = h + '</div>'; box.querySelectorAll('[data-dan]').forEach(e => e.addEventListener('click', () => bulguGoster(D.bulgu[+e.dataset.dan])));
  }

  /** Bu mimariye oturan statik yüklüyse kolon ve perde ölçüleri ondan alınır: iki proje farklıysa taşıyıcıda statik geçerlidir.
   *  Temel ve su basman planında bodrum perdeleri de çizili olduğundan kat kolonu oradan alınmaz. Dönüş: kat → kolonlar */
  function statikKolonlar() { const M = new Map(); M.dosya = ''; try { for (const q of dosyaKarsilastir()) if (q.m.dosya === S.fileName) for (const h of q.hiza) { const k = q.s.kat.find(x => x.id === h.ustId && x.ad === h.ust); if (k && k.kolon.length && !M.has(h.altId) && !/TEMEL|SU ?BASMAN/i.test(k.ad)) { M.set(h.altId, k.kolon); M.dosya = q.s.dosya; } } } catch (e) { console.warn(e); } return M; }

  /** Merdivenler ve kolonlar: kat kat adet, basamak mtülü, kaplama; kolonda kesit, beton ve kalıp ön keşfi. */
  function renderMerdKol() {
    const box = $('#merdKol'); if (!box) return; const M = S.model && C.merdivenKolon ? C.merdivenKolon(S.model, { H: S.H, t: S.t, plans: S.planOv, statikKolon: statikKolonlar() }) : null; S.merdKol = M; if (!M || (!M.merdiven.length && !M.kolon.length)) { box.innerHTML = ''; return; }
    const top = (L, k) => L.reduce((a, q) => a + q[k], 0), n = v => `<td class="n">${fmt(v)}</td>`; let h = '<div class="kontrol"><h3>Merdivenler ve kolonlar</h3>';
    if (M.merdiven.length) h += `<div class="tablewrap"><table><thead><tr><th>Merdiven</th><th>Yeri</th><th class="n">Basamak</th><th class="n">Genişlik (m)</th><th class="n">Rıht (cm)</th><th class="n">Basamak (mtül)</th><th class="n">Kaplama (m²)</th></tr></thead><tbody>${M.merdiven.map(m => `<tr><td>${escH(m.kat)}${m.adet > 1 ? ` (×${m.adet})` : ''}</td><td>${m.oda ? escH(m.oda) : 'dışarıda'}</td><td class="n">${m.basamak}</td>${n(m.en)}<td class="n">${fmt(m.riht * 100, 1)}</td>${n(m.mtul)}${n(m.kaplama)}</tr>`).join('')}<tr class="strong"><td>Hepsi</td><td></td><td></td><td></td><td></td>${n(top(M.merdiven, 'mtul'))}${n(top(M.merdiven, 'kaplama'))}</tr></tbody></table></div><p class="hint">Kaplama = basamakların üstü (ara sahanlık dahil) + rıhtlar. Bu alan holün döşemesinden ayrıdır.</p>`;
    if (M.kolon.length) h += `<div class="tablewrap"><table><thead><tr><th>Kolon ve perde</th><th class="n">Adet</th><th class="n">Kesit alanı (m²)</th><th class="n">Kat yüksekliği (m)</th><th class="n">Beton (m³)</th><th class="n">Kalıp (m²)</th><th>En çok görülen kesitler</th></tr></thead><tbody>${M.kolon.map(k => `<tr><td>${escH(k.kat)}${k.adet > 1 ? ` (×${k.adet})` : ''}</td><td class="n">${k.n}</td>${n(k.alan)}${n(k.H)}${n(k.beton)}${n(k.kalip)}<td class="note">${k.kesit.slice(0, 5).map(q => `${q.ad} ×${q.n}`).join(', ')}</td></tr>`).join('')}<tr class="strong"><td>Hepsi</td><td class="n">${top(M.kolon, 'n')}</td><td></td><td></td>${n(top(M.kolon, 'beton'))}${n(top(M.kolon, 'kalip'))}<td></td></tr></tbody></table></div><p class="hint">${M.kolon.some(k => k.statik) ? 'Kolon ve perde ölçüleri yüklediğiniz statik projeden alındı; iki proje farklıysa taşıyıcıda statik geçerlidir;' : 'Kolonlar mimari plandaki kesitlerden okundu;'} beton = kesit × kat yüksekliği, kalıp = çevre × (kat yüksekliği − döşeme). Ön keşif içindir, kesin beton ve demir metrajı statik projeden çıkar.</p>`;
    box.innerHTML = h + '</div>';
  }

  // ---------------- 3 boyutlu gezinti ----------------
  const GEZ = { acik: null, dosya: '', zaman: 0 };
  function gezSahne() {
    const ad = new Map(((S.res && S.res.rooms) || []).map(r => [r.key, r])), D = S.draw;
    return MetrajGez.sahne(MetrajGez.veri(S.model, { draw: D ? { ox: D.ox, oy: D.oy, k: kU(), layers: D.layers.filter(L => S.roles[L.layer] !== 'ignore_all') } : null, kapiH: S.doorH, penH: S.winH, catiEgim: S.catiEgim, katH: id => { const p = (S.model.plans || []).find(p => p.id === id); return (S.planOv[id] && S.planOv[id].H) || (p && p.H) || S.H; }, fmt, ad: r => (ad.get(r.key) || {}).name || r.autoName, h: r => (ad.get(r.key) || {}).h || 0 }));
  }
  /** Çizimdeki dolap, lavabo, yatak gibi eşyalar: gezinti ilk açıldığında bir kez istenir. */
  function gezEsya() { const m = S.model; if (!m) return Promise.resolve([]); if (!m._esya) m._esya = ENG.esya({ roles: S.roles }).catch(() => { m._esya = null; return []; }); return m._esya; }
  function gezKur(tam) {
    const durum = GEZ.acik && GEZ.dosya === S.fileName ? GEZ.acik.durum() : null; if (GEZ.acik) { GEZ.acik.kapat(); GEZ.acik = null; }
    let sah = []; try { sah = gezSahne(); } catch (e) { console.error(e); } if (!sah.length) { $('#gez').innerHTML = '<p class="hint">Bu çizimde gezilecek oda bulunamadı.</p>'; return; }
    const metraj = () => { const E = [], K = S.res.kalip, T = S.res.tesisat; if (K && K.totals) K.totals.forEach(t => { if (t.beton > 0) E.push({ grup: 'Kalıp planı', ad: t.tip + ' betonu', birim: 'm³', v: t.beton }); }); if (T) T.satir.filter(s => s.tanim).slice(0, 60).forEach(s => E.push({ grup: 'Mekanik ve elektrik', ad: s.ad, birim: s.birim === 'adet' ? 'adet' : 'mtül', v: s.birim === 'adet' ? tesMiktar(s) : s.toplam || 0 })); return MetrajGez.kalemler(S.model, S.res, { doorH: S.doorH, winH: S.winH, fayansH: S.fayansH || 0, cm: cmT, cati: S.res.cati ? catiTopla(S.res.cati.planlar.filter(c => !c.doubt)) : [], ek: E, yuzey: S.duzelt ? S.duzelt.yuzey : [] }); };
    GEZ.acik = MetrajGez.kur($('#gez'), sah, { fmt, metraj, fiyat: gezFiyat, tam: v => fmt(Math.round(v), 0), esc: escH, t: x => (window.MetrajDil ? MetrajDil.t(x) : x), kat: durum ? durum.kat : -1, goz: durum, duzelt: duzeltApi, dzAy: durum ? durum.dzAy : null, esya: gezEsya, esyaAc: durum ? durum.esya : null }); GEZ.dosya = S.fileName; $('#gezAc').textContent = 'Kapat'; if (durum && durum.duz) { const yer = $('#gez .gez-sahne'); if (yer) yer.focus({ preventScroll: true }); } if (durum && durum.kip === 'kus') GEZ.acik.kipSec('kus', durum.tum); if (tam || (durum && durum.tam)) GEZ.acik.tam(true); duyur('degisti');
  }
  /** 3 boyutlu listedeki kalemin parası: maliyet tablosundaki aynı satırdan. Kapı ve pencerede çizelge satırlarının, mahal listesine giden kalemlerde o kaplamaların toplamı bölünür. */
  let GF = null;
  function gezFiyat(q) {
    if (!S.res) return null; if (!GF) GF = costCalc(); const R = GF.rows, p = para().replace(/[ ()]/g, '') || ''; if (!p) return null;
    const son = (L, m, ad) => { const t = L.reduce((a, r) => a + r.tutar, 0); return t > 0 && m > 0 ? { f: t / m, t, ad, para: p } : null; };
    const tek = q.grup === 'Mahal listesi' ? R.find(r => r.key === 'Mahal listesi|' + q.ad) : R.find(r => r.kalem === q.ad && (r.src === q.grup || (q.grup === 'Mekanik ve elektrik' && r.src === 'Mekanik ve elektrik')));
    if (tek) { if (tek.tutar > 0) return { f: tek.tutar / q.v, t: tek.tutar, ad: tek.elle ? 'sizin fiyatınız' : tek.ortAd, para: p };
      const T = [[/^Zemin alanı/, 'doseme'], [/^Tavan alanı/, 'tavan'], [/^Süpürgelik$/, 'supurgelik'], [/^Duvar boyası/, 'duvar', false], [/^Duvar seramiği/, 'duvar', true]].find(e => e[0].test(q.ad)); if (T && /mahal listesinde/.test(tek.yok)) { const L = R.filter(r => r.src === 'Mahal listesi' && r.tur === T[1] && r.tutar > 0 && (T[2] === undefined || /SERAMIK|FAYANS|KARO|PORSELEN|GRANIT/.test(duzAd(r.tip)) === T[2])), m = L.reduce((a, r) => a + r.miktar, 0), x = son(L, m, 'mahal listesindeki kaplamaların ortalaması'); if (x) return { f: x.f, t: x.f * q.v, ad: x.ad, para: p }; }
      return { f: 0, t: 0, yok: tek.yok, para: p }; }
    if (/^(Kapı|Pencere)$/.test(q.ad)) { const L = R.filter(r => r.src === 'Doğrama' && r.kalem.startsWith(q.ad + ' ')), n = L.reduce((a, r) => a + ((r.ops.find(o => o[0] === 'adet') || [0, 0])[1]), 0), x = son(L, n, 'çizelgedeki ölçülerin ortalaması'); if (x) return { f: x.f, t: x.f * q.v, ad: x.ad, para: p }; }
    return { f: 0, t: 0, yok: '', para: p };
  }
  function gezAcKapat(ac) { if (GEZ.acik && !ac) { GEZ.acik.kapat(); GEZ.acik = null; $('#gezAc').textContent = 'İçinde gez'; } else if (!GEZ.acik) gezKur(false); }
  function renderGez() {
    const k = $('#gezKart'); if (!k) return; const var_ = !!(window.MetrajGez && S.model && (S.model.plans || []).length && S.model.rooms.some(r => r.pts && r.pts.length > 2)); k.classList.toggle('hidden', !var_); $('#gezGit').classList.toggle('hidden', !var_);
    if (GEZ.acik && (!var_ || GEZ.dosya !== S.fileName)) gezAcKapat(false); else if (GEZ.acik) gezKur(false);
  }
  $('#gezAc').addEventListener('click', () => gezAcKapat(!GEZ.acik));
  function gezeGit() { gezAcKapat(true); $('#gezKart').scrollIntoView({ behavior: 'smooth', block: 'start' }); if (GEZ.acik) GEZ.acik.odakla(); }
  $('#gezGit').addEventListener('click', gezeGit);

  // ---------------- oda çizimi (ölçülü kroki) ----------------
  function simplifyPoly(pts) {
    let a = pts.slice();
    if (a.length > 2 && Math.hypot(a[0].x - a[a.length - 1].x, a[0].y - a[a.length - 1].y) < 1e-6) a.pop();
    let changed = true;
    while (changed && a.length > 3) {
      changed = false;
      for (let i = 0; i < a.length; i++) {
        const p = a[(i - 1 + a.length) % a.length], q = a[i], r = a[(i + 1) % a.length];
        const l1 = Math.hypot(q.x - p.x, q.y - p.y), l2 = Math.hypot(r.x - q.x, r.y - q.y);
        const cross = Math.abs((q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x));
        if (l1 < 0.02 || (l1 * l2 > 0 && cross / (l1 * l2) < 0.01)) { a.splice(i, 1); changed = true; break; }
      }
    }
    return a;
  }
  function roomSketch(r) {
    let pts = simplifyPoly(r.pts);
    if (C.polyArea(pts) < 0) pts = pts.slice().reverse();
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const W = 520, Hh = 330, m = 46;
    const sc = Math.min((W - 2 * m) / Math.max(x1 - x0, 0.1), (Hh - 2 * m) / Math.max(y1 - y0, 0.1));
    const ox = (W - (x1 - x0) * sc) / 2, oy = (Hh - (y1 - y0) * sc) / 2;
    const X = p => ox + (p.x - x0) * sc, Y = p => Hh - oy - (p.y - y0) * sc;
    let g = `<polygon points="${pts.map(p => X(p).toFixed(1) + ',' + Y(p).toFixed(1)).join(' ')}" fill="#eef4ff" stroke="#1f2937" stroke-width="1.5"/>`;
    const n = pts.length;
    const minL = n > 14 ? 0.5 : 0.25;
    // ölçü yazıları: uzun kenardan başlayarak yerleştir; çakışan yazıyı dışa ve kenar boyunca kaydır, yer yoksa atla
    const labs = [];
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      const L = Math.hypot(b.x - a.x, b.y - a.y);
      if (L >= minL) labs.push({ a, b, L });
    }
    labs.sort((p, q) => q.L - p.L);
    const placed = [], skipped = [];
    const hit = (A, B) => A.x0 < B.x1 && B.x0 < A.x1 && A.y0 < B.y1 && B.y0 < A.y1;
    for (const { a, b, L } of labs) {
      const ax = X(a), ay = Y(a), bx = X(b), by = Y(b);
      const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1;
      const ux = dx / l, uy = dy / l;
      // dışa dönük normal (ekranda y aşağı; saat yönü tersi poligon ekranda saat yönü)
      let nx = -dy / l, ny = dx / l;
      // yazıyı her zaman oda dışına koy: kenar ortasından biraz ötedeki nokta odanın içindeyse yönü çevir
      const tx = (ax + bx) / 2 + nx * 3, ty = (ay + by) / 2 + ny * 3;
      const inside = C.inPoly({ x: x0 + (tx - ox) / sc, y: y0 + (Hh - oy - ty) / sc }, pts);
      if (!inside) { nx = -nx; ny = -ny; }
      let ang = Math.atan2(dy, dx) * 180 / Math.PI;
      if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
      const txt = fmt(L), tw = txt.length * 6.2 + 4, th = 13;
      const ca = Math.abs(Math.cos(ang * Math.PI / 180)), sa = Math.abs(Math.sin(ang * Math.PI / 180));
      const bw = ca * tw + sa * th, bh = sa * tw + ca * th;
      let ok = null;
      for (const off of [12, 24, 36]) {
        for (const sl of [0, 0.7, -0.7]) {
          const mx = (ax + bx) / 2 - nx * off + ux * sl * tw, my = (ay + by) / 2 - ny * off + uy * sl * tw;
          const box = { x0: mx - bw / 2, x1: mx + bw / 2, y0: my - bh / 2, y1: my + bh / 2 };
          if (box.x0 < 0 || box.x1 > W || box.y0 < 16 || box.y1 > Hh - 14) continue;
          if (placed.some(p => hit(p, box))) continue;
          ok = { mx, my, box }; break;
        }
        if (ok) break;
      }
      if (!ok) { skipped.push(L); continue; }
      placed.push(ok.box);
      const { mx, my } = ok;
      g += `<text class="dimt" x="${mx.toFixed(1)}" y="${my.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" transform="rotate(${ang.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)})">${txt}</text>`;
    }
    // kapı ve pencereler: en yakın kenara izdüşüm
    const mark = (o, cls) => {
      let best = null, bd = Infinity;
      for (let i = 0; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % n];
        const vx = b.x - a.x, vy = b.y - a.y, L2 = vx * vx + vy * vy;
        if (!L2) continue;
        let t = ((o.mid.x - a.x) * vx + (o.mid.y - a.y) * vy) / L2; t = Math.max(0, Math.min(1, t));
        const px = a.x + vx * t, py = a.y + vy * t, d = Math.hypot(o.mid.x - px, o.mid.y - py);
        if (d < bd) { bd = d; best = { a, b, t, L: Math.sqrt(L2) }; }
      }
      if (!best) return '';
      const hw = Math.min(o.w / 2 / best.L, 0.5);
      const t0 = Math.max(0, best.t - hw), t1 = Math.min(1, best.t + hw);
      const P = t => ({ x: best.a.x + (best.b.x - best.a.x) * t, y: best.a.y + (best.b.y - best.a.y) * t });
      const p0 = P(t0), p1 = P(t1);
      return `<line class="${cls}" x1="${X(p0).toFixed(1)}" y1="${Y(p0).toFixed(1)}" x2="${X(p1).toFixed(1)}" y2="${Y(p1).toFixed(1)}"><title>${escH((o.code ? (o.yerelKod || o.code) + ' ' : '') + fmt(o.w) + (o.h ? ' × ' + fmt(o.h) : '') + ' m')}</title></line>`;
    };
    r.doors.forEach(d => { g += mark(d, 'door'); });
    r.wins.forEach(w => { g += mark(w, 'win'); });
    const ip = C.interiorPoint(pts);
    const nm = r.name.length > 26 ? r.name.slice(0, 25) + '…' : r.name;
    g += `<text class="nm" x="${X(ip).toFixed(1)}" y="${(Y(ip) - 4).toFixed(1)}" text-anchor="middle">${escH(nm)}</text>`;
    g += `<text class="ar" x="${X(ip).toFixed(1)}" y="${(Y(ip) + 11).toFixed(1)}" text-anchor="middle">${fmt(r.area)} m²</text>`;
    g += `<text class="sz" x="${W / 2}" y="${Hh - 4}" text-anchor="middle">dış ölçüler ${fmt(x1 - x0)} × ${fmt(y1 - y0)} m · çevre ${fmt(r.perim)} m · duvar yüksekliği ${fmt(r.h)} m</text>`;
    if (skipped.length) g += `<text class="sz" x="${W - 6}" y="13" text-anchor="end">yer olmadığı için yazılmayan kısa kenarlar: ${skipped.slice(0, 6).map(v => fmt(v)).join(', ')}${skipped.length > 6 ? ' …' : ''} m</text>`;
    g += `<g class="leg"><line class="door" x1="6" y1="10" x2="20" y2="10"/><text x="24" y="13">kapı</text><line class="win" x1="56" y1="10" x2="70" y2="10"/><text x="74" y="13">pencere</text></g>`;
    return `<svg viewBox="0 0 ${W} ${Hh}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escH(r.name)} ölçülü çizimi">${g}</svg>`;
  }

  // ---------------- plan ----------------
  // Çizim <canvas> üzerine çizilir (milyonlarca çizgi de akıcı kalır); odalar, etiketler
  // ve elle ölçümler üstteki SVG katmanındadır. Koordinatlar metre, y yukarı.
  const planEl = $('#plan');
  function svgEl(tag, attrs) { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; }
  const P = p => `${+p.x.toFixed(3)},${+(-p.y).toFixed(3)}`;
  const kU = () => C.UNITS[S.unit] || 1;
  // ---- yüklenen projeler arasında yana geçiş: öbür projenin çizimine yalnız bakılır, açık projenin metrajı ve ölçümleri değişmez
  const gC = () => S.bak ? S.bak.c : S, gk = () => S.bak ? S.bak.c.k : kU();
  const CIZIM_SINIR = (navigator.deviceMemory && navigator.deviceMemory < 4) || /Android|iPhone|iPad/i.test(navigator.userAgent || '') ? 60e6 : 220e6;
  /** Açık dosyanın çizimi listedeki satırında kalır; bellek dolarsa en eski çizim bırakılır (sekmesi durur, basılınca dosya yeniden açılır). */
  function cizimSakla() {
    const k = S.kimlik && S.draw && TOPLU.liste.find(x => x.id === S.kimlik); if (!k) return; const b = S.draw.layers.reduce((t, L) => t + L.segs.byteLength, 0) + ((S.extras && S.extras.texts) || []).length * 200;
    k.cizim = { draw: S.draw, extras: S.extras, roles: S.roles, k: kU(), b, no: ++TOPLU.cizNo || (TOPLU.cizNo = 1) }; const L = TOPLU.liste.filter(x => x.cizim && x !== k).sort((p, q) => p.cizim.no - q.cizim.no); let t = L.reduce((a, x) => a + x.cizim.b, b); for (const x of L) { if (t <= CIZIM_SINIR) break; t -= x.cizim.b; x.cizim = null; }
  }
  /** Bir projedeki noktanın öbür projedeki yeri: mimari ile statik kolonlarından üst üste oturmuşsa bilinir. ust: katın döşemesi yerine tavanındaki kalıp planı. */
  function yerEsle(a, b, p, ust, kat) {
    const m = mimariMi(a) ? a : mimariMi(b) ? b : null, s = m === a ? b : a; if (!m || !s || !statikMi(s)) return null; const q = (m.okuma > s.okuma ? m : s), o = q === m ? s : m, L = [q, o].map(x => ((x.iliski || []).find(e => e.id === (x === m ? s : m).id) || {}).yer).find(y => y && y.length); if (!L) return null;
    const ic = (k, p, d) => k && p.x > k.x0 - d && p.x < k.x1 + d && p.y > k.y0 - d && p.y < k.y1 + d;
    if (a === m) { const e = L.find(e => ic(e.kutu, p, 3)); if (!e) return null; const h = (ust ? e.ust || e.sec : e.sec || e.ust); return { x: p.x + h.dx, y: p.y + h.dy, kat: e.kat, plan: h.ad, iki: !!(e.sec && e.ust), ust: h === e.ust }; }
    const son = []; for (const e of L) for (const h of [e.sec, e.ust]) if (h && ic(h.kutu, p, 3)) son.push({ x: p.x - h.dx, y: p.y - h.dy, kat: e.kat, plan: h.ad, iki: false }); return son.find(q => q.kat === kat) || son[0] || null;
  }
  const kisaAd = ad => String(ad).replace(/\.[a-z0-9]{2,4}$/i, '');
  function projeSekCiz() {
    const E = $('#projeSek'); if (!E) return; const H = TOPLU.liste.filter(k => !k.is && k.durum === 'tamam'), ben = H.find(k => k.id === S.kimlik), ayni = (a, b) => { const m = mimariMi(a) ? a : b, s = m === a ? b : a; if (!mimariMi(m) || !statikMi(s)) return false; const q = bag(m, s); return !!(q && q.kat > 0); }, L = ben ? H.filter(k => k === ben || k.parti === ben.parti || ayni(k, ben)) : [], on = S.bak ? S.bak.id : S.kimlik; E.classList.toggle('hidden', L.length < 2 || !ben); if (L.length < 2 || !ben) { E.innerHTML = ''; return; }
    const e = S.bak && S.bak.es;
    E.innerHTML = L.slice().sort((a, b) => a.no - b.no).map(k => `<button type="button" role="tab" aria-selected="${k.id === on}" tabindex="${k.id === on ? 0 : -1}" data-sek="${k.no}" title="${escH(k.ad)}"><b>${escH(k.turAd || 'Proje')}</b><span data-cevirme>${escH(kisaAd(k.ad))}</span></button>`).join('')
      + (S.bak ? `<p class="hint">${e ? `<span>İki projede aynı yer gösteriliyor:</span> <b data-cevirme>${escH(e.kat)} ↔ ${escH(e.plan)}</b>. ` : ''}<span>Bu projeye yalnız bakıyorsunuz; ölçüm ve metraj açık olan projede kalır.</span>${e && e.iki ? ` <button type="button" class="linklike" id="sekUst">${e.ust ? 'Bu katın döşemesini göster' : 'Bu katın tavanını göster'}</button>` : ''} <button type="button" class="linklike" id="sekAc">Bu projeyi aç</button></p>` : '');
    E.querySelectorAll('[data-sek]').forEach(b => { b.onclick = () => sekSec(L.find(k => k.no === +b.dataset.sek)); b.onkeydown = ev => { const y = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0; if (!y) return; ev.preventDefault(); const T = [...E.querySelectorAll('[data-sek]')], n = T[(T.indexOf(b) + y + T.length) % T.length].dataset.sek; sekSec(L.find(k => k.no === +n)); const f = E.querySelector(`[data-sek="${n}"]`); if (f) f.focus(); }; });
    const u = $('#sekUst'); if (u) u.onclick = () => sekSec(L.find(k => k.id === S.bak.id), !e.ust); const a = $('#sekAc'); if (a) a.onclick = () => { const k = L.find(k => k.id === S.bak.id); if (k) ac(k); };
  }
  /** Plan ekranında başka bir projeye geçer. Bakılan yer ve yakınlık korunur: iki proje oturuyorsa aynı köşe açılır. */
  function sekSec(k, ust) {
    if (!k) return; const L = TOPLU.liste, ben = L.find(x => x.id === S.kimlik), onceki = S.bak ? L.find(x => x.id === S.bak.id) : ben; if (!ben || (k === onceki && ust === undefined)) return; if (k !== ben && !k.cizim) { if (!TOPLU.calisiyor) ac(k); return; }
    cizimSakla(); const v = S.view, orta = v && { x: v.cx, y: -v.cy }, kat = S.bak && S.bak.es ? S.bak.es.kat : ''; let es = null, yeni = null; if (ust !== undefined && S.bak && S.bak.ilk) { es = yerEsle(ben, k, S.bak.ilk, ust); if (es) yeni = { cx: es.x, cy: -es.y, s: v.s }; } else if (orta && onceki && onceki !== k) { es = yerEsle(onceki, k, orta, false, kat); if (es) yeni = { cx: es.x, cy: -es.y, s: v.s }; }
    if (k === ben) { const g = S.bak ? S.bak.gor : null; S.bak = null; S.view = yeni || g; } else { const im = es && S.hl && S.hl.pts && onceki === ben ? S.hl.pts.slice(0, 200).map(p => yerEsle(ben, k, p, ust)).filter(q => q && q.plan === es.plan) : ust !== undefined && S.hl && S.hl.pts ? S.hl.pts.slice(0, 200).map(p => yerEsle(ben, k, p, ust)).filter(q => q && es && q.plan === es.plan) : [];
      S.bak = { id: k.id, c: k.cizim, es, im, ilk: ust !== undefined && S.bak ? S.bak.ilk : onceki === ben ? orta : null, gor: S.bak ? S.bak.gor : v }; S.view = yeni; if (tool !== 'pan') setTool('pan'); }
    bakUygula(); if (!S.view) fit(); applyView();
  }
  function bakUygula() {
    cache = null; lastInteract = 0; planEl.classList.toggle('bakis', !!S.bak); $('#aracNot').classList.toggle('hidden', !!S.bak); document.querySelectorAll('[data-arac]').forEach(b => { b.disabled = !!S.bak && b.dataset.arac !== 'pan'; });
    const svg = planEl.querySelector('svg'); if (svg) { let g = svg.querySelector('#bakIm'); if (!g) svg.appendChild(g = svgEl('g', { id: 'bakIm' })); g.innerHTML = ''; if (S.bak) S.bak.im.forEach(p => g.appendChild(svgEl('circle', { class: 'hl', cx: p.x, cy: -p.y, r: 1 }))); } projeSekCiz();
  }
  /** Açık projeye döner (metraj, ölçüm ya da uyarı planda bir yer gösterecekse). */
  function bakKapat() { if (!S.bak) return; S.view = S.bak.gor; S.bak = null; bakUygula(); }
  const layerCls = l => { const r = gC().roles[l] || 'auto'; return (r === 'wall' || r === 'window' || r === 'door' || r === 'room') ? 'wall' : r === 'ignore' ? 'dim' : 'geo'; };

  function renderPlan() {
    bakKapat(); const m = S.model;
    planEl.innerHTML = '';
    const cv = document.createElement('canvas');
    cv.className = 'cizim';
    planEl.appendChild(cv);
    const svg = svgEl('svg', { xmlns: 'http://www.w3.org/2000/svg' });
    const roomsG = svgEl('g', { id: 'odaKatmani' });
    const cizOda = m.rooms.filter(r => !r.tekrar), selA = String(S.sel || '').split('#')[0]; // aynı paftayı gösteren katların odaları bir kez çizilir
    cizOda.forEach(r => {
      const pg = svgEl('polygon', { class: 'room' + (selA === r.key ? ' sel' : ''), points: r.pts.map(P).join(' '), fill: S.colorOf[r.key], stroke: S.colorOf[r.key], 'data-key': r.key });
      roomsG.appendChild(pg);
    });
    svg.appendChild(roomsG);
    // ayrı mahal olmayan merdivenler (hol, dükkan içinde): basamakları gösterilir, yeri okunur
    const merG = svgEl('g', { id: 'icMerdiven' }), merAd = [];
    { const odaOf = new Map(m.rooms.map(r => [String(r.key).split('#')[0], r])), cizili = new Set(cizOda.map(r => r.plan)); (m.merdivenler || []).forEach(x => { if (!x.oda || !(x.st || x.no >= 3) || !cizili.has(x.plan)) return; const r = odaOf.get(String(x.oda).split('#')[0]); if (!r || /merdiven/i.test(r.autoName || '')) return; const g = (x.basamak || []).filter((b, i) => x.basOda && x.basOda[i]); if (g.length < 3) return;
      g.forEach(b => merG.appendChild(svgEl('polygon', { class: 'icMer', points: b.map(P).join(' ') }))); let en = null, X = 0, Y = 0; g.forEach(b => b.forEach(q => { X += q.x / b.length / g.length; Y += q.y / b.length / g.length; })); g.forEach(b => { const q = { x: b.reduce((t, e) => t + e.x, 0) / b.length, y: b.reduce((t, e) => t + e.y, 0) / b.length }, u = Math.hypot(q.x - X, q.y - Y); if (!en || u < en.u) en = { u, q }; }); merAd.push({ q: en.q, plan: x.plan, a: x.icAlan || 4 }); }); }
    svg.appendChild(merG);
    const lblG = svgEl('g', { id: 'etiketler' });
    cizOda.forEach(r => lblG.appendChild(svgEl('text', { class: 'lbl' + (selA === r.key ? ' secili' : ''), x: r.ip.x, y: -r.ip.y, 'text-anchor': 'middle', 'data-key': r.key })));
    svg.appendChild(lblG);
    const merL = svgEl('g', { id: 'icMerdivenAdi' }); merAd.forEach(o => { const t = svgEl('text', { class: 'lbl icMerYazi', x: o.q.x, y: -o.q.y, 'text-anchor': 'middle', 'data-plan': o.plan, 'data-alan': o.a }); t.textContent = 'Merdiven'; merL.appendChild(t); }); svg.appendChild(merL);
    // uzaktan bakınca her planın üstünde kat adı; yaklaşınca yerini oda adları alır (declutter)
    const katG = svgEl('g', { id: 'katAdlari' });
    const katEt = (b, ad, alt, cls, id) => { const x = (b.x0 + b.x1) / 2, t = svgEl('text', { class: 'katAd ' + cls, x, y: -b.y1, 'text-anchor': 'middle', 'data-plan': id }); t._kutu = b; t._ad = ad; t.innerHTML = `<tspan x="${x}">${escH(ad)}</tspan><tspan class="a" x="${x}">${escH(alt)}</tspan>`; katG.appendChild(t); };
    { const say = new Map(); m.rooms.forEach(r => { if (r.off) return; const o = say.get(r.plan) || { n: 0, a: 0 }; o.n++; o.a += r.area; say.set(r.plan, o); });
      const grup = new Map(); (m.plans || []).filter(p => p.bbox && !p.kopyaOf).forEach(p => { const o = say.get(p.id); if (o) katEt(p.bbox, katKisa(p) , `${o.n} oda · ${fmt(o.a, 0)} m²`, 'kat', p.id); });
      (m.skippedViews || []).filter(v => v.bbox && v.turAd && v.tur !== 'tablo').slice(0, 80).forEach(v => katEt(v.bbox, v.tur === 'antetsiz' ? 'Antetsiz çizim' : v.turAd.charAt(0).toLocaleUpperCase('tr') + v.turAd.slice(1), 'kat sayılmadı', 'kat atlanan', '')); }
    svg.appendChild(katG);
    // dış duvardan kontrolde hiçbir odaya girmeyen yerler: kırmızı kesik çerçeve
    const artG = svgEl('g', { id: 'artanlar' });
    (m.plans || []).forEach(p => ((p.disKontrol && p.disKontrol.artan) || []).forEach(q => { const k = q.kutu; if (!k) return;
      artG.appendChild(svgEl('rect', { class: 'artan', x: k.x0, y: -k.y1, width: k.x1 - k.x0, height: k.y1 - k.y0 }));
      const t = svgEl('text', { class: 'lbl artanYazi', x: q.ip.x, y: -q.ip.y, 'text-anchor': 'middle' }); t.textContent = `Eksik? ${fmt(q.a)} m²`; artG.appendChild(t); }));
    svg.appendChild(artG);
    // uzaktan bakınca gizlenen oda adı, odanın üstüne gelince görünsün
    const odaLbl = (e, on) => {
      const pg = e.target.closest && e.target.closest('polygon.room');
      if (!pg) return;
      const t = lblG.querySelector(`text.lbl[data-key="${CSS.escape(pg.dataset.key)}"]`);
      if (!t) return;
      t.classList.toggle('acik', on);
      if (on) lblG.appendChild(t); // öbür yazıların üstünde dursun
    };
    roomsG.addEventListener('pointerover', e => odaLbl(e, true));
    roomsG.addEventListener('pointerout', e => odaLbl(e, false));
    svg.appendChild(svgEl('g', { id: 'vurgu' }));
    svg.appendChild(svgEl('g', { id: 'olcumler' }));
    svg.appendChild(svgEl('g', { id: 'cizgiTaslak' }));
    planEl.appendChild(svg);
    if (!S.view) fit();
    renderManualOnPlan();
    renderHighlight();
    bakUygula();
    applyView();
  }

  // görünüm: merkez (cx, cy) ve piksel başına birim (s); pencere boyutundan bağımsız
  const planSize = () => { const r = planEl.getBoundingClientRect(); return { W: Math.max(r.width, 50) || 800, H: Math.max(r.height, 50) || 500, r }; };
  function fit() {
    const m = S.model;
    let b = null;
    if (S.bak) { const k = gk(), d = S.bak.c.draw.box; b = { x0: d.x0 * k, x1: d.x1 * k, y0: d.y0 * k, y1: d.y1 * k }; }
    else if (m.rooms.length) {
      const xs = [], ys = [];
      m.rooms.forEach(r => { xs.push(r.bbox.x0, r.bbox.x1); ys.push(r.bbox.y0, r.bbox.y1); });
      b = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    } else if (S.draw) {
      const k = kU(), d = S.draw.box;
      b = { x0: d.x0 * k, x1: d.x1 * k, y0: d.y0 * k, y1: d.y1 * k };
    } else b = m.extent;
    const w = Math.max(b.x1 - b.x0, 1e-3), h = Math.max(b.y1 - b.y0, 1e-3);
    const { W, H } = planSize();
    S.view = { cx: (b.x0 + b.x1) / 2, cy: -(b.y0 + b.y1) / 2, s: Math.max(w / W, h / H) * 1.12 };
  }
  function applyView() {
    const svg = planEl.querySelector('svg');
    if (!svg || !S.view) return;
    const { W, H } = planSize();
    const { cx, cy, s } = S.view;
    svg.setAttribute('viewBox', `${cx - s * W / 2} ${cy - s * H / 2} ${s * W} ${s * H}`);
    const fs = s * 13;
    svg.querySelectorAll('.lbl').forEach(t => { t.style.fontSize = fs + 'px'; t.style.strokeWidth = fs * 0.25 + 'px'; t.querySelectorAll('tspan').forEach((x, i) => { if (i) x.setAttribute('dy', fs * 1.15); }); });
    if (!S.bak) declutter(svg, fs);
    svg.querySelectorAll('.mlbl').forEach(t => { t.style.fontSize = fs * 0.9 + 'px'; t.style.strokeWidth = fs * 0.22 + 'px'; });
    svg.querySelectorAll('circle.pt').forEach(c => c.setAttribute('r', s * 4));
    svg.querySelectorAll('circle.hl').forEach(c => c.setAttribute('r', s * 7));
    scheduleDraw();
  }
  /** Plan üstünde yazılacak kısa kat adı: "1. Kat Planı" → "1. kat"; birden çok kat tek paftadaysa sayısı da yazılır. */
  function katKisa(p) {
    let ad = String(p.katAd && p.katSay > 1 ? p.katAd : p.name || p.id).replace(/\s*plan(?:lar)?[ıi]\s*$/i, '').replace(/(\d)\s*\.\s*kat/gi, '$1. kat').replace(/\s+kat(ı|i)?$/i, m => m.toLocaleLowerCase('tr')).trim();
    if (p.blok && !ad.toLocaleUpperCase('tr').includes(p.blok)) ad = p.blok + ' ' + ad; return p.katSay > 1 ? `${ad} (×${p.katSay})` : ad;
  }
  // Uzaktan bakınca kat adları görünür, yaklaşınca oda adları. Üst üste binen oda adlarından küçük odanınki gizlenir (büyük oda önce).
  function declutter(svg, fs) {
    const px = S.view.s, uzak = new Set(), boyu = new Map(); // px: ekran pikseli başına metre
    S.model.rooms.forEach(r => { if (r.area < 3) return; const l = boyu.get(r.plan); if (l) l.push(r.area); else boyu.set(r.plan, [r.area]); });
    boyu.forEach((l, id) => { l.sort((a, b) => a - b); if (Math.sqrt(l[l.length >> 1]) / px < 34) uzak.add(id); }); // ortanca oda ekranda 34 pikselden küçükse adları okunmaz
    svg.querySelectorAll('text.katAd').forEach(t => { const b = t._kutu, w = (b.x1 - b.x0) / px, id = t.dataset.plan, at = !id, g = id ? uzak.has(id) : uzak.size > 0 && w >= 36 && w < 700; t.classList.toggle('gizli', !g); if (!g) return;
      const f = Math.max(at ? 8 : 10, Math.min(at ? 11 : 17, w * 1.15 / (Math.max(5, t._ad.length) * 0.56))) * px; t.style.fontSize = f + 'px'; t.style.strokeWidth = f * 0.28 + 'px';
      const T = t.querySelectorAll('tspan'), iki = w > 90; T[1].style.display = iki ? '' : 'none'; T[1].setAttribute('dy', f * 1.1); t.setAttribute('y', -b.y1 - f * (iki ? 1.5 : 0.45)); });
    const planOf = new Map(S.model.rooms.map(r => [r.key, r.plan]));
    svg.querySelectorAll('text.icMerYazi').forEach(t => t.classList.toggle('gizli', uzak.has(t.dataset.plan) || Math.sqrt(+t.dataset.alan) / px < 60));
    svg.querySelectorAll('text.artanYazi').forEach(t => t.classList.toggle('gizli', uzak.size > 0 && 34 * px > 1.2));
    const byKey = {};
    ((S.res && S.res.rooms) || []).forEach(r => { byKey[r.key] = r; });
    const L = [...svg.querySelectorAll('#etiketler text.lbl')].filter(t => { const u = uzak.has(planOf.get(t.dataset.key)); if (u) t.classList.add('gizli'); return !u; }).map(t => {
      const r = byKey[t.dataset.key] || {};
      const w = Math.max(String(r.name || '').length, 9) * fs * 0.6, x = +t.getAttribute('x'), y = +t.getAttribute('y');
      return { t, area: r.area || 0, x0: x - w / 2, x1: x + w / 2, y0: y - fs, y1: y + fs * 1.3 };
    }).sort((a, b) => b.area - a.area);
    const kept = [];
    for (const l of L) {
      const hit = kept.some(k => l.x0 < k.x1 && l.x1 > k.x0 && l.y0 < k.y1 && l.y1 > k.y0);
      l.t.classList.toggle('gizli', hit);
      if (!hit) kept.push(l);
    }
  }
  // Büyük çizimlerde kaydırma/yakınlaştırma sırasında son çizilen görüntü kaydırılıp ölçeklenir,
  // hareket bitince tam çizim yapılır; böylece milyonlarca çizgide de sayfa akıcı kalır.
  let drawQueued = false, lastInteract = 0, fullMs = 0, cache = null, settleT = 0;
  const interact = () => { lastInteract = performance.now(); };
  function scheduleDraw() { if (drawQueued) return; drawQueued = true; requestAnimationFrame(() => { drawQueued = false; drawCanvas(); }); }
  function drawCanvas() {
    const cv = planEl.querySelector('canvas.cizim');
    if (!cv || !gC().draw || !S.view) return;
    const { W, H } = planSize();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.round(W * dpr), ch = Math.round(H * dpr);
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; cache = null; }
    if (cache && fullMs > 30 && performance.now() - lastInteract < 140 && cache.w === cw && cache.h === ch) {
      const c0 = cache.v, v = S.view, r = c0.s / v.s;
      const ox = (c0.cx - v.cx + (v.s - c0.s) * W / 2) / v.s * dpr, oy = (c0.cy - v.cy + (v.s - c0.s) * H / 2) / v.s * dpr;
      const q = cv.getContext('2d');
      q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, cw, ch);
      q.setTransform(r, 0, 0, r, ox, oy); q.drawImage(cache.img, 0, 0);
      clearTimeout(settleT); settleT = setTimeout(scheduleDraw, 160);
      return;
    }
    const t0 = performance.now();
    fullDraw(cv, W, H, dpr, cw, ch);
    fullMs = performance.now() - t0;
    if (fullMs > 30) {
      if (!cache || cache.w !== cw || cache.h !== ch) { const img = document.createElement('canvas'); img.width = cw; img.height = ch; cache = { img, w: cw, h: ch }; }
      const q = cache.img.getContext('2d'); q.clearRect(0, 0, cw, ch); q.drawImage(cv, 0, 0);
      cache.v = Object.assign({}, S.view);
    }
  }
  function fullDraw(cv, W, H, dpr, cw, ch) {
    const ctx = cv.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    const { cx, cy, s } = S.view, k = gk(), D = gC().draw;
    // ekran = a·x + bx , −a·y + by  (x, y: çizim biriminde, orijine göre)
    const a = k / s * dpr, bx = (D.ox * k - (cx - s * W / 2)) / s * dpr, by = (-D.oy * k - (cy - s * H / 2)) / s * dpr;
    const showAll = $('#tumCizim').checked;
    const style = { dim: ['#c4ccd4', 1], geo: ['#7d8791', 1], wall: ['#1d2733', 1.4] };
    for (const cls of ['dim', 'geo', 'wall']) {
      if (!showAll && cls !== 'wall') continue;
      ctx.beginPath();
      let n = 0;
      for (const L of D.layers) {
        if (layerCls(L.layer) !== cls) continue;
        const g = L.segs, len = g.length;
        let px = NaN, py = NaN;
        for (let i = 0; i < len; i += 4) {
          const x1 = a * g[i] + bx, y1 = by - a * g[i + 1], x2 = a * g[i + 2] + bx, y2 = by - a * g[i + 3];
          if ((x1 < 0 && x2 < 0) || (x1 > cw && x2 > cw) || (y1 < 0 && y2 < 0) || (y1 > ch && y2 > ch)) { px = NaN; continue; }
          if (Math.abs(x1 - px) + Math.abs(y1 - py) < 0.5) {
            if (Math.abs(x2 - px) + Math.abs(y2 - py) < 0.8) continue; // piksel altı parça: atla
          } else ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2); px = x2; py = y2;
          if (++n > 60000) { ctx.strokeStyle = style[cls][0]; ctx.lineWidth = style[cls][1] * dpr; ctx.stroke(); ctx.beginPath(); n = 0; px = NaN; }
        }
      }
      ctx.strokeStyle = style[cls][0]; ctx.lineWidth = style[cls][1] * dpr; ctx.stroke();
    }
    drawTexts(ctx, a, bx, by, cw, ch, dpr, showAll);
  }
  function wrapLines(ctx, lines, maxW) {
    const out = [];
    for (const L of lines) {
      if (ctx.measureText(L).width <= maxW * 1.02) { out.push(L); continue; }
      let cur = '';
      for (const w of L.split(' ')) {
        const t = cur ? cur + ' ' + w : w;
        if (cur && ctx.measureText(t).width > maxW * 1.02) { out.push(cur); cur = w; } else cur = t;
      }
      if (cur) out.push(cur);
    }
    return out;
  }
  // Çizimdeki yazılar ve ölçü rakamları (TEXT, MTEXT, ATTRIB, ölçü yazısı)
  const TXT_COL = { wall: '#1d2733', geo: '#3f4a55', dim: '#5b6b7b' };
  function drawTexts(ctx, a, bx, by, cw, ch, dpr, showAll) {
    const X = gC().extras, T = X && X.texts;
    if (!T || !T.length || !$('#yazilar').checked) return;
    const D = gC().draw, minPx = 3.2 * dpr, maxPx = 400 * dpr;
    let drawn = 0;
    ctx.save();
    for (const t of T) {
      const hp = t.h * a;
      if (!(hp >= 0.7 * dpr) || hp > maxPx || !t.s) continue;
      const cls = layerCls(t.l);
      if (!showAll && cls !== 'wall') continue;
      const sx = a * (t.x - D.ox) + bx, sy = by - a * (t.y - D.oy);
      const lines = String(t.s).split('\n');
      const wmax = Math.max(1, Math.max.apply(null, lines.map(l => l.length)));
      const span = hp * wmax * 0.75 + hp * 1.6 * lines.length;
      if (sx < -span || sx > cw + span || sy < -span || sy > ch + span) continue;
      const al = t.a || [0, 0], fs = hp * 1.32, lh = hp * 1.6;
      ctx.setTransform(1, 0, 0, 1, sx, sy);
      if (t.r) ctx.rotate(-t.r * Math.PI / 180);
      if (t.k > 0 && t.k < 10) ctx.scale(t.k, 1); // TEXT genişlik katsayısı
      if (hp < minPx) {
        // okunamayacak kadar küçük: yerini gri bir çizgiyle göster (yakınlaşınca yazı belirir)
        const w = wmax * hp * 0.8, x0 = -w * (al[0] >= 0.75 ? 1 : al[0] >= 0.25 ? 0.5 : 0);
        const yb = al[1] >= 0.75 ? hp : al[1] >= 0.25 ? hp / 2 : 0;
        ctx.fillStyle = '#cfd6dd';
        ctx.fillRect(x0, yb - hp * lines.length * 1.2, w, Math.max(0.5 * dpr, hp * 0.7 * lines.length));
        if (++drawn > 20000) break;
        continue;
      }
      ctx.font = `${fs.toFixed(1)}px system-ui, -apple-system, "Segoe UI", Arial, sans-serif`;
      ctx.fillStyle = TXT_COL[cls] || TXT_COL.geo;
      ctx.textAlign = al[0] >= 0.75 ? 'right' : al[0] >= 0.25 ? 'center' : 'left';
      if (t.m) {
        // MTEXT: genişliğe göre satır sar, bağlama noktasına göre blok olarak yerleştir
        const out = t.w > 0 ? wrapLines(ctx, lines, t.w * a) : lines;
        const mlh = hp * (5 / 3) * (t.ls || 1), n = out.length, hb = hp + (n - 1) * mlh;
        const yb = al[1] >= 0.75 ? hp : al[1] >= 0.25 ? -hb / 2 + hp : -(n - 1) * mlh;
        ctx.textBaseline = 'alphabetic';
        for (let i = 0; i < n; i++) ctx.fillText(out[i], 0, yb + i * mlh);
        if (++drawn > 6000) break;
        continue;
      }
      ctx.textBaseline = al[1] >= 0.75 ? 'top' : al[1] >= 0.25 ? 'middle' : 'alphabetic';
      const n = lines.length;
      let y0 = al[1] >= 0.75 ? 0 : al[1] >= 0.25 ? -(n - 1) * lh / 2 : -(n - 1) * lh;
      for (let i = 0; i < n; i++) ctx.fillText(lines[i], 0, y0 + i * lh);
      if (++drawn > 6000) break;
    }
    ctx.restore();
  }
  function updatePlanLabels() {
    if (!S.res) return;
    const byKey = {};
    S.res.rooms.forEach(r => { byKey[r.key] = r; });
    planEl.querySelectorAll('text.lbl').forEach(t => {
      const r = byKey[t.dataset.key];
      if (!r) return;
      const x = t.getAttribute('x');
      t.innerHTML = `<tspan x="${x}">${escH(r.name)}</tspan><tspan class="a" x="${x}">${fmt(r.area)} m²</tspan>`;
    });
    planEl.querySelectorAll('polygon.room').forEach(pg => pg.classList.toggle('off', !!(byKey[pg.dataset.key] && byKey[pg.dataset.key].off)));
    applyView();
  }
  $('#sigdir').addEventListener('click', () => { fit(); applyView(); });
  $('#tumCizim').addEventListener('change', () => { lastInteract = 0; scheduleDraw(); });
  $('#yazilar').addEventListener('change', () => { lastInteract = 0; scheduleDraw(); });
  window.addEventListener('resize', () => applyView());

  // ekran ↔ dünya (metre, y yukarı)
  function toWorld(e) {
    const { W, H, r } = planSize(), v = S.view;
    return { x: v.cx + (e.clientX - r.left - W / 2) * v.s, y: -(v.cy + (e.clientY - r.top - H / 2) * v.s) };
  }
  // yakalama (12 piksel içinde): çizgi ucu ve kesişim önce, sonra orta nokta, en son çizginin üstü
  function snap(w, uygun) {
    if (!$('#yakala').checked || !S.draw) return w;
    const k = kU(), D = S.draw, tol = S.view.s * 12 / k, t2 = tol * tol;
    const qx = w.x / k - D.ox, qy = w.y / k - D.oy;
    let best = null, bd = Infinity;
    const put = (x, y, d, tur) => { if (d < bd && (!uygun || uygun((x + D.ox) * k, (y + D.oy) * k))) { bd = d; best = { x: (x + D.ox) * k, y: (y + D.oy) * k, tur }; } };
    const showAll = $('#tumCizim').checked;
    const yakin = []; // imlecin yakınından geçen çizgiler (kesişim ve üstünde yakalama için)
    for (const L of D.layers) {
      if (!showAll && layerCls(L.layer) !== 'wall') continue;
      const g = L.segs;
      for (let i = 0; i < g.length; i += 4) {
        const ax = g[i], ay = g[i + 1], bx = g[i + 2], by = g[i + 3];
        if ((ax < qx - tol && bx < qx - tol) || (ax > qx + tol && bx > qx + tol) || (ay < qy - tol && by < qy - tol) || (ay > qy + tol && by > qy + tol)) continue;
        let d = (ax - qx) ** 2 + (ay - qy) ** 2; if (d < t2) put(ax, ay, d, 'uç');
        d = (bx - qx) ** 2 + (by - qy) ** 2; if (d < t2) put(bx, by, d, 'uç');
        const vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy;
        if (L2 > 4 * t2) { const mx = ax + vx / 2, my = ay + vy / 2; d = (mx - qx) ** 2 + (my - qy) ** 2; if (d < t2) put(mx, my, d * 2.2 + t2 * .02, 'orta'); }
        if (L2 > 0) {
          const u = Math.max(0, Math.min(1, ((qx - ax) * vx + (qy - ay) * vy) / L2)), px = ax + u * vx, py = ay + u * vy;
          d = (px - qx) ** 2 + (py - qy) ** 2;
          if (d < t2 && yakin.length < 300) yakin.push([ax, ay, vx, vy, px, py, d]);
        }
      }
    }
    // kesişim: imlecin yakınındaki iki çizginin kesiştiği nokta
    for (let i = 0; i < yakin.length; i++) for (let j = i + 1; j < yakin.length; j++) {
      const [ax, ay, ux, uy] = yakin[i], [cx, cy, vx, vy] = yakin[j];
      const den = ux * vy - uy * vx;
      if (Math.abs(den) < 1e-9 * Math.hypot(ux, uy) * Math.hypot(vx, vy)) continue;
      const t = ((cx - ax) * vy - (cy - ay) * vx) / den, r = ((cx - ax) * uy - (cy - ay) * ux) / den;
      if (t < -1e-6 || t > 1 + 1e-6 || r < -1e-6 || r > 1 + 1e-6) continue;
      const x = ax + t * ux, y = ay + t * uy, d = (x - qx) ** 2 + (y - qy) ** 2;
      if (d < t2) put(x, y, d, 'kesişim');
    }
    // elle ölçüm noktaları da yakalanır
    for (const m of S.manual) for (const p of m.pts) { const d = ((p.x - w.x) / k) ** 2 + ((p.y - w.y) / k) ** 2; if (d < t2 && d < bd && (!uygun || uygun(p.x, p.y))) { bd = d; best = { x: p.x, y: p.y, tur: 'uç' }; } }
    if (!best) for (const s of yakin) put(s[4], s[5], s[6] * 6 + t2, 'üstünde');
    return best ? Object.assign(best, { snapped: true }) : w;
  }

  // ---------------- elle ölçüm (uzunluk, alan, adet) ----------------
  const TOOL_TXT = {
    pan: 'Sürükleyerek kaydırın, tekerlekle ya da telefonda iki parmakla yakınlaşın. Odaya tıklayınca metrajına gider.',
    len: 'Uzunluk: noktalara tıklayın, bitirmek için çift tıklayın, Enter ya da Bitir. Yeşil işaret yakalanan noktayı gösterir: kare uç, üçgen orta nokta, çarpı kesişim, daire çizginin üstü.',
    area: 'Alan: köşelere tıklayın, kapatmak için çift tıklayın ya da Enter. Boşluk düşmek için ölçümü listede "düş" yapın.',
    count: 'Adet: saymak istediğiniz her şeye tıklayın, bitince Enter. Aynı ada sahip sayımlar toplanır.',
    duvar: 'Duvar: aracın bulamadığı duvarı 3 noktayla ekleyin. Duvarın bir yüzünün iki ucuna, sonra karşı yüzüne tıklayın; kalınlık kendiliğinden çıkar. Aynı kalınlıkta sürdürmek için ilk yüz boyunca sonraki köşelere tıklayın, bitirmek için Enter ya da Bitir. Metrajda zaten sayılmış boy ikinci kez eklenmez.',
    _duzelt: ' Bir ölçümü düzeltmek için noktasını tutup sürükleyin.'
  };
  let tool = 'pan', draft = null;
  function setTool(t) {
    if (t !== 'pan') bakKapat();
    if (draft) finishDraft();
    tool = t;
    document.querySelectorAll('[data-arac]').forEach(b => b.classList.toggle('active', b.dataset.arac === t));
    planEl.classList.toggle('olcum', t !== 'pan');
    $('#aracNot').textContent = TOOL_TXT[t] + (t !== 'count' && S.manual && S.manual.length ? TOOL_TXT._duzelt : '');
  }
  document.querySelectorAll('[data-arac]').forEach(b => b.addEventListener('click', () => setTool(b.dataset.arac)));
  const TIP_AD = { len: 'Uzunluk', area: 'Alan', count: 'Adet', duvar: 'Duvar' };
  const BIRIM = { len: 'mtül', area: 'm²', count: 'adet', duvar: 'mtül' };
  const DUVAR_MAL = ['Tuğla', 'Bims blok', 'Gazbeton', 'Briket', 'Alçıpan bölme', 'Taş'];
  function mVal(m) {
    if (m.tip === 'len') { let L = 0; for (let i = 1; i < m.pts.length; i++) L += Math.hypot(m.pts[i].x - m.pts[i - 1].x, m.pts[i].y - m.pts[i - 1].y); return L; }
    if (m.tip === 'area') return m.pts.length >= 3 ? Math.abs(C.polyArea(m.pts)) : 0;
    if (m.tip === 'duvar') return m.t ? UC.sekil(m.pts, m.t, m.yan, m.kapali).len : 0;
    return m.pts.length;
  }
  function finishDraft() {
    const d = draft; draft = null;
    drawDraft(null);
    if (!d) return;
    if (d.tip === 'duvar') {
      if (d.pts.length < 2 || !d.t) return;
      const son = elleDuvar().pop(), n = elleDuvar().length + 1;
      S.manual.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), tip: 'duvar', ad: `${dilde('Duvar')} ${n}`, pts: d.pts, t: d.t, yan: d.yan, kapali: !!d.kapali, mat: son ? son.mat || '' : '', dus: false });
      duvarDegisti(); return;
    }
    if ((d.tip === 'len' && d.pts.length < 2) || (d.tip === 'area' && d.pts.length < 3) || !d.pts.length) return;
    const n = S.manual.filter(m => m.tip === d.tip).length + 1;
    S.manual.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), tip: d.tip, ad: `${dilde(TIP_AD[d.tip])} ${n}`, pts: d.pts, dus: false });
    save(); renderManual(); renderManualOnPlan(); applyView(); renderTotals(); renderCost();
  }
  const duvarYaz = (len, t) => `${fmt(len)} m × ${cmT(t)}`;
  /** Duvarın üçüncü noktası: ilk yüzün kendi çizgisine yakalanmaz (uzaktan bakınca 10 cm'lik duvarın iki yüzü iç içe görünür). */
  function duvarSnap(w) {
    if (!draft || draft.tip !== 'duvar' || draft.t || draft.pts.length !== 2) return snap(w);
    const [a, b] = draft.pts, L = Math.hypot(b.x - a.x, b.y - a.y) || 1, dik = (x, y) => ((x - a.x) * -(b.y - a.y) + (y - a.y) * (b.x - a.x)) / L, d0 = dik(w.x, w.y);
    const uygun = (x, y) => { const d = dik(x, y); return Math.abs(d) >= UC.EN_AZ && d * d0 >= 0; };
    if ($('#yakala').checked && S.draw) { // önce karşı yüz: duvara paralel, imlecin yanından geçen en yakın çizgi
      const k = kU(), D = S.draw, tol = S.view.s * 12, hep = $('#tumCizim').checked, vx = (b.x - a.x) / L, vy = (b.y - a.y) / L, s0 = (w.x - a.x) * vx + (w.y - a.y) * vy; let en = tol, dd = null;
      for (const l of D.layers) { if (!hep && layerCls(l.layer) !== 'wall') continue; const g = l.segs;
        for (let i = 0; i < g.length; i += 4) { const px = (g[i] + D.ox) * k, py = (g[i + 1] + D.oy) * k, qx = (g[i + 2] + D.ox) * k, qy = (g[i + 3] + D.oy) * k, d1 = dik(px, py), d2 = dik(qx, qy); if (Math.abs(d1 - d2) > 0.005 || Math.abs((d1 + d2) / 2 - d0) >= en || !uygun(px, py)) continue; const s1 = (px - a.x) * vx + (py - a.y) * vy, s2 = (qx - a.x) * vx + (qy - a.y) * vy; if (Math.abs(s1 - s2) < 0.1 || s0 < Math.min(s1, s2) - tol || s0 > Math.max(s1, s2) + tol) continue; en = Math.abs((d1 + d2) / 2 - d0); dd = (d1 + d2) / 2; } }
      if (dd !== null) return { x: w.x - (b.y - a.y) / L * (dd - d0), y: w.y + (b.x - a.x) / L * (dd - d0), tur: 'üstünde', snapped: true };
    }
    const p = snap(w, uygun); if (p.snapped) return p;
    const d = Math.round(d0 * 100) / 100, n = d - d0; return { x: w.x - (b.y - a.y) / L * n, y: w.y + (b.x - a.x) / L * n }; // karşı yüz çizilmemişse kalınlık tam santimetre
  }
  // duvar aracında bir tıklama: iki uç, karşı yüz (kalınlık), sonra aynı kalınlıkta sonraki köşeler
  function duvarTikla(p) {
    if (!draft) draft = { tip: 'duvar', pts: [], t: 0, yan: 1 };
    const P = draft.pts, uz = q => Math.hypot(q.x - p.x, q.y - p.y); draft.hata = '';
    if (P.length < 2) { if (P.length && uz(P[0]) < 0.05) draft.hata = 'İlk iki nokta aynı yerde. Duvarın öteki ucuna tıklayın.'; else P.push(p); }
    else if (!draft.t) { const d = UC.duvar(P[0], P[1], p); if (d.hata) draft.hata = d.hata; else { draft.t = d.t; draft.yan = d.yan; } }
    else if (P.length > 2 && uz(P[0]) < 0.05) { draft.kapali = true; finishDraft(); return; }
    else if (uz(P[P.length - 1]) >= 0.05) P.push(p);
    drawDraft(null);
  }
  // son adımı geri al: duvarda önce köşeler, sonra kalınlık, sonra uçlar
  function draftGeri() { if (draft.tip === 'duvar' && draft.t && draft.pts.length === 2) draft.t = 0; else draft.pts.pop(); draft.hata = ''; drawDraft(null); }
  function updateDraftBar() {
    const bar = $('#taslakBar');
    if (!bar) return;
    bar.classList.toggle('hidden', !draft);
    if (!draft) return;
    if (draft.tip === 'duvar') {
      const n = draft.pts.length;
      $('#taslakBilgi').textContent = draft.hata || (n < 1 ? 'Duvarın bir ucuna tıklayın.' : n < 2 ? 'Şimdi aynı yüzün öteki ucuna tıklayın.' : !draft.t ? 'Şimdi duvarın karşı yüzüne tıklayın.' : `Duvar: ${duvarYaz(mVal(draft), draft.t)}. Sonraki köşeye tıklayın ya da bitirin.`);
      $('#taslakGeri').disabled = !n; $('#taslakBitir').disabled = !draft.t; return;
    }
    const n = draft.pts.length, need = draft.tip === 'len' ? 2 : draft.tip === 'area' ? 3 : 1;
    const v = n >= need ? mVal({ tip: draft.tip, pts: draft.pts }) : null;
    $('#taslakBilgi').textContent = `${TIP_AD[draft.tip]}: ${n} nokta${v !== null ? ' · ' + (draft.tip === 'count' ? v : fmt(v)) + ' ' + BIRIM[draft.tip] : ''}`;
    $('#taslakGeri').disabled = !n; $('#taslakBitir').disabled = n < need;
  }
  function drawDraft(hover) {
    updateDraftBar();
    const g = planEl.querySelector('#cizgiTaslak');
    if (!g) return;
    g.innerHTML = '';
    if (!draft) return;
    const pts = draft.pts.concat(hover && draft.tip !== 'count' ? [hover] : []);
    if (draft.tip === 'duvar') duvarTaslak(g, hover);
    else if (draft.tip === 'count') pts.forEach(p => g.appendChild(svgEl('circle', { class: 'pt taslak', cx: p.x, cy: -p.y, r: S.view.s * 4 })));
    else if (pts.length) {
      g.appendChild(svgEl(draft.tip === 'area' ? 'polygon' : 'polyline', { class: 'olc taslak ' + draft.tip, points: pts.map(P).join(' ') }));
      pts.forEach(p => g.appendChild(svgEl('circle', { class: 'pt taslak', cx: p.x, cy: -p.y, r: S.view.s * 4 })));
      const v = mVal({ tip: draft.tip, pts });
      const last = pts[pts.length - 1];
      const t = svgEl('text', { class: 'mlbl', x: last.x, y: -last.y - S.view.s * 10 });
      t.textContent = `${fmt(v)} ${BIRIM[draft.tip]}`;
      t.style.fontSize = S.view.s * 12 + 'px'; t.style.strokeWidth = S.view.s * 3 + 'px';
      g.appendChild(t);
    }
    if (hover && hover.snapped) {
      const r = S.view.s * 7, x = hover.x, y = -hover.y;
      const mk = hover.tur === 'orta' ? svgEl('polygon', { class: 'snapmk', points: `${x},${y - r} ${x + r},${y + r * .8} ${x - r},${y + r * .8}` })
        : hover.tur === 'kesişim' ? svgEl('path', { class: 'snapmk', d: `M${x - r},${y - r}L${x + r},${y + r}M${x - r},${y + r}L${x + r},${y - r}` })
        : hover.tur === 'üstünde' ? svgEl('circle', { class: 'snapmk', cx: x, cy: y, r })
        : svgEl('rect', { class: 'snapmk', x: x - r, y: y - r, width: 2 * r, height: 2 * r });
      const tt = svgEl('title', {}); tt.textContent = hover.tur; mk.appendChild(tt);
      g.appendChild(mk);
    }
  }
  function duvarTaslak(g, hover) {
    const P = draft.pts, d = P.length === 2 && !draft.t && hover ? UC.duvar(P[0], P[1], hover) : null, t = draft.t || (d && !d.hata ? d.t : 0), yan = draft.t ? draft.yan : d ? d.yan : 1;
    const N = draft.t && hover && Math.hypot(hover.x - P[P.length - 1].x, hover.y - P[P.length - 1].y) >= 0.05 ? P.concat([hover]) : P;
    if (t) {
      const kapali = N.length > 3 && Math.hypot(N[0].x - N[N.length - 1].x, N[0].y - N[N.length - 1].y) < 0.05, s = UC.sekil(N, t, yan, kapali);
      s.cokgen.forEach(c => g.appendChild(svgEl('polygon', { class: 'olc taslak duvar', points: c.map(p => `${p.x},${-p.y}`).join(' ') })));
      const c = s.cokgen[s.cokgen.length - 1]; if (c) { const y = svgEl('text', { class: 'mlbl', x: (c[0].x + c[2].x) / 2, y: -(c[0].y + c[2].y) / 2 - S.view.s * 12, 'text-anchor': 'middle' }); y.textContent = duvarYaz(s.len, t); y.style.fontSize = S.view.s * 12 + 'px'; y.style.strokeWidth = S.view.s * 3 + 'px'; g.appendChild(y); }
    } else if (P.length + (hover ? 1 : 0) >= 2) g.appendChild(svgEl('polyline', { class: 'olc taslak len', points: (P.length < 2 ? P.concat([hover]) : P).map(p => `${p.x},${-p.y}`).join(' ') }));
    P.forEach(p => g.appendChild(svgEl('circle', { class: 'pt taslak', cx: p.x, cy: -p.y, r: S.view.s * 4 })));
  }
  function renderManualOnPlan() {
    const g = planEl.querySelector('#olcumler');
    if (!g) return;
    g.innerHTML = '';
    // 3 boyutluda eklenen (yeşil) ve çıkarılan (kırmızı) duvar, kapı ve pencere planda da görünür
    { const D = S.duzelt || DZM.bos(), dik = (m, ux, uy, w, t, c) => g.appendChild(svgEl('polygon', { class: 'olc duz ' + c, points: [[-w / 2, -t / 2], [w / 2, -t / 2], [w / 2, t / 2], [-w / 2, t / 2]].map(([s, n]) => P({ x: m.x + ux * s - uy * n, y: m.y + uy * s + ux * n })).join(' ') }));
      for (const q of D.acik) dik(q.mid, q.ux, q.uy, q.w, q.t, 'ek'); for (const q of D.duvarSil) { const L = Math.hypot(q.b.x - q.a.x, q.b.y - q.a.y); dik({ x: (q.a.x + q.b.x) / 2, y: (q.a.y + q.b.y) / 2 }, (q.b.x - q.a.x) / L, (q.b.y - q.a.y) / L, L, q.t, 'sil'); } for (const q of D.acikSil) dik({ x: q.x, y: q.y }, 1, 0, 0.3, 0.3, 'sil'); }
    for (const m of S.manual) {
      if (m.tip === 'count') m.pts.forEach(p => g.appendChild(svgEl('circle', { class: 'pt sayim', cx: p.x, cy: -p.y, r: 1 })));
      else if (m.tip === 'duvar') {
        const s = UC.sekil(m.pts, m.t, m.yan, m.kapali), c = s.cokgen[Math.floor((s.cokgen.length - 1) / 2)]; if (!c) continue;
        s.cokgen.forEach(q => g.appendChild(svgEl('polygon', { class: 'olc duvar', points: q.map(P).join(' ') })));
        const t = svgEl('text', { class: 'mlbl', x: (c[0].x + c[2].x) / 2, y: -(c[0].y + c[2].y) / 2, 'text-anchor': 'middle' }); t.textContent = `${m.ad}: ${duvarYaz(s.len, m.t)}`; g.appendChild(t);
      } else {
        g.appendChild(svgEl(m.tip === 'area' ? 'polygon' : 'polyline', { class: 'olc ' + m.tip + (m.dus ? ' dus' : ''), points: m.pts.map(P).join(' ') }));
        const c = m.tip === 'area' ? C.centroid(m.pts) : m.pts[Math.floor((m.pts.length - 1) / 2)];
        const t = svgEl('text', { class: 'mlbl', x: c.x, y: -c.y, 'text-anchor': 'middle' });
        t.textContent = `${m.ad}: ${m.dus ? '−' : ''}${fmt(mVal(m))} ${BIRIM[m.tip]}`;
        g.appendChild(t);
      }
    }
  }
  const duvarAlan = m => ` <label class="kucuk"><input type="text" inputmode="decimal" data-m="t" value="${escH(fmtIn(m.t * 100))}" aria-label="Duvar kalınlığı (cm)"> cm</label> <select data-m="mat" aria-label="Duvar malzemesi"><option value="">Malzeme seçilmedi</option>${DUVAR_MAL.map(x => `<option value="${x}"${m.mat === x ? ' selected' : ''}>${x}</option>`).join('')}</select>`;
  /** Elle çizilen duvarın metraja ne kattığı: listede adının altında yazar. */
  function duvarNot(m) {
    const r = ELLE.rapor.get(m.id); if (!r) return []; const n = [], kat = Math.max(1, r.kat), v = r.var / kat, e = r.eklenen / kat;
    if (r.disi > 0.05) n.push('Kat planının dışında kaldı, toplama girmedi.');
    else if (r.var > 0.05 && r.eklenen <= 0.05) n.push('Bu duvar zaten sayılmış, yeniden eklenmedi.');
    else if (r.var > 0.05) n.push(`${fmt(v)} m zaten sayılmış, ${fmt(e)} m eklendi.`);
    else n.push('Duvar örgüsüne eklendi.');
    if (r.kat > 1 && r.eklenen > 0.05) n.push(`Bu plan ${r.kat} kat için, duvar ${r.kat} kata da eklendi.`);
    if (r.aciklik) n.push(`${r.aciklik} kapı ya da pencere bu duvara bağlandı.`);
    return n;
  }
  const duvarNotu = m => duvarNot(m).map(t => `<div class="kucuk">${escH(t)}</div>`).join('');
  function renderManual() {
    const box = $('#elleListe');
    if (!S.manual.length) { box.innerHTML = '<p class="hint">Henüz elle ölçüm yok. Planın üstündeki Uzunluk, Alan, Adet ya da Duvar aracını seçip çizime tıklayın.</p>'; return; }
    box.innerHTML = `<div class="tablewrap"><table class="qty"><thead><tr><th>Ad (aynı adlılar toplanır)</th><th>Tür</th><th class="n">Miktar</th><th>Birim</th><th>Düş</th><th></th></tr></thead><tbody>${S.manual.map(m => `<tr data-id="${escH(m.id)}"><td><input type="text" data-m="ad" value="${escH(m.ad)}">${m.tip === 'duvar' ? duvarNotu(m) : ''}</td><td>${TIP_AD[m.tip]}${m.tip === 'duvar' ? duvarAlan(m) : ''}</td><td class="n">${m.dus ? '−' : ''}${m.tip === 'count' ? mVal(m) : fmt(mVal(m))}</td><td>${BIRIM[m.tip]}</td><td>${m.tip === 'count' || m.tip === 'duvar' ? '' : `<input type="checkbox" data-m="dus"${m.dus ? ' checked' : ''} title="Boşluk: toplamdan düş">`}</td><td><button type="button" class="btn small" data-m="goster">Göster</button> <button type="button" class="btn small" data-m="sil">Sil</button></td></tr>`).join('')}</tbody></table></div>`;
    box.querySelectorAll('tr[data-id]').forEach(tr => {
      const m = S.manual.find(x => x.id === tr.dataset.id);
      tr.querySelector('[data-m=ad]').addEventListener('change', e => { m.ad = e.target.value.trim() || m.ad; save(); renderManualOnPlan(); applyView(); renderTotals(); renderCost(); });
      const d = tr.querySelector('[data-m=dus]');
      if (d) d.addEventListener('change', e => { m.dus = e.target.checked; save(); renderManual(); renderManualOnPlan(); applyView(); renderTotals(); renderCost(); });
      const kal = tr.querySelector('[data-m=t]'), mal = tr.querySelector('[data-m=mat]');
      if (kal) kal.addEventListener('change', e => { const v = parseNum(e.target.value) / 100; if (v >= UC.EN_AZ && v <= UC.EN_COK) m.t = Math.round(v * 200) / 200; duvarDegisti(); });
      if (mal) mal.addEventListener('change', e => { m.mat = e.target.value; duvarDegisti(); });
      tr.querySelector('[data-m=sil]').addEventListener('click', () => { S.manual = S.manual.filter(x => x !== m); if (m.tip === 'duvar') { duvarDegisti(); return; } save(); renderManual(); renderManualOnPlan(); applyView(); renderTotals(); renderCost(); });
      tr.querySelector('[data-m=goster]').addEventListener('click', () => { zoomTo(m.pts); planEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
    });
  }
  function manualGroups() {
    const g = new Map();
    for (const m of S.manual) {
      if (m.tip === 'duvar') continue; // duvar örgüsünün içinde
      const key = m.ad + '|' + m.tip;
      const o = g.get(key) || { ad: m.ad, tip: m.tip, birim: BIRIM[m.tip], v: 0, n: 0 };
      o.v += (m.dus ? -1 : 1) * mVal(m); o.n++;
      g.set(key, o);
    }
    return Array.from(g.values());
  }
  function zoomTo(pts) {
    if (!pts || !pts.length) return; bakKapat();
    const b = C.bbox(pts), { W, H } = planSize();
    const w = Math.max(b.x1 - b.x0, 2), h = Math.max(b.y1 - b.y0, 2);
    S.view = { cx: (b.x0 + b.x1) / 2, cy: -(b.y0 + b.y1) / 2, s: Math.max(w / W, h / H) * 1.6 };
    applyView();
  }
  { const k = $('#kesifDosya'); if (k) k.addEventListener('change', () => { const f = k.files && k.files[0]; kesifAc(f).then(() => { k.value = ''; }); }); }
  $('#taslakGeri').addEventListener('click', () => { if (draft) draftGeri(); });
  $('#taslakBitir').addEventListener('click', () => finishDraft());
  $('#taslakVazgec').addEventListener('click', () => { draft = null; drawDraft(null); });
  document.addEventListener('keydown', e => {
    if (!draft || /INPUT|SELECT|TEXTAREA/.test((e.target && e.target.tagName) || '')) return;
    if (e.key === 'Enter') { e.preventDefault(); finishDraft(); }
    else if (e.key === 'Escape') { draft = null; drawDraft(null); }
    else if (e.key === 'Backspace') { e.preventDefault(); draftGeri(); }
  });

  // yakınlaştırma / kaydırma / tıklama
  planEl.addEventListener('wheel', e => {
    if (!S.view) return;
    e.preventDefault();
    const { W, H, r } = planSize();
    const v = S.view;
    const px = e.clientX - r.left - W / 2, py = e.clientY - r.top - H / 2;
    interact();
    const z = Math.exp((e.deltaY > 0 ? 1 : -1) * 0.18);
    // imlecin altındaki nokta yerinde kalsın
    S.view = { cx: v.cx + px * v.s * (1 - z), cy: v.cy + py * v.s * (1 - z), s: v.s * z };
    applyView();
  }, { passive: false });
  let drag = null, lastClick = 0, lastXY = { x: -99, y: -99 }, pinch = null, ptDrag = null, ptQueued = null;
  // elle ölçümün bir noktası imlecin yakınında mı (sürükleyip düzeltmek için)
  function nearManualPt(e) {
    if (!S.manual.length) return null;
    const w = toWorld(e), tol = S.view.s * (e.pointerType === 'touch' ? 18 : 8);
    let best = null, bd = tol;
    for (const m of S.manual) m.pts.forEach((p, i) => { const d = Math.hypot(p.x - w.x, p.y - w.y); if (d < bd) { bd = d; best = { m, i }; } });
    return best;
  }
  const touches = new Map();
  // iki parmak: yakınlaştır ve kaydır (parmakların arasındaki nokta yerinde kalır)
  function startPinch() {
    const [a, b] = [...touches.values()], { W, H, r } = planSize(), v = S.view;
    const mx = (a.x + b.x) / 2 - r.left - W / 2, my = (a.y + b.y) / 2 - r.top - H / 2;
    pinch = { d0: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), wx: v.cx + mx * v.s, wy: v.cy + my * v.s, s0: v.s };
    if (drag) drag.moved = true;
  }
  planEl.addEventListener('pointerdown', e => {
    if (!S.view) return;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    planEl.setPointerCapture(e.pointerId);
    if (touches.size === 2) {
      if (ptDrag) { ptDrag.m.pts[ptDrag.i] = ptDrag.orig; ptDrag = null; renderManualOnPlan(); applyView(); }
      startPinch(); return;
    }
    if (touches.size > 2) return;
    // telefonda "Kaydır" aracındayken noktalar yanlışlıkla kaymasın: orada yalnız fareyle
    if (!S.bak && !draft && tool !== 'count' && (tool !== 'pan' || e.pointerType === 'mouse')) {
      const h = nearManualPt(e);
      if (h) { ptDrag = Object.assign(h, { orig: h.m.pts[h.i], moved: false }); planEl.classList.add('drag'); return; }
    }
    drag = { x: e.clientX, y: e.clientY, v: Object.assign({}, S.view), moved: false };
  });
  let hoverQueued = null;
  planEl.addEventListener('pointermove', e => {
    if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptDrag) {
      ptDrag.moved = true;
      if (!ptQueued) requestAnimationFrame(() => {
        const ev = ptQueued; ptQueued = null; if (!ptDrag || !ev) return;
        const { m, i } = ptDrag;
        m.pts[i] = { x: NaN, y: NaN }; // kendi noktasına yakalanmasın
        const p = snap(toWorld(ev));
        m.pts[i] = { x: p.x, y: p.y };
        renderManualOnPlan(); applyView();
      });
      ptQueued = { clientX: e.clientX, clientY: e.clientY };
      return;
    }
    if (pinch && touches.size >= 2) {
      const [a, b] = [...touches.values()], { W, H, r } = planSize();
      const s = Math.min(Math.max(pinch.s0 * pinch.d0 / Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), 1e-5), 1e5);
      const mx = (a.x + b.x) / 2 - r.left - W / 2, my = (a.y + b.y) / 2 - r.top - H / 2;
      interact();
      S.view = { cx: pinch.wx - mx * s, cy: pinch.wy - my * s, s };
      applyView();
      return;
    }
    if (drag) {
      if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 4) { drag.moved = true; planEl.classList.add('drag'); }
      if (drag.moved) {
        interact();
        S.view = { cx: drag.v.cx - (e.clientX - drag.x) * drag.v.s, cy: drag.v.cy - (e.clientY - drag.y) * drag.v.s, s: drag.v.s };
        applyView();
        return;
      }
    }
    if (!draft && e.pointerType === 'mouse') planEl.classList.toggle('noktada', tool !== 'count' && !!nearManualPt(e));
    if (draft && tool !== 'count') {
      const ev = { clientX: e.clientX, clientY: e.clientY };
      if (!hoverQueued) requestAnimationFrame(() => { const h = hoverQueued; hoverQueued = null; if (draft && h) drawDraft(duvarSnap(toWorld(h))); });
      hoverQueued = ev;
    }
  });
  const endDrag = e => {
    touches.delete(e.pointerId);
    if (ptDrag) {
      const d = ptDrag; ptDrag = null; planEl.classList.remove('drag');
      if (e.type === 'pointercancel') d.m.pts[d.i] = d.orig;
      if (!Number.isFinite(d.m.pts[d.i].x)) d.m.pts[d.i] = d.orig;
      if (d.m.tip === 'duvar') { if (d.moved) duvarDegisti(); } else { save(); renderManual(); renderManualOnPlan(); applyView(); renderTotals(); renderCost(); }
      if (d.moved || e.type !== 'pointerup' || tool === 'pan') return;
      // sürüklenmeden bırakıldıysa: ölçüm aracında o noktadan yeni ölçüm başlasın
      draft = { tip: tool, pts: [{ x: d.orig.x, y: d.orig.y }], t: 0, yan: 1 }; lastClick = Date.now(); lastXY = { x: e.clientX, y: e.clientY }; drawDraft(null);
      return;
    }
    if (pinch) {
      if (touches.size < 2) pinch = null;
      if (touches.size === 1) { const [t] = [...touches.values()]; drag = { x: t.x, y: t.y, v: Object.assign({}, S.view), moved: true }; }
      else drag = null;
      planEl.classList.remove('drag');
      return;
    }
    if (!drag) return;
    const moved = drag.moved; drag = null; planEl.classList.remove('drag');
    if (moved || e.type !== 'pointerup') return;
    if (tool === 'pan') {
      // tıklama: altındaki odayı seç
      const el = document.elementsFromPoint(e.clientX, e.clientY).find(x => x.classList && x.classList.contains('room'));
      if (el) select(el.dataset.key, true);
      return;
    }
    const now = Date.now(), dbl = now - lastClick < 350 && Math.abs(e.clientX - lastXY.x) + Math.abs(e.clientY - lastXY.y) < 24; lastClick = now; // ayrı yerlere hızlı tıklama çift tıklama değildir
    lastXY = { x: e.clientX, y: e.clientY };
    const p = duvarSnap(toWorld(e));
    if (tool === 'duvar') { if (dbl && draft && draft.t) finishDraft(); else duvarTikla({ x: p.x, y: p.y }); return; }
    if (!draft) draft = { tip: tool, pts: [] };
    if (dbl && tool !== 'count') { finishDraft(); return; }
    draft.pts.push({ x: p.x, y: p.y });
    drawDraft(null);
  };
  planEl.addEventListener('pointerup', endDrag);
  planEl.addEventListener('pointercancel', endDrag);

  // ---------------- blok ve yazı sayımı ----------------
  function planOfPoint(p) {
    const pls = S.model.plans || [];
    for (const pl of pls) { const b = pl.bbox; if (b && p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1) return pl; }
    return null;
  }
  function blockTable() {
    const k = kU(), map = new Map();
    for (const b of (S.extras && S.extras.blocks) || []) {
      const o = map.get(b.n) || { n: b.n, layers: new Set(), byLayer: {}, pts: [], byPlan: {} };
      const p = { x: b.x * k, y: b.y * k };
      o.pts.push(p); o.layers.add(b.l); o.byLayer[b.l] = (o.byLayer[b.l] || 0) + 1;
      const pl = planOfPoint(p); const pn = pl ? pl.name : '';
      o.byPlan[pn] = (o.byPlan[pn] || 0) + 1;
      map.set(b.n, o);
    }
    return Array.from(map.values()).filter(o => !/^\*/.test(o.n)).sort((a, b) => b.pts.length - a.pts.length || a.n.localeCompare(b.n, 'tr'));
  }
  // katman katman adet: tek katmansa yalnız adı
  function katYazi(o) { return Object.entries(o.byPlan).sort((p, q) => (p[0] ? 0 : 1) - (q[0] ? 0 : 1)).map(([n, c]) => `${n || 'plan dışı'}: ${c}`).join(' · '); }
  function katmanYazi(o) {
    const e = Object.entries(o.byLayer || {}).sort((a, b) => b[1] - a[1]);
    if (e.length <= 1) return e.length ? e[0][0] : '';
    return e.slice(0, 4).map(([l, c]) => `${l}: ${c}`).join(' · ') + (e.length > 4 ? ` · +${e.length - 4} katman` : '');
  }
  function blokIkon(n) {
    const ic = S.extras && S.extras.icons && S.extras.icons[n];
    if (!ic) return '';
    const pad = 6;
    return `<svg viewBox="${-pad} ${-pad} ${ic.w + 2 * pad} ${ic.h + 2 * pad}" width="40" height="40" aria-hidden="true"><path d="${ic.d}" fill="none" stroke="#12324f" stroke-width="2.5" vector-effect="non-scaling-stroke" stroke-linecap="round"/></svg>`;
  }
  function renderBlocks() {
    const box = $('#blokListe');
    if (!box) return;
    const rows = blockTable();
    S.blockRows = rows;
    if (!rows.length) { box.innerHTML = '<p class="hint">Çizimde blok (INSERT) yok.</p>'; return; }
    const plans = (S.model.plans || []).map(p => p.name);
    box.innerHTML = `<div class="tablewrap"><table class="qty"><thead><tr><th></th><th>Blok adı</th><th class="n">Adet</th><th>Katman</th>${plans.length ? '<th>Katlara göre</th>' : ''}<th>Maliyete ekle</th><th></th></tr></thead><tbody>${rows.slice(0, 400).map((o, i) => `<tr data-i="${i}"><td class="blokres">${blokIkon(o.n)}</td><td>${escH(o.n)}</td><td class="n">${o.pts.length}</td><td class="note">${escH(katmanYazi(o))}</td>${plans.length ? `<td class="note">${escH(katYazi(o))}</td>` : ''}<td><input type="checkbox" data-b="mal"${S.blokMal[o.n] ? ' checked' : ''}></td><td><button type="button" class="btn small" data-b="goster">Planda göster</button></td></tr>`).join('')}</tbody></table></div>${rows.length > 400 ? `<p class="hint">İlk 400 blok gösterildi (toplam ${rows.length}).</p>` : ''}`;
    box.querySelectorAll('tr[data-i]').forEach(tr => {
      const o = rows[+tr.dataset.i];
      tr.querySelector('[data-b=goster]').addEventListener('click', () => { S.hl = { ad: o.n, pts: o.pts }; renderHighlight(); zoomTo(o.pts); planEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
      tr.querySelector('[data-b=mal]').addEventListener('change', e => { if (e.target.checked) S.blokMal[o.n] = true; else delete S.blokMal[o.n]; save(); renderCost(); });
    });
  }
  function textSearch(q) {
    const nq = C.norm(q.trim());
    if (!nq) return null;
    const k = kU(), hits = [], byLayer = {}, tam = $('#yaziTam').checked;
    for (const t of (S.extras && S.extras.texts) || []) {
      const ns = C.norm(t.s);
      if (tam ? ns !== nq : !ns.includes(nq)) continue;
      hits.push({ x: t.x * k, y: t.y * k, s: t.s });
      byLayer[t.l] = (byLayer[t.l] || 0) + 1;
    }
    return { hits, byLayer };
  }
  $('#yaziTam').addEventListener('change', () => $('#yaziAra').dispatchEvent(new Event('input')));
  $('#yaziAra').addEventListener('input', () => {
    const r = textSearch($('#yaziAra').value), out = $('#yaziSonuc');
    if (!r) { out.textContent = ''; S.hl = null; renderHighlight(); return; }
    out.innerHTML = `<b>${r.hits.length}</b> yazı bulundu${r.hits.length ? ': ' + escH(Object.entries(r.byLayer).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([l, c]) => `${l} ${c}`).join(' · ')) : ''}`;
    S.hl = { ad: $('#yaziAra').value, pts: r.hits };
    renderHighlight();
  });
  $('#yaziGoster').addEventListener('click', () => { if (S.hl && S.hl.pts.length) { zoomTo(S.hl.pts); planEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); } });
  $('#yaziSay').addEventListener('click', () => {
    const q = $('#yaziAra').value.trim(), r = textSearch(q);
    if (!r || !r.hits.length) return;
    S.manual.push({ id: Date.now().toString(36), tip: 'count', ad: q, pts: r.hits.map(h => ({ x: h.x, y: h.y })), dus: false });
    save(); renderManual(); renderManualOnPlan(); applyView(); renderTotals(); renderCost();
  });
  function renderHighlight() {
    const g = planEl.querySelector('#vurgu');
    if (!g) return;
    g.innerHTML = '';
    if (!S.hl) return;
    S.hl.pts.slice(0, 5000).forEach(p => g.appendChild(svgEl('circle', { class: 'hl', cx: p.x, cy: -p.y, r: S.view ? S.view.s * 7 : 1 })));
  }

  function select(key, scroll) {
    S.sel = key;
    planEl.querySelectorAll('polygon.room').forEach(p => p.classList.toggle('sel', p.dataset.key === key));
    planEl.querySelectorAll('text.lbl').forEach(t => t.classList.toggle('secili', t.dataset.key === key));
    document.querySelectorAll('.roomcard').forEach(c => c.classList.toggle('sel', c.dataset.key === key));
    if (scroll) { const c = document.querySelector(`.roomcard[data-key="${CSS.escape(key)}"]`); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  }

  // ---------------- oda tabloları ----------------
  function cell(v, cls = '') { return `<td class="n ${cls}">${v === undefined ? '' : fmt(v)}</td>`; }
  function rowHtml(row, roomKey, roomOpts) {
    const doubt = row.doubt;
    let note = '';
    if (row.m3 !== undefined) note = `${fmt(row.m3)} m³`;
    if (row.adet !== undefined && row.group === 'oda') note = `${row.adet} adet`;
    if (row.not) note += (note ? ' · ' : '') + `<small>${escH(row.not)}</small>`;
    if (row.group === 'katman') {
      const n = row.adet > 1 ? `${row.adet} parça` : '1 parça';
      note = escH(n) + (row.not ? ` · <small>${escH(row.not)}</small>` : '');
      const cur = row.roomKey === null ? '' : row.roomKey;
      const orig = row.__orig;
      note += ` <select class="move" data-move="${escA(orig)}" title="Bu kalemi başka odaya taşı"><option value="">Oda dışı</option>${roomOpts.map(o => `<option value="${escH(o.key)}"${o.key === cur ? ' selected' : ''}>${escH(o.name)}</option>`).join('')}</select>`;
    }
    const cls = [doubt ? 'doubt' : '', row.strong ? 'strong' : ''].join(' ');
    return `<tr class="${cls}"><td>${escH(row.kalem)}</td>${cell(row.m2, row.m2 < 0 ? 'neg' : '')}${cell(row.mtul)}<td class="note">${note}</td></tr>`;
  }

  function attachOrig(res) {
    // taşıma anahtarı: kalemin özgün odası|katman
    const origOf = new Map();
    for (const it of S.model.items) origOf.set(((S.itemMove[it.room + '|' + it.layer] !== undefined) ? S.itemMove[it.room + '|' + it.layer] : it.room) + '|' + it.layer, it.room + '|' + it.layer);
    const all = res.rooms.flatMap(r => r.rows).concat(res.outside.rows);
    all.forEach(row => { if (row.group === 'katman') row.__orig = origOf.get(row.roomKey + '|' + row.layer) || (row.roomKey + '|' + row.layer); });
  }

  const finYazi = f => { if (!f) return ''; const p = MAHAL_TUR.filter(([k]) => f[k]).map(([k, tur]) => tur.toLocaleLowerCase('tr') + ' ' + f[k] + (finAdi(k, f[k]) ? ' (' + finAdi(k, f[k]) + ')' : '')); return p.length ? ' · ' + escH(p.join(', ')) : ''; };
  // ---------------- güven özeti: kapsama, yazılı alanla tutma, kontrol bekleyen satır (hiçbir metraj sayısını değiştirmez) ----------------
  const kontrolSay = res => res.rooms.reduce((s, r) => s + r.rows.filter(x => x.doubt).length + (r.doubts.length ? 1 : 0), 0) + res.outside.rows.filter(x => x.doubt).length;
  const yerAdi = y => `${y.ad || ''}${y.alan ? ` ${fmt(y.alan)} m²` : ''}`.trim();
  function guvenOzet() {
    const m = S.model, g = m && m.odaYazi, res = S.res; if (!g || !res || !res.rooms) return null;
    const Y = m.rooms.filter(r => r.drawnArea > 0), F = Y.filter(r => r.areaVerdict !== 'eksen' && Math.abs(r.area - (r.nisPay || 0) - r.drawnArea) > 0.03 * r.drawnArea), acik = F.filter(r => r.areaVerdict !== 'yazı'), sat = kontrolSay(res), tah = m.rooms.filter(r => r.tahmin).length, kat = new Map((m.plans || []).map(p => [p.id, p.name])), L = [];
    L.push({ baslik: 'Kapsama', iyi: !g.yok.length, metin: `Çizimde adı ya da alanı yazan ${g.n} yerin ${g.olculen} tanesi ölçüldü.`, alt: g.yok.length ? 'Ölçülemeyen yerler:' : '', yer: g.yok.map(y => ({ ad: yerAdi(y), kat: y.plan, x: y.x, y: y.y })) });
    if (Y.length) L.push({ baslik: 'Yazılı alanla karşılaştırma', iyi: !acik.length, metin: `Alanı yazan ${Y.length} odanın ${Y.length - F.length} tanesinde hesap, yazıyla %3 içinde aynı.${F.length ? ` Farklı çıkan ${F.length} odanın ${F.length - acik.length} tanesinde neden bulundu.` : ''}`, alt: acik.length ? 'Farkının nedeni bulunamayan odalar (ölçülen / yazan):' : '', yer: acik.map(r => ({ ad: `${r.autoName}: ${fmt(r.area)} / ${fmt(r.drawnArea)} m²`, kat: kat.get(r.plan) || '', pts: r.pts })) });
    if (tah) L.push({ baslik: 'Adı yazmayan yerler', iyi: true, metin: `${tah} yerin adı çizimde yazmıyor; adını araç tahmin etti, listede "tahmin" yazar.`, alt: '', yer: [] });
    L.push({ baslik: 'Kontrol bekleyen satır', iyi: !sat, metin: sat ? `${sat} satır kontrol bekliyor; tablolarda sarı görünür.` : 'Kontrol bekleyen satır yok.', alt: '', yer: [] });
    return L;
  }
  function renderGuven() {
    const box = $('#guvenKart'), L = guvenOzet(); if (!box) return; box.classList.toggle('hidden', !L); if (!L) return; const G = [], EN = 12;
    $('#guvenListe').innerHTML = L.map(q => `<li class="${q.iyi ? 'good' : 'bad'}"><b>${q.baslik}:</b> <span>${escH(q.metin)}</span>${q.yer.length ? ` <span>${q.alt}</span> ` + q.yer.slice(0, EN).map(y => { G.push(y); return `<button type="button" class="btn small" data-guven="${G.length - 1}"><bdi data-cevirme>${escH(y.ad)}${y.kat ? ' · ' + escH(y.kat) : ''}</bdi></button>`; }).join(' ') + (q.yer.length > EN ? ` <span>ve ${q.yer.length - EN} yer daha (hepsi Excel'de)</span>` : '') : ''}</li>`).join('');
    box.querySelectorAll('[data-guven]').forEach(b => b.addEventListener('click', () => { const y = G[+b.dataset.guven]; zoomTo(y.pts || [{ x: y.x - 4, y: y.y - 3 }, { x: y.x + 4, y: y.y + 3 }]); $('#planKart').scrollIntoView({ behavior: 'smooth', block: 'start' }); }));
  }
  function renderRooms() {
    const res = S.res; renderGuven();
    attachOrig(res);
    const box = $('#odalar');
    const roomOpts = res.rooms.map(r => ({ key: r.key, name: r.name }));
    const inc = res.rooms.filter(r => !r.off);
    const totA = inc.reduce((s, r) => s + tabanA(r), 0);
    const nDoubt = kontrolSay(res);
    $('#odaOzet').textContent = res.rooms.length ? `· ${odaSayim(inc)} · ${fmt(totA)} m² taban${nDoubt ? ` · ${nDoubt} kontrol notu` : ''}` : '';
    if (!res.rooms.length) {
      if (S.model.mode === 'tesisat') { box.innerHTML = `<p class="msg">Bu dosya bir tesisat projesi; metrajı yukarıda. Altındaki mimari planın odaları hesaplanmadı.</p><button type="button" class="btn small" id="altlikBtn">Altlıktaki mimari planın odalarını da ölç</button>`; $('#altlikBtn').addEventListener('click', async () => { S.altlik = true; await rebuild(); }); return; }
      box.innerHTML = res.kalip && res.kalip.rows.length ? `<p class="msg">Bu çizimde oda bulunmadı; kalıp planı olarak okundu. Kolon, kiriş ve döşeme metrajı aşağıda.</p>` : `<p class="msg err">Oda bulunamadı. Katman tablosunda odaların kapalı sınır çizgilerinin bulunduğu katmanı "Oda sınırı" yapın ya da duvar katmanlarını "Duvar / kolon çizgisi" seçin. En sağlam yol: AutoCAD'de her oda için BOUNDARY (SINIR) komutuyla kapalı çoklu çizgi oluşturup ODA adlı katmana koymak.</p>` +
        (res.outside.rows.length ? outsideHtml(res, roomOpts) : '');
      bindRoomInputs();
      return;
    }
    let html = '';
    let lastPlan = null, darPlan;
    res.rooms.slice().sort((a, b) => {
      const pa = S.model.plans.findIndex(p => p.id === a.plan), pb = S.model.plans.findIndex(p => p.id === b.plan);
      return (pa < 0 ? 999 : pa) - (pb < 0 ? 999 : pb) || (a.dar ? 1 : 0) - (b.dar ? 1 : 0) || (a.code ? 0 : 1) - (b.code ? 0 : 1) || String(a.code || a.name).localeCompare(String(b.code || b.name), 'tr', { numeric: true });
    }).forEach(r => {
      const ov = S.roomOv[r.key] || {};
      if (r.plan !== lastPlan && S.model.plans.length) {
        lastPlan = r.plan;
        const pl = S.model.plans.find(p => p.id === r.plan);
        const rs = res.rooms.filter(x => x.plan === r.plan && !x.off);
        html += `<h3 class="plangrup">${escH(pl ? pl.name : 'Kat planı dışında')} <small>· ${odaSayim(rs)} · ${fmt(rs.reduce((s2, x) => s2 + x.area, 0))} m²${pl && r.H ? ` · kat yüksekliği ${fmt(r.H)} m` : ''}</small></h3>`;
      }
      if (r.dar && r.plan !== darPlan) { darPlan = r.plan; html += '<h4 class="dargrup">Oda sayılmayan dar yerler (eni 85 cm\'den az)</h4>'; }
      const doors = r.doors.length ? `${r.doors.length} kapı` : 'kapı yok';
      const wins = r.wins.length ? `${r.wins.length} pencere` : 'pencere yok';
      html += `<div class="roomcard foy${r.off ? ' off' : ''}${S.sel === r.key ? ' sel' : ''}" data-key="${escH(r.key)}">
        <div class="roomhead">
          <span class="swatch" style="background:${S.colorOf[r.key]}"></span>
          <label class="nm">Oda adı<input type="text" data-f="name" value="${escH(r.name)}" placeholder="${escH(r.autoName)}"></label>
          <label class="sm">Duvar yüksekliği (m)<input type="text" inputmode="decimal" data-f="h" value="${ov.h ? fmtIn(ov.h) : ''}" placeholder="${fmtIn(r.h)}"></label>
          <label class="sm">Ek düşüm (m²)<input type="text" inputmode="decimal" data-f="extra" value="${ov.extraDeduct ? fmtIn(ov.extraDeduct) : ''}" placeholder="0"></label>
          <label class="check inline"><input type="checkbox" data-f="wet"${r.wet ? ' checked' : ''}> Islak hacim (duvar seramik)</label>
          <label class="check inline"><input type="checkbox" data-f="on"${r.off ? '' : ' checked'}> Hesaba kat</label>
          <span class="facts">${r.trAd ? `<span>${escH(r.trAd)}</span> · ` : ''}${escH(r.planName ? r.planName + ' · ' : '')}${escH(doors)} · ${escH(wins)} · kat yük. ${fmt(r.H)} m (${escH(r.Hsrc || '')}) · ${escH(r.src)}${r.drawnArea ? ` · çizimde yazan ${fmt(r.drawnArea)} m²` : ''}${finYazi(r.fin)}</span>
        </div>
        ${r.notes && r.notes.length ? `<ul class="fixes">${r.notes.map(d => `<li>Düzeltme: ${escH(d)}</li>`).join('')}</ul>` : ''}
        ${r.doubts.length ? `<ul class="doubts">${r.doubts.map(d => `<li>${escH(d)}</li>`).join('')}</ul>` : ''}
        <div class="roombody"><div class="sketch">${roomSketch(r)}</div>
        <div class="tablewrap"><table class="qty"><thead><tr><th>Kalem</th><th class="n">m²</th><th class="n">mtül</th><th>Not</th></tr></thead><tbody>
        ${r.rows.map((row, i) => (i > 0 && row.group === 'katman' && r.rows[i - 1].group === 'oda' ? '<tr class="sub"><td colspan="4">Bu odadaki çizim kalemleri (katman katman)</td></tr>' : '') + rowHtml(row, r.key, roomOpts)).join('')}
        </tbody></table></div></div>
      </div>`;
    });
    if (res.outside.rows.length) html += outsideHtml(res, roomOpts);
    box.innerHTML = html;
    bindRoomInputs();
  }

  function outsideHtml(res, roomOpts) {
    return `<div class="roomcard" data-key="">
      <div class="roomhead"><strong>Hiçbir odanın içinde olmayan kalemler</strong><span class="facts">Genel toplama eklenir. Bir odaya aitse yanındaki listeden taşıyın.</span></div>
      <div class="tablewrap"><table class="qty"><thead><tr><th>Kalem</th><th class="n">m²</th><th class="n">mtül</th><th>Not</th></tr></thead><tbody>
      ${res.outside.rows.map(row => rowHtml(row, null, roomOpts)).join('')}</tbody></table></div></div>`;
  }

  function bindRoomInputs() {
    document.querySelectorAll('.roomcard').forEach(card => {
      const key = card.dataset.key;
      card.querySelector('.roomhead').addEventListener('click', e => { if (key && e.target.tagName !== 'INPUT') select(key, false); });
      card.querySelectorAll('[data-f]').forEach(inp => inp.addEventListener('change', () => {
        const ov = S.roomOv[key] || (S.roomOv[key] = {});
        const f = inp.dataset.f;
        if (f === 'name') ov.name = inp.value.trim() || undefined;
        else if (f === 'h') { const v = parseNum(inp.value); ov.h = v >= 0.5 && v <= 20 ? v : undefined; }
        else if (f === 'extra') { const v = parseNum(inp.value); ov.extraDeduct = v > 0 ? v : undefined; }
        else if (f === 'on') ov.off = !inp.checked;
        else if (f === 'wet') ov.wet = inp.checked;
        save(); recompute();
      }));
    });
    document.querySelectorAll('select.move').forEach(sel => sel.addEventListener('change', () => {
      S.itemMove[sel.dataset.move] = sel.value === '' ? null : sel.value;
      save(); recompute();
    }));
  }

  // ---------------- mekanik ve elektrik ----------------
  const tesMiktar = s => s.birim === 'adet' ? Math.round(s.toplam) : s.toplam;
  const tesKat = s => s.kat.map(k => `${k.ad} ${s.birim === 'adet' ? k.n : fmt(k.n)}${k.rep > 1 ? ' × ' + k.rep : ''}`).join(' · ');
  const tesNot = s => [s.kaynak ? 'adı: ' + s.kaynak : '', s.yazisiz ? 'çapı yazılmamış' : '', s.not].filter(Boolean).join('; ');
  function renderTesisat() {
    const T = S.res.tesisat, box = $('#tesisatKart'); if (!box) return;
    if (!T || !T.pafta.length) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    const oda = $('#odaKart'); if (oda && oda.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING) oda.before(box);
    $('#tesisatBaslik').textContent = T.alt.length ? T.alt.map(a => a.ad).join(', ') + ' metrajı' : 'Mekanik ve elektrik metrajı';
    const ch = T.satir.filter(s => s.grup === 'Cihaz' && s.tanim);
    $('#tesisatOzet').textContent = `· ${ch.length} çeşit cihaz, ${fmt(ch.reduce((a, s) => a + s.toplam, 0), 0)} adet${T.top.Boru ? ` · ${fmt(T.top.Boru.m, 0)} m boru` : ''}${T.top.Kanal ? ` · ${fmt(T.top.Kanal.m2, 0)} m² kanal` : ''}${T.top.Kablo ? ` · ${fmt(T.top.Kablo.m, 0)} m kablo` : ''}`;
    $('#tesisatNot').innerHTML = (T.uyari || []).map(t => `<li>${escH(t)}</li>`).join('');
    let h = '<thead><tr><th>Kalem</th><th class="n">Miktar</th><th>Birim</th><th class="n">m²</th><th>Katlara göre</th><th>Not</th></tr></thead><tbody>', son = '';
    T.satir.forEach((s, i) => {
      if (s.grup !== son) { h += `<tr class="sub"><td colspan="6">${escH(s.grup === 'Cihaz' ? 'Cihazlar' : s.grup === 'Boru' ? 'Borular' : s.grup === 'Kanal' ? 'Hava kanalları' : s.grup === 'Kablo' ? 'Kablolar' : s.grup)}</td></tr>`; son = s.grup; }
      h += `<tr class="${!s.tanim || s.yazisiz ? 'doubt' : ''}"><td>${s.yer && s.yer.length ? `<button type="button" class="linklike" data-tes="${i}" title="Planda göster">${escH(s.ad)}</button>` : escH(s.ad)}${s.det && s.det.length ? `<br><small>${s.det.slice(0, 12).map(d => `${escH(d.ad)}: ${d.n}`).join(' · ')}</small>` : ''}</td><td class="n">${s.birim === 'adet' ? tesMiktar(s) : fmt(s.toplam)}</td><td>${s.birim}</td>${cell(s.m2)}<td>${escH(tesKat(s))}</td><td class="note">${escH(tesNot(s))}</td></tr>`;
    });
    if (T.top.Kanal && T.top.Kanal.m2 > 0) h += `<tr class="strong"><td>Hava kanalı toplam</td><td class="n">${fmt(T.top.Kanal.m)}</td><td>m</td>${cell(T.top.Kanal.m2)}<td></td><td class="note">saç yüzeyi; kayıp ve düşey şaftlar hariç</td></tr>`;
    $('#tesisatTablo').innerHTML = h + '</tbody>';
    $('#tesisatTablo').querySelectorAll('button[data-tes]').forEach(b => b.addEventListener('click', () => { const s = T.satir[+b.dataset.tes], kk = C.UNITS[S.unit] || 1; S.hl = { ad: s.ad, pts: s.yer.map(q => ({ x: q.x / kk, y: q.y / kk })) }; renderHighlight(); zoomTo(S.hl.pts); planEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); }));
    const pf = T.pafta.filter(v => v.rol === 'plan' || v.rol === 'vaziyet' || v.elle);
    $('#tesisatPaftaSay').textContent = `${pf.filter(v => v.say).length} pafta sayılıyor`;
    $('#tesisatPafta').innerHTML = `<thead><tr><th>Say</th><th>Pafta</th><th>Kat</th><th>Kaç kat için</th></tr></thead><tbody>${pf.map(v => `<tr><td><input type="checkbox" data-tsay="${v.id}" ${v.say ? 'checked' : ''} aria-label="${escH(v.ad || v.kisa)}"></td><td>${escH(v.ad || 'başlıksız çizim')}</td><td>${escH(v.kat.length ? v.kisa : '')}</td><td><input type="text" inputmode="numeric" data-trep="${v.id}" value="${v.rep}" size="3"></td></tr>`).join('')}</tbody>`;
    const koy = (id, k, v) => { const o = S.tesOv[id] = Object.assign({}, S.tesOv[id]); if (v === undefined) delete o[k]; else o[k] = v; if (!Object.keys(o).length) delete S.tesOv[id]; save(); recompute(); };
    $('#tesisatPafta').querySelectorAll('input[data-tsay]').forEach(i => i.addEventListener('change', () => koy(i.dataset.tsay, 'say', i.checked)));
    $('#tesisatPafta').querySelectorAll('input[data-trep]').forEach(i => i.addEventListener('change', () => { const v = Math.round(parseNum(i.value)); koy(i.dataset.trep, 'rep', v >= 1 && v <= 99 ? v : undefined); }));
  }
  // ---------------- kalıp planı ----------------
  function renderKalip() {
    const K = S.res.kalip, box = $('#kalipKart');
    if (!K || !K.rows.length) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    const kats = K.katlar || [];
    $('#kalipOzet').textContent = kats.length > 1 ? `· ${kats.length} plan` : (kats[0] && !kats[0].temel ? `· kat yüksekliği ${fmt(kats[0].H)} m` : '');
    const head = '<tr><th>Eleman</th><th>Ad</th><th>Kesit</th><th class="n">Adet</th><th class="n">Boy / alan</th><th class="n">Beton m³</th><th class="n">Kalıp m²</th><th>Not</th></tr>';
    let h = `<thead>${head}</thead><tbody>`;
    kats.forEach(k => {
      const info = k.temel ? '' : ` · kat yüksekliği ${fmt(k.H)} m (${escH(k.Hsrc || '')}) · döşeme ${Math.round(k.t * 100)} cm`;
      h += `<tr class="sub"><td colspan="8"><b>${escH(k.kat)}</b>${k.kot !== null && k.kot !== undefined ? ' · kot ' + escH((k.kot > 0 ? '+' : '') + k.kot.toFixed(2).replace('.', ',')) : ''}${info}</td></tr>`;
      K.rows.filter(r => r.pi === k.pi).forEach(r => {
        h += `<tr class="${r.doubt ? 'doubt' : ''}"><td>${escH(r.tip)}</td><td>${escH(r.ad)}</td><td>${escH(r.olcu)}</td><td class="n">${r.adet}</td>${cell(r.alan !== undefined ? r.alan : r.boy)}${cell(r.beton)}${cell(r.kalip)}<td class="note">${escH(r.not || '')}</td></tr>`;
      });
      if (k.tipler.length > 1 || kats.length === 1) k.tipler.forEach(t => { h += `<tr class="strong"><td>${escH(t.tip)} toplam</td><td></td><td></td><td></td><td></td>${cell(t.beton)}${cell(t.kalip)}<td></td></tr>`; });
      if (kats.length > 1) h += `<tr class="strong"><td>${escH(k.kat)} toplam</td><td></td><td></td><td></td><td></td>${cell(k.beton)}${cell(k.kalip)}<td></td></tr>`;
    });
    if (kats.length > 1) {
      h += '<tr class="sub"><td colspan="8"><b>Kat kat özet</b></td></tr>';
      kats.forEach(k => { h += `<tr><td>${escH(k.kat)}</td><td colspan="4">${escH(k.tipler.map(t => t.tip).join(', '))}</td>${cell(k.beton)}${cell(k.kalip)}<td></td></tr>`; });
    }
    h += '<tr class="sub"><td colspan="8">Genel toplam</td></tr>';
    K.totals.forEach(t => { h += `<tr class="strong"><td>${escH(t.tip)}</td><td></td><td></td><td class="n">${t.adet}</td><td></td>${cell(t.beton)}${cell(t.kalip)}<td class="note">${t.eksik ? `${t.eksik} elemanın ölçüsü bulunamadı, toplama girmedi` : ''}</td></tr>`; });
    const sb = K.totals.reduce((s, t) => s + t.beton, 0), sk = K.totals.reduce((s, t) => s + t.kalip, 0);
    h += `<tr class="strong"><td>Hepsi</td><td></td><td></td><td></td><td></td>${cell(sb)}${cell(sk)}<td>${K.dropped ? escH(`${K.dropped} kopya plan (donatı paftası, kolon aplikasyonu vb.) sayılmadı`) : ''}</td></tr></tbody>`;
    $('#kalipTablo').innerHTML = h;
  }


  // ---------------- donatı (çizimdeki etiketlerden) ----------------
  function donatiHesap() {
    if (!S.extras || !S.extras.texts) return null;
    const off = S.donatiOff || {}, DT = window.MetrajDemirTekrar, katEl = S.donatiKat || {}, key = Object.keys(off).sort().join('|') + (Object.keys(katEl).length ? '#' + JSON.stringify(katEl) : '');
    if (!S.donati || S.donati.key !== key) {
      // tüm katmanlar (kaynak listesi için) ve çıkarılanlar olmadan (toplam için) ayrı hesaplanır;
      // böylece bir katman çıkarılınca onun tekrarı sayılan öbür katmandaki etiketler geri gelir
      const all = S.donati && S.donati.all || C.donati(S.extras.texts);
      const cik = Object.keys(off).length > 0, D = cik ? C.donati(S.extras.texts.filter(t => !off[t.l])) : all;
      // etiketin kaç katta ve kaç eş kolonda yapılacağı, boyu yazmayan etriyeler (özet tablosu olan paftada tablo esastır)
      let aktif = D.rows, toplamA = D.toplam, tekrar = null, kesilecek = null, kaynak = all.kaynak; const H0 = DT && S.extras.demir && !all.tablo ? S.extras.demir : null;
      if (H0) { const H = cik ? DT.hesapla(S.extras.texts.filter(t => !off[t.l]), D.labels, null, { cerceve: S.extras.cerceve }) : H0, T = DT.topla(H.kalem, null, katEl); aktif = T.rows; toplamA = T.toplam; kesilecek = H.kalem; const say = T.rows.reduce((t, r) => t + r.once, 0);
        tekrar = { satir: T.satir, once: say, etriye: T.etriye, filiz: H.filiz || 0 }; if (cik) { const V = new Map(T.kaynak.map(k => [k.layer, k])); kaynak = DT.topla(H0.kalem, null, katEl).kaynak.map(k => off[k.layer] ? k : V.get(k.layer) || k); } else kaynak = T.kaynak; }
      S.donati = Object.assign({}, all, { key, all, aktif, toplamA, dup: D.dup, labels: all.labels, kaynak, tekrar, kesilecek, kesim: undefined });
    }
    return S.donati;
  }
  /** Çarpan ve etriye notu: ekranda ve Excel'de aynı */
  const donTekrarNot = D => { const R = D.tekrar, L = ['Bir etiket birden çok katta ya da birkaç eş kolonda yapılıyorsa o kadar çarpılır.', `Etiketler bir kez toplanınca ${fmt(R.once)} kg, çarpanlar ve etriyelerle ${fmt(D.toplamA)} kg ediyor.`]; if (R.etriye > 0.5) L.push(`Boyu yazmayan kolon ve perde etriyelerinin boyu kesit ölçüsünden bulundu (${fmt(R.etriye)} kg).`); if (R.filiz > 0.5) L.push(`Temelden çıkan filizler hem temel hem kolon paftasında yazılı, bir kez sayıldı (${fmt(R.filiz)} kg düşüldü).`); return L.join(' '); };
  /** 12 m çubuktan kesim: yalnız etiketten okunan donatıda (özet tablosunda parça boyu yazmaz) */
  function kesimHesap() { const D = donatiHesap(), K = window.MetrajDemirKesim; if (!D || !D.kesilecek || !K || !FT()) return null; if (D.kesim === undefined) { const R = K.kes(K.kalemden(D.kesilecek, null, S.donatiKat || {}), { stok: 12 }); D.kesim = R.caplar.length ? R : null; } return D.kesim; }
  const uzunKg = c => c.uzun.reduce((t, u) => t + u.L * u.n, 0) * c.kgm;
  const kesimNot = K => ['Parçalar 12 m boyundaki çubuklara en az artık kalacak şekilde yerleştirildi. Fire, bütün bina tek seferde kesilirse çıkan en düşük değerdir; kat kat kesilirse artar. Liste yalnız çizimde okunan donatıyı içerir.', K.uzunVar ? '12 m\'den uzun parçalar çubuğa sığmaz; ekli yapılır ve ek (bindirme) boyu projeden alınmalıdır. Bunlar çubuk adedine girmedi, ağırlıkları ayrı yazıldı.' : ''].filter(Boolean);
  const capAd = d => 'Ø' + String(d).replace('.', ',');
  const donTabloNot = D => `Donatı, paftalardaki ${D.tablo.adet} donatı özet tablosunun toplamıdır: çap, toplam boy ve ağırlık tablodan alındı. Etiketler tek tek toplanmadı, çünkü bu projede eleman tekrarı etikette değil ayrı yazıyor (etiketlerin toplamı ${fmt(D.tablo.etiketKg)} kg).${Object.keys(D.tablo.beton).length ? ` Tablolarda yazan beton: ${Object.entries(D.tablo.beton).map(([s, v]) => `${s} ${fmt(v)} m³`).join(', ')}.` : ''}${D.tablo.kalip ? ` Kalıp: ${fmt(D.tablo.kalip)} m².` : ''}${D.tablo.supheli ? ` Ağırlığı boyla tutmayan ${D.tablo.supheli} satır var, o tabloları kontrol edin.` : ''}`;
  function renderDonati() {
    const box = $('#donatiKart');
    const D = donatiHesap();
    if (!D || !D.labels.length) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    const ince = D.aktif.filter(r => r.d < 13).reduce((s, r) => s + r.kg, 0), kalin = D.toplamA - ince;
    $('#donatiOzet').textContent = `· ${fmt(D.toplamA / 1000)} ton`;
    let h = '<thead><tr><th>Çap</th><th class="n">Adet</th><th class="n">Toplam boy (m)</th><th class="n">kg/m</th><th class="n">Ağırlık (kg)</th></tr></thead><tbody>';
    D.aktif.forEach(r => { h += `<tr><td>${capAd(r.d)}</td><td class="n">${r.adet ? r.adet.toLocaleString('tr-TR') : ''}</td>${cell(r.boy)}<td class="n">${(0.00617 * r.d * r.d).toLocaleString('tr-TR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}</td>${cell(r.kg)}</tr>`; });
    h += `<tr class="strong"><td>${D.tablo ? 'Ø12,5 ve altı' : 'Ø8–Ø12'}</td><td></td><td></td><td></td>${cell(ince)}</tr><tr class="strong"><td>${D.tablo ? 'Ø16 ve üstü' : 'Ø14 ve üstü'}</td><td></td><td></td><td></td>${cell(kalin)}</tr>`;
    h += `<tr class="total"><td>Toplam</td><td></td><td></td><td></td>${cell(D.toplamA)}</tr></tbody>`;
    $('#donatiTablo').innerHTML = h; { const K = kesimHesap(), e = $('#kesimListe'); if (e) e.innerHTML = !K ? '' : `<h3>Kesim ve sipariş listesi</h3><p class="hint">${kesimNot(K).map(t => `<span>${escH(t)}</span>`).join(' ')} <span>Hangi çubuktan hangi parçaların kesileceği Excel'deki Demir kesim planı sayfasındadır.</span></p><div class="tablewrap"><table class="qty"><thead><tr><th>Çap</th><th class="n">12 m çubuk (adet)</th><th class="n">Sipariş (kg)</th><th class="n">Net (kg)</th><th class="n">Fire (%)</th>${K.uzunVar ? '<th class="n">12 m\'den uzun (kg)</th>' : ''}</tr></thead><tbody>` + K.caplar.map(c => `<tr><td>${capAd(c.d)}</td><td class="n">${fmt(c.cubuk, 0)}</td>${cell(c.siparisKg)}${cell(c.netKg)}${cell(c.fire * 100)}${K.uzunVar ? cell(uzunKg(c)) : ''}</tr>`).join('') + `<tr class="total"><td>Toplam</td><td class="n">${fmt(K.cubuk, 0)}</td>${cell(K.siparisKg)}${cell(K.netKg)}${cell(K.fire * 100)}${K.uzunVar ? cell(K.caplar.reduce((t, c) => t + uzunKg(c), 0)) : ''}</tr></tbody></table></div>`; }
    const kt = $('#donatiKat'), R = D.tekrar;
    if (kt) { if (!R) kt.innerHTML = ''; else { const n = R.satir.some(s => s.pafta && s.katOto !== 1), ayni = new Set();
      kt.innerHTML = `<h3>Pafta pafta demir ve kat çarpanı</h3><p class="hint">${escH(donTekrarNot(D))} Çarpan yanlışsa kutuyu düzeltin; boş bırakırsanız araç kendi okuduğuna döner.</p><div class="tablewrap"><table class="qty"><thead><tr><th>Pafta</th><th>Eleman</th><th class="n">Etikette (kg)</th><th class="n">Kat sayısı</th><th class="n">Toplam (kg)</th></tr></thead><tbody>` + R.satir.map(s => { const ilk = s.pafta && !ayni.has(s.pafta); ayni.add(s.pafta); return `<tr><td>${escH(s.pafta || 'Pafta adı okunamayan yerler')}</td><td>${escH(s.grup)}</td>${cell(s.once)}<td class="n">${ilk ? `<input type="number" min="0" max="60" step="1" class="katCarp" data-katcarp="${escA(s.pafta)}" value="${s.kat}" aria-label="${escA(s.pafta)} kat sayısı">` : '× ' + s.kat}</td>${cell(s.kg)}</tr>`; }).join('') + '</tbody></table></div>';
      kt.querySelectorAll('[data-katcarp]').forEach(c => c.addEventListener('change', e => { const p = e.target.dataset.katcarp, v = e.target.value.trim(); S.donatiKat = S.donatiKat || {}; if (v === '' || !(+v >= 0) || +v === (R.satir.find(s => s.pafta === p) || {}).katOto) delete S.donatiKat[p]; else S.donatiKat[p] = Math.round(+v); save(); renderDonati(); renderTotals(); renderCost(); })); } }
    const off = S.donatiOff || {};
    let k = '<div class="tablewrap"><table class="qty"><thead><tr><th>Hesaba kat</th><th>Katman</th><th class="n">Etiket</th><th class="n">kg</th><th>Çaplara göre</th></tr></thead><tbody>';
    D.kaynak.forEach(s => { k += `<tr${off[s.layer] ? ' class="off"' : ''}><td><input type="checkbox" data-dl="${escA(s.layer)}"${off[s.layer] ? '' : ' checked'}></td><td>${escH(s.layer)}</td><td class="n">${s.etiket}</td>${cell(s.kg)}<td class="note">${escH(Object.entries(s.byD).sort((a, b) => a[0] - b[0]).map(([d, v]) => `${capAd(d)}: ${fmt(v)}`).join(' · '))}</td></tr>`; });
    k += '</tbody></table></div>';
    if (D.dup.length) k += `<p class="hint">Bir kez sayılan tekrarlar: ${D.dup.map(d => `${escH(d.layer)} katmanındaki ${d.n} etiket ${escH(d.same)} ile aynı (${fmt(d.kg)} kg)`).join('; ')}.</p>`;
    if (D.sayilmayanAdet) k += `<p class="hint">Adedi ya da boyu yazmadığı için sayılamayan ${D.sayilmayanAdet.toLocaleString('tr-TR')} etiket. En sık görülenler: ${D.sayilmayan.slice(0, 12).map(([t, n]) => `<b>${escH(t)}</b> (${n})`).join(', ')}.</p><p class="hint">Bunlar çoğunlukla kesitlerde ya da planda aynı donatının ikinci gösterimidir${D.tekrar && D.tekrar.etriye > 0.5 ? '; kolon ve perde etriyeleri kesit ölçüsünden ayrıca hesaplandı' : '; kolon etriyesi gibi boyu yazılmayan donatı varsa toplamda eksik kalır'}.</p>`;
    if (D.tablo) k += `<p class="hint">${escH(donTabloNot(D))}</p>`;
    $('#donatiKaynak').innerHTML = k;
    $('#donatiKaynak').querySelectorAll('[data-dl]').forEach(c => c.addEventListener('change', e => { const l = e.target.dataset.dl; S.donatiOff = S.donatiOff || {}; if (e.target.checked) delete S.donatiOff[l]; else S.donatiOff[l] = true; save(); renderDonati(); renderTotals(); renderCost(); }));
  }


  // ---------------- duvar örgüsü ----------------
  const cmT = t => (t * 100).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + ' cm';
  /** Duvar yüksekliğinde kirişin hesaba katılıp katılmadığı; ekranda ve Excel'de aynı cümle. */
  function kirisNotu(W) {
    const K = W.kiris; if (!K) return 'Kiriş bilgisi yok: duvarlar döşeme altına kadar sayıldı. Kiriş altına örülen duvar daha kısadır; statik projenin kalıp planını da yüklerseniz araç kirişleri duvarların üstüne koyup yüksekliği düzeltir. Dosyaların yüklenme sırası önemli değildir.';
    const yok = W.plans.filter(P => !P.out && P.h > 0 && !K.kat.includes(P.id) && P.rows.some(r => !r.doubt)).map(P => P.name), nerden = K.kaynak === 'ust' ? 'planın üstüne konmuş kalıp planından' : K.kaynak === 'dosya' ? 'bu dosyadaki kalıp planından' : `${K.dosya || 'statik proje'} dosyasından`;
    return `Kiriş altındaki duvar kirişin altına kadar sayıldı: ${fmt(W.kirL)} m duvarda ${fmt(W.kirM2)} m² düşüldü. Kirişler ${nerden} okundu.${yok.length ? ` Kirişi bulunamayan katlarda duvar döşeme altına kadar sayıldı: ${yok.join(', ')}.` : ''}`;
  }
  /** Kapı ve pencerelerin çevresinde örülen parçalar: kat kat ve toplam; ekranda ve Excel'de aynı sayılar. */
  function boslukParca(W) {
    const L = W.plans.filter(P => !P.out && P.parca).map(P => ({ ad: P.name, p: P.parca })), T = { kapiUst: [0, 0], penUst: [0, 0], penAlt: [0, 0], penBir: [0, 0] };
    for (const q of L) for (const k in T) { T[k][0] += q.p[k][0]; T[k][1] += q.p[k][1]; } return { L, T, top: Object.values(T).reduce((a, v) => a + v[1], 0) };
  }
  /** Yanında duvar bulunmayan boşluklar: çevresine duvar sayılmadığı açıkça yazılır. */
  function bagsizNotu(W) {
    const B = W.bagsiz || []; if (!B.length) return ''; const ad = new Map((S.res.rooms || []).map(r => [r.key, r.name])), yer = [...new Set(B.map(b => (b.rooms || []).map(k => ad.get(k)).filter(Boolean).join(' / ')).filter(Boolean))];
    return `Yanında duvar çizgisi bulunmayan ${B.length} boşluğun üstüne ve altına duvar sayılmadı; bunlar çoğunlukla beton perdedeki kapı, asansör kapısı ya da vitrindir${yer.length ? ': ' + yer.slice(0, 5).join(', ') + (yer.length > 5 ? ' ve diğerleri' : '') : ''}.`;
  }
  function renderDuvar() {
    const box = $('#duvarKart');
    const W = S.res && S.res.walls;
    if (!W || !W.totals.length) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    $('#duvarOzet').textContent = `· ${fmt(W.net)} m²`;
    const KP = W.kirM2 > 0.005, SU = KP ? 8 : 7, bosH = KP ? '<td></td>' : '', kirAlti = P => { const m = new Map(); P.rows.forEach(r => { if (!r.doubt) r.kiris.forEach(q => m.set(q.h, (m.get(q.h) || 0) + q.len)); }); return [...m].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([hk]) => `${fmt(Math.max(0, P.h - Math.max(0, hk - W.tSlab)))} m`).join(', '); };
    let h = '<thead><tr><th>Kat / kalınlık</th><th class="n">Uzunluk (m)</th><th class="n">Brüt (m²)</th><th class="n">Boşluk üstü, parapet (+m²)</th><th class="n">Boşluk düşümü (−m²)</th>' + (KP ? '<th class="n">Kiriş payı (−m²)</th>' : '') + '<th class="n">Net örgü (m²)</th><th>Katman</th></tr></thead><tbody>';
    W.plans.filter(P => !P.out).forEach(P => {
      const ka = KP && P.h > 0 ? kirAlti(P) : '';
      h += `<tr class="sub"><td colspan="${SU}">${escH(P.name)} · duvar yüksekliği ${P.h > 0 ? fmt(P.h) + ' m' : '<b>bilinmiyor</b>'}${P.h > 0 ? ` (kat ${fmt(P.H)} m − döşeme ${fmt(W.tSlab)} m)${ka ? ', kiriş altında ' + ka : ''}` : ''}</td></tr>`;
      const ok = P.rows.filter(r => !r.doubt), sp = P.rows.filter(r => r.doubt);
      ok.forEach(r => { h += `<tr><td>${cmT(r.t)}${r.mat ? ' · ' + escH(r.mat) : ''}</td>${cell(r.len)}${cell(r.gross)}<td class="n">${r.add ? fmt(r.add) + ` <small>(${r.nAdd})</small>` : ''}</td><td class="n">${r.sub ? fmt(r.sub) + ` <small>(${r.nSub})</small>` : ''}</td>${KP ? `<td class="n">${r.kirM2 > 0.005 ? fmt(r.kirM2) + ` <small>(${fmt(r.kirL)} m)</small>` : ''}</td>` : ''}${cell(r.net)}<td class="note">${r.elle ? 'elle eklenen duvar' : escH(r.layers.join(', '))}</td></tr>`; });
      if (sp.length) {
        const L = sp.reduce((a, r) => a + r.len, 0), N = sp.reduce((a, r) => a + r.net, 0);
        h += `<tr class="doubt"><td>Duvar sayılmayan parçalar (${sp.length} kalınlık)</td>${cell(L)}<td></td><td></td><td></td>${bosH}${cell(N)}<td class="note">${escH(sp.slice(0, 8).map(r => cmT(r.t) + ': ' + fmt(r.len) + ' m').join(' · '))}${sp.length > 8 ? ' ve diğerleri' : ''}. Kalınlığı 8–40 cm dışında ya da çok kısa: kolon, kasa, parapet ya da tarama kenarı; duvar toplamına girmez.</td></tr>`;
      }
    });
    h += `<tr class="sub"><td colspan="${SU}">Kalınlığa göre toplam</td></tr>`;
    W.totals.filter(t => !t.doubt).forEach(t => { h += `<tr class="strong"><td>Duvar örgüsü ${cmT(t.t)}${t.mat ? ' · ' + escH(t.mat) : ''}</td>${cell(t.len)}${cell(t.gross)}<td></td><td></td>${KP ? cell(t.kirM2) : ''}${cell(t.net)}<td></td></tr>`; });
    h += `<tr class="total"><td>Duvar toplamı</td><td></td><td></td><td></td><td></td>${KP ? cell(W.kirM2) : ''}${cell(W.net)}<td></td></tr>`;
    h += '</tbody>';
    $('#duvarTablo').innerHTML = h;
    const notes = [];
    if (W.outLen > 0.05) notes.push(`Kat planı kutularının dışında kalan ${fmt(W.outLen)} m duvar çizgisi (kesit, görünüş, detay ya da lejant) hesaba katılmadı.`);
    notes.push(escH(kirisNotu(W)));
    { const b = bagsizNotu(W); if (b) notes.push(escH(b)); }
    if (W.noH) notes.push('Bir katın yüksekliği bilinmiyor; o katın alanları 0 çıktı. Yukarıdan kat yüksekliğini girin.');
    // kaba kontrol: oda çevrelerinin yarısı
    const rooms = (S.res.rooms || []).filter(r => !r.off);
    if (rooms.length) {
      const per = {}; rooms.forEach(r => { per[r.plan] = (per[r.plan] || 0) + r.perim; });
      const kk = W.plans.filter(P => !P.out && per[P.id]).map(P => `${escH(P.name)}: çift çizgiden ${fmt(P.rows.filter(r => !r.doubt).reduce((a, r) => a + r.len, 0))} m, oda çevrelerinin yarısı ${fmt(per[P.id] / 2)} m`);
      if (kk.length) notes.push('Kaba kontrol: ' + kk.join(' · ') + '. Oda çevresine kolon ve beton perde yüzleri de girer, dış duvar ise yarım sayılır; iki sayı arasında büyük fark varsa o katta beton perde ya da tek çizgiyle çizilmiş duvar vardır.');
    }
    // boşlukların üstünde ve altında örülen duvar: net örgünün içindedir, ayrıca gösterilir
    const BP = boslukParca(W), bh = v => `<td class="n">${v[1] > 0.005 ? fmt(v[1]) + ` <small>(${v[0]})</small>` : ''}</td>`, BS = [['kapiUst', 'Kapı üstü (m²)'], ['penUst', 'Pencere üstü (m²)'], ['penAlt', 'Pencere altı (m²)'], ['penBir', 'Parapeti yazılmamış pencerede üst ve alt (m²)']].filter(q => BP.T[q[0]][0]), bs = p => BS.map(q => bh(p[q[0]])).join('');
    const parcaT = BP.top > 0.005 ? `<h4>Kapı ve pencere çevresinde örülen duvar</h4><div class="tablewrap"><table class="qty" id="duvarParca"><thead><tr><th>Kat</th>${BS.map(q => `<th class="n">${q[1]}</th>`).join('')}</tr></thead><tbody>${BP.L.map(q => `<tr><td>${escH(q.ad)}</td>${bs(q.p)}</tr>`).join('')}<tr class="total"><td>Toplam</td>${bs(BP.T)}</tr></tbody></table></div><p class="hint">${W.kiris ? 'Üst parça boşluğun üstünden kirişin altına, kiriş yoksa döşemenin altına kadar sayıldı; pencere altı döşemeden denizliğe kadardır.' : 'Üst parça boşluğun üstünden döşemenin altına kadar sayıldı; pencere altı döşemeden denizliğe kadardır.'} Bu alanlar yukarıdaki net örgünün içindedir, ayrıca eklenmez. Parantez içindeki sayı adettir.</p>` : '';
    $('#duvarNot').innerHTML = parcaT + notes.map(n => `<p class="hint">${n}</p>`).join('');
  }

  /** Kapanış kontrolü oda katları içindir: çatı planı kendi kurallarıyla ölçülür, tabloya girmez. Oda planındaki çatı yüzeyi de dıştan dışa alandan düşülür. */
  function kapanisKat() {
    const K = S.model && S.model.closure; if (!K) return null; const ct = new Set((S.model.plans || []).filter(p => p.cati).map(p => p.id));
    return Object.assign({}, K, { plans: K.plans.filter(P => !ct.has(P.id)).map(P => { const y = P.cat['çatı yüzeyi'] || 0; return y ? Object.assign({}, P, { gross: P.gross - y, nonRoom: P.nonRoom - y }) : P; }) });
  }
  function renderKapanis() {
    const box = $('#kapanisKart');
    const K = kapanisKat();
    if (!K || !K.plans.length) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    const worst = Math.max(...K.plans.map(P => P.pct));
    const eksikA = K.plans.reduce((t, P) => t + (P.dis && !P.dis.sizinti ? P.dis.top : 0), 0);
    $('#kapanisOzet').textContent = eksikA >= 0.5 ? `· odaya girmeyen ${fmt(eksikA)} m² yer var` : worst < 0.5 ? `· tutuyor, en büyük fark %${fmt(worst, 2)}` : `· fark var: %${fmt(worst, 2)}`;
    const c = (P, k) => P.cat[k] || 0;
    let h = '<thead><tr><th>Kat</th><th class="n">Dıştan dışa (m²)</th><th class="n">Duvar (−)</th><th class="n">Kapı eşiği (−)</th><th class="n">Pencere boşluğu (−)</th><th class="n">Şaft (−)</th><th class="n">Kolon (−)</th><th class="n">Kalan (m²)</th><th class="n">Odalar toplamı (m²)</th><th class="n">Fark</th></tr></thead><tbody>';
    K.plans.forEach(P => {
      h += `<tr class="${P.pct >= 0.5 ? 'doubt' : ''}"><td>${escH(P.name)}</td>${cell(P.gross)}${cell(c(P, 'duvar'))}${cell(c(P, 'kapı eşiği'))}${cell(c(P, 'pencere boşluğu'))}${cell(c(P, 'şaft / hava boşluğu'))}${cell(c(P, 'kolon'))}${cell(P.gross - P.nonRoom)}${cell(P.rooms)}<td class="n">${fmt(P.diff)} <small>(%${fmt(P.pct, 2)})</small></td></tr>`;
    });
    $('#kapanisTablo').innerHTML = h + '</tbody>';
    $('#kapanisNot').innerHTML = kapanisNotlar(K).map(n => `<p class="hint">${escH(n)}</p>`).join('');
  }
  function kapanisNotlar(K) {
    const out = [];
    K.plans.forEach(P => {
      const D = P.dis;
      if (D && D.sizinti) out.push(`${P.name}: dış duvar çizgileri kapanmadığı için dışarıdan çevreleyerek kontrol yapılamadı.`);
      else if (D && D.artan.length) out.push(`${P.name}: bina dışarıdan çevrilince hiçbir odaya girmeyen ${fmt(D.top)} m² yer kaldı: ${D.artan.map(q => `${fmt(q.a)} m²${q.near ? ' (' + q.near + ' yanında)' : ''}`).join(', ')}. Planda kırmızı çerçeveyle işaretli.`);
      else if (D) out.push(`${P.name}: bina dışarıdan çevrilip odalar ve duvarlar düşülünce açıkta yer kalmadı.`);
      if (P.outside > 0.05) out.push(`${P.name}: odaların ${fmt(P.outside)} m²'si dış duvar çizgisinin dışında (balkon, teras gibi); dıştan dışa alana eklendi.`);
      if (P.cat['çatı yüzeyi']) out.push(`${P.name}: ${fmt(P.cat['çatı yüzeyi'])} m² çatı yüzeyi oda değildir; karşılaştırmanın dışında tutuldu.`);
      P.undef.filter(u => u.a >= 0.02).forEach(u => out.push(`${P.name}: hiçbir odaya girmeyen ${fmt(u.a)} m² alan var${u.near ? ' (' + u.near + ' yanında)' : ''}. Adsız bir mahal ya da açık kalmış bir oda sınırı olabilir.`));
      P.overl.filter(u => u.a >= 0.02).forEach(u => out.push(`${P.name}: ${u.rooms.length ? u.rooms.join(' ile ') : 'iki oda'} ${fmt(u.a)} m² üst üste biniyor.`));
      if (P.labN >= 2 && P.labSum > 0) { const d = (P.labSum - P.labCalc) / P.labSum * 100; if (Math.abs(d) >= 0.5) out.push(`${P.name}: çizimdeki ${P.labN} alan yazısının toplamı ${fmt(P.labSum)} m², aynı odaların hesaplanan toplamı ${fmt(P.labCalc)} m² (fark %${fmt(d, 1)}). Hesap dıştan dışa kontrolle tutuyorsa fark yazılardadır (aynı alanın iki odaya yazılması, sıva payı gibi).`); }
    });
    return out;
  }
  /** Birden çok çatının aynı kalemleri toplanır. */
  function catiTopla(L) { const m = new Map(); L.forEach(c => c.rows.forEach(r => { const e = m.get(r.kalem); if (e) { e.v += r.v; e.not = ''; } else m.set(r.kalem, Object.assign({}, r)); })); return [...m.values()]; }
  function renderCephe() {
    const box = $('#cepheKart');
    const F = S.res && S.res.facade;
    if (!F || !F.plans.length) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    $('#cepheOzet').textContent = `· ${fmt(F.net)} m²`;
    let h = '<thead><tr><th>Kat</th><th class="n">Dış çevre (mtül)</th><th class="n">Kat yük. (m)</th><th class="n">Brüt (m²)</th><th class="n">Pencere (−m²)</th><th class="n">Dış kapı (−m²)</th><th class="n">Balkon açıklığı (−m²)</th><th class="n">Net (m²)</th><th>Not</th></tr></thead><tbody>';
    F.plans.forEach(P => {
      h += `<tr class="${P.doubt ? 'doubt' : ''}"><td>${escH(P.name)}</td>${cell(P.perim)}<td class="n">${P.H > 0 ? fmt(P.H) : '<b>?</b>'}</td>${cell(P.gross)}<td class="n">${P.winA ? fmt(P.winA) + ` <small>(${P.nWin})</small>` : ''}</td><td class="n">${P.doorA ? fmt(P.doorA) + ` <small>(${P.nDoor})</small>` : ''}</td><td class="n">${P.openA > 0.005 ? fmt(P.openA) : ''}</td>${cell(P.net)}<td class="note">${P.doubt ? 'Toprak altı dış duvar, cephe toplamına girmez: ' + escH(P.why || '') : escH(P.Hsrc || '')}</td></tr>`;
    });
    h += `<tr class="total"><td>Cephe toplamı</td>${cell(F.perim)}<td></td><td></td><td></td><td></td><td></td>${cell(F.net)}<td></td></tr>`;
    if (F.netDoubt > 0.005) h += `<tr class="doubt"><td>Toprak altı dış duvar</td><td></td><td></td><td></td><td></td><td></td><td></td>${cell(F.netDoubt)}<td class="note">cephe değil; su yalıtımı metrajına girer</td></tr>`;
    $('#cepheTablo').innerHTML = h + '</tbody>';
    const notes = ['Yaklaşık değerdir: dış çevre oda çizgilerinden çıkarıldığı için girinti, çıkıntı ve köşeler 5 cm hassasiyetle yuvarlanır. Kesin metraj için görünüş çiziminden kontrol edin.'];
    if (F.balkonDuvar > 0.005) notes.push(`Balkonların bina duvarı (${fmt(F.balkonDuvar)} m²) bu toplamda yok; oda listesinde "Dış sıva (balkonun bina duvarı)" satırlarındadır.`);
    if (F.noH) notes.push('Bir katın yüksekliği bilinmiyor; o katın brüt alanı 0 çıktı. Yukarıdan kat yüksekliğini girin.');
    $('#cepheNot').innerHTML = notes.map(n => `<p class="hint">${n}</p>`).join('');
  }

  /** Çatı kartı: planı okunan çatılar kesin, çatı planı olmayan projede tahmin sarı satırdır. */
  function renderCati() {
    const box = $('#catiKart'), K = S.res && S.res.cati; if (!K || !K.planlar.length) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden'); const ks = K.planlar.filter(c => !c.doubt && !c.markiz), al = ks.reduce((t, c) => t + c.alan, 0);
    $('#catiOzet').textContent = al > 0.005 ? `· ${fmt(al)} m²` : K.planlar.some(c => !c.tahmin && !c.markiz) ? '· kontrol edin' : '· tahmin';
    let h = '<thead><tr><th>Kalem</th><th class="n">m²</th><th class="n">mtül</th><th>Not</th></tr></thead><tbody>';
    K.planlar.forEach(c => { h += `<tr class="sub"><td colspan="4">${escH(c.ad)}${c.doubt ? ' · kontrol edin' : ''}</td></tr>`; c.rows.forEach(r => { h += `<tr class="${c.doubt ? 'doubt' : ''}"><td>${escH(r.kalem)}</td>${r.birim === 'm²' ? cell(r.v) : '<td></td>'}${r.birim === 'mtül' ? cell(r.v) : '<td></td>'}<td class="note">${escH(r.not)}</td></tr>`; }); });
    $('#catiTablo').innerHTML = h + '</tbody>';
    const inp = $('#catiEgim'); if (document.activeElement !== inp) inp.value = S.catiEgim !== undefined && S.catiEgim !== null ? fmt(S.catiEgim * 100, S.catiEgim * 100 % 1 ? 1 : 0) : ''; inp.placeholder = fmt(K.planlar[0].egim * 100, 0);
    $('#catiNot').innerHTML = K.planlar.map(c => c.not.concat(Number.isFinite(c.mahyaKot) ? [`Saçak kotu ${fmtKot(c.sacakKot)}, hesaplanan en yüksek mahya kotu ${fmtKot(c.mahyaKot)}; kesitle karşılaştırın.`] : []).map(n => `<p class="hint">${escH(n)}</p>`).join('')).join('');
  }
  $('#catiEgim').addEventListener('change', () => { const t = $('#catiEgim').value.trim(), v = parseNum(t); if (!t) S.catiEgim = undefined; else if (v >= 0 && v <= 200) S.catiEgim = v / 100; save(); recompute(); });

  const dogTur = k => k === 'kapi' ? 'Kapı' : 'Pencere', DOGCINS = { camcephe: 'cam cephe', cambolme: 'cam bölme', camkapi: 'camlı giriş kapısı', metal: 'metal kapı', celik: 'çelik kapı', cift: 'çift kanatlı iç kapı', balkon: 'camlı balkon kapısı', asansor: 'asansör kapısı' }, dogCins = e => e.cins && yurtici(S.ulke) ? ' (' + DOGCINS[e.cins] + ')' : '';
  function dogKat(e) { return e.plans.map(([n, c]) => (n || 'plan dışı') + ': ' + c).join(' · '); }
  function dogSum(list) { return list.reduce((a, e) => ({ adet: a.adet + e.adet, alan: a.alan + e.alan, boy: a.boy + e.boy }), { adet: 0, alan: 0, boy: 0 }); }
  function renderDograma() {
    const box = $('#dogramaKart');
    const D = S.res && S.res.dograma;
    if (!D) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    const sk = dogSum(D.kapi), sp = dogSum(D.pencere); { const kg = $('#dogramaKg'); if (kg) kg.classList.toggle('hidden', !yurtici(S.ulke)); }
    $('#dogramaOzet').textContent = `· ${sk.adet} kapı, ${sp.adet} pencere`;
    let h = '<thead><tr><th>Kod</th><th class="n">Genişlik (m)</th><th class="n">Yükseklik (m)</th><th class="n">Adet</th><th class="n">Toplam alan (m²)</th><th class="n">Toplam genişlik (mtül)</th><th>Katlara göre</th></tr></thead><tbody>';
    ['pencere', 'kapi'].forEach(k => {
      const L = D[k]; if (!L.length) return;
      const t = dogSum(L);
      h += `<tr class="sub"><td colspan="7">${k === 'kapi' ? 'Kapılar' : 'Pencereler'}</td></tr>`;
      L.forEach(e => { h += `<tr class="${e.hDef ? 'doubt' : ''}"><td>${e.code ? escH(e.yerel || e.code) : '<i>etiketsiz</i>'}${escH(dogCins(e))}</td>${cell(e.w)}<td class="n">${fmt(e.h)}${e.hDef ? ' <small>(varsayılan)</small>' : e.hGor ? ` <small title="${escH(e.hKaynak)}">(görünüşten)</small>` : ''}</td><td class="n">${e.adet}</td>${cell(e.alan)}${cell(e.boy)}<td class="note">${escH(dogKat(e))}${e.sill > 0 ? ' · parapet ' + fmt(e.sill) + ' m' : ''}</td></tr>`; });
      h += `<tr class="total"><td>${dogTur(k)} toplamı</td><td></td><td></td><td class="n">${t.adet}</td>${cell(t.alan)}${cell(t.boy)}<td class="note">${k === 'kapi' ? 'mtül = eşik uzunluğu' : 'mtül = denizlik uzunluğu (yanlara taşma payı hariç)'}</td></tr>`;
    });
    $('#dogramaTablo').innerHTML = h + '</tbody>';
  }

  // ---------------- mahal listesi ----------------
  const MAHAL_TUR = [['doseme', 'Döşeme', 'm²'], ['duvar', 'Duvar', 'm²'], ['tavan', 'Tavan', 'm²'], ['supurgelik', 'Süpürgelik', 'mtül']];
  const finKey = (k, tip) => k + '|' + tip;
  const finAdi = (k, tip) => { let a = S.finAd && S.finAd[finKey(k, tip)]; if (!(a && a.trim()) && k === 'supurgelik' && S.res && S.res.mahal && S.res.mahal.supurgelikKaynak === 'doseme') a = S.finAd && S.finAd[finKey('doseme', tip)]; return a && a.trim() ? a.trim() : ''; };
  const mahalKalem = (k, tur, tip) => { const a = finAdi(k, tip); const dos = k === 'supurgelik' && S.res && S.res.mahal && S.res.mahal.supurgelikKaynak === 'doseme'; return tur + ' ' + (dos ? 'döşeme ' : '') + tip + (a ? ' (' + a + ')' : ''); };
  function renderMahal() {
    const box = $('#mahalKart');
    const M = S.res && S.res.mahal;
    if (!M) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    const nTip = MAHAL_TUR.reduce((s, [k]) => s + M[k].length, 0);
    $('#mahalOzet').textContent = `· ${nTip} tip`;
    let h = '<thead><tr><th>Tür</th><th>Tip</th><th>Açıklama (siz yazın)</th><th class="n">Oda</th><th class="n">Miktar</th><th>Birim</th><th>Odalar</th></tr></thead><tbody>';
    MAHAL_TUR.forEach(([k, tur, birim]) => {
      const L = M[k]; if (!L.length) return;
      h += `<tr class="sub"><td colspan="7">${tur}${k === 'supurgelik' && M.supurgelikKaynak === 'doseme' ? ' <small>(çizimde süpürgelik tipi yok; odanın döşeme tipine göre gruplandı, ıslak hacimler hariç)</small>' : ''}</td></tr>`;
      L.forEach(e => {
        const v = birim === 'mtül' ? e.mtul : e.m2;
        const od = e.odalar.slice(0, 8).join(', ') + (e.odalar.length > 8 ? ` … (+${e.odalar.length - 8})` : '');
        h += `<tr><td>${tur}</td><td class="nw">${escH(e.tip)}</td><td><input type="text" class="finAd" data-k="${escH(finKey(k, e.tip))}" value="${escH(finAdi(k, e.tip))}" placeholder="tip adı" aria-label="${escH(tur + ' ' + e.tip)} açıklaması"></td><td class="n">${e.adet}</td>${cell(v)}<td>${birim}</td><td class="note">${escH(od)}</td></tr>`;
      });
      const t = L.reduce((s, e) => s + (birim === 'mtül' ? e.mtul : e.m2), 0);
      h += `<tr class="total"><td>${tur} toplamı</td><td></td><td></td><td class="n">${L.reduce((s, e) => s + e.adet, 0)}</td>${cell(t)}<td>${birim}</td><td class="note">${M[k + 'Eksik'] ? M[k + 'Eksik'] + ' odada ' + tur.toLocaleLowerCase('tr') + ' tipi yazılı değil' : ''}</td></tr>`;
    });
    $('#mahalTablo').innerHTML = h + '</tbody>';
    const eks = (S.res.rooms || []).filter(r => !r.off && !(r.fin && Object.keys(r.fin).length)).map(r => r.name);
    $('#mahalNot').innerHTML = eks.length ? `<p class="hint">Kaplama tipi yazılı olmayan odalar: ${escH(eks.slice(0, 12).join(', '))}${eks.length > 12 ? ' …' : ''}. Bu odalar mahal listesine girmez, diğer metrajlarda vardır.</p>` : '';
  }
  $('#mahalTablo').addEventListener('change', e => {
    const t = e.target; if (!t.classList || !t.classList.contains('finAd')) return;
    S.finAd = S.finAd || {}; S.finAd[t.dataset.k] = t.value;
    save();
    renderRooms(); renderTotals(); renderCost();
  });

  // ---------------- ek metraj: kazı, iskele, şap, kör kasa, lento, merdiven (Türkiye) ----------------
  // [ayar, ekrandaki ad, araç kendisi bulduysa e.girdi'deki adı]
  const EK_GIRDI = [['dogalZemin', 'Doğal zemin kotu (m)'], ['temelT', 'Temel kalınlığı (m)', 'temelKalinligi'], ['temelUstKotu', 'Temel üst kotu (m)', 'temelUstKotu'], ['grobetonT', 'Grobeton kalınlığı (m)'], ['calismaPayi', 'Kazıda çalışma payı (m)', 'calismaPayi'], ['lentoOturma', 'Lento oturması, her uçta (m)'], ['denizlikEn', 'Denizlik genişliği (m)']];
  function ekHesap() {
    const M = window.MetrajEk, m = S.model, r = S.res; if (!M || !r || !yurtici(S.ulke) || !r.facade || !r.rooms.some(q => !q.off)) return null;
    try { const yaz = S.extras && S.extras.texts ? S.extras.texts.map(t => t.s) : []; const e = M.hesapla(m, r, Object.assign({ yazilar: yaz, kapiH: S.doorH || 2.1, pencereH: S.winH || 1.5 }, S.ekAyar || {})); seramikSupurgelik(e); return e.satirlar.length ? e : null; } catch (x) { console.warn(x); return null; }
  }
  /** Bakanlık tarifinde seramik döşeme, yüzey ile süpürgelik birlikte m² ölçülür (15.375); süpürgeliği seramik yapacak olan bu satırı döşemeye ekler. */
  function seramikSupurgelik(e) {
    const t = (S.res.totals || []).find(q => q.group === 'oda' && /^Süpürgelik$/.test(q.kalem)), z = fiyatBaglam().zemin; if (!t || !(t.mtul > 0) || !z || !(z.seramik > 0.02)) return;
    const boy = t.mtul * z.seramik, s = { grup: 'Şap ve tesviye', kalem: 'Seramik süpürgelik, 10 cm', birim: 'm²', miktar: boy * 0.1, tahmin: true, poz: '15.375', formul: `süpürgelik ${fmt(t.mtul)} m × seramik döşeme payı %${Math.round(100 * z.seramik)} × 0,10 m`, not: 'resmî ölçüde seramik döşeme ile süpürgelik birlikte m² ölçülür; süpürgelik seramik olacaksa döşemeye ekleyin' };
    const i = e.satirlar.map(q => q.grup).lastIndexOf('Şap ve tesviye'); i < 0 ? e.satirlar.push(s) : e.satirlar.splice(i + 1, 0, s);
  }
  /** Çizimin paftasına konmuş hazır metraj cetveli (Revit çizelgesi): olduğu gibi gösterilir, toplamı sınanır, hiçbir hesaba katılmaz. */
  const HAZIR_SUTUN = [['kat', 'Kat'], ['poz', 'Poz'], ['malzeme', 'Malzeme'], ['adet', 'Adet'], ['boy', 'Boy'], ['alan', 'Alan'], ['hacim', 'Hacim']];
  function hazirDurum(c) { const h = c.tutar, a = c.adetTutar; return h === false || a === false ? 'satırların toplamı cetvelin yazdığı toplamı tutmuyor' : h ? 'satırların toplamı cetvelin yazdığı toplamla aynı' : a ? 'adet, cetvelin yazdığı toplamla aynı; hacim ve alan toplamı cetvelde yazmıyor' : 'cetvelde genel toplam yazmıyor'; }
  function hazirSutun(c) { return HAZIR_SUTUN.filter(([k]) => c.satir.some(q => k === 'adet' || (q[k] !== null && q[k] !== undefined && q[k] !== ''))); }
  function renderHazir() {
    const box = $('#hazirKart'), H = S.extras && S.extras.cetvel; if (!box) return; box.classList.toggle('hidden', !H); if (!H) return; $('#hazirOzet').textContent = `· ${H.liste.length} cetvel`;
    const B = { alan: H.alanB, hacim: H.hacimB }, SY = new Set(['adet', 'boy', 'alan', 'hacim']), say = (k, v) => v === null || v === undefined || v === '' ? '<td class="n"></td>' : `<td class="n">${k === 'adet' ? Math.round(v) : fmt(v)}</td>`;
    $('#hazirTablo').innerHTML = H.liste.map((c, i) => { const K = hazirSutun(c), kotu = c.tutar === false || c.adetTutar === false;
      return `<h3><bdi data-cevirme>${escH(c.baslik || 'Cetvel ' + (i + 1))}</bdi></h3><div class="tablewrap"><table class="qty"><thead><tr><th>Tip</th>${K.map(([k, ad]) => `<th${SY.has(k) ? ' class="n"' : ''}>${ad}${B[k] ? ` <span>${B[k]}</span>` : ''}</th>`).join('')}</tr></thead><tbody>${c.satir.map(q => `<tr><td data-cevirme><bdi>${escH(q.tip)}</bdi></td>${K.map(([k]) => k === 'boy' && q.degisken ? '<td class="n">değişken</td>' : SY.has(k) ? say(k, q[k]) : q[k] === '<varies>' ? '<td>değişken</td>' : `<td data-cevirme><bdi>${escH(q[k])}</bdi></td>`).join('')}</tr>`).join('')}<tr class="sub"><td>Toplam</td>${K.map(([k]) => ['adet', 'alan', 'hacim'].includes(k) ? say(k, c.hesap[k]) : '<td></td>').join('')}</tr></tbody></table></div><p class="hint${kotu ? ' uyar' : ''}">${hazirDurum(c)}</p>`; }).join('');
  }
  function renderEk() {
    const box = $('#ekKart'), e = S.ek = ekHesap(); if (!box) return; box.classList.toggle('hidden', !e); if (!e) return;
    const G = e.girdi.bloklar ? Object.values(e.girdi.bloklar)[0] : e.girdi; $('#ekOzet').textContent = `· ${e.satirlar.length} kalem`;
    $('#ekGirdi').innerHTML = EK_GIRDI.map(([k, ad, g]) => { const el = S.ekAyar && typeof S.ekAyar[k] === 'number', v = el ? S.ekAyar[k] : g ? G[g] : e.ayar[k]; return `<label>${ad}${el ? ' <small>siz yazdınız</small>' : ''}<input type="text" inputmode="decimal" autocomplete="off" data-ek="${k}" value="${typeof v === 'number' ? fmtIn(v) : ''}"></label>`; }).join('');
    $('#ekGirdi').querySelectorAll('[data-ek]').forEach(c => c.addEventListener('change', () => { const v = c.value.trim() === '' ? null : parseNum(c.value.replace('−', '-')); S.ekAyar = S.ekAyar || {}; if (typeof v === 'number' && Number.isFinite(v)) S.ekAyar[c.dataset.ek] = v; else delete S.ekAyar[c.dataset.ek]; save(); renderEk(); }));
    let h = '<thead><tr><th>Kalem</th><th class="n">Miktar</th><th>Birim</th><th>Poz</th><th>Nasıl bulundu</th></tr></thead><tbody>', son = ''; const tr = !window.MetrajDil || window.MetrajDil.dil === 'tr' || !window.MetrajDil.dil;
    e.satirlar.forEach(s => { if (s.grup !== son) h += `<tr class="sub"><td colspan="5">${escH(son = s.grup)}</td></tr>`; h += `<tr class="${s.tahmin ? 'doubt' : ''}"><td>${escH(s.kalem)}${s.adet ? ` <small>${s.adet} adet</small>` : ''}</td>${cell(s.miktar)}<td>${escH(s.birim)}${s.tahmin ? ' <small>tahmin</small>' : ''}</td><td class="nw">${escH(s.poz || '')}</td><td class="note"${tr ? '' : ' lang="tr" data-cevirme'}>${escH(s.formul)}${s.not ? '. ' + escH(s.not[0].toLocaleUpperCase('tr') + s.not.slice(1)) : ''}</td></tr>`; });
    $('#ekTablo').innerHTML = h + '</tbody>';
  }

  // ---------------- toplam ----------------
  function renderTotals() {
    const res = S.res;
    const inc = res.rooms.filter(r => !r.off);
    let h = '<thead><tr><th>Kalem</th><th class="n">m²</th><th class="n">mtül</th><th>Not</th></tr></thead><tbody>';
    if (!inc.length && !res.totals.length && res.kalip && res.kalip.rows.length) {
      const K = res.kalip, sb = K.totals.reduce((s, t) => s + t.beton, 0), sk = K.totals.reduce((s, t) => s + t.kalip, 0);
      h += `<tr class="sub"><td colspan="4">Oda metrajı yok; beton ve kalıp (ayrıntı 4b'de)</td></tr><tr class="strong"><td>Kalıp</td>${cell(sk)}<td></td><td class="note">beton ${fmt(sb)} m³</td></tr>`;
    }
    if (res.tesisat && res.tesisat.satir.length) {
      h += '<tr class="sub"><td colspan="4">Mekanik ve elektrik (ayrıntı 4t\'de)</td></tr>';
      res.tesisat.satir.filter(s => s.tanim).forEach(s => { h += `<tr><td>${escH(s.ad)}</td>${cell(s.m2)}${cell(s.birim === 'm' ? s.toplam : undefined)}<td class="note">${s.birim === 'adet' ? tesMiktar(s) + ' adet' : ''}</td></tr>`; });
    }
    if (inc.length) {
      h += `<tr class="sub"><td colspan="4">Oda listesi (${inc.length} oda)</td></tr>`;
      inc.forEach(r => {
        const net = r.rows.find(x => /^(Duvar sıvası|Dış sıva)/.test(x.kalem));
        h += `<tr><td>${escH(r.name)}</td>${cell(r.area)}${cell(r.perim)}<td class="note">${escH(r.planName ? r.planName + ' · ' : '')}taban alanı ve çevre · duvar sıvası ${fmt(net ? net.m2 : undefined)} m² · duvar yük. ${fmt(r.h)} m</td></tr>`;
      });
      h += `<tr class="total"><td>Toplam taban alanı</td>${cell(inc.reduce((s, r) => s + tabanA(r), 0))}${cell(inc.reduce((s, r) => s + r.perim, 0))}<td class="note">çevre toplamı mtül sütununda</td></tr>`;
    }
    const odaT = res.totals.filter(t => t.group === 'oda');
    const katT = res.totals.filter(t => t.group !== 'oda');
    if (odaT.length) {
      h += '<tr class="sub"><td colspan="4">Oda kalemleri toplamı</td></tr>';
      odaT.forEach(t => { h += `<tr class="${t.strong ? 'strong' : ''}"><td>${escH(t.kalem)}</td>${cell(t.m2)}${cell(t.mtul)}<td class="note">${t.m3 !== undefined ? fmt(t.m3) + ' m³' : ''}${t.adet !== undefined ? t.adet + ' adet' + (t.why ? ' · ' + escH(t.why) : '') : ''}</td></tr>`; });
      // kat kat özet
      if ((S.model.plans || []).length > 1) {
        h += '<tr class="sub"><td colspan="4">Kat kat özet</td></tr>';
        S.model.plans.forEach(pl => {
          const rs = inc.filter(r => r.plan === pl.id);
          if (!rs.length) return;
          const sum = k => rs.reduce((s2, r) => { const x = r.rows.find(q => q.kalem.startsWith(k)); return s2 + (x ? ((k === 'Süpürgelik' ? x.mtul : (x.m2 || x.mtul)) || 0) : 0); }, 0);
          h += `<tr><td>${escH(pl.name)}</td>${cell(rs.reduce((s2, r) => s2 + tabanA(r), 0))}${cell(sum('Süpürgelik'))}<td class="note">${rs.length} oda · zemin m² · süpürgelik mtül · duvar sıvası ${fmt(sum('Duvar sıvası'))} m² · boya ${fmt(sum('Duvar boyası'))} m² · seramik ${fmt(sum('Duvar seramiği'))} m²</td></tr>`;
        });
      }
    }
    if (katT.length) {
      h += '<tr class="sub"><td colspan="4">Çizim kalemleri toplamı (katman katman, odalar + oda dışı)</td></tr>';
      katT.forEach(t => {
        h += `<tr class="${t.doubt ? 'doubt' : ''}"><td>${escH(t.kalem)}</td>${cell(t.m2)}${cell(t.mtul)}<td class="note">${t.outside ? 'oda dışı kalem içerir' : ''}</td></tr>`;
      });
    }
    { const W = res.walls;
      if (W && W.totals.some(t => !t.doubt)) {
        h += '<tr class="sub"><td colspan="4">Duvar örgüsü (çift çizgiden, boşluklar düzeltilmiş, ayrıntı 4d\'de)</td></tr>';
        W.totals.filter(t => !t.doubt).forEach(t => { h += `<tr><td>Duvar örgüsü ${cmT(t.t)}${t.mat ? ' · ' + escH(t.mat) : ''}</td>${cell(t.net)}${cell(t.len)}<td class="note">mtül = duvar ekseni uzunluğu</td></tr>`; });
        if (W.netDoubt > 0.005) h += `<tr class="doubt"><td>Duvar sayılmayan parçalar (kolon, kasa, parapet)</td>${cell(W.netDoubt)}<td></td><td class="note">kalınlığı 8–40 cm dışında ya da çok kısa; duvar toplamına girmez</td></tr>`;
      } }
    { const F = res.facade;
      if (F && F.net > 0.005) {
        h += '<tr class="sub"><td colspan="4">Dış cephe (yaklaşık, ayrıntı 4e\'de)</td></tr>';
        h += `<tr><td>Dış cephe (sıva, boya ya da mantolama)</td>${cell(F.net)}${cell(F.perim)}<td class="note">pencere ve dış kapı düşülmüş · mtül = kat dış çevreleri toplamı</td></tr>`;
        if (F.netDoubt > 0.005) h += `<tr class="doubt"><td>Toprak altı dış duvar</td>${cell(F.netDoubt)}<td></td><td class="note">cephe değil; su yalıtımı metrajına girer</td></tr>`;
      } }
    { const K = res.cati, L = K ? K.planlar.filter(c => !c.doubt) : [];
      if (L.length) { h += '<tr class="sub"><td colspan="4">Çatı (ayrıntı 4f\'de)</td></tr>'; catiTopla(L).forEach(r => { h += `<tr><td>${escH(r.kalem)}</td>${r.birim === 'm²' ? cell(r.v) : '<td></td>'}${r.birim === 'mtül' ? cell(r.v) : '<td></td>'}<td class="note">${escH(r.not)}</td></tr>`; }); }
      if (K && !L.some(c => !c.markiz)) { const c = K.planlar.find(q => !q.markiz), r = c && c.rows[0]; if (r) h += `${L.length ? '' : '<tr class="sub"><td colspan="4">Çatı (ayrıntı 4f\'de)</td></tr>'}<tr class="doubt"><td>${escH(r.kalem)}</td>${cell(r.v)}<td></td><td class="note">${escH(c.not[0] || '')}</td></tr>`; } }
    { const D = res.dograma;
      if (D) {
        h += '<tr class="sub"><td colspan="4">Doğrama (kapı ve pencere çizelgesi, ayrıntı 4g\'de)</td></tr>';
        ['pencere', 'kapi'].forEach(k => { if (!D[k].length) return; const t = dogSum(D[k]);
          h += `<tr><td>${dogTur(k)} doğraması (${t.adet} adet)</td>${cell(t.alan)}${cell(t.boy)}<td class="note">${k === 'kapi' ? 'mtül = eşik uzunluğu' : 'mtül = denizlik uzunluğu'} · ${escH(D[k].filter(e => e.code).slice(0, 10).map(e => (e.yerel || e.code) + ': ' + e.adet).join(', '))}</td></tr>`; });
      } }
    { const M = res.mahal;
      if (M) {
        h += '<tr class="sub"><td colspan="4">Mahal listesi (kaplama tiplerine göre, ayrıntı 4h\'de)</td></tr>';
        MAHAL_TUR.forEach(([k, tur, birim]) => M[k].forEach(e => { h += `<tr><td>${escH(mahalKalem(k, tur, e.tip))}</td>${birim === 'm²' ? cell(e.m2) : '<td></td>'}${birim === 'mtül' ? cell(e.mtul) : '<td></td>'}<td class="note">${e.adet} oda</td></tr>`; }));
      } }
    { const D = donatiHesap();
      if (D && D.aktif && D.aktif.length) {
        h += '<tr class="sub"><td colspan="4">Donatı (çizimdeki etiketlerden, ayrıntı 4c\'de)</td></tr>';
        D.aktif.forEach(r => { h += `<tr><td>${capAd(r.d)}</td><td></td><td></td><td class="note">${fmt(r.kg)} kg</td></tr>`; });
        h += `<tr class="strong"><td>Donatı toplamı</td><td></td><td></td><td class="note">${fmt(D.toplamA)} kg (${fmt(D.toplamA / 1000)} ton)</td></tr>`;
      } }
    const mg = manualGroups();
    if (mg.length) {
      h += '<tr class="sub"><td colspan="4">Elle ölçümler (aynı adlılar toplandı)</td></tr>';
      mg.forEach(g => { h += `<tr><td>${escH(g.ad)}</td>${g.birim === 'm²' ? cell(g.v) : '<td></td>'}${g.birim === 'mtül' ? cell(g.v) : '<td></td>'}<td class="note">${g.birim === 'adet' ? g.v + ' adet' : ''}${g.n > 1 ? ` · ${g.n} ölçüm` : ''}</td></tr>`; });
    }
    h += '</tbody>';
    $('#toplamTablo').innerHTML = h;
  }

  // ---------------- yaklaşık maliyet ----------------
  // Miktarlar bu çizimden gelir; poz no ve birim fiyatı kullanıcı yazar (uydurulmaz).
  // Fiyatlar tarayıcıda kalem adına göre saklanır, başka projelerde de hazır gelir.
  const FKEY = LS + 'fiyat';
  const fiyatlar = () => { try { return JSON.parse(localStorage.getItem(FKEY + ulkeEk()) || '{}'); } catch (_) { return {}; } };
  function costItems() {
    const res = S.res, out = [];
    if (!res) return out;
    const add = (src, kalem, ops, key, ek) => { const o = ops.filter(x => x[1] !== undefined && Number.isFinite(x[1]) && Math.abs(x[1]) > 1e-9); if (o.length) out.push(Object.assign({ key: src + '|' + (key || kalem), src, kalem, ops: o }, ek)); };
    res.totals.filter(t => t.group === 'oda' && !/^Hacim/.test(t.kalem) && !(res.dograma && /^(Kapı|Pencere)$/.test(t.kalem))).forEach(t => add('Oda kalemleri', t.kalem, [['m²', t.m2], ['mtül', t.mtul], ['m³', t.m3], ['adet', t.adet]]));
    res.totals.filter(t => t.group !== 'oda').forEach(t => add('Çizim kalemleri', t.kalem, [['m²', t.m2], ['mtül', t.mtul]]));
    if (res.tesisat) res.tesisat.satir.filter(s => s.tanim).forEach(s => add('Mekanik ve elektrik', s.ad, s.birim === 'adet' ? [['adet', tesMiktar(s)]] : [['m²', s.m2], ['mtül', s.toplam]].filter(o => o[1] !== undefined)));
    if (res.kalip && res.kalip.totals) res.kalip.totals.forEach(t => { add('Kalıp planı', t.tip + ' betonu', [['m³', t.beton]]); add('Kalıp planı', t.tip + ' kalıbı', [['m²', t.kalip]]); });
    { const D = donatiHesap(); if (D && D.aktif && D.aktif.length) { const ince = D.aktif.filter(r => r.d < 13).reduce((s, r) => s + r.kg, 0); add('Donatı', D.tablo ? 'Betonarme demiri Ø12,5 ve altı' : 'Betonarme demiri Ø8–Ø12', [['ton', ince / 1000], ['kg', ince]]); add('Donatı', D.tablo ? 'Betonarme demiri Ø16 ve üstü' : 'Betonarme demiri Ø14 ve üstü', [['ton', (D.toplamA - ince) / 1000], ['kg', D.toplamA - ince]]); } }
    if (res.walls) res.walls.totals.filter(t => !t.doubt).forEach(t => add('Duvar örgüsü', 'Duvar örgüsü ' + cmT(t.t) + (t.mat ? ' ' + t.mat.toLocaleLowerCase('tr') : ''), [['m²', t.net], ['mtül', t.len]], null, { t: t.t, mat: t.mat }));
    if (res.facade && res.facade.net > 0.005) add('Dış cephe', 'Dış cephe (sıva, boya ya da mantolama)', [['m²', res.facade.net], ['mtül', res.facade.perim]]);
    if (res.cati) catiTopla(res.cati.planlar.filter(c => !c.doubt)).forEach(r => add('Çatı', r.kalem, [[r.birim, r.v]]));
    if (res.dograma) ['pencere', 'kapi'].forEach(k => res.dograma[k].forEach(e => { const ad = dogTur(k) + ' ' + (e.yerel || e.code || 'etiketsiz') + ' ' + fmt(e.w) + '×' + fmt(e.h); add('Doğrama', ad + dogCins(e), [['adet', e.adet], ['m²', e.alan], ['mtül', e.boy]], null, { kod: e.code || '', en: e.w, boy: e.h, cins: e.cins, adet: e.adet, eski: /^(cift|balkon|asansor)$/.test(e.cins || '') ? 'Doğrama|' + ad : '' }); }));
    if (res.mahal) MAHAL_TUR.forEach(([k, tur, birim]) => res.mahal[k].forEach(e => add('Mahal listesi', mahalKalem(k, tur, e.tip), [[birim, birim === 'mtül' ? e.mtul : e.m2]], tur + ' ' + e.tip, { tur: k, tip: finAdi(k, e.tip) || e.tip })));
    manualGroups().forEach(g => add('Elle ölçüm', g.ad, [[g.birim, g.v]]));
    (S.blockRows || []).filter(o => S.blokMal[o.n]).forEach(o => add('Blok sayımı', o.n, [['adet', o.pts.length]]));
    return out;
  }
  // ortalama fiyatlar yalnız Türkiye için: Bakanlığın aylık listesi (fiyat-tr.js). Kapatılırsa bütün fiyatlar boş gelir
  const FT = () => yurtici(S.ulke) && window.MetrajFiyat && window.MetrajFiyat.tr, ortAcik = () => !!FT() && localStorage.getItem(LS + 'ortfiyat') !== '0';
  const SERAMIK_ODA = /BANYO|DUS\b|WC|LAVABO|TUVALET|MUTFAK|HOL|KORIDOR|MERDIVEN|SAHANLIK|GIRIS|ANTRE|BALKON|TERAS|ISLAK|CAMASIR|KILER|MESCIT|DUKKAN|TICARI|TEZGAH/, SAP_ODA = /OTOPARK|GARAJ|SIGINAK|DEPO|KAZAN|KOMUR|TEKNIK|MAKINE|SU DEPOSU|HIDROFOR|TESISAT|ARDIYE/, duzAd = s => String(s || '').toLocaleUpperCase('tr').replace(/İ/g, 'I').replace(/Ş/g, 'S').replace(/Ğ/g, 'G').replace(/Ü/g, 'U').replace(/Ö/g, 'O').replace(/Ç/g, 'C');
  /** Fiyat seçiminde kullanılan bilgiler: odaların kaplama payları ve mahal listesinin hangi türleri örttüğü */
  function fiyatBaglam() {
    const res = S.res, z = { parke: 0, seramik: 0, sap: 0 }, F = FT(); let top = 0;
    for (const r of res.rooms) { const s = (r.rows || []).find(q => /^Zemin alanı/.test(q.kalem)); if (!s || !(s.m2 > 0)) continue; const n = duzAd(r.name || r.autoName); top += s.m2; z[SAP_ODA.test(n) ? 'sap' : r.wet || r.balkon || SERAMIK_ODA.test(n) ? 'seramik' : 'parke'] += s.m2; }
    const zemin = top > 0 ? { parke: z.parke / top, seramik: z.seramik / top, sap: z.sap / top } : null, mahal = {};
    if (res.mahal && F) { const oda = rx => res.totals.filter(t => t.group === 'oda' && rx.test(t.kalem)).reduce((a, t) => a + (t.m2 || 0), 0), hedef = { doseme: oda(/^Zemin alanı/), duvar: oda(/^Duvar (boyası|seramiği)/), tavan: oda(/^Tavan alanı/) };
      for (const k in hedef) { const m = (res.mahal[k] || []).filter(e => F.kaplama(k, finAdi(k, e.tip) || e.tip)).reduce((a, e) => a + (e.m2 || 0), 0); mahal[k] = hedef[k] > 0 && m > 0.5 * hedef[k]; } mahal.supurgelik = mahal.doseme && (res.mahal.supurgelik || []).length > 0; }
    // kalıp planının betonu: çizimde en çok yazan taşıyıcı beton sınıfı
    const Z = window.MetrajMalzeme, sn = Z && S.extras && S.extras.texts && res.kalip ? Z.sinif(S.extras.texts.map(t => t.s)).beton[0] : null, beton = sn ? { poz: Z.betonPoz(sn[0]), ad: Z.tamAd(sn[0]) } : null;
    return { zemin, mahal, H: S.H, beton };
  }
  const PKEY = LS + 'piyasakat', piyasaKatsayi = () => { try { return JSON.parse(localStorage.getItem(PKEY) || '{}') || {}; } catch (_) { return {}; } };
  function costCalc() {
    const PK = piyasaKatsayi(), D = ortAcik() ? FT() : null, bag = D && S.res ? fiyatBaglam() : null;
    const F = fiyatlar(), rows = costItems().map(it => {
      const f = F[it.key] || (it.eski && F[it.eski]) || {}, elle = f.fiyat > 0 || f.sifir === true, d = D ? D.fiyat(it, bag) : null, dop = d && !d.yok ? it.ops.find(o => o[0] === d.birim) : null;
      const op = it.ops.find(o => o[0] === f.birim) || dop || it.ops[0];
      // ortalama fiyat kendi biriminde bellidir; kullanıcı başka birim seçerse tutar aynı kalacak biçimde çevrilir
      const ort = dop ? d.fiyat * (op === dop ? 1 : dop[1] / op[1]) : 0, fiyat = f.sifir === true ? 0 : elle ? f.fiyat : ort, tutar = op[1] * fiyat;
      // beklenen piyasa fiyatı: poz fiyatı × işin katsayısı; kendi fiyatınız yazılıysa iki sütunda da o durur
      const py = dop && !elle ? D.piyasa(d, PK) : null, piy = elle ? fiyat : dop ? (py ? py.fiyat : d.fiyat) * (op === dop ? 1 : dop[1] / op[1]) : 0;
      return Object.assign(it, { piy, piyT: op[1] * piy, piyYok: !!(dop && !elle && !py), piyTah: !!(py && py.tahmin), piyG: py ? py.gruplar : [], fd: dop && !elle ? d : null, piyIsc: py ? py.isc : dop ? d.isc : null, cev: dop && op !== dop ? dop[1] / op[1] : 1, poz: f.poz || (dop && !elle ? d.poz : ''), birim: op[0], miktar: op[1], fiyat, tutar, elle, ort, ortAd: dop ? d.ad : '', tahmin: !!(d && d.tahmin), yok: d && d.yok ? d.yok : '', iscPay: dop ? d.isc : null });
    });
    const toplam = rows.reduce((a, r) => a + r.tutar, 0), elleT = rows.reduce((a, r) => a + (r.elle ? r.tutar : 0), 0);
    const kar = (() => { const v = parseNum(localStorage.getItem(LS + 'kar')); return v >= 0 && v <= 100 ? v : 25; })();
    // Bakanlık fiyatlarının içinde %25 kâr ve genel gider vardır; oran yalnız elle yazılan fiyatlara eklenir
    const karT = elleT * kar / 100, genel = toplam + karT;
    const bilinen = rows.filter(r => r.tutar > 0 && r.iscPay !== null), bt = bilinen.reduce((a, r) => a + r.tutar, 0), iscOran = bt > 0 ? bilinen.reduce((a, r) => a + r.tutar * r.iscPay, 0) / bt : 0;
    const toplamP = rows.reduce((a, r) => a + r.piyT, 0), genelP = toplamP + karT, bp = bilinen.reduce((a, r) => a + r.piyT, 0), iscP = genelP * (bp > 0 ? bilinen.reduce((a, r) => a + r.piyT * r.piyIsc, 0) / bp : 0);
    return { rows, toplam, elleT, kar, karT, genel, iscOran, isc: genel * iscOran, ort: !!D, toplamP, genelP, iscP };
  }
  /** Takribi bütçe için binanın büyüklüğü: brüt alan, taban, kat ve daire sayısı, asansör */
  function binaOzet() {
    const m = S.model, res = S.res; if (!m || !res) return null; const K = kapanisKat(), pl = (m.plans || []).filter(p => !p.cati), bl = new Map();
    const od = {}; res.rooms.forEach(r => { if (r.bosluk) return; (od[r.plan] = od[r.plan] || []).push(r); });
    let alan = 0, daire = 0, asn = 0; for (const p of pl) {
      const R = od[p.id] || []; if (!R.length) continue; const k = K && K.plans.find(q => q.id === (p.kopyaOf || p.id)), ic = R.reduce((a, r) => a + (r.area || 0), 0), a = k && k.gross > ic * 0.9 ? k.gross : ic * 1.18;
      alan += Math.max(0, a - R.reduce((q, r) => q + (r.altVar ? r.area || 0 : 0), 0)); /* iki kat yüksek salonun üst katında döşeme yoktur */ daire += R.filter(r => /MUTFAK/.test(duzAd(r.name || r.autoName)) && !/OFIS|DOLAP/.test(duzAd(r.name || r.autoName))).length;
      const b = bl.get(p.blok || '') || { a: [], asn: 0 }; b.a.push(a); b.asn = Math.max(b.asn, res.rooms.filter(r => r.plan === p.id && (r.boslukTur === 'asansor' || r.bosluk === 'asansor' || (/ASANSOR/.test(duzAd(r.name || r.autoName)) && !/MAK(?!INE ?DAIRESIZ)|HOL/.test(duzAd(r.name || r.autoName)) && r.area < 14))).length); bl.set(p.blok || '', b);
    }
    let taban = 0, kat = 0; for (const b of bl.values()) { const x = Math.max(...b.a); taban += x; kat = Math.max(kat, b.a.filter(v => v >= 0.25 * x).length); asn += b.asn; }
    if (!alan && res.kalip && res.kalip.totals) { const d = res.kalip.totals.find(t => /^Döşeme/.test(t.tip)), sb = (res.kalip.katlar || []).filter(k => /SU ?BASMAN/.test(duzAd(k.kat))).reduce((t, k) => t + (((k.tipler || []).find(q => q.tip === 'Döşeme') || {}).beton || 0), 0), dB = d ? (d.beton > sb + 0.01 ? d.beton - sb : d.beton) : 0; /* su basman döşemesi inşaat alanına katılan ayrı bir kat değildir */ if (dB > 0) { alan = dB / (S.t > 0.05 ? S.t : 0.15) * 1.1; kat = Math.max(1, (res.kalip.plans || []).length); } }
    return { alan, taban, kat: kat || 1, daire, asansor: { adet: asn, durak: kat } };
  }
  function butceCalc(C2, piyasa) {
    const D = FT(); if (!D || !ortAcik()) return null; const b = binaOzet() || { alan: 0, taban: 0, kat: 1, daire: 0, asansor: { adet: 0, durak: 0 } }, top = src => C2.rows.filter(r => r.src === src).reduce((a, r) => a + r.tutar, 0), kt = (S.res.kalip && S.res.kalip.totals) || [], beton = kt.reduce((a, t) => a + (t.beton || 0), 0);
    const ince = top('Oda kalemleri') > 0;
    return Object.assign(D.butce(Object.assign(b, { cizim: piyasa ? C2.genelP : C2.genel, cizimIsc: piyasa ? C2.iscP : C2.isc, piyasa: piyasa ? piyasaKatsayi() : null, ince, statik: ince && top('Kalıp planı') > 0 && beton > 0.05 * b.alan, demirVar: top('Donatı') > 0, beton, catiVar: C2.rows.some(r => r.src === 'Çatı' && r.tutar > 0 && !/^(Teras, bahçe|Giriş saçağı)/.test(r.kalem)), /* otopark üstü ve giriş saçağı binanın çatısı değildir */ H: S.H, tas: S.model && S.model.tasiyici || null }), S.butce || {}), { g: b });
  }
  const tl = v => fmt(Math.round(v), 0), mlyn = v => v >= 1e6 ? fmt(v / 1e6, v >= 1e8 ? 0 : 1) + ' milyon TL' : tl(Math.round(v / 1000) * 1000) + ' TL';
  function renderButce(C2) {
    const box = $('#butceKutu'); if (!box) return; const B = butceCalc(C2), BP = B && butceCalc(C2, true); box.classList.toggle('hidden', !B); if (!B) { box.innerHTML = ''; return; }
    const alanKutu = `<label>İnşaat alanı <input type="text" class="kucuk" inputmode="decimal" data-b="alan" value="${B.alan > 0 ? fmtIn(Math.round(B.alan)) : ''}"> m²</label>`;
    if (B.yontem === 'alan') { box.innerHTML = `<h3>Takribi bütçe</h3><p class="hint">Bu çizimden binanın alanı okunamadı. Toplam inşaat alanını yazarsanız yaklaşık bütçe çıkar. ${alanKutu}</p>`; bagla(); return; }
    const sat = q => `<tr><td>${escH(q.ad)}</td><td class="n">${q.deger !== undefined ? `<input type="text" class="kucuk" inputmode="decimal" data-b="${q.k}" value="${fmtIn(q.deger)}"> ${q.birim}` : ''}${q.k === 'asansor' ? ` × <input type="text" class="orta" inputmode="decimal" data-b="asansorF" value="${fmtIn(Math.round(q.bf))}"> TL` : ''}</td><td class="n">${tl(q.tutar)}</td><td class="n">${tl(pt(q.k))}</td></tr>`, pt = k => { const q = BP.satir.concat(BP.ek).find(e => e.k === k); return q ? q.tutar : k === 'kdv' ? BP.kdv : 0; };
    let h = `<h3>Takribi bütçe, binanın tamamı</h3><div class="butceIki"><p class="butceToplam"><span>Poz fiyatlarıyla (Bakanlık)</span><b>${mlyn(B.bina)}</b><span>m² başına ${tl(B.m2Yapim)} TL</span></p>${B.yontem === 'm2' ? '' : `<p class="butceToplam piy"><span>Beklenen piyasa fiyatıyla</span><b>${mlyn(BP.bina)}</b><span>m² başına ${tl(BP.m2Yapim)} TL</span></p>`}</div><p class="hint">${B.yontem === 'm2' ? 'Binanın yapımıdır, KDV hariçtir. Bu çizimde odalar okunmadığı için bina Bakanlığın m² maliyetinden hesaplandı; piyasa sütunu bu yüzden aynıdır.' : 'İkisi de binanın yapımıdır, KDV hariçtir; yüklenici kârı ikisinin de içindedir.'}</p>`;
    h += `<p>Proje, ruhsat, denetim, beklenmeyen giderler ve KDV eklenince ${B.yontem === 'm2' ? `<b>${mlyn(B.toplam)}</b>` : `poz fiyatlarıyla <b>${mlyn(B.toplam)}</b>, beklenen piyasa fiyatıyla <b>${mlyn(BP.toplam)}</b>`}. Arsa hariçtir.</p>`;
    h += `<p class="hint">Müteahhitten alacağınız m² fiyatını piyasa sütunuyla karşılaştırın; gerçek tutar bunun %15 altında ya da üstünde çıkabilir. ${alanKutu}</p>`;
    h += `<div class="tablewrap"><table class="qty butce"><thead><tr><th>Gider</th><th class="n">Oran ya da birim (değiştirebilirsiniz)</th><th class="n">Poz fiyatıyla (TL)</th><th class="n">Beklenen piyasa (TL)</th></tr></thead><tbody>`;
    h += B.satir.map(sat).join('') + `<tr class="total"><td>Binanın yapımı</td><td class="n">KDV hariç</td><td class="n">${tl(B.bina)}</td><td class="n">${tl(BP.bina)}</td></tr>`;
    h += `<tr class="alt"><td>Bunun malzemesi</td><td class="n">%${fmt(100 * B.malzeme / B.bina, 0)}</td><td class="n">${tl(B.malzeme)}</td><td class="n">${tl(BP.malzeme)}</td></tr><tr class="alt"><td>Bunun işçiliği</td><td class="n">%${fmt(100 * B.iscilik / B.bina, 0)}</td><td class="n">${tl(B.iscilik)}</td><td class="n">${tl(BP.iscilik)}</td></tr><tr class="alt"><td>Bunun yüklenici kârı ve genel gideri</td><td class="n">%${fmt(100 * B.yuklenici / B.bina, 0)}</td><td class="n">${tl(B.yuklenici)}</td><td class="n">${tl(BP.yuklenici)}</td></tr>`;
    h += B.ek.map(sat).join('') + sat({ k: 'kdv', ad: 'KDV', deger: B.kdvOran, birim: '%', tutar: B.kdv }) + `<tr class="strong"><td>Takribi toplam (arsa hariç)</td><td></td><td class="n">${tl(B.toplam)}</td><td class="n">${tl(BP.toplam)}</td></tr></tbody></table></div>`;
    { const t = B.g.tas; if (t && B.satir.some(q => q.k === 'statik')) h += `<p class="hint">Taşıyıcı sistem birlikte yüklediğiniz statik projeden alındı (${escH(t.dosya.join(', '))}): ${fmt(t.beton)} m³ beton, ${fmt(t.kalip)} m² kalıp, ${t.kat} kat.</p>`; else if (t && B.satir.some(q => q.k === 'karkas')) h += `<p class="hint">Birlikte yüklediğiniz statikte binanın bütün katları okunamadı (${fmt(t.beton)} m³ beton bulundu). Taşıyıcı sistem bu yüzden m² kabulüyle hesaplandı.</p>`; }
    h += `<p class="hint">Karşılaştırma: Bakanlığın 2026 yapı maliyeti ${B.sinif} sınıfı için ${tl(B.m2Resmi)} TL/m²; Aralık fiyatlarıyla yaklaşık ${tl(B.m2Guncel)} TL/m². Bu ortalamayla binanın yalnız yapımı ${mlyn(B.resmi)} eder; yukarıdaki "Binanın yapımı" satırıyla (${mlyn(B.bina)}) karşılaştırın. KDV, proje, ruhsat ve beklenmeyen giderler ikisinde de yoktur.</p>`;
    h += `<details><summary>Bu sayılar nereden geliyor?</summary><p class="hint">Ölçülen işlerin fiyatı ${escH(FT().KAYNAK)} ortalamalarıdır. Taşıyıcı sistem, çizimde statik proje yoksa m² başına 0,39 m³ beton, 37 kg demir ve 2,2 m² kalıp kabulüyle hesaplanır. Beklenen piyasa fiyatı, poz fiyatının işin türüne göre bir katsayıyla çarpılmasıdır; katsayılar aşağıdaki fiyat tablosunun altındadır ve değiştirilebilir. Piyasa fiyatları TÜİK bina inşaatı maliyet endeksine bağlıdır (son yıllık artış %${fmt(FT().piyasaNot.yillik)}) ve her ay kendiliğinden artar; bugün Aralık 2026 fiyatının ${fmt(FT().piyasaNot.kat)} katıdır. Kazı, tesisat, elektrik, küçük işler ve asansör iki sütunda da aynıdır. Tesisat, elektrik, kazı ve küçük işler, imalat yüzdeleri cetvelindeki payların Bakanlığın m² maliyetine uygulanmasıyla eklenir; ölçülen işler pahalı çıkınca bunlar büyümez. Yapı denetim oranı 4708 sayılı Kanunun 5. maddesindendir. KDV genel oran %20'dir. Proje, ruhsat, bağlantı ve beklenmeyen gider payları yaygın kabullerdir; teklif aldıkça değiştirin.</p></details>`;
    if (S.butce && Object.keys(S.butce).length) h += `<p><button type="button" class="linklike" id="butceSifirla">Bütçedeki değerleri ortalamaya döndür</button></p>`;
    box.innerHTML = h; bagla();
    function bagla() {
      box.querySelectorAll('[data-b]').forEach(el => el.addEventListener('change', () => { const v = parseNum(el.value), k = el.dataset.b; S.butce = S.butce || {}; if (v >= 0 && !(k === 'alan' && v === 0)) S.butce[k] = v; else delete S.butce[k]; save(); renderCost(); }));
      const s = $('#butceSifirla'); if (s) s.addEventListener('click', () => { S.butce = {}; save(); renderCost(); });
    }
  }
  // ---------------- malzeme ihtiyaç listesi (sarfiyat.js): maliyetteki iş ve kabullerle aynı, yalnız okur ----------------
  const SARF0 = () => ({ sarf: {}, fire: {}, paket: {} });
  const sarfOku = () => { try { return Object.assign(SARF0(), JSON.parse(localStorage.getItem(LS + 'sarfiyat') || '{}')); } catch (_) { return SARF0(); } };
  const sarfKaydet = A => localStorage.setItem(LS + 'sarfiyat', JSON.stringify(A));
  const sarfYaz = v => String(+v.toPrecision(4)).replace('.', ','), malzMik = (v, b) => b === 'adet' ? fmt(Math.ceil(v - 1e-6), 0) : b === 'kg' && v >= 100 ? fmt(Math.round(v), 0) : fmt(v);
  function malzemeHesap() {
    const M = window.MetrajSarfiyat, D = FT(); if (!M || !D || !S.res) return null; const bag = fiyatBaglam();
    const H = M.hesapla(costItems().map(it => { const d = D.fiyat(it, bag), o = d && !d.yok && d.liste ? it.ops.find(q => q[0] === d.birim) : null; return o ? { kalem: it.kalem, birim: o[0], miktar: o[1], liste: d.liste } : null; }).filter(Boolean), sarfOku());
    // demir: çubuk çubuk kesim listesi varsa Bakanlık fire oranı yerine o kullanılır
    const K = H && H.malzeme.some(m => /^d(Ince|Kalin)$/.test(m.k)) ? kesimHesap() : null; if (!K) return H; const A = sarfOku();
    const dem = K.caplar.map(c => { const k = 'demir' + c.d, f = A.fire[k] > 0 ? A.fire[k] : 0, n = Math.ceil(c.cubuk * (1 + f / 100) - 1e-9), u = uzunKg(c); return { k, ad: 'Nervürlü demir ' + capAd(c.d), birim: 'kg', kume: 'Beton ve demir', kesim: c, uzun: u, ihtiyac: c.netKg + u, fire: f, al: n * 12 * c.kgm + u, paket: null, paketAd: 'çubuk', paketSay: n }; });
    const beton = H.malzeme.filter(m => /^b\d\d$/.test(m.k)); return { malzeme: beton.concat(dem, H.malzeme.filter(m => !beton.includes(m) && !/^d(Ince|Kalin)$/.test(m.k))), satir: H.satir.filter(q => !/^d(Ince|Kalin)$/.test(q.k)) };
  }
  function renderMalzeme() {
    const box = $('#malzemeKart'), H = malzemeHesap(); if (!box) return; box.classList.toggle('hidden', !H); if (!H) return; const P = window.MetrajFiyat.tr.P || {};
    $('#malzemeOzet').textContent = `· ${H.malzeme.length} malzeme`; let kume = '';
    $('#malzemeTablo').innerHTML = '<thead><tr><th>Malzeme</th><th class="n">Alınacak</th><th>Birim</th><th>Paket</th><th class="n">İhtiyaç</th><th>İçindeki fire</th><th class="n">Ek fire (%)</th></tr></thead><tbody>' + H.malzeme.map(m => (m.kume !== kume ? `<tr class="sub"><td colspan="7">${escH(kume = m.kume)}</td></tr>` : '') + `<tr><td>${escH(m.ad)}</td><td class="n"><b>${malzMik(m.al, m.birim)}</b></td><td>${m.birim}</td><td class="nw">${m.kesim ? `<span>${fmt(m.paketSay, 0)} çubuk</span> × 12 m` : m.paket ? `<span>${fmt(m.paketSay, 0)} ${m.paketAd}</span> × <input type="text" class="kucuk" inputmode="decimal" autocomplete="off" aria-label="Paket büyüklüğü" data-paket="${m.k}" value="${fmtIn(m.paket)}"> <span>${m.birim}</span>` : ''}</td><td class="n">${malzMik(m.ihtiyac, m.birim)}</td><td class="note">${m.kesim ? 'kesim listesinden' : m.icFire ? '%' + m.icFire : 'olağan fire dahil'}</td><td class="n"><input type="text" class="kucuk" inputmode="decimal" autocomplete="off" aria-label="Ek fire (%)" data-fire="${m.k}" value="${fmtIn(m.fire)}"></td></tr>`).join('') + '</tbody>';
    let is = ''; $('#sarfTablo').innerHTML = '<thead><tr><th>Malzeme</th><th class="n">Birim iş için</th><th>Birim</th><th class="n">İhtiyaç</th><th>Kaynak poz</th></tr></thead><tbody>' + H.satir.map(q => { const b = q.kalem + '|' + q.poz; return (b !== is ? (is = b, `<tr class="sub"><td colspan="5"><span>${escH(q.kalem)}</span> · <span>${escH((P[q.poz] || [])[2] || '')}</span> · <span>${fmt(q.miktar)} ${q.birim}</span></td></tr>`) : '') + `<tr><td>${escH(q.ad)}</td><td class="n"><input type="text" class="kucuk" inputmode="decimal" autocomplete="off" aria-label="${escH(q.ad)}" data-sarf="${q.poz}|${q.k}" value="${sarfYaz(q.sarf)}"></td><td>${q.mb} / ${q.birim}${q.elle ? ' <small>siz yazdınız</small>' : ''}</td><td class="n">${malzMik(q.ihtiyac, q.mb)}</td><td class="nw">${q.poz}</td></tr>`; }).join('') + '</tbody>';
    // geçersiz ya da boş değer yazılınca Bakanlık sarfiyatı geri gelir
    const bagla = (sec, gecer) => box.querySelectorAll(`[data-${sec}]`).forEach(el => el.addEventListener('change', () => { const A = sarfOku(), v = parseNum(el.value); A[sec][el.dataset[sec]] = gecer(v) ? v : null; sarfKaydet(A); renderMalzeme(); }));
    bagla('fire', v => v > 0 && v <= 100); bagla('paket', v => v > 0); bagla('sarf', v => v >= 0);
    const A = sarfOku(), degisti = ['sarf', 'fire', 'paket'].some(k => Object.values(A[k]).some(v => v !== null)), b = $('#sarfSifirla');
    b.classList.toggle('hidden', !degisti); b.onclick = () => { sarfKaydet(SARF0()); renderMalzeme(); };
  }
  // ---------------- keşif karşılaştırma (kesif.js): kullanıcının Excel'i yalnız tarayıcıda okunur, hiçbir metraj sayısı değişmez ----------------
  /** Keşif satırlarının eşlenebileceği araç kalemleri: { id, ad, olc: { birim: miktar }, t, not } */
  function kesifHedef() {
    const res = S.res, H = [], ko = (id, ad, olc, ek) => { const o = {}; for (const b in olc) if (olc[b] > 0.005) o[b] = olc[b]; if (Object.keys(o).length) H.push(Object.assign({ id, ad, olc: o }, ek)); }; if (!res) return H;
    const od = (rx, b) => res.totals.filter(t => t.group === 'oda' && rx.test(t.kalem)).reduce((a, t) => a + (t[b] || 0), 0), buy = v => v.toLocaleUpperCase('tr').replace(/İ/g, 'I').replace(/Ş/g, 'S').replace(/Ö/g, 'O');
    if (res.kalip && res.kalip.totals) { const T = res.kalip.totals, top = k => T.reduce((a, t) => a + (t[k] || 0), 0); ko('beton', 'Beton, toplam', { 'm³': top('beton') }); T.forEach(t => ko('beton:' + buy(t.tip), t.tip + ' betonu', { 'm³': t.beton })); ko('kalip', 'Kalıp, toplam', { 'm²': top('kalip') }); T.forEach(t => ko('kalip:' + buy(t.tip), t.tip + ' kalıbı', { 'm²': t.kalip })); }
    { const D = donatiHesap(); if (D && D.aktif && D.aktif.length) { const i = D.aktif.filter(q => q.d < 13).reduce((a, q) => a + q.kg, 0), y = kg => ({ ton: kg / 1000, kg }); ko('demir', 'Betonarme demiri, toplam', y(D.toplamA)); ko('demir:ince', 'Betonarme demiri, ince (Ø12 ve altı)', y(i)); ko('demir:kalin', 'Betonarme demiri, kalın (Ø14 ve üstü)', y(D.toplamA - i)); } }
    if (res.walls) { const W = res.walls.totals.filter(t => !t.doubt); ko('duvar', 'Duvar örgüsü, toplam', { 'm²': W.reduce((a, t) => a + t.net, 0), 'm³': W.reduce((a, t) => a + t.net * t.t, 0) }); W.forEach((t, i) => ko('duvar:' + i, 'Duvar örgüsü ' + cmT(t.t) + (t.mat ? ' ' + t.mat.toLocaleLowerCase('tr') : ''), { 'm²': t.net, 'm³': t.net * t.t }, { t: t.t })); }
    ko('siva', 'Duvar sıvası (net)', { 'm²': od(/^Duvar sıvası/, 'm2') }); ko('boya', 'Duvar boyası', { 'm²': od(/^Duvar boyası/, 'm2') }); ko('tavan', 'Tavan alanı (tavan sıvası, boyası)', { 'm²': od(/^Tavan alanı/, 'm2') });
    { const z = od(/^Zemin alanı/, 'm2'), b = fiyatBaglam().zemin; ko('zemin', 'Zemin alanı (döşeme kaplaması)', { 'm²': z }); if (b && z > 0) { ko('zemin:parke', 'Zemin, parke olan odalar', { 'm²': z * b.parke }, { not: 'oda adlarından ayrıldı' }); ko('zemin:seramik', 'Zemin, seramik olan odalar', { 'm²': z * b.seramik }, { not: 'oda adlarından ayrıldı' }); } }
    ko('supurgelik', 'Süpürgelik', { 'mtül': od(/^Süpürgelik/, 'mtul') }); ko('duvarseramik', 'Duvar seramiği', { 'm²': od(/^Duvar seramiği/, 'm2') }); ko('denizlik', 'Denizlik', { 'mtül': od(/^Denizlik/, 'mtul') });
    { const f = res.facade && res.facade.net > 0 ? res.facade.net : 0; ko('cephe', 'Dış cephe', { 'm²': f }); ko('dissiva', 'Dış sıva', { 'm²': f + od(/^Dış sıva/, 'm2') }, { ikincil: true }); ko('disboya', 'Dış cephe boyası', { 'm²': f + od(/^Dış cephe boyası/, 'm2') }, { ikincil: true }); }
    if (res.cati) catiTopla(res.cati.planlar.filter(c => !c.doubt)).forEach((q, i) => ko(i ? 'cati:' + i : 'cati', q.kalem, { [q.birim]: q.v }));
    if (res.dograma) ['kapi', 'pencere'].forEach(k => { const L = res.dograma[k]; ko(k, dogTur(k) + ', toplam', { adet: L.reduce((a, e) => a + e.adet, 0), 'm²': L.reduce((a, e) => a + e.alan, 0) }); });
    if (S.ek) { const E = [['kazi', /geniş derin kazı/], ['grobeton', /^Grobeton/], ['iskele', /^Dış cephe iş iskelesi/], ['kaliIskele', /^Kalıp iskelesi/], ['sap', /^Tesviye tabakası ya da şap/]]; E.forEach(([k, rx]) => { const q = S.ek.satirlar.find(x => rx.test(x.kalem)); if (q) ko('ek:' + k, q.kalem, { [q.birim === 'm' ? 'mtül' : q.birim]: q.miktar }, { not: q.tahmin ? 'tahmin' : '' }); }); }
    costItems().filter(it => /^(Mekanik ve elektrik|Mahal listesi|Elle ölçüm|Blok sayımı)$/.test(it.src)).forEach(it => ko('diger:' + it.key, it.kalem, Object.fromEntries(it.ops), { ikincil: true })); return H;
  }
  function kesifHesap() {
    const Q = S.kesif, M = window.MetrajKesif; if (!Q || !Q.onay || !M || !S.res) return null; const H = kesifHedef(), var_ = new Set(H.map(h => h.id));
    Q.L.forEach(q => { if (!q.elle || (q.hedef && !var_.has(q.hedef))) { q.hedef = M.esle(q, H); q.elle = false; } }); return Object.assign(M.karsilastir(Q.L, H), { H });
  }
  const kesifDurum = g => g.fark === null ? `araç bu kalemi ${Object.keys(g.hedef.olc).join(' ve ')} ile ölçüyor, birimi kontrol edin` : Math.abs(g.yuzde) <= 5 ? 'yakın' : 'fark var, kontrol edin';
  function renderKesif() {
    const box = $('#kesifKart'), M = window.MetrajKesif; if (!box) return; box.classList.toggle('hidden', !M || !FT() || !S.res || !costItems().length); if (box.classList.contains('hidden')) return; const Q = S.kesif, A = $('#kesifAyar'), R = $('#kesifSonuc');
    if (!Q) { A.innerHTML = ''; R.innerHTML = ''; return; }
    const P = Q.sayfa[Q.i], gen = Math.min(60, P.satir.slice(0, 400).reduce((a, q) => Math.max(a, q.length), 0)), harf = k => { let t = ''; for (k++; k; k = Math.floor((k - 1) / 26)) t = String.fromCharCode(65 + (k - 1) % 26) + t; return t; }, bas = P.satir[Q.s.bas] || [];
    const sut = (alan, ad, bos) => `<label>${ad}<select data-kesif="${alan}">${bos ? `<option value="-1">Yok</option>` : Q.s[alan] < 0 ? '<option value="-1">Seçin</option>' : ''}${Array.from({ length: gen }, (_, k) => `<option value="${k}"${Q.s[alan] === k ? ' selected' : ''} data-cevirme>${harf(k)}${bas[k] ? ' · ' + escH(String(bas[k]).slice(0, 30)) : ''}</option>`).join('')}</select></label>`;
    const on = M.satirlar(P.satir, Q.s);
    A.innerHTML = `<p><b data-cevirme>${escH(Q.ad)}</b></p><div class="grid4">${Q.sayfa.length > 1 ? `<label>Sayfa<select data-kesif="i">${Q.sayfa.map((q, i) => `<option value="${i}"${i === Q.i ? ' selected' : ''} data-cevirme>${escH(q.ad)}</option>`).join('')}</select></label>` : ''}${sut('kalem', 'İşin adı')}${sut('birim', 'Birim', true)}${sut('miktar', 'Miktar')}</div>`
      + (Q.onay ? '' : `<p class="hint">${on.length ? `<span>Bu sütunlarla ${on.length} satır okunuyor.</span> <span>İlk satırlar:</span>` : 'Bu sütunlarda okunabilen satır yok. Sayfayı ya da sütunları değiştirin.'}</p>${on.length ? `<div class="tablewrap"><table class="qty"><thead><tr><th>İşin adı</th><th>Birim</th><th class="n">Miktar</th></tr></thead><tbody data-cevirme>${on.slice(0, 6).map(q => `<tr><td>${escH(q.kalem)}</td><td>${escH(q.birim || q.birimYazi || '?')}</td>${cell(q.miktar)}</tr>`).join('')}</tbody></table></div><p><button type="button" class="btn primary" id="kesifOnay">Sütunlar doğru, karşılaştır</button></p>` : ''}`);
    A.querySelectorAll('[data-kesif]').forEach(el => el.addEventListener('change', () => { const v = +el.value; if (el.dataset.kesif === 'i') { Q.i = v; Q.s = M.sutunTahmin(Q.sayfa[v].satir); } else Q.s[el.dataset.kesif] = v; Q.onay = false; renderKesif(); }));
    { const b = $('#kesifOnay'); if (b) b.onclick = () => { Q.L = on; Q.onay = true; renderKesif(); }; }
    const K = kesifHesap(); if (!K) { R.innerHTML = ''; return; } const no = new Map(Q.L.map((q, i) => [q, i]));
    const sec = q => `<select data-es="${no.get(q)}" aria-label="Araçtaki karşılığı"><option value="">Karşılığı yok</option>${K.H.map(h => `<option value="${escA(h.id)}"${h.id === q.hedef ? ' selected' : ''}>${escH(h.ad)}</option>`).join('')}</select>`;
    const alt = q => `<tr class="alt"><td><bdi data-cevirme>${escH(q.kalem)}</bdi><br>${sec(q)}</td>${cell(q.miktar)}<td></td><td></td><td></td><td class="nw"><bdi data-cevirme>${escH(q.birim || q.birimYazi)}</bdi></td></tr>`;
    const uz = K.grup.filter(g => g.fark === null || Math.abs(g.yuzde) > 5).length;
    R.innerHTML = `<p class="hint"><span>${Q.L.length} keşif satırının ${Q.L.length - K.bos.length} tanesi eşlendi.</span> <span>${K.grup.length} kalemden ${uz} tanesinde fark %5'ten çok ya da birim farklı.</span> <span>Eşleme yanlışsa satırın altındaki listeden doğru kalemi seçin. Fark, keşifte ya da araçta hata olduğunu göstermez; ikisine de bakın.</span></p><div class="tablewrap"><table class="qty kesif"><thead><tr><th>Kalem</th><th class="n">Keşif</th><th class="n">Araç</th><th class="n">Fark</th><th class="n">Fark (%)</th><th>Birim</th></tr></thead><tbody>`
      + K.grup.map(g => `<tr class="sub${g.fark !== null && Math.abs(g.yuzde) <= 5 ? '' : ' doubt'}"><td><span>${escH(g.hedef.ad)}</span><br><small>${kesifDurum(g)}</small>${g.hedef.not ? ` <small>·</small> <small>${g.hedef.not}</small>` : ''}</td>${cell(g.kesif)}${g.arac === undefined ? '<td></td><td></td><td></td>' : cell(g.arac) + cell(g.fark) + cell(g.yuzde)}<td>${g.birim}</td></tr>` + g.satir.map(alt).join('')).join('')
      + (K.bos.length ? `<tr class="sub"><td colspan="6">Araçta karşılığı bulunamayan keşif satırları</td></tr>` + K.bos.map(alt).join('') : '') + (K.yok.length ? `<tr class="sub"><td colspan="6">Araçta olup keşifte görünmeyen kalemler</td></tr>` + K.yok.map(h => { const b = Object.keys(h.olc)[0]; return `<tr><td><span>${escH(h.ad)}</span>${h.not ? ` <small>${h.not}</small>` : ''}</td><td></td>${cell(h.olc[b])}<td></td><td></td><td>${b}</td></tr>`; }).join('') : '') + '</tbody></table></div>';
    R.querySelectorAll('[data-es]').forEach(el => el.addEventListener('change', () => { const q = Q.L[+el.dataset.es]; q.hedef = el.value; q.elle = true; renderKesif(); }));
  }
  async function kesifAc(f) {
    const M = window.MetrajKesif, n = $('#kesifNot'); n.textContent = ''; if (!f || !M) return;
    try { const W = (await M.dosyaOku(await f.arrayBuffer(), f.name)).filter(p => p.satir.some(q => q.length)); if (!W.length) throw new Error('boş'); const T = W.map(p => M.sutunTahmin(p.satir)), i = T.reduce((a, t, k) => t.puan > T[a].puan ? k : a, 0); S.kesif = { ad: f.name, sayfa: W, i, s: T[i], onay: false, L: [] }; }
    catch (e) { S.kesif = null; n.textContent = kAd(e.message === 'eski xls' ? 'Bu dosya eski Excel biçiminde (.xls). Excel\'de Farklı Kaydet ile .xlsx olarak kaydedip yeniden seçin.' : 'Bu dosya okunamadı. Keşfinizi .xlsx ya da .csv olarak kaydedip yeniden seçin.'); }
    renderKesif();
  }
  // ---------------- yasal kalem listesi (yasal-liste.js): yönetmeliğin istedikleri bu projede sağlanıyor mu; sayıları değiştirmez ----------------
  const YASAL_DURUM = { uygun: 'Şartı sağlıyor', var: 'Şartı sağlıyor, metrajda var', yok: 'Şartı sağlıyor, bu binada aranmıyor', cizim: 'Çizimde var, ölçüsüne bakın', ekle: 'Gerekli, maliyete ekleyin', kontrol: 'Bu çizimde yazmıyor', sart: 'Şarta bağlı', aykiri: 'Sınırı tutmuyor, kontrol edin' };
  function yasalHesap() {
    const M = window.MetrajYasal, D = window.MetrajDanisman, m = S.model, res = S.res; if (!M || !FT() || !m || !res || m.mode === 'kalip' || !res.rooms.some(r => !r.off)) return null;
    const satir = costItems().map(it => ({ ad: it.kalem, v: it.ops[0][1], birim: it.ops[0][0] })), E = ekHesap(), oda = {}, B = binaOzet() || {}, say = (S.danis && S.danis.sayim) || {}, G = S.yasal || (S.yasal = {});
    if (E) E.satirlar.forEach(s => satir.push({ ad: s.kalem, v: s.miktar, birim: s.birim })); if (D) for (const r of m.rooms) { const t = D.adTur(r.autoName || r.name || ''); if (t) oda[t] = (oda[t] || 0) + 1; }
    const kt = say.kat || B.kat || 0, bt = say.konut || B.daire || 0, tur = G.tur !== undefined ? G.tur : bt > 0 && (oda.yatak || 0) >= bt && (oda.ofis || 0) <= bt ? (oda.dukkan ? 'karma' : 'konut') : !bt && (oda.ofis || 0) >= 3 ? 'umumi' : '', bk = E && E.girdi ? (E.girdi.yapiYuksekligi || 0) : 0;
    let baca = [], taban = 0; try { if (D && window.MetrajGez) baca = MetrajGez.bacaYeri(m).map(R => R.map(r => D.adTur(r.autoName || r.name || '')).filter(Boolean)); } catch (e) { console.warn(e); } if (B.taban > 0) taban = B.taban;
    const Y = M.hesapla({ uyum: say.uyum || [], baca, taban, tur, kat: G.kat || 0, bolum: G.bolum || 0, yakit: G.yakit || 'diger', ruhsat: G.ruhsat || '', katTahmin: kt, bolumTahmin: bt, yukseklik: bk, tek: G.bolum === 1, asansor: !!say.asansor || oda.asansor > 0, alan: B.alan || 0, catiAlan: res.cati ? catiTopla(res.cati.planlar.filter(c => !c.doubt)).filter(r => /izdüşüm|^Teras çatı/.test(r.kalem)).reduce((t, r) => t + r.v, 0) : 0,
      satir, disi: ((S.danis && S.danis.toplam) || []).map(t => ({ ad: t.kalem, v: t.miktar, birim: t.birim === 'm' ? 'mtül' : t.birim })), yazi: ((S.extras && S.extras.texts) || []).map(t => t.s).concat(m.rooms.map(r => r.autoName || '')), oda, planN: (m.plans || []).length, catiVar: !!res.cati });
    return Object.assign(Y, { tur, kt, bt, G });
  }
  const yasalTarih = t => t.split('-').reverse().join('.');
  const yasalNot = q => q.metin.concat(q.eski ? [`Ruhsatınızdan sonra değişti (${yasalTarih(q.tarih)}); ruhsat günündeki metne de bakın.`] : []);
  function renderYasal() {
    const box = $('#yasalKart'), Y = yasalHesap(); if (!box) return; box.classList.toggle('hidden', !Y); if (!Y) return; const G = Y.G, SIRA = ['aykiri', 'ekle', 'kontrol', 'cizim'], is = Y.L.filter(q => SIRA.includes(q.durum)).sort((a, b) => SIRA.indexOf(a.durum) - SIRA.indexOf(b.durum)), iyi = Y.L.filter(q => q.durum === 'uygun' || q.durum === 'var'), yok = Y.L.filter(q => q.durum === 'yok'), sart = Y.L.filter(q => q.durum === 'sart'), tam = iyi.length + yok.length;
    const sec = (k, ad, O, v) => `<label>${ad}<select data-yasal="${k}">${O.map(([d, y]) => `<option value="${d}"${d === v ? ' selected' : ''}>${y}</option>`).join('')}</select></label>`, kutu = (k, ad, t) => `<label>${ad}${t ? ` <small>araç ${t} saydı</small>` : ''}<input type="text" inputmode="numeric" autocomplete="off" data-yasal="${k}" value="${G[k] || ''}"${t ? ` placeholder="${t}"` : ''}></label>`;
    $('#yasalGirdi').innerHTML = sec('tur', 'Binanın türü', [['', 'Seçin'], ['konut', 'Konut'], ['karma', 'Konut ve işyeri'], ['umumi', 'Umumi bina (okul, otel, büro, çarşı)'], ['diger', 'Diğer']], Y.tur) + kutu('kat', 'Kat adedi', Y.kt) + kutu('bolum', 'Bağımsız bölüm sayısı', Y.bt) + sec('yakit', 'Isıtma', [['diger', 'Doğalgaz, elektrik ya da öbür'], ['kati', 'Katı yakıt']], G.yakit || 'diger') + `<label>Yapı ruhsatı tarihi <small>varsa</small><input type="date" data-yasal="ruhsat" value="${escA(G.ruhsat || '')}"></label>`;
    $('#yasalOzet').textContent = `${tam} şart sağlanıyor` + (is.length ? `, ${is.length} iş kaldı` : '');
    const dayanak = D => D.map(d => `<a data-cevirme href="${escH(d.url)}" target="_blank" rel="noopener"><span>${escH(d.ad)}</span>, <span>${escH(d.madde)}</span></a>`).join('; '), sat = q => `<tr><td><b>${escH(q.ad)}</b>${yasalNot(q).map(t => ` <span class="hint">${escH(t)}</span>`).join('')}<br><small class="atif">${dayanak(q.dayanak)}</small></td><td class="durum"><span class="rozet rz-${q.durum}">${YASAL_DURUM[q.durum]}</span>${q.olcu ? ` <span class="nw">${fmt(q.olcu.v)} ${q.olcu.birim}</span>` : ''}${q.kanit ? `<br><small><span>Çizimde yazan:</span> <bdi data-cevirme>${escH(q.kanit)}</bdi></small>` : ''}</td></tr>`;
    const tablo = (L, grup) => { let h = '<div class="tablewrap"><table class="yasal"><thead><tr><th>Şart ve dayanağı</th><th>Sonuç</th></tr></thead><tbody>', g = ''; for (const q of L) { if (grup && q.grup !== g) h += `<tr class="sub"><td colspan="2">${g = q.grup}</td></tr>`; h += sat(q); } return h + '</tbody></table></div>'; }, turAd = { konut: 'konut', karma: 'konut ve işyeri', umumi: 'umumi bina', diger: 'diğer bina' }[Y.tur];
    let h = Y.K || Y.B || turAd ? `<p class="yasal-esas"><span>Bu projeye göre bakıldı:</span> <b>${[Y.K ? `${Y.K} kat` : '', Y.B ? `${Y.B} bağımsız bölüm` : '', turAd || ''].filter(Boolean).join(', ')}</b>. <span>Yanlışsa yukarıdan düzeltin.</span></p>` : '<p class="hint">Binanın türünü ve kat adedini yukarıya yazın; sonuçlar ona göre çıkar.</p>';
    if (is.length) h += `<h4>Bakılacaklar (${is.length})</h4>` + tablo(is, false); if (iyi.length) h += `<h4>Şartı sağlayanlar (${iyi.length})</h4>` + tablo(iyi, true);
    if (yok.length) h += `<details><summary>Bu binada aranmayanlar (${yok.length})</summary>${tablo(yok, true)}</details>`; if (sart.length) h += `<details><summary>Eldeki bilgiyle belli olmayanlar (${sart.length})</summary>${tablo(sart, true)}</details>`;
    const PD = { var: 'Çizimde görüldü', yok: 'Bu binada gerekmiyor', kontrol: 'Bu dosyada yok' }; h += `<details><summary>Ruhsat projesinde bulunması gereken paftalar</summary><p class="hint"><span>Yalnız açtığınız dosyaya bakıldı; pafta başka dosyada olabilir.</span> ${dayanak(Y.dayanakPafta)}</p><div class="tablewrap"><table class="yasal"><tbody>${Y.pafta.map(q => `<tr><td>${escH(q.ad)}</td><td class="durum"><span class="rozet rz-${q.durum}">${PD[q.durum]}</span>${q.kanit ? `<br><small><bdi data-cevirme>${escH(q.kanit)}</bdi></small>` : ''}</td></tr>`).join('')}</tbody></table></div><p class="hint">Isı ve su yalıtım, gürültüye karşı korunma projesi ya da raporu ile asansör avan projesi de ruhsat dosyasına eklenir.</p></details>`;
    h += `<p class="hint"><span>Bu liste yalnız burada yazan maddelere bakar; yangın merdiveni, algılama ve söndürme, topraklama ve yıldırımdan korunma sınırları listede yoktur, onları projeden kontrol edin.</span> <span>Belediyenizin kendi imar yönetmeliği daha fazlasını isteyebilir.</span> <span>Maddeler ${yasalTarih(Y.SON)} günü resmî metinden okundu.</span></p>`;
    $('#yasalListe').innerHTML = h;
    $('#yasalGirdi').querySelectorAll('[data-yasal]').forEach(c => c.addEventListener('change', () => { const k = c.dataset.yasal; let v = c.value.trim(); if (k === 'kat' || k === 'bolum') { v = Math.round(parseNum(v)); if (!(v > 0 && v < 5000)) v = 0; } if (v || k === 'tur') G[k] = v; else delete G[k]; save(); renderYasal(); }));
  }
  // ---------------- teklif sayfası için iş grupları ----------------
  const TEKLIF_GRUP = ['Taşıyıcı sistem (beton, kalıp, demir)', 'Duvar örgüsü', 'Sıva', 'Tavan (sıva ve boya)', 'Boya', 'Zemin ve duvar kaplaması', 'Su yalıtımı', 'Kapı ve pencere', 'Dış cephe', 'Çatı', 'Mekanik ve elektrik tesisatı', 'Diğer işler'];
  function teklifGrup(r) {
    const k = r.kalem, T = TEKLIF_GRUP; if (r.src === 'Kalıp planı' || r.src === 'Donatı') return T[0]; if (r.src === 'Duvar örgüsü') return T[1]; if (r.src === 'Dış cephe') return T[8]; if (r.src === 'Çatı') return T[9]; if (r.src === 'Doğrama') return T[7]; if (r.src === 'Mekanik ve elektrik') return T[10];
    if (r.src !== 'Oda kalemleri' && r.src !== 'Mahal listesi') return T[11]; return /^Su yalıtımı/.test(k) ? T[6] : /^Tavan/i.test(k) ? T[3] : /^(Kapı|Pencere)/.test(k) ? T[7] : /seramiğ|seramik|zemin|döşeme|süpürgelik|denizlik|şap|kaplama/i.test(k) ? T[5] : /boya/i.test(k) ? T[4] : /sıva/i.test(k) ? T[2] : T[11];
  }
  // ---------------- teklif: oranlar ve ek işler ekranda yazılır; müşteri dosyası yalnız değer taşır, kâr ve iç hesap ona girmez ----------------
  // müşteri adı ve ek işler yalnız bu tarayıcıda durur, sunucuya giden çalışmaya katılmaz
  function teklifAyar(C2) {
    const oku = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (_) { return {}; } }, sayi = (v, d, u) => (typeof v === 'number' && v >= 0 && v <= u ? v : d), G = oku(LS + 'teklif'), D = oku(LS + 'teklif:' + (S.fileKey || '')), gg = Math.min(10, C2.kar);
    const yaz = (k, v) => { const yer = k === 'musteri' || k === 'is' || k === 'ek' ? [LS + 'teklif:' + (S.fileKey || ''), D] : [LS + 'teklif', G]; if (v === null) delete yer[1][k]; else yer[1][k] = v; try { localStorage.setItem(yer[0], JSON.stringify(yer[1])); } catch (_) { /* dolu */ } };
    return { yaz, firma: G.firma || '', gun: sayi(G.gun, 30, 3650), gg: sayi(G.gg, gg, 100), kr: sayi(G.kr, C2.kar - gg, 100), kdv: sayi(G.kdv, 20, 100), musteri: D.musteri || '', is: D.is === undefined ? baseName() : D.is, ek: Array.isArray(D.ek) ? D.ek.filter(q => q && typeof q.ad === 'string' && q.tutar > 0) : [], tarih: new Date().toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' }) };
  }
  function teklifVeri(C2) {
    if (!C2.ort || !(C2.toplam > 0)) return null; const T = teklifAyar(C2), y = v => Math.round(v * 100) / 100, kat = 1 + (T.gg + T.kr) / 100, L = [];
    TEKLIF_GRUP.forEach(g => { const Q = C2.rows.filter(r => teklifGrup(r) === g); if (!Q.some(r => r.tutar > 0)) return; const top = P => P.reduce((t, r) => t + r.miktar * y(r.fiyat || 0), 0), liste = top(Q), el = top(Q.filter(r => r.elle)), mal = (liste - el) / 1.25 + el; L.push({ ad: g, liste, mal, tutar: y(mal * kat) }); });
    T.ek.forEach(q => L.push({ ad: q.ad, ek: true, liste: 0, mal: q.tutar, tutar: y(q.tutar * kat) }));
    const ara = y(L.reduce((t, q) => t + q.tutar, 0)), kdv = y(ara * T.kdv / 100), var_ = L.map(q => q.ad), ekAd = T.ek.map(q => q.ad.toLocaleLowerCase('tr')).join(' '), RX = { [TEKLIF_GRUP[0]]: /beton|taşıyıcı|karkas|demir|kaba/, [TEKLIF_GRUP[10]]: /mekanik|elektrik|tesisat/ };
    const haric = Object.keys(RX).filter(g => !var_.includes(g) && !RX[g].test(ekAd)).concat(C2.rows.filter(r => !(r.tutar > 0) && !r.yok).map(r => r.kalem));
    return { T, L, ara, kdv, toplam: y(ara + kdv), haric };
  }
  const teklifHaric = (rows, H) => { if (!H.length) return; rows.push(['', { v: 'Teklife dahil olmayan işler:', s: 'b' }]); H.slice(0, 16).forEach(k => rows.push(['', { v: k, s: 'w', span: 2 }])); if (H.length > 16) rows.push(['', `ve ${H.length - 16} kalem daha`]); };
  const TEKLIF_NOT = 'Bu teklifteki miktarlar projeden çıkarılan ön hesaptır, resmî belge değildir. Sözleşmeden önce miktarlar ve fiyatlar projeden ve yerinde kontrol edilmelidir. Quantiroom bu teklifin tarafı değildir; miktar, fiyat ve tutarlardan doğan zarardan sorumlu tutulamaz. Kast, ağır kusur ve tüketicinin kanundaki hakları saklıdır.'; // hukuk/kisa-yazilar.md
  const teklifUyari = rows => rows.push([], ['', { v: 'Ön hesap ve sorumluluk', s: 'b' }], ['', { v: TEKLIF_NOT, s: 'w', span: 2 }]);
  /** Müşteriye giden tek sayfa: formül, oran ya da iç hesap yok */
  function teklifMusteri(V) {
    const b = v => ({ v, s: 'b' }), r = [['', b('TEKLİF')], []]; [['Firma', V.T.firma], ['Müşteri', V.T.musteri], ['İşin adı', V.T.is], ['Tarih', V.T.tarih]].forEach(([ad, v]) => r.push(['', b(ad), v]));
    r.push([], ['No', 'Yapılacak iş', 'Tutar (TL, KDV hariç)'].map(v => ({ v, s: 'h' }))); V.L.forEach((q, i) => r.push([String(i + 1), q.ad, { v: q.tutar, s: 'n' }]));
    r.push(['', b('Ara toplam'), { v: V.ara, s: 'bt' }], ['', `KDV (%${fmtIn(V.T.kdv)})`, { v: V.kdv, s: 'n' }], ['', b('Genel toplam (KDV dahil)'), { v: V.toplam, s: 'bt' }], [], ['', b('Kapsam ve notlar')], ['', { v: 'Miktarlar projeden ölçülmüştür; proje değişirse tutar yeniden hesaplanır.', s: 'w', span: 2 }], ['', `Bu teklif ${V.T.gun} gün geçerlidir.`]);
    teklifHaric(r, V.haric); teklifUyari(r); r.push([], [], ['', b('Teklifi veren (kaşe, imza)'), b('Onaylayan (kaşe, imza)')]); return r;
  }
  function renderTeklif(C2) {
    const box = $('#teklifKutu'), V = teklifVeri(C2); if (!box) return; box.classList.toggle('hidden', !V); if (!V) { box.innerHTML = ''; return; } const T = V.T, acik = box.querySelector('details') && box.querySelector('details').open;
    const kt = (k, ad, v, say) => `<label>${ad}<input type="text" autocomplete="off" data-tek="${k}"${say ? ' inputmode="decimal"' : ''} value="${escA(v)}"></label>`;
    box.innerHTML = `<details${acik ? ' open' : ''}><summary>Müşteriye teklif hazırla</summary><p class="hint">İndirilen dosyada yalnız iş adları ve tutarlar vardır; genel gider ve kâr oranınız, maliyet hesabınız ve formüller girmez. Yazdıklarınız yalnız bu tarayıcıda kalır.</p><div class="grid4">${kt('firma', 'Firmanızın adı', T.firma)}${kt('musteri', 'Müşterinin adı', T.musteri)}${kt('is', 'İşin adı', T.is)}${kt('gun', 'Geçerlilik süresi (gün)', T.gun, 1)}${kt('gg', 'Genel gider (%)', fmtIn(T.gg), 1)}${kt('kr', 'Kâr (%)', fmtIn(T.kr), 1)}${kt('kdv', 'KDV (%)', fmtIn(T.kdv), 1)}</div>
      <p class="hint">Çizimde olmayan işleri ekleyin (ör. tesisat, elektrik, asansör). Tutarı kârsız yazın; genel gider ve kârınız üstüne eklenir.</p>${T.ek.concat([{ ad: '', tutar: 0 }]).map((q, i) => `<div class="ekis" data-ekis="${i}"><input type="text" data-e="ad" placeholder="İşin adı" aria-label="İşin adı" value="${escA(q.ad)}"><input type="text" data-e="tutar" inputmode="decimal" placeholder="Kârsız tutar (TL)" aria-label="Kârsız tutar (TL)" value="${q.tutar ? fmtIn(q.tutar) : ''}"></div>`).join('')}
      <p><span>Ara toplam</span>: ${fmt(V.ara)} TL · <span>KDV</span>: ${fmt(V.kdv)} TL · <b><span>Genel toplam (KDV dahil)</span>: ${fmt(V.toplam)} TL</b></p><p class="hint">Teklifin altında ön hesap ve sorumluluk notu yazar; müşteriniz de görür.</p><p><button type="button" class="btn" id="teklifIndir">Müşteri için teklifi indir</button></p></details>`;
    box.querySelectorAll('[data-tek]').forEach(c => c.addEventListener('change', () => { const k = c.dataset.tek, v = c.value.trim(); if (/^(gun|gg|kr|kdv)$/.test(k)) { const n = v === '' ? NaN : parseNum(v); T.yaz(k, n >= 0 && n <= (k === 'gun' ? 3650 : 100) ? (k === 'gun' ? Math.round(n) : n) : null); } else T.yaz(k, v); renderTeklif(costCalc()); }));
    box.querySelectorAll('[data-ekis]').forEach(d => d.querySelectorAll('input').forEach(c => c.addEventListener('change', () => {
      const i = +d.dataset.ekis, ad = d.querySelector('[data-e=ad]').value.trim(), t = parseNum(d.querySelector('[data-e=tutar]').value), E = T.ek.map(q => ({ ad: q.ad, tutar: q.tutar }));
      if (!ad && !(t > 0)) E.splice(i, 1); else if (ad && t > 0) E[i] = { ad: ad.slice(0, 80), tutar: t }; else return; T.yaz('ek', E); renderTeklif(costCalc()); })));
    $('#teklifIndir').addEventListener('click', () => { const W = teklifVeri(costCalc()); if (!W) return; download(new Blob([window.MetrajXLSX.build([{ name: 'Teklif', cols: [6, 62, 28], rows: teklifMusteri(W), fit: true }])], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'teklif-' + ((W.T.is || baseName()).replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'is') + '.xlsx'); });
  }
  function katsayiYaz(o) { try { localStorage.setItem(PKEY, JSON.stringify(o)); } catch (_) { /* dolu */ } renderCost(); }
  /** Bu projede kullanılan piyasa grupları; taşıyıcı sistem ve çatı kabulle geliyorsa onların grupları da */
  const katsayiGrup = C2 => { const K = new Set(C2.rows.flatMap(r => r.piyG || [])), B = butceCalc(C2); if (B && B.satir) for (const q of B.satir) if (/^(statik|karkas|temel)$/.test(q.k)) { K.add('beton'); K.add('kalip'); K.add('demir'); } else if (q.k === 'demirKg') K.add('demir'); else if (q.k === 'cati') ['cati', 'catiortu', 'catiyun'].forEach(k => K.add(k)); return FT().PIYASA.filter(g => K.has(g.k)); };
  function katsayiKutu(C2, acik) {
    if (!C2.ort) return ''; const G = katsayiGrup(C2), o = piyasaKatsayi(); if (!G.length) return '';
    return `<details id="piyasaKat"${acik ? ' open' : ''}><summary>Piyasa katsayıları</summary><p class="hint">Beklenen piyasa fiyatı = poz fiyatı × katsayı. Katsayılar Kasım ve Aralık 2026'da yayımlanmış firma ve taşeron fiyatlarından çıkarıldı; kendi teklifinize göre değiştirebilirsiniz. "tahmin" yazanların kaynağı az ya da kaynakları birbirini tutmuyor. Burada olmayan işte güvenilir piyasa fiyatı bulunamadı, poz fiyatı kullanıldı.</p><div class="tablewrap"><table class="qty"><thead><tr><th>İş</th><th class="n">Katsayı</th><th class="n">Aralık</th><th>Dayanağı (KDV hariç)</th></tr></thead><tbody>${G.map(g => `<tr><td>${escH(g.ad)}${g.tahmin ? ' <small class="fnot">tahmin</small>' : ''}</td><td class="n"><input type="text" class="kucuk" inputmode="decimal" data-pk="${g.k}" aria-label="${escA(g.ad)}" value="${fmtIn(o[g.k] > 0 ? o[g.k] : g.kat)}"></td><td class="n">${escH(g.aralik)}</td><td class="note">${escH(g.not)}</td></tr>`).join('')}</tbody></table></div>${Object.keys(o).length ? '<p><button type="button" class="linklike" id="piyasaSifirla">Katsayıları başa döndür</button></p>' : ''}</details>`;
  }
  function renderCost() {
    GF = null; if (GEZ.acik && GEZ.acik.fiyatTaze) GEZ.acik.fiyatTaze();
    renderMalzeme(); renderKesif(); renderYasal();
    const box = $('#maliyetTablo');
    if (!box || !S.res) return;
    const C2 = costCalc(), tr = !!FT();
    $('#karOran').value = fmtIn(C2.kar);
    $('#ortFiyatKutu').classList.toggle('hidden', !tr); $('#ortFiyat').checked = ortAcik();
    $('#maliyetAlt').textContent = ortAcik() ? 'ortalama fiyatlar hazır gelir, siz değiştirebilirsiniz' : 'poz no ve birim fiyatı siz yazın';
    $('#maliyetNot').textContent = tr ? `Miktarlar yukarıdaki metrajdan gelir. Poz fiyatları ${FT().KAYNAK} ortalamalarıdır. Yanındaki beklenen piyasa fiyatı, poz fiyatının işin türüne göre bir katsayıyla çarpılmasıdır. İkisi de KDV hariçtir, yüklenici kârı ve genel gider içindedir. Bu tablo yalnız çizimden ölçülen işlerdir, binanın tamamı yukarıdaki takribi bütçededir. Bir fiyatı değiştirmek için üstüne yazın; kutuyu boşaltırsanız ortalama geri gelir. Yazdığınız fiyatlar bu tarayıcıda kalem adına göre saklanır.` : 'Miktarlar yukarıdaki metrajdan gelir. Birim fiyatı kendi teklifinizden ya da analizinizden yazın. Yazdığınız fiyatlar bu tarayıcıda kalem adına göre saklanır.';
    renderButce(C2); renderTeklif(C2);
    if (!C2.rows.length) { box.innerHTML = '<p class="hint">Maliyete eklenecek kalem yok.</p>'; return; }
    let h = '<div class="tablewrap"><table class="qty maliyet"><thead><tr><th>Poz no</th><th>Kalem</th><th class="n">Miktar</th><th>Birim</th><th class="n">' + (C2.ort ? 'Poz birim fiyatı' : 'Birim fiyat') + para() + '</th><th class="n">' + (C2.ort ? 'Poz tutarı' : 'Tutar') + para() + '</th>' + (C2.ort ? '<th class="n piy">Beklenen piyasa birim fiyatı' + para() + '</th><th class="n piy">Beklenen piyasa tutarı' + para() + '</th>' : '') + '<th class="n">Pursantaj</th></tr></thead><tbody>';
    const ps = v => C2.ort ? `<td class="n piy"></td><td class="n piy">${v ? fmt(v) : ''}</td>` : '';
    let src = '';
    C2.rows.forEach((r, i) => {
      if (r.src !== src) { src = r.src; h += `<tr class="sub"><td colspan="${C2.ort ? 9 : 7}">${escH(src)}</td></tr>`; }
      const tane = r.adet > 0 && r.tutar > 0 && C2.ort ? `<br><small class="fnot">1 ${/^Kapı/.test(r.kalem) ? 'kapı' : 'pencere'}: ${tl(r.tutar / r.adet)} TL${r.elle ? '' : `, piyasada ${r.piyYok ? 'fiyatı bulunamadı' : 'yaklaşık ' + tl(r.piyT / r.adet) + ' TL'}`}</small>` : '';
      const acik = r.elle ? (r.ort ? `<small class="fnot">Sizin fiyatınız · ortalaması ${fmt(r.ort)}</small>` : '') : r.ort ? `<small class="fnot">${escH(r.ortAd)}${r.tahmin ? ' · tip tanınmadı, ortalama kaplama sayıldı' : ''}</small>` : r.yok ? `<small class="fnot">Ayrı fiyat verilmedi: ${escH(r.yok)}</small>` : '';
      h += `<tr data-i="${i}"><td><input type="text" class="poz" data-c="poz" value="${escH(r.poz)}" title="${escH(r.poz)}" placeholder="${yurtici(S.ulke) ? 'ör. 15.xxx' : ''}"></td><td>${escH(r.kalem)}${acik ? '<br>' + acik : ''}${tane}${C2.ort && r.tutar ? `<small class="dar">Poz ${tl(r.tutar)} TL · Piyasa ${tl(r.piyT)} TL</small>` : ''}</td><td class="n">${r.birim === 'adet' ? r.miktar : fmt(r.miktar)}</td><td>${r.ops.length > 1 ? `<select data-c="birim">${r.ops.map(o => `<option${o[0] === r.birim ? ' selected' : ''}>${o[0]}</option>`).join('')}</select>` : r.birim}</td><td class="n"><input type="text" class="fiyat${!r.elle && r.ort ? ' ort' : ''}" data-c="fiyat" inputmode="decimal" value="${r.fiyat ? fmtIn(Math.round(r.fiyat * 100) / 100) : r.elle ? '0' : ''}"></td><td class="n">${r.tutar ? fmt(r.tutar) : ''}</td>${C2.ort ? `<td class="n piy">${r.piy ? fmt(r.piy) : ''}${r.piyYok ? '<br><small class="fnot">piyasa fiyatı bulunamadı, poz fiyatı</small>' : r.piyTah ? '<br><small class="fnot">tahmin</small>' : ''}</td><td class="n piy">${r.piyT ? fmt(r.piyT) : ''}</td>` : ''}<td class="n">${r.tutar && C2.toplam ? fmt(100 * r.tutar / C2.toplam) + ' %' : ''}</td></tr>`;
    });
    h += `<tr class="total"><td></td><td>Çizimden ölçülen işlerin toplamı</td><td></td><td></td><td></td><td class="n">${fmt(C2.toplam)}</td>${ps(C2.toplamP)}<td class="n">${C2.toplam ? '100 %' : ''}</td></tr>`;
    h += `<tr><td></td><td>${C2.ort ? `Yüklenici kârı ve genel gider, yalnız sizin yazdığınız fiyatlara (%${fmt(C2.kar)})` : `Yüklenici kârı ve genel gider (%${fmt(C2.kar)})`}</td><td></td><td></td><td></td><td class="n">${fmt(C2.karT)}</td>${ps(C2.karT)}<td></td></tr>`;
    h += `<tr class="strong"><td></td><td>Ölçülen işlerin yaklaşık maliyeti (KDV hariç)</td><td></td><td></td><td></td><td class="n">${fmt(C2.genel)}</td>${ps(C2.genelP)}<td></td></tr>`;
    if (C2.iscOran > 0) h += `<tr><td></td><td>Bunun işçiliği, yaklaşık %${fmt(100 * C2.iscOran, 0)}</td><td></td><td></td><td></td><td class="n">${fmt(C2.isc)}</td>${ps(C2.iscP)}<td></td></tr>`;
    { const B = butceCalc(C2); if (B && B.yontem === 'cizim' && B.toplam > 0) h += `<tr class="strong"><td></td><td>Binanın tamamının yapımı, takribi (KDV hariç)<br><small class="fnot">kaba inşaat, tesisat, elektrik ve asansörle; ayrıntısı bu bölümün başında</small></td><td></td><td></td><td></td><td class="n">${tl(B.bina)}</td>${C2.ort ? `<td class="n piy"></td><td class="n piy">${tl(butceCalc(C2, true).bina)}</td>` : ''}<td></td></tr>`; }
    box.innerHTML = h + '</tbody></table></div>' + katsayiKutu(C2, box.querySelector('#piyasaKat') && box.querySelector('#piyasaKat').open);
    box.querySelectorAll('[data-pk]').forEach(el => el.addEventListener('change', () => { const o = piyasaKatsayi(), v = parseNum(el.value), g = FT().PIYASA.find(q => q.k === el.dataset.pk); if (v > 0 && v <= 10 && Math.abs(v - g.kat) > 1e-9) o[g.k] = v; else delete o[g.k]; katsayiYaz(o); }));
    { const b = box.querySelector('#piyasaSifirla'); if (b) b.addEventListener('click', () => katsayiYaz({})); }
    box.querySelectorAll('tr[data-i]').forEach(tr => {
      const r = C2.rows[+tr.dataset.i];
      tr.querySelectorAll('[data-c]').forEach(el => el.addEventListener('change', () => {
        const F = fiyatlar(), f = F[r.key] || {};
        if (el.dataset.c === 'fiyat') { const v = parseNum(el.value); delete f.sifir; f.fiyat = v > 0 ? v : 0; if (C2.ort && v === 0 && el.value.trim()) f.sifir = true; }
        else f[el.dataset.c] = el.value.trim();
        F[r.key] = f; if (r.eski) delete F[r.eski];
        try { localStorage.setItem(FKEY + ulkeEk(), JSON.stringify(F)); } catch (_) { /* dolu */ }
        renderCost();
      }));
    });
  }
  $('#karOran').addEventListener('change', e => { const v = parseNum(e.target.value); if (v >= 0 && v <= 100) localStorage.setItem(LS + 'kar', String(v)); renderCost(); });
  $('#ortFiyat').addEventListener('change', e => { localStorage.setItem(LS + 'ortfiyat', e.target.checked ? '1' : '0'); renderCost(); });

  // ---------------- çalışma dosyası ----------------
  $('#calismaKaydet').addEventListener('click', () => {
    if (!S.res) return;
    const data = Object.assign({ tur: 'metraj-calisma', surum: 1, dosya: S.fileName, tarih: new Date().toISOString(), fiyat: fiyatlar(), ayar: { t: S.t, yanak: S.yanak, yanakDuvar: S.yanakDuvar, supH: S.supH, fayansH: S.fayansH || 0, doorH: S.doorH, winH: S.winH, kural: S.kural || 'oto' }, ulke: S.ulke }, workState());
    download(new Blob([JSON.stringify(data)], { type: 'application/json' }), baseName() + '-calisma.json');
  });
  // hesaba kaydedilen veriye çözümleme özeti de eklenir: proje türü, uyarılar, oda sayılmayan görünüşler, kat kotları, katman rolleri.
  // Böylece kaydedilen proje sonradan (ör. Claude ile konuşurken) çizim olmadan da incelenebilir.
  function analizAl() {
    const m = S.model; if (!m) return null;
    const rc = {}; Object.values(S.roles || {}).forEach(r => { rc[r] = (rc[r] || 0) + 1; });
    const kRol = {}; Object.keys(S.roles || {}).slice(0, 400).forEach(l => { const r = S.roles[l]; if (r !== 'ignore' && r !== 'auto') kRol[l] = r; });
    return {
      arac: VER.replace('?v=', ''), dosya: S.fileName, birim: S.unit, yontem: m.mode, H: S.H,
      tur: S.tur ? { tur: S.tur.tur, ad: S.tur.ad, guven: S.tur.guven, blok: S.tur.blok, adaParsel: S.tur.adaParsel, grup: S.tur.grup, nedenler: S.tur.nedenler } : null,
      uyarilar: (m.warnings || []).slice(0, 40),
      atlanan: (m.skippedViews || []).map(v => ({ ad: v.ad, tur: v.turAd, neden: v.neden, oda: v.oda })),
      planlar: (m.plans || []).map(p => ({ id: p.id, ad: p.name, kot: p.kot, H: p.H, Hkaynak: p.Hsrc, oda: (p.rooms || []).length })),
      kalipPlanlari: m.kalip && m.kalip.plans ? m.kalip.plans.map(p => ({ ad: p.name || p.title && p.title.s, temel: !!p.temel, H: p.H, tekrar: p.rep || 1 })) : [],
      oda: (m.rooms || []).length, kapi: (m.doors || []).length, pencere: (m.windows || []).length,
      katmanRolleri: kRol, rolSayilari: rc,
      ulke: m.ulke ? (m.ulke.kod || m.ulke.code || null) : null
    };
  }
  const mobilVeriAl = () => { if (!S.res) return null; const ad = baseName(); return C.mobilVeri(S.res, { id: ad + '-' + Date.now().toString(36), ad, kaynak: S.fileName, tarih: new Date().toISOString().slice(0, 10), blok: S.tur && S.tur.blok ? S.tur.blok + ' Blok' : undefined, analiz: analizAl() }); };
  window.__metrajMobilVeri = mobilVeriAl;
  $('#mobilKaydet').addEventListener('click', () => {
    if (!S.res) return;
    const ad = baseName();
    const data = mobilVeriAl();
    download(new Blob([JSON.stringify(data)], { type: 'application/json' }), ad + '-mobil.json');
  });
  async function openWork(file) {
    let d;
    try { d = JSON.parse(await file.text()); } catch (_) { msg('Bu .json dosyası okunamadı.', 'err'); return; }
    if (!d || d.tur !== 'metraj-calisma') { msg('Bu dosya bir metraj çalışma dosyası değil.', 'err'); return; }
    if (!S.model) { msg(`Önce çizimi yükleyin (${d.dosya || 'aynı DXF/DWG'}), sonra bu çalışma dosyasını açın.`, 'err'); return; }
    const other = d.dosya && d.dosya !== S.fileName; if (typeof d.ulke === 'string' && d.ulke !== S.ulke && ulkeVar(d.ulke) && S.sonReq) await openInput(Object.assign({}, S.sonReq, { ulke: d.ulke }));
    if (d.fiyat && typeof d.fiyat === 'object') { const F = Object.assign(fiyatlar(), d.fiyat); try { localStorage.setItem(FKEY + ulkeEk(), JSON.stringify(F)); } catch (_) { /* dolu */ } }
    const a = d.ayar || {};
    if (a.t >= 0) S.t = a.t; if (a.yanak >= 0) S.yanak = a.yanak; if (typeof a.yanakDuvar === 'boolean') S.yanakDuvar = a.yanakDuvar; if (a.supH >= 0) S.supH = a.supH; if (a.fayansH >= 0) S.fayansH = a.fayansH; if (a.doorH > 0) S.doorH = a.doorH; if (a.winH > 0) S.winH = a.winH; if (typeof a.kural === 'string') S.kural = a.kural;
    applySaved(d);
    if (S.sadeSaved !== undefined) S.sade = S.sadeSaved;
    if (S.savedH > 0) S.H = S.savedH;
    save();
    S.view = null;
    await rebuild();
    fillSettings(); renderLayers(); renderManual(); renderBlocks(); renderCost();
    msg(`Çalışma dosyası açıldı${other ? ` (dosya adı farklı: ${d.dosya}; katman ve oda düzeltmeleri eşleştiği kadar uygulandı)` : ''}.`, 'ok');
  }

  // ---------------- dışa aktarma ----------------
  // Excel sayfalarının altına numaralı, sayfa genişliğine yayılan açıklama bloğu
  function acikla(rows, ncol, items, title = 'Açıklamalar') {
    items = items.filter(Boolean);
    if (!items.length) return;
    if (rows.length && rows[rows.length - 1].length) rows.push([]);
    rows.push([{ v: title, s: 'b' }]);
    items.forEach((t, i) => rows.push([{ v: (i + 1) + '. ' + t, s: 'w', span: ncol }]));
  }
  const ON_HESAP = 'Bu bir ön hesaptır, resmî belge değildir. Bu metrajı kullanan, ihaleye girmeden ya da teklif vermeden önce bütün miktarları ve fiyatları kontrol etmekle yükümlüdür. Bu metrajla girilen ihalede ya da verilen teklifte doğan zarardan (düşük teklif, eksik ya da yanlış miktar, yanan teminat, kaybedilen ihale) Quantiroom sorumlu tutulamaz. Kast, ağır kusur ve tüketicinin kanundaki hakları saklıdır.'; // hukuk/kisa-yazilar.md; sonuç ekranındaki kısa hâli app.html'de
  function exportRows() {
    const res = S.res;
    const odaRows = [[{ v: 'Kat', s: 'h' }, { v: 'Oda', s: 'h' }, { v: 'Kalem', s: 'h' }, { v: 'm²', s: 'h' }, { v: 'mtül', s: 'h' }, { v: 'm³', s: 'h' }, { v: 'Adet', s: 'h' }, { v: 'Durum', s: 'h' }, { v: 'Not', s: 'h' }]];
    res.rooms.filter(r => !r.off).forEach(r => {
      odaRows.push([{ v: r.planName || '', s: 'b' }, { v: r.name, s: 'b' }, { v: `${fmt(r.area)} m² · kat yüksekliği ${fmt(r.H)} m (${r.Hsrc || ''}), duvar yüksekliği ${fmt(r.h)} m`, s: 'w' }]);
      r.rows.forEach(row => {
        const d = row.doubt;
        odaRows.push([r.planName || '', r.name, row.kalem, num(row.m2, d), num(row.mtul, d), num(row.m3, d), row.adet !== undefined && row.group === 'oda' ? row.adet : '', d ? { v: 'evet', s: 'dt' } : '', { v: row.group === 'katman' ? `${row.adet} parça${d ? ' · ' + row.why : ''}` : (row.not || ''), s: 'w' }]);
      });
      if (r.doubts.length) odaRows.push([r.planName || '', r.name, { v: 'Uyarı: ' + r.doubts.join(' '), s: 'dw' }]);
      odaRows.push([]);
    });
    if (res.outside.rows.length) res.outside.rows.forEach(row => odaRows.push(['', 'Oda dışı', row.kalem, num(row.m2, row.doubt), num(row.mtul, row.doubt), '', '', row.doubt ? { v: 'evet', s: 'dt' } : '', `${row.adet} parça${row.doubt ? ' · ' + row.why : ''}`]));
    odaRows.filterEnd = odaRows.length;
    if (odaRows.length > 1) acikla(odaRows, 9, [
      `Her odanın ilk (kalın) satırında oda alanı, kat yüksekliği, bu yüksekliğin nereden alındığı (çizimdeki kat kotları ya da sizin girdiğiniz değer) ve duvar yüksekliği yazar. Duvar yüksekliği = kat yüksekliği − döşeme kalınlığı (${fmt(S.t)} m). Oda alanı iç yüzden iç yüze net alandır; sıva payı düşülmez.`,
      `Zemin alanı döşeme kaplaması (seramik, parke, şap, beton yüzey) için kullanılır. Merdiven basamaklarının kapladığı yer zemine girmez; o alan Merdiven tablosundaki basamak kaplamasındadır. En alt katta merdiven kolunun altında kalan döşeme girer. Tavan alanı zemin alanına eşit alınır ve tavan sıvası, boyası ya da asma tavan için kullanılır. Kirişli tavanda kiriş yanakları bu alana girmez; Kalıp planı sayfasındaki kiriş ölçülerinden ayrıca ekleyin.`,
      `Oda çevresi, odanın iç kenarlarının toplam uzunluğudur (mtül). Duvar alanı, brüt = oda çevresi × duvar yüksekliği; kapı ve pencereler düşülmemiş alandır.`,
      `Boşluk düşümü (−) odadaki kapı ve pencerelerin genişlik × yükseklik toplamıdır. Not sütununda hangi kapı ve pencerelerin (kod ve ölçüleriyle) düşüldüğü yazar. İki odaya açılan kapı iki odadan da düşülür, çünkü duvarın iki yüzü de ayrı ayrı sıvanır. Kapı yüksekliği etiketten okunamazsa ${fmt(S.doorH)} m, pencere yüksekliği okunamazsa ${fmt(S.winH)} m alınır.`,
      `Boşluk yanakları (+) kapı ve pencere açıklıklarının iç yüzleridir; her boşlukta iki yan ve üst alınır (yanak alanı = (2 × yükseklik + genişlik) × derinlik). ` + (S.yanakDuvar ? `Derinlik çizimden ölçüldü: kapıda duvar kalınlığının yarısı (yanağın öbür yarısı komşu odaya düşer), pencerede oda yüzünden doğrama çizgisine kadar. Duvarı bulunamayan boşlukta ${fmt(S.yanak)} m alındı.` : `Derinlik bütün boşluklarda sabit ${fmt(S.yanak)} m alındı.`),
      `Duvar sıvası (net) = brüt duvar − boşluk düşümü + boşluk yanakları. Duvar boyası aynı alandır. Balkonun bina duvarı iç sıva değildir; "Dış sıva" ve "Dış cephe boyası" satırlarında ayrı durur ve cephe işine eklenir. Islak hacimlerde (WC, banyo, duş, lavabo gibi adlardan ya da mahal listesindeki duvar tipinden anlaşılır) boya yerine "Duvar seramiği" satırı çıkar ve seramik tavana kadar kabul edilir; seramik belli bir yüksekliğe kadar yapılacaksa alanı o yükseklikle orantılayın.`,
      `Su yalıtımı ıslak hacimlerde ve balkonlarda çıkar: zemin alanı + (oda çevresi − kapı genişlikleri − balkonun açık kenarı) × 0,30 m duvara dönüş. Duş bölgesinde yalıtım duvarda daha yükseğe çıkacaksa farkı elle ekleyin.`,
      `Süpürgelik = oda çevresi − kapı genişlikleri (mtül). Islak hacimde süpürgelik yazılmaz, çünkü duvar seramiği zemine kadar iner. Merdiven basamaklarının yanındaki duvar kenarı ayrı satırdadır, çünkü orada süpürgelik basamağın çıkıntısını izler. Ayarlarda süpürgelik yüksekliği girildiyse m² karşılığı da verilir (mtül × yükseklik).`,
      `Denizlik = odadaki pencere genişliklerinin toplamı (mtül). Balkona ya da ışıklığa bakan pencerenin denizliği bir kez, içerideki odada yazılır. Parapeti 0 olan pencere-kapının (balkon kapısı gibi) denizliği yoktur, toplama girmez. Yanlara taşma payı (genelde her yana 2 ila 5 cm) eklenmemiştir.`,
      `Kapı ve Pencere satırları odaya açılan doğramaların adedini gösterir. Doğrama metrajı için Doğrama sayfasını kullanın; orada iki odaya açılan kapı bir kez sayılır. Hacim satırı (taban alanı × duvar yüksekliği) yalnız bilgi içindir; ısıtma, havalandırma gibi hesaplarda işe yarar.`,
      `Durum sütununda "evet" (sarı) yazan satır, çizimden m² mi mtül mü olduğu kesin anlaşılamayan kalemdir. Bu satır hem m² hem mtül olarak hesaplandı; hangisinin geçerli olduğuna siz karar verin. Bu satırlar Genel toplamda da ayrı durur ve ötekilerle toplanmaz.`,
      `Not sütununda "… parça" yazan satırlar oda içinde kalan ve adını çizim katmanından alan çizgilerdir (korkuluk, tezgâh, asma tavan sınırı gibi). Kaç parça çizgiden oluştuğu ve şüpheliyse nedeni yazar. "Uyarı" satırları o odada elle bakılması gerekenleri anlatır (kat yüksekliği bulunamadı, oda sınırı tam kapanmıyor gibi). "Oda dışı" satırları hiçbir odanın içine düşmeyen çizgilerdir.`,
      `Başlık satırındaki süzgeç oklarıyla kat, oda ya da kalem bazında süzebilirsiniz. İmalat imalat yerler ve ara toplamlar için "Metraj cetveli", projenin tamamı için "Genel toplam" sayfasına bakın.`
    ]);
    const tot = [[{ v: 'Kalem', s: 'h' }, { v: 'm²', s: 'h' }, { v: 'mtül', s: 'h' }, { v: 'm³', s: 'h' }, { v: 'Durum', s: 'h' }, { v: 'Not', s: 'h' }]];
    const inc = res.rooms.filter(r => !r.off);
    if (inc.length) {
      tot.push([{ v: 'Oda listesi', s: 'b' }]);
      inc.forEach(r => tot.push([r.name, r.area, r.perim, r.area * r.h, '', `${r.planName ? r.planName + ' · ' : ''}duvar yüksekliği ${fmt(r.h)} m`]));
      tot.push([{ v: 'Toplam taban alanı', s: 'b' }, { v: inc.reduce((s, r) => s + tabanA(r), 0), s: 'bt' }, { v: inc.reduce((s, r) => s + r.perim, 0), s: 'bt' }]);
      tot.push([]);
    }
    const odaT = res.totals.filter(t => t.group === 'oda');
    if (odaT.length) {
      tot.push([{ v: 'Oda kalemleri toplamı', s: 'b' }]);
      odaT.forEach(t => tot.push([t.kalem, num(t.m2), num(t.mtul), num(t.m3), '', t.adet !== undefined ? t.adet + ' adet' + (t.why ? ' · ' + t.why : '') : '']));
      tot.push([]);
    }
    if (res.tesisat && res.tesisat.satir.length) {
      tot.push([{ v: 'Mekanik ve elektrik (Tesisat sayfasından)', s: 'b' }]);
      res.tesisat.satir.filter(s => s.tanim).forEach(s => tot.push([s.ad, num(s.m2), s.birim === 'm' ? num(s.toplam) : '', '', '', s.birim === 'adet' ? tesMiktar(s) + ' adet' : '']));
      tot.push([]);
    }
    if (res.kalip && res.kalip.totals && res.kalip.totals.length) {
      tot.push([{ v: 'Kalıp ve beton (kalıp planından)', s: 'b' }]);
      res.kalip.totals.forEach(t => tot.push([`${t.tip} (kalıp m², beton m³)`, num(t.kalip), '', num(t.beton), '', `${t.adet} eleman${t.eksik ? ` · ${t.eksik} eleman eksik` : ''}`]));
      tot.push([{ v: 'Toplam', s: 'b' }, { v: res.kalip.totals.reduce((a, t) => a + (t.kalip || 0), 0), s: 'bt' }, '', { v: res.kalip.totals.reduce((a, t) => a + (t.beton || 0), 0), s: 'bt' }]);
      tot.push([]);
    }
    const cizT = res.totals.filter(t => t.group !== 'oda');
    if (cizT.length) {
      tot.push([{ v: 'Çizim kalemleri toplamı', s: 'b' }]);
      cizT.forEach(t => tot.push([t.kalem, num(t.m2, t.doubt), num(t.mtul, t.doubt), '', t.doubt ? { v: 'evet', s: 'dt' } : '', t.doubt ? 'çizimden m² mi mtül mü olduğu anlaşılamadı; iki birimde de hesaplandı, uygun olanı siz seçin' : '']));
    }
    const info = [[{ v: 'Metraj Aracı', s: 'b' }], ['Uyarı', ON_HESAP], ['Dosya', S.fileName], ['Tarih', new Date().toLocaleString('tr-TR')], ['Çizim birimi', S.unit], ['Kat yüksekliği (m)', (S.model.plans || []).length ? S.model.plans.map(pl => `${pl.name}: ${fmt((S.planOv[pl.id] && S.planOv[pl.id].H) || pl.H || S.H)} m`).join('; ') : S.H], ['Döşeme kalınlığı (m)', S.t], ['Boşluk yanağı', S.yanakDuvar ? `çizimden: kapıda duvar kalınlığının yarısı (iki oda paylaşır), pencerede oda yüzünden doğramaya kadar; duvarı bulunamayanda ${fmt(S.yanak)} m` : `sabit ${fmt(S.yanak)} m`], ['Kapı yüksekliği (m)', S.doorH], ['Pencere yüksekliği (m)', S.winH], ...(duzOzet().length ? [['Elle yapılan değişiklik', duzOzet().join(', ') + ' (3 boyutlu görünümde)']] : []), ['Oda bulma', S.model.mode === 'poly' ? 'oda sınırı çizgileri' : 'duvar çizgileri ve oda adları']];
    acikla(info, 2, [
      `Bu dosya yüklediğiniz çizimden kendiliğinden çıkarıldı. Yukarıdaki satırlar hesapta kullanılan ayarlardır; ayarı araçta değiştirip Excel'i yeniden alırsanız bütün sayfalar yeni değerle hesaplanır.`,
      `Kat yüksekliği çizimdeki kat kotlarının farkından okunur (ör. +3,00 ile +6,20 arası 3,20 m). Kot bulunamazsa sizin girdiğiniz değer kullanılır. Duvar yüksekliği = kat yüksekliği − döşeme kalınlığı.`,
      `Duvar sıvası ve boyası = brüt duvar (oda çevresi × duvar yüksekliği) − kapı ve pencere boşlukları + boşluk yanakları. Tavan = taban alanı. Süpürgelik = oda çevresi − kapı genişlikleri (ıslak hacimde yok). Denizlik = pencere genişlikleri (parapeti 0 olan pencere-kapı hariç; balkona bakan pencere bir kez). Balkonun bina duvarı dış sıva ve dış cephe boyasıdır.`,
      `Kapı ve pencere yükseklikleri önce çizimdeki etiketlerden (ör. 90/210) okunur; etiketi yoksa cephe görünüşünde aynı yerdeki açıklıktan alınır; o da yoksa yukarıdaki varsayılan yükseklikler kullanılır.`,
      `Sarı renkli ve Durum sütununda "evet" ya da "kontrol" yazan satırlar çizimden kesin çıkmayan kalemlerdir. Bunlar ötekilerle toplanmaz; m² ve mtül olarak ikisi de verilir, hangisinin geçerli olduğuna siz karar verirsiniz.`,
      `Sayfalar: Oda oda (her odanın kalemleri), Genel toplam (proje toplamları), Metraj cetveli (imalat imalat yerler ve formüllü ara toplamlar), Proje kontrolü (çizimdeki tutarsızlıklar) ve varsa Kalıp planı, Duvar, Kapanış kontrolü, Dış cephe, Doğrama, Mahal listesi, Donatı, Elle ölçüm, Blok sayımı, Yaklaşık maliyet. Her sayfanın altında kendi açıklamaları vardır.`,
      `${FT() ? `Yaklaşık maliyet sayfasındaki fiyatlar ${FT().KAYNAK} ortalamalarıdır; sizin yazdığınız fiyatlar onların yerine geçer.` : 'Araç birim fiyat uydurmaz; Yaklaşık maliyet sayfası yalnız sizin girdiğiniz fiyatlarla hesaplanır.'}`
    ]);
    const danisS = danisSatir(); if (danisS.length) acikla(danisS, 5, [
      `Danışman çizimi bir proje uzmanı gibi okur: çizimin kendi içindeki çelişkileri, yönetmelik sınırlarını ve statik de yüklüyse iki projenin uyumunu yazar. Metraj sayılarını değiştirmez; son söz projeyi yapanındır.`,
      `Dayanağında "Kesin sınır değildir" ya da "Yaygın uygulamadır" yazan satırlar yasal sınır yerine geçmez.`
    ]);
    const kontrol = kontrolSatir(), ch = S.model.checks;
    if (ch) {
      acikla(kontrol, 1, [
        `Bu sayfa metraj değil, çizimin kendi içinde tutarlı olup olmadığının kontrolüdür. Sarı satırlar elle bakılması gereken yerlerdir; metraj bunlardan etkilenebilir.`,
        `İlk satırlar özet ve kat listesidir: her katta kaç oda bulunduğu, döşeme kotu ve kat yüksekliğinin nereden alındığı. Kat yüksekliği "bulunamadı" yazan katta duvar kalemleri hesaplanamaz; araçta o katın yüksekliğini girin.`,
        `Akslar: sırası bozuk ya da atlanan aks adları, iki ayrı aksa verilmiş aynı ad, paftalar arasında adı ya da aks aralığı farklı olan akslar listelenir. Aks hatası çoğunlukla çizim hatasıdır, metrajı doğrudan değiştirmez ama ölçülerin güvenilirliğini düşürür.`,
        `Mahal numaraları: iki odaya verilmiş aynı numara, katın ön ekiyle başlamayan numara, iki planda ortak numaralar (aynı kat iki kez çizilmiş olabilir) ve alanı hesaplanamayan mahaller listelenir.`,
        `Yazılı alan ile hesaplanan alan farklı: odanın içine yazılmış alan (ör. 12,45 m²) ile oda çizgilerinden hesaplanan alan arasında fark olan odalar. Fark büyükse ya oda sınırı yanlış bulunmuştur ya da çizimdeki yazı güncellenmemiştir; hangisinin doğru olduğuna çizime bakarak karar verin.`,
        `Elle değiştirilmiş ölçü yazıları: ölçü çizgisinin gerçek uzunluğu ile üstüne yazılan sayı farklı olanlar (çizimde ölçü yazısının elle değiştirildiği yerler). Araç metrajı çizilen uzunlukla hesaplar; yazılan ölçü doğruysa çizim ölçeksiz demektir.`,
        `Ölçü çizgisi ile oda kenarı farklı: odanın kenarını gösteren ölçü ile oda sınırının uzunluğu tutmayan yerler. Çoğunlukla ölçü sıvalı yüzeyden, oda sınırı kaba yüzeyden alındığında ya da tersinde görülür.`
      ]);
    }
    kontrol.push(...katSatir());
    const tesisat = [];
    if (res.tesisat && res.tesisat.satir.length) {
      const T = res.tesisat, pf = [], gor = new Set(); T.satir.forEach(s => s.kat.forEach(k => { const a = k.ad + (k.rep > 1 ? ' (×' + k.rep + ')' : ''); if (!gor.has(a)) { gor.add(a); pf.push({ a, ad: k.ad, rep: k.rep, sira: k.sira }); } })); pf.sort((a, b) => a.sira - b.sira);
      const L = i => { let s = ''; i++; while (i > 0) { s = String.fromCharCode(65 + (i - 1) % 26) + s; i = Math.floor((i - 1) / 26); } return s; };
      tesisat.push([{ v: 'Grup', s: 'h' }, { v: 'Kalem', s: 'h' }, ...pf.map(q => ({ v: q.a, s: 'h' })), { v: 'Toplam', s: 'h' }, { v: 'Birim', s: 'h' }, { v: 'm²', s: 'h' }, { v: 'Not', s: 'h' }]);
      T.satir.forEach(s => { const r = tesisat.length + 1, d = !s.tanim || s.yazisiz; const hucre = pf.map(q => { const k = s.kat.filter(k => k.ad === q.ad && k.rep === q.rep); return k.length ? num(k.reduce((a, k) => a + k.n, 0), d) : ''; }); const v = tesMiktar(s); const dolu = s.kat.length > 0; tesisat.push([s.grup, s.ad, ...hucre, dolu ? { v, f: pf.map((q, i) => L(2 + i) + r + (q.rep > 1 ? '*' + q.rep : '')).join('+'), s: 'bt' } : { v, s: 'bt' }, s.birim, num(s.m2), tesNot(s)]); if (s.det) s.det.forEach(d2 => tesisat.push(['', '   ' + d2.ad, ...pf.map(() => ''), d2.n, 'adet', '', 'döküm; üst satırın içindedir'])); });
      tesisat.filterEnd = tesisat.length;
      acikla(tesisat, pf.length + 6, [
        `Cihazlar sembolünden sayılır. Adı önce lejanttan, yoksa sembolün yanındaki yazıdan, blok adından ya da katman adından alınır; hangisi olduğu Not sütunundadır. Sarı satırların adı ya da çapı çizimden okunamadı.`,
        `Kat sütunları o paftadaki miktardır. Başlığında (×2) gibi bir sayı varsa pafta o kadar katı temsil eder (ör. "2-3. KAT PLANI"); Toplam sütunu bu çarpanla hesaplanır.`,
        `Boru, kanal ve kablo boyları plandaki çizgilerden ölçülür; üst üste çizilmiş aynı hat bir kez sayılır. Çap ve kanal ölçüsü çizginin yanındaki yazıdan, yazısı olmayan parçada bağlı olduğu en yakın yazılı parçadan alınır.`,
        `Kanal m² = boy × kesit çevresi (2 × (en + yükseklik), yuvarlakta π × çap). Düşey kolonlar, şaftlar, cihaz inişleri, fire ve bağlantı parçası payı dahil değildir.`,
        ...(T.uyari || [])
      ]);
    }
    const kalip = [];
    if (res.kalip && res.kalip.rows.length) {
      kalip.push([{ v: 'Kat', s: 'h' }, { v: 'Eleman', s: 'h' }, { v: 'Ad', s: 'h' }, { v: 'Kesit', s: 'h' }, { v: 'Adet', s: 'h' }, { v: 'Boy / alan', s: 'h' }, { v: 'Beton m³', s: 'h' }, { v: 'Kalıp m²', s: 'h' }, { v: 'Not', s: 'h' }]);
      res.kalip.rows.forEach(r => kalip.push([r.kat || '', r.tip, r.ad, r.olcu, r.adet, num(r.alan !== undefined ? r.alan : r.boy, r.doubt), num(r.beton, r.doubt), num(r.kalip, r.doubt), r.not || '']));
      kalip.push([]);
      (res.kalip.katlar || []).forEach(k => kalip.push([{ v: k.kat + ' toplam', s: 'b' }, '', '', '', '', k.temel ? '' : `H = ${fmt(k.H)} m`, num(k.beton), num(k.kalip), k.temel ? '' : (k.Hsrc || '')]));
      kalip.push([]);
      res.kalip.totals.forEach(t => kalip.push([{ v: t.tip + ' toplam', s: 'b' }, '', '', '', t.adet, '', num(t.beton), num(t.kalip), t.eksik ? `${t.eksik} eleman eksik` : '']));
      kalip.filterEnd = kalip.findIndex((r, i) => i > 0 && !r.length);
      acikla(kalip, 9, [
        `Elemanlar kalıp planındaki etiketlerden okundu (ör. S12 25/60 kolon, K105 25/50 kiriş, D101 h=15 döşeme, P1 perde). "Boy / alan" sütunu kolon ve kirişte uzunluk (m), döşeme ve temelde alan (m²) gösterir. H, o katın kat yüksekliğidir ve kat toplamı satırında nereden alındığı yazar.`,
        `Kolon ve perde: beton = kesit alanı × H; kalıp = kesit çevresi × (H − döşeme kalınlığı), çünkü kolonun döşeme kalınlığındaki kısmı döşeme kalıbıyla kapanır. Perde boyu planda çizilen uzunluktur.`,
        `Kiriş: beton = genişlik × yükseklik × net boy (kolonlar arası açıklık); kalıp = (genişlik + 2 × (yükseklik − döşeme kalınlığı)) × net boy, yani alt yüz ve döşemenin altında kalan iki yan yüz. Kenar kirişlerinde dış yanak tam yüksekliktedir; bu fark küçük olduğu için ayrı hesaplanmadı.`,
        `Döşeme: kalıp = net döşeme alanı (kolon ve kiriş üstleri düşülmüş); beton = alan × döşeme kalınlığı. Döşeme kalınlığı etiketteki h değerinden, yoksa ayarlardaki ${fmt(S.t)} m değerinden alınır.`,
        `Temel: beton = alan × temel yüksekliği; kalıp = temel çevresi × temel yüksekliği (yan yüzler). Grobeton, blokaj, su yalıtımı ve temel altı tesviye bu sayfaya girmez.`,
        `Not sütununda "eksik" yazan elemanın ölçüsü etiketten okunamadı ve toplama girmedi; tip toplamı satırında kaç eleman eksik olduğu yazar. Sarı satırlar ölçüsü kesin çıkmayan elemanlardır.`,
        `Merdiven, konsol, saçak, parapet ve lento gibi etiketi olmayan betonarme elemanlar hesaba girmez; bunları elle ekleyin. Sonuç ST4, İdeCAD gibi programların keşif çıktısıyla karşılaştırılmak içindir; aradaki küçük farklar (genelde %2 civarı) kiriş-kolon birleşimlerinin hangi elemana yazıldığından gelir.`
      ]);
    }
    { const W = res.walls;
      if (W && W.totals.some(t => !t.doubt)) {
        if (tot[tot.length - 1].length) tot.push([]);
        tot.push([{ v: 'Duvar örgüsü (çift çizgiden, ayrıntı Duvar sayfasında)', s: 'b' }]);
        W.totals.filter(t => !t.doubt).forEach(t => tot.push(['Duvar örgüsü ' + cmT(t.t) + (t.mat ? ' · ' + t.mat : ''), t.net, t.len, '', '', 'm² = net örgü alanı (kapı ve pencere boşlukları düşülmüş) · mtül = duvar ekseni uzunluğu']));
        if (W.netDoubt > 0.005) tot.push(['Duvar sayılmayan parçalar (kolon, kasa, parapet)', W.netDoubt, '', '', 'ayrı', `kalınlığı 8 ila 40 cm dışında ya da çok kısa (3 m'den ve duvar toplamının %3'ünden az) çizgi çiftleri; çoğunlukla kolon, kapı kasası ya da parapet. Duvar toplamına girmez, Duvar sayfasında "duvar değil" diye ayrıca listelenir`]);
      } }
    { const F = res.facade;
      if (F && F.net > 0.005) {
        if (tot[tot.length - 1].length) tot.push([]);
        tot.push([{ v: 'Dış cephe (yaklaşık, ayrıntı Dış cephe sayfasında)', s: 'b' }]);
        tot.push(['Dış cephe (sıva, boya ya da mantolama)', F.net, F.perim, '', '', 'm² = dış çevre × kat yüksekliği − pencere ve dış kapılar · mtül = katların dış çevreleri toplamı · yaklaşık değer, sınırları Dış cephe sayfasında']);
        if (F.netDoubt > 0.005) tot.push(['Toprak altı dış duvar', F.netDoubt, '', '', 'ayrı', 'zemin kotunun altında kalan dış duvar; cephe kaplamasına girmez, bodrum perdesinin su yalıtımı ve drenaj metrajında kullanılır']);
      } }
    { const L = res.cati ? res.cati.planlar : []; if (L.length) { if (tot[tot.length - 1].length) tot.push([]); tot.push([{ v: 'Çatı (ayrıntı Çatı sayfasında)', s: 'b' }]);
        const ks = L.filter(c => !c.doubt); if (ks.length) catiTopla(ks).forEach(r => tot.push([r.kalem, r.birim === 'm²' ? r.v : '', r.birim === 'mtül' ? r.v : '', '', '', r.not])); if (!ks.some(c => !c.markiz)) { const c = L.find(q => !q.markiz), r = c && c.rows[0]; if (r) tot.push([r.kalem, r.v, '', '', 'tahmin', c.not[0] || '']); } } }
    { const D = res.dograma;
      if (D) {
        if (tot[tot.length - 1].length) tot.push([]);
        tot.push([{ v: 'Doğrama (ayrıntı Doğrama sayfasında)', s: 'b' }]);
        ['pencere', 'kapi'].forEach(k => { if (!D[k].length) return; const t = dogSum(D[k]); tot.push([dogTur(k) + ' doğraması (' + t.adet + ' adet)', t.alan, t.boy, '', '', k === 'kapi' ? 'm² = genişlik × yükseklik toplamı · mtül = kapı genişlikleri toplamı (eşik uzunluğu) · iki odaya açılan kapı bir kez' : 'm² = genişlik × yükseklik toplamı · mtül = pencere genişlikleri toplamı (denizlik uzunluğu)']); });
      } }
    { const M = res.mahal;
      if (M) {
        if (tot[tot.length - 1].length) tot.push([]);
        tot.push([{ v: 'Mahal listesi (kaplama tiplerine göre, ayrıntı Mahal listesi sayfasında)', s: 'b' }]);
        MAHAL_TUR.forEach(([k, tur, birim]) => M[k].forEach(e => tot.push([mahalKalem(k, tur, e.tip), birim === 'm²' ? e.m2 : '', birim === 'mtül' ? e.mtul : '', '', '', e.adet + ' oda · tipi odalardaki Döş/Duv/Tav/Süp yazılarından'])));
      } }
    const donati = [];
    { const D = donatiHesap();
      if (D && D.aktif && D.aktif.length) {
        if (tot[tot.length - 1].length) tot.push([]);
        tot.push([{ v: 'Donatı (çizimdeki etiketlerden, kg)', s: 'b' }]);
        D.aktif.forEach(r => tot.push([capAd(r.d), '', '', '', '', `${fmt(r.kg)} kg`]));
        tot.push([{ v: 'Donatı toplamı', s: 'b' }, '', '', '', '', `${fmt(D.toplamA)} kg`]);
        donati.push([{ v: 'Çap', s: 'h' }, { v: 'Adet', s: 'h' }, { v: 'Toplam boy (m)', s: 'h' }, { v: 'kg/m', s: 'h' }, { v: 'Ağırlık (kg)', s: 'h' }]);
        const r0 = 2;
        D.aktif.forEach((r, i) => donati.push([capAd(r.d), r.adet || '', { v: r.boy, s: 'n' }, { v: 0.00617 * r.d * r.d, s: 'n' }, D.tablo ? { v: r.kg, s: 'n' } : { f: `C${r0 + i}*D${r0 + i}`, v: r.boy * 0.00617 * r.d * r.d, s: 'n' }]));
        const rN = r0 + D.aktif.length - 1;
        donati.filterEnd = rN;
        donati.push([{ v: 'Toplam', s: 'b' }, '', '', '', { f: `SUM(E${r0}:E${rN})`, v: D.toplamA, s: 'bt' }]);
        donati.push([]);
        donati.push([{ v: 'Katman', s: 'h' }, { v: 'Etiket', s: 'h' }, { v: 'kg', s: 'h' }, { v: 'Hesapta', s: 'h' }, { v: 'Çaplara göre', s: 'h' }]);
        D.kaynak.forEach(k => donati.push([k.layer, k.etiket, { v: k.kg, s: 'n' }, (S.donatiOff || {})[k.layer] ? 'hayır' : 'evet', Object.entries(k.byD).sort((a, b) => a[0] - b[0]).map(([d, v]) => `${capAd(d)}: ${fmt(v)}`).join(' · ')]));
        if (D.tekrar) { donati.push([]); donati.push([{ v: 'Pafta', s: 'h' }, { v: 'Eleman', s: 'h' }, { v: 'Etikette (kg)', s: 'h' }, { v: 'Kat sayısı', s: 'h' }, { v: 'Toplam (kg)', s: 'h' }]); D.tekrar.satir.forEach(q => donati.push([q.pafta || 'Pafta adı okunamayan yerler', q.grup, { v: q.once, s: 'n' }, q.kat, { v: q.kg, s: 'n' }])); }
        donati.push([]);
        acikla(donati, 6, D.tablo ? [donTabloNot(D)] : [
          D.tekrar ? donTekrarNot(D) + ' Pafta tablosundaki "Kat sayısı" sütunu, paftanın adında yazan kat sayısıdır; "Toplam" sütununda eş kolon sayısı ve etriyeler de vardır.' : '',
          `Donatı çizimdeki demir etiketlerinden sayıldı. Bir etiket örneğin "5Ø12/20 l=350" şeklindedir: 5 adet, 12 mm çap, 20 cm aralık, her biri 350 cm boy. Etiketin başında "2x" varsa (ör. 2x5Ø12 …) adet iki katına çıkar. Aralık yalnız bilgi içindir; adet etikette yazandır.`,
          `Ağırlık = adet × boy × birim ağırlık. Birim ağırlık (kg/m) = 0,00617 × Ø², Ø milimetre cinsinden: Ø8 = 0,395, Ø10 = 0,617, Ø12 = 0,888, Ø14 = 1,209, Ø16 = 1,580, Ø20 = 2,467 kg/m. Üstteki tabloda ağırlık sütunu formüllüdür; boyu ya da adedi değiştirirseniz kendiliğinden yeniden hesaplanır.`,
          `Katman tablosu hangi çizim katmanından kaç etiket ve kaç kg geldiğini gösterir. "Hesapta" sütununda "hayır" yazan katmanı araçta hesap dışı bıraktınız; toplam ona göre hesaplandı. Örneğin kesit ve detay katmanları plandaki donatıyı ikinci kez gösteriyorsa onları hesap dışı bırakabilirsiniz.`,
          D.dup.length ? `Bir kez sayılan tekrarlar: ${D.dup.map(d => `${d.layer} katmanındaki ${d.n} etiket ${d.same} katmanındakilerle birebir aynı (${fmt(d.kg)} kg)`).join('; ')}. Aynı donatı hem planda hem açılımda yazıldığında araç bunu fark eder ve bir kez sayar; bu ağırlık toplama ikinci kez eklenmedi.` : '',
          D.sayilmayanAdet ? `Sayılmayan ${D.sayilmayanAdet} etiket: bunlarda "l=" ile boy yazmıyor (ör. ${D.sayilmayan.slice(0, 8).map(([t, n]) => `${t} ×${n}`).join(', ')}). Boyu olmayan etiketten ağırlık çıkarılamaz. Bu etiketler çoğunlukla kiriş ve kolon kesitlerinde aynı donatının ikinci gösterimidir; asıl boylu etiketi planda ya da açılımda zaten sayıldığı için toplam eksik kalmaz. ${D.tekrar && D.tekrar.etriye > 0.5 ? 'Kolon ve perde etriyelerinin boyu kesit ölçüsünden bulunup toplama eklendi.' : 'Ama kolon etriyesi gibi yalnız kesitte yazılıp boyu hiçbir yerde verilmeyen bir donatı varsa, o donatı toplamda eksik kalır; onu elle ekleyin.'}` : '',
          `Bindirme, kanca ve büküm payları etiketteki boya zaten dahilse ayrıca eklenmez; statik program çıktısında boylar genelde bu paylarla birlikte yazılır. Fire payı eklenmedi.`
        ]);
      } }
    const elle = [];
    if (S.manual.length) {
      elle.push([{ v: 'Ad', s: 'h' }, { v: 'Tür', s: 'h' }, { v: 'Miktar', s: 'h' }, { v: 'Birim', s: 'h' }, { v: 'Not', s: 'h' }]);
      S.manual.forEach(m => elle.push([m.ad, TIP_AD[m.tip], { v: (m.dus ? -1 : 1) * mVal(m), s: 'n' }, BIRIM[m.tip], m.tip === 'duvar' ? [cmT(m.t), m.mat, 'Duvar sayfasında toplandı'].filter(Boolean).join(' · ') : m.dus ? 'boşluk, düşüldü' : '']));
      if (manualGroups().length) { elle.push([]); elle.push([{ v: 'Toplamlar', s: 'b' }]); }
      manualGroups().forEach(g => elle.push([g.ad, TIP_AD[g.tip], { v: g.v, s: 'bn' }, g.birim, `${g.n} ölçüm`]));
      acikla(elle, 5, [
        `Bu sayfadaki ölçümleri araçta plan üstünde siz çizdiniz. Uzunluk ölçümü mtül, alan ölçümü m², sayım adet verir. Ölçüm noktaları çizimdeki uç ve köşe noktalarına yapıştırılarak alınır.`,
        `"boşluk, düşüldü" yazan ölçüm eksi olarak girer ve aynı addaki ölçümlerin toplamından düşülür (ör. bir duvar alanından pencere boşluğu).`,
        `Toplamlar aynı ad ve türdeki ölçümlerin toplamıdır; bu toplamlar Genel toplamda "Elle ölçümler" başlığı altında da yer alır.`
      ]);
      if (manualGroups().length) { if (tot[tot.length - 1].length) tot.push([]); tot.push([{ v: 'Elle ölçümler', s: 'b' }]); }
      manualGroups().forEach(g => tot.push([g.ad, g.birim === 'm²' ? num(g.v) : '', g.birim === 'mtül' ? num(g.v) : '', '', '', g.birim === 'adet' ? g.v + ' adet' : '']));
    }
    const blok = [];
    if ((S.blockRows || []).length) {
      const pn = (S.model.plans || []).map(p => p.name);
      blok.push([{ v: 'Blok adı', s: 'h' }, { v: 'Adet', s: 'h' }, { v: 'Katman', s: 'h' }, ...(pn.length ? [{ v: 'Katlara göre', s: 'h' }] : [])]);
      S.blockRows.forEach(o => blok.push([o.n, o.pts.length, katmanYazi(o), ...(pn.length ? [katYazi(o)] : [])]));
      blok.filterEnd = blok.length;
      acikla(blok, pn.length ? 4 : 3, [
        `Çizimde blok olarak yerleştirilmiş nesneler (lavabo, klozet, armatür, priz, kapı gibi) adlarına göre sayıldı. Adet, o bloğun çizimde kaç kez yerleştirildiğidir.`,
        `Kat planı kutularının dışında kalan (lejant, detay, görünüş) bloklar da sayılır; Katlara göre sütununda bunlar "plan dışı" diye ayrı görünür. Katman sütunu bloğun hangi katmanlarda kaç kez kullanıldığını gösterir.`,
        `Blok adı çizimi yapanın verdiği addır; anlamsız adlı bloklar (ör. A$C1F2) için hangi nesne olduğunu çizimden kontrol edin.`
      ]);
    }
    const mal = [];
    const C2 = costCalc();
    if (C2.rows.length) {
      // Excel'de birim fiyatı değiştirince tutar, toplam, kâr ve pursantaj kendiliğinden hesaplansın
      const ort = C2.ort, nc = ort ? 12 : 7, PS = ort ? 'I' : 'G', y2 = v => Math.round(v * 100) / 100; // ortalama fiyatlarda G ve H beklenen piyasa fiyatıdır
      // satırın piyasa birim fiyatı, katsayı sayfasındaki hücrelerden: Σ poz payı × katsayı
      const kat_ = r => { const D = FT(), pay = new Map(); let sbt = 0; for (const [k, c] of r.fd.liste) { const g = D.PIYASA.find(q => (r.fd.cins === 'celik' ? q.k === 'celikkapi' : r.fd.cins === 'alu' ? q.k === 'alu' : q.poz.some(e => k === e || (e.endsWith('.') && k.startsWith(e))))), t = D.P[k][0] * c * r.cev; if (!g) sbt += t; else pay.set(g.k, (pay.get(g.k) || 0) + t * D.piyasaKat(g.seri, D.BU_AY)); } return { pay, sbt }; };
      const PG = ort ? katsayiGrup(C2) : [], pkR = k => 2 + PG.findIndex(g => g.k === k);
      const piyF = r => { if (r.piyYok || r.elle || !r.fd) return null; const { pay, sbt } = kat_(r), a = [...pay].map(([k, t]) => `${Math.round(t * 1e6) / 1e6}*'Piyasa katsayıları'!$B$${pkR(k)}`); if (sbt) a.push(String(Math.round(sbt * 1e6) / 1e6)); return `ROUND(${a.join('+')},2)`; };
      mal.push([{ v: 'Poz no', s: 'h' }, { v: 'Kalem', s: 'h' }, { v: 'Miktar', s: 'h' }, { v: 'Birim', s: 'h' }, { v: `${ort ? 'Poz birim fiyatı' : 'Birim fiyat'}${para()}`, s: 'h' }, { v: `${ort ? 'Poz tutarı' : 'Tutar'}${para()}`, s: 'h' }].concat(ort ? [{ v: `Beklenen piyasa birim fiyatı${para()}`, s: 'h' }, { v: `Beklenen piyasa tutarı${para()}`, s: 'h' }] : [], [{ v: 'Pursantaj %', s: 'h' }]).concat(ort ? [{ v: 'İşçilik payı %', s: 'h' }, { v: 'Kâr eklensin mi (1 evet, 0 içinde)', s: 'h' }, { v: 'Fiyatın kaynağı', s: 'h' }, { v: 'İş grubu', s: 'h' }] : []));
      const r0 = 2, rN = r0 + C2.rows.length - 1, rT = rN + 2, rK = rT + 1, rG = rK + 1;
      C2.rows.forEach((r, i) => {
        const R = r0 + i;
        mal.push([{ v: r.poz, s: 'w' }, { v: r.kalem, s: 'w' }, num(r.miktar), r.birim, { v: r.fiyat ? Math.round(r.fiyat * 100) / 100 : '', s: 'i' }, { f: `C${R}*E${R}`, v: r.miktar * Math.round(r.fiyat * 100) / 100, s: 'nz' }].concat(ort ? [r.piy ? (pf => pf ? { f: pf, v: y2(r.piy), s: 'n' } : { f: `E${R}`, v: y2(r.piy), s: 'n' })(piyF(r)) : '', { f: `C${R}*G${R}`, v: r.miktar * y2(r.piy || 0), s: 'nz' }] : [], [{ f: `IF($F$${rT}=0,0,F${R}/$F$${rT}*100)`, v: C2.toplam ? 100 * (r.tutar || 0) / C2.toplam : 0, s: 'nz' }]).concat(ort ? [r.iscPay !== null && r.tutar ? { v: Math.round(r.iscPay * 1000) / 10, s: 'i' } : '', r.fiyat ? { v: r.elle ? 1 : 0, s: 'i' } : '', { v: r.elle ? 'sizin fiyatınız' : r.ort ? `Bakanlık, ${FT().DONEM}: ${r.ortAd}${r.adet > 0 && r.tutar > 0 ? `. 1 ${/^Kapı/.test(r.kalem) ? 'kapı' : 'pencere'}: poz ${tl(r.tutar / r.adet)} TL${r.piyYok ? '' : `, piyasa ${tl(r.piyT / r.adet)} TL`}` : ''}${r.piyYok ? '. Piyasa fiyatı bulunamadı, poz fiyatı kullanıldı' : r.piyTah ? '. Piyasa fiyatı tahmindir' : ''}` : r.yok ? `ayrı fiyat verilmedi: ${r.yok}` : '', s: 'w' }, teklifGrup(r)] : []));
      });
      mal.push([]);
      mal.push(['', { v: 'Toplam', s: 'b' }, '', '', '', { f: `SUM(F${r0}:F${rN})`, v: C2.toplam, s: 'bt' }].concat(ort ? ['', { f: `SUM(H${r0}:H${rN})`, v: C2.toplamP, s: 'bt' }] : [], [{ f: `SUM(${PS}${r0}:${PS}${rN})`, v: C2.toplam ? 100 : 0, s: 'nz' }]));
      mal.push(['', { v: 'Yüklenici kârı ve genel gider oranı (%) →', s: 'w' }, '', '', { v: C2.kar, s: 'i' }].concat(ort ? [{ f: `SUMPRODUCT(F${r0}:F${rN},K${r0}:K${rN})*E${rK}/100`, v: C2.karT, s: 'n' }, '', { f: `SUMPRODUCT(H${r0}:H${rN},K${r0}:K${rN})*E${rK}/100`, v: C2.karT, s: 'n' }] : [{ f: `F${rT}*E${rK}/100`, v: C2.karT, s: 'n' }]));
      mal.push(['', { v: 'Yaklaşık maliyet (KDV hariç)', s: 'b' }, '', '', '', { f: `F${rT}+F${rK}`, v: C2.genel, s: 'bt' }].concat(ort ? ['', { f: `H${rT}+H${rK}`, v: C2.genelP, s: 'bt' }] : []));
      if (ort) mal.push(['', 'Bunun işçiliği, yaklaşık', '', '', '', { f: `IF(F${rT}=0,0,F${rG}*SUMPRODUCT(F${r0}:F${rN},J${r0}:J${rN})/100/F${rT})`, v: C2.toplam ? C2.genel * C2.rows.reduce((t, r) => t + r.tutar * (r.iscPay !== null && r.tutar ? Math.round(r.iscPay * 1000) / 1000 : 0), 0) / C2.toplam : 0, s: 'n' }]);
      mal.filterEnd = rN;
      acikla(mal, nc, [
        `Yeşil hücreler (birim fiyat ve kâr oranı) doldurulabilir. Tutar = miktar × birim fiyat; toplam, kâr ve pursantaj formüllüdür ve fiyatı değiştirdiğiniz anda kendiliğinden yeniden hesaplanır.`,
        `Miktarlar bu dosyanın öteki sayfalarındaki metrajlardan gelir. ${ort ? `Poz fiyatları ${FT().KAYNAK} ortalamalarıdır. Beklenen piyasa fiyatı, poz fiyatının işin türüne göre bir katsayıyla çarpılmasıdır; katsayılar "Piyasa katsayıları" sayfasındadır, orada değiştirince piyasa sütunları kendiliğinden yenilenir. İki fiyat da KDV hariçtir, %25 yüklenici kârı ve genel gider içindedir. Pursantaj poz tutarındandır. Kendi teklif fiyatınızı yazdığınız satırda "Kâr eklensin mi" sütununa 1 yazarsanız kâr oranı yalnız o satıra eklenir.` : 'Birim fiyatları kendi teklif fiyatlarınızdan alın.'}`,
        `Pursantaj % = o kalemin tutarı / toplam tutar × 100; hakediş ve iş programında kalemin işteki payını gösterir.`,
        ort ? `İşçilik payı, Bakanlığın 2026 birim fiyat analizlerindeki işçilik satırlarının malzeme ve işçilik toplamına oranıdır. Pencere fiyatı ölçüsüne göre değişir: küçük pencerede m² başına düşen profil çoktur; 1,20 × 1,40 m pencere m² başına 13 kg PVC doğrama ve 0,75 m² çift camdır. İç kapı fiyatı m² başına 0,85 m² kanat ve 1,05 m² kasa kabulüyledir. Kapının cinsi iki yanındaki yerlerden anlaşılır: evin girişi çelik, balkona ve terasa açılan camlı PVC, iki oda arasındaki geniş kapı çift kanatlı iç kapıdır. Cam cephe, camlı giriş kapısı, çelik kapı ve metal kapı ayrı fiyatlanır; kilogramları kabuldür.` : `Yüklenici kârı ve genel gider oranı resmi yaklaşık maliyet hesabında genelde %25 alınır; oranı yeşil hücreden değiştirebilirsiniz. Sonuç KDV hariçtir.`,
        ort ? `Aynı iş iki yerden çıkıyorsa (ör. oda kalemleri ve mahal listesi) yalnız birine fiyat verilir; öbür satır "ayrı fiyat verilmedi" yazar.` : ''
      ]);
    }
    const katS = []; if (C2.ort && C2.rows.length) { const G = katsayiGrup(C2), o = piyasaKatsayi(); if (G.length) {
      katS.push([{ v: 'İş', s: 'h' }, { v: 'Katsayı', s: 'h' }, { v: 'Aralık', s: 'h' }, { v: 'Dayanağı (KDV hariç)', s: 'h' }]); G.forEach(g => katS.push([g.ad + (g.tahmin ? ' (tahmin)' : ''), { v: o[g.k] > 0 ? o[g.k] : g.kat, s: 'i' }, g.aralik, { v: g.not, s: 'w' }]));
      acikla(katS, 4, ['Beklenen piyasa fiyatı = poz fiyatı × katsayı. Yeşil hücredeki katsayıyı değiştirince Yaklaşık maliyet sayfasındaki piyasa sütunları yenilenir. Takribi bütçede taşıyıcı sistem ve çatı satırları dosyanın indirildiği andaki katsayılarladır.', 'Katsayılar Kasım ve Aralık 2026\'da yayımlanmış firma ve taşeron fiyatlarından çıkarıldı. Malzemeli firma teklifinin kârı kendi içinde sayıldı; malzeme ve taşeron işçiliği ayrı bulunduysa toplamına %25 yüklenici kârı ve genel gider eklendi.', '"tahmin" yazanların kaynağı az ya da kaynakları birbirini tutmuyor. Listede olmayan işte güvenilir piyasa fiyatı bulunamadı, orada poz fiyatı kullanıldı.', 'Bir ay sonra indirilen dosyada piyasa fiyatlarına TÜİK bina inşaatı maliyet endeksinin artışı da eklenir.']); } }
    // teklif: iç hesap ayrı sayfada (genel gider, kâr, KDV yeşil hücre), müşteriye giden sayfa ondan formülle dolar
    const tekH = [], tekS = [], TV = teklifVeri(C2); if (TV) {
      const y = v => Math.round(v * 100) / 100, r0 = 2, rN = r0 + C2.rows.length - 1, MS = "'Yaklaşık maliyet'!", al = c => `${MS}$${c}$${r0}:$${c}$${rN}`, F = al('F'), I = al('K'), K = al('M'), var_ = TEKLIF_GRUP.filter(g => C2.rows.some(r => r.tutar > 0 && teklifGrup(r) === g)), { gg, kr, kdv: kd, ek: EK } = TV.T, kt1 = 1 + (gg + kr) / 100;
      const hs = L => L.map(v => ({ v, s: 'h' })); tekH.push([{ v: 'Teklif hesabı (müşteriye vermeyin)', s: 'b' }], []);
      [['Firmanızın adı', TV.T.firma], ['Müşterinin adı', TV.T.musteri], ['İşin adı', TV.T.is], ['Teklif tarihi', TV.T.tarih], ['Geçerlilik süresi (gün)', TV.T.gun], ['Genel gider (%)', gg], ['Kâr (%)', kr], ['KDV (%)', kd]].forEach(([ad, v]) => tekH.push([ad, { v, s: 'i' }])); tekH.push([]); // 3..10
      tekH.push(hs(['İş grubu', 'Listedeki tutar (TL)', 'Kârsız maliyet (TL)', 'Genel gider (TL)', 'Kâr (TL)', 'Teklif tutarı (TL)'])); const g0 = tekH.length + 1;
      var_.forEach(g => { const R = tekH.length + 1, Q = C2.rows.filter(r => teklifGrup(r) === g), t = Q.reduce((s, r) => s + r.miktar * y(r.fiyat || 0), 0), el = Q.reduce((s, r) => s + (r.elle ? r.miktar * y(r.fiyat || 0) : 0), 0), mly = (t - el) / 1.25 + el;
        tekH.push([g, { f: `SUMIF(${K},A${R},${F})`, v: t, s: 'n' }, { f: `(B${R}-SUMIFS(${F},${K},A${R},${I},1))/1.25+SUMIFS(${F},${K},A${R},${I},1)`, v: mly, s: 'n' }, { f: `C${R}*$B$8/100`, v: mly * gg / 100, s: 'n' }, { f: `C${R}*$B$9/100`, v: mly * kr / 100, s: 'n' }, { f: `SUM(C${R}:E${R})`, v: mly * kt1, s: 'n' }]); });
      const e0 = tekH.length + 1; for (let i = 0; i < Math.max(6, EK.length + 3); i++) { const R = tekH.length + 1, q = EK[i] || { ad: '', tutar: 0 }; tekH.push([{ v: q.ad, s: 'i' }, '', { v: q.tutar || '', s: 'i' }, { f: `C${R}*$B$8/100`, v: q.tutar * gg / 100, s: 'nz' }, { f: `C${R}*$B$9/100`, v: q.tutar * kr / 100, s: 'nz' }, { f: `SUM(C${R}:E${R})`, v: q.tutar * kt1, s: 'nz' }]); } const e1 = tekH.length;
      const T = c => tekH.slice(g0 - 1, e1).reduce((s, r) => s + (r[c] && typeof r[c].v === 'number' ? r[c].v : 0), 0); tekH.push([{ v: 'Toplam', s: 'b' }].concat([1, 2, 3, 4, 5].map(c => ({ f: `SUM(${'ABCDEF'[c]}${g0}:${'ABCDEF'[c]}${e1})`, v: T(c), s: 'bt' }))));
      acikla(tekH, 6, ['Bu dosyayı müşteriye göndermeyin, içinde kârınız görünür. Müşteri dosyasını sitedeki "Müşteri için teklifi indir" düğmesiyle alın; oranları ve ek işleri orada yazın.', 'Yeşil hücreleri değiştirince bu dosyadaki Teklif sayfası kendiliğinden yenilenir.', 'Bakanlık fiyatlarının içinde %25 kâr ve genel gider vardır. Kârsız maliyet bu payı çıkarır, sonra sizin yazdığınız genel gider ve kâr oranını ekler. Kendi yazdığınız fiyatlar kârsız sayılır.', 'Genel gider ile kârın %10 ve %15 diye bölünmesi kabuldür; toplamı Bakanlığın %25 oranıdır.', 'Boş yeşil satırlara çizimde olmayan işleri yazın (ör. tesisat, elektrik, asansör); tutarı kârsız yazın.', 'KDV genel oranı %20’dir. İşinize uygulanan oranı mali müşavirinizden doğrulayın.']);
      const H = "'Teklif hesabı'!", met = (c, v) => ({ f: `IF(${H}${c}="","",${H}${c})`, v: v || '' }), top = T(5); tekS.push(['', { v: 'TEKLİF', s: 'b' }], []); [['Firma', 'B3', TV.T.firma], ['Müşteri', 'B4', TV.T.musteri], ['İşin adı', 'B5', TV.T.is], ['Tarih', 'B6', TV.T.tarih]].forEach(([ad, c, v]) => tekS.push(['', { v: ad, s: 'b' }, met(c, v)])); tekS.push([], hs(['No', 'Yapılacak iş', 'Tutar (TL, KDV hariç)'])); const t0 = tekS.length + 1;
      var_.forEach((g, i) => tekS.push([{ v: String(i + 1) }, { f: `${H}A${g0 + i}`, v: g }, { f: `${H}F${g0 + i}`, v: tekH[g0 + i - 1][5].v, s: 'n' }])); for (let R = e0; R <= e1; R++) { const q = EK[R - e0], n = var_.length + R - e0 + 1; tekS.push([{ f: `IF(${H}A${R}="","",${n})`, v: q ? n : '' }, met('A' + R, q ? q.ad : ''), { f: `${H}F${R}`, v: q ? q.tutar * kt1 : 0, s: 'nz' }]); } const t1 = tekS.length, rA = t1 + 1;
      tekS.push(['', { v: 'Ara toplam', s: 'b' }, { f: `SUM(C${t0}:C${t1})`, v: T(5), s: 'bt' }], ['', { f: `"KDV (%"&${H}B10&")"`, v: `KDV (%${kd})` }, { f: `C${rA}*${H}B10/100`, v: top * kd / 100, s: 'n' }], ['', { v: 'Genel toplam (KDV dahil)', s: 'b' }, { f: `C${rA}+C${rA + 1}`, v: top * (1 + kd / 100), s: 'bt' }], []);
      tekS.push(['', { v: 'Kapsam ve notlar', s: 'b' }], ['', { v: 'Miktarlar projeden ölçülmüştür; proje değişirse tutar yeniden hesaplanır.', s: 'w', span: 2 }], ['', { f: `"Bu teklif "&${H}B7&" gün geçerlidir."`, v: `Bu teklif ${TV.T.gun} gün geçerlidir.` }]); teklifHaric(tekS, TV.haric); teklifUyari(tekS);
      tekS.push([], [], ['', { v: 'Teklifi veren (kaşe, imza)', s: 'b' }, { v: 'Onaylayan (kaşe, imza)', s: 'b' }]);
    }
    // takribi bütçe: yüzdeler ve birimler yeşil hücre, hepsi formüllü
    const but = []; { const B = C2.rows.length || S.res ? butceCalc(C2) : null, BP = B && B.yontem !== 'alan' ? butceCalc(C2, true) : null;
      if (B && B.yontem !== 'alan') {
        const sat = [], ekle = r => { but.push(r); return but.length; }, malVar = C2.rows.length > 0, nM = C2.rows.length + 1;
        ekle([{ v: 'Gider', s: 'h' }, { v: 'Oran ya da birim', s: 'h' }, { v: 'Birim', s: 'h' }, { v: 'Miktar', s: 'h' }, { v: 'Poz fiyatıyla (TL)', s: 'h' }, { v: 'Beklenen piyasa (TL)', s: 'h' }]);
        const rA = ekle(['Toplam inşaat alanı', { v: Math.round(B.alan * 100) / 100, s: 'i' }, 'm²', '', '']), taban = Math.round(B.g.taban * 100) / 100, bet = Math.round(B.g.beton * 100) / 100; let ilk = 0, son = 0; const pay = [], ilkR = but.length + 1;
        for (const q of B.satir) { const R = but.length + 1;
          if (q.k === 'statik') { ekle([{ v: q.ad, s: 'w' }, { v: Math.round(B.g.tas.beton * 100) / 100, s: 'n' }, 'm³ beton', '', { v: Math.round(q.tutar * 100) / 100, s: 'n' }]); son = R; }
          else if (q.k === 'temel') { ekle([{ v: q.ad, s: 'w' }, { v: q.deger, s: 'i' }, q.birim, { v: taban, s: 'i' }, { f: `B${R}*D${R}*${Math.round(q.bf)}`, v: q.deger * taban * Math.round(q.bf), s: 'n' }]); son = R; }
          else if (q.k === 'cizim') { ekle([q.ad, '', '', '', { f: `'Yaklaşık maliyet'!F${nM + 4}`, v: q.tutar, s: 'n' }]); ilk = ilk || R; son = R; }
          else if (q.k === 'karkas' || q.k === 'm2') { ekle([{ v: q.ad, s: 'w' }, { v: q.deger, s: 'i' }, q.birim, { f: `B${rA}`, v: Math.round(B.alan * 100) / 100, s: 'n' }, { f: `B${R}*D${R}`, v: q.deger * Math.round(B.alan * 100) / 100, s: 'n' }]); ilk = ilk || R; son = R; }
          else if (q.k === 'cati') { ekle([{ v: q.ad, s: 'w' }, { v: q.deger, s: 'i' }, q.birim, { v: taban, s: 'i' }, { f: `B${R}*D${R}`, v: q.deger * taban, s: 'n' }]); son = R; }
          else if (q.k === 'demirKg') { const bt = q.beton || B.g.beton, bh = Math.round(bt * 100) / 100, tf = q.tutar / (q.deger / 1000) / bt; ekle([{ v: q.ad, s: 'w' }, { v: q.deger, s: 'i' }, q.birim, { v: bh, s: 'i' }, { f: `B${R}*D${R}/1000*${Math.round(tf)}`, v: q.deger * bh / 1000 * Math.round(tf), s: 'n' }]); son = R; }
          else if (q.k === 'asansor') sat.push(q); else if (q.taban > 0) { ekle([{ v: q.ad, s: 'w' }, { v: q.deger, s: 'i' }, '% (TL/m² üzerinden)', { v: q.taban, s: 'i' }, { f: `B$${rA}*D${R}*B${R}/100`, v: Math.round(B.alan * 100) / 100 * q.taban * q.deger / 100, s: 'n' }]); son = R; }
          else { pay.push([R, q]); ekle([{ v: q.ad, s: 'w' }, { v: q.deger, s: 'i' }, '%', '', '']); } }
        const v1 = but.slice(ilk - 1, son).reduce((t, r) => t + (r[4].v || 0), 0), top = pay.reduce((t, q) => t + q[1].deger, 0), T = v1 / (1 - Math.min(85, top) / 100);
        if (pay.length) { const p0 = pay[0][0], p1 = pay[pay.length - 1][0]; for (const [R, q] of pay) but[R - 1][4] = { f: `SUM(E$${ilk}:E$${son})/(1-MIN(85,SUM(B$${p0}:B$${p1}))/100)*B${R}/100`, v: T * q.deger / 100, s: 'n' }; }
        for (const q of sat) { const R = but.length + 1, bf = Math.round(q.tutar / q.deger); ekle([q.ad, { v: q.deger, s: 'i' }, 'adet', { v: bf, s: 'i' }, { f: `B${R}*D${R}`, v: q.deger * bf, s: 'n' }]); }
        // piyasa sütunu: ölçülen işler fiyat sayfasından, taşıyıcı ve çatı poz tutarının piyasa oranıyla, öbürleri poz sütunuyla aynı
        { const sira = B.satir.filter(q => q.k !== 'asansor').concat(sat); sira.forEach((q, i) => { const R = ilkR + i, e = but[R - 1][4], z = BP.satir.find(x => x.k === q.k), o = z && q.tutar > 0 ? z.tutar / q.tutar : 1; but[R - 1][5] = q.k === 'cizim' ? { f: `'Yaklaşık maliyet'!H${nM + 4}`, v: C2.genelP, s: 'n' } : Math.abs(o - 1) < 1e-6 ? { f: `E${R}`, v: e.v, s: 'n' } : { f: `E${R}*${Math.round(o * 1e8) / 1e8}`, v: e.v * Math.round(o * 1e8) / 1e8, s: 'n' }; }); }
        const rS = but.length, binaP = but.slice(ilk - 1, rS).reduce((t, r) => t + (r[5] && r[5].v || 0), 0), bina = but.slice(ilk - 1, rS).reduce((t, r) => t + (r[4].v || 0), 0), rB = ekle([{ v: 'Binanın yapımı (KDV hariç)', s: 'b' }, '', '', '', { f: `SUM(E${ilk}:E${rS})`, v: bina, s: 'bt' }, { f: `SUM(F${ilk}:F${rS})`, v: binaP, s: 'bt' }]);
        ekle([{ v: 'm² başına, yalnız yapım (KDV hariç)', s: 'b' }, '', 'TL/m²', '', { f: `IF(B${rA}=0,0,E${rB}/B${rA})`, v: B.alan ? bina / (Math.round(B.alan * 100) / 100) : 0, s: 'n' }, { f: `IF(B${rA}=0,0,F${rB}/B${rA})`, v: B.alan ? binaP / (Math.round(B.alan * 100) / 100) : 0, s: 'n' }]);
        [['Bunun malzemesi, yaklaşık', B.malzeme], ['Bunun işçiliği, yaklaşık', B.iscilik], ['Bunun yüklenici kârı ve genel gideri', B.yuklenici]].forEach(([ad, v]) => { const R = but.length + 1, o = Math.round(1000 * v / B.bina) / 10; ekle([ad, { v: o, s: 'i' }, '%', '', { f: `E${rB}*B${R}/100`, v: bina * o / 100, s: 'n' }, '']); });
        const e0 = but.length + 1; for (const q of B.ek) { const R = but.length + 1; ekle([{ v: q.ad, s: 'w' }, { v: q.deger, s: 'i' }, '%', '', { f: `E$${rB}*B${R}/100`, v: bina * q.deger / 100, s: 'n' }, { f: `F$${rB}*B${R}/100`, v: binaP * q.deger / 100, s: 'n' }]); } const e1 = but.length, ekO = B.ek.reduce((t, q) => t + q.deger / 100, 0), ekT = bina * ekO, ekP = binaP * ekO;
        const rV = ekle(['KDV', { v: B.kdvOran, s: 'i' }, '%', '', { f: `(E${rB}+SUM(E${e0}:E${e1}))*B${e1 + 1}/100`, v: (bina + ekT) * B.kdvOran / 100, s: 'n' }, { f: `(F${rB}+SUM(F${e0}:F${e1}))*B${e1 + 1}/100`, v: (binaP + ekP) * B.kdvOran / 100, s: 'n' }]), genP = (binaP + ekP) * (1 + B.kdvOran / 100), gen = (bina + ekT) * (1 + B.kdvOran / 100), rT = ekle([{ v: 'Takribi toplam (arsa hariç, KDV dahil)', s: 'b' }, '', '', '', { f: `E${rB}+SUM(E${e0}:E${rV})`, v: gen, s: 'bt' }, { f: `F${rB}+SUM(F${e0}:F${rV})`, v: genP, s: 'bt' }]);
        ekle(['m² başına, bütün giderlerle (KDV dahil)', '', 'TL/m²', '', { f: `IF(B${rA}=0,0,E${rT}/B${rA})`, v: B.alan ? gen / (Math.round(B.alan * 100) / 100) : 0, s: 'n' }, { f: `IF(B${rA}=0,0,F${rT}/B${rA})`, v: B.alan ? genP / (Math.round(B.alan * 100) / 100) : 0, s: 'n' }]);
        acikla(but, 6, [
          `"Poz fiyatıyla" sütunu Bakanlığın birim fiyatlarıyla, "Beklenen piyasa" sütunu bu fiyatların işin türüne göre katsayıyla çarpılmasıyla hesaplanır. Kazı, tesisat, elektrik, küçük işler ve asansör iki sütunda aynıdır.`,
          `Bu sayfa inşaata başlamadan önce fikir vermek içindir; teklif ya da resmî yaklaşık maliyet yerine geçmez. Arsa bedeli yoktur. Gerçek tutar bu değerin %15 altında ya da üstünde çıkabilir.`,
          `Ölçülen işlerin tutarı Yaklaşık maliyet sayfasından gelir. Taşıyıcı sistem, çizimde statik proje yoksa m² başına 0,39 m³ beton, 37 kg demir ve 2,2 m² kalıp kabulüyle hesaplanır. Piyasa fiyatları TÜİK bina inşaatı maliyet endeksine bağlıdır (son yıllık artış %${fmt(FT().piyasaNot.yillik)}) ve her ay kendiliğinden artar; bugün Aralık 2026 fiyatının ${fmt(FT().piyasaNot.kat)} katıdır.`,
          `Kazı, tesisat, elektrik ve küçük işler = inşaat alanı × Bakanlığın m² maliyeti × pay; paylar imalat yüzdeleri cetvelindendir. Ölçülen işler pahalı çıkınca bunlar büyümez. Asansör fiyatı Bakanlığın Ocak 2026 listesindeki 630 kg'lık asansörden alındı (35.710.11xx). %25 yüklenici kârı bu fiyatın içindedir; teklif aldıysanız kendi fiyatınızı yazın.`,
          `Yapı denetim oranı 4708 sayılı Yapı Denetimi Hakkında Kanunun 5. maddesindendir; 200 m²'yi geçmeyen iki katlı müstakil yapılarda yoktur (madde 1). KDV genel oran %20'dir.`,
          `Proje, ruhsat, bağlantı ve beklenmeyen gider payları yaygın kabullerdir; yeşil hücreleri teklif aldıkça değiştirin, toplam kendiliğinden yenilenir.`,
          `Karşılaştırma: Bakanlığın 2026 yapı yaklaşık birim maliyeti ${B.sinif} sınıfı için ${tl(B.m2Resmi)} TL/m² (Resmî Gazete 3.2.2026, 33157), Aralık fiyatlarıyla yaklaşık ${tl(B.m2Guncel)} TL/m²; KDV ve ek giderler hariçtir.`
        ]);
      } }
    const duvar = [];
    { const W = res.walls;
      if (W && W.totals.length) {
        // kiriş payı varsa ayrı sütun ve altta kiriş kiriş döküm: üstteki pay, dökümün formülünden gelir
        const KP = W.kirM2 > 0.005, hs = L => L.map(v => v === '' ? '' : { v, s: 'h' }), cN = KP ? 'I' : 'H', cD = KP ? 'J' : 'I';
        duvar.push(hs(['Kat', 'Kalınlık (cm)', 'Uzunluk (m)', 'Yükseklik (m)', 'Brüt (m²)', 'Boşluk üstü/parapet (+m²)', 'Boşluk düşümü (−m²)'].concat(KP ? ['Kiriş payı (−m²)'] : [], ['Net (m²)', 'Durum', 'Katman'])));
        const r0 = duvar.length + 1, SAT = W.plans.filter(P => !P.out).flatMap(P => P.rows.map(r => ({ P, r }))), TT = W.totals.filter(t => !t.doubt), dok = []; let dR = r0 + SAT.length + 3 + TT.length + 2;
        if (KP) for (const q of SAT) { if (!q.r.kiris.length) continue; q.d0 = dR; for (const k of q.r.kiris) { dok.push([q.P.name, { v: q.r.t * 100, s: 'n' }, { v: k.len, s: 'n' }, { v: k.h, s: 'n' }, { v: W.tSlab, s: 'n' }, { f: `C${dR}*MAX(0,D${dR}-E${dR})`, v: k.m2, s: 'n' }, '', '', '', '', k.ad.join(', ')]); dR++; } q.d1 = dR - 1; }
        for (const { P, r, d0, d1 } of SAT) {
          const i = duvar.length + 1;
          duvar.push([P.name, { v: r.t * 100, s: 'n' }, { v: r.len, s: 'n' }, { v: P.h, s: 'n' }, { f: `C${i}*D${i}`, v: r.gross, s: 'n' }, { v: r.add, s: 'n' }, { v: r.sub, s: 'n' }].concat(KP ? [d0 ? { f: `SUM(F${d0}:F${d1})`, v: r.kirM2, s: 'n' } : { v: 0, s: 'n' }] : [], [{ f: `MAX(0,E${i}+F${i}-G${i}${KP ? '-H' + i : ''})`, v: r.net, s: 'n' }, r.doubt ? 'duvar değil' : '', r.elle ? 'elle eklenen duvar' : r.layers.join(', ')]));
        }
        const rN = duvar.length;
        duvar.filterEnd = rN;
        duvar.push([{ v: 'Duvar toplamı', s: 'b' }, '', { f: `SUMIF(${cD}${r0}:${cD}${rN},"",C${r0}:C${rN})`, v: TT.reduce((a, t) => a + t.len, 0), s: 'bt' }, '', '', '', ''].concat(KP ? [{ f: `SUMIF(${cD}${r0}:${cD}${rN},"",H${r0}:H${rN})`, v: W.kirM2, s: 'bt' }] : [], [{ f: `SUMIF(${cD}${r0}:${cD}${rN},"",${cN}${r0}:${cN}${rN})`, v: W.net, s: 'bt' }]));
        duvar.push([]);
        duvar.push(hs(['Kalınlığa göre', 'Kalınlık (cm)', 'Uzunluk (m)', '', 'Brüt (m²)', '', ''].concat(KP ? ['Kiriş payı (−m²)'] : [], ['Net (m²)'])));
        TT.forEach(t => duvar.push(['Duvar örgüsü' + (t.mat ? ' · ' + t.mat : ''), { v: t.t * 100, s: 'n' }, { v: t.len, s: 'n' }, '', { v: t.gross, s: 'n' }, '', ''].concat(KP ? [{ v: t.kirM2, s: 'n' }] : [], [{ v: t.net, s: 'n' }])));
        if (dok.length) { duvar.push([]); duvar.push(hs(['Kiriş altındaki duvarlar', 'Kalınlık (cm)', 'Uzunluk (m)', 'Kiriş yüksekliği (m)', 'Döşeme (m)', 'Kiriş payı (m²)', '', '', '', '', 'Kirişler'])); dok.forEach(q => duvar.push(q)); }
        { const BP = boslukParca(W); if (BP.top > 0.005) { duvar.push([]); duvar.push(hs(['Kapı ve pencere çevresinde örülen duvar', 'Kapı üstü (adet)', 'Kapı üstü (m²)', 'Pencere üstü (adet)', 'Pencere üstü (m²)', 'Pencere altı (adet)', 'Pencere altı (m²)', 'Üst ve alt birlikte (adet)', 'Üst ve alt birlikte (m²)', 'Toplam (m²)']));
          const b0 = duvar.length + 1, K = ['kapiUst', 'penUst', 'penAlt', 'penBir']; BP.L.forEach(q => { const i = duvar.length + 1; duvar.push([q.ad].concat(K.flatMap(k => [q.p[k][0], { v: q.p[k][1], s: 'n' }]), [{ f: `C${i}+E${i}+G${i}+I${i}`, v: K.reduce((t, k) => t + q.p[k][1], 0), s: 'n' }])); });
          const b1 = duvar.length, tp = (h, v, s) => ({ f: `SUM(${h}${b0}:${h}${b1})`, v, s }); duvar.push([{ v: 'Toplam', s: 'b' }].concat(K.flatMap((k, i) => [tp('BDFH'[i], BP.T[k][0], 'b'), tp('CEGI'[i], BP.T[k][1], 'bt')]), [tp('J', BP.top, 'bt')])); } }
        acikla(duvar, KP ? 11 : 10, [
          `Duvarlar duvar katmanındaki (kolon, perde ve beton katmanları hariç) paralel çizgi çiftlerinden bulundu: iki çizgi arasındaki mesafe duvar kalınlığı, birbirine bakan kısımlarının boyu duvar uzunluğudur. Köşelerde uzunluk duvar eksenine göre tamamlandı, böylece köşe iki kez sayılmaz ya da eksik kalmaz.`,
          `Yükseklik = kat yüksekliği − döşeme kalınlığı (${fmt(W.tSlab)} m). Yükseklik sütunu değiştirilebilir, brüt ve net formüllüdür.`,
          kirisNotu(W),
          KP ? `Kiriş payı = kirişin altında kalan duvar uzunluğu × (kiriş yüksekliği − döşeme kalınlığı). Dökümü alttaki "Kiriş altındaki duvarlar" tablosundadır; oradaki kiriş yüksekliğini ya da uzunluğu değiştirirseniz pay ve net alan yenilenir. Sıva ve boya değişmez, çünkü kirişin yan yüzü de sıvanır.` : '',
          `Brüt = uzunluk × yükseklik. Kapı ya da pencere yerinde duvar çizgisi kesikse uzunluk boşluğu içermez; bu durumda boşluğun üstündeki duvar (pencerede altındaki parapet de) "Boşluk üstü/parapet (+m²)" sütununda eklendi. Duvar çizgisi boşluğun içinden geçiyorsa boşluk alanı "Boşluk düşümü (−m²)" sütununda düşüldü. Net = brüt + eklenen − düşülen${KP ? ' − kiriş payı' : ''}.`,
          boslukParca(W).top > 0.005 ? `"Kapı ve pencere çevresinde örülen duvar" tablosu net alanın içindeki parçaları gösterir, ayrıca eklenmez. Üst parça boşluğun üstünden kirişin altına, kiriş yoksa döşemenin altına kadardır; pencere altı döşemeden denizliğe kadardır. Çizimde parapet yüksekliği yazmıyorsa pencerenin üstü ve altı birlikte verilir.` : '',
          bagsizNotu(W),
          `Durum sütununda "duvar değil" yazan satırlar kalınlığı 8 ila 40 cm dışında ya da çok kısa (3 m'den ve toplamın %3'ünden az) çizgi çiftleridir; çoğunlukla kolon, kapı kasası, parapet ya da baca. Bunlar toplam formülüne girmez (formül yalnız Durum sütunu boş satırları toplar).`,
          `Malzeme (gazbeton, tuğla, bims gibi) katman adından tahmin edilir; katman adında malzeme yoksa boş kalır. Aynı kalınlıkta iki malzeme varsa "Kalınlığa göre" tablosunda ayrı satırda durur.`,
          W.outLen > 0.05 ? `Kat planı kutularının dışında kalan ${fmt(W.outLen)} m duvar çizgisi (kesit, görünüş, detay, lejant) hesaba katılmadı.` : '',
          elleDuvar().length ? `"elle eklenen duvar" yazan satırları araçta plan üstünde siz çizdiniz: duvarın iki ucuna ve karşı yüzüne tıklanarak. Çizimden zaten sayılmış boy ikinci kez eklenmedi. Oda sıvası ve boyası bu duvarla değişmez, yalnız örgü değişir.` + (elleDuvar().some(m => m.yuz) ? ' 3 boyutluda eklenen duvarın iki yüzü ise bulunduğu odanın sıvasına, boyasına ve süpürgeliğine de girer.' : '') : ''
        ]);
      } }
    const cephe = [];
    { const F = res.facade;
      if (F && F.plans.length) {
        cephe.push([{ v: 'Kat', s: 'h' }, { v: 'Dış çevre (mtül)', s: 'h' }, { v: 'Kat yüksekliği (m)', s: 'h' }, { v: 'Pencere adedi', s: 'h' }, { v: 'Brüt (m²)', s: 'h' }, { v: 'Pencere (−m²)', s: 'h' }, { v: 'Dış kapı (−m²)', s: 'h' }, { v: 'Balkon açıklığı (−m²)', s: 'h' }, { v: 'Net (m²)', s: 'h' }, { v: 'Durum', s: 'h' }, { v: 'Not', s: 'h' }]);
        const r0 = cephe.length + 1;
        F.plans.forEach(P => { const i = cephe.length + 1;
          cephe.push([P.name, { v: P.perim, s: 'n' }, { v: P.H, s: 'n' }, P.nWin, { f: `B${i}*C${i}`, v: P.gross, s: 'n' }, { v: P.winA, s: 'n' }, { v: P.doorA, s: 'n' }, { v: P.openA || 0, s: 'n' }, { f: `MAX(0,E${i}-F${i}-G${i}-H${i})`, v: P.net, s: 'n' }, P.doubt ? 'toprak altı' : '', P.doubt ? (P.why || '') : (P.Hsrc || '')]); });
        const rN = cephe.length; cephe.filterEnd = rN;
        cephe.push([{ v: 'Cephe toplamı', s: 'b' }, { f: `SUMIF(J${r0}:J${rN},"",B${r0}:B${rN})`, v: F.perim, s: 'bt' }, '', '', '', '', '', '', { f: `SUMIF(J${r0}:J${rN},"",I${r0}:I${rN})`, v: F.net, s: 'bt' }]);
        acikla(cephe, 11, [
          `Bu sayfa yaklaşık değerdir. Dış çevre oda sınırlarından bulundu: bir kattaki bütün odalar ve aralarındaki duvarlar birleştirildi, dış duvar 25 cm kalınlıkta kabul edildi ve dış çizgi 5 cm hassasiyetle çıkarıldı. Girinti ve çıkıntıların çok olduğu cephede küçük farklar olabilir.`,
          `Brüt = dış çevre × kat yüksekliği; kat yüksekliği döşemeden döşemeye alınır, çünkü cephe kaplaması döşeme alınlarını da örter. Net = brüt − pencereler − dış kapılar − balkon açıklıkları. Dış duvara yakın pencereler ve yalnız tek odaya açılan (dışarıya açılan) kapılar düşüldü; parantezdeki sayı adettir.`,
          `Durum sütununda "toprak altı" yazan kat, döşeme kotu zeminin altında olan kattır. Bu katın dış duvarı cephe değildir, toplama girmez; bodrum perdesi su yalıtımı ve drenaj metrajında kullanılır.`,
          `Balkon açıklığı: balkonun önündeki duvarsız kenar (korkuluk) × kat yüksekliğidir ve cepheden düşülür. Balkonun içindeki duvarlar Oda oda sayfasında o balkonun "Dış sıva (balkonun bina duvarı)" satırındadır; burada sayılmaz, cephe sıvası ve boyası hesaplanırken eklenir. Balkonda örme parapet varsa dış yüzünü elle ekleyin.`,
          `Parapet, saçak, balkon alnı ve korkuluğu, çatı katı duvarları ve pencere yanakları dahil değildir. Mantolamada pencere yanakları ve köşe profilleri ayrıca eklenir. Kesin metraj için görünüş çiziminden kontrol edin.`
        ]);
      } }
    const cati = [];
    { const L = res.cati ? res.cati.planlar : []; if (L.length) {
        cati.push([{ v: 'Çatı', s: 'h' }, { v: 'Kalem', s: 'h' }, { v: 'm²', s: 'h' }, { v: 'mtül', s: 'h' }, { v: 'Durum', s: 'h' }, { v: 'Not', s: 'h' }]); const eg = [];
        L.forEach(c => { const i0 = cati.length + 1, pi = i0 + c.rows.findIndex(r => /^Çatı plan alanı/.test(r.kalem)); c.rows.forEach(r => { const egi = /^Eğimli çatı yüzeyi/.test(r.kalem) && pi >= i0 && new Set(c.egimler || [c.egim]).size < 2; cati.push([c.ad, r.kalem, r.birim === 'm²' ? (egi ? { f: `C${pi}*SQRT(1+${(+c.egim.toFixed(4))}^2)`, v: r.v, s: 'n' } : { v: r.v, s: 'n' }) : '', r.birim === 'mtül' ? { v: r.v, s: 'n' } : '', c.doubt ? 'kontrol edin' : '', r.not]); }); eg.push(...c.not.map(n => `${c.ad}: ${n}`)); });
        cati.filterEnd = cati.length;
        acikla(cati, 6, eg.concat([
          `Çatı planı oda planı gibi okunmaz: üçgen yüzeyler oda, baca kutuları şaft, saçakla parapet arasındaki şerit balkon sayılmaz. Önce saçak çizgisi bulunur, sonra her saçak kenarından eğimle yükselen yüzeyler kurulur; yüzeylerin birleştiği çizgiler mahya, eğik mahya ve deredir.`,
          `Eğimli alan = plan alanı × √(1 + eğim²). Eğik mahya ve dere boyları planda ölçülen boy değil, eğim boyunca gerçek uzunluktur. Bacalar alandan düşülmez, bacaların çevresi baca dibi kaleminde ayrıca yazılır. Örtünün bindirme ve fire payı dahil değildir.`,
          `Durum sütununda "kontrol edin" yazan çatı genel toplama girmez: ya projede çatı planı yoktur ve en üst katın dış hattından tahmin edilmiştir ya da çizilmiş mahya ve dereler hesaplananla yeterince tutmamıştır.`
        ])); } }
    const kapanis = [];
    { const K = kapanisKat();
      if (K && K.plans.length) {
        kapanis.push(['Kat', 'Dıştan dışa (m²)', 'Duvar (m²)', 'Kapı eşiği (m²)', 'Pencere boşluğu (m²)', 'Şaft (m²)', 'Kolon (m²)', 'Kalan (m²)', 'Odalar toplamı (m²)', 'Fark (m²)', 'Fark (%)'].map(v => ({ v, s: 'h' })));
        const c = (P, k) => P.cat[k] || 0;
        K.plans.forEach(P => { const i = kapanis.length + 1;
          kapanis.push([P.name, { v: P.gross, s: 'n' }, { v: c(P, 'duvar'), s: 'n' }, { v: c(P, 'kapı eşiği'), s: 'n' }, { v: c(P, 'pencere boşluğu'), s: 'n' }, { v: c(P, 'şaft / hava boşluğu'), s: 'n' }, { v: c(P, 'kolon'), s: 'n' }, { f: `B${i}-C${i}-D${i}-E${i}-F${i}-G${i}`, v: P.gross - P.nonRoom, s: 'n' }, { v: P.rooms, s: 'n' }, { f: `H${i}-I${i}`, v: P.diff, s: 'n' }, { f: `IF(B${i}=0,0,ABS(J${i})/B${i}*100)`, v: P.pct, s: 'n' }]); });
        acikla(kapanis, 11, [
          `Bu sayfa oda alanlarının doğru bulunup bulunmadığının kontrolüdür. Mantık şudur: binanın dıştan dışa alanından duvar, kapı eşiği, pencere boşluğu, şaft ve kolon alanları düşülünce kalan alan, odaların toplam alanına eşit olmalıdır.`,
          `Dıştan dışa alan, duvar çizgilerinin oluşturduğu bütün yüzeylerin toplamıdır; dış duvar çizgisinin dışına taşan balkon, teras gibi odalar da eklenir. Duvar alanı duvar çizgileri arasındaki yüzeylerdir. Kapı eşiği ve pencere boşluğu duvarın kesildiği yerlerdeki küçük yüzeylerdir. Şaft ve hava boşluğu oda olmayan kapalı yüzeylerdir.`,
          `Kalan = dıştan dışa − duvar − kapı eşiği − pencere boşluğu − şaft − kolon. Fark = kalan − odalar toplamı. Fark (%) = |fark| / dıştan dışa × 100. Fark %0,1'in altındaysa oda sınırları tutarlıdır.`,
          `Fark pozitifse hiçbir odaya girmeyen bir alan vardır (adsız mahal, açık kalmış oda sınırı). Fark negatifse iki oda üst üste biniyordur ya da bir oda dış duvarın dışına taşmıştır. Aşağıdaki notlar farkın nerede olduğunu gösterir.`
        ]);
        kapanisNotlar(K).forEach(n => kapanis.push([{ v: n, s: 'w', span: 11 }]));
      } }
    const dograma = [];
    { const D = res.dograma;
      if (D) {
        dograma.push([{ v: 'Tür', s: 'h' }, { v: 'Kod', s: 'h' }, { v: 'Genişlik (m)', s: 'h' }, { v: 'Yükseklik (m)', s: 'h' }, { v: 'Adet', s: 'h' }, { v: 'Toplam alan (m²)', s: 'h' }, { v: 'Toplam genişlik (mtül)', s: 'h' }, { v: 'Yükseklik kaynağı', s: 'h' }, { v: 'Katlara göre', s: 'h' }]);
        const r0 = dograma.length + 1;
        ['pencere', 'kapi'].forEach(k => D[k].forEach(e => { const i = dograma.length + 1;
          dograma.push([dogTur(k), e.yerel || e.code || 'etiketsiz', { v: e.w, s: 'n' }, { v: e.h, s: 'n' }, e.adet, { f: `C${i}*D${i}*E${i}`, v: e.alan, s: 'n' }, { f: `C${i}*E${i}`, v: e.boy, s: 'n' }, e.hDef ? 'varsayılan' : e.hGor ? 'cephe görünüşü' : 'etiket', dogKat(e)]); }));
        const rN = dograma.length; dograma.filterEnd = rN;
        dograma.push([]);
        ['pencere', 'kapi'].forEach(k => { if (!D[k].length) return; const t = dogSum(D[k]);
          dograma.push([{ v: dogTur(k) + ' toplamı', s: 'b' }, '', '', '', { f: `SUMIF(A${r0}:A${rN},"${dogTur(k)}",E${r0}:E${rN})`, v: t.adet, s: 'bt' }, { f: `SUMIF(A${r0}:A${rN},"${dogTur(k)}",F${r0}:F${rN})`, v: t.alan, s: 'bt' }, { f: `SUMIF(A${r0}:A${rN},"${dogTur(k)}",G${r0}:G${rN})`, v: t.boy, s: 'bt' }, '', k === 'kapi' ? 'mtül = eşik uzunluğu' : 'mtül = denizlik uzunluğu (taşma payı hariç)']); });
        acikla(dograma, 9, [
          `Kapı ve pencereler kodlarına (K1, P3 gibi) ve ölçülerine göre gruplandı. Ölçüler çizimdeki etiketlerden okundu; etiket genişlik/yükseklik olarak santimetre cinsindendir (ör. 90/210 = 0,90 m genişlik, 2,10 m yükseklik).`,
          `Etiketi olmayan kapının genişliği çizimden ölçüldü, yüksekliği varsayılan ${fmt(D.doorH)} m alındı. Etiketsiz pencerede yükseklik ${fmt(D.winH)} m alındı. "Yükseklik kaynağı" sütununda "varsayılan" yazan satırların yüksekliğini çizimden kontrol edin; sütun değiştirilebilir, alan formülü kendiliğinden güncellenir.`,
          `Toplam alan = genişlik × yükseklik × adet (m²); doğrama, cam ve kepenk gibi alanla ölçülen imalatlarda kullanılır. Toplam genişlik = genişlik × adet (mtül); kapıda eşik, pencerede denizlik uzunluğudur. Denizliğe yanlara taşma payı eklenmemiştir.`,
          `İki odaya açılan kapı bir kez sayıldı. Katlara göre sütunu her ölçüdeki doğramanın hangi katta kaç adet olduğunu gösterir. Kasa, pervaz, kapı kolu ve menteşe gibi aksesuarlar adetten hesaplanabilir.`
        ]);
      } }
    const mahal = [];
    { const M = res.mahal;
      if (M) {
        const inc = res.rooms.filter(r => !r.off);
        mahal.push([{ v: 'Kat', s: 'h' }, { v: 'Oda', s: 'h' }, { v: 'Döşeme tipi', s: 'h' }, { v: 'Zemin (m²)', s: 'h' }, { v: 'Duvar tipi', s: 'h' }, { v: 'Duvar net (m²)', s: 'h' }, { v: 'Tavan tipi', s: 'h' }, { v: 'Tavan (m²)', s: 'h' }, { v: M.supurgelikKaynak === 'doseme' ? 'Süpürgelik tipi (döşemeye göre)' : 'Süpürgelik tipi', s: 'h' }, { v: 'Süpürgelik (mtül)', s: 'h' }]);
        const r0 = mahal.length + 1;
        inc.forEach(r => { const f = r.fin || {}; const sr = r.rows.find(x => x.kalem === 'Süpürgelik');
          mahal.push([r.planName || '', r.name, r.bosluk ? '' : f.doseme || '', { v: r.zeminN !== undefined ? r.zeminN : r.area, s: 'n' }, r.bosluk ? '' : f.duvar || '', { v: r.wallN || 0, s: 'n' }, r.bosluk ? '' : f.tavan || '', { v: r.tavanN !== undefined && !r.bosluk ? r.tavanN : r.area, s: 'n' }, r.bosluk ? '' : f.supurgelik || (M.supurgelikKaynak === 'doseme' && sr && sr.mtul > 0 ? f.doseme || '' : ''), { v: sr ? sr.mtul || 0 : 0, s: 'n' }]); });
        const rN = mahal.length; mahal.filterEnd = rN;
        mahal.push([]);
        mahal.push([{ v: 'Tür', s: 'h' }, { v: 'Tip', s: 'h' }, { v: 'Açıklama', s: 'h' }, { v: 'Oda sayısı', s: 'h' }, { v: 'Miktar', s: 'h' }, { v: 'Birim', s: 'h' }]);
        const kol = { doseme: ['C', 'D'], duvar: ['E', 'F'], tavan: ['G', 'H'], supurgelik: ['I', 'J'] };
        MAHAL_TUR.forEach(([k, tur, birim]) => M[k].forEach(e => { const i = mahal.length + 1, [tc, vc] = kol[k];
          mahal.push([tur, e.tip, finAdi(k, e.tip), { f: `COUNTIF(${tc}${r0}:${tc}${rN},B${i})`, v: e.adet }, { f: `SUMIF(${tc}${r0}:${tc}${rN},B${i},${vc}${r0}:${vc}${rN})`, v: birim === 'mtül' ? e.mtul : e.m2, s: 'bt' }, birim]); }));
        acikla(mahal, 10, [
          `Kaplama tipleri odaların içindeki "Döş / Duv / Tav / Süp" yazılarından okundu (ör. Döş: D2 seramik, Duv: B1 boya). Üstteki tablo oda oda, alttaki tablo tip tip toplamdır.`,
          `Döşeme ve tavan miktarı oda alanıdır. Duvar miktarı net duvar alanıdır (kapı ve pencere düşülmüş, boşluk yanakları eklenmiş; Oda oda sayfasındaki "Duvar sıvası (net)" ile aynı). Süpürgelik miktarı oda çevresi − kapı genişlikleridir (mtül)` + (M.supurgelikKaynak === 'doseme' ? `; çizimde süpürgelik tipi yazmadığı için süpürgelik döşeme tipine göre gruplandı.` : `.`),
          `Alttaki tip toplamları formüllüdür (COUNTIF ve SUMIF): üstteki tabloda bir odanın tipini değiştirirseniz toplamlar kendiliğinden güncellenir. Açıklama sütunu araçta tip için yazdığınız addır; çizimde tipin karşılığı (lejant) yoksa elle doldurun.`,
          `Tipi boş kalan odalar (çizimde mahal yazısı olmayanlar) bu sayfanın toplamına girmez, ama Oda oda ve Genel toplam sayfalarında vardır.`
        ]);
      } }
    // ek metraj: kazı, iskele, şap, doğrama yan işleri
    const ekSay = []; { const E = ekHesap(); if (E) {
      ekSay.push([{ v: 'Kalem', s: 'h' }, { v: 'Miktar', s: 'h' }, { v: 'Birim', s: 'h' }, { v: 'Poz', s: 'h' }, { v: 'Durum', s: 'h' }, { v: 'Nasıl bulundu', s: 'h' }]); let son = '';
      E.satirlar.forEach(s => { if (s.grup !== son) ekSay.push([{ v: son = s.grup, s: 'b' }]); ekSay.push([s.kalem, { v: s.miktar, s: 'n' }, s.birim, s.poz || '', s.tahmin ? 'tahmin' : '', { v: s.formul + (s.not ? '. ' + s.not[0].toLocaleUpperCase('tr') + s.not.slice(1) : ''), s: 'w' }]); });
      acikla(ekSay, 6, ['Bu işler çizimde ayrı çizilmez; oda, cephe, kapı ve pencere ölçülerinden hesaplanır. Ölçü kuralı Çevre, Şehircilik ve İklim Değişikliği Bakanlığı 2026 birim fiyat tariflerindeki ölçü maddeleridir.', 'Durum sütununda "tahmin" yazan satırda çizimde bulunmayan bir ölçü (ör. temel kalınlığı, doğal zemin kotu) kabul edildi; kabuller araçta "Ek metraj" bölümünden değiştirilir.', 'Bu satırlar Genel toplam ve Yaklaşık maliyet sayfalarına katılmaz.']);
    } }
    // çizimin paftasındaki hazır cetveller
    const hazirSay = []; { const H = S.extras && S.extras.cetvel; if (H) { hazirSay.push(['Cetvel', 'Tip', 'Kat', 'Poz', 'Malzeme', 'Adet', 'Boy', 'Alan' + (H.alanB ? ` (${H.alanB})` : ''), 'Hacim' + (H.hacimB ? ` (${H.hacimB})` : ''), 'Durum'].map(v => ({ v, s: 'h' })));
      H.liste.forEach((c, i) => { const ad = c.baslik || 'Cetvel ' + (i + 1), r0 = hazirSay.length + 1, n = v => typeof v === 'number' ? { v, s: 'n' } : ''; c.satir.forEach(q => hazirSay.push([ad, q.tip, q.kat, q.poz === '<varies>' ? 'değişken' : q.poz, q.malzeme, q.adet, q.degisken ? 'değişken' : n(q.boy), n(q.alan), n(q.hacim), ''])); const r1 = hazirSay.length, T = (s, k) => c.hesap[k] ? { f: `SUM(${s}${r0}:${s}${r1})`, v: c.hesap[k], s: 'bt' } : '';
        hazirSay.push([{ v: ad, s: 'b' }, { v: 'Toplam', s: 'b' }, '', '', '', T('F', 'adet'), '', T('H', 'alan'), T('I', 'hacim'), hazirDurum(c)]); });
      acikla(hazirSay, 10, ['Bu cetveller çizimin paftasında hazır duruyordu (ör. Revit çizelgesi); araç yalnız okudu. Oda toplamlarına, kalıp ve beton metrajına, maliyete katılmaz.']); } }
    const kesS2 = []; { const K = kesifHesap(); if (K) { const hh = a => a.map(v => ({ v, s: 'h' })); kesS2.push(hh(['Kalem', 'Keşif', 'Araç', 'Fark', 'Fark (%)', 'Birim', 'Durum']));
      K.grup.forEach(g => { const i = kesS2.length + 1, j = i + g.satir.length, kat = q => g.birim === 'ton' && q.birim === 'kg' ? q.miktar / 1000 : g.birim === 'kg' && q.birim === 'ton' ? q.miktar * 1000 : q.miktar, v = g.arac !== undefined;
        kesS2.push([{ v: g.hedef.ad, s: 'b' }, { f: `SUM(B${i + 1}:B${j})`, v: g.kesif, s: 'bt' }, v ? { v: g.arac, s: 'n' } : '', v ? { f: `B${i}-C${i}`, v: g.fark, s: 'n' } : '', v && g.arac ? { f: `D${i}/C${i}*100`, v: g.yuzde, s: 'n' } : '', g.birim, v && Math.abs(g.yuzde) <= 5 ? 'yakın' : { v: kesifDurum(g), s: 'dt' }]); g.satir.forEach(q => kesS2.push(['   ' + q.kalem, { v: kat(q), s: 'n' }, '', '', '', '', ''])); });
      if (K.bos.length) { kesS2.push([], [{ v: 'Araçta karşılığı bulunamayan keşif satırları', s: 'b' }]); K.bos.forEach(q => kesS2.push([q.kalem, { v: q.miktar, s: 'n' }, '', '', '', q.birim || q.birimYazi, ''])); }
      if (K.yok.length) { kesS2.push([], [{ v: 'Araçta olup keşifte görünmeyen kalemler', s: 'b' }]); K.yok.forEach(h => { const b = Object.keys(h.olc)[0]; kesS2.push([h.ad, '', { v: h.olc[b], s: 'n' }, '', '', b, h.not || '']); }); }
      acikla(kesS2, 7, ['Fark = keşif − araç. Yüzde, aracın sayısına göredir. Fark, keşifte ya da araçta hata olduğunu göstermez; ikisine de bakın.']); } }
    const yasS = []; { const Y = yasalHesap(); if (Y) { yasS.push(['Şart', 'Sonuç', 'Miktar', 'Birim', 'Çizimde yazan', 'Açıklama', 'Dayanak'].map(v => ({ v, s: 'h' }))); let g = '';
      Y.L.forEach(q => { if (q.grup !== g) yasS.push([{ v: g = q.grup, s: 'b' }]); yasS.push([{ v: q.ad, s: 'w' }, { v: YASAL_DURUM[q.durum], s: /^(var|yok|uygun)$/.test(q.durum) ? 'w' : 'dw' }, q.olcu ? { v: q.olcu.v, s: 'n' } : '', q.olcu ? q.olcu.birim : '', { v: q.kanit, s: 'w' }, { v: yasalNot(q).join(' '), s: 'w' }, { v: q.dayanak.map(d => `${d.ad}, ${d.madde}`).join('; '), s: 'w' }]); });
      yasS.push([], [{ v: 'Ruhsat projesinde bulunması gereken paftalar', s: 'b' }]); Y.pafta.forEach(q => yasS.push([{ v: q.ad, s: 'w' }, { v: { var: 'Çizimde görüldü', yok: 'Bu binada gerekmiyor', kontrol: 'Bu dosyada yok' }[q.durum], s: q.durum === 'kontrol' ? 'dw' : 'w' }, '', '', { v: q.kanit, s: 'w' }]));
      acikla(yasS, 7, ['Sonuç, aracın saydığı kat ve bağımsız bölüme göre verilir; sayı yanlışsa araçta düzeltip Excel’i yeniden indirin.', 'Bu çizimde yazmayan iş eksik demek değildir; açıklamada yazan projede olabilir.', 'Bu liste yalnız burada yazan maddelere bakar; yangın merdiveni, algılama ve söndürme, topraklama ve yıldırımdan korunma sınırları listede yoktur, onları projeden kontrol edin.', 'Belediyenizin kendi imar yönetmeliği daha fazlasını isteyebilir.', `Maddeler ${yasalTarih(Y.SON)} günü resmî metinden okundu.`]); } }
    const guvenS = []; { const L = guvenOzet(); if (L) { guvenS.push([{ v: 'Güven özeti', s: 'b' }], [], ['Konu', 'Sonuç', 'Yer'].map(v => ({ v, s: 'h' }))); L.forEach(q => { guvenS.push([q.baslik, q.iyi ? q.metin : { v: q.metin, s: 'dt' }, '']); if (q.yer.length) { guvenS.push(['', q.alt, '']); q.yer.forEach(y => guvenS.push(['', y.ad, y.kat])); } }); acikla(guvenS, 3, ['Araç kendi hata oranını bilemez, bu yüzden tek bir oran yazılmaz. Bu sayfa neyin ölçüldüğünü ve nereye bakmanız gerektiğini gösterir.']); } }
    // malzeme ihtiyaç listesi: sarfiyat sayfası girdidir, liste ondan formülle toplanır
    const malzS = [], sarfS = []; { const H = malzemeHesap(); if (H) { const P = window.MetrajFiyat.tr.P || {}, hh = a => a.map(v => ({ v, s: 'h' }));
      sarfS.push(hh(['İş', 'Açıklama', 'Malzeme', 'İş miktarı', 'İş birimi', 'Birim iş için', 'Malzeme birimi', 'İhtiyaç', 'Kaynak poz'])); H.satir.forEach(q => { const i = sarfS.length + 1; sarfS.push([q.kalem, (P[q.poz] || [])[2] || '', q.ad, { v: q.miktar, s: 'n' }, q.birim, { v: q.sarf }, q.mb, { f: `D${i}*F${i}`, v: q.ihtiyac, s: 'n' }, q.poz]); }); const r1 = sarfS.length;
      malzS.push(hh(['Küme', 'Malzeme', 'İhtiyaç', 'Birim', 'İçindeki fire', 'Ek fire (%)', 'Alınacak', 'Paket büyüklüğü', 'Paket adedi', 'Paket'])); H.malzeme.forEach(m => { const i = malzS.length + 1, ad = m.birim === 'adet', y = `C${i}*(1+F${i}/100)`;
        if (m.kesim) { malzS.push([m.kume, m.ad, { v: m.ihtiyac, s: 'n' }, m.birim, 'kesim listesinden', { v: m.fire, s: 'n' }, { f: `I${i}*H${i}*${+m.kesim.kgm.toFixed(5)}${m.uzun ? '+' + +m.uzun.toFixed(2) : ''}`, v: m.al, s: 'n' }, { v: 12, s: 'n' }, { f: `ROUNDUP(${m.kesim.cubuk}*(1+F${i}/100),0)`, v: m.paketSay }, '12 m çubuk']); return; }
        malzS.push([m.kume, m.ad, { f: `SUMIF('Malzeme sarfiyatı'!C$2:C$${r1},B${i},'Malzeme sarfiyatı'!H$2:H$${r1})`, v: m.ihtiyac, s: 'n' }, m.birim, m.icFire ? '%' + m.icFire : 'olağan fire dahil', { v: m.fire, s: 'n' }, { f: ad ? `ROUNDUP(${y},0)` : y, v: m.al, s: 'n' }, m.paket ? { v: m.paket, s: 'n' } : '', m.paket ? { f: `ROUNDUP(G${i}/H${i},0)`, v: m.paketSay } : '', m.paketAd]); });
      acikla(malzS, 10, ['Birim sarfiyatlar Çevre, Şehircilik ve İklim Değişikliği Bakanlığı 2026 inşaat genel fiyat analizlerindeki malzeme satırlarıdır; olağan fire bu sayıların içindedir. "Malzeme sarfiyatı" sayfasında "Birim iş için" sütununu ya da burada ek fireyi değiştirirseniz liste kendiliğinden güncellenir.', 'Çizimde malzemesi yazmayan işte maliyet tablosundaki kabul kullanıldı (ör. dış cephede 8 cm mantolama). Paket büyüklükleri kabuldür. Kapı, pencere, denizlik, süpürgelik, yağmur oluğu, kalıp ve tesisat malzemesi bu listede yoktur.']); } }
    const demS = [], kesS = []; { const K = kesimHesap(); if (K) { const hh = a => a.map(v => ({ v, s: 'h' })), kg = c => +c.kgm.toFixed(5);
      demS.push(hh(['Çap', 'Net boy (m)', 'kg/m', 'Net (kg)', '12 m çubuk (adet)', 'Sipariş (kg)', 'Fire (%)', "12 m'den uzun (kg)"])); K.caplar.forEach(c => { const i = demS.length + 1; demS.push([capAd(c.d), { v: c.net, s: 'n' }, { v: kg(c), s: 'n' }, { f: `B${i}*C${i}`, v: c.netKg, s: 'n' }, c.cubuk, { f: `E${i}*12*C${i}`, v: c.siparisKg, s: 'n' }, { f: `IF(F${i}=0,0,(F${i}-D${i})/F${i}*100)`, v: c.fire * 100, s: 'n' }, { v: uzunKg(c), s: 'n' }]); });
      const r = demS.length, T = (h, v) => ({ f: `SUM(${h}2:${h}${r})`, v, s: 'bt' }); demS.push([{ v: 'Toplam', s: 'b' }, '', '', T('D', K.netKg), T('E', K.cubuk), T('F', K.siparisKg), { f: `IF(F${r + 1}=0,0,(F${r + 1}-D${r + 1})/F${r + 1}*100)`, v: K.fire * 100, s: 'n' }, T('H', K.caplar.reduce((t, c) => t + uzunKg(c), 0))]); demS.push([]); acikla(demS, 8, kesimNot(K));
      kesS.push(hh(['Çap', 'Çubuk adedi', 'Her çubuktan kesilecek parçalar (adet × boy, m)', 'Artık (m)'])); K.caplar.forEach(c => { c.plan.forEach(p => kesS.push([capAd(c.d), p.kez, p.parca.map(q => `${q.n} × ${fmt(q.L)}`).join(' + '), { v: p.artik, s: 'n' }])); c.uzun.forEach(u => kesS.push([capAd(c.d), '', `12 m'den uzun: ${u.n} × ${fmt(u.L)}`, ''])); }); } }
    // metraj cetveli: imalat imalat, altında yerleri; ara toplam formüllü (Durum boş olanlar toplanır)
    const cetvel = [[{ v: 'Sıra', s: 'h' }, { v: 'İmalatın cinsi / yeri', s: 'h' }, { v: 'Benzer (adet)', s: 'h' }, { v: 'En (m)', s: 'h' }, { v: 'Boy / yük. (m)', s: 'h' }, { v: 'Miktar', s: 'h' }, { v: 'Birim', s: 'h' }, { v: 'Durum', s: 'h' }, { v: 'Açıklama', s: 'h' }]];
    { let sira = 0;
      const grup = (ad, birim, satirlar, not) => {
        satirlar = satirlar.filter(x => x && Number.isFinite(x.v) && Math.abs(x.v) > 1e-9);
        if (!satirlar.length) return;
        sira++;
        cetvel.push([{ v: sira, s: 'b' }, { v: ad, s: 'b' }, '', '', '', '', { v: birim, s: 'b' }, '', not ? { v: not, s: 'w' } : '']);
        const r0 = cetvel.length + 1;
        satirlar.forEach(x => { const i = cetvel.length + 1;
          const f = x.c !== undefined ? { f: `C${i}*D${i}*E${i}`, v: x.v, s: x.doubt ? 'd' : 'n' } : { v: x.v, s: x.doubt ? 'd' : 'n' };
          cetvel.push(['', '   ' + x.yer, x.c !== undefined ? x.c : '', x.en !== undefined ? { v: x.en, s: 'n' } : '', x.boy !== undefined ? { v: x.boy, s: 'n' } : '', f, birim, x.doubt ? 'kontrol' : '', x.not || '']); });
        const rN = cetvel.length, tv = satirlar.filter(x => !x.doubt).reduce((a, x) => a + x.v, 0);
        cetvel.push(['', { v: ad + ' toplamı', s: 'b' }, '', '', '', { f: `SUMIF(H${r0}:H${rN},"",F${r0}:F${rN})`, v: tv, s: 'bt' }, { v: birim, s: 'b' }, '', satirlar.some(x => x.doubt) ? '"kontrol" satırları (ölçüsü çizimden çıkmayan) toplama girmez' : '']);
        cetvel.push([]);
      };
      const inc = res.rooms.filter(r => !r.off);
      const yer = r => (r.planName ? r.planName + ' · ' : '') + r.name;
      const mtulK = /^(Süpürgelik|Denizlik)/;
      res.totals.filter(t => t.group === 'oda' && !/^(Hacim|Oda çevresi|Kapı$|Pencere$)/.test(t.kalem)).forEach(t => {
        const birim = mtulK.test(t.kalem) ? 'mtül' : (t.m2 !== undefined ? 'm²' : (t.mtul !== undefined ? 'mtül' : (t.m3 !== undefined ? 'm³' : 'adet')));
        const key = birim === 'm²' ? 'm2' : birim === 'mtül' ? 'mtul' : birim === 'm³' ? 'm3' : 'adet';
        grup(t.kalem, birim, inc.map(r => { const x = r.rows.find(q => q.kalem === t.kalem && !!q.doubt === !!t.doubt); return x ? { yer: yer(r), v: x[key], doubt: !!x.doubt } : null; }));
      });
      const W = res.walls;
      if (W) W.totals.filter(t => !t.doubt).forEach(t => grup('Duvar örgüsü ' + cmT(t.t) + (t.mat ? ' · ' + t.mat : ''), 'm²',
        W.plans.filter(P => !P.out).flatMap(P => P.rows.filter(r => !r.doubt && Math.abs(r.t - t.t) < 1e-6 && r.mat === t.mat).map(r => ({ yer: P.name + (r.elle ? ' · elle eklenen' : ''), v: r.net, not: `${fmt(r.len)} m × ${fmt(P.h)} m${r.add ? ' + ' + fmt(r.add) : ''}${r.sub ? ' − ' + fmt(r.sub) : ''}${r.kirM2 > 0.005 ? ' − kiriş payı ' + fmt(r.kirM2) : ''}` })))));
      const F = res.facade;
      if (F) grup('Dış cephe (sıva, boya ya da mantolama, yaklaşık)', 'm²', F.plans.map(P => ({ yer: P.name, v: P.net, doubt: P.doubt, not: `${fmt(P.perim)} m × ${fmt(P.H)} m − pencere ${fmt(P.winA)} − dış kapı ${fmt(P.doorA)}${P.openA > 0.005 ? ` − balkon açıklığı ${fmt(P.openA)}` : ''}` })));
      if (res.cati) { const m = new Map(); res.cati.planlar.forEach(c => c.rows.forEach(q => { const l = m.get(q.kalem) || []; l.push({ yer: c.ad, v: q.v, doubt: c.doubt, not: q.not, birim: q.birim }); m.set(q.kalem, l); })); m.forEach((l, k) => grup('Çatı · ' + k, l[0].birim, l)); }
      const D = res.dograma;
      if (D) ['pencere', 'kapi'].forEach(k => { if (D[k].length) grup(dogTur(k) + ' doğraması', 'm²', D[k].map(e => ({ yer: (e.yerel || e.code || 'etiketsiz') + ' · ' + dogKat(e), c: e.adet, en: e.w, boy: e.h, v: e.alan, doubt: false, not: e.hDef ? 'yükseklik varsayılan' : '' }))); });
      if (D && D.pencere.length && !res.totals.some(t => t.group === 'oda' && /^Denizlik/.test(t.kalem))) grup('Denizlik (pencere genişlikleri)', 'mtül', D.pencere.map(e => ({ yer: (e.yerel || e.code || 'etiketsiz') + ' · ' + dogKat(e), v: e.boy, not: e.adet + ' × ' + fmt(e.w) + ' m' })), 'yanlara taşma payı hariç');
      const Mh = res.mahal;
      if (Mh) MAHAL_TUR.forEach(([k, tur, birim]) => Mh[k].forEach(e => grup(mahalKalem(k, tur, e.tip), birim,
        inc.filter(r => !r.bosluk && r.fin && (r.fin[k] || (k === 'supurgelik' && Mh.supurgelikKaynak === 'doseme' ? r.fin.doseme : '')) === e.tip).map(r => { const sr = r.rows.find(x => x.kalem === 'Süpürgelik'); return { yer: yer(r), v: k === 'duvar' ? (r.wallN || 0) : k === 'supurgelik' ? (sr ? sr.mtul || 0 : 0) : k === 'doseme' && r.zeminN !== undefined ? r.zeminN : k === 'tavan' && r.tavanN !== undefined ? r.tavanN : r.area }; }), 'mahal listesinden (kaplama tipi)')));
      const K = res.kalip;
      if (K && K.rows && K.rows.length) {
        const tips = [...new Set(K.rows.map(r => r.tip))];
        const byKat = (tip, f) => { const m = new Map(); K.rows.filter(r => r.tip === tip && Number.isFinite(r[f])).forEach(r => m.set(r.kat || '', (m.get(r.kat || '') || 0) + r[f])); return [...m.entries()].map(([kat, v]) => ({ yer: kat || 'kalıp planı', v })); };
        tips.forEach(tip => grup(tip + ' betonu', 'm³', byKat(tip, 'beton')));
        tips.forEach(tip => grup(tip + ' kalıbı', 'm²', byKat(tip, 'kalip')));
      }
      const Dn = donatiHesap();
      if (Dn && Dn.aktif && Dn.aktif.length) grup('Betonarme demiri', 'kg', Dn.aktif.map(r => ({ yer: capAd(r.d), v: r.kg, not: `${r.adet ? r.adet + ' adet, ' : ''}${fmt(r.boy)} m` })), Dn.tablo ? 'paftalardaki donatı özet tablolarından' : 'çizimdeki donatı etiketlerinden');
      if (sira) acikla(cetvel, 9, [
        `Bu sayfa resmi metraj cetveli düzenindedir: her imalat (kalın satır) altında yapılacağı yerler (kat ve oda) tek tek yazar, en altta ara toplamı vardır. Hakediş ve yaklaşık maliyet dosyasına bu haliyle eklenebilir.`,
        `Ara toplam formülü yalnız Durum sütunu boş olan satırları toplar. Durum sütununda "kontrol" yazan (sarı) satırlar ölçüsü çizimden kesin çıkmayan yerlerdir; toplama girmez, ayrıca görünür. Kontrol edip uygun bulursanız Durum hücresini silin, satır toplama girer.`,
        `Doğramada Miktar = Benzer (adet) × En × Boy olarak formüllüdür; adet ya da ölçüyü değiştirirseniz miktar ve ara toplam güncellenir. Öteki imalatlarda miktar ilgili sayfadaki hesaptan gelir; Açıklama sütununda nasıl hesaplandığı (ör. uzunluk × yükseklik + eklenen − düşülen) yazar.`,
        `Kaynaklar: oda kalemleri Oda oda sayfasından, duvar örgüsü Duvar sayfasından, dış cephe Dış cephe sayfasından, doğrama Doğrama sayfasından, kaplama tipleri Mahal listesinden, beton ve kalıp Kalıp planından, demir Donatı sayfasından gelir. Ayrıntılar ve kabuller o sayfaların altındaki açıklamalardadır.`
      ]);
    }
    acikla(tot, 6, [
        ON_HESAP,
      `Bu sayfa projenin toplamlarıdır. Oda listesi her odanın taban alanını (m²), çevresini (mtül) ve hacmini (m³) verir; Toplam taban alanı net oda alanları toplamıdır, duvar alanları dahil değildir (dıştan dışa alan Kapanış kontrolü sayfasındadır).`,
      `Oda kalemleri toplamı bütün odaların zemin, tavan, duvar sıvası, boya, seramik, su yalıtımı, süpürgelik ve denizlik toplamlarıdır. Her kalemin nasıl hesaplandığı Oda oda sayfasının altında anlatılır.`,
      `Durum sütununda "evet" yazan satırlar çizimden m² mi mtül mü olduğu anlaşılamayan kalemlerdir; iki birim de verilir, toplama siz karar verirsiniz. "ayrı" yazan satırlar (duvar sayılmayan parçalar, toprak altı dış duvar) bilgi içindir, üstteki toplamlara eklenmez.`,
      `Kalıp ve beton kalıp planındaki etiketlerden, donatı demir etiketlerinden, duvar örgüsü çift duvar çizgilerinden, dış cephe oda sınırlarından, doğrama kapı ve pencere etiketlerinden, mahal listesi odalardaki kaplama tipi yazılarından hesaplandı. Her birinin ayrıntısı ve kabulleri kendi sayfasındadır.`,
      `Aynı imalat birden çok yoldan çıkabilir: örneğin duvar sıvası oda oda (iç yüzden), duvar örgüsü ise duvar çizgilerinden (eksenden) hesaplanır. Bu ikisi farklı imalatlardır, birbirine eklenmez.`
    ]);
    return { odaRows, tot, info, kontrol, danisS, tesisat, kalip, donati, duvar, kapanis, cephe, cati, dograma, mahal, ekSay, hazirSay, malzS, sarfS, demS, kesS, guvenS, kesS2, yasS, tekH, tekS, cetvel, elle, blok, mal, but, katS };
  }
  const num = (v, d) => v === undefined ? '' : { v, s: d ? 'd' : 'n' };

  $('#excelBtn').addEventListener('click', () => {
    if (!S.res) return;
    const { odaRows, tot, info, kontrol, danisS, tesisat, kalip, donati, duvar, kapanis, cephe, cati, dograma, mahal, ekSay, hazirSay, malzS, sarfS, demS, kesS, guvenS, kesS2, yasS, tekH, tekS, cetvel, elle, blok, mal, but, katS } = exportRows();
    const merdKol = []; if (S.merdKol) { const M = S.merdKol, N = v => ({ v: +v.toFixed(3), s: 'n' });
      if (M.merdiven.length) { merdKol.push(['Merdiven', 'Yeri', 'Basamak', 'Genişlik (m)', 'Rıht (cm)', 'Basamak (mtül)', 'Kaplama (m²)', '']); M.merdiven.forEach(m => merdKol.push([m.kat + (m.adet > 1 ? ` (×${m.adet})` : ''), m.oda || 'dışarıda', m.basamak, N(m.en), N(m.riht * 100), N(m.mtul), N(m.kaplama), ''])); const a = 2, b = merdKol.length; merdKol.push([{ v: 'Hepsi', s: 'b' }, '', '', '', '', { f: `SUM(F${a}:F${b})`, v: M.merdiven.reduce((q, m) => q + m.mtul, 0), s: 'n' }, { f: `SUM(G${a}:G${b})`, v: M.merdiven.reduce((q, m) => q + m.kaplama, 0), s: 'n' }, '']); merdKol.push([]); }
      if (M.kolon.length) { merdKol.push([{ v: 'Kolon ve perde', s: 'h' }, { v: 'Adet', s: 'h' }, { v: 'Kesit alanı (m²)', s: 'h' }, { v: 'Kat yüksekliği (m)', s: 'h' }, { v: 'Beton (m³)', s: 'h' }, { v: 'Kalıp (m²)', s: 'h' }, { v: 'Kesitler (cm)', s: 'h' }, '']); const a = merdKol.length + 1; M.kolon.forEach(k => merdKol.push([k.kat + (k.adet > 1 ? ` (×${k.adet})` : ''), k.n, N(k.alan), N(k.H), N(k.beton), N(k.kalip), k.kesit.map(q => `${q.ad} ×${q.n}`).join(', '), ''])); const b = merdKol.length; merdKol.push([{ v: 'Hepsi', s: 'b' }, M.kolon.reduce((q, k) => q + k.n, 0), '', '', { f: `SUM(E${a}:E${b})`, v: M.kolon.reduce((q, k) => q + k.beton, 0), s: 'n' }, { f: `SUM(F${a}:F${b})`, v: M.kolon.reduce((q, k) => q + k.kalip, 0), s: 'n' }, '', '']); }
      if (merdKol.length) merdKol.push([], ['Merdiven kaplaması = basamakların üstü (ara sahanlık dahil) + rıhtlar. Kolon betonu = kesit × kat yüksekliği, kalıbı = çevre × (kat yüksekliği − döşeme). ' + (S.merdKol.kolon.some(k => k.statik) ? 'Kolon ölçüleri yüklenen statik projeden alındı.' : 'Kolonlar mimari plandan okundu; kesin beton ve demir metrajı statik projeden çıkar.')]); }
    const sade = rows => { if (yurtici(S.ulke)) return rows; const y = rows.map(r => r.map(c => typeof c === 'string' ? kAd(c) : c && typeof c.v === 'string' ? Object.assign({}, c, { v: kAd(c.v) }) : c)); if (rows.filterEnd !== undefined) y.filterEnd = rows.filterEnd; return y; };
    const blob = window.MetrajXLSX.build([
      ...(guvenS.length ? [{ name: 'Güven özeti', cols: [26, 80, 26], rows: guvenS, fit: true }] : []),
      ...(tesisat.length ? [{ name: 'Tesisat', cols: [12, 46, ...tesisat[0].slice(2, -4).map(() => 12), 12, 8, 10, 60], rows: tesisat, freeze: 1, filter: 1, filterEnd: tesisat.filterEnd, titles: 1, landscape: true, fit: true }] : []),
      ...(odaRows.length > 1 ? [{ name: 'Oda oda', cols: [16, 26, 40, 12, 12, 12, 8, 9, 50], rows: odaRows, freeze: 1, filter: 1, filterEnd: odaRows.filterEnd, titles: 1, landscape: true, fit: true }] : []),
      { name: 'Genel toplam', cols: [46, 14, 14, 12, 9, 40], rows: tot, freeze: 1, titles: 1, fit: true },
      ...(cetvel.length > 2 ? [{ name: 'Metraj cetveli', cols: [6, 52, 10, 10, 12, 14, 8, 10, 46], rows: cetvel, freeze: 1, titles: 1, landscape: true, fit: true }] : []),
      { name: 'Proje kontrolü', cols: [120], rows: kontrol.map(r => r.map(c => typeof c === 'string' ? { v: c, s: 'w' } : c)), fit: true },
      ...(danisS.length ? [{ name: 'Proje danışmanı', cols: [16, 34, 70, 50, 50], rows: danisS.map(r => r.map(c => typeof c === 'string' ? { v: c, s: 'w' } : c)), freeze: 1, titles: 1, landscape: true, fit: true }] : []),
      ...(kalip.length ? [{ name: 'Kalıp planı', cols: [18, 10, 30, 14, 8, 12, 12, 12, 50], rows: kalip, freeze: 1, filter: 1, filterEnd: kalip.filterEnd > 0 ? kalip.filterEnd : undefined, titles: 1, landscape: true, fit: true }] : []),
      ...(duvar.length ? [{ name: 'Duvar', cols: S.res.walls && S.res.walls.kirM2 > 0.005 ? [26, 12, 12, 14, 12, 16, 16, 14, 12, 10, 40] : [22, 12, 12, 12, 12, 16, 16, 12, 10, 40], rows: duvar, freeze: 1, filter: 1, filterEnd: duvar.filterEnd, titles: 1, fit: true }] : []),
      ...(merdKol.length ? [{ name: 'Merdiven ve kolon', cols: [26, 22, 12, 14, 12, 14, 40, 6], rows: merdKol, titles: 1, landscape: true, fit: true }] : []),
      ...(kapanis.length ? [{ name: 'Kapanış kontrolü', cols: [22, 14, 12, 12, 14, 10, 10, 12, 14, 10, 9], rows: kapanis, freeze: 1, titles: 1, landscape: true, fit: true }] : []),
      ...(cephe.length ? [{ name: 'Dış cephe', cols: [22, 14, 14, 10, 12, 14, 14, 12, 10, 50], rows: cephe, freeze: 1, filter: 1, filterEnd: cephe.filterEnd, titles: 1, fit: true }] : []),
      ...(cati.length ? [{ name: 'Çatı', cols: [22, 48, 12, 12, 14, 70], rows: cati, freeze: 1, filter: 1, filterEnd: cati.filterEnd, titles: 1, landscape: true, fit: true }] : []),
      ...(dograma.length ? [{ name: 'Doğrama', cols: [10, 12, 12, 12, 8, 14, 16, 14, 60], rows: dograma, freeze: 1, filter: 1, filterEnd: dograma.filterEnd, titles: 1, fit: true }] : []),
      ...(mahal.length ? [{ name: 'Mahal listesi', cols: [16, 30, 12, 12, 12, 14, 12, 12, 14, 14], rows: mahal, freeze: 1, filter: 1, filterEnd: mahal.filterEnd, titles: 1, landscape: true, fit: true }] : []),
      ...(ekSay.length ? [{ name: 'Ek metraj', cols: [46, 14, 9, 22, 11, 90], rows: ekSay, freeze: 1, titles: 1, landscape: true, fit: true }] : []),
      ...(hazirSay.length ? [{ name: 'Çizimdeki cetvel', cols: [34, 24, 26, 12, 16, 9, 12, 12, 12, 46], rows: hazirSay, freeze: 1, titles: 1, landscape: true, fit: true }] : []),
      ...(donati.length ? [{ name: 'Donatı', cols: [40, 10, 16, 10, 16, 50], rows: donati, freeze: 1, filter: 1, filterEnd: donati.filterEnd, titles: 1, fit: true }] : []),
      ...(elle.length ? [{ name: 'Elle ölçüm', cols: [30, 10, 14, 8, 30], rows: elle, freeze: 1, titles: 1, fit: true }] : []),
      ...(blok.length ? [{ name: 'Blok sayımı', cols: [36, 8, 30, 60], rows: blok, freeze: 1, filter: 1, filterEnd: blok.filterEnd, titles: 1, fit: true }] : []),
      ...(yasS.length ? [{ name: 'Mevzuata uygunluk', cols: [44, 26, 13, 8, 28, 70, 44], rows: yasS, freeze: 1, titles: 1, landscape: true, fit: true }] : []),
      ...(tekS.length ? [{ name: 'Teklif', cols: [6, 62, 28], rows: tekS, fit: true }, { name: 'Teklif hesabı', cols: [44, 22, 20, 18, 18, 20], rows: tekH, landscape: true, fit: true }] : []),
      ...(but.length ? [{ name: 'Takribi bütçe', cols: [52, 16, 10, 14, 20, 20], rows: but, titles: 1, fit: true }] : []),
      ...(mal.length ? [{ name: 'Yaklaşık maliyet', cols: mal[0].length > 7 ? [16, 50, 14, 8, 16, 18, 18, 18, 12, 10, 14, 60, 30] : [14, 50, 14, 8, 16, 18, 12], rows: mal, freeze: 1, filter: 1, filterEnd: mal.filterEnd, titles: 1, landscape: true, fit: true }] : []),
      ...(katS.length ? [{ name: 'Piyasa katsayıları', cols: [40, 12, 14, 80], rows: katS, freeze: 1, titles: 1, fit: true }] : []),
      ...(demS.length ? [{ name: 'Demir siparişi', cols: [10, 14, 10, 14, 18, 14, 10, 20], rows: demS, freeze: 1, titles: 1, fit: true }, { name: 'Demir kesim planı', cols: [10, 14, 70, 12], rows: kesS, freeze: 1, filter: 1, titles: 1, fit: true }] : []),
      ...(kesS2.length ? [{ name: 'Keşif karşılaştırma', cols: [58, 14, 14, 14, 11, 9, 34], rows: kesS2, freeze: 1, titles: 1, landscape: true, fit: true }] : []),
      ...(malzS.length ? [{ name: 'Malzeme listesi', cols: [24, 38, 14, 9, 18, 12, 14, 16, 12, 10], rows: malzS, freeze: 1, titles: 1, landscape: true, fit: true }, { name: 'Malzeme sarfiyatı', cols: [40, 32, 36, 14, 10, 13, 14, 14, 14], rows: sarfS, freeze: 1, titles: 1, landscape: true, fit: true }] : []),
      { name: 'Bilgi', cols: [24, 90], rows: info.map(r => r.map((c, i) => i === 1 && typeof c === 'string' ? { v: c, s: 'w' } : c)), fit: true }
    ].map(p => Object.assign(p, { rows: sade(p.rows) })));
    download(blob, baseName() + '-metraj.xlsx');
  });
  $('#csvBtn').addEventListener('click', () => {
    if (!S.res) return;
    const { odaRows, tot } = exportRows();
    const toCell = c => {
      const v = c && typeof c === 'object' ? c.v : c;
      if (v === undefined || v === null) return '';
      const D = window.MetrajDil, en = D && D.dil === 'en';
      if (typeof v === 'number') return en ? v.toFixed(2) : v.toFixed(2).replace('.', ',');
      const s = D ? String(D.t(String(v))) : String(v);
      return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const lines = [...odaRows, [], [window.MetrajDil ? window.MetrajDil.t('Genel toplam').toLocaleUpperCase() : 'GENEL TOPLAM'], ...tot].map(r => r.map(toCell).join(';'));
    download(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }), baseName() + '-metraj.csv');
  });
  $('#yazdirBtn').addEventListener('click', () => izinle(() => window.print()));
  const baseName = () => (S.fileName || 'cizim').replace(/\.[^.]+$/, '');
  /** Ayrıntılı dosyalar kayit.js'in penceresinden geçer; o dosya yoksa doğrudan iner. */
  const izinle = is => { const k = window.METRAJ_INDIRME_IZNI; if (k) k(is, sadeExcel); else is(); };
  /** İzinsiz inen Excel: yalnız genel toplamlar ve dosya bilgisi; oda oda sayfa ve öbür ayrıntılar yoktur. */
  function sadeExcel() {
    if (!S.res) return; const { tot, info } = exportRows(), sade = rows => yurtici(S.ulke) ? rows : rows.map(r => r.map(c => typeof c === 'string' ? kAd(c) : c && typeof c.v === 'string' ? Object.assign({}, c, { v: kAd(c.v) }) : c));
    indir(window.MetrajXLSX.build([{ name: 'Genel toplam', cols: [46, 14, 14, 12, 9, 40], rows: sade(tot), freeze: 1, titles: 1, fit: true }, { name: 'Bilgi', cols: [24, 90], rows: sade(info).map(r => r.map((c, i) => i === 1 && typeof c === 'string' ? { v: c, s: 'w' } : c)), fit: true }]), baseName() + '-metraj-sade.xlsx');
  }
  /** Çizimin kişi bilgisi silinmiş kopyası (temizle.js): { veri: gzip, yazilar, ozet, resim }. İşçide, dosya yeniden okunarak yapılır; açık olan çizime dokunmaz. */
  window.METRAJ_KOPYA = async file => {
    const ext = UZANTI(file.name); let req = { file, ext, size: file.size };
    if (ext === 'pdf') { if (!pdfLib) throw new Error('PDF okuyucu yok'); const r = await pdfLib.conv.pdfToDxf(new Uint8Array(await file.arrayBuffer()), { pdfjs: pdfLib.pdfjs, scale: S.pdfFile === file ? S.pdfScale : 0 }), b = new TextEncoder().encode(r.dxf); req = { bytes: b.buffer, ext: 'dxf', size: b.length }; }
    try { return await ENG.kopya(req); } catch (e) { if (ext !== 'dwg' || !e.dwgImport) throw e; const b = await dwgToDxf(new Uint8Array(await file.arrayBuffer())); busy(false); return ENG.kopya({ bytes: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ext: 'dxf', size: b.length }); }
  };
  /** Ekrandaki sonucu besleyen çizimler: açık dosya ve onunla birleştirilenler. */
  window.__metrajDosyalar = () => { const k = TOPLU.liste.find(x => x.id === S.kimlik); if (!k) return []; return [k].concat(TOPLU.liste.filter(q => q !== k && ((mimariMi(k) && statikMi(q)) || (statikMi(k) && mimariMi(q))) && (b => b && b.kullan)(mimariMi(k) ? bag(k, q) : bag(q, k)))).map(x => x.file); };
  function download(blob, name) { izinle(() => indir(blob, name)); }
  function indir(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  // ---------------- 1 dakikalık tur ----------------
  const TUR_ADIM = [
    ['#ayarKart', 'Ayarlar', 'Kat yüksekliği, döşeme kalınlığı, kapı ve pencere yüksekliği burada. Bir değeri değiştirdiğinizde bütün metraj yeniden hesaplanır. Çizimde kat kotu varsa yükseklik oradan okunur; kat kat farklı yükseklik de yazabilirsiniz.'],
    ['#katmanKutu', 'Katmanlar ve rolleri', 'Araç her katmanın ne olduğunu (duvar, oda sınırı, kapı, yazı …) adından tahmin eder. Yanlış görünen bir katmanın rolünü bu tablodan değiştirin; hesap hemen yenilenir.'],
    ['#planKart', 'Plan ve elle ölçüm', 'Tekerlekle ya da telefonda iki parmakla yakınlaşın, sürükleyerek kaydırın. Uzunluk, Alan ya da Adet aracını seçip planda tıklayın; çift tıklama ya da Enter ile ölçüm biter ve listeye eklenir. Uç, orta nokta ve kesişime yakalar. Altta blok ve yazı sayımı var.'],
    ['#odaKart', 'Oda oda metraj', 'Her oda ölçülü çizimiyle gelir, altında zemin, tavan, duvar (kapı ve pencere düşülmüş), süpürgelik gibi kalemler. Emin olunamayan kalemler hem m² hem mtül yazılır. Oda adı, duvar yüksekliği ve ıslak hacim odanın üstünden değişir.'],
    ['#toplamKart', 'Genel toplam ve Excel', 'Bütün odaların ve elle ölçümlerin toplamı. "Excel\'e aktar" ile oda oda, toplam ve maliyet sayfaları formüllü iner. Çalışmayı .json olarak kaydedip başka bilgisayarda açabilirsiniz.'],
    ['#maliyetKart', 'Yaklaşık maliyet', 'Türkiye için Bakanlığın ortalama birim fiyatları hazır gelir, istediğinizi değiştirirsiniz. En üstte işçiliği, tesisatı ve ek giderleriyle binanın takribi bütçesi durur; arsa dahil değildir. Yazdığınız fiyatlar bu tarayıcıda saklanır.'],
    ['#drop', 'Sıra sizde', 'Kendi DWG ya da DXF dosyanızı buraya bırakın. Statik (kalıp planı) çizimde beton, kalıp ve donatı; mimari çizimde oda metrajı ve duvar örgüsü çıkar.']
  ];
  const turEl = $('#tur');
  function turGoster(i) {
    const adim = TUR_ADIM.filter(a => { const e = $(a[0]); return e && !e.closest('.hidden'); });
    if (TUR.el) TUR.el.classList.remove('tur-hedef');
    if (i < 0) i = 0;
    if (i >= adim.length) return turKapat();
    TUR.i = i;
    const [sel, bas, metin] = adim[i];
    const el = $(sel);
    el.classList.add('tur-hedef'); TUR.el = el;
    const y = el.getBoundingClientRect().top + window.scrollY - 12;
    window.scrollTo({ top: Math.max(0, y), behavior: Math.abs(y - window.scrollY) > 1200 ? 'auto' : 'smooth' });
    $('#turBaslik').textContent = bas;
    $('#turSay').textContent = `${i + 1} / ${adim.length}`;
    $('#turMetin').textContent = metin;
    $('#turGeri').disabled = i === 0;
    $('#turIleri').textContent = i === adim.length - 1 ? 'Bitir' : 'İleri';
    turEl.classList.remove('hidden');
    turYerlestir();
    $('#turIleri').focus({ preventScroll: true });
  }
  function turYerlestir() { // alt köşe; dar ekranda tam genişlik
    const dar = window.innerWidth < 640;
    Object.assign(turEl.style, dar ? { left: '12px', right: '12px', bottom: '12px', width: 'auto' } : { left: '', right: '20px', bottom: '20px', width: '' });
  }
  function turKapat() {
    TUR.on = false;
    if (TUR.el) TUR.el.classList.remove('tur-hedef');
    TUR.el = null;
    turEl.classList.add('hidden');
    $('#soruTur').classList.add('hidden');
  }
  $('#turBtn').addEventListener('click', () => {
    turKapat();
    TUR.on = true;
    msg('Tur: örnek çizim açılıyor…');
    $('[data-ornek="ornek/ornek-daire-oda-sinirli.dxf"]').click();
    const t0 = Date.now();
    const bekle = () => {
      if (!TUR.on) return;
      const hazir = !$('#sonuc').classList.contains('hidden') && !$('#yukseklikSor').open && $('#mesgul').classList.contains('hidden') && S.fileName && /oda-sinirli/.test(S.fileName);
      if (hazir) return setTimeout(() => turGoster(0), 300);
      if (Date.now() - t0 > 120000) return turKapat();
      setTimeout(bekle, 250);
    };
    setTimeout(bekle, 400);
  });
  $('#turIleri').addEventListener('click', () => turGoster(TUR.i + 1));
  $('#turGeri').addEventListener('click', () => turGoster(TUR.i - 1));
  $('#turKapat').addEventListener('click', turKapat);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !turEl.classList.contains('hidden')) turKapat(); });
  window.addEventListener('resize', () => { if (!turEl.classList.contains('hidden')) turYerlestir(); });

  // test ve hata ayıklama için
  window.__metraj = S; window.__snap = snap; window.__kU = kU;
})();
