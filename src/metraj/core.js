/* Metraj Aracı – hesap çekirdeği
 * DXF modelini (dxf.js) metre cinsinden şekillere çevirir, odaları bulur, oda oda metraj çıkarır.
 * Tarayıcıda window.MetrajCore, Node'da module.exports.
 */
(function (root) {
  'use strict';
  const DXF = root.MetrajDXF || (typeof require !== 'undefined' ? require('./dxf.js') : null);

  const UNITS = { mm: 0.001, cm: 0.01, m: 1, inch: 0.0254, ft: 0.3048 };
  const INSUNITS = { 1: 'inch', 2: 'ft', 4: 'mm', 5: 'cm', 6: 'm' };

  // ---------------- Türkçe metin yardımcıları ----------------
  function norm(s) {
    return String(s || '').toLocaleUpperCase('tr-TR')
      .replace(/İ/g, 'I').replace(/Ş/g, 'S').replace(/Ğ/g, 'G').replace(/Ü/g, 'U').replace(/Ö/g, 'O').replace(/Ç/g, 'C').replace(/Â/g, 'A').replace(/Î/g, 'I').replace(/Û/g, 'U');
  }

  // Katman adı kalıpları (normalize edilmiş, büyük harf, Türkçe harfsiz)
  const RX = {
    room: /(^|[^A-Z])(ODA|ODALAR|MAHAL|MEKAN|ROOM|ROOMS|SPACE|SPACES|HACIM|BOLUM|ZONE|A-AREA|ALAN SINIR|ODA SINIR)([^A-Z]|$)|ODASINIR|MAHALSINIR/,
    wall: /DUVAR|WALL|KOLON|COLUMN|COLS|PERDE|BETONARME|BETON|BRIKET|TUGLA|GAZBETON|BIMS|YIGMA|PARAPET DUVAR|A-WALL|S-COL/,
    window: /PENCERE|WINDOW|PNC|GLAZ|DOGRAMA|VITRIN|CAMEKAN/,
    door: /KAPI|DOOR|(^|[^A-Z])KP([^A-Z]|$)/,
    ignore: /DIM|OLCU|AKS|GRID|DEFPOINTS|MOBILYA|FURN|ESYA|BITKI|PLANT|TREE|AGAC|PEYZAJ|YAZI|TEXT|TXT|(^|[^A-Z])NOT([^A-Z]|$)|BASLIK|ANTET|CERCEVE|FRAME|VIEWPORT|VPORT|KESIT|HIDDEN|GIZLI|KOT|ISIM|ETIKET|LABEL|TAG|ANNO|SEMBOL|SYMBOL|OK$|ARROW|PAFTA|LOGO|KUZEY|NORTH|IMAJ|IMAGE|XREF|ARKA ?PLAN/,
    vertical: /SIVA|BOYA|FAYANS|KAPLAMA|ALCI|LAMBRI|DUVAR KAGIDI|DUVARKAGIDI|PANO|IZOLASYON DUVAR|MANTOLAMA|DIS CEPHE|CEPHE/,
    linear: /SUPURGELIK|DENIZLIK|KORKULUK|PARAPET|SOVE|KUPESTE|DERZ|OLUK|BORU|KABLO|(^|[^A-Z])HAT([^A-Z]|$)|KANAL|TRAVERS|CITA|PROFIL|KOSEBENT|BORDUR|SACAK|DAMLALIK|SUZGEC|LENTO|HATIL|KIRIS|SILME/,
    areaLayer: /SERAMIK|PARKE|SAP|LAMINE|MERMER|GRANIT|HALI|DOSEME|ZEMIN|TAVAN|ASMA|BETON ZEMIN|EPOKSI|TARAMA|HATCH|KAROLAJ|TAS|CATI|MEMBRAN|SERILIM/
  };

  const ROOM_WORDS = /SALON|OTURMA|YATAK|MUTFAK|BANYO|(^|[^A-Z])WC([^A-Z]|$)|TUVALET|ANTRE|GIRIS|HOL|KORIDOR|BALKON|(^|[^A-Z])ODA|COCUK|EBEVEYN|DEPO|KILER|GIYINME|CAMASIR|TERAS|MERDIVEN|OFIS|BURO|YEMEK|VESTIYER|LOBI|SIGINAK|DUS|LAVABO|HAMAM|SAUNA|KAZAN|OTOPARK|GARAJ|BEKLEME|TOPLANTI|MUDUR|SEKRETER|ARSIV|SINIF|LABORATUVAR|REVIR|KANTIN|ATOLYE|SERVIS|ASANSOR|SAHANLIK|KOMBI|HAVALANDIRMA|MESCIT|KUTUPHANE|CALISMA|MISAFIR|AILE|KIS BAHCESI|BAHCE|GALERI|ASMA KAT|PATIO|LIVING|BEDROOM|KITCHEN|BATH|TOILET|CORRIDOR|STORAGE|OFFICE|HALL|LOBBY|ENTRANCE|DINING|LAUNDRY|CLOSET/;

  function areaTextValue(t) {
    const s = String(t).replace(/\s+/g, ' ');
    let m = s.match(/(\d+(?:[.,]\d+)?)\s*(?:m2|m²|m\^2|m\s*2|M2|M²)/i);
    if (!m) m = s.match(/(?:A|ALAN|NET|BRUT|BRÜT)\s*[:=]\s*(\d+(?:[.,]\d+)?)/i);
    if (!m) return null;
    const v = parseFloat(m[1].replace(',', '.'));
    return Number.isFinite(v) ? v : null;
  }

  /** Metin oda adı olabilir mi? 0: hayır, büyük sayı: daha olası. */
  function nameScore(t) {
    const s = String(t || '').trim();
    if (!s) return 0;
    const letters = (s.match(/[A-Za-zÇĞİÖŞÜçğıöşüÂâÎîÛû]/g) || []).length;
    if (letters < 2) return 0;
    const n = norm(s);
    if (/^(H|K|A|KOT|H\s*=|±|\+|-)\s*[=:]?\s*[\d.,±+-]+/.test(n) && letters <= 3) return 0;
    if (/^[\d.,\s×xX*/+-]+(M|CM|MM|M2|M²)?$/.test(n)) return 0;
    if (areaTextValue(s) !== null && letters <= 6) return 0;
    if (/^(D|P|K|PK|PN|KP|W|DR)\s*-?\s*\d+$/.test(n)) return 0.2; // kapı/pencere etiketi (P1, K2)
    let sc = 1;
    if (ROOM_WORDS.test(n)) sc += 3;
    if (letters >= 3) sc += 0.5;
    if (s.length > 40) sc -= 0.7;
    return Math.max(sc, 0.1);
  }

  // ---------------- geometri ----------------
  function polyArea(pts) {
    let a = 0;
    for (let i = 0, n = pts.length; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n];
      a += p.x * q.y - q.x * p.y;
    }
    return a / 2;
  }
  function polyLen(pts, closed) {
    let L = 0;
    const n = pts.length, segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) { const p = pts[i], q = pts[(i + 1) % n]; L += Math.hypot(q.x - p.x, q.y - p.y); }
    return L;
  }
  function centroid(pts) {
    const A = polyArea(pts);
    if (Math.abs(A) < 1e-12) {
      let x = 0, y = 0; pts.forEach(p => { x += p.x; y += p.y; });
      return { x: x / pts.length, y: y / pts.length };
    }
    let cx = 0, cy = 0;
    for (let i = 0, n = pts.length; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n], f = p.x * q.y - q.x * p.y;
      cx += (p.x + q.x) * f; cy += (p.y + q.y) * f;
    }
    return { x: cx / (6 * A), y: cy / (6 * A) };
  }
  function bbox(pts) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of pts) { if (p.x < x0) x0 = p.x; if (p.y < y0) y0 = p.y; if (p.x > x1) x1 = p.x; if (p.y > y1) y1 = p.y; }
    return { x0, y0, x1, y1 };
  }
  function inPoly(pt, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i], b = pts[j];
      if ((a.y > pt.y) !== (b.y > pt.y) && pt.x < (b.x - a.x) * (pt.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  }
  function distSeg(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
    let t = L2 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
  }
  function distToBoundary(p, pts) {
    let d = Infinity;
    for (let i = 0, n = pts.length; i < n; i++) d = Math.min(d, distSeg(p, pts[i], pts[(i + 1) % n]));
    return d;
  }
  /** İçeride kalan bir nokta (ağırlık merkezi dışarıdaysa tarama ile). */
  function interiorPoint(pts) {
    const c = centroid(pts);
    if (inPoly(c, pts)) return c;
    const b = bbox(pts);
    let best = null, bestD = -1;
    for (let k = 1; k < 12; k++) {
      const y = b.y0 + (b.y1 - b.y0) * k / 12;
      const xs = [];
      for (let i = 0, n = pts.length; i < n; i++) {
        const a = pts[i], q = pts[(i + 1) % n];
        if ((a.y > y) !== (q.y > y)) xs.push(a.x + (y - a.y) * (q.x - a.x) / (q.y - a.y));
      }
      xs.sort((u, v) => u - v);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const p = { x: (xs[i] + xs[i + 1]) / 2, y };
        const d = distToBoundary(p, pts);
        if (d > bestD) { bestD = d; best = p; }
      }
    }
    return best || c;
  }
  /** İnce kapalı şeklin uzun kenarı (dikdörtgen eşdeğeri). */
  function longSide(area, perim) {
    const disc = perim * perim - 16 * area;
    if (disc < 0) return perim / 4;
    return (perim + Math.sqrt(disc)) / 4;
  }

  // ---------------- dönüşüm / patlatma ----------------
  function mat(a, b, c, d, e, f) { return [a, b, c, d, e, f]; } // x' = a x + c y + e ; y' = b x + d y + f
  const I = mat(1, 0, 0, 1, 0, 0);
  function mul(m, n) { // m ∘ n
    return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  }
  function ap(m, p) { return { x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] }; }
  function det(m) { return m[0] * m[3] - m[1] * m[2]; }
  function scaleOf(m) { return Math.sqrt(Math.abs(det(m))); }

  /**
   * DXF modelini düz primitif listesine çevir (çizim biriminde).
   * prim: {t:'seg'|'poly'|'arc'|'text'|'hatch', layer, ins (blok kökeni bilgisi), ...}
   */
  function flatten(doc) {
    const out = [];
    const inserts = [];
    let insertSeq = 0;
    const MAXDEPTH = 8;

    function ocsMirror(e) { return e.ez !== undefined && e.ez < 0; }

    function walk(ents, m, parentLayer, depth, insRef) {
      for (const e of ents) {
        if (e.invisible) continue;
        const layer = (e.layer === '0' && parentLayer) ? parentLayer : e.layer;
        const mm = ocsMirror(e) ? mul(m, mat(-1, 0, 0, 1, 0, 0)) : m;
        switch (e.type) {
          case 'LINE':
            out.push({ t: 'seg', layer, a: ap(m, e.a), b: ap(m, e.b), ins: insRef });
            break;
          case 'POLY': {
            if (e.verts.length < 2) break;
            const pts0 = DXF.bulgeToPoints(e.verts, e.closed);
            const pts = pts0.map(p => ap(mm, p));
            const s = scaleOf(mm);
            const uniform = Math.abs(Math.hypot(mm[0], mm[1]) - Math.hypot(mm[2], mm[3])) < 1e-9 * Math.max(1, s);
            const len = uniform ? DXF.bulgeLength(e.verts, e.closed) * s : polyLen(pts, e.closed);
            out.push({ t: 'poly', layer, pts, closed: e.closed, len, src: e.src, approx: !!e.approx, ins: insRef });
            break;
          }
          case 'ARC': case 'CIRCLE': {
            const full = e.type === 'CIRCLE';
            const a0 = full ? 0 : e.a0, a1 = full ? Math.PI * 2 : e.a1;
            let pts = DXF.arcPoints(e.c.x, e.c.y, e.r, a0, a1, true, full ? 4 : 3).map(p => ap(mm, p));
            if (full) pts.pop();
            let sweep = a1 - a0; while (sweep <= 0) sweep += Math.PI * 2;
            const s = scaleOf(mm);
            out.push({ t: full ? 'circle' : 'arc', layer, pts, c: ap(mm, e.c), r: e.r * s, sweep, len: e.r * s * sweep, ins: insRef });
            break;
          }
          case 'TEXT':
            if (e.text) out.push({ t: 'text', layer, p: ap(m, e.p), h: e.h * scaleOf(m), text: e.text, ins: insRef });
            break;
          case 'HATCH': {
            const loops = e.loops.map(L => DXF.bulgeToPoints(L.verts, true).map(p => ap(mm, p))).filter(l => l.length >= 3);
            if (loops.length) out.push({ t: 'hatch', layer, loops, pattern: e.pattern, ins: insRef });
            break;
          }
          case 'INSERT': {
            const blk = doc.blocks[e.name];
            if (!blk || depth >= MAXDEPTH) break;
            for (let r = 0; r < Math.max(1, e.rows); r++) {
              for (let c = 0; c < Math.max(1, e.cols); c++) {
                const cos = Math.cos(e.rot), sin = Math.sin(e.rot);
                const off = { x: c * (e.dc || 0), y: r * (e.dr || 0) };
                // T = translate(p) * rotate * translate(off) * scale * translate(-base)
                let t = mat(1, 0, 0, 1, -blk.base.x, -blk.base.y);
                t = mul(mat(e.sx, 0, 0, e.sy, 0, 0), t);
                t = mul(mat(1, 0, 0, 1, off.x, off.y), t);
                t = mul(mat(cos, sin, -sin, cos, 0, 0), t);
                t = mul(mat(1, 0, 0, 1, e.p.x, e.p.y), t);
                if (ocsMirror(e)) t = mul(mat(-1, 0, 0, 1, 0, 0), t);
                const full = mul(m, t);
                const ref = { id: ++insertSeq, name: e.name, layer, parent: insRef || null };
                const startIdx = out.length;
                walk(blk.entities, full, layer, depth + 1, insRef || ref);
                if (!insRef) {
                  ref.prims = [startIdx, out.length];
                  ref.p = ap(m, e.p);
                  inserts.push(ref);
                }
                for (const at of e.attribs) if (at.text) out.push({ t: 'text', layer: at.layer === '0' ? layer : at.layer, p: ap(m, at.p), h: at.h * scaleOf(m), text: at.text, ins: insRef || ref, attrib: true });
              }
            }
            break;
          }
          default: break;
        }
      }
    }
    walk(doc.entities, I, null, 0, null);
    return { prims: out, inserts };
  }

  function scalePrims(fl, k) {
    const sp = p => ({ x: p.x * k, y: p.y * k });
    const prims = fl.prims.map(p => {
      const q = Object.assign({}, p);
      if (p.a) q.a = sp(p.a);
      if (p.b) q.b = sp(p.b);
      if (p.p) q.p = sp(p.p);
      if (p.c) q.c = sp(p.c);
      if (p.pts) q.pts = p.pts.map(sp);
      if (p.loops) q.loops = p.loops.map(l => l.map(sp));
      if (p.r !== undefined) q.r = p.r * k;
      if (p.len !== undefined) q.len = p.len * k;
      if (p.h !== undefined) q.h = p.h * k;
      return q;
    });
    const inserts = fl.inserts.map(r => Object.assign({}, r, { p: sp(r.p) }));
    return { prims, inserts };
  }

  // ---------------- katman rolleri ----------------
  const ROLE_LABELS = {
    room: 'Oda sınırı (kapalı çizgi)',
    wall: 'Duvar / kolon çizgisi',
    window: 'Pencere',
    door: 'Kapı',
    auto: 'Metraj kalemi (otomatik)',
    m2: 'Metraj kalemi: m²',
    mtul: 'Metraj kalemi: mtül',
    both: 'Metraj kalemi: ikisi de',
    ignore: 'Yok say'
  };

  function defaultRole(name, stats) {
    const n = norm(name);
    if (RX.room.test(n) && stats.closed > 0) return 'room';
    if (RX.door.test(n)) return 'door';
    if (RX.window.test(n)) return 'window';
    if (RX.wall.test(n)) return 'wall';
    if (RX.ignore.test(n)) return 'ignore';
    if (stats.total === stats.text) return 'ignore';
    return 'auto';
  }

  function layerStats(prims) {
    const st = {};
    for (const p of prims) {
      const s = st[p.layer] || (st[p.layer] = { total: 0, text: 0, closed: 0, open: 0, hatch: 0, arcs: 0 });
      s.total++;
      if (p.t === 'text') s.text++;
      else if (p.t === 'hatch') { s.hatch++; s.closed++; }
      else if ((p.t === 'poly' && p.closed) || p.t === 'circle') s.closed++;
      else { s.open++; if (p.t === 'arc') s.arcs++; }
    }
    return st;
  }

  // ---------------- birim tahmini ----------------
  function guessUnit(doc, fl) {
    const code = parseInt(doc.header.$INSUNITS, 10);
    const fromFile = INSUNITS[code] || null;
    // Kapalı şekillerin alan medyanı ve çizim boyutu üzerinden tahmin
    const areas = [];
    let all = [];
    for (const p of fl.prims) {
      if (p.t === 'poly' && p.closed && p.pts.length >= 3) areas.push(Math.abs(polyArea(p.pts)));
      if (p.t === 'hatch') areas.push(Math.abs(polyArea(p.loops[0])));
      if (p.pts) all.push(p.pts[0]); else if (p.a) all.push(p.a, p.b); else if (p.p) all.push(p.p);
    }
    let guess = null, why = '';
    const textH = fl.prims.filter(p => p.t === 'text' && p.h > 0).map(p => p.h).sort((a, b) => a - b);
    const medH = textH.length >= 3 ? textH[Math.floor(textH.length / 2)] : null;
    if (medH) {
      // model alanındaki yazı yüksekliği gerçekte genelde 0,1–0,5 m
      if (medH < 2) guess = 'm'; else if (medH < 80) guess = 'cm'; else guess = 'mm';
      why = 'yazı boyuna göre';
    }
    const big = areas.filter(a => a > 0).sort((a, b) => b - a).slice(0, 30);
    if (!guess && big.length >= 3) {
      const med = big[Math.floor(big.length / 2)];
      guess = med < 3000 ? 'm' : med < 1e7 ? 'cm' : 'mm';
      why = 'kapalı şekillerin boyuna göre';
    }
    if (!guess && all.length) {
      const b = bbox(all), d = Math.hypot(b.x1 - b.x0, b.y1 - b.y0);
      guess = d < 400 ? 'm' : d < 20000 ? 'cm' : 'mm';
      why = 'çizimin boyutuna göre';
    }
    guess = guess || 'cm';
    let unit = fromFile || guess, note = '';
    if (fromFile && fromFile !== guess) {
      // dosyadaki birim ile boyutlar uyuşmuyorsa boyutlara güven
      unit = guess;
      note = `Dosyada birim "${fromFile}" yazıyor, ama ölçüler ${guess} ile çizilmiş görünüyor (${why}). ${guess} kullanıldı; yanlışsa değiştirin.`;
    } else if (!fromFile) {
      note = `Dosyada birim yazmıyor; ${why} "${unit}" tahmin edildi. Yanlışsa değiştirin.`;
    }
    return { unit, fromFile, guess, note };
  }

  // ---------------- düzlemsel yüzey (duvar çizgilerinden oda) ----------------
  function facesFromSegments(segs, opts) {
    const tol = opts.tol || 0.005;
    const gap = opts.gap || 0.04;
    // 1) uzay ızgarası
    const cell = Math.max(0.5, opts.cell || 1);
    const grid = new Map();
    const key = (i, j) => i + ',' + j;
    segs.forEach((s, idx) => {
      const x0 = Math.floor(Math.min(s.a.x, s.b.x) / cell), x1 = Math.floor(Math.max(s.a.x, s.b.x) / cell);
      const y0 = Math.floor(Math.min(s.a.y, s.b.y) / cell), y1 = Math.floor(Math.max(s.a.y, s.b.y) / cell);
      for (let i = x0 - 0; i <= x1; i++) for (let j = y0; j <= y1; j++) {
        const k = key(i, j); let arr = grid.get(k); if (!arr) grid.set(k, arr = []); arr.push(idx);
      }
    });
    const splits = segs.map(() => [0, 1]);
    const seen = new Set();
    for (const arr of grid.values()) {
      for (let u = 0; u < arr.length; u++) for (let v = u + 1; v < arr.length; v++) {
        const i = arr[u], j = arr[v];
        const pk = i < j ? i * 1e7 + j : j * 1e7 + i;
        if (seen.has(pk)) continue; seen.add(pk);
        intersect(segs[i], segs[j], i, j);
      }
    }
    function intersect(s, t, i, j) {
      const rx = s.b.x - s.a.x, ry = s.b.y - s.a.y, qx = t.b.x - t.a.x, qy = t.b.y - t.a.y;
      const Ls = Math.hypot(rx, ry), Lt = Math.hypot(qx, qy);
      if (Ls < tol || Lt < tol) return;
      const den = rx * qy - ry * qx;
      if (Math.abs(den) > 1e-12 * Ls * Lt) {
        const wx = t.a.x - s.a.x, wy = t.a.y - s.a.y;
        const u = (wx * qy - wy * qx) / den, v = (wx * ry - wy * rx) / den;
        const eu = tol / Ls, ev = tol / Lt;
        if (u >= -eu && u <= 1 + eu && v >= -ev && v <= 1 + ev) {
          splits[i].push(Math.max(0, Math.min(1, u)));
          splits[j].push(Math.max(0, Math.min(1, v)));
        }
      }
      // uç noktalar diğer parçaya çok yakınsa (T birleşim / üst üste)
      for (const [P, seg, k, L] of [[s.a, t, j, Lt], [s.b, t, j, Lt], [t.a, s, i, Ls], [t.b, s, i, Ls]]) {
        const dx = seg.b.x - seg.a.x, dy = seg.b.y - seg.a.y;
        const w = ((P.x - seg.a.x) * dx + (P.y - seg.a.y) * dy) / (L * L);
        if (w <= 0 || w >= 1) continue;
        const px = seg.a.x + w * dx, py = seg.a.y + w * dy;
        if (Math.hypot(P.x - px, P.y - py) <= tol) splits[k].push(w);
      }
    }
    // 2) köşe birleştirme
    const vgrid = new Map(), verts = [];
    function vid(p) {
      const gx = Math.floor(p.x / tol), gy = Math.floor(p.y / tol);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const arr = vgrid.get(key(gx + a, gy + b));
        if (arr) for (const id of arr) { const q = verts[id]; if (Math.hypot(q.x - p.x, q.y - p.y) <= tol) return id; }
      }
      const id = verts.length; verts.push({ x: p.x, y: p.y });
      const k = key(gx, gy); let arr = vgrid.get(k); if (!arr) vgrid.set(k, arr = []); arr.push(id);
      return id;
    }
    const edges = new Set();
    const adj = [];
    function addEdge(a, b) {
      if (a === b) return;
      const k = a < b ? a + '_' + b : b + '_' + a;
      if (edges.has(k)) return;
      edges.add(k);
      (adj[a] || (adj[a] = [])).push(b);
      (adj[b] || (adj[b] = [])).push(a);
    }
    segs.forEach((s, i) => {
      const ts = Array.from(new Set(splits[i].map(t => Math.round(t * 1e9) / 1e9))).sort((a, b) => a - b);
      let prev = null;
      for (const t of ts) {
        const id = vid({ x: s.a.x + t * (s.b.x - s.a.x), y: s.a.y + t * (s.b.y - s.a.y) });
        if (prev !== null) addEdge(prev, id);
        prev = id;
      }
    });
    // 3) küçük boşlukları kapat: tek bağlı uçları yakın köşeye / çizgiye bağla
    if (gap > 0) {
      const deg1 = [];
      for (let i = 0; i < verts.length; i++) if (adj[i] && adj[i].length === 1) deg1.push(i);
      for (const i of deg1) {
        if (!adj[i] || adj[i].length !== 1) continue;
        const p = verts[i];
        let best = -1, bd = gap;
        const g = Math.ceil(gap / tol);
        const gx = Math.floor(p.x / tol), gy = Math.floor(p.y / tol);
        if (g <= 40) {
          for (let a = -g; a <= g; a++) for (let b = -g; b <= g; b++) {
            const arr = vgrid.get(key(gx + a, gy + b));
            if (!arr) continue;
            for (const id of arr) {
              if (id === i || adj[i].includes(id)) continue;
              const d = Math.hypot(verts[id].x - p.x, verts[id].y - p.y);
              if (d < bd) { bd = d; best = id; }
            }
          }
        }
        if (best >= 0) addEdge(i, best);
      }
    }
    // 4) sarkan kenarları buda
    const alive = adj.map(a => a ? a.slice() : []);
    let changed = true;
    while (changed) {
      changed = false;
      for (let i = 0; i < alive.length; i++) {
        if (alive[i].length === 1) {
          const j = alive[i][0];
          alive[i] = [];
          alive[j] = alive[j].filter(x => x !== i);
          changed = true;
        }
      }
    }
    // 5) yüzleri dolaş
    const ang = (a, b) => Math.atan2(verts[b].y - verts[a].y, verts[b].x - verts[a].x);
    const sorted = alive.map((nb, i) => nb.slice().sort((p, q) => ang(i, p) - ang(i, q)));
    const used = new Set();
    const faces = [];
    for (let u = 0; u < sorted.length; u++) {
      for (const v of sorted[u]) {
        const hk = u + '>' + v;
        if (used.has(hk)) continue;
        const cyc = [];
        let a = u, b = v, guard = 0;
        while (guard++ < 200000) {
          const k = a + '>' + b;
          if (used.has(k)) break;
          used.add(k);
          cyc.push(a);
          const nb = sorted[b];
          const idx = nb.indexOf(a);
          const nxt = nb[(idx - 1 + nb.length) % nb.length];
          a = b; b = nxt;
        }
        if (cyc.length >= 3) {
          const pts = cyc.map(i => verts[i]);
          const A = polyArea(pts);
          if (A > 1e-6) faces.push({ pts, area: A });
        }
      }
    }
    return { faces, vertexCount: verts.length, edgeCount: edges.size };
  }

  // ---------------- model kurma ----------------
  function isDoorArc(p) {
    if (p.t !== 'arc') return false;
    const deg = p.sweep * 180 / Math.PI;
    return p.r >= 0.45 && p.r <= 1.5 && deg >= 70 && deg <= 110;
  }

  /**
   * Model: şekiller, odalar, açıklıklar.
   * opts: { unit, roles:{layer:role}, mode:'auto'|'poly'|'face' }
   */
  function buildModel(doc, fl0, opts) {
    const k = UNITS[opts.unit] || 0.01;
    const fl = scalePrims(fl0, k);
    const prims = fl.prims;
    const roles = opts.roles;
    const roleOf = l => roles[l] || 'auto';
    const warnings = [];

    // --- metinler (oda adları) ---
    const texts = prims.filter(p => p.t === 'text' && roleOf(p.layer) !== 'ignore_all');

    // --- açıklıklar ---
    const doors = [], windows = [];
    const doorArcIns = new Set();
    for (const p of prims) {
      if (roleOf(p.layer) === 'ignore') continue;
      if (isDoorArc(p)) {
        const s = p.pts[0], e = p.pts[p.pts.length - 1];
        // kapalı konumdaki uç: menteşe ile kiriş, kapı boşluğu çizgisi
        doors.push({ w: p.r, c: p.c, s, e, mid: { x: (p.c.x + s.x + p.c.x + e.x) / 4, y: (p.c.y + s.y + p.c.y + e.y) / 4 }, layer: p.layer, src: p.ins ? 'blok ' + p.ins.name : 'yay' });
        if (p.ins) doorArcIns.add(p.ins.id);
      }
    }
    for (const ins of fl.inserts) {
      const nm = norm(ins.name), lr = roleOf(ins.layer);
      const own = prims.slice(ins.prims[0], ins.prims[1]).filter(p => p.t !== 'text');
      if (!own.length) continue;
      const pts = [];
      own.forEach(p => { if (p.pts) pts.push(...p.pts); if (p.a) pts.push(p.a, p.b); if (p.loops) p.loops.forEach(l => pts.push(...l)); });
      if (!pts.length) continue;
      const b = bbox(pts);
      const w = Math.max(b.x1 - b.x0, b.y1 - b.y0);
      const center = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
      const isWin = RX.window.test(nm) || (lr === 'window' && !RX.door.test(nm));
      const isDoor = RX.door.test(nm) || lr === 'door';
      if (isWin && !doorArcIns.has(ins.id) && w >= 0.3 && w <= 6) windows.push({ w, mid: center, name: ins.name, layer: ins.layer });
      else if (isDoor && !doorArcIns.has(ins.id) && w >= 0.5 && w <= 4) doors.push({ w, mid: center, name: ins.name, layer: ins.layer, src: 'blok ' + ins.name, noArc: true });
    }

    // --- oda adayları ---
    const rooms = [];
    const polyCands = [];
    for (const p of prims) {
      if (roleOf(p.layer) !== 'room') continue;
      if (p.t === 'poly' && p.closed && p.pts.length >= 3) polyCands.push({ pts: p.pts, layer: p.layer, src: 'kapalı çoklu çizgi', perimExact: p.len });
      else if (p.t === 'poly' && !p.closed && p.pts.length >= 3) {
        const a = p.pts[0], z = p.pts[p.pts.length - 1];
        if (Math.hypot(a.x - z.x, a.y - z.y) < 0.02) polyCands.push({ pts: p.pts.slice(0, -1), layer: p.layer, src: 'kapanan çoklu çizgi', perimExact: p.len });
      } else if (p.t === 'hatch') {
        p.loops.forEach((l, i) => polyCands.push({ pts: l, layer: p.layer, src: 'tarama sınırı', hatchHole: i > 0 }));
      }
    }
    let mode = opts.mode || 'auto';
    if (mode === 'auto') mode = polyCands.length ? 'poly' : 'face';

    if (mode === 'poly') {
      const uniq = [];
      for (const c of polyCands) {
        const A = Math.abs(polyArea(c.pts));
        if (A < 0.3) continue;
        const ce = centroid(c.pts);
        const dup = uniq.find(u => Math.abs(u.area - A) < Math.max(0.01, A * 0.002) && Math.hypot(u.ce.x - ce.x, u.ce.y - ce.y) < 0.05);
        if (dup) continue;
        uniq.push({ c, area: A, ce });
      }
      uniq.forEach(u => {
        const pts = polyArea(u.c.pts) < 0 ? u.c.pts.slice().reverse() : u.c.pts;
        rooms.push({ pts, area: u.area, perim: u.c.perimExact || polyLen(pts, true), src: u.c.src, layer: u.c.layer });
      });
      // iç içe odalar: dıştaki odadan içtekini düşme (ör. kat sınırı + odalar) – en dıştaki çok büyükse not düş
    } else {
      const segs = [];
      for (const p of prims) {
        const r = roleOf(p.layer);
        if (r !== 'wall' && r !== 'window' && r !== 'room') continue;
        if (p.t === 'seg') segs.push({ a: p.a, b: p.b });
        else if (p.pts && p.t !== 'circle') {
          if (p.t === 'arc' && isDoorArc(p)) continue;
          for (let i = 0; i + 1 < p.pts.length; i++) segs.push({ a: p.pts[i], b: p.pts[i + 1] });
          if (p.closed) segs.push({ a: p.pts[p.pts.length - 1], b: p.pts[0] });
        } else if (p.t === 'circle') {
          for (let i = 0; i < p.pts.length; i++) segs.push({ a: p.pts[i], b: p.pts[(i + 1) % p.pts.length] });
        } else if (p.t === 'hatch') {
          p.loops.forEach(l => { for (let i = 0; i < l.length; i++) segs.push({ a: l[i], b: l[(i + 1) % l.length] }); });
        }
      }
      // kapı boşluklarını kapat: menteşeden iki uca kiriş (kanat çizgisi sarkan kalıp budanır)
      for (const d of doors) if (d.c) { segs.push({ a: d.c, b: d.s }); segs.push({ a: d.c, b: d.e }); }
      if (!segs.length) warnings.push('Oda sınırı katmanı ya da duvar çizgisi bulunamadı. Aşağıdaki katman tablosundan odaları içeren katmanı "Oda sınırı" ya da "Duvar" yapın.');
      const lens = segs.map(s => Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y)).sort((a, b) => a - b);
      const cell = lens.length ? Math.min(5, Math.max(0.5, lens[Math.floor(lens.length * 0.7)] || 1)) : 1;
      const res = facesFromSegments(segs, { tol: 0.005, gap: 0.05, cell });
      // oda adı içeren en küçük yüz = oda
      const named = new Map();
      const nameTexts = texts.filter(t => nameScore(t.text) >= 1);
      for (const t of nameTexts) {
        let best = null;
        for (const f of res.faces) {
          if (f.area < 0.8 || f.area > 5000) continue;
          if (inPoly(t.p, f.pts) && (!best || f.area < best.area)) best = f;
        }
        if (best) { if (!named.has(best)) named.set(best, []); named.get(best).push(t); }
      }
      for (const f of named.keys()) rooms.push({ pts: f.pts, area: f.area, perim: polyLen(f.pts, true), src: 'duvar çizgilerinden', layer: '' });
      if (!rooms.length && segs.length) warnings.push('Duvar çizgilerinden kapalı oda çıkarılamadı. Çizimde oda sınırlarını AutoCAD\'de BOUNDARY (SINIR) komutuyla kapalı çoklu çizgi yapıp ayrı bir katmana (ör. ODA) koymanız en sağlam yoldur.');
    }

    // --- adlar, çizimdeki alan yazısı ---
    rooms.forEach((r, i) => {
      r.bbox = bbox(r.pts);
      r.ip = interiorPoint(r.pts);
      r.texts = texts.filter(t => t.p.x >= r.bbox.x0 && t.p.x <= r.bbox.x1 && t.p.y >= r.bbox.y0 && t.p.y <= r.bbox.y1 && inPoly(t.p, r.pts));
    });
    // bir metin birden çok odanın içindeyse (iç içe), en küçük odaya ver
    for (const t of texts) {
      const owners = rooms.filter(r => r.texts.includes(t));
      if (owners.length > 1) {
        owners.sort((a, b) => a.area - b.area);
        owners.slice(1).forEach(o => { o.texts = o.texts.filter(x => x !== t); });
      }
    }
    rooms.forEach((r, i) => {
      const cands = r.texts.map(t => ({ t, s: nameScore(t.text) + (RX.room.test(norm(t.layer)) || /ISIM|NAME|ETIKET/.test(norm(t.layer)) ? 1 : 0) + Math.min(t.h, 0.6) }))
        .filter(c => nameScore(c.t.text) > 0.15).sort((a, b) => b.s - a.s);
      r.autoName = cands.length ? cands[0].t.text.split('\n')[0].trim() : '';
      const strong = cands.filter(c => nameScore(c.t.text) >= 4);
      r.multiName = strong.length > 1 && new Set(strong.map(c => norm(c.t.text.split('\n')[0]))).size > 1 ? strong.map(c => c.t.text.split('\n')[0]) : null;
      r.drawnArea = null;
      for (const t of r.texts) { const v = areaTextValue(t.text); if (v !== null) { r.drawnArea = v; break; } }
      const c = r.ip;
      r.key = Math.round(c.x * 10) + ':' + Math.round(c.y * 10) + ':' + Math.round(r.area * 10);
      r.idx = i;
    });
    // aynı adlı odalara numara
    const cnt = {};
    rooms.forEach(r => { const n = r.autoName || 'Oda'; cnt[n] = (cnt[n] || 0) + 1; });
    const seenN = {};
    rooms.forEach(r => {
      const n = r.autoName || 'Oda';
      if (cnt[n] > 1 || !r.autoName) { seenN[n] = (seenN[n] || 0) + 1; r.autoName = n + ' ' + seenN[n]; }
    });
    // sıralama: yukarıdan aşağı, soldan sağa
    rooms.sort((a, b) => (b.bbox.y1 - a.bbox.y1) || (a.bbox.x0 - b.bbox.x0));

    // --- metraj kalemi şekilleri ---
    const items = [];
    for (const p of prims) {
      const role = roleOf(p.layer);
      if (!['auto', 'm2', 'mtul', 'both'].includes(role)) continue;
      if (p.t === 'text') continue;
      if (p.t === 'hatch') {
        // dış/iç döngüler: çift-tek kuralı
        let A = 0, P = 0;
        p.loops.forEach((l, i) => {
          const depth = p.loops.filter((m2, j) => j !== i && inPoly(l[0], m2)).length;
          const a = Math.abs(polyArea(l));
          A += depth % 2 ? -a : a;
          P += polyLen(l, true);
        });
        const outer = p.loops.reduce((m, l) => Math.abs(polyArea(l)) > Math.abs(polyArea(m)) ? l : m, p.loops[0]);
        items.push({ layer: p.layer, kind: 'closed', area: Math.max(0, A), perim: P, at: interiorPoint(outer), pts: outer, src: 'tarama' });
      } else if ((p.t === 'poly' && p.closed) || p.t === 'circle') {
        const A = Math.abs(polyArea(p.pts));
        items.push({ layer: p.layer, kind: 'closed', area: A, perim: p.len, at: interiorPoint(p.pts), pts: p.pts, src: p.t === 'circle' ? 'daire' : 'kapalı çoklu çizgi' });
      } else if (p.t === 'poly') {
        const a = p.pts[0], z = p.pts[p.pts.length - 1];
        const gapD = Math.hypot(a.x - z.x, a.y - z.y);
        const mid = p.pts[Math.floor(p.pts.length / 2)];
        items.push({ layer: p.layer, kind: 'open', len: p.len, at: mid, pts: p.pts, gap: gapD, closedArea: p.pts.length >= 3 ? Math.abs(polyArea(p.pts)) : 0, src: 'açık çoklu çizgi' });
      } else if (p.t === 'seg') {
        items.push({ layer: p.layer, kind: 'open', len: Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y), at: { x: (p.a.x + p.b.x) / 2, y: (p.a.y + p.b.y) / 2 }, pts: [p.a, p.b], src: 'çizgi' });
      } else if (p.t === 'arc') {
        if (isDoorArc(p) && (p.ins || roleOf(p.layer) === 'door')) continue;
        items.push({ layer: p.layer, kind: 'open', len: p.len, at: p.pts[Math.floor(p.pts.length / 2)], pts: p.pts, src: 'yay' });
      }
    }
    // kalemleri odalara ata (en küçük kapsayan oda)
    for (const it of items) {
      let best = null;
      for (const r of rooms) {
        const b = r.bbox;
        if (it.at.x < b.x0 || it.at.x > b.x1 || it.at.y < b.y0 || it.at.y > b.y1) continue;
        if (inPoly(it.at, r.pts) && (!best || r.area < best.area)) best = r;
      }
      it.room = best ? best.key : null;
    }
    // açıklıkları odalara ata
    function assignOpenings(list, maxD) {
      for (const o of list) {
        o.rooms = [];
        for (const r of rooms) {
          const b = r.bbox;
          if (o.mid.x < b.x0 - maxD || o.mid.x > b.x1 + maxD || o.mid.y < b.y0 - maxD || o.mid.y > b.y1 + maxD) continue;
          const d = distToBoundary(o.mid, r.pts);
          if (d <= maxD || inPoly(o.mid, r.pts) && d <= maxD * 2) o.rooms.push(r.key);
        }
      }
    }
    assignOpenings(doors, 0.45);
    assignOpenings(windows, 0.45);

    // toplam çizim sınırı (önizleme)
    const allPts = [];
    prims.forEach(p => { if (p.pts) { allPts.push(p.pts[0], p.pts[p.pts.length - 1]); } else if (p.a) allPts.push(p.a, p.b); else if (p.p) allPts.push(p.p); else if (p.loops) allPts.push(p.loops[0][0]); });

    return { mode, rooms, items, doors, windows, prims, inserts: fl.inserts, warnings, extent: allPts.length ? bbox(allPts) : { x0: 0, y0: 0, x1: 1, y1: 1 } };
  }

  // ---------------- metraj hesabı ----------------
  /**
   * settings: { H, doorH, winH, roles, rooms: {key:{name,h,off}}, itemMove: {} }
   * Dönüş: { rooms:[{key,name,h,rows:[{kalem,m2,mtul,m3,adet,doubt,why,group}]...}], outside:{rows}, totals:[...] }
   */
  function compute(model, settings, roles) {
    const H = settings.H;
    const doorH = settings.doorH || 2.1, winH = settings.winH || 1.5;
    const roleOf = l => roles[l] || 'auto';
    const res = { rooms: [], outside: { key: null, name: 'Oda dışında kalanlar', rows: [] }, totals: [] };
    const byKey = {};

    for (const r of model.rooms) {
      const ov = (settings.rooms && settings.rooms[r.key]) || {};
      const h = ov.h > 0 ? ov.h : H;
      const doors = model.doors.filter(d => d.rooms.includes(r.key));
      const wins = model.windows.filter(w => w.rooms.includes(r.key));
      const dW = doors.reduce((s, d) => s + d.w, 0);
      const doorA = doors.reduce((s, d) => s + d.w * Math.min(doorH, h), 0);
      const winA = wins.reduce((s, w) => s + w.w * Math.min(winH, h), 0);
      const extra = ov.extraDeduct > 0 ? ov.extraDeduct : 0;
      const wallG = r.perim * h;
      const rows = [];
      const doubts = [];
      rows.push({ kalem: 'Zemin (taban) alanı', m2: r.area, group: 'oda' });
      rows.push({ kalem: 'Tavan alanı', m2: r.area, group: 'oda' });
      rows.push({ kalem: 'Oda çevresi', mtul: r.perim, group: 'oda' });
      rows.push({ kalem: `Duvar alanı, brüt (çevre × ${fmt(h)} m)`, m2: wallG, group: 'oda' });
      if (doors.length || wins.length || extra) {
        const parts = [];
        if (doors.length) parts.push(`${doors.length} kapı`);
        if (wins.length) parts.push(`${wins.length} pencere`);
        if (extra) parts.push('elle girilen');
        rows.push({ kalem: `Kapı/pencere boşluğu düşümü (${parts.join(', ')})`, m2: -(doorA + winA + extra), group: 'oda' });
      }
      rows.push({ kalem: 'Duvar alanı, net', m2: Math.max(0, wallG - doorA - winA - extra), group: 'oda', strong: true });
      rows.push({ kalem: 'Süpürgelik (çevre − kapı genişlikleri)', mtul: Math.max(0, r.perim - dW), group: 'oda' });
      rows.push({ kalem: 'Hacim (bilgi)', m3: r.area * h, group: 'oda' });
      if (!r.autoName || /^Oda \d+$/.test(r.autoName)) doubts.push('Oda adı çizimde bulunamadı.');
      if (r.multiName) doubts.push(`İçinde birden çok oda adı var (${r.multiName.join(', ')}). Kapı boşluğu kapanmamış ya da iki oda tek sınırla çizilmiş olabilir.`);
      if (r.drawnArea && Math.abs(r.drawnArea - r.area) / r.area > 0.03) doubts.push(`Çizimde ${fmt(r.drawnArea)} m² yazıyor, hesaplanan ${fmt(r.area)} m² (fark %${fmt(Math.abs(r.drawnArea - r.area) / r.area * 100, 1)}).`);
      if (r.area > 400) doubts.push('Çok büyük bir alan; kat sınırı ya da bina dış hattı olabilir. Oda değilse "hesaba katma" kutusunu kaldırın.');
      const out = { key: r.key, name: ov.name || r.autoName, autoName: r.autoName, h, area: r.area, perim: r.perim, rows, doubts, off: !!ov.off, src: r.src, drawnArea: r.drawnArea, doors, wins };
      res.rooms.push(out);
      byKey[r.key] = out;
    }

    // katman kalemleri
    const agg = new Map(); // roomKey|layer|doubt → row
    function addRow(roomKey, layer, q, doubt, why) {
      const k = (roomKey || '-') + '|' + layer + '|' + (doubt ? why : '');
      let row = agg.get(k);
      if (!row) { row = { roomKey, layer, kalem: layer, m2: 0, mtul: 0, adet: 0, doubt: !!doubt, why: doubt ? why : '', group: 'katman', hasM2: false, hasMtul: false }; agg.set(k, row); }
      if (q.m2 !== undefined) { row.m2 += q.m2; row.hasM2 = true; }
      if (q.mtul !== undefined) { row.mtul += q.mtul; row.hasMtul = true; }
      row.adet++;
    }
    for (const it of model.items) {
      const role = roleOf(it.layer);
      const nl = norm(it.layer);
      const roomKey = (settings.itemMove && settings.itemMove[it.room + '|' + it.layer] !== undefined) ? settings.itemMove[it.room + '|' + it.layer] : it.room;
      const rh = roomKey && byKey[roomKey] ? byKey[roomKey].h : H;
      if (it.kind === 'closed') {
        const thinL = longSide(it.area, it.perim);
        const width = thinL > 0 ? it.area / thinL : 0;
        const thin = it.area > 0 && (width < 0.3 || thinL / Math.max(width, 1e-9) >= 10);
        if (role === 'm2') addRow(roomKey, it.layer, { m2: it.area });
        else if (role === 'mtul') addRow(roomKey, it.layer, { mtul: thin ? thinL : it.perim });
        else if (role === 'both') addRow(roomKey, it.layer, { m2: it.area, mtul: thin ? thinL : it.perim }, true, 'ikisi de istendi');
        else if (thin) addRow(roomKey, it.layer, { m2: it.area, mtul: thinL }, true, `ince uzun kapalı şekil (genişlik ≈ ${fmt(width)} m); mtül = uzun kenar`);
        else if (RX.linear.test(nl)) addRow(roomKey, it.layer, { m2: it.area, mtul: it.perim }, true, 'katman adı mtül kalemi gibi ama şekil kapalı; mtül = çevre');
        else addRow(roomKey, it.layer, { m2: it.area });
      } else {
        const nearlyClosed = it.closedArea > 0.05 && it.gap !== undefined && it.gap <= Math.max(0.05, it.len * 0.02);
        if (role === 'mtul') addRow(roomKey, it.layer, { mtul: it.len });
        else if (role === 'm2') addRow(roomKey, it.layer, nearlyClosed ? { m2: it.closedArea } : { m2: it.len * rh }, !nearlyClosed, nearlyClosed ? '' : `açık çizgi; m² = uzunluk × ${fmt(rh)} m`);
        else if (role === 'both') addRow(roomKey, it.layer, { mtul: it.len, m2: nearlyClosed ? it.closedArea : it.len * rh }, true, 'ikisi de istendi');
        else if (nearlyClosed) addRow(roomKey, it.layer, { mtul: it.len, m2: it.closedArea }, true, `neredeyse kapalı çizgi (açıklık ${fmt(it.gap * 100, 0)} cm); m² = kapatılmış alan`);
        else if (RX.vertical.test(nl)) addRow(roomKey, it.layer, { mtul: it.len, m2: it.len * rh }, true, `duvar yüzeyi kalemi gibi; m² = uzunluk × ${fmt(rh)} m`);
        else if (RX.areaLayer.test(nl)) addRow(roomKey, it.layer, { mtul: it.len, m2: it.len * rh }, true, `katman adı m² kalemi gibi ama çizgi açık; m² = uzunluk × ${fmt(rh)} m`);
        else addRow(roomKey, it.layer, { mtul: it.len });
      }
    }
    for (const row of agg.values()) {
      if (!row.hasM2) row.m2 = undefined;
      if (!row.hasMtul) row.mtul = undefined;
      const target = row.roomKey && byKey[row.roomKey] ? byKey[row.roomKey] : res.outside;
      target.rows.push(row);
    }
    const ORDER = ['Zemin', 'Tavan', 'Oda çevresi', 'Duvar alanı, brüt', 'Kapı/pencere', 'Ek düşüm', 'Duvar alanı, net', 'Süpürgelik', 'Hacim'];
    const ord = k => { const i = ORDER.findIndex(o => String(k).startsWith(o)); return i < 0 ? 99 : i; };
    const sortRows = rows => rows.sort((a, b) => (a.group === b.group ? 0 : a.group === 'oda' ? -1 : 1) || (a.group === 'oda' ? ord(a.kalem) - ord(b.kalem) : 0) || String(a.kalem).localeCompare(String(b.kalem), 'tr'));
    res.rooms.forEach(r => sortRows(r.rows));
    sortRows(res.outside.rows);

    // genel toplam
    const tot = new Map();
    const addT = (row, fromOutside) => {
      if (row.group === 'oda' && row.kalem.startsWith('Kapı/pencere')) return;
      let name = row.kalem;
      if (row.group === 'oda') name = name.replace(/ \(çevre × [\d.,]+ m\)/, '');
      const key = name + '|' + (row.doubt ? 'D' : '');
      let t = tot.get(key);
      if (!t) { t = { kalem: name, m2: undefined, mtul: undefined, m3: undefined, doubt: row.doubt, why: row.doubt ? 'şüpheli: her iki birimde' : '', group: row.group, rooms: 0, strong: row.strong }; tot.set(key, t); }
      if (row.m2 !== undefined) t.m2 = (t.m2 || 0) + row.m2;
      if (row.mtul !== undefined) t.mtul = (t.mtul || 0) + row.mtul;
      if (row.m3 !== undefined) t.m3 = (t.m3 || 0) + row.m3;
      t.rooms++;
      if (fromOutside) t.outside = true;
    };
    res.rooms.filter(r => !r.off).forEach(r => r.rows.forEach(row => addT(row)));
    res.outside.rows.forEach(row => addT(row, true));
    res.totals = sortRows(Array.from(tot.values()));
    res.roomCount = res.rooms.filter(r => !r.off).length;
    return res;
  }

  function fmt(v, d = 2) {
    if (v === undefined || v === null || !Number.isFinite(v)) return '';
    return v.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  /** Dosya baytlarından belge (DXF). */
  function loadDxfBytes(bytes) {
    const text = DXF.decodeBytes(bytes);
    if (!/SECTION/.test(text.slice(0, 5000)) && !/ENTITIES/.test(text)) {
      const e = new Error('Bu dosya DXF gibi görünmüyor.'); e.code = 'NOT_DXF'; throw e;
    }
    return DXF.parse(text);
  }

  function prepare(doc) {
    const fl = flatten(doc);
    const stats = layerStats(fl.prims);
    const layerNames = Array.from(new Set([...Object.keys(doc.layers), ...Object.keys(stats)])).filter(n => stats[n]);
    const roles = {};
    layerNames.forEach(n => { roles[n] = defaultRole(n, stats[n]); });
    const unit = guessUnit(doc, fl);
    return { doc, fl, stats, layerNames, roles, unitInfo: unit };
  }

  const api = { UNITS, ROLE_LABELS, norm, nameScore, areaTextValue, polyArea, polyLen, centroid, inPoly, longSide, flatten, prepare, buildModel, compute, facesFromSegments, loadDxfBytes, fmt, defaultRole, layerStats, guessUnit };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MetrajCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
