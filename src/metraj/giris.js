// Şifreli giriş, yüklenen projelerin aracı geliştirmek için kaydı ve yönetim bölümü. Sunucu tarafı: supabase/deneme.sql
// Şifre bu dosyada ya da depoda yazmaz; sunucuda özeti durur, site sahibi kendi hesabıyla belirler.
(function () {
  const A = window.METRAJ_SUPABASE || {}, kok = document.documentElement, $ = s => document.querySelector(s);
  if (!A.url || !A.anonKey) { kok.classList.remove('kilitli'); return; }
  const ANAHTAR = 'metraj.giris', PB = 786432, TAVAN = 60000000, SURUM = ((document.currentScript && document.currentScript.src) || '').split('?v=')[1] || '';
  const oku = k => { try { return localStorage.getItem(k); } catch (_) { return null; } }, yazS = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (_) { /* saklama kapalı */ } };
  const bekle = ms => new Promise(r => setTimeout(r, ms)), fmt = (n, k) => (+n).toLocaleString('tr-TR', { maximumFractionDigits: k === undefined ? 1 : k });
  let jeton = oku(ANAHTAR), D = null; // D: sunucunun son bildirdiği durum

  async function cagir(ad, govde) {
    const h = { 'Content-Type': 'application/json', apikey: A.anonKey }, t = window.METRAJ_HESAP ? await window.METRAJ_HESAP.jeton().catch(() => null) : null; if (t) h.Authorization = 'Bearer ' + t;
    let r; try { r = await fetch(A.url + '/rest/v1/rpc/' + ad, { method: 'POST', headers: h, body: JSON.stringify(govde || {}) }); } catch (e) { throw Object.assign(new Error('Bağlantı kurulamadı.'), { ag: true }); }
    if (!r.ok) throw Object.assign(new Error('Sunucu ' + r.status), { kod: r.status, ag: r.status >= 500 || r.status === 429 });
    return r.json();
  }

  // ---------------- kapı ----------------
  const kapi = $('#kapi'), kForm = $('#kapiForm'), kMsg = $('#kapiMsg'), kSifre = $('#kapiSifre'), kTekrar = $('#kapiTekrar');
  const kYaz = (t, cls) => { kMsg.textContent = t || ''; kMsg.className = 'msg' + (cls ? ' ' + cls : ''); };
  const goster = (form, tekrar) => { kForm.classList.toggle('hidden', !form); kTekrar.classList.toggle('hidden', !tekrar); };
  function ac() { kok.classList.remove('kilitli'); kapi.classList.add('hidden'); kok.classList.toggle('misafir', !(D && D.sahip)); kYaz(''); }
  function kilitle(t) { kok.classList.add('kilitli'); kapi.classList.remove('hidden'); goster(!(D && !D.sifre_var), false); kYaz(t || '', t ? 'err' : ''); }
  async function kontrol() {
    kYaz('Kontrol ediliyor…'); goster(false, false);
    try { D = await cagir('metraj_durum', { p_token: jeton || null }); } catch (e) {
      if (jeton) { D = null; ac(); return; } // bu cihaz daha önce girmiş: bağlantı yokken de araç açılır, kayıt yapılamaz
      kilitle('Giriş kontrol edilemedi. İnternet bağlantınızı kontrol edip yeniden deneyin.'); goster(false, true); return;
    }
    kayitNotu();
    if (D.gecerli) { ac(); yonetim(); izBildir(); return; }
    yonetim();
    const eskiydi = !!jeton; jeton = null; yazS(ANAHTAR, null);
    kilitle(!D.sifre_var ? 'Giriş şifresi henüz belirlenmedi.' : window.METRAJ_HESAP && window.METRAJ_HESAP.var() ? 'Bu hesap sitenin sahibine ait değil; şifreyle girin.' : eskiydi ? 'Şifre değişti ya da girişinizin süresi doldu. Şifreyi yeniden yazın.' : '');
    if (D.sifre_var) kSifre.focus();
  }
  kForm.addEventListener('submit', async e => {
    e.preventDefault(); const s = kSifre.value.trim(); if (!s) { kYaz('Şifreyi yazın.', 'err'); return; }
    const b = kForm.querySelector('button'); b.disabled = true; kYaz('Kontrol ediliyor…');
    try {
      const r = await cagir('metraj_giris', { p_sifre: s });
      if (r.ok) { jeton = r.token; yazS(ANAHTAR, jeton); kSifre.value = ''; await kontrol(); }
      else kYaz(r.neden === 'cok_deneme' ? 'Çok fazla yanlış deneme oldu. 10 dakika sonra yeniden deneyin.' : r.neden === 'sifre_yok' ? 'Giriş şifresi henüz belirlenmedi.' : 'Şifre yanlış.', 'err');
    } catch (_) { kYaz('Giriş kontrol edilemedi. İnternet bağlantınızı kontrol edip yeniden deneyin.', 'err'); } finally { b.disabled = false; }
  });
  kTekrar.addEventListener('click', kontrol);
  $('#kapiSahip').addEventListener('click', () => window.METRAJ_HESAP && window.METRAJ_HESAP.ac());
  document.addEventListener('metraj:hesap', kontrol); // hesapla giriş ya da çıkış yapıldı

  // ---------------- neyin saklandığı ----------------
  const NOT_ACIK = 'Yüklediğiniz çizim ve bulunan hata listesi, aracı geliştirmek için kaydedilir. Kayıtları yalnız site sahibi ve geliştirmede kullandığı yapay zekâ (Claude) görür. Paylaşma izniniz olmayan projeyi yüklemeyin.';
  const NOT_KAPALI = 'Dosya bilgisayarınızdan hiçbir yere gönderilmez, tarayıcıda okunur.';
  function kayitNotu() { const n = $('#kayitNotu'); if (n && D) n.textContent = D.kayit_acik ? NOT_ACIK : NOT_KAPALI; }

  // ---------------- kayıt ----------------
  const durumEl = $('#kayitDurum'), dYaz = (t, cls) => { if (durumEl) { durumEl.textContent = t || ''; durumEl.className = 'hint kayitDurum' + (cls ? ' ' + cls : ''); } };
  const isler = new Map(), kuyruk = []; let calisiyor = false, etkin = null, zaman = null;
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''), ozetle = b => crypto.subtle.digest('SHA-256', b);
  function b64(u) { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
  /** Dosyayı akıtarak sıkıştırır ve 768 KB'lik parçalara böler. */
  async function hazirla(dosya) {
    let akis = dosya.stream(), sikisik = false; if (typeof CompressionStream === 'function') { akis = akis.pipeThrough(new CompressionStream('gzip')); sikisik = true; }
    const r = akis.getReader(), parca = [], oz = []; let buf = new Uint8Array(PB), n = 0, top = 0; const koy = async u => { parca.push(u); oz.push(new Uint8Array(await ozetle(u))); };
    for (;;) { const { done, value } = await r.read(); if (done) break; top += value.length; if (top > TAVAN) { r.cancel().catch(() => {}); return { neden: 'buyuk' }; } let i = 0; while (i < value.length) { const k = Math.min(PB - n, value.length - i); buf.set(value.subarray(i, i + k), n); n += k; i += k; if (n === PB) { await koy(buf); buf = new Uint8Array(PB); n = 0; } } }
    if (n) await koy(buf.slice(0, n)); if (!top) return { neden: 'bos' };
    const H = new Uint8Array(32 * oz.length); oz.forEach((o, i) => H.set(o, 32 * i)); return { parca, sikisik, boyut: top, sha: hex(await ozetle(H)) };
  }
  /** Bağlantı koparsa birkaç kez yeniden dener. */
  async function israrla(ad, govde) { for (let k = 0; ; k++) { try { return await cagir(ad, govde); } catch (e) { if (!e.ag || k >= 4) throw e; await bekle([1000, 3000, 8000, 20000][k]); } } }
  const kural = (r, ad) => { if (r && r.ok) return r; throw Object.assign(new Error(ad + ': ' + ((r && r.neden) || 'yanıt yok')), { neden: r && r.neden }); };
  async function gonder(is) {
    if (is.id) { const v = is.sonuc; kural(await israrla('metraj_sonuc', { p_token: jeton, p_id: is.id, p_sonuc: v, p_hata: is.hata || null }), 'sonuç'); return; }
    dYaz('Kaydediliyor…'); const p = await hazirla(is.dosya); if (p.neden === 'bos') return;
    const r = kural(await israrla('metraj_yukleme_basla', { p_token: jeton, p_ad: is.dosya.name, p_ham: is.dosya.size, p_sha: p.sha || null, p_boyut: p.boyut || null, p_sikisik: !!p.sikisik, p_parca: p.parca ? p.parca.length : null, p_surum: SURUM, p_neden: p.neden || null }), 'başlangıç');
    is.id = r.id; kural(await israrla('metraj_sonuc', { p_token: jeton, p_id: is.id, p_sonuc: is.sonuc, p_hata: is.hata || null }), 'sonuç');
    if (r.neden) { dYaz(r.neden === 'dolu' ? 'Hata listesi kaydedildi. Kayıt alanı dolduğu için çizimin kendisi saklanmadı.' : 'Hata listesi kaydedildi. Dosya çok büyük olduğu için çizimin kendisi saklanmadı.'); return; }
    const eksik = r.eksik.slice(), top = eksik.length; let bit = 0;
    const isci = async () => { while (eksik.length) { const s = eksik.shift(); kural(await israrla('metraj_parca', { p_token: jeton, p_id: is.id, p_sira: s, p_veri: b64(p.parca[s]) }), 'parça'); bit++; if (top > 1) dYaz(`Kaydediliyor: %${Math.floor(bit / top * 100)}`); } };
    if (top) await Promise.all([isci(), isci(), isci()]);
    kural(await israrla('metraj_dosya_bitti', { p_token: jeton, p_id: is.id }), 'bitiş'); dYaz('Proje ve hata listesi kaydedildi.', 'ok');
  }
  async function isle() {
    if (calisiyor) return; calisiyor = true;
    while (kuyruk.length) { const is = kuyruk.shift(); is.sirada = false;
      try { if (!D) D = await cagir('metraj_durum', { p_token: jeton || null }); if (!D.kayit_acik) continue; await gonder(is); }
      catch (e) { console.warn('Kayıt yapılamadı', e); is.kaldi = true;
        if (e.neden === 'oturum') { kontrol(); } else if (e.neden === 'kapali') { D.kayit_acik = false; kayitNotu(); dYaz(''); }
        else dYaz('Proje kaydedilemedi, bağlantıyı kontrol edin. Araç çalışmaya devam eder; dosyayı yeniden açarsanız kayıt kaldığı yerden sürer.', 'err'); } }
    calisiyor = false; if (D && D.sahip) liste();
  }
  function sirala(is) { if (!is.sirada) { is.sirada = true; kuyruk.push(is); } isle(); }
  const anlik = () => { try { return window.__metrajKayit ? window.__metrajKayit() : null; } catch (e) { console.warn(e); return null; } };
  const kayittan = new WeakSet(); // yönetim listesinden açılan kayıt yeniden kaydedilmez
  document.addEventListener('metraj:dosya', e => { const f = e.detail.dosya; clearTimeout(zaman); if (kayittan.has(f)) { etkin = null; dYaz('Kayıtlı proje açıldı, yeniden kaydedilmez.'); return; } etkin = isler.get(f); if (!etkin) isler.set(f, etkin = { dosya: f, sonuc: null, hata: null }); dYaz(''); });
  document.addEventListener('metraj:hesaplandi', e => { if (!etkin || etkin.dosya.name !== e.detail.ad) return; etkin.sonuc = anlik(); etkin.hata = null; sirala(etkin); });
  document.addEventListener('metraj:okunamadi', e => { if (!etkin) return; etkin.hata = String(e.detail.metin || 'okunamadı'); sirala(etkin); });
  // kullanıcı düzeltme yaptıkça (kat yüksekliği, katman rolü, oda adı) son hâli de kaydedilir
  document.addEventListener('metraj:degisti', () => { const is = etkin; if (!is || !is.id) return; clearTimeout(zaman); zaman = setTimeout(() => { if (is !== etkin) return; const v = anlik(); if (v) { is.sonuc = v; sirala(is); } }, 15000); });
  document.addEventListener('metraj:ornek', () => { etkin = null; clearTimeout(zaman); dYaz(''); });

  // ---------------- yarım kalan açılış: sekme hesap bitmeden çökerse kayıt hiç başlamaz; dosya seçilince iz bırakılır, bitince silinir, kalan iz sonraki girişte bildirilir ----------------
  const IZ = 'metraj.iz.', SEKME = (() => { try { let k = sessionStorage.getItem('metraj.sekme'); if (!k) sessionStorage.setItem('metraj.sekme', k = Date.now().toString(36) + Math.random().toString(36).slice(2, 8)); return k; } catch (_) { return null; } })();
  const izSil = () => { if (SEKME) yazS(IZ + SEKME, null); };
  document.addEventListener('metraj:dosya', e => { const f = e.detail.dosya; if (SEKME && !kayittan.has(f)) yazS(IZ + SEKME, JSON.stringify({ ad: f.name, boyut: f.size, an: Date.now(), surum: SURUM })); });
  for (const ad of ['hesaplandi', 'okunamadi', 'ornek']) document.addEventListener('metraj:' + ad, izSil);
  window.addEventListener('pagehide', izSil); // sayfayı kullanıcı kapattı ya da yeniledi: çökme değil
  async function izBildir() {
    if (!D || !D.kayit_acik) return; let A = []; try { A = Object.keys(localStorage).filter(k => k.startsWith(IZ)); } catch (_) { return; }
    for (const a of A) { let z = null; try { z = JSON.parse(oku(a)); } catch (_) { /* bozuk iz */ } if (!z || !z.ad) { yazS(a, null); continue; }
      if (a === IZ + SEKME ? etkin : Date.now() - z.an < 3600000) continue; // bu sekmede açılmış dosya ya da belki hâlâ çalışan başka sekme
      yazS(a, null); try { const r = await cagir('metraj_yukleme_basla', { p_token: jeton, p_ad: z.ad, p_ham: z.boyut, p_sha: null, p_boyut: null, p_sikisik: false, p_parca: null, p_surum: z.surum, p_neden: 'buyuk' });
        if (r && r.ok) await cagir('metraj_sonuc', { p_token: jeton, p_id: r.id, p_sonuc: null, p_hata: 'Sayfa hesap bitmeden kapandı (tarayıcı çökmüş ya da belleği yetmemiş olabilir). Açılış: ' + new Date(z.an).toISOString() }); }
      catch (e) { console.warn('Yarım kalan açılış bildirilemedi', e); yazS(a, JSON.stringify(z)); } }
  }

  // ---------------- yönetim: şifre, kayıt düğmesi, kayıtlı projeler (yalnız site sahibinin hesabıyla) ----------------
  const yon = $('#yonetimKart'), yMsg = $('#yonetimMsg'), yYaz = (t, cls) => { yMsg.textContent = t || ''; yMsg.className = 'msg' + (cls ? ' ' + cls : ''); };
  const kac = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';'), tarih = s => new Date(s).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }), mb = b => fmt(b / 1048576) + ' MB';
  let L = null;
  function yonetim() { const s = !!(D && D.sahip); yon.classList.toggle('hidden', !s); if (s) liste(); }
  async function liste() {
    try { L = await cagir('metraj_liste', {}); } catch (e) { yYaz('Kayıtlar alınamadı: ' + e.message, 'err'); return; }
    $('#yonSifreDurum').textContent = L.ayar.sifre_var ? `Şifre ${tarih(L.ayar.sifre_tarih)} tarihinde belirlendi.` : 'Şifre henüz belirlenmedi; siz belirleyene kadar sayfaya sizden başka kimse giremez.';
    $('#yonKayit').checked = L.ayar.kayit_acik; $('#yonYer').textContent = `${fmt(L.toplam, 0)} kayıt · alan ${mb(L.yer.db)} / ${mb(L.yer.tavan)}${L.yer.db > 0.85 * L.yer.tavan ? ' · dolmak üzere, dolunca çizimler saklanmaz' : ''}`;
    const bas = '<thead><tr><th>Tarih</th><th>Dosya</th><th>Yükleyen</th><th class="n">Boyut</th><th>Sonuç</th><th></th></tr></thead>';
    $('#yonListe').innerHTML = L.kayitlar.length ? bas + '<tbody>' + L.kayitlar.map((k, i) => { const o = k.ozet || {}, s = k.hata ? 'Okunamadı: ' + k.hata : [o.tur, o.oda ? o.oda + ' oda' : '', o.hata !== undefined ? o.hata + ' kontrol noktası' : ''].filter(Boolean).join(' · ') || 'sonuç gelmedi';
      return `<tr><td>${tarih(k.olusturma)}</td><td>${kac(k.ad)}</td><td>${k.oturum ? kac(k.oturum) + '. giriş' : 'siz'}</td><td class="n">${k.ham_boyut ? mb(k.ham_boyut) : ''}</td><td>${kac(s)}</td><td class="yonDug">${k.tamam ? `<button type="button" class="btn small primary" data-ac="${i}">Aç</button> <button type="button" class="btn small" data-indir="${i}">İndir</button> ` : `<small>${k.neden === 'dolu' ? 'yer dolu, çizim yok' : k.neden === 'buyuk' ? 'çok büyük, çizim yok' : 'yükleme yarım'}</small> `}<button type="button" class="btn small" data-sil="${i}">Sil</button></td></tr>`; }).join('') + '</tbody>' : '<tbody><tr><td>Henüz kayıt yok.</td></tr></tbody>';
  }
  $('#yonSifreForm').addEventListener('submit', async e => {
    e.preventDefault(); const i = $('#yonSifre'), s = i.value.trim(); if (s.length < 8) { yYaz('Şifre en az 8 karakter olsun.', 'err'); return; }
    try { const r = await cagir('metraj_sifre_belirle', { p_sifre: s }); if (!r.ok) { yYaz('Şifre 8 ile 72 karakter arasında olmalı.', 'err'); return; } i.value = ''; yYaz('Şifre kaydedildi. Arkadaşlarınız artık bu şifreyle girebilir.', 'ok'); liste(); } catch (er) { yYaz('Şifre kaydedilemedi: ' + er.message, 'err'); }
  });
  $('#yonKayit').addEventListener('change', async e => { const v = e.target.checked; try { await cagir('metraj_kayit_ayari', { p_acik: v }); D.kayit_acik = v; kayitNotu(); yYaz(v ? 'Kayıt açık: yüklenen projeler ve hata listeleri saklanır.' : 'Kayıt kapalı: yüklenen hiçbir şey saklanmaz, eski kayıtlar durur.', 'ok'); } catch (er) { e.target.checked = !v; yYaz('Değiştirilemedi: ' + er.message, 'err'); } });
  $('#yonYenile').addEventListener('click', () => { yYaz(''); liste(); });
  /** Kayıtlı çizimin parçalarını getirip birleştirir, sıkıştırılmışsa açar. */
  async function kayitDosyasi(k, ilerle) {
    const P = []; for (let i = 0; i < k.parca; i++) { ilerle(Math.round(i / k.parca * 100)); const r = await israrla('metraj_indir', { p_id: k.id, p_sira: i }), s = atob(String(r.veri).replace(/\s/g, '')), u = new Uint8Array(s.length); for (let j = 0; j < s.length; j++) u[j] = s.charCodeAt(j); P.push(u); }
    const blob = new Blob(P); return k.sikisik ? new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).blob() : blob;
  }
  $('#yonListe').addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b || !L) return; const k = L.kayitlar[+(b.dataset.ac || b.dataset.indir || b.dataset.sil)]; if (!k) return;
    if (b.dataset.sil !== undefined) { if (!confirm(`"${k.ad}" kaydı ve çizimi kalıcı olarak silinsin mi?`)) return; b.disabled = true; try { await cagir('metraj_sil', { p_id: k.id }); yYaz('Kayıt silindi.', 'ok'); } catch (er) { yYaz('Silinemedi: ' + er.message, 'err'); } liste(); return; }
    b.disabled = true; const eski = b.textContent, ac = b.dataset.ac !== undefined;
    try { const blob = await kayitDosyasi(k, y => { b.textContent = '%' + y; });
      if (ac) { const f = new File([blob], k.ad); kayittan.add(f); yYaz(''); document.dispatchEvent(new CustomEvent('metraj:ac', { detail: { dosyalar: [f] } })); }
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = k.ad; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); } } catch (er) { yYaz((ac ? 'Açılamadı: ' : 'İndirilemedi: ') + er.message, 'err'); }
    b.textContent = eski; b.disabled = false;
  });
  kontrol();
})();
