/* duzelt.js: 3 boyutlu gezintide elle yapılan düzeltmeler (window.MetrajDuzelt, Node'da module.exports).
 * Model hiç bozulmaz: uygula() her hesaptan önce değişikliği işler, geriAl() modeli çizimden okunduğu hâle döndürür.
 * D = {
 *   yuzey:    [{ oda, kalem, a, b } | { oda, kalem, tum: true }]   bir duvar yüzündeki (ya da odanın tavan, döşemesindeki) kalemi tersine çevirir: varsa çıkar, yoksa ekler (hesabı core.js yapar)
 *   acik:     [{ id, kapi, w, h, sill, mid, ux, uy, t, odalar, plan, ic }]   eklenen kapı ve pencere
 *   acikSil:  [{ kapi, x, y, plan }]                               fazladan okunmuş kapı ve pencere
 *   duvarSil: [{ a, b, t, plan, kapak }]                           fazladan okunmuş duvar (orta çizgisi); kapak: aracın kendi kapattığı açıklık (niş önü, ayrım yeri, cam)
 * }  Koordinatlar metre, çizimin kendi yerinde. */
(function (root) {
  'use strict';
  const uz = (p, q) => Math.hypot(q.x - p.x, q.y - p.y), bos = () => ({ yuzey: [], acik: [], acikSil: [], duvarSil: [] });
  const icinde = (p, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; };
  /** Kayıttan gelen nesneyi eksiksiz biçime getirir; tanınmayan satırı atar. */
  function duzgun(D) {
    const o = bos(), N = Number.isFinite, nk = p => p && N(p.x) && N(p.y); if (!D || typeof D !== 'object') return o; const L = k => (Array.isArray(D[k]) ? D[k] : []);
    o.yuzey = L('yuzey').filter(y => y && typeof y.oda === 'string' && typeof y.kalem === 'string' && (y.tum || (nk(y.a) && nk(y.b)))); o.acik = L('acik').filter(y => y && nk(y.mid) && y.w > 0.2 && y.w < 12 && y.h > 0.2 && y.h < 12 && N(y.ux) && N(y.uy) && y.t > 0 && Array.isArray(y.odalar)); o.acikSil = L('acikSil').filter(y => y && N(y.x) && N(y.y)); o.duvarSil = L('duvarSil').filter(y => y && nk(y.a) && nk(y.b) && y.t > 0 && uz(y.a, y.b) > 0.05); return o;
  }
  const KAPAK = /^(nis|kesim|cam)$/, alan = P => P.reduce((t, p, i) => { const q = P[(i + 1) % P.length]; return t + (p.x * q.y - q.x * p.y) / 2; }, 0);
  const varMi = D => !!D && ['yuzey', 'acik', 'acikSil', 'duvarSil'].some(k => (D[k] || []).length), say = D => ['yuzey', 'acik', 'acikSil', 'duvarSil'].reduce((t, k) => t + ((D && D[k]) || []).length, 0);
  /** Duvar yüzü aynı mı: iki uç da aynı yerdeyse (sırası önemsiz). */
  const ayniYuz = (y, a, b, tol) => { const e = tol || 0.03; return (uz(y.a, a) < e && uz(y.b, b) < e) || (uz(y.a, b) < e && uz(y.b, a) < e); };
  /** c çizgisi boyunca, ona paralel ve d kadar yakın a-b parçasının üst üste gelen aralığı [s0, s1] (c başından, metre) ya da null. */
  function ortak(c, a, b, d) {
    const L = uz(c.a, c.b), ux = (c.b.x - c.a.x) / L, uy = (c.b.y - c.a.y) / L, l = uz(a, b); if (l < 0.02 || Math.abs((b.x - a.x) * uy - (b.y - a.y) * ux) / l > 0.05) return null;
    if (Math.abs(((a.x + b.x) / 2 - c.a.x) * -uy + ((a.y + b.y) / 2 - c.a.y) * ux) > d) return null;
    const s = [a, b].map(p => (p.x - c.a.x) * ux + (p.y - c.a.y) * uy).sort((p, q) => p - q), s0 = Math.max(0, s[0]), s1 = Math.min(L, s[1]); return s1 - s0 > 0.03 ? [s0, s1] : null;
  }

  /** D'yi modele işler. o: { bagla: MetrajCore.openingOnWall, elle: [{ a, b, t, plan }] (iki yüzü de sıvanacak, elle eklenmiş duvar parçaları) }. Dönüş: { geriAl(), bulunamayan }. */
  function uygula(m, D, o) {
    o = o || {}; const eski = { walls: m.walls, doors: m.doors, windows: m.windows }, W = (m.walls || []).slice(), odaEski = new Map(), acikEski = []; let bulunamayan = 0; m.walls = W; m.doors = (m.doors || []).slice(); m.windows = (m.windows || []).slice();
    const planda = (r, p) => !p || r.plan === p, oda = new Map((m.rooms || []).map(r => [r.key, r])), acikPlan = q => { const r = (q.rooms || []).map(k => oda.get(k)).find(Boolean); return r ? r.plan : null; };
    const sakla = r => { if (!odaEski.has(r)) odaEski.set(r, { openLen: r.openLen, openSegs: r.openSegs, icYuz: r.icYuz, icSup: r.icSup, pts: r.pts, area: r.area, perim: r.perim, bbox: r.bbox }); }, bagSakla = q => acikEski.push([q, q.wall, q.wallCov]);
    /** Aracın kendi kapattığı açıklık kaldırılır. Arkasında derinliği bilinen niş varsa odanın alanına ve duvarına katılır, yoksa kenar açık geçiş olur. */
    const kapakAc = (r, c, d) => { let n = 0; for (const s of (r.openSegs || []).slice()) { if (!KAPAK.test(s.tur || '')) continue; const u = uz(s.a, s.b), k = ortak(c, s.a, s.b, d); if (!k || k[1] - k[0] < 0.6 * u) continue; n++; sakla(r); const L = r.openSegs = r.openSegs.slice(), j = L.indexOf(s);
        const P = r.pts, i = s.tur === 'nis' && s.derin > 0.05 ? P.findIndex((p, e) => { const q = P[(e + 1) % P.length], b = { a: p, b: q }, o = uz(p, q) > 0.05 && ortak(b, s.a, s.b, 0.012); return o && o[1] - o[0] > 0.97 * u; }) : -1; if (i < 0) { L[j] = Object.assign({}, s, { tur: 'gecis', elle: true }); continue; }
        const p = P[i], q = P[(i + 1) % P.length], l = uz(p, q), ux = (q.x - p.x) / l, uy = (q.y - p.y) / l, yon = alan(P) > 0 ? 1 : -1, nx = uy * yon * s.derin, ny = -ux * yon * s.derin, t = [s.a, s.b].map(e => (e.x - p.x) * ux + (e.y - p.y) * uy).sort((e, f) => e - f), N = e => ({ x: p.x + ux * e, y: p.y + uy * e }), a = N(Math.max(0, t[0])), b = N(Math.min(l, t[1])), Q = P.slice(); Q.splice(i + 1, 0, a, { x: a.x + nx, y: a.y + ny }, { x: b.x + nx, y: b.y + ny }, b);
        r.pts = Q.filter((e, f) => uz(e, Q[(f + 1) % Q.length]) > 1e-4); r.area += u * s.derin; r.perim += 2 * s.derin; r.openLen = Math.max(0, (r.openLen || 0) - u); L.splice(j, 1); r.bbox = r.pts.reduce((e, f) => ({ x0: Math.min(e.x0, f.x), y0: Math.min(e.y0, f.y), x1: Math.max(e.x1, f.x), y1: Math.max(e.y1, f.y) }), { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }); }
      return n; };
    // boşluk kalkınca duvar çizgisi orada kesikse duvarın o parçası da örülür
    const acikKaldir = (dizi, q, dolgu) => { const i = dizi.indexOf(q); if (i < 0) return; dizi.splice(i, 1); const w = q.wall >= 0 ? W[q.wall] : null; if (dolgu && w && !q.wallCov) { const L = uz(w.a, w.b) || 1, ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L, s = (q.mid.x - w.a.x) * ux + (q.mid.y - w.a.y) * uy, n = u => ({ x: w.a.x + ux * (s + u), y: w.a.y + uy * (s + u) }); W.push(Object.assign({}, w, { a: n(-q.w / 2), b: n(q.w / 2), len: q.w, kiris: undefined, dolgu: true })); } };
    for (const s of D.acikSil || []) { const dizi = s.kapi ? m.doors : m.windows; let e = null, eu = 0.15; for (const q of dizi) { if (!q.mid || (s.plan && acikPlan(q) !== s.plan)) continue; const u = Math.hypot(q.mid.x - s.x, q.mid.y - s.y); if (u < eu) { eu = u; e = q; } } if (e) acikKaldir(dizi, e, true); else bulunamayan++; }
    for (const c of D.duvarSil || []) {
      { let n = 0; for (const r of m.rooms || []) if (planda(r, c.plan) && r.pts) n += kapakAc(r, c, c.t / 2 + 0.07); if (c.kapak) { if (!n) bulunamayan++; continue; } if (n && !(m.walls || []).some(w => w && w.a && w.len > 0 && (!c.plan || w.plan === c.plan) && ortak(w, c.a, c.b, Math.max(0.06, (w.t + c.t) / 2 - Math.min(w.t, c.t) * 0.4)))) continue; }
      const L = uz(c.a, c.b), ux = (c.b.x - c.a.x) / L, uy = (c.b.y - c.a.y) / L, nk = s => ({ x: c.a.x + ux * s, y: c.a.y + uy * s }); let buldu = false;
      for (const dizi of [m.doors, m.windows]) for (const q of dizi.slice()) { if (!q.mid || (c.plan && acikPlan(q) !== c.plan)) continue; const s = (q.mid.x - c.a.x) * ux + (q.mid.y - c.a.y) * uy, n = Math.abs((q.mid.x - c.a.x) * -uy + (q.mid.y - c.a.y) * ux), w = q.wall >= 0 ? W[q.wall] : null, par = !w || Math.abs((w.b.x - w.a.x) * uy - (w.b.y - w.a.y) * ux) / (uz(w.a, w.b) || 1) < 0.1; if (s > -0.02 && s < L + 0.02 && n < c.t / 2 + Math.max(0.25, q.w * 0.55) && par) acikKaldir(dizi, q, false); }
      const n0 = W.length; for (let i = 0; i < n0; i++) { const w = W[i]; if (!w || !w.a || (c.plan && w.plan !== c.plan)) continue; const r = ortak(w, c.a, c.b, Math.max(0.06, (w.t + c.t) / 2 - Math.min(w.t, c.t) * 0.4)); if (!r) continue; buldu = true;
        const Lw = uz(w.a, w.b), vx = (w.b.x - w.a.x) / Lw, vy = (w.b.y - w.a.y) / Lw, p = s => ({ x: w.a.x + vx * s, y: w.a.y + vy * s }), par = [[0, r[0]], [r[1], Lw]].filter(q => q[1] - q[0] > 0.02).map(q => Object.assign({}, w, { a: p(q[0]), b: p(q[1]), len: (q[1] - q[0]) * (w.len / Lw || 1), kiris: w.kiris ? w.kiris.map(k => Object.assign({}, k, { len: k.len * (q[1] - q[0]) / Lw })) : undefined, _s: q }));
        W[i] = par[0] || Object.assign({}, w, { len: 0 }); const j = par[1] ? W.push(par[1]) - 1 : -1; if (j >= 0) for (const q of m.doors.concat(m.windows)) if (q.wall === i && q.mid && (q.mid.x - w.a.x) * vx + (q.mid.y - w.a.y) * vy > r[1]) { bagSakla(q); q.wall = j; } }
      for (const r of m.rooms || []) { if (!planda(r, c.plan) || !r.pts) continue; const S = []; for (let i = 0; i < r.pts.length; i++) { const k = ortak(c, r.pts[i], r.pts[(i + 1) % r.pts.length], c.t / 2 + 0.07); if (k) S.push(k); } if (!S.length) continue; buldu = true; sakla(r);
        for (const [s0, s1] of S) { let ek = s1 - s0; for (const q of r.openSegs || []) { const k = ortak(c, q.a, q.b, c.t / 2 + 0.09); if (k) ek -= Math.max(0, Math.min(k[1], s1) - Math.max(k[0], s0)); } r.openLen = (r.openLen || 0) + Math.max(0, ek);
          const kn = r.pts.map((p, i) => [p, r.pts[(i + 1) % r.pts.length]]).filter(q => { const k = ortak(c, q[0], q[1], c.t / 2 + 0.07); return k && Math.abs(k[0] - s0) < 1e-6 && Math.abs(k[1] - s1) < 1e-6; })[0], d = kn ? ((kn[0].x + kn[1].x) / 2 - c.a.x) * -uy + ((kn[0].y + kn[1].y) / 2 - c.a.y) * ux : 0, y = s => ({ x: nk(s).x - uy * d, y: nk(s).y + ux * d }); r.openSegs = (r.openSegs || []).concat({ a: y(s0), b: y(s1), tur: 'gecis', elle: true }); } }
      (m.silDuvar || (m.silDuvar = [])).push(c);
      if (!buldu) bulunamayan++;
    }
    // elle eklenen duvarın iki yüzü bulunduğu odanın içindedir
    for (const e of o.elle || []) { const mid = { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 }, L = uz(e.a, e.b); if (L < 0.05) continue; const r = (m.rooms || []).filter(r => planda(r, e.plan) && r.pts && icinde(mid, r.pts)).sort((p, q) => p.area - q.area)[0]; if (!r) continue; sakla(r);
      const nx = -(e.b.y - e.a.y) / L * e.t / 2, ny = (e.b.x - e.a.x) / L * e.t / 2, ux = (e.b.x - e.a.x) / L, uy = (e.b.y - e.a.y) / L, K = (D.acik || []).filter(q => q.ic && ortak({ a: e.a, b: e.b }, { x: q.mid.x - ux * q.w / 2, y: q.mid.y - uy * q.w / 2 }, { x: q.mid.x + ux * q.w / 2, y: q.mid.y + uy * q.w / 2 }, e.t / 2 + 0.03)).map(q => { const s = (q.mid.x - e.a.x) * ux + (q.mid.y - e.a.y) * uy; return [s - q.w / 2, s + q.w / 2, q]; }).sort((p, q) => p[0] - q[0]);
      const par = []; let s = 0; for (const k of K) { if (k[0] - s > 0.02) par.push([s, k[0]]); s = Math.max(s, k[1]); } if (L - s > 0.02) par.push([s, L]); const boy = par.reduce((t, q) => t + q[1] - q[0], 0), y = (t, k) => ({ x: e.a.x + ux * t + nx * k, y: e.a.y + uy * t + ny * k }), iy = r.icYuz || { boy: 0, cizgi: [] };
      r.icYuz = Object.assign({}, iy, { boy: iy.boy + 2 * boy, cizgi: (iy.cizgi || []).concat(...par.map(([p, q]) => [{ a: y(p, 1), b: y(q, 1) }, { a: y(q, -1), b: y(p, -1) }])) }); r.icSup = (r.icSup || 0) + 2 * (boy + K.filter(k => !k[2].kapi).reduce((t, k) => t + k[1] - k[0], 0)); }
    for (const q of D.acik || []) {
      const R = q.odalar.filter(k => oda.has(k)); if (!R.length) { bulunamayan++; continue; } const h = q.t / 2, k = (s, n) => ({ x: q.mid.x + q.ux * s - q.uy * n, y: q.mid.y + q.uy * s + q.ux * n }), w = q.w / 2;
      const A = { w: q.w, h: q.h, mid: { x: q.mid.x, y: q.mid.y }, esik: [k(-w, -h), k(w, -h), k(w, h), k(-w, h)], layer: '', src: 'elle', elle: q.id || true, kalinlik: q.t, rooms: q.ic ? R.slice(0, 1) : R, code: '' }; if (q.ic) A.inner = true; if (!q.kapi) A.sill = q.sill >= 0 ? q.sill : 0.9;
      const pl = oda.get(R[0]).plan, b = o.bagla && o.bagla(A, W.filter(e => e && e.len > 0 && (e.plan || null) === (pl || null)), 0.5); if (b) { A.wall = W.indexOf(b.pc); A.wallCov = b.covered; } (q.kapi ? m.doors : m.windows).push(A);
    }
    return { bulunamayan, geriAl() { m.walls = eski.walls; m.doors = eski.doors; m.windows = eski.windows; for (const [r, e] of odaEski) for (const k of ['openLen', 'openSegs', 'icYuz', 'icSup', 'pts', 'area', 'perim', 'bbox']) if (e[k] === undefined) delete r[k]; else r[k] = e[k]; for (const [q, w, c] of acikEski.reverse()) { q.wall = w; q.wallCov = c; } delete m.silDuvar; } };
  }
  const api = { bos, duzgun, varMi, say, ayniYuz, ortak, uygula, icinde }; root.MetrajDuzelt = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
