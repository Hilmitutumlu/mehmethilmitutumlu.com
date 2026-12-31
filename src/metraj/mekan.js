/* mekan.js : çizimin görünüşleri (pafta, başlık, kat), adsız mekânlar, küçük boşluklar, yaysız kapılar.
 * core.js yardımcılarını kur() ile alır; tarayıcıda window.MetrajMekan, Node'da module.exports. */
(function (root, factory) { const M = factory(); if (typeof module === 'object' && module.exports) module.exports = M; root.MetrajMekan = M; })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  let Y = {}; // core yardımcıları
  const kur = y => { Y = y; };

  // ---------------- görünüş başlıkları ----------------
  /** Not cümlesi mi ("OTOPARK KOLON, AKS VE ÖLÇÜLERİ STATİK PROJEDE DETAYLANDIRILACAKTIR."): yükleme bağlanan yazı ne başlıktır ne oda adı. */
  function cumleMi(t) {
    const n = Y.norm(String(t || '')).replace(/\s+/g, ' ').trim(); if (n.length < 12) return false;
    if (/[A-Z]{2,}(ACAKTIR|ECEKTIR|MALIDIR|MELIDIR|MAKTADIR|MEKTEDIR|MISTIR|MUSTUR|ILMEZ|ILMAZ|ILIR|ILACAK|ILECEK|INIZ|UNUZ)\s*[.!)]*$/.test(n)) return true;
    const k = n.split(' ').length;
    return k >= 5 && (/(SARTTIR|MECBURIDIR|ZORUNLUDUR|GEREKLIDIR|GEREKMEKTEDIR|YASAKTIR|ESASTIR|VARDIR|YOKTUR|AITTIR|DEGILDIR|ICINDIR|UYGUNDUR|EDER|EDILIR|YAPILIR|OLUNUR|OLUR)\s*[.!)]*(\s|$)/.test(n) || (k >= 9 && /[A-Z]{3,}\.\s+[A-Z]/.test(n)));
  }
  const SIRA_BIR = ['', 'BIRINCI', 'IKINCI', 'UCUNCU', 'DORDUNCU', 'BESINCI', 'ALTINCI', 'YEDINCI', 'SEKIZINCI', 'DOKUZUNCU'], SIRA_ON = ['', 'ON', 'YIRMI', 'OTUZ', 'KIRK'], SIRA_ONCU = ['', 'ONUNCU', 'YIRMINCI', 'OTUZUNCU', 'KIRKINCI'];
  /** Yazıyla sıra sayıları ("DOKUZUNCU", "ON İKİNCİ", "ONİKİNCİ", "YİRMİNCİ") → sayı; uzun olan önce denenir. */
  const SIRALAR = (() => { const L = []; for (let i = 1; i < 50; i++) { const b = i % 10, o = i / 10 | 0; L.push([i, b ? (o ? SIRA_ON[o] + '\\s*' : '') + SIRA_BIR[b] : SIRA_ONCU[o]]); } return L.sort((a, b) => b[1].length - a[1].length).map(([i, r]) => ({ i, rx: new RegExp('(^|[\\s.,(])(' + r + ')(?=\\s*(VE\\s|,|NORMAL\\s*|TIP\\s*)?.{0,40}KAT)') })); })();
  /** Başlığın türü: plan, kesit, gorunus, cati, vaziyet, yangin, detay, tesisat; başlık değilse null. */
  function baslikTuru(title) {
    const n = Y.norm(String(title || ''));
    if (!n || cumleMi(n)) return null;
    if (/YANGIN\s*(TAHLIYE|KACIS)|TAHLIYE PLANI|KACIS PLANI|YANGIN PLAN|EVACUATION/.test(n)) return 'yangin';
    if (/VAZIYET|YERLESIM PLANI|APLIKASYON|HAFRIYAT PLANI|SITE PLAN|CEVRE DUZENLEME|PEYZAJ PLANI/.test(n) && !/KAT YERLESIM/.test(n)) return 'vaziyet';
    if (/ELEKTRIK|AYDINLATMA|PRIZ PLANI|ZAYIF AKIM|SIHHI TESISAT|TEMIZ SU|PIS SU|ISITMA|KALORIFER|DOGALGAZ|HAVALANDIRMA PLANI|SPRINKLER|YANGIN SONDURME|MEKANIK TESISAT/.test(n)) return 'tesisat';
    if (/KESIT|SECTION/.test(n) && !/KAT PLANI/.test(n)) return 'kesit';
    if (/GORUNUS|CEPHE|ELEVATION|FACADE/.test(n) && !/PLAN/.test(n)) return 'gorunus';
    if (/DETAY|DETAIL|BUYUTME|ISLAK HACIM/.test(n) && !/KAT PLANI/.test(n)) return 'detay';
    // tavan planı aynı katın odalarını ikinci kez çizer; 1/25 ve daha büyük ölçekli plan (su deposu, wc) bir yerin büyütülmüş detayıdır: ikisi de kat değildir
    if (/(ASMA )?TAVAN (KAPLAMA |AYDINLATMA )?PLAN|CEILING PLAN/.test(n)) return 'tavan';
    if (/PLAN/.test(n) && /(^|[^\d])1\s*[\/:]\s*(1|2|5|10|20|25)(?![\d.,])/.test(n) && !/KAT PLANI/.test(n)) return 'detay';
    if (/CATI PLANI|CATI ORTU|ROOF PLAN/.test(n) && !/CATI KAT|CATI ARASI KAT/.test(n)) return 'cati';
    if (/PLAN|FLOOR/.test(n)) return 'plan';
    return null;
  }
  const NOT_BASLIK = /^NOT\b|NOT\s*:|ESAS|ALINACAK|MALZEME/;
  const BASLIK_RX = /PLAN|KESIT|GORUNUS|CEPHE|SECTION|ELEVATION|FACADE|DETAY|DETAIL|VAZIYET|APLIKASYON/;
  const CIPLAK_KESIT = /^(KESIT|KESITI|SECTION)$/;
  const KATLI = /KAT|BODRUM|ZEMIN|CATI|NORMAL|ASMA|FLOOR|OTOPARK PLAN/;

  /** Başlıktaki katlar: "2.,3. KAT PLANI" → ['2','3']; bodrum 'B1','B2'; zemin 'Z'; asma 'A'; çatı katı 'C'; normal kat 'N'. */
  function katlar(title) {
    const n = Y.norm(String(title || '').split('\n')[0]).replace(/OLCEK.*$/, '').replace(/\d+\s*[\/\\:]\s*\d+/g, ' ');
    const out = [];
    const ekle = k => { if (!out.includes(k)) out.push(k); };
    let m;
    if (/BODRUM|BASEMENT/.test(n)) { m = n.match(/(-?\d)\s*\.?\s*(?:VE\s*(\d)\s*\.?\s*)?BODRUM/); if (m) { ekle('B' + Math.abs(+m[1])); if (m[2]) ekle('B' + m[2]); } else ekle('B1'); }
    if (/ZEMIN|GROUND/.test(n)) ekle('Z');
    if (/ASMA ?KAT|MEZZANINE/.test(n) || /^ASMA$/.test(n.trim())) ekle('A');
    if (/CATI (ARASI |KATI |KAT )|CATI KAT/.test(n) || /ATTIC/.test(n)) ekle('C');
    if (!/BODRUM/.test(n)) {
      { let q = n; const bul = []; for (const o of SIRALAR) { const u = q.match(o.rx); if (!u) continue; bul.push(o.i); q = q.replace(u[2], ' '); } bul.sort((a, b) => a - b).forEach(i => ekle(String(i))); }
      // "1.2.3. KAT", "2.,3. KAT", "1-5. KATLAR", "2 VE 3. KAT"
      m = n.match(/((?:\d{1,2}\s*\.?\s*(?:[-,&]|VE|\s)?\s*)+)(?:NORMAL\s*)?KAT/);
      if (m) { const ar = m[1].match(/(\d{1,2})\s*\.?\s*-\s*(\d{1,2})/); if (ar && +ar[2] > +ar[1] && +ar[2] - +ar[1] < 40) for (let i = +ar[1]; i <= +ar[2]; i++) ekle(String(i)); else (m[1].match(/\d{1,2}/g) || []).forEach(x => { if (+x < 60) ekle(String(+x)); }); }
    }
    if (!out.length && /NORMAL KAT|TIP KAT|TYPICAL/.test(n)) ekle('N');
    return out;
  }

  /** Planın katları: başlığından; "OTOPARK PLANI" başlığında kat yazmaz, kotu sıfırın altındaysa bodrumdur. */
  const planKatlari = p => { if (p.katOku) return p.katOku; const k = katlar(p.title || ''); return !k.length && /OTOPARK PLAN/.test(Y.norm(p.title || '')) && p.kot < -1 ? ['B1'] : k; };
  /** Antetteki kat adedi: "B+Z+4 KAT", "Z+1", "(-2)+(-1)+ZEMİN+ 2 KAT", "3 KAT (B+Z+1)", "BODRUMSUZ ZEMİN + 1 KAT" → { bodrum, zemin, normal, asma, cati, toplam } ya da null. */
  function katAdediCoz(s) {
    let n = Y.norm(String(s || '')).replace(/^[\s:=.\-]+(?=[A-Z(])/, '').replace(/BODRUMSUZ/g, ' ').replace(/ADET/g, ' ').replace(/\s+/g, ' ').trim(); if (!n || n.length > 60) return null;
    { const m = n.match(/\(([^()]*\+[^()]*)\)/); if (m && !/\+/.test(n.replace(m[0], ''))) n = m[1]; }
    const o = { bodrum: 0, zemin: 0, normal: 0, asma: 0, cati: 0, toplam: 0 }, T = n.split('+').map(t => t.replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean); if (!T.length) return null;
    for (const t of T) { let m;
      if (/^-\s?\d$/.test(t)) o.bodrum++;
      else if ((m = t.match(/^(\d{0,2})\s?(\.?)\s?(B|BOD|BODRUM)\.?( ?KAT(I|LAR)?)?$/))) o.bodrum += m[1] && !m[2] ? +m[1] : 1;
      else if (/^(Z|ZEMIN)\.?( ?KAT(I)?)?$/.test(t)) o.zemin = 1;
      else if (/^(A|ASMA)\.?( ?KAT(I)?)?$/.test(t)) o.asma = 1;
      else if (/^(C|CATI|C\.?K|CATI ARASI|TERAS)\.?( ?KAT(I)?)?$/.test(t)) o.cati = 1;
      else if ((m = t.match(/^(\d{1,2})\s?(\.?)\s?(N|NORMAL)?\.?( ?KAT(LI|LAR)?)?$/))) { if (T.length === 1 && !m[2] && !m[3]) o.toplam = +m[1]; else if (m[2]) o.normal = Math.max(o.normal, +m[1]); else o.normal += +m[1]; }
      else return null; }
    if (o.normal > 80 || o.toplam > 90 || !(o.zemin || o.toplam || o.bodrum || o.normal)) return null; if (!o.toplam) o.toplam = o.bodrum + o.zemin + o.normal + o.asma + o.cati; else o.yalnizToplam = true;
    o.ad = o.yalnizToplam ? o.toplam + ' kat' : [o.bodrum ? (o.bodrum > 1 ? o.bodrum : '') + 'B' : '', o.zemin ? 'Z' : '', o.asma ? 'A' : '', o.normal || '', o.cati ? 'Ç' : ''].filter(Boolean).join('+'); return o;
  }
  const KAT_ADEDI_RX = /^(BINA(NIN)? |INSAAT |YAPI |TOPLAM )?KAT (ADED|ADET|SAYI)[A-Z]*\s*[:=]?\s*/;
  /** Antetlerdeki "KAT ADEDİ" satırları: ad ya aynı yazıda ya da aynı satırın sağındadır. Dönüş: [{ p, yazi, ...katAdediCoz }] */
  function katAdedi(texts) {
    const out = [], N = texts.map(t => { const s = String(t.text || ''); return s.length < 120 && /KAT|kat|Kat/.test(s) ? Y.norm(s.split('\n')[0]).replace(/\s+/g, ' ').trim() : ''; });
    texts.forEach((t, i) => { if (!N[i] || !KAT_ADEDI_RX.test(N[i])) return; const h = Math.max(t.h || 0, 0.05), kendi = N[i].replace(KAT_ADEDI_RX, ''); let c = kendi ? katAdediCoz(kendi) : null, y = c ? kendi : '';
      if (!c && !kendi) { const S = texts.filter(o => o !== t && Math.abs(o.p.y - t.p.y) < h * 1.3 && o.p.x > t.p.x + h && o.p.x - t.p.x < h * 60 && String(o.text).length < 60).sort((a, b) => a.p.x - b.p.x).slice(0, 3); for (const o of S) { c = katAdediCoz(String(o.text).split('\n')[0]); if (c) { y = String(o.text).split('\n')[0].trim(); break; } if (/[A-Za-z]{4}/.test(String(o.text)) && !/kat/i.test(String(o.text))) break; } }
      if (c) out.push(Object.assign({ p: t.p, h, yazi: y }, c)); });
    return out;
  }
  /** Aynı bloğun iki paftasında da "ZEMİN KAT PLANI" yazıyorsa ve biri ±0,00 dolayında, öbürü 2 m'den derindeyse derindeki bodrumdur. Dönüş: düzeltilen planlar */
  function bodrumAdi(plans) {
    const out = []; for (const p of plans) { if (p.katOku || p.kot === null || p.kot === undefined || p.kot > -2) continue; const k = katlar(p.title || ''); if (k.length !== 1 || k[0] !== 'Z') continue;
      if (plans.some(q => q !== p && (q.blok || '') === (p.blok || '') && katlar(q.title || '').join() === 'Z' && q.kot > -1.6 && q.kot < 2.5 && q.kot - p.kot > 2)) { p.katOku = ['B1']; out.push(p); } }
    return out;
  }
  const KOT_BAS = /^\s*(%%P|±|\+|-)?\s*(\d{1,2}[.,]\d{2})(?!\d)(.*)$/;
  /** "+3.97 1.KAT(1166.00)", "+3.70 (1K.K.)", "+0.50 (SBK)", "-3.80 B.KAT": kot yazısının yanındaki kat adı → kat anahtarı (Z, 1, B1, C, S: saçak). */
  function kotKati(ek) {
    const n = Y.norm(String(ek || '')).replace(/\(?\+?\d{3,4}[.,]?\d*\)?/g, ' '); let m;
    if (/M\.?\s*K\b|MAKINE|KUYU|PENCERE|LENTO|KIRIS|PARAPET|DENIZLIK|TAVAN ALT|YOL|TRETUVAR|KALDIRIM|ARAZI|TABII|ZEMIN KOTU|BAHCE|HAVUZ/.test(n) && !/KAT/.test(n)) return null;
    if (/C(ATI)?\.?\s*M\.?\s*K/.test(n)) return null;
    if (/S\.?\s*B\.?\s*K|SU ?BASMAN/.test(n)) return 'Z';
    if ((m = n.match(/(-?)\s*(\d)?\s*\.?\s*B(ODRUM)?\s*\.?\s*K(AT|\.|\b)/))) return 'B' + (m[2] || '1');
    if ((m = n.match(/-\s*(\d)\s*\.?\s*K(AT|\.?\s*K)/))) return 'B' + m[1];
    if ((m = n.match(/(\d{1,2})\s*\.?\s*(NORMAL\s*|N\.?\s*)?K(AT|\.?\s*K)/))) return String(+m[1]);
    if (/ZEMIN\s*KAT|(^|[^A-Z])Z\s*\.?\s*K(AT|\.|\b)|S\.?\s*B\.?\s*K|SU ?BASMAN/.test(n)) return 'Z';
    if (/ASMA\s*KAT|(^|[^A-Z])A\s*\.\s*K(AT|\b)/.test(n)) return 'A';
    if (/(CATI|(^|[^A-Z])C)\s*\.?\s*(ARASI\s*)?K(AT|\.|\b)/.test(n)) return 'C';
    if (/SACAK|TERAS|CATI (DOSEME|KOTU)/.test(n)) return 'S';
    return null;
  }
  /** Kesit ve görünüşlerdeki kot sütunları: yazının çizimdeki yüksekliği ile yazdığı kot birlikte artar (y − kot sabit). En az üç ayrı kotta
   *  tutan yazı kümesi kesit ya da görünüştür. Dönüş: [{ x0, x1, y0, y1, olcek, L: [{ v, kat, n }] }] (kotlar küçükten büyüğe, tekilleştirilmiş). */
  function kotSutunlari(texts) {
    const K = []; for (const t of texts) { if (!t.p) continue; const s = Y.norm(String(t.text).split('\n')[0]).trim(), m = s.match(KOT_BAS); if (!m) continue; if (!m[1] && !/^0[.,]00/.test(m[2]) && !(m[3] && kotKati(m[3]))) continue; if (/M2|M²|CM|\/|X/.test(m[3].slice(0, 6))) continue;
      const v = (m[1] === '-' ? -1 : 1) * +m[2].replace(',', '.'); const rt = Math.round((t.rot || 0) / 2) * 2 % 360, a = (t.rot || 0) * Math.PI / 180, dn = Math.abs(rt) < 3 || Math.abs(Math.abs(rt) - 360) < 3; // yan ya da eğik çizilmiş kesit: yazının yönüne göre döndürülür
      K.push({ v, x: dn ? t.p.x : t.p.x * Math.cos(a) + t.p.y * Math.sin(a), y: dn ? t.p.y : -t.p.x * Math.sin(a) + t.p.y * Math.cos(a), gx: t.p.x, gy: t.p.y, rt: dn ? 0 : (rt + 360) % 360, kat: kotKati(m[3]), h: t.h || 0.1 }); }
    const out = [], kul = new Set();
    for (const olcek of [1, 2, 0.5]) {
      const g = new Map(); K.forEach((k, i) => { if (kul.has(i)) return; const c = k.y - k.v * olcek, a = Math.floor(c / 0.6); for (const q of [a + ':' + k.rt, (a + 1) + ':' + k.rt]) { let l = g.get(q); if (!l) g.set(q, l = []); l.push(i); } });
      const aday = []; for (const l of g.values()) { if (l.length < 3) continue; l.sort((a, b) => K[a].x - K[b].x); let s = [l[0]]; const bit = () => { if (new Set(s.map(i => Math.round(K[i].v * 5))).size >= 3) aday.push(s); }; for (let i = 1; i < l.length; i++) { if (K[l[i]].x - K[l[i - 1]].x > 28) { bit(); s = []; } s.push(l[i]); } bit(); }
      aday.sort((a, b) => new Set(b.map(i => Math.round(K[i].v * 5))).size - new Set(a.map(i => Math.round(K[i].v * 5))).size || b.length - a.length);
      for (const s0 of aday) { const s = s0.filter(i => !kul.has(i)); const say = new Set(s.map(i => Math.round(K[i].v * 5))).size; if (say < (olcek === 1 ? 3 : 4)) continue;
        // aralık en az 2,4 m olmalı (kapı detayı, merdiven basamak kotları değil)
        const vs = s.map(i => K[i].v); if (Math.max(...vs) - Math.min(...vs) < 2.4) continue; s.forEach(i => kul.add(i));
        const L = []; for (const i of s.slice().sort((a, b) => K[a].v - K[b].v)) { const e = L[L.length - 1]; if (e && Math.abs(e.v - K[i].v) < 0.015) { e.n++; if (K[i].kat) e.kat = e.kat || K[i].kat; } else L.push({ v: +K[i].v.toFixed(2), kat: K[i].kat, n: 1 }); }
        { const cs = s.map(i => K[i].y - K[i].v * olcek).sort((a, b) => a - b); s.c = cs[cs.length >> 1]; }
        out.push({ olcek, rt: K[s[0]].rt, c: s.c, x0: Math.min(...s.map(i => K[i].gx)), x1: Math.max(...s.map(i => K[i].gx)), y0: Math.min(...s.map(i => K[i].gy)), y1: Math.max(...s.map(i => K[i].gy)), L, say: s.length }); } }
    return out;
  }
  // ---------------- görünüşlerden pencere ve kapı yükseklikleri ----------------
  /** Cephe görünüşlerindeki pencere ve kapı dikdörtgenleri: [{ ad, m (orta x), w, h, alt, ust }] – alt ve ust kot (m). */
  function gorunusAciklik(prims, basliklar, sut) {
    const out = []; const kutu = p => { const q = p.t === 'seg' ? [p.a, p.b] : p.pts; if (!q || !q.length) return null; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const t of q) { if (t.x < x0) x0 = t.x; if (t.x > x1) x1 = t.x; if (t.y < y0) y0 = t.y; if (t.y > y1) y1 = t.y; } return { x0, y0, x1, y1 }; };
    const BG = basliklar.filter(t => baslikTuru(String(t.text).split('\n')[0]) === 'gorunus' && !/DUVARI|DETAY|KAPI|PENCERE|TEFRIS|MOBILYA/.test(Y.norm(t.text)) && Math.abs(((t.rot || 0) + 360) % 360) < 3);
    if (!BG.length || !sut.length) return out; const S1 = sut.filter(s => s.rt === 0); if (!S1.length) return out;
    const kb = []; prims.forEach((p, i) => { if (p.t === 'text' || p.t === 'dim' || p.t === 'hatch') return; const b = kutu(p); if (!b) return; const w = Math.max(b.x1 - b.x0, b.y1 - b.y0); if (w > 60 || w < 0.02) return; b.i = i; kb.push(b); });
    // görünüş başlıklarının üstündeki ve yanındaki çizim; yan yana görünüşler birbirine değse de sorun olmaz, eşleme yerden yapılır
    const uye = new Set(); for (const t of BG) { const L = kb.filter(b => b.x1 > t.p.x - 35 && b.x0 < t.p.x + 45 && b.y1 > t.p.y - 25 && b.y0 < t.p.y + 32); if (L.length < 20) continue; let en = null; for (const c of Y.clusterBoxes(L, 0.35)) { const w = c.x1 - c.x0, h = c.y1 - c.y0; if (w < 4 || h < 2.5 || w * h < 15 || c.members.length < 20) continue; const d = Math.hypot(Math.max(c.x0 - t.p.x - 1, 0, t.p.x - c.x1), t.p.y < c.y0 ? c.y0 - t.p.y : t.p.y > c.y1 ? (t.p.y - c.y1) * 1.5 : 0); if (d > 9) continue; if (!en || d < en.d) en = { d, c }; } if (en) for (const m of en.c.members) uye.add(L[m].i); }
    if (!uye.size) return out;
    // dikdörtgenin kotu: aynı yükseklikteki, en yakın kot sütunundan
    const kotu = (x, y0, y1) => { let en = null; for (const q of S1) { if (y0 < q.y0 - 4 || y1 > q.y1 + 4) continue; const d = Math.max(q.x0 - x, 0, x - q.x1) + Math.max(q.y0 - y0, 0, y1 - q.y1) * 2 - Math.min(3, q.say * 0.1); if (d < 40 && (!en || d < en.d)) en = { q, d }; } return en && en.q; };
    const D = [], Yt = [], R = []; const ekle = (a, b) => { const w = Math.abs(a.x - b.x), h = Math.abs(a.y - b.y); if (h < 0.012 && w >= 0.25) Yt.push({ y: (a.y + b.y) / 2, x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x) }); else if (w < 0.012 && h >= 0.25) D.push({ x: (a.x + b.x) / 2, y0: Math.min(a.y, b.y), y1: Math.max(a.y, b.y) }); };
    for (const m of uye) { const p = prims[m]; if (p.t === 'seg') ekle(p.a, p.b); else if (p.t === 'poly') { const q = p.closed ? p.pts.concat([p.pts[0]]) : p.pts; if (q.length > 80) continue; for (let i = 0; i + 1 < q.length; i++) ekle(q[i], q[i + 1]); } }
    const yk = new Map(); for (const h of Yt) { const k = Math.round(h.y / 0.02); for (const q of [k - 1, k, k + 1]) { let l = yk.get(q); if (!l) yk.set(q, l = []); l.push(h); } }
    const kapsar = (y, x0, x1) => { const l = (yk.get(Math.round(y / 0.02)) || []).filter(h => h.x1 > x0 - 0.02 && h.x0 < x1 + 0.02).sort((a, b) => a.x0 - b.x0); let q = x0, tam = false; for (const h of l) { if (Math.abs(h.x0 - x0) < 0.03 && Math.abs(h.x1 - x1) < 0.03) tam = true; if (h.x0 <= q + 0.03) q = Math.max(q, h.x1); } return tam ? 2 : q >= x1 - 0.03 ? 1 : 0; };
    const dg = new Map(); for (const d of D) { const k = Math.round(d.y0 / 0.03) + ',' + Math.round(d.y1 / 0.03); let l = dg.get(k); if (!l) dg.set(k, l = []); l.push(d); }
    for (let l of dg.values()) { l.sort((a, b) => a.x - b.x); l = l.filter((d, i) => !i || d.x - l[i - 1].x > 0.008); const ks = kotu(l[0].x, l[0].y0, l[0].y1); if (!ks) continue; const O = ks.olcek; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < Math.min(l.length, i + 14); j++) { const w = (l[j].x - l[i].x) / O, h = (l[i].y1 - l[i].y0) / O; if (w < 0.35) continue; if (w > 6.5 || h < 0.35 || h > 3.6) break; const u = kapsar(l[i].y1, l[i].x, l[j].x), a = kapsar(l[i].y0, l[i].x, l[j].x); if (!u || !a) break; if (u + a === 4 || j === i + 1) R.push({ ks, x0: l[i].x, x1: l[j].x, y0: l[i].y0, y1: l[i].y1, w, h }); } }
    // içteki kanat ve kayıt çizgileri atılır, en dıştaki pencere çerçevesi kalır; içinde ayrı pencereler olan pano pencere değildir
    const ic = (a, b) => a !== b && a.x0 >= b.x0 - 0.01 && a.x1 <= b.x1 + 0.01 && a.y0 >= b.y0 - 0.01 && a.y1 <= b.y1 + 0.01 && a.w * a.h < b.w * b.h * 0.995;
    R.sort((a, b) => a.x0 - b.x0); const yakin = r => { const o2 = []; let i = 0, n = R.length; while (i < n) { const m = (i + n) >> 1; if (R[m].x0 < r.x0 - 7) i = m + 1; else n = m; } for (; i < R.length && R[i].x0 <= r.x1; i++) o2.push(R[i]); return o2; };
    const pano = new Set(); for (const r of R) { const q = yakin(r).filter(x => ic(x, r) && x.x0 - r.x0 > 0.22 && r.x1 - x.x1 > 0.22 && x.y0 - r.y0 > 0.22); if (q.length && (r.w > 3.2 || q.some((x, i) => q.some((y, j) => j > i && (y.x0 > x.x1 + 0.2 || x.x0 > y.x1 + 0.2))))) pano.add(r); }
    const kal = R.filter(r => !pano.has(r)), atla = new Set(); for (const r of kal) for (const q of yakin(r)) { if (q === r || pano.has(q) || atla.has(q)) continue; if (ic(r, q)) { atla.add(r); break; } if (Math.abs(q.x0 - r.x0) < 0.03 && Math.abs(q.x1 - r.x1) < 0.03 && Math.abs(q.y0 - r.y0) < 0.03 && Math.abs(q.y1 - r.y1) < 0.03 && R.indexOf(q) < R.indexOf(r)) { atla.add(r); break; } }
    for (const r of kal) { if (atla.has(r)) continue; const ks = r.ks, k = y => (y - ks.c) / ks.olcek; const b = BG.map(t => ({ t, d: Math.abs(t.p.x - (r.x0 + r.x1) / 2) + (t.p.y < r.y0 ? r.y0 - t.p.y : 40) })).sort((x, y) => x.d - y.d)[0]; out.push({ m: (r.x0 + r.x1) / 2 / ks.olcek, x: (r.x0 + r.x1) / 2, y: r.y0, w: r.w, h: r.h, alt: +k(r.y0).toFixed(3), ust: +k(r.y1).toFixed(3), O: ks.olcek, c: ks.c, ad: String(b.t.text).split('\n')[0].trim() }); }
    return out;
  }
  /** Görünüşlerdeki pencere ve kapıları plandaki açıklıklarla yerlerine göre eşler; yüksekliği yazılmamış açıklığa görünüşteki yüksekliği verir.
   *  Dönüş: { es: eşlenen, yaz: yüksekliği görünüşten alınan, fark: [yazısı görünüşle tutmayan] } */
  function gorunustenYukseklik(o) {
    const { plans, windows, doors, walls, rooms, gor } = o, sonuc = { es: 0, yaz: 0, fark: [], yok: [], gor: 0 }; if (!gor.length) return sonuc;
    const adlar = new Set();
    for (const pl of plans) {
      const kot = pl.kotPair ? Math.max(...pl.kotPair) : pl.kot; if (kot === null || kot === undefined || !pl.bbox) continue; const H = pl.H || 3; const b = pl.bbox;
      const icinde = q => q.x > b.x0 - 2.5 && q.x < b.x1 + 2.5 && q.y > b.y0 - 2.5 && q.y < b.y1 + 2.5; const RM = rooms.filter(r => r.plan === pl.id || (r.pts && r.pts.length && icinde(r.pts[0])));
      const odada = q => RM.some(r => r.pts && Y.inPoly(q, r.pts));
      // dış yüzdeki açıklıklar: duvar doğrultusu ve dışarı bakan yön
      const A = []; for (const [L, tip] of [[windows, 'p'], [doors, 'k']]) for (const w of L) { if (!w.mid || !(w.w > 0.3) || !icinde(w.mid)) continue; let ux, uy; const pc = w.wall !== undefined && walls[w.wall]; if (pc) { const l = pc.len || 1; ux = (pc.b.x - pc.a.x) / l; uy = (pc.b.y - pc.a.y) / l; } else if (w.quad && w.quad.length >= 2) { const l = Math.hypot(w.quad[1].x - w.quad[0].x, w.quad[1].y - w.quad[0].y) || 1; ux = (w.quad[1].x - w.quad[0].x) / l; uy = (w.quad[1].y - w.quad[0].y) / l; } else continue;
        const nx = -uy, ny = ux; let y1 = 0, y2 = 0; for (const d of [0.35, 0.6, 1]) { if (odada({ x: w.mid.x + nx * d, y: w.mid.y + ny * d })) y1++; if (odada({ x: w.mid.x - nx * d, y: w.mid.y - ny * d })) y2++; } if ((y1 > 0) === (y2 > 0)) { if (!w.dis) continue; }
        const s = y1 > 0 ? -1 : 1; A.push({ w, tip, nx: nx * s, ny: ny * s }); }
      if (!A.length) continue;
      const alt0 = kot - 0.35, ust0 = kot + H - 0.05;
      const R = gor.filter(r => r.alt > alt0 && r.alt < ust0 - 0.3 && r.ust < ust0 + 0.6); if (!R.length) continue;
      for (const a0 of [0, 90, 180, 270]) { const c = Math.cos(a0 * Math.PI / 180), s = Math.sin(a0 * Math.PI / 180); const Q = A.filter(a => a.nx * c + a.ny * s > 0.96); if (!Q.length) continue; let en = null; // dışarı bakan yön (c,s); karşıdan bakan için sağ taraf (-s, c)
        const u = a => -s * a.w.mid.x + c * a.w.mid.y; for (const ay of [1, -1]) { const oy = new Map(); for (const a of Q) for (const r of R) { if (Math.abs(a.w.w - r.w) > 0.07 + 0.02 * r.w || (a.tip === 'k' && r.alt > kot + 0.4)) continue; const d = r.m - ay * u(a), k = Math.round(d / 0.12) + '|' + Math.round(r.c); const k0 = Math.round(d / 0.12); for (const z of [k0 - 1, k0, k0 + 1]) { const kk = z + '|' + Math.round(r.c); let e = oy.get(kk); if (!e) oy.set(kk, e = []); e.push({ a, r, d }); } }
          for (const l of oy.values()) { if (l.length < 1 || (en && l.length + 1.1 < en.sk)) continue; const ka = new Set(), kr = new Set(), P = []; const md = l.map(e => e.d).sort((x, y) => x - y)[l.length >> 1]; for (const e of l.slice().sort((x, y) => Math.abs(x.d - md) - Math.abs(y.d - md))) { if (ka.has(e.a) || kr.has(e.r)) continue; ka.add(e.a); kr.add(e.r); P.push(e); } const oran = P.length / Q.length; const sk = P.length + oran - (ay < 0 ? 0.6 : 0); if (!en || sk > en.sk) en = { sk, P, oran, Q, ay }; } }
        if (!en || !en.P.length) continue; const n = en.P.length; if (!((n >= 3 && en.oran >= 0.4) || (n === 2 && en.oran >= 0.6))) continue;
        if (n >= 3 && en.oran >= 0.6 && en.oran < 1) { const ka = new Set(en.P.map(e => e.a)); for (const a of Q) if (a.tip === 'p' && !ka.has(a)) sonuc.yok.push({ w: a.w, plan: pl, ad: en.P[0].r.ad }); }
        for (const e of en.P) { adlar.add(e.r.ad); (e.a.g = e.a.g || []).push({ r: e.r, n, ad: e.r.ad }); } }
      // parapet yüksekliği ancak kot doğrulanınca yazılır: aynı katta en az bir balkon kapısı (2,05 m'den yüksek açıklık) görünüşte döşeme kotuna oturmalı
      const kotDogru = A.some(a => (a.g || []).some(g => g.r.h >= 2.05 && Math.abs(g.r.alt - kot) <= 0.25));
      for (const a of A) { const l = (a.g || []).sort((x, y) => y.n - x.n); if (!l.length) continue; sonuc.es++; const r = l[0].r, w = a.w, sill = Math.max(0, r.alt - kot); const h = +r.h.toFixed(3); w.gorH = h; if (kotDogru) w.gorSill = +sill.toFixed(3); w.gorAd = l[0].ad;
        if (!(w.h > 0)) { w.h = Math.round(h * 100) / 100; w.hKaynak = 'görünüşten: ' + l[0].ad; if (kotDogru && a.tip === 'p' && w.sill == null) w.sill = +sill.toFixed(2); sonuc.yaz++; } else { if (kotDogru && a.tip === 'p' && w.sill == null && Math.abs(w.h - h) < 0.08) w.sill = +sill.toFixed(2); if (Math.abs(w.h - h) > 0.08) sonuc.fark.push({ w, h, ad: l[0].ad, plan: pl }); } }
      // yeri eşleşmeyen ama aynı genişlikteki pencereler görünüşte hep aynı yükseklikteyse o yükseklik
      const RK = R.filter(r => r.alt > kot + 0.25); for (const a of A) { const w = a.w; if (w.h > 0 || a.tip !== 'p') continue; const E = A.filter(q => q.tip === 'p' && q.w.gorH && Math.abs(q.w.w - w.w) < 0.05).map(q => ({ h: q.w.gorH, s: q.w.gorSill })); const F = E.length ? E : RK.filter(r => Math.abs(r.w - w.w) < 0.04).map(r => ({ h: r.h, s: r.alt - kot })); if (F.length < (E.length ? 1 : 2)) continue; const hs = F.map(f => f.h).sort((x, y) => x - y), m = hs[hs.length >> 1]; if (F.filter(f => Math.abs(f.h - m) < 0.06).length < 0.8 * F.length) continue; w.h = Math.round(m * 100) / 100; if (kotDogru && w.sill == null) w.sill = +F.map(f => f.s).sort((x, y) => x - y)[F.length >> 1].toFixed(2); w.hKaynak = 'görünüşteki aynı genişlikte pencereden'; sonuc.yaz++; }
    }
    sonuc.gor = adlar.size; return sonuc;
  }
  const KAT_SIRA = k => k === 'Z' ? 0 : /^B/.test(k) ? -(+k.slice(1) || 1) : k === 'A' ? 0.5 : k === 'C' ? 900 : k === 'S' ? 950 : k === 'N' ? 1.01 : +k;
  /** Kat yüksekliği: kesit ve görünüşlerdeki kot sütunlarından. Planın kendi kotu kesitte de varsa ona, yoksa kesitte kat adıyla yazılmış
   *  kota ("+3.70 1.KAT") uyulur; yükseklik bir üst katın kotuna kadardır. Dönüş: değişen plan sayısı. plans: { title, prefix, kot, kotPair, H, Hsrc, katlar? } */
  function katYuksekligi(plans, sut, fk, sbk) {
    if (!sut.length || !plans.length) return 0;
    const SE = new Map(); // kot → { n, sutun sayısı }
    const iyi = sut.filter(s => s.L.length >= 4 || s.say >= 6); const S = iyi.length ? iyi : sut;
    for (const s of S) for (const l of s.L) { const k = l.v.toFixed(2); const e = SE.get(k) || { v: l.v, n: 0, s: 0 }; e.n += l.n; e.s++; SE.set(k, e); }
    const K = [...SE.values()].sort((a, b) => a.v - b.v), var0 = v => K.find(e => Math.abs(e.v - v) < 0.021) || null, enN = Math.max(...K.map(e => e.n));
    // kat adıyla yazılmış kotlar
    const ad = {}; for (const s of S) for (const l of s.L) if (l.kat) { const m = ad[l.kat] = ad[l.kat] || new Map(); const k = l.v.toFixed(2); m.set(k, (m.get(k) || 0) + l.n); }
    const katKot = {}; for (const k in ad) katKot[k] = +[...ad[k].entries()].sort((a, b) => b[1] - a[1])[0][0];
    const nmK = { B: 'B1', Z: 'Z', A: 'A', C: 'C', N: 'N' };
    const P = plans.map(p => { const ks = planKatlari(p); if (!ks.length && p.prefix) { const q = nmK[p.prefix] || (/^\d{1,2}$/.test(p.prefix) ? String(+p.prefix) : /^B\d$/.test(p.prefix) ? p.prefix : null); if (q) ks.push(q); } return { p, ks, k: ks[0] || null, taban: null, src: '' }; });
    // planın kendi kotu: kesitte de görülmeli; iki ayrı katta aynı kot varsa (denizlik, kapı kotu okunmuş) güvenilmez
    for (const o of P) { const p = o.p; if (p.kot === null || p.kot === undefined) continue; const ayni = P.some(q => q !== o && q.k && o.k && q.k !== o.k && !(q.ks.includes(o.k) || o.ks.includes(q.k)) && q.p.kot !== null && Math.abs(q.p.kot - p.kot) < 0.02); if (ayni) continue;
      const e = var0(p.kot) || (p.kotPair && (var0(p.kotPair[0]) || var0(p.kotPair[1]))); if (e && (e.n >= 3 || e.n >= enN * 0.25)) { o.taban = e.v; o.src = 'plan'; } }
    // aynı başlık iki ayrı paftada, birinin kendi kotu kesitte de var ama o kattan çok aşağıda ("ZEMİN KAT PLANI" yazan −5,00 planı): başlık yinelenmiştir, bu plan alttaki kattır
    for (const o of P) { const v = o.p.kot; if (o.taban !== null || !o.k || !Number.isFinite(v) || katKot[o.k] === undefined || katKot[o.k] - v < 2 || !P.some(q => q !== o && q.k === o.k && (!Number.isFinite(q.p.kot) || Math.abs(q.p.kot - v) > 0.5)) || S.filter(s => s.L.some(l => Math.abs(l.v - v) < 0.021)).length < 2) continue;
      o.taban = v; o.src = 'plan'; o.k = o.k === 'Z' && !P.some(q => q.k === 'B1') ? 'B1' : null; if (o.k) o.ks = ['B1']; }
    for (const o of P) if (o.taban === null && o.k && katKot[o.k] !== undefined) { o.taban = katKot[o.k]; o.src = 'ad'; }
    // kat → kot haritası: plan kotları, yoksa kesitteki adlar
    const harita = new Map(); for (const o of P.slice().sort((a, b) => ((b.p.rooms || []).length) - ((a.p.rooms || []).length))) if (o.k && o.taban !== null && !harita.has(o.k)) harita.set(o.k, o.taban); for (const k in katKot) if (!harita.has(k) && ![...harita.values()].some(v => Math.abs(v - katKot[k]) < 0.5)) harita.set(k, katKot[k]);
    // planlarda ve kesitte kat adıyla yazılmış kot hiç yoksa: kesitte düzenli aralıkla yinelenen, en çok yazılmış kot dizisi katlardır (su basman kotu yazılıysa zemin kat odur)
    if (!harita.size) { const no = [...new Set(P.map(o => o.k).filter(k => k && Number.isInteger(KAT_SIRA(k)) && KAT_SIRA(k) >= 0 && KAT_SIRA(k) < 60))].map(k => KAT_SIRA(k)), ust = no.length ? Math.max(...no) : -1;
      if (no.includes(0)) { let en = null; for (const b of K) { if (b.v < -0.35 || b.v > 2.6 || b.n < 2) continue; for (const ilk of K) { const g = ilk.v - b.v; if (g < 2.6 || g > 5.2 || ilk.n < 2) continue; const z = [b, ilk]; let ok = true; for (let i = 2; i <= ust + 1; i++) { const h = z[i - 1].v, c = K.filter(e => e.v - h >= 2.6 && e.v - h <= 4.6 && e.n >= (i > ust ? 1 : 2)).sort((p, q) => Math.abs(p.v - h - (z[i - 1].v - z[i - 2].v)) - Math.abs(q.v - h - (z[i - 1].v - z[i - 2].v)) || q.n - p.n)[0]; if (!c) { ok = i > ust; break; } z.push(c); } if (!ok) continue; const p = z.reduce((t, e) => t + e.n, 0) / z.length + (sbk !== null && sbk !== undefined && Math.abs(sbk - b.v) < 0.02 ? 100 : 0); if (!en || p > en.p) en = { p, z }; } }
        if (en) en.z.forEach((e, i) => { if (i <= ust) harita.set(i ? String(i) : 'Z', e.v); else if (!harita.has('S')) harita.set('S', e.v); }); } }
    // zemin katın kotu yazılmamışsa: bodrum ile 1. kat arasında kesitte görülen kot
    if (!harita.has('Z') && harita.has('B1') && harita.has('1')) { const a = harita.get('B1'), b = harita.get('1'); const c = K.filter(e => e.v - a >= 2.3 && b - e.v >= 2.3).sort((x, y) => y.n - x.n)[0]; if (c) harita.set('Z', c.v); }
    // arası boş kalan katlar: iki bilinen katın arası eşit bölünür, bulunan değerler kesitte de görülmelidir
    { const L = [...harita.entries()].filter(e => KAT_SIRA(e[0]) < 900 && Number.isInteger(KAT_SIRA(e[0]))).sort((a, b) => KAT_SIRA(a[0]) - KAT_SIRA(b[0])); for (let i = 0; i + 1 < L.length; i++) { const a = KAT_SIRA(L[i][0]), b = KAT_SIRA(L[i + 1][0]), d = b - a, g = (L[i + 1][1] - L[i][1]) / d; if (d < 2 || g < 2.3 || g > 6) continue; for (let q = 1; q < d; q++) { const v = L[i][1] + g * q, e = K.filter(e => Math.abs(e.v - v) <= 0.3).sort((x, y) => Math.abs(x.v - v) - Math.abs(y.v - v))[0]; const ky = a + q === 0 ? 'Z' : a + q < 0 ? 'B' + (-(a + q)) : String(a + q); if (!harita.has(ky)) harita.set(ky, e ? e.v : +v.toFixed(2)); } } }
    for (const o of P) if (o.taban === null && o.k && harita.has(o.k)) { o.taban = harita.get(o.k); o.src = 'harita'; }
    const siraK = [...harita.entries()].sort((a, b) => KAT_SIRA(a[0]) - KAT_SIRA(b[0]));
    const adim = []; for (let i = 0; i + 1 < siraK.length; i++) { const g = siraK[i + 1][1] - siraK[i][1], ds = KAT_SIRA(siraK[i + 1][0]) - KAT_SIRA(siraK[i][0]); if (g >= 2.3 && g <= 6 && ds <= 1.01) adim.push(g); } adim.sort((a, b) => a - b); const tip = adim.length ? adim[adim.length >> 1] : null;
    let n = 0;
    for (const o of P) { if (o.taban === null) continue; const t = o.taban; let u = null, not = '';
      const benim = o.k && harita.has(o.k) && Math.abs(harita.get(o.k) - t) < 0.02;
      if (benim) { const i = siraK.findIndex(e => e[0] === o.k), j = siraK.slice(i + 1).find(e => e[1] - t >= 2.2); if (j) { const ds = KAT_SIRA(j[0]) - KAT_SIRA(o.k), g = j[1] - t; if (g <= 6.5 && (ds <= 1.01 || KAT_SIRA(j[0]) >= 900) && !(ds > 1.01 && tip && g > tip * 1.45)) { u = j[1]; not = j[0] === 'S' ? 'saçak ya da teras kotu' : j[0] === 'C' ? 'çatı katı' : /^B/.test(j[0]) ? j[0].slice(1) + '. bodrum kat' : j[0] === 'Z' ? 'zemin kat' : j[0] === 'A' ? 'asma kat' : j[0] + '. kat'; } } }
      if (u === null) { // en üst kat ya da ayrı yapı: bu kotu içeren kesitte tipik kat yüksekliğine en yakın, yoksa en çok tekrar eden kot
        const kes = S.filter(s => s.L.some(l => Math.abs(l.v - t) < 0.021)).sort((a, b) => { const f = s => s.L.find(l => Math.abs(l.v - t) < 0.021).n / Math.max(...s.L.map(l => l.n)); return f(b) - f(a) || b.say - a.say; }); const m = new Map(); (kes.length && !benim ? kes.slice(0, 1) : kes).forEach(s => s.L.forEach(l => { const d = l.v - t; if (d >= 2.35 && d <= 6.5) m.set(l.v, (m.get(l.v) || 0) + l.n); }));
        const c = [...m.entries()]; if (c.length) { const yk = benim && tip ? c.filter(e => Math.abs(e[0] - t - tip) <= 0.36).sort((a, b) => Math.abs(a[0] - t - tip) - Math.abs(b[0] - t - tip) || b[1] - a[1])[0] : null; const mx = Math.max(...c.map(e => e[1])); const e = yk || c.filter(q => q[1] >= mx * 0.8).sort((a, b) => a[0] - b[0])[0]; u = e[0]; not = 'üst döşeme'; } }
      if (u === null) continue; const H = +(u - t).toFixed(2); if (!(H >= 2.2 && H <= 6.5)) continue;
      // planda iki kot yazılıysa (rampanın iki ucu gibi) ve kesit üsttekini kat kotu veriyorsa kat odur; birkaç santimlik kaba ve bitmiş kot çiftine dokunulmaz
      if (o.src === 'plan' && o.p.kotPair && o.p.kotPair[1] - o.p.kotPair[0] >= 0.1 && Math.abs(o.p.kotPair[1] - t) < 0.021) o.p.kot = o.p.kotPair[1];
      if (o.p.H && Math.abs(o.p.H - H) < 0.011) { o.p.Hsrc = `kesitteki kotlardan (${fk(t)} → ${fk(u)}, ${not})`; o.p.Hkesit = true; if (o.src !== 'plan' && o.p.kot !== null && o.p.kot !== undefined && Math.abs(o.p.kot - t) > 0.05) { o.p.kotPlan = o.p.kot; o.p.kot = t; } continue; }
      if (o.p.H && Math.abs(o.p.H - H) > 0.1) o.p.Heski = o.p.H; o.p.H = H; o.p.Hkesit = true; o.p.Hsrc = `kesitteki kotlardan (${fk(t)} → ${fk(u)}, ${not})`; if (o.src !== 'plan') { if (o.p.kot !== null && o.p.kot !== undefined && Math.abs(o.p.kot - t) > 0.05) o.p.kotPlan = o.p.kot; o.p.kot = t; } n++; }
    return n;
  }
  /** Pafta çerçeveleri: içinde görünüş başlığı bulunan, en az 7 × 5 m, eksene paralel dikdörtgenler. */
  function cerceveler(prims, basliklar) {
    const R = [];
    for (const p of prims) {
      if (p.t !== 'poly' || !p.pts || p.pts.length < 4 || p.pts.length > 7) continue;
      const a = p.pts[0], z = p.pts[p.pts.length - 1];
      if (!p.closed && Math.hypot(a.x - z.x, a.y - z.y) > 0.05) continue;
      const b = Y.bbox(p.pts), w = b.x1 - b.x0, h = b.y1 - b.y0; if (w < 7 || h < 5) continue;
      if (Math.abs(Y.polyArea(p.pts)) < w * h * 0.97) continue;
      R.push({ x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, A: w * h });
    }
    // dört ayrı çizgiyle çizilmiş çerçeveler
    { const Hz = [], V = [];
      for (const p of prims) if (p.t === 'seg') { const dx = Math.abs(p.a.x - p.b.x), dy = Math.abs(p.a.y - p.b.y); if (dy < 0.01 && dx >= 7) Hz.push({ y: p.a.y, x0: Math.min(p.a.x, p.b.x), x1: Math.max(p.a.x, p.b.x) }); else if (dx < 0.01 && dy >= 5) V.push({ x: p.a.x, y0: Math.min(p.a.y, p.b.y), y1: Math.max(p.a.y, p.b.y) }); }
       for (const u of Hz) for (const o of Hz) { if (o.y - u.y < 5 || Math.abs(o.x0 - u.x0) > 0.05 || Math.abs(o.x1 - u.x1) > 0.05) continue;
        const l = V.some(v => Math.abs(v.x - u.x0) < 0.05 && Math.abs(v.y0 - u.y) < 0.05 && Math.abs(v.y1 - o.y) < 0.05), r = V.some(v => Math.abs(v.x - u.x1) < 0.05 && Math.abs(v.y0 - u.y) < 0.05 && Math.abs(v.y1 - o.y) < 0.05);
        if (l && r) R.push({ x0: u.x0, y0: u.y, x1: u.x1, y1: o.y, A: (u.x1 - u.x0) * (o.y - u.y) }); } }
    R.sort((a, b) => a.A - b.A);
    const out = [];
    for (const r of R) {
      if (out.some(q => Math.abs(q.x0 - r.x0) < 0.05 && Math.abs(q.y0 - r.y0) < 0.05 && Math.abs(q.A - r.A) < 0.5)) continue;
      r.basliklar = basliklar.filter(t => t.p.x > r.x0 && t.p.x < r.x1 && t.p.y > r.y0 && t.p.y < r.y1);
      if (r.basliklar.length) out.push(r);
      if (out.length > 400) break;
    }
    return out; // küçükten büyüğe
  }

  /** Bütün başlıklar ve çerçeveler; bir kutunun başlığını bulan işlev. */
  function gorunusler(prims, texts) {
    let B = texts.filter(t => { const n = Y.norm(String(t.text).split('\n')[0]); return n.length <= 90 && (t.h || 0) >= 0.12 && !NOT_BASLIK.test(n) && BASLIK_RX.test(n) && baslikTuru(n); });
    const C = cerceveler(prims, B);
    const ilk = t => String(t.text).split('\n')[0].trim();
    // kesit işareti başlık değildir: yalnız "KESİTİ" yazan ya da aynı paftadaki kat planı başlığından belirgin küçük kesit yazısı
    const isaret = new Set();
    for (const t of B) if (CIPLAK_KESIT.test(Y.norm(ilk(t)).trim())) isaret.add(t);
    for (const c of C) {
      const kp = c.basliklar.filter(t => baslikTuru(ilk(t)) === 'plan' && KATLI.test(Y.norm(ilk(t)))); if (!kp.length) continue;
      const hp = Math.min(...kp.map(t => t.h || 0));
      for (const t of c.basliklar) if (baslikTuru(ilk(t)) === 'kesit' && (t.h || 0) < hp * 0.85) isaret.add(t);
    }
    // her paftanın antetinde aynen tekrar eden yazı ("DETAYLAR / DETAILS") görünüş başlığı değildir
    { const say = new Map(); for (const c of C) for (const ad of new Set(c.basliklar.map(t => Y.norm(ilk(t)).trim()))) say.set(ad, (say.get(ad) || 0) + 1);
      const ayri = C.filter((c, i) => !C.some((o, j) => j < i && o.x0 < c.x1 && o.x1 > c.x0 && o.y0 < c.y1 && o.y1 > c.y0)).length;
      if (ayri >= 4) for (const t of B) { const ad = Y.norm(ilk(t)).trim(); if (!KATLI.test(ad) && C.filter((c, i) => c.basliklar.includes(t)).length && (say.get(ad) || 0) >= Math.max(4, ayri * 0.5)) isaret.add(t); } }
    B = B.filter(t => !isaret.has(t));
    for (const c of C) c.basliklar = c.basliklar.filter(t => !isaret.has(t));
    const CC = C.filter(c => c.basliklar.length);
    const cerceve = (x, y) => CC.find(c => x > c.x0 && x < c.x1 && y > c.y0 && y < c.y1) || null;
    /** Kutunun (kat planı, kesit...) paftası: kutunun ortasını ve en az %80'ini içeren en küçük başlıklı çerçeve. */
    const pafta = b => { const w = b.x1 - b.x0, h = b.y1 - b.y0, A = Math.max(1e-6, w * h); return CC.find(c => { const ix = Math.min(c.x1, b.x1) - Math.max(c.x0, b.x0), iy = Math.min(c.y1, b.y1) - Math.max(c.y0, b.y0); return ix > 0 && iy > 0 && (w * h < 1e-6 ? true : ix * iy >= A * 0.8); }) || null; };
    return { basliklar: B, cerceveler: CC, cerceve, pafta, isaret };
  }

  /** Antetsiz çizimler: katları paftalı ve antetinde kat adı yazılı bir projede, paftaların dışında duran adsız planlar (eski sürüm, çalışma kopyası,
   *  altlık) kat değildir. En az üç ayrı katın çerçeveli ve adlı paftası varsa, hiçbir çerçevenin içinde olmayan ve yakınında kendi başlığı bulunmayan
   *  plan kümeleri bulunur. o: { rol(katman), ad(yazı) → adı oda adı mı }. Dönüş: { kat: [ad], liste: [{ x0,y0,x1,y1, oda, cizgi }] } */
  /** Duvar katmanına çizilmiş pafta çerçeveleri: içinde kat planı başlığı ve en az dört oda adı duran dikdörtgen. Hemen içinde kendisine paralel uzanan
   *  ikinci bir duvar çizgisi varsa (duvarın öbür yüzü) binanın dış duvarıdır, çerçeve sayılmaz. */
  function duvarCerceve(prims, texts, GOR, o) {
    const ilk = t => String(t.text).split('\n')[0].trim(), adlar = texts.filter(o.ad), ic = (c, p) => p.x > c.x0 && p.x < c.x1 && p.y > c.y0 && p.y < c.y1;
    const A = GOR.cerceveler.filter(c => c.x1 - c.x0 > 12 && c.basliklar.some(t => baslikTuru(ilk(t)) === 'plan') && adlar.filter(t => ic(c, t.p)).length >= 4); if (!A.length) return [];
    const P = new Map(A.map(c => [c, 0])), kenarMi = (a, b) => GOR.cerceveler.some(g => { const s = p => Math.abs(p.x - g.x0) < 0.02 || Math.abs(p.x - g.x1) < 0.02 || Math.abs(p.y - g.y0) < 0.02 || Math.abs(p.y - g.y1) < 0.02; return s(a) && s(b); });
    const bak = (a, b) => { const L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 0.8) return; const yat = Math.abs(a.y - b.y) < 0.01, dus = Math.abs(a.x - b.x) < 0.01; if (!yat && !dus) return; for (const c of A) { if (!ic(c, a) || !ic(c, b)) continue; const d = yat ? Math.min(a.y - c.y0, c.y1 - a.y) : Math.min(a.x - c.x0, c.x1 - a.x); if (d > 0.05 && d < 0.45 && !kenarMi(a, b)) P.set(c, P.get(c) + L); } };
    for (const p of prims) { const r = p.t === 'seg' || p.t === 'poly' ? o.rol(p.layer) : ''; if (r !== 'wall' && r !== 'column') continue; if (p.t === 'seg') bak(p.a, p.b); else for (let i = 0; i + (p.closed ? 0 : 1) < p.pts.length; i++) bak(p.pts[i], p.pts[(i + 1) % p.pts.length]); }
    return A.filter(c => P.get(c) < 0.1 * 2 * (c.x1 - c.x0 + c.y1 - c.y0));
  }
  function antetsizler(prims, texts, GOR, o) {
    const ilk = t => String(t.text).split('\n')[0].trim(), bos = { kat: [], liste: [], cerceve: [] };
    const icinde = (c, p, e) => p.x > c.x0 - (e || 0) && p.x < c.x1 + (e || 0) && p.y > c.y0 - (e || 0) && p.y < c.y1 + (e || 0);
    const dis = GOR.cerceveler.filter(c => !GOR.cerceveler.some(q => q !== c && q.A > c.A * 1.0001 && c.x0 >= q.x0 - 0.05 && c.x1 <= q.x1 + 0.05 && c.y0 >= q.y0 - 0.05 && c.y1 <= q.y1 + 0.05));
    const kp = dis.filter(c => c.basliklar.some(t => baslikTuru(ilk(t)) === 'plan' && KATLI.test(Y.norm(ilk(t))))); if (kp.length < 3) return bos;
    // paftanın içinde gerçekten oda adları yazılı olmalı
    const adlar = texts.filter(o.ad), say = new Map(kp.map(c => [c, 0])), disAd = []; for (const t of adlar) { const c = dis.find(c => icinde(c, t.p)); if (c) { if (say.has(c)) say.set(c, say.get(c) + 1); } else disAd.push(t); }
    const dolu = kp.filter(c => say.get(c) >= 4), kat = [...new Set(dolu.flatMap(c => c.basliklar.filter(t => baslikTuru(ilk(t)) === 'plan').map(t => Y.norm(ilk(t)).replace(/\s+/g, ' '))))]; if (dolu.length < 3 || kat.length < 3) return bos;
    // çerçevelerin dışındaki duvar, kapı ve oda adları 3 m'lik hücrelerde kümelenir
    const D = 3, H = new Map(), koy = (x, y, u) => { const q = Math.floor(x / D) + ',' + Math.floor(y / D); let h = H.get(q); if (!h) H.set(q, h = { i: Math.floor(x / D), j: Math.floor(y / D), oda: 0, cizgi: 0, kapi: 0, x0: x, y0: y, x1: x, y1: y }); h[u]++; if (x < h.x0) h.x0 = x; if (x > h.x1) h.x1 = x; if (y < h.y0) h.y0 = y; if (y > h.y1) h.y1 = y; };
    for (const t of disAd) koy(t.p.x, t.p.y, 'oda');
    for (const p of prims) { if (p.t === 'text' || p.t === 'dim') continue; const r = o.rol(p.layer); if (r !== 'wall' && r !== 'column' && r !== 'door' && r !== 'window') continue; const q = p.a || (p.pts && p.pts[0]) || p.c || (p.loops && p.loops[0] && p.loops[0][0]); if (!q || dis.some(c => icinde(c, q))) continue; koy(q.x, q.y, 'cizgi'); if (r === 'door' || r === 'window') koy(q.x, q.y, 'kapi'); if (p.t === 'seg' && Math.hypot(p.a.x - p.b.x, p.a.y - p.b.y) < 25) koy(p.b.x, p.b.y, 'cizgi'); else if (p.t === 'poly' && p.pts.length <= 40) for (let i = 1; i < p.pts.length; i++) koy(p.pts[i].x, p.pts[i].y, 'cizgi'); }
    const L = []; for (const h of H.values()) { if (h.g) continue; h.g = 1; const k = Object.assign({}, h), S = [h]; while (S.length) { const a = S.pop(); for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const b = H.get((a.i + i) + ',' + (a.j + j)); if (!b || b.g) continue; b.g = 1; S.push(b); k.oda += b.oda; k.cizgi += b.cizgi; k.kapi += b.kapi; k.x0 = Math.min(k.x0, b.x0); k.y0 = Math.min(k.y0, b.y0); k.x1 = Math.max(k.x1, b.x1); k.y1 = Math.max(k.y1, b.y1); } } L.push({ x0: k.x0, y0: k.y0, x1: k.x1, y1: k.y1, oda: k.oda, cizgi: k.cizgi, kapi: k.kapi }); }
    // kendi başlığı olan (çerçevesiz ama "3. KAT PLANI" yazılmış) çizim yerinde kalır
    const disBas = GOR.basliklar.filter(t => !dis.some(c => icinde(c, t.p)));
    // paftaların kendi çerçeve dikdörtgenleri (iç içe iki üç tane): duvar katmanına çizilmişse duvar sanılmasın
    const cerceve = GOR.cerceveler.filter(c => dolu.some(d => c.basliklar.length === d.basliklar.length && c.basliklar.every(t => d.basliklar.includes(t)) && c.x0 >= d.x0 - 0.05 && c.x1 <= d.x1 + 0.05 && c.y0 >= d.y0 - 0.05 && c.y1 <= d.y1 + 0.05 && c.A > 0.9 * d.A)).concat(dis.filter(c => !dolu.includes(c) && dolu.some(d => Math.abs((c.y1 - c.y0) - (d.y1 - d.y0)) < 0.5)));
    return { kat, cerceve, liste: L.filter(k => (k.cizgi >= 60 && (k.kapi >= 6 || k.cizgi >= 2000) || (k.oda >= 3 && k.kapi >= 3 && k.cizgi >= 10)) && ( /* kapısı penceresi olmayan küme tablo ya da antet hücresidir, onu tablo kuralı tanır */ k.oda >= 2 || Math.max(k.x1 - k.x0, k.y1 - k.y0) >= 6) && !disBas.some(t => icinde(k, t.p, 8))) };
  }

  /** Paftaların düzeni. Yangın tahliye paftasına küçültülüp konmuş kat planları kat değildir; dosyada iki bloğun çizim takımı yan yana duruyorsa
   *  (yan yana dizilmiş pafta sıraları, antetinde "BLOK İSMİ: A BLOK") her pafta sırasının bloğu bulunur.
   *  Dönüş: { blokBul(kutu) → 'A BLOK' | '', bloklar: [ad], yangin: [başlık] } */
  function paftaDuzeni(GOR, texts, tasinan) {
    const ilk = t => String(t.text).split('\n')[0].trim(), tur = t => baslikTuru(ilk(t));
    // ölçeği düzeltilirken taşınan pafta, eski yerindeki sıraya sayılır
    const eskiYer = b => { const x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2, o = (tasinan || []).find(o => x > o.yeni.x0 && x < o.yeni.x1 && y > o.yeni.y0 && y < o.yeni.y1); if (!o) return b; const X = v => o.eski.x0 + (v - o.yeni.x0) / o.kat, Y_ = v => o.eski.y0 + (v - o.yeni.y0) / o.kat; return { x0: X(b.x0), y0: Y_(b.y0), x1: X(b.x1), y1: Y_(b.y1) }; };
    const dis = GOR.cerceveler.filter(c => !GOR.cerceveler.some(o => o !== c && o.A > c.A * 1.05 && c.x0 >= o.x0 - 0.05 && c.x1 <= o.x1 + 0.05 && c.y0 >= o.y0 - 0.05 && c.y1 <= o.y1 + 0.05)).map(c => { const q = eskiYer(c); return q === c ? c : Object.assign({}, c, q); });
    const yangin = [], odaAdlari = texts.filter(t => { const n = Y.norm(ilk(t)).trim(); return n.length < 30 && /ODASI|(^|\s|\.)OD(A|\.)?$|SALON|MUTFAK|BANYO|(^|\s)HOL|ANTRE|KORIDOR|(^|\s)WC/.test(n); });
    for (const c of dis) { const y = c.basliklar.filter(t => tur(t) === 'yangin' && !katlar(ilk(t)).length); if (!y.length) continue;
      const kp = c.basliklar.filter(t => tur(t) === 'plan' && katlar(ilk(t)).length); if (!kp.length || !kp.every(t => (t.h || 0) <= (y[0].h || 0) * 1.3)) continue;
      // aynı katların asıl planı başka paftada durmalı
      const digi = GOR.basliklar.filter(t => !c.basliklar.includes(t) && tur(t) === 'plan'), kd = new Set(digi.flatMap(t => katlar(ilk(t)))); const varOlan = kp.filter(t => katlar(ilk(t)).some(k => kd.has(k) || k === 'N' && [...kd].some(q => /^\d+$/.test(q)))).length;
      if (varOlan < kp.length * 0.6) continue;
      // yangın paftasına asıl planın kendisi (oda adları ve alanlarıyla) konmuşsa o da kat planıdır: aynısı başka paftada varsa kopya elemesi birini atar, yoksa kat kaybolmaz
      const adSay = c => { let n = 0; for (const t of odaAdlari) if (t.p.x > c.x0 && t.p.x < c.x1 && t.p.y > c.y0 && t.p.y < c.y1) n++; return n; }, oz = adSay(c) / kp.length;
      const oteki = dis.filter(q => q !== c && !q.basliklar.some(t => tur(t) === 'yangin')).map(q => ({ q, n: q.basliklar.filter(t => tur(t) === 'plan' && katlar(ilk(t)).length).length })).filter(q => q.n).map(q => adSay(q.q) / q.n).sort((a, b) => a - b), orta = oteki.length ? oteki[oteki.length >> 1] : 0;
      if (oz >= 5 && oz >= 0.6 * orta) continue; yangin.push(...kp); }
    // pafta sıraları: birbirine bitişik ya da en çok bir pafta eninin onda biri kadar aralıklı çerçeveler
    const L = dis.map(c => ({ c, g: -1 })); let ng = 0;
    for (const a of L) { if (a.g >= 0) continue; const q = [a]; a.g = ng; while (q.length) { const u = q.pop().c; for (const b of L) { if (b.g >= 0) continue; const v = b.c, m = Math.max(1, 0.1 * Math.min(u.x1 - u.x0, v.x1 - v.x0)), my = Math.max(1, 0.1 * Math.min(u.y1 - u.y0, v.y1 - v.y0)), ox = Math.min(u.x1, v.x1) - Math.max(u.x0, v.x0), oy = Math.min(u.y1, v.y1) - Math.max(u.y0, v.y0); if ((ox > -m && oy > 0.3 * Math.min(u.y1 - u.y0, v.y1 - v.y0)) || (oy > -my && ox > 0.3 * Math.min(u.x1 - u.x0, v.x1 - v.x0))) { b.g = ng; q.push(b); } } } ng++; }
    const G = Array.from({ length: ng }, (_, i) => { const C = L.filter(a => a.g === i).map(a => a.c); return { C, x0: Math.min(...C.map(c => c.x0)), y0: Math.min(...C.map(c => c.y0)), x1: Math.max(...C.map(c => c.x1)), y1: Math.max(...C.map(c => c.y1)), blok: '' }; });
    const BLOK = /^(?:BLOK (?:ISMI|ADI|NO)\s*:?\s*)?([A-Z]{1,2}\s?-?\d{0,2}|\d{1,2})\s*[-.]?\s*BLOK$/, ETIKET = /^BLOK\s*(ISMI|ADI|NO(SU)?)\s*[:.]?$/;
    if (G.length > 1) {
      const T = texts.map(t => ({ t, n: Y.norm(String(t.text)).replace(/\s+/g, ' ').trim() })), et = T.filter(o => ETIKET.test(o.n)), ad = T.filter(o => BLOK.test(o.n));
      // antet ilk paftanın dışında, sıranın başında ayrı bir şerit olabilir: yazı en yakın sıraya sayılır
      const uz = (g, p) => Math.hypot(Math.max(0, g.x0 - p.x, p.x - g.x1), Math.max(0, g.y0 - p.y, p.y - g.y1)), ic = (g, p) => { const d = uz(g, p); return d <= 0.6 * (g.C[0].y1 - g.C[0].y0) && !G.some(o => o !== g && uz(o, p) < d - 1e-9); }, adi = n => { const m = n.match(BLOK); return m[1].replace(/\s+/g, '') + ' BLOK'; };
      for (const g of G) { const A = ad.filter(o => ic(g, o.t.p)); if (!A.length) continue;
        // antetteki "BLOK İSMİ" satırının sağındaki ad; yoksa sırada tek bir blok adı geçiyorsa o
        const e = et.filter(o => ic(g, o.t.p)).map(o => A.filter(q => Math.abs(q.t.p.y - o.t.p.y) < Math.max(0.5, (o.t.h || 0.1) * 3) && q.t.p.x > o.t.p.x && q.t.p.x - o.t.p.x < 12).sort((p, q) => p.t.p.x - q.t.p.x)[0]).filter(Boolean);
        const S = new Set((e.length ? e : A).map(o => adi(o.n))); if (S.size === 1) g.blok = [...S][0]; }
      const katN = g => new Set(g.C.flatMap(c => c.basliklar.filter(t => tur(t) === 'plan' && !yangin.includes(t)).flatMap(t => katlar(ilk(t))))).size;
      const B = G.filter(g => g.blok && katN(g) >= 2); if (new Set(B.map(g => g.blok)).size < 2) for (const g of G) g.blok = '';
    }
    const bl = [...new Set(G.map(g => g.blok).filter(Boolean))].sort();
    return { yangin, bloklar: bl, blokBul: b => { if (!bl.length) return ''; const q = eskiYer(b), x = (q.x0 + q.x1) / 2, y = (q.y0 + q.y1) / 2, g = G.find(g => g.C.some(c => x > c.x0 && x < c.x1 && y > c.y0 && y < c.y1)) || G.find(g => x > g.x0 && x < g.x1 && y > g.y0 && y < g.y1); return g ? g.blok : ''; },
      sira: p => { let e = null; for (const g of G) { const d = Math.hypot(Math.max(0, g.x0 - p.x, p.x - g.x1), Math.max(0, g.y0 - p.y, p.y - g.y1)); if (!e || d < e.d) e = { d, g }; } return e && bl.length ? e.g.blok : ''; },
      vaziyetli: b => { const q = eskiYer(b), x = (q.x0 + q.x1) / 2, y = (q.y0 + q.y1) / 2, c = dis.find(c => x > c.x0 && x < c.x1 && y > c.y0 && y < c.y1); return !!c && c.basliklar.some(t => tur(t) === 'vaziyet'); } };
  }

  // ---------------- küçük boşluklar ve açıklıklar ----------------
  /** Çizgi ızgarası: [x0,y0,x1,y1] kutusuna değen çizgi numaraları. */
  function izgara(segs, C) {
    const g = new Map(), uzun = [];
    segs.forEach((s, i) => { const x0 = Math.floor(Math.min(s.a.x, s.b.x) / C), x1 = Math.floor(Math.max(s.a.x, s.b.x) / C), y0 = Math.floor(Math.min(s.a.y, s.b.y) / C), y1 = Math.floor(Math.max(s.a.y, s.b.y) / C);
      // eğik uzun çizgi bütün kutuyu değil geçtiği hücreleri doldurur
      const n = (x1 - x0 + 1) * (y1 - y0 + 1); if (n > 4000) { uzun.push(i); return; }
      if (n <= 4) { for (let a = x0; a <= x1; a++) for (let b = y0; b <= y1; b++) { const k = a + ',' + b; let l = g.get(k); if (!l) g.set(k, l = []); l.push(i); } return; }
      const L = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y), m = Math.ceil(L / C * 2), gor = new Set();
      for (let q = 0; q <= m; q++) { const a = Math.floor((s.a.x + (s.b.x - s.a.x) * q / m) / C), b = Math.floor((s.a.y + (s.b.y - s.a.y) * q / m) / C), k = a + ',' + b; if (gor.has(k)) continue; gor.add(k); let l = g.get(k); if (!l) g.set(k, l = []); l.push(i); } });
    return (x0, y0, x1, y1) => { const s = new Set(uzun); for (let a = Math.floor(x0 / C); a <= Math.floor(x1 / C); a++) for (let b = Math.floor(y0 / C); b <= Math.floor(y1 / C); b++) for (const i of g.get(a + ',' + b) || []) s.add(i); return s; };
  }
  /** Duvar çizgilerinin serbest uçları: çizgi bu uçta aynı doğrultuda devam etmiyor. deg: uca değen başka çizgi sayısı. */
  function serbestUclar(segs, sorgu) {
    const out = [];
    segs.forEach((s, i) => { const L = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y); if (L < 0.03) return;
      for (const [E, O] of [[s.a, s.b], [s.b, s.a]]) {
        const ux = (E.x - O.x) / L, uy = (E.y - O.y) / L; let devam = false, deg = 0;
        for (const j of sorgu(E.x - 0.006, E.y - 0.006, E.x + 0.006, E.y + 0.006)) { if (j === i) continue; const q = segs[j];
          if (Y.distSeg(E, q.a, q.b) > 0.006) continue; deg++;
          const ql = Math.hypot(q.b.x - q.a.x, q.b.y - q.a.y) || 1e-9, c = ((q.b.x - q.a.x) * ux + (q.b.y - q.a.y) * uy) / ql;
          if (Math.abs(c) > 0.999) { const t = Math.max((q.a.x - E.x) * ux + (q.a.y - E.y) * uy, (q.b.x - E.x) * ux + (q.b.y - E.y) * uy); if (t > 0.01) { devam = true; break; } } }
        if (!devam) out.push({ E, O, ux, uy, L, i, deg });
      } });
    return out;
  }
  /** Işının (E'den u yönünde) ilk kestiği çizgi: { t, j, dik }. */
  function isin(E, ux, uy, maxD, segs, sorgu, haric) {
    let best = null; const X = E.x + ux * maxD, Yy = E.y + uy * maxD;
    for (const j of sorgu(Math.min(E.x, X) - 0.01, Math.min(E.y, Yy) - 0.01, Math.max(E.x, X) + 0.01, Math.max(E.y, Yy) + 0.01)) {
      if (haric && haric.has(j)) continue; const q = segs[j], sx = q.b.x - q.a.x, sy = q.b.y - q.a.y, sl = Math.hypot(sx, sy); if (sl < 0.02) continue;
      const den = ux * sy - uy * sx;
      if (Math.abs(den) / sl < 0.02) { // aynı doğrultuda devam eden duvar parçası
        const o = (q.a.x - E.x) * -uy + (q.a.y - E.y) * ux; if (Math.abs(o) > 0.015) continue;
        const t = Math.min((q.a.x - E.x) * ux + (q.a.y - E.y) * uy, (q.b.x - E.x) * ux + (q.b.y - E.y) * uy); if (t > 0.003 && t <= maxD && (!best || t < best.t)) best = { t, j, dik: false }; continue; }
      const t = ((q.a.x - E.x) * sy - (q.a.y - E.y) * sx) / den, w = ((q.a.x - E.x) * uy - (q.a.y - E.y) * ux) / den, e = 0.006 / sl;
      if (w < -e || w > 1 + e || t <= 0.003 || t > maxD) continue;
      if (!best || t < best.t) best = { t, j, dik: Math.abs(den) / sl > 0.7 };
    }
    return best;
  }
  /** Baskın duvar kalınlığı (m): karşılıklı paralel duvar çizgilerinin uzunluk ağırlıklı aralığı. */
  function duvarKalinligi(segs, sorgu) {
    const h = new Map(); let n = 0;
    for (let i = 0; i < segs.length && n < 6000; i += Math.max(1, Math.floor(segs.length / 6000))) { const s = segs[i], L = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y); if (L < 0.6) continue; n++;
      const ux = (s.b.x - s.a.x) / L, uy = (s.b.y - s.a.y) / L, m = { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 }; let t = 9;
      for (const j of sorgu(m.x - 0.45, m.y - 0.45, m.x + 0.45, m.y + 0.45)) { if (j === i) continue; const q = segs[j], ql = Math.hypot(q.b.x - q.a.x, q.b.y - q.a.y); if (ql < 0.4 || Math.abs((q.b.x - q.a.x) * uy - (q.b.y - q.a.y) * ux) / ql > 0.02) continue;
        const o = Math.abs((q.a.x - m.x) * -uy + (q.a.y - m.y) * ux), t0 = (q.a.x - m.x) * ux + (q.a.y - m.y) * uy, t1 = (q.b.x - m.x) * ux + (q.b.y - m.y) * uy; if (Math.min(t0, t1) > 0 || Math.max(t0, t1) < 0) continue; if (o > 0.055 && o < t) t = o; }
      if (t < 0.45) { const k = Math.round(t * 200); h.set(k, (h.get(k) || 0) + Math.min(L, 5)); } } // pafta çerçevesinin çift çizgisi ölçüyü belirlemesin
    if (!h.size) return 0.2;
    return [...h.entries()].map(([k, v]) => [k, v + (h.get(k - 1) || 0) + (h.get(k + 1) || 0)]).sort((a, b) => b[1] - a[1])[0][0] / 200;
  }
  /** Çizim hatası olan küçük boşluklar: duvar çizgisinin serbest ucu kendi doğrultusunda en çok g kadar uzatılınca bir duvar çizgisine
   *  değiyorsa ya da iki serbest ucun uzantısı köşede buluşuyorsa arası kapatılır. Dönen: ek çizgiler (bos: boşluk, m). */
  /** Duvar katmanına çizilmiş boşluk çarpısı (orta noktaları çakışan, eşit boylu iki köşegen): duvar değildir, boşluk işaretidir. */
  function carpilar(segs) {
    const g = new Map(), sil = new Set(), merkez = [];
    segs.forEach((s, i) => { const dx = Math.abs(s.b.x - s.a.x), dy = Math.abs(s.b.y - s.a.y), L = Math.hypot(dx, dy); if (L < 0.35 || L > 14) return; const m = { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 }, e = { i, m, L, ux: (s.b.x - s.a.x) / L, uy: (s.b.y - s.a.y) / L };
      const gx = Math.floor(m.x * 2), gy = Math.floor(m.y * 2); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of g.get((gx + a) + ',' + (gy + b)) || []) { if (Math.hypot(q.m.x - m.x, q.m.y - m.y) > 0.02 + 0.01 * L || Math.abs(q.L - L) > 0.03 * L || Math.abs(q.ux * e.uy - q.uy * e.ux) < 0.15) continue; sil.add(i); sil.add(q.i); merkez.push({ x: m.x, y: m.y, L }); }
      const k = gx + ',' + gy; let l = g.get(k); if (!l) g.set(k, l = []); l.push(e); });
    return { sil, merkez };
  }
  function kucukBosluk(segs, g) {
    const sorgu = izgara(segs, 1), uc = serbestUclar(segs, sorgu).filter(u => u.deg === 0 && u.L >= 0.05), out = [], don = new Set();
    const ug = new Map(); uc.forEach((u, i) => { const k = Math.floor(u.E.x / 0.5) + ',' + Math.floor(u.E.y / 0.5); let l = ug.get(k); if (!l) ug.set(k, l = []); l.push(i); });
    uc.forEach((u, i) => { if (don.has(i)) return;
      // köşede kavuşamayan iki uç: uzantıları birbirine g'den yakın kesişir
      let best = null; const gx = Math.floor(u.E.x / 0.5), gy = Math.floor(u.E.y / 0.5);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of ug.get((gx + a) + ',' + (gy + b)) || []) { if (j === i || don.has(j)) continue; const v = uc[j]; const d = Math.hypot(v.E.x - u.E.x, v.E.y - u.E.y); if (d > g * 1.5 || d < 0.001) continue;
        const den = u.ux * v.uy - u.uy * v.ux;
        if (Math.abs(den) < 0.05) { const o = Math.abs((v.E.x - u.E.x) * -u.uy + (v.E.y - u.E.y) * u.ux); if (o > 0.02 || u.ux * v.ux + u.uy * v.uy > 0 || d > g) continue; if (!best || d < best.d) best = { d, j, X: null }; continue; }
        const t = ((v.E.x - u.E.x) * v.uy - (v.E.y - u.E.y) * v.ux) / den, w = ((v.E.x - u.E.x) * u.uy - (v.E.y - u.E.y) * u.ux) / den;
        if (t < -0.02 || w < -0.02 || t > g || w > g) continue; const dd = Math.max(t, w); if (!best || dd < best.d) best = { d: dd, j, X: { x: u.E.x + u.ux * t, y: u.E.y + u.uy * t } }; }
      const h = isin(u.E, u.ux, u.uy, g, segs, sorgu, new Set([u.i]));
      if (h && (!best || h.t <= best.d + 0.005)) { out.push({ a: u.E, b: { x: u.E.x + u.ux * h.t, y: u.E.y + u.uy * h.t }, bos: h.t }); don.add(i); return; }
      if (best) { const v = uc[best.j]; don.add(i); don.add(best.j); if (best.X) out.push({ a: u.E, b: best.X, bos: best.d }, { a: best.X, b: v.E, bos: best.d }); else out.push({ a: u.E, b: v.E, bos: best.d }); }
    });
    return out;
  }
  /** Merdivenler: eşit aralıkla (20-38 cm) yan yana giden, boyu birbirine yakın çizgiler basamaktır; dönel basamaklar ve sahanlıkla birbirine bağlanıp çıkış sırasına dizilir.
   *  o: { cizgi: [{ a, b, k: katman, st: merdiven katmanı mı }], yazi: [{ p, t, h }], daire: [{ c, r }], duvar: [{ a, b }] }
   *  Dönüş: [{ cizgi: alttan üste basamak çizgileri, basamak: [çokgen], n, en, rihtN, kot, guven, yonBelli }] */
  function merdivenler(o) {
    const U = q => Math.hypot(q.b.x - q.a.x, q.b.y - q.a.y), C = 1, uz = (p, q) => Math.hypot(p.x - q.x, p.y - q.y), H = (x, y) => Math.floor(x / C) + ',' + Math.floor(y / C);
    const ham = []; for (const q of o.cizgi) { const L = U(q); if (L < 0.55 || L > 3.6) continue; let t = Math.atan2(q.b.y - q.a.y, q.b.x - q.a.x); let a = q.a, b = q.b; if (t < -0.01) { t += Math.PI; a = q.b; b = q.a; } if (t >= Math.PI - 0.01) { t -= Math.PI; [a, b] = [b, a]; } ham.push({ a, b, L, t, m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, k: q.k, st: !!q.st }); }
    const izg = L => { const g = new Map(); L.forEach((q, i) => { q.i = i; const k = H(q.m.x, q.m.y); let l = g.get(k); if (!l) g.set(k, l = []); l.push(q); }); return (p, r) => { const s = []; for (let i = Math.floor((p.x - r) / C); i <= Math.floor((p.x + r) / C); i++) for (let j = Math.floor((p.y - r) / C); j <= Math.floor((p.y + r) / C); j++) { const l = g.get(i + ',' + j); if (l) for (const q of l) s.push(q); } return s; }; };
    const aci = (p, q) => { const d = Math.abs(p.t - q.t); return Math.min(d, Math.PI - d); }, dik = (p, q) => (q.m.x - p.m.x) * -Math.sin(p.t) + (q.m.y - p.m.y) * Math.cos(p.t), boy = (p, q) => (q.m.x - p.m.x) * Math.cos(p.t) + (q.m.y - p.m.y) * Math.sin(p.t);
    // çift çizilen basamak burnu (6 cm'ye kadar) tek çizgidir
    let L = []; { const g = izg(ham), al = new Uint8Array(ham.length); const sr = ham.slice().sort((p, q) => q.L - p.L || q.st - p.st); for (const q of sr) { if (al[q.i]) continue; al[q.i] = 1; const e = [q]; for (const r of g(q.m, 0.5)) { if (al[r.i] || aci(q, r) > 0.05) continue; const d = Math.abs(dik(q, r)); if (d > 0.062 || Math.abs(boy(q, r)) > 0.3 || r.L < q.L * 0.6) continue; al[r.i] = 1; e.push(r); } const n = e.length, or = f => { const v = e.map(f); return (Math.min(...v) + Math.max(...v)) / 2; }; const kay = or(r => dik(q, r)), vx = -Math.sin(q.t) * kay, vy = Math.cos(q.t) * kay, a = { x: q.a.x + vx, y: q.a.y + vy }, b = { x: q.b.x + vx, y: q.b.y + vy }; L.push({ a, b, L: q.L, t: q.t, m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, k: q.k, st: e.some(r => r.st), n }); } }
    const g = izg(L), yan = (p, q) => aci(p, q) < 0.045 && Math.abs(boy(p, q)) < 0.3 * Math.min(p.L, q.L) && Math.min(p.L, q.L) > 0.72 * Math.max(p.L, q.L);
    // düz kol: aynı aralıkla giden çizgiler
    const kullan = new Map(), kollar = [];
    for (const q of L) { q.kom = g(q.m, 0.42 + 0.3 * q.L).filter(r => r !== q && yan(q, r)).map(r => ({ r, d: dik(q, r) })).filter(e => Math.abs(e.d) > 0.19 && Math.abs(e.d) < 0.385); }
    const gor = new Set(); for (const q of L) { for (const yon of [1]) { const ilk = q.kom.filter(e => e.d * yon > 0).sort((x, y) => Math.abs(x.d) - Math.abs(y.d))[0]; if (!ilk) continue; const onc = q.kom.filter(e => e.d < 0 && Math.abs(Math.abs(e.d) - Math.abs(ilk.d)) < 0.03)[0]; if (onc) continue; const S = [q, ilk.r], ad = Math.abs(ilk.d); for (;;) { const u = S[S.length - 1], e = u.kom.filter(e => Math.sign(dik(q, e.r) - dik(q, u)) > 0 && Math.abs(Math.abs(e.d) - ad) < 0.03).sort((x, y) => Math.abs(Math.abs(x.d) - ad) - Math.abs(Math.abs(y.d) - ad))[0]; if (!e || S.includes(e.r) || S.length > 45) break; S.push(e.r); } kollar.push({ S, ad, st: S.filter(r => r.st).length >= S.length * 0.6 }); } }
    kollar.sort((p, q) => q.S.length - p.S.length); const K = [];
    for (const k of kollar) { const taze = k.S.filter(q => !kullan.has(q)); if (taze.length < k.S.length) continue; const n = k.S.length; if (n > 32 || n < (k.st ? 2 : 5)) continue;
      if (!k.st) { // eşit aralıklı çizgiler başka bir takımla ızgara oluyorsa ya da aynı katmanda aralarına başka çizgi giriyorsa karo, tarama, raf, ızgaradır
        const o1 = k.S[0], o2 = k.S[n - 1], m = { x: (o1.m.x + o2.m.x) / 2, y: (o1.m.y + o2.m.y) / 2 }, R = n * k.ad / 2 + 0.1; let dikey = 0, ara = 0; for (const r of g(m, Math.max(R, o1.L / 2))) { if (k.S.includes(r)) continue; const d = dik(o1, r), b = boy(o1, r), u = Math.sign(dik(o1, o2)); if (d * u < 0.03 || d * u > (n - 1) * k.ad - 0.03 || Math.abs(b) > o1.L / 2 - 0.05) continue; if (aci(o1, r) > 1.4) dikey++; else if (aci(o1, r) < 0.05) ara++; } if (dikey > 2 || ara > 1 || o1.L < 0.7 || o1.L > 3.2) continue; }
      k.S.forEach(q => kullan.set(q, k)); K.push(k); }
    if (!K.length) return [];
    // kolun iki ucundan dönel basamaklar: çizgi çizgi, 40°'ye kadar dönerek devam eder
    const zincir = K.filter(k => k.S.length >= 3 || k.st).map(k => { const z = { S: k.S.slice(), k, st: k.st }; k.z = z; return z; });
    const kat = new Set(K.flatMap(k => k.S.map(q => q.k)));
    const uza = (z, son) => { for (let g2 = 0; g2 < 14; g2++) { const S = z.S, u = son ? S[S.length - 1] : S[0], v = son ? S[S.length - 2] : S[1]; if (!v) return; const yx = u.m.x - v.m.x, yy = u.m.y - v.m.y, yl = Math.hypot(yx, yy) || 1; let en = null;
        for (const r of g(u.m, 0.75)) { if (S.includes(r) || (kullan.has(r) && kullan.get(r).S.length > 2) || !(r.st || kat.has(r.k)) || r.L < 0.6 * z.k.S[0].L || r.L > 1.75 * z.k.S[0].L) continue; const d = uz(u.m, r.m), ac = aci(u, r); if (d < 0.08 || d > 0.62 || ac > 0.75) continue; const il = ((r.m.x - u.m.x) * yx + (r.m.y - u.m.y) * yy) / yl; if (il < 0.02 && ac < 0.05) continue; if (S.some(w => w !== u && uz(w.m, r.m) < d * 0.9)) continue; if (kes(u, r)) continue; const p = d + ac * 0.3; if (!en || p < en.p) en = { r, p }; }
        if (!en) return; kullan.set(en.r, z.k); if (son) S.push(en.r); else S.unshift(en.r); } };
    const kes = (p, q) => { const f = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x); const kis = (r, f1) => ({ x: r.m.x + (f1.x - r.m.x) * 0.9, y: r.m.y + (f1.y - r.m.y) * 0.9 }), a = kis(p, p.a), b = kis(p, p.b), c = kis(q, q.a), d = kis(q, q.b); return f(a, b, c) * f(a, b, d) < 0 && f(c, d, a) * f(c, d, b) < 0; };
    zincir.sort((p, q) => q.S.length - p.S.length); for (const z of zincir) { uza(z, true); uza(z, false); }
    // sahanlık: iki zincirin ucu kol genişliğinin iki katı kadar yakınsa ve arada duvar yoksa birleşir
    const dq = o.duvar && o.duvar.length ? izgara(o.duvar, 2) : null, duvarKes = (p, q) => { if (!dq) return false; const f = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x); for (const i of dq(Math.min(p.x, q.x), Math.min(p.y, q.y), Math.max(p.x, q.x), Math.max(p.y, q.y))) { const s = o.duvar[i]; if (f(p, q, s.a) * f(p, q, s.b) < 0 && f(s.a, s.b, p) * f(s.a, s.b, q) < 0) return true; } return false; };
    const ucBilgi = (z, son) => { const S = z.S, u = son ? S[S.length - 1] : S[0], v = son ? S[S.length - 2] : S[1]; let nx = -Math.sin(u.t), ny = Math.cos(u.t); if ((u.m.x - v.m.x) * nx + (u.m.y - v.m.y) * ny < 0) { nx = -nx; ny = -ny; } return { u, nx, ny, m: u.m }; };
    const sahip = new Map(); for (const z of zincir.slice().sort((p, q) => q.S.length - p.S.length)) for (const q of z.S) if (!sahip.has(q)) sahip.set(q, z);
    const Z = zincir.filter(z => z.S.length >= 2 && z.S.every(q => sahip.get(q) === z)); // bir başka kolun uzarken aldığı çizgiler iki kez sayılmaz
    const duvarU = e => { if (!dq) return 9; const bak = c => { const h = isin({ x: c.x + e.nx * 0.02, y: c.y + e.ny * 0.02 }, e.nx, e.ny, 4, o.duvar, dq); return h ? h.t : 9; }, t = bak(e.m); if (t < 9) return t;
      const k = q => ({ x: q.x + (e.m.x - q.x) * 0.15, y: q.y + (e.m.y - q.y) * 0.15 }); return Math.min(bak(k(e.u.a)), bak(k(e.u.b))); }; // kolun ortasının karşısı pencereyse yanındaki duvara bakılır
    // yürüyüş çizgisi: iki kolun ortasını sahanlıkta birleştiren parça, dönüşün hangi uçta olduğunu gösterir
    const BAS = Z.flatMap(z => z.S), donus = (p, q) => { const mx = (p.m.x + q.m.x) / 2, my = (p.m.y + q.m.y) / 2, W = Math.hypot(q.m.x - p.m.x, q.m.y - p.m.y); return ham.some(l => { const il = (l.m.x - mx) * p.nx + (l.m.y - my) * p.ny; if (il < 0.25 || il > 2.4 || Math.abs((l.m.x - mx) * -p.ny + (l.m.y - my) * p.nx) > 0.2 || Math.abs(l.L - W) > 0.3 || BAS.some(b => uz(b.m, l.m) < 0.45 * W && aci(b, l) < 0.1)) return false; return Math.abs((l.b.x - l.a.x) * p.nx + (l.b.y - l.a.y) * p.ny) < 0.05 * l.L; }); };
    for (;;) { let en = null; for (let i = 0; i < Z.length; i++) for (let j = i + 1; j < Z.length; j++) for (const si of [true, false]) for (const sj of [true, false]) { const p = ucBilgi(Z[i], si), q = ucBilgi(Z[j], sj), W = Math.max(p.u.L, q.u.L), d = uz(p.m, q.m); if (d > 2.4 * W || d > 4.5 || d < 0.1) continue; if (Z[i].S.length + Z[j].S.length > 45) continue;
          const ic = p.nx * q.nx + p.ny * q.ny, dx = q.m.x - p.m.x, dy = q.m.y - p.m.y, il = dx * p.nx + dy * p.ny, gl = -dx * q.nx - dy * q.ny; let c;
          if (ic > 0.8) { if (Math.abs(il) > 0.7 * W || Math.abs(-dx * p.ny + dy * p.nx) < 0.7 * W) continue; const du = Math.min(duvarU(p), duvarU(q)); if (du > 3) continue; if (Z[i].S.length > 3 && Z[j].S.length > 3 && !donus(p, q) && donus(ucBilgi(Z[i], !si), ucBilgi(Z[j], !sj))) continue; c = d + du * 1.2; } // U dönüş: iki kol yan yana, sahanlık ikisinin de önünde
          else if (ic > -0.45) { if (il < 0.1 || gl < 0.1) continue; c = d; } // L dönüş
          else { if (il < 0.1 || Math.abs(-dx * p.ny + dy * p.nx) > 0.35 * W) continue; c = d; } // düz devam eden kol, arada sahanlık
          if (duvarKes(p.m, q.m)) continue; if (!en || c < en.c) en = { c, i, j, si, sj }; }
      if (!en) break; const A = Z[en.i], B = Z[en.j]; const a = en.si ? A.S : A.S.slice().reverse(), b = en.sj ? B.S.slice().reverse() : B.S; A.S = a.concat(b); A.st = A.st || B.st; Z.splice(en.j, 1); }
    // yön, rıht sayısı, basamak çokgenleri
    const out = [];
    for (const z of Z) { let S = z.S; if (S.length < (z.st ? 4 : 5)) continue; const en = S.map(q => q.L).sort((a, b) => a - b)[S.length >> 1]; if (en < 0.6) continue; const x0 = Math.min(...S.map(q => Math.min(q.a.x, q.b.x))) - 0.6, x1 = Math.max(...S.map(q => Math.max(q.a.x, q.b.x))) + 0.6, y0 = Math.min(...S.map(q => Math.min(q.a.y, q.b.y))) - 0.6, y1 = Math.max(...S.map(q => Math.max(q.a.y, q.b.y))) + 0.6, icK = p => p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1;
      const no = [], T = (o.yazi || []).filter(t => icK(t.p)); let rN = 0, rh = 0, be = 0; for (const t of T) { const m = /^(\d{1,2})$/.exec(t.t.trim()); if (m && +m[1] >= 1 && +m[1] <= 45) { let e = null; for (let i = 0; i + 1 < S.length; i++) { const c = { x: (S[i].m.x + S[i + 1].m.x) / 2, y: (S[i].m.y + S[i + 1].m.y) / 2 }, d = Math.min(uz(t.p, c), distTo(t.p, S[i]), distTo(t.p, S[i + 1])); if (!e || d < e.d) e = { d, i }; } if (e && e.d < 0.45) no.push({ n: +m[1], i: e.i, p: t.p }); }
        const r = /(\d{1,2})\s*[\/x*]\s*(\d{2}(?:[.,]\d+)?)\s*[\/x*]\s*(\d{2}(?:[.,]\d+)?)/i.exec(t.t); if (r) { const v = [r[2], r[3]].map(x => parseFloat(x.replace(',', '.'))), k1 = Math.min(...v), k2 = Math.max(...v); if (+r[1] >= 3 && +r[1] <= 45 && k1 >= 12 && k1 <= 21 && k2 >= 22 && k2 <= 40) { rN = +r[1]; rh = k1 / 100; be = k2 / 100; } } }
      let yonBelli = false; if (no.length >= 3) { const mi = no.reduce((q, e) => q + e.i, 0) / no.length, mn = no.reduce((q, e) => q + e.n, 0) / no.length, c = no.reduce((q, e) => q + (e.i - mi) * (e.n - mn), 0); if (Math.abs(c) > 0.5) { yonBelli = true; if (c < 0) S = S.slice().reverse(); } }
      if (!yonBelli) { const u0 = S[0].m, u1 = S[S.length - 1].m, dn = (o.daire || []).filter(d => d.r >= 0.02 && d.r <= 0.15 && icK(d.c)); let a = 9, b = 9; for (const d of dn) { a = Math.min(a, uz(d.c, u0)); b = Math.min(b, uz(d.c, u1)); } if (Math.min(a, b) < 0.8 && Math.abs(a - b) > 0.3) { yonBelli = true; if (b < a) S = S.slice().reverse(); } }
      // kırık çizgi (planın kesildiği yer) basamak sanılmışsa yerine iki komşusunun ortasındaki basamak gelir
      { const ar = []; for (let i = 0; i + 1 < S.length; i++) if (aci(S[i], S[i + 1]) < 0.04) { const d = Math.abs(dik(S[i], S[i + 1])); if (d > 0.19 && d < 0.4) ar.push(d); } const g0 = ar.length > 2 ? ar.sort((p, q) => p - q)[ar.length >> 1] : 0;
        if (g0) S = S.flatMap((q, i) => { const p = S[i - 1], r = S[i + 1]; if (!p || !r || aci(p, r) > 0.03 || Math.abs(boy(p, r)) > 0.25 || Math.abs(p.L - r.L) > 0.25 * p.L) return [q]; const d = Math.abs(dik(p, r)), k = Math.round(d / g0); if (k < 2 || k > 4 || Math.abs(d - k * g0) > 0.06 || (aci(p, q) < 0.04 && Math.abs(Math.abs(dik(p, q)) / g0 - Math.round(Math.abs(dik(p, q)) / g0)) < 0.15)) return [q];
          const ters = uz(p.a, r.a) > uz(p.a, r.b), A = ters ? r.b : r.a, B = ters ? r.a : r.b, N = []; for (let t = 1; t < k; t++) { const a = { x: p.a.x + (A.x - p.a.x) * t / k, y: p.a.y + (A.y - p.a.y) * t / k }, b = { x: p.b.x + (B.x - p.b.x) * t / k, y: p.b.y + (B.y - p.b.y) * t / k }; N.push(Object.assign({}, q, { a, b, L: uz(a, b), t: p.t, m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, orta: true })); } return N; }); }
      // uçları aynı yana getir: art arda gelen çizgilerin aynı uçları birbirine yakındır
      const P = []; S.forEach((q, i) => { let a = q.a, b = q.b; if (i) { const p = P[i - 1], pa = S[i - 1].m, tx = q.m.x - pa.x, ty = q.m.y - pa.y; /* yürüyüş yönünün solu hep a olur */ const sol = (a.x - b.x) * -ty + (a.y - b.y) * tx; if (uz(p.a, a) + uz(p.b, b) > uz(p.a, b) + uz(p.b, a) + 0.05) [a, b] = [b, a]; else if (Math.abs(uz(p.a, a) + uz(p.b, b) - uz(p.a, b) - uz(p.b, a)) <= 0.05 && sol < 0) [a, b] = [b, a]; } P.push({ a, b, m: q.m, L: q.L }); });
      const bas = []; for (let i = 0; i + 1 < P.length; i++) { const p = P[i], q = P[i + 1], onc = i ? P[i - 1].m : { x: 2 * p.m.x - q.m.x, y: 2 * p.m.y - q.m.y }; const Q = [p.a, p.b]; const d = uz(p.m, q.m), ek = (A, B) => { // dönüşte dış köşe
          let n1 = { x: -(p.b.y - p.a.y) / p.L, y: (p.b.x - p.a.x) / p.L }; if ((p.m.x - onc.x) * n1.x + (p.m.y - onc.y) * n1.y < 0) n1 = { x: -n1.x, y: -n1.y }; const v = { x: (q.b.x - q.a.x) / q.L, y: (q.b.y - q.a.y) / q.L }, n2 = { x: -v.y, y: v.x }, s = (A.x - B.x) * n2.x + (A.y - B.y) * n2.y, den = n1.x * v.x + n1.y * v.y; if (Math.abs(n1.x * n2.x + n1.y * n2.y) > 0.8) return null; const X = kesis(A, n1, B, n2); if (!X) return null; const a1 = (X.x - A.x) * n1.x + (X.y - A.y) * n1.y; return a1 > 0.1 && a1 < 3.2 && uz(X, B) < 3.2 && uz(X, B) > 0.1 ? X : null; };
        if (d > 0.6) { const paralel = Math.abs((p.b.x - p.a.x) * (q.b.y - q.a.y) - (p.b.y - p.a.y) * (q.b.x - q.a.x)) / p.L / q.L < 0.3; if (paralel && Math.abs((q.m.x - p.m.x) * (p.b.x - p.a.x) + (q.m.y - p.m.y) * (p.b.y - p.a.y)) / p.L > 0.6 * p.L) { // U sahanlık: dış uçlardan duvara (ya da kol genişliği kadar) uzanır
            let n = { x: -(p.b.y - p.a.y) / p.L, y: (p.b.x - p.a.x) / p.L }; if ((p.m.x - onc.x) * n.x + (p.m.y - onc.y) * n.y < 0) n = { x: -n.x, y: -n.y }; const du = Math.min(2.4, dq ? (() => { /* iki koldan da bakılır: birinin önü pencere ya da kapı boşluğuysa öbürünün gördüğü duvar geçer, kolların sırası sonucu değiştirmez */ const L = [p, q].map(w => { const h = isin({ x: w.m.x + n.x * 0.02, y: w.m.y + n.y * 0.02 }, n.x, n.y, 3, o.duvar, dq); return h ? h.t + (w.m.x - p.m.x) * n.x + (w.m.y - p.m.y) * n.y : 0; }).filter(t => t > 0); if (!L.length) for (const w of [p, q]) for (const u of [w.a, w.b]) { const c = { x: u.x + (w.m.x - u.x) * 0.15, y: u.y + (w.m.y - u.y) * 0.15 }, h = isin({ x: c.x + n.x * 0.02, y: c.y + n.y * 0.02 }, n.x, n.y, 3, o.duvar, dq); if (h) L.push(h.t + (c.x - p.m.x) * n.x + (c.y - p.m.y) * n.y); } return L.length ? Math.min(...L) : Math.max(p.L, 1); })() : Math.max(p.L, 1)); const uclar = [p.a, p.b, q.a, q.b], e = { x: (p.b.x - p.a.x) / p.L, y: (p.b.y - p.a.y) / p.L }, pr = uclar.map(w => (w.x - p.a.x) * e.x + (w.y - p.a.y) * e.y), i0 = pr.indexOf(Math.min(...pr)), i1 = pr.indexOf(Math.max(...pr)), A = uclar[i0], B = uclar[i1]; bas.push([A, B, { x: B.x + n.x * du, y: B.y + n.y * du }, { x: A.x + n.x * du, y: A.y + n.y * du }]); continue; }
          const kb = ek(p.b, q.b), ka = ek(p.a, q.a); const G = [p.a, p.b]; if (kb && uz(p.b, q.b) > uz(p.a, q.a)) G.push(kb); G.push(q.b, q.a); if (ka && uz(p.a, q.a) >= uz(p.b, q.b)) G.push(ka);
          // sahanlığın dış köşesi, basamak çizgisi eğri çizilmişse duvarı aşıp binanın dışına çıkar: köşeye giderken değilen duvarda kesilir
          const X = kb && G[2] === kb ? kb : G[G.length - 1] === ka ? ka : null, kesin = (X === kb ? [[p.b, p.m], [q.b, q.m]] : [[p.a, p.m], [q.a, q.m]]); let R = G; if (X && dq) for (const [w, m] of kesin) { const mx = m.x - w.x, my = m.y - w.y, ml = Math.hypot(mx, my) || 1, E = { x: w.x + mx / ml * 0.12, y: w.y + my / ml * 0.12 }, l = uz(w, X); if (l < 0.3) continue; const h = isin(E, (X.x - w.x) / l, (X.y - w.y) / l, l - 0.05, o.duvar, dq); if (!h || !h.dik || h.t < 0.3) continue; const t0 = o.duvar[h.j], sl = Math.hypot(t0.b.x - t0.a.x, t0.b.y - t0.a.y) || 1, yan1 = c => ((t0.b.x - t0.a.x) * (c.y - t0.a.y) - (t0.b.y - t0.a.y) * (c.x - t0.a.x)) / sl, yn = Math.sign(yan1(p.m)); if (!yn || Math.sign(yan1(q.m)) !== yn || sl < 0.1) continue;
            const Y2 = []; for (let j = 0; j < R.length; j++) { const u = R[j], v = R[(j + 1) % R.length], du = yan1(u) * yn, dv = yan1(v) * yn; if (du >= -1e-6) Y2.push(u); if ((du > 1e-6 && dv < -1e-6) || (du < -1e-6 && dv > 1e-6)) { const k = du / (du - dv); Y2.push({ x: u.x + (v.x - u.x) * k, y: u.y + (v.y - u.y) * k }); } } if (Y2.length >= 3 && Math.abs(Y.polyArea(Y2)) > 0.3) R = Y2; }
          bas.push(R); continue; }
        bas.push([p.a, p.b, q.b, q.a]); }
      // kolun ucuna eklenen kat sahanlığı ve ötesindeki birkaç çizgi (kapı eşiği, asansör kabini) merdivenin değildir: projede yazan basamak sayısı aşılıyorsa ve orada basamak numarası yoksa kesilir
      { const say = rN || (no.length >= 8 ? Math.max(...no.map(e => e.n)) : 0), al = bas.map(b => Math.abs(Y.polyArea(b))), or = al.slice().sort((a, b) => a - b)[al.length >> 1] || 0; let kes2 = true;
        const buyuk = i => Math.abs(Y.polyArea(bas[i])) > 2.5 * or, bosMu = L => !no.some(e => e.n !== say && L.some(b => Y.inPoly(e.p, b))), uygun = (yeni, L) => Math.abs(yeni - say) < Math.abs(P.length - say) && (no.length ? bosMu(L) : yeni === say);
        while (say >= 8 && kes2 && P.length > say) { kes2 = false;
          for (let k = bas.length - 1; k >= Math.max(0, bas.length - 5); k--) if (buyuk(k)) { if (uygun(k + 1, bas.slice(k))) { bas.length = k; P.length = k + 1; kes2 = true; } break; }
          if (!kes2) for (let k = 0; k < Math.min(5, bas.length); k++) if (buyuk(k)) { if (uygun(P.length - k - 1, bas.slice(0, k + 1))) { bas.splice(0, k + 1); P.splice(0, k + 1); kes2 = true; } break; } } }
      const n = P.length, top = bas.reduce((q, b) => q + Math.abs(Y.polyArea(b)), 0); if (top < 1.2) continue;
      out.push({ cizgi: P, basamak: bas, n, en, rihtN: rN && Math.abs(rN - n) <= 2 ? rN : n, yazili: rN || 0, riht: rh, genislik: be, no: no.length, noAz: no.length ? Math.min(...no.map(e => e.n)) : 0, noCok: no.length ? Math.max(...no.map(e => e.n)) : 0, yonBelli, st: z.st, alan: top, m: { x: bas.reduce((q, b) => q + b.reduce((s, p) => s + p.x, 0) / b.length, 0) / bas.length, y: bas.reduce((q, b) => q + b.reduce((s, p) => s + p.y, 0) / b.length, 0) / bas.length } }); }
    // büyük merdivenin içinde kalan küçük takım (korkuluk, ara boşluk çizgisi) ayrı merdiven değildir
    out.sort((p, q) => q.n - p.n); const kt = out.map(m => Y.bbox(m.basamak.flat()));
    return out.filter((m, i) => !out.some((r, j) => j < i && m.n < r.n * 0.6 && m.m.x > kt[j].x0 && m.m.x < kt[j].x1 && m.m.y > kt[j].y0 && m.m.y < kt[j].y1));
  }
  const distTo = (p, q) => Y.distSeg(p, q.a, q.b);
  /** Çok sayıda çizgide noktanın yakınını arama: çizgiler 1 m'lik kutulara dağıtılır. Dönen: (p, r) → r uzaklığındaki kutulara değen çizgiler. */
  function kova(L) {
    const g = new Map(); L.forEach(q => { const [a, b] = q, u = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.5)); let son = ''; for (let i = 0; i <= u; i++) { const k = Math.floor(a.x + (b.x - a.x) * i / u) + ',' + Math.floor(a.y + (b.y - a.y) * i / u); if (k === son) continue; son = k; let l = g.get(k); if (!l) g.set(k, l = []); l.push(q); } });
    return (p, r) => { const s = [], R = r + 0.5; for (let i = Math.floor(p.x - R); i <= Math.floor(p.x + R); i++) for (let j = Math.floor(p.y - R); j <= Math.floor(p.y + R); j++) { const l = g.get(i + ',' + j); if (l) for (const q of l) s.push(q); } return s; };
  }
  const kesis = (A, u, B, v) => { const d = u.x * v.y - u.y * v.x; if (Math.abs(d) < 1e-6) return null; const t = ((B.x - A.x) * v.y - (B.y - A.y) * v.x) / d; return { x: A.x + u.x * t, y: A.y + u.y * t }; };
  /** Blok ya da pafta kesim çizgisi: plan yarıda kesilmiş, duvarların uçları tek bir uzun çizgiye dayanıyor ve çizginin öbür yanında duvar yok. O yanı kapatan sınır sayılır (kesilmiş otopark, hol açık kalmaz). */
  function kesimCizgisi(duvar, cizgi) {
    const out = [], G = new Map(), kk = (x, y) => Math.floor(x) + ',' + Math.floor(y); if (!duvar.length) return out;
    // kesilen duvarın ucu açıktadır: iki yüzü birleştiren alın çizgisi yoktur (kolon ve duvar köşeleri kesim sayılmaz)
    const U = new Map(), u1 = p => Math.round(p.x * 100) + ',' + Math.round(p.y * 100); for (const q of duvar) if (Math.hypot(q.b.x - q.a.x, q.b.y - q.a.y) > 0.02) for (const p of [q.a, q.b]) { const k = u1(p); U.set(k, (U.get(k) || 0) + 1); } const bosUc = p => { let n = 0; const X = Math.round(p.x * 100), Y = Math.round(p.y * 100); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) n += U.get((X + i) + ',' + (Y + j)) || 0; return n < 2; };
    duvar.forEach((q, i) => { const L = Math.hypot(q.b.x - q.a.x, q.b.y - q.a.y); if (L < 0.3) return; for (const [E, O] of [[q.a, q.b], [q.b, q.a]]) { if (!bosUc(E)) continue; const k = kk(E.x, E.y); let l = G.get(k); if (!l) G.set(k, l = []); l.push({ E, ux: (E.x - O.x) / L, uy: (E.y - O.y) / L }); } });
    for (const c of cizgi) { const L = Math.hypot(c.b.x - c.a.x, c.b.y - c.a.y); if (L < 5 || L > 400) continue; const ux = (c.b.x - c.a.x) / L, uy = (c.b.y - c.a.y) / L, uc = [], gor = new Set();
      for (let t = 0; t <= L + 0.5; t += 0.5) { const x = c.a.x + ux * t, y = c.a.y + uy * t; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = kk(x + i, y + j); if (gor.has(k)) continue; gor.add(k); for (const e of G.get(k) || []) { const dx = e.E.x - c.a.x, dy = e.E.y - c.a.y, al = dx * ux + dy * uy, ac = -dx * uy + dy * ux; if (al < -0.1 || al > L + 0.1 || Math.abs(ac) > 0.12) continue; const dik = -e.ux * uy + e.uy * ux; if (Math.abs(dik) < 0.4) continue; if (!uc.some(u => Math.abs(u.al - al) < 0.04)) uc.push({ al, yon: Math.sign(dik) }); } } }
      if (uc.length < 4) continue; const a0 = Math.min(...uc.map(u => u.al)), a1 = Math.max(...uc.map(u => u.al)); if (a1 - a0 < 3) continue; const s = uc.reduce((q, u) => q + u.yon, 0); if (Math.abs(s) < uc.length - 0.5) continue; // bütün duvarlar aynı yandan gelir
      const bos = Math.sign(s); let dolu = 0, karsi = 0; for (const q of duvar) { const m = { x: (q.a.x + q.b.x) / 2 - c.a.x, y: (q.a.y + q.b.y) / 2 - c.a.y }, al = m.x * ux + m.y * uy, ac = (-m.x * uy + m.y * ux) * bos; if (al < a0 || al > a1 || Math.abs(ac) < 0.13 || Math.abs(ac) > 6) continue; const l = Math.min(6, Math.hypot(q.b.x - q.a.x, q.b.y - q.a.y)); if (ac > 0) karsi += l; else dolu += l; }
      if (dolu < 10 || karsi > 0.02 * dolu) continue; if (out.some(o => Math.hypot(o.a.x - c.a.x - ux * a0, o.a.y - c.a.y - uy * a0) < 0.2)) continue;
      out.push({ a: { x: c.a.x + ux * (a0 - 0.05), y: c.a.y + uy * (a0 - 0.05) }, b: { x: c.a.x + ux * (a1 + 0.05), y: c.a.y + uy * (a1 + 0.05) }, uc: uc.length }); }
    return out;
  }
  /** Kapalı otopark gibi büyük mekânın adı yazıyor ama sınırı kapanmıyor: araç rampasının ağzı açık, plan komşu blokta kesilmiş. Rampanın yön okları (V biçimli, iki ucu
   *  duvara değen eş çizgiler) ve duvar uçlarının dayandığı, öbür yanı boş uzun çizgi sınır sayılınca adı çeviren en küçük yüz aranır.
   *  o: { p: adın yeri, sinir: [{a,b}], duvar: [{a,b}], sekil: [[nokta...]] duvar olmayan açık çizgiler, yuzey: facesFromSegments, enAz: m² } → { pts, area, ek: [{a,b}] } | null */
  function acikOtopark(o) {
    const R = o.R || 140, ic = q => Math.max(q.a.x, q.b.x) > o.p.x - R && Math.min(q.a.x, q.b.x) < o.p.x + R && Math.max(q.a.y, q.b.y) > o.p.y - R && Math.min(q.a.y, q.b.y) < o.p.y + R, uz = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
    const S = o.sinir.filter(ic), D = o.duvar.filter(ic); if (D.length < 8) return null; const sorgu = izgara(D, 1), yakin = q => [...sorgu(q.x - 0.12, q.y - 0.12, q.x + 0.12, q.y + 0.12)].some(i => Y.distSeg(q, D[i].a, D[i].b) < 0.12), ek = [], G = new Map(), uzun = [];
    for (const P of o.sekil) { if (!ic({ a: P[0], b: P[P.length - 1] })) continue; for (let i = 0; i + 1 < P.length; i++) if (uz(P[i], P[i + 1]) >= 8) uzun.push({ a: P[i], b: P[i + 1] });
      if (P.length !== 3) continue; const [a, m, b] = P, u = uz(a, m), v = uz(m, b); if (u < 1 || u > 8 || Math.abs(u - v) > 0.12 * Math.max(u, v)) continue; const w = uz(a, b); if (w > 0.985 * (u + v) || w < 0.5 * (u + v) || !yakin(a) || !yakin(b)) continue; const k = Math.round(u * 5) + ',' + Math.round(w * 5); if (!G.has(k)) G.set(k, []); G.get(k).push(P); }
    const uzat = (a, b, d) => { const l = uz(a, b) || 1; return { x: a.x + (a.x - b.x) / l * d, y: a.y + (a.y - b.y) / l * d }; };
    for (const L of G.values()) if (L.length >= 4) for (const [a, m, b] of L) ek.push({ a: uzat(a, m, 0.13), b: m }, { a: m, b: uzat(b, m, 0.13) });
    for (const c of uzun) { const L = uz(c.a, c.b), ux = (c.b.x - c.a.x) / L, uy = (c.b.y - c.a.y) / L, T = [], yer = q => ({ t: (q.x - c.a.x) * ux + (q.y - c.a.y) * uy, n: -(q.x - c.a.x) * uy + (q.y - c.a.y) * ux }); let art = 0, eks = 0;
      const K = D.map(q => [yer(q.a), yer(q.b)]); for (const [p, q] of K) { const l = Math.hypot(q.t - p.t, q.n - p.n); if (l < 0.3 || Math.abs(q.n - p.n) < 0.4 * l) continue; const en = Math.min(p.n, q.n), bo = Math.max(p.n, q.n); if (en > 0.12 || bo < -0.12) continue; const t = p.t + (q.t - p.t) * Math.max(0, Math.min(1, -p.n / (q.n - p.n))); if (t < -0.1 || t > L + 0.1 || T.some(x => Math.abs(x - t) < 0.04)) continue; T.push(t); }
      if (T.length < 4) continue; const t0 = Math.min(...T), t1 = Math.max(...T); if (t1 - t0 < 3) continue;
      for (const [p, q] of K) { const t = (p.t + q.t) / 2, n = (p.n + q.n) / 2; if (t < t0 || t > t1 || Math.abs(n) < 0.13 || Math.abs(n) > 6) continue; const l = Math.min(6, Math.hypot(q.t - p.t, q.n - p.n)); if (n > 0) art += l; else eks += l; }
      if (Math.max(art, eks) < 10 || Math.min(art, eks) > 0.25 * Math.max(art, eks)) continue; const N = t => ({ x: c.a.x + ux * t, y: c.a.y + uy * t }); ek.push({ a: N(t0 - 0.05), b: N(t1 + 0.05), kesim: true }); }
    if (!ek.length) return null;
    // tek bir kesim çizgisi yetiyorsa en geniş mekânı veren alınır (içeriden geçen çizgi mekânı bölmesin), yetmiyorsa hepsi birlikte denenir
    const rampa = ek.filter(e => !e.kesim), kesim = ek.filter(e => e.kesim), dene = E => { const F = o.yuzey(S.concat(E), { tol: 0.005, gap: 0.05, cell: 0.5 }).faces.filter(f => f.area >= (o.enAz || 100) && Y.inPoly(o.p, f.pts)).sort((a, b) => a.area - b.area)[0]; return F ? { pts: F.pts, area: F.area, ek: E } : null; };
    // iki yanı da aynı mekân olan yön oku sınır değildir (rampa mekânın içinde kalmış): çıkarılıp yeniden bakılır
    const sade = F => { const g = F.ek.filter(e => { if (e.kesim) return true; const L = uz(e.a, e.b), m = { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 }, nx = -(e.b.y - e.a.y) / L * 0.05, ny = (e.b.x - e.a.x) / L * 0.05; return !(Y.inPoly({ x: m.x + nx, y: m.y + ny }, F.pts) && Y.inPoly({ x: m.x - nx, y: m.y - ny }, F.pts)); }); if (g.length === F.ek.length) return F; const K = dene(g); return K && K.area < 1.1 * F.area ? K : F; };
    let en = rampa.length ? dene(rampa) : null; if (en) return sade(en); for (const k of kesim) { const F = dene(rampa.concat([k])); if (F && (!en || F.area > en.area)) en = F; }
    en = en || (kesim.length > 1 ? dene(ek) : null); return en && sade(en);
  }
  /** Dilatasyon derzi ve benzeri dar aralık: iki kolon ya da iki duvar birkaç santim arayla sırt sırta durur, aradan dışarı çıkılıyor görünür. Aralığın ağızları kapatılır (oda bu yarıktan sızmaz). */
  function derzKapat(segs, g) {
    const sorgu = izgara(segs, 1), out = [], var1 = new Set(), an = q => Math.round(q.x * 100) + ',' + Math.round(q.y * 100);
    for (let i = 0; i < segs.length; i++) { const s = segs[i], L = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y); if (L < 0.12) continue; const ux = (s.b.x - s.a.x) / L, uy = (s.b.y - s.a.y) / L;
      for (const P of [s.a, s.b]) for (const j of sorgu(P.x - g, P.y - g, P.x + g, P.y + g)) { if (j === i) continue; const t = segs[j], M = Math.hypot(t.b.x - t.a.x, t.b.y - t.a.y); if (M < 0.12) continue; const vx = (t.b.x - t.a.x) / M, vy = (t.b.y - t.a.y) / M; if (Math.abs(ux * vy - uy * vx) > 0.035) continue;
        const d = Math.abs((P.x - t.a.x) * -vy + (P.y - t.a.y) * vx), e = (P.x - t.a.x) * vx + (P.y - t.a.y) * vy; if (d < 0.008 || d > g || e < -0.004 || e > M + 0.004) continue;
        // aralık boyunca gerçekten yan yana mı (en az 12 cm)
        const f = e + (P === s.a ? 1 : -1) * L * (ux * vx + uy * vy); if (Math.min(M, Math.max(e, f)) - Math.max(0, Math.min(e, f)) < 0.12) continue;
        const Q = { x: t.a.x + vx * e, y: t.a.y + vy * e }, k = an(P) + '|' + an(Q), k2 = an(Q) + '|' + an(P); if (var1.has(k) || var1.has(k2)) continue; var1.add(k); out.push({ a: P, b: Q, bos: d }); } }
    return out;
  }

  /** Sıva çizgilerinden, arkasında (en çok 7 cm içinde, paralel) duvar yüzü olmayan parçalar. Duvarın önünde giden sıva oda sınırı sayılmaz: sayılırsa
   *  oda sıva yüzüne göre çıkar ve her kenarda 2-3 cm eksik ölçülür; projedeki alan yazıları ve ölçüler kaba duvardandır. */
  function sivaArtigi(siva, duvar) {
    const out = []; if (!duvar.length) return siva.map(q => ({ a: q.a, b: q.b })); const sorgu = izgara(duvar, 1), M = 0.07;
    for (const s of siva) { const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y, L = Math.hypot(dx, dy); if (L < 0.12) continue; const ux = dx / L, uy = dy / L, P = [];
      for (const j of sorgu(Math.min(s.a.x, s.b.x) - M, Math.min(s.a.y, s.b.y) - M, Math.max(s.a.x, s.b.x) + M, Math.max(s.a.y, s.b.y) + M)) { const q = duvar[j], sx = q.b.x - q.a.x, sy = q.b.y - q.a.y, sl = Math.hypot(sx, sy); if (sl < 0.02 || Math.abs(sx * uy - sy * ux) / sl > 0.03) continue;
        const o = ((q.a.x + q.b.x) / 2 - s.a.x) * -uy + ((q.a.y + q.b.y) / 2 - s.a.y) * ux; if (Math.abs(o) > M) continue; const t0 = (q.a.x - s.a.x) * ux + (q.a.y - s.a.y) * uy, t1 = (q.b.x - s.a.x) * ux + (q.b.y - s.a.y) * uy, a = Math.max(0, Math.min(t0, t1) - M), b = Math.min(L, Math.max(t0, t1) + M); if (b > a) P.push([a, b]); }
      P.sort((p, q) => p[0] - q[0]); let q = 0; const ekle = (a, b) => { if (b - a >= 0.12) out.push({ a: { x: s.a.x + ux * a, y: s.a.y + uy * a }, b: { x: s.a.x + ux * b, y: s.a.y + uy * b } }); };
      for (const [a, b] of P) { if (a > q) ekle(q, a); q = Math.max(q, b); } ekle(q, L); }
    return out;
  }
  /** Sıva çizgisi kaldırılınca duvara 2-3 cm kala havada kalan bölme, cam ve korkuluk çizgileri: ucu sıva çizgisinde bitenler kendi doğrultusunda duvar yüzüne uzatılır. */
  function sivadanDuvara(liste, siva, duvar) {
    if (!siva.length || !duvar.length || !liste.length) return liste; const S = izgara(siva, 1), D = izgara(duvar, 1), M = 0.09;
    const ucla = (p, q) => { const L = Math.hypot(p.x - q.x, p.y - q.y); if (L < 0.1) return p; const ux = (p.x - q.x) / L, uy = (p.y - q.y) / L; let sv = false;
      for (const j of S(p.x - 0.015, p.y - 0.015, p.x + 0.015, p.y + 0.015)) { const s = siva[j], dx = s.b.x - s.a.x, dy = s.b.y - s.a.y, l = Math.hypot(dx, dy); if (l < 0.02 || Math.abs(ux * dy - uy * dx) / l < 0.5) continue; const t = ((p.x - s.a.x) * dx + (p.y - s.a.y) * dy) / l, o = Math.abs((p.x - s.a.x) * dy - (p.y - s.a.y) * dx) / l; if (o < 0.015 && t > -0.03 && t < l + 0.03) { sv = true; break; } }
      if (!sv) return p; let en = M; for (const j of D(p.x - M, p.y - M, p.x + M, p.y + M)) { const s = duvar[j], dx = s.b.x - s.a.x, dy = s.b.y - s.a.y, k = ux * dy - uy * dx; if (Math.abs(k) < 1e-9) continue; const t = ((s.a.x - p.x) * dy - (s.a.y - p.y) * dx) / k, w = ((s.a.x - p.x) * uy - (s.a.y - p.y) * ux) / k, l = Math.hypot(dx, dy); if (t > -0.002 && t < en && w > -0.03 / (l || 1) && w < 1 + 0.03 / (l || 1)) en = t; }
      return en < M && en > 0.002 ? { x: p.x + ux * en, y: p.y + uy * en } : p; };
    return liste.map(q => { const a = ucla(q.a, q.b), b = ucla(q.b, q.a); return a === q.a && b === q.b ? q : Object.assign({}, q, { a, b }); });
  }
  /** Sıva çizgisi halkaları: duvar yüzünden içeride, odayı çepeçevre dolaşan kapalı çizgi. Kapı ve pencere boşluklarından da kesintisiz geçtiği için
   *  odanın sınırını eksiksiz verir. Her kenar kendi duvar yüzüne taşınır. Dönen: { halka: duvar yüzüne taşınmış çokgenler, at: duvar dibinde giden sıva çizgisi mi }. */
  function sivaHalkalari(polys, duvar) {
    const sorgu = izgara(duvar, 1), halka = [], dis = [];
    // kenarın dışındaki (sg yönünde) en yakın paralel duvar yüzü: uzaklık ve örtüşen boy
    const yuz = (a, b, ox, oy) => { const L = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, par = []; const M = 0.09;
      for (const j of sorgu(Math.min(a.x, b.x) - M, Math.min(a.y, b.y) - M, Math.max(a.x, b.x) + M, Math.max(a.y, b.y) + M)) { const q = duvar[j], sx = q.b.x - q.a.x, sy = q.b.y - q.a.y, sl = Math.hypot(sx, sy); if (sl < 0.03 || Math.abs(sx * uy - sy * ux) / sl > 0.02) continue;
        const o = ((q.a.x + q.b.x) / 2 - a.x) * ox + ((q.a.y + q.b.y) / 2 - a.y) * oy; if (Math.abs(o) > 0.08) continue; const t0 = (q.a.x - a.x) * ux + (q.a.y - a.y) * uy, t1 = (q.b.x - a.x) * ux + (q.b.y - a.y) * uy, s0 = Math.max(0, Math.min(t0, t1)), s1 = Math.min(L, Math.max(t0, t1)); if (s1 - s0 < 0.02) continue; par.push({ o, s0, s1 }); }
      return par; };
    const ort = (l, L) => { l.sort((a, b) => a.s0 - b.s0); let q = 0, t = 0; for (const h of l) { if (h.s1 <= q) continue; t += h.s1 - Math.max(q, h.s0); q = h.s1; } return Math.min(t, L); };
    for (const P0 of polys) {
      const P = P0.filter((q, i) => { const r = P0[(i + 1) % P0.length]; return Math.hypot(r.x - q.x, r.y - q.y) > 1e-4; }); const n = P.length; if (n < 4) continue;
      let A = 0; for (let i = 0; i < n; i++) A += P[i].x * P[(i + 1) % n].y - P[(i + 1) % n].x * P[i].y; const sg = Math.sign(A); if (!sg || Math.abs(A) / 2 < 0.6) continue;
      let boy = 0, disB = 0, icB = 0; const K = [], ds = [];
      for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], L = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, ox = sg > 0 ? uy : -uy, oy = sg > 0 ? -ux : ux;
        const par = yuz(a, b, ox, oy), d = par.filter(h => h.o >= -0.002), ic = par.filter(h => h.o < -0.004), dB = ort(d, L), iB = ort(ic, L); boy += L; disB += dB; icB += iB;
        let o = null; if (d.length && dB >= Math.min(0.3 * L, 0.3)) { const s = new Map(); for (const h of d) { const k = Math.round(h.o * 200); s.set(k, (s.get(k) || 0) + h.s1 - h.s0); } o = [...s.entries()].sort((x, y) => y[1] - x[1])[0][0] / 200; const y = d.filter(h => Math.abs(h.o - o) < 0.004); o = y.reduce((q, h) => q + h.o * (h.s1 - h.s0), 0) / y.reduce((q, h) => q + h.s1 - h.s0, 0); ds.push([o, dB]); }
        K.push({ a, L, ux, uy, ox, oy, o }); }
      if (icB > 0.45 * boy && icB > disB) { dis.push(P); continue; } // binanın dışını dolaşan sıva
      if (disB < 0.45 * boy) continue;
      ds.sort((x, y) => x[0] - y[0]); let yari = ds.reduce((q, x) => q + x[1], 0) / 2, med = 0; for (const x of ds) { med = x[0]; yari -= x[1]; if (yari <= 0) break; }
      for (const e of K) { if (e.o === null) e.o = med; e.px = e.a.x + e.ox * e.o; e.py = e.a.y + e.oy * e.o; }
      const Q = []; for (let i = 0; i < n; i++) { const e = K[(i + n - 1) % n], f = K[i], den = e.ux * f.uy - e.uy * f.ux;
        if (Math.abs(den) < 1e-3) { Q.push({ x: f.a.x + e.ox * e.o, y: f.a.y + e.oy * e.o }); if (Math.abs(e.o - f.o) > 0.002) Q.push({ x: f.px, y: f.py }); continue; }
        const t = ((f.px - e.px) * f.uy - (f.py - e.py) * f.ux) / den; Q.push({ x: e.px + e.ux * t, y: e.py + e.uy * t }); }
      halka.push({ pts: Q, ham: P, pay: disB / boy, d: med });
    }
    return { halka, dis };
  }
  /** Kesintisiz çizilmiş duvarın üstüne konmuş pencereler: duvar çizgileri pencerede kopmaz, doğrama üstüne bindirilir.
   *  Dönen: { liste: [{ mid, w, ux, uy, depth }], sil: sınır sayılmaması gereken pencere çizgilerinin sıra numaraları }. */
  function duvarUstuPencere(segs) {
    const dv = [], pen = []; segs.forEach((q, i) => { if (q.w) dv.push(q); else if (q.pen) pen.push(i); }); const liste = [], sil = new Set(); if (!dv.length || !pen.length) return { liste, sil };
    const sD = izgara(dv, 1), G = [], pSeg = pen.map(i => segs[i]), sP = izgara(pSeg, 1);
    for (const i of pen) { const s = segs[i], L = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y); if (L < 0.25 || L > 8) continue; const ux = (s.b.x - s.a.x) / L, uy = (s.b.y - s.a.y) / L, m = { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 };
      if (G.some(g => Math.abs(g.ux * uy - g.uy * ux) < 0.02 && Math.abs((m.x - g.m.x) * -g.uy + (m.y - g.m.y) * g.ux - (g.o0 + g.o1) / 2) < (g.o1 - g.o0) / 2 + 0.01 && (m.x - g.m.x) * g.ux + (m.y - g.m.y) * g.uy > g.s0 && (m.x - g.m.x) * g.ux + (m.y - g.m.y) * g.uy < g.s1)) continue;
      const of = new Map();
      for (const j of sD(m.x - Math.abs(ux) * L / 2 - 0.5, m.y - Math.abs(uy) * L / 2 - 0.5, m.x + Math.abs(ux) * L / 2 + 0.5, m.y + Math.abs(uy) * L / 2 + 0.5)) { const q = dv[j], sx = q.b.x - q.a.x, sy = q.b.y - q.a.y, sl = Math.hypot(sx, sy); if (sl < 0.05 || Math.abs(sx * uy - sy * ux) / sl > 0.01) continue; const o = (q.a.x - m.x) * -uy + (q.a.y - m.y) * ux; if (Math.abs(o) > 0.5) continue; const t0 = (q.a.x - m.x) * ux + (q.a.y - m.y) * uy, t1 = (q.b.x - m.x) * ux + (q.b.y - m.y) * uy, k = Math.round(o * 100); (of.get(k) || of.set(k, { o, l: [] }).get(k)).l.push([Math.min(t0, t1), Math.max(t0, t1)]); }
      let o0 = -9, o1 = 9; for (const { o, l } of of.values()) { l.sort((a, b) => a[0] - b[0]); let q = -L / 2 + 0.03; for (const [a, b] of l) if (a <= q + 0.01 && b > q) q = b; if (q < L / 2 - 0.03) continue; if (o <= 0.004 && o > o0) o0 = o; if (o >= -0.004 && o < o1) o1 = o; }
      if (o0 < -0.5 || o1 > 0.5 || o1 - o0 < 0.06 || o1 - o0 > 0.5) continue;
      // aynı gövdedeki komşu doğrama çizgileriyle birlikte pencerenin bütün eni
      let s0 = -L / 2, s1 = L / 2, b = true; const kom = []; for (const j of sP(m.x - Math.abs(ux) * 5 - 0.5, m.y - Math.abs(uy) * 5 - 0.5, m.x + Math.abs(ux) * 5 + 0.5, m.y + Math.abs(uy) * 5 + 0.5)) { const q = pSeg[j], n0 = (q.a.x - m.x) * -uy + (q.a.y - m.y) * ux, n1 = (q.b.x - m.x) * -uy + (q.b.y - m.y) * ux; if (Math.min(n0, n1) < o0 - 0.3 || Math.max(n0, n1) > o1 + 0.3) continue; const t0 = (q.a.x - m.x) * ux + (q.a.y - m.y) * uy, t1 = (q.b.x - m.x) * ux + (q.b.y - m.y) * uy; kom.push([Math.min(t0, t1), Math.max(t0, t1), j]); }
      while (b) { b = false; for (const [a, c] of kom) if (a <= s1 + 0.12 && c >= s0 - 0.12 && (a < s0 - 1e-4 || c > s1 + 1e-4)) { s0 = Math.min(s0, a); s1 = Math.max(s1, c); b = true; } if (s1 - s0 > 12) break; }
      if (s1 - s0 > 12) continue;
      G.push({ m, ux, uy, o0, o1, s0, s1 }); for (const [a, c, j] of kom) if (a >= s0 - 0.01 && c <= s1 + 0.01) sil.add(pen[j]); }
    for (const g of G) { const w = g.s1 - g.s0; if (w < 0.3 || w > 8) continue; const c = (g.s0 + g.s1) / 2, o = (g.o0 + g.o1) / 2; liste.push({ mid: { x: g.m.x + g.ux * c - g.uy * o, y: g.m.y + g.uy * c + g.ux * o }, w, ux: g.ux, uy: g.uy, depth: g.o1 - g.o0 }); }
    return { liste, sil };
  }
  /** Dış duvardan kontrol: planı dışarıdan çevreler (dış boşluk, duvar çizgilerine çarpana kadar yayılır), içeride kalan alandan odaları ve duvar
   *  gövdelerini düşer; oda genişliğinde artan yerleri döndürür. Yüzey çıkarmadan bağımsızdır: odaların bulunma yolundaki bir hata burada da tekrarlanmaz.
   *  o: { segs, odalar: [çokgen], acik: [balkon, teras çokgenleri], dolu: [çokgen], kal }. Dönen: { ic: duvarlar dahil iç alan, artan: [{ x, y, a, r, kutu }], sizinti } */
  function disKontrol(o) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const P of o.odalar.concat(o.acik || [])) for (const q of P) { if (q.x < x0) x0 = q.x; if (q.y < y0) y0 = q.y; if (q.x > x1) x1 = q.x; if (q.y > y1) y1 = q.y; }
    if (!(x1 > x0)) return null; const M = 5; x0 -= M; y0 -= M; x1 += M; y1 += M; const c = Math.max(0.06, Math.sqrt((x1 - x0) * (y1 - y0) / 1.6e6)); if (c > 0.12) return null;
    const W = Math.ceil((x1 - x0) / c), H = Math.ceil((y1 - y0) / c), N = W * H, G = new Uint8Array(N); // 1 duvar, 2 oda, 4 dolu, 8 dış
    const ix = x => Math.floor((x - x0) / c), iy = y => Math.floor((y - y0) / c);
    for (const s of o.segs) { const L = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y); if (Math.max(s.a.x, s.b.x) < x0 || Math.min(s.a.x, s.b.x) > x1 || Math.max(s.a.y, s.b.y) < y0 || Math.min(s.a.y, s.b.y) > y1) continue; const n = Math.max(1, Math.ceil(L / (c * 0.45))); let pi = -1, pj = -1; for (let k = 0; k <= n; k++) { const i = ix(s.a.x + (s.b.x - s.a.x) * k / n), j = iy(s.a.y + (s.b.y - s.a.y) * k / n); if (i >= 0 && j >= 0 && i < W && j < H) { G[j * W + i] |= 1; if (pi >= 0 && i !== pi && j !== pj && pi < W && pj < H) G[pj * W + i] |= 1; } pi = i; pj = j; } }
    const boya = (P, b) => { let a = Infinity, z = -Infinity; for (const q of P) { if (q.y < a) a = q.y; if (q.y > z) z = q.y; } for (let j = Math.max(0, iy(a)); j <= Math.min(H - 1, iy(z)); j++) { const y = y0 + (j + 0.5) * c, X = []; for (let i = 0; i < P.length; i++) { const u = P[i], v = P[(i + 1) % P.length]; if ((u.y > y) !== (v.y > y)) X.push(u.x + (y - u.y) / (v.y - u.y) * (v.x - u.x)); } X.sort((p, q) => p - q); for (let k = 0; k + 1 < X.length; k += 2) for (let i = Math.max(0, ix(X[k] + c * 0.5)); i <= Math.min(W - 1, ix(X[k + 1] - c * 0.5)); i++) G[j * W + i] |= b; } };
    for (const P of o.odalar) boya(P, 2); for (const P of o.acik || []) boya(P, 16 | 2); for (const P of o.dolu || []) boya(P, 4); // acik: balkon, teras (dışarıda kalması olağandır)
    // duvara uzaklık (hücre), sonra dış boşluğun yayılması: 25 cm'den dar aralıktan geçmez
    const uzak = sart => { const D = new Uint16Array(N).fill(60000); for (let k = 0; k < N; k++) if (sart(k)) D[k] = 0; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i; let d = D[k]; if (!d) continue; if (i) d = Math.min(d, D[k - 1] + 5); if (j) { d = Math.min(d, D[k - W] + 5); if (i) d = Math.min(d, D[k - W - 1] + 7); if (i < W - 1) d = Math.min(d, D[k - W + 1] + 7); } D[k] = d; } for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) { const k = j * W + i; let d = D[k]; if (!d) continue; if (i < W - 1) d = Math.min(d, D[k + 1] + 5); if (j < H - 1) { d = Math.min(d, D[k + W] + 5); if (i < W - 1) d = Math.min(d, D[k + W + 1] + 7); if (i) d = Math.min(d, D[k + W - 1] + 7); } D[k] = d; } return D; };
    const D1 = uzak(k => (G[k] & 1) !== 0), esik = 0.125 / c * 5, Q = new Int32Array(N); let a = 0, b = 0; const koy = k => { if (!(G[k] & 8) && D1[k] > esik) { G[k] |= 8; Q[b++] = k; } };
    for (let i = 0; i < W; i++) { koy(i); koy((H - 1) * W + i); } for (let j = 0; j < H; j++) { koy(j * W); koy(j * W + W - 1); }
    while (a < b) { const k = Q[a++], i = k % W; if (i) koy(k - 1); if (i < W - 1) koy(k + 1); if (k >= W) koy(k - W); if (k < N - W) koy(k + W); }
    { let on = Array.from(Q.subarray(0, b)); for (let ad = Math.ceil(0.125 / c) + 1; ad > 0; ad--) { const ye = []; for (const k of on) { const i = k % W; for (const q of [i ? k - 1 : -1, i < W - 1 ? k + 1 : -1, k - W, k + W]) if (q >= 0 && q < N && !(G[q] & 9)) { G[q] |= 8; ye.push(q); } } on = ye; } }
    let odaN = 0, odaDis = 0, ic = 0; for (let k = 0; k < N; k++) { if ((G[k] & 2) && !(G[k] & 16)) { odaN++; if (G[k] & 8) odaDis++; } if (!(G[k] & 8)) ic++; }
    const D2 = uzak(k => (G[k] & 15) !== 0), rMin = Math.max(0.27, (o.kal || 0.2) * 0.8) / c * 5, artan = [], gor = new Uint8Array(N);
    for (let k0 = 0; k0 < N; k0++) { if (gor[k0] || (G[k0] & 15) || D2[k0] < rMin) continue; let n = 0, bx = 0, r = 0, tr = 0, i0 = W, i1 = 0, j0 = H, j1 = 0, komsu = false; a = 0; b = 0; Q[b++] = k0; gor[k0] = 1;
      while (a < b) { const k = Q[a++], i = k % W, j = (k - i) / W; n++; if (D2[k] > r) { r = D2[k]; bx = k; } if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; for (const q of [i ? k - 1 : -1, i < W - 1 ? k + 1 : -1, k - W, k + W]) { if (q < 0 || q >= N || gor[q]) continue; if (G[q] & 2) komsu = true; if (G[q] & 15) continue; gor[q] = 1; Q[b++] = q; } }
      const A = n * c * c; if (A < 0.35) continue; const X = x0 + (bx % W + 0.5) * c, Y0 = y0 + (Math.floor(bx / W) + 0.5) * c;
      // plana ait değilse (yandaki detay, çerçeve) sayılmaz: çevresinde 0,8 m içinde oda olmalı
      if (!komsu) { const m = Math.ceil(0.8 / c); let yak = false; for (let t = 0; t < b && !yak; t += 3) { const k = Q[t], i = k % W, j = (k - i) / W; for (const [di, dj] of [[m, 0], [-m, 0], [0, m], [0, -m], [m >> 1, 0], [-(m >> 1), 0], [0, m >> 1], [0, -(m >> 1)]]) { const u = i + di, v = j + dj; if (u >= 0 && v >= 0 && u < W && v < H && G[v * W + u] & 2) { yak = true; break; } } } if (!yak) continue; }
      artan.push({ x: X, y: Y0, a: A, r: r / 5 * c, komsu, kutu: { x0: x0 + i0 * c, y0: y0 + j0 * c, x1: x0 + (i1 + 1) * c, y1: y0 + (j1 + 1) * c } }); }
    return { ic: ic * c * c, artan: artan.sort((p, q) => q.a - p.a), sizinti: odaN ? odaDis / odaN : 0, c };
  }

  /** Kapı ve geçiş ağızlarını duvar yüzüne getirir. Odanın bir kenarı aynı doğru üzerinde ikiye ayrılıp arada kapı boşluğuna giriyorsa (eşik), ya da eğik
   *  kapanmış kapı yüzünden birkaç santim içeri kaçıyorsa, aradaki parça duvarın yüzüyle düzlenir. Arkasında duvar çizgisi olan niş ve çıkıntıya dokunulmaz.
   *  sorgu(x0, y0, x1, y1) → duvar çizgileri. Dönen: yeni çokgen ya da null. */
  function agizDuzelt(pts, sorgu) {
    let P = pts.slice(), degisti = false; const uz = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1; return ((p.x - a.x) * dy - (p.y - a.y) * dx) / L; };
    // aynı doğru üzerindeki ara noktalar atılır
    const sade = Q => { let v = true; while (v && Q.length > 4) { v = false; for (let i = 0; i < Q.length; i++) { const a = Q[(i + Q.length - 1) % Q.length], b = Q[i], c = Q[(i + 1) % Q.length], L = Math.hypot(c.x - a.x, c.y - a.y); if (Math.hypot(b.x - a.x, b.y - a.y) < 1e-4 || (L > 1e-6 && Math.abs(uz(b, a, c)) < 0.0015 && (b.x - a.x) * (c.x - a.x) + (b.y - a.y) * (c.y - a.y) > 0 && (b.x - c.x) * (a.x - c.x) + (b.y - c.y) * (a.y - c.y) > 0) || (Math.hypot(c.x - b.x, c.y - b.y) > 1e-4 && (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) < 0 && Math.abs(uz(c, a, b)) < 0.0015)) { Q = Q.filter((q, k) => k !== i); v = true; break; } } } return Q; };
    const dolu = (a, b) => { const L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 0.02) return 1; const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, l = []; for (const q of sorgu(Math.min(a.x, b.x) - 0.02, Math.min(a.y, b.y) - 0.02, Math.max(a.x, b.x) + 0.02, Math.max(a.y, b.y) + 0.02)) { const sx = q.b.x - q.a.x, sy = q.b.y - q.a.y, sl = Math.hypot(sx, sy); if (sl < 0.01 || Math.abs(sx * uy - sy * ux) / sl > 0.02 || Math.abs(uz(q.a, a, b)) > 0.012) continue; const t0 = (q.a.x - a.x) * ux + (q.a.y - a.y) * uy, t1 = (q.b.x - a.x) * ux + (q.b.y - a.y) * uy, s = Math.max(0, Math.min(t0, t1)), e = Math.min(L, Math.max(t0, t1)); if (e > s) l.push([s, e]); } l.sort((p, q) => p[0] - q[0]); let t = 0, m = 0; for (const [s, e] of l) { if (e <= m) continue; t += e - Math.max(s, m); m = e; } return t / L; };
    // çokgenin kendine değdiği yerdeki küçük halka (kapıya bağlı etiket dairesi, doğrama ucu) sınır değildir
    const alan = Q => { let t = 0; for (let i = 0; i < Q.length; i++) { const p = Q[i], q = Q[(i + 1) % Q.length]; t += p.x * q.y - q.x * p.y; } return t / 2; }, A0 = alan(P);
    for (let v = true; v;) { v = false; for (let i = 0; i < P.length && !v; i++) for (let j = i + 2; j < P.length; j++) { if (j - i > P.length - 3 && i === 0) break; if (Math.hypot(P[i].x - P[j].x, P[i].y - P[j].y) > 0.002) continue; const H = P.slice(i, j), D = P.slice(0, i).concat(P.slice(j)), h = Math.abs(alan(H)), k = H.length < 3 || h < Math.abs(alan(D)) ? D : H; if (k.length < 4 || Math.abs(Math.abs(alan(k)) - Math.abs(A0)) > Math.min(0.5, 0.08 * Math.abs(A0))) continue; P = k; v = degisti = true; break; } }
    P = sade(P); if (P.length !== pts.length) degisti = true;
    for (let tur = 0; tur < 12; tur++) { let yapildi = false; const n = P.length; if (n < 6) break;
      dis: for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 0.04) continue; const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
        for (let m = 2; m <= Math.min(24, n - 3); m++) { const c = P[(i + m) % n], d = P[(i + m + 1) % n], M = Math.hypot(d.x - c.x, d.y - c.y); if (M < 0.04) continue; if (Math.abs(uz(c, a, b)) > 0.006 || Math.abs((d.x - c.x) * uy - (d.y - c.y) * ux) / M > 0.01 || (d.x - c.x) * ux + (d.y - c.y) * uy <= 0) continue; const g = (c.x - b.x) * ux + (c.y - b.y) * uy; if (g < 0.45 || g > 2.6) continue;
          let mx = 0, mn = 0, dolB = 0, topB = 0; const ara = []; for (let k = i + 1; k <= i + m; k++) ara.push(P[k % n]); for (const q of ara) { const o = uz(q, a, b); if (o > mx) mx = o; if (o < mn) mn = o; } if (mx > 0.33 || mn < -0.1 || (mx < 0.004 && mn > -0.004)) continue;
          // doğrultu boyunca giden ara kenarların arkası duvarsa niş ya da çıkıntıdır; boşsa kapı ağzıdır
          for (let k = 0; k + 1 < ara.length; k++) { const p = ara[k], q = ara[k + 1], l = Math.hypot(q.x - p.x, q.y - p.y), pr = Math.abs((q.x - p.x) * ux + (q.y - p.y) * uy); if (l < 0.02 || pr < 0.5 * l || Math.abs(uz(p, a, b)) + Math.abs(uz(q, a, b)) < 0.008) continue; topB += pr; dolB += pr * dolu(p, q); }
          if (topB < 0.5 * g || dolB > 0.3 * topB) continue; const at = new Set(); for (let k = i + 2; k < i + m; k++) at.add(k % n); const Q = P.filter((q, k) => !at.has(k)); if (m === 2) continue; P = sade(Q); yapildi = true; degisti = true; break dis; } }
      if (!yapildi) break; }
    // eğik kapanmış kapı ağzı: arkasında duvar olmayan, duvar doğrultusundan birkaç derece sapan kenar, odanın o yandaki duvar yüzüne oturtulur
    for (let i = 0; i < P.length; i++) { const n = P.length, a = P[i], b = P[(i + 1) % n], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 0.45 || L > 2.6) continue; let en = null; for (let k = 0; k < n; k++) { if (k === i) continue; const c = P[k], d = P[(k + 1) % n], M = Math.hypot(d.x - c.x, d.y - c.y); if (M < 0.15) continue; const sn = Math.abs((d.x - c.x) * (b.y - a.y) - (d.y - c.y) * (b.x - a.x)) / M / L; if (sn < 0.004 || sn > 0.1) continue; const u = Math.abs(uz(a, c, d)), v = Math.abs(uz(b, c, d)); if (Math.max(u, v) > 0.07) continue; if (!en || M > en.M) en = { M, c, d }; }
      if (!en || dolu(a, b) > 0.3) continue; const iz = p => { const dx = en.d.x - en.c.x, dy = en.d.y - en.c.y, t = ((p.x - en.c.x) * dx + (p.y - en.c.y) * dy) / (en.M * en.M); return { x: en.c.x + dx * t, y: en.c.y + dy * t }; }; P[i] = iz(a); P[(i + 1) % n] = iz(b); degisti = true; }
    P = sade(P); return degisti && P.length >= 3 ? P : null;
  }
  /** Oda çokgeninin girintileri (nişler) ve çıkıntıları (köşedeki kolon, baca): kenarların uzantılarıyla karelere bölünür.
   *  Dönen: { ic: [{ a, x, y, en, der }] odanın kenara doğru uzayan cepleri, dis: [{ a, x, y }] odanın kutusunda odaya girmeyen köşeler, kutu: { w, h } } */
  function girinti(pts) {
    const o = dondurulmusKutu(pts.concat([pts[0]])); if (!o) return null; let ux = 1, uy = 0; { let en = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], L = Math.hypot(b.x - a.x, b.y - a.y); if (L > en) { en = L; ux = (b.x - a.x) / L; uy = (b.y - a.y) / L; } } }
    const P = pts.map(p => ({ x: p.x * ux + p.y * uy, y: -p.x * uy + p.y * ux })), tek = l => { l.sort((a, b) => a - b); const r = []; for (const v of l) if (!r.length || v - r[r.length - 1] > 0.012) r.push(v); return r; }, X = tek(P.map(p => p.x)), T = tek(P.map(p => p.y)), nx = X.length - 1, ny = T.length - 1; if (nx < 1 || ny < 1 || nx * ny > 4000) return null;
    const ici = (x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i].y > y) !== (P[j].y > y) && x < (P[j].x - P[i].x) * (y - P[i].y) / (P[j].y - P[i].y) + P[i].x) c = !c; return c; }, G = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) G.push(ici((X[i] + X[i + 1]) / 2, (T[j] + T[j + 1]) / 2) ? 1 : 0);
    const al = k => { const i = k % nx, j = (k - i) / nx; return (X[i + 1] - X[i]) * (T[j + 1] - T[j]); }, geri = (x, y) => ({ x: x * ux - y * uy, y: x * uy + y * ux });
    const kume = (kabul, sinir) => { const gor = new Set(), out = []; for (let k0 = 0; k0 < nx * ny; k0++) { if (gor.has(k0) || !kabul(k0)) continue; const Q = [k0]; gor.add(k0); let a = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity; for (let t = 0; t < Q.length; t++) { const k = Q[t], i = k % nx, j = (k - i) / nx; a += al(k); x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i + 1]); y0 = Math.min(y0, T[j]); y1 = Math.max(y1, T[j + 1]); for (const [q, ok] of [[k - 1, i > 0], [k + 1, i < nx - 1], [k - nx, j > 0], [k + nx, j < ny - 1]]) if (ok && !gor.has(q) && kabul(q) && !(sinir && sinir(k, q))) { gor.add(q); Q.push(q); } } const m = geri((x0 + x1) / 2, (y0 + y1) / 2); out.push({ a, x: m.x, y: m.y, w: x1 - x0, h: y1 - y0, x0, x1, y0, y1 }); } return out; };
    const top = pts.length ? G.reduce((t, g, k) => t + (g ? al(k) : 0), 0) : 0, dis = kume(k => !G[k]).filter(q => q.a > 0.004), ic = [], var1 = new Set();
    // her kenar uzantısında oda ikiye kesilir; küçük kalan bitişik parçalar ceptir
    const ekle = l => { if (l.length < 2) return; l.sort((a, b) => b.a - a.a); for (const q of l.slice(1)) { if (q.a < 0.004 || q.a > 0.45 * top) continue; const k = Math.round(q.x * 50) + ',' + Math.round(q.y * 50) + ',' + Math.round(q.a * 200); if (var1.has(k)) continue; var1.add(k); ic.push(q); } };
    for (let i = 1; i < nx; i++) ekle(kume(k => G[k] === 1, (k, q) => (k % nx < i) !== (q % nx < i))); for (let j = 1; j < ny; j++) ekle(kume(k => G[k] === 1, (k, q) => (Math.floor(k / nx) < j) !== (Math.floor(q / nx) < j)));
    return { ic, dis, kutu: { w: X[nx] - X[0], h: T[ny] - T[0] }, top, yerel: p => ({ x: p.x * ux + p.y * uy, y: -p.x * uy + p.y * ux }) };
  }
  /** Projede yazan alan hesaplanandan farklıysa farkın yerini arar: niş, kapı eşiği, köşedeki kolon, korkuluk bandı, sıva payı.
   *  o: { pts, area, perim, y: yazan alan, esik: [{ a, ad }] komşu kapı eşikleri, esya: [{ p, ad }], ek: [{ a, tur, ad }] hazır adaylar, siva } → { tur, fark, ad } | null */
  function alanNedeni(o) {
    const T = Math.max(0.006 * o.y, 0.03), f = o.y - o.area, tut = v => Math.abs(v - f) <= T, g = girinti(o.pts), A = [];
    if (Math.abs(f) <= 0.051) return { tur: 'yuvarlama', fark: f };
    for (const e of o.ek || []) A.push(e);
    if (g) { for (const q of g.ic) { const es = (o.esya || []).find(e => { const p = g.yerel(e.p); return p.x > q.x0 - 0.05 && p.x < q.x1 + 0.05 && p.y > q.y0 - 0.05 && p.y < q.y1 + 0.05; }), ince = Math.min(q.w, q.h) <= 0.16; A.push({ a: -q.a, tur: es ? 'esya' : ince && Math.max(q.w, q.h) <= 2.6 ? 'esik' : 'nis', ad: es && es.ad, x: q.x, y: q.y, c: es ? 0 : ince ? 1 : 3 }); }
      for (const q of g.dis) A.push({ a: q.a, tur: q.a <= 0.6 ? 'kolon' : 'kose', x: q.x, y: q.y, c: q.a <= 0.6 ? 1 : 4 });
      const td = g.dis.filter(q => q.a <= 0.6); if (td.length > 1) A.push({ a: td.reduce((t, q) => t + q.a, 0), tur: 'kolonlar', n: td.length, c: 1 }); }
    for (const e of o.esik || []) A.push({ a: e.a, tur: 'esikEk', ad: e.ad, c: 2 }); if ((o.esik || []).length > 1) A.push({ a: o.esik.reduce((t, e) => t + e.a, 0), tur: 'esikEk', n: o.esik.length, c: 2 });
    if (o.siva) A.push({ a: -(o.perim * o.siva - 4 * o.siva * o.siva), tur: 'siva', c: 2 });
    let en = null; const dene = (l) => { const t = l.reduce((q, e) => q + e.a, 0); if (!tut(t)) return; const p = l.reduce((q, e) => q + (e.c || 0), 0) + (l.length - 1) * 3 + Math.abs(t - f) / T; if (!en || p < en.p) en = { p, l, kalan: f - t }; };
    for (let i = 0; i < A.length; i++) { dene([A[i]]); if (A.length <= 60) for (let j = i + 1; j < A.length; j++) if ((Math.sign(A[i].a) === Math.sign(f) && Math.sign(A[j].a) === Math.sign(f) || (A[i].tur === 'esya' && /^kolon/.test(A[j].tur)) || (A[j].tur === 'esya' && /^kolon/.test(A[i].tur))) && Math.abs(A[i].a) > T * 0.6 && Math.abs(A[j].a) > T * 0.6 && !(A[i].x !== undefined && A[j].x !== undefined && Math.hypot(A[i].x - A[j].x, A[i].y - A[j].y) < 0.3) && !(/^(esikEk|siva|nis|kose)$/.test(A[i].tur) || /^(esikEk|siva|nis|kose)$/.test(A[j].tur))) dene([A[i], A[j]]); }
    return en ? { tur: en.l[0].tur, fark: f, l: en.l } : null;
  }
  /** Izgara gözlerinden oluşan bölgenin (k = j·W + i) en büyük bitişik parçası. */
  function enBuyukParca(set, W) { const kal = new Set(set); let en = null; for (const k0 of set) { if (!kal.has(k0)) continue; const P = [k0]; kal.delete(k0); for (let t = 0; t < P.length; t++) { const k = P[t]; for (const q of [k - 1, k + 1, k - W, k + W]) if (kal.has(q)) { kal.delete(q); P.push(q); } } if (!en || P.length > en.length) en = P; } return new Set(en || []); }
  /** Izgara bölgesinin dış çevresi: göz kenarları zincirlenir, basamaklar sadeleştirilir. */
  function izCevre(set, W, x0, y0, c) {
    const bas = new Map(), ek = (a, b) => { const l = bas.get(a); if (l) l.push(b); else bas.set(a, [b]); }, V = W + 1; for (const k of set) { const i = k % W, j = (k - i) / W, a = j * V + i; if (!set.has(k - W)) ek(a, a + 1); if (!set.has(k + 1) || i === W - 1) ek(a + 1, a + 1 + V); if (!set.has(k + W)) ek(a + V + 1, a + V); if (!set.has(k - 1) || i === 0) ek(a + V, a); }
    let en = null, eA = 0; while (bas.size) { const [k] = bas.keys(), R = []; let u = k; for (let t = 0; t < 200000; t++) { const l = bas.get(u); if (!l) break; const v = l.pop(); if (!l.length) bas.delete(u); R.push(u); u = v; if (u === k) break; } let A = 0; const P = R.map(q => ({ x: x0 + (q % V) * c, y: y0 + Math.floor(q / V) * c })); for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; A += p.x * q.y - q.x * p.y; } if (A / 2 > eA) { eA = A / 2; en = P; } }
    if (!en || en.length < 4) return null;
    const uz = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy); return L < 1e-9 ? Math.hypot(p.x - a.x, p.y - a.y) : Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / L; };
    const dp = (P, T) => { if (P.length < 3) return P; const kal = new Uint8Array(P.length); kal[0] = kal[P.length - 1] = 1; const y = [[0, P.length - 1]]; while (y.length) { const [a, b] = y.pop(); let e = 0, ei = -1; for (let i = a + 1; i < b; i++) { const d = uz(P[i], P[a], P[b]); if (d > e) { e = d; ei = i; } } if (e > T) { kal[ei] = 1; y.push([a, ei], [ei, b]); } } return P.filter((q, i) => kal[i]); };
    let u = 0, v = 0, en2 = 0; for (let i = 0; i < en.length; i++) { const d = Math.hypot(en[i].x - en[0].x, en[i].y - en[0].y); if (d > en2) { en2 = d; v = i; } } if (v === u) return null; const T = 1.6 * c, A1 = dp(en.slice(u, v + 1), T), A2 = dp(en.slice(v).concat([en[u]]), T); const R = A1.slice(0, -1).concat(A2.slice(0, -1)); return R.length >= 3 ? R : null;
  }
  /** Yaklaşık çokgenin her kenarını, yanındaki (en çok T uzaklıkta, paralel) gerçek çizgiye oturtur; köşeler oturan kenarların kesişimidir. */
  function cizgiyeOturt(P, S, T) {
    const K = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 1e-6) continue; const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L; let en = null;
      for (const s of S) { const sx = s.b.x - s.a.x, sy = s.b.y - s.a.y, sl = Math.hypot(sx, sy); if (sl < 0.05) continue; const cr = Math.abs(sx * uy - sy * ux) / sl; if (cr > Math.max(0.03, Math.min(0.35, T / L))) continue; const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, o = Math.abs(((m.x - s.a.x) * sy - (m.y - s.a.y) * sx) / sl); if (o > T) continue; const t0 = (s.a.x - a.x) * ux + (s.a.y - a.y) * uy, t1 = (s.b.x - a.x) * ux + (s.b.y - a.y) * uy, ov = Math.min(L, Math.max(t0, t1)) - Math.max(0, Math.min(t0, t1)); if (ov < 0.25 * L) continue; const p = ov / L - o / T * 0.6; if (!en || p > en.p) { const yon = sx * ux + sy * uy > 0 ? 1 : -1; en = { p, x: s.a.x, y: s.a.y, ux: yon * sx / sl, uy: yon * sy / sl }; } }
      if (en) K.push(en); else if (L > 0.3) K.push({ x: a.x, y: a.y, ux, uy }); }
    // aynı doğru üstüne düşen komşu kenarlar birleşir
    const B = []; for (const k of K) { const q = B[B.length - 1]; if (q && Math.abs(q.ux * k.uy - q.uy * k.ux) < 0.01 && Math.abs((k.x - q.x) * -q.uy + (k.y - q.y) * q.ux) < 0.01) continue; B.push(k); } if (B.length > 2) { const q = B[B.length - 1], k = B[0]; if (Math.abs(q.ux * k.uy - q.uy * k.ux) < 0.01 && Math.abs((k.x - q.x) * -q.uy + (k.y - q.y) * q.ux) < 0.01) B.pop(); }
    if (B.length < 3) return null; const R = []; for (let i = 0; i < B.length; i++) { const e = B[(i + B.length - 1) % B.length], f = B[i], d = e.ux * f.uy - e.uy * f.ux; if (Math.abs(d) < 0.05) { const t = (f.x - e.x) * e.ux + (f.y - e.y) * e.uy; R.push({ x: e.x + e.ux * t, y: e.y + e.uy * t }, { x: f.x, y: f.y }); continue; } const t = ((f.x - e.x) * f.uy - (f.y - e.y) * f.ux) / d; R.push({ x: e.x + e.ux * t, y: e.y + e.uy * t }); }
    let A = 0, A0 = 0; const al = Q => { let t = 0; for (let i = 0; i < Q.length; i++) { const p = Q[i], q = Q[(i + 1) % Q.length]; t += p.x * q.y - q.x * p.y; } return t / 2; }; A = al(R); A0 = al(P); return A > 0 && Math.abs(A - A0) < 0.2 * Math.abs(A0) + 0.3 ? R : P;
  }
  /** Dışarıdaki hayali gezgin: binanın çevresini dışarıdan dolaşır. Duvardan ya da kolondan çıkıp geri duvara giren her çizgi dizisi, binaya yaslanmış bir
   *  yer çevirir: balkon, teras, giriş sahanlığı, markiz. Kapıya bakılmaz, bu yüzden kapısı okunamayan balkon da bulunur.
   *  o: { segs: kapanmış duvar çizgileri, odalar: [çokgen], aux: [{ a, b, L: katman, pu }], yuzeyler: çizgilerden yüzey çıkaran fonksiyon, enCok }
   *  Dönen: { cevre: dışarıdan dolaşılan yaklaşık boy (m), liste: [{ pts, brut: çevreleyen çizginin dışına kadar alan, area, L, pu, dis: dış çizgiye kadar çokgen, yas: duvara yaslanan boy }] } */
  function gezDis(o) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const P of o.odalar) for (const q of P) { if (q.x < x0) x0 = q.x; if (q.y < y0) y0 = q.y; if (q.x > x1) x1 = q.x; if (q.y > y1) y1 = q.y; }
    if (!(x1 > x0)) return null; const M = o.pay || 7; x0 -= M; y0 -= M; x1 += M; y1 += M; const c = Math.max(0.06, Math.sqrt((x1 - x0) * (y1 - y0) / 1.8e6)); if (c > 0.13) return null;
    const W = Math.ceil((x1 - x0) / c), H = Math.ceil((y1 - y0) / c), N = W * H, G = new Uint8Array(N), Q = new Int32Array(N); // 1 duvar, 2 oda, 8 dış
    const ix = x => Math.floor((x - x0) / c), iy = y => Math.floor((y - y0) / c), disi = s => Math.max(s.a.x, s.b.x) < x0 || Math.min(s.a.x, s.b.x) > x1 || Math.max(s.a.y, s.b.y) < y0 || Math.min(s.a.y, s.b.y) > y1;
    const ciz = (s, dok) => { const n = Math.max(1, Math.ceil(Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y) / (c * 0.45))); let pi = -1, pj = -1; for (let k = 0; k <= n; k++) { const i = ix(s.a.x + (s.b.x - s.a.x) * k / n), j = iy(s.a.y + (s.b.y - s.a.y) * k / n); if (i < 0 || j < 0 || i >= W || j >= H) { pi = -1; continue; } dok(j * W + i); if (pi >= 0 && pi !== i && pj !== j) dok(j * W + pi); pi = i; pj = j; } };
    for (const s of o.segs) if (!disi(s)) ciz(s, k => { G[k] |= 1; });
    for (const P of o.odalar) { let a = Infinity, z = -Infinity; for (const q of P) { if (q.y < a) a = q.y; if (q.y > z) z = q.y; } for (let j = Math.max(0, iy(a)); j <= Math.min(H - 1, iy(z)); j++) { const y = y0 + (j + 0.5) * c, X = []; for (let i = 0; i < P.length; i++) { const u = P[i], v = P[(i + 1) % P.length]; if ((u.y > y) !== (v.y > y)) X.push(u.x + (y - u.y) / (v.y - u.y) * (v.x - u.x)); } X.sort((p, q) => p - q); for (let t = 0; t + 1 < X.length; t += 2) for (let i = Math.max(0, ix(X[t])); i <= Math.min(W - 1, ix(X[t + 1])); i++) G[j * W + i] |= 2; } }
    // duvar gövdesinin boşlukları (iki yüz arası) dışarı sayılmasın: dıştan yayılma 12 cm'den dar aralığa girmez
    const yay = (kapali, isaret) => { let a = 0, b = 0; const koy = k => { if (!isaret[k] && !kapali(k)) { isaret[k] = 1; Q[b++] = k; } }; for (let i = 0; i < W; i++) { koy(i); koy((H - 1) * W + i); } for (let j = 0; j < H; j++) { koy(j * W); koy(j * W + W - 1); } while (a < b) { const k = Q[a++], i = k % W; if (i) koy(k - 1); if (i < W - 1) koy(k + 1); if (k >= W) koy(k - W); if (k < N - W) koy(k + W); } return b; };
    const D0 = new Uint8Array(N); yay(k => (G[k] & 3) !== 0, D0); let cev = 0; for (let k = W; k < N - W; k++) if (D0[k] && ((G[k - 1] & 3) || (G[k + 1] & 3) || (G[k - W] & 3) || (G[k + W] & 3))) cev++;
    const kat = new Map(); for (const s of o.aux) { if (disi(s)) continue; let l = kat.get(s.L); if (!l) kat.set(s.L, l = { L: s.L, pu: 0, s: [] }); l.s.push(s); if (s.pu > l.pu) l.pu = s.pu; }
    const kume = [...kat.values()], guclu = kume.filter(l => l.pu > 1), hep = kume.filter(l => l.pu > 0);
    if (guclu.length > 1) kume.push({ L: guclu.map(l => l.L).join(' + '), pu: 2, s: [].concat(...guclu.map(l => l.s)) }); { const duz = t => String(t).replace(/[ıİi]/g, 'I').toUpperCase().replace(/Ç/g, 'C').replace(/Ğ/g, 'G').replace(/Ö/g, 'O').replace(/Ş/g, 'S').replace(/Ü/g, 'U'), cam = hep.filter(l => /(^|[^A-Z])(CAM|PROFIL|DOGRAMA)([^A-Z]|$)|PENC|WINDOW|CAMEKAN|GIYDIRME|CURTAIN|GLASS|GLAZ|KAPLAMA|CEPHE/.test(duz(l.L)) && !/ZEMIN|DOSEME|IZDUSUM|TARAMA/.test(duz(l.L)));
      if (cam.length > 1 && cam.length < hep.length) kume.push({ cam: true, L: cam.map(l => l.L).join(' + '), pu: 0.5, s: [].concat(...cam.map(l => l.s)) }); } // cam cephe önce tek başına: saçak ve kaplama çizgisi odaya karışmasın
    if (hep.length > 1 && hep.length < 40) kume.push({ L: hep.map(l => l.L).join(' + '), pu: 0.5, s: [].concat(...hep.map(l => l.s)) });
    const bul = [], CZ = new Uint8Array(N), D1 = new Uint8Array(N), gor = new Uint8Array(N);
    for (const l of kume.sort((a, b) => b.pu - a.pu)) { CZ.fill(0); D1.fill(0); l.uz = []; let nc = 0; for (const s of l.s) { ciz(s, k => { if (D0[k] && !CZ[k]) { CZ[k] = 1; nc++; } });
        // duvara 15 cm kala biten çizgi duvara kadar uzatılır (araya sıva payı kalmış)
        const L = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y); if (L < 0.4) continue; for (const [p, q] of [[s.a, s.b], [s.b, s.a]]) { const ux = (q.x - p.x) / L, uy = (q.y - p.y) / L; let v = 0; for (let t = c * 0.5; t <= 0.15 + c; t += c * 0.5) { const i = ix(q.x + ux * t), j = iy(q.y + uy * t); if (i < 0 || j < 0 || i >= W || j >= H) break; if (G[j * W + i] & 3) { v = t; break; } } if (v) l.uz.push({ a: q, b: { x: q.x + ux * (v + c), y: q.y + uy * (v + c) } }); if (v) ciz({ a: q, b: { x: q.x + ux * v, y: q.y + uy * v } }, k => { if (D0[k] && !CZ[k]) { CZ[k] = 1; nc++; } }); } }
      if (nc < 0.8 / c) continue;
      yay(k => (G[k] & 3) !== 0 || CZ[k] === 1, D1); gor.fill(0);
      for (let k0 = 0; k0 < N; k0++) { if (gor[k0] || !D0[k0] || D1[k0] || CZ[k0]) continue; let a = 0, b = 0, ic = 0, yas = 0, i0 = W, i1 = 0, j0 = H, j1 = 0; Q[b++] = k0; gor[k0] = 1;
        while (a < b) { const k = Q[a++], i = k % W, j = (k - i) / W; if (!CZ[k]) ic++; if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; let y = 0; for (const q of [i ? k - 1 : -1, i < W - 1 ? k + 1 : -1, k - W, k + W]) { if (q < 0 || q >= N) continue; if (G[q] & 3) { y = 1; continue; } if (gor[q] || !D0[q] || D1[q]) continue; gor[q] = 1; Q[b++] = q; } yas += y; }
        const A = b * c * c; if (ic * c * c < 0.5 || A < 0.8 || A > (o.enCok || 150) || yas * c < 0.6) continue;
        let h = Q.slice(0, b).sort(), dus = null; if (bul.some(f => { let n = 0; for (let t = 0; t < h.length; t += 7) if (f.set.has(h[t])) n++; if (n * 7 <= 0.4 * Math.min(h.length, f.set.size)) return false; if (l.cam && f.set.size < 0.25 * h.length) { (dus = dus || []).push(f.set); return false; } return true; })) continue;
        // büyük bölgenin içinde daha önce bulunmuş küçük parça (cephe kaplaması, denizlik) bölgeyi düşürmez, yalnız kendi yerini alır: iki yanı cam cephe olan oda
        if (dus) { h = h.filter(k => !dus.some(S => S.has(k))); ic = 0; yas = 0; i0 = W; i1 = 0; j0 = H; j1 = 0; for (const k of h) { const i = k % W, j = (k - i) / W; if (!CZ[k]) ic++; if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j; if ((G[k - 1] & 3) || (G[k + 1] & 3) || (G[k - W] & 3) || (G[k + W] & 3)) yas++; } if (ic * c * c < 2 || yas * c < 2) continue; }
        { const ici = new Set(); for (const k of h) if (!CZ[k]) ici.add(k); bul.push({ set: new Set(h), ici, icA: ic * c * c, l, A: dus ? h.length * c * c : A, yas: yas * c, kutu: { x0: x0 + i0 * c, y0: y0 + j0 * c, x1: x0 + (i1 + 1) * c, y1: y0 + (j1 + 1) * c } }); } } }
    // sınırın tam yeri: bölgenin içindeki yüzeyler çizgilerin kendisinden çıkarılır, aradaki ortak kenarlar atılıp birleştirilir
    const liste = [], alan = P => { let t = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; t += p.x * q.y - q.x * p.y; } return t / 2; }, kes = (s, B) => Math.max(s.a.x, s.b.x) > B.x0 && Math.min(s.a.x, s.b.x) < B.x1 && Math.max(s.a.y, s.b.y) > B.y0 && Math.min(s.a.y, s.b.y) < B.y1;
    for (const f of bul) { const B = { x0: f.kutu.x0 - 0.5, y0: f.kutu.y0 - 0.5, x1: f.kutu.x1 + 0.5, y1: f.kutu.y1 + 0.5 }, S = o.segs.concat(f.l.s, f.l.uz || []).filter(s => kes(s, B)).map(s => ({ a: s.a, b: s.b })); 
      const icte = P => { const d = enIc(P); if (!d) return false; const m = d.c || d; return f.set.has(iy(m.y) * W + ix(m.x)); }, Y = []; for (const y of o.yuzeyler(S, { tol: 0.005, gap: 0.06, cell: 0.5, pencere: B }).faces) if (y.area >= 0.02 && y.area < 1.3 * f.A && icte(y.pts)) Y.push(y);
      // çizgiler birbirine değmediği için yüzey kapanmıyorsa (kapı boşluğu, sıva payı): bölgenin ızgaradaki çevresi alınır, kenarları en yakın gerçek çizgiye oturtulur
      if (Y.reduce((t, y) => t + y.area, 0) < 0.7 * f.icA) { const oturt = K => { const R = izCevre(K, W, x0, y0, c); return R && cizgiyeOturt(R, S, 2.3 * c); }, icK = enBuyukParca(f.ici, W), P1 = oturt(icK), P2 = oturt(f.set); if (!P1 || P1.length < 3) continue; liste.push({ pts: P1, area: Math.abs(alan(P1)), dis: P2 || P1, brut: Math.abs(alan(P2 || P1)), L: f.l.L, pu: f.l.pu, yas: f.yas, kutu: f.kutu, parca: 1, izgara: true }); continue; }
      const en = Y.reduce((p, q) => q.area > p.area ? q : p), top = Y.reduce((t, y) => t + y.area, 0);
      const birles = L => { const an = q => Math.round(q.x * 2000) + ',' + Math.round(q.y * 2000), K = new Map(); for (const y of L) { const P = alan(y.pts) > 0 ? y.pts : y.pts.slice().reverse(); for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], u = an(p), v = an(q); if (u === v) continue; if (K.has(v + '|' + u)) K.delete(v + '|' + u); else K.set(u + '|' + v, [p, q, u, v]); } }
        const bas = new Map(); for (const e of K.values()) (bas.get(e[2]) || bas.set(e[2], []).get(e[2])).push(e); let eb = null; while (bas.size) { const [k] = bas.keys(), R = []; let u = k; for (let t = 0; t < 5000; t++) { const l = bas.get(u); if (!l) break; const e = l.pop(); if (!l.length) bas.delete(u); R.push(e[0]); u = e[3]; if (u === k) break; } if (R.length >= 3 && (!eb || Math.abs(alan(R)) > Math.abs(alan(eb)))) eb = R; } return eb; };
      let dis = Y.length > 1 ? birles(Y) : en.pts; if (!dis || Math.abs(Math.abs(alan(dis)) - top) > 0.1 * top) dis = en.pts;
      // iki parçaya bölünmüş zemin (karo, basamak çizgisi) birleştirilir; dıştaki ince şerit (korkuluk, parapet) dışarıda bırakılır
      const zemin = Y.filter(y => enIc(y.pts).r >= 0.13); let pts = zemin.length > 1 ? birles(zemin) : zemin.length ? zemin[0].pts : en.pts; if (!pts) pts = en.pts; const zt = zemin.reduce((t, y) => t + y.area, 0); if (zemin.length > 1 && Math.abs(Math.abs(alan(pts)) - zt) > 0.1 * zt) pts = en.pts;
      liste.push({ pts, area: Math.abs(alan(pts)), dis, brut: Math.abs(alan(dis)), L: f.l.L, pu: f.l.pu, yas: f.yas, kutu: f.kutu, parca: zemin.length }); }
    return { cevre: cev * c, liste, c };
  }

  /** Nokta duvar gövdesinin içinde mi: iki yanında, duvar kalınlığı kadar arayla birbirine paralel iki duvar çizgisi var. */
  function duvarIcinde(p, duvar, sorgu, kal) {
    const M = kal * 1.35; const h = [];
    for (const j of sorgu(p.x - M, p.y - M, p.x + M, p.y + M)) { const q = duvar[j], sx = q.b.x - q.a.x, sy = q.b.y - q.a.y, sl = Math.hypot(sx, sy); if (sl < 0.2) continue; const t = ((p.x - q.a.x) * sx + (p.y - q.a.y) * sy) / sl; if (t < -0.01 || t > sl + 0.01) continue; const o = ((p.x - q.a.x) * -sy + (p.y - q.a.y) * sx) / sl; if (Math.abs(o) > M) continue; h.push({ ux: sx / sl, uy: sy / sl, o }); }
    for (let i = 0; i < h.length; i++) for (let k = i + 1; k < h.length; k++) { const c = h[i].ux * h[k].ux + h[i].uy * h[k].uy; if (Math.abs(c) < 0.999) continue; const o2 = c > 0 ? h[k].o : -h[k].o; if (h[i].o * o2 < 0 && Math.abs(h[i].o - o2) <= M && Math.abs(h[i].o - o2) >= 0.05) return true; }
    return false;
  }

  /** Duvar açıklıkları: duvarın bittiği yer (iki yüzü aynı hizada biten duvar ucu) ile karşısındaki duvar ucu ya da dik duvar arasındaki boşluk.
   *  Kapı yayı, kanadı, etiketi aranmaz; yalnız duvar çizgilerine bakılır. */
  function acikliklar(segs, enAz, enCok, kal, kenar) {

    const sorgu = izgara(segs, 1), uc = serbestUclar(segs, sorgu), out = [], ug = new Map();
    uc.forEach((u, i) => { const k = Math.floor(u.E.x / 0.6) + ',' + Math.floor(u.E.y / 0.6); let l = ug.get(k); if (!l) ug.set(k, l = []); l.push(i); });
    const gor = new Set();
    uc.forEach((u, i) => { const gx = Math.floor(u.E.x / 0.6), gy = Math.floor(u.E.y / 0.6); let es = null, et = 9;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of ug.get((gx + a) + ',' + (gy + b)) || []) { if (j === i) continue; const v = uc[j]; if (u.ux * v.ux + u.uy * v.uy < 0.9995) continue;
        const dx = v.E.x - u.E.x, dy = v.E.y - u.E.y, al = dx * u.ux + dy * u.uy, o = -dx * u.uy + dy * u.ux; if (Math.abs(al) > 0.03 || o < 0.04 || o > 0.6) continue; if (o < et) { if (kenar && Math.abs(al) > 0.004) { const q = isin(v.E, u.ux, u.uy, 0.04, segs, sorgu, new Set([v.i])); if (q) continue; } et = o; es = v; } } // kenar: duvarı taranmış, doğraması duvar katmanında çizimlerde (ArchiCAD) duvar ucunun içine çizilmiş kolon kenarı duvar yüzü değildir
      if (!es) return;
      // pencere camı çizgileri duvar ucu değildir; boyundan kalın kısa çizgi çifti pencere yanağıdır
      if (segs[u.i].pen && segs[es.i].pen) return; if (et < 0.06) return; if (et > Math.max(0.3, (kal || 0.2) * 1.6) && Math.max(u.L, es.L) < et * 0.6) return;
      // Duvar ucunun iki yanı boştur: uçlardan dışarı doğru duvar çizgisi gidiyorsa bu bir uç değil, duvarın yüzüdür (duvar içindeki kolon kenarı).
      // Boyu kısa ve arkası da boş olan parça (iki kapı arasındaki duvar parçası, kolon) da karşı duvara doğru açıklık sayılmaz.
      { const nx = (es.E.x - u.E.x) / et, ny = (es.E.y - u.E.y) / et, uz = (P, sx, sy) => { const Q = { x: P.x + sx * 0.04, y: P.y + sy * 0.04 }; for (const j of sorgu(Q.x - 0.006, Q.y - 0.006, Q.x + 0.006, Q.y + 0.006)) if (Y.distSeg(Q, segs[j].a, segs[j].b) < 0.005 && Y.distSeg(P, segs[j].a, segs[j].b) < 0.005) return true; return false; };
        if (uz(u.E, -nx, -ny) || uz(es.E, nx, ny)) return;
        if (Math.max(u.L, es.L) <= 0.42 && !uz(u.O, -nx, -ny) && !uz(es.O, nx, ny) && !uz(u.O, -u.ux, -u.uy) && !uz(es.O, -u.ux, -u.uy)) return; }
      const har = new Set([u.i, es.i]);
      const h1 = isin(u.E, u.ux, u.uy, enCok, segs, sorgu, har), h2 = isin(es.E, u.ux, u.uy, enCok, segs, sorgu, har); if (!h1 || !h2 || Math.abs(h1.t - h2.t) > 0.05) return;
      const d = Math.min(h1.t, h2.t); if (d < enAz) return;
      if (h1.dik !== h2.dik && Math.abs(h1.t - h2.t) > 0.02) return;
      const P = (E, t) => ({ x: E.x + u.ux * t, y: E.y + u.uy * t });
      const q = [u.E, P(u.E, h1.t), P(es.E, h2.t), es.E], mid = { x: (q[0].x + q[1].x + q[2].x + q[3].x) / 4, y: (q[0].y + q[1].y + q[2].y + q[3].y) / 4 };
      const kk = Math.round(mid.x * 10) + ',' + Math.round(mid.y * 10); if (gor.has(kk)) return;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) gor.add((Math.round(mid.x * 10) + a) + ',' + (Math.round(mid.y * 10) + b));
      out.push({ quad: q, w: d, depth: et, ux: u.ux, uy: u.uy, mid, karsi: h1.dik ? 'dik duvar' : 'duvar ucu', kisa: Math.min(u.L, es.L) });
    });
    return out;
  }

  /** Açıklığın içindeki ve çevresindeki çizgilerden kanıt: { yay: kapı nesnesi, pencere: boy oranı, kanat: kanat çizgisi, kiris }. */
  /** İki komşu parçanın karşılıklı, duvarsız ortak kenarı: { i, j, s0, s1, d } (R'nin i., U'nun j. kenarı). Halkalar saat yönünün tersinedir. */
  function ortakAcik(R, U, duvarVar) {
    let en = null; const n = R.length, m = U.length;
    for (let i = 0; i < n; i++) { const a = R[i], b = R[(i + 1) % n], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 0.5) continue; const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
      for (let j = 0; j < m; j++) { const c = U[j], e = U[(j + 1) % m], M = Math.hypot(e.x - c.x, e.y - c.y); if (M < 0.5) continue; if (((e.x - c.x) * ux + (e.y - c.y) * uy) / M > -0.998) continue; // karşı yönlü
        const nn = p => -(p.x - a.x) * uy + (p.y - a.y) * ux, t = p => (p.x - a.x) * ux + (p.y - a.y) * uy, d = -(nn(c) + nn(e)) / 2; if (d < -0.03 || d > 0.6) continue; // U, R'nin dış yanında
        const s0 = Math.max(0, Math.min(t(c), t(e))), s1 = Math.min(L, Math.max(t(c), t(e))); if (s1 - s0 < 0.6) continue;
        let duv = 0; const N = Math.max(3, Math.round((s1 - s0) / 0.25)); for (let k = 0; k < N; k++) { const q = s0 + (s1 - s0) * (k + 0.5) / N, P0 = { x: a.x + ux * q, y: a.y + uy * q }; if (duvarVar(P0, ux, uy) || (d > 0.03 && duvarVar({ x: P0.x + uy * d, y: P0.y - ux * d }, ux, uy))) duv++; }
        const tek = duv > N * 0.25; if (tek && d > 0.03) continue; // iki yüzü olan duvar
        if (!en || (tek ? 0 : 1) > (en.tek ? 0 : 1) || (tek === en.tek && s1 - s0 > en.s1 - en.s0)) en = { i, j, s0, s1, d, ux, uy, tek }; } }
    return en;
  }
  /** Banyo ile içindeki duş arasındaki bölme: iki yüzü de çizili yer duvardır, tek yüzü çizili yer camdır. En uzun cam ya da boşluk parçası ortak açıklık sayılır. */
  function camBolme(R, U, duvarVar) {
    const k = ortakAcik(R, U, () => false); if (!k || k.d > 0.2) return null; const a = R[k.i], N = Math.round((k.s1 - k.s0) / 0.02), dolu = q => { const p = { x: a.x + k.ux * q, y: a.y + k.uy * q }; return k.d > 0.03 && duvarVar(p, k.ux, k.uy) && duvarVar({ x: p.x + k.uy * k.d, y: p.y - k.ux * k.d }, k.ux, k.uy); };
    let en = null, bas = null; for (let i = 0; i <= N; i++) { const q = k.s0 + (k.s1 - k.s0) * (i + 0.5) / N; if (i < N && !dolu(q)) { if (bas === null) bas = i; } else if (bas !== null) { if (!en || i - bas > en[1] - en[0]) en = [bas, i]; bas = null; } }
    if (!en) return null; const adim = (k.s1 - k.s0) / N, s0 = k.s0 + en[0] * adim, s1 = k.s0 + en[1] * adim; return s1 - s0 < 0.5 ? null : Object.assign(k, { s0, s1, tek: true });
  }
  /** R ile U'yu ortak açık kenardan tek halkaya ekler. */
  function halkaEkle(R, U, k) {
    const a = R[k.i], P = t => ({ x: a.x + k.ux * t, y: a.y + k.uy * t }), Q = t => { const p = P(t), d = Math.max(0, k.d); return { x: p.x + k.uy * d, y: p.y - k.ux * d }; };
    const out = []; for (let q = 0; q <= k.i; q++) out.push(R[q]); out.push(P(k.s0), Q(k.s0)); const m = U.length; for (let q = 1; q <= m; q++) out.push(U[(k.j + q) % m]); out.push(Q(k.s1), P(k.s1)); for (let q = k.i + 1; q < R.length; q++) out.push(R[q]);
    const t = []; for (const p of out) { const l = t[t.length - 1]; if (!l || Math.hypot(p.x - l.x, p.y - l.y) > 0.004) t.push(p); } if (t.length > 2 && Math.hypot(t[0].x - t[t.length - 1].x, t[0].y - t[t.length - 1].y) < 0.004) t.pop();
    return t;
  }
  /**
   * Projede alanı yazılı oda parçalanmışsa (geniş geçişte kesilmiş, kolon hizasında bölünmüş) adsız ve duvarsız komşu parçalarla birleştirilir;
   * yalnız toplam, yazılı alanı parçanın kendisinden belirgin biçimde iyi tutuyorsa. o: { rooms, yazili(r)→m²|null, adli(r)→bool, duvar(p,ux,uy)→bool }
   * Dönüş: [{ r, parca:[oda], alan, pts }]
   */
  /** Düz ortak kenarı olmayan iki yerin ortak sınırı kırıklı ya da yaysa (kapı kanadının süpürdüğü çeyrek daire mekândan kesilmişse) tek halkaya eklenir. Dönüş: { pts, boy } | null */
  function egriEkle(R, U, duvarVar) {
    const n = R.length, m = U.length, yer = p => { let en = null; for (let i = 0; i < n; i++) { const a = R[i], b = R[(i + 1) % n], L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1e-9, t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / L2)), d = Math.hypot(a.x + (b.x - a.x) * t - p.x, a.y + (b.y - a.y) * t - p.y); if (!en || d < en.d) en = { d, s: i + t }; } return en; };
    const acik = U.map((a, j) => { const b = U[(j + 1) % m], L = Math.hypot(b.x - a.x, b.y - a.y), o = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; if (L < 1e-6) return true; return yer(a).d < 0.025 && yer(b).d < 0.025 && yer(o).d < 0.025 && !duvarVar(o, (b.x - a.x) / L, (b.y - a.y) / L); }), boy = j => Math.hypot(U[(j + 1) % m].x - U[j].x, U[(j + 1) % m].y - U[j].y);
    if (acik.every(Boolean)) return null; let en = null; for (let j = 0; j < m; j++) { if (!acik[j] || acik[(j + m - 1) % m]) continue; let k = j, L = 0; while (acik[k % m]) { L += boy(k % m); k++; } if (!en || L > en.L) en = { j, k, L }; } if (!en || en.L < 0.6) return null;
    { const a = U[en.j], b = U[en.k % m], L = Math.hypot(b.x - a.x, b.y - a.y) || 1e-9; let sap = 0; for (let q = en.j + 1; q < en.k; q++) { const p = U[q % m]; sap = Math.max(sap, Math.abs((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) / L); } if (sap < 0.05) return null; } // düz ortak kenar ortakAcik'in işidir: orada kapı da aranır
    const A = U[en.j], B = U[en.k % m], sa = yer(A).s, sb = yer(B).s, out = [A]; for (let q = 1; q <= n; q++) { const i = (Math.floor(sa) + q) % n, s = i < sa ? i + n : i, e = sb < sa ? sb + n : sb; if (s >= e) break; out.push(R[i]); } out.push(B); for (let q = en.k + 1; q < en.j + m; q++) out.push(U[q % m]);
    return { pts: out, boy: en.L };
  }
  /** Birleşen parçaların halkada iki kez geçen ortak kenarlarının toplam boyu (oda çevresinden düşülür). */
  function yarikBoy(P) {
    let T = 0; const n = P.length;
    for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 0.05) continue; const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
      for (let j = i + 1; j < n; j++) { const c = P[j], e = P[(j + 1) % n], M = Math.hypot(e.x - c.x, e.y - c.y); if (M < 0.05 || ((e.x - c.x) * ux + (e.y - c.y) * uy) / M > -0.998) continue;
        const nn = p => Math.abs(-(p.x - a.x) * uy + (p.y - a.y) * ux); if (nn(c) > 0.02 || nn(e) > 0.02) continue; const t = p => (p.x - a.x) * ux + (p.y - a.y) * uy, s = Math.min(L, Math.max(t(c), t(e))) - Math.max(0, Math.min(t(c), t(e))); if (s > 0.02) T += 2 * s; } }
    return T;
  }
  function yaziliBirlestir(o) {
    const alan = P => { let s = 0; for (let i = 0, n = P.length; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; s += a.x * b.y - b.x * a.y; } return s / 2; };
    const ccw = P => alan(P) < 0 ? P.slice().reverse() : P.slice(), kul = new Set(), son = [];
    const L = o.rooms.map(r => ({ r, A: o.yazili(r) })).filter(x => x.A && x.r.area < x.A * 0.93 && x.r.area > x.A * 0.08).sort((a, b) => a.r.area / a.A - b.r.area / b.A);
    for (const { r, A } of L) { if (kul.has(r)) continue; let P = ccw(r.pts), top = r.area, parca = [], en = null; const den = new Set([r]);
      let tekVar = false; // tek çizgiyle ayrılmış parça ancak yazılı alanı %2,5 içinde tutturursa katılır
      for (let tur = 0; tur < 10; tur++) { let sec = null; const b = Y.bbox(P);
        for (const u of o.ek ? o.rooms.concat(o.ek) : o.rooms) { if (den.has(u) || kul.has(u) || o.adli(u, r) || o.yazili(u)) continue; const c = u.bbox; if (c.x0 > b.x1 + 0.6 || c.x1 < b.x0 - 0.6 || c.y0 > b.y1 + 0.6 || c.y1 < b.y0 - 0.6) continue; if (top + u.area > A * 1.06) continue;
          const U = ccw(u.pts), k = o.bolme && o.bolme(u, r) ? camBolme(P, U, o.duvar) : ortakAcik(P, U, o.duvar); if (!k) continue; const g = (k.s1 - k.s0) * (k.tek ? 0.01 : 1); if (!sec || g > sec.g) sec = { u, U, k, g }; }
        if (!sec) break; den.add(sec.u); P = halkaEkle(P, sec.U, sec.k); top += sec.u.area + Math.max(0, sec.k.d) * (sec.k.s1 - sec.k.s0); parca = parca.concat(sec.u); if (sec.k.tek) tekVar = true; if (tekVar && Math.abs(top - A) > A * 0.025) continue; if (!en || Math.abs(top - A) < Math.abs(en.top - A)) en = { P: P.slice(), top, parca: parca.slice() }; }
      if (!en || Math.abs(en.top - A) > A * 0.08 || Math.abs(en.top - A) > Math.abs(r.area - A) * 0.5) continue; const al = Math.abs(alan(en.P)); if (Math.abs(al - en.top) > en.top * 0.05) continue; // halka kendini kesmiş
      en.parca.forEach(u => kul.add(u)); kul.add(r); son.push({ r, parca: en.parca, alan: al, pts: en.P, yazili: A, yarik: yarikBoy(en.P) }); }
    return son;
  }
  /** Eni 60 cm'yi geçmeyen adsız şerit (iki kolon arasında camekânın önünde kalan pay) oda değildir: arasında duvar olmayan komşu odanındır.
   *  o: { rooms, aday(r) → bool, yazili(r) → m²|null, duvar } → [{ r, parca: [u], pts, alan, yarik }] */
  function seritBirlestir(o) {
    const alan = P => { let s = 0; for (let i = 0, n = P.length; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; s += a.x * b.y - b.x * a.y; } return s / 2; }, ccw = P => alan(P) < 0 ? P.slice().reverse() : P.slice(), son = [];
    for (const u of o.rooms) { if (!o.aday(u)) continue; const e = enIc(u.pts); if (!e || 2 * e.r > 0.6) continue; const U = ccw(u.pts), boy = Math.max(...U.map((a, i) => { const b = U[(i + 1) % U.length]; return Math.hypot(b.x - a.x, b.y - a.y); })); if (boy < 1.2) continue; let sec = null; const c = u.bbox;
      // şerit zaten adı yazılı odanın sınırının içindeyse alanı iki kez sayılmıştır: yalnız şerit silinir
      { const N = []; for (let i = 1; i < 8; i++) for (let j = 1; j < 8; j++) { const p = { x: c.x0 + (c.x1 - c.x0) * i / 8, y: c.y0 + (c.y1 - c.y0) * j / 8 }; if (Y.inPoly(p, u.pts)) N.push(p); } const ic = N.length && o.rooms.find(r => r !== u && !o.aday(r) && r.area > 3 * u.area && !(r.ada || []).some(g => Y.inPoly(N[0], g.pts)) && N.filter(p => Y.inPoly(p, r.pts)).length > 0.8 * N.length); if (ic) { const onc = son.find(q => q.r === ic); if (onc) onc.parca.push(u); else son.push({ r: ic, parca: [u], pts: ic.pts, alan: Math.abs(alan(ic.pts)), yarik: ic.yarik || 0 }); continue; } }
      for (const r of o.rooms) { if (r === u || o.aday(r) || son.some(q => q.parca.includes(r)) || (r.ada || []).length) continue; const onc = son.find(q => q.r === r), P = onc ? onc.pts : ccw(r.pts), b = r.bbox; if (c.x0 > b.x1 + 0.1 || c.x1 < b.x0 - 0.1 || c.y0 > b.y1 + 0.1 || c.y1 < b.y0 - 0.1) continue; const k = ortakAcik(P, U, o.duvar); if (!k || k.tek || k.d > 0.05 || k.s1 - k.s0 < 0.85 * boy) continue;
        const A = o.yazili(r), top = onc ? onc.alan : r.area; if (A > 0 && Math.abs(top + u.area - A) > Math.max(Math.abs(top - A) + 0.01 * A, 0.035 * A)) continue; if (!sec || k.s1 - k.s0 > sec.k.s1 - sec.k.s0) sec = { r, P, k, onc }; }
      if (!sec) continue; const Q = halkaEkle(sec.P, U, sec.k), al = Math.abs(alan(Q)), bek = Math.abs(alan(sec.P)) + u.area; if (Math.abs(al - bek) > 0.05 * bek) continue;
      if (sec.onc) Object.assign(sec.onc, { pts: Q, alan: al, yarik: yarikBoy(Q) }).parca.push(u); else son.push({ r: sec.r, parca: [u], pts: Q, alan: al, yarik: yarikBoy(Q) }); }
    return son;
  }
  /** Kural: en geniş yerinin eni 85 cm'den az olan yer oda sayılmaz. Komşusuna duvarsız açılıyorsa onun nişidir, ona katılır; açılmıyorsa ayrı listelenir.
   *  o: { rooms, bosluk(r) → şaft, baca, asansör, merdiven gibi zaten oda olmayan, duvar, kapi(a, b, d) } → { niş: [{ r, u, pts, alan, yarik, en }], ayri: [{ r, en }], ic: [{ r, u, en }] } */
  const ODA_EN = 0.85, NIS_EN = 1.10; // adı yazılmamış yer 110 cm'ye kadar, yalnız duvarsız açıldığı mekâna katılır; adı yazılı WC, duş, kiler 85 cm'den genişse odadır
  function darYerler(o) {
    const alan = P => { let s = 0; for (let i = 0, n = P.length; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; s += a.x * b.y - b.x * a.y; } return s / 2; }, ccw = P => alan(P) < 0 ? P.slice().reverse() : P.slice(), son = { nis: [], ayri: [], ic: [] }, dar = new Map(), giden = new Set();
    for (const r of o.rooms) { if (o.bosluk(r) || !r.pts || r.pts.length < 3) continue; const e = enIc(r.pts); if (e && 2 * e.r < (r._adsiz ? NIS_EN : ODA_EN) - 0.005) dar.set(r, 2 * e.r); }
    for (const [u, en] of [...dar].sort((p, q) => p[0].area - q[0].area)) { const c = u.bbox, U = ccw(u.pts), N = []; for (let i = 1; i < 8; i++) for (let j = 1; j < 8; j++) { const p = { x: c.x0 + (c.x1 - c.x0) * i / 8, y: c.y0 + (c.y1 - c.y0) * j / 8 }; if (Y.inPoly(p, u.pts)) N.push(p); }
      const kom = o.rooms.filter(r => r !== u && !giden.has(r) && !dar.has(r) && !o.bosluk(r) && !(c.x0 > r.bbox.x1 + 0.4 || c.x1 < r.bbox.x0 - 0.4 || c.y0 > r.bbox.y1 + 0.4 || c.y1 < r.bbox.y0 - 0.4));
      const ic = N.length ? kom.find(r => r.area > u.area && !(r.ada || []).some(g => Y.inPoly(N[0], g.pts)) && N.filter(p => Y.inPoly(p, r.pts)).length > 0.8 * N.length) : null; if (ic) { son.ic.push({ r: ic, u, en }); giden.add(u); continue; }
      let sec = null; for (const r of kom) { if (o.dis && o.dis(r) !== o.dis(u) && !(u._adsiz && o.dis(r))) continue; /* balkon içerideki odaya katılmaz */ const P = ccw(r.pts), k = ortakAcik(P, U, o.duvar); if (!k || k.d > 0.35 || (k.tek && !((u.tahmin || {}).tur === 'nis' && k.d < 0.05)) /* ağzına tek çizgi çekilmiş eşya nişi açıktır */) continue; const a = P[k.i], q = s => ({ x: a.x + k.ux * s + k.uy * k.d / 2, y: a.y + k.uy * s - k.ux * k.d / 2 }); if (o.kapi(q(k.s0), q(k.s1), k.d, en)) continue; if (!sec || k.s1 - k.s0 > sec.k.s1 - sec.k.s0) sec = { r, P, k }; }
      if (sec) { const Q = halkaEkle(sec.P, U, sec.k), al = Math.abs(alan(Q)), bek = Math.abs(alan(sec.P)) + u.area + Math.max(0, sec.k.d) * (sec.k.s1 - sec.k.s0); if (Math.abs(al - bek) <= 0.05 * u.area + 0.02) { son.nis.push({ r: sec.r, u, pts: Q, ek: al - Math.abs(alan(sec.P)), yarik: yarikBoy(Q), en }); sec.r.pts = Q; sec.r.bbox = Y.bbox(Q); giden.add(u); continue; } }
      if (u._adsiz) { let en2 = null; for (const r of kom) { if (o.dis && o.dis(r) !== o.dis(u) && !o.dis(r)) continue; const P = ccw(r.pts), e = egriEkle(P, U, o.duvar); if (!e) continue; const al = Math.abs(alan(e.pts)); if (Math.abs(al - Math.abs(alan(P)) - u.area) > 0.05 * u.area + 0.01) continue; if (!en2 || e.boy > en2.boy) en2 = { r, P, pts: e.pts, boy: e.boy, al }; }
        if (en2) { son.nis.push({ r: en2.r, u, pts: en2.pts, ek: en2.al - Math.abs(alan(en2.P)), yarik: yarikBoy(en2.pts), en }); en2.r.pts = en2.pts; en2.r.bbox = Y.bbox(en2.pts); giden.add(u); continue; } }
      if (en < ODA_EN - 0.005) son.ayri.push({ r: u, en }); }
    return son;
  }
  /** Kat holü tek mekândır: karşılıklı duvar uçları ya da dilatasyon yüzünden parçalara bölünmüşse, aralarında duvar ve kapı olmayan parçalar birleştirilir.
   *  o: { rooms, tur(r) → 'hol' (adı kat holü/koridor, alanı yazılmamış) | 'tahmin' (adsız hol, merdivenli hol) | '', duvar, kapi(kenar uçları) → arada kapı var mı }
   *  Dönüş: [{ r, parca, pts, alan, yarik }] */
  function dolasimBirlestir(o) {
    const alan = P => { let s = 0; for (let i = 0, n = P.length; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; s += a.x * b.y - b.x * a.y; } return s / 2; }, ccw = P => alan(P) < 0 ? P.slice().reverse() : P.slice();
    const D = o.rooms.map(r => ({ r, t: o.tur(r) })).filter(x => x.t && !(x.r.ada || []).length), kul = new Set(), son = [];
    D.sort((a, b) => (a.t === 'hol' ? 0 : 1) - (b.t === 'hol' ? 0 : 1) || b.r.area - a.r.area);
    for (const { r, t } of D) { if (kul.has(r)) continue; let P = ccw(r.pts), top = r.area; const parca = [];
      for (let tur = 0; tur < 30; tur++) { let sec = null; const b = Y.bbox(P);
        for (const { r: u } of D) { if (u === r || kul.has(u) || parca.includes(u)) continue; const c = u.bbox; if (c.x0 > b.x1 + 0.6 || c.x1 < b.x0 - 0.6 || c.y0 > b.y1 + 0.6 || c.y1 < b.y0 - 0.6) continue;
          const U = ccw(u.pts), k = ortakAcik(P, U, o.duvar); if (!k || k.tek || k.s1 - k.s0 < 0.85) continue;
          const a = P[k.i], q = s => ({ x: a.x + k.ux * s + k.uy * k.d / 2, y: a.y + k.uy * s - k.ux * k.d / 2 }); if (o.kapi(q(k.s0), q(k.s1), k.d)) continue;
          if (!sec || k.s1 - k.s0 > sec.k.s1 - sec.k.s0) sec = { u, U, k }; }
        if (!sec) break; const Q = halkaEkle(P, sec.U, sec.k), bek = top + sec.u.area + Math.max(0, sec.k.d) * (sec.k.s1 - sec.k.s0); parca.push(sec.u); if (Math.abs(Math.abs(alan(Q)) - bek) > bek * 0.02) { parca.pop(); kul.add(sec.u); sec.u._red = true; continue; } P = Q; top = bek; }
      for (const u of D) if (u.r._red) { delete u.r._red; kul.delete(u.r); } kul.add(r); if (!parca.length) continue; parca.forEach(u => kul.add(u)); son.push({ r, parca, pts: P, alan: Math.abs(alan(P)), yarik: yarikBoy(P) }); }
    return son;
  }
  /** Daire kapısı duvarda 20-90 cm içeri çekilmişse, duvar yüzü boyunca kapatılan girinti hiçbir odaya girmez ve kapının bir yanı boşta kalır.
   *  Boşta kalan yandaki küçük cep yeniden kapatılır ve açık kenarından komşu odaya (hole) katılır.
   *  o: { rooms, esik: [{ quad, door }], cizgi(kutu) → duvar parçaları, duvar(p,ux,uy), uygun(r, f) } → [{ r, f, alan }] */
  function kapiGirintisi(o) {
    const alan = P => { let s = 0; for (let i = 0, n = P.length; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; s += a.x * b.y - b.x * a.y; } return s / 2; }, ccw = P => alan(P) < 0 ? P.slice().reverse() : P.slice(), son = [];
    const kutu = new Map(), kb = r => { let b = kutu.get(r); if (!b) kutu.set(r, b = Y.bbox(r.pts)); return b; };
    for (const t of o.esik) { const q = t.quad; if (!q || q.length < 4) continue; const e1 = Math.hypot(q[1].x - q[0].x, q[1].y - q[0].y), e2 = Math.hypot(q[2].x - q[1].x, q[2].y - q[1].y), en = t.w || Math.max(e1, e2); if (en < 0.6 || en > 2.6) continue;
      const bir = Math.abs(e1 - en) <= Math.abs(e2 - en), a = q[bir ? 0 : 1], b = q[bir ? 1 : 2], L = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / L, ny = (b.x - a.x) / L, der = bir ? e2 : e1, m = { x: (q[0].x + q[1].x + q[2].x + q[3].x) / 4, y: (q[0].y + q[1].y + q[2].y + q[3].y) / 4 };
      const yan = [1, -1].map(s => ({ x: m.x + s * nx * (der / 2 + 0.07), y: m.y + s * ny * (der / 2 + 0.07) })), R = o.rooms.filter(r => { const k = kb(r); return m.x > k.x0 - 2 && m.x < k.x1 + 2 && m.y > k.y0 - 2 && m.y < k.y1 + 2; }), dolu = yan.map(p => R.some(r => Y.inPoly(p, r.pts)));
      if (dolu[0] === dolu[1]) continue; const p = yan[dolu[0] ? 1 : 0], K = { x0: p.x - 2, y0: p.y - 2, x1: p.x + 2, y1: p.y + 2 }, S = o.cizgi(K).slice(); for (let i = 0; i < 4; i++) S.push({ a: q[i], b: q[(i + 1) % 4] });
      for (const r of R) for (let i = 0; i < r.pts.length; i++) { const u = r.pts[i], v = r.pts[(i + 1) % r.pts.length]; if (Math.max(u.x, v.x) > K.x0 && Math.min(u.x, v.x) < K.x1 && Math.max(u.y, v.y) > K.y0 && Math.min(u.y, v.y) < K.y1) S.push({ a: u, b: v }); }
      let f = null; for (const g of Y.facesFromSegments(S, { tol: 0.005, gap: 0.05, cell: 0.25, pencere: K }).faces) if (Y.inPoly(p, g.pts) && (!f || g.area < f.area)) f = g;
      if (!f || f.area < 0.1 || f.area > 2.6) continue; const F = ccw(f.pts); let sec = null;
      for (const r of R) { const A = ccw(r.pts), k = ortakAcik(A, F, o.duvar); if (k && !k.tek && k.d <= 0.05 && k.s1 - k.s0 >= 0.6 && (!sec || k.s1 - k.s0 > sec.k.s1 - sec.k.s0)) sec = { r, A, k }; }
      if (!sec || Y.inPoly(yan[dolu[0] ? 0 : 1], sec.r.pts) || !o.uygun(sec.r, f)) continue; const Q = halkaEkle(sec.A, F, sec.k), T = Math.abs(alan(sec.A)) + Math.abs(alan(F)) + Math.max(0, sec.k.d) * (sec.k.s1 - sec.k.s0); if (Math.abs(Math.abs(alan(Q)) - T) > 0.03) continue;
      sec.r.pts = Q; kutu.delete(sec.r); son.push({ r: sec.r, f, alan: Math.abs(alan(Q)) }); }
    return son;
  }
  /** Dar ya da dış yüzü duvar çizgisiyle kapalı çizilmiş pencere boşlukları: karşılıklı iki yanak (duvara dik kısa duvar çizgisi) arasında, yanaktan yanağa
   *  giden bir çizgi ve duvar kalınlığının içinde kalan bir cam çizgisi. duvar: duvar çizgileri, izg: öteki çizgilerin 1 m'lik ızgarası. Dönen: [{ mid, w, depth, ux, uy, cam }] */
  function dogramaBosluklari(duvar, izg, kal) {
    const YM = Math.max(0.35, kal * 1.7), sD = izgara(duvar, 1), out = [], gor = new Set(), bak = new Set();
    const yanak = (p, ux, uy) => { let en = null; for (const j of sD(p.x - 0.02, p.y - 0.02, p.x + 0.02, p.y + 0.02)) { const q = duvar[j], sx = q.b.x - q.a.x, sy = q.b.y - q.a.y, sl = Math.hypot(sx, sy); if (sl < 0.08 || sl > YM || Math.abs(sx * ux + sy * uy) / sl > 0.05 || Y.distSeg(p, q.a, q.b) > 0.015) continue; if (!en || sl > en.L) en = { q, L: sl }; } return en && en.q; };
    for (const l of izg.values()) for (const e of l) { if (bak.has(e)) continue; bak.add(e); const L = Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y); if (L < 0.25 || L > 3.2) continue; const ux = (e.b.x - e.a.x) / L, uy = (e.b.y - e.a.y) / L;
      const y1 = yanak(e.a, ux, uy); if (!y1) continue; const y2 = yanak(e.b, ux, uy); if (!y2) continue;
      const m = { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 }, na = p => -(p.x - m.x) * uy + (p.y - m.y) * ux, la = p => (p.x - m.x) * ux + (p.y - m.y) * uy;
      const n0 = Math.max(Math.min(na(y1.a), na(y1.b)), Math.min(na(y2.a), na(y2.b))), n1 = Math.min(Math.max(na(y1.a), na(y1.b)), Math.max(na(y2.a), na(y2.b))), D = n1 - n0; if (D < 0.08) continue;
      const o = (n0 + n1) / 2, M = { x: m.x - uy * o, y: m.y + ux * o }, k = Math.round(M.x * 20) + ',' + Math.round(M.y * 20); if (gor.has(k)) continue; gor.add(k);
      // boşluğun içinde ya da hemen ardında duvar çizgisi varsa niş, dolap ya da kapanmış boşluktur
      let kapali = false, yuz = false; const R = L / 2 + D + 0.5; for (const j of sD(M.x - R, M.y - R, M.x + R, M.y + R)) { const q = duvar[j], c = Math.hypot(q.b.x - q.a.x, q.b.y - q.a.y); if (c < 0.03 || Math.abs((q.b.x - q.a.x) * ux + (q.b.y - q.a.y) * uy) / c < 0.95) continue; const s0 = Math.max(-L / 2, Math.min(la(q.a), la(q.b))), s1 = Math.min(L / 2, Math.max(la(q.a), la(q.b))); if (s1 - s0 < L * 0.4) continue; const n = (na(q.a) + na(q.b)) / 2; if (Math.abs(n - n0) < 0.012 || Math.abs(n - n1) < 0.012) { yuz = true; continue; } if (n > n0 - 0.4 && n < n1 + 0.4) { kapali = true; break; } }
      if (kapali) continue; const cam = new Set(), ort = []; // cam çizgileri birlikte boşluğun en az dörtte üçünü örtmeli (sürme kanatlar yarımşardır)
      for (let a = Math.floor(M.x - L / 2 - D); a <= Math.floor(M.x + L / 2 + D); a++) for (let b = Math.floor(M.y - L / 2 - D); b <= Math.floor(M.y + L / 2 + D); b++) for (const f of izg.get(a + ',' + b) || []) { const c = Math.hypot(f.b.x - f.a.x, f.b.y - f.a.y); if (c < L * 0.3 || Math.abs((f.b.x - f.a.x) * ux + (f.b.y - f.a.y) * uy) / c < 0.995) continue; const t0 = Math.min(la(f.a), la(f.b)), t1 = Math.max(la(f.a), la(f.b)), n = (na(f.a) + na(f.b)) / 2; if (t0 < -L / 2 - 0.03 || t1 > L / 2 + 0.03 || n < n0 + 0.02 || n > n1 - 0.02) continue; cam.add(Math.round(n / 0.01)); ort.push([t0, t1]); }
      ort.sort((p, q) => p[0] - q[0]); let boy = 0, son = -9; for (const [t0, t1] of ort) { if (t1 <= son) continue; boy += t1 - Math.max(t0, son); son = t1; } if (boy < L * 0.75 || cam.size < (yuz ? 2 : 1)) continue; out.push({ mid: M, w: L, depth: D, ux, uy, cam: cam.size, yuz }); }
    return out;
  }
  /** Kapı ve pencere çizgileri duvar katmanına konmuş projelerde (ArchiCAD, Revit çıktısı) duvar gövdesi dolgu taramasıyla çizilir: dolguya değmeyen ve iki dolgulu
   *  duvar ucu arasındaki boşlukta duran çizgi doğramadır. P: duvar rollü şekiller [{ i, t, pts|a,b|loops }]. Duvarların çoğu dolgulu değilse (yalnız kolon taranmışsa) boş döner.
   *  Dönen: doğrama sayılacak şekillerin sıra numaraları. */
  function dolguDisiDograma(P, yayli) {
    const son = new Set(), H = [], S = []; for (const p of P) { if (p.t === 'hatch') { for (const l of p.loops || []) if (l.length > 2) H.push(l); continue; } const ek = (a, b) => { const L = Math.hypot(b.x - a.x, b.y - a.y); if (L >= 0.005) S.push({ a, b, L, i: p.i }); }; if (p.t === 'seg') ek(p.a, p.b); else if (p.t === 'poly') { for (let i = 0; i + 1 < p.pts.length; i++) ek(p.pts[i], p.pts[i + 1]); if (p.closed) ek(p.pts[p.pts.length - 1], p.pts[0]); } }
    if (H.length < 12 || S.length < 40) return son;
    const G = new Map(), c = 0.5; H.forEach((l, i) => { const b = Y.bbox(l); if ((b.x1 - b.x0) * (b.y1 - b.y0) > 4000) return; for (let a = Math.floor(b.x0 / c); a <= Math.floor(b.x1 / c); a++) for (let e = Math.floor(b.y0 / c); e <= Math.floor(b.y1 / c); e++) { const k = a + ',' + e; (G.get(k) || G.set(k, []).get(k)).push(i); } });
    const ici = (x, y) => (G.get(Math.floor(x / c) + ',' + Math.floor(y / c)) || []).some(i => Y.inPoly({ x, y }, H[i])), e = 0.008; let Td = 0, Tb = 0;
    for (const s of S) { const ux = (s.b.x - s.a.x) / s.L, uy = (s.b.y - s.a.y) / s.L; let n = 0; for (const t of [0.1, 0.3, 0.5, 0.7, 0.9]) { const x = s.a.x + ux * s.L * t, y = s.a.y + uy * s.L * t; if (ici(x - uy * e, y + ux * e) || ici(x + uy * e, y - ux * e)) n++; } s.d = n >= 3; if (s.L > 0.3) { if (s.d) Td += s.L; else Tb += s.L; } }
    if (Td < 20 || Td < Tb * 0.4) return son;
    const D = S.filter(s => s.d), kal = duvarKalinligi(D, izgara(D, 1)), bos = S.filter(s => !s.d), sB = izgara(bos, 1); if (!(kal > 0.05)) return son;
    // dolgulu duvarların arasında kalan dolgusuz duvar parçaları (iki yüzü çizili, içi boş, kapısız) çoksa tarama malzemeyi ayırıyordur, doğramayı değil
    const A = acikliklar(D, 0.25, 7, kal, true).filter(o => o.depth <= Math.max(0.45, kal * 2)); let doz = 0, kapali = 0; const kutu = [];
    for (const o of A) { const la = p => (p.x - o.mid.x) * o.ux + (p.y - o.mid.y) * o.uy, na = p => -(p.x - o.mid.x) * o.uy + (p.y - o.mid.y) * o.ux, R = o.w / 2 + o.depth, l = new Set(sB(o.mid.x - R, o.mid.y - R, o.mid.x + R, o.mid.y + R)), ic = [], hepsi = []; let yuz = 0;
      for (const j of l) { const s = bos[j], a = la(s.a), b = la(s.b), m = (na(s.a) + na(s.b)) / 2; if (Math.max(Math.abs(a), Math.abs(b)) > o.w / 2 + 0.12 || Math.max(Math.abs(na(s.a)), Math.abs(na(s.b))) > o.depth / 2 + 0.25) continue; hepsi.push(s); if (Math.abs(b - a) < s.L * 0.95) continue; if (Math.abs(Math.abs(m) - o.depth / 2) < 0.012) yuz += Math.abs(b - a); else if (Math.abs(m) < o.depth / 2 - 0.012) ic.push(Math.abs(b - a)); }
      const icB = ic.reduce((t, x) => t + x, 0); if (!hepsi.length) continue; if (icB < o.w * 0.4 && yuz > o.w * 1.6 && !yayli(o)) { kapali += o.w; continue; } if (icB >= o.w * 0.4 || yayli(o)) { doz += o.w; kutu.push(hepsi); } }
    if (!kutu.length || kapali > doz) return son; const yy = new Map(); for (const h of kutu) for (const s of h) s.dg = true; for (const s of S) { const q = yy.get(s.i) || [0, 0]; q[s.dg ? 0 : 1] += s.L; yy.set(s.i, q); }
    for (const [i, [dg, dv]] of yy) if (dg > 0 && dv < 0.02) son.add(i); return son;
  }
  function surguKapilar(kapiSegs, duvar, sorgu, kapilar) {
    // kapı katmanındaki çizgiler iki duvar arasını boydan boya kapatıyorsa ve yanında dönen kanat yoksa sürgülü kapıdır (paneller birbirinden birkaç cm kaymış çizilir)
    const G = new Map(), out = [];
    for (const e of kapiSegs) { let dx = e.b.x - e.a.x, dy = e.b.y - e.a.y; const L = Math.hypot(dx, dy); if (L < 0.25 || L > 3.2) continue; if (dx < -1e-6 || (Math.abs(dx) <= 1e-6 && dy < 0)) { dx = -dx; dy = -dy; } const ux = dx / L, uy = dy / L, ac = Math.round(Math.atan2(uy, ux) / 0.01);
      const n = -e.a.x * uy + e.a.y * ux, t0 = Math.min(e.a.x * ux + e.a.y * uy, e.b.x * ux + e.b.y * uy); if (!G.has(ac)) G.set(ac, []); G.get(ac).push({ n, t0, t1: t0 + L, ux, uy, m: !!e.m }); }
    for (const l of G.values()) { l.sort((a, b) => a.n - b.n); const kul = new Set();
      for (let i = 0; i < l.length; i++) { if (kul.has(i)) continue; const A = l[i], grup = [A]; let t0 = A.t0, t1 = A.t1, deg = true;
        const aday = []; for (let j = i + 1; j < l.length && l[j].n - A.n <= 0.08; j++) aday.push(j);
        while (deg) { deg = false; for (const j of aday) { if (kul.has(j) || grup.includes(l[j])) continue; const B = l[j]; if (B.t0 > t1 + 0.05 || B.t1 < t0 - 0.05) continue; grup.push(B); t0 = Math.min(t0, B.t0); t1 = Math.max(t1, B.t1); kul.add(j); deg = true; } }
        const w = t1 - t0; if (w < 0.6 || w > 3.2 || grup.length < 2) continue;
        const nk = [...new Set(grup.map(g => Math.round(g.n / 0.01)))]; const n0 = (Math.min(...grup.map(g => g.n)) + Math.max(...grup.map(g => g.n))) / 2, d0 = Math.max(0.03, Math.max(...grup.map(g => g.n)) - Math.min(...grup.map(g => g.n))); if (nk.length < 2) continue;
        // panel: en az biri açıklığın tamamından kısa (kayan kanat), yoksa pencere ya da eşik çizgisidir
        // iç içe dikdörtgen çizilmiş sürgülü kapı (duvar kalınlığında kasa ve içinde kanat: aynı ortada, en az üç farklı boy, her boydan karşılıklı iki çizgi) da kapıdır
        let icIce = null; if (!grup.some(g => g.t1 - g.t0 < w * 0.8 && g.t1 - g.t0 > w * 0.35)) { const o = (t0 + t1) / 2, B = new Map(); icIce = l.filter(g => g.n >= A.n - 1e-6 && g.n - A.n <= 0.32 && g.t1 - g.t0 <= w + 0.02 && Math.abs((g.t0 + g.t1) / 2 - o) < 0.02);
          for (const g of icIce) { const k = Math.round((g.t1 - g.t0) / 0.01); B.set(k, (B.get(k) || new Set()).add(Math.round(g.n / 0.005))); } if ([...B.values()].filter(v => v.size >= 2).length < 3) continue; icIce.forEach(g => kul.add(l.indexOf(g))); }
        const n = icIce ? (icIce[0].n + icIce[icIce.length - 1].n) / 2 : n0, d = icIce ? icIce[icIce.length - 1].n - icIce[0].n : d0;
        const ux = A.ux, uy = A.uy, pt = t => ({ x: ux * t - uy * n, y: uy * t + ux * n }), a = pt(t0), b = pt(t1);
        const dik = p => { for (const k of sorgu(p.x - 0.1, p.y - 0.1, p.x + 0.1, p.y + 0.1)) { const q = duvar[k], sx = q.b.x - q.a.x, sy = q.b.y - q.a.y, sl = Math.hypot(sx, sy); if (sl < 0.05 || Math.abs((sx * ux + sy * uy) / sl) > 0.3) continue; const w2 = ((p.x - q.a.x) * sx + (p.y - q.a.y) * sy) / (sl * sl); if (w2 < -0.06 / sl || w2 > 1 + 0.06 / sl) continue; if (Math.abs((p.x - q.a.x) * sy - (p.y - q.a.y) * sx) / sl < 0.07) return true; } return false; };
        if (!dik(a) || !dik(b)) continue;
        if ((kapilar || []).some(k => { const c = k.c || k.mid; return c && k.mid && [a, b].some(p => Math.hypot(c.x - p.x, c.y - p.y) < 0.15) && Math.abs(k.w - w) < 0.25; })) continue; // dönen kapının kanadı
        { const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; if ((kapilar || []).some(k => { if (!k.mid) return false; const al = (k.mid.x - mx) * ux + (k.mid.y - my) * uy, ac = Math.abs(-(k.mid.x - mx) * uy + (k.mid.y - my) * ux); return Math.abs(al) < (w + k.w) / 2 - 0.1 && ac < 0.3; })) continue; } // aynı boşlukta yayı çizilmiş kapı var: kasa ve kanat çizgileri
        out.push({ a, b, w, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, ux, uy, depth: d, karsi: 'dik duvar', kisa: 0, quad: [{ x: a.x + uy * d / 2, y: a.y - ux * d / 2 }, { x: b.x + uy * d / 2, y: b.y - ux * d / 2 }, { x: b.x - uy * d / 2, y: b.y + ux * d / 2 }, { x: a.x - uy * d / 2, y: a.y + ux * d / 2 }], kanit: { yay: null, pencere: 0, kanat: null, surgu: true, surguCift: grup.every(g => g.m) } }); } }
    return out;
  }
  function aciklikKaniti(o, izg, kapilar, izg2, duvar, dSorgu) {
    // geniş "kanat" duvara yapışık gidiyorsa kanat değil, o duvardaki doğramanın çizgisidir (teras korkuluğu camı gibi)
    const boyunca = (e, L, vx, vy) => { if (!duvar) return false; const mx = (e.a.x + e.b.x) / 2, my = (e.a.y + e.b.y) / 2;
      for (const i of dSorgu(mx - 0.3, my - 0.3, mx + 0.3, my + 0.3)) { const q = duvar[i], sx = q.b.x - q.a.x, sy = q.b.y - q.a.y, sl = Math.hypot(sx, sy); if (sl < L * 0.5 || Math.abs((sx * vy - sy * vx) / sl) > 0.05) continue; if (Math.abs((mx - q.a.x) * sy - (my - q.a.y) * sx) / sl > 0.2) continue; const w = ((mx - q.a.x) * sx + (my - q.a.y) * sy) / (sl * sl); if (w > 0 && w < 1) return true; } return false; };
    const k = { yay: null, pencere: 0, kanat: null }, q = o.quad, m = o.mid, D = o.w;
    for (const d of kapilar || []) { if (!d.mid) continue; if (Math.abs(d.mid.x - m.x) > 2 || Math.abs(d.mid.y - m.y) > 2) continue; const c = d.c || d.mid; const al = (c.x - m.x) * o.ux + (c.y - m.y) * o.uy, ac = Math.abs(-(c.x - m.x) * o.uy + (c.y - m.y) * o.ux); if (Math.abs(al) <= D / 2 + 0.25 && ac <= o.depth / 2 + 0.3 && d.w > D * 0.35) { k.yay = d; break; } }
    // çizgi, bu açıklıkta olmayan yaylı bir kapının kanadıysa kanıt değildir (holde yan yana iki kapı: birinin açık kanadı öbür duvar ucuna denk gelir)
    const yakinK = (kapilar || []).filter(d => d.c && d.s && d !== k.yay && Math.abs(d.c.x - m.x) < D + 1.2 && Math.abs(d.c.y - m.y) < D + 1.2);
    const baskaKapi = (e, L) => yakinK.some(d => Math.abs(L - d.w) < Math.max(0.15, d.w * 0.18) && [e.a, e.b].some(p => { const o2 = p === e.a ? e.b : e.a; return Math.hypot(p.x - d.c.x, p.y - d.c.y) < 0.13 && Math.min(Math.hypot(o2.x - d.s.x, o2.y - d.s.y), Math.hypot(o2.x - d.e.x, o2.y - d.e.y)) < 0.2; }));
    const genis = [null, null]; let tot = 0, kapiTot = 0, penTot = 0, ciftTot = 0; const R = D + 0.3;
    for (let a = Math.floor(m.x - R); a <= Math.floor(m.x + R); a++) for (let b = Math.floor(m.y - R); b <= Math.floor(m.y + R); b++) for (const e of izg.get(a + ',' + b) || []) {
      const ex = e.b.x - e.a.x, ey = e.b.y - e.a.y, L = Math.hypot(ex, ey); if (L < 0.05) continue;
      const c = Math.abs(ex * o.ux + ey * o.uy) / L;
      const la = p => (p.x - m.x) * o.ux + (p.y - m.y) * o.uy, na = p => -(p.x - m.x) * o.uy + (p.y - m.y) * o.ux;
      if (c > 0.95) { const s0 = Math.max(-D / 2, Math.min(la(e.a), la(e.b))), s1 = Math.min(D / 2, Math.max(la(e.a), la(e.b))); if (Math.abs((na(e.a) + na(e.b)) / 2) <= o.depth / 2 + 0.03 && s1 > s0) { tot += s1 - s0; if (e.k) kapiTot += s1 - s0; if (e.m) ciftTot += s1 - s0; if (e.p) penTot += s1 - s0; } continue; }
      // kanat ya da köşegen: boyu açıklık kadar, bir ucu açıklığın yanağında, öbür ucu duvarın dışında
      if (((L > D * 0.86 && L < D * 1.14) || (L > D * 1.3 && L < D * 1.5 && c > 0.5)) && D <= 2.6 && D >= 0.55 && c < 0.87) for (const [p1, p2] of [[e.a, e.b], [e.b, e.a]]) {
        const a1 = la(p1), n1 = Math.abs(na(p1)), n2 = Math.abs(na(p2)); if (Math.abs(Math.abs(a1) - D / 2) < 0.09 && n1 < o.depth / 2 + 0.06 && n2 > o.depth / 2 + D * 0.4 && !baskaKapi(e, L)) { k.kanat = e; break; } }
      // iki kanatlı kapı: kanat yarım açıklık kadar
      if (!k.kanat && D > 1 && (L <= 1.35 || !boyunca(e, L, ex / L, ey / L)) && L > D * 0.4 && L < D * 0.62 && c < 0.6) for (const [p1, p2] of [[e.a, e.b], [e.b, e.a]]) if (Math.abs(Math.abs(la(p1)) - D / 2) < 0.12 && Math.abs(na(p1)) < o.depth / 2 + 0.08 && Math.abs(na(p2)) > o.depth / 2 + D * 0.25 && !baskaKapi(e, L)) { if (L > 1.35 || !e.k) { genis[la(p1) > 0 ? 1 : 0] = e; if (genis[0] && genis[1]) k.kanat = e; } else k.kanat = e; break; } // 1,35 m'den geniş ya da kapı katmanında olmayan kanat ancak iki yanakta da varsa kabul edilir
    }
    // dik duvara ya da uzak duvara bakan açıklıkta yalnız kapı, pencere ve cam katmanlarının çizgileri kanıttır (döşeme, eşya çizgisi değil)
    if (izg2 && tot >= D * 0.5 && (o.karsi === 'dik duvar' || D > 3.5)) { tot = 0; const yuzde = [0, 0]; let icte = false; // geniş boşlukta katmanı tanınmayan tek çizgi duvarın yalnız bir yüzünde duruyorsa pencere değil, alttaki katın döşeme ya da saçak kenarıdır
      for (let a = Math.floor(m.x - R); a <= Math.floor(m.x + R); a++) for (let b = Math.floor(m.y - R); b <= Math.floor(m.y + R); b++) for (const e of izg.get(a + ',' + b) || []) {
        const bilinen = e.k || e.p; const ex = e.b.x - e.a.x, ey = e.b.y - e.a.y, L = Math.hypot(ex, ey); if (L < 0.05 || Math.abs(ex * o.ux + ey * o.uy) / L < 0.95) continue;
        const la = p => (p.x - m.x) * o.ux + (p.y - m.y) * o.uy, na = p => -(p.x - m.x) * o.uy + (p.y - m.y) * o.ux;
        const s0 = Math.max(-D / 2, Math.min(la(e.a), la(e.b))), s1 = Math.min(D / 2, Math.max(la(e.a), la(e.b))); if (!bilinen && (L < D - 0.04 || L > D + 0.04 || s1 - s0 < D - 0.04)) continue; // katmanı tanınmayan çizgi iki yanağa tam oturmalı
        const n = (na(e.a) + na(e.b)) / 2; if (Math.abs(n) <= o.depth / 2 + 0.03 && s1 > s0) { tot += s1 - s0; if (bilinen || Math.abs(n) < o.depth / 2 - 0.03) icte = true; else yuzde[n > 0 ? 1 : 0] += s1 - s0; } }
      if (D > 3.5 && o.depth > 0.12 && !icte && !(yuzde[0] && yuzde[1])) tot = 0; }
    // açıklık boyunca kapı katmanında çizgi: sürgülü ya da kanadı çizilmemiş kapı
    if (kapiTot >= D * 0.5 && kapiTot >= tot * 0.5 && D <= 3) k.surgu = true;
    if (ciftTot >= D * 0.5 && ciftTot >= kapiTot * 0.9) { k.surguCift = true; if (D > 3 && !k.kanat) k.surgu = true; }
    if (k.kanat && !k.kanat.k && tot >= D * 1.5 && D < 0.75) k.kanat = null; // dar pencere: yanındaki vitrifiye çizgisi kanat sanılmasın
    if (tot >= D * 0.5) k.pencere = +(tot / D).toFixed(2); if (penTot >= D * 0.4) k.penKat = true;
    return k;
  }

  // ---------------- adsız mekânlar ----------------
  /** Çokgenin içine sığan en büyük dairenin yarıçapı ve merkezi (ızgara + iki kez sıklaştırma). */
  function enIc(pts) {
    const b = Y.bbox(pts); let best = { r: 0, x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }, w = b.x1 - b.x0, h = b.y1 - b.y0, cx = best.x, cy = best.y;
    for (let tur = 0; tur < 3; tur++) { const n = tur ? 6 : 12;
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) { const q = { x: cx - w / 2 + w * (i + 0.5) / (n + 1), y: cy - h / 2 + h * (j + 0.5) / (n + 1) }; if (!Y.inPoly(q, pts)) continue; const r = Y.distToBoundary(q, pts); if (r > best.r) best = { r, x: q.x, y: q.y }; }
      cx = best.x; cy = best.y; w /= 5; h /= 5; }
    return best;
  }
  /** Oda adından mekân türü (denetim ve yazılı/yazısız karşılaştırma için). */
  function adTuru(ad) {
    const n = Y.norm(String(ad || '')).replace(/^\s*[A-Z0-9.,]{1,5}\s*-\s*\d{1,3}[A-Z]?\s+/, '');
    if (/ASANSOR|(^|\s)ASN\b|ELEVATOR|LIFT/.test(n)) return 'asansor';
    if (/MERDIVEN|(^|\s)MRD|STAIR|SAHANLIK/.test(n)) return 'merdiven';
    if (/HAVA BOSLUGU|AYDINLIK|GALERI BOS|ISIKLIK|(^|\s)H\.?B\.?(\s|$)/.test(n)) return 'havabosluk';
    if (/SAFT|BACA/.test(n)) return 'saft';
    if (/BALKON|TERAS|VERANDA|LOGIA|LOJYA/.test(n)) return 'balkon';
    if (/MUTFAK|KITCHEN|CAY OCAGI/.test(n)) return 'mutfak';
    if (/BANYO|(^|[^A-Z])WC([^A-Z]|$)|TUVALET|DUS|LAVABO|LVB|LWB|BATH|TOILET/.test(n)) return 'islak';
    if (/YATAK|EBEVEYN|COCUK|YURT ODA|OGR|KISILIK ODA|BEDROOM/.test(n)) return 'yatak';
    if (/SALON|OTURMA|LIVING/.test(n)) return 'salon';
    if (/HOL|KORIDOR|ANTRE|GIRIS|FUAYE|LOBI|CORRIDOR|HALL|KAT$/.test(n)) return 'hol';
    return 'oda';
  }
  const TUR_AD = { asansor: 'Asansör kuyusu', merdiven: 'Merdiven', havabosluk: 'Hava boşluğu', saft: 'Şaft', balkon: 'Balkon', mutfak: 'Mutfak', islak: 'Islak hacim', yatak: 'Yatak odası', salon: 'Salon', hol: 'Hol', oda: 'Oda', depo: 'Depo' };
  const ESYA = [
    ['yatak', /YATAK|\bBED|KARYOLA|DOUBLE ?BED|SINGLE ?BED|QUEEN|KING ?SIZE|KOMIDIN|GARDIROP|WARDROBE/],
    ['klozet', /KLOZET|TOILET|\bWC\b|TUVALET|ALATURKA|HELA|REZERVUAR|PISUVAR|URINAL|BIDE/],
    ['lavabo', /LAVABO|WASHBASIN|BASIN|LVB|LWB/],
    ['dus', /(^|[^A-Z])DUS([^A-Z]|$)|DUSAKABIN|DUS TEKNE|SHOWER|KUVET|BATHTUB|\bBATH|JAKUZI/],
    ['evye', /EVYE|EVIYE|SINK|BANKO/], ['ocak', /OCAK|STOVE|COOK|FIRIN|OVEN|DAVLUMBAZ|ASPIRATOR/], ['buzdolabi', /BUZDOLAB|FRIDGE|REFRIG|BULASIK|DISHWASH/],
    ['koltuk', /KOLTUK|KANEPE|SOFA|COUCH|BERJER|ARMCHAIR|\bTV\b|TELEVIZYON/], ['masa', /MASA|TABLE|DESK|SANDALYE|CHAIR/],
    ['asansor', /ASANSOR|ELEVATOR|LIFT/], ['merdiven', /MERDIVEN|STAIR/], ['araba', /ARABA|\bCAR\b|OTOMOBIL|ARAC/]
  ];
  /** Mekânın içindeki çizimlerden kanıt toplar: eşya blokları (ad ya da biçim), basamaklar, çapraz çizgiler, tezgâh, yatak. */
  /** Adı boşluk olan mekân (döşemesi, tavanı yapılmaz): hava boşluğu, şaft, baca, asansör kuyusu. "Asansör holü", "şaft odası" boşluk değildir. */
  function boslukTuru(ad, kod) {
    let n = Y.norm(String(ad || '')); if (kod) n = n.replace(Y.norm(String(kod)), ''); n = n.replace(/[^A-Z0-9. ]/g, ' ').replace(/MAKIN[AE] ?DAIRESIZ/, ' ').replace(/\s+/g, ' ').trim(); // makine dairesiz asansör kuyunun kendisidir, makine dairesi değil
    if (/ (BACASI|SAFTI)$/.test(n)) return 'saft'; // kazan dairesi bacası bacadır, kazan dairesi değil
    if (!n || /HOL|ODA|DAIRE|MAKINE|KORIDOR|ONU|MERDIVEN|SAHANLIK/.test(n)) return null;
    if (/^(ENGELLI |HASTA |YUK |SEDYE |SERVIS )?(ASANSORU?|ASN\.?|LIFT)( KUYUSU| BOSLUGU| KABINI)?( ?\d{1,2})?$/.test(n)) return 'asansor';
    if (/^(HAVA|HAVALANDIRMA|AYDINLIK|GALERI|ISIK) ?(BOSLUGU|BOS\.?|BOSL\.?|B\.?)?( ?\d{1,2})?$|^H\.? ?B\.?( ?\d{1,2})?$|^AYDINLIK$|^ISIKLIK$/.test(n)) return 'havabosluk';
    if (/(^| )(SAFT|SAFTI|BACA|BACASI)( ?\d{1,2})?$/.test(n)) return 'saft';
    return null;
  }
  function icerik(f, ic, roleOf, inserts) {
    const k = { esya: {}, basamak: 0, capraz: false, kabin: null, yatak: [], tezgah: 0, gozler: 0, sayi: 0, notlar: [] };
    const ekle = (ad, not) => { k.esya[ad] = (k.esya[ad] || 0) + 1; if (not && k.notlar.length < 6 && !k.notlar.includes(not)) k.notlar.push(not); };
    const blok = new Map(), cizgi = [], dikd = [], daire = [];
    const cizgiEkle = (a, b, layer) => { const L = Math.hypot(b.x - a.x, b.y - a.y); if (L >= 0.05) cizgi.push({ a, b, L, layer }); };
    for (const p of ic) { const r = roleOf(p.layer), nl = Y.norm(p.layer);
      if (p.t === 'text' || p.t === 'dim') continue; k.sayi++;
      if (p.ins) { let b = blok.get(p.ins.id); if (!b) blok.set(p.ins.id, b = { ad: Y.norm(p.ins.name || ''), kat: nl, pr: [] }); b.pr.push(p); }
      if (p.t === 'seg') cizgiEkle(p.a, p.b, p.layer);
      else if (p.t === 'circle') daire.push({ c: p.c, r: p.r });
      else if (p.pts && p.t !== 'hatch' && p.t !== 'arc') { const n = p.pts.length; for (let i = 0; i + 1 < n; i++) cizgiEkle(p.pts[i], p.pts[i + 1], p.layer); if (p.closed) cizgiEkle(p.pts[n - 1], p.pts[0], p.layer);
        if ((p.closed || (n === 5 && Math.hypot(p.pts[0].x - p.pts[4].x, p.pts[0].y - p.pts[4].y) < 0.01)) && n >= 4 && n <= 9) { const o = dondurulmusKutu(p.pts); if (Math.abs(Y.polyArea(p.pts)) > o.w * o.h * 0.88) dikd.push(Object.assign(o, { p })); } }
      if (/BASAMAK/.test(nl) || r === 'stair') k.stairKat = (k.stairKat || 0) + 1;
    }
    // bloklar: önce ad, sonra katman adı, en son biçim
    for (const b of blok.values()) { const e = ESYA.find(q => q[1].test(b.ad)) || ESYA.find(q => q[1].test(b.kat)); if (e) { ekle(e[0]); continue; } const pts = []; for (const p of b.pr) { if (p.pts) pts.push(...p.pts); else if (p.a) pts.push(p.a, p.b); } if (pts.length < 3) continue; const o = dondurulmusKutu(pts, b.pr); dikd.push(Object.assign(o, { blok: b })); }
    for (const p of ic) if (!p.ins && p.t !== 'text') { const nl = Y.norm(p.layer); if (/VITRIFIYE|SIHHI|KLOZET|LAVABO|SANITARY|PLUMB/.test(nl)) { k.vitr = (k.vitr || 0) + 1; } }
    // adı anlamsız bloklar ve dağınık çizgiler: birbirine değen çizgiler tek parça sayılır, boyuna ve eğrisine bakılır
    { const P = []; for (const b of blok.values()) { const pts = [], dr = []; let eg = 0; for (const p of b.pr) { if (p.pts) pts.push(...p.pts); else if (p.a) pts.push(p.a, p.b); if (p.t === 'arc' || p.t === 'circle' || p.t === 'spline' || p.t === 'ellipse' || (p.pts && p.pts.length > 9)) eg++; if (p.t === 'circle') dr.push(p); } if (pts.length > 1) P.push({ pts, eg, n: b.pr.length, dr, pr: b.pr, blok: b, kat: b.kat }); }
      const gev = ic.filter(p => !p.ins && p.t !== 'text' && p.t !== 'dim' && p.t !== 'hatch').map(p => ({ p, b: Y.bbox(p.pts || [p.a, p.b]) })).filter(o => Math.max(o.b.x1 - o.b.x0, o.b.y1 - o.b.y0) <= 1.9);
      if (gev.length) for (const g of Y.clusterBoxes(gev.map(o => o.b), 0.01)) { const L = g.members.map(i => gev[i].p), pts = [], dr = []; let eg = 0; for (const p of L) { pts.push(...(p.pts || [p.a, p.b])); if (p.t === 'arc' || p.t === 'circle' || p.t === 'spline' || p.t === 'ellipse' || (p.pts && p.pts.length > 9)) eg++; if (p.t === 'circle') dr.push(p); } P.push({ pts, eg, n: L.length, dr, pr: L, kat: Y.norm(L[0].layer) }); }
      k.vit = { klozet: 0, lavabo: 0, dus: 0, kuvet: 0 }; k.kanepe = 0;
      const vm = { klozet: 0, lavabo: 0, dus: 0, kuvet: 0 };
      for (const q of P) { const o = dondurulmusKutu(q.pts, q.pr), en = Math.min(o.w, o.h), boy = Math.max(o.w, o.h); const mob = /MOBILYA|FURN|KOLTUK|OTURMA/.test(q.kat || '');
        // kanepe: 0,6–1,05 m derin, 1,1–2,6 m uzun, duvara dayalı
        if (en >= 0.58 && en <= 1.08 && boy >= 1.1 && boy <= 2.6 && q.n >= 6 && !/ISLAK|VITRIF|SIHHI/.test(q.kat || '') && Math.min(...q.pts.map(t => Y.distToBoundary(t, f.pts))) < 0.35 && !q.dr.some(c => c.r > 0.02)) k.kanepe++;
        const V = mob ? vm : k.vit; if (en < 0.27 || boy > 2 || q.pr.every(p => roleOf(p.layer) === 'door')) continue; // kapı kanadı ile yayı duş teknesi değildir
        const duv = Math.min(...q.pts.filter((_, i) => i % Math.max(1, Math.floor(q.pts.length / 60)) === 0).map(t => Y.distToBoundary(t, f.pts))); if (duv > (f.area <= 4 ? 0.5 : 0.16)) continue; // duvara dayalı olmayan (sandalye, sehpa); küçük hacimde (tuvalet) taş ortada olabilir
        k.parca = k.parca || []; k.parca.push({ x: o.x, y: o.y, en, boy, eg: q.eg });
        if (q.dr.filter(c => c.r >= 0.04 && c.r <= 0.14).length >= 4 && boy < 1) { k.gozler = 4; continue; }
        if (q.eg && en >= 0.28 && en <= 0.48 && boy >= Math.max(0.5, en * 1.2) && boy <= 0.8) V.klozet++;
        else if (q.eg && en >= 0.3 && en <= 0.6 && boy >= 0.34 && boy <= 0.75) V.lavabo++;
        else if (en >= 0.65 && en <= 0.9 && boy >= 1.35 && boy <= 1.9 && q.eg) V.kuvet++;
        else if (en >= 0.68 && boy <= 1.15 && boy < en * 1.35 && q.n <= 30) V.dus++; }
      // mobilya katmanındaki parçalar: klozet biçimi de varsa vitrifiye sayılır (sandalye, puf değil)
      if (vm.klozet && (vm.lavabo || vm.dus || vm.kuvet || k.vit.lavabo || f.area < 3.6)) for (const t in vm) k.vit[t] += vm[t]; }
    // yatak: 0,85–2,1 × 1,85–2,3 m dikdörtgen, bir kısa kenarında yastık (0,3–0,8 × 0,25–0,55)
    for (const d of dikd) { const en = Math.min(d.w, d.h), boy = Math.max(d.w, d.h); const bl = d.blok && boy <= 2.8; if (en < 0.8 || (en > 2.2 && !bl) || boy < 1.8 || (boy > 2.4 && !bl)) continue;
      const ys = dikd.filter(q => q !== d && Math.min(q.w, q.h) >= 0.2 && Math.min(q.w, q.h) <= 0.6 && Math.max(q.w, q.h) >= 0.35 && Math.max(q.w, q.h) <= 0.95 && Math.hypot(q.x - d.x, q.y - d.y) < boy / 2 && Math.hypot(q.x - d.x, q.y - d.y) > boy * 0.22 && (!d.p || Y.inPoly({ x: q.x, y: q.y }, d.p.pts))); // yastık yatağın içindedir; kanepenin önündeki sehpa yastık değildir
      let yastik = ys.length; if (!yastik && d.blok) { const q = d.blok.pr.filter(p => p.pts && p.pts.length >= 4).map(p => dondurulmusKutu(p.pts)).filter(o => Math.min(o.w, o.h) >= 0.2 && Math.min(o.w, o.h) <= 0.6 && Math.max(o.w, o.h) >= 0.35 && Math.max(o.w, o.h) <= 0.95); yastik = q.length; if (!yastik && en <= 2.75 && boy <= 2.8 && !/MASA|TABLE/.test(d.blok.ad)) { // yastığı yay ve çizgiyle çizilmiş yatak bloğu: eğriler kısa kenarlardan birinde toplanır
          const eg = d.blok.pr.filter(p => p.t === 'arc' || (p.pts && p.pts.length > 9)).map(p => Y.bbox(p.pts)).map(b => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 })); if (eg.length >= 3 && en >= 0.85 && boy >= 1.85) { const cx = eg.reduce((a, q) => a + q.x, 0) / eg.length, cy = eg.reduce((a, q) => a + q.y, 0) / eg.length; if (Math.hypot(cx - d.x, cy - d.y) > boy * 0.2) yastik = 1; } } }
      const std = !yastik && d.blok && en >= 0.85 && en <= 2.05 && boy >= 1.85 && boy <= 2.15; // yastığı seçilemeyen ama yatak ölçüsünde blok
      if (std && !k.yatakMi) k.yatakMi = { en, boy };
      if (yastik && !k.yatak.some(y => Math.hypot(y.x - d.x, y.y - d.y) < 0.8)) k.yatak.push({ x: d.x, y: d.y, en, boy }); }
    // ocak: aynı karede 4 göz; lavabo/evye: 0,35–0,9 m kutu içinde daire ya da elips
    { const kg = daire.filter(c => c.r >= 0.04 && c.r <= 0.13); for (const c of kg) { const g = kg.filter(o => Math.hypot(o.c.x - c.c.x, o.c.y - c.c.y) < 0.55); if (g.length >= 4 && g.length <= 12) { k.gozler = 4; break; } } }
    // basamak: 24–34 cm arayla dizilmiş, boyu 0,7–3 m, birbirine paralel en az 5 çizgi
    { const adim = cizgi.filter(c => c.L >= 0.7 && c.L <= 3.2); const yon = new Map();
      for (const c of adim) { let t = Math.atan2(c.b.y - c.a.y, c.b.x - c.a.x); if (t < 0) t += Math.PI; if (t > Math.PI - 0.02) t = 0; const kk = Math.round(t / 0.035); let l = yon.get(kk); if (!l) yon.set(kk, l = []); l.push(c); }
      for (const l of yon.values()) { if (l.length < 5) continue; const c0 = l[0], ux = (c0.b.x - c0.a.x) / c0.L, uy = (c0.b.y - c0.a.y) / c0.L; const P = l.map(c => ({ o: -(c.a.x - c0.a.x) * uy + (c.a.y - c0.a.y) * ux, m: ((c.a.x + c.b.x) / 2 - c0.a.x) * ux + ((c.a.y + c.b.y) / 2 - c0.a.y) * uy })).sort((a, b) => a.o - b.o);
        for (let i = 0; i < P.length; i++) { let n = 1, son = P[i].o, ad = null; const sira = []; for (let j = i + 1; j < P.length; j++) if (Math.abs(P[j].m - P[i].m) <= 0.45) sira.push(P[j].o);
          // çift çizilen basamak burnu (5 cm'ye kadar) tek sayılır; arada başka sıklıkta çizgi varsa (ızgara, bank, tarama) basamak değildir
          for (const o1 of sira) { const g = o1 - son; if (g < 0.055) continue; if (g >= 0.23 && g <= 0.36 && (ad === null || Math.abs(g - ad) < 0.045)) { n++; ad = ad === null ? g : ad; son = o1; } else break; }
          if (n > k.basamak) { k.basamak = n; const g = ad || 0.28, uz = l.map(c => c.L).sort((a, b) => a - b)[l.length >> 1], ay = new Set(P.map(q => Math.round(q.o / (g * 0.6)) + ':' + Math.round(q.m / 0.6)));
            k.basamakAlan = Math.min(ay.size, 60) * g * uz; k.basamakYon = { ux, uy, L: uz, o0: P[0].o, o1: P[P.length - 1].o, hiza: [...new Set(P.map(q => Math.round(q.o * 100) / 100))], P: { x: c0.a.x, y: c0.a.y } }; } } } }
    // çapraz: mekânın iki köşegeni (boşluk, şaft işareti)
    { const bb = Y.bbox(f.pts), D = Math.hypot(bb.x1 - bb.x0, bb.y1 - bb.y0); const cap = cizgi.filter(c => c.L > D * 0.55 && c.L < D * 1.1 && Math.abs(c.b.x - c.a.x) > 0.12 && Math.abs(c.b.y - c.a.y) > 0.12);
      for (let i = 0; i < cap.length && !k.capraz; i++) for (let j = i + 1; j < cap.length; j++) { const u = cap[i], v = cap[j], s1 = (u.b.y - u.a.y) / (u.b.x - u.a.x), s2 = (v.b.y - v.a.y) / (v.b.x - v.a.x); if (s1 * s2 < 0 && Math.hypot((u.a.x + u.b.x - v.a.x - v.b.x) / 2, (u.a.y + u.b.y - v.a.y - v.b.y) / 2) < D * 0.2) { k.capraz = true; break; } }
      if (!k.capraz && cap.length === 1 && k.sayi <= 6) k.tekCapraz = true; }
    // asansör kabini: 0,8–2,6 m kutu, mekânın %35–88'i
    for (const d of dikd) { const A = d.w * d.h, en = Math.min(d.w, d.h), boy = Math.max(d.w, d.h); if (en >= 0.75 && boy <= 2.8 && A > f.area * 0.33 && A < f.area * 0.9 && f.area < 9) { k.kabin = d; break; } }
    // tezgâh: duvara 55–65 cm paralel, en az 1,2 m çizgi
    { let L = 0; k.tezgahParca = 0; for (const c of cizgi) { if (c.L < 1.0) continue; const m = { x: (c.a.x + c.b.x) / 2, y: (c.a.y + c.b.y) / 2 }; const d = kenaraParalel(m, c, f.pts); if (d < 0.5 || d > 0.7) continue; if (c.L > L) L = c.L;
        const ux = (c.b.x - c.a.x) / c.L, uy = (c.b.y - c.a.y) / c.L; let n = 0; for (const q of k.parca || []) { const al = (q.x - m.x) * ux + (q.y - m.y) * uy, ac = Math.abs(-(q.x - m.x) * uy + (q.y - m.y) * ux); if (Math.abs(al) < c.L / 2 && ac < d - 0.08 && Y.distToBoundary(q, f.pts) < d) n++; } if (n > k.tezgahParca) k.tezgahParca = n; } k.tezgah = L; }
    return k;
  }
  /** Bir çizginin çokgende kendine paralel en yakın kenara uzaklığı. */
  function kenaraParalel(m, c, pts) { let best = 9; const ux = (c.b.x - c.a.x) / c.L, uy = (c.b.y - c.a.y) / c.L;
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 0.6 || Math.abs((b.x - a.x) * uy - (b.y - a.y) * ux) / L > 0.05) continue; const t0 = (a.x - m.x) * ux + (a.y - m.y) * uy, t1 = (b.x - m.x) * ux + (b.y - m.y) * uy; if (Math.min(t0, t1) > 0.2 || Math.max(t0, t1) < -0.2) continue; const d = Math.abs(-(a.x - m.x) * uy + (a.y - m.y) * ux); if (d < best) best = d; }
    return best; }
  /** Noktaların en uzun kenar doğrultusundaki sınır kutusu: merkez, en, boy. */
  /** Döndürülmüş en küçük kutu. pr verilirse yön yalnız gerçek kenarlardan seçilir (farklı çizgilerin uçları arasından değil). */
  function dondurulmusKutu(pts, pr) {
    const K = []; const kn = (a, b) => { const d = Math.hypot(b.x - a.x, b.y - a.y); if (d > 0.01) K.push({ d, ux: (b.x - a.x) / d, uy: (b.y - a.y) / d }); };
    if (pr) { for (const p of pr) { if (p.t === 'seg') kn(p.a, p.b); else if (p.pts && p.t !== 'arc' && p.t !== 'circle' && p.t !== 'text') { const n = p.pts.length; for (let i = 0; i + 1 < n; i++) kn(p.pts[i], p.pts[i + 1]); if (p.closed) kn(p.pts[n - 1], p.pts[0]); } } }
    else for (let i = 0; i + 1 < pts.length; i++) kn(pts[i], pts[i + 1]);
    K.sort((a, b) => b.d - a.d); const yon = pr ? K.slice(0, 5) : K.slice(0, 1); if (pr || !yon.length) yon.push({ ux: 1, uy: 0 }); let en = null;
    for (const { ux, uy } of yon) { let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity; for (const p of pts) { const a = p.x * ux + p.y * uy, b = -p.x * uy + p.y * ux; if (a < a0) a0 = a; if (a > a1) a1 = a; if (b < b0) b0 = b; if (b > b1) b1 = b; }
      const am = (a0 + a1) / 2, bm = (b0 + b1) / 2, A = (a1 - a0) * (b1 - b0); if (!en || A < en.A * 0.98) en = { w: a1 - a0, h: b1 - b0, x: am * ux - bm * uy, y: am * uy + bm * ux, A }; }
    return en; }

  /** Mekân türünü kanıtlarla puanlar. o: { area, r (en büyük iç daire), kapi, pencere, gecis, disPay, kolonMax, ic }.
   *  Dönüş: { tur, ad, guven, kanit: [...] }. */
  function turBul(o) {
    const yatakVar = o.ic.yatak.length || o.ic.esya.yatak; const P = {}, N = {}; const ver = (t, p, not) => { P[t] = (P[t] || 0) + p; if (not) (N[t] = N[t] || []).push(not); };
    const k = o.ic, e = k.esya, f2 = v => Y.fmt(v), genis = 2 * o.r, sec = [];
    const kapiNot = o.kapi ? `${o.kapi} kapı` : 'kapısı yok', penNot = o.pencere ? `${o.pencere} pencere` : 'penceresi yok';
    if (e.asansor) ver('asansor', 8, 'asansör çizimi');
    if (k.kabin && !o.pencere && !k.yatak.length && k.basamak < 5) ver('asansor', o.area >= 1.55 && o.area <= 7.5 && !o.kapi ? 7.5 : o.area >= 1.8 && o.area <= 7.5 && o.kapi === 1 ? 4.5 : 1, `içinde ${f2(k.kabin.w)}×${f2(k.kabin.h)} m kabin kutusu`);
    if (e.merdiven && k.basamak >= 3) ver('merdiven', 5, 'merdiven bloğu');
    const azPay = k.basamak >= 5 && o.area > 14 && (k.basamakAlan || 0) * 1.4 < o.area * 0.25 && o.pencere; // salonun içindeki dubleks merdiveni
    const damMi = o.area > 60 && (k.basamakAlan || 0) * 1.4 < o.area * 0.2; // teras ya da çatı döşemesindeki merdiven çıkışı
    if (k.basamak >= 5) ver('merdiven', azPay || damMi ? 1 : 8 + Math.min(3, (k.basamak - 5) * 0.3), `${k.basamak} paralel basamak çizgisi`);
    else if ((k.stairKat || 0) >= 6) ver('merdiven', 4, 'merdiven katmanındaki çizgiler');
    if (!o.kapi && !o.gecis && o.asnKapi && o.area >= 1.6 && o.area <= 8 && genis >= 1.05) ver('asansor', 7, `kanatsız ${f2(o.asnKapi)} m kapı boşluğu hole açılıyor`);
    if (o.islakPen) ver('havabosluk', 2, `${o.islakPen} iç pencere bu boşluğa açılıyor`);
    if (!o.kapi && !o.gecis) {
      const buyuk = o.area > Math.max(1.0, (o.kolonMax || 0) * 1.3);
      if (buyuk) ver('havabosluk', 5, `kapısı yok, alanı (${f2(o.area)} m²) en büyük kolondan (${f2(o.kolonMax || 0)} m²) büyük`); else ver('saft', 5, `kapısı yok, küçük kapalı alan (${f2(o.area)} m²)`);
      if (k.capraz) ver(buyuk ? 'havabosluk' : 'saft', 3, 'çapraz boşluk işareti');
      if (k.sayi > 25 && !k.capraz) { ver('havabosluk', -2); ver('saft', -1); }
    } else if (k.capraz && o.area < 12) ver(o.area > 1.5 ? 'havabosluk' : 'saft', 4, 'çapraz boşluk işareti');
    if (o.parapet) ver('balkon', 6, 'dışa açık, parapet/korkuluk çizgisiyle çevrili');
    else if (o.disPay > 0.45 && (o.disInce === undefined || o.disInce > 0.3) && genis < 3 && !o.pencere && o.kapi >= 1 && !e.klozet) ver('balkon', 2.5, `kenarının %${Math.round(o.disPay * 100)}'i dışarıda`);
    const kl = e.klozet || 0, lv = e.lavabo || 0, du = e.dus || 0;
    { const v = k.vit || {}, sn = (v.klozet || 0) + (v.lavabo || 0); if (!kl && !lv && !k.gozler && !e.ocak && !yatakVar && !(k.tezgahParca && k.tezgah >= 1.4) && k.kanepe < 2 && o.area <= (v.klozet ? 14 : 8)) { if (sn >= 2 || (sn && (v.dus || v.kuvet)) || (sn && o.area <= 3.6)) ver('islak', 6, [v.klozet ? v.klozet + ' klozet' : '', v.lavabo ? v.lavabo + ' lavabo' : '', v.dus ? 'duş teknesi' : '', v.kuvet ? 'küvet' : ''].filter(Boolean).join(', ') + ' biçiminde çizim'); else if (sn) ver('islak', 2.5, 'duvara dayalı vitrifiye biçiminde çizim'); } }
    if (kl) ver('islak', 6, 'klozet çizimi'); if (du) ver('islak', 5, 'duş ya da küvet çizimi'); if (lv) ver('islak', kl || du ? 2 : 3, 'lavabo çizimi'); if (k.vitr && !kl && !lv && !du) ver('islak', 4, 'vitrifiye katmanında çizim');
    if (e.evye) ver('mutfak', 4, 'evye çizimi'); if (e.ocak || k.gozler) ver('mutfak', 5.5, 'ocak çizimi'); if (e.buzdolabi) ver('mutfak', 3, 'buzdolabı ya da bulaşık makinesi çizimi'); if (k.tezgah >= 1.4 && !kl && !yatakVar) ver('mutfak', k.tezgahParca ? (k.kanepe >= 2 ? 4 : 6.5) : 1.2, `duvar boyunca 60 cm derinlikte ${f2(k.tezgah)} m tezgâh çizgisi${k.tezgahParca ? ', içinde evye/ocak biçiminde çizim' : ''}`);
    const yn = Math.max(k.yatak.length, e.yatak || 0); if (yn && o.area >= 5.5) ver('yatak', 6, k.yatak.length ? `${k.yatak.length} yatak (${f2(k.yatak[0].en)}×${f2(k.yatak[0].boy)} m)` : 'yatak çizimi');
    if (!yn && k.yatakMi && o.area >= 6 && !e.masa) ver('yatak', 0.8, `yatak ölçüsünde blok (${f2(k.yatakMi.en)}×${f2(k.yatakMi.boy)} m)`);
    if (!e.koltuk && k.kanepe >= 2 && !yn && o.area >= 9) ver('salon', 5, `${k.kanepe} kanepe ya da koltuk biçiminde çizim`);
    if (e.koltuk) ver('salon', 3 + (o.area > 14 ? 1.5 : 0), 'koltuk çizimi'); if (e.masa && o.area > 14) ver('salon', 0.5);
    if (o.area < 0.9 && !kl && !lv && !(k.vit && (k.vit.klozet || k.vit.lavabo))) ver('saft', 5, `çok küçük kapalı alan (${f2(o.area)} m²)`);
    const uzun = o.perim > 0 ? (o.area / (genis * genis)) : 1;
    if (o.kapi + (o.gecis || 0) >= 3) ver('hol', Math.min(5, 1.5 + (o.kapi + (o.gecis || 0)) * 0.7) - (o.pencere ? 1.5 : 0), `${o.kapi} kapı${o.gecis ? ' ve ' + o.gecis + ' geçiş' : ''} açılıyor`);
    if (!o.pencere && o.kapi + (o.gecis || 0) >= 2 && uzun > 2.2 && genis < 3.2) ver('hol', 2, `dar ve uzun (${f2(genis)} m geniş), penceresiz`);
    if (P.mutfak > 0 && o.kapi >= 4 && uzun > 3) { ver('mutfak', -6); ver('hol', 1.5); } // koridora bakan dolap ya da tezgâh çizimi koridoru mutfak yapmaz
    if (o.kapi >= 2 && !o.pencere && genis < 2.6 && o.area < 25) ver('hol', 1.5, `${o.kapi} kapı, penceresiz`);
    if (o.kapi === 1 && !o.gecis && !o.pencere && o.area < 12 && k.sayi <= 2) ver('depo', o.area < 6 ? 2.5 : 1.8, 'tek kapılı, penceresiz, içi boş');
    if (o.pencere && o.kapi) ver('oda', 1.6, `${kapiNot}, ${penNot}`);
    ver('oda', 1);
    for (const t in P) sec.push([t, P[t]]); sec.sort((a, b) => b[1] - a[1]);
    if (o.area > 90 && /^(mutfak|yatak|islak|depo)$/.test(sec[0][0])) { const i = sec.findIndex(q => q[0] === 'oda'); if (i > 0) sec.unshift(sec.splice(i, 1)[0]); } // 90 m²'den büyük yer, köşesinde ocak çizili diye mutfak değildir
    const [t, p] = sec[0], p2 = sec[1] ? sec[1][1] : 0; let ad = TUR_AD[t];
    if (t === 'islak') ad = !du && o.area < 1.8 && (kl || (k.vit && k.vit.klozet)) ? 'WC' : du || (k.vit && (k.vit.dus || k.vit.kuvet)) || o.area >= 3.2 ? 'Banyo' : kl || (k.vit && k.vit.klozet) ? 'WC' : 'Lavabo'; if (t === 'salon' && P.mutfak > 3) ad = 'Salon ve mutfak'; if (t === 'merdiven' && o.kapi >= 3 && o.area > 14) ad = 'Merdiven ve kat holü';
    const kanit = (N[t] || []).slice(0, 3); if (t !== 'hol' && t !== 'oda' && t !== 'havabosluk' && t !== 'saft') kanit.push(kapiNot); if (!kanit.length) kanit.push(kapiNot, penNot);
    return { tur: t, ad, guven: +Math.max(0.3, Math.min(0.95, 0.35 + p * 0.06 + (p - p2) * 0.05)).toFixed(2), kanit, puan: P };
  }

  /** Merdivenin bulunduğu mekân hol ile tek parçaysa ilk ya da son basamak çizgisinden ikiye ayırır. kapiN: kapı yan noktaları.
   *  Dönüş: { merdiven, hol } çokgenleri ya da null. */
  function merdivenAyir(f, k, kapiN, kirp) {
    const b = k.basamakYon; if (!b || k.basamak < 5) return null; const nx = -b.uy, ny = b.ux; let en = null;
    // çok kollu merdivende kollar farklı hizada biter: her basamak hizası denenir, kapısız kalan en büyük parça merdivendir
    const L = []; for (const o of b.hiza) { L.push([o, 1], [o, -1]); }
    for (const [o, sg] of L) { const P = { x: b.P.x + nx * (o - sg * 0.02), y: b.P.y + ny * (o - sg * 0.02) };
      const M = Y.cleanPoly(kirp(f.pts, P, nx * sg, ny * sg)), H = Y.cleanPoly(kirp(f.pts, P, -nx * sg, -ny * sg)); if (M.length < 3 || H.length < 3) continue;
      const am = Math.abs(Y.polyArea(M)), ah = Math.abs(Y.polyArea(H)); if (ah < 2 || am < k.basamakAlan * 0.7 || am < 3) continue;
      const km = kapiN.filter(p => Y.inPoly(p, M)).length, kh = kapiN.filter(p => Y.inPoly(p, H)).length; if (km > 0 || kh < 1 || (kh < 2 && ah < 8)) continue; if (b.hiza.filter(q => (q - o) * sg >= -0.03).length < b.hiza.length * 0.8) continue; if (!en || am > en.am) en = { merdiven: M, hol: H, am, ah }; }
    return en; }
  /** Aynı kapılardan ulaşılan odalar bir dairedir: mutfağı ve ıslak hacmi olan dairede eşyası çizilmemiş odaların en büyüğü salon, ötekiler yatak odası
   *  sayılır (düşük güvenle). L: [{ t: turBul sonucu, area, kom: [{ o, tur }] }] */
  function daireTahmini(L) {
    const gor = new Set();
    for (const b of L) { if (gor.has(b) || !b.t || /merdiven|asansor|havabosluk|saft/.test(b.t.tur)) continue; const G = [], q = [b]; gor.add(b);
      while (q.length) { const c = q.pop(); G.push(c); for (const k of c.kom || []) { if (!k.o || k.tur === 'pencere' || gor.has(k.o) || !k.o.t || /merdiven|asansor|havabosluk|saft/.test(k.o.t.tur)) continue; gor.add(k.o); q.push(k.o); } }
      if (G.length < 4 || G.length > 40 || !G.some(c => c.t.tur === 'mutfak') || !G.some(c => c.t.tur === 'islak')) continue;
      const penli = G.filter(c => c.ek && c.ek.pencere).length >= 3; // yatak odası ve salon penceresiz olmaz
      const od = G.filter(c => c.t.tur === 'oda' && c.area >= 7 && !(penli && c.ek && !c.ek.pencere)).sort((a, c) => c.area - a.area); if (!od.length) continue;
      const salonVar = G.some(c => c.t.tur === 'salon');
      od.forEach((c, i) => { const s0 = !salonVar && i === 0 && c.area >= 14; if (!s0 && c.area > 32) return; c.t.tur = s0 ? 'salon' : 'yatak'; c.t.ad = s0 ? 'Salon' : 'Yatak ya da oturma odası'; c.t.guven = 0.55; c.t.kanit.unshift(s0 ? `mutfağı ve banyosu olan ${G.length} mekânlık dairenin eşyasız en büyük odası` : `mutfağı ve banyosu olan ${G.length} mekânlık dairenin odası`); });
    }
  }

  /** Oda sınırına değmeden odanın içinde duran duvar ve kolon yüzleri (WC kabin bölmeleri, serbest kolon, tuvalet perdesi).
   *  Oda alanı ve çevresi bölmelerin üstünden geçen kapalı çizgiden geldiğinde bu yüzler çevre hesabına girmez; sıva, seramik ve boyada ayrıca sayılır.
   *  S: duvar ve kolon katmanının çizgileri [{a,b}], kapali: küçük kapalı çokgenler (kolon), disla: içinden sayılmayacak çokgenler (içteki başka odalar).
   *  Bir çizgi, bir yanında duvar gövdesi (en çok kal m ötede paralel yüz ya da kapalı kolon) öbür yanında boşluk varsa yüzdür; tek çizgi ve duvar içi çizgi sayılmaz. */
  function icYuzey(r, S, kapali, disla, kal) {
    const P = r.pts, bb = Y.bbox(P), G = [], KL = kal || 0.36, ada = (r.ada || []).map(g => g.pts).concat(disla || []).map(p => ({ p, b: Y.bbox(p) }));
    const ek = (a, b) => { const L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 0.03) return; let ux = (b.x - a.x) / L, uy = (b.y - a.y) / L; if (ux < -1e-6 || (Math.abs(ux) <= 1e-6 && uy < 0)) { ux = -ux; uy = -uy; }
      const o = -a.x * uy + a.y * ux, t0 = a.x * ux + a.y * uy, t1 = b.x * ux + b.y * uy; let g = null;
      for (const q of G) if (Math.abs(q.ux * uy - q.uy * ux) < 0.004 && Math.abs(-a.x * q.uy + a.y * q.ux - q.o) < 0.008 && Math.abs(-b.x * q.uy + b.y * q.ux - q.o) < 0.008) { g = q; break; }
      if (!g) G.push(g = { ux, uy, o, L: [] }); const e0 = a.x * g.ux + a.y * g.uy, e1 = b.x * g.ux + b.y * g.uy; g.L.push([Math.min(e0, e1), Math.max(e0, e1)]); };
    for (const s of S) if (Math.max(s.a.x, s.b.x) > bb.x0 - KL && Math.min(s.a.x, s.b.x) < bb.x1 + KL && Math.max(s.a.y, s.b.y) > bb.y0 - KL && Math.min(s.a.y, s.b.y) < bb.y1 + KL) ek(s.a, s.b);
    if (!G.length) return null;
    for (const g of G) { g.L.sort((a, b) => a[0] - b[0]); const U = []; for (const e of g.L) { const u = U[U.length - 1]; if (u && e[0] <= u[1] + 0.005) u[1] = Math.max(u[1], e[1]); else U.push(e.slice()); } g.L = U; }
    const K = (kapali || []).map(p => ({ p, b: Y.bbox(p) })).filter(k => k.b.x1 > bb.x0 && k.b.x0 < bb.x1 && k.b.y1 > bb.y0 && k.b.y0 < bb.y1), icK = q => K.find(k => q.x > k.b.x0 && q.x < k.b.x1 && q.y > k.b.y0 && q.y < k.b.y1 && Y.inPoly(q, k.p));
    // q noktasından g'ye dik yönde (y = +1/-1) ilerleyen ışının çokgen kenarlarını kestiği uzaklıklar
    const kes = (p, q, dx, dy) => { const R = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], ex = b.x - a.x, ey = b.y - a.y, D = dx * ey - dy * ex; if (Math.abs(D) < 1e-9) continue; const t = ((a.x - q.x) * ey - (a.y - q.y) * ex) / D, u = ((a.x - q.x) * dy - (a.y - q.y) * dx) / D; if (t > 1e-6 && u >= 0 && u <= 1) R.push(t); } return R; };
    // o yöndeki duvar gövdesinin derinliği; gövde yoksa 0
    const yan = (g, q, y) => { const nx = -g.uy * y, ny = g.ux * y, k = icK({ x: q.x + nx * 0.02, y: q.y + ny * 0.02 }); if (k) { const t = kes(k.p, { x: q.x + nx * 0.02, y: q.y + ny * 0.02 }, nx, ny); return (t.length ? Math.min(...t) : 0) + 0.02; }
      let en = 0; for (const h of G) { if (h === g) continue; const c = h.ux * g.ux + h.uy * g.uy; if (Math.abs(c) < 0.9986) continue; const d = (h.o - (-q.x * h.uy + q.y * h.ux)) * (c < 0 ? -1 : 1) * y; if (d < 0.02 || d > KL || (en && d >= en)) continue; const t = q.x * h.ux + q.y * h.uy; if (h.L.some(e => t >= e[0] - 0.02 && t <= e[1] + 0.02)) en = d; } return en; };
    // gövde oda sınırına yaslanıyorsa yüz, çevrede sayılan kenarın öne alınmış hâlidir; ikinci kez sayılmaz
    const yaslan = (g, q, y, d) => { const t = kes(P, q, -g.uy * y, g.ux * y); return t.length && Math.min(...t) <= d + 0.04; };
    let boy = 0; const cizgi = [], AD = 0.05;
    for (const g of G) for (const e of g.L) { const n = Math.max(1, Math.round((e[1] - e[0]) / AD)), st = (e[1] - e[0]) / n; let bas = null, son = 0; const kapat = () => { if (bas !== null && son - bas > 0.03) { boy += son - bas; cizgi.push({ a: { x: g.ux * bas - g.uy * g.o, y: g.uy * bas + g.ux * g.o }, b: { x: g.ux * son - g.uy * g.o, y: g.uy * son + g.ux * g.o } }); } bas = null; };
      for (let i = 0; i < n; i++) { const t = e[0] + (i + 0.5) * st, q = { x: g.ux * t - g.uy * g.o, y: g.uy * t + g.ux * g.o };
        const ic = q.x > bb.x0 && q.x < bb.x1 && q.y > bb.y0 && q.y < bb.y1 && Y.inPoly(q, P) && Y.distToBoundary(q, P) > 0.045 && !ada.some(a => q.x > a.b.x0 - 0.05 && q.x < a.b.x1 + 0.05 && q.y > a.b.y0 - 0.05 && q.y < a.b.y1 + 0.05 && (Y.inPoly(q, a.p) || Y.distToBoundary(q, a.p) < 0.045));
        let say = false; if (ic) { const u = yan(g, q, 1), v = yan(g, q, -1); say = !u !== !v && !(u ? yaslan(g, q, 1, u) : yaslan(g, q, -1, v)); }
        if (say) { if (bas === null) bas = t - st / 2; son = t + st / 2; } else kapat(); } kapat(); }
    return boy > 0.2 ? { boy, cizgi } : null;
  }

  return { icYuzey, dolguDisiDograma, dogramaBosluklari, agizDuzelt, girinti, alanNedeni, gezDis, izCevre, cizgiyeOturt, enBuyukParca, sivaArtigi, sivadanDuvara, merdivenler, kova, kesimCizgisi, acikOtopark, derzKapat, disKontrol, duvarUstuPencere, sivaHalkalari, duvarIcinde, yaziliBirlestir, seritBirlestir, darYerler, ODA_EN, dolasimBirlestir, kapiGirintisi, duvarCerceve, planKatlari, cumleMi, SIRALAR, paftaDuzeni, katAdediCoz, katAdedi, bodrumAdi, antetsizler, antetsizler, ortakAcik, halkaEkle, surguKapilar, gorunusAciklik, gorunustenYukseklik, kur, baslikTuru, katlar, kotKati, kotSutunlari, katYuksekligi, gorunusler, KATLI, izgara, serbestUclar, isin, duvarKalinligi, kucukBosluk, carpilar, acikliklar, aciklikKaniti, enIc, adTuru, boslukTuru, TUR_AD, icerik, turBul, daireTahmini, merdivenAyir, dondurulmusKutu };
});
