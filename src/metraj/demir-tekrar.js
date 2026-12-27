/* demir-tekrar.js : statik paftadaki donatı etiketlerinin kaç kez yapılacağını bulur.
 *  1) kat çarpanı : "1.-2.-3. KAT TAVANI" antetli paftadaki her etiket 3 kattadır
 *  2) tip çarpanı : "SZ16 (30/60) KOLON DETAYI" altında "SZ22,SZ24,…" yazıyorsa detay o kolonların hepsi içindir
 *  3) boyu yazmayan kolon ve perde etriyesi: adet detayda ("30Ø8/8"), boy kesit ölçüsünden
 * Uzunluklar çizim birimiyle gelir (birim: 1 birim kaç metre). Tarayıcıda window.MetrajDemirTekrar, Node'da module.exports. */
(function (root, factory) { const M = factory(); if (typeof module === 'object' && module.exports) module.exports = M; root.MetrajDemirTekrar = M; })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const nr = s => String(s || '').toLocaleUpperCase('tr').replace(/İ/g, 'I').replace(/Ş/g, 'S').replace(/Ğ/g, 'G').replace(/Ü/g, 'U').replace(/Ö/g, 'O').replace(/Ç/g, 'C').replace(/\s+/g, ' ').trim();
  const kgM = d => d * d * 0.00617;
  /** Başlıktaki kat sayısı: "1.-2.-3. KAT TAVANI" 3, "ZEMİN - 1. NORMAL KAT" 2, "2.-.3 KAT" 2, "3-6. KATLAR" 4, "4. KAT" 1; kat adı yoksa 0 */
  function katSay(baslik) {
    const n = nr(baslik).replace(/\([^)]*\)/g, ' ').replace(/[+±-] ?\d{1,2}[.,]\d{2}( KOTU)?/g, ' '); const k = n.search(/\bKAT(LAR|LARI|I)?\b/); if (k < 0) return /TEMEL|SU ?BASMAN/.test(n) ? 1 : 0;
    const b = n.slice(0, k).replace(/NORMAL|TIP/g, ' '), ad = (b.match(/ZEMIN|BODRUM|SU ?BASMAN|ASMA|CATI/g) || []).length, S = [...b.matchAll(/(\d{1,2})/g)].map(m => +m[1]).filter(v => v < 60);
    if (!S.length) return Math.max(1, ad); if (/BODRUM/.test(b) && S.length === 1) return 1;
    // yalnız iki sayı ve arada tek tire: aralık (3-6. kat); "1.-2." ve "1,2" tek tek sayılır
    const ar = b.match(/(?:^|[^\d.,-])(\d{1,2}) ?(?:-|–|ILE|ILA) ?(\d{1,2})\.? ?$/); if (ar && +ar[2] > +ar[1]) return +ar[2] - +ar[1] + 1 + ad;
    return new Set(S).size + ad;
  }
  /** Paftalar: boydan boya aynı yükseklikte duran düşey çerçeve çizgilerinin araları. prims: { t, pts, closed } ya da { a, b } */
  function paftalar(prims) {
    const V = []; for (const p of prims || []) { const P = p.pts || (p.a && p.b ? [p.a, p.b] : null); if (!P || p.t === 'text' || p.t === 'hatch') continue; const N = P.length, son = p.closed && N > 2 ? N : N - 1; if (N > 12) continue; for (let i = 0; i < son; i++) { const a = P[i], b = P[(i + 1) % N], h = Math.abs(a.y - b.y); if (h > 0 && Math.abs(a.x - b.x) < h * 1e-3) V.push({ x: (a.x + b.x) / 2, y0: Math.min(a.y, b.y), y1: Math.max(a.y, b.y), h }); } }
    if (!V.length) return []; V.sort((a, b) => b.h - a.h); const G = [];
    for (const v of V.slice(0, 4000)) { const g = G.find(q => Math.abs(q.y0 - v.y0) < q.h * 0.01 && Math.abs(q.y1 - v.y1) < q.h * 0.01); if (g) g.x.push(v.x); else if (G.length < 60) G.push({ y0: v.y0, y1: v.y1, h: v.h, x: [v.x] }); }
    const out = []; for (const g of G) { const X = [...new Set(g.x.map(v => Math.round(v / g.h * 400)))].sort((a, b) => a - b).map(v => v * g.h / 400); if (X.length < 3) continue; const L = []; for (let i = 0; i + 1 < X.length; i++) { const w = X[i + 1] - X[i], son = L[L.length - 1]; if (w > g.h * 0.3) L.push({ x0: X[i], x1: X[i + 1], y0: g.y0, y1: g.y1 }); else if (son && Math.abs(son.x1 - X[i]) < 1e-6 && !son.serit) { son.x1 = X[i + 1]; son.serit = 1; } } // dar şerit: antet, solundaki paftanındır
      if (L.length >= 2 && !out.some(q => q.y0 <= g.y0 + g.h * 0.02 && q.y1 >= g.y1 - g.h * 0.02 && q.x0 <= L[0].x0 + g.h && q.x1 >= L[0].x0)) out.push(...L); }
    return out;
  }
  const ANTET = /KAT|TEMEL|SU ?BASMAN/, ISI = /DONATI|KIRIS|KOLON|TAVAN|ACILIM|KALIP|DOSEME|PERDE|TEMEL|KAT\b/;
  /** Paftanın kat adı: sağ alttaki antet yazısı; orada yoksa paftadaki plan başlıklarının ortak kat sayısı */
  function paftaKat(P, T) {
    const h = P.y1 - P.y0, icinde = t => t.x >= P.x0 && t.x <= P.x1 && t.y >= P.y0 && t.y <= P.y1, temiz = t => t.s.length < 90 && !/[=!]|DETAYI|TEMELI|ADEDI|KOT(LARI|U)?\b.*DAN|YUKSEKLI|ANAHTAR/.test(nr(t.s)), ad = t => t.s.replace(/\s+/g, ' ').trim();
    const A = T.filter(t => icinde(t) && temiz(t) && P.x1 - t.x < h * 0.3 && t.y - P.y0 < h * 0.25 && ISI.test(nr(t.s))), enH = Math.max(0, ...A.map(t => t.h)), B = A.filter(t => t.h >= enH * 0.85), kat = B.filter(t => katSay(t.s) > 0).sort((a, b) => /KAT|BODRUM|BASMAN/.test(nr(b.s)) - /KAT|BODRUM|BASMAN/.test(nr(a.s)) || b.h - a.h)[0];
    const is = B.map(t => nr(t.s)).join(' '); if (kat) return { ad: ad(kat), n: katSay(kat.s), is }; if (B.length && /DONATI|KIRIS|KOLON|ACILIM|KALIP|DOSEME|PERDE/.test(is)) return { ad: ad(B[0]), n: 1, is };
    const ic = T.filter(t => icinde(t) && temiz(t) && ANTET.test(nr(t.s)) && ISI.test(nr(t.s)) && katSay(t.s) > 0), S = new Set(ic.map(t => katSay(t.s))); return S.size === 1 ? { ad: ad(ic[0]), n: [...S][0], is: ic.map(t => nr(t.s)).join(' ') } : null;
  }
  const DETAY = /^([A-Z]{1,4}\d+[A-Z]?) ?\((\d{2,3}) ?\/ ?(\d{2,3})\) ?(KOLON|PERDE) DETAYI/, LISTE = /^[A-Z]{1,4}\d+[A-Z]?( ?[,;-] ?[A-Z]{1,4}\d+[A-Z]?)*$/, AYIR = / ?[,;-] ?/;
  /** Kolon ve perde detay başlıkları, hemen altındaki eleman listesiyle */
  function detaylar(T) { const L = []; for (const t of T) {
      // ideCAD: başlık çizimin altında, eleman adları başlığın üstündeki satırlarda ("SE13-SF16-SE21" / "KOLON DETAYI"), kesit ölçüsü ayrı yazı (80/80)
      const u = nr(t.s).match(/^(KOLON|PERDE) DETAYI$/); if (u) { const h = t.h || 10, S = T.filter(q => q !== t && LISTE.test(nr(q.s)) && Math.abs(q.x - t.x) < h * 12 && q.y - t.y > 0 && q.y - t.y < h * 16).sort((a, b) => a.y - b.y), ad = []; let y = t.y; for (const q of S) { if (q.y - y > h * 2.6) break; y = q.y; for (const k of nr(q.s).split(AYIR)) if (!ad.includes(k)) ad.push(k); } const o = T.filter(q => /^\d{2,3} ?\/ ?\d{2,3}$/.test(q.s.trim()) && Math.abs(q.x - t.x) < h * 30 && q.y > t.y && q.y - t.y < h * 60).sort((a, b) => Math.abs(a.x - t.x) - Math.abs(b.x - t.x))[0], m = o && o.s.match(/(\d+) ?\/ ?(\d+)/); if (ad.length) L.push({ ad: ad[0], b: m ? +m[1] : 0, h: m ? +m[2] : 0, tur: u[1], x: t.x, y: t.y, yh: h, el: ad, ust: 1 }); continue; }
      const m = nr(t.s).match(DETAY); if (!m) continue; const h = t.h || 10, alt = T.filter(q => q !== t && LISTE.test(nr(q.s)) && t.y - q.y > h * 0.8 && t.y - q.y < h * 4.5 && Math.abs(q.x - t.x) < h * 9).sort((a, b) => Math.abs(a.x - t.x) - Math.abs(b.x - t.x)); const ust = alt[0], ad = [m[1]]; if (ust) for (const k of nr(ust.s).split(AYIR)) if (!ad.includes(k)) ad.push(k); L.push({ ad: m[1], b: +m[2], h: +m[3], tur: m[4], x: t.x, y: t.y, yh: h, el: ad }); } return L; }
  /** Perde açılımındaki kolonlar: "SS10 (40/20)". Aynı kolon iki perdenin açılımında da çizilir; bir kez sayılır (pay = 1 / kaç kez donatısıyla çizildiği) */
  function kolonAdlari(T, P) { const L = [], g = new Map(); for (const t of T) { const m = nr(t.s).match(/^([A-Z]{1,4}\d+[A-Z]?) ?\((\d{2,3}) ?\/ ?(\d{2,3})\)$/); if (!m) continue; const p = P.find(q => t.x >= q.x0 && t.x <= q.x1 && t.y >= q.y0 && t.y <= q.y1); if (!p || !p.perdeAcilim) continue; const o = { ad: m[1], b: +m[2], h: +m[3], x: t.x, y: t.y, yh: t.h, p, el: [m[1]] }; L.push(o); } return L; }
  /** Etiketin solundaki en yakın kolon; perdenin kendi donatısı aralıklı ya da "2x" ile yazılır, o sayılmaz */
  function kolonu(l, K, s) { if (s && /^\d+ ?X|^Ø|\/ ?\d/.test(s)) return null; let en = null; for (const k of K) { const dx = l.x - k.x, dy = k.y - l.y; if (dx < -k.yh || dx > k.yh * 22 || dy < -k.yh * 12 || dy > k.yh * 60) continue; if (!en || dx < en.dx - k.yh * 3 || (dx < en.dx + k.yh * 3 && dy < en.dy)) en = { k, dx, dy }; } return en && en.k; }
  /** Etiketin ait olduğu detay: başlığı etiketin üstünde, aynı sırada en yakın olan */
  function detayi(l, D) { let en = null; for (const d of D) { if (d.ust) { const dy = l.y - d.y, dx = l.x - d.x; if (dy < 0 || dy > d.yh * 60 || Math.abs(dx) > d.yh * 30 || (en && Math.abs(dx) > Math.abs(en.dx))) continue; en = { d, dy: 0, dx }; continue; } const dy = d.y - l.y, dx = l.x - (d.x + d.yh * 5); if (dy < 0 || dy > d.yh * 75 || Math.abs(dx) > d.yh * 45) continue; if (!en || dy < en.dy - d.yh * 6 || (Math.abs(dy - en.dy) <= d.yh * 6 && Math.abs(dx) < Math.abs(en.dx))) en = { d, dy, dx }; } return en && en.d; }
  /** Etriye boyu (m): dikdörtgen etriye, net örtü pas (cm), iki kanca 10'ar çap. Pas 3,5 ile STA4-CAD'in yazdığı boyun aynısı çıkar: 30/60 Ø8 → 1,68 m */
  const etrBoy = (b, h, d, pas) => (2 * (b - 2 * pas) + 2 * (h - 2 * pas) + 2 * d) / 100;
  /** İkinci (iç) etriye: kısa kenarı aynı, uzun kenarın orta donatılarını sarar. Boyu çizimde yazıyorsa o, yoksa uzun kenarın yarısı */
  function icBoy(kisa, uzun, c, pas, yazan) { const k = 2 * (kisa - 2 * pas) + 2 * c, L = uzun - 2 * pas; for (const y of yazan || []) { const a = (y - k) / 2; if (a > L * 0.25 && a < L * 0.8) return y / 100; } return (k + L) / 100; }
  /** texts: [{ s, x, y, h, l, r (derece) }], etiketler: core.donati().labels ({ n, d, L, x, y, layer, dup }), prims: çizgiler. ayar: { pas }
   *  Dönüş: { kalem, rows: [{ d, adet, boy, kg, once }], toplam, once, etriye, kaynak, satir, pafta, detay } */
  function hesapla(texts, etiketler, prims, ayar) {
    const A = Object.assign({ pas: 3.5 }, ayar || {}), T = (texts || []).map(t => ({ s: String(t.s || ''), x: t.x, y: t.y, h: t.h || 10, r: t.r || 0, l: t.l || '' }));
    // kolon açılımındaki yazılar dik durur; çiroz tablosu yatıktır ve her kolonu ayrı yazar, çoğaltılmaz
    const dik = new Set(T.filter(t => Math.abs(Math.sin(t.r * Math.PI / 180)) > 0.98).map(t => t.x + ',' + t.y)), sad = s => nr(s).replace(/[ØƑΦ⌀]/g, 'Ø');
    const P = (A.cerceve ? A.cerceve.map(p => Object.assign({}, p)) : paftalar(prims)).map(p => Object.assign(p, { kat: paftaKat(p, T) })), D = detaylar(T), ic = (t, p) => t.x >= p.x0 && t.x <= p.x1 && t.y >= p.y0 && t.y <= p.y1, pul = l => P.find(p => ic(l, p));
    for (const p of P) p.perdeAcilim = T.some(t => ic(t, p) && /^[A-Z]{1,4}\d+[A-Z]? PERDE DETAYI/.test(nr(t.s)));
    const K = kolonAdlari(T, P), E = (etiketler || []).filter(l => !l.dup), kalem = [];
    const katN = p => (p && p.kat ? Math.max(1, p.kat.n) : 1), ad = p => (p && p.kat && p.kat.ad) || '', paftaAd = ad, isi = p => { const is = p && p.kat ? p.kat.is : ''; return /KIRIS/.test(is) && !/KALIP/.test(is) ? 'kiriş' : /KOLON|ACILIM/.test(is) ? 'kolon ve perde' : /KALIP|DOSEME/.test(is) ? 'döşeme' : /TEMEL/.test(is) ? 'temel' : 'diğer'; };
    const aday = new Map(), sahip = (l, p) => { if (!p || !p.perdeAcilim) return null; if (!aday.has(l)) aday.set(l, kolonu(l, K.filter(k => k.p === p), sad(l.s))); return aday.get(l); };
    { const g = new Map(); for (const l of E) { const p = pul(l), k = sahip(l, p); if (k) { const a = P.indexOf(p) + '|' + k.ad; (g.get(a) || g.set(a, new Set()).get(a)).add(k); } } for (const q of g.values()) for (const k of q) k.pay = 1 / q.size; } // yalnız donatısı yazılı çizimler sayılır, plandaki ad değil
    for (const l of E) {
      const p = pul(l), d = dik.has(l.x + ',' + l.y) && !/^\d+ ?X|\/ ?\d/.test(sad(l.s)) ? detayi(l, D) : null, ayni = d && pul(d) === p, kol = ayni ? null : sahip(l, p), tip = ayni ? d.el.length : kol ? kol.pay : 1, kat = katN(p); // aralıklı yazı perdenindir
      kalem.push({ d: l.d, n: l.n, L: l.L, katman: l.layer, kat, tip, el: ayni ? d.el.join(', ') : kol ? kol.ad : '', pafta: ad(p), grup: ayni ? 'kolon ve perde' : isi(p), yazi: l.s, x: l.x, y: l.y }); }
    // temelden çıkan filiz hem temel paftasında hem en alt kolon detayında yazılır: aynı yazı temelde kaç kez varsa kolon paftasında o kadarı bir daha sayılmaz
    let filiz = 0; { const an = k => sad(k.yazi) + '|' + k.d, F = k => k.L <= 3.6 && !/ETR|\/ ?\d/.test(sad(k.yazi)), tem = new Map(); const tMi = k => k.grup === 'temel' || /TEMEL/.test(nr(k.pafta)); for (const k of kalem) if (tMi(k) && F(k)) tem.set(an(k), (tem.get(an(k)) || 0) + 1);
      if (tem.size) for (const k of kalem) { if (!/^kolon/.test(k.grup) || tMi(k) || !F(k)) continue; const c = tem.get(an(k)) || 0; if (!c) continue; const dus = Math.min(c, k.tip); tem.set(an(k), c - dus); filiz += k.n * k.L * kgM(k.d) * dus; k.filiz = dus; k.tip -= dus; } }
    // kolon aplikasyon planında kesitin yanında "Etr. 2Ø8/9" yazıyorsa her sırada iki etriye vardır: dış ve iç
    const cift = new Map(); { const Y = T.filter(t => /^ETR\.? ?\d?Ø\d/.test(sad(t.s))); for (const t of T) { const m = nr(t.s).match(/^([A-Z]{1,4}\d+[A-Z]?) ?\((\d{2,3}) ?\/ ?(\d{2,3})\)$/); if (!m) continue; let en = null; for (const y of Y) { const dx = y.x - t.x, dy = y.y - t.y; if (dx > 0 && dx < t.h * 40 && dy > t.h * 2 && dy < t.h * 7 && (!en || dx < en.dx)) en = { dx, n: +((sad(y.s).match(/ETR\.? ?(\d)Ø/) || [])[1] || 1) }; } if (en) { const q = cift.get(m[1]) || cift.set(m[1], [0, 0]).get(m[1]); q[en.n > 1 ? 1 : 0]++; } } }
    const ciftmi = ad => { const q = cift.get(ad); return !!q && q[1] > 0 && q[1] >= q[0]; }, YL = T.map(t => ({ t, m: sad(t.s).match(/^Ø ?(\d{1,2}) ETR\.? ?L ?= ?(\d{2,3})$/) })).filter(q => q.m);
    // boyu yazmayan kolon ve perde etriyeleri: adet açılımdan, boy kesitten
    for (const t of T) {
      const m = sad(t.s).match(/^(?:(\d{1,2}) ?X ?)?(\d{1,3}) ?Ø ?(\d{1,2}) ?\/ ?(\d{1,2})( ?(UC|GOVDE) ETR\.?)?$/); if (!m) continue; const p = pul(t); let d = detayi(t, D); if (d && pul(d) !== p) d = null;
      const kol = p && p.perdeAcilim && !m[6] ? kolonu(t, K.filter(k => k.p === p && k.pay)) : null; if (kol && (!d || (Math.abs(t.x - kol.x) < kol.yh * 14 && !(d.y - t.y < kol.y - t.y)))) d = kol; if (!d || !(d.b > 0 && d.h > 0) || (m[1] && !d.ust && d === kol)) continue;
      const c = +m[3], kisa = Math.min(d.b, d.h), uzun = Math.max(d.b, d.h), boy = m[6] === 'UC' ? 2 * etrBoy(kisa, Math.max(kisa, 0.1 * uzun), c, A.pas) : m[6] === 'GOVDE' ? 2 * ((uzun - 2 * A.pas) / 100 + 0.3) : etrBoy(d.b, d.h, c, A.pas);
      const ikili = m[6] ? 0 : d.el.filter(ciftmi).length / d.el.length, ek = ikili ? ikili * icBoy(kisa, uzun, c, A.pas, YL.filter(q => +q.m[1] === c && Math.abs(q.t.x - t.x) < t.h * 90 && Math.abs(q.t.y - t.y) < t.h * 90).sort((a, b) => Math.hypot(a.t.x - t.x, a.t.y - t.y) - Math.hypot(b.t.x - t.x, b.t.y - t.y)).map(q => +q.m[2])) : 0;
      kalem.push({ d: c, n: (m[1] ? +m[1] : 1) * +m[2], L: boy + ek, katman: t.l, kat: katN(p), tip: d.el.length * (d.pay || 1), el: d.el.join(', '), pafta: ad(p), grup: 'kolon ve perde etriyesi', yazi: t.s.trim(), x: t.x, y: t.y, etriye: 1 }); }
    // ideCAD perdesi: "PÇE1 Etr. : 24Φ10/15" ve "Başlık Etriye : 2x 18Φ10/20"; adı yazmıyorsa solundaki "PERDE DETAYI" başlığının perdeleri, kesit "PF1 40/300" yazısından
    { const kes = new Map(); for (const t of T) { const m = nr(t.s).match(/^([A-Z]{1,4}\d+[A-Z]?) (\d{2,3}) ?\/ ?(\d{2,4})$/); if (m) kes.set(m[1], [+m[2], +m[3]]); }
      const PD = D.filter(d => d.ust && d.tur === 'PERDE'), kac = new Map(); if (kes.size) for (const t of T) { const m = sad(t.s).match(/^(?:([A-Z]{1,4}\d+[A-Z]?) )?(ETR\.?|BASLIK ETRIYE) ?: ?(?:(\d{1,2}) ?X ?)?(\d{1,3}) ?Ø ?(\d{1,2}) ?\/ ?\d{1,2}$/); if (!m) continue; let el = m[1] ? [m[1]] : null;
        if (!el) { let en = null; for (const d of PD) { const dy = t.y - d.y, dx = t.x - d.x; if (dy < 0 || dy > d.yh * 90 || dx < -d.yh * 6 || dx > d.yh * 90) continue; if (!en || dy < en.dy - d.yh * 6 || (Math.abs(dy - en.dy) <= d.yh * 6 && dx < en.dx)) en = { d, dx, dy }; } el = en && en.d.el; }
        const c = +m[5], p = pul(t); for (const ad of el || []) { const k = kes.get(ad); if (!k) continue; const an = ad + '|' + m[2][0]; if (kac.has(an)) continue; kac.set(an, 1); const kisa = Math.min(...k), uzun = Math.max(...k), uc = m[2][0] === 'B'; // uç bölge boyu: TBDY 7.6.2.2, en az 0,2 perde boyu ve 2 kalınlık
          kalem.push({ d: c, n: (m[3] ? +m[3] : 1) * +m[4], L: uc ? etrBoy(kisa, Math.max(2 * kisa, 0.2 * uzun), c, A.pas) : etrBoy(kisa, uzun, c, A.pas), katman: t.l, kat: katN(p), tip: 1, el: ad, pafta: paftaAd(p), grup: 'kolon ve perde etriyesi', yazi: t.s.trim(), x: t.x, y: t.y, etriye: 1 }); } } }
    return Object.assign({ kalem, pafta: P.filter(p => p.kat).map(p => ({ ad: p.kat.ad, kat: p.kat.n, x0: p.x0, y0: p.y0, x1: p.x1, y1: p.y1 })), detay: D.length, filiz }, topla(kalem));
  }
  /** Kalemleri çap, katman ve pafta toplamına çevirir. off: { katman: 1 } hesaptan çıkarılan katmanlar; katEl: { pafta adı: kat sayısı } kullanıcının düzelttiği çarpan */
  function topla(kalem, off, katEl) {
    const C = new Map(), S = new Map(), G = new Map(); let once = 0, etriye = 0;
    for (const k of kalem || []) { if (off && off[k.katman]) continue; const kat = katEl && katEl[k.pafta] >= 0 ? katEl[k.pafta] : k.kat, c = kat * k.tip, kg = k.n * k.L * kgM(k.d), r = C.get(k.d) || C.set(k.d, { d: k.d, adet: 0, boy: 0, kg: 0, once: 0 }).get(k.d); r.adet += k.n * c; r.boy += k.n * k.L * c; r.kg += kg * c; if (k.etriye) etriye += kg * c; else { r.once += kg; once += kg; }
      const s = S.get(k.katman) || S.set(k.katman, { layer: k.katman, etiket: 0, kg: 0, byD: {} }).get(k.katman); s.etiket++; s.kg += kg * c; s.byD[k.d] = (s.byD[k.d] || 0) + kg * c; const a = k.pafta + '|' + k.grup, g = G.get(a) || G.set(a, { pafta: k.pafta, grup: k.grup, kat, katOto: k.kat, once: 0, kg: 0, byD: {} }).get(a); if (!k.etriye) g.once += kg; g.kg += kg * c; g.byD[k.d] = (g.byD[k.d] || 0) + kg * c; }
    const rows = [...C.values()].sort((a, b) => a.d - b.d); for (const r of rows) r.adet = Math.round(r.adet); return { rows, toplam: rows.reduce((t, r) => t + r.kg, 0), once, etriye, kaynak: [...S.values()].sort((a, b) => b.kg - a.kg), satir: [...G.values()].sort((a, b) => b.kg - a.kg) };
  }
  return { katSay, paftalar, paftaKat, detaylar, hesapla, topla, etrBoy };
});
