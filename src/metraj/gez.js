/* Metraj Aracı – 3 boyutlu gezinti: okunan katların içinde yürünür. Çizim kütüphanesi kullanmaz.
   Sahne, metrajın kullandığı odalardan kurulur: araç neyi duvar, kapı, pencere saydıysa o görünür.
   Oda kenarının duvara denk gelmeyen parçası ve hiçbir odaya girmeyen yer kırmızı görünür. */
(function (root) {
  'use strict';
  const GOZ = 1.6, YARI = 0.2;
  const SARI = [0.92, 0.55, 0.1], KIRMIZI = [0.86, 0.15, 0.15], GOK = [0.80, 0.88, 0.95];
  const buyuk = s => String(s || '').toLocaleUpperCase('tr-TR').replace(/İ/g, 'I').replace(/Ş/g, 'S').replace(/Ğ/g, 'G').replace(/Ü/g, 'U').replace(/Ö/g, 'O').replace(/Ç/g, 'C');
  const alan = P => { let s = 0; for (let i = 0, n = P.length; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; s += a.x * b.y - b.x * a.y; } return s / 2; };
  const icinde = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; };
  const kutu = P => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of P) { if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; } return { x0, y0, x1, y1 }; };
  const parcaUz = (x, y, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy; let t = L ? ((x - ax) * dx + (y - ay) * dy) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(x - ax - t * dx, y - ay - t * dy); };

  /** Kulak kesme: çokgeni üçgenlere böler (köşe sırası numaraları döner). */
  function ucgenle(P0) {
    const P = []; for (const p of P0) { const q = P[P.length - 1]; if (!q || Math.hypot(p.x - q.x, p.y - q.y) > 1e-4) P.push(p); }
    while (P.length > 3 && Math.hypot(P[0].x - P[P.length - 1].x, P[0].y - P[P.length - 1].y) < 1e-4) P.pop();
    for (let i = 0; P.length > 3 && i < P.length;) { const a = P[(i + P.length - 1) % P.length], b = P[i], c = P[(i + 1) % P.length], l = Math.hypot(b.x - a.x, b.y - a.y) * Math.hypot(c.x - b.x, c.y - b.y); if (Math.abs((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)) < 1e-5 * l && (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) > 0) P.splice(i, 1); else i++; }
    if (P.length < 3) return []; if (alan(P) < 0) P.reverse(); const V = P.map((_, i) => i), T = [];
    const cap = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    let bos = 0, i = 0; while (V.length > 3 && bos <= V.length) { const n = V.length; i %= n; const a = P[V[(i + n - 1) % n]], b = P[V[i]], c = P[V[(i + 1) % n]]; let kulak = cap(a, b, c) > 1e-9;
      for (let k = 0; kulak && k < n; k++) { const q = P[V[k]]; if (q === a || q === b || q === c || (q.x === a.x && q.y === a.y) || (q.x === b.x && q.y === b.y) || (q.x === c.x && q.y === c.y)) continue; if (cap(a, b, q) >= 0 && cap(b, c, q) >= 0 && cap(c, a, q) >= 0) kulak = false; }
      if (kulak || bos === V.length) { if (kulak) T.push(a, b, c); V.splice(i, 1); bos = 0; } else { bos++; i++; } }
    if (V.length === 3) T.push(P[V[0]], P[V[1]], P[V[2]]);
    let A = 0; for (let i = 0; i < T.length; i += 3) A += Math.abs(cap(T[i], T[i + 1], T[i + 2])) / 2; const G = Math.abs(alan(P));
    return Math.abs(A - G) > 0.002 * G + 1e-4 ? yamukla(P) : T;
  }
  /** Kendine değen, yarıklı çokgen: yatay dilimlere bölünür, her dilim yamuklarla kapatılır. */
  function yamukla(P) {
    const Y = [...new Set(P.map(p => Math.round(p.y * 1e4) / 1e4))].sort((a, b) => a - b), T = [];
    for (let i = 0; i + 1 < Y.length; i++) { const y0 = Y[i], y1 = Y[i + 1], ym = (y0 + y1) / 2, X = []; if (y1 - y0 < 1e-4) continue;
      for (let k = 0; k < P.length; k++) { const a = P[k], b = P[(k + 1) % P.length]; if ((a.y > ym) === (b.y > ym)) continue; const x = y => a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y); X.push([x(ym), x(y0), x(y1)]); }
      X.sort((a, b) => a[0] - b[0]); for (let k = 0; k + 1 < X.length; k += 2) { const p = { x: X[k][1], y: y0 }, q = { x: X[k + 1][1], y: y0 }, r = { x: X[k + 1][2], y: y1 }, t = { x: X[k][2], y: y1 }; T.push(p, q, r, p, r, t); } }
    return T;
  }

  /** Delikli çokgen: önce dış sınır, sonra adalar ve boşluklar yatay dilimlerde çıkarılır (delikler birbirine değebilir, sınırdan taşabilir). */
  function delikli(P, D) {
    if (!D.length) return ucgenle(P); const B = kutu(P), DL = D.map(q => ({ q, b: kutu(q) })).filter(d => d.b.x1 > B.x0 && d.b.x0 < B.x1 && d.b.y1 > B.y0 && d.b.y0 < B.y1).map(d => d.q); if (!DL.length) return ucgenle(P);
    const Y = [...new Set(P.concat(...DL).map(p => Math.round(p.y * 1e4) / 1e4))].filter(y => y >= B.y0 - 1e-6 && y <= B.y1 + 1e-6).sort((a, b) => a - b), T = [];
    const ara = (Q, ym, y0, y1) => { const X = []; for (let k = 0; k < Q.length; k++) { const a = Q[k], b = Q[(k + 1) % Q.length]; if ((a.y > ym) === (b.y > ym)) continue; const x = y => a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y); X.push([x(ym), x(y0), x(y1)]); } X.sort((a, b) => a[0] - b[0]); const L = []; for (let k = 0; k + 1 < X.length; k += 2) L.push([X[k], X[k + 1]]); return L; };
    for (let i = 0; i + 1 < Y.length; i++) { const y0 = Y[i], y1 = Y[i + 1], ym = (y0 + y1) / 2; if (y1 - y0 < 1e-4) continue; let L = ara(P, ym, y0, y1);
      for (const Q of DL) { if (!L.length) break; for (const [c, d] of ara(Q, ym, y0, y1)) { const N = []; for (const [a, b] of L) { if (d[0] <= a[0] || c[0] >= b[0]) { N.push([a, b]); continue; } if (c[0] > a[0]) N.push([a, c]); if (d[0] < b[0]) N.push([d, b]); } L = N; } }
      for (const [a, b] of L) { if (b[0] - a[0] < 1e-4) continue; const p = { x: a[1], y: y0 }, q = { x: b[1], y: y0 }, r = { x: b[2], y: y1 }, t = { x: a[2], y: y1 }; T.push(p, q, r, p, r, t); } }
    return T;
  }

  class Tampon { // köşe başına 7 sayı: x y z  k y m (renk)  saydamlık
    constructor() { this.a = new Float32Array(7 * 3000); this.n = 0; }
    k(x, y, z, r, s) { if (this.n + 7 > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; } const a = this.a, n = this.n; a[n] = x; a[n + 1] = y; a[n + 2] = z; a[n + 3] = r[0]; a[n + 4] = r[1]; a[n + 5] = r[2]; a[n + 6] = s === undefined ? 1 : s; this.n += 7; }
    dort(ax, ay, bx, by, z0, z1, r, s) { this.k(ax, ay, z0, r, s); this.k(bx, by, z0, r, s); this.k(bx, by, z1, r, s); this.k(ax, ay, z0, r, s); this.k(bx, by, z1, r, s); this.k(ax, ay, z1, r, s); }
    yatay(q, z, r, s) { this.k(q[0][0], q[0][1], z, r, s); this.k(q[1][0], q[1][1], z, r, s); this.k(q[2][0], q[2][1], z, r, s); this.k(q[0][0], q[0][1], z, r, s); this.k(q[2][0], q[2][1], z, r, s); this.k(q[3][0], q[3][1], z, r, s); }
    cizgi(ax, ay, az, bx, by, bz, r, s) { this.k(ax, ay, az, r, s); this.k(bx, by, bz, r, s); }
    bitir() { return this.a.slice(0, this.n); }
  }
  const golge = (r, dx, dy) => { const L = Math.hypot(dx, dy) || 1, g = 0.74 + 0.26 * Math.abs((-dy / L) * 0.83 + (dx / L) * 0.56); return [r[0] * g, r[1] * g, r[2] * g]; };

  const BALKON = /BALKON|TERAS|VERANDA|BAHCE|LOGIA|LOJYA|ISIKLIK/, MERDIVEN = /MERDIVEN|RAMPA/;

  // kırmızı ve turuncu yok: onlar yalnız hatalı yerleri gösterir
  const PALET = [[0.98, 0.87, 0.42], [0.50, 0.80, 0.55], [0.52, 0.70, 0.96], [0.94, 0.66, 0.86], [0.42, 0.80, 0.78], [0.72, 0.62, 0.94], [0.78, 0.88, 0.44], [0.55, 0.85, 0.97], [0.76, 0.66, 0.50], [0.86, 0.58, 0.94], [0.66, 0.74, 0.56], [0.62, 0.68, 0.78]];
  /** Her odaya duvar rengi: yan yana odalar en uzak renkleri alır, renkler olabildiğince az tekrar eder. */
  function renklendir(odalar) {
    const say = PALET.map(() => 0), uz = (a, b) => Math.hypot(PALET[a][0] - PALET[b][0], PALET[a][1] - PALET[b][1], PALET[a][2] - PALET[b][2]);
    for (const q of odalar.slice().sort((p, r) => r.alan - p.alan)) { if (q.bosluk) { q.renk = [0.50, 0.53, 0.58]; q.zemin = [0.36, 0.38, 0.42]; continue; }
      const kom = odalar.filter(r => r !== q && r.pi !== undefined && r.b.x0 < q.b.x1 + 0.6 && r.b.x1 > q.b.x0 - 0.6 && r.b.y0 < q.b.y1 + 0.6 && r.b.y1 > q.b.y0 - 0.6); let en = 0, ep = -Infinity;
      for (let i = 0; i < PALET.length; i++) { const d = kom.length ? Math.min(...kom.map(r => uz(r.pi, i))) : 1, p = Math.min(d, 0.45) * 10 - say[i] * 0.35; if (p > ep) { ep = p; en = i; } }
      q.pi = en; say[en]++; q.renk = PALET[en]; q.zemin = q.renk.map(v => 0.45 + v * 0.5); }
  }

  /** Gezinti sahnesi. o: { katlar: [{ id, ad, z, H, ox, oy, bagli }], odalar, kapilar, pencereler, govde: Map(plan → [{ k, halka, pts }]), artan: Map(plan → [...]), cizim: { ox, oy, k, layers }, kapiH, penH } */
  function sahne(o) {
    const fmt = o.fmt || (v => v.toFixed(2).replace('.', ',')), kat = [];
    const od = new Map(); for (const r of o.odalar) if (r.pts && r.pts.length >= 3) { if (!od.has(r.plan)) od.set(r.plan, []); od.get(r.plan).push(r); }
    // birbirine oturan katlar tek merkeze göre, oturtulamayanlar kendi merkezine göre
    let cx = 0, cy = 0; { const B = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }; for (const k of o.katlar) if (k.bagli) for (const r of od.get(k.id) || []) { const b = kutu(r.pts); B.x0 = Math.min(B.x0, b.x0 - k.ox); B.x1 = Math.max(B.x1, b.x1 - k.ox); B.y0 = Math.min(B.y0, b.y0 - k.oy); B.y1 = Math.max(B.y1, b.y1 - k.oy); } if (B.x1 > B.x0) { cx = (B.x0 + B.x1) / 2; cy = (B.y0 + B.y1) / 2; } }
    const MR = merdivenKur(o, od, cx, cy);
    for (const k of o.katlar) {
      const rs = od.get(k.id) || []; if (!rs.length && !k.cati) continue; const cik = MR.cik.get(k.id) || [], alttan = MR.alttan.get(k.id) || [], tavanBos = cik.flatMap(m => m.bosBas || m.bas), zeminBos = alttan.flatMap(m => m.bosBas || m.bas);
      const B = kutu([].concat(...rs.map(r => { const b = kutu(r.pts); return [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y1 }]; }), ...(k.cati ? k.cati.bolum.map(b => b.P) : []))), OX = k.bagli ? k.ox + cx : (B.x0 + B.x1) / 2, OY = k.bagli ? k.oy + cy : (B.y0 + B.y1) / 2, yer = p => ({ x: p.x - OX, y: p.y - OY });
      const duvar = new Tampon(), saydam = new Tampon(), tavan = new Tampon(), kapak = new Tampon(), cizgi = new Tampon(), yerCizgi = new Tampon(), carp = [], bulgu = [], acikVar = new Set(), KY = [0.30, 0.34, 0.40];
      const H = k.H > 1.8 && k.H < 12 ? k.H : 3, odalar = rs.map(r => {
        let P = r.pts.map(yer); if (alan(P) < 0) P.reverse(); const ad = buyuk(r.autoName || r.ad || ''), tur = (r.tahmin && r.tahmin.tur) || '';
        const bosluk = !!r.boslukTur || /^(havabosluk|saft|asansor)$/.test(tur), balkon = !bosluk && (tur === 'balkon' || BALKON.test(ad)), merdiven = tur === 'merdiven' || MERDIVEN.test(ad), h = r.h > 1.5 && r.h < 14 ? Math.min(r.h, Math.max(H, r.h)) : H - 0.15;
        return { r, key: r.key, ad: r.ad || r.autoName || '', tr: ad, alan: r.area, yazi: r.drawnArea || 0, P, adaP: (r.ada || []).length ? r.ada.map(g => g.pts.map(yer)) : null, b: kutu(P), h, bosluk, balkon, merdiven, kapiN: 0 }; }); renklendir(odalar);
      const odaBul = (x, y, haric) => { let e = null; for (const q of odalar) if (q !== haric && x >= q.b.x0 && x <= q.b.x1 && y >= q.b.y0 && y <= q.b.y1 && (!e || q.alan < e.alan) && icinde(x, y, q.P) && !(q.adaP && q.adaP.some(g => icinde(x, y, g)))) e = q; return e; }, anahtar = new Map(odalar.map(q => [q.key, q]));

      // ---- açıklıklar: doğrultusu en yakın oda kenarından bulunur, iki yüzü arasında kalan duvar kalınlığı ölçülür
      const acik = []; const ekle = (d, tip) => {
        const kend = (d.rooms || []).map(x => anahtar.get(x)).filter(Boolean); if (!kend.length || !d.mid || !(d.w > 0.2)) return; let m = yer(d.mid), en = null, eu = Infinity;
        // kapı boşluğunun tam yeri: eşik dörtgeni varsa odur; yoksa menteşeden kapalı kanat boyunca
        if (d.esik) { const Q = d.esik.map(yer), u = (p, q) => Math.hypot(q.x - p.x, q.y - p.y), a = u(Q[0], Q[1]), b = u(Q[1], Q[2]), ilk = Math.abs(a - d.w) < Math.abs(b - d.w) ? true : Math.abs(a - b) < 0.02 ? a > b : false, L = ilk ? a : b, p = ilk ? Q[0] : Q[1], q = ilk ? Q[1] : Q[2]; if (L > 0.2) { en = { ux: (q.x - p.x) / L, uy: (q.y - p.y) / L }; m = { x: (Q[0].x + Q[1].x + Q[2].x + Q[3].x) / 4, y: (Q[0].y + Q[1].y + Q[2].y + Q[3].y) / 4 }; eu = (ilk ? b : a) / 2; const ek = d.w - L; if (ek > 0.25 && d.c) { const c = yer(d.c), t = (m.x - c.x) * en.ux + (m.y - c.y) * en.uy > 0 ? 1 : -1; m = { x: m.x + en.ux * t * ek / 2, y: m.y + en.uy * t * ek / 2 }; } else if (Math.abs(ek) < 0.25) d = Object.assign({}, d, { w: L }); } }
        else if (d.c && d.s && d.e) { const c = yer(d.c); let iyi = null, iu = Infinity; for (const f of [yer(d.s), yer(d.e)]) { const L = Math.hypot(f.x - c.x, f.y - c.y) || 1, o2 = { x: (c.x + f.x) / 2, y: (c.y + f.y) / 2 }; for (const q of kend) for (let i = 0; i < q.P.length; i++) { const a = q.P[i], b = q.P[(i + 1) % q.P.length], l = Math.hypot(b.x - a.x, b.y - a.y); if (l < 0.3 || Math.abs((b.x - a.x) * (f.x - c.x) + (b.y - a.y) * (f.y - c.y)) / l / L < 0.98) continue; const u = parcaUz(o2.x, o2.y, a.x, a.y, b.x, b.y); if (u < iu) { iu = u; iyi = o2; } } } if (iyi) m = iyi; }
        if (!en) for (const q of kend) for (let i = 0; i < q.P.length; i++) { const a = q.P[i], b = q.P[(i + 1) % q.P.length], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 0.12) continue; const u = parcaUz(m.x, m.y, a.x, a.y, b.x, b.y) + (L < d.w * 0.5 ? 0.15 : 0); if (u < eu) { eu = u; en = { ux: (b.x - a.x) / L, uy: (b.y - a.y) / L }; } }
        if (!en || eu > 0.9) return; for (const q of kend) if (tip !== 'pencere') q.kapiN++;
        const A = { m, ux: en.ux, uy: en.uy, nx: -en.uy, ny: en.ux, w: d.w, tip }, der = Math.max(0.4, eu + 0.12), hh = Math.min(...kend.map(q => q.h));
        if (tip === 'pencere') { const h = d.h > 0.2 ? d.h : o.penH || 1.5; A.z0 = d.sill >= 0 && d.sill !== null && d.sill !== undefined ? d.sill : Math.max(0, Math.min(h < 0.9 ? 1.7 : 0.9, 2.4 - h)); A.z1 = Math.min(hh - 0.05, A.z0 + h); if (A.z1 < A.z0 + 0.2) A.z0 = Math.max(0, A.z1 - h); }
        else { A.z0 = 0; A.z1 = Math.min(hh - 0.02, d.h > 0.5 ? d.h : o.kapiH || 2.1); } // kapısız geçişin üstü de duvardır (metrajda da öyle)
        let n0 = Infinity, n1 = -Infinity; const NN = []; for (const q of odalar) { if (q.b.x1 < m.x - d.w - 1 || q.b.x0 > m.x + d.w + 1 || q.b.y1 < m.y - d.w - 1 || q.b.y0 > m.y + d.w + 1) continue; for (let i = 0; i < q.P.length; i++) { const a = q.P[i], b = q.P[(i + 1) % q.P.length], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 0.1 || Math.abs((b.x - a.x) * A.ux + (b.y - a.y) * A.uy) / L < 0.985) continue; const t = p => (p.x - m.x) * A.ux + (p.y - m.y) * A.uy, s0 = Math.min(t(a), t(b)), s1 = Math.max(t(a), t(b)); if (Math.min(s1, d.w / 2) - Math.max(s0, -d.w / 2) < Math.min(0.3, d.w * 0.4)) continue; const n = ((a.x + b.x) / 2 - m.x) * A.nx + ((a.y + b.y) / 2 - m.y) * A.ny; if (Math.abs(n) > der) continue; NN.push(n); if (n < n0) n0 = n; if (n > n1) n1 = n; } }
        if (!(n1 >= n0)) return; const bosN = n => !odaBul(m.x + A.nx * n, m.y + A.ny * n);
        if (NN.length > 2 && n1 - n0 > 0.04 && !bosN((n0 + n1) / 2)) { NN.sort((p, q) => p - q); let e = null; for (let i = 0; i + 1 < NN.length; i++) { const p = NN[i], q = NN[i + 1]; if (q - p < 0.04 || !bosN((p + q) / 2)) continue; const u = p > 0 ? p : q < 0 ? -q : 0; if (!e || u < e.u) e = { u, p, q }; } if (e) { n0 = e.p; n1 = e.q; } } // araya balkonun dar şeridi girmişse duvar, oda olmayan aralıktır
        if (n1 - n0 < 0.04) { const T = o.kal || 0.2, ar = bosN(n1 + T / 2), ek = bosN(n0 - T / 2); // iki yanı da oda: tek çizgili cam bölme
          if (!ar && !ek) { n0 -= 0.03; n1 += 0.03; } else if (ar && (!ek || bosN(n1 + 0.12))) n1 = n0 + T; else n0 = n1 - T; }
        A.n0 = n0; A.n1 = n1; acik.push(A); };
      for (const d of o.kapilar) ekle(d, d.gecis ? 'gecis' : 'kapi'); for (const d of o.pencereler) ekle(d, 'pencere');
      const izg = new Map(); acik.forEach(A => { const R = A.w / 2 + 0.8; for (let i = Math.floor((A.m.x - R) / 2); i <= Math.floor((A.m.x + R) / 2); i++) for (let j = Math.floor((A.m.y - R) / 2); j <= Math.floor((A.m.y + R) / 2); j++) { const q = i + ',' + j; if (!izg.has(q)) izg.set(q, new Set()); izg.get(q).add(A); } });
      const yakin = (ax, ay, bx, by) => { const s = new Set(), L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(L / 1)); for (let i = 0; i <= n; i++) { const g = izg.get(Math.floor((ax + (bx - ax) * i / n) / 2) + ',' + Math.floor((ay + (by - ay) * i / n) / 2)); if (g) for (const A of g) s.add(A); } return s; };

      // ---- bir kenarın düşey yüzü: açıklıklar kesilir
      const yuz = (a, b, h, renk, ek, carpar, kay) => {
        const L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 1e-4) return; const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, nx = -uy * (kay || 0), ny = ux * (kay || 0), D = ek ? ek.slice() : [], X = s => [a.x + ux * s + nx, a.y + uy * s + ny], g = golge(renk, ux, uy);
        for (const A of yakin(a.x, a.y, b.x, b.y)) { const c = Math.abs(ux * A.ux + uy * A.uy), mx = (a.x + b.x) / 2 - A.m.x, my = (a.y + b.y) / 2 - A.m.y, n = mx * A.nx + my * A.ny;
          if (c > 0.985) { if (n < A.n0 - 0.07 || n > A.n1 + 0.07) continue; const t = (A.m.x - a.x) * ux + (A.m.y - a.y) * uy, s0 = Math.max(0, t - A.w / 2), s1 = Math.min(L, t + A.w / 2); if (s1 - s0 > 0.03) D.push({ s0, s1, z0: A.z0, z1: A.z1, tip: A.tip, k0: t - A.w / 2 < -0.01, k1: t + A.w / 2 > L + 0.01 }); }
          else if (c < 0.2 && L < 0.6) { const u = mx * A.ux + my * A.uy; if (Math.abs(u) < A.w / 2 - 0.04 && n > A.n0 - 0.1 && n < A.n1 + 0.1) D.push({ s0: 0, s1: L, z0: A.z0, z1: A.z1, tip: A.tip, dik: true }); } }
        const S = [0, L]; for (const d of D) S.push(d.s0, d.s1); S.sort((p, q) => p - q); let son = null;
        for (let i = 0; i + 1 < S.length; i++) { const s0 = S[i], s1 = S[i + 1]; if (s1 - s0 < 1e-4) continue; const m = (s0 + s1) / 2, E = D.filter(d => m > d.s0 && m < d.s1).sort((p, q) => p.z0 - q.z0), p = X(s0), q = X(s1); let z = 0;
          for (const d of E) { if (d.z0 > z + 0.005) duvar.dort(p[0], p[1], q[0], q[1], z, Math.min(d.z0, h), g); z = Math.max(z, d.z1); } if (z < h - 0.005) duvar.dort(p[0], p[1], q[0], q[1], z, h, g);
          if (carpar) { const ac = E.some(d => d.tip !== 'pencere' && d.z0 < 0.3 && d.z1 > 1.5) || E.some(d => d.tip === 'pencere' && d.z0 < 0.1 && d.z1 > 1.9); if (ac) son = null; else if (son && Math.abs(son.s1 - s0) < 1e-4) { son.s1 = s1; son.c[2] = q[0]; son.c[3] = q[1]; } else { son = { s1, c: [p[0], p[1], q[0], q[1]] }; carp.push(son.c); } }
          for (const d of E) if (!d.dik) { for (const [s, t, kes] of [[d.s0, s0, d.k0], [d.s1, s1, d.k1]]) if (!kes && Math.abs(s - t) < 1e-4) { const v = X(s); cizgi.cizgi(v[0], v[1], d.z0, v[0], v[1], Math.min(h, d.z1), KY); } if (d.z1 < h - 0.01) cizgi.cizgi(p[0], p[1], d.z1, q[0], q[1], d.z1, KY); if (d.z0 > 0.01) cizgi.cizgi(p[0], p[1], d.z0, q[0], q[1], d.z0, KY); } }
      };

      // ---- odalar
      for (const q of odalar) { const P = q.P, n = P.length, h = q.balkon ? 1.05 : q.h, dr = q.renk;
        const ada = q.adaP || [], T = delikli(P, ada.concat(zeminBos)), merdivenli = cik.some(m => m.bas.some(b => icinde((b[0].x + b[1].x + b[2].x) / 3, (b[0].y + b[1].y + b[2].y) / 3, P)));
        if (!(q.bosluk && k.z > o.enAlt + 0.5)) for (const p of T) duvar.k(p.x, p.y, 0, q.zemin); if (!q.balkon && !q.bosluk && !q.merdiven) for (const p of tavanBos.length ? delikli(P, ada.concat(tavanBos)) : T) tavan.k(p.x, p.y, q.h, [0.98, 0.98, 0.97]);
        const AS = (q.r.openSegs || []).filter(s => s.tur !== 'kardes').map(s => ({ a: yer(s.a), b: yer(s.b), tur: s.tur || '' }));
        for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 1e-3) continue; if (q.r.disTur === 'giris') { cizgi.cizgi(a.x, a.y, 0.006, b.x, b.y, 0.006, KY); continue; } const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, ek = []; // giriş sahanlığının korkuluğu yoktur
          for (const s of AS) { if (parcaUz(s.a.x, s.a.y, a.x, a.y, b.x, b.y) > 0.012 || parcaUz(s.b.x, s.b.y, a.x, a.y, b.x, b.y) > 0.012) continue; const t0 = (s.a.x - a.x) * ux + (s.a.y - a.y) * uy, t1 = (s.b.x - a.x) * ux + (s.b.y - a.y) * uy, s0 = Math.max(0, Math.min(t0, t1)), s1 = Math.min(L, Math.max(t0, t1)); if (s1 - s0 < 0.02) continue;
            if (q.balkon) continue; // balkonun açık kenarı korkuluktur
            const mx = a.x + ux * (s0 + s1) / 2, my = a.y + uy * (s0 + s1) / 2, kom = odaBul(mx + uy * 0.15, my - ux * 0.15, q), anah = Math.round(mx * 10) + ',' + Math.round(my * 10); if (s.tur === 'ufak') continue; if (s.tur === 'cam') { const A0 = [a.x + ux * s0, a.y + uy * s0], A1 = [a.x + ux * s1, a.y + uy * s1]; ek.push({ s0, s1, z0: 0, z1: h, tip: 'kapak' }); saydam.dort(A0[0], A0[1], A1[0], A1[1], 0, h, [0.45, 0.68, 0.88], 0.22); carp.push([A0[0], A0[1], A1[0], A1[1]]); const say = Math.max(1, Math.round((s1 - s0) / 1.5)); for (let k = 0; k <= say; k++) { const x = a.x + ux * (s0 + (s1 - s0) * k / say), y = a.y + uy * (s0 + (s1 - s0) * k / say); cizgi.cizgi(x, y, 0, x, y, h, [0.25, 0.45, 0.65]); } continue; } if (s.tur === 'nis' || s.tur === 'kesim') { const v = s.tur === 'nis' ? [0.70, 0.56, 0.42] : [0.70, 0.74, 0.78]; ek.push({ s0, s1, z0: 0, z1: h, tip: 'kapak' }); duvar.dort(a.x + ux * s0, a.y + uy * s0, a.x + ux * s1, a.y + uy * s1, 0, h, golge(v, ux, uy)); carp.push([a.x + ux * s0, a.y + uy * s0, a.x + ux * s1, a.y + uy * s1]); continue; }
            ek.push({ s0, s1, z0: 0, z1: h, tip: 'acik' }); if (s.tur === 'gecis') { q.gecisN = 1; const kq = odaBul(a.x + ux * (s0 + s1) / 2 + uy * 0.1, a.y + uy * (s0 + s1) / 2 - ux * 0.1, q); if (kq) kq.gecisN = 1; cizgi.cizgi(a.x + ux * s0, a.y + uy * s0, 0.02, a.x + ux * s1, a.y + uy * s1, 0.02, [0.45, 0.45, 0.45]); continue; } if (q.merdiven || (kom && (kom.merdiven || kom.balkon))) continue; // merdivene ve balkona açılan kenar hata değildir
            if (!acikVar.has(anah)) { for (let e = -1; e <= 1; e++) for (let f = -1; f <= 1; f++) acikVar.add((Math.round(mx * 10) + e) + ',' + (Math.round(my * 10) + f)); const R = kom ? SARI : KIRMIZI, p0 = [a.x + ux * s0, a.y + uy * s0], p1 = [a.x + ux * s1, a.y + uy * s1]; saydam.dort(p0[0], p0[1], p1[0], p1[1], 0, h, R, 0.38); for (const z of [0.02, h]) cizgi.cizgi(p0[0], p0[1], z, p1[0], p1[1], z, R);
              const e = bulgu.find(v => v.tur === 'acik' && v.oda === q && v.kom === kom && Math.hypot(v.x - mx, v.y - my) < 6 && Math.abs(v.ux * ux + v.uy * uy) > 0.98); if (e) { e.w += s1 - s0; } else bulgu.push({ tur: 'acik', oda: q, kom, w: s1 - s0, x: mx, y: my, ux, uy }); } }
          yuz(a, b, merdivenli ? Math.max(h, cik[0].D) : h, dr, ek, true, 0.004); const z = 0.006; cizgi.cizgi(a.x, a.y, z, b.x, b.y, z, KY); cizgi.cizgi(a.x, a.y, h, b.x, b.y, h, KY);
          const c = P[(i + 2) % n], L2 = Math.hypot(c.x - b.x, c.y - b.y); if (L2 > 1e-3 && Math.abs(ux * (c.y - b.y) - uy * (c.x - b.x)) / L2 > 0.2) { const A = [...yakin(b.x, b.y, b.x, b.y)].find(A => Math.abs((b.x - A.m.x) * A.ux + (b.y - A.m.y) * A.uy) < A.w / 2 - 0.02 && (b.x - A.m.x) * A.nx + (b.y - A.m.y) * A.ny > A.n0 - 0.12 && (b.x - A.m.x) * A.nx + (b.y - A.m.y) * A.ny < A.n1 + 0.12); if (A) { if (A.z1 < h) cizgi.cizgi(b.x, b.y, A.z1, b.x, b.y, h, KY); if (A.z0 > 0) cizgi.cizgi(b.x, b.y, 0, b.x, b.y, A.z0, KY); } else cizgi.cizgi(b.x, b.y, 0, b.x, b.y, h, KY); } }
        for (const g of q.r.ada || []) { const G = g.pts.map(yer); if (alan(G) < 0) G.reverse(); for (let i = 0; i < G.length; i++) yuz(G[i], G[(i + 1) % G.length], q.h, [0.80, 0.82, 0.85], null, true, -0.005); if (G.length <= 12) for (const p of G) cizgi.cizgi(p.x, p.y, 0, p.x, p.y, q.h, KY); } }

      // ---- merdivenler: her basamak kendi yüksekliğinde, döşemedeki boşluğun kenarı kapalı
      for (const m of cik) { const R = [0.80, 0.72, 0.60], R2 = [0.66, 0.59, 0.49]; m.bas.forEach((b, i) => { const z = (i + 1) * m.r, al = z - m.r - 0.12, T = ucgenle(b); for (const p of T) duvar.k(p.x, p.y, z, i % 2 ? R : [0.84, 0.76, 0.64]); for (const p of T) duvar.k(p.x, p.y, Math.max(0.01, al), R2); for (let j = 0; j < b.length; j++) { const u = b[j], v = b[(j + 1) % b.length]; duvar.dort(u.x, u.y, v.x, v.y, Math.max(0, al), z, golge(R2, v.x - u.x, v.y - u.y)); } });
        m.ciz.forEach((l, i) => { const z = (i + 1) * m.r; if (i === m.ciz.length - 1) duvar.dort(l.a.x, l.a.y, l.b.x, l.b.y, i * m.r, z, golge(R2, l.b.x - l.a.x, l.b.y - l.a.y)); cizgi.cizgi(l.a.x, l.a.y, z + 0.004, l.b.x, l.b.y, z + 0.004, [0.35, 0.28, 0.20]); });
        const BB = m.bosBas || m.bas; if (m.ust) for (const b of BB) for (let j = 0; j < b.length; j++) { const u = b[j], v = b[(j + 1) % b.length], L = Math.hypot(v.x - u.x, v.y - u.y); if (L < 0.05) continue; const mx = (u.x + v.x) / 2, my = (u.y + v.y) / 2, nx = -(v.y - u.y) / L * 0.03, ny = (v.x - u.x) / L * 0.03; if (BB.some(c => c !== b && (icinde(mx + nx, my + ny, c) || icinde(mx - nx, my - ny, c)))) continue; duvar.dort(u.x, u.y, v.x, v.y, m.D - 0.16, m.D - 0.004, [0.72, 0.72, 0.72]); } }

      // ---- kapı ve pencere kasaları
      for (const A of acik) { const P = (s, n) => [A.m.x + A.ux * s + A.nx * n, A.m.y + A.uy * s + A.ny * n], w = A.w / 2 - 0.006, a0 = P(-w, A.n0), a1 = P(-w, A.n1), b0 = P(w, A.n0), b1 = P(w, A.n1), R = A.tip === 'kapi' ? [0.62, 0.43, 0.27] : A.tip === 'pencere' ? [0.90, 0.92, 0.94] : [0.94, 0.92, 0.88], g = golge(R, A.nx, A.ny);
        duvar.dort(a0[0], a0[1], a1[0], a1[1], A.z0, A.z1, g); duvar.dort(b0[0], b0[1], b1[0], b1[1], A.z0, A.z1, g); duvar.yatay([a0, b0, b1, a1], A.z1 - 0.006, [R[0] * 0.8, R[1] * 0.8, R[2] * 0.8]); duvar.yatay([a0, b0, b1, a1], A.z0 || 0.001, A.z0 ? [0.86, 0.86, 0.84] : [0.55, 0.45, 0.36]);
        if (A.z0 < 1) { carp.push([a0[0], a0[1], a1[0], a1[1]], [b0[0], b0[1], b1[0], b1[1]]); }
        if (A.tip === 'pencere') { const n = (A.n0 + A.n1) / 2, c0 = P(-w, n), c1 = P(w, n); saydam.dort(c0[0], c0[1], c1[0], c1[1], A.z0, A.z1, [0.45, 0.68, 0.88], 0.22); const say = Math.max(1, Math.round(A.w / 0.9)); for (let i = 0; i <= say; i++) { const v = P(-w + A.w * i / say, n); cizgi.cizgi(v[0], v[1], A.z0, v[0], v[1], A.z1, [0.25, 0.45, 0.65]); } for (const z of [A.z0 + 0.01, A.z1 - 0.01]) cizgi.cizgi(c0[0], c0[1], z, c1[0], c1[1], z, [0.25, 0.45, 0.65]); if (!(A.z0 < 0.1 && A.z1 > 1.9)) carp.push([c0[0], c0[1], c1[0], c1[1]]); } }

      // ---- duvar ve kolon gövdeleri (dışarıdan ve kuş bakışı görünüş)
      for (const g of (o.govde && o.govde.get(k.id)) || []) { const P = g.pts.map(yer), h = H - 0.15, R = g.k === 'k' ? [0.74, 0.75, 0.76] : [0.87, 0.85, 0.81]; for (let i = 0; i < P.length; i++) yuz(P[i], P[(i + 1) % P.length], h, R, null, !!g.elle, 0); if ((!g.halka && P.length <= 300) || g.delik) for (const p of g.delik ? delikli(P, g.delik.map(d => d.map(yer))) : ucgenle(P)) kapak.k(p.x, p.y, h + 0.02, g.k === 'k' ? [0.27, 0.32, 0.39] : [0.40, 0.44, 0.50]); }

      // ---- kapı ve pencere üstü: duvar çizgisi boşlukta kesiliyorsa boşluğun üstü (pencerede altı da) örülür ve duvarın üst yüzü kapanır
      { const GV = ((o.govde && o.govde.get(k.id)) || []).filter(g => !g.halka || g.delik).map(g => { const P = g.pts.map(yer); return { P, b: kutu(P), D: g.delik ? g.delik.map(d => d.map(yer)) : [] }; }), h = H - 0.15, R = [0.87, 0.85, 0.81], govdede = (x, y) => GV.some(g => x >= g.b.x0 && x <= g.b.x1 && y >= g.b.y0 && y <= g.b.y1 && icinde(x, y, g.P) && !g.D.some(d => icinde(x, y, d)));
        for (const A of acik) { if (!(A.z1 < h - 0.01) || !GV.length) continue; const n = (A.n0 + A.n1) / 2, P = (s, q) => [A.m.x + A.ux * s + A.nx * q, A.m.y + A.uy * s + A.ny * q], ic = s => govdede(...P(s, n)), N = Math.max(4, Math.ceil(A.w / 0.1)); let dolu = 0; for (let i = 0; i < N; i++) if (ic(((i + 0.5) / N - 0.5) * A.w)) dolu++; if (dolu > N * 0.5) continue; // gövde boşluktan geçiyor: üstü zaten dolu
          const uc = y => { for (let s = A.w / 2; s <= A.w / 2 + 0.4; s += 0.02) if (ic(y * s)) return y * s; return y * A.w / 2; }, s0 = uc(-1), s1 = uc(1), a0 = P(s0, A.n0), a1 = P(s0, A.n1), b0 = P(s1, A.n0), b1 = P(s1, A.n1); A.lento = { s0, s1 };
          for (const [z0, z1] of A.z0 > 0.05 ? [[0, A.z0], [A.z1, h]] : [[A.z1, h]]) { duvar.dort(a0[0], a0[1], b0[0], b0[1], z0, z1, golge(R, A.ux, A.uy)); duvar.dort(b1[0], b1[1], a1[0], a1[1], z0, z1, golge(R, -A.ux, -A.uy)); duvar.dort(a1[0], a1[1], a0[0], a0[1], z0, z1, golge(R, -A.nx, -A.ny)); duvar.dort(b0[0], b0[1], b1[0], b1[1], z0, z1, golge(R, A.nx, A.ny)); }
          for (const p of ucgenle([a0, b0, b1, a1].map(p => ({ x: p[0], y: p[1] })))) kapak.k(p.x, p.y, h + 0.02, [0.40, 0.44, 0.50]); } }

      // ---- giriş saçağı (markiz): bu katın döşemesi hizasında, dışarı uzanan tabla
      for (const M of (o.markiz && o.markiz.get(k.id)) || []) { const P = M.pts.map(yer); if (alan(P) < 0) P.reverse(); const T = ucgenle(P); for (const p of T) kapak.k(p.x, p.y, 0, [0.76, 0.78, 0.80]); for (const p of T) kapak.k(p.x, p.y, -0.15, [0.60, 0.62, 0.65]); for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; duvar.dort(a.x, a.y, b.x, b.y, -0.15, 0, golge([0.76, 0.78, 0.80], b.x - a.x, b.y - a.y)); cizgi.cizgi(a.x, a.y, 0, b.x, b.y, 0, KY); } }

      // ---- çatı: saçaktan eğimle yükselen yüzeyler, mahya ve dere çizgileri, bacalar, parapet. Çatı arasında yürünür.
      if (k.cati) { const C = k.cati, z0 = C.zk || 0, kt = C.kat || 1, RY = [[0.72, 0.36, 0.28], [0.78, 0.42, 0.32], [0.66, 0.32, 0.25], [0.82, 0.48, 0.38]], MH = [0.20, 0.10, 0.08], DR = [0.10, 0.35, 0.75]; const yz = []; let yi = 0;
        for (const b of C.bolum) { const P = b.P.map(yer); if (alan(P) < 0) P.reverse(); for (const p of delikli(P, zeminBos)) duvar.k(p.x, p.y, -0.012, [0.80, 0.79, 0.76]); for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length]; carp.push([a.x, a.y, c.x, c.y]); cizgi.cizgi(a.x, a.y, z0, c.x, c.y, z0, MH); }
          for (const y of (b.K && b.K.yuz) || []) { if (!y.pts || !y.n) continue; const a = yer(y.a), Z = p => z0 + Math.max(0, ((p.x - a.x) * y.n.x + (p.y - a.y) * y.n.y) * y.egim * kt), g = golge(RY[yi++ % 4], -y.n.y, y.n.x), Q = y.pts.map(yer); yz.push({ Q, Z }); for (const p of ucgenle(Q)) kapak.k(p.x, p.y, Z(p), g); }
          for (const l of (b.K && b.K.cizgi) || []) { const p = yer(l.a), q = yer(l.b), R = l.tur === 'dere' ? DR : MH; for (const e of [0.02, 0.04]) cizgi.cizgi(p.x, p.y, z0 + l.z0 * kt + e, q.x, q.y, z0 + l.z1 * kt + e, R); } if (!b.K) for (const p of ucgenle(P)) kapak.k(p.x, p.y, z0 + 0.02, [0.70, 0.72, 0.74]); }
        const zAt = p => { for (const y of yz) if (icinde(p.x, p.y, y.Q)) return y.Z(p); return z0; };
        for (const q of C.baca || []) { const P = q.pts.map(yer), zt = zAt(yer(q.c)) + 0.9; for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length]; duvar.dort(a.x, a.y, c.x, c.y, 0, zt, golge([0.86, 0.84, 0.80], c.x - a.x, c.y - a.y)); carp.push([a.x, a.y, c.x, c.y]); cizgi.cizgi(a.x, a.y, zt, c.x, c.y, zt, KY); } for (const p of ucgenle(P)) kapak.k(p.x, p.y, zt, [0.35, 0.37, 0.40]); }
        if (C.dis && (C.parapet || C.serit)) { const P = C.dis.map(yer); for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length]; duvar.dort(a.x, a.y, c.x, c.y, z0 - 0.3, z0 + 0.4, golge([0.87, 0.85, 0.81], c.x - a.x, c.y - a.y)); cizgi.cizgi(a.x, a.y, z0 + 0.4, c.x, c.y, z0 + 0.4, KY); } } }

      // ---- hiçbir odaya girmeyen yer
      for (const a of (o.artan && o.artan.get(k.id)) || []) { const c = a.kutu; if (!c) continue; const p = yer({ x: c.x0, y: c.y0 }), q = yer({ x: c.x1, y: c.y1 }), m = yer(a.ip), z = 0.05; saydam.yatay([[p.x, p.y], [q.x, p.y], [q.x, q.y], [p.x, q.y]], z, KIRMIZI, 0.5); for (const [u, v] of [[[p.x, p.y], [q.x, p.y]], [[q.x, p.y], [q.x, q.y]], [[q.x, q.y], [p.x, q.y]], [[p.x, q.y], [p.x, p.y]]]) { saydam.dort(u[0], u[1], v[0], v[1], 0, H - 0.1, KIRMIZI, 0.22); cizgi.cizgi(u[0], u[1], H - 0.1, v[0], v[1], H - 0.1, KIRMIZI); cizgi.cizgi(u[0], u[1], 0, u[0], u[1], H - 0.1, KIRMIZI); } bulgu.push({ tur: 'artan', x: m.x, y: m.y, a: a.a, near: a.near }); }

      // ---- çizimin kendi çizgileri yere serilir: okunmayan bir şey varsa yerde görünür
      let cizN = 0; if (o.cizim) { const D = o.cizim, u = D.k, X0 = B.x0 - 1.5, X1 = B.x1 + 1.5, Y0 = B.y0 - 1.5, Y1 = B.y1 + 1.5; for (const L of D.layers) { if (/OLCU|^DIM|AKS|TARAMA|HATCH/.test(buyuk(L.layer))) continue; const s = L.segs; for (let i = 0; i < s.length && cizN < 120000; i += 4) { const ax = (s[i] + D.ox) * u, ay = (s[i + 1] + D.oy) * u, bx = (s[i + 2] + D.ox) * u, by = (s[i + 3] + D.oy) * u; if (ax < X0 || ax > X1 || bx < X0 || bx > X1 || ay < Y0 || ay > Y1 || by < Y0 || by > Y1) continue; yerCizgi.cizgi(ax - OX, ay - OY, 0.012, bx - OX, by - OY, 0.012, [0.42, 0.44, 0.48]); cizN++; } } }

      // ---- bulguların metni ve oraya gidince durulacak yer
      for (const q of odalar) if (!q.bosluk && !q.balkon && !q.merdiven && !q.kapiN && !q.gecisN && q.alan > 1 && !cik.concat(alttan).some(m => m.bas.some(b => icinde((b[0].x + b[1].x + b[2].x) / 3, (b[0].y + b[1].y + b[2].y) / 3, q.P))) && !bulgu.some(v => v.tur === 'acik' && (v.oda === q || v.kom === q))) { const c = icNokta(q.P); bulgu.push({ tur: 'kapisiz', oda: q, x: c.x, y: c.y }); }
      if (MR.yok.has(k.id)) { const y = MR.yok.get(k.id), p = y.yer || (() => { const s = odalar.filter(q => !q.bosluk && !q.balkon).sort((p, q) => (/HOL|KORIDOR|GIRIS|MERDIVEN/.test(q.tr) ? 1 : 0) - (/HOL|KORIDOR|GIRIS|MERDIVEN/.test(p.tr) ? 1 : 0) || q.alan - p.alan)[0]; return s ? icNokta(s.P) : { x: 0, y: 0 }; })(); bulgu.push({ tur: 'merdiven', x: p.x, y: p.y, ustAd: y.ustAd }); }
      for (const z of (o.kolonYok && o.kolonYok.get(k.id)) || []) { const p = yer(z); bulgu.push({ tur: 'kolon', x: p.x, y: p.y, w: z.w, h: z.h, altAd: z.altAd, tip: z.tip }); saydam.dort(p.x - z.w / 2 - 0.06, p.y - z.h / 2 - 0.06, p.x + z.w / 2 + 0.06, p.y - z.h / 2 - 0.06, 0, H - 0.1, KIRMIZI, 0.45); saydam.dort(p.x - z.w / 2 - 0.06, p.y + z.h / 2 + 0.06, p.x + z.w / 2 + 0.06, p.y + z.h / 2 + 0.06, 0, H - 0.1, KIRMIZI, 0.45); saydam.dort(p.x - z.w / 2 - 0.06, p.y - z.h / 2 - 0.06, p.x - z.w / 2 - 0.06, p.y + z.h / 2 + 0.06, 0, H - 0.1, KIRMIZI, 0.45); saydam.dort(p.x + z.w / 2 + 0.06, p.y - z.h / 2 - 0.06, p.x + z.w / 2 + 0.06, p.y + z.h / 2 + 0.06, 0, H - 0.1, KIRMIZI, 0.45); }
      for (const v of bulgu) { v.kat = kat.length; v.onem = v.tur === 'merdiven' ? 2 : v.tur === 'kolon' ? 2 : v.tur === 'artan' ? 3 : v.tur === 'acik' ? (v.kom ? 1 : 2) : 0;
        v.metin = v.tur === 'merdiven' ? `${v.ustAd} katına çıkan merdiven bulunamadı` : v.tur === 'kolon' ? (v.tip === 'kaymis' ? `Kolon ${Math.round(v.w * 100)}/${Math.round(v.h * 100)} alttaki kolonun üstüne oturmuyor (${v.altAd})` : `Kolon ${Math.round(v.w * 100)}/${Math.round(v.h * 100)}: altındaki katta devamı yok (${v.altAd})`) : v.tur === 'artan' ? `Hiçbir odaya girmeyen ${fmt(v.a)} m²${v.near ? ` (${v.near} yanında)` : ''}` : v.tur === 'kapisiz' ? `${v.oda.ad}: kapısı bulunamadı` : v.kom ? `${v.oda.ad} ile ${v.kom.ad} arasında ${fmt(v.w)} m boyunca duvar çizgisi yok` : `${v.oda.ad}: ${fmt(v.w)} m boyunca duvar çizgisi yok`;
        if (v.tur === 'acik') { let p = null; for (const u of [2.4, 1.8, 1.2, 0.7, 0.4]) { const x = v.x - v.uy * u, y = v.y + v.ux * u; if (icinde(x, y, v.oda.P)) { p = { x, y }; break; } } v.dur = p || icNokta(v.oda.P); } else if (v.tur === 'kapisiz') v.dur = { x: v.x, y: v.y }; else if (v.tur === 'merdiven' || v.tur === 'kolon') { let p = null; for (let t = 0; t < 12 && !p; t++) for (const u of [2, 1.3, 0.8]) { const x = v.x + Math.cos(t * Math.PI / 6) * u, y = v.y + Math.sin(t * Math.PI / 6) * u, q = odaBul(x, y); if (q && !(q.r.ada || []).some(g => icinde(x, y, g.pts.map(yer)))) { p = { x, y }; break; } } if (p) v.dur = p; } }
      bulgu.sort((p, q) => q.onem - p.onem || (q.a || q.w || 0) - (p.a || p.w || 0));
      let bas = null; if (!odalar.length) { const c = icNokta(k.cati.bolum[0].P.map(yer)); bas = { x: c.x, y: c.y, yon: 0 }; } else { const s = odalar.filter(q => !q.bosluk && !q.balkon && !q.merdiven).sort((p, q) => (/ANTRE|HOL|GIRIS|KORIDOR/.test(q.tr) ? 1 : 0) - (/ANTRE|HOL|GIRIS|KORIDOR/.test(p.tr) ? 1 : 0) || q.kapiN - p.kapiN || q.alan - p.alan)[0] || odalar[0], c = icNokta(s.P); let en = -1, yon = 0; for (let i = 0; i < 24; i++) { const t = i * Math.PI / 12; let u = 0; while (u < 15 && icinde(c.x + Math.cos(t) * (u + 0.25), c.y + Math.sin(t) * (u + 0.25), s.P)) u += 0.25; if (u > en) { en = u; yon = t; } } bas = { x: c.x, y: c.y, yon }; }
      kat.push({ id: k.id, ad: k.ad, z: k.z, H, bagli: !!k.bagli, odalar, acik, carp, bulgu, bas, b: { x0: B.x0 - OX, y0: B.y0 - OY, x1: B.x1 - OX, y1: B.y1 - OY }, duvar: duvar.bitir(), saydam: saydam.bitir(), tavan: tavan.bitir(), kapak: kapak.bitir(), cizgi: cizgi.bitir(), yerCizgi: yerCizgi.bitir(), odaBul, cik, inen: [], blok: k.blok || '', govde: ((o.govde && o.govde.get(k.id)) || []).map(g => Object.assign({ k: g.k, halka: g.halka, P: g.pts.map(yer) }, g.delik ? { delik: g.delik.map(d => d.map(yer)) } : {})) });
    }
    merdivenBagla(kat, MR); disKur(kat);
    return kat;
  }
  /** Bütün bina görünüşü: katların arasındaki döşeme kalınlığı, üstü açık kalan yerin döşemesi (teras, düz çatı), balkon tablası ve cephe çizgileri. Yalnız dışarıdan bakarken çizilir. */
  function disKur(S) {
    const DOS = [0.76, 0.75, 0.72], UST = [0.80, 0.81, 0.82], KY = [0.30, 0.34, 0.40];
    for (const k of S) {
      k.D = k.H; if (!k.bagli) continue; const u = S.filter(q => q.bagli && q.z > k.z + 1.5 && (!q.blok || !k.blok || q.blok === k.blok)).sort((a, b) => a.z - b.z)[0]; if (u && u.z - k.z <= 1.6 * k.H) k.D = u.z - k.z;
      const t = new Tampon(), c = new Tampon(), D = k.D, bant = (P, z0, z1, r) => { if (z1 - z0 < 0.01) return; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if (Math.hypot(b.x - a.x, b.y - a.y) < 1e-3) continue; t.dort(a.x, a.y, b.x, b.y, z0, z1, golge(r, b.x - a.x, b.y - a.y)); } }, cevre = (P, z) => { for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; c.cizgi(a.x, a.y, z, b.x, b.y, z, KY); } };
      for (const q of k.odalar) { if (q.r.disTur === 'giris') continue; if (q.balkon) { bant(q.P, -0.15, 0, DOS); for (const p of ucgenle(q.P)) t.k(p.x, p.y, -0.15, DOS); cevre(q.P, -0.15); cevre(q.P, 1.05); continue; } bant(q.P, Math.min(q.h, k.H - 0.15), D, DOS); for (const p of ucgenle(q.P)) t.k(p.x, p.y, D - 0.004, UST); }
      for (const g of k.govde) { const P = g.P, n = P.length; bant(P, k.H - 0.15, D, DOS); cevre(P, D); cevre(P, 0); if ((!g.halka && n <= 300) || g.delik) for (const p of g.delik ? delikli(P, g.delik) : ucgenle(P)) t.k(p.x, p.y, D - 0.004, UST);
        for (let i = 0; i < n; i++) { const a = P[(i + n - 1) % n], b = P[i], d = P[(i + 1) % n], x = b.x - a.x, y = b.y - a.y, X = d.x - b.x, Y = d.y - b.y; if (Math.abs(x * Y - y * X) > 0.2 * Math.hypot(x, y) * Math.hypot(X, Y)) c.cizgi(b.x, b.y, 0, b.x, b.y, D, KY); } }
      k.dis = t.bitir(); k.disCizgi = c.bitir();
    }
  }
  /** Bütün binanın üst üste oturan katları ve kapladığı yer; tek kat varsa null. */
  function bina(S) {
    const L = S.filter(k => k.bagli); if (L.length < 2) return null; const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity };
    for (const k of L) { b.x0 = Math.min(b.x0, k.b.x0); b.y0 = Math.min(b.y0, k.b.y0); b.x1 = Math.max(b.x1, k.b.x1); b.y1 = Math.max(b.y1, k.b.y1); b.z0 = Math.min(b.z0, k.z); b.z1 = Math.max(b.z1, k.z + k.D); } return { L, b };
  }
  /** Dışarıdan bakarken verilen ışının ilk değdiği kat (sırası); değmiyorsa -1. o: göz, d: yön. */
  function katBul(S, o, d) {
    let en = -1, et = Infinity; S.forEach((k, i) => { if (!k.bagli) return; const z1 = k.z + k.D;
      for (const c of k.carp) { const ex = c[2] - c[0], ey = c[3] - c[1], D = d.x * ey - d.y * ex; if (Math.abs(D) < 1e-9) continue; const t = ((c[0] - o.x) * ey - (c[1] - o.y) * ex) / D, u = ((c[0] - o.x) * d.y - (c[1] - o.y) * d.x) / D; if (t <= 0 || t >= et || u < 0 || u > 1) continue; const z = o.z + d.z * t; if (z >= k.z - 0.15 && z <= z1) { et = t; en = i; } }
      if (d.z < -1e-6) { const t = (z1 - o.z) / d.z; if (t > 0 && t < et && k.odaBul(o.x + d.x * t, o.y + d.y * t)) { et = t; en = i; } } }); return en;
  }
  /** Hangi merdiven hangi kattan hangi kata çıkar. Kat planındaki merdiven o kattan bir üste gider; en üst kattaki, alttan gelen merdivendir.
   *  Alt katta yarım çizilmiş ya da bulunamamışsa üst katın planındaki merdiven kullanılır. Hiçbirinde yoksa kat "merdivensiz" yazılır. */
  function merdivenKur(o, od, cx, cy) {
    const cik = new Map(), alttan = new Map(), yok = new Map(), M = new Map(), YER = new Map(); const L = o.katlar.filter(k => (od.get(k.id) || []).length);
    for (const k of L) { const l = (o.merdivenler || []).filter(m => m.plan === k.id || m.plan === k.asil); let OX = k.ox + cx, OY = k.oy + cy; if (!k.bagli) { const b = kutu([].concat(...od.get(k.id).map(r => { const b = kutu(r.pts); return [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y1 }]; }))); OX = (b.x0 + b.x1) / 2; OY = (b.y0 + b.y1) / 2; } const yer = p => ({ x: p.x - OX, y: p.y - OY }); YER.set(k.id, { yer, OX, OY });
      M.set(k.id, l.map(m => ({ kay: m, n: m.n, m: yer(m.m), ciz: m.cizgi.map(q => ({ a: yer(q.a), b: yer(q.b) })), bas: m.basamak.map(b => b.map(yer)) }))); }
    const bag = L.filter(k => k.bagli).sort((a, b) => a.z - b.z), tam = (m, D) => { const n = Math.max(m.n, m.kay.yazili && m.n >= 0.5 * m.kay.yazili ? m.kay.yazili : 0); return D / n > 0.085 && D / n < 0.235; }, es = (a, b) => Math.hypot(a.m.x - b.m.x, a.m.y - b.m.y) < 2.2;
    // Üst döşemedeki boşluk: alttaki ilk basamakların üstünde baş yüksekliği (2 m) kalıyorsa, orada üst katın bir mahalli varsa ve üst planda o yere basamak çizilmemişse döşeme sürer; boşluk ondan sonra başlar.
    const ortulu = (s, u) => {
      const U = (M.get(u.id) || []).filter(q => es(s, q)); if (!U.length) return 0; const { yer, OX, OY } = YER.get(u.id), K = kutu(s.bas.flat()), oda = od.get(u.id).map(r => r.pts.map(yer)), C = [];
      for (const l of o.merCizgi || []) { const x0 = Math.min(l.a.x, l.b.x) - OX, x1 = Math.max(l.a.x, l.b.x) - OX, y0 = Math.min(l.a.y, l.b.y) - OY, y1 = Math.max(l.a.y, l.b.y) - OY; if (x1 > K.x0 && x0 < K.x1 && y1 > K.y0 && y0 < K.y1) C.push([yer(l.a), yer(l.b)]); }
      let i = 0; for (; i < s.bas.length - 1 && s.D - 0.15 - (i + 1) * s.r >= 2; i++) {
        const b = s.bas[i], p = b.reduce((t, q) => ({ x: t.x + q.x / b.length, y: t.y + q.y / b.length }), { x: 0, y: 0 }), ic = b.map(q => ({ x: p.x + 0.6 * (q.x - p.x), y: p.y + 0.6 * (q.y - p.y) })); // kenarı paylaşan çizgi sayılmasın diye basamağın içi
        if (!oda.some(P => icinde(p.x, p.y, P)) || U.some(q => q.bas.some(c => icinde(p.x, p.y, c)))) break;
        if (C.some(([a, c]) => { const n = Math.max(2, Math.ceil(Math.hypot(c.x - a.x, c.y - a.y) / 0.05)); for (let t = 0; t <= n; t++) if (icinde(a.x + (c.x - a.x) * t / n, a.y + (c.y - a.y) * t / n, ic)) return true; return false; })) break;
      } return i;
    };
    const kon = (k, m, D, u) => { const s = Object.assign({}, m, { D, r: D / m.n, ust: u ? u.id : null, k: k.id }); s.kutu = kutu(s.bas.flat()); const ilk = Math.max(m.kay && m.kay.bosIlk > 0 && m.kay.bosIlk < s.bas.length ? m.kay.bosIlk : 0, u ? ortulu(s, u) : 0); if (ilk) { s.bosBas = s.bas.slice(ilk); s.bosN = ilk; } if (!cik.has(k.id)) cik.set(k.id, []); cik.get(k.id).push(s); if (u) { if (!alttan.has(u.id)) alttan.set(u.id, []); alttan.get(u.id).push(s); } };
    bag.forEach((k, i) => { const u = bag[i + 1]; if (!u) return; const D = u.z - k.z, A = M.get(k.id), U = M.get(u.id), son = i + 2 === bag.length, l = []; if (!(D > 1.8 && D < 12) || (k.H > 1.8 && D > 1.6 * k.H && D - k.H > 1.8)) return; // arada okunmamış kat varsa merdiven aranmaz
     
      for (const m of A) { if (!m.kay.alttan && tam(m, D)) { l.push(m); continue; } const e = U.find(q => es(m, q) && !q.kay.alttan && tam(q, D)); if (e) l.push(e); }
      if (!l.length || son) for (const q of U) if ((q.kay.alttan || tam(q, D)) && !l.some(m => es(m, q)) && (q.kay.st || q.kay.no >= 3 || q.n >= 12)) l.push(q);
      if (l.length) { const n = Math.max(...l.map(m => m.n)); for (const m of l) if (m.n >= n * 0.5) kon(k, m, D, u); } else if (!/CATI/.test(buyuk(u.ad))) { const y = A.concat(U).sort((p, q) => q.n - p.n)[0]; yok.set(k.id, { ustAd: u.ad, yer: y && y.m }); } });
    for (const k of L) if (!k.bagli) { const D = k.H > 1.8 && k.H < 12 ? k.H : 3; for (const m of M.get(k.id)) if (tam(m, D)) kon(k, m, D, null); }
    return { cik, alttan, yok };
  }
  /** Yürürken gereken bilgiler: çıkış yolu, basamakların üstünden geçmeyen duvarlar, komşu katın sırası. */
  function merdivenBagla(S, MR) {
    const sira = new Map(S.map((k, i) => [k.id, i]));
    S.forEach((k, i) => k.cik.forEach((s, j) => { const o = s.ciz.map(l => ({ x: (l.a.x + l.b.x) / 2, y: (l.a.y + l.b.y) / 2 })), n = o.length, uz = (p, q, t) => { const L = Math.hypot(p.x - q.x, p.y - q.y) || 1; return { x: p.x + (p.x - q.x) / L * t, y: p.y + (p.y - q.y) / L * t }; };
      // yol: sahanlıkta köşeyi kesmesin diye basamakların ortasından geçer
      s.yol = [uz(o[0], o[1], 0.55)]; for (let q = 0; q < n; q++) { s.yol.push(o[q]); if (q < s.bas.length && Math.hypot(o[q + 1].x - o[q].x, o[q + 1].y - o[q].y) > 0.6) s.yol.push(icNokta(s.bas[q])); } s.yol.push(uz(o[n - 1], o[n - 2], 0.55));
      s.kat = i; s.j = j; s.ustSira = s.ust && sira.has(s.ust) ? sira.get(s.ust) : -1; const kes = (c, p, q) => { const f = (a, b, d) => (b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x), a = { x: c[0], y: c[1] }, b = { x: c[2], y: c[3] }; return f(a, b, p) * f(a, b, q) < 0 && f(p, q, a) * f(p, q, b) < 0; };
      const suz = C => C.filter(c => { for (let q = 0; q + 1 < s.yol.length; q++) if (kes(c, s.yol[q], s.yol[q + 1])) return false; return true; }); s.eng = [suz(k.carp), s.ustSira >= 0 ? suz(S[s.ustSira].carp) : suz(k.carp)];
      if (s.ustSira >= 0) S[s.ustSira].inen.push(s); }));
  }
  /** Çokgenin içinde, kenarlardan uzak bir nokta. */
  function icNokta(P) {
    const b = kutu(P); let en = null, eu = -1; const n = 14;
    for (let i = 1; i < n; i++) for (let j = 1; j < n; j++) { const x = b.x0 + (b.x1 - b.x0) * i / n, y = b.y0 + (b.y1 - b.y0) * j / n; if (!icinde(x, y, P)) continue; let u = Infinity; for (let k = 0; k < P.length && u > eu; k++) { const p = P[k], q = P[(k + 1) % P.length]; u = Math.min(u, parcaUz(x, y, p.x, p.y, q.x, q.y)); } if (u > eu) { eu = u; en = { x, y }; } }
    return en || P[0];
  }

  // ---------------- göz ve izdüşüm ----------------
  /** Göz: { x, y, z, yon, egim }; dönen matris WebGL sırasında (sütun sütun). */
  function matris(g, en, boy, fov, yakin) {
    const f = 1 / Math.tan(fov / 2), a = en / boy, N = yakin || 0.05, F = 900, cy = Math.cos(g.yon), sy = Math.sin(g.yon), ce = Math.cos(g.egim), se = Math.sin(g.egim);
    const ix = cy * ce, iy = sy * ce, iz = se, sx = sy, sY = -cy, ux = -cy * se, uy = -sy * se, uz = ce; // ileri, sağ, yukarı
    const V = [sx, ux, -ix, 0, sY, uy, -iy, 0, 0, uz, -iz, 0, -(sx * g.x + sY * g.y), -(ux * g.x + uy * g.y + uz * g.z), ix * g.x + iy * g.y + iz * g.z, 1];
    const P = [f / a, 0, 0, 0, 0, f, 0, 0, 0, 0, (F + N) / (N - F), -1, 0, 0, 2 * F * N / (N - F), 0];
    return carpim(P, V);
  }
  function carpim(A, B) { const C = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += A[k * 4 + j] * B[i * 4 + k]; C[i * 4 + j] = s; } return C; }
  const otele = (M, z) => { const C = new Float32Array(M); for (let i = 0; i < 4; i++) C[12 + i] = M[8 + i] * z + M[12 + i]; return C; };

  // ---------------- çizdiriciler: WebGL, olmazsa yazılımla ----------------
  function glCizdirici(cv) {
    const gl = cv.getContext('webgl', { antialias: true, alpha: false }) || cv.getContext('experimental-webgl'); if (!gl || !gl.createShader) return null;
    const derle = (t, s) => { const g = gl.createShader(t); gl.shaderSource(g, s); gl.compileShader(g); if (!gl.getShaderParameter(g, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(g)); return g; };
    const p = gl.createProgram(); gl.attachShader(p, derle(gl.VERTEX_SHADER, 'attribute vec3 p;attribute vec4 c;uniform mat4 M;varying vec4 v;varying float d;void main(){gl_Position=M*vec4(p,1.0);v=c;d=gl_Position.w;}'));
    gl.attachShader(p, derle(gl.FRAGMENT_SHADER, 'precision mediump float;varying vec4 v;varying float d;uniform vec4 s;void main(){float f=(1.0-exp(-max(d,0.0)*s.a))*0.8;gl_FragColor=vec4(mix(v.rgb,s.rgb,f),v.a);}'));
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); gl.useProgram(p);
    const ap = gl.getAttribLocation(p, 'p'), ac = gl.getAttribLocation(p, 'c'), uM = gl.getUniformLocation(p, 'M'), uS = gl.getUniformLocation(p, 's'), T = new Map(); gl.enableVertexAttribArray(ap); gl.enableVertexAttribArray(ac); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    const ciz = (a, tur) => { if (!a.length) return; let b = T.get(a); if (!b) { b = gl.createBuffer(); T.set(a, b); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); } else gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.vertexAttribPointer(ap, 3, gl.FLOAT, false, 28, 0); gl.vertexAttribPointer(ac, 4, gl.FLOAT, false, 28, 12); gl.drawArrays(tur, 0, a.length / 7); };
    return { tur: 'webgl', cv, ciz(L, sis) { gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(GOK[0], GOK[1], GOK[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.uniform4f(uS, GOK[0], GOK[1], GOK[2], sis);
      gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 1); for (const q of L) { gl.uniformMatrix4fv(uM, false, q.M); for (const a of q.dolu) ciz(a, gl.TRIANGLES); } gl.disable(gl.POLYGON_OFFSET_FILL);
      for (const q of L) { gl.uniformMatrix4fv(uM, false, q.M); for (const a of q.cizgi) ciz(a, gl.LINES); }
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); for (const q of L) { gl.uniformMatrix4fv(uM, false, q.M); for (const a of q.saydam) ciz(a, gl.TRIANGLES); } gl.depthMask(true); },
      sil() { T.forEach(b => gl.deleteBuffer(b)); T.clear(); } };
  }
  /** Ekran kartı kullanılamıyorsa aynı sahneyi işlemciyle çizer. h: { w, h, renk: Uint8ClampedArray, der: Float32Array } */
  function yazilimCiz(h, L, sis) {
    const W = h.w, Y = h.h, R = h.renk, Z = h.der, gk = GOK.map(v => v * 255); for (let i = 0; i < W * Y; i++) { R[i * 4] = gk[0]; R[i * 4 + 1] = gk[1]; R[i * 4 + 2] = gk[2]; R[i * 4 + 3] = 255; } Z.fill(0); const KIRP = 0.05;
    const nok = (k, iw, r, g, b, s, yaz) => { if (iw < (yaz === 2 ? Z[k] / (1.003 + 0.03 * Z[k]) : Z[k])) return; const f = (1 - Math.exp(-sis / iw)) * 0.8, t = 1 - f, j = k * 4; const u = (r * t + gk[0] * f), v = (g * t + gk[1] * f), m = (b * t + gk[2] * f); if (s >= 1) { R[j] = u; R[j + 1] = v; R[j + 2] = m; if (yaz === 1) Z[k] = iw; } else { R[j] = R[j] * (1 - s) + u * s; R[j + 1] = R[j + 1] * (1 - s) + v * s; R[j + 2] = R[j + 2] * (1 - s) + m * s; } };
    const uc = (M, a, i) => { const x = a[i], y = a[i + 1], z = a[i + 2]; return [M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[3] * x + M[7] * y + M[11] * z + M[15]]; }, ek = q => [(q[0] / q[2] + 1) * W / 2, (1 - q[1] / q[2]) * Y / 2, 1 / q[2]], ara = (p, q) => { const t = (KIRP - p[2]) / (q[2] - p[2]); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, KIRP]; };
    const ucgen = (A, B, C, r, g, b, s) => { const x0 = Math.max(0, Math.ceil(Math.min(A[0], B[0], C[0]) - 0.5)), x1 = Math.min(W - 1, Math.floor(Math.max(A[0], B[0], C[0]) - 0.5)), y0 = Math.max(0, Math.ceil(Math.min(A[1], B[1], C[1]) - 0.5)), y1 = Math.min(Y - 1, Math.floor(Math.max(A[1], B[1], C[1]) - 0.5)); if (x1 < x0 || y1 < y0) return; const D = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); if (Math.abs(D) < 1e-9) return;
      for (let y = y0; y <= y1; y++) { const py = y + 0.5; let sol = -Infinity, sag = Infinity; let atla = false; for (const [p, q] of [[A, B], [B, C], [C, A]]) { const e = D > 0 ? 1 : -1, ey = (q[1] - p[1]) * e, c = ((q[0] - p[0]) * (py - p[1]) * e) + ey * p[0]; if (Math.abs(ey) < 1e-12) { if (c < -1e-12) atla = true; continue; } const xk = c / ey; if (ey > 0) { if (xk < sag) sag = xk; } else if (xk > sol) sol = xk; } if (atla) continue;
        const i0 = Math.max(x0, Math.ceil(sol - 0.5)), i1 = Math.min(x1, Math.ceil(sag - 0.5) - 1); if (i1 < i0) continue; const w = x => { const px = x + 0.5, u = ((px - A[0]) * (C[1] - A[1]) - (py - A[1]) * (C[0] - A[0])) / D, v = ((B[0] - A[0]) * (py - A[1]) - (B[1] - A[1]) * (px - A[0])) / D; return A[2] + u * (B[2] - A[2]) + v * (C[2] - A[2]); }; let iw = w(i0); const di = i1 > i0 ? (w(i1) - iw) / (i1 - i0) : 0; for (let x = i0, k = y * W + i0; x <= i1; x++, k++, iw += di) nok(k, iw, r, g, b, s, 1); } };
    const dolu = (M, a) => { for (let i = 0; i + 20 < a.length; i += 21) { const P = [uc(M, a, i), uc(M, a, i + 7), uc(M, a, i + 14)], K = []; for (let k = 0; k < 3; k++) { const p = P[k], q = P[(k + 1) % 3]; if (p[2] >= KIRP) K.push(p); if ((p[2] >= KIRP) !== (q[2] >= KIRP)) K.push(ara(p, q)); } if (K.length < 3) continue; const E = K.map(ek), r = a[i + 3] * 255, g = a[i + 4] * 255, b = a[i + 5] * 255; for (let k = 1; k + 1 < E.length; k++) ucgen(E[0], E[k], E[k + 1], r, g, b, a[i + 6]); } };
    const cizgi = (M, a) => { for (let i = 0; i + 13 < a.length; i += 14) { let p = uc(M, a, i), q = uc(M, a, i + 7); if (p[2] < KIRP && q[2] < KIRP) continue; if (p[2] < KIRP) p = ara(p, q); else if (q[2] < KIRP) q = ara(q, p); const A = ek(p), B = ek(q); if ((A[0] < 0 && B[0] < 0) || (A[0] > W && B[0] > W) || (A[1] < 0 && B[1] < 0) || (A[1] > Y && B[1] > Y)) continue; const n = Math.ceil(Math.max(Math.abs(B[0] - A[0]), Math.abs(B[1] - A[1]))); if (n > 20000) continue; for (let t = 0; t <= n; t++) { const u = n ? t / n : 0, x = Math.floor(A[0] + (B[0] - A[0]) * u), y = Math.floor(A[1] + (B[1] - A[1]) * u); if (x < 0 || y < 0 || x >= W || y >= Y) continue; nok(y * W + x, A[2] + (B[2] - A[2]) * u, a[i + 3] * 255, a[i + 4] * 255, a[i + 5] * 255, 1, 2); } } };
    for (const q of L) for (const a of q.dolu) dolu(q.M, a); for (const q of L) for (const a of q.cizgi) cizgi(q.M, a); const ZZ = Z; for (const q of L) for (const a of q.saydam) dolu(q.M, a); return ZZ;
  }
  function yazilimCizdirici(cv) { const c = cv.getContext('2d'); if (!c || !c.createImageData) return null; const ara = cv.ownerDocument.createElement('canvas'), k = ara.getContext('2d'); let I = null, D = null;
    return { tur: 'yazilim', cv, ciz(L, sis) { const s = Math.min(1, 560 / cv.width), w = Math.max(2, Math.round(cv.width * s)), h = Math.max(2, Math.round(cv.height * s)); if (!I || I.width !== w || I.height !== h) { ara.width = w; ara.height = h; I = k.createImageData(w, h); D = new Float32Array(w * h); } yazilimCiz({ w, h, renk: I.data, der: D }, L, sis); k.putImageData(I, 0, 0); c.imageSmoothingEnabled = true; c.drawImage(ara, 0, 0, cv.width, cv.height); }, sil() {} }; }

  // ---------------- yürüyüş ----------------
  /** Duvardan geçmeden ilerler; çarpınca duvar boyunca kayar. */
  function yuru(kat, g, dx, dy, serbest) {
    const L = Math.hypot(dx, dy), n = Math.max(1, Math.ceil(L / 0.08)); let x = g.x, y = g.y;
    for (let i = 0; i < n; i++) { x += dx / n; y += dy / n; if (serbest) continue; for (let t = 0; t < 3; t++) { let it = false; for (const c of kat.carp) { if (Math.min(c[0], c[2]) > x + YARI || Math.max(c[0], c[2]) < x - YARI || Math.min(c[1], c[3]) > y + YARI || Math.max(c[1], c[3]) < y - YARI) continue; const ux = c[2] - c[0], uy = c[3] - c[1], l = ux * ux + uy * uy; let s = l ? ((x - c[0]) * ux + (y - c[1]) * uy) / l : 0; s = s < 0 ? 0 : s > 1 ? 1 : s; const ex = x - c[0] - s * ux, ey = y - c[1] - s * uy, u = Math.hypot(ex, ey); if (u >= YARI || u < 1e-9) continue; x += ex / u * (YARI - u); y += ey / u * (YARI - u); it = true; } if (!it) break; } }
    // ince duvarın öbür yanına itilme: yol bir duvarı kesiyorsa yerinde kal
    if (!serbest) for (const c of kat.carp) { const a = (c[2] - c[0]) * (g.y - c[1]) - (c[3] - c[1]) * (g.x - c[0]), b = (c[2] - c[0]) * (y - c[1]) - (c[3] - c[1]) * (x - c[0]); if (a * b >= 0) continue; const d = (x - g.x) * (c[1] - g.y) - (y - g.y) * (c[0] - g.x), e = (x - g.x) * (c[3] - g.y) - (y - g.y) * (c[2] - g.x); if (d * e < 0) return { x: g.x, y: g.y }; }
    return { x, y };
  }
  const basamaklar = (s, x, y) => { const b = s.kutu, l = []; if (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1) return l; s.bas.forEach((P, i) => { if (icinde(x, y, P)) l.push(i); }); return l; };
  /** Merdivenli yürüyüş. q: { x, y, kat, mer: null | { k, j, i } }. İlk basamağa basınca çıkılır, alttan gelen merdivenin son basamağından inilir;
   *  merdiven boşluğuna düşülmez, basamağın yanından çıkılmaz. */
  function adimla(S, q, dx, dy, serbest) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.08)); let s = { x: q.x, y: q.y, kat: q.kat, mer: q.mer || null };
    for (let i = 0; i < n; i++) { const t = tekAdim(S, s, dx / n, dy / n, serbest) || tekAdim(S, s, dx / n, 0, serbest) || tekAdim(S, s, 0, dy / n, serbest); if (!t) break; s = t; }
    return s;
  }
  function tekAdim(S, q, dx, dy, serbest) {
    if (!dx && !dy) return null;
    if (q.mer) { const s = S[q.mer.k].cik[q.mer.j], N = s.bas.length, y = yuru({ carp: s.eng[q.mer.i < N / 2 ? 0 : 1] }, q, dx, dy, serbest), l = basamaklar(s, y.x, y.y).filter(i => Math.abs(i - q.mer.i) <= 2).sort((a, b) => Math.abs(a - q.mer.i) - Math.abs(b - q.mer.i));
      if (l.length) return { x: y.x, y: y.y, kat: s.ustSira >= 0 && l[0] >= N / 2 ? s.ustSira : s.kat, mer: { k: q.mer.k, j: q.mer.j, i: l[0] } };
      if (q.mer.i <= 1) return { x: y.x, y: y.y, kat: s.kat, mer: null }; if (q.mer.i >= N - 2 && s.ustSira >= 0) return { x: y.x, y: y.y, kat: s.ustSira, mer: null }; return null; }
    const K = S[q.kat], y = yuru(K, q, dx, dy, serbest), yer = (x, z) => { let en = 0; for (const s of K.cik || []) { const l = basamaklar(s, x, z); if (!l.length) continue; const i = Math.min(...l); if (i <= 1) return { k: s.kat, j: s.j, i }; if ((i + 1) * s.r < 1.9) en = 1; } for (const s of K.inen || []) { const l = basamaklar(s, x, z).filter(i => i >= (s.bosN || 0)); if (!l.length) continue; /* üstü döşemeyle örtülü ilk basamaklar */ const i = Math.max(...l); if (i >= s.bas.length - 2) return { k: s.kat, j: s.j, i }; en = 1; } return en; };
    const m = yer(y.x, y.y); if (m === 1 && !serbest && yer(q.x, q.y) !== 1) return null; return { x: y.x, y: y.y, kat: q.kat, mer: m === 1 || !m ? null : m };
  }
  /** Ayağın bastığı yükseklik. */
  const zemin = (S, q) => { if (!q.mer) return S[q.kat].z; const s = S[q.mer.k].cik[q.mer.j]; return S[q.mer.k].z + (q.mer.i + 1) * s.r; };
  /** Merdiven yolunda t metre ilerideki yer. */
  function yolda(s, t) {
    const P = s.yol; let i = 0, u = t; while (i + 2 < P.length) { const L = Math.hypot(P[i + 1].x - P[i].x, P[i + 1].y - P[i].y); if (u <= L) break; u -= L; i++; }
    const a = P[i], b = P[i + 1], L = Math.hypot(b.x - a.x, b.y - a.y) || 1, x = a.x + (b.x - a.x) * u / L, y = a.y + (b.y - a.y) * u / L; return { x, y, yon: Math.atan2(b.y - a.y, b.x - a.x), i };
  }
  const yolBoyu = s => { let t = 0; for (let i = 0; i + 1 < s.yol.length; i++) t += Math.hypot(s.yol[i + 1].x - s.yol[i].x, s.yol[i + 1].y - s.yol[i].y); return t; };
  /** Bu karede çizilecekler. kip: 'yuru' ya da 'kus'. */
  function kare(S, kat, kip, g, en, boy, fov) {
    const M = matris(g, en, boy, fov, kip === 'yuru' ? 0.05 : 0.5), K = S[kat], L = [], tum = kip === 'bina' ? bina(S) : null, b = tum ? tum.b : K.b, G = tum ? 400 : 80, yer = kare.yer || (kare.yer = new Map()); let z = tum ? tum.b.z0 : K.z; if (!tum && K.bagli) for (const k of S) if (k.bagli) z = Math.min(z, k.z); const yk = [b.x0, b.x1, b.y0, b.y1, G].map(v => v.toFixed(1)).join(); if (!yer.has(yk)) { yer.clear(); const t = new Tampon(); t.yatay([[b.x0 - G, b.y0 - G], [b.x1 + G, b.y0 - G], [b.x1 + G, b.y1 + G], [b.x0 - G, b.y1 + G]], 0, [0.62, 0.68, 0.56]); yer.set(yk, t.bitir()); }
    L.push({ M: otele(M, z - 0.06), dolu: [yer.get(yk)], cizgi: [], saydam: [] });
    if (tum) { for (const k of tum.L) L.push({ M: otele(M, k.z), dolu: [k.duvar, k.kapak, k.dis], cizgi: [k.cizgi, k.disCizgi], saydam: [k.saydam] }); return { L, M }; }
    S.forEach((k, i) => { if (i !== kat && !(K.bagli && k.bagli && k.z <= K.z + (kip === 'yuru' ? 1e9 : 0.01))) return; const q = otele(M, k.z), ben = i === kat; L.push({ M: q, dolu: kip === 'yuru' || !ben ? [k.duvar, k.kapak, k.tavan] : [k.duvar, k.kapak], cizgi: [k.cizgi, k.yerCizgi], saydam: ben || kip === 'kus' ? [k.saydam] : [] }); });
    return { L, M };
  }

  /** Metraj modelinden gezinti girdisi. o: { draw: { ox, oy, k, layers }, kapiH, penH, ad: r → ad, h: r → net yükseklik, fmt } */
  function veri(m, o) {
    o = o || {}; const bir = m.birlesik ? new Map(m.birlesik.kat.map(k => [k.id, k])) : new Map(), P = (m.plans || []).filter(p => p.rooms && p.rooms.length);
    // tek paftaya birden çok kat çizilmişse (1. ve 2. kat planı) öbür katlar aynı çizimin kopyasıdır: asıl katla aynı yere, kendi kotuna oturur
    for (const p of P) { if (!p.kopyaOf || bir.has(p.id)) continue; const a = (m.plans || []).find(q => q.id === p.kopyaOf); if (!a) continue; if (!bir.has(a.id)) bir.set(a.id, { id: a.id, bagli: true, ox: 0, oy: 0, kot: a.kot }); const b = bir.get(a.id); bir.set(p.id, Object.assign({}, b, { id: p.id, kot: Number.isFinite(b.kot) && Number.isFinite(p.kot) && Number.isFinite(a.kot) && p.kot > a.kot + 1.8 ? b.kot + p.kot - a.kot : Number.isFinite(b.kot) ? b.kot : NaN })); }
    const govde = new Map(), artan = new Map(); ((m.closure && m.closure.plans) || []).forEach(q => { if (q.govde) govde.set(q.id, q.govde); }); P.forEach(p => { if (p.kopyaOf && !govde.has(p.id) && govde.has(p.kopyaOf)) govde.set(p.id, govde.get(p.kopyaOf)); }); P.forEach(p => { if (p.disKontrol && p.disKontrol.artan && p.disKontrol.artan.length) artan.set(p.id, p.disKontrol.artan); });
    // elle eklenen duvarlar da gövdedir: köşede birleşen uç, köşe dolsun diye yarım kalınlık uzar
    { const E = (m.walls || []).filter(w => w.elle && w.len > 0.05), deg = (p, w) => E.some(q => q !== w && q.plan === w.plan && [q.a, q.b].some(c => Math.hypot(c.x - p.x, c.y - p.y) < 0.02));
      for (const w of E) { const ux = (w.b.x - w.a.x) / w.len, uy = (w.b.y - w.a.y) / w.len, h = w.t / 2, s = deg(w.a, w) ? h : 0, u = deg(w.b, w) ? h : 0, A = { x: w.a.x - ux * s, y: w.a.y - uy * s }, B = { x: w.b.x + ux * u, y: w.b.y + uy * u };
        govde.set(w.plan, (govde.get(w.plan) || []).concat([{ k: 'd', elle: true, pts: [{ x: A.x + uy * h, y: A.y - ux * h }, { x: B.x + uy * h, y: B.y - ux * h }, { x: B.x - uy * h, y: B.y + ux * h }, { x: A.x - uy * h, y: A.y + ux * h }] }])); } }
    const bagN = P.filter(p => { const b = bir.get(p.id); return b && b.bagli; }).length, kot = p => { const b = bir.get(p.id), v = b && Number.isFinite(b.kot) ? b.kot : p.kot; return Number.isFinite(v) ? v : null; };
    const sira = P.slice().sort((a, b) => (kot(a) === null ? 1e6 : kot(a)) - (kot(b) === null ? 1e6 : kot(b))); const ust = new Map(), sonu = bl => { let e = null; for (const [k, q] of ust) if ((!bl || !k || k === bl) && (!e || q.v > e.v)) e = q; return e; }; // her blok kendi katları üstünde yükselir, ortak kat hepsinin altındadır
    const katlar = sira.map(p => { const b = bir.get(p.id), bagli = !!(b && b.bagli) && bagN > 1, H = p.H > 1.8 ? p.H : 3, bl = b && b.blok || '', o1 = sonu(bl); let v = kot(p); if (v === null || (bagli && o1 && v < o1.v + 1.8)) v = o1 ? o1.z : 0; if (bagli) ust.set(bl, { v, z: v + H }); return { id: p.id, asil: p.kopyaOf || '', ad: p.name, z: v, H, ox: b ? b.ox || 0 : 0, oy: b ? b.oy || 0 : 0, blok: bl, bagli }; });
    if (!katlar.length && m.rooms.length) katlar.push({ id: m.rooms[0].plan, ad: 'Plan', z: 0, H: 3, ox: 0, oy: 0, bagli: false });
    // çatı: planı olan kendi katının üstüne, planı ayrı duran ya da tahmin edilen en üst katın üstüne oturur
    { const L = (m.cati || []).filter(c => c.bolum && c.bolum.length), ust = katlar.length ? katlar.reduce((a, b) => (b.bagli || !a.bagli) && b.z >= a.z ? b : a) : null, orta = Q => { const b = kutu(Q); return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }; };
      for (const c of L) { const kt = o.catiEgim > 0 && c.egim > 0 ? o.catiEgim / c.egim : 1, duz = o.catiEgim === 0, veriC = Object.assign({}, c, { kat: kt }, duz ? { bolum: c.bolum.map(b => ({ P: b.P })) } : {}), k = !c.tahmin && katlar.find(q => q.id === c.id); if (k) { const alt = k.bagli ? null : katlar.filter(q => q !== k && q.bagli).sort((p, q) => q.z - p.z)[0]; // kolonu olmayan çatı planı üst üste oturtulamamışsa dış hattından ortalanır
          if (alt) { const R = m.rooms.filter(r => r.plan === alt.id && r.pts), g = q => { const u = kutu([].concat(...q)); return [u.x1 - u.x0, u.y1 - u.y0]; }, [w1, h1] = g(R.map(r => r.pts)), [w2, h2] = g(c.bolum.map(b => b.P)); if (w2 > 0.8 * w1 && w2 < 1.4 * w1 && h2 > 0.8 * h1 && h2 < 1.4 * h1) { const a = orta([].concat(...R.map(r => r.pts))), b = orta([].concat(...c.bolum.map(b => b.P))); k.ox = alt.ox + b.x - a.x; k.oy = alt.oy + b.y - a.y; k.bagli = true; if (!(k.z > alt.z + 1.8)) k.z = alt.z + alt.H; } }
          k.cati = Object.assign(veriC, { zk: Number.isFinite(c.sacakKot) && Math.abs(c.sacakKot - k.z) < 1.5 ? c.sacakKot - k.z : 0 }); continue; } if (!ust || ust.cati) continue;
        let ox = ust.ox, oy = ust.oy; if (!c.tahmin) { const R = m.rooms.filter(r => r.plan === ust.id && r.pts), a = orta([].concat(...R.map(r => r.pts))), b = orta([].concat(...c.bolum.map(b => b.P))); ox = ust.ox + b.x - a.x; oy = ust.oy + b.y - a.y; const g = q => { const u = kutu([].concat(...q)); return [u.x1 - u.x0, u.y1 - u.y0]; }, [w1, h1] = g(R.map(r => r.pts)), [w2, h2] = g(c.bolum.map(b => b.P)); if (w2 < 0.6 * w1 || w2 > 1.7 * w1 || h2 < 0.6 * h1 || h2 > 1.7 * h1) continue; }
        ust.bagli = true; katlar.push({ id: 'cati:' + c.id, asil: '', ad: 'Çatı' + (c.tahmin ? ' (tahmin)' : ''), z: ust.z + ust.H, H: Math.max(2, (c.hMax || 0) * kt + 0.3), ox, oy, bagli: true, cati: veriC }); break; } }
    const odalar = m.rooms.filter(r => !r.off).map(r => Object.assign({}, r, { ad: o.ad ? o.ad(r) : r.autoName, h: o.h ? o.h(r) : 0 }));
    // altında devamı olmayan ya da kaymış kolonlar 3 boyutluda da kırmızı durur
    const kolonYok = new Map(); if (m.birlesik) for (const b of m.birlesik.bulgu || []) { if (!/^kolon-(altsiz|kaymis)$/.test(b.tip) || !(b.yer || []).length) continue; const L = m.birlesik.kat, i = L.findIndex(k => k.ad === b.kat && (!b.katId || k.id === b.katId)); if (i < 0) continue; const alt = b.altAd ? { ad: b.altAd } : L.slice(0, i).filter(k => k.bagli).pop(); if (!kolonYok.has(L[i].id)) kolonYok.set(L[i].id, []); for (const y of b.yer.slice(0, 40)) kolonYok.get(L[i].id).push({ x: y.x, y: y.y, w: y.w || 0.4, h: y.h || 0.4, altAd: alt ? alt.ad : '', tip: b.tip.slice(6) }); }
    const markiz = new Map(); for (const q of (m.gezgin && m.gezgin.markiz) || []) { if (!markiz.has(q.plan)) markiz.set(q.plan, []); markiz.get(q.plan).push(q); }
    return { merdivenler: m.merdivenler || [], merCizgi: m.merCizgi || [], markiz, kolonYok, katlar, odalar, kapilar: m.doors || [], pencereler: m.windows || [], govde, artan, cizim: o.draw || null, kapiH: o.kapiH, penH: o.penH, fmt: o.fmt, enAlt: Math.min(...katlar.map(k => k.z)) };
  }

  // ---------------- ekran: düğmeler, sürükleme, tam ekran, küçük harita ----------------
  const css = r => 'rgb(' + r.map(v => Math.round(v * 255)).join(',') + ')';
  /** Gezintiyi verilen kutuya kurar. S: sahne() çıktısı; ayar: { fmt, esc, kat, goz, bitti } */
  function kur(kok, S, ayar) {
    ayar = ayar || {}; const fmt = ayar.fmt || (v => v.toFixed(2)), cev = ayar.t || (s => s), esc = ayar.esc || (s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';')), D = kok.ownerDocument, W = D.defaultView || root;
    const hata = [].concat(...S.map(k => k.bulgu)), agir = hata.filter(b => b.onem > 0), BN = bina(S);
    kok.innerHTML = `<div class="gez-sahne" tabindex="0" role="application" aria-label="3 boyutlu gezinti">
      <canvas class="gez-gl"></canvas><canvas class="gez-yazi"></canvas>
      <div class="gez-bar"><select class="gez-kat" aria-label="Kat"${S.length < 2 ? ' hidden' : ''}>${BN ? '<option value="b">Bütün bina</option>' : ''}${S.map((k, i) => `<option value="${i}">${esc(k.ad)}</option>`).join('')}</select>
        <button type="button" data-gez="kip">Kuş bakışı</button><button type="button" data-gez="hata"${agir.length ? '' : ' hidden'}>Hatalı yere git</button><button type="button" data-gez="cik" hidden>Üst kata çık</button><button type="button" data-gez="in" hidden>Alt kata in</button><button type="button" data-gez="gecir" aria-pressed="false">Duvardan geç</button><button type="button" data-gez="tam">Tam ekran</button></div>
      <div class="gez-bilgi" aria-live="polite"></div><canvas class="gez-harita" width="320" height="240" title="Küçük plan: dokunduğunuz yere gidersiniz"></canvas>
      <div class="gez-tus" aria-label="Yürüme düğmeleri"><button type="button" data-yon="sol" aria-label="Sola dön">↶</button><button type="button" data-yon="ileri" aria-label="İleri yürü">▲</button><button type="button" data-yon="sag" aria-label="Sağa dön">↷</button><button type="button" data-yon="geri" aria-label="Geri yürü">▼</button></div></div>
      <p class="hint gez-yardim">Sürükleyerek etrafa bakın, yere dokunarak oraya yürüyün. Merdivene doğru yürüyünce basamaklardan üst kata çıkar, alt kata inersiniz. Kuş bakışında bina dışarıdan görünür; bir kata dokununca o katın içi açılır. Klavyede ok tuşları ya da W A S D ile yürünür. Yerdeki ince çizgiler çizimin kendi çizgileridir.</p>
      <div class="gez-liste"></div>`;
    const sh = kok.querySelector('.gez-sahne'), yz = kok.querySelector('.gez-yazi'), bil = kok.querySelector('.gez-bilgi'), hr = kok.querySelector('.gez-harita'), ks = kok.querySelector('.gez-kat'), dug = a => kok.querySelector('[data-gez="' + a + '"]');
    let cv = kok.querySelector('.gez-gl'), ciz = null, kat = 0, kip = 'yuru', tum = !!BN, sonKus = false, gecir = false, kirli = true, canli = true, son = 0, hedef = null, oto = null, hi = -1, buOda = null, en = 0, boy = 0; const tus = new Set();
    const g = { x: 0, y: 0, z: 0, yon: 0, egim: -0.05, mer: null }, kus = { x: 0, y: 0, yon: Math.PI / 2, egim: -0.95, u: 30, z: 0 }, FOV = 1.25, dis = () => kip === 'kus' && tum, acisi = () => dis() ? 0.75 : FOV; // dis(): bütün binaya dışarıdan bakılıyor
    const taze = () => { const y = D.createElement('canvas'); y.className = 'gez-gl'; cv.replaceWith(y); cv = y; };
    const cizdirici = yazilim => { if (ciz) ciz.sil(); ciz = null; if (!yazilim) { try { ciz = glCizdirici(cv); } catch (e) { ciz = null; } if (!ciz) taze(); } if (!ciz) ciz = yazilimCizdirici(cv); if (ciz && ciz.tur === 'webgl') cv.addEventListener('webglcontextlost', e => { e.preventDefault(); if (!canli) return; ciz = null; taze(); cizdirici(false); en = 0; olc(); }); };
    const olc = () => { const w = sh.clientWidth || 640, h = sh.clientHeight || 420, o = Math.min(2, W.devicePixelRatio || 1); if (w === en && h === boy) return; en = w; boy = h; for (const c of [cv, yz]) { c.width = Math.round(w * o); c.height = Math.round(h * o); } kirli = true; iste(); };
    const goz = () => kip === 'yuru' ? { x: g.x, y: g.y, z: g.z + GOZ, yon: g.yon, egim: g.egim } : { x: kus.x - Math.cos(kus.yon) * Math.cos(kus.egim) * kus.u, y: kus.y - Math.sin(kus.yon) * Math.cos(kus.egim) * kus.u, z: kus.z - Math.sin(kus.egim) * kus.u, yon: kus.yon, egim: kus.egim };
    const kusla = () => { if (dis()) { const b = BN.b, a = Math.min(acisi() / 2, Math.atan(Math.tan(acisi() / 2) * en / Math.max(1, boy))); kus.x = (b.x0 + b.x1) / 2; kus.y = (b.y0 + b.y1) / 2; kus.z = (b.z0 + b.z1) / 2; kus.u = Math.min(300, Math.max(12, Math.hypot(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0) / 2 / Math.sin(a) * 0.95)); return; }
      const b = S[kat].b; kus.z = S[kat].z + 1; kus.x = (b.x0 + b.x1) / 2; kus.y = (b.y0 + b.y1) / 2; kus.u = Math.max(8, Math.max((b.x1 - b.x0) / Math.max(0.8, en / Math.max(1, boy)), b.y1 - b.y0) * 1.05); };
    const katYaz = k => { if (k === kat) return; kat = k; ks.value = dis() ? 'b' : String(k); kusla(); buOda = null; bil.dataset.kip = ''; merDug(); }, merDug = () => { dug('cik').hidden = !S[kat].cik.some(s => s.ustSira >= 0); dug('in').hidden = !S[kat].inen.length; };
    const git = (k, p) => { oto = null; if (k !== kat) katYaz(k); if (p || !g.mer || g.mer.k !== k) { g.mer = null; g.z = S[k].z; } if (p) { g.x = p.x; g.y = p.y; if (p.yon !== undefined) g.yon = p.yon; g.egim = p.egim === undefined ? -0.08 : p.egim; } hedef = null; kirli = true; iste(); };
    const kipSec = (k, t) => { kip = k; if (t !== undefined) tum = !!(t && BN); if (k === 'kus' && dis() !== sonKus) { sonKus = dis(); kus.yon = dis() ? 2.1 : Math.PI / 2; kus.egim = dis() ? -0.4 : -0.95; } sh.classList.toggle('tum', dis()); ks.value = dis() ? 'b' : String(kat); const b = dug('kip'); b.textContent = k === 'yuru' ? 'Kuş bakışı' : 'İçinde yürü'; sh.classList.toggle('kus', k === 'kus'); if (k === 'kus') kusla(); hedef = null; kirli = true; iste(); };
    const hatayaGit = i => { const b = hata[i]; if (!b) return; hi = i; if (b.dur) { git(b.kat, { x: b.dur.x, y: b.dur.y, yon: b.tur === 'kapisiz' ? g.yon : Math.atan2(b.y - b.dur.y, b.x - b.dur.x) }); if (kip !== 'yuru') kipSec('yuru'); } else { git(b.kat, null); kipSec('kus', false); kus.x = b.x; kus.y = b.y; kus.u = 9; } kok.querySelectorAll('.gez-liste [data-hata]').forEach(e => e.classList.toggle('secili', +e.dataset.hata === i)); };

    // ---- izdüşüm: yazılar ve dokunma
    const ekrana = (M, x, y, z) => { const w = M[3] * x + M[7] * y + M[11] * z + M[15]; if (w < 0.2) return null; return { x: ((M[0] * x + M[4] * y + M[8] * z + M[12]) / w + 1) * en / 2, y: (1 - (M[1] * x + M[5] * y + M[9] * z + M[13]) / w) * boy / 2, w }; };
    const yere = (px, py) => { const q = goz(), f = Math.tan(acisi() / 2), a = (px / en * 2 - 1) * f * en / boy, b = (1 - py / boy * 2) * f, cy = Math.cos(q.yon), sy = Math.sin(q.yon), ce = Math.cos(q.egim), se = Math.sin(q.egim), dx = cy * ce + sy * a - cy * se * b, dy = sy * ce - cy * a - sy * se * b, dz = se + ce * b, z = (kip === 'yuru' ? g.z : S[kat].z) - q.z; if (dis()) return { k: katBul(S, q, { x: dx, y: dy, z: dz }) }; if (dz > -1e-3) return null; const t = z / dz; return { x: q.x + dx * t, y: q.y + dy * t, u: t * Math.hypot(dx, dy) }; };
    function yazilar(M) {
      const c = yz.getContext('2d'); if (!c || !c.clearRect) return; const o = yz.width / Math.max(1, en); c.setTransform(o, 0, 0, o, 0, 0); c.clearRect(0, 0, en, boy); c.textAlign = 'center'; c.textBaseline = 'middle'; const K = S[kat], dolu = [];
      const etiket = (x, y, t, r, bg, b) => { c.font = (b ? '600 ' : '') + '12px system-ui, sans-serif'; const w = (c.measureText(t).width || t.length * 6) + 10, k = { x0: x - w / 2, x1: x + w / 2, y0: y - 9, y1: y + 9 }; if (k.x1 < 0 || k.x0 > en || k.y1 < 0 || k.y0 > boy || dolu.some(d => d.x0 < k.x1 && d.x1 > k.x0 && d.y0 < k.y1 && d.y1 > k.y0)) return; dolu.push(k); c.fillStyle = bg; c.fillRect(k.x0, k.y0, w, 18); c.fillStyle = r; c.fillText(t, x, y + 0.5); };
      if (dis()) { const b = BN.b; for (const k of BN.L.slice().sort((p, q) => q.z - p.z)) { let e = null; for (const [x, y] of [[k.b.x0, k.b.y0], [k.b.x1, k.b.y0], [k.b.x1, k.b.y1], [k.b.x0, k.b.y1]]) { const p = ekrana(M, x, y, k.z + k.D / 2); if (p && (!e || p.x > e.x)) e = p; } if (!e) continue; const h = k.bulgu.some(v => v.onem > 1), t = k.ad.replace(/\s+plan(ı|i|ları|lari)?$/i, '') || k.ad, w = t.length * 3.5 + 14; etiket(Math.min(en - w, e.x + w), e.y, t, h ? '#fff' : '#12324f', h ? '#c81e1e' : 'rgba(255,255,255,.9)', true); } return; }
      for (const b of K.bulgu) if (b.onem) { const p = ekrana(M, b.x, b.y, K.z + (kip === 'kus' ? 0.4 : 1.5)); if (p && (kip === 'kus' || p.w < 18)) etiket(p.x, p.y, cev(b.tur === 'merdiven' ? 'Merdiven yok' : b.tur === 'kolon' ? 'Kolonun altı boş' : b.tur === 'artan' ? `Eksik? ${fmt(b.a)} m²` : `Duvar yok ${fmt(b.w)} m`), '#fff', b.onem > 1 ? '#c81e1e' : '#b45309', true); }
      if (kip === 'kus') for (const q of K.odalar.slice().sort((a, b) => b.alan - a.alan)) { if (!q.ic) q.ic = icNokta(q.P); const p = ekrana(M, q.ic.x, q.ic.y, K.z + 0.1); if (p) etiket(p.x, p.y, q.ad + ' ' + fmt(q.alan), '#12324f', 'rgba(255,255,255,.82)'); }
    }
    function harita() {
      const c = hr.getContext('2d'); if (!c || !c.beginPath) return; const K = S[kat], b = K.b, w = hr.width, h = hr.height, s = Math.min((w - 16) / (b.x1 - b.x0), (h - 16) / (b.y1 - b.y0)), X = x => w / 2 + (x - (b.x0 + b.x1) / 2) * s, Y = y => h / 2 - (y - (b.y0 + b.y1) / 2) * s; hr.donus = { s, w, h, b }; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.92)'; c.fillRect(0, 0, w, h);
      const yol = P => { c.beginPath(); P.forEach((p, i) => i ? c.lineTo(X(p.x), Y(p.y)) : c.moveTo(X(p.x), Y(p.y))); c.closePath(); }; for (const q of K.odalar) { yol(q.P); c.fillStyle = css(q.renk); c.fill(); c.strokeStyle = '#334155'; c.lineWidth = q === buOda ? 3 : 1; c.stroke(); }
      c.lineWidth = 1; c.strokeStyle = '#7c5a32'; for (const m of K.cik.concat(K.inen)) for (const l of m.ciz) { c.beginPath(); c.moveTo(X(l.a.x), Y(l.a.y)); c.lineTo(X(l.b.x), Y(l.b.y)); c.stroke(); }
      for (const v of K.bulgu) if (v.onem) { c.beginPath(); c.arc(X(v.x), Y(v.y), 6, 0, 7); c.fillStyle = v.onem > 1 ? '#dc2626' : '#ea580c'; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke(); }
      if (kip === 'yuru') { const x = X(g.x), y = Y(g.y), t = -g.yon; c.save(); c.translate(x, y); c.rotate(t); c.beginPath(); c.moveTo(13, 0); c.lineTo(-8, 8); c.lineTo(-4, 0); c.lineTo(-8, -8); c.closePath(); c.fillStyle = '#0f172a'; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke(); c.restore(); }
    }
    function bilgi() { if (kip === 'yuru' && g.mer) { const s = S[g.mer.k].cik[g.mer.j], y = 'mer' + g.mer.k + ',' + g.mer.j + ',' + g.mer.i; if (bil.dataset.kip === y) return; bil.dataset.kip = y; buOda = null; bil.innerHTML = `<i style="background:${css([0.80, 0.72, 0.60])}"></i><b>Merdiven</b> <span>${g.mer.i + 1}. basamak / ${s.n}</span>`; return; }
      const q = kip === 'yuru' ? S[kat].odaBul(g.x, g.y) : null; const ky = dis() ? 'bina' : kip; if (q === buOda && bil.dataset.kip === ky) return; buOda = q; bil.dataset.kip = ky; bil.innerHTML = dis() ? '<b>Bütün bina</b> <span>Bir kata dokunun, içini görün</span>' : kip === 'kus' ? `<b>${esc(S[kat].ad)}</b> <span>Bir odaya dokunun, içine girin</span>` : q ? `<i style="background:${css(q.renk)}"></i><b>${esc(q.ad)}</b> <span>${fmt(q.alan)} m²${q.yazi ? ', projede yazan ' + fmt(q.yazi) + ' m²' : ''}</span>` : '<b>Odaların dışındasınız</b> <span>Duvarın içi ya da binanın dışı</span>'; }

    function kareCiz() {
      if (!ciz) return; const q = goz(), { L, M } = kare(S, kat, dis() ? 'bina' : kip, q, cv.width, cv.height, acisi()); try { ciz.ciz(L, kip === 'yuru' ? 0.012 : 0.0015); } catch (e) { if (ciz.tur === 'yazilim') { ciz = null; bil.innerHTML = '<b>Bu tarayıcı 3 boyutlu görünümü çizemiyor.</b>'; return; } taze(); cizdirici(true); en = 0; olc(); return; } bilgi(); yazilar(M); harita();
    }
    /** İçinde yürürken bir adım: merdivene basınca yükseklik ve kat değişir. */
    const yurut = (dx, dy) => { const x = g.x, y = g.y, q = adimla(S, { x, y, kat, mer: g.mer }, dx, dy, gecir); g.x = q.x; g.y = q.y; g.mer = q.mer; katYaz(q.kat); return Math.hypot(g.x - x, g.y - y); };
    /** Merdivenin başına gidip kendiliğinden çıkar ya da iner. */
    const merdivenle = yon => { const L = (yon > 0 ? S[kat].cik.filter(s => s.ustSira >= 0) : S[kat].inen).slice().sort((a, b) => { const u = s => { const p = yon > 0 ? s.yol[0] : s.yol[s.yol.length - 1]; return Math.hypot(p.x - g.x, p.y - g.y); }; return u(a) - u(b); }); const s = L[0]; if (!s) return; if (kip !== 'yuru') kipSec('yuru'); const L0 = yolBoyu(s), p = yolda(s, yon > 0 ? 0 : L0); hedef = null; g.x = p.x; g.y = p.y; g.mer = null; g.z = S[kat].z; g.yon = p.yon + (yon > 0 ? 0 : Math.PI); oto = { s, yon, t: 0, L: L0, i: yon > 0 ? 0 : s.bas.length - 1 }; kirli = true; iste(); if (sh.focus) sh.focus({ preventScroll: true }); };
    let isti = 0; function iste() { if (!isti && canli) isti = W.requestAnimationFrame(adim); }
    function adim(t) {
      isti = 0; if (!canli) return; const dt = Math.min(0.08, son ? (t - son) / 1000 : 0.016); son = t; let hareket = false; const v = tus.has('hizli') ? 6 : 2.8, don = 1.7 * dt;
      if (tus.has('sol')) { if (kip === 'yuru') g.yon += don; else kus.yon += don; hareket = true; } if (tus.has('sag')) { if (kip === 'yuru') g.yon -= don; else kus.yon -= don; hareket = true; }
      if (kip === 'yuru') { let il = (tus.has('ileri') ? 1 : 0) - (tus.has('geri') ? 1 : 0), ya = (tus.has('sagkay') ? 1 : 0) - (tus.has('solkay') ? 1 : 0), dx = 0, dy = 0; if (il || ya) { hedef = null; const n = Math.hypot(il, ya); dx = (Math.cos(g.yon) * il + Math.sin(g.yon) * ya) / n * v * dt; dy = (Math.sin(g.yon) * il - Math.cos(g.yon) * ya) / n * v * dt; } else if (hedef) { const u = Math.hypot(hedef.x - g.x, hedef.y - g.y), a = Math.min(u, 4 * dt); if (u < 0.05) hedef = null; else { dx = (hedef.x - g.x) / u * a; dy = (hedef.y - g.y) / u * a; } }
        if (dx || dy) { oto = null; const u = yurut(dx, dy); if (hedef && u < Math.hypot(dx, dy) * 0.15) hedef = null; hareket = true; }
        if (oto) { oto.t += 1.7 * dt * (tus.has('hizli') ? 2 : 1); const s = oto.s, son2 = oto.t >= oto.L, p = yolda(s, oto.yon > 0 ? Math.min(oto.t, oto.L) : Math.max(0, oto.L - oto.t)), l = basamaklar(s, p.x, p.y).sort((a, b) => Math.abs(a - oto.i) - Math.abs(b - oto.i)); g.x = p.x; g.y = p.y; if (son2) { g.mer = null; katYaz(oto.yon > 0 ? s.ustSira : s.kat); oto = null; } else { if (l.length && Math.abs(l[0] - oto.i) <= 3) { oto.i = l[0]; g.mer = { k: s.kat, j: s.j, i: oto.i }; katYaz(oto.i >= s.bas.length / 2 ? s.ustSira : s.kat); } let f = p.yon + (oto && oto.yon < 0 ? Math.PI : 0) - g.yon; f = Math.atan2(Math.sin(f), Math.cos(f)); g.yon += f * Math.min(1, dt * 5); g.egim += ((oto.yon > 0 ? 0.12 : -0.35) - g.egim) * Math.min(1, dt * 4); } hareket = true; }
        { const z = zemin(S, { kat, mer: g.mer }), f = z - g.z; if (Math.abs(f) > 0.002) { g.z += f * Math.min(1, dt * 11); hareket = true; } else g.z = z; } }
      else { if (tus.has('ileri')) { kus.u = Math.max(3, kus.u * (1 - dt)); hareket = true; } if (tus.has('geri')) { kus.u = Math.min(300, kus.u * (1 + dt)); hareket = true; } }
      if (hareket || kirli) { kirli = false; kareCiz(); } if (hareket || tus.size || hedef || oto) iste(); else son = 0;
    }

    // ---- olaylar
    const TUS = { ArrowUp: 'ileri', KeyW: 'ileri', ArrowDown: 'geri', KeyS: 'geri', ArrowLeft: 'sol', KeyQ: 'sol', ArrowRight: 'sag', KeyE: 'sag', KeyA: 'solkay', KeyD: 'sagkay', ShiftLeft: 'hizli', ShiftRight: 'hizli' };
    const tamMi = () => sh.classList.contains('gez-tam');
    const tam = ac => { sh.classList.toggle('gez-tam', ac); D.documentElement.classList.toggle('gez-kilit', ac); dug('tam').textContent = ac ? 'Tam ekrandan çık' : 'Tam ekran'; try { if (ac && sh.requestFullscreen) { const p = sh.requestFullscreen(); if (p && p.catch) p.catch(() => {}); } else if (!ac && D.fullscreenElement && D.exitFullscreen) { const p = D.exitFullscreen(); if (p && p.catch) p.catch(() => {}); } } catch (e) { /* tarayıcı izin vermezse sayfayı kaplayan görünüm yeter */ } olc(); W.setTimeout(olc, 250); if (sh.focus) sh.focus({ preventScroll: true }); };
    const fsOlay = () => { if (!D.fullscreenElement && tamMi()) tam(false); else olc(); }; D.addEventListener('fullscreenchange', fsOlay);
    sh.addEventListener('keydown', e => { if (e.target !== sh) return; if (e.key === 'Escape' && tamMi()) { tam(false); return; } const k = TUS[e.code]; if (!k || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); tus.add(k); iste(); });
    sh.addEventListener('keyup', e => { const k = TUS[e.code]; if (k) tus.delete(k); }); const birak = () => tus.clear(); sh.addEventListener('blur', birak);
    const par = new Map(); let bas0 = null, acikUz = 0; const ustte = e => e.target === cv || e.target === yz || e.target === sh;
    sh.addEventListener('pointerdown', e => { if (!ustte(e)) return; par.set(e.pointerId, { x: e.clientX, y: e.clientY }); bas0 = par.size === 1 ? { x: e.clientX, y: e.clientY, t: Date.now(), oyna: false } : null; if (par.size === 2) { const [a, b] = [...par.values()]; acikUz = Math.hypot(a.x - b.x, a.y - b.y); } if (sh.setPointerCapture) try { sh.setPointerCapture(e.pointerId); } catch (x) { /* yok */ } if (sh.focus) sh.focus({ preventScroll: true }); });
    sh.addEventListener('pointermove', e => { const p = par.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (bas0 && Math.hypot(e.clientX - bas0.x, e.clientY - bas0.y) > 6) bas0.oyna = true;
      if (par.size === 2) { const [a, b] = [...par.values()], u = Math.hypot(a.x - b.x, a.y - b.y); if (acikUz > 0 && u > 0) { if (kip === 'kus') kus.u = Math.max(3, Math.min(300, kus.u * acikUz / u)); else yurut(Math.cos(g.yon) * (u - acikUz) * 0.012, Math.sin(g.yon) * (u - acikUz) * 0.012); } acikUz = u; }
      else if (par.size === 1 && (!bas0 || bas0.oyna)) { if (kip === 'yuru') { g.yon += dx * 0.0045; g.egim = Math.max(-1.3, Math.min(1.3, g.egim + dy * 0.0045)); } else if (e.buttons === 2 || e.shiftKey) { const s = kus.u * 0.0014; kus.x += (-dx * Math.sin(kus.yon) - dy * -Math.cos(kus.yon)) * s; kus.y += (dx * Math.cos(kus.yon) - dy * -Math.sin(kus.yon)) * s; } else { kus.yon -= dx * 0.006; kus.egim = Math.max(-1.55, Math.min(dis() ? 0.02 : -0.1, kus.egim - dy * 0.005)); } } kirli = true; iste(); });
    const bitir = e => { if (!par.delete(e.pointerId)) return; if (e.type === 'pointerup' && bas0 && !bas0.oyna && Date.now() - bas0.t < 600) { const r = sh.getBoundingClientRect(), p = yere(e.clientX - r.left, e.clientY - r.top); if (p) { if (dis()) { let i = p.k; while (i > 0 && !S[i].odalar.length) i--; /* çatıya dokununca altındaki kat */ if (i >= 0) { kipSec('kus', false); git(i, null); kusla(); } } else if (kip === 'kus') { const q = S[kat].odaBul(p.x, p.y); if (q) { const c = icNokta(q.P); kipSec('yuru'); git(kat, { x: c.x, y: c.y }); } } else if (p.u < 25) { hedef = { x: p.x, y: p.y }; iste(); } } } bas0 = null; };
    sh.addEventListener('pointerup', bitir); sh.addEventListener('pointercancel', bitir); sh.addEventListener('contextmenu', e => { if (ustte(e)) e.preventDefault(); });
    sh.addEventListener('wheel', e => { if (!tamMi() && D.activeElement !== sh) return; e.preventDefault(); if (kip === 'kus') kus.u = Math.max(3, Math.min(300, kus.u * Math.exp(e.deltaY * 0.0012))); else { const a = Math.max(-0.6, Math.min(0.6, -e.deltaY * 0.004)); yurut(Math.cos(g.yon) * a, Math.sin(g.yon) * a); } kirli = true; iste(); }, { passive: false });
    hr.addEventListener('click', e => { const r = hr.getBoundingClientRect(), d = hr.donus; if (!d || !r.width) return; const x = (e.clientX - r.left) / r.width * d.w, y = (e.clientY - r.top) / r.height * d.h; if (kip === 'kus') kipSec('yuru'); git(kat, { x: (x - d.w / 2) / d.s + (d.b.x0 + d.b.x1) / 2, y: -(y - d.h / 2) / d.s + (d.b.y0 + d.b.y1) / 2 }); });
    kok.querySelectorAll('[data-yon]').forEach(b => { const k = b.dataset.yon; b.addEventListener('pointerdown', e => { e.preventDefault(); tus.add(k); iste(); }); for (const o of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(o, () => tus.delete(k)); b.addEventListener('contextmenu', e => e.preventDefault()); });
    dug('cik').addEventListener('click', () => merdivenle(1)); dug('in').addEventListener('click', () => merdivenle(-1)); dug('kip').addEventListener('click', () => kip === 'yuru' ? kipSec('kus', true) : kipSec('yuru')); dug('tam').addEventListener('click', () => tam(!tamMi())); dug('gecir').addEventListener('click', () => { gecir = !gecir; dug('gecir').setAttribute('aria-pressed', String(gecir)); dug('gecir').classList.toggle('active', gecir); });
    dug('hata').addEventListener('click', () => { const i = agir.length ? (agir.indexOf(hata[hi]) + 1) % agir.length : 0; hatayaGit(hata.indexOf(agir[i])); dug('hata').textContent = `Sonraki hatalı yer (${i + 1}/${agir.length})`; });
    ks.addEventListener('change', () => { if (ks.value === 'b') { kipSec('kus', true); return; } const k = +ks.value; if (kip === 'kus') kipSec('kus', false); git(k, S[k].bas); kusla(); });

    // ---- altındaki liste: hatalı yerler ve oda renkleri
    { const L = kok.querySelector('.gez-liste'), sat = b => { const i = hata.indexOf(b); return `<li class="${b.onem > 1 ? 'bad' : ''}"><button type="button" class="linklike" data-hata="${i}">${esc(b.metin)}</button>${S.length > 1 ? ` <small>${esc(S[b.kat].ad)}</small>` : ''}</li>`; }, kz = hata.filter(b => !b.onem);
      L.innerHTML = (agir.length ? `<strong>Kontrol edilecek yerler (${agir.length})</strong><ul>${agir.slice(0, 40).map(sat).join('')}</ul>` : '<p class="good">Duvarı kapanmayan, odaya girmeyen ya da merdiveni, kolonu eksik yer bulunmadı.</p>') + (kz.length ? `<details><summary>Kapısı bulunamayan odalar (${kz.length})</summary><ul>${kz.slice(0, 60).map(sat).join('')}</ul></details>` : '') + `<details class="gez-renk"><summary>Oda renkleri</summary>${S.map((k, i) => `<p>${S.length > 1 ? `<b>${esc(k.ad)}</b> ` : ''}${k.odalar.map((q, j) => `<button type="button" data-oda="${i}:${j}"><i style="background:${css(q.renk)}"></i>${esc(q.ad)}</button>`).join('')}</p>`).join('')}</details>`;
      L.addEventListener('click', e => { const h = e.target.closest('[data-hata]'), o = e.target.closest('[data-oda]'); if (h) hatayaGit(+h.dataset.hata); else if (o) { const [i, j] = o.dataset.oda.split(':').map(Number), c = icNokta(S[i].odalar[j].P); if (kip !== 'yuru') kipSec('yuru'); git(i, { x: c.x, y: c.y }); } else return; if (sh.scrollIntoView) sh.scrollIntoView({ behavior: 'smooth', block: 'center' }); }); }

    const RO = W.ResizeObserver ? new W.ResizeObserver(olc) : null; if (RO) RO.observe(sh); else W.addEventListener('resize', olc);
    { const k0 = ayar.kat >= 0 && S[ayar.kat] ? ayar.kat : Math.max(0, S.findIndex(k => /ZEMIN/.test(buyuk(k.ad)))); kat = k0; ks.value = String(k0); const p = ayar.goz || S[k0].bas; g.x = p.x; g.y = p.y; g.yon = p.yon || 0; if (p.egim !== undefined) g.egim = p.egim; g.z = S[k0].z; merDug(); }
    cizdirici(false); olc(); kusla(); iste();
    return { merdivenle, bulgu: () => [].concat(...S.map(k => k.bulgu.map(b => ({ kat: k.ad, tur: b.tur, t: b.metin || '', onem: b.onem })))), durum: () => ({ kat, kip, tum: dis(), mer: g.mer, z: g.z, oto: !!oto, x: g.x, y: g.y, yon: g.yon, egim: g.egim, cizdirici: ciz && ciz.tur, tam: tamMi() }), git, kipSec, tam, hatayaGit, cizdir: kareCiz, odakla: () => sh.focus && sh.focus({ preventScroll: true }),
      kapat() { canli = false; if (tamMi()) tam(false); if (RO) RO.disconnect(); else W.removeEventListener('resize', olc); D.removeEventListener('fullscreenchange', fsOlay); if (ciz) ciz.sil(); kok.innerHTML = ''; } };
  }

  root.MetrajGez = { kur, veri, sahne, ucgenle, icNokta, matris, yazilimCiz, glCizdirici, yazilimCizdirici, bina, katBul, yuru, adimla, zemin, yolda, yolBoyu, delikli, kare, GOZ };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.MetrajGez;
})(typeof self !== 'undefined' ? self : globalThis);
