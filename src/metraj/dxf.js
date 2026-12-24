/* Metraj Aracı – DXF okuyucu (ASCII DXF, R12 … 2018+)
 * Çıktı: { header, layers, blocks, entities } – koordinatlar çizim biriminde.
 * Varlık türleri: LINE, ARC, CIRCLE, POLY (LWPOLYLINE/POLYLINE/MLINE/SPLINE/ELLIPSE yaklaşığı),
 * HATCH (döngüler), SOLID, TEXT (TEXT/MTEXT/ATTRIB), INSERT.
 */
(function (root) {
  'use strict';

  const CODEPAGES = {
    ANSI_1250: 'windows-1250', ANSI_1251: 'windows-1251', ANSI_1252: 'windows-1252',
    ANSI_1253: 'windows-1253', ANSI_1254: 'windows-1254', ANSI_1255: 'windows-1255',
    ANSI_1256: 'windows-1256', ANSI_1257: 'windows-1257', ANSI_1258: 'windows-1258',
    DOS857: 'ibm866', ANSI_874: 'windows-874', ANSI_932: 'shift_jis', ANSI_936: 'gbk',
    ANSI_949: 'euc-kr', ANSI_950: 'big5'
  };

  /** Bayt dizisini metne çevir: önce UTF-8, olmazsa başlıktaki kod sayfası (Türkçe için 1254). */
  function decodeBytes(bytes) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const head = new TextDecoder('latin1').decode(u8.subarray(0, 22));
    if (head.startsWith('AutoCAD Binary DXF')) {
      const e = new Error('İkili (binary) DXF');
      e.code = 'BINARY_DXF';
      throw e;
    }
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(u8);
    } catch (_) {
      const sniff = new TextDecoder('latin1').decode(u8.subarray(0, Math.min(u8.length, 20000)));
      const m = sniff.match(/\$DWGCODEPAGE\s*\r?\n\s*3\s*\r?\n([^\r\n]+)/);
      const cp = (m && CODEPAGES[m[1].trim().toUpperCase()]) || 'windows-1254';
      try { return new TextDecoder(cp).decode(u8); } catch (_e) { return new TextDecoder('windows-1254').decode(u8); }
    }
  }

  /** AutoCAD metin kaçışlarını ve MTEXT biçim kodlarını temizle. */
  function cleanText(s, isMtext) {
    if (!s) return '';
    s = s.replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
    s = s.replace(/\\M\+[0-9A-Fa-f]([0-9A-Fa-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
    // STA4-CAD'in RomanSTA yazı tipi çap işaretini "ƒ" ve "‚" kod yerine çizer, "ÿ" (eski DOS boşluğu) dolgu olarak kullanılır.
    s = s.replace(/[ƒ\u201a]/g, 'Ø').replace(/ÿ+/g, ' ').replace(/ +$/, '');
    s = s.replace(/%%[cC]/g, 'Ø').replace(/%%[dD]/g, '°').replace(/%%[pP]/g, '±').replace(/%%[uUoOkK]/g, '').replace(/%%%/g, '%');
    if (isMtext) {
      s = s.replace(/\\p[^;\\]*;/g, '').replace(/\\P/g, '\n').replace(/\\~/g, ' ')
        // üst üste yazı: 1/2 kesirdir; bir yanı boşsa üs ya da alt yazıdır ("m\S2^ ;" → m2), iki yanı da boşsa yoktur
        .replace(/\\S([^;]*?)[\^#\/]([^;]*?);/g, (t, u, a) => u.trim() && a.trim() ? u + '/' + a : u.trim() || a.trim())
        .replace(/\\[fFhHcCtTqQwWaA][^;\\]*;/g, '')
        .replace(/\\[LlOoKkXx]/g, '')
        .replace(/\\([\\{}])/g, '\u0000$1')
        .replace(/[{}]/g, '')
        .replace(/\u0000/g, '');
    }
    s = s.replace(/\^J/g, '\n').replace(/\^M/g, '').replace(/\^I/g, ' '); // denetim karakterleri: satır sonu, sekme
    return s.replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
  }

  /** MTEXT paragraf girintileri ("\\pi110.7;" çizim birimi, "\\pxi7.4;" yazı yüksekliğinin katı): girinti varsa yazı bloğunun ortası, ekleme noktasından soldan ölçülür; yoksa null.
   *  Tek satır yazılar MTEXT'e çevrilince satırlar girintiyle ortalanır; girinti okunmazsa ad yandaki odaya düşer. */
  function paragrafGirinti(t, h, en) {
    if (!/\\p[^;\\]*[il]-?[\d.]/.test(t)) return null;
    let i = 0, l = 0, x0 = Infinity, x1 = -Infinity, k = 0, orta = en > 0; // orta: bütün satırlar girintiyle kutunun ortasına yazılmış
    for (const pr of t.split(/\\P|\^J/)) {
      const rx = /\\p([^;\\]*);/g; let m;
      while ((m = rx.exec(pr))) { const kat = m[1].startsWith('x') ? h : 1; for (const q of m[1].matchAll(/([il])(-?\d*\.?\d+)/g)) if (q[1] === 'i') i = +q[2] * kat; else l = +q[2] * kat; if (/[il]\*/.test(m[1])) i = l = 0; }
      const yz = cleanText(pr, true); if (!yz) continue;
      const g = l + i, w = yz.length * h * 0.6, oran = (en - 2 * g) / (yz.length * h); k++; if (!(oran > 0.45 && oran < 1.7)) orta = false; if (g < x0) x0 = g; if (g + w > x1) x1 = g + w;
    }
    if (!k || !(Math.max(Math.abs(x0), Math.abs(l + i)) > h * 0.4) || Math.abs(x0) > h * 200) return null;
    return orta ? en / 2 : (x0 + x1) / 2;
  }

  /** Grup kodu / değer çiftlerine böl. */
  function toPairs(text) {
    const lines = text.split(/\r\n|\r|\n/);
    const out = [];
    for (let i = 0; i + 1 < lines.length; i += 2) {
      const code = parseInt(lines[i].trim(), 10);
      if (Number.isNaN(code)) { i -= 1; continue; } // kaymayı toparla
      out.push([code, lines[i + 1]]);
    }
    return out;
  }

  const num = (v, d = 0) => { const n = parseFloat(v); return Number.isFinite(n) ? n : d; };

  function arcPoints(cx, cy, r, a0, a1, ccw = true, stepDeg = 3) {
    // a0, a1 radyan. ccw: a0'dan a1'e saat yönü tersine.
    let sweep = ccw ? a1 - a0 : a0 - a1;
    while (sweep <= 1e-12) sweep += Math.PI * 2;
    if (sweep > Math.PI * 2 + 1e-9) sweep = Math.PI * 2;
    const n = Math.max(2, Math.ceil((sweep * 180 / Math.PI) / stepDeg));
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const a = a0 + (ccw ? 1 : -1) * sweep * i / n;
      pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
    }
    return pts;
  }

  /** Bulge'lu köşe listesini nokta dizisine aç (yaylar parçalanır). */
  function bulgeToPoints(verts, closed, stepDeg = 3) {
    const out = [];
    const n = verts.length;
    if (!n) return out;
    const segs = closed ? n : n - 1;
    out.push({ x: verts[0].x, y: verts[0].y });
    for (let i = 0; i < segs; i++) {
      const a = verts[i], b = verts[(i + 1) % n];
      const bulge = a.bulge || 0;
      if (Math.abs(bulge) > 1e-9) {
        const th = 4 * Math.atan(bulge);
        const dx = b.x - a.x, dy = b.y - a.y, c = Math.hypot(dx, dy);
        if (c > 1e-12) {
          const r = c / (2 * Math.sin(Math.abs(th) / 2));
          const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
          const h = r * Math.cos(Math.abs(th) / 2) * Math.sign(bulge);
          // merkez: kirişin ortasından, kirişe dik yönde
          const cx = mx - dy / c * h, cy = my + dx / c * h;
          const a0 = Math.atan2(a.y - cy, a.x - cx), a1 = Math.atan2(b.y - cy, b.x - cx);
          const pts = arcPoints(cx, cy, r, a0, a1, bulge > 0, stepDeg);
          for (let k = 1; k < pts.length; k++) out.push(pts[k]);
          continue;
        }
      }
      out.push({ x: b.x, y: b.y });
    }
    if (closed && out.length > 1) out.pop(); // kapalıda son nokta ilk ile aynı
    return out;
  }

  /** Bulge'lu çoklu çizgi uzunluğu (yaylar tam). */
  function bulgeLength(verts, closed) {
    let L = 0;
    const n = verts.length, segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const a = verts[i], b = verts[(i + 1) % n];
      const c = Math.hypot(b.x - a.x, b.y - a.y);
      const bulge = a.bulge || 0;
      if (Math.abs(bulge) > 1e-9 && c > 1e-12) {
        const th = 4 * Math.atan(Math.abs(bulge));
        L += (c / (2 * Math.sin(th / 2))) * th;
      } else L += c;
    }
    return L;
  }

  // ---------- varlık okuyucular ----------
  function common(g) {
    let layer = '0', handle = '', color = 256, invisible = false, paper = false, lt;
    for (const [c, v] of g) {
      if (c === 8) layer = v.trim();
      else if (c === 6) { const t = v.trim(); if (t && !/^bylayer$/i.test(t)) lt = ltName(t); }
      else if (c === 5) handle = v.trim();
      else if (c === 62) color = parseInt(v, 10);
      else if (c === 60) invisible = parseInt(v, 10) === 1;
      else if (c === 67) paper = parseInt(v, 10) === 1;
    }
    const o = { layer, handle, color, invisible, paper };
    if (lt !== undefined) o.lt = lt; // çizgi tipi yalnız katmandan farklıysa yazılır
    return o;
  }
  // çizgi tipi adları az sayıda ve çok tekrarlı: tek kopya tutulur
  const LTN = new Map();
  function ltName(t) { const k = t.toUpperCase(); let v = LTN.get(k); if (!v) LTN.set(k, v = k); return v; }

  /** NURBS eğrisi (de Boor): düğüm, ağırlık ve kontrol noktalarından gerçek eğri noktaları. */
  function splinePoints(deg, knots, ctrl, w) {
    const n = ctrl.length, p = Math.max(1, Math.min(deg || 3, n - 1));
    if (n < 2) return ctrl;
    if (!knots || knots.length < n + p + 1) { // düğüm yoksa uçlardan geçen eşit aralıklı düğüm
      knots = []; for (let i = 0; i < n + p + 1; i++) knots.push(i <= p ? 0 : i >= n ? n - p : i - p);
    }
    const t0 = knots[p], t1 = knots[n];
    if (!(t1 > t0)) return ctrl;
    const spans = new Set(); for (let i = p; i < n; i++) if (knots[i + 1] > knots[i] + 1e-12) spans.add(i);
    const per = p === 1 ? 1 : n > 200 ? 3 : 8, out = [];
    const at = (t, k) => {
      const d = [];
      for (let j = 0; j <= p; j++) { const c = ctrl[j + k - p], ww = (w && w[j + k - p]) || 1; d.push([c.x * ww, c.y * ww, ww]); }
      for (let r = 1; r <= p; r++) for (let j = p; j >= r; j--) {
        const a = knots[j + k - p], b = knots[j + 1 + k - r], q = b > a ? (t - a) / (b - a) : 0;
        d[j] = [d[j - 1][0] * (1 - q) + d[j][0] * q, d[j - 1][1] * (1 - q) + d[j][1] * q, d[j - 1][2] * (1 - q) + d[j][2] * q];
      }
      return { x: d[p][0] / d[p][2], y: d[p][1] / d[p][2], bulge: 0 };
    };
    for (const k of spans) for (let i = 0; i < per; i++) out.push(at(knots[k] + (knots[k + 1] - knots[k]) * i / per, k));
    const last = Math.max(...spans); out.push(at(t1, last));
    return out;
  }
  /** Yalnız uyum noktaları verilmiş eğri: noktalardan geçen yumuşak eğri (Catmull-Rom). */
  function fitPoints(f, closed) {
    if (f.length < 3) return f;
    const n = f.length, g = i => closed ? f[(i + n) % n] : f[Math.max(0, Math.min(n - 1, i))], out = [], m = closed ? n : n - 1;
    const per = n > 200 ? 2 : 6;
    for (let i = 0; i < m; i++) { const a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2);
      for (let k = 0; k < per; k++) { const t = k / per, t2 = t * t, t3 = t2 * t;
        const h = q => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3);
        out.push({ x: h('x'), y: h('y'), bulge: 0 }); } }
    if (!closed) out.push({ x: f[n - 1].x, y: f[n - 1].y, bulge: 0 });
    return out;
  }

  /**
   * MLINE (çoklu çizgi): duvarı tek nesneyle, iki ya da daha çok paralel çizgi olarak çizer. Her köşede gönye yönü (13)
   * ve her çizgi için gönye boyunca uzaklık ile kesikler (74/41) yazılıdır. Çizgiler tek tek, uçlar kapaklı döner.
   */
  function readMline(g) {
    const base = common(g), V = []; let cur = null, el = null;
    for (const [c, v] of g) {
      if (c === 11) { cur = { x: num(v), y: 0, dx: 0, dy: 0, mx: 0, my: 0, els: [] }; el = null; V.push(cur); }
      else if (!cur) continue;
      else if (c === 21) cur.y = num(v); else if (c === 12) cur.dx = num(v); else if (c === 22) cur.dy = num(v);
      else if (c === 13) cur.mx = num(v); else if (c === 23) cur.my = num(v);
      else if (c === 74) { el = []; cur.els.push(el); } else if (c === 41 && el) el.push(num(v));
      else if (c === 75) el = null;
    }
    const flag = parseInt(first(g, 71, '0'), 10) || 0, closed = !!(flag & 2), n = V.length, out = [];
    const merkez = () => [Object.assign({}, base, { type: 'POLY', src: 'MLINE', verts: V.map(q => ({ x: q.x, y: q.y, bulge: 0 })), closed })];
    if (n < 2) return [];
    const ne = Math.min(...V.map(q => q.els.length));
    if (!ne || !V.every(q => q.mx || q.my)) return merkez();
    const P = (q, e) => { const o = q.els[e][0] || 0; return { x: q.x + q.mx * o, y: q.y + q.my * o }; };
    const line = (a, b) => { if (Math.hypot(b.x - a.x, b.y - a.y) > 1e-9) out.push(Object.assign({}, base, { type: 'LINE', src: 'MLINE', a, b })); };
    const m = closed ? n : n - 1;
    for (let i = 0; i < m; i++) {
      const u = V[i], w = V[(i + 1) % n];
      for (let e = 0; e < ne; e++) {
        const a = P(u, e), b = P(w, e), L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 1e-9) continue;
        const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, k = u.els[e], at = t => ({ x: a.x + ux * t, y: a.y + uy * t });
        if (k.length <= 2) { line(a, b); continue; }
        for (let j = 1; j < k.length; j += 2) { const s = Math.max(0, k[j]), t = j + 1 < k.length ? Math.min(L, k[j + 1]) : L; if (t > s + 1e-9) line(at(s), at(t)); } // kesikler (MLEDIT)
      }
    }
    if (!closed && ne > 1) for (const [q, k] of [[V[0], 16], [V[n - 1], 32]]) { void k; // uç kapağı: en dıştaki iki çizgi arası
      let lo = 0, hi = 0; for (let e = 1; e < ne; e++) { if ((q.els[e][0] || 0) < (q.els[lo][0] || 0)) lo = e; if ((q.els[e][0] || 0) > (q.els[hi][0] || 0)) hi = e; }
      if (lo !== hi) line(P(q, lo), P(q, hi)); }
    return out.length ? out : merkez();
  }

  function first(g, code, d) { for (const [c, v] of g) if (c === code) return v; return d; }

  function readEntity(type, g) {
    const base = common(g);
    const f = (code, d = 0) => num(first(g, code, d), d);
    switch (type) {
      case 'LINE':
        return Object.assign(base, { type: 'LINE', a: { x: f(10), y: f(20) }, b: { x: f(11), y: f(21) } });
      case 'ARC':
        return Object.assign(base, { type: 'ARC', c: { x: f(10), y: f(20) }, r: f(40), a0: f(50) * Math.PI / 180, a1: f(51) * Math.PI / 180, ez: f(230, 1) });
      case 'CIRCLE':
        return Object.assign(base, { type: 'CIRCLE', c: { x: f(10), y: f(20) }, r: f(40), ez: f(230, 1) });
      case 'LWPOLYLINE': {
        const verts = [];
        for (const [c, v] of g) {
          if (c === 10) verts.push({ x: num(v), y: 0, bulge: 0 });
          else if (c === 20 && verts.length) verts[verts.length - 1].y = num(v);
          else if (c === 42 && verts.length) verts[verts.length - 1].bulge = num(v);
        }
        const flag = parseInt(first(g, 70, '0'), 10) || 0;
        return Object.assign(base, { type: 'POLY', src: 'LWPOLYLINE', verts, closed: !!(flag & 1), ez: f(230, 1) });
      }
      case 'TEXT': case 'ATTRIB': {
        const h = parseInt(first(g, 72, '0'), 10) || 0, vj = parseInt(first(g, 73, first(g, 74, '0')), 10) || 0;
        const p = (h || vj) && first(g, 11) !== undefined ? { x: f(11), y: f(21) } : { x: f(10), y: f(20) };
        // çizim için hizalama: [yatay pay (0 sol, .5 orta, 1 sağ), düşey (0 taban, .5 orta, 1 üst)]
        const al = p.x === f(10) && p.y === f(20) && !(h || vj) ? [0, 0] : [h === 1 || h === 4 ? 0.5 : h === 2 ? 1 : 0, h === 4 ? 0.5 : vj === 2 ? 0.5 : vj === 3 ? 1 : 0];
        return Object.assign(base, { type: 'TEXT', src: type, p, h: f(40, 1), rot: f(50), al, wf: f(41, 1) || 1, text: cleanText(first(g, 1, ''), false), tag: first(g, 2, '') });
      }
      case 'MTEXT': {
        let t = '';
        for (const [c, v] of g) if (c === 3) t += v;
        t += first(g, 1, '');
        const ap = parseInt(first(g, 71, '1'), 10) || 1, w = f(41), hgt = f(40, 1);
        const p = { x: f(10), y: f(20) };
        // ekleme noktasından yaklaşık metin merkezine kaydır
        const col = (ap - 1) % 3, row = Math.floor((ap - 1) / 3);
        // yazının kendi genişliği: sarma genişliği (kod 41) çoğu zaman yazıdan çok daha büyüktür (3 m yerine 149 m olabilir)
        const sat = cleanText(t, true).split('\n'), lines = sat.length;
        const est = Math.max(...sat.map(l => l.length)) * hgt * 0.6, orta = /\\pxq?[cr]|\\px[^;]*q[crj]/.test(t);
        const we = w ? (orta ? w : Math.min(w, est)) : est;
        const gir = col === 0 && !orta ? paragrafGirinti(t, hgt, w) : null; // satırların soldan girintisi
        const drot = (f(11) || f(21)) ? Math.atan2(f(21), f(11)) * 180 / Math.PI : f(50);
        const ox = gir !== null ? gir : col === 0 ? we / 2 : col === 2 ? -we / 2 : 0, oy = row === 0 ? -hgt * lines / 2 : row === 2 ? hgt * lines / 2 : 0;
        const ra = drot * Math.PI / 180, ca = Math.cos(ra), sa = Math.sin(ra);
        const cx = p.x + ox * ca - oy * sa, cy = p.y + ox * sa + oy * ca;
        // çizim için: ekleme noktası, bağlama (1–9), sarma genişliği, satır aralığı katsayısı
        return Object.assign(base, { type: 'TEXT', src: 'MTEXT', p: { x: cx, y: cy }, h: hgt, rot: 0, drot, al: [w || gir !== null ? 0.5 : col / 2, 0.5], mt: gir !== null ? { p: { x: p.x + gir * ca, y: p.y + gir * sa }, ap: ap + 1, w: 0, ls: f(44, 1) || 1 } : { p, ap, w, ls: f(44, 1) || 1 }, text: cleanText(t, true) });
      }
      case 'INSERT':
        return Object.assign(base, {
          type: 'INSERT', name: first(g, 2, '').trim(), p: { x: f(10), y: f(20) },
          sx: f(41, 1) || 1, sy: f(42, 1) || 1, rot: f(50) * Math.PI / 180,
          cols: parseInt(first(g, 70, '1'), 10) || 1, rows: parseInt(first(g, 71, '1'), 10) || 1,
          dc: f(44), dr: f(45), ez: f(230, 1), attribs: []
        });
      case 'SOLID': case 'TRACE': {
        const p = [0, 1, 3, 2].map(i => ({ x: f(10 + i), y: f(20 + i) }));
        const uniq = [];
        for (const q of p) if (!uniq.some(u => Math.hypot(u.x - q.x, u.y - q.y) < 1e-9)) uniq.push(q);
        return Object.assign(base, { type: 'POLY', src: 'SOLID', verts: uniq.map(q => ({ x: q.x, y: q.y, bulge: 0 })), closed: true });
      }
      case 'ELLIPSE': {
        const c = { x: f(10), y: f(20) }, mx = f(11), my = f(21), ratio = f(40, 1);
        let t0 = f(41), t1 = f(42, Math.PI * 2);
        if (t1 <= t0) t1 += Math.PI * 2;
        const n = Math.max(8, Math.ceil((t1 - t0) / (Math.PI / 60)));
        const verts = [];
        for (let i = 0; i <= n; i++) {
          const t = t0 + (t1 - t0) * i / n;
          verts.push({ x: c.x + mx * Math.cos(t) - my * ratio * Math.sin(t), y: c.y + my * Math.cos(t) + mx * ratio * Math.sin(t), bulge: 0 });
        }
        const closed = Math.abs(t1 - t0 - Math.PI * 2) < 1e-6;
        if (closed) verts.pop();
        return Object.assign(base, { type: 'POLY', src: 'ELLIPSE', verts, closed });
      }
      case 'SPLINE': {
        const ctrl = [], fit = [];
        for (const [c, v] of g) {
          if (c === 10) ctrl.push({ x: num(v), y: 0, bulge: 0 });
          else if (c === 20 && ctrl.length) ctrl[ctrl.length - 1].y = num(v);
          else if (c === 11) fit.push({ x: num(v), y: 0, bulge: 0 });
          else if (c === 21 && fit.length) fit[fit.length - 1].y = num(v);
        }
        const flag = parseInt(first(g, 70, '0'), 10) || 0, closed = !!(flag & 1);
        const knots = [], w = []; for (const [c, v] of g) { if (c === 40) knots.push(num(v)); else if (c === 41) w.push(num(v, 1)); }
        const verts = ctrl.length >= 2 ? splinePoints(parseInt(first(g, 71, '3'), 10) || 3, knots, ctrl, w) : fitPoints(fit, closed);
        return Object.assign(base, { type: 'POLY', src: 'SPLINE', verts, closed, approx: true });
      }
      case 'ACAD_TABLE': // tablo: görünümü adsız bloktadır (mahal listesi, lejant, doğrama tablosu)
        return Object.assign(base, { type: 'INSERT', src: 'TABLE', name: first(g, 2, '').trim(), p: { x: f(10), y: f(20) }, sx: 1, sy: 1, rot: 0, cols: 1, rows: 1, dc: 0, dr: 0, ez: 1, attribs: [] });
      case '3DFACE': {
        const q = [0, 1, 2, 3].map(i => ({ x: f(10 + i), y: f(20 + i), bulge: 0 })).filter((a, i, A) => !A.slice(0, i).some(b => Math.hypot(a.x - b.x, a.y - b.y) < 1e-9));
        return q.length >= 2 ? Object.assign(base, { type: 'POLY', src: '3DFACE', verts: q, closed: q.length > 2 }) : null;
      }
      case 'MULTILEADER': { // oklu not: yalnız yazısı
        let i = g.findIndex(([c, v]) => c === 300 && /CONTEXT_DATA/.test(v)); if (i < 0) return null;
        let t = '', p = null, h = 0, son = false;
        for (; i < g.length && !son; i++) { const [c, v] = g[i];
          if (c === 304 && !/^[A-Z_]+\{$/.test(v.trim()) && !t) { t = v; for (let j = i + 1; j < Math.min(g.length, i + 14); j++) if (g[j][0] === 12) { p = { x: num(g[j][1]), y: num((g[j + 1] || [0, 0])[1]) }; break; } }
          else if (c === 41 && !h && !t) h = num(v); else if (c === 302 || c === 301) son = true; }
        const text = cleanText(t, true); if (!text || !p) return null;
        return Object.assign(base, { type: 'TEXT', src: 'MULTILEADER', p, h: h || 1, rot: 0, al: [0, 1], text });
      }
      case 'DIMENSION': {
        // ölçü: tanım noktaları, ölçülen değer (42) ve yazı (1); geometri *D bloğunda (çizilmez)
        return Object.assign(base, {
          type: 'DIM', block: first(g, 2, '').trim(), dtype: (parseInt(first(g, 70, '0'), 10) || 0) & 7,
          p10: { x: f(10), y: f(20) }, p11: { x: f(11), y: f(21) }, p13: { x: f(13), y: f(23) }, p14: { x: f(14), y: f(24) },
          measure: first(g, 42) !== undefined ? f(42) : null, text: cleanText(first(g, 1, ''), true), rot: f(50)
        });
      }
      default:
        return null;
    }
  }

  /** HATCH: sıralı okuma gerekir (10/20 kodları farklı anlamlarda tekrar eder). */
  function readHatch(g) {
    const base = common(g);
    const loops = [];
    let i = 0;
    const n = g.length;
    let pattern = '', solid = false;
    // 91'e kadar ilerle
    for (; i < n; i++) {
      const [c, v] = g[i];
      if (c === 2) pattern = v.trim();
      else if (c === 70) solid = parseInt(v, 10) === 1;
      else if (c === 91) { i++; break; }
    }
    const nextVal = (code) => {
      // i konumundan code bulunana kadar ilerle, değeri döndür
      while (i < n && g[i][0] !== code) i++;
      if (i >= n) return null;
      return g[i++][1];
    };
    const loopCount = parseInt(g[i - 1] ? g[i - 1][1] : '0', 10) || 0;
    for (let L = 0; L < loopCount && i < n; L++) {
      const flags = parseInt(nextVal(92), 10) || 0;
      const verts = [];
      if (flags & 2) {
        const hasBulge = parseInt(nextVal(72), 10) || 0;
        nextVal(73);
        const nv = parseInt(nextVal(93), 10) || 0;
        for (let k = 0; k < nv; k++) {
          const x = num(nextVal(10)), y = num(nextVal(20));
          let bulge = 0;
          if (hasBulge && i < n && g[i][0] === 42) { bulge = num(g[i][1]); i++; }
          verts.push({ x, y, bulge });
        }
      } else {
        const ne = parseInt(nextVal(93), 10) || 0;
        const pts = [];
        const push = (p) => { const l = pts[pts.length - 1]; if (!l || Math.hypot(l.x - p.x, l.y - p.y) > 1e-9) pts.push(p); };
        for (let k = 0; k < ne; k++) {
          const et = parseInt(nextVal(72), 10) || 1;
          if (et === 1) {
            push({ x: num(nextVal(10)), y: num(nextVal(20)) });
            push({ x: num(nextVal(11)), y: num(nextVal(21)) });
          } else if (et === 2) {
            const cx = num(nextVal(10)), cy = num(nextVal(20)), r = num(nextVal(40));
            const s = num(nextVal(50)) * Math.PI / 180, e = num(nextVal(51)) * Math.PI / 180;
            const ccw = (parseInt(nextVal(73), 10) || 0) === 1;
            // CW yaylarda açılar ters yönde verilir
            const pts2 = ccw ? arcPoints(cx, cy, r, s, e, true) : arcPoints(cx, cy, r, -s, -e, false);
            pts2.forEach(push);
          } else if (et === 3) {
            const cx = num(nextVal(10)), cy = num(nextVal(20)), mx = num(nextVal(11)), my = num(nextVal(21));
            const ratio = num(nextVal(40), 1);
            let s = num(nextVal(50)) * Math.PI / 180, e = num(nextVal(51)) * Math.PI / 180;
            const ccw = (parseInt(nextVal(73), 10) || 0) === 1;
            if (!ccw) { const t = s; s = -t; e = -e; }
            if (e <= s) e += Math.PI * 2;
            const m = Math.max(6, Math.ceil((e - s) / (Math.PI / 60)));
            for (let q = 0; q <= m; q++) {
              const t = s + (e - s) * q / m;
              push({ x: cx + mx * Math.cos(t) - my * ratio * Math.sin(t), y: cy + my * Math.cos(t) + mx * ratio * Math.sin(t) });
            }
          } else if (et === 4) {
            // spline kenarı: kontrol noktaları ve uyum noktalarıyla yaklaşık
            nextVal(94); nextVal(73); nextVal(74);
            const nk = parseInt(nextVal(95), 10) || 0, nc = parseInt(nextVal(96), 10) || 0;
            for (let q = 0; q < nk; q++) nextVal(40);
            const ctrl = [];
            for (let q = 0; q < nc; q++) {
              ctrl.push({ x: num(nextVal(10)), y: num(nextVal(20)) });
              if (i < n && g[i][0] === 42) i++;
            }
            let fit = [];
            if (i < n && g[i][0] === 97) {
              const nf = parseInt(g[i][1], 10) || 0; i++;
              for (let q = 0; q < nf; q++) fit.push({ x: num(nextVal(11)), y: num(nextVal(21)) });
            }
            (fit.length >= 2 ? fit : ctrl).forEach(push);
          }
        }
        if (pts.length > 1) {
          const a = pts[0], b = pts[pts.length - 1];
          if (Math.hypot(a.x - b.x, a.y - b.y) < 1e-9) pts.pop();
        }
        pts.forEach(p => verts.push({ x: p.x, y: p.y, bulge: 0 }));
      }
      // kaynak nesne sayısı
      while (i < n && g[i][0] !== 97 && g[i][0] !== 92 && g[i][0] !== 75) i++;
      if (i < n && g[i][0] === 97) {
        const ns = parseInt(g[i][1], 10) || 0; i++;
        for (let q = 0; q < ns && i < n && g[i][0] === 330; q++) i++;
      }
      if (verts.length >= 3) loops.push({ verts, outer: !!(flags & 1) || !!(flags & 16) });
    }
    return Object.assign(base, { type: 'HATCH', pattern, solid, loops });
  }

  /**
   * Akış (parça parça) DXF okuyucu. Dosyanın tamamı tek metin olarak bellekte tutulmaz:
   * satırlar geldikçe grup kodu/değer çiftleri gruplara (0 koduyla başlayan) toplanır ve
   * gruplar hemen işlenir. Böylece yüzlerce MB'lık dosyalar da okunabilir.
   */
  function createParser() {
    const header = {}, layers = {}, blocks = {}, entities = [];
    let section = null, sawSection = false, done = false;
    let grpType = null, grp = null;          // açık grup
    let pendingCode = null, carry = '';      // satır eşleştirme durumu
    let ctx = null;                          // varlık listesi bağlamı
    let curBlock = null;

    function newCtx(target, blockCtx) { return { target, blockCtx, poly: null, lastInsert: null }; }

    function entity(type, g) {
      const c = ctx; if (!c) return;
      if (type === 'POLYLINE') {
        const flag = parseInt(first(g, 70, '0'), 10) || 0;
        c.poly = Object.assign(common(g), { type: 'POLY', src: 'POLYLINE', verts: [], closed: !!(flag & 1), skip: !!(flag & (16 | 64)), ez: num(first(g, 230, 1), 1) });
        return;
      }
      if (type === 'VERTEX') {
        if (c.poly) {
          const vf = parseInt(first(g, 70, '0'), 10) || 0;
          if (!(vf & 16)) c.poly.verts.push({ x: num(first(g, 10, 0)), y: num(first(g, 20, 0)), bulge: num(first(g, 42, 0)) });
        }
        return;
      }
      if (type === 'SEQEND') {
        if (c.poly) { if (!c.poly.skip && c.poly.verts.length >= 2) c.target.push(c.poly); c.poly = null; }
        c.lastInsert = null;
        return;
      }
      if (type === 'ATTRIB') {
        const t = readEntity('ATTRIB', g);
        const flags = parseInt(first(g, 70, '0'), 10) || 0;
        if (t && c.lastInsert && !(flags & 1) && t.text) c.lastInsert.attribs.push(t);
        return;
      }
      if (type === 'MLINE') { for (const e of readMline(g)) if (!e.paper || c.blockCtx) c.target.push(e); c.lastInsert = null; return; }
      const e = type === 'HATCH' ? readHatch(g) : readEntity(type, g);
      if (!e) return;
      if (e.paper && !c.blockCtx) return; // kağıt alanı
      c.target.push(e);
      c.lastInsert = e.type === 'INSERT' ? e : null;
    }

    function closeBlock() {
      if (curBlock && curBlock.name) blocks[curBlock.name] = curBlock;
      curBlock = null; ctx = null;
    }

    function group(type, g) {
      if (done) return;
      if (type === 'SECTION') {
        sawSection = true;
        section = (first(g, 2, '') || '').trim();
        if (section === 'HEADER') {
          let key = null;
          for (let i = 1; i < g.length; i++) {
            const [cc, vv] = g[i];
            if (cc === 9) key = vv.trim();
            else if (key && !(key in header)) header[key] = vv.trim();
            else if (key && (cc === 20 || cc === 30)) header[key + '_' + cc] = vv.trim();
          }
        } else if (section === 'ENTITIES') ctx = newCtx(entities, false);
        return;
      }
      if (type === 'ENDSEC') { if (section === 'BLOCKS') closeBlock(); section = null; ctx = null; return; }
      if (type === 'EOF') { done = true; return; }
      if (section === 'TABLES') {
        if (type === 'LAYER') {
          const nm = first(g, 2, null);
          if (nm !== null) {
            const col = parseInt(first(g, 62, '7'), 10);
            const flags = parseInt(first(g, 70, '0'), 10) || 0;
            layers[nm.trim()] = { color: Math.abs(col), off: col < 0, frozen: !!(flags & 1), lt: ltName((first(g, 6, 'CONTINUOUS') || 'CONTINUOUS').trim()) };
          }
        }
        return;
      }
      if (section === 'BLOCKS') {
        if (type === 'BLOCK') {
          closeBlock();
          const nm = (first(g, 2, '') || '').trim();
          curBlock = { name: nm, base: { x: num(first(g, 10, 0)), y: num(first(g, 20, 0)) }, entities: [], layer: (first(g, 8, '0') || '0').trim() };
          if ((parseInt(first(g, 70, '0'), 10) || 0) & 4) curBlock.xref = (first(g, 1, '') || nm).trim(); // dış dosyaya bağlı (XREF)
          ctx = newCtx(curBlock.entities, true);
          return;
        }
        if (type === 'ENDBLK') { closeBlock(); return; }
        if (curBlock) entity(type, g);
        return;
      }
      if (section === 'ENTITIES') entity(type, g);
    }

    function pair(code, val) {
      if (code === 0) {
        if (grpType !== null) group(grpType, grp);
        grpType = val.trim(); grp = [];
      } else if (grp) grp.push([code, val]);
    }

    function line(l) {
      if (pendingCode === null) {
        const c = parseInt(l, 10);   // parseInt baştaki/sondaki boşlukları yok sayar
        if (Number.isNaN(c)) return; // kaymayı toparla: bu satırı atla
        pendingCode = c;
      } else { const c = pendingCode; pendingCode = null; pair(c, l); }
    }

    /** Metin parçası ekle (satır ortasında bölünebilir). */
    function pushText(str) {
      if (done) return;
      const txt = carry + str;
      const lines = txt.split(/\r\n|\r|\n/);
      carry = lines.pop(); // son (yarım) satır bir sonraki parçaya
      for (let i = 0; i < lines.length; i++) { line(lines[i]); if (done) return; }
    }

    function finish() {
      if (!done && carry) { line(carry); carry = ''; }
      if (grpType !== null && !done) group(grpType, grp);
      grpType = null; grp = null;
      if (curBlock) closeBlock();
      if (!sawSection) { const e = new Error('Bu dosya DXF gibi görünmüyor.'); e.code = 'NOT_DXF'; throw e; }
      return { header, layers, blocks, entities };
    }
    return { pushText, finish, get done() { return done; } };
  }

  /** Bayt akışını parçalar halinde metne çeviren çözücü (UTF-8, olmazsa kod sayfası). */
  function createByteDecoder() {
    let mode = null, cpDec = null, utf = null, rest = null;
    const latin = new TextDecoder('latin1');
    function sniff(u8) {
      const head = latin.decode(u8.subarray(0, 22));
      if (head.startsWith('AutoCAD Binary DXF')) { const e = new Error('İkili (binary) DXF'); e.code = 'BINARY_DXF'; throw e; }
      const sn = latin.decode(u8.subarray(0, Math.min(u8.length, 40000)));
      const m = sn.match(/\$DWGCODEPAGE\s*\r?\n\s*3\s*\r?\n([^\r\n]+)/);
      const cp = (m && CODEPAGES[m[1].trim().toUpperCase()]) || 'windows-1254';
      try { cpDec = new TextDecoder(cp); } catch (_) { cpDec = new TextDecoder('windows-1254'); }
      utf = new TextDecoder('utf-8', { fatal: true });
      mode = 'utf8';
    }
    function dec(u8) {
      if (mode === 'utf8') { try { return utf.decode(u8); } catch (_) { mode = 'cp'; } }
      return cpDec.decode(u8);
    }
    /** Parça ekle; tamamlanmış satırları içeren metni döndür (son LF'ye kadar). */
    function push(chunk, final) {
      let u8 = chunk;
      if (rest && rest.length) { const t = new Uint8Array(rest.length + chunk.length); t.set(rest); t.set(chunk, rest.length); u8 = t; }
      if (mode === null) { if (!u8.length) return ''; sniff(u8); }
      if (final) { rest = null; return dec(u8); }
      const lf = u8.lastIndexOf(10);
      if (lf < 0) { rest = u8; return ''; }
      rest = u8.slice(lf + 1);
      return dec(u8.subarray(0, lf + 1));
    }
    return { push };
  }

  /** Bayt dizisini parça parça okuyup belgeye çevir. onProgress(0..1) isteğe bağlı. */
  function parseBytes(bytes, onProgress) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const P = createParser(), D = createByteDecoder();
    const STEP = 4 << 20;
    for (let o = 0; o < u8.length && !P.done; o += STEP) {
      const end = Math.min(u8.length, o + STEP);
      P.pushText(D.push(u8.subarray(o, end), end >= u8.length));
      if (onProgress) onProgress(end / u8.length);
    }
    if (!u8.length) P.pushText('');
    return P.finish();
  }

  /** Eski arayüz: tüm metinden belge. */
  function parse(text) {
    const P = createParser();
    const STEP = 1 << 22;
    for (let o = 0; o < text.length && !P.done; o += STEP) P.pushText(text.slice(o, o + STEP));
    return P.finish();
  }

  const api = { parse, parseBytes, createParser, createByteDecoder, decodeBytes, cleanText, splinePoints, fitPoints, bulgeToPoints, bulgeLength, arcPoints };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MetrajDXF = api;
})(typeof window !== 'undefined' ? window : globalThis);
