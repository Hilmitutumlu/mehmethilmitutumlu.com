/* Donatı özet tablosu okuma (profesör, 24 Aralık 2026).
 * Bazı ülkelerin statik programları her detayın altına çap çap toplam boy ve ağırlık veren küçük bir tablo basar
 * (Brezilya: "Resumo do aço": AÇO, DIAM (mm), C.TOTAL (m), QUANT, PESO (kg)). Etiketlerde "58x" gibi eleman tekrarı
 * ayrı yazıldığı için etiketleri toplamak eksik kalır; tablo toplamı tekrarları içerir ve doğrudur.
 * Gerçek dosyada yalnız Portekizce tabloyla denendi; İspanyolca başlıklar tahminidir. */
(function (g, f) { if (typeof module === 'object' && module.exports) module.exports = f(); else g.MetrajDonatiOzet = f(); })(this, function () {
  'use strict';
  const nrm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
  const BASLIK = /^(RESUMO (DO|DE) ACO|RESUMEN (DE|DEL) (ACERO|HIERRO)S?)/;
  const say = s => { const t = String(s).trim(); if (!/^\d+(?:[.,]\d+)?$/.test(t)) return NaN; return parseFloat(t.replace(',', '.')); };
  /** texts: [{s, x, y, h, l}] (metre ya da çizim birimi fark etmez; ölçü yazı boyundan alınır). Sonuç yoksa null. */
  function oku(texts) {
    const T = (texts || []).map(t => ({ s: String(t.s || '').trim(), n: nrm(t.s), x: t.x, y: t.y, h: t.h || 0, l: t.l })).filter(t => t.s);
    const B = T.filter(t => BASLIK.test(t.n)); if (!B.length) return null;
    const tablolar = [];
    for (const b of B) {
      const yakin = T.filter(t => t !== b && t.y < b.y - b.h * 0.3 && t.y > b.y - b.h * 32 && Math.abs(t.x - b.x) < b.h * 22);
      const bul = rx => yakin.filter(t => rx.test(t.n) && b.y - t.y < b.h * 6).sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y))[0];
      const kD = bul(/^(DIAM|DIAMETRO|BITOLA|Ø)\.?$/), kB = bul(/^(C\.? ?TOTAL|COMP\.? ?TOTAL|LARGO TOTAL|LONG\.? ?TOTAL)/), kP = bul(/^PESO( ?\(KG\))?$/); if (!kD || !kP) continue;
      const kQ = bul(/^(QUANT|QTD|CANT|BARRAS)/), kol = [kD, kB, kQ, kP].filter(Boolean).sort((p, q) => p.x - q.x);
      const hr = kD.h || b.h * 0.6, sol = kD.x - hr * 12, sag = kP.x + hr * 8;
      const alt = yakin.filter(t => t.x > sol && t.x < sag && t.y < Math.min(kD.y, kP.y) - hr * 0.5).sort((p, q) => q.y - p.y);
      const satir = []; for (const t of alt) { const s = satir[satir.length - 1]; if (s && Math.abs(s.y - t.y) < hr * 0.6) s.t.push(t); else satir.push({ y: t.y, t: [t] }); }
      const R = { x: b.x, y: b.y, l: b.l, cap: [], beton: [], kalip: 0 }; let celik = '', bitti = false;
      for (const s of satir) {
        const tum = s.t.map(t => t.n).join(' ');
        for (const t of s.t) { const bt = t.n.match(/VOLUME DE CONCRETO \((C-?\d+)\) ?= ?([\d.,]+)/) || t.n.match(/VOLUMEN DE HORMIGON \(([A-Z]-?\d+)\) ?= ?([\d.,]+)/); if (bt) R.beton.push({ sinif: bt[1], m3: say(bt[2]) }); const kl = t.n.match(/AREA DE (?:FORMA|ENCOFRADO) ?= ?([\d.,]+)/); if (kl) R.kalip += say(kl[1]); }
        if (/PESO TOTAL/.test(tum)) { bitti = true; continue; } if (bitti) continue;
        const c = s.t.find(t => /^CA-?\d{2}/.test(t.n)); if (c) celik = c.n.replace('-', '');
        const S = s.t.filter(t => Number.isFinite(say(t.s))); if (S.length < 3) continue;
        S.sort((p, q) => p.x - q.x); // sayılar sağa yaslı yazıldığı için sütun, sıradan bulunur (başlık sayısı tutuyorsa); yoksa en yakın başlıktan
        const enY = k => S.length === kol.length ? S[kol.indexOf(k)] : S.reduce((a, t) => Math.abs(t.x - k.x) < Math.abs(a.x - k.x) ? t : a, S[0]);
        const d = say(enY(kD).s), kg = say(enY(kP).s), m = kB ? say(enY(kB).s) : NaN; if (!(d >= 4 && d <= 50) || !(kg > 0)) continue;
        const bekle = Number.isFinite(m) ? m * 0.006165 * d * d : NaN;
        R.cap.push({ celik, d, m, kg, supheli: Number.isFinite(bekle) && Math.abs(kg - bekle) > Math.max(1, bekle * 0.03) });
      }
      if (R.cap.length || R.beton.length) tablolar.push(R);
    }
    if (!tablolar.length) return null;
    const M = new Map(), Bt = {}; let kalip = 0; for (const t of tablolar) { for (const c of t.cap) { const k = c.d; const r = M.get(k) || { d: k, boy: 0, kg: 0 }; r.boy += c.m || 0; r.kg += c.kg; M.set(k, r); } for (const b of t.beton) Bt[b.sinif] = (Bt[b.sinif] || 0) + b.m3; kalip += t.kalip; }
    const rows = [...M.values()].sort((a, b) => a.d - b.d); return { tablo: tablolar.length, rows, toplam: rows.reduce((a, r) => a + r.kg, 0), beton: Bt, kalip, supheli: tablolar.flatMap(t => t.cap.filter(c => c.supheli)), tablolar };
  }
  return { oku };
});
