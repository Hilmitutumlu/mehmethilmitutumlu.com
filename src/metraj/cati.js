/* Metraj Aracı – çatı okuma
 * Çatı planı oda planı değildir: üçgenler oda, baca kutuları şaft, saçak ile parapet arasındaki şerit balkon değildir.
 * Burada çatı planından saçak çizgisi bulunur, eğimden çatı yüzeyleri kurulur (her saçak kenarından eşit eğimle yükselen yüzeyler),
 * mahya, eğik mahya, dere, saçak, parapet, baca dibi ve eğimli alan çıkarılır. Çizilmiş mahya ve dere çizgileriyle karşılaştırılır.
 * Ölçüler metre. Tarayıcıda window.MetrajCati, Node'da module.exports.
 */
(function (root, f) { const m = f(root.MetrajMekan || (typeof require !== 'undefined' ? require('./mekan.js') : null)); if (typeof module !== 'undefined' && module.exports) module.exports = m; else root.MetrajCati = m; })(typeof self !== 'undefined' ? self : this, function (MEK) {
  'use strict';
  const norm = s => String(s || '').toLocaleUpperCase('tr').replace(/İ/g, 'I').replace(/Ş/g, 'S').replace(/Ğ/g, 'G').replace(/Ü/g, 'U').replace(/Ö/g, 'O').replace(/Ç/g, 'C').replace(/Â/g, 'A').replace(/\s+/g, ' ').trim();
  const uz = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const alan = P => { let t = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; t += p.x * q.y - q.x * p.y; } return t / 2; };
  const cevre = P => { let t = 0; for (let i = 0; i < P.length; i++) t += uz(P[i], P[(i + 1) % P.length]); return t; };
  const icinde = (p, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; };
  const parcaUz = (p, a, b) => { const vx = b.x - a.x, vy = b.y - a.y, l2 = vx * vx + vy * vy, t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / l2)) : 0; return Math.hypot(p.x - a.x - vx * t, p.y - a.y - vy * t); };

  // ------------------------------------------------------------------ yazılar
  const EGIM_RX = /EGIM|(^|\s)E ?= ?%/, YUZDE_RX = /%\s*(\d{1,3}(?:[.,]\d+)?)|(\d{1,3}(?:[.,]\d+)?)\s*%/, DERECE_RX = /(\d{1,2}(?:[.,]\d+)?)\s*(?:°|%%D|DERECE)/;
  const CATI_RX = /(^|\s)(MAHYA|DERE|OLUK|KIREMIT|CATI (ARASI|ORTUSU|KAPLAMA\w*)|KALKAN DUVAR\w*|YAGMUR (INIS|OLUG)\w*)(\s|$)|SACAK/;
  const say = s => +String(s).replace(',', '.');
  /** Tek yazıdan eğim: oran (0,33 gibi) ya da null. Çıplak yüzde yalnız tek başına ya da "eğim" sözüyle yazılmışsa sayılır. */
  function egimOku(t) {
    const s = norm(String(t).split('\n').slice(0, 2).join(' ')); if (s.length > 40) return null;
    let m = s.match(YUZDE_RX); if (m && (EGIM_RX.test(s) || /^\W*(\d+([.,]\d+)?)?\s*%?\s*(\d+([.,]\d+)?)?\W*$/.test(s))) { const v = say(m[1] || m[2]) / 100; return v > 0 && v <= 2.5 ? v : null; }
    m = s.match(DERECE_RX); if (m && EGIM_RX.test(s)) { const v = Math.tan(say(m[1]) * Math.PI / 180); return v > 0 && v <= 2.5 ? v : null; }
    m = s.match(/(^|\s)1\s*\/\s*(\d{1,3})(\s|$)/); if (m && EGIM_RX.test(s) && +m[2]) return 1 / +m[2];
    return null;
  }
  /** Çatı işareti taşıyan yazılar: eğim, saçak, mahya, dere, oluk. */
  function isaretler(texts) {
    const out = []; for (const t of texts) { const s = norm(String(t.text).split('\n')[0]); if (!s || s.length > 60) continue; const e = egimOku(t.text); if (e != null) out.push({ p: t.p, tur: 'oran', e }); else if (EGIM_RX.test(s)) out.push({ p: t.p, tur: 'egim' }); else if (CATI_RX.test(s) && !/KESIT|GORUNUS|DETAY/.test(s)) out.push({ p: t.p, tur: /SACAK/.test(s) ? 'sacak' : /MAHYA/.test(s) ? 'mahya' : /DERE|OLUK/.test(s) ? 'dere' : 'cati' }); }
    return out;
  }

  // ------------------------------------------------------------------ yüzeyler
  /** Yakın köşeleri ve doğru üstündeki noktaları atar, saat yönünün tersine çevirir. */
  function sade(P0, pay) {
    let P = P0.map(q => ({ x: q.x, y: q.y })); if (alan(P) < 0) P.reverse(); const T = pay || 0.03;
    for (let k = 0; k < 4; k++) { const n0 = P.length; P = P.filter((q, i) => uz(q, P[(i + 1) % P.length]) > T); P = P.filter((q, i) => { const a = P[(i + P.length - 1) % P.length], b = P[(i + 1) % P.length], L = uz(a, b); return L < 1e-9 ? false : Math.abs((q.x - a.x) * (b.y - a.y) - (q.y - a.y) * (b.x - a.x)) / L > T; }); if (P.length === n0) break; if (P.length < 3) return null; }
    return P.length >= 3 ? P : null;
  }
  /** Saçak çokgeninden çatı: her kenardan içeri eğimle yükselen yüzeyler. Girintili köşelerden çıkan dereler ilk çarptıkları çizgide durur; bir yüzey yalnız
   *  kendi kenarının önünde ve iki yanındaki dereler arasında geçerlidir, üst üste gelen yüzeylerin en alçağı çatıdır.
   *  egim: tek sayı ya da kenar başına dizi (0 ya da null: kalkan duvarı, eğimsiz kenar).
   *  Dönen: { P, yuz: [{ i, plan, alan, pts, egim }], cizgi: [{ a, b, tur: 'mahya'|'egik'|'dere', plan, boy }], hMax } */
  function kur(P0, egim, o) {
    o = o || {}; const P = sade(P0, o.pay); if (!P) return null; const n = P.length, E = [];
    for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], L = uz(a, b), ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, s = typeof egim === 'function' ? egim(a, b, i) : Array.isArray(egim) ? egim[i] : egim; E.push({ i, a, b, L, ux, uy, nx: -uy, ny: ux, s: s > 0 ? s : 0, z0: Infinity, z1: Infinity, k0: 0, k1: L, t0: 0, t1: 0 }); }
    if (!E.some(e => e.s)) return null;
    // girintili köşelerin izleri (dere başlangıcı)
    const M = []; for (let i = 0; i < n; i++) { const e = E[(i + n - 1) % n], f = E[i], c = e.ux * f.uy - e.uy * f.ux; if (c > -0.02 || !e.s || !f.s) continue; const p = 1 / e.s, q = 1 / f.s, det = e.nx * f.ny - e.ny * f.nx; if (Math.abs(det) < 1e-6) continue; M.push({ v: P[i], wx: (p * f.ny - q * e.ny) / det, wy: (e.nx * q - f.nx * p) / det, e, f, T: Infinity, i }); }
    for (const m of M) for (const k of E) { if (k === m.e || k === m.f) continue; const d = m.wx * k.nx + m.wy * k.ny; if (d > -1e-9) continue; const t = -((m.v.x - k.a.x) * k.nx + (m.v.y - k.a.y) * k.ny) / d; if (t <= 1e-6 || t >= m.T) continue; const x = m.v.x + m.wx * t, y = m.v.y + m.wy * t, s = (x - k.a.x) * k.ux + (y - k.a.y) * k.uy; if (s > -1e-6 && s < k.L + 1e-6) m.T = t; }
    const kes = []; for (let i = 0; i < M.length; i++) for (let j = i + 1; j < M.length; j++) { const a = M[i], b = M[j], det = a.wx * b.wy - a.wy * b.wx; if (Math.abs(det) < 1e-9) { // karşı karşıya gelen iki iz ortada çarpışır
        const dx = b.v.x - a.v.x, dy = b.v.y - a.v.y, wl = Math.hypot(a.wx, a.wy); if (Math.abs(dx * a.wy - dy * a.wx) / wl > 1e-3) continue; const ab = (dx * a.wx + dy * a.wy), va = wl, vb = Math.hypot(b.wx, b.wy); if (ab > 0 && a.wx * b.wx + a.wy * b.wy < 0) { const t = Math.hypot(dx, dy) / (va + vb); kes.push({ t, a, b, ta: t, tb: t, iki: true }); } continue; }
      const dx = b.v.x - a.v.x, dy = b.v.y - a.v.y, ta = (dx * b.wy - dy * b.wx) / det, tb = (dx * a.wy - dy * a.wx) / det; if (ta <= 1e-6 || tb <= 1e-6) continue; kes.push({ t: Math.max(ta, tb), a, b, ta, tb, iki: Math.abs(ta - tb) < 1e-4 * (1 + ta) }); }
    kes.sort((p, q) => p.t - q.t); for (const k of kes) { if (k.ta > k.a.T + 1e-6 || k.tb > k.b.T + 1e-6) continue; if (k.iki) { k.a.T = Math.min(k.a.T, k.ta); k.b.T = Math.min(k.b.T, k.tb); } else if (k.ta > k.tb) k.a.T = Math.min(k.a.T, k.ta); else k.b.T = Math.min(k.b.T, k.tb); }
    for (const m of M) { m.e.z1 = m.T; m.e.t1 = m.wx * m.e.ux + m.wy * m.e.uy; m.f.z0 = m.T; m.f.t0 = m.wx * m.f.ux + m.wy * m.f.uy; }
    // ızgara: her gözde geçerli yüzeylerin en alçağı
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const q of P) { if (q.x < x0) x0 = q.x; if (q.x > x1) x1 = q.x; if (q.y < y0) y0 = q.y; if (q.y > y1) y1 = q.y; }
    const c = Math.max(o.goz || 0.08, Math.sqrt((x1 - x0) * (y1 - y0) / 500000)), W = Math.ceil((x1 - x0) / c) + 2, H = Math.ceil((y1 - y0) / c) + 2; x0 -= c; y0 -= c; const lab = new Int16Array(W * H).fill(-1), es = 1e-6; let hMax = 0, bos = 0;
    // aynı düzlemdeki kenarlar tek yüzeydir
    const kok = E.map((e, i) => { for (let j = 0; j < i; j++) { const f = E[j]; if (e.s && e.s === f.s && Math.abs(e.nx - f.nx) < 2e-3 && Math.abs(e.ny - f.ny) < 2e-3 && Math.abs((f.a.x - e.a.x) * e.nx + (f.a.y - e.a.y) * e.ny) < 0.04) return j; } return i; }); for (let i = 0; i < n; i++) while (kok[kok[i]] !== kok[i]) kok[i] = kok[kok[i]];
    const S = E.filter(e => e.s); let nc = 0;
    for (let j = 0; j < H; j++) { const y = y0 + (j + 0.5) * c, X = []; for (let i = 0; i < n; i++) { const u = P[i], v = P[(i + 1) % n]; if ((u.y > y) !== (v.y > y)) X.push(u.x + (y - u.y) / (v.y - u.y) * (v.x - u.x)); } X.sort((p, q) => p - q);
      for (let t = 0; t + 1 < X.length; t += 2) for (let i = Math.max(0, Math.ceil((X[t] - x0) / c - 0.5)); i < W && x0 + (i + 0.5) * c < X[t + 1]; i++) { const x = x0 + (i + 0.5) * c; nc++; let en = Infinity, el = -1, yn = Infinity, yl = -1;
          for (const e of S) { const px = x - e.a.x, py = y - e.a.y, d = px * e.nx + py * e.ny; if (d < -es) continue; const z = d * e.s, u = px * e.ux + py * e.uy; const l0 = e.z0 === Infinity && !e.t0 ? 0 : e.t0 * Math.min(z, e.z0), l1 = e.L + (e.z1 === Infinity && !e.t1 ? 0 : e.t1 * Math.min(z, e.z1)); const tas = Math.max(l0 - u, u - l1); if (tas <= 1e-3) { if (z < en) { en = z; el = e.i; } } else if (el < 0 && z + tas < yn) { yn = z + tas; yl = e.i; } }
          if (el < 0) { el = yl; bos++; en = 0; } if (el >= 0) { lab[j * W + i] = kok[el]; if (en > hMax) hMax = en; } } }
    if (!nc) return null;
    // yüzeyler
    const A = Math.abs(alan(P)), yuz = [], z = (e, p) => ((p.x - e.a.x) * e.nx + (p.y - e.a.y) * e.ny) * e.s, gor = new Uint8Array(lab.length), Q0 = new Int32Array(lab.length); // aynı doğrudaki iki kenarın yüzeyi tek düzlemdir ama ayrı parçalar olabilir
    for (let k0 = 0; k0 < lab.length; k0++) { const i = lab[k0]; if (i < 0 || gor[k0]) continue; let a = 0, b = 0; Q0[b++] = k0; gor[k0] = 1; while (a < b) { const k = Q0[a++]; for (const q of [k - 1, k + 1, k - W, k + W]) if (lab[q] === i && !gor[q]) { gor[q] = 1; Q0[b++] = q; } } const pl = b / nc * A, e = E[i]; if (pl < 0.02) continue; yuz.push({ i, plan: pl, egim: e.s, alan: pl * Math.sqrt(1 + e.s * e.s), n: { x: e.nx, y: e.ny }, a: e.a, gz: MEK && MEK.izCevre ? new Set(Q0.subarray(0, b)) : null }); }
    // iki yüzeyin birleştiği çizgiler
    const cift = new Map(), koy = (p, q, x, y) => { const a = Math.min(p, q), b = Math.max(p, q), k = a * 4096 + b; let l = cift.get(k); if (!l) cift.set(k, l = { a, b, P: [] }); l.P.push({ x, y }); };
    for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) { const l = lab[j * W + i]; if (l < 0) continue; const r = lab[j * W + i + 1], u = lab[(j + 1) * W + i]; if (r >= 0 && r !== l) koy(l, r, x0 + (i + 1) * c, y0 + (j + 0.5) * c); if (u >= 0 && u !== l) koy(l, u, x0 + (i + 0.5) * c, y0 + (j + 1) * c); }
    const kes3 = (e, f, g) => { // üç yüzeyin buluştuğu nokta
      const a1 = e.nx * e.s - f.nx * f.s, b1 = e.ny * e.s - f.ny * f.s, c1 = (e.a.x * e.nx + e.a.y * e.ny) * e.s - (f.a.x * f.nx + f.a.y * f.ny) * f.s, a2 = e.nx * e.s - g.nx * g.s, b2 = e.ny * e.s - g.ny * g.s, c2 = (e.a.x * e.nx + e.a.y * e.ny) * e.s - (g.a.x * g.nx + g.a.y * g.ny) * g.s, d = a1 * b2 - a2 * b1; return Math.abs(d) < 1e-6 ? null : { x: (c1 * b2 - c2 * b1) / d, y: (a1 * c2 - a2 * c1) / d }; };
    const cizgi = []; let kopuk = 0;
    for (const l of cift.values()) { const e = E[l.a], f = E[l.b], gx = e.nx * e.s - f.nx * f.s, gy = e.ny * e.s - f.ny * f.s, gl = Math.hypot(gx, gy); if (gl < 1e-6) { kopuk += l.P.length * c * 0.7; continue; }
      const dx = -gy / gl, dy = gx / gl, c0 = ((e.a.x * e.nx + e.a.y * e.ny) * e.s - (f.a.x * f.nx + f.a.y * f.ny) * f.s) / gl, U = []; for (const p of l.P) { const o2 = (p.x * gx + p.y * gy) / gl - c0; if (Math.abs(o2) > 1.6 * c) { kopuk += c * 0.7; continue; } U.push(p.x * dx + p.y * dy); }
      U.sort((p, q) => p - q); const ox = gx / gl * c0, oy = gy / gl * c0; let i0 = 0; for (let i = 1; i <= U.length; i++) { if (i < U.length && U[i] - U[i - 1] <= 3.2 * c) continue; let u0 = U[i0], u1 = U[i - 1]; i0 = i; if (u1 - u0 < 1.5 * c) continue; const uc = u => ({ x: ox + dx * u, y: oy + dy * u }); let a = uc(u0), b = uc(u1);
          const otur = q => { let en = 3.2 * c, r = null; for (const v of P) { const d = uz(v, q); if (d < en && Math.abs(z(e, v)) < 0.05 && Math.abs(z(f, v)) < 0.05) { en = d; r = v; } } if (r) return r; for (const k of E) { const d1 = dx * k.nx + dy * k.ny; if (Math.abs(d1) < 0.05) continue; const t = -((q.x - k.a.x) * k.nx + (q.y - k.a.y) * k.ny) / d1; if (Math.abs(t) > 2 * c) continue; const v = { x: q.x + dx * t, y: q.y + dy * t }, s2 = (v.x - k.a.x) * k.ux + (v.y - k.a.y) * k.uy; if (s2 > -0.01 && s2 < k.L + 0.01) return v; } const yk = new Set(); const qi = Math.floor((q.x - x0) / c), qj = Math.floor((q.y - y0) / c); for (let v = -3; v <= 3; v++) for (let h = -3; h <= 3; h++) { const k = (qj + v) * W + qi + h; if (k >= 0 && k < lab.length && lab[k] >= 0 && lab[k] !== l.a && lab[k] !== l.b) yk.add(lab[k]); } for (const k of yk) { const s = kes3(e, f, E[k]); if (!s) continue; const d = uz(s, q); if (d < en) { en = d; r = s; } } return r || q; };
          a = otur(a); b = otur(b); const pl = uz(a, b); if (pl < 0.12) continue; const dz = Math.abs(z(e, a) - z(e, b)), g = dz / pl, m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; // e yüzeyi içine bir adım: orada e daha alçaksa sırt, daha yüksekse dere
          let yon = 0; for (const s of [1, -1]) { const q = { x: m.x + gx / gl * s * 2 * c, y: m.y + gy / gl * s * 2 * c }, k = Math.floor((q.y - y0) / c) * W + Math.floor((q.x - x0) / c); if (lab[k] === l.a) yon += z(e, q) - z(f, q); else if (lab[k] === l.b) yon += z(f, q) - z(e, q); }
          cizgi.push({ a, b, i: l.a, j: l.b, tur: yon > 0 ? 'dere' : g < 0.02 ? 'mahya' : 'egik', plan: pl, boy: pl * Math.sqrt(1 + g * g), z0: z(e, a), z1: z(e, b) }); } }
    // yüzeylerin köşeleri (3 boyutlu görünüş ve çizim için)
    if (MEK && MEK.izCevre) { const SG = cizgi.map(l => ({ a: l.a, b: l.b })).concat(E.map(e => ({ a: e.a, b: e.b }))); for (const y of yuz) { const R = MEK.izCevre(y.gz, W, x0, y0, c); delete y.gz; let Q = R && MEK.cizgiyeOturt(R, SG, 2.4 * c); if (Q && Math.abs(Math.abs(alan(Q)) - y.plan) > 0.15 * y.plan + 0.2) Q = R; const e = E[y.i]; if (Q) y.pts = Q.map(q => ({ x: q.x, y: q.y, z: Math.max(0, z(e, q)) })); } }
    const top = t => cizgi.filter(l => l.tur === t).reduce((q, l) => q + l.boy, 0);
    return { P, kenar: E.map(e => ({ a: e.a, b: e.b, s: e.s, L: e.L })), yuz, cizgi, hMax, plan: A, alan: yuz.reduce((q, y) => q + y.alan, 0), mahya: top('mahya'), egik: top('egik'), dere: top('dere'), kopuk, bos: bos / nc };
  }

  /** Izgaradan gelen çokgendeki uydurma pahları ve birkaç santimlik basamakları temizler: gerçek çizgiye oturmayan kısa kenar, iki yanındaki kenarların kesişimine iner;
   *  aynı doğrultuda en çok 15 cm kaçık iki kenar tek kenar olur. */
  function temizle(P0, SG) {
    let P = sade(P0, 0.05); if (!P) return null; const ustunde = (a, b) => { const l = uz(a, b), ux = (b.x - a.x) / l, uy = (b.y - a.y) / l, m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; return SG.some(s => { const k = uz(s.a, s.b); return k > 0.5 * l && Math.abs(((s.b.x - s.a.x) * uy - (s.b.y - s.a.y) * ux) / k) < 0.12 && parcaUz(m, s.a, s.b) < 0.05; }); };
    for (let t = 0; t < 40; t++) { let ok = false; const n = P.length; if (n < 4) break;
      for (let i = 0; i < n && !ok; i++) { const z = P[(i + n - 1) % n], a = P[i], b = P[(i + 1) % n], d = P[(i + 2) % n], l = uz(a, b); if (l > 0.7) continue; const L1 = uz(z, a), L2 = uz(b, d), ux = (a.x - z.x) / L1, uy = (a.y - z.y) / L1, vx = (d.x - b.x) / L2, vy = (d.y - b.y) / L2, cr = ux * vy - uy * vx, dt = ux * vx + uy * vy;
        if (dt < -0.97 && l < 0.35 && L1 > 0.35 && L2 > 0.35) { P = P.filter((q, k) => k !== i && k !== (i + 1) % n); ok = true; continue; } // dilatasyon çizgisi gibi ince uzun çıkıntı ya da yarık
        if (Math.abs(cr) < 0.03 && dt > 0) { const o = Math.abs((b.x - a.x) * uy - (b.y - a.y) * ux); if (o > 0.15 || (o > 0.06 && ustunde(a, b))) continue; // kaçık iki kenar: uzun olanın doğrusu
          const Q = P.slice(); if (L1 >= L2) { const s = (d.x - z.x) * ux + (d.y - z.y) * uy; Q[(i + 2) % n] = { x: z.x + ux * s, y: z.y + uy * s }; } else { const s = (z.x - d.x) * vx + (z.y - d.y) * vy; Q[(i + n - 1) % n] = { x: d.x + vx * s, y: d.y + vy * s }; } const at = new Set([i, (i + 1) % n]); P = Q.filter((q, k) => !at.has(k)); ok = true; }
        else if (Math.abs(cr) > 0.15 && !ustunde(a, b)) { const s = ((b.x - z.x) * vy - (b.y - z.y) * vx) / cr, q = { x: z.x + ux * s, y: z.y + uy * s }; if (uz(q, a) > 1 || uz(q, b) > 1) continue; P = P.filter((r, k) => k !== (i + 1) % n).map(r => r === a ? q : r); ok = true; } }
      if (!ok) break; const Q = sade(P, 0.05); if (!Q) return sade(P0, 0.05); P = Q; }
    return P;
  }

  /** Çizilmiş çizgiler hesapla kurulan çatıyla tutuyor mu: iki yönlü, boyca. */
  function tutma(K, S, pay) {
    const T = pay || 0.25, ort = (L, M) => { let top = 0, var2 = 0; for (const s of L) { const l = uz(s.a, s.b); if (l < 0.3) continue; const n = Math.max(2, Math.ceil(l / 0.25)); let v = 0; const ux = (s.b.x - s.a.x) / l, uy = (s.b.y - s.a.y) / l; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, p = { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t }; if (M.some(m => { const k = uz(m.a, m.b); if (k < 0.2 || Math.abs(((m.b.x - m.a.x) * uy - (m.b.y - m.a.y) * ux) / k) > 0.12) return false; return parcaUz(p, m.a, m.b) < T; })) v++; } top += l; var2 += l * v / n; } return { top, oran: top ? var2 / top : 0 }; };
    return { cizim: ort(S, K.cizgi.concat(K.kenar)), hesap: ort(K.cizgi, S) };
  }

  // ------------------------------------------------------------------ plandan okuma
  /** Çatı planını okur. o: { segs: [{ a, b, L: katman }], kutu: [{ pts }] (küçük kapalı kutular: baca), texts, bbox, odalar: [{ pts, ad }] (çatıya çıkan merdiven, kule), sac: varsayılan eğim } */
  function oku(o) {
    const M = 3; let x0 = o.bbox.x0 - M, y0 = o.bbox.y0 - M, x1 = o.bbox.x1 + M, y1 = o.bbox.y1 + M; const c = Math.max(0.05, Math.sqrt((x1 - x0) * (y1 - y0) / 2.4e6)); if (c > 0.12) return null;
    const W = Math.ceil((x1 - x0) / c), H = Math.ceil((y1 - y0) / c), N = W * H, G = new Uint8Array(N), ix = x => Math.floor((x - x0) / c), iy = y => Math.floor((y - y0) / c);
    const bacaMi = q => o.kutu.some(b => q.x > b.x0 - 0.02 && q.x < b.x1 + 0.02 && q.y > b.y0 - 0.02 && q.y < b.y1 + 0.02), S = o.segs.filter(s => uz(s.a, s.b) > 0.02 && !(Math.max(s.a.x, s.b.x) < x0 || Math.min(s.a.x, s.b.x) > x1 || Math.max(s.a.y, s.b.y) < y0 || Math.min(s.a.y, s.b.y) > y1)), SC = S.filter(s => !(bacaMi(s.a) && bacaMi(s.b)));
    for (const s of SC) { const n = Math.max(1, Math.ceil(uz(s.a, s.b) / (c * 0.45))); let pi = -1, pj = -1; for (let k = 0; k <= n; k++) { const i = ix(s.a.x + (s.b.x - s.a.x) * k / n), j = iy(s.a.y + (s.b.y - s.a.y) * k / n); if (i < 0 || j < 0 || i >= W || j >= H) { pi = -1; continue; } G[j * W + i] = 1; if (pi >= 0 && pi !== i && pj !== j) G[j * W + pi] = 1; pi = i; pj = j; } }
    // bölgeler: çizgiye uzaklık (en geniş yarıçap), alan, dışarıya komşuluk
    const uzk = new Float32Array(N); for (let k = 0; k < N; k++) uzk[k] = G[k] ? 0 : 1e6; const r2 = Math.SQRT2; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i; let v = uzk[k]; if (i) v = Math.min(v, uzk[k - 1] + 1); if (j) { v = Math.min(v, uzk[k - W] + 1); if (i) v = Math.min(v, uzk[k - W - 1] + r2); if (i < W - 1) v = Math.min(v, uzk[k - W + 1] + r2); } uzk[k] = v; } for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) { const k = j * W + i; let v = uzk[k]; if (i < W - 1) v = Math.min(v, uzk[k + 1] + 1); if (j < H - 1) { v = Math.min(v, uzk[k + W] + 1); if (i < W - 1) v = Math.min(v, uzk[k + W + 1] + r2); if (i) v = Math.min(v, uzk[k + W - 1] + r2); } uzk[k] = v; }
    const B = new Int32Array(N).fill(-1), Q = new Int32Array(N), L = []; for (let k0 = 0; k0 < N; k0++) { if (G[k0] || B[k0] >= 0) continue; const id = L.length, z = { id, n: 0, r: 0, dis: false, k0 }; let a = 0, b = 0; Q[b++] = k0; B[k0] = id; while (a < b) { const k = Q[a++], i = k % W; if (uzk[k] > z.r) z.r = uzk[k]; if (!i || i === W - 1 || k < W || k >= N - W) z.dis = true; for (const q of [i ? k - 1 : -1, i < W - 1 ? k + 1 : -1, k - W, k + W]) if (q >= 0 && q < N && !G[q] && B[q] < 0) { B[q] = id; Q[b++] = q; } } z.n = b; z.r *= c; z.A = b * c * c; L.push(z); }
    // dıştan soyma: parapet kalınlığı, gizli dere, saçak altı gibi ince uzun şeritler ve pafta çerçevesinin boş halkası dışarıdan içeri doğru ayrılır. Mahya ile dere
    // arasındaki ince yüzeyler dışarıya yalnız uçlarından değdiği için soyulmaz. Hangi halkanın saçak olduğu çizilmiş mahya ve derelerle anlaşılır: her basamak bir adaydır.
    const soy = new Uint8Array(L.length); for (const z of L) if (z.dis) soy[z.id] = 1; const serit = [], SG = SC.map(s => ({ a: s.a, b: s.b }));
    const mesafe = (kay, v) => { const D = new Float32Array(N); for (let k = 0; k < N; k++) D[k] = kay[k] === v ? 0 : 1e6; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i; let q = D[k]; if (i) q = Math.min(q, D[k - 1] + 1); if (j) { q = Math.min(q, D[k - W] + 1); if (i) q = Math.min(q, D[k - W - 1] + r2); if (i < W - 1) q = Math.min(q, D[k - W + 1] + r2); } D[k] = q; } for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) { const k = j * W + i; let q = D[k]; if (i < W - 1) q = Math.min(q, D[k + 1] + 1); if (j < H - 1) { q = Math.min(q, D[k + W] + 1); if (i < W - 1) q = Math.min(q, D[k + W + 1] + r2); if (i) q = Math.min(q, D[k + W - 1] + r2); } D[k] = q; } return D; };
    /** Maskenin büyük parçalarının çevresi, gerçek çizgilere oturtulmuş. */
    const cevir = (mk, coz) => { const E = new Int32Array(N), Q2 = new Int32Array(N), parca = [], bol = []; let no = 0; for (let k0 = 0; k0 < N; k0++) { if (!mk[k0] || E[k0]) continue; no++; let a = 0, b = 0; Q2[b++] = k0; E[k0] = no; const kn = []; while (a < b) { const k = Q2[a++], i = k % W; let u = 0; for (const q of [i ? k - 1 : -1, i < W - 1 ? k + 1 : -1, k - W, k + W]) { if (q < 0 || q >= N || !mk[q]) { u = 1; continue; } if (!E[q]) { E[q] = no; Q2[b++] = q; } } if (u) kn.push(k); } if (b * c * c >= 8) { const n2 = no; parca.push({ size: b, has: k => k >= 0 && k < N && E[k] === n2, [Symbol.iterator]: () => kn[Symbol.iterator]() }); } }
      for (const p of parca.sort((a, b) => b.size - a.size).slice(0, coz || 12)) { const R = MEK.izCevre(p, W, x0, y0, c); if (!R) continue; const P = temizle(MEK.cizgiyeOturt(R, SG, 3 * c) || R, SG); if (!P || Math.abs(Math.abs(alan(P)) - p.size * c * c) > 0.12 * p.size * c * c) { const q = temizle(R, SG); if (q) bol.push(q); continue; } bol.push(P); } return bol; };
    // çatı yüzeyi: kalan bölgeler ve aralarındaki çizgiler; dilatasyon gibi dar şeritler (≤ 40 cm) kapatılır
    const aday = () => { const Y = new Uint8Array(N); let kalan = 0; for (let k = 0; k < N; k++) if (B[k] >= 0 && !soy[B[k]]) { Y[k] = 1; kalan++; } if (kalan * c * c < 12) return null; const rk = 0.24 / c, D1 = mesafe(Y, 1), Y1 = new Uint8Array(N); for (let k = 0; k < N; k++) Y1[k] = D1[k] <= rk ? 1 : 0; const D2 = mesafe(Y1, 0); for (let k = 0; k < N; k++) Y1[k] = D2[k] > rk - 0.5 ? 1 : 0; return cevir(Y1); };
    const adaylar = [], koy = (tur, halka) => { const b = aday(); if (b && b.length) adaylar.push({ bol: b, kat: tur, halka }); return b; }; koy(0, 0); let halka = 0;
    for (let tur = 0; tur < 9; tur++) { const de = new Float64Array(L.length), ce = new Float64Array(L.length), KT = L.map(() => [W, 0, H, 0]), R = Math.max(2, Math.round(0.13 / c)); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i, b = B[k]; if (b < 0 || soy[b] || uzk[k] > 1.01) continue; const q4 = KT[b]; if (i < q4[0]) q4[0] = i; if (i > q4[1]) q4[1] = i; if (j < q4[2]) q4[2] = j; if (j > q4[3]) q4[3] = j; ce[b]++; let v = 0; for (let t = 1; t <= R && !v; t++) for (const q of [i >= t ? k - t : -1, i + t < W ? k + t : -1, k - t * W, k + t * W]) if (q >= 0 && q < N && B[q] >= 0 && soy[B[q]]) { v = 1; break; } de[b] += v; }
      const T = [W, 0, H, 0]; for (const z of L) if (!soy[z.id] && ce[z.id]) { const q = KT[z.id]; T[0] = Math.min(T[0], q[0]); T[1] = Math.max(T[1], q[1]); T[2] = Math.min(T[2], q[2]); T[3] = Math.max(T[3], q[3]); } const pay = 0.25 / c, kutuA = (T[1] - T[0]) * (T[3] - T[2]);
      const ince = L.filter(z => !soy[z.id] && ce[z.id] && ((z.r <= 0.13 && de[z.id] > 0.2 * ce[z.id]) || (z.r <= 0.55 && z.A / (2 * z.r) >= 2.5 && de[z.id] > 0.28 * ce[z.id])));
      const cer = L.filter(z => { const q = KT[z.id]; return !soy[z.id] && ce[z.id] && !ince.includes(z) && z.n < 0.72 * kutuA && de[z.id] > 0.2 * ce[z.id] && q[0] - T[0] < pay && T[1] - q[1] < pay && q[2] - T[2] < pay && T[3] - q[3] < pay; });
      if (!ince.length && !cer.length) break; for (const z of ince) { soy[z.id] = 1; z.kat = tur + 1; serit.push(z); } for (const z of cer) { soy[z.id] = 1; z.kat = tur + 1; halka = tur + 1; } koy(tur + 1, halka); }
    if (!adaylar.length) return null;
    /** Seçilen saçak halkasının dışında kalanlar: gizli dere, parapet ve en dış çevre. */
    const kenarOku = a => { const z0 = serit.filter(z => z.kat <= a.kat && z.kat > a.halka), sr = z0.filter(z => z.r > 0.13), sA = sr.reduce((t, z) => t + z.A, 0), sL = sr.reduce((t, z) => t + z.A / Math.max(0.1, 2 * z.r), 0); const atla = z => z.dis || (z.kat && z.kat <= a.halka);
      let d = null; if (z0.length) { // çizgi gözleri dışarıya değiyorsa dışarıda kalan çerçeve çizgileri ayıklanır: en büyük parça
        const Y = new Uint8Array(N); for (let k = 0; k < N; k++) if (B[k] >= 0 && !atla(L[B[k]])) Y[k] = 1; const rk = 0.12 / c, D1 = mesafe(Y, 1), S0 = new Uint8Array(N); for (let k = 0; k < N; k++) if (D1[k] <= rk && (B[k] < 0 || Y[k])) S0[k] = 1; d = cevir(S0, 1)[0] || null; }
      return { dis: d, serit: sr.length && sL > 0.2 * a.bol.reduce((t, P) => t + cevre(P), 0) ? { alan: sA, boy: sL, en: sA / sL } : null, parapet: z0.some(z => z.r <= 0.13) }; };
    /** Yalnız verilen çizgilerin dışarıdan çevrilmiş dış hattı (birbirine değen çizgilerden oluşan bir çizim parçası). */
    const disHat = segs => { const G2 = new Uint8Array(N), D = new Uint8Array(N), Q2 = new Int32Array(N); for (const s of segs) { const n = Math.max(1, Math.ceil(uz(s.a, s.b) / (c * 0.45))); let pi = -1, pj = -1; for (let k = 0; k <= n; k++) { const i = ix(s.a.x + (s.b.x - s.a.x) * k / n), j = iy(s.a.y + (s.b.y - s.a.y) * k / n); if (i < 0 || j < 0 || i >= W || j >= H) { pi = -1; continue; } G2[j * W + i] = 1; if (pi >= 0 && pi !== i && pj !== j) G2[j * W + pi] = 1; pi = i; pj = j; } }
      let a = 0, b = 0; const koy2 = k => { if (!D[k] && !G2[k]) { D[k] = 1; Q2[b++] = k; } }; for (let i = 0; i < W; i++) { koy2(i); koy2((H - 1) * W + i); } for (let j = 0; j < H; j++) { koy2(j * W); koy2(j * W + W - 1); } while (a < b) { const k = Q2[a++], i = k % W; if (i) koy2(k - 1); if (i < W - 1) koy2(k + 1); if (k >= W) koy2(k - W); if (k < N - W) koy2(k + W); }
      // bir gözlük dış çizgi içeri sayılmasın diye bölge yarım göz daraltılmaz; çizgiye oturtma düzeltir. Tek çizgi kuyrukları (aks ucu) atılır
      const ic = new Uint8Array(N); for (let k = 0; k < N; k++) if (!D[k] && !G2[k]) ic[k] = 1; const D1 = mesafe(ic, 1), Y = new Uint8Array(N); for (let k = 0; k < N; k++) if (ic[k] || (G2[k] && D1[k] <= 2)) Y[k] = 1; return cevir(Y, 2); };
    return { adaylar, kenarOku, disHat, S: SC, c };
  }

  /** Uçları birbirine değen çizgilerden oluşan, bütünü en çok 5 m olan ayrı duran şekiller: kapalı çizilmemiş baca da kutusuyla sayılır. */
  function kutuZinciri(segs) {
    const S = segs.filter(s => { const l = uz(s.a, s.b); return l > 0.08 && l < 5; }), g = 0.02, K = new Map(), kk = (x, y) => Math.round(x / g) + ',' + Math.round(y / g), u = S.map((s, i) => i), bul = i => { while (u[i] !== i) i = u[i] = u[u[i]]; return i; }, uzun = new Set(), but = [];
    for (const s of segs) if (uz(s.a, s.b) >= 5) for (const q of [s.a, s.b]) uzun.add(kk(q.x, q.y)); S.forEach((s, i) => { for (const q of [s.a, s.b]) { const k0 = kk(q.x, q.y); if (uzun.has(k0)) but.push(i); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = K.get(kk(q.x + a * g, q.y + b * g)); if (l !== undefined) u[bul(i)] = bul(l); } K.set(k0, i); } });
    const G = new Map(), kotu = new Set(but.map(bul)); S.forEach((s, i) => { const r = bul(i); if (kotu.has(r)) return; (G.get(r) || G.set(r, []).get(r)).push(s); });
    const out = []; for (const L of G.values()) { if (L.length < 4 || L.length > 40) continue; const e = L.reduce((p, q) => uz(q.a, q.b) > uz(p.a, p.b) ? q : p), le = uz(e.a, e.b), ux = (e.b.x - e.a.x) / le, uy = (e.b.y - e.a.y) / le; let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity, dik = 0, top = 0; for (const s of L) { const l = uz(s.a, s.b), c = Math.abs(((s.b.x - s.a.x) * ux + (s.b.y - s.a.y) * uy) / l); top += l; if (c < 0.05 || c > 0.998) dik += l; for (const q of [s.a, s.b]) { const p = (q.x - e.a.x) * ux + (q.y - e.a.y) * uy, r = (q.x - e.a.x) * -uy + (q.y - e.a.y) * ux; a0 = Math.min(a0, p); a1 = Math.max(a1, p); b0 = Math.min(b0, r); b1 = Math.max(b1, r); } }
      const w = a1 - a0, h = b1 - b0; if (dik < 0.9 * top || w > 5 || h > 5 || Math.min(w, h) < 0.2 || top < 1.4 * (w + h)) continue; const pt = (p, r) => ({ x: e.a.x + ux * p - uy * r, y: e.a.y + uy * p + ux * r }); out.push([pt(a0, b0), pt(a1, b0), pt(a1, b1), pt(a0, b1)]); }
    return out;
  }

  /** Çatı planındaki küçük kapalı kutular (baca, havalandırma, ışıklık): iç içe çizilenler tek sayılır, dıştaki alınır. */
  function bacalar(kapali, segs) {
    const K = (segs ? kapali.concat(kutuZinciri(segs)) : kapali).map(P => { const Q = sade(P, 0.01); if (!Q) return null; let L = 0, d = 0, u = null; for (let i = 0; i < Q.length; i++) { const p = Q[i], q = Q[(i + 1) % Q.length], l = uz(p, q); if (!u || l > u.l) u = { l, x: (q.x - p.x) / l, y: (q.y - p.y) / l }; } for (let i = 0; i < Q.length; i++) { const p = Q[i], q = Q[(i + 1) % Q.length], l = uz(p, q), c = Math.abs(((q.x - p.x) * u.x + (q.y - p.y) * u.y) / l); L += l; if (c < 0.05 || c > 0.998) d += l; } if (d < 0.85 * L) return null; // eğim oku baca değildir
      const x = Q.map(q => q.x), y = Q.map(q => q.y), A = Math.abs(alan(Q)); return { pts: Q, A, x0: Math.min(...x), x1: Math.max(...x), y0: Math.min(...y), y1: Math.max(...y) }; }).filter(k => k && k.A >= 0.03 && k.A <= 6 && k.x1 - k.x0 >= 0.15 && k.y1 - k.y0 >= 0.15 && k.x1 - k.x0 <= 5 && k.y1 - k.y0 <= 5 && Math.min(k.x1 - k.x0, k.y1 - k.y0) * 5 > Math.max(k.x1 - k.x0, k.y1 - k.y0)).sort((a, b) => b.A - a.A), out = [];
    for (const k of K) { const c = { x: (k.x0 + k.x1) / 2, y: (k.y0 + k.y1) / 2 }, b = out.find(q => k.x0 > q.x0 - 0.05 && k.x1 < q.x1 + 0.05 && k.y0 > q.y0 - 0.05 && k.y1 < q.y1 + 0.05); if (b) { b.ic = (b.ic || 0) + 1; continue; } out.push(Object.assign(k, { c, cevre: cevre(k.pts) })); }
    return out;
  }

  /** Bir çatı planının bütün hesabı. o: { segs, kapali: [çokgen], texts, bbox, kule: [{ pts, ad }], egim } */
  function plan(o) {
    // iki ucu da boşta duran uzun çizgi (aks, kesit çizgisi) çatının parçası değildir
    const KV = new Map(), hk = v => Math.floor(v / 2); o.segs.forEach((s, i) => { const l = uz(s.a, s.b), n = Math.max(1, Math.ceil(l / 1.5)); let e = ''; for (let t = 0; t <= n; t++) { const k = hk(s.a.x + (s.b.x - s.a.x) * t / n) + ',' + hk(s.a.y + (s.b.y - s.a.y) * t / n); if (k !== e) { (KV.get(k) || KV.set(k, []).get(k)).push(i); e = k; } } });
    const deger = (p, i) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of KV.get((hk(p.x) + a) + ',' + (hk(p.y) + b)) || []) if (j !== i && parcaUz(p, o.segs[j].a, o.segs[j].b) < 0.06 && !(uz(o.segs[j].a, o.segs[i].a) + uz(o.segs[j].b, o.segs[i].b) < 0.1)) return true; return false; };
    const segs = o.segs.filter((s, i) => uz(s.a, s.b) < 4 || deger(s.a, i) || deger(s.b, i));
    const icB = p => p.x > o.bbox.x0 - 2 && p.x < o.bbox.x1 + 2 && p.y > o.bbox.y0 - 2 && p.y < o.bbox.y1 + 2, T = isaretler(o.texts.filter(t => icB(t.p))), baca0 = bacalar(o.kapali, segs), R = oku({ segs, kutu: baca0, bbox: o.bbox }); if (!R) return null;
    const oran = T.filter(t => t.tur === 'oran'), say2 = L => { const g = new Map(); for (const t of L) { const k = Math.round(t.e * 1000) / 1000; g.set(k, (g.get(k) || 0) + 1); } return [...g].sort((a, b) => b[1] - a[1] || b[0] - a[0]); };
    // birbirine değen çizgilerin oluşturduğu parçalar: mahya ve dereler saçak çizgisine değer, parapet ve pafta çerçevesi ayrı durur
    { const u = R.S.map((q, i) => i), bul = i => { while (u[i] !== i) i = u[i] = u[u[i]]; return i; }, K2 = new Map(), h1 = v => Math.floor(v); R.S.forEach((q, i) => { const n = Math.max(1, Math.ceil(uz(q.a, q.b) / 0.7)); let e = ''; for (let t = 0; t <= n; t++) { const k = h1(q.a.x + (q.b.x - q.a.x) * t / n) + ',' + h1(q.a.y + (q.b.y - q.a.y) * t / n); if (k !== e) { (K2.get(k) || K2.set(k, []).get(k)).push(i); e = k; } } });
      R.S.forEach((q, i) => { for (const p of [q.a, q.b]) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of K2.get((h1(p.x) + a) + ',' + (h1(p.y) + b)) || []) { if (j === i || bul(i) === bul(j)) continue; if (parcaUz(p, R.S[j].a, R.S[j].b) < 0.04) u[bul(i)] = bul(j); } });
      const G = new Map(); R.S.forEach((q, i) => { const r = bul(i); (G.get(r) || G.set(r, []).get(r)).push(q); }); const P = []; for (const l of G.values()) { if (l.length < 6) continue; let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity; for (const q of l) for (const p of [q.a, q.b]) { a0 = Math.min(a0, p.x); a1 = Math.max(a1, p.x); b0 = Math.min(b0, p.y); b1 = Math.max(b1, p.y); } if (a1 - a0 < 3 || b1 - b0 < 3 || T.filter(t => t.p.x > a0 && t.p.x < a1 && t.p.y > b0 && t.p.y < b1).length < 2) continue; P.push(l); }
      for (const l of P.sort((a, b) => b.length - a.length).slice(0, 6)) { const b = R.disHat(l); if (b.length) R.adaylar.push({ bol: b, parca: true }); } }
    // P çatısı Q'nun içinde mi: ızgara noktalarının en az %85'i (iki hattın kenarı saçak kadar ayrı olabilir)
    const icte2 = (P, Q) => { const x = P.map(p => p.x), y = P.map(p => p.y), x0 = Math.min(...x), x1 = Math.max(...x), y0 = Math.min(...y), y1 = Math.max(...y), g = Math.max(0.2, Math.sqrt(Math.abs(alan(P)) / 400)); let n = 0, t = 0; for (let a = x0 + g / 2; a < x1; a += g) for (let b = y0 + g / 2; b < y1; b += g) { const p = { x: a + 1e-5, y: b + 1e-5 }; if (!icinde(p, P)) continue; t++; if (icinde(p, Q)) n++; } return t > 0 && n >= 0.85 * t; };
    // büyük dış hattın içinde kalan parça (dilatasyon çizgisiyle ayrılmış kanat) ikinci kez sayılmaz
    for (const A of R.adaylar) if (A.bol.length > 1) { const L = A.bol.slice().sort((p, q) => Math.abs(alan(q)) - Math.abs(alan(p))), kal = []; for (const P of L) if (!kal.some(Q => icte2(P, Q))) kal.push(P); if (kal.length < A.bol.length) A.bol = A.bol.filter(P => kal.includes(P)); }
    let en = null; const denenen = []; for (const A of R.adaylar) {
      const icte = p => A.bol.some(P => icinde(p, P)), dik = say2(oran.filter(t => t.e >= 0.08 && icte(t.p))), az = say2(oran.filter(t => t.e < 0.08 && icte(t.p))); let s = dik.length ? dik[0][0] : 0, kaynak = dik.length ? 'yazi' : ''; const teras = !dik.length && (az.length > 0 || !!o.teras); if (!dik.length && !teras) { s = o.egim || 0; kaynak = 'varsayilan'; }
      const bolum = []; for (const P0 of A.bol) { const sP = sade(P0, 0.05); if (!sP) continue; const pl = Math.abs(alan(sP)), icS = [];
        for (const q of R.S) { const l = uz(q.a, q.b); if (l < 0.6) continue; const m = { x: (q.a.x + q.b.x) / 2, y: (q.a.y + q.b.y) / 2 }; if (!icinde(m, sP) || baca0.some(b => m.x > b.x0 - 0.03 && m.x < b.x1 + 0.03 && m.y > b.y0 - 0.03 && m.y < b.y1 + 0.03)) continue; let ky = Infinity; for (let i = 0; i < sP.length; i++) { const a = sP[i], b = sP[(i + 1) % sP.length], L2 = uz(a, b); if (Math.abs(((b.x - a.x) * (q.b.y - q.a.y) - (b.y - a.y) * (q.b.x - q.a.x)) / (L2 * l)) < 0.05) ky = Math.min(ky, parcaUz(m, a, b)); } if (ky < 0.12) continue; if ((o.kule || []).some(k => icinde(m, k.pts))) continue; icS.push(q); }
        if (teras || !(s > 0)) { bolum.push({ P: sP, plan: pl, alan: pl, teras: true, cevre: cevre(sP), cizim: icS }); continue; }
        const K = kur(sP, s, { goz: 0.2 }); if (!K) continue; bolum.push({ P: K.P, plan: K.plan, alan: K.alan, cevre: cevre(K.P), K, tut: icS.length ? tutma(K, icS) : null, cizim: icS }); }
      // puan: çizilmiş mahya ve derelerle üst üste gelen boy, gelmeyenin iki katı düşülür; eğik çizgi köşesine kadar inen saçak köşesi de puandır (saçağın içindeki ve
      // dışındaki paralel halkalar aynı mahyayı verir, doğru halkayı köşeler belirler)
      if (!bolum.length) continue; const kose = b => b.P.filter((v, i) => { const z = b.P[(i + b.P.length - 1) % b.P.length], w = b.P[(i + 1) % b.P.length]; return b.cizim.some(q => { const u = uz(q.a, v) < 0.12 ? q.b : uz(q.b, v) < 0.12 ? q.a : null; if (!u) return false; const l = uz(u, v), c1 = Math.abs(((u.x - v.x) * (z.x - v.x) + (u.y - v.y) * (z.y - v.y)) / (l * uz(z, v))), c2 = Math.abs(((u.x - v.x) * (w.x - v.x) + (u.y - v.y) * (w.y - v.y)) / (l * uz(w, v))); return c1 < 0.97 && c2 < 0.97; }); }).length;
      const puan = bolum.reduce((t, b) => t + (b.tut ? (3 * b.tut.hesap.oran - 2) * b.tut.hesap.top + 2 * kose(b) : 0), 0), g = { A, bolum, s, kaynak, teras, dik, puan }; denenen.push(g); if (!en || puan > en.puan + (A.parca ? 0.1 : 0.02) * Math.abs(en.puan) + (A.parca ? 2 : 0.5)) en = g; }
    // ayrı duran bloklar: her biri kendi parçasında iyi tutuyorsa birlikte alınır
    { const L = denenen.filter(g => g.A.parca && g.puan > 3).sort((a, b) => b.puan - a.puan), al = []; for (const g of L) if (!al.some(q => q.bolum.some(b => g.bolum.some(d => icte2(d.P, b.P) || icte2(b.P, d.P))))) al.push(g); if (al.length > 1) { const t = al.reduce((q, g) => q + g.puan, 0); if (t > en.puan) en = Object.assign({}, al[0], { bolum: [].concat(...al.map(g => g.bolum)), puan: t }); } }
    if (!en) return null;
    // tutan mahya çizgisi yoksa (teras ya da yalnız dış hat): çerçeve halkaları dışında kalan en içteki halka
    if (!denenen.some(g => g.bolum.some(b => b.tut && b.tut.hesap.oran > 0.35))) { const g = denenen.filter(q => !q.A.parca).filter(q => q.bolum.reduce((t, b) => t + b.plan, 0) > 0.5 * denenen[0].bolum.reduce((t, b) => t + b.plan, 0) || q.A.kat <= q.A.halka); en = g.length ? g[g.length - 1] : en; }
    const { s, kaynak, teras, dik } = en, bolum = []; for (const b0 of en.bolum) { if (!b0.K) { bolum.push(b0); continue; } const sP = b0.P, icS = b0.cizim;
      // kalkan duvarı: çizilmiş mahya o kenarın ortasına dik iniyorsa kenar saçak değil kalkandır (dilatasyon gibi çift çizgi ve köşelerinden eğik mahya çıkan kenar kalkan değildir)
      const cift = q => { const l = uz(q.a, q.b), ux = (q.b.x - q.a.x) / l, uy = (q.b.y - q.a.y) / l, m = { x: (q.a.x + q.b.x) / 2, y: (q.a.y + q.b.y) / 2 }; return R.S.some(r => { if (r === q) return false; const k = uz(r.a, r.b); if (k < 0.5 * l || Math.abs(((r.b.x - r.a.x) * uy - (r.b.y - r.a.y) * ux) / k) > 0.03) return false; const d = parcaUz(m, r.a, r.b); return d > 0.02 && d < 0.4; }); };
      const egri = (v, ux, uy) => icS.some(q => { const l = uz(q.a, q.b), c = Math.abs(((q.b.x - q.a.x) * ux + (q.b.y - q.a.y) * uy) / l); return l > 1 && c > 0.3 && c < 0.95 && Math.min(uz(q.a, v), uz(q.b, v)) < 0.25; });
      const ad = []; sP.forEach((a, i) => { const b = sP[(i + 1) % sP.length], L2 = uz(a, b), ux = (b.x - a.x) / L2, uy = (b.y - a.y) / L2; if (L2 > 1.5 && !egri(a, ux, uy) && !egri(b, ux, uy) && icS.some(q => { const l = uz(q.a, q.b); if (l < 1.5 || Math.abs(((q.b.x - q.a.x) * ux + (q.b.y - q.a.y) * uy) / l) > 0.05) return false; return [q.a, q.b].some(p => { const t = (p.x - a.x) * ux + (p.y - a.y) * uy, d = Math.abs((p.x - a.x) * -uy + (p.y - a.y) * ux); return d < 0.25 && t > Math.max(0.6, 0.2 * L2) && t < L2 - Math.max(0.6, 0.2 * L2); }) && !cift(q); })) ad.push(i); });
      let eg = sP.map(() => s), K = kur(sP, eg, { goz: 0.1 }) || b0.K; const olc = k => { const t = tutma(k, icS); return t.hesap.oran + 0.3 * t.cizim.oran; };
      // aday kalkan yalnız çizilmiş mahya ve derelerle tutmayı artırıyorsa kalkandır
      if (ad.length) { ad.splice(8); let v0 = olc(K); const hep = eg.map((v, i) => ad.includes(i) ? 0 : v), KH = ad.length > 1 && kur(sP, hep, { goz: 0.1 }), vh = KH ? olc(KH) : 0; if (vh > v0 + 0.05) { K = KH; eg = hep; v0 = vh; } for (const i of ad) { if (!eg[i]) continue; const e2 = eg.slice(); e2[i] = 0; const K2 = kur(sP, e2, { goz: 0.1 }); if (!K2) continue; const v = olc(K2); if (v > v0 + 0.02) { v0 = v; K = K2; eg = e2; } } }
      // yüzeyler farklı eğimdeyse: yazı hangi kenarın önündeyse o kenarın eğimi odur
      if (dik.length > 1 && dik[1][1] >= 2) { const oy = new Map(); for (const t of oran) { if (t.e < 0.08 || !icinde(t.p, sP)) continue; const y = K.yuz.find(q => q.pts && icinde(t.p, q.pts)); if (y) (oy.get(y.i) || oy.set(y.i, []).get(y.i)).push(t.e); } const e2 = eg.slice(); for (const [i, l] of oy) { l.sort((a, b) => a - b); e2[i] = l[l.length >> 1]; } if (e2.some((v, i) => Math.abs(v - eg[i]) > 0.005)) { const K2 = kur(sP, e2, { goz: 0.1 }); if (K2) { K = K2; eg = e2; } } }
      bolum.push({ P: K.P, plan: K.plan, alan: K.alan, cevre: cevre(K.P), kalkan: K.kenar.filter(e => !e.s).reduce((q, e) => q + e.L, 0), K, tut: icS.length ? tutma(K, icS) : null, cizim: icS, mahya: K.mahya, egik: K.egik, dere: K.dere, hMax: K.hMax }); }
    // parapet ve gizli dere, seçilen saçak çizgisinin dışında kalan halkalardır
    let kh = en.A; if (kh.parca) { const A1 = bolum.reduce((t, b) => t + b.plan, 0), k = R.adaylar.filter(a => !a.parca).map(a => ({ a, f: Math.abs(a.bol.reduce((t, P) => t + Math.abs(alan(P)), 0) / A1 - 1) })).sort((a, b) => a.f - b.f)[0]; kh = k && k.f < 0.04 ? k.a : null; }
    const kn = kh ? R.kenarOku(kh) : { dis: null, serit: null, parapet: false }, bc = baca0.filter(b => bolum.some(q => icinde(b.c, q.P)) && !(o.kule || []).some(k => icinde(b.c, k.pts))), top = k => bolum.reduce((t, b) => t + (b[k] || 0), 0);
    return { bolum, baca: bc, egim: s, kaynak, teras, isaret: T.length, dis: kn.dis, serit: kn.serit, parapet: kn.parapet, plan: top('plan'), alan: top('alan'), mahya: top('mahya'), egik: top('egik'), dere: top('dere'), kalkan: top('kalkan'), sacak: top('cevre') - top('kalkan'), hMax: Math.max(0, ...bolum.map(b => b.hMax || 0)) };
  }
  /** Eğim değişince: planda ölçülen boylar aynı kalır, eğimli alan ve eğik boylar yeniden hesaplanır. s: yeni eğim (yok ya da 0 ise okunan eğim). */
  function boylar(c, s) {
    const o = { plan: 0, alan: 0, mahya: 0, egik: 0, dere: 0, sacak: 0, kalkan: 0, hMax: 0 }, k = s > 0 && c.egim > 0 ? s / c.egim : 1;
    for (const b of c.bolum) { o.plan += b.plan; if (!b.K) { o.alan += b.alan; o.sacak += b.cevre; continue; } const T = b.K.yuz.reduce((t, y) => t + y.plan, 0) || 1; for (const y of b.K.yuz) { const e = y.egim * k; o.alan += y.plan / T * b.plan * Math.sqrt(1 + e * e); } for (const l of b.K.cizgi) { const g = l.plan ? Math.abs(l.z1 - l.z0) / l.plan * k : 0; o[l.tur] += l.plan * Math.sqrt(1 + g * g); } for (const e of b.K.kenar) o[e.s ? 'sacak' : 'kalkan'] += e.s ? e.L : e.L * Math.sqrt(1 + (c.egim * k) ** 2); o.hMax = Math.max(o.hMax, b.hMax * k); }
    return o;
  }
  /** Çatıyı delip üstüne çıkan odalar (merdiven kulesi, asansör makine dairesi, kat holü): çatı yüzeyi bunların içinden geçmez.
   *  zk: saçağın kat döşemesinden yüksekliği, kt: eğim çarpanı. Çatı altında oturulan eğik tavanlı oda delmez: içinde ayakta durulacak yer vardır. */
  function delen(c, zk, kt) {
    const Y = c.bolum.flatMap(b => ((b.K && b.K.yuz) || []).filter(y => y.pts && y.n)); if (!Y.length) return [];
    return (c.kule || []).filter(k => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of k.pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); } const a = Math.max(0.1, Math.min(0.4, Math.sqrt(Math.abs(alan(k.pts))) / 8)), L = [];
      for (let x = x0 + a / 2; x < x1; x += a) for (let y = y0 + a / 2; y < y1; y += a) { const p = { x, y }; if (!icinde(p, k.pts)) continue; const f = Y.find(f => icinde(p, f.pts)); if (f) L.push((zk || 0) + Math.max(0, ((x - f.a.x) * f.n.x + (y - f.a.y) * f.n.y) * f.egim * (kt || 1))); }
      if (!L.length) return false; L.sort((p, q) => p - q); return (/MERDIVEN|ASANSOR|MAKINE|MAKINA|MAK\b|KULE|HOL|SAFT|HAVALANDIRMA/.test(norm(k.ad)) ? L[L.length >> 1] : L[L.length - 1]) < 2.1; });
  }
  /** Delen odaların çatı metrajından düşen payı: izdüşüm ve içeride kalan mahya, dere boyları. */
  function delenPay(c, D, kt) {
    const o = { plan: 0, mahya: 0, egik: 0, dere: 0, cevre: 0 }; for (const k of D) { let ic = 0, n = 0; { const X = k.pts.map(p => p.x), Y = k.pts.map(p => p.y), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), a = Math.max(0.05, Math.sqrt((x1 - x0) * (y1 - y0)) / 40); for (let x = x0 + a / 2; x < x1; x += a) for (let y = y0 + a / 2; y < y1; y += a) if (icinde({ x, y }, k.pts)) { n++; if (c.bolum.some(b => icinde({ x, y }, b.P))) ic++; } } o.plan += Math.abs(alan(k.pts)) * (n ? ic / n : 0); for (let i = 0; i < k.pts.length; i++) { const a = k.pts[i], b = k.pts[(i + 1) % k.pts.length], L = uz(a, b), n = Math.max(1, Math.round(L / 0.1)), s = alan(k.pts) > 0 ? 1 : -1; for (let j = 0; j < n; j++) { const t = (j + 0.5) / n, d = u => ({ x: a.x + (b.x - a.x) * t + (b.y - a.y) / L * s * u, y: a.y + (b.y - a.y) * t - (b.x - a.x) / L * s * u }); if (L > 1e-6 && !D.some(q => q !== k && [0.05, 0.15, 0.25, 0.35].some(u => icinde(d(u), q.pts)))) o.cevre += L / n; } } }
    if (D.length) for (const b of c.bolum) for (const l of (b.K && b.K.cizgi) || []) { if (o[l.tur] === undefined || !(l.plan > 0)) continue; const n = Math.max(1, Math.ceil(l.plan / 0.05)), g = Math.abs(l.z1 - l.z0) / l.plan * (kt || 1); let ic = 0; for (let j = 0; j < n; j++) { const t = (j + 0.5) / n, p = { x: l.a.x + (l.b.x - l.a.x) * t, y: l.a.y + (l.b.y - l.a.y) * t }; if (D.some(q => icinde(p, q.pts))) ic++; } o[l.tur] += ic / n * l.plan * Math.sqrt(1 + g * g); }
    return o;
  }
  return { delen, delenPay, boylar, egimOku, isaretler, sade, temizle, kur, tutma, oku, bacalar, plan, alan, cevre, icinde };
});
