/* Demir kesim ve sipariş listesi (danışman, 27 Aralık 2026).
 * Girdi: [{ d: çap mm, L: boy m, n: adet }] (C.donati etiketleri, kat ve eleman tekrarıyla çarpılmış). Boylar 1 cm'ye yuvarlanır.
 * Yöntem: her çapta parçalar standart boya (12 m) yerleştirilir; üç yerleştirmenin en az çubuk isteyeni alınır.
 * altSinir = toplam boy / stok boyu, yukarı yuvarlı: hiçbir kesim planı bundan az çubukla olmaz. */
(function (g, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else g.MetrajDemirKesim = f(); })(this, function () {
  'use strict';
  const birimKg = d => 0.00617 * d * d; // aracın kullandığı kg/m
  /** Kalan parçalardan kapasiteyi en çok dolduran takım (sınırlı torba); ilk: zorunlu parçanın sırası ya da -1 */
  function takim(B, K, kap, ilk) {
    const sec = new Array(B.length).fill(0); let bos = kap; if (ilk >= 0) { sec[ilk] = 1; bos -= B[ilk]; }
    const nereden = new Int32Array(bos + 1).fill(-1), once = new Int32Array(bos + 1), kac = new Int32Array(bos + 1), var_ = new Uint8Array(bos + 1); var_[0] = 1;
    for (let i = 0; i < B.length; i++) { const l = B[i], en = K[i] - sec[i]; if (en <= 0 || l > bos) continue; kac.fill(0);
      for (let s = l; s <= bos; s++) if (!var_[s] && var_[s - l] && kac[s - l] < en) { var_[s] = 1; kac[s] = kac[s - l] + 1; nereden[s] = i; once[s] = s - l; }
      if (var_[bos]) break; }
    let s = bos; while (!var_[s]) s--; while (s > 0) { sec[nereden[s]]++; s = once[s]; } return sec;
  }
  function yerlestir(B, N, kap, tur) {
    const K = N.slice(), P = []; let kalan = K.reduce((a, b) => a + b, 0);
    while (kalan > 0) { let sec; const ilk = K.findIndex(v => v > 0); // B büyükten küçüğe
      if (tur === 'sirayla') { sec = B.map(() => 0); let bos = kap; for (let i = 0; i < B.length; i++) { const a = Math.min(K[i], Math.floor(bos / B[i])); sec[i] = a; bos -= a * B[i]; } }
      else if (tur === 'uzun') { sec = takim(B, K, kap, ilk); }
      else { sec = B.map(() => 0); const a = Math.min(K[ilk], Math.floor(kap / B[ilk])), K2 = K.slice(); K2[ilk] -= a; const t = takim(B, K2, kap - a * B[ilk], -1); t.forEach((v, i) => { sec[i] = v; }); sec[ilk] += a; }
      let kez = Infinity; sec.forEach((v, i) => { if (v) kez = Math.min(kez, Math.floor(K[i] / v)); });
      sec.forEach((v, i) => { K[i] -= v * kez; kalan -= v * kez; }); P.push({ kez, sec }); }
    return P;
  }
  function kes(cubuklar, sec) {
    const o = Object.assign({ stok: 12, testere: 0 }, sec), kap = Math.round(o.stok * 100), pay = Math.round(o.testere * 100), G = new Map(), uzun = new Map();
    for (const c of cubuklar || []) { const n = Math.round(c.n), L = Math.round(c.L * 100); if (!(n > 0) || !(L > 0) || !(c.d > 0)) continue;
      const M = L > kap ? uzun : G; if (!M.has(c.d)) M.set(c.d, new Map()); const m = M.get(c.d); m.set(L, (m.get(L) || 0) + n); }
    const caplar = [], don = new Set([...G.keys(), ...uzun.keys()]);
    for (const d of [...don].sort((a, b) => a - b)) {
      const m = [...(G.get(d) || new Map())].sort((a, b) => b[0] - a[0]), B = m.map(e => e[0] + pay), N = m.map(e => e[1]), kg = birimKg(d);
      let en = []; if (B.length) { let enAz = Infinity; for (const t of ['uzun', 'cok', 'sirayla']) { const P = yerlestir(B, N, kap + pay, t), a = P.reduce((q, p) => q + p.kez, 0); if (a < enAz || (a === enAz && P.length < en.length)) { enAz = a; en = P; } } }
      const net = m.reduce((a, e) => a + e[0] * e[1], 0) / 100, adet = en.reduce((a, p) => a + p.kez, 0), alinan = adet * o.stok;
      const plan = en.map(p => { const parca = []; let dolu = 0; p.sec.forEach((v, i) => { if (v) { parca.push({ L: m[i][0] / 100, n: v }); dolu += v * m[i][0]; } }); return { kez: p.kez, parca, artik: (kap - dolu) / 100 }; }).sort((a, b) => b.kez - a.kez);
      caplar.push({ d, kgm: kg, parca: m.map(e => ({ L: e[0] / 100, n: e[1], boy: e[0] * e[1] / 100, kg: e[0] * e[1] / 100 * kg })), net, netKg: net * kg, cubuk: adet, altSinir: Math.ceil(net / o.stok - 1e-9), alinan, siparisKg: alinan * kg, fireKg: (alinan - net) * kg, fire: alinan ? (alinan - net) / alinan : 0, plan,
        uzun: [...(uzun.get(d) || new Map())].map(e => ({ L: e[0] / 100, n: e[1] })) }); }
    const T = k => caplar.reduce((a, c) => a + c[k], 0), al = T('alinan');
    return { stok: o.stok, caplar, netKg: T('netKg'), siparisKg: T('siparisKg'), fireKg: T('fireKg'), fire: T('siparisKg') ? T('fireKg') / T('siparisKg') : 0, cubuk: T('cubuk'), uzunVar: caplar.some(c => c.uzun.length) };
  }
  /** MetrajDemirTekrar.hesapla(...).kalem -> kesilecek çubuklar; topla ile aynı çarpanlar. off: çıkarılan katmanlar, katEl: elle kat sayısı */
  function kalemden(kalem, off, katEl) { return (kalem || []).filter(k => !(off && off[k.katman])).map(k => ({ d: k.d, L: k.L, n: k.n * (katEl && katEl[k.pafta] >= 0 ? katEl[k.pafta] : k.kat) * k.tip })); }
  return { kes, kalemden, birimKg };
});
