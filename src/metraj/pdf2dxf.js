// PDF çizimini (AutoCAD'den "PDF olarak çiz" ile alınmış vektörel PDF) DXF metnine çevirir.
// Çizgiler kâğıt ölçüsünden gerçek ölçüye pafta ölçeğiyle (1/50, 1/100 …) büyütülür; birim metredir.
// Katman bilgisi PDF'te varsa (AutoCAD'in "katman bilgisini dahil et" seçeneği) katman adları korunur,
// yoksa çizgiler renklerine göre katmanlara ayrılır.
// Tarayıcıda: import('./pdf2dxf.js').then(m => m.pdfToDxf(bytes, { scale })).
// Node testinde pdfjs kütüphanesi opts.pdfjs ile verilir.

const OLCEKLER = [20, 25, 50, 100, 200, 250, 500, 1000];
const PT_M = 0.0254 / 72; // 1 pt kâğıtta kaç metre

// yazılardan pafta ölçeğini bul: "ÖLÇEK 1/50", "1:100", "Ö: 1/50", "ECHELLE : 1 / 70", "MASSSTAB 1:100", "縮尺 1/50", "SCALE 1/4\" = 1'-0\""
// sayfa: { en, boy } (mm). "1:100 @A1" yazan pafta A3'e küçültülüp kaydedilmişse gerçek ölçek kâğıt oranı kadar büyür
const OLCEK_SOZ = /ÖLÇEK|OLCEK|ÖLCEK|OLÇEK|SCALE|MA(SS|ß)S?TAB|ÉCHELLE|ECHELLE|ESCALA|(^|[^A-Z])ESC\.?\s*[:.]?\s*1|SCALA|SCHAAL|SKALA|比例|縮尺|缩尺|축척|مقياس|ÖL\.|Ö\s*[:=]/i;
const KAGIT = { A0: [1189, 841], A1: [841, 594], A2: [594, 420], A3: [420, 297], A4: [297, 210], B1: [1000, 707], B2: [707, 500], B3: [500, 353] };
export function findScale(texts, sayfa) {
  const say = new Map(), sayEtiketli = new Map(), sayBoy = new Map(), L = (texts || []).map(t => String(t || '').replace(/[０-９：／]/g, c => '0123456789:/'['０１２３４５６７８９：／'.indexOf(c)]));
  const rx = /(^|[^0-9.,\/:])1\s*[\/:]\s*(\d{2,4})(?![0-9.,:\/]\d|\d)/g, art = (mp, n) => mp.set(n, (mp.get(n) || 0) + 1);
  const inc = /(?:^|[^\d\/])(?:(\d+)(?:\s*[- ]\s*(\d+)\s*\/\s*(\d+))?|(\d+)\s*\/\s*(\d+))\s*(?:"|”|″|''|IN(?:CH)?\.?)\s*=\s*(\d+)\s*(?:'|’|′|FT\.?|FEET)\s*(?:-?\s*0\s*(?:"|”|″|'')?)?/i;
  L.forEach((s, i) => {
    // sözcük bir yazıda, değer hemen sonraki yazılarda olabilir: "ECHELLE" | ":" | "1/70"
    const onceki = [L[i - 1], L[i - 2]].some(q => q && q.length < 24 && OLCEK_SOZ.test(q) && !/\d\s*[\/:]\s*\d/.test(q)), etiket = OLCEK_SOZ.test(s) || (onceki && s.trim().length < 20);
    let m; rx.lastIndex = 0;
    while ((m = rx.exec(s))) {
      const n = +m[2];
      // sözcükle yazılmış ölçek hangi sayı olursa olsun geçerlidir (1/70, 1/75, 1/30); çıplak "1/12" ise eğim ya da pafta numarası olabilir
      if (!(OLCEKLER.includes(n) || (etiket && n >= 10 && n <= 5000 && n % 5 === 0))) continue;
      art(say, n); if (etiket) art(sayEtiketli, n);
      const k = s.slice(m.index).match(/@\s*(?:ISO\s*)?([AB][0-4])\b|\(\s*([AB][0-4])\s*\)|\bON\s+([AB][0-4])\b/i); if (k) { const ad = (k[1] || k[2] || k[3]).toUpperCase(); art(sayBoy, n + '|' + ad); }
    }
    // ABD ölçeği: 1/4" = 1'-0" → 1/48
    const u = s.match(inc); if (u) { const kagit = u[4] ? +u[4] / +u[5] : +u[1] + (u[2] ? +u[2] / +u[3] : 0), n = Math.round(+u[6] * 12 / kagit); if (kagit > 0 && kagit <= 6 && n >= 2 && n <= 5000) { art(say, n); art(sayEtiketli, n); } }
  });
  // bütün sayfası 5 metreyi bulmayan ölçek (A4'te 1/10) detay ölçeğidir, plana verilmez
  if (sayfa && sayfa.en > 0) for (const mp of [say, sayEtiketli]) for (const n of [...mp.keys()]) if (Math.max(sayfa.en, sayfa.boy) * n / 1000 < 5) mp.delete(n);
  const enCok = mp => [...mp.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  const e = enCok(sayEtiketli) || enCok(say); if (!e) return null;
  const sonuc = { N: e[0], kaynak: sayEtiketli.size ? 'etiket' : 'yazı' };
  // paftada "A3版 50%縮小", "reduced 50%", "half size" yazıyorsa çıktı küçültülmüştür: gerçek ölçek o oranda büyür
  for (const t of L) { if (t.length > 90) continue; const y = t.match(/(\d{2})\s*%\s*(?:縮小|缩小|REDU[CZ]|VERKLEIN|R[EÉ]DUIT)|REDU[CZ]\w*\s*(?:TO|A|AUF|BY|:)?\s*(\d{2})\s*%/i), o = y ? (+y[1] || +y[2]) / 100 : /\bHALF[- ]?(SIZE|SCALE)\b/i.test(t) ? 0.5 : 0; if (o >= 0.25 && o < 1) { sonuc.N = Math.round(e[0] / o * 100) / 100; sonuc.kucultme = 1 / o; return sonuc; } }
  if (sayfa && sayfa.en > 0) { const uz = Math.max(sayfa.en, sayfa.boy), ad = [...sayBoy.keys()].map(k => k.split('|')).filter(k => KAGIT[k[1]]), tam = ad.find(k => Math.abs(KAGIT[k[1]][0] - uz) < 0.02 * uz) || null;
    if (tam) { sonuc.N = +tam[0]; sonuc.kagit = tam[1]; } else { const b = ad.find(k => +k[0] === e[0]); if (b) { const o = KAGIT[b[1]][0] / uz; if (o > 1.2 && o < 4.2) { sonuc.N = Math.round(e[0] * o * 100) / 100; sonuc.kagit = b[1]; sonuc.kucultme = +o.toFixed(3); } } } }
  return sonuc;
}

const mul = (m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const app = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

function hex(a) {
  if (!a) return null;
  if (typeof a[0] === 'string' && a[0][0] === '#') return a[0].toLowerCase();
  if (a.length >= 3 && a.slice(0, 3).every(v => typeof v === 'number')) {
    const k = a.slice(0, 3).map(v => Math.round((v > 1 ? v : v * 255)).toString(16).padStart(2, '0'));
    return '#' + k.join('');
  }
  return null;
}

function bez(p0, p1, p2, p3, n) {
  const out = [];
  for (let i = 1; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push([
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
  }
  return out;
}

// Bezier eğrisi bir çember yayı mı? (AutoCAD yayları ve kapı açılış yayları PDF'te eğri olarak gelir)
function yayMi(q) {
  const m = bez(q[0], q[1], q[2], q[3], 4); // t=.25,.5,.75,1
  const A = q[0], B = m[1], C = q[3];
  const d = 2 * (A[0] * (B[1] - C[1]) + B[0] * (C[1] - A[1]) + C[0] * (A[1] - B[1]));
  if (Math.abs(d) < 1e-12) return null;
  const a2 = A[0] * A[0] + A[1] * A[1], b2 = B[0] * B[0] + B[1] * B[1], c2 = C[0] * C[0] + C[1] * C[1];
  const cx = (a2 * (B[1] - C[1]) + b2 * (C[1] - A[1]) + c2 * (A[1] - B[1])) / d;
  const cy = (a2 * (C[0] - B[0]) + b2 * (A[0] - C[0]) + c2 * (B[0] - A[0])) / d;
  const r = Math.hypot(A[0] - cx, A[1] - cy);
  for (const P of [m[0], m[2]]) if (Math.abs(Math.hypot(P[0] - cx, P[1] - cy) - r) > r * 0.01) return null;
  const a0 = Math.atan2(A[1] - cy, A[0] - cx), aM = Math.atan2(B[1] - cy, B[0] - cx), a1 = Math.atan2(C[1] - cy, C[0] - cx);
  const nrm = x => { while (x <= -Math.PI) x += 2 * Math.PI; while (x > Math.PI) x -= 2 * Math.PI; return x; };
  const s1 = nrm(aM - a0), s2 = nrm(a1 - aM);
  if (Math.sign(s1) !== Math.sign(s2)) return null;
  return { c: [cx, cy], r, a0, sweep: s1 + s2 };
}

// DXF metni yazan küçük yardımcı
function Yazici() {
  const L = [];
  const p = (c, v) => { L.push(String(c)); L.push(String(v)); };
  const f = v => (Math.round(v * 1e5) / 1e5).toString();
  const katman = s => String(s || '0').replace(/[<>\/\\":;?*|=`]/g, '_').slice(0, 120) || '0';
  return {
    L, p, f,
    line(ly, a, b) { p(0, 'LINE'); p(8, katman(ly)); p(10, f(a[0])); p(20, f(a[1])); p(11, f(b[0])); p(21, f(b[1])); },
    poly(ly, pts, closed) {
      p(0, 'LWPOLYLINE'); p(8, katman(ly)); p(90, pts.length); p(70, closed ? 1 : 0);
      for (const q of pts) { p(10, f(q[0])); p(20, f(q[1])); }
    },
    arc(ly, c, r, a0, a1) { p(0, 'ARC'); p(8, katman(ly)); p(10, f(c[0])); p(20, f(c[1])); p(40, f(r)); p(50, f(a0)); p(51, f(a1)); },
    circle(ly, c, r) { p(0, 'CIRCLE'); p(8, katman(ly)); p(10, f(c[0])); p(20, f(c[1])); p(40, f(r)); },
    text(ly, at, h, rot, s) {
      p(0, 'TEXT'); p(8, katman(ly)); p(10, f(at[0])); p(20, f(at[1])); p(40, f(h));
      p(1, String(s).replace(/[\r\n]+/g, ' ')); if (rot) p(50, f(rot));
    },
  };
}

// katman bilgisi olmayan PDF'te duvarı tahmin et: kesit çizgileri en kalın çizilir,
// koyu dolgulu alanlar (duvar taraması) da duvardır.
export function rolOner(istat) {
  const roller = {};
  const cz = Object.entries(istat).filter(([n, s]) => !s.dolgu);
  const L = cz.reduce((a, [, s]) => a + s.len, 0) || 1;
  const kal = n => +((n.match(/çizgi ([0-9,]+) mm/) || [])[1] || '0').replace(',', '.');
  const aday = cz.filter(([, s]) => s.len >= L * 0.03).map(([n]) => kal(n));
  const maxW = aday.length ? Math.max(...aday) : 0;
  for (const [n, s] of cz) if (kal(n) >= maxW * 0.7 - 1e-9 && s.len >= L * 0.01) roller[n] = 'wall';
  for (const [n, s] of Object.entries(istat)) {
    if (!s.dolgu) continue;
    const h = s.renk || '#000000';
    const r = parseInt(h.slice(1, 3), 16), g = parseInt(h.slice(3, 5), 16), b = parseInt(h.slice(5, 7), 16);
    if ((0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.6) roller[n] = 'wall';
  }
  return roller;
}

export async function pdfToDxf(bytes, opts = {}) {
  const pdfjs = opts.pdfjs;
  const doc = await pdfjs.getDocument({ data: bytes, isEvalSupported: false, disableFontFace: true, useSystemFonts: false }).promise;
  const OPS = pdfjs.OPS;
  let ocg = null;
  try { ocg = await doc.getOptionalContentConfig(); } catch (_) { ocg = null; }
  const ocAd = id => {
    if (!ocg || id == null) return null;
    const k = typeof id === 'string' ? id : (id.id || (id.ids && id.ids[0]) || null);
    if (!k) return null;
    try { const g = ocg.getGroup(k); return g && g.name ? String(g.name) : null; } catch (_) { return null; }
  };
  const W = Yazici();
  const istat = {};
  const sayfalar = [];
  let ox = 0, nCizgi = 0, nYazi = 0, katmanli = false;
  const nPage = Math.min(doc.numPages, opts.maxPages || 60);
  for (let pi = 1; pi <= nPage; pi++) {
    if (opts.onProgress) opts.onProgress(pi, nPage);
    const page = await doc.getPage(pi);
    const tc = await page.getTextContent({ includeMarkedContent: true, disableNormalization: false });
    const ol = await page.getOperatorList();
    const view = page.view; // [x0,y0,x1,y1] pt
    // yazılar: önce ölçek
    const ham = [];
    const ocYig = [];
    for (const it of tc.items) {
      if (it.type === 'beginMarkedContentProps' || it.type === 'beginMarkedContent') { ocYig.push(it.tag === 'OC' ? ocAd(it.id) : null); continue; }
      if (it.type === 'endMarkedContent') { ocYig.pop(); continue; }
      if (!it.str || !it.str.trim()) continue;
      const lay = [...ocYig].reverse().find(Boolean) || null;
      ham.push({ s: it.str, m: it.transform, w: it.width, lay });
    }
    // aynı satırdaki parça parça yazıları birleştir
    const yz = [];
    for (const t of ham) {
      const h = Math.hypot(t.m[2], t.m[3]) || Math.hypot(t.m[0], t.m[1]);
      const rot = Math.atan2(t.m[1], t.m[0]);
      const son = yz[yz.length - 1];
      if (son && son.lay === t.lay && Math.abs(son.h - h) < h * 0.05 && Math.abs(son.rot - rot) < 0.01) {
        // son yazının bitişine göre bu parça yakın mı
        const ex = son.m[4] + Math.cos(rot) * son.w, ey = son.m[5] + Math.sin(rot) * son.w;
        const dx = t.m[4] - ex, dy = t.m[5] - ey;
        const ileri = dx * Math.cos(rot) + dy * Math.sin(rot), yan = -dx * Math.sin(rot) + dy * Math.cos(rot);
        if (Math.abs(yan) < h * 0.25 && ileri > -h * 0.3 && ileri < h * 0.6) {
          son.s += (ileri > h * 0.15 && !/\s$/.test(son.s) ? ' ' : '') + t.s;
          son.w += ileri + t.w;
          continue;
        }
      }
      yz.push({ s: t.s, m: t.m.slice(), w: t.w, h, rot, lay: t.lay });
    }
    const bulunan = findScale(yz.map(t => t.s), { en: Math.abs(view[2] - view[0]) * 25.4 / 72, boy: Math.abs(view[3] - view[1]) * 25.4 / 72 });
    let N = opts.scale || (bulunan && bulunan.N) || opts.varsayilan || 50;
    if (opts.scale && opts.scale > 0) N = opts.scale;
    const k = PT_M * N;
    const X = (x, y) => [(x - view[0]) * k + ox, (y - view[1]) * k];
    // yollar
    let ctm = [1, 0, 0, 1, 0, 0];
    const yig = [];
    let stroke = '#000000', fill = '#000000', lw = 1;
    const ocAkis = [];
    let bekleyen = [];
    const lay = (dolgu) => {
      const o = [...ocAkis].reverse().find(Boolean);
      if (o) { katmanli = true; return o; }
      if (dolgu) return 'PDF dolgu ' + fill;
      const sc = Math.sqrt(Math.abs(ctm[0] * ctm[3] - ctm[1] * ctm[2])) || 1;
      const mm = Math.max(0.05, Math.round((lw > 0 ? lw * sc : 0.28) * 25.4 / 72 / 0.05) * 0.05);
      return 'PDF çizgi ' + mm.toFixed(2).replace('.', ',') + ' mm ' + stroke;
    };
    const yaz = (dolgu, kapat) => {
      const ly = lay(dolgu);
      for (const sp of bekleyen) {
        let pts = sp.pts;
        if (pts.length < 2) continue;
        let closed = sp.closed || kapat || dolgu;
        const a = pts[0], b = pts[pts.length - 1];
        if (pts.length > 2 && Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) { pts = pts.slice(0, -1); closed = true; }
        // yalnız eğrilerden oluşan ve tek çembere oturan yol: yay ya da çember yaz
        if (!dolgu && sp.egri && sp.egri.length && !sp.cizgi) {
          const ys = sp.egri.map(q => yayMi(q.map(v => X(v[0], v[1]))));
          if (ys.every(Boolean)) {
            const y0 = ys[0];
            if (ys.every(y => Math.hypot(y.c[0] - y0.c[0], y.c[1] - y0.c[1]) < y0.r * 0.01 && Math.abs(y.r - y0.r) < y0.r * 0.01) && ys.every(y => Math.sign(y.sweep) === Math.sign(y0.sweep))) {
              const sw = ys.reduce((a, y) => a + y.sweep, 0);
              const ly = lay(false);
              const st = istat[ly] || (istat[ly] = { len: 0, dolgu: false, renk: stroke, n: 0 });
              st.len += Math.abs(sw) * y0.r / k; st.n++;
              if (Math.abs(Math.abs(sw) - 2 * Math.PI) < 0.02) W.circle(ly, y0.c, y0.r);
              else {
                const d = 180 / Math.PI;
                const a0 = sw > 0 ? y0.a0 : y0.a0 + sw, a1 = sw > 0 ? y0.a0 + sw : y0.a0;
                W.arc(ly, y0.c, y0.r, a0 * d, a1 * d);
              }
              nCizgi++;
              continue;
            }
          }
        }
        const g = pts.map(q => X(q[0], q[1]));
        const st = istat[ly] || (istat[ly] = { len: 0, dolgu, renk: dolgu ? fill : stroke, n: 0 });
        for (let i = 1; i < g.length; i++) st.len += Math.hypot(g[i][0] - g[i - 1][0], g[i][1] - g[i - 1][1]) / k;
        st.n++;
        if (g.length === 2 && !closed) W.line(ly, g[0], g[1]);
        else if (g.length >= 2) W.poly(ly, g, closed && g.length >= 3);
        nCizgi++;
      }
      bekleyen = [];
    };
    const fn = ol.fnArray, ar = ol.argsArray;
    for (let i = 0; i < fn.length; i++) {
      const op = fn[i], a = ar[i];
      switch (op) {
        case OPS.setLineWidth: lw = a ? +a[0] || 0 : 1; break;
        case OPS.save: yig.push({ ctm, stroke, fill, lw }); break;
        case OPS.restore: { const s = yig.pop(); if (s) { ctm = s.ctm; stroke = s.stroke; fill = s.fill; lw = s.lw; } break; }
        case OPS.transform: ctm = mul(ctm, a); break;
        case OPS.paintFormXObjectBegin: yig.push({ ctm, stroke, fill, lw }); if (a && a[0]) ctm = mul(ctm, a[0]); break;
        case OPS.paintFormXObjectEnd: { const s = yig.pop(); if (s) { ctm = s.ctm; stroke = s.stroke; fill = s.fill; lw = s.lw; } break; }
        case OPS.setStrokeRGBColor: case OPS.setStrokeColor: case OPS.setStrokeGray: case OPS.setStrokeColorN: case OPS.setStrokeCMYKColor: { const h = hex(op === OPS.setStrokeGray && a ? [a[0], a[0], a[0]] : a); if (h) stroke = h; break; }
        case OPS.setFillRGBColor: case OPS.setFillColor: case OPS.setFillGray: case OPS.setFillColorN: case OPS.setFillCMYKColor: { const h = hex(op === OPS.setFillGray && a ? [a[0], a[0], a[0]] : a); if (h) fill = h; break; }
        case OPS.beginMarkedContentProps: ocAkis.push(a && a[0] === 'OC' ? ocAd(a[1]) : null); break;
        case OPS.beginMarkedContent: ocAkis.push(null); break;
        case OPS.endMarkedContent: ocAkis.pop(); break;
        case OPS.constructPath: {
          const sub = a[0], c = a[1];
          let j = 0, cur = null, cp = null;
          const yeni = (x, y) => { cur = { pts: [app(ctm, x, y)], closed: false, st: [x, y], egri: [], cizgi: false }; bekleyen.push(cur); cp = [x, y]; };
          for (const s of sub) {
            if (s === OPS.moveTo) { yeni(c[j], c[j + 1]); j += 2; }
            else if (s === OPS.lineTo) { if (!cur && cp) yeni(cp[0], cp[1]); if (!cur) yeni(c[j], c[j + 1]); else { cur.pts.push(app(ctm, c[j], c[j + 1])); cur.cizgi = true; cp = [c[j], c[j + 1]]; } j += 2; }
            else if (s === OPS.curveTo || s === OPS.curveTo2 || s === OPS.curveTo3) {
              let p1, p2, p3;
              if (s === OPS.curveTo) { p1 = [c[j], c[j + 1]]; p2 = [c[j + 2], c[j + 3]]; p3 = [c[j + 4], c[j + 5]]; j += 6; }
              else if (s === OPS.curveTo2) { p1 = cp; p2 = [c[j], c[j + 1]]; p3 = [c[j + 2], c[j + 3]]; j += 4; }
              else { p1 = [c[j], c[j + 1]]; p2 = [c[j + 2], c[j + 3]]; p3 = p2; j += 4; }
              if (!cur) yeni(cp ? cp[0] : p1[0], cp ? cp[1] : p1[1]);
              if (!cp) cp = p1;
              const q = [cp, p1, p2, p3].map(v => app(ctm, v[0], v[1]));
              const len = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]) * k;
              const n = len < 0.05 ? 2 : len < 0.5 ? 4 : 8;
              cur.pts.push(...bez(q[0], q[1], q[2], q[3], n));
              cur.egri.push(q);
              cp = p3;
            }
            else if (s === OPS.closePath) { if (cur) { cur.closed = true; cp = cur.st; cur = null; } }
            else if (s === OPS.rectangle) {
              const x = c[j], y = c[j + 1], w = c[j + 2], h = c[j + 3]; j += 4;
              bekleyen.push({ pts: [app(ctm, x, y), app(ctm, x + w, y), app(ctm, x + w, y + h), app(ctm, x, y + h)], closed: true });
              cur = null; cp = [x, y];
            }
          }
          break;
        }
        case OPS.stroke: yaz(false, false); break;
        case OPS.closeStroke: yaz(false, true); break;
        case OPS.fill: case OPS.eoFill: yaz(true, true); break;
        case OPS.fillStroke: case OPS.eoFillStroke: case OPS.closeFillStroke: case OPS.closeEOFillStroke: yaz(false, true); break;
        case OPS.endPath: bekleyen = []; break;
        default: break;
      }
    }
    for (const t of yz) {
      const at = X(t.m[4], t.m[5]);
      const ly = t.lay ? (katmanli = true, t.lay) : 'PDF yazı';
      W.text(ly, at, t.h * k, t.rot * 180 / Math.PI, t.s);
      nYazi++;
    }
    const gen = (view[2] - view[0]) * k;
    sayfalar.push({ no: pi, N, bulundu: !!(bulunan && !opts.scale), x0: ox, x1: ox + gen });
    ox += gen + Math.max(5, gen * 0.1);
    page.cleanup();
  }
  try { await doc.destroy(); } catch (_) { /* yok */ }
  const H = Yazici();
  H.p(0, 'SECTION'); H.p(2, 'HEADER'); H.p(9, '$INSUNITS'); H.p(70, 6); H.p(0, 'ENDSEC');
  H.p(0, 'SECTION'); H.p(2, 'ENTITIES');
  const out = H.L.concat(W.L, ['0', 'ENDSEC', '0', 'EOF']).join('\n');
  return { dxf: out, sayfalar, nCizgi, nYazi, katmanli, toplamSayfa: doc.numPages, roller: katmanli ? {} : rolOner(istat), istat };
}
