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
    s = s.replace(/%%[cC]/g, 'Ø').replace(/%%[dD]/g, '°').replace(/%%[pP]/g, '±').replace(/%%[uUoOkK]/g, '').replace(/%%%/g, '%');
    if (isMtext) {
      s = s.replace(/\\p[^;\\]*;/g, '').replace(/\\P/g, '\n').replace(/\\~/g, ' ')
        .replace(/\\S([^;]*?)[\^#\/]([^;]*?);/g, '$1/$2')
        .replace(/\\[fFhHcCtTqQwWaA][^;\\]*;/g, '')
        .replace(/\\[LlOoKkXx]/g, '')
        .replace(/\\([\\{}])/g, '\u0000$1')
        .replace(/[{}]/g, '')
        .replace(/\u0000/g, '');
    }
    return s.replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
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
  function bulgeToPoints(verts, closed) {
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
          const pts = arcPoints(cx, cy, r, a0, a1, bulge > 0);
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
    let layer = '0', handle = '', color = 256, invisible = false, paper = false;
    for (const [c, v] of g) {
      if (c === 8) layer = v.trim();
      else if (c === 5) handle = v.trim();
      else if (c === 62) color = parseInt(v, 10);
      else if (c === 60) invisible = parseInt(v, 10) === 1;
      else if (c === 67) paper = parseInt(v, 10) === 1;
    }
    return { layer, handle, color, invisible, paper };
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
        return Object.assign(base, { type: 'TEXT', src: type, p, h: f(40, 1), rot: f(50), text: cleanText(first(g, 1, ''), false), tag: first(g, 2, '') });
      }
      case 'MTEXT': {
        let t = '';
        for (const [c, v] of g) if (c === 3) t += v;
        t += first(g, 1, '');
        const ap = parseInt(first(g, 71, '1'), 10) || 1, w = f(41), hgt = f(40, 1);
        const p = { x: f(10), y: f(20) };
        // ekleme noktasından yaklaşık metin merkezine kaydır
        const col = (ap - 1) % 3, row = Math.floor((ap - 1) / 3);
        const lines = cleanText(t, true).split('\n').length;
        const cx = p.x + (col === 0 ? w / 2 : col === 2 ? -w / 2 : 0) * (w ? 1 : 0);
        const cy = p.y + (row === 0 ? -hgt * lines / 2 : row === 2 ? hgt * lines / 2 : 0);
        return Object.assign(base, { type: 'TEXT', src: 'MTEXT', p: { x: cx, y: cy }, h: hgt, rot: 0, text: cleanText(t, true) });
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
        const flag = parseInt(first(g, 70, '0'), 10) || 0;
        const verts = fit.length >= 2 ? fit : ctrl;
        return Object.assign(base, { type: 'POLY', src: 'SPLINE', verts, closed: !!(flag & 1), approx: true });
      }
      case 'MLINE': {
        const verts = [];
        for (const [c, v] of g) {
          if (c === 11) verts.push({ x: num(v), y: 0, bulge: 0 });
          else if (c === 21 && verts.length) verts[verts.length - 1].y = num(v);
        }
        const flag = parseInt(first(g, 71, '0'), 10) || 0;
        return Object.assign(base, { type: 'POLY', src: 'MLINE', verts, closed: !!(flag & 2) });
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

  function parse(text) {
    const pairs = toPairs(text);
    const header = {};
    const layers = {};
    const blocks = {};
    const entities = [];
    let i = 0;
    const N = pairs.length;

    function groupFrom(start) {
      // start: [0, TYPE] çiftinin indeksi. Sonraki 0'a kadar topla.
      const g = [];
      let j = start + 1;
      while (j < N && pairs[j][0] !== 0) { g.push(pairs[j]); j++; }
      return { g, next: j };
    }

    function readEntityList(start, endTypes, target, blockCtx) {
      let j = start;
      let lastInsert = null, poly = null;
      while (j < N) {
        const [c, v] = pairs[j];
        if (c !== 0) { j++; continue; }
        const type = v.trim();
        if (endTypes.includes(type)) return j;
        const { g, next } = groupFrom(j);
        j = next;
        if (type === 'POLYLINE') {
          const flag = parseInt(first(g, 70, '0'), 10) || 0;
          poly = Object.assign(common(g), { type: 'POLY', src: 'POLYLINE', verts: [], closed: !!(flag & 1), skip: !!(flag & (16 | 64)), ez: num(first(g, 230, 1), 1) });
          continue;
        }
        if (type === 'VERTEX') {
          if (poly) {
            const vf = parseInt(first(g, 70, '0'), 10) || 0;
            if (!(vf & 16)) poly.verts.push({ x: num(first(g, 10, 0)), y: num(first(g, 20, 0)), bulge: num(first(g, 42, 0)) });
          }
          continue;
        }
        if (type === 'SEQEND') {
          if (poly) { if (!poly.skip && poly.verts.length >= 2) target.push(poly); poly = null; }
          lastInsert = null;
          continue;
        }
        if (type === 'ATTRIB') {
          const t = readEntity('ATTRIB', g);
          const flags = parseInt(first(g, 70, '0'), 10) || 0;
          if (t && lastInsert && !(flags & 1) && t.text) lastInsert.attribs.push(t);
          continue;
        }
        let e = null;
        if (type === 'HATCH') e = readHatch(g);
        else e = readEntity(type, g);
        if (!e) continue;
        if (e.paper && !blockCtx) continue; // kağıt alanı
        target.push(e);
        lastInsert = e.type === 'INSERT' ? e : null;
      }
      return j;
    }

    while (i < N) {
      const [c, v] = pairs[i];
      if (c === 0 && v.trim() === 'SECTION') {
        const name = (pairs[i + 1] && pairs[i + 1][1] || '').trim();
        i += 2;
        if (name === 'HEADER') {
          let key = null;
          while (i < N && !(pairs[i][0] === 0 && pairs[i][1].trim() === 'ENDSEC')) {
            const [cc, vv] = pairs[i];
            if (cc === 9) key = vv.trim();
            else if (key && !(key in header)) header[key] = vv.trim();
            else if (key && (cc === 20 || cc === 30)) header[key + '_' + cc] = vv.trim();
            i++;
          }
        } else if (name === 'TABLES') {
          while (i < N && !(pairs[i][0] === 0 && pairs[i][1].trim() === 'ENDSEC')) {
            if (pairs[i][0] === 0 && pairs[i][1].trim() === 'LAYER') {
              const { g, next } = groupFrom(i);
              const nm = first(g, 2, null);
              if (nm !== null) {
                const col = parseInt(first(g, 62, '7'), 10);
                const flags = parseInt(first(g, 70, '0'), 10) || 0;
                layers[nm.trim()] = { color: Math.abs(col), off: col < 0, frozen: !!(flags & 1) };
              }
              i = next;
            } else i++;
          }
        } else if (name === 'BLOCKS') {
          while (i < N && !(pairs[i][0] === 0 && pairs[i][1].trim() === 'ENDSEC')) {
            if (pairs[i][0] === 0 && pairs[i][1].trim() === 'BLOCK') {
              const { g, next } = groupFrom(i);
              const nm = (first(g, 2, '') || '').trim();
              const blk = { name: nm, base: { x: num(first(g, 10, 0)), y: num(first(g, 20, 0)) }, entities: [], layer: (first(g, 8, '0') || '0').trim() };
              i = readEntityList(next, ['ENDBLK', 'ENDSEC'], blk.entities, true);
              if (nm) blocks[nm] = blk;
              if (i < N && pairs[i][1].trim() === 'ENDBLK') i++;
            } else i++;
          }
        } else if (name === 'ENTITIES') {
          i = readEntityList(i, ['ENDSEC'], entities, false);
        } else {
          while (i < N && !(pairs[i][0] === 0 && pairs[i][1].trim() === 'ENDSEC')) i++;
        }
        continue;
      }
      if (c === 0 && v.trim() === 'EOF') break;
      i++;
    }
    return { header, layers, blocks, entities };
  }

  const api = { parse, decodeBytes, cleanText, bulgeToPoints, bulgeLength, arcPoints };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MetrajDXF = api;
})(typeof window !== 'undefined' ? window : globalThis);
