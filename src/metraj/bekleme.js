/* Bekleme şeridi (4'e 1): bilgisayar, yazının üstünde gezerek projeyi okumaya çalışır. Arka plan, ses ve yazı yok.
   svg(t, bit, tip): t. saniyenin SVG içi; piksel(t, bit): 256x64 renk ızgarası. bit = okumanın bittiği saniye (yoksa null). */
(function (kok) {
  const EN = 640, BOY = 160, G = 152, sin = Math.sin, cos = Math.cos, PI = Math.PI, r1 = n => Math.round(n * 10) / 10;
  const kis = (v, a, b) => v < a ? a : v > b ? b : v;
  const k = (t, ...a) => { // anahtar kareler arasında yumuşak geçiş
    if (t <= a[0][0]) return a[0][1];
    for (let i = 1; i < a.length; i++) if (t <= a[i][0]) { const u = (t - a[i - 1][0]) / (a[i][0] - a[i - 1][0]); return a[i - 1][1] + (a[i][1] - a[i - 1][1]) * u * u * (3 - 2 * u); }
    return a[a.length - 1][1];
  };
  const TIP = {
    dizustu: { govde: '#AEBBC8', koyu: '#8796A5', ekran: '#16202B', goz: '#8DE4FF', uzuv: '#5F7182', el: '#5F7182', kagit: '#FFFFFF', kenar: '#C3D3E2', iz: '#3D7FC4', cam: '#26384A', gozluk: '#FF9F45', esya: '#C5CFDA', esya2: '#A3B1BF', koltuk: '#E2725B', koltuk2: '#C75B46', kizgin: '#FF6B5E', ter: '#57B6F0', duman: '#C9D3DD' },
    piksel: { govde: '#E8DCC0', koyu: '#C2AE86', ekran: '#1E2F28', goz: '#7CF29A', uzuv: '#6B5B45', el: '#6B5B45', kagit: '#FFFFFF', kenar: '#AFC3D6', iz: '#3D7FC4', cam: '#33503F', gozluk: '#F2B233', esya: '#A9B8C6', esya2: '#7F91A2', koltuk: '#D9604C', koltuk2: '#A84334', kizgin: '#FF6B5E', ter: '#57B6F0', duman: '#B9C4CE' },
    cizgi: { govde: '#FFFFFF', koyu: '#DCE8F5', ekran: '#EFF6FD', goz: '#1F4E82', uzuv: '#1F4E82', el: '#FFFFFF', kagit: '#FFFFFF', kenar: '#1F4E82', iz: '#6FA3D8', cam: '#FFFFFF', gozluk: '#E8833A', esya: '#FFFFFF', esya2: '#DCE8F5', koltuk: '#FFFFFF', koltuk2: '#DCE8F5', kizgin: '#D9483B', ter: '#6FA3D8', duman: '#FFFFFF', kalem: '#1F4E82' },
  };

  // çizim listesi: çokgen ve çizgiler; dönüşüm yığını
  const tuval = R => {
    const L = []; let m = [1, 0, 0, 1, 0, 0];
    const p = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]], olc = () => Math.hypot(m[0], m[1]);
    const D = {
      R, L,
      g(x, y, a, s, f) { const e = m, q = (a || 0) * PI / 180, c = cos(q) * s, n = sin(q) * s; m = [e[0] * c + e[2] * n, e[1] * c + e[3] * n, e[2] * c - e[0] * n, e[3] * c - e[1] * n, e[0] * x + e[2] * y + e[4], e[1] * x + e[3] * y + e[5]]; f(); m = e; },
      cok(P, c, o) { L.push({ P: P.map(q => p(q[0], q[1])), c: R[c] || c, o, k: 1.9 }); },
      kutu(x, y, w, h, r, c, o) { r = Math.min(r, w / 2, h / 2); const P = []; for (const [cx, cy, a] of [[x + w - r, y + r, -90], [x + w - r, y + h - r, 0], [x + r, y + h - r, 90], [x + r, y + r, 180]]) for (let i = 0; i <= 4; i++) { const q = (a + i * 22.5) * PI / 180; P.push([cx + r * cos(q), cy + r * sin(q)]); } D.cok(P, c, o); },
      oval(x, y, a, b, c, o) { D.cok(Array.from({ length: 20 }, (_, i) => [x + a * cos(i * PI / 10), y + b * sin(i * PI / 10)]), c, o); },
      hat(P, w, c, o) { L.push({ H: P.map(q => p(q[0], q[1])), w: w * olc(), c: R[c] || c, o }); },
      egri(x0, y0, x1, y1, x2, y2, w, c) { D.hat(Array.from({ length: 9 }, (_, i) => { const u = i / 8, v = 1 - u; return [v * v * x0 + 2 * v * u * x1 + u * u * x2, v * v * y0 + 2 * v * u * y1 + u * u * y2]; }), w, c); },
    };
    return D;
  };

  // --- eşyalar ---
  const rulo = (D, x, y, w, a = 0) => D.g(x, y, a, 1, () => { D.kutu(-w / 2, -5.5, w, 11, 5, 'kagit'); D.kutu(-w * .28, -5.5, 5, 11, 0, 'iz', { ince: 1 }); D.oval(w / 2 - 4, 0, 2.4, 3.6, 'kenar', { ince: 1 }); });
  const plan = (D, f, w) => { for (const h of [[[-.42, -.36], [.42, -.36], [.42, .36], [-.42, .36], [-.42, -.36]], [[-.1, -.36], [-.1, .36]], [[-.42, .02], [-.1, .02]], [[.14, -.36], [.14, .04], [.42, .04]]]) D.hat(h.map(q => f(q[0], q[1])), w, 'iz'); };
  const pafta = (D, x, y, w, h, a = 0) => D.g(x, y, a, 1, () => { D.kutu(-w / 2, -h / 2, w, h, 1.5, 'kagit', { golge: 1 }); plan(D, (u, v) => [u * w, v * h], 1.5); });
  const SX = 330;
  const serili = (D, ac, bz = 0) => { const W = 190 * ac, f = (u, v) => [SX + u * W * (1 + .1 * v), G - 1 + v * 13 + bz * sin(u * 13 + v * 5) * 9]; D.cok([f(-.5, -.5), f(-.2, -.5), f(.2, -.5), f(.5, -.5), f(.5, .5), f(.2, .5), f(-.2, .5), f(-.5, .5)], 'kagit', { golge: 1 }); plan(D, f, 1.3); };
  const top = (D, x, y, r, a) => D.g(x, y, a, r / 10, () => { D.cok([[-9.5, -3], [-7, -8], [-3, -7.6], [-1, -10], [3, -8.4], [7, -6.6], [9.4, -3], [8.6, 0], [10, 3], [7, 7.6], [2.6, 8], [0, 10], [-5, 8.4], [-7.6, 5], [-10, 2], [-8.6, -.6]], 'kagit', { golge: 1 }); D.hat([[-7, -8], [-3, -2], [2, -4], [7, -6.6]], 12 / r * .9, 'kenar'); D.hat([[-3, -2], [-1, 3], [-7.6, 5]], 12 / r * .9, 'kenar'); D.hat([[2, -4], [4, 2], [-1, 3], [0, 10]], 12 / r * .9, 'kenar'); D.hat([[4, 2], [10, 3]], 12 / r * .9, 'kenar'); D.hat([[-5, -5], [-4, -3.6]], 16 / r, 'iz'); D.hat([[6, 5], [3.6, 5.4]], 16 / r, 'iz'); });
  // eşyalar yazının içinden yükselip geri iner: b 0..1
  const dolap = (D, b, cek) => b > .02 && D.g(58, G + 78 * (1 - b), 0, 1, () => { D.kutu(-25, -76, 50, 76, 4, 'esya'); for (const y of [-70, -47, -24]) if (y !== -47) { D.kutu(-20, y, 40, 19, 2, 'esya2'); D.hat([[-5, y + 9], [5, y + 9]], 2.4, 'esya'); } if (cek > .05) { rulo(D, -7, -50 - cek * 3, 24, -72); rulo(D, 8, -50 - cek * 3, 24, -100); } D.kutu(-20 - cek * 3, -47 + cek * 8, 40 + cek * 6, 19, 2, 'esya2'); D.hat([[-5, -38 + cek * 8], [5, -38 + cek * 8]], 2.4, 'esya'); });
  const makine = (D, b, o) => b > .02 && D.g(578 + (o.sars || 0), G + 70 * (1 - b), 0, 1, () => {
    D.hat([[-34, -22], [-52, -17]], 3, 'esya2'); const n = o.kopya || 0; for (let i = 0; i < Math.floor(n); i++) D.kutu(-60 + (i % 2) * 2, -23 - i * 3, 26, 3, 0, 'kagit', { golge: 1 }); if (n % 1 > .05) D.kutu(-34 - 26 * (n % 1), -32, 26 * (n % 1), 3, 0, 'kagit', { golge: 1 });
    D.kutu(-34, -48, 68, 48, 5, 'esya'); D.kutu(-34, -36, 68, 6, 0, 'esya2'); D.kutu(-37, -58, 74, 9, 3, 'esya2'); D.kutu(16, -46, 12, 7, 1.5, o.kiz ? 'kizgin' : 'goz', { ince: 1 });
    if (o.isik != null) { D.kutu(-34 + 58 * o.isik, -51, 10, 4, 1, '#FFF3A0', { ince: 1 }); D.cok([[-34 + 58 * o.isik, -58], [-24 + 58 * o.isik, -58], [-16 + 58 * o.isik, -76], [-42 + 58 * o.isik, -76]], '#FFF3A0', { sil: .6, ince: 1 }); }
  });
  const CX = 112, koltuk = (D, b) => b > .02 && D.g(CX, G + 90 * (1 - b), 0, 1, () => { D.kutu(-42, -84, 84, 78, 16, 'koltuk'); D.kutu(-46, -32, 92, 28, 7, 'koltuk2'); D.kutu(-56, -48, 19, 46, 8, 'koltuk2'); D.kutu(37, -48, 19, 46, 8, 'koltuk2'); D.hat([[-38, -3], [-38, 0]], 5, 'uzuv'); D.hat([[38, -3], [38, 0]], 5, 'uzuv'); });
  const kolcak = D => { D.kutu(CX - 56, G - 48, 19, 46, 8, 'koltuk2'); D.kutu(CX + 37, G - 48, 19, 46, 8, 'koltuk2'); };

  // --- gövdeler: orta nokta ekranın ortası ---
  const GOVDE = {
    dizustu(D) { D.kutu(-43, -29, 86, 57, 6, 'govde'); D.kutu(-39, -25, 78, 49, 3, 'ekran'); D.cok([[-41, 29], [41, 29], [48, 39], [-48, 39]], 'koyu'); D.kutu(-48, 38, 96, 4, 2, 'govde'); D.hat([[-34, 32], [34, 32]], 1.6, 'govde'); D.hat([[-37, 35.4], [37, 35.4]], 1.6, 'govde'); },
    piksel(D) { D.kutu(-35, -30, 70, 60, 3, 'govde'); D.kutu(-29, -24, 58, 42, 2, 'ekran'); D.kutu(-26, 22, 24, 3, 0, 'koyu'); D.kutu(22, 21.5, 5, 5, 0, D.kiz ? 'kizgin' : 'goz'); D.kutu(-29, 30, 58, 10, 0, 'koyu'); D.kutu(-25, 33, 50, 2.6, 0, 'govde'); },
    cizgi(D) { D.kutu(-42, -29, 84, 56, 9, 'govde'); D.kutu(-36, -23, 72, 44, 6, 'ekran'); D.cok([[-8, 27], [8, 27], [11, 37], [-11, 37]], 'koyu'); D.kutu(-24, 36, 48, 6, 3, 'govde'); },
  };
  const OMUZ = { dizustu: 43, piksel: 35, cizgi: 42 };
  const goz = (D, tip, o) => {
    const ac = kis(o.ac == null ? 1 : o.ac, .1, 1.3), bx = o.bx || 0, by = o.by || 0, S = [o.ks || 0, o.kg || 0], ax = tip === 'piksel' ? 12 : 14;
    if (o.gz) { const d = (1 - o.gz) * -40; for (const i of [-1, 1]) { D.oval(i * ax + bx * .4, -2 + d, 13, 13, 'gozluk', { ince: 1 }); D.oval(i * ax + bx * .4, -2 + d, 10.4, 10.4, 'cam', { ince: 1 }); } D.hat([[-3 + bx * .4, -4 + d], [3 + bx * .4, -4 + d]], 2.6, 'gozluk'); for (const i of [-1, 1]) D.hat([[i * (ax + 12) + bx * .4, -4 + d], [i * (ax + 17), -6 + d]], 2.4, 'gozluk'); }
    if (tip === 'cizgi') {
      for (const i of [-1, 1]) { D.oval(i * ax + bx * 1.3, -2 + by * .9, 3.4, Math.max(.9, 4.4 * ac), 'goz', { ince: 1 }); const e = S[i < 0 ? 0 : 1], y = -15 + (o.kY || 0) - (o.gz ? 3 : 0); D.hat([[i * (ax + 7) + bx * .5, y - e], [i * (ax - 6) + bx * .5, y + e]], 2.4, 'goz'); }
      const a = -(o.ag || 0) * 5; D.egri(-6 + bx * .6, 14, bx * .6, 14 + a * 2, 6 + bx * .6, 14, 2.2, 'goz'); return;
    }
    const w = tip === 'piksel' ? 4 : 4.6, h = 8.4 * ac; // ışıklı göz: üst kenarı kaşın yerini tutar
    for (const i of [-1, 1]) { const e = S[i < 0 ? 0 : 1] * 1.9, X = i * ax + bx * 1.35, Y = -2 + by * 1.1 + (o.kY || 0) * .4, ic = Math.max(0, e), dis = Math.max(0, -e), ust = Math.min(h * 1.5, i < 0 ? dis : ic), ust2 = Math.min(h * 1.5, i < 0 ? ic : dis); D.cok([[X - w, Y - h + ust], [X + w, Y - h + ust2], [X + w, Y + h - 1.6], [X + w - 1.6, Y + h], [X - w + 1.6, Y + h], [X - w, Y + h - 1.6]], D.kiz ? 'kizgin' : 'goz'); }
    if (o.ag > .3 && !o.gz) D.egri(-5 + bx, 17, bx, 17 - o.ag * 5, 5 + bx, 17, 2.2, D.kiz ? 'kizgin' : 'goz');
  };
  /* kişi: x, s boy, o: y ayak, yur adım evresi, eg eğilme, cok çömelme, göz/kaş alanları, sol/sag el yeri, arka/on/onde çizen işlevler, otur, bagli */
  let yerX = 320; // bilgisayarın son çizilen yeri (dar ekranda kamera onu izler)
  const kisi = (D, tip, x, s, o) => D.g(yerX = x, o.y == null ? G : o.y, 0, s, () => {
    const c = o.cok || 0, ph = o.yur, zip = ph == null ? 0 : Math.abs(sin(ph)) * 3, oy = -68 + c - zip, kw = tip === 'cizgi' ? 2.8 : tip === 'piksel' ? 5 : 5;
    D.kiz = !!o.kiz;
    for (const [i, n] of [[-1, 0], [1, PI]]) {
      if (o.otur) { const yk = i > 0 ? o.otur : 0; D.egri(i * 13, oy + 40, i * 24, oy + 42, i * 21, -4 - yk, kw, 'uzuv'); D.kutu(i * 21 - 7 + i * 4, -6 - yk, 15, 6, 3, 'uzuv'); continue; }
      const ax = i * 13 + (ph == null ? 0 : sin(ph + n) * 11), ay = ph == null ? (i > 0 ? -(o.tap || 0) : 0) : -Math.max(0, cos(ph + n)) * 7;
      D.egri(i * 12, oy + 38, i * 12 + i * c * .7 + (ax - i * 13) * .3, (oy + 38 + ay) / 2, ax, ay - 3, kw, 'uzuv'); D.kutu(ax - 6 + 3 * (o.yon || 0), ay - 6, 14, 6, 3, 'uzuv');
    }
    const om = OMUZ[tip], L = o.sol || [-om - 10, -28], R = o.sag || [om + 10, -28];
    const govde = () => D.g(o.titre || 0, oy, o.eg || 0, 1, () => {
      GOVDE[tip](D); goz(D, tip, o);
      if (o.ter != null) for (const [tx, n] of [[-om - 5, 0], [om + 4, .5]]) { const u = (o.ter * .9 + n) % 1; D.oval(tx, -18 + u * 34, 2.4, 3.8, 'ter', { sil: r1(1 - u), ince: 1 }); }
      if (o.buhar != null) for (const [tx, n, i] of [[-24, 0, -1], [24, .5, 1]]) { const u = (o.buhar * .8 + n) % 1; D.oval(tx + i * u * 12, -34 - u * 16, 3 + u * 5, 3 + u * 5, 'duman', { sil: r1((1 - u) * .9) }); }
    });
    const q = (o.eg || 0) * PI / 180, os = i => [i * om * cos(q) - 10 * sin(q), oy + 10 * cos(q) + i * om * sin(q)];
    const kol = (i, E) => { const a = os(i), y = E[1] + c; D.egri(a[0], a[1], (a[0] + E[0]) / 2 + i * 9, (a[1] + y) / 2 + 8, E[0], y, kw, 'uzuv'); D.oval(E[0], y, 4.6, 4.6, 'el'); };
    if (o.arka) o.arka();
    govde();
    if (o.bagli) { D.egri(-om, oy + 14, -om - 4, oy + 36, 15, oy + 27, kw, 'uzuv'); D.egri(om, oy + 14, om + 4, oy + 40, -15, oy + 33, kw, 'uzuv'); D.oval(17, oy + 26, 4.6, 4.6, 'el'); D.oval(-17, oy + 33, 4.6, 4.6, 'el'); return; }
    if (o.on) o.on(); kol(-1, L); kol(1, R); if (o.onde) o.onde();
  });
  const vurus = (D, uc, son, kay) => {
    const X = 380 - 60 * uc, r = 12 + uc * uc * 52, y = 74 + 6 * uc + kay;
    if (son > 0 && son < .35) for (let a = 0; a < 360; a += 45) { const q = a * PI / 180; D.hat([[320 + 74 * cos(q) * 1.25, 80 + 66 * sin(q)], [320 + (92 + son * 60) * cos(q) * 1.25, 80 + (76 + son * 40) * sin(q)]], 4, 'gozluk'); }
    top(D, X, y, r * (son > 0 && son < .15 ? 1.1 : 1), uc * 200);
  };

  // --- akış ---
  const ad = x => x / 9, YARIM = 3.2, SL = 206, SG = 454;
  const giris = [
    [3.6, 'Dolaptan dosyaları çıkarır', (D, p, u) => {
      dolap(D, k(u, [0, 0], [.7, 1]), k(u, [1.6, 0], [2, 1])); const y = u < 1.5;
      kisi(D, p, k(u, [0, 330], [1.5, 142]), 1, { yur: y ? ad(k(u, [0, 330], [1.5, 142])) : null, yon: -1, bx: -5, by: 1, eg: k(u, [1.5, 0], [1.9, -7], [2.7, -7], [3.1, 0]), sol: y ? null : [k(u, [1.5, -53], [2, -76], [2.5, -76], [3.1, -44]), k(u, [1.5, -28], [2, -48], [2.5, -48], [3.1, -106])], sag: [k(u, [2.5, 53], [3.1, 44]), k(u, [2.5, -28], [3.1, -106])], arka: () => { if (u > 2.2) rulo(D, k(u, [2.2, -78], [2.5, -76], [3.1, 0]), k(u, [2.2, -50], [2.5, -54], [3.1, -113]), 104); if (u > 2.7) rulo(D, k(u, [2.7, -70], [3.2, 0]), k(u, [2.7, -56], [3.2, -124]), 92); } });
    }],
    [3.6, 'Paftaları sırtlanıp taşır', (D, p, u, t) => {
      dolap(D, k(u, [.4, 1], [1.2, 0]), k(u, [0, 1], [.4, 0])); makine(D, k(u, [1.8, 0], [2.6, 1]), {}); const x = k(u, [0, 142], [3.3, 486]), sl = sin(u * 5) * 5;
      kisi(D, p, x, 1, { yur: u < 3.3 ? ad(x) : null, yon: 1, bx: 4, by: -2, ks: -2.5, kg: -2.5, ag: .8, ter: t, eg: sl * .5, cok: 5 + sin(u * 6) * 2, sol: [-44 + sl, -106], sag: [44 + sl, -106], arka: () => D.g(0, -60, sl, 1, () => { rulo(D, 0, -53, 112); rulo(D, 0, -64, 98); rulo(D, 0, -75, 106); }) });
    }],
    [4.2, 'Fotokopi çeker, takılan makineye vurur', (D, p, u) => {
      const v = u > 2.1 && u < 3, vv = v ? Math.abs(sin(u * 11)) : 0;
      makine(D, 1, { isik: (u > .7 && u < 2) || (u > 3 && u < 3.9) ? (u * 1.6) % 1 : null, kopya: k(u, [.9, 0], [2, 1.5], [3, 1.5], [4, 4]), sars: v ? sin(u * 60) * 1.8 : 0, kiz: u > 1.9 && u < 3 }); if (u > .4) D.kutu(552, G - 61, 54, 3, 0, 'kagit', { golge: 1 });
      kisi(D, p, 486, 1, { bx: 5, by: 1, tap: u < 2 ? Math.max(0, sin(u * 16)) * 6 : 0, ks: v ? 3 : 0, kg: v ? 3 : 0, ag: v ? .9 : .1, kiz: v, eg: k(u, [0, 0], [.4, 6], [.8, 0], [2.1, 0], [2.3, 5], [3, 5], [3.3, 0]), sol: [-50, -34], sag: u < .8 ? [k(u, [0, 44], [.4, 76], [.8, 54]), k(u, [0, -106], [.4, -68], [.8, -34])] : v ? [72, -62 - vv * 26] : [54, -34], on: () => { if (u < .4) rulo(D, k(u, [0, 0], [.4, 78]), k(u, [0, -113], [.4, -70]), 98); } });
    }],
    [3.8, 'Okumaya çalışır, paftayı ters çevirir', (D, p, u) => {
      makine(D, k(u, [.3, 1], [1, 0]), { kopya: 3 }); const x = k(u, [0, 486], [1.2, 320]), y = u < 1.2;
      kisi(D, p, x, 1, { yur: y ? ad(x) : null, yon: -1, bx: y ? -4 : sin(u * 5) * 5, by: 1, ac: k(u, [1.4, 1], [1.6, .5], [2.2, .5], [2.4, 1], [3, .45]), ks: -1.5, kg: -1.5, ag: .5, eg: k(u, [2.7, 0], [3.1, 9], [3.7, 9]), sol: [-38, -26], sag: [38, -26], on: () => pafta(D, 0, -27, 78, 40, k(u, [2.2, 0], [2.7, 180])) });
    }],
    [3.8, 'Gözlüğünü takıp yeniden dener', (D, p, u, t) => {
      const b = u < 1.2, q = k(u, [1.6, 0], [2.4, 5]);
      kisi(D, p, 320, 1, { bx: b ? 0 : sin(u * 6) * 5, by: b ? -1 : 2, ac: k(u, [0, .45], [.5, 1], [1.4, 1.1], [2, .6]), ks: b ? 0 : 1.2, kg: b ? 0 : 1.2, ag: .2, gz: k(u, [.3, .01], [1, 1]), ter: u > 1.6 ? t : null, sol: [-38, -26 - q], sag: b ? [k(u, [0, 38], [.3, 30], [1, 22], [1.2, 38]), k(u, [0, -26], [.3, -104], [1, -72], [1.2, -26])] : [38, -26 - q], on: () => pafta(D, 0, -27 - q, 78, 40) });
    }],
    [5.4, 'Birden sana döner, yaklaşıp hesap sorar', (D, p, u) => {
      const s = k(u, [.6, 1], [1.5, 1.75]), g = u > 3 && u < 4.4, h = u > 4.4;
      kisi(D, p, 320 + (h ? sin(u * 13) * 6 : 0), s, { y: k(u, [.6, G], [1.5, 200]), yur: u > .6 && u < 1.5 ? u * 14 : null, gz: 1, bx: k(u, [0, 0], [1.8, 0], [2.1, -5], [2.5, -5], [2.8, 5], [3, 0]), by: g ? 2 : 0, ac: k(u, [0, .6], [.12, 1.25], [1.5, 1.2], [1.8, .45], [2.8, .45], [3.1, 1], [4.4, .7]), ks: k(u, [1.6, 0], [1.9, 2.4]), kg: k(u, [1.6, 0], [1.9, 2.4], [3, 2.4], [3.2, -1.5]), kY: k(u, [0, 0], [.12, -4], [1.6, -3], [1.9, 0]), ag: k(u, [1.5, 0], [2, .7]), eg: k(u, [1.6, 0], [2, -8], [2.4, -8], [2.8, 8], [3.1, 0]), sol: g ? [-82 + sin(u * 10) * 9, -58] : h ? [-66, -48] : [-38, k(u, [0, -26], [.3, -10])], sag: g ? [68, -62 + sin(u * 10) * 3] : h ? [66 + sin(u * 13) * 8, -78] : [38, k(u, [0, -26], [.3, -10])], on: () => g || h ? pafta(D, -92, -62, 64, 42, -6) : pafta(D, 0, k(u, [0, -27], [.3, -8]), 78, 40) });
    }],
    [2.6, 'Mecbur der gibi omuz silkip işe döner', (D, p, u) => {
      const o = k(u, [0, 0], [.4, 1], [1, 1], [1.4, 0]), y = u > 1.3;
      kisi(D, p, 320, k(u, [1.3, 1.75], [2.4, 1]), { y: k(u, [1.3, 200], [2.4, G]), yur: y ? u * 12 : null, gz: 1, ac: k(u, [0, .6], [.4, .3]), by: k(u, [.8, -2], [1.4, 3]), ks: -2.5, kg: -2.5, ag: .6, cok: k(u, [0, 0], [.4, -4], [1, -4], [1.4, 8]), sol: [-46 - o * 26, -26 - o * 34], sag: [46 + o * 26, -26 - o * 34], on: () => pafta(D, -50 - o * 28, -28 - o * 40, 46, 30, -18) });
    }],
    [2.6, 'Projeyi yazının üstüne serer', (D, p, u) => {
      const x = k(u, [0, 320], [.6, 214], [.8, 214], [2.2, SG]);
      if (u > .7) { D.g(k(u, [.7, -92], [2.2, 0]), 0, 0, 1, () => serili(D, k(u, [.7, .03], [2.2, 1]))); }
      kisi(D, p, x, 1, { yur: u < .6 || u > .8 ? ad(x) : null, yon: 1, gz: 1, bx: 4, by: 4, cok: k(u, [.5, 0], [.8, 15], [2, 15], [2.5, 4]), eg: k(u, [.5, 0], [.8, 10], [2, 10], [2.5, 0]), ag: .4, sol: [-20, -22], sag: [48, -12] });
      if (u > .7 && u < 2.2) D.oval(k(u, [.7, 240], [2.2, 424]), G - 3, 6, 7, 'kagit', { golge: 1 });
    }],
  ];
  const TG = giris.reduce((a, s) => a + s[0], 0);
  const dyer = d => { const n = Math.floor(d / YARIM), u = d - n * YARIM; return n === 0 ? SG : n % 2 ? k(u, [0, SG], [1.2, SL]) : k(u, [0, SL], [1.2, SG]); };
  const dongu = (D, p, d, t) => { // bir sağına bir soluna geçip okur; her turda tepki değişir
    const n = Math.floor(d / YARIM), u = d - n * YARIM, i = n % 2 ? -1 : 1, h = n % 6, x = dyer(d), y = n > 0 && u < 1.2, z = !y && u > 2.1;
    const o = { yur: y ? ad(x) : null, yon: i, gz: 1, bx: y ? i * 4 : -i * 3 + sin(u * 6) * 3, by: 4, ac: .75, ks: .8, kg: .8, ag: .4, ter: n > 1 ? t : null, cok: y ? 3 : k(u, [1.2, 3], [1.5, 13]), eg: y ? 0 : k(u, [1.2, 0], [1.5, -i * 15], [2.9, -i * 15], [3.2, 0]), sol: [-50, -24], sag: [50, -24] };
    if (!y) o[i > 0 ? 'sol' : 'sag'] = [-i * (60 + sin(u * 5) * 9), -15]; // eliyle çizgiyi izler
    if (z && (h === 1 || h === 4)) o[i > 0 ? 'sag' : 'sol'] = [i * 28, -106 + sin(u * 20) * 5];                 // kafasını kaşır
    if (z && h === 2) Object.assign(o, { by: -1, bx: 0, ac: 1, eg: 0, sag: [sin(u * 9) * 26, -98], sol: [-50, -24] }); // terini siler
    if (z && h === 3) Object.assign(o, { ac: 1.25, ks: 0, kg: 0, kY: -4, eg: -i * 21 });                          // gözlerini açıp eğilir
    if (z && h === 5) Object.assign(o, { by: 0, bx: 0, eg: 0, ks: 2.4, kg: 2.4, ag: .8 });                         // sana ters ters bakar
    serili(D, 1); kisi(D, p, x, 1, o);
  };
  const bitis = [
    [1.9, 'Okuma biterken projeyi toplar', (D, p, u, t, x0) => {
      const x = k(u, [0, x0], [.6, SX]), f = u > .6 && u < 1.5 ? sin(u * 40) * 2 : 0, yk = k(u, [1.4, 0], [1.8, 36]);
      kisi(D, p, x, 1, { yur: u < .6 ? ad(x) : null, gz: 1, by: 4, ks: 2.4, kg: 2.4, ag: .9, kiz: 1, titre: f, cok: k(u, [.4, 0], [.7, 18], [1.4, 18], [1.8, 0]), sol: [k(u, [.5, -56], [1.4, -14]), -14 - yk], sag: [k(u, [.5, 56], [1.4, 14]), -14 - yk], onde: () => { if (u > 1.4) top(D, 0, k(u, [1.4, 2], [1.8, -50]), 14, u * 60); } });
      if (u <= 1.4) serili(D, k(u, [.5, 1], [1.4, .14]), k(u, [.5, 0], [1.4, 1]));
    }],
    [1.5, 'Buruşturup ekrana fırlatır', (D, p, u) => {
      kisi(D, p, SX, 1, { gz: 1, ac: 1, ks: 2.8, kg: 2.8, ag: 1, kiz: 1, eg: k(u, [0, 0], [.5, 15], [.7, -12], [1.2, 0]), sol: [-54, -34], sag: [k(u, [0, 14], [.5, 68], [.7, 26]), k(u, [0, -50], [.5, -96], [.7, -64])], onde: () => { if (u < .6) top(D, k(u, [0, 0], [.5, 70]), k(u, [0, -50], [.5, -104]), 14, 80); } });
      if (u >= .6) vurus(D, kis((u - .6) / .3, 0, 1), Math.max(0, u - .9), k(u, [1.1, 0], [1.5, 40]));
    }],
    [2.4, 'Söylene söylene koltuğuna yürür', (D, p, u, t) => {
      koltuk(D, k(u, [.3, 0], [1.1, 1])); const x = k(u, [0, SX], [2, CX]);
      kisi(D, p, x, 1, { yur: u < 2 ? ad(x) * 1.4 : null, yon: -1, gz: 1, bx: -4, ks: 2.8, kg: 2.8, ag: 1, kiz: 1, buhar: t, sol: [-54, -18], sag: [54, -18] });
      if (u < 1) vurus(D, 1, .6 + u, 40 + u * 160);
    }],
    [1e9, 'Kollarını bağlayıp sinirli sinirli oturur', (D, p, u, t) => {
      const z = u % 6; koltuk(D, 1);
      kisi(D, p, CX, 1, { otur: .01 + (u < .4 ? 0 : Math.max(0, sin(u * 14)) * 6), bagli: 1, gz: 1, kiz: u < 5, cok: k(u, [0, -6], [.25, 10], [.5, 6]), bx: z < 3 ? 5 : z < 4.4 ? 0 : -5, ac: z > 3 && z < 4.4 ? .5 : .8, ks: 2.4, kg: 2.4, ag: 1, buhar: u < 8 ? t : null }); kolcak(D);
    }],
  ];
  const bul = (t, bit) => {
    if (bit != null && t >= bit) { let u = t - bit; for (let i = 0; i < bitis.length; i++) { if (u < bitis[i][0]) return [bitis[i], u, 10 + i]; u -= bitis[i][0]; } }
    let u = t; for (let i = 0; i < giris.length; i++) { if (u < giris[i][0]) return [giris[i], u, i]; u -= giris[i][0]; }
    const n = Math.floor(u / YARIM) % 2; return [[0, n ? 'Soluna geçip okur' : 'Sağına geçip okur', dongu], u, 8 + n];
  };
  const cizim = (t, bit, tip) => { const [s, u] = bul(t, bit), D = tuval(TIP[tip]); s[2](D, tip, u, t, bit == null ? 0 : bit < TG ? 320 : dyer(bit - TG)); return D.L; };
  const N = P => P.map(q => r1(q[0]) + ' ' + r1(q[1])).join(' ');
  const svg = (t, bit, tip) => { const R = TIP[tip]; return cizim(t, bit, tip).map(e => e.P
    ? `<polygon points="${N(e.P)}" fill="${e.c}"${e.o && e.o.sil != null ? ` opacity="${e.o.sil}"` : ''}${R.kalem ? (e.o && e.o.ince ? '' : ` stroke="${R.kalem}" stroke-width="2" stroke-linejoin="round"`) : e.o && e.o.golge ? ` stroke="${R.kenar}" stroke-width="1.4" stroke-linejoin="round"` : ''}/>`
    : `<polyline points="${N(e.H)}" fill="none" stroke="${e.c}" stroke-width="${r1(e.w)}" stroke-linecap="round" stroke-linejoin="round"/>`).join(''); };
  // piksel çizim: her kare 2,5 birim; sonuç 256x64 renk dizisi (boş = saydam)
  const PW = 256, PH = 64, PB = EN / PW;
  const piksel = (t, bit) => {
    const A = new Array(PW * PH).fill(null), R = TIP.piksel;
    const boya = (P, c) => { let a = 1e9, b = -1e9; for (const q of P) { a = Math.min(a, q[1]); b = Math.max(b, q[1]); } for (let j = Math.max(0, Math.floor(a / PB)); j < Math.min(PH, b / PB + 1); j++) { const y = (j + .5) * PB, X = []; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; if (p[1] <= y !== q[1] <= y) X.push(p[0] + (y - p[1]) / (q[1] - p[1]) * (q[0] - p[0])); } X.sort((m, n) => m - n); for (let i = 0; i + 1 < X.length; i += 2) for (let x = Math.max(0, Math.round(X[i] / PB)); x < Math.min(PW, Math.round(X[i + 1] / PB)); x++) A[j * PW + x] = c; } };
    for (const e of cizim(t, bit, 'piksel')) {
      if (e.P) { if (e.o && e.o.sil != null && e.o.sil < .35) continue; if (e.o && e.o.golge) { const cx = e.P.reduce((s, q) => s + q[0], 0) / e.P.length, cy = e.P.reduce((s, q) => s + q[1], 0) / e.P.length; boya(e.P.map(q => [q[0] + Math.sign(q[0] - cx) * PB, q[1] + Math.sign(q[1] - cy) * PB]), R.kenar); } boya(e.P, e.c); }
      else for (let i = 0; i + 1 < e.H.length; i++) { const p = e.H[i], q = e.H[i + 1], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / PB)), w = Math.max(1, Math.round(e.w / PB)); for (let s = 0; s <= n; s++) { const x = Math.round((p[0] + (q[0] - p[0]) * s / n) / PB - w / 2), y = Math.round((p[1] + (q[1] - p[1]) * s / n) / PB - w / 2); for (let a = 0; a < w; a++) for (let b = 0; b < w; b++) if (x + a >= 0 && x + a < PW && y + b >= 0 && y + b < PH) A[(y + b) * PW + x + a] = e.c; } }
    }
    return A;
  };
  const pikselSvg = (t, bit) => { const A = piksel(t, bit); let s = ''; for (let j = 0; j < PH; j++) for (let i = 0; i < PW;) { const c = A[j * PW + i]; let e = i + 1; while (e < PW && A[j * PW + e] === c) e++; if (c) s += `<rect x="${i * PB}" y="${j * PB}" width="${(e - i) * PB}" height="${PB}" fill="${c}"/>`; i = e; } return `<g shape-rendering="crispEdges">${s}</g>`; };
  kok.Bekleme = { yer: () => yerX, renk: o => Object.assign(TIP.cizgi, o), svg, piksel, pikselSvg, ad: (t, b) => bul(t, b)[0][1], no: (t, b) => bul(t, b)[2], TG, YARIM, PW, PH, bitisSn: bitis.slice(0, 3).reduce((a, s) => a + s[0], 0), sureler: giris.map(s => s[0]), adlar: giris.map(s => s[1]), bitisler: bitis.map(s => [s[0], s[1]]) };
})(typeof window === 'undefined' ? globalThis : window);
if (typeof module !== 'undefined') module.exports = globalThis.Bekleme;
