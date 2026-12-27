/* cetvel-oku.js : paftaya konmuş hazır metraj cetvellerini okur (Revit "Schedule", "Material Takeoff"; Türkçe, İngilizce, İspanyolca, Portekizce başlık).
 * yazilar: [{ text, p:{x,y}, h, rot }] · cizgiler: [{ a, b }] (metre ya da tek birim; oranla çalışır).
 * Döner: [{ baslik, sutun: [ad…], satir: [{ tip, kat, adet, boy, alan, hacim, poz, olcu }], toplam: { adet, alan, hacim }, tutar }]
 * tutar: satırların toplamı cetvelin kendi genel toplamıyla uyuşuyor mu. Hiçbir hesabı değiştirmez, yalnız okur. */
(function (root, f) { const m = f(); if (typeof module === 'object' && module.exports) module.exports = m; root.MetrajCetvel = m; })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const nr = s => String(s || '').toLocaleUpperCase('tr').replace(/İ/g, 'I').replace(/Ş/g, 'S').replace(/Ğ/g, 'G').replace(/Ü/g, 'U').replace(/Ö/g, 'O').replace(/Ç/g, 'C').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  const BAS = [
    ['tip', /^(FAMILY( AND)?( TYPE)?|TYPE( MARK| NAME)?|TIP(I| ADI)?|AILE VE TIP|TIPO|FAMILIA Y TIPO)$/], ['adet', /^(COUNT|ADET|SAYI|MIKTAR|RECUENTO|CONTAGEM|QTY|QUANTITY)$/],
    ['hacim', /^((MATERIAL ?: ?)?VOLUME|HACIM|VOLUMEN)$/], ['alan', /^((MATERIAL ?: ?)?AREA|ALAN)$/], ['boy', /^((CUT |SYSTEM )?LENGTH|BOY|UZUNLUK|LONGITUD|COMPRIMENTO)$/],
    ['kat', /^((TOP |BASE |REFERENCE )?LEVEL|KAT|SEVIYE|NIVEL)$/], ['poz', /^(MARK|POZ|ISARET|MARCA)$/], ['malzeme', /^((MATERIAL ?: ?)?(MATERIAL|NAME)|MALZEME)$/], ['en', /^(WIDTH|GENISLIK|EN)$/], ['aciklama', /^(COMMENTS?|ACIKLAMA|YORUM(LAR)?)$/]];
  const basMi = t => { const n = nr(t); const e = BAS.find(q => q[1].test(n)); return e ? e[0] : null; };
  const say = s => { const m = String(s || '').replace(/\s/g, '').match(/^-?\d[\d.,]*/); if (!m) return null; let v = m[0]; const n = v.lastIndexOf(','), d = v.lastIndexOf('.'); if (n >= 0 && d >= 0) v = n > d ? v.replace(/\./g, '').replace(',', '.') : v.replace(/,/g, ''); else if (n >= 0) v = /,\d{3}$/.test(v) && v.length > 4 ? v.replace(/,/g, '') : v.replace(',', '.'); const x = parseFloat(v); return Number.isFinite(x) ? x : null; };
  /** Tip adından ölçü (cm): "C1 30 40", "F7 200 200 60", "C8 D40", "C1 (300X500)" mm, "300 x 700mm". Döner { b, h, t, cap } metre */
  function olcu(tip) {
    const s = nr(tip), mm = /MM\b/.test(s) || /\d{3,4} ?[X\/] ?\d{3,4}/.test(s) && !/\d{3} \d{3} \d{2}\b/.test(s), kk = mm ? 1 : 10, k = { cev: v => Math.round(v * kk) / 1000 }; let m;
    if ((m = s.match(/\bD ?(\d{2,4})\b/)) && !/\d ?[X\/ ] ?\d/.test(s.replace(m[0], ''))) return { cap: k.cev(m[1]) };
    if ((m = s.match(/(?:^|[^\dA-Z])(\d{2,4}) ?[X\/ ] ?(\d{2,4})(?: ?[X\/ ] ?(\d{2,3}))?(?: ?MM)?\)?$/))) return { b: k.cev(m[1]), h: k.cev(m[2]), t: m[3] ? k.cev(m[3]) : undefined };
    if ((m = s.match(/(?:^|[^\dA-Z])(\d{2,3})(?: ?MM)?$/))) return { t: k.cev(m[1]) }; return null;
  }
  function oku(yazilar, cizgiler) {
    const T = yazilar.filter(t => t && t.text && Math.abs(Math.sin((t.rot || 0) * Math.PI / 180)) < 0.02 && t.h > 0).map(t => ({ s: String(t.text).trim(), x: t.p.x, y: t.p.y, h: t.h, b: basMi(t.text) })), out = [];
    const D = (cizgiler || []).filter(c => Math.abs(c.a.x - c.b.x) < 1e-3 * Math.max(1, Math.abs(c.a.y - c.b.y)) && Math.abs(c.a.y - c.b.y) > 1e-6);
    const kul = new Set();
    for (const v of T.filter(t => t.b === 'hacim' || t.b === 'alan')) { if (kul.has(v)) continue;
      // başlık satırı: aynı yükseklikteki başlık hücreleri, soldaki "tip"ten bir sonraki "tip"e kadar
      const S = T.filter(t => Math.abs(t.y - v.y) < 0.5 * v.h && Math.abs(t.h - v.h) < 0.25 * v.h).sort((a, b) => a.x - b.x), tp = S.filter(t => t.b === 'tip'); if (!tp.length) continue;
      // başlığın içinde olduğu tablo: dikey çizgilerden hücre sınırları
      const yk = v.y + 0.4 * v.h; let dk = [...new Set(D.filter(c => Math.min(c.a.y, c.b.y) <= yk && Math.max(c.a.y, c.b.y) >= yk).map(c => Math.round(c.a.x / v.h * 20) / 20 * v.h))].sort((a, b) => a - b); let kay = 0;
      if (dk.length < 3) { // çizgisi resim olarak basılmış cetvel: sütunlar, alt satırlardaki yazıların hizasından
        const x0 = S[0].x - 6 * v.h, x1 = S[S.length - 1].x + 8 * v.h, A = T.filter(t => t.y < v.y - 0.7 * v.h && t.y > v.y - 60 * v.h && t.x > x0 && t.x < x1 && Math.abs(t.h - v.h) < 0.25 * v.h && !t.b), g = new Map(); for (const t of A) { const k = Math.round(t.x / (0.3 * v.h)); g.set(k, (g.get(k) || 0) + 1); }
        const enCok = Math.max(0, ...g.values()); dk = []; for (const [k, n] of [...g.entries()].sort((p, q) => p[0] - q[0])) if (n >= Math.max(2, 0.4 * enCok) && (!dk.length || k * 0.3 * v.h - dk[dk.length - 1] > 1.2 * v.h)) dk.push((k - 0.6) * 0.3 * v.h); if (dk.length < 3) continue; dk.push(dk[dk.length - 1] + 12 * v.h); kay = 0.25; }
      const huc = x => { let i = -1; for (let q = 0; q < dk.length; q++) if (dk[q] <= x + 0.05 * v.h) i = q; return i; };
      const hb = t => huc(t.x + kay * t.s.length * t.h); const iv = hb(v); if (iv < 0) continue; let i0 = iv, i1 = iv; const dolu = i => S.some(t => hb(t) === i); while (i0 > 0 && dolu(i0 - 1) && dk[i0] - dk[i0 - 1] < 40 * v.h) i0--; while (i1 + 2 < dk.length && dolu(i1 + 1) && dk[i1 + 2] - dk[i1 + 1] < 40 * v.h) i1++;
      const kol = new Map(); for (const t of S) { const i = hb(t); if (i < i0 || i > i1) continue; if (t.b && !kol.has(i) && ![...kol.values()].includes(t.b)) kol.set(i, t.b); kul.add(t); } if (![...kol.values()].includes('tip')) continue;
      const X0 = dk[i0], X1 = dk[i1 + 1]; const alt = T.filter(t => t.x >= X0 - 0.1 * v.h && t.x < X1 && t.y < v.y - 0.7 * v.h).sort((a, b) => b.y - a.y);
      const R = []; let son = v.y; for (const t of alt) { if (son - t.y > 7 * v.h) break; let r = R[R.length - 1]; if (!r || r.y - t.y > 0.5 * v.h) R.push(r = { y: t.y, c: [] }); if (t.b === 'hacim' || t.b === 'alan') { R.pop(); break; } r.c.push(t); son = t.y; }
      const satir = [], toplam = {}; let onceki = null; for (const r of R) { const h = {}; for (const t of r.c.sort((a, b) => a.x - b.x)) { const k = kol.get(huc(t.x)); if (k) h[k] = h[k] ? h[k] + ' ' + t.s : t.s; } const hep = nr(r.c.map(t => t.s).join(' '));
        if (/^(GRAND TOTAL|TOTAL|GENEL TOPLAM|TOPLAM)/.test(hep)) { const a = hep.match(/(?:TOTAL|TOPLAM) ?=?:? ?(\d+)/); toplam.adet = a ? +a[1] : say(h.adet); toplam.hacim = say(h.hacim); toplam.alan = say(h.alan); break; }
        const q = { tip: h.tip || '', kat: h.kat || '', adet: say(h.adet), boy: say(h.boy), degisken: /\.\.\.|VARIES|DEGISIR/.test(nr(h.boy || '')), alan: say(h.alan), hacim: say(h.hacim), poz: h.poz || '', malzeme: h.malzeme || '', en: say(h.en) };
        if (!q.tip || q.hacim === null && q.alan === null) { if (onceki && h.kat) onceki.kat += ' ' + h.kat; continue; } if (q.adet === null) q.adet = 1; q.olcu = olcu(q.tip); satir.push(q); onceki = q; }
      if (!satir.length) continue; const ust = T.filter(t => t.y > v.y + 0.8 * v.h && t.y < v.y + 9 * v.h && t.x >= X0 && t.x < X1 && !t.b).sort((a, b) => b.y - a.y || a.x - b.x), top = k => satir.reduce((a, q) => a + (q[k] || 0), 0);
      out.push({ baslik: ust.filter(t => Math.abs(t.y - (ust[0] || {}).y) < v.h).map(t => t.s).join(' '), sutun: [...kol.entries()].sort((a, b) => a[0] - b[0]).map(q => q[1]), satir, toplam, hesap: { adet: top('adet'), hacim: top('hacim'), alan: top('alan') }, kutu: { x0: X0, x1: X1, y1: v.y }, cizgisiz: kay > 0 }); }
    // yan yana bölünmüş cetvel: genel toplam yalnız son parçada yazar
    out.sort((a, b) => Math.abs(b.kutu.y1 - a.kutu.y1) > 0.5 ? b.kutu.y1 - a.kutu.y1 : a.kutu.x0 - b.kutu.x0); const son = []; for (const c of out) { const o = son[son.length - 1]; if (o && o.toplam.adet === undefined && o.sutun.join() === c.sutun.join() && Math.abs(o.kutu.y1 - c.kutu.y1) < 0.5) { o.satir.push(...c.satir); o.toplam = c.toplam; for (const k in o.hesap) o.hesap[k] += c.hesap[k]; o.kutu.x1 = c.kutu.x1; } else son.push(c); }
    for (const c of son) { const h = c.toplam.hacim, a = c.toplam.adet; c.tutar = (h ? Math.abs(c.hesap.hacim - h) <= Math.max(0.005 * c.satir.length + 0.01, 0.002 * h) : null); c.adetTutar = a ? a === c.hesap.adet : null; }
    // çizgisi okunamayan cetvelde sütun tahmindir: yalnız kendi genel toplamını tutturan verilir
    return son.filter(c => !c.cizgisiz || (c.tutar === true && c.adetTutar !== false));
  }
  return { oku, olcu, basMi, say };
});
