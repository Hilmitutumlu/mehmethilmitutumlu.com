/* Metraj aracı – kiriş altındaki duvarlar: kalıp planındaki kirişlerin eksenleri bulunur, mimari plandaki duvarların üstüne konur.
 * Kiriş altına örülen duvar döşemeye kadar çıkmaz; yüksekliği kat yüksekliği − kiriş yüksekliğidir. Ölçüler metre. */
(function (root) {
  'use strict';
  const uz = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
  /** Aralık listesini birleştirir: arası bosluk'tan kısa olanlar tek aralık olur. */
  const birlestir = (L, bosluk) => { const S = L.slice().sort((p, q) => p[0] - q[0]), o = []; for (const [a, b] of S) { const s = o[o.length - 1]; if (s && a <= s[1] + bosluk) s[1] = Math.max(s[1], b); else o.push([a, b]); } return o; };
  const kesisim = (A, B) => { const o = []; for (const [a, b] of A) for (const [c, d] of B) { const x = Math.max(a, c), y = Math.min(b, d); if (y > x) o.push([x, y]); } return o.sort((p, q) => p[0] - q[0]); };

  /**
   * Kiriş yazılarından ve kenar çizgilerinden kiriş eksenleri.
   * yazilar: [{ name, b, h, p, rot }] · cizgi: [{ a, b }] · yedek: ilk listede eşi bulunmayan yazı için denenecek öbür çizgiler
   * Dönen: { serit: [{ a, b (eksen uçları), en, h, ad }], n (yazı), bulunan }
   */
  function seritler(yazilar, cizgi, yedek) {
    const Y = yazilar.filter(y => y.b > 0.1 && y.h > 0.1 && y.p), serit = []; let bulunan = 0; if (!Y.length) return { serit, n: 0, bulunan };
    const G = 4, izgara = L => { const g = new Map(); for (const s of L) { const u = uz(s.a, s.b); if (u < 0.1) continue; const n = Math.max(1, Math.ceil(u / G)), gor = new Set(); for (let i = 0; i <= n; i++) { const k = Math.floor((s.a.x + (s.b.x - s.a.x) * i / n) / G) + ',' + Math.floor((s.a.y + (s.b.y - s.a.y) * i / n) / G); if (gor.has(k)) continue; gor.add(k); (g.get(k) || g.set(k, []).get(k)).push(s); } } return g; };
    const g1 = izgara(cizgi), g2 = yedek && yedek.length ? izgara(yedek) : null;
    // her yazı için aynı doğrultudaki çizgiler; aralarındaki uzaklık kiriş genişliği olan en yakın çift
    const ara = (y, g) => { const t = (y.rot || 0) * Math.PI / 180, u = { x: Math.cos(t), y: Math.sin(t) }, H = new Map(), gor = new Set(), I = Math.floor(y.p.x / G), J = Math.floor(y.p.y / G), R = 3;
      for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) for (const s of g.get((I + i) + ',' + (J + j)) || []) { if (gor.has(s)) continue; gor.add(s); const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y, l = Math.hypot(dx, dy); if (Math.abs((dx * u.x + dy * u.y) / l) < 0.9995) continue;
        const o = -((s.a.x + s.b.x) / 2 - y.p.x) * u.y + ((s.a.y + s.b.y) / 2 - y.p.y) * u.x; if (Math.abs(o) > y.b + 1.2) continue; const t0 = (s.a.x - y.p.x) * u.x + (s.a.y - y.p.y) * u.y, t1 = (s.b.x - y.p.x) * u.x + (s.b.y - y.p.y) * u.y, k = Math.round(o * 200); let e = null; for (const q of [k, k - 1, k + 1]) if (H.has(q)) { e = H.get(q); break; } if (!e) H.set(k, e = { o, l: [] }); e.l.push([Math.min(t0, t1), Math.max(t0, t1)]); }
      const Z = [...H.values()].map(e => ({ o: e.o, l: birlestir(e.l, 0.02) })).sort((p, q) => p.o - q.o); let en = null;
      for (let i = 0; i < Z.length; i++) for (let j = i + 1; j < Z.length; j++) { const w = Z[j].o - Z[i].o; if (w < y.b - 0.015) continue; if (w > y.b + 0.015) break; const K = kesisim(Z[i].l, Z[j].l).filter(q => q[1] - q[0] > 0.2); if (!K.length) continue; const m = (Z[i].o + Z[j].o) / 2, yan = Math.max(0, Math.abs(m) - y.b / 2), boyu = Math.min(...K.map(q => Math.max(0, q[0], -q[1]))); if (yan > 0.8 || boyu > 1.5) continue; const d = yan + 0.3 * boyu; if (!en || d < en.d) en = { d, m, K, A: Z[i].l, B: Z[j].l }; }
      return en && Object.assign(en, { u }); };
    const E = []; for (const y of Y) { const e = ara(y, g1) || (g2 && ara(y, g2)); if (!e) continue; bulunan++; E.push({ y, e, ox: y.p.x - e.m * e.u.y, oy: y.p.y + e.m * e.u.x }); }
    // aynı eksendeki kirişler: her parça, üstündeki ya da en yakınındaki yazının ölçüsünü alır
    const T = []; for (const q of E) { const u = q.e.u.x < -1e-6 || (Math.abs(q.e.u.x) < 1e-6 && q.e.u.y < 0) ? { x: -q.e.u.x, y: -q.e.u.y } : q.e.u, ters = u !== q.e.u, off = -q.ox * u.y + q.oy * u.x, s0 = q.ox * u.x + q.oy * u.y; let t = T.find(t => Math.abs(t.u.x * u.y - t.u.y * u.x) < 0.01 && Math.abs(t.off - (-q.ox * t.u.y + q.oy * t.u.x)) < 0.04 && Math.abs(t.en - q.y.b) < 0.016); if (!t) T.push(t = { u, off, en: q.y.b, l: [], y: [] }); t.y.push({ s: s0, h: q.y.h, ad: q.y.name }); for (const [a, b] of q.e.K) t.l.push(ters ? [s0 - b, s0 - a] : [s0 + a, s0 + b]); }
    for (const t of T) { t.y.sort((a, b) => a.s - b.s); const L = birlestir(t.l, 0.02); for (const [a, b] of L) { const ic = t.y.filter(q => q.s > a - 0.3 && q.s < b + 0.3); const par = []; if (ic.length > 1) { let s = a; for (let i = 0; i < ic.length; i++) { const e = i + 1 < ic.length ? (ic[i].s + ic[i + 1].s) / 2 : b; if (e > s) par.push([s, e, ic[i]]); s = Math.max(s, e); } } else { const y = ic[0] || t.y.reduce((p, q) => { const d = z => Math.max(0, a - z.s, z.s - b); return d(q) < d(p) ? q : p; }); const d = Math.max(0, a - y.s, y.s - b); if (d < 1.5) par.push([a, b, y]); }
      for (const [s, e, y] of par) { const nk = v => ({ x: v * t.u.x - t.off * t.u.y, y: v * t.u.y + t.off * t.u.x }), o = serit.find(z => z._t === t && z.h === y.h && Math.abs(z._e - s) < 0.02); if (o) { o._e = e; o.b = nk(e); } else serit.push({ a: nk(s), b: nk(e), en: t.en, h: y.h, ad: y.ad, _t: t, _s: s, _e: e }); } } }
    // kirişe dik kirişin girdiği yerde kenar çizgisi kesilir: aynı eksende ve aynı yükseklikte 60 cm'den kısa ara doldurulur
    serit.sort((p, q) => T.indexOf(p._t) - T.indexOf(q._t) || p._s - q._s); for (let i = serit.length - 1; i > 0; i--) { const p = serit[i - 1], q = serit[i]; if (p._t === q._t && p.h === q.h && q._s - p._e < 0.6) { p._e = Math.max(p._e, q._e); p.b = q._e >= p._e - 1e-9 ? q.b : p.b; serit.splice(i, 1); } }
    serit.forEach(s => { delete s._t; delete s._s; delete s._e; }); return { serit, n: Y.length, bulunan };
  }

  /** Duvar parçasının (eksen a→b, kalınlık t) kiriş altında kalan aralıkları: [{ s, e, h, ad }], s ve e parçanın başından. */
  function ustunde(a, b, t, serit) {
    const L = uz(a, b); if (L < 0.05) return []; const u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L }, P = [];
    for (const k of serit) { const l = uz(k.a, k.b); if (l < 0.05) continue; const v = { x: (k.b.x - k.a.x) / l, y: (k.b.y - k.a.y) / l }; if (Math.abs(u.x * v.y - u.y * v.x) > 0.035) continue;
      const m = { x: (k.a.x + k.b.x) / 2, y: (k.a.y + k.b.y) / 2 }, o = Math.abs(-(m.x - a.x) * u.y + (m.y - a.y) * u.x); if (o > (t + k.en) / 2) continue; const ort = Math.min((t + k.en) / 2 - o, Math.min(t, k.en)); if (ort < 0.5 * Math.min(t, k.en)) continue;
      const s0 = (k.a.x - a.x) * u.x + (k.a.y - a.y) * u.y, s1 = (k.b.x - a.x) * u.x + (k.b.y - a.y) * u.y, s = Math.max(0, Math.min(s0, s1)), e = Math.min(L, Math.max(s0, s1)); if (e - s > 0.05) P.push({ s, e, h: k.h, ad: k.ad, ort }); }
    // aynı yerde iki kiriş: duvarı daha çok örten, eşitse yüksek olan
    P.sort((p, q) => q.ort - p.ort || q.h - p.h); const son = []; for (const p of P) { let R = [[p.s, p.e]]; for (const q of son) R = R.flatMap(([x, y]) => q.e <= x || q.s >= y ? [[x, y]] : [[x, q.s], [q.e, y]].filter(z => z[1] - z[0] > 0.05)); for (const [x, y] of R) son.push({ s: x, e: y, h: p.h, ad: p.ad }); }
    return son.sort((p, q) => p.s - q.s);
  }

  /** Modeldeki duvar parçalarına ve açıklıklara üstlerindeki kirişi yazar. kat: Map(plan → şeritler) */
  function uygula(model, kat, kaynak) {
    let boy = 0, top = 0; (model.walls || []).forEach(w => { delete w.kiris; const S = kat.get(w.plan); if (!S || !S.length) return; const U = ustunde(w.a, w.b, w.t, S), L = uz(w.a, w.b) || 1, c = w.part ? w.len / L : 1; top += w.len; if (!U.length) return; const M = new Map(); for (const q of U) { const o = M.get(q.h) || { h: q.h, len: 0, ad: new Set() }; o.len += (q.e - q.s) * c; o.ad.add(q.ad); M.set(q.h, o); } w.kiris = [...M.values()].map(o => ({ h: o.h, len: Math.min(w.len, o.len), ad: [...o.ad] })); boy += w.kiris.reduce((t, o) => t + o.len, 0); });
    for (const o of (model.doors || []).concat(model.windows || [])) { delete o.kirisH; const w = o.wall >= 0 && model.walls[o.wall] || o.uzakDuvar >= 0 && model.walls[o.uzakDuvar]; if (!w || !o.mid) continue; const S = kat.get(w.plan); if (!S || !S.length) continue; const L = uz(w.a, w.b) || 1, u = { x: (w.b.x - w.a.x) / L, y: (w.b.y - w.a.y) / L }, s = (o.mid.x - w.a.x) * u.x + (o.mid.y - w.a.y) * u.y, m = { x: w.a.x + u.x * s, y: w.a.y + u.y * s }, g = o.w / 2; const U = ustunde({ x: m.x - u.x * g, y: m.y - u.y * g }, { x: m.x + u.x * g, y: m.y + u.y * g }, w.t, S), en = U.sort((p, q) => (q.e - q.s) - (p.e - p.s))[0]; if (en && U.reduce((t, q) => t + q.e - q.s, 0) > o.w * 0.5) o.kirisH = en.h; }
    model.kirisler = { kaynak, ham: kat, kat: [...kat].filter(q => q[1].length).map(([id, serit]) => ({ id, n: serit.length })), boy, top }; return model.kirisler;
  }

  /** Elle duvar eklenip silinince: aynı kirişler yeni duvar listesine yeniden konur. */
  function yenile(model) { const o = model.kirisler; if (!o || !o.ham) return; const r = uygula(model, o.ham, o.kaynak); for (const a of ['dosya', 'es', 'n', 'bulunan']) if (o[a] !== undefined) r[a] = o[a]; }

  const N0 = s => String(s || '').toLocaleUpperCase('tr').replace(/İ/g, 'I').replace(/Ğ/g, 'G').replace(/Ü/g, 'U').replace(/Ş/g, 'S').replace(/Ö/g, 'O').replace(/Ç/g, 'C');
  const KIRKAT = /KIRIS|BEAM|(^|[^A-Z])K[0-9]?$/, DISKAT = /OLCU|DIM|AKS|AXIS|GRID|DONATI|REBAR|YAZI|TEXT|PAFTA|KOT|TARAMA|HATCH|DETAY|DETAIL|ANTET/;
  // "K1 100/220" gibi kapı ve pencere ölçüsü kiriş yazısına benzer: kiriş ölçüsü olamayacak yazılar çoksa plan kalıp planı değildir
  /** Bir kalıp planının kiriş eksenleri: önce kiriş katmanı ve kiriş yazılarının katmanı, bulunamayanda öbür kenar çizgileri. */
  function plandan(p, prims) {
    if (p._kirisSerit) return p._kirisSerit; const HP = (p.els || []).filter(e => e.k === 'beam' && !e.foot && e.h > 0 && e.b > 0 && e.p), OL = HP.filter(e => e.h <= 1.5 && e.b <= 1.2), Y = OL.length >= 0.7 * HP.length ? OL : [], LY = new Set(Y.map(e => e.layer)), A = [], B = [], b = p.box, kat = new Map();
    const rol = l => { let r = kat.get(l); if (r === undefined) kat.set(l, r = KIRKAT.test(N0(l)) || LY.has(l) ? 1 : DISKAT.test(N0(l)) ? 0 : 2); return r; }, ic = q => q.x > b.x0 - 3 && q.x < b.x1 + 3 && q.y > b.y0 - 3 && q.y < b.y1 + 3;
    if (Y.length) for (const q of prims || []) { if (q.t !== 'seg' && q.t !== 'poly') continue; const r = rol(q.layer); if (!r) continue; const H = r === 1 ? A : B, P = q.pts || [q.a, q.b]; for (let i = 0; i + 1 < P.length; i++) if (ic(P[i]) || ic(P[i + 1])) H.push({ a: P[i], b: P[i + 1] }); if (q.closed && P.length > 2 && ic(P[0])) H.push({ a: P[P.length - 1], b: P[0] }); }
    const s = seritler(Y, A, B); Object.defineProperty(p, '_kirisSerit', { value: s, enumerable: false, configurable: true }); return s;
  }
  /** Statik projenin kirişlerini mimari katların tavanına koyar. Mimari dosyanın kendi içinde yalnız adı kalıp planı olan pafta kullanılır. eslik: danışmanın kat eşlemesi [{ mp, ust: { p, h: { dx, dy, n, oran } } }] */
  const statikten = (mim, sta, eslik, dosya) => dosyalardan(mim, [{ ad: dosya || '', model: sta, eslik }]);
  /** Kirişler birden çok statik dosyada olabilir (blok blok ya da kat kat ayrı dosya): her kat, kolonları en çok oturan plandan alır. L: [{ ad, model, eslik }] */
  function dosyalardan(mim, L) {
    const kat = new Map(), son = new Map(); for (const { ad, id, model: sta, eslik } of L) for (const { mp, ust } of eslik) { if (!ust || (sta === mim && !ust.p.title) || !(ust.h.n >= 6 && ust.h.oran >= 0.55 || ust.h.n >= 4 && ust.h.oran >= 0.9)) continue; const e = son.get(mp.id); if (e && e.n * e.oran >= ust.h.n * ust.h.oran - 1e-9) continue; const s = plandan(ust.p, sta.prims); if (!s.serit.length || s.bulunan < 0.5 * s.n) continue; const { dx, dy } = ust.h, g = q => ({ x: q.x - dx, y: q.y - dy });
      kat.set(mp.id, s.serit.map(k => ({ a: g(k.a), b: g(k.b), en: k.en, h: k.h, ad: k.ad }))); son.set(mp.id, { n: ust.h.n, oran: ust.h.oran, kat: mp.name, plan: String(ust.p.name || '').split('\n')[0], dosya: ad || '', id: id || ad || '', y: s.n, bulunan: s.bulunan }); }
    if (!kat.size) return null; const es = [...son.values()], r = uygula(mim, kat, 'statik'); r.dosya = [...new Set(es.map(e => e.dosya))].filter(Boolean).join(' ve '); r.es = es.map(e => ({ kat: e.kat, plan: e.plan, n: e.y, bulunan: e.bulunan, dosya: e.dosya, id: e.id })); r.n = es.reduce((t, e) => t + e.y, 0); r.bulunan = es.reduce((t, e) => t + e.bulunan, 0); return r;
  }

  const api = { seritler, ustunde, uygula, yenile, plandan, statikten, dosyalardan };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MetrajKiris = api;
})(typeof window !== 'undefined' ? window : typeof self !== 'undefined' ? self : globalThis);
