/* 3 nokta ile duvar: elle duvar ekleme hesabı. Tarayıcıda window.UCNOKTA, Node'da module.exports.
 * Koordinatlar metre, y yukarı (aracın plan düzeni). Dönen parça wallPieces() parçasıyla aynı biçimdedir:
 * { a, b (orta çizgi uçları), len, t (m, 0,5 cm'e yuvarlı), layer, plan } + { elle: true, yuz: [dört köşe] }.
 * Böylece örgü, sıva, kapı pencere düşümü ve Excel ayrıca değiştirilmeden onu da sayar. */
(function (root) {
  'use strict';
  const EN_AZ = 0.03, EN_COK = 1.5; // 3 cm'den ince ya da 1,5 m'den kalın "duvar" yanlış tıklamadır
  const yuvar = t => Math.round(t * 200) / 200;
  const uz = (p, q) => Math.hypot(q.x - p.x, q.y - p.y);

  /** p1, p2: duvarın bir yüzünün iki ucu; p3: karşı yüzde herhangi bir nokta (uçların hizasını aşabilir). */
  function duvar(p1, p2, p3, ek) {
    const L = uz(p1, p2);
    if (!(L >= 0.05)) return { hata: 'İlk iki nokta aynı yerde. Duvarın iki ucuna tıklayın.' };
    const ux = (p2.x - p1.x) / L, uy = (p2.y - p1.y) / L, nx = -uy, ny = ux;
    const d = (p3.x - p1.x) * nx + (p3.y - p1.y) * ny, t = Math.abs(d); // dik uzaklık = kalınlık
    if (t < EN_AZ) return { hata: 'Üçüncü nokta duvarın karşı yüzünde olmalı.' };
    if (t > EN_COK) return { hata: `Kalınlık ${t.toFixed(2).replace('.', ',')} m çıktı. Üçüncü noktayı duvarın karşı yüzüne tıklayın.` };
    return parca({ x: p1.x + nx * d / 2, y: p1.y + ny * d / 2 }, { x: p2.x + nx * d / 2, y: p2.y + ny * d / 2 }, t, Math.sign(d), ek);
  }
  function parca(a, b, t, yan, ek) {
    const L = uz(a, b), nx = -(b.y - a.y) / L * t / 2, ny = (b.x - a.x) / L * t / 2;
    return Object.assign({ a, b, len: L, t: yuvar(t), layer: '3 nokta', plan: null, elle: true, yan,
      yuz: [{ x: a.x + nx, y: a.y + ny }, { x: b.x + nx, y: b.y + ny }, { x: b.x - nx, y: b.y - ny }, { x: a.x - nx, y: a.y - ny }] }, ek || {});
  }

  /** Sürekli çizim: aynı yüz boyunca tıklanan noktalar, ilk parçanın kalınlığı ve yanı korunur.
   *  Köşede orta çizgiler kesiştirilir; boy × kalınlık köşeyi ne iki kez ne eksik sayar. */
  function zincir(nokta, t, yan, kapali, ek) {
    const P = nokta.filter((p, i) => !i || uz(p, nokta[i - 1]) >= 0.05);
    if (kapali && P.length > 2 && uz(P[0], P[P.length - 1]) < 0.05) P.pop();
    const n = P.length, m = kapali && n > 2 ? n : n - 1, dog = [];
    for (let i = 0; i < m; i++) { const p = P[i], q = P[(i + 1) % n], L = uz(p, q), ux = (q.x - p.x) / L, uy = (q.y - p.y) / L, k = yan * t / 2;
      dog.push({ p: { x: p.x - uy * k, y: p.y + ux * k }, q: { x: q.x - uy * k, y: q.y + ux * k }, ux, uy, A: p, B: q }); }
    const kes = (e, f) => { const den = e.ux * f.uy - e.uy * f.ux; if (Math.abs(den) < 0.02) return null; // neredeyse doğru devam: uçlar yerinde kalır
      const s = ((f.p.x - e.p.x) * f.uy - (f.p.y - e.p.y) * f.ux) / den; return { x: e.p.x + e.ux * s, y: e.p.y + e.uy * s }; };
    for (let i = 0; i < m; i++) { const j = i + 1 < m ? i + 1 : kapali && n > 2 ? 0 : -1; if (j < 0) continue; const X = kes(dog[i], dog[j]); if (X) { dog[i].q = X; dog[j].p = X; } }
    return dog.filter(d => uz(d.p, d.q) >= 0.05).map(d => parca(d.p, d.q, t, yan, Object.assign({ yuzA: d.A, yuzB: d.B }, ek))); // yuzA, yuzB: tıklanan yüzün köşeleri
  }

  /** Çizilen duvarın plandaki şekli: { len, cokgen: [[dört köşe]…] }. Köşede iki yüz de gönyeli birleşir. */
  function sekil(nokta, t, yan, kapali) {
    const Z = zincir(nokta, t, yan, kapali), ters = (p, o) => ({ x: 2 * p.x - o.x, y: 2 * p.y - o.y });
    return { len: Z.reduce((s, d) => s + d.len, 0), cokgen: Z.map(d => [d.yuzA, d.yuzB, ters(d.b, d.yuzB), ters(d.a, d.yuzA)]) };
  }

  /** Elle eklenen parçanın aracın zaten bulduğu duvarların üstüne gelen kısmı: [{ s0, s1, pc }], metre, parçanın başından. */
  function cakisan(y, duvarlar) {
    const L = y.len, ux = (y.b.x - y.a.x) / L, uy = (y.b.y - y.a.y) / L, ar = [];
    for (const pc of duvarlar || []) {
      const l = uz(pc.a, pc.b); if (l < 0.05) continue;
      if (Math.abs(((pc.b.x - pc.a.x) * uy - (pc.b.y - pc.a.y) * ux) / l) > 0.035) continue; // 2°
      const dik = Math.abs(((pc.a.x + pc.b.x) / 2 - y.a.x) * -uy + ((pc.a.y + pc.b.y) / 2 - y.a.y) * ux);
      if (dik > Math.max(y.t, pc.t) / 2) continue; // yan yana iki ayrı duvar çakışma değildir
      const s = [pc.a, pc.b].map(p => (p.x - y.a.x) * ux + (p.y - y.a.y) * uy).sort((a, b) => a - b), s0 = Math.max(0, s[0]), s1 = Math.min(L, s[1]);
      if (s1 - s0 > 0.05) ar.push({ s0, s1, pc });
    }
    return ar.sort((a, b) => a.s0 - b.s0);
  }
  /** Yalnız eksik kalan boyu ekle: { ekle: [parça…], var: zaten sayılmış boy }. */
  function eksigi(y, duvarlar) {
    const L = y.len, ux = (y.b.x - y.a.x) / L, uy = (y.b.y - y.a.y) / L, bos = [], C = cakisan(y, duvarlar), az = C.length ? Math.max(0.1, y.t) : 0.05; let s = 0, varL = 0; // sayılmış duvarın ucunda kalan köşe payı eksik değildir
    for (const c of C) { if (c.s0 - s > az) bos.push([s, c.s0]); if (c.s1 > s) { varL += c.s1 - Math.max(s, c.s0); s = c.s1; } }
    if (L - s > az) bos.push([s, L]);
    const n = q => ({ x: y.a.x + ux * q, y: y.a.y + uy * q });
    return { var: varL, ekle: bos.map(([p, q]) => parca(n(p), n(q), y.t, y.yan, { layer: y.layer, plan: y.plan, mat: y.mat, grup: y.grup })) };
  }
  /** Elle duvarları modele ekler: eksik boy model.walls'a girer, kat atanır, duvarı bulunamamış kapı ve pencere yeni duvara bağlanır.
   *  Tek çizimle gösterilen tekrar katlarda (1.-4. kat planı, plan.kopyaOf) duvar her kata ayrı girer; çakışma yalnız aynı katın içinde aranır.
   *  Metrajın toplamına almadığı parça (45 cm taş duvar, 3 m'den kısa kalınlık) sayılmış duvar değildir: elle duvar onun yerine geçer, açıklığı da ona bağlanır.
   *  bagla = MetrajCore.openingOnWall, supheli = MetrajCore.duvarSupheli. Dönüş: { rapor: [{ boy, eklenen, var, aciklik, kat, disi }], geriAl() }.
   *  Hesaptan önce, her değişiklikte geriAl() ile birlikte çağrılır. */
  function modeleEkle(model, elleler, bagla, supheli) {
    const W = model.walls || (model.walls = []), n0 = W.length, bagli = [], rapor = [], planlar = model.plans || [], sayilmaz = new Set();
    if (supheli) { const top = new Map(), sn = new Map(), ka = w => (w.plan || '') + '|' + w.t.toFixed(3); for (const w of W) { top.set(w.plan || '', (top.get(w.plan || '') || 0) + w.len); sn.set(ka(w), (sn.get(ka(w)) || 0) + w.len); } for (const w of W) if (supheli(w.t, sn.get(ka(w)), top.get(w.plan || ''))) sayilmaz.add(w); }
    // en küçük kutulu plan; kutuların dışında kalan duvar (bahçe duvarı) 5 m içindeki en yakın plana yazılır
    const kat = m => { let e = null, ea = Infinity, y = null, yu = 5; for (const p of planlar) { const b = p.bbox; if (!b || p.kopyaOf) continue; const u = Math.hypot(Math.max(0, b.x0 - m.x, m.x - b.x1), Math.max(0, b.y0 - m.y, m.y - b.y1)); if (u <= 1) { const al = (b.x1 - b.x0) * (b.y1 - b.y0); if (al < ea) { ea = al; e = p.id; } } else if (u < yu) { yu = u; y = p.id; } } return e ? { id: e, u: 0 } : y ? { id: y, u: yu } : null; };
    const orta = y => ({ x: (y.a.x + y.b.x) / 2, y: (y.a.y + y.b.y) / 2 }), grup = new Map(); for (const y of elleler) if (!y.hata && y.grup) { const k = kat(orta(y)), g = grup.get(y.grup); if (k && (!g || k.u < g.u)) grup.set(y.grup, k); } // tek seferde çizilen duvar bütün olarak bir kata yazılır
    for (const y of elleler) {
      const ozet = { boy: y.len || 0, eklenen: 0, var: 0, aciklik: 0, kat: 0, disi: false }; rapor.push(ozet); if (y.hata) continue;
      const kt0 = (y.grup && grup.get(y.grup)) || kat(orta(y)), ana = y.plan || (kt0 && kt0.id) || null, yeni = [], yerine = new Set(); ozet.disi = !!planlar.length && !ana;
      for (const plan of [ana].concat(planlar.filter(p => ana && p.kopyaOf === ana).map(p => p.id))) {
        const katta = W.filter(w => (w.plan || null) === plan), pl = Object.assign({}, y, { plan }), e = eksigi(pl, katta.filter(w => !sayilmaz.has(w))); ozet.var += e.var; ozet.kat++;
        for (const c of cakisan(pl, katta)) if (sayilmaz.has(c.pc)) yerine.add(c.pc);
        for (const pc of e.ekle) { W.push(pc); yeni.push(pc); ozet.eklenen += pc.len; }
      }
      if (yeni.length && bagla) for (const o of (model.doors || []).concat(model.windows || [])) {
        if (!o.mid || !(o.w > 0) || (o.wall >= 0 && W[o.wall] && !yerine.has(W[o.wall]))) continue;
        const kt = planlar.find(p => (o.rooms || []).some(k => (p.rooms || []).includes(k))), P = kt ? kt.id : ana, r = bagla(o, yeni.filter(w => w.plan === P), o.src === 'etiket' ? 1.6 : 0.5); if (!r) continue;
        bagli.push([o, o.wall, o.wallCov]); o.wall = W.indexOf(r.pc); o.wallCov = r.covered; ozet.aciklik++;
      }
    }
    return { rapor, geriAl() { W.length = n0; for (const [o, w, c] of bagli.reverse()) { if (w === undefined) { delete o.wall; delete o.wallCov; } else { o.wall = w; o.wallCov = c; } } bagli.length = 0; } };
  }
  const api = { duvar, zincir, sekil, cakisan, eksigi, modeleEkle, EN_AZ, EN_COK };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.UCNOKTA = api;
})(typeof self !== 'undefined' ? self : this);
