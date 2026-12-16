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
  const NORM_CACHE = new Map();
  function norm(s) {
    const k = String(s || '');
    let v = NORM_CACHE.get(k);
    if (v !== undefined) return v;
    v = k.toLocaleUpperCase('tr-TR')
      .replace(/İ/g, 'I').replace(/Ş/g, 'S').replace(/Ğ/g, 'G').replace(/Ü/g, 'U').replace(/Ö/g, 'O').replace(/Ç/g, 'C').replace(/Â/g, 'A').replace(/Î/g, 'I').replace(/Û/g, 'U');
    if (NORM_CACHE.size > 50000) NORM_CACHE.clear();
    NORM_CACHE.set(k, v);
    return v;
  }

  // Katman adı kalıpları (normalize edilmiş, büyük harf, Türkçe harfsiz)
  const RX = {
    room: /(^|[^A-Z])(ODA|ODALAR|MAHAL|MEKAN|ROOM|ROOMS|SPACE|SPACES|HACIM|BOLUM|ZONE|A-AREA|ALAN SINIR|ODA SINIR)([^A-Z]|$)|ODASINIR|MAHALSINIR/,
    wall: /DUVAR|WALL|KOLON|COLUMN|COLS|PERDE|BETONARME|BETON|BRIKET|TUGLA|GAZBETON|BIMS|YIGMA|PARAPET DUVAR|A-WALL|S-COL/,
    window: /PENCERE|WINDOW|PNC|GLAZ|DOGRAMA|VITRIN|CAMEKAN/,
    wet: /(^|[^A-Z])(WC|W\.C|DUS|BANYO|ABDEST|ABDESTHANE|LAVABO|TUVALET|HELA|ISLAK HACIM|SAUNA|HAMAM)/,
    door: /KAPI|DOOR|(^|[^A-Z])KP([^A-Z]|$)/,
    ignore: /DIM|OLCU|AKS|GRID|DEFPOINTS|MOBILYA|FURN|ESYA|BITKI|PLANT|TREE|AGAC|PEYZAJ|YAZI|TEXT|TXT|(^|[^A-Z])NOT([^A-Z]|$)|BASLIK|ANTET|CERCEVE|FRAME|VIEWPORT|VPORT|KESIT|HIDDEN|GIZLI|KOT|ISIM|ETIKET|LABEL|TAG|ANNO|SEMBOL|SYMBOL|OK$|ARROW|PAFTA|LOGO|KUZEY|NORTH|IMAJ|IMAGE|XREF|ARKA ?PLAN/,
    vertical: /SIVA|BOYA|FAYANS|KAPLAMA|ALCI|LAMBRI|DUVAR KAGIDI|DUVARKAGIDI|PANO|IZOLASYON DUVAR|MANTOLAMA|DIS CEPHE|CEPHE/,
    linear: /SUPURGELIK|DENIZLIK|KORKULUK|PARAPET|SOVE|KUPESTE|DERZ|OLUK|BORU|KABLO|(^|[^A-Z])HAT([^A-Z]|$)|KANAL|TRAVERS|CITA|PROFIL|KOSEBENT|BORDUR|SACAK|DAMLALIK|SUZGEC|LENTO|HATIL|KIRIS|SILME/,
    plaster: /SIVA|PLASTER/,
    roomArea: /(^|[^A-Z0-9])M2([^A-Z0-9]|$)|M²|(^|[^A-Z])(ALAN|AREA|NET ALAN)([^A-Z]|$)/,
    areaLayer: /SERAMIK|PARKE|SAP|LAMINE|MERMER|GRANIT|HALI|DOSEME|ZEMIN|TAVAN|ASMA|BETON ZEMIN|EPOKSI|TARAMA|HATCH|KAROLAJ|TAS|CATI|MEMBRAN|SERILIM/
  };

  const OPEN_RX = /^([A-Z]{1,5}\d{0,2}'?)\s*[\/ -]?\s*(\d{2,3})\s*[\/X*]\s*(\d{2,3})/;
  const CODE_RX = /^(?!T[Iİ]P\b)(?:[A-Z0-9]{1,3}|[A-Z0-9]{1,2}(?:\.[A-Z0-9]{1,2}){1,2}\.?)\s*[-.]\s*\d{1,3}[A-Z]?$/; // TİP-1 malzeme etiketidir, mahal no değil
  const ROOM_WORDS = /SALON|OTURMA|YATAK|MUTFAK|BANYO|(^|[^A-Z])WC([^A-Z]|$)|TUVALET|ANTRE|GIRIS|HOL|KORIDOR|BALKON|(^|[^A-Z])ODA|COCUK|EBEVEYN|DEPO|KILER|GIYINME|CAMASIR|TERAS|MERDIVEN|OFIS|BURO|YEMEK|VESTIYER|LOBI|SIGINAK|DUS|LAVABO|HAMAM|SAUNA|KAZAN|OTOPARK|GARAJ|BEKLEME|TOPLANTI|MUDUR|SEKRETER|ARSIV|SINIF|LABORATUVAR|REVIR|KANTIN|ATOLYE|SERVIS|ASANSOR|SAHANLIK|KOMBI|HAVALANDIRMA|MESCIT|KUTUPHANE|CALISMA|MISAFIR|AILE|KIS BAHCESI|BAHCE|GALERI|ASMA KAT|PATIO|LIVING|BEDROOM|KITCHEN|BATH|TOILET|CORRIDOR|STORAGE|OFFICE|HALL|LOBBY|ENTRANCE|DINING|LAUNDRY|CLOSET/;

  function areaTextValue(t) {
    const s = String(t).replace(/\s+/g, ' ');
    let m = s.match(/(\d+(?:[.,]\d+)?)\s*(?:m2|m²|m\^2|m\s*2|M2|M²)/i);
    if (!m) m = s.match(/(?:A|ALAN|NET|BRUT|BRÜT)\s*[:=]\s*(\d+(?:[.,]\d+)?)/i);
    if (!m) return null;
    const v = parseFloat(m[1].replace(',', '.'));
    return Number.isFinite(v) ? v : null;
  }

  /** Çok satırlı oda etiketi ("Z.K.-01 / ANTRE / 8.42 m²"): numara, ad ve alan satırlarını ayırır. */
  function labelParts(t) {
    const lines = String(t || '').split('\n').map(x => x.trim()).filter(Boolean);
    const out = { code: '', name: '', area: null };
    for (const ln of lines) {
      if (!out.code && CODE_RX.test(norm(ln))) { out.code = ln; continue; }
      const v = areaTextValue(ln);
      if (v !== null && out.area === null && (ln.match(/[A-Za-zÇĞİÖŞÜçğıöşü]/g) || []).length <= 3) { out.area = v; continue; }
      if (!out.name && nameScore(ln) > 0.15) out.name = ln;
    }
    return out;
  }

  /** Metin oda adı olabilir mi? 0: hayır, büyük sayı: daha olası. */
  function nameScore(t) {
    const s = String(t || '').trim();
    if (!s) return 0;
    if (s.includes('\n')) { const lp = labelParts(s); if (lp.name && lp.name !== s && (lp.code || lp.area !== null)) { const v = nameScore(lp.name); return v >= 1 ? v + (lp.code ? 0.5 : 0) + (lp.area !== null ? 0.5 : 0) : v; } }
    const letters = (s.match(/[A-Za-zÇĞİÖŞÜçğıöşüÂâÎîÛû]/g) || []).length;
    if (letters < 2) return 0;
    const n = norm(s);
    if (/^(H|K|A|KOT|H\s*=|±|\+|-)\s*[=:]?\s*[\d.,±+-]+/.test(n) && letters <= 3) return 0;
    if (/^[\d.,\s×xX*/+-]+(M|CM|MM|M2|M²)?$/.test(n)) return 0;
    if (areaTextValue(s) !== null && letters <= 6) return 0;
    if (/^(D|P|K|PK|PN|KP|W|DR)\s*-?\s*\d+$/.test(n)) return 0.2; // kapı/pencere etiketi (P1, K2)
    if (OPEN_RX.test(n)) return 0.2; // LK1 100/220, ALP1/180/240
    if (/^(TIP|TİP)\s*-?\s*\d+$/.test(n) || /^(DOS|DUV|TAV|DÖŞ)\s*:?$/.test(n)) return 0; // malzeme tip etiketi
    if (/^(DOS|DÖŞ|DUV|TAV|SUP|SÜP)[A-ZÇĞİÖŞÜ]*\.?\s*:/.test(n)) return 0; // "Duv : Tip 1" kaplama satırı
    if (/\d{2,3}\s*[X*]\s*\d{2,3}/.test(n) && !ROOM_WORDS.test(n)) return 0.3; // ölçülü eşya etiketi
    if (/\d{2,3}\s*[X*×]\s*\d{2,3}/.test(n) && (/\bCM\b|TEKNE|LAVABO|KLOZET|PISUAR|PİSUAR|EVYE|DOLAP|MASA|BATARYA|KABİN|KABIN/.test(n))) return 0.3; // "DUŞ TEKNESİ 70X70 cm": eşya
    if (/^\(/.test(s) || /ESASTIR|ESASTİR/.test(n)) return 0.3; // "(Asansör Avan Projesi Esastır)": not
    // pafta/bölüm notları ve malzeme yazıları oda adı değildir ("1 NOLU BAĞIMSIZ BÖLÜM", "DETAY 2", "PVC DOĞRAMA", "%20 HESABI")
    if (/NOLU|BAGIMSIZ|NITELIGI|DETAY|PLANI|HESABI|KESIT|GORUNUS|OLCEK|PAFTA|EMSAL|TAKS|KAKS|^%|\bKAT PLANI\b/.test(n)) return 0.3;
    if (!ROOM_WORDS.test(n) && /DOGRAMA|PVC|TOPRAK|DOLGU|YALITIM|IZOLASYON|MEMBRAN|GEOTEKSTIL|DRENAJ|GROBETON|BLOKAJ|SIVA|BOYA|ALUMINYUM|PROFIL|DENIZLIK|PARAPET|KORKULUK|SUBASMAN/.test(n)) return 0.3;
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
  function fmtK(v) { return (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v).toFixed(2).replace('.', ','); }
  function titleCase(t) { return t.toLocaleLowerCase('tr').replace(/(^|\s)(\S)/g, (a, b, c) => b + c.toLocaleUpperCase('tr')); }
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
      // her tarama çizgisinde en geniş aralığın ortası aday (büyük şekillerde hız için)
      let wi = -1, ww = -1;
      for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > ww) { ww = xs[i + 1] - xs[i]; wi = i; }
      if (wi < 0) continue;
      const p = { x: (xs[wi] + xs[wi + 1]) / 2, y };
      const d = pts.length <= 200 ? Math.min(ww / 2, distToBoundary(p, pts)) : ww / 2;
      if (d > bestD) { bestD = d; best = p; }
    }
    return best || c;
  }
  /** Kutuları aradaki boşluk ≤ gap olacak şekilde kümele. Dönüş: [{x0,y0,x1,y1,members}] */
  function clusterBoxes(boxes, gap) {
    const n = boxes.length, par = boxes.map((_, i) => i);
    const find = i => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
    const order = boxes.map((b, i) => i).sort((a, b) => boxes[a].x0 - boxes[b].x0);
    for (let u = 0; u < n; u++) {
      const A = boxes[order[u]];
      for (let v = u + 1; v < n; v++) {
        const B = boxes[order[v]];
        if (B.x0 > A.x1 + gap) break;
        if (B.y0 <= A.y1 + gap && A.y0 <= B.y1 + gap) par[find(order[u])] = find(order[v]);
      }
    }
    // zincirleme birleşmeler için: kümeleri kutu olarak tekrar birleştir
    let groups = new Map();
    boxes.forEach((b, i) => { const r = find(i); let g = groups.get(r); if (!g) groups.set(r, g = { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, members: [] }); g.members.push(i); g.x0 = Math.min(g.x0, b.x0); g.y0 = Math.min(g.y0, b.y0); g.x1 = Math.max(g.x1, b.x1); g.y1 = Math.max(g.y1, b.y1); });
    let out = Array.from(groups.values()), merged = true;
    while (merged) {
      merged = false;
      for (let i = 0; i < out.length && !merged; i++) for (let j = i + 1; j < out.length; j++) {
        const A = out[i], B = out[j];
        if (B.x0 <= A.x1 + gap && A.x0 <= B.x1 + gap && B.y0 <= A.y1 + gap && A.y0 <= B.y1 + gap) {
          A.x0 = Math.min(A.x0, B.x0); A.y0 = Math.min(A.y0, B.y0); A.x1 = Math.max(A.x1, B.x1); A.y1 = Math.max(A.y1, B.y1); A.members.push(...B.members); out.splice(j, 1); merged = true; break;
        }
      }
    }
    return out;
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
            // blok içindeki yaylar (tefriş, doğrama profili, döşeme deseni, bitki) metrajı etkilemez: daha seyrek nokta, daha az bellek
            let vv = e.verts;
            if (insRef && e.src === 'ELLIPSE' && vv.length > 24) vv = vv.filter((_, i) => i % 3 === 0);
            const pts0 = DXF.bulgeToPoints(vv, e.closed, insRef ? 10 : 3);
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
            let pts = DXF.arcPoints(e.c.x, e.c.y, e.r, a0, a1, true, insRef ? (full ? 12 : 10) : (full ? 4 : 3)).map(p => ap(mm, p));
            if (full) pts.pop();
            let sweep = a1 - a0; while (sweep <= 0) sweep += Math.PI * 2;
            const s = scaleOf(mm);
            out.push({ t: full ? 'circle' : 'arc', layer, pts, c: ap(mm, e.c), r: e.r * s, sweep, len: e.r * s * sweep, ins: insRef });
            break;
          }
          case 'TEXT':
            if (e.text) { const ia = Math.atan2(m[1], m[0]) * 180 / Math.PI; out.push({ t: 'text', layer, p: ap(m, e.p), h: e.h * scaleOf(m), text: e.text, rot: ((e.rot || 0) + ia + 360) % 360, dr: ((e.drot !== undefined ? e.drot : (e.rot || 0)) + ia + 360) % 360, al: e.al, wf: e.wf, mt: e.mt ? { p: ap(m, e.mt.p), ap: e.mt.ap, w: e.mt.w * scaleOf(m), ls: e.mt.ls } : undefined, ins: insRef }); }
            break;
          case 'DIM':
            if (!insRef) out.push({ t: 'dim', layer, a: ap(m, e.p13), b: ap(m, e.p14), p: ap(m, e.p11), dline: ap(m, e.p10), measure: e.measure, text: e.text, dtype: e.dtype, rot: e.rot });
            break;
          case 'HATCH': {
            const loops = e.loops.map(L => DXF.bulgeToPoints(L.verts, true, insRef ? 10 : 3).map(p => ap(mm, p))).filter(l => l.length >= 3);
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

  /** Ölçek (çizim birimi → m). Bellek için kopya yerine yerinde: fl.k o anki ölçektir,
   *  yeni birimle yeniden kurulursa yalnız oran uygulanır. Nokta nesneleri değiştirilmez, yenisi konur. */
  function scalePrims(fl, k) {
    const f = k / (fl.k || 1);
    if (Math.abs(f - 1) > 1e-12) {
      const sp = p => ({ x: p.x * f, y: p.y * f });
      for (const p of fl.prims) {
        if (p.a) p.a = sp(p.a);
        if (p.b) p.b = sp(p.b);
        if (p.p) p.p = sp(p.p);
        if (p.c) p.c = sp(p.c);
        if (p.pts) p.pts = p.pts.map(sp);
        if (p.loops) p.loops = p.loops.map(l => l.map(sp));
        if (p.r !== undefined) p.r = p.r * f;
        if (p.len !== undefined) p.len = p.len * f;
        if (p.h !== undefined) p.h = p.h * f;
        if (p.dline) p.dline = sp(p.dline);
        if (p.measure !== undefined && p.measure !== null) p.measure = p.measure * f;
      }
      for (const r of fl.inserts) r.p = sp(r.p);
      fl.k = k;
    }
    return { prims: fl.prims, inserts: fl.inserts };
  }

  // ---------------- katman rolleri ----------------
  const ROLE_LABELS = {
    room: 'Oda sınırı (kapalı çizgi)',
    wall: 'Duvar / kolon çizgisi',
    window: 'Pencere',
    door: 'Kapı',
    column: 'Kolon / perde (oda sınırı, duvar metrajına girmez)',
    stair: 'Merdiven çizgisi (oda ayırmada yardımcı)',
    auto: 'Metraj kalemi (otomatik)',
    m2: 'Metraj kalemi: m²',
    mtul: 'Metraj kalemi: mtül',
    both: 'Metraj kalemi: ikisi de',
    ignore: 'Yok say'
  };

  function defaultRole(name, stats) {
    const n = norm(name);
    const furn = /TEFRIS|MOBILYA|ESYA|FURN/.test(n); // ör. "ISLAK HACİM TEFRİŞ" oda sınırı değildir
    if (!furn && RX.room.test(n) && (stats.closedBig > 0 || (stats.closedBig === undefined && stats.closed > 0))) return 'room';
    if (!furn && RX.roomArea.test(n) && stats.closedBig >= 2 && stats.closedBig >= stats.total * 0.3) return 'room';
    if (!furn && RX.room.test(n) && stats.closed > 0 && stats.closedBig === 0) return 'ignore'; // oda etiketi bloğu
    if (stats.total === stats.text) return 'ignore';
    if (RX.door.test(n)) return 'door';
    if (RX.window.test(n)) return 'window';
    if (RX.wall.test(n)) return 'wall';
    if (/MERDIVEN|STAIR|BASAMAK/.test(n) && !/KORKULUK|RAILING|PARAPET/.test(n)) return 'stair';
    if (RX.ignore.test(n)) return 'ignore';
    if (stats.total === stats.text) return 'ignore';
    return 'auto';
  }

  function layerStats(prims, k) {
    const st = {};
    const k2 = (k || 0.01) * (k || 0.01);
    for (const p of prims) {
      const s = st[p.layer] || (st[p.layer] = { total: 0, text: 0, closed: 0, open: 0, hatch: 0, arcs: 0, closedBig: 0 });
      s.total++;
      if (p.t === 'text') s.text++;
      else if (p.t === 'hatch') { s.hatch++; s.closed++; }
      else if ((p.t === 'poly' && p.closed) || p.t === 'circle') { s.closed++; if (p.t === 'poly' && Math.abs(polyArea(p.pts)) * k2 >= 1) s.closedBig++; }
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
    // dosyadaki birim, çizimin toplam boyutuyla uyuşuyorsa yalnız şekil boyuna bakıp değiştirme
    // (duvar parçaları ve kolonlar küçük kapalı şekil olduğundan şekil medyanı yanıltabilir)
    if (fromFile && guess !== fromFile && why === 'kapalı şekillerin boyuna göre' && all.length) {
      const b = bbox(all), d = Math.hypot(b.x1 - b.x0, b.y1 - b.y0);
      const dGuess = d < 400 ? 'm' : d < 20000 ? 'cm' : 'mm';
      if (dGuess === fromFile) guess = fromFile;
    }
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
  // Duvar ucundaki kapak çizgileri (duvar kalınlığı kadar kısa, gövde bir yanda) karşılıklıysa
  // aradaki pencere/kapı boşluğunu iki çizgiyle kapatır (oda yüzeyi boşluktan dışarı taşmasın).
  // Yüzeyi bir doğruyla iki yarıya böler (yarım düzlem kırpma); alanlar ve kaba sınırlar için yeterli.
  function clipHalf(pts, P, nx, ny) {
    const out = [], n = pts.length, sd = q => (q.x - P.x) * nx + (q.y - P.y) * ny;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n], da = sd(a), db = sd(b);
      if (da >= 0) out.push(a);
      if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }); }
    }
    return out;
  }
  function splitFaceByLabels(f, ls, labelArea, prims, roleOf, inside) {
    const bb = f.bb || bbox(f.pts);
    const la = new Map(ls.map(t => [t, labelArea(t)]));
    if (ls.some(t => !la.get(t))) return null;
    const aux = [];
    const inb = q => q.x >= bb.x0 - 0.05 && q.x <= bb.x1 + 0.05 && q.y >= bb.y0 - 0.05 && q.y <= bb.y1 + 0.05;
    for (const p of prims) {
      if (p.t === 'text' || p.t === 'dim' || p.t === 'hatch' || p.t === 'circle') continue;
      const r = roleOf(p.layer); if (r === 'wall' || r === 'column' || r === 'room' || r === 'ignore_all') continue;
      const nl = norm(p.layer); if (/OLCU|AKS|DIM|GRID|YAZI|TEXT|TEFRIS|MOBILYA|ESYA|FURN|TARAMA|HATCH|KOT/.test(nl)) continue;
      const ss = p.t === 'seg' ? [[p.a, p.b]] : p.pts ? p.pts.slice(1).map((q, i) => [p.pts[i], q]) : [];
      for (const [a, b] of ss) { const L = Math.hypot(b.x - a.x, b.y - a.y); if (L >= 0.5 && inb(a) && inb(b)) aux.push([a, b, L]); }
      if (aux.length > 4000) break;
    }
    const sideErr = (pts, members) => {
      if (!members.length || pts.length < 3) return Infinity;
      const A = Math.abs(polyArea(pts)), want = members.reduce((s, t) => s + la.get(t), 0);
      return Math.abs(A - want) / want;
    };
    let best = null;
    const seen = new Set();
    for (const [a, b, L] of aux) {
      const nx = -(b.y - a.y) / L, ny = (b.x - a.x) / L, c = nx * a.x + ny * a.y;
      const key = Math.round(Math.atan2(ny, nx) * 200) + ':' + Math.round(c * 50); if (seen.has(key)) continue; seen.add(key);
      const A = clipHalf(f.pts, a, nx, ny), B = clipHalf(f.pts, a, -nx, -ny);
      const mA = ls.filter(t => (t.p.x - a.x) * nx + (t.p.y - a.y) * ny >= 0), mB = ls.filter(t => !mA.includes(t));
      if (!mA.length || !mB.length) continue;
      const e = Math.max(sideErr(A, mA), sideErr(B, mB));
      if (!best || e < best.e) best = { e, A, B, mA, mB };
    }
    if (!best || best.e > 0.10) return null;
    const mk = pts => { const ar = Math.abs(polyArea(pts)); return { pts: polyArea(pts) < 0 ? pts.slice().reverse() : pts, area: ar }; };
    const out = [];
    for (const [pts, m] of [[best.A, best.mA], [best.B, best.mB]]) {
      const g = mk(pts);
      if (m.length >= 2) { const sub = splitFaceByLabels(g, m, labelArea, prims, roleOf, inside); if (sub) { out.push(...sub); continue; } }
      out.push({ f: g, ls: m });
    }
    return out;
  }

  // Kapı kirişlerini (menteşe→kanat ucu) iki yönde en yakın duvar çizgisine kadar uzatır (en çok 30 cm);
  // kapı yayı duvar yüzünden biraz içeride çizildiğinde oda yüzeyi kapı boşluğundan sızmasın.
  function doorClosures(doors, wsegs) {
    const out = [], C = 1, grid = new Map();
    wsegs.forEach((s, i) => { const x0 = Math.floor(Math.min(s.a.x, s.b.x) / C), x1 = Math.floor(Math.max(s.a.x, s.b.x) / C), y0 = Math.floor(Math.min(s.a.y, s.b.y) / C), y1 = Math.floor(Math.max(s.a.y, s.b.y) / C);
      if ((x1 - x0 + 1) * (y1 - y0 + 1) > 400) return;
      for (let a = x0; a <= x1; a++) for (let b = y0; b <= y1; b++) { const k = a + ',' + b; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(i); } });
    const EXT = +(typeof process !== "undefined" && process.env.DEXT || 0.30);
    const extend = (p, q) => {
      const dx = q.x - p.x, dy = q.y - p.y, L = Math.hypot(dx, dy); if (L < 0.2) return [p, q];
      const ux = dx / L, uy = dy / L, A = { x: p.x - ux * EXT, y: p.y - uy * EXT }, B = { x: q.x + ux * EXT, y: q.y + uy * EXT };
      let t0 = null, t1 = null; const seen = new Set();
      const x0 = Math.floor(Math.min(A.x, B.x) / C), x1 = Math.floor(Math.max(A.x, B.x) / C), y0 = Math.floor(Math.min(A.y, B.y) / C), y1 = Math.floor(Math.max(A.y, B.y) / C);
      for (let a = x0; a <= x1; a++) for (let b = y0; b <= y1; b++) for (const id of grid.get(a + ',' + b) || []) {
        if (seen.has(id)) continue; seen.add(id); const s = wsegs[id];
        const sx = s.b.x - s.a.x, sy = s.b.y - s.a.y, den = ux * sy - uy * sx; if (Math.abs(den) < 1e-9) continue;
        const t = ((s.a.x - p.x) * sy - (s.a.y - p.y) * sx) / den, u = ((s.a.x - p.x) * uy - (s.a.y - p.y) * ux) / den;
        if (u < -0.001 || u > 1.001) continue;
        if (t <= 0.02 && t >= -EXT && (t0 === null || t > t0)) t0 = t;
        if (t >= L - 0.02 && t <= L + EXT && (t1 === null || t < t1)) t1 = t;
      }
      return [t0 === null ? p : { x: p.x + ux * t0, y: p.y + uy * t0 }, t1 === null ? q : { x: p.x + ux * t1, y: p.y + uy * t1 }];
    };
    for (const d of doors) if (d.c) { out.push(extend(d.c, d.s)); out.push(extend(d.c, d.e)); }
    return out;
  }

  function bridgeOpenings(segs, evid) {
    const out = [], G = 0.02, ck = (x, y) => Math.floor(x / G) + ',' + Math.floor(y / G);
    const L = s => Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
    const ends = new Map();
    segs.forEach((s, i) => { for (const q of [s.a, s.b]) { const k = ck(q.x, q.y); let l = ends.get(k); if (!l) ends.set(k, l = []); l.push(i); } });
    const touching = (q, skip) => {
      const r = [], cx = Math.floor(q.x / G), cy = Math.floor(q.y / G);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const l = ends.get((cx + i) + ',' + (cy + j)); if (!l) continue;
        for (const id of l) { if (id === skip) continue; const s = segs[id];
          const o = Math.hypot(s.a.x - q.x, s.a.y - q.y) <= 0.01 ? s.b : (Math.hypot(s.b.x - q.x, s.b.y - q.y) <= 0.01 ? s.a : null);
          if (o) r.push(o); }
      }
      return r;
    };
    const caps = [];
    segs.forEach((s, i) => {
      const l = L(s); if (l < 0.07 || l > 0.45) return;
      const ux = (s.b.x - s.a.x) / l, uy = (s.b.y - s.a.y) / l, side = [];
      for (const q of [s.a, s.b]) for (const o of touching(q, i)) {
        const dx = o.x - q.x, dy = o.y - q.y, d = Math.hypot(dx, dy); if (d < 0.05) continue;
        if (Math.abs(dx * ux + dy * uy) / d < 0.1) side.push(Math.sign(-dx * uy + dy * ux));
      }
      if (side.length < 2 || !side.every(v => v === side[0])) return;
      caps.push({ i, s, l, ux, uy, nx: -uy * side[0], ny: ux * side[0], m: { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 } });
    });
    if (!caps.length) return out;
    // uzun duvar çizgileri (kesişme denetimi için)
    const C2 = 1, lg = new Map();
    segs.forEach((s, i) => { if (L(s) < 0.45) return; const x0 = Math.floor(Math.min(s.a.x, s.b.x) / C2), x1 = Math.floor(Math.max(s.a.x, s.b.x) / C2), y0 = Math.floor(Math.min(s.a.y, s.b.y) / C2), y1 = Math.floor(Math.max(s.a.y, s.b.y) / C2);
      if ((x1 - x0 + 1) * (y1 - y0 + 1) > 400) return;
      for (let a = x0; a <= x1; a++) for (let b = y0; b <= y1; b++) { const k = a + ',' + b; let l = lg.get(k); if (!l) lg.set(k, l = []); l.push(i); } });
    const crosses = (p, q, skip) => {
      const x0 = Math.floor(Math.min(p.x, q.x) / C2), x1 = Math.floor(Math.max(p.x, q.x) / C2), y0 = Math.floor(Math.min(p.y, q.y) / C2), y1 = Math.floor(Math.max(p.y, q.y) / C2);
      const seen = new Set();
      for (let a = x0; a <= x1; a++) for (let b = y0; b <= y1; b++) for (const id of lg.get(a + ',' + b) || []) {
        if (seen.has(id) || skip.has(id)) continue; seen.add(id); const s = segs[id];
        const rx = q.x - p.x, ry = q.y - p.y, sx = s.b.x - s.a.x, sy = s.b.y - s.a.y, den = rx * sy - ry * sx;
        if (Math.abs(den) < 1e-12) continue;
        const t = ((s.a.x - p.x) * sy - (s.a.y - p.y) * sx) / den, u = ((s.a.x - p.x) * ry - (s.a.y - p.y) * rx) / den;
        if (t > 0.02 && t < 0.98 && u > 0.001 && u < 0.999) return true;
      }
      return false;
    };
    const CG = 3.5, cg = new Map();
    caps.forEach((c, k) => { const kk = Math.floor(c.m.x / CG) + ',' + Math.floor(c.m.y / CG); let l = cg.get(kk); if (!l) cg.set(kk, l = []); l.push(k); });
    const done = new Set();
    caps.forEach((c, k) => {
      let best = null, bd = 1e9;
      const cx = Math.floor(c.m.x / CG), cy = Math.floor(c.m.y / CG);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of cg.get((cx + a) + ',' + (cy + b)) || []) {
        if (j === k) continue; const o = caps[j];
        if (Math.abs(c.ux * o.uy - c.uy * o.ux) > 0.03 || Math.abs(c.l - o.l) > 0.03) continue;
        if (c.nx * o.nx + c.ny * o.ny > -0.99) continue; // gövdeler karşı karşıya değil, sırt sırta
        const dx = o.m.x - c.m.x, dy = o.m.y - c.m.y, d = Math.hypot(dx, dy);
        if (d < 0.4 || d > 3.5 || d >= bd) continue;
        if ((dx * -c.nx + dy * -c.ny) / d < 0.995) continue; // boşluk gövdenin tersi yönünde
        best = j; bd = d;
      }
      if (best === null) return;
      const key = Math.min(k, best) + ':' + Math.max(k, best); if (done.has(key)) return; done.add(key);
      const o = caps[best];
      const skip = new Set([c.i, o.i]);
      if (crosses(c.m, o.m, skip)) return;
      // boşlukta pencere/kapı çizgisi olmalı (kapısız geçiş, açık mutfak gibi açıklıklar kapatılmaz)
      if (evid) {
        const ox = o.m.x - c.m.x, oy = o.m.y - c.m.y, D = Math.hypot(ox, oy), ex = ox / D, ey = oy / D;
        let tot = 0;
        const gx0 = Math.floor(Math.min(c.m.x, o.m.x) / 1) - 1, gx1 = Math.floor(Math.max(c.m.x, o.m.x) / 1) + 1, gy0 = Math.floor(Math.min(c.m.y, o.m.y) / 1) - 1, gy1 = Math.floor(Math.max(c.m.y, o.m.y) / 1) + 1;
        for (let a = gx0; a <= gx1 && tot < D * 0.5; a++) for (let b = gy0; b <= gy1; b++) for (const e of evid.grid.get(a + ',' + b) || []) {
          const mx = (e.a.x + e.b.x) / 2 - c.m.x, my = (e.a.y + e.b.y) / 2 - c.m.y;
          const along = mx * ex + my * ey, across = Math.abs(mx * ey - my * ex);
          if (along < 0.02 || along > D - 0.02 || across > c.l / 2 + 0.03) continue;
          const L2 = Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y); if (L2 < 0.05) continue;
          if (Math.abs(((e.b.x - e.a.x) * ex + (e.b.y - e.a.y) * ey) / L2) > 0.95) tot += Math.min(L2, D);
        }
        if (tot < D * 0.5) return;
      }
      const da = Math.hypot(o.s.a.x - c.s.a.x, o.s.a.y - c.s.a.y), db = Math.hypot(o.s.b.x - c.s.a.x, o.s.b.y - c.s.a.y);
      if (da <= db) { out.push({ a: c.s.a, b: o.s.a }, { a: c.s.b, b: o.s.b }); } else { out.push({ a: c.s.a, b: o.s.b }, { a: c.s.b, b: o.s.a }); }
    });
    return out;
  }

  function facesFromSegments(segs, opts) {
    const tol = opts.tol || 0.005;
    const gap = opts.gap || 0.04;
    // 1) uzay ızgarası
    const cell = Math.max(0.5, opts.cell || 1);
    const grid = new Map();
    const key = (i, j) => i + ',' + j;
    const sb = segs.map(s => ({ x0: Math.min(s.a.x, s.b.x) - tol, y0: Math.min(s.a.y, s.b.y) - tol, x1: Math.max(s.a.x, s.b.x) + tol, y1: Math.max(s.a.y, s.b.y) + tol }));
    sb.forEach((b, idx) => {
      const x0 = Math.floor(b.x0 / cell), x1 = Math.floor(b.x1 / cell), y0 = Math.floor(b.y0 / cell), y1 = Math.floor(b.y1 / cell);
      for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) {
        const k = key(i, j); let arr = grid.get(k); if (!arr) grid.set(k, arr = []); arr.push(idx);
      }
    });
    const splits = segs.map(() => [0, 1]);
    for (const [gk, arr] of grid) {
      const [ci, cj] = gk.split(',').map(Number);
      for (let u = 0; u < arr.length; u++) for (let v = u + 1; v < arr.length; v++) {
        const i = arr[u], j = arr[v], A = sb[i], B = sb[j];
        const ox0 = Math.max(A.x0, B.x0), oy0 = Math.max(A.y0, B.y0);
        if (ox0 > Math.min(A.x1, B.x1) || oy0 > Math.min(A.y1, B.y1)) continue;
        // her çift yalnızca örtüşme kutusunun sol alt hücresinde işlenir
        if (Math.floor(ox0 / cell) !== ci || Math.floor(oy0 / cell) !== cj) continue;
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
    const alive = Array.from({ length: verts.length }, (_, i) => adj[i] ? adj[i].slice() : []);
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

  // Oda içindeki kaplama yazıları: "Döş : Tip 1", "DUV: 2 kat ipek mat boya", "Tav : Tip 3" (mahal bilgisi)
  const FIN_RX = /^(DOSEME|DOS|ZEMIN|ZEM|DUVAR|DUV|TAVAN|TAV|SUPURGELIK|SUP)\s*[:.]\s*(.*)$/;
  const FIN_KEY = { DOSEME: 'doseme', DOS: 'doseme', ZEMIN: 'doseme', ZEM: 'doseme', DUVAR: 'duvar', DUV: 'duvar', TAVAN: 'tavan', TAV: 'tavan', SUPURGELIK: 'supurgelik', SUP: 'supurgelik' };
  function readFinish(r, texts) {
    const fin = {};
    for (const t of r.texts) {
      const lines = String(t.text || '').split('\n');
      lines.forEach((ln, li) => {
        const m = norm(ln).trim().match(FIN_RX);
        if (!m) return;
        const key = FIN_KEY[m[1]];
        if (fin[key]) return;
        let val = ln.slice(ln.search(/[:.]/) + 1).trim();
        if (!val && lines.length === 1) {
          // değer yanındaki ayrı yazıda: aynı satırda, sağda en yakın yazı
          const h = Math.max(t.h || 0.1, 0.05);
          let best = null, bd = 1e9;
          for (const u of texts) {
            if (u === t || !u.text) continue;
            const dy = Math.abs(u.p.y - t.p.y), dx = u.p.x - t.p.x;
            if (dy > h * 0.8 || dx <= 0 || dx > 4) continue;
            if (FIN_RX.test(norm(u.text).trim())) continue;
            if (dx < bd) { bd = dx; best = u; }
          }
          if (best) val = String(best.text).split('\n')[0].trim();
        }
        if (val) fin[key] = val.replace(/\s+/g, ' ');
      });
    }
    return Object.keys(fin).length ? fin : null;
  }

  /**
   * Model: şekiller, odalar, açıklıklar.
   * opts: { unit, roles:{layer:role}, mode:'auto'|'poly'|'face' }
   */
  function buildModel(doc, fl0, opts) {
    const T0 = Date.now(), dbg = m => { if (opts && typeof opts.onStage === 'function') opts.onStage(m); if (typeof process !== 'undefined' && process.env && process.env.MDEBUG) console.log('[dbg]', m, Date.now() - T0, 'ms'); };
    const k = UNITS[opts.unit] || 0.01;
    const fl = scalePrims(fl0, k);
    const prims = fl.prims;
    const roles = opts.roles;
    const roleOf = l => roles[l] || 'auto';
    const warnings = [];

    // --- metinler (oda adları) ---
    const texts = prims.filter(p => p.t === 'text' && roleOf(p.layer) !== 'ignore_all');

    dbg('// --- açıklıklar ---');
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

    dbg('// --- oda adayları ---');
    // --- oda adayları ---
    const rooms = [];
    const polyCands = [];
    for (const p of prims) {
      if (roleOf(p.layer) !== 'room') continue;
      if (p.t === 'poly' && p.closed && p.pts.length >= 3) polyCands.push({ pts: p.pts, layer: p.layer, src: 'kapalı çoklu çizgi', perimExact: p.len });
      else if (p.t === 'poly' && !p.closed && p.pts.length >= 3) {
        const a = p.pts[0], z = p.pts[p.pts.length - 1], gapD = Math.hypot(a.x - z.x, a.y - z.y);
        if (gapD < 0.02) polyCands.push({ pts: p.pts.slice(0, -1), layer: p.layer, src: 'kapanan çoklu çizgi', perimExact: p.len });
        else if (gapD < Math.min(1.2, p.len * 0.08)) polyCands.push({ pts: p.pts, layer: p.layer, src: `açık çoklu çizgi (uçlar arası ${fmt(gapD * 100, 0)} cm kapatıldı)`, openGap: gapD });
      } else if (p.t === 'hatch') {
        p.loops.forEach((l, i) => polyCands.push({ pts: l, layer: p.layer, src: 'tarama sınırı', hatchHole: i > 0 }));
      }
    }
    let mode = opts.mode || 'auto';
    const nameTexts = texts.filter(t => nameScore(t.text) >= 1 && !/DEFPOINTS/.test(norm(t.layer)));
    const isStrongLabel = t => nameScore(t.text) >= 4 || /MAH|ISIM|NAME|ETIKET|ROOM|(^|[^A-Z])ODA/.test(norm(t.layer));

    if (mode === 'poly' || mode === 'auto') {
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
        rooms.push({ pts, area: u.area, perim: u.c.perimExact || polyLen(pts, true), src: u.c.src, layer: u.c.layer, openGap: u.c.openGap });
      });
    }
    dbg("if (mode === 'auto' || mode ==");
    if (mode === 'auto' || mode === 'face') {
      // oda sınırı çizgisi olmayan oda adları için duvar çizgilerinden yüzey bul
      let labels = nameTexts.filter(t => !rooms.some(r => inPoly(t.p, r.pts)));
      const namedPoly = mode === 'auto' && rooms.length >= 3 ? rooms.filter(r => { const b = bbox(r.pts); return nameTexts.some(t => t.p.x >= b.x0 && t.p.x <= b.x1 && t.p.y >= b.y0 && t.p.y <= b.y1 && inPoly(t.p, r.pts)); }).length : 0;
      const strongOut = labels.filter(isStrongLabel);
      if (mode === 'auto' && rooms.length >= 3 && namedPoly < rooms.length * 0.3 && strongOut.length >= Math.max(3, namedPoly)) {
        // kapalı şekillerin çoğu adsız (ör. ayrı çizilmiş NET ALAN/emsal krokisi): oda adları planın kendisinde, duvarlardan bul
        labels = strongOut;
      } else if (mode === 'auto' && rooms.length >= 3) {
        // yalnızca oda sınırı çizilmiş paftaların içindeki adlar (kesit/görünüşteki adlar değil)
        const boxes = clusterBoxes(rooms.map(r => bbox(r.pts)), 4).map(b => ({ x0: b.x0 - 1, y0: b.y0 - 1, x1: b.x1 + 1, y1: b.y1 + 1 }));
        labels = labels.filter(t => isStrongLabel(t) && boxes.some(b => t.p.x >= b.x0 && t.p.x <= b.x1 && t.p.y >= b.y0 && t.p.y <= b.y1));
      }
      // mahal numaralı etiketler (Z.K.-01, 1-02) yeterince varsa yalnızca onlar oda adıdır; "KOMBİ", "Bahçe ortak alandır" gibi notlar değil
      { const coded = labels.filter(t => { const lp = labelParts(t.text); if (lp.code && lp.name) return true; const n = norm(t.text.split('\n')[0]); return CODE_RX.test(n); });
        if (coded.length >= 3) { const cs = new Set(coded); const nearCode = t => texts.some(o => o !== t && CODE_RX.test(norm(o.text.trim())) && Math.hypot(o.p.x - t.p.x, o.p.y - t.p.y) <= Math.max(0.6, (t.h || 0.2) * 3)); labels = labels.filter(t => cs.has(t) || nearCode(t)); } }
      if (labels.length) {
        const zones = clusterBoxes(labels.map(t => ({ x0: t.p.x, y0: t.p.y, x1: t.p.x, y1: t.p.y })), 15).map(b => ({ x0: b.x0 - 15, y0: b.y0 - 15, x1: b.x1 + 15, y1: b.y1 + 15 }));
        const inZ = (a, b2) => zones.some(z => Math.max(a.x, b2.x) >= z.x0 && Math.min(a.x, b2.x) <= z.x1 && Math.max(a.y, b2.y) >= z.y0 && Math.min(a.y, b2.y) <= z.y1);
        const segs = [];
        const pushSeg = (a, b2) => { if (inZ(a, b2)) segs.push({ a, b: b2 }); };
        for (const p of prims) {
          const r = roleOf(p.layer);
          if (r !== 'wall' && r !== 'column' && r !== 'window' && r !== 'room' && !RX.plaster.test(norm(p.layer))) continue;
          if (r === 'window' && !/PENCERE|WINDOW|PNC|CAMEKAN|VITRIN/.test(norm(p.layer))) continue; // doğrama detay katmanları değil
          if (p.t === 'seg') pushSeg(p.a, p.b);
          else if (p.t === 'hatch') { if (r === 'wall' || r === 'column') p.loops.forEach(l => { if (l.length <= 64) for (let i = 0; i < l.length; i++) pushSeg(l[i], l[(i + 1) % l.length]); }); }
          else if (p.pts && p.t !== 'text') {
            if (p.t === 'arc' && isDoorArc(p)) continue;
            const n = p.pts.length;
            for (let i = 0; i + 1 < n; i++) pushSeg(p.pts[i], p.pts[i + 1]);
            if (p.closed || p.t === 'circle') pushSeg(p.pts[n - 1], p.pts[0]);
          }
        }
        const nWallSeg = segs.length;
        let bridgesE = [], bridgesAll = [];
        if (nWallSeg) {
          // açıklık kanıtı: duvar dışı katmanlardaki (pencere, kapı, cam, denizlik, katmansız) çizgiler; kesik/izdüşüm çizgileri değil
          const evid = { grid: new Map() };
          const addE = (a, b2) => { if (!inZ(a, b2)) return; const kk = Math.floor((a.x + b2.x) / 2) + ',' + Math.floor((a.y + b2.y) / 2); let l = evid.grid.get(kk); if (!l) evid.grid.set(kk, l = []); l.push({ a, b: b2 }); };
          for (const p of prims) {
            const r = roleOf(p.layer), nl = norm(p.layer);
            if (r === 'wall' || r === 'column' || r === 'room' || r === 'stair' || r === 'ignore' || r === 'ignore_all' || RX.plaster.test(nl) || /IZDUSUM|KESIK|HIDDEN|GIZLI|DASH|AKS|OLCU|TEFRIS|MOBILYA|ESYA|FURN|BITKI|PEYZAJ|TARAMA|HATCH/.test(nl)) continue;
            if (p.t === 'seg') addE(p.a, p.b);
            else if (p.pts && (p.t === 'poly' || p.t === 'spline')) { const n = p.pts.length; for (let i = 0; i + 1 < n; i++) addE(p.pts[i], p.pts[i + 1]); if (p.closed) addE(p.pts[n - 1], p.pts[0]); }
          }
          const base = segs.slice(0, nWallSeg);
          bridgesE = bridgeOpenings(base, evid);
          bridgesAll = bridgeOpenings(base, null);
        }
        // pencere katmanı yoksa (ör. katmansız PDF): iki ucu da duvar çizgisi uçlarına oturan çizgiler
        // pencere/eşik çizgisidir, boşluğu kapatmak için alınır (mobilya ve tarama çizgileri duvar ucuna oturmaz)
        if (segs.length && !Object.values(roles).some(r => r === 'window')) {
          const G = 0.05, cellKey = (x, y) => Math.floor(x / G) + ',' + Math.floor(y / G);
          const ends = new Map();
          for (const sg of segs) for (const q of [sg.a, sg.b]) { const kk = cellKey(q.x, q.y); if (!ends.has(kk)) ends.set(kk, []); ends.get(kk).push(q); }
          const near = q => { const cx = Math.floor(q.x / G), cy = Math.floor(q.y / G); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = ends.get((cx + i) + ',' + (cy + j)); if (l) for (const e of l) if (Math.hypot(e.x - q.x, e.y - q.y) <= 0.03) return true; } return false; };
          const ek = [];
          const dene = (a, b2) => { const L = Math.hypot(b2.x - a.x, b2.y - a.y); if (L >= 0.3 && L <= 4 && near(a) && near(b2)) ek.push([a, b2]); };
          for (const p of prims) {
            if (roleOf(p.layer) !== 'auto' || p.t === 'text' || p.t === 'dim' || p.t === 'hatch' || p.t === 'circle' || p.t === 'arc') continue;
            if (p.t === 'seg') dene(p.a, p.b);
            else if (p.pts) { const n = p.pts.length; for (let i = 0; i + 1 < n; i++) dene(p.pts[i], p.pts[i + 1]); if (p.closed) dene(p.pts[n - 1], p.pts[0]); }
          }
          for (const [a, b2] of ek) pushSeg(a, b2);
        }
        // kapı boşluklarını kapat: menteşeden iki uca kiriş, uçları duvar köşesine uzatılmış
        const doorSegs = doorClosures(doors, segs.slice(0, nWallSeg));
        for (const [a, b2] of doorSegs) pushSeg(a, b2);
        if (!segs.length && !rooms.length) warnings.push('Oda sınırı katmanı ya da duvar çizgisi bulunamadı. Aşağıdaki katman tablosundan odaları içeren katmanı "Oda sınırı" ya da "Duvar" yapın.');
        if (segs.length > 250000) {
          warnings.push('Duvar çizgileri çok kalabalık (' + segs.length + ' parça); oda sınırı çizilmemiş ' + labels.length + ' oda adı için alan çıkarılmadı. Bu odalar için kapalı alan çizgisi (ör. M2 katmanı) çizilirse onlar da hesaplanır.');
          segs.length = 0;
        }
        if (segs.length) {
          const lens = segs.map(s2 => Math.hypot(s2.b.x - s2.a.x, s2.b.y - s2.a.y)).sort((a, b2) => a - b2);
          const cell = Math.min(2, Math.max(0.25, lens[Math.floor(lens.length * 0.5)] || 1));
          // üç yorum: açıklıklar kapatılmadan, yalnızca pencere/kapı çizgisi olan açıklıklar kapatılarak, bütün karşılıklı duvar uçları kapatılarak.
          // Her oda adı için, kendi alan yazısına en yakın (yoksa başka oda adı içermeyen) yüzey seçilir.
          const variants = [];
          const addV = (extra, pri) => { const sg = extra.length ? segs.concat(extra.map(e => ({ a: e.a, b: e.b }))) : segs; variants.push({ pri, res: facesFromSegments(sg, { tol: 0.005, gap: 0.05, cell }) }); };
          addV(bridgesE, 0);
          if (bridgesAll.length > bridgesE.length) addV(bridgesAll, 1);
          if (bridgesE.length) addV([], 2);
          if (typeof process !== "undefined" && process.env.MDEBUG) { console.log("face segs", segs.length, "labels", labels.length, "cell", cell, "bridges", bridgesE.length, bridgesAll.length); }
          const areaTs = texts.filter(t => areaTextValue(t.text) !== null);
          const labelArea = t => {
            const lp = labelParts(t.text); if (lp.area) return lp.area;
            let best = null, bd = Math.max(1.2, (t.h || 0.2) * 6);
            for (const a of areaTs) { if (a === t) continue; const letters = (a.text.match(/[A-Za-zÇĞİÖŞÜçğıöşü]/g) || []).length; if (letters > 6) continue; const d = Math.hypot(a.p.x - t.p.x, a.p.y - t.p.y); if (d < bd) { bd = d; best = a; } }
            return best ? areaTextValue(best.text) : null;
          };
          const inside = (f, t) => { const b = f.bb || (f.bb = bbox(f.pts)); return t.p.x >= b.x0 && t.p.x <= b.x1 && t.p.y >= b.y0 && t.p.y <= b.y1 && inPoly(t.p, f.pts); };
          const smallestAt = (res, t) => { let best = null; for (const f of res.faces) { if (f.area < 0.8 || f.area > 1500) continue; if (inside(f, t) && (!best || f.area < best.area)) best = f; } return best; };
          const named = new Map();
          for (const t of labels) {
            const la = labelArea(t);
            const cands = [];
            for (const v of variants) { const f = smallestAt(v.res, t); if (f) cands.push({ f, pri: v.pri, others: labels.filter(o => o !== t && inside(f, o) && norm(o.text) !== norm(t.text)).length }); }
            if (!cands.length) continue;
            const minOthers = Math.min(...cands.map(c => c.others));
            const ok = cands.filter(c => c.others === minOthers);
            const err = c => la ? Math.abs(c.f.area - la) / la : 0;
            // alan yazısı varsa: alana yakınlık esas, başka oda adı içermek cezalı; yoksa başka oda adı içermeyen yüzey
            const pool = la ? cands : ok;
            const sc = c => la ? err(c) + 0.25 * c.others : 0;
            pool.sort((x, y) => (sc(x) - sc(y)) || (x.pri - y.pri));
            const best = pool[0].f;
            if (rooms.some(r => inPoly(interiorPoint(best.pts), r.pts) && Math.abs(r.area - best.area) < 0.05 * best.area)) continue;
            // aynı alanı kaplayan (başka yorumdan gelen) yüzey zaten seçildiyse onu kullan
            let key = best;
            for (const f of named.keys()) if (Math.abs(f.area - best.area) < 0.01 * best.area && inPoly(interiorPoint(best.pts), f.pts)) { key = f; break; }
            if (!named.has(key)) named.set(key, []); named.get(key).push(t);
          }
          // seçilen yüzeyler üst üste biniyorsa (biri ötekini içine alıyorsa) büyük olanı at
          const keys = [...named.keys()];
          for (const f of keys) for (const g of keys) if (f !== g && named.has(f) && named.has(g) && g.area > f.area * 1.05 && inPoly(interiorPoint(f.pts), g.pts)) {
            const gl = named.get(g), rest = gl.filter(t => !inside(f, t));
            if (rest.length) named.set(g, rest); else named.delete(g);
          }
          // 2. geçiş: duvar çizgileriyle kapanmayan (balkon, teras, merdiven boşluğu gibi) adlar için çevredeki yardımcı çizgileri
          // (parapet, döşeme kenarı, korkuluk, kesik çizgi) de katıp yerel olarak yeniden dene; alan yazısına %10 içinde uyan yüzey alınır.
          {
            const faced = t => [...named.values()].some(l => l.includes(t));
            const miss = labels.filter(t => !faced(t) && labelArea(t));
            if (miss.length) {
              const auxAll = [];
              for (const p of prims) {
                if (p.t === 'text' || p.t === 'dim' || p.t === 'hatch' || (p.t === 'arc' && isDoorArc(p))) continue;
                const r = roleOf(p.layer); if (r === 'wall' || r === 'column' || r === 'room' || r === 'ignore_all') continue;
                const nl = norm(p.layer); if (/OLCU|AKS|DIM|GRID|YAZI|TEXT|TEFRIS|MOBILYA|ESYA|FURN|TARAMA|HATCH|KOT|BITKI|PEYZAJ/.test(nl)) continue;
                const L0 = p.layer;
                if (p.t === 'seg') { if (inZ(p.a, p.b)) auxAll.push({ a: p.a, b: p.b, L: L0 }); }
                else if (p.pts) { const n = p.pts.length; for (let i = 0; i + 1 < n; i++) if (inZ(p.pts[i], p.pts[i + 1])) auxAll.push({ a: p.pts[i], b: p.pts[i + 1], L: L0 }); if ((p.closed || p.t === 'circle') && inZ(p.pts[n - 1], p.pts[0])) auxAll.push({ a: p.pts[n - 1], b: p.pts[0], L: L0 }); }
              }
              const allS = segs.concat(bridgesE.map(e => ({ a: e.a, b: e.b })));
              const namedFaces = () => [...named.keys()];
              for (const t of miss) {
                const la = labelArea(t), R = Math.sqrt(la) * 2 + 1.5;
                const box = { x0: t.p.x - R, x1: t.p.x + R, y0: t.p.y - R, y1: t.p.y + R };
                const inBox = q => q.x >= box.x0 && q.x <= box.x1 && q.y >= box.y0 && q.y <= box.y1;
                const base2 = allS.filter(q => inBox(q.a) || inBox(q.b)), auxL = auxAll.filter(q => inBox(q.a) || inBox(q.b));
                if (base2.length + auxL.length > 40000) continue;
                // yardımcı katmanları tek tek ve hep birlikte dene (paralel parapet/denizlik çizgileri alanı gereksiz böler)
                const layersHere = [...new Set(auxL.map(q => q.L))];
                const sets = layersHere.length > 1 ? layersHere.map(Ln => auxL.filter(q => q.L === Ln)).concat([auxL]) : [auxL];
                let best = null, be = 0.10;
                for (const set of sets) {
                const loc = base2.concat(set); if (loc.length < 4) continue;
                const res2 = facesFromSegments(loc, { tol: 0.005, gap: 0.05, cell: 0.5 });
                for (const f of res2.faces) {
                  if (f.area < 0.8 || f.area > 1500 || !inside(f, t)) continue;
                  const e = Math.abs(f.area - la) / la; if (e > be) continue;
                  if (labels.some(o => o !== t && norm(o.text) !== norm(t.text) && inside(f, o))) continue;
                  const ip = interiorPoint(f.pts);
                  if (namedFaces().some(g => inPoly(ip, g.pts) || inPoly(interiorPoint(g.pts), f.pts))) continue;
                  best = f; be = e;
                }
                }
                if (best) named.set(best, [t]);
              }
            }
          }
          // bir yüzeyde birden çok oda adı varsa (merdiven-antre, açık geçiş): yüzeyi içindeki yardımcı çizgilerden (merdiven, izdüşüm,
          // kesik çizgi) biriyle ikiye böl; etiket alanlarına en uygun bölme seçilir, uymuyorsa yüzey bölünmez.
          for (const [f, ls] of [...named.entries()]) {
            const distinct = ls.filter((t, i) => ls.findIndex(o => norm(o.text) === norm(t.text)) === i);
            if (distinct.length < 2) continue;
            const parts = splitFaceByLabels(f, distinct, labelArea, prims, roleOf, inside);
            if (!parts) continue;
            named.delete(f);
            for (const pt of parts) named.set(pt.f, pt.ls);
          }
          for (const f of named.keys()) rooms.push({ pts: f.pts, area: f.area, perim: polyLen(f.pts, true), src: 'duvar çizgilerinden', layer: '' });
          if (!rooms.length) warnings.push('Duvar çizgilerinden kapalı oda çıkarılamadı. Çizimde oda sınırlarını AutoCAD\'de BOUNDARY (SINIR) komutuyla kapalı çoklu çizgi yapıp ayrı bir katmana (ör. ODA) koymanız en sağlam yoldur.');
        }
      }
    }
    mode = rooms.some(r => r.src === 'duvar çizgilerinden') ? (rooms.some(r => r.src !== 'duvar çizgilerinden') ? 'hybrid' : 'face') : 'poly';

    dbg('// --- adlar, çizimdeki alan y');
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
      let best = cands.length ? cands[0].t : null;
      r.code = '';
      // mahal numarası ve hemen altındaki ad (aynı katmanda) en güvenilir eşleşme
      const codeTs = r.texts.filter(t => CODE_RX.test(norm(t.text.trim())));
      let pair = null, lpName = '';
      const multi = r.texts.filter(t => t.text.includes('\n')).map(t => ({ t, lp: labelParts(t.text) })).filter(x => x.lp.code && x.lp.name).sort((a, b) => b.t.h - a.t.h);
      if (multi.length) { pair = { ct: multi[0].t, nt: multi[0].t }; r.code = multi[0].lp.code; lpName = multi[0].lp.name; best = multi[0].t; }
      for (const ct of (pair ? [] : codeTs)) {
        const under = r.texts.filter(t => t !== ct && t.layer === ct.layer && !CODE_RX.test(norm(t.text.trim())) && nameScore(t.text) > 0.15 && Math.abs(t.p.x - ct.p.x) < 0.6 && ct.p.y - t.p.y > 0.02 && ct.p.y - t.p.y < 0.6)
          .sort((a, b) => (ct.p.y - a.p.y) - (ct.p.y - b.p.y));
        if (under.length) { pair = { ct, nt: under[0] }; break; }
      }
      if (pair && !lpName) { best = pair.nt; r.code = pair.ct.text.trim(); }
      if (!lpName && best && best.text.includes('\n')) { const lp = labelParts(best.text); if (lp.name && lp.name !== best.text.split('\n')[0].trim()) lpName = lp.name; if (lp.code && !r.code) r.code = lp.code; }
      r.autoName = best ? (lpName || best.text.split('\n')[0].trim()) : '';
      if (r.code) { /* bulundu */ } else if (best) {
        const codes = r.texts.filter(t => CODE_RX.test(norm(t.text.trim()))).sort((a, b) => Math.hypot(a.p.x - best.p.x, a.p.y - best.p.y) - Math.hypot(b.p.x - best.p.x, b.p.y - best.p.y));
        if (codes.length && Math.hypot(codes[0].p.x - best.p.x, codes[0].p.y - best.p.y) < 3) r.code = codes[0].text.trim();
      } else {
        const codes = r.texts.filter(t => CODE_RX.test(norm(t.text.trim())));
        if (codes.length === 1) r.code = codes[0].text.trim();
      }
      if (r.code && r.autoName) r.autoName = r.code + ' ' + r.autoName;
      else if (r.code) r.autoName = r.code;
      r.named = !!best && nameScore(best.text) >= 1;
      r.fin = readFinish(r, texts);
      const strong = cands.filter(c => nameScore(c.t.text) >= 4);
      r.multiName = strong.length > 1 && new Set(strong.map(c => norm(c.t.text.split('\n')[0]))).size > 1 ? strong.map(c => c.t.text.split('\n')[0]) : null;
      r.drawnArea = null;
      for (const t of r.texts) { const v = areaTextValue(t.text); if (v !== null) { r.drawnArea = v; break; } }
      const c = r.ip;
      r.key = Math.round(c.x * 10) + ':' + Math.round(c.y * 10) + ':' + Math.round(r.area * 10);
      r.idx = i;
    });
    // çok sayıda adlı oda varsa adsız kapalı şekilleri (kat sınırı, emsal alanı vb.) at
    const namedCount = rooms.filter(r => r.named || r.drawnArea).length;
    if (namedCount >= 3) {
      const before = rooms.length;
      for (let i = rooms.length - 1; i >= 0; i--) if (!rooms[i].named && !rooms[i].drawnArea && !rooms[i].code) rooms.splice(i, 1);
      if (before > rooms.length) warnings.push(`İçinde oda adı ya da alan yazısı olmayan ${before - rooms.length} kapalı alan oda sayılmadı (kat sınırı, emsal alanı gibi).`);
      rooms.forEach((r, i) => { r.idx = i; });
    }
    // aynı mahal numarası ve adı iki kez çıkmışsa plan başka paftada kopyalanmıştır: bir kez say (alan yazısına en uyanı kalır)
    { const byKey = new Map();
      rooms.forEach(r => { if (!r.code || !r.autoName) return; const k = norm(r.autoName); if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(r); });
      const drop = new Set(); let nd = 0;
      for (const [, list] of byKey) if (list.length > 1) {
        const err = r => r.drawnArea ? Math.abs(r.area - r.drawnArea) / r.drawnArea : 1;
        list.sort((a, b) => err(a) - err(b));
        list.slice(1).forEach(r => drop.add(r)); nd += list.length - 1;
      }
      if (drop.size) {
        for (let i = rooms.length - 1; i >= 0; i--) if (drop.has(rooms[i])) rooms.splice(i, 1);
        rooms.forEach((r, i) => { r.idx = i; });
        warnings.push(`${nd} oda, aynı mahal numarası ve adıyla çizimde ikinci kez bulundu (planın başka paftadaki kopyası); her biri bir kez sayıldı.`);
      } }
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

    dbg('// --- metraj kalemi şekilleri');
    // --- metraj kalemi şekilleri ---
    const items = [];
    for (const p of prims) {
      const role = roleOf(p.layer);
      if (!['auto', 'm2', 'mtul', 'both'].includes(role)) continue;
      if (p.t === 'text') continue;
      if (p.t === 'hatch') {
        // dış/iç döngüler: çift-tek kuralı
        let A = 0, P = 0;
        const L = p.loops, nL = L.length;
        const areas = L.map(l => Math.abs(polyArea(l)));
        const boxes = nL > 1 ? L.map(bbox) : null;
        let oi = 0;
        for (let i = 0; i < nL; i++) {
          let depth = 0;
          if (nL > 1) {
            const q = L[i][0];
            for (let j = 0; j < nL; j++) {
              if (j === i || areas[j] <= areas[i]) continue;
              const b = boxes[j];
              if (q.x < b.x0 || q.x > b.x1 || q.y < b.y0 || q.y > b.y1) continue;
              if (inPoly(q, L[j])) depth++;
            }
          }
          A += depth % 2 ? -areas[i] : areas[i];
          P += polyLen(L[i], true);
          if (areas[i] > areas[oi]) oi = i;
        }
        const outer = L[oi];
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
    dbg('// kalemleri odalara ata');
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
    dbg('// açıklıkları odalara ata');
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

    // --- açıklık etiketleri: "LK1 100/220", "ALP1 180/240 H:60CM" (genişlik/yükseklik cm) ---
    const roomByKey = {}; rooms.forEach(r => { roomByKey[r.key] = r; });
    const nearRooms = (pt, maxD) => rooms.map(r => {
      const b = r.bbox;
      if (pt.x < b.x0 - maxD || pt.x > b.x1 + maxD || pt.y < b.y0 - maxD || pt.y > b.y1 + maxD) return null;
      return { r, d: inPoly(pt, r.pts) ? 0 : distToBoundary(pt, r.pts) };
    }).filter(x => x && x.d <= maxD).sort((a, b) => a.d - b.d);
    const openLabels = [];
    if (rooms.length) for (const t of texts) {
      const tx = norm(String(t.text).split('\n')[0].trim());
      const m = tx.match(OPEN_RX);
      if (!m) continue;
      const letters = (m[1].match(/^[A-Z]+/) || [''])[0];
      const kind = /K$/.test(letters) ? 'door' : /P$/.test(letters) ? 'window' : null;
      if (!kind) continue;
      const w = +m[2] / 100, h = +m[3] / 100;
      if (!(w >= 0.3 && w <= 6 && h >= 0.3 && h <= 4)) continue;
      const sm = tx.match(/H\s*[:=]\s*(\d{1,3})\s*(CM)?/);
      // yazının ortası (yerleştirme noktası sol alttadır)
      const half = String(t.text).split('\n')[0].trim().length * (t.h || 0.1) * 0.3, ra = (t.rot || 0) * Math.PI / 180;
      const cp = { x: t.p.x + Math.cos(ra) * half, y: t.p.y + Math.sin(ra) * half };
      const near = nearRooms(cp, 1.6);
      if (!near.length) continue; // kesit/görünüş paftasındaki etiketler
      openLabels.push({ code: m[1].replace(/'$/, ''), kind, w, h, sill: sm ? +sm[1] / 100 : null, p: cp, near, text: String(t.text).split('\n')[0].trim() });
    }
    const usedDoor = new Set();
    for (const L of openLabels) {
      if (L.kind === 'door') {
        let best = null, bd = 1.6;
        doors.forEach((d, i) => { if (usedDoor.has(i)) return; const dd = Math.hypot(d.mid.x - L.p.x, d.mid.y - L.p.y); if (dd < bd) { bd = dd; best = i; } });
        if (best !== null) {
          const d = doors[best]; usedDoor.add(best);
          if (Math.abs(d.w - L.w) > 0.25) d.wDrawn = d.w;
          d.w = L.w; d.h = L.h; d.code = L.code; d.label = L.text;
          // etiketin bitişiğindeki odalar da bu kapıyı görür
          L.near.filter(x => x.d <= 0.45).slice(0, 2).forEach(x => { if (!d.rooms.includes(x.r.key) && d.rooms.length < 2) d.rooms.push(x.r.key); });
        } else {
          doors.push({ w: L.w, h: L.h, code: L.code, label: L.text, mid: L.p, src: 'etiket', noArc: true, rooms: L.near.filter(x => x.d <= 0.45).slice(0, 2).map(x => x.r.key) });
        }
      } else {
        windows.push({ w: L.w, h: L.h, sill: L.sill, code: L.code, label: L.text, mid: L.p, src: 'etiket', rooms: [L.near[0].r.key] });
      }
    }
    for (let i = doors.length - 1; i >= 0; i--) if (!doors[i].rooms || !doors[i].rooms.length) { if (doors[i].src === 'etiket') doors.splice(i, 1); }

    // --- paftalar (kat planları) ve kotlar ---
    const plans = [];
    if (rooms.length) {
      const boxes = clusterBoxes(rooms.map(r => r.bbox), 4);
      const KOT_RX = /^\s*(%%P|±|\+|-)?\s*(\d{1,4}[.,]\d{2})\s*$/;
      const kotTexts = texts.map(t => {
        const raw = String(t.text).trim(), m = norm(raw).match(KOT_RX);
        if (!m) return null;
        const kotLayer = /KOT|LEVEL|ELEV|SEVIYE/.test(norm(t.layer));
        if (!kotLayer && !m[1]) return null;
        let v = +m[2].replace(',', '.');
        if (m[1] === '-') v = -v;
        return { v, p: t.p, layer: t.layer };
      }).filter(Boolean);
      const titleTexts = texts.filter(t => /PLAN/.test(norm(t.text)) && /KAT|BODRUM|ZEMIN|ZEMİN|CATI|ÇATI|NORMAL|ASMA/.test(norm(t.text)) && !/HESAP|TABLO|ALAN/.test(norm(t.text)));
      boxes.forEach((b, i) => {
        const rs = rooms.filter(r => b.members.some(m2 => m2 === r.bbox) || (r.ip.x >= b.x0 && r.ip.x <= b.x1 && r.ip.y >= b.y0 && r.ip.y <= b.y1));
        if (!rs.length) return;
        const w = b.x1 - b.x0, h = b.y1 - b.y0;
        // başlık: paftanın altında, yatayda içinde kalan "... KAT PLANI"
        let title = null, td = Infinity;
        for (const t of titleTexts) {
          if (t.p.x < b.x0 - 2 || t.p.x > b.x1 + 2) continue;
          const dy = b.y0 - t.p.y;
          if (dy < -1 || dy > Math.max(15, h * 0.6)) continue;
          const d = Math.abs(dy) + Math.abs(t.p.x - (b.x0 + b.x1) / 2) * 0.2;
          if (d < td) { td = d; title = String(t.text).split('\n')[0].trim(); }
        }
        // mahal numarası ön ekleri (B-, Z-, 1-)
        const pre = {};
        rs.forEach(r => { const m3 = (r.code || '').match(/^([A-Z0-9]{1,3})\s*[-.]/); if (m3) pre[m3[1]] = (pre[m3[1]] || 0) + 1; });
        const prefix = Object.keys(pre).sort((a, c) => pre[c] - pre[a])[0] || '';
        // kot: oda içindeki kot yazıları; çiftli yazımda (kaba/bitmiş) en sık değer
        const ks = kotTexts.filter(k => rs.some(r => k.p.x >= r.bbox.x0 && k.p.x <= r.bbox.x1 && k.p.y >= r.bbox.y0 && k.p.y <= r.bbox.y1 && inPoly(k.p, r.pts)));
        const freq = {};
        ks.forEach(k => { const key = k.v.toFixed(2); freq[key] = (freq[key] || 0) + 1; });
        const ordered = Object.keys(freq).sort((a, c) => freq[c] - freq[a] || (+a - +c));
        let kot = ordered.length ? +ordered[0] : null, kotPair = null;
        if (kot !== null) {
          const partner = ordered.find(k2 => Math.abs(+k2 - kot) > 0.001 && Math.abs(+k2 - kot) <= 0.15 && freq[k2] >= freq[ordered[0]] * 0.5);
          if (partner) { kotPair = [Math.min(kot, +partner), Math.max(kot, +partner)]; kot = kotPair[0]; }
        }
        plans.push({ id: 'P' + (i + 1), title, prefix, kot, kotPair, kotCount: ks.length, bbox: { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 }, rooms: rs.map(r => r.key) });
        rs.forEach(r => { r.plan = 'P' + (i + 1); });
      });
      // kat yüksekliği: bir üst katın kotu − bu katın kotu
      const withKot = plans.filter(pl => pl.kot !== null).sort((a, c) => a.kot - c.kot);
      const allK = [...new Set(kotTexts.map(k => +k.v.toFixed(2)))].sort((a, c) => a - c);
      withKot.forEach((pl, i) => {
        const up = withKot.slice(i + 1).find(q => q.kot - pl.kot >= 2.4 && q.kot - pl.kot <= 7);
        if (up) { pl.H = +(up.kot - pl.kot).toFixed(2); pl.Hsrc = `kotlardan (${fmtK(pl.kot)} → ${fmtK(up.kot)}, ${up.title || 'üst kat'})`; return; }
        // en üst kat: çizimdeki (kesitlerdeki) bir sonraki kot
        const bot = pl.kotPair ? pl.kotPair[0] : pl.kot;
        const step = withKot.length >= 2 ? withKot[1].kot - withKot[0].kot : null;
        let nk = null;
        if (step) nk = allK.find(v => Math.abs(v - bot - step) < 0.02);
        if (nk === undefined || nk === null) nk = allK.find(v => v - bot >= 2.4 && v - bot <= 6);
        if (nk !== undefined && nk !== null) { pl.H = +(nk - bot).toFixed(2); pl.Hsrc = `kotlardan (${fmtK(bot)} → ${fmtK(nk)}, kesit/çatı kotu)`; }
      });
      // açık yazılmış kat yüksekliği ("KAT YÜKSEKLİĞİ = 3.20", "H=3.00")
      const hTexts = texts.map(t => { const m4 = norm(String(t.text)).match(/(KAT YUKSEKLIGI|KAT YÜKSEKLİĞİ|KAT YUK\.?|H\s*KAT)\s*[:=]?\s*(\d[.,]\d{1,2})/); return m4 ? { v: +m4[2].replace(',', '.'), p: t.p } : null; }).filter(x => x && x.v >= 2.2 && x.v <= 7);
      plans.forEach(pl => {
        const ht = hTexts.find(x => x.p.x >= pl.bbox.x0 - 5 && x.p.x <= pl.bbox.x1 + 5 && x.p.y >= pl.bbox.y0 - 20 && x.p.y <= pl.bbox.y1 + 5);
        if (ht && !pl.H) { pl.H = ht.v; pl.Hsrc = 'çizimde yazan kat yüksekliği'; }
      });
      const nm = { B: 'Bodrum kat', Z: 'Zemin kat', '1': '1. kat', '2': '2. kat', '3': '3. kat', '4': '4. kat', '5': '5. kat', A: 'Asma kat', C: 'Çatı katı', N: 'Normal kat' };
      plans.forEach((pl, i) => { pl.name = pl.title ? titleCase(pl.title) : (nm[pl.prefix] || ('Pafta ' + (i + 1))); });
      plans.sort((a, c) => (a.kot === null ? 1e9 : a.kot) - (c.kot === null ? 1e9 : c.kot) || a.bbox.x0 - c.bbox.x0);
    }

    // toplam çizim sınırı (önizleme)
    const allPts = [];
    prims.forEach(p => { if (p.pts) { allPts.push(p.pts[0], p.pts[p.pts.length - 1]); } else if (p.a) allPts.push(p.a, p.b); else if (p.p) allPts.push(p.p); else if (p.loops) allPts.push(p.loops[0][0]); });

    const checks = projectChecks(texts, prims, rooms, plans);
    const kalip = structuralModel(prims.filter(p => p.t === 'text'), prims);
    if (kalip.n) dbg('kalıp elemanı ' + kalip.n);
    // statik / kalıp projesi: pafta başlıklı kalıp planları var, gerçek oda yok → kenar çizgilerinden çıkan sahte odaları at
    if (kalip.n >= 20 && rooms.filter(r => nameScore(r.autoName || '') >= 4).length < 3 && kalip.plans.some(p => p.title)) { rooms.splice(0, rooms.length); items.splice(0, items.length); mode = 'kalip'; }
    dbg('// --- duvar parçaları');
    const walls = mode === 'kalip' ? [] : wallPieces(prims, roleOf, plans);
    if (walls.length) for (const o of doors.concat(windows)) {
      if (!o.mid || !(o.w > 0)) continue;
      const r = openingOnWall(o, walls, o.src === 'etiket' ? 1.6 : 0.5);
      if (r) { o.wall = walls.indexOf(r.pc); o.wallCov = r.covered; }
    }
    return { mode, rooms, plans, checks, kalip, items, doors, windows, walls, prims, inserts: fl.inserts, warnings, extent: allPts.length ? bbox(allPts) : { x0: 0, y0: 0, x1: 1, y1: 1 } };
  }


  // ---------------- kalıp planı: kolon, perde, kiriş, döşeme, temel ----------------
  // Kalıp planında elemanlar etiketle yazılır (ölçüler cm). Tek satır: S101 30/60, K101 25/50, D101 h=15.
  // İki satır (STA4-CAD, ideCAD vb.): "S101" altında "(30/60)", "D101" altında "d=15cm" ya da "15cm".
  // Planlar pafta başlığından (… KAT KALIP PLANI, +3.70 KOTU) ayrılır; kat yüksekliği kot farkından bulunur.
  const KOT = /^([+\-±]?)\s*(\d{1,2})[.,](\d{2})$/;
  const kotVal = s => { const m = String(s).trim().replace(/\s+/g, '').match(KOT); if (!m) return null; const v = +(m[2] + '.' + m[3]); return m[1] === '-' ? -v : v; };
  const COL1 = /^(SS|SB|SZ|S|PS|PB|PZ|P)\s*-?\s*(\d{1,4}[A-Z]?)\s*\(?\s*(\d{2,3})\s*[\/X*]\s*(\d{2,4})\s*\)?$/;
  const COLN = /^(SS|SB|SZ|S|PS|PB|PZ|P)\s*-?\s*(\d{1,4}[A-Z]?)$/;
  const DIM = /^\(\s*(\d{2,3})\s*[\/X*]\s*(\d{2,4})\s*\)$|^(\d{2,3})\s*[\/X*]\s*(\d{2,4})$/;
  const BEAM1 = /^(KB|KZ|KS|K|BK)\s*-?\s*(\d{1,4}[A-Z]?)\s*\(?\s*(\d{2,3})\s*[\/X*]\s*(\d{2,3})\s*\)?$/;
  const FOOT1 = /^(TK|TB|TM|T)\s*-?\s*(\d{1,4}[A-Z]?)\s*\(?\s*(\d{2,3})\s*[\/X*]\s*(\d{2,3})\s*\)?$/;
  const isFootL = l => /FOUND|FOOT|FND|TEMEL|RADYE|MAT/.test(norm(l));
  const SLABN = /^(DS|DB|DZ|D)\s*-?\s*(\d{1,4}[A-Z]?)(?:\s+(.*))?$/;
  const THK = /(?:^|\s)[DH]\s*[=:]\s*(\d{1,2})\s*(?:CM)?\b|^(\d{1,2})\s*CM$/;
  const TITLE = /KALIP|TEMEL (APLIKASYON|PLANI|KALIP)/;
  const isBeamL = l => /KIRIS|BEAM|(^|[^A-Z])K[0-9]?$|S-BEAM/.test(norm(l));
  const isColL = l => /KOLON|COLUMN|PERDE|PANEL|PENC|S-COL/.test(norm(l));

  function structuralModel(allTexts, prims) {

    const tx = allTexts.map(t => ({ t, s: norm(String(t.text).replace(/×/g, 'X')).replace(/\s+/g, ' ').trim(), th: t.h > 0 ? t.h : 0.125 }));
    const used = new Set();
    const below = (a, pred, maxDy) => {
      let best = null;
      for (const o of tx) {
        if (o === a || used.has(o)) continue;
        const dy = a.t.p.y - o.t.p.y, dx = Math.abs(o.t.p.x - a.t.p.x);
        if (dy < a.th * 0.4 || dy > maxDy * a.th || dx > 2.5 * a.th) continue;
        if (!pred(o.s)) continue;
        if (!best || dy + dx < best.d) best = { o, d: dy + dx };
      }
      return best && best.o;
    };
    const secPolys = prims.filter(p => p.t === 'poly' && p.closed && p.pts && p.pts.length >= 4 && (isColL(p.layer) || isBeamL(p.layer)))
      .map(p => ({ pts: p.pts, A: Math.abs(polyArea(p.pts)), P: polyLen(p.pts, true), bb: bbox(p.pts) })).filter(c => c.A > 0.01 && c.A < 6);
    const els = [];
    for (const a of tx) {
      let m;
      if ((m = a.s.match(COL1))) { els.push({ k: 'col', pre: m[1], name: m[1] + m[2], b: +m[3] / 100, h: +m[4] / 100, p: a.t.p, layer: a.t.layer }); used.add(a); }
      else if ((m = a.s.match(FOOT1)) && isFootL(a.t.layer) || (m = a.s.match(FOOT1)) && /TEMEL/.test(norm(a.t.layer))) { els.push({ k: 'beam', foot: true, name: m[1] + m[2], b: +m[3] / 100, h: +m[4] / 100, p: a.t.p, rot: a.t.rot || 0, layer: a.t.layer }); used.add(a); }
      else if ((m = a.s.match(BEAM1))) { els.push({ k: 'beam', name: m[1] + m[2], b: +m[3] / 100, h: +m[4] / 100, p: a.t.p, rot: a.t.rot || 0, layer: a.t.layer }); used.add(a); }
    }
    for (const a of tx) {
      if (used.has(a)) continue;
      let m;
      if ((m = a.s.match(COLN))) {
        const d = below(a, s => DIM.test(s), 2.6);
        if (!d) {
          // ölçüsü yazılmamış kolon/perde: yakındaki kapalı kesit çizgisinden
          let best = null;
          for (const c of secPolys) {
            if (a.t.p.x < c.bb.x0 - 1.2 || a.t.p.x > c.bb.x1 + 1.2 || a.t.p.y < c.bb.y0 - 1.2 || a.t.p.y > c.bb.y1 + 1.2) continue;
            const dd = inPoly(a.t.p, c.pts) ? 0 : distToBoundary(a.t.p, c.pts);
            if (dd > 1.0) continue;
            if (!best || dd < best.dd) best = { c, dd };
          }
          if (!best) continue;
          const c = best.c, w = c.bb.x1 - c.bb.x0, hh = c.bb.y1 - c.bb.y0;
          used.add(a);
          els.push({ k: 'col', pre: m[1], name: m[1] + m[2], b: Math.min(w, hh), h: Math.max(w, hh), A: c.A, P: c.P, p: a.t.p, layer: a.t.layer, fromPoly: true });
          continue;
        }
        const q = d.s.match(DIM), b = +(q[1] || q[3]), h = +(q[2] || q[4]);
        used.add(a); used.add(d);
        els.push({ k: 'col', pre: m[1], name: m[1] + m[2], b: b / 100, h: h / 100, p: a.t.p, layer: a.t.layer, two: true });
      } else if ((m = a.s.match(SLABN))) {
        let th = null;
        if (m[3]) { const q = (' ' + m[3]).match(THK); if (q) th = +(q[1] || q[2]); }
        if (th === null) {
          const d = below(a, s => THK.test(s), 4.2);
          if (d) { const q = d.s.match(THK); th = +(q[1] || q[2]); used.add(d); }
        }
        if (th === null || th < 6 || th > 60) continue;
        used.add(a);
        els.push({ k: 'slab', name: m[1] + m[2], t: th / 100, p: a.t.p, layer: a.t.layer });
      }
    }
    // perde/kolon: P harfli etiket mimari pencere de olabilir; en az 3 S-kolonu yoksa P'leri at
    if (els.filter(e => e.k === 'col' && /^S/.test(e.pre)).length < 3) for (let i = els.length - 1; i >= 0; i--) if (els[i].k === 'col' && /^P/.test(els[i].pre)) els.splice(i, 1);
    const n = els.length;
    if (n < 3) return { plans: [], cols: [], beams: [], slabs: [], n: 0 };

    // ---- planlara ayır ----
    const pad = 0.5;
    const cl = clusterBoxes(els.map(e => ({ x0: e.p.x - pad, y0: e.p.y - pad, x1: e.p.x + pad, y1: e.p.y + pad })), 4.0)
      .filter(g => g.members.length >= 3);
    const titles = tx.filter(o => TITLE.test(o.s) && /PLAN/.test(o.s));
    const kotTitles = tx.filter(o => /KOTU?\b/.test(o.s) && /[+\-±]?\d{1,2}[.,]\d{2}/.test(o.s));
    let plans = cl.map(g => {
      const mem = g.members.map(i => els[i]);
      const w = g.x1 - g.x0, cx = (g.x0 + g.x1) / 2;
      const near = arr => arr.filter(o => o.t.p.x > g.x0 - 0.3 * w && o.t.p.x < g.x1 + 0.3 * w && o.t.p.y < g.y0 + 0.2 * (g.y1 - g.y0) && o.t.p.y > g.y0 - 0.6 * (g.y1 - g.y0) - 15)
        .sort((a, b) => Math.hypot(a.t.p.x - cx, a.t.p.y - g.y0) - Math.hypot(b.t.p.x - cx, b.t.p.y - g.y0));
      const tt = near(titles)[0];
      const kt = near(kotTitles)[0];
      let kot = null, kotSrc = '';
      if (kt) { const m = kt.s.match(/([+\-±]?)\s*(\d{1,2})[.,](\d{2})/); kot = (m[1] === '-' ? -1 : 1) * +(m[2] + '.' + m[3]); kotSrc = 'pafta başlığı'; }
      if (kot === null) {
        const cnt = {};
        tx.forEach(o => { if (o.t.p.x < g.x0 || o.t.p.x > g.x1 || o.t.p.y < g.y0 || o.t.p.y > g.y1) return; const v = kotVal(o.s); if (v !== null) cnt[v] = (cnt[v] || 0) + 1; });
        const best = Object.entries(cnt).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
        if (best && best[1] >= 2) { kot = +best[0]; kotSrc = 'döşeme kotları'; }
      }
      const name = tt ? tt.t.text.replace(/\s+ve\s+DONATI|\s+VE\s+DONATI/i, '').trim() : null;
      const sig = mem.map(e => e.k + e.name).sort().join('|');
      return { box: { x0: g.x0, y0: g.y0, x1: g.x1, y1: g.y1 }, els: mem, name, title: tt, kot, kotSrc, sig, dTitle: tt ? Math.hypot(tt.t.p.x - cx, tt.t.p.y - g.y0) : 1e9 };
    });
    // pafta başlığında KALIP geçen planlar varsa yalnız onları al (kolon aplikasyonu, merdiven detayı vb. dışarıda)
    const n0 = plans.length;
    if (plans.some(p => p.title)) plans = plans.filter(p => p.title);
    // aynı planın kopyaları (kalıp + donatı paftası) ya da aynı başlığa düşen iki küme: birini tut
    const bySig = {};
    plans.forEach(p => { const k = p.title ? 'T' + tx.indexOf(p.title) : p.sig; const o = bySig[k]; if (!o || p.dTitle < o.dTitle) bySig[k] = p; });
    plans = Object.values(bySig);
    const bySig2 = {};
    plans.forEach(p => { const o = bySig2[p.sig]; if (!o || p.dTitle < o.dTitle) bySig2[p.sig] = p; });
    plans = Object.values(bySig2);
    const dropped = n0 - plans.length;
    // temel planında kolon/perde etiketleri filiz gösterimidir: üstteki katta sayılır
    plans.forEach(pl => { pl.temel = !!(pl.title && /TEMEL/.test(pl.title.s)) || pl.els.some(e => e.foot); if (pl.temel) pl.els = pl.els.filter(e => e.foot || e.k === 'slab'); else pl.els = pl.els.filter(e => !e.foot); });
    plans = plans.filter(pl => pl.els.length);
    // aynı plan içinde aynı konumda yinelenen etiket
    plans.forEach(pl => { const s = new Set(); pl.els = pl.els.filter(e => { const k = e.k + e.name + '@' + Math.round(e.p.x * 5) + ',' + Math.round(e.p.y * 5); if (s.has(k)) return false; s.add(k); return true; }); });

    // ---- kat yüksekliği: kot farkından ----
    const colKots = new Set();
    tx.forEach(o => { if (isColL(o.t.layer)) { const v = kotVal(o.s); if (v !== null) colKots.add(v); } });
    plans.forEach(p => { if (p.kot !== null) colKots.add(p.kot); });
    const ks = [...colKots].sort((a, b) => a - b);
    plans.forEach(p => {
      if (p.kot === null) return;
      const lower = ks.filter(k => k < p.kot - 0.5);
      if (lower.length) { p.H = +(p.kot - lower[lower.length - 1]).toFixed(3); p.Hsrc = `kot farkı ${fmtK(lower[lower.length - 1])} → ${fmtK(p.kot)}`; p.kotAlt = lower[lower.length - 1]; }
    });
    plans.sort((a, b) => (a.kot ?? 1e9) - (b.kot ?? 1e9) || a.box.x0 - b.box.x0);

    // ---- geometri ----
    const segsOf = (box, test) => {
      const out = [];
      const inside = q => q.x >= box.x0 - 3 && q.x <= box.x1 + 3 && q.y >= box.y0 - 3 && q.y <= box.y1 + 3;
      for (const p of prims) {
        if (!test(p.layer)) continue;
        if (p.t === 'seg') { if (inside(p.a) || inside(p.b)) out.push({ a: p.a, b: p.b }); }
        else if (p.t === 'poly' && p.pts && p.pts.length >= 2 && inside(p.pts[0])) {
          for (let i = 0; i + 1 < p.pts.length; i++) out.push({ a: p.pts[i], b: p.pts[i + 1] });
          if (p.closed) out.push({ a: p.pts[p.pts.length - 1], b: p.pts[0] });
        }
      }
      return out;
    };
    plans.forEach(pl => {
      const bsegs = segsOf(pl.box, pl.temel ? isFootL : isBeamL);
      // kiriş boyu: kiriş kenar çizgilerini, aynı doğrultudaki en yakın (öndeki) etikete dağıt; boy = kenarlar toplamı / 2
      const beams = pl.els.filter(e => e.k === 'beam');
      beams.forEach(bm => { const ang = bm.rot * Math.PI / 180; bm.u = { x: Math.cos(ang), y: Math.sin(ang) }; bm.sum = 0; bm.nseg = 0; });
      for (const s of bsegs) {
        const L = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y); if (L < 0.05) continue;
        const dx = (s.b.x - s.a.x) / L, dy = (s.b.y - s.a.y) / L;
        const mx = (s.a.x + s.b.x) / 2, my = (s.a.y + s.b.y) / 2;
        let best = null;
        for (const bm of beams) {
          const ux = bm.u.x, uy = bm.u.y;
          if (Math.abs(dx * ux + dy * uy) < 0.985) continue;
          const off = -(mx - bm.p.x) * uy + (my - bm.p.y) * ux;
          if (Math.abs(off) > bm.b + 0.06) continue;
          const t = (mx - bm.p.x) * ux + (my - bm.p.y) * uy; // segment ortası, etiketten ileride mi
          const sc = t >= -0.35 ? t : 1e3 - t;
          if (!best || sc < best.sc) best = { bm, sc };
        }
        if (best) { best.bm.sum += L; best.bm.nseg++; }
      }
      beams.forEach(bm => {
        if (bm.nseg >= 2) { bm.L = bm.sum / 2; bm.Lsrc = 'kenar çizgileri'; }
        else {
          let best = null;
          for (const s of bsegs) {
            const L = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y); if (L < 0.5) continue;
            if (Math.abs(((s.b.x - s.a.x) * bm.u.x + (s.b.y - s.a.y) * bm.u.y) / L) < 0.985) continue;
            const d = distSeg(bm.p, s.a, s.b); if (d > Math.max(1.0, bm.h * 2.5)) continue;
            if (!best || L > best.L) best = { L };
          }
          bm.L = best ? best.L : null; bm.Lsrc = best ? 'yakın çizgi' : null; bm.doubt = true;
        }
        delete bm.u;
      });
      // temel planı: temel çizgilerinin çevrelediği alan (iç boşluklar düşülür) × temel yüksekliği
      if (pl.temel) {
        const seen = new Set(), fs = [];
        const kk = q => Math.round(q.x * 200) + ',' + Math.round(q.y * 200);
        for (const s of bsegs) { const a = kk(s.a), b = kk(s.b); if (a === b) continue; const key = a < b ? a + '|' + b : b + '|' + a; if (seen.has(key)) continue; seen.add(key); fs.push(s); }
        const F = facesFromSegments(fs, { tol: 0.005, gap: 0.03, cell: 2 }).faces.filter(f => f.area > 0.05);
        if (F.length) {
          F.forEach(f => { f.bb = bbox(f.pts); f.ip = interiorPoint(f.pts); });
          const outer = F.reduce((a, b) => (b.area > a.area ? b : a));
          const ins = (g, f) => g !== f && g.area < f.area && g.bb.x0 >= f.bb.x0 - 1e-6 && g.bb.x1 <= f.bb.x1 + 1e-6 && g.bb.y0 >= f.bb.y0 - 1e-6 && g.bb.y1 <= f.bb.y1 + 1e-6 && g.ip && inPoly(g.ip, f.pts);
          const inner = F.filter(g => ins(g, outer));
          const holes = inner.filter(g => !inner.some(h => h !== g && ins(g, h)));
          const per = fs.reduce((x, s) => x + Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y), 0);
          const hs = pl.els.filter(e => e.foot).map(e => e.h).sort((a, b) => a - b);
          pl.footing = { A: outer.area - holes.reduce((x, g) => x + g.area, 0), P: per, h: hs[Math.floor(hs.length / 2)], holes: holes.length, names: pl.els.filter(e => e.foot).map(e => e.name) };
        }
      }
      // döşeme alanı: kiriş + kolon + döşeme + perde çizgilerinden oluşan kapalı bölge
      const slabs = pl.els.filter(e => e.k === 'slab');
      if (slabs.length) {
        const ssegs = segsOf(pl.box, l => isBeamL(l) || isColL(l) || /DOSEME|SLAB|BOSLUK|OPENING/.test(norm(l)) && !/LGP|DONATI|REBAR|DETAY/.test(norm(l)));
        const F = facesFromSegments(ssegs, { tol: 0.005, gap: 0.03, cell: 2 }).faces.filter(f => f.area >= 0.3 && f.area <= 400);
        const ip = F.map(f => interiorPoint(f.pts));
        F.forEach((f, k) => { f.bb = bbox(f.pts); f.ip = ip[k]; });
        const insideF = (g, f) => g !== f && g.area < f.area && g.bb.x0 >= f.bb.x0 - 1e-6 && g.bb.x1 <= f.bb.x1 + 1e-6 && g.bb.y0 >= f.bb.y0 - 1e-6 && g.bb.y1 <= f.bb.y1 + 1e-6 && g.ip && inPoly(g.ip, f.pts);
        const net = f => {
          if (f.net !== undefined) return f.net;
          const inner = F.filter(g => insideF(g, f));
          const top = inner.filter(g => !inner.some(h => h !== g && insideF(g, h)));
          f.holes = top.length;
          return (f.net = f.area - top.reduce((x, g) => x + g.area, 0));
        };
        slabs.forEach(s => {
          let best = null;
          for (const f of F) { if (s.p.x < f.bb.x0 || s.p.x > f.bb.x1 || s.p.y < f.bb.y0 || s.p.y > f.bb.y1) continue; if (!inPoly(s.p, f.pts)) continue; if (!best || f.area < best.area) best = f; }
          if (!best) { // yazı döşemenin hemen dışında kalmış olabilir
            let bd = 1.0;
            for (const f of F) { if (s.p.x < f.bb.x0 - 1 || s.p.x > f.bb.x1 + 1 || s.p.y < f.bb.y0 - 1 || s.p.y > f.bb.y1 + 1) continue; const d = distToBoundary(s.p, f.pts); if (d < bd || (d === bd && best && f.area < best.area)) { bd = d; best = f; } }
            if (best) s.near = true;
          }
          if (!best) { s.A = null; return; }
          s.face = best; s.A = net(best); s.pts = best.pts; s.ring = best.holes > 0;
        });
        // aynı bölgeye düşen etiketler (ör. bina çevresindeki saçak/konsol halkası): alan bir kez sayılır
        const byFace = new Map();
        slabs.forEach(s => { if (!s.face) return; const a = byFace.get(s.face) || []; a.push(s); byFace.set(s.face, a); });
        for (const [f, arr] of byFace) if (arr.length > 1) {
          const tot = f.net, names = arr.map(x => x.name).join(', ');
          arr.forEach((x, k) => { x.shared = names; x.Ashare = k === 0 ? tot : 0; });
        }
        slabs.forEach(s => { delete s.face; });
      }
    });
    plans.forEach((p, i) => { p.id = i; p.els.forEach(e => { e.pi = i; }); });
    const flat = k => [].concat(...plans.map(p => p.els.filter(e => e.k === k)));
    return { plans, cols: flat('col'), beams: flat('beam'), slabs: flat('slab'), n: plans.reduce((s, p) => s + p.els.length, 0), dropped };
  }

  // Kurallar (STA4-CAD keşif özetiyle karşılaştırılarak seçildi):
  //  kolon/perde beton = kesit × kat yüksekliği (H), kalıp = çevre × (H − döşeme kalınlığı)
  //  kiriş beton = b × h × net boy, kalıp = (b + 2(h − t)) × net boy  (net boy: kolon yüzleri arası, çizgiden)
  //  döşeme kalıp = kirişler arası net alan, beton = alan × kalınlık
  //  temel beton = temel alanı × yükseklik, kalıp = çevre × yükseklik (iki yan yüz)
  function computeKalip(kal, Hdef, tDef) {
    const rows = [], katlar = [];
    if (!kal || !kal.n) return { rows, totals: [], katlar };
    const grp = (arr, f) => { const g = new Map(); arr.forEach(o => { const k = f(o); if (!g.has(k)) g.set(k, []); g.get(k).push(o); }); return Array.from(g.values()); };
    const cm = v => Math.round(v * 100);
    kal.plans.forEach((pl, pi) => {
      const kat = pl.name ? titleCase(pl.name.replace(/\s*KALIP( VE DONATI)?( PLANI)?/i, '').replace(/\s*APL[İI]KASYON( PLANI)?/i, '').trim()) || pl.name : (kal.plans.length > 1 ? 'Plan ' + (pi + 1) : 'Kalıp planı');
      const H = pl.H > 0 ? pl.H : Hdef, Hsrc = pl.H > 0 ? pl.Hsrc : 'girilen kat yüksekliği';
      const ts = pl.els.filter(e => e.k === 'slab').map(e => e.t), tc = {};
      ts.forEach(t => { tc[t] = (tc[t] || 0) + 1; });
      const t = ts.length ? +Object.entries(tc).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0] : tDef;
      const hn = Math.max(0, H - t);
      const base = { kat, pi };
      const cols = pl.els.filter(e => e.k === 'col');
      grp(cols, c => (/^P/.test(c.pre) ? 'P' : 'S') + (c.fromPoly ? c.name : cm(c.b) + '/' + cm(c.h))).forEach(cs => {
        const c = cs[0], n = cs.length, perde = /^P/.test(c.pre);
        const A = c.A || c.b * c.h, P = c.P || 2 * (c.b + c.h);
        rows.push(Object.assign({ tip: perde ? 'Perde' : 'Kolon', ad: cs.map(x => x.name).slice(0, 6).join(', ') + (n > 6 ? ` … (${n})` : ''), olcu: c.fromPoly ? `${cm(c.b)}/${cm(c.h)} cm (çizimden)` : `${cm(c.b)}/${cm(c.h)} cm`, adet: n, boy: H,
          beton: n * A * H, kalip: n * P * hn, doubt: !(H > 0), not: `beton: kesit × ${fmt(H)} m; kalıp: çevre × ${fmt(hn)} m` }, base));
      });
      pl.els.filter(e => e.k === 'beam' && !e.foot).forEach(b => {
        const net = Math.max(0, b.h - t);
        rows.push(Object.assign({ tip: 'Kiriş', ad: b.name, olcu: `${cm(b.b)}/${cm(b.h)} cm`, adet: 1, boy: b.L,
          beton: b.L ? b.b * b.h * b.L : undefined, kalip: b.L ? (b.b + 2 * net) * b.L : undefined,
          doubt: !b.L || b.doubt, not: b.L ? (b.doubt ? 'boy yakındaki çizgiden tahmin, kontrol edin' : 'net boy kiriş kenar çizgilerinden') : 'kiriş çizgisi bulunamadı' }, base));
      });
      const seenShare = new Set();
      pl.els.filter(e => e.k === 'slab').forEach(s => {
        if (s.shared) {
          if (seenShare.has(s.shared)) return; seenShare.add(s.shared);
          const grpS = pl.els.filter(e => e.k === 'slab' && e.shared === s.shared), tt = grpS.map(e => e.t), tcs = {};
          tt.forEach(x => { tcs[x] = (tcs[x] || 0) + 1; });
          const tg = +Object.entries(tcs).sort((a, b) => b[1] - a[1])[0][0];
          rows.push(Object.assign({ tip: 'Döşeme', ad: s.shared, olcu: `h = ${[...new Set(tt.map(cm))].join('/')} cm`, adet: grpS.length, alan: s.A,
            beton: s.A * tg, kalip: s.A, not: `aralarında ayırıcı çizgi olmayan ${grpS.length} döşeme tek bölge olarak ölçüldü (alan bir kez sayıldı), beton ${cm(tg)} cm ile` }, base));
          return;
        }
        rows.push(Object.assign({ tip: 'Döşeme', ad: s.name, olcu: `h = ${cm(s.t)} cm`, adet: 1, alan: s.A,
          beton: s.A ? s.A * s.t : undefined, kalip: s.A ? s.A : undefined, doubt: !s.A || s.near, not: s.A ? (s.near ? 'yazı döşeme sınırının dışında; en yakın bölge alındı' : 'net alan, kirişler arası') : 'döşemenin kapalı sınırı bulunamadı' }, base));
      });
      if (pl.footing) {
        const f = pl.footing;
        rows.push(Object.assign({ tip: 'Temel', ad: f.names.slice(0, 8).join(', ') + (f.names.length > 8 ? ' …' : ''), olcu: `h = ${cm(f.h)} cm`, adet: 1, alan: f.A,
          beton: f.A * f.h, kalip: f.P * f.h, not: `temel alanı ${fmt(f.A)} m² (${f.holes} iç boşluk düşüldü), çevre ${fmt(f.P)} m` }, base));
      } else pl.els.filter(e => e.k === 'beam' && e.foot).forEach(b => {
        rows.push(Object.assign({ tip: 'Temel', ad: b.name, olcu: `${cm(b.b)}/${cm(b.h)} cm`, adet: 1, boy: b.L,
          beton: b.L ? b.b * b.h * b.L : undefined, kalip: b.L ? 2 * b.h * b.L : undefined, doubt: !b.L, not: 'temel kirişi; kalıp iki yan yüz' }, base));
      });
      const rs = rows.filter(r => r.pi === pi);
      katlar.push({ kat, pi, kot: pl.kot, H, Hsrc, t, temel: !!pl.temel, beton: rs.reduce((x, r) => x + (r.beton || 0), 0), kalip: rs.reduce((x, r) => x + (r.kalip || 0), 0),
        tipler: ['Temel', 'Kolon', 'Perde', 'Kiriş', 'Döşeme'].map(tip => { const q = rs.filter(r => r.tip === tip); return q.length ? { tip, beton: q.reduce((x, r) => x + (r.beton || 0), 0), kalip: q.reduce((x, r) => x + (r.kalip || 0), 0) } : null; }).filter(Boolean) });
    });
    katlar.sort((a, b) => (b.temel - a.temel) || ((a.kot ?? 1e9) - (b.kot ?? 1e9)));
    const totals = ['Temel', 'Kolon', 'Perde', 'Kiriş', 'Döşeme'].map(tip => {
      const rs = rows.filter(r => r.tip === tip);
      return { tip, adet: rs.reduce((s, r) => s + r.adet, 0), beton: rs.reduce((s, r) => s + (r.beton || 0), 0), kalip: rs.reduce((s, r) => s + (r.kalip || 0), 0), eksik: rs.filter(r => r.beton === undefined).length };
    }).filter(t => t.adet);
    return { rows, totals, katlar, dropped: kal.dropped || 0 };
  }

  function projectChecks(texts, prims, rooms, plans) {
    const out = { axes: [], axisIssues: [], codeIssues: [], areaIssues: [], dimIssues: [], summary: [] };
    if (!plans || !plans.length) return out;
    // aks balonları: AKS katmanında kısa yazı + yakında daire
    const circles = prims.filter(p => p.t === 'circle' && /AKS|GRID/.test(norm(p.layer)) && p.r >= 0.1 && p.r <= 1.5);
    const bubbles = texts.filter(t => /AKS|GRID/.test(norm(t.layer)) && /^[A-Z0-9]{1,3}'?$/.test(norm(String(t.text).trim())))
      .filter(t => !circles.length || circles.some(c => Math.hypot(c.c.x - t.p.x, c.c.y - t.p.y) <= c.r * 1.3));
    plans.forEach(pl => {
      const b = pl.bbox, m = Math.max(12, (b.x1 - b.x0) * 0.4);
      const bs = bubbles.filter(t => t.p.x >= b.x0 - m && t.p.x <= b.x1 + m && t.p.y >= b.y0 - m && t.p.y <= b.y1 + m);
      const groups = {};
      bs.forEach(t => { const n = norm(String(t.text).trim()); (groups[n] = groups[n] || []).push(t.p); });
      // her ad için: balonlar bir doğru üzerindeyse (aynı x ya da aynı y) tek aks
      const axes = [], dupNames = [];
      for (const [n, ps] of Object.entries(groups)) {
        const xs = ps.map(p => p.x), ys = ps.map(p => p.y);
        const dx = Math.max(...xs) - Math.min(...xs), dy = Math.max(...ys) - Math.min(...ys);
        if (ps.length >= 2 && dx > 0.05 && dy > 0.05) {
          // aynı ad iki farklı aksta
          const vert = /^\d/.test(n);
          const vals = [...new Set((vert ? xs : ys).map(v => +v.toFixed(2)))];
          if (vals.length > 1) dupNames.push(n);
          vals.forEach(v => axes.push({ name: n, dir: vert ? 'x' : 'y', pos: v }));
        } else axes.push({ name: n, dir: dx >= dy && ps.length >= 2 ? 'y' : (ps.length >= 2 ? 'x' : (/^\d/.test(n) ? 'x' : 'y')), pos: dx >= dy && ps.length >= 2 ? ys.reduce((a, c) => a + c, 0) / ys.length : xs.reduce((a, c) => a + c, 0) / xs.length });
      }
      const xAx = axes.filter(a => a.dir === 'x').sort((a, c) => a.pos - c.pos), yAx = axes.filter(a => a.dir === 'y').sort((a, c) => c.pos - a.pos);
      pl.axes = { x: xAx.map(a => ({ name: a.name, pos: a.pos })), y: yAx.map(a => ({ name: a.name, pos: a.pos })) };
      // sıra kontrolü: 1,2,3… ve A,B,C…
      const seqCheck = (list, label) => {
        const nm = list.map(a => a.name);
        const isNum = nm.every(x => /^\d+$/.test(x)), isLet = nm.every(x => /^[A-Z]'?$/.test(x));
        if (!isNum && !isLet) return;
        const keyf = x => isNum ? +x : x.charCodeAt(0);
        for (let i = 1; i < nm.length; i++) if (keyf(nm[i]) <= keyf(nm[i - 1]) && nm[i] !== nm[i - 1]) { out.axisIssues.push({ plan: pl.name, text: `${pl.name}: ${label} akslar sırasız: ${nm.join(', ')}.` }); return; }
        const miss = [];
        for (let i = 1; i < nm.length; i++) for (let k = keyf(nm[i - 1]) + 1; k < keyf(nm[i]); k++) miss.push(isNum ? String(k) : String.fromCharCode(k));
        if (miss.length) out.axisIssues.push({ plan: pl.name, text: `${pl.name}: ${label} akslarda atlanan ad var: ${miss.join(', ')} (${nm.join(', ')}).` });
      };
      const dupIn = list => dupNames.filter(n => list.filter(a => a.name === n).length > 1);
      [[xAx, 'düşey'], [yAx, 'yatay']].forEach(([list, label]) => {
        const d = dupIn(list);
        if (d.length) out.axisIssues.push({ plan: pl.name, text: `${pl.name}: ${d.map(n => '"' + n + '"').join(', ')} adı iki ayrı ${label} aksta kullanılmış (sıra: ${list.map(a => a.name).join(', ')}).` });
        else seqCheck(list, label);
      });
    });
    // katlar arası aks aralığı karşılaştırması
    const ref = plans.find(pl => pl.axes && (pl.axes.x.length + pl.axes.y.length) >= 2);
    if (ref) {
      const spacing = (list, i) => Math.abs(list[i].pos - list[i - 1].pos);
      plans.forEach(pl => {
        if (pl === ref || !pl.axes) return;
        ['x', 'y'].forEach(d => {
          const A = ref.axes[d], B = pl.axes[d];
          if (!A.length || !B.length) return;
          const an = A.map(a => a.name).join(','), bn = B.map(a => a.name).join(',');
          if (an !== bn) { out.axisIssues.push({ plan: pl.name, text: `${pl.name} ile ${ref.name} aks adları farklı: ${bn} / ${an}.` }); return; }
          for (let i = 1; i < A.length; i++) {
            const da = spacing(A, i), db = spacing(B, i);
            if (Math.abs(da - db) > 0.02) out.axisIssues.push({ plan: pl.name, text: `${A[i - 1].name}–${A[i].name} aks aralığı ${ref.name} paftasında ${fmt(da)} m, ${pl.name} paftasında ${fmt(db)} m.` });
          }
        });
      });
      const sum = plans.filter(pl => pl.axes && pl.axes.x.length).map(pl => pl.name).join(', ');
      if (sum) {
        const fmtList = list => list.map((a, i) => i ? `${fmt(Math.abs(a.pos - list[i - 1].pos))} ${a.name}` : a.name).join(' – ');
        out.summary.push(`Akslar (${sum}): düşey ${fmtList(ref.axes.x)}; yatay ${fmtList(ref.axes.y)}.`);
      }
    }
    // aynı mahal numaraları iki ayrı planda: plan iki kez çizilmiş olabilir (ör. 1/50 ve 1/100 kopyası), odalar iki kez sayılır
    { const byPlan = plans.map(pl => ({ pl, codes: new Set(rooms.filter(r => r.plan === pl.id && r.code).map(r => r.code)) })).filter(x => x.codes.size >= 3);
      for (let i = 0; i < byPlan.length; i++) for (let j = i + 1; j < byPlan.length; j++) {
        const A = byPlan[i], B = byPlan[j], ort = [...A.codes].filter(c => B.codes.has(c));
        if (ort.length >= 3 && ort.length >= 0.5 * Math.min(A.codes.size, B.codes.size))
          out.codeIssues.push(`"${A.pl.name}" ile "${B.pl.name}" planlarında ${ort.length} mahal numarası ortak (${ort.slice(0, 5).join(', ')}${ort.length > 5 ? ' …' : ''}). Aynı kat iki kez çizilmiş olabilir; öyleyse fazla olan planın odalarını "Hesaba kat" kutusundan çıkarın, yoksa iki kez sayılır.`);
      } }
    // mahal numaraları: her katta aynı numara bir kez; ön ek kat ile uyumlu
    plans.forEach(pl => {
      const rs = rooms.filter(r => r.plan === pl.id && r.code);
      const seen = {};
      rs.forEach(r => { seen[r.code] = (seen[r.code] || 0) + 1; });
      Object.entries(seen).filter(([, n]) => n > 1).forEach(([c, n]) => out.codeIssues.push(`${pl.name}: ${c} numarası ${n} odada kullanılmış.`));
      const wrong = rs.filter(r => pl.prefix && !r.code.startsWith(pl.prefix));
      if (wrong.length) out.codeIssues.push(`${pl.name}: ${wrong.map(r => r.code).join(', ')} numarası bu katın ön ekiyle (${pl.prefix}-) başlamıyor.`);
      // sırada atlanan numara
      const nums = rs.map(r => +((r.code.match(/(\d+)[A-Z]?$/) || [])[1])).filter(n => n > 0).sort((a, c) => a - c);
      const miss = [];
      for (let i = 1; i < nums.length; i++) for (let k = nums[i - 1] + 1; k < nums[i]; k++) miss.push(k);
      if (miss.length && miss.length <= 6) {
        const desc = miss.map(k => {
          const code = (pl.prefix ? pl.prefix + '-' : '') + String(k).padStart(2, '0');
          const b = pl.bbox;
          const ct = texts.find(t => norm(String(t.text).trim()) === norm(code) && t.p.x >= b.x0 - 5 && t.p.x <= b.x1 + 5 && t.p.y >= b.y0 - 8 && t.p.y <= b.y1 + 5);
          if (!ct) return code + ' (yazısı da yok)';
          const nt = texts.find(t => t !== ct && t.layer === ct.layer && Math.abs(t.p.x - ct.p.x) < 0.6 && ct.p.y - t.p.y > 0.02 && ct.p.y - t.p.y < 0.6);
          return code + (nt ? ' ' + String(nt.text).split('\n')[0].trim() : '') + ' (yazısı var, kapalı oda sınırı çizilmemiş)';
        });
        out.codeIssues.push(`${pl.name}: alanı hesaplanamayan mahal: ${desc.join(', ')}.`);
      }
    });
    // yazılı alan ile hesaplanan alan
    rooms.forEach(r => {
      if (r.drawnArea && Math.abs(r.drawnArea - r.area) / r.area > 0.03) out.areaIssues.push(`${r.autoName}: çizimde ${fmt(r.drawnArea)} m², hesaplanan ${fmt(r.area)} m².`);
    });
    const okA = rooms.filter(r => r.drawnArea && Math.abs(r.drawnArea - r.area) / r.area <= 0.03).length;
    const withA = rooms.filter(r => r.drawnArea).length;
    if (withA) out.summary.push(`Oda alanları: ${withA} odada alan yazısı var, ${okA} tanesi hesapla %3 içinde tutuyor.`);
    // ölçü çizgileri: elle değiştirilmiş ölçü yazıları
    const dims = prims.filter(p => p.t === 'dim' && p.measure > 0 && p.text && /\d/.test(p.text) && !/<>/.test(p.text));
    dims.forEach(d => {
      const v = parseFloat(String(d.text).replace(/\\[A-Za-z][^;]*;|[{}]/g, '').replace(',', '.'));
      if (!Number.isFinite(v)) return;
      // yazı cm ya da m olabilir: ölçüyle en yakın birimi seç
      const cands = [v, v / 100, v / 1000].map(x => Math.abs(x - d.measure));
      const diff = Math.min(...cands);
      if (diff > 0.02 && diff / d.measure > 0.005) {
        const pl = plans.find(q => d.p && d.p.x >= q.bbox.x0 - 5 && d.p.x <= q.bbox.x1 + 5 && d.p.y >= q.bbox.y0 - 5 && d.p.y <= q.bbox.y1 + 5);
        if (pl) out.dimIssues.push(`${pl.name}: ölçü yazısı "${d.text}" ama çizgi ${fmt(d.measure)} m ölçüyor.`);
      }
    });
    return out;
  }

  // ---------------- metraj hesabı ----------------
  /**
   * settings: { H, doorH, winH, roles, rooms: {key:{name,h,off}}, itemMove: {} }
   * Dönüş: { rooms:[{key,name,h,rows:[{kalem,m2,mtul,m3,adet,doubt,why,group}]...}], outside:{rows}, totals:[...] }
   */

  // ---------------- duvar örgüsü: duvar katmanındaki paralel çizgi çiftleri ----------------
  const CONCRETE_RX = /KOLON|COLUMN|COLS|PERDE|BETONARME|(^|[^A-Z])BETON|S-COL|ISTINAT|WASH|TARAMA|HATCH/;
  function wallMaterial(layer) {
    const n = norm(layer);
    if (/GAZBETON|GAZ BETON|YTONG|AAC/.test(n)) return 'Gazbeton';
    if (/BIMS|BIMSBLOK|PERLIT/.test(n)) return 'Bims blok';
    if (/BRIKET/.test(n)) return 'Briket';
    if (/TUGLA|BRICK/.test(n)) return 'Tuğla';
    if (/ALCIPAN|ALCI PANEL|GYPSUM|BOLME/.test(n)) return 'Alçıpan bölme';
    return '';
  }
  /**
   * Duvar katmanlarındaki (beton dışı) paralel çizgi çiftlerinden duvar parçaları.
   * Kalınlık 7–45 cm arası; bir çizginin aynı yandaki en yakın eşi alınır (üçlü çizgide iki kez sayılmaz).
   * Dönen parça: { a, b (orta çizgi uçları), len, t (m, 0,5 cm'e yuvarlı), layer, plan }
   */
  function wallPieces(prims, roleOf, plans) {
    const segs = [];
    for (const p of prims) {
      if (roleOf(p.layer) !== 'wall' || p.t === 'text' || p.t === 'dim' || p.t === 'hatch' || p.t === 'circle') continue;
      if (CONCRETE_RX.test(norm(p.layer))) continue;
      const add = (a, b) => { const L = Math.hypot(b.x - a.x, b.y - a.y); if (L >= 0.05) segs.push({ a, b, L, ux: (b.x - a.x) / L, uy: (b.y - a.y) / L, layer: p.layer, cov: [[], []] }); };
      if (p.t === 'seg') add(p.a, p.b);
      else if (p.pts && p.pts.length > 1 && !p.r) { const a = p.pts; for (let i = 1; i < a.length; i++) add(a[i - 1], a[i]); if (p.closed && a.length > 2) add(a[a.length - 1], a[0]); }
      if (segs.length > 200000) break;
    }
    // yöne göre kova (1°), kova içinde dik ofsete göre sırala
    const buckets = new Map();
    segs.forEach((s, i) => {
      let ang = Math.atan2(s.uy, s.ux); if (ang < 0) ang += Math.PI; if (ang >= Math.PI - 1e-9) ang -= Math.PI;
      // yönü kovaya göre sabitle (ters çizilmiş çizgi aynı yönde sayılsın)
      if (Math.atan2(s.uy, s.ux) < 0 || Math.atan2(s.uy, s.ux) >= Math.PI - 1e-9) { const t = s.a; s.a = s.b; s.b = t; s.ux = -s.ux; s.uy = -s.uy; }
      const k = Math.round(ang * 180 / Math.PI) % 180;
      s.off = -s.a.x * s.uy + s.a.y * s.ux; // dik ofset
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(i);
    });
    const cand = [];
    const MAXT = 0.45, MINT = 0.07;
    buckets.forEach((idx, k) => {
      const near = idx.concat(buckets.get((k + 1) % 180) || [], buckets.get((k + 179) % 180) || []);
      const arr = near.map(i => segs[i]);
      const own = idx.map(i => segs[i]).sort((a, b) => a.off - b.off);
      arr.sort((a, b) => a.off - b.off);
      for (const s of own) {
        // ikili arama: ofset aralığı [s.off+MINT, s.off+MAXT]
        let lo = 0, hi = arr.length;
        while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m].off < s.off + MINT - 1e-6) lo = m + 1; else hi = m; }
        for (let j = lo; j < arr.length && arr[j].off <= s.off + MAXT; j++) {
          const q = arr[j];
          if (q === s || Math.abs(s.ux * q.uy - s.uy * q.ux) > 0.012) continue;
          const d1 = (q.a.x - s.a.x) * -s.uy + (q.a.y - s.a.y) * s.ux, d2 = (q.b.x - s.a.x) * -s.uy + (q.b.y - s.a.y) * s.ux;
          if (Math.abs(d1 - d2) > 0.01 || d1 < MINT || d1 > MAXT) continue;
          const t1 = (q.a.x - s.a.x) * s.ux + (q.a.y - s.a.y) * s.uy, t2 = (q.b.x - s.a.x) * s.ux + (q.b.y - s.a.y) * s.uy;
          const o0 = Math.max(0, Math.min(t1, t2)), o1 = Math.min(s.L, Math.max(t1, t2));
          if (o1 - o0 < 0.05) continue;
          cand.push({ s, q, d: (d1 + d2) / 2, o0, o1 });
        }
      }
    });
    cand.sort((x, y) => x.d - y.d);
    const sub = (iv, list) => { // iv=[a,b] eksi list aralıkları
      let parts = [iv];
      for (const [c0, c1] of list) {
        const np = [];
        for (const [a, b] of parts) { if (c1 <= a || c0 >= b) np.push([a, b]); else { if (c0 > a) np.push([a, c0]); if (c1 < b) np.push([c1, b]); } }
        parts = np; if (!parts.length) break;
      }
      return parts.filter(([a, b]) => b - a >= 0.05);
    };
    const pieces = [];
    for (const c of cand) {
      const { s, q, d } = c;
      // s'nin sol yanı (+), q'nun sağ yanı (−); s parametresinden q parametresine geçiş
      const qT = t => { const x = s.a.x + s.ux * t, y = s.a.y + s.uy * t; return (x - q.a.x) * q.ux + (y - q.a.y) * q.uy; };
      const qCovInS = q.cov[1].map(([a, b]) => { const x = s.a.x + 0, tA = (q.a.x + q.ux * a - s.a.x) * s.ux + (q.a.y + q.uy * a - s.a.y) * s.uy, tB = (q.a.x + q.ux * b - s.a.x) * s.ux + (q.a.y + q.uy * b - s.a.y) * s.uy; return [Math.min(tA, tB), Math.max(tA, tB)]; });
      const parts = sub([c.o0, c.o1], s.cov[0].concat(qCovInS));
      for (const [a, b] of parts) {
        s.cov[0].push([a, b]);
        const qa = qT(a), qb = qT(b); q.cov[1].push([Math.min(qa, qb), Math.max(qa, qb)]);
        const nx = -s.uy * d / 2, ny = s.ux * d / 2;
        const A = { x: s.a.x + s.ux * a + nx, y: s.a.y + s.uy * a + ny }, B = { x: s.a.x + s.ux * b + nx, y: s.a.y + s.uy * b + ny };
        pieces.push({ a: A, b: B, len: b - a, t: Math.round(d * 200) / 200, layer: s.layer === q.layer ? s.layer : s.layer + ' / ' + q.layer, mat: wallMaterial(s.layer) || wallMaterial(q.layer) });
      }
    }
    // aynı orta çizgide üst üste binen parçalar (aynı duvar iki katmanda çizilmiş) bir kez sayılır
    pieces.sort((x, y) => y.len - x.len);
    const lines = [];
    const kept = [];
    for (const pc of pieces) {
      const ux = (pc.b.x - pc.a.x) / pc.len, uy = (pc.b.y - pc.a.y) / pc.len, off = -pc.a.x * uy + pc.a.y * ux;
      const ln = lines.find(l => Math.abs(l.ux * uy - l.uy * ux) < 0.012 && Math.abs(l.off - (-pc.a.x * l.uy + pc.a.y * l.ux)) < Math.max(0.03, Math.min(l.t, pc.t) / 3));
      const ta = (pc.a.x * (ln ? ln.ux : ux) + pc.a.y * (ln ? ln.uy : uy)), tb = (pc.b.x * (ln ? ln.ux : ux) + pc.b.y * (ln ? ln.uy : uy));
      const iv = [Math.min(ta, tb), Math.max(ta, tb)];
      if (!ln) { lines.push({ ux, uy, off, t: pc.t, cov: [iv] }); kept.push(pc); continue; }
      const parts = sub(iv, ln.cov);
      const tot = parts.reduce((a, [x, y]) => a + y - x, 0);
      if (tot < 0.05) continue;
      ln.cov.push(iv);
      if (tot < pc.len - 0.01) { pc.lenFull = pc.len; pc.len = tot; pc.part = true; }
      kept.push(pc);
    }
    pieces.length = 0; kept.forEach(pc => pieces.push(pc));
    // köşe: iki duvarın orta çizgileri köşede yarım kalınlık kısa kalır; dik birleşen uçları kesişime uzat
    const ends = [];
    pieces.forEach(pc => { ends.push({ pc, e: 'a' }, { pc, e: 'b' }); });
    const grid = new Map(), G = 0.5, gk = (x, y) => Math.floor(x / G) + ',' + Math.floor(y / G);
    ends.forEach(o => { const p = o.pc[o.e], k = gk(p.x, p.y); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(o); });
    const done = new Set();
    for (const o of ends) {
      if (done.has(o)) continue;
      const p = o.pc[o.e], gx = Math.floor(p.x / G), gy = Math.floor(p.y / G);
      let best = null;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of grid.get((gx + i) + ',' + (gy + j)) || []) {
        if (q.pc === o.pc || done.has(q)) continue;
        const P = q.pc[q.e], d = Math.hypot(P.x - p.x, P.y - p.y);
        if (d > Math.max(o.pc.t, q.pc.t) * 0.8) continue;
        const u1x = (o.pc.b.x - o.pc.a.x) / o.pc.len, u1y = (o.pc.b.y - o.pc.a.y) / o.pc.len, u2x = (q.pc.b.x - q.pc.a.x) / q.pc.len, u2y = (q.pc.b.y - q.pc.a.y) / q.pc.len;
        if (Math.abs(u1x * u2x + u1y * u2y) > 0.2) continue;
        if (!best || d < best.d) best = { q, d, u1x, u1y, u2x, u2y };
      }
      if (!best) continue;
      const { q, u1x, u1y, u2x, u2y } = best, P = q.pc[q.e];
      const den = u1x * u2y - u1y * u2x;
      if (Math.abs(den) < 1e-6) continue;
      const s1 = ((P.x - p.x) * u2y - (P.y - p.y) * u2x) / den, s2 = ((P.x - p.x) * u1y - (P.y - p.y) * u1x) / den;
      const X = { x: p.x + u1x * s1, y: p.y + u1y * s1 };
      const e1 = Math.hypot(X.x - p.x, X.y - p.y), e2 = Math.hypot(X.x - P.x, X.y - P.y);
      // yalnız dışa doğru uzatma (parçayı kısaltma yok), en çok kalınlık kadar
      const out1 = o.e === 'b' ? s1 > 0 : s1 < 0, out2 = q.e === 'b' ? s2 > 0 : s2 < 0;
      if (!out1 || !out2 || e1 > o.pc.t || e2 > q.pc.t) continue;
      o.pc[o.e] = X; o.pc.len += e1; q.pc[q.e] = { x: X.x, y: X.y }; q.pc.len += e2;
      done.add(o); done.add(q);
    }
    // pafta (kat planı) ataması
    pieces.forEach(pc => {
      const m = { x: (pc.a.x + pc.b.x) / 2, y: (pc.a.y + pc.b.y) / 2 };
      const pl = (plans || []).find(p => m.x >= p.bbox.x0 - 1 && m.x <= p.bbox.x1 + 1 && m.y >= p.bbox.y0 - 1 && m.y <= p.bbox.y1 + 1);
      pc.plan = pl ? pl.id : null;
    });
    return pieces;
  }
  /** Bir açıklığı en yakın duvar parçasına bağla: duvar çizgisi açıklıktan geçiyor mu (covered) yoksa kesik mi. */
  function openingOnWall(o, pieces, maxD) {
    let best = null;
    for (const pc of pieces) {
      const dx = pc.b.x - pc.a.x, dy = pc.b.y - pc.a.y, L = pc.len || 1e-9, ux = dx / L, uy = dy / L;
      const t = (o.mid.x - pc.a.x) * ux + (o.mid.y - pc.a.y) * uy;
      const perp = Math.abs((o.mid.x - pc.a.x) * -uy + (o.mid.y - pc.a.y) * ux);
      if (perp > maxD) continue;
      const out = t < 0 ? -t : t > L ? t - L : 0; // parçanın ucundan dışarı taşma
      if (out > o.w / 2 + 0.3) continue;
      const score = perp + out * 2;
      if (!best || score < best.score) best = { pc, score, perp, covered: out === 0 && perp <= pc.t / 2 + 0.06 };
    }
    return best;
  }


  /** Duvar örgüsü: kat planı ve kalınlık başına uzunluk, brüt alan, boşluk düzeltmesi, net alan. */
  // Dış cephe çevresi: oda poligonlarını ızgaraya dök, kapat (dilate+fill+erode), dış sınırı izle.
  function facadeOutline(polys, opt = {}) {
    const c = opt.cell || 0.05, R = opt.R || 0.6, d = opt.d == null ? 0.25 : opt.d;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const P of polys) for (const p of P) { if (p.x < x0) x0 = p.x; if (p.y < y0) y0 = p.y; if (p.x > x1) x1 = p.x; if (p.y > y1) y1 = p.y; }
    if (!(x1 > x0)) return null;
    const pad = R + 2 * c + 0.2; x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
    const nx = Math.ceil((x1 - x0) / c), ny = Math.ceil((y1 - y0) / c);
    if (nx * ny > 2.5e7) return null; // çok büyük
    const N = nx * ny, g = new Uint8Array(N);
    // tarama satırı dolgusu
    for (const P of polys) {
      const n = P.length; if (n < 3) continue;
      let py0 = Infinity, py1 = -Infinity; for (const p of P) { if (p.y < py0) py0 = p.y; if (p.y > py1) py1 = p.y; }
      const j0 = Math.max(0, Math.floor((py0 - y0) / c)), j1 = Math.min(ny - 1, Math.ceil((py1 - y0) / c));
      const xs = [];
      for (let j = j0; j <= j1; j++) {
        const y = y0 + (j + 0.5) * c; xs.length = 0;
        for (let i = 0, k = n - 1; i < n; k = i++) {
          const a = P[k], b = P[i];
          if ((a.y > y) !== (b.y > y)) xs.push(a.x + (y - a.y) * (b.x - a.x) / (b.y - a.y));
        }
        xs.sort((u, v) => u - v);
        for (let q = 0; q + 1 < xs.length; q += 2) {
          const i0 = Math.max(0, Math.round((xs[q] - x0) / c)), i1 = Math.min(nx - 1, Math.round((xs[q + 1] - x0) / c) - 1);
          for (let i = i0; i <= i1; i++) g[j * nx + i] = 1;
        }
      }
    }
    // chamfer uzaklık (hücre cinsinden, 3-4 ağırlık / 3)
    const dist = (src, val) => {
      const D = new Float32Array(N); const INF = 1e9;
      for (let i = 0; i < N; i++) D[i] = src[i] === val ? 0 : INF;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; let v = D[k]; if (!v) continue;
        if (i > 0) v = Math.min(v, D[k - 1] + 1); if (j > 0) { v = Math.min(v, D[k - nx] + 1); if (i > 0) v = Math.min(v, D[k - nx - 1] + 1); if (i < nx - 1) v = Math.min(v, D[k - nx + 1] + 1); } D[k] = v; }
      for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { const k = j * nx + i; let v = D[k]; if (!v) continue;
        if (i < nx - 1) v = Math.min(v, D[k + 1] + 1); if (j < ny - 1) { v = Math.min(v, D[k + nx] + 1); if (i < nx - 1) v = Math.min(v, D[k + nx + 1] + 1); if (i > 0) v = Math.min(v, D[k + nx - 1] + 1); } D[k] = v; }
      return D;
    };
    let D = dist(g, 1);
    const m = new Uint8Array(N); for (let i = 0; i < N; i++) m[i] = D[i] * c <= R ? 1 : 0;
    // delikleri doldur: kenardan dışarıya taşma
    const out = new Uint8Array(N), st = [];
    for (let i = 0; i < nx; i++) { st.push(i, (ny - 1) * nx + i); } for (let j = 0; j < ny; j++) st.push(j * nx, j * nx + nx - 1);
    while (st.length) { const k = st.pop(); if (out[k] || m[k]) continue; out[k] = 1; const i = k % nx, j = (k - i) / nx;
      if (i > 0) st.push(k - 1); if (i < nx - 1) st.push(k + 1); if (j > 0) st.push(k - nx); if (j < ny - 1) st.push(k + nx); }
    D = dist(out, 1); // dışarıya uzaklık
    const f = new Uint8Array(N); for (let i = 0; i < N; i++) f[i] = !out[i] && D[i] * c > (R - d) ? 1 : 0;
    // sınır uzunluğu: bileşen bileşen Moore izleme + Douglas-Peucker
    const seen = new Uint8Array(N); let perim = 0, area = 0; const loops = [];
    const isF = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && f[j * nx + i] === 1;
    const DIR = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i; if (!f[k] || seen[k] || isF(i - 1, j)) continue;
      // bu bileşeni işaretle (taşma)
      const comp = [k]; seen[k] = 1; let cnt = 0;
      while (comp.length) { const q = comp.pop(); cnt++; const a = q % nx, b = (q - a) / nx;
        for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const A = a + u, B = b + v; if (isF(A, B) && !seen[B * nx + A]) { seen[B * nx + A] = 1; comp.push(B * nx + A); } } }
      if (cnt * c * c < 1) continue; // 1 m² altı kırıntı
      // Moore izleme (dış sınır, başlangıç soldaki boş komşu)
      const pts = []; let ci = i, cj = j, bdir = 4; const si = i, sj = j; let guard = 0;
      do {
        pts.push({ x: x0 + (ci + 0.5) * c, y: y0 + (cj + 0.5) * c });
        let found = false;
        for (let t = 0; t < 8; t++) { const dd = (bdir + 1 + t) % 8; const A = ci + DIR[dd][0], B = cj + DIR[dd][1];
          if (isF(A, B)) { bdir = (dd + 4) % 8; ci = A; cj = B; found = true; break; } }
        if (!found) break;
        // geri dönüş yönünü bir önceki boş komşuya ayarla
        bdir = (bdir + 6) % 8 === bdir ? bdir : bdir;
      } while ((ci !== si || cj !== sj) && ++guard < 4 * N);
      const simp = dp(pts, 1.5 * c);
      let L = 0, A2 = 0; for (let q = 0; q < simp.length; q++) { const a = simp[q], b = simp[(q + 1) % simp.length]; L += Math.hypot(b.x - a.x, b.y - a.y); A2 += a.x * b.y - b.x * a.y; }
      perim += L; area += Math.abs(A2) / 2; loops.push(simp);
    }
    return { perim, area, loops };
  }
  function dp(pts, tol) {
    if (pts.length < 4) return pts;
    // kapalı halka: en uzak iki noktadan böl
    let far = 0, fd = -1; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i].x - pts[0].x, pts[i].y - pts[0].y); if (d > fd) { fd = d; far = i; } }
    const rec = (a, b, out) => { let md = -1, mi = -1; const A = pts[a], B = pts[b % pts.length]; const L = Math.hypot(B.x - A.x, B.y - A.y) || 1e-9;
      for (let i = a + 1; i < b; i++) { const P = pts[i % pts.length]; const d = Math.abs((B.x - A.x) * (A.y - P.y) - (A.x - P.x) * (B.y - A.y)) / L; if (d > md) { md = d; mi = i; } }
      if (md > tol) { rec(a, mi, out); rec(mi, b, out); } else out.push(A); };
    const out = []; rec(0, far, out); rec(far, pts.length, out); return out;
  }

  // Dış cephe (yaklaşık): her planda odaların dış sınırı × kat yüksekliği − pencereler − dış kapılar
  function computeFacade(model, settings, planH, doorH, winH) {
    const rooms = model.rooms || [];
    if (!rooms.length || model.mode === 'kalip') return null;
    const plans = (model.plans || []).length ? model.plans : [null];
    const D_EXT = 0.25, out = [];
    const segDist = (p, L) => { let m = Infinity; for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length]; const vx = b.x - a.x, vy = b.y - a.y, l2 = vx * vx + vy * vy; let t = l2 ? ((p.x - a.x) * vx + (p.y - a.y) * vy) / l2 : 0; t = Math.max(0, Math.min(1, t)); m = Math.min(m, Math.hypot(p.x - a.x - vx * t, p.y - a.y - vy * t)); } return m; };
    for (const pl of plans) {
      const rs = rooms.filter(r => !pl || r.plan === pl.id);
      // adı ya da numarası okunmamış kapalı çizgiler (vaziyet, parsel, pafta çerçevesi) bina değildir
      if (!rs.length || !rs.some(r => r.named || r.code || r.drawnArea)) continue;
      const o = facadeOutline(rs.map(r => r.pts), { d: D_EXT });
      if (!o || !(o.perim > 0)) continue;
      const ph = planH(pl), H = ph.H > 0 ? ph.H : 0;
      const keys = new Set(rs.map(r => r.key));
      const near = q => o.loops.some(L => segDist(q, L) < D_EXT + 0.45);
      const wins = (model.windows || []).filter(w => w.rooms && w.rooms.some(k => keys.has(k)) && near(w.mid));
      const doors = (model.doors || []).filter(d => d.rooms && d.rooms.length === 1 && keys.has(d.rooms[0]) && near(d.mid));
      const winA = wins.reduce((a, w) => a + w.w * Math.min(w.h || winH, H || 99), 0);
      const doorA = doors.reduce((a, d) => a + d.w * Math.min(d.h || doorH, H || 99), 0);
      const gross = o.perim * H, net = Math.max(0, gross - winA - doorA);
      const below = pl && Number.isFinite(pl.kot) && pl.kot < -0.5;
      out.push({ id: pl ? pl.id : '', name: pl ? pl.name : 'Çizim', H, Hsrc: ph.src, perim: o.perim, area: o.area, gross, winA, nWin: wins.length, doorA, nDoor: doors.length, net, doubt: below, why: below ? `döşeme kotu ${fmtK(pl.kot)}: dış duvarın toprak altında kalan kısmı cephe değil, su yalıtımı metrajıdır` : '' });
    }
    if (!out.length) return null;
    return { plans: out, d: D_EXT, net: out.filter(p => !p.doubt).reduce((a, p) => a + p.net, 0), perim: out.filter(p => !p.doubt).reduce((a, p) => a + p.perim, 0), netDoubt: out.filter(p => p.doubt).reduce((a, p) => a + p.net, 0), noH: out.some(p => !(p.H > 0)) };
  }

  function computeWalls(model, settings, planH, tSlab, doorH, winH) {
    const W = model.walls || [];
    if (!W.length) return null;
    const plans = (model.plans || []).slice();
    const byPlan = new Map();
    const getP = id => {
      if (!byPlan.has(id)) {
        const pl = plans.find(p => p.id === id) || null;
        const ph = planH(pl);
        const H = ph.H > 0 ? ph.H : 0;
        byPlan.set(id, { id, name: pl ? pl.name : (plans.length ? 'Plan dışı' : 'Çizim'), H, Hsrc: ph.src, h: Math.max(0, H - tSlab), cls: new Map(), out: !!(plans.length && !pl) });
      }
      return byPlan.get(id);
    };
    W.forEach((pc, i) => {
      const P = getP(pc.plan);
      const k = pc.t.toFixed(3);
      if (!P.cls.has(k)) P.cls.set(k, { t: pc.t, len: 0, add: 0, sub: 0, nAdd: 0, nSub: 0, layers: new Map(), mats: new Set() });
      const c = P.cls.get(k);
      c.len += pc.len;
      pc.layer.split(' / ').forEach(l => c.layers.set(l, (c.layers.get(l) || 0) + pc.len));
    });
    const ops = (model.doors || []).map(o => [o, 'door']).concat((model.windows || []).map(o => [o, 'win']));
    for (const [o, kind] of ops) {
      if (o.wall === undefined || o.wall < 0 || !W[o.wall]) continue;
      const pc = W[o.wall], P = getP(pc.plan), c = P.cls.get(pc.t.toFixed(3));
      if (!c || !(P.h > 0)) continue;
      const oh = Math.min(o.h || (kind === 'door' ? doorH : winH), P.h);
      if (o.wallCov) { c.sub += o.w * oh; c.nSub++; } // duvar çizgisi boşluktan geçiyor: boşluğu düş
      else { c.add += o.w * Math.max(0, P.h - oh); c.nAdd++; } // çizgi boşlukta kesik: boşluğun üstü (ve parapeti) eklenir
    }
    const out = [];
    byPlan.forEach(P => {
      const tot = Array.from(P.cls.values()).reduce((a, c) => a + c.len, 0);
      const rows = Array.from(P.cls.values()).sort((a, b) => b.len - a.len).map(c => {
        const gross = c.len * P.h, net = Math.max(0, gross + c.add - c.sub);
        const doubt = c.t > 0.40 || c.t < 0.08 || (c.len < Math.max(3, tot * 0.03));
        const r = { t: c.t, len: c.len, gross, add: c.add, sub: c.sub, nAdd: c.nAdd, nSub: c.nSub, net, doubt, layers: Array.from(c.layers.entries()).sort((a, b) => b[1] - a[1]).map(x => x[0]) , mat: '' }; r.mat = wallMaterial(r.layers[0] || ''); return r;
      });
      out.push({ id: P.id, name: P.name, H: P.H, Hsrc: P.Hsrc, h: P.h, out: P.out, rows, len: tot });
    });
    const po = id => { const i = plans.findIndex(p => p.id === id); return i < 0 ? 1e9 : i; };
    out.sort((a, b) => po(a.id) - po(b.id));
    // kalınlığa göre toplam (plan dışı ve duvar sayılmayan parçalar ayrı)
    const sum = new Map();
    out.forEach(P => { if (P.out) return; P.rows.forEach(r => {
      const k = r.t.toFixed(3) + (r.doubt ? 'd' : '');
      if (!sum.has(k)) sum.set(k, { t: r.t, doubt: r.doubt, len: 0, gross: 0, net: 0, mat: new Set() });
      const s = sum.get(k); s.len += r.len; s.gross += r.gross; s.net += r.net; if (r.mat) r.mat.split(', ').forEach(m => s.mat.add(m));
    }); });
    const totals = Array.from(sum.values()).map(s => Object.assign(s, { mat: Array.from(s.mat).join(', ') })).sort((a, b) => (a.doubt - b.doubt) || b.len - a.len);
    const outLen = out.filter(P => P.out).reduce((a, P) => a + P.len, 0);
    const noH = out.some(P => !P.out && !(P.h > 0));
    return { plans: out, totals, net: totals.filter(t => !t.doubt).reduce((a, t) => a + t.net, 0), netDoubt: totals.filter(t => t.doubt).reduce((a, t) => a + t.net, 0), outLen, noH, tSlab };
  }

  // mahal listesi: kaplama tipine göre toplam (döşeme ve tavan = taban alanı, duvar = net sıva alanı, süpürgelik = mtül)
  function computeMahal(rooms) {
    const inc = rooms.filter(r => !r.off);
    if (!inc.some(r => r.fin && Object.keys(r.fin).length)) return null;
    const out = {};
    // süpürgelik tipi yazılmamışsa süpürgelik odanın döşeme tipiyle gruplanır (genelde aynı malzeme)
    const supDos = !inc.some(r => r.fin && r.fin.supurgelik);
    out.supurgelikKaynak = supDos ? 'doseme' : '';
    for (const k of ['doseme', 'duvar', 'tavan', 'supurgelik']) {
      const m = new Map();
      let eksik = 0;
      for (const r of inc) {
        let tip = r.fin && r.fin[k];
        if (k === 'supurgelik') {
          const sr = r.rows.find(x => x.kalem === 'Süpürgelik');
          if (!sr || !(sr.mtul > 0)) continue;
          if (!tip && supDos) tip = r.fin && r.fin.doseme;
        }
        if (!tip) { if (k !== 'supurgelik') eksik++; continue; }
        const e = m.get(tip) || { tip, adet: 0, m2: 0, mtul: 0, odalar: [] };
        e.adet++;
        e.odalar.push(r.name);
        if (k === 'duvar') e.m2 += r.wallN || 0;
        else if (k === 'supurgelik') { const sr = r.rows.find(x => x.kalem === 'Süpürgelik'); e.mtul += sr ? sr.mtul || 0 : 0; }
        else e.m2 += r.area;
        m.set(tip, e);
      }
      out[k] = [...m.values()].sort((a, b) => String(a.tip).localeCompare(String(b.tip), 'tr', { numeric: true }));
      out[k + 'Eksik'] = eksik;
    }
    return out;
  }

  function compute(model, settings, roles) {
    const H = settings.H;
    const doorH = settings.doorH || 2.1, winH = settings.winH || 1.5;
    const roleOf = l => roles[l] || 'auto';
    const res = { rooms: [], outside: { key: null, name: 'Oda dışında kalanlar', rows: [] }, totals: [] };
    const byKey = {};

    const tSlab = settings.t >= 0 ? settings.t : 0.15;
    const yanak = settings.yanak >= 0 ? settings.yanak : 0.10;
    const planOf = {};
    (model.plans || []).forEach(pl => { pl.rooms.forEach(k => { planOf[k] = pl; }); });
    const planH = pl => {
      if (!pl) return { H, src: 'girilen kat yüksekliği' };
      const o = settings.plans && settings.plans[pl.id];
      if (o && o.H > 0) return { H: o.H, src: 'elle girilen' };
      if (pl.H > 0) return { H: pl.H, src: pl.Hsrc };
      return { H, src: 'girilen kat yüksekliği' };
    };
    // mahal listesinde ıslak hacimlerle aynı duvar tipini taşıyan odalar da ıslak sayılır (ör. temizlik odası)
    const wetName = r => RX.wet.test(norm(r.autoName || ''));
    const wetTip = new Set();
    { const c = {};
      model.rooms.forEach(r => { const t = r.fin && r.fin.duvar; if (!t) return; const e = c[t] || (c[t] = { n: 0, w: 0 }); e.n++; if (wetName(r)) e.w++; });
      Object.entries(c).forEach(([t, e]) => { if (e.w >= 2 && e.w / e.n >= 0.6) wetTip.add(t); }); }
    for (const r of model.rooms) {
      const ov = (settings.rooms && settings.rooms[r.key]) || {};
      const pl = planOf[r.key];
      const ph = planH(pl);
      const Hk = ph.H > 0 ? ph.H : 0;
      const h = ov.h > 0 ? ov.h : Math.max(0, Hk - tSlab);
      const wetT = !wetName(r) && !!(r.fin && r.fin.duvar && wetTip.has(r.fin.duvar));
      const wet = ov.wet !== undefined ? !!ov.wet : (wetName(r) || wetT);
      const doors = model.doors.filter(d => d.rooms.includes(r.key));
      const wins = model.windows.filter(w => w.rooms.includes(r.key));
      const dW = doors.reduce((s2, d) => s2 + d.w, 0);
      const dh = d => Math.min(d.h || doorH, h), wh = w => Math.min(w.h || winH, h);
      const doorA = doors.reduce((s2, d) => s2 + d.w * dh(d), 0);
      const winA = wins.reduce((s2, w) => s2 + w.w * wh(w), 0);
      const yan = yanak > 0 ? doors.reduce((s2, d) => s2 + (2 * dh(d) + d.w) * yanak, 0) + wins.reduce((s2, w) => s2 + (2 * wh(w) + w.w) * yanak, 0) : 0;
      const extra = ov.extraDeduct > 0 ? ov.extraDeduct : 0;
      const wallG = r.perim * h;
      const wallN = Math.max(0, wallG - doorA - winA - extra + yan);
      const rows = [];
      const doubts = [];
      const lst = arr => { const c = {}; arr.forEach(o => { const k = (o.code ? o.code + ' ' : '') + fmt(o.w) + (o.h ? '×' + fmt(o.h) : ''); c[k] = (c[k] || 0) + 1; }); return Object.entries(c).map(([k, n]) => (n > 1 ? n + ' adet ' : '') + k).join(', '); };
      rows.push({ kalem: 'Zemin alanı (döşeme kaplaması)', m2: r.area, group: 'oda' });
      rows.push({ kalem: 'Tavan alanı (tavan sıvası, boyası)', m2: r.area, group: 'oda' });
      rows.push({ kalem: 'Oda çevresi', mtul: r.perim, group: 'oda' });
      rows.push({ kalem: 'Duvar alanı, brüt', m2: wallG, group: 'oda', not: `çevre ${fmt(r.perim)} m × duvar yüksekliği ${fmt(h)} m` });
      if (doors.length || wins.length || extra) {
        const parts = [];
        if (doors.length) parts.push('kapı: ' + lst(doors));
        if (wins.length) parts.push('pencere: ' + lst(wins));
        if (extra) parts.push('elle girilen ' + fmt(extra) + ' m²');
        rows.push({ kalem: 'Boşluk düşümü (kapı, pencere)', m2: -(doorA + winA + extra), group: 'oda', not: parts.join('; ') });
      }
      if (yan > 0) rows.push({ kalem: 'Boşluk yanakları (+)', m2: yan, group: 'oda', not: `${fmt(yanak * 100, 0)} cm yanak derinliği; kapılarda 2 yan + üst, pencerelerde 2 yan + üst` });
      rows.push({ kalem: 'Duvar sıvası (net)', m2: wallN, group: 'oda', strong: true });
      if (wet) rows.push({ kalem: 'Duvar seramiği (ıslak hacim, tam yükseklik)', m2: wallN, group: 'oda', not: 'ıslak hacimde duvar boyası yerine seramik alındı' + (wetT && ov.wet === undefined ? `; mahal listesinde duvar tipi (${r.fin.duvar}) ıslak hacimlerle aynı olduğu için ıslak sayıldı` : '') });
      else rows.push({ kalem: 'Duvar boyası', m2: wallN, group: 'oda' });
      if (wet) { const don = Math.max(0, r.perim - dW) * 0.30;
        rows.push({ kalem: 'Su yalıtımı (ıslak hacim zemini + 30 cm dönüş)', m2: r.area + don, group: 'oda', not: `zemin ${fmt(r.area)} m² + (çevre − kapı genişlikleri) × 0,30 m = ${fmt(don)} m² dönüş; duş bölgesinde duvara daha yükseğe çıkılıyorsa ayrıca ekleyin` }); }
      if (!wet) {
        const sL = Math.max(0, r.perim - dW), supH = settings.supH > 0 ? settings.supH : 0;
        const nt = [dW ? `çevre − kapı genişlikleri (${fmt(dW)} m)` : '', supH ? `m² = mtül × ${fmt(supH)} m süpürgelik yüksekliği; Bayındırlık döşeme kaplaması tariflerinde süpürgelik kaplama alanına eklenir` : ''].filter(Boolean).join(' · ');
        rows.push({ kalem: 'Süpürgelik', mtul: sL, m2: supH ? sL * supH : undefined, group: 'oda', not: nt });
      }
      if (wins.length) rows.push({ kalem: 'Denizlik', mtul: wins.reduce((s2, w) => s2 + w.w, 0), group: 'oda' });
      if (doors.length) rows.push({ kalem: 'Kapı', adet: doors.length, objs: doors, group: 'oda', not: lst(doors) });
      if (wins.length) rows.push({ kalem: 'Pencere', adet: wins.length, objs: wins, group: 'oda', not: lst(wins) });
      rows.push({ kalem: 'Hacim (bilgi)', m3: r.area * h, group: 'oda' });
      if (!(Hk > 0) && !(ov.h > 0)) doubts.push('Kat yüksekliği bilinmiyor; duvar kalemleri hesaplanamadı.');
      const noLbl = model.doors.some(d => d.h) ? doors.filter(d => !d.h).length : 0;
      if (noLbl) doubts.push(`${noLbl} kapının ölçü etiketi bulunamadı; genişlik çizimden, yükseklik varsayılan ${fmt(doorH)} m alındı.`);
      const wDiff = doors.filter(d => d.wDrawn);
      if (wDiff.length) doubts.push(`Kapı etiketi ile çizilen kapı genişliği farklı: ${wDiff.map(d => `${d.code} etikette ${fmt(d.w)} m, çizimde ${fmt(d.wDrawn)} m`).join('; ')}. Etiketteki ölçü kullanıldı.`);
      if (!r.autoName || /^Oda \d+$/.test(r.autoName)) doubts.push('Oda adı çizimde bulunamadı.');
      if (r.multiName) doubts.push(`İçinde birden çok oda adı var (${r.multiName.join(', ')}). Kapı boşluğu kapanmamış ya da iki oda tek sınırla çizilmiş olabilir.`);
      if (r.drawnArea && Math.abs(r.drawnArea - r.area) / r.area > 0.03) doubts.push(`Çizimde ${fmt(r.drawnArea)} m² yazıyor, hesaplanan ${fmt(r.area)} m² (fark %${fmt(Math.abs(r.drawnArea - r.area) / r.area * 100, 1)}).`);
      if (r.openGap) doubts.push(`Oda sınırı çizgisi açık; uçları arasındaki ${fmt(r.openGap * 100, 0)} cm kapatılarak hesaplandı.`);
      if (r.area > 400) doubts.push('Çok büyük bir alan; kat sınırı ya da bina dış hattı olabilir. Oda değilse "hesaba katma" kutusunu kaldırın.');
      const out = { key: r.key, fin: Object.assign({}, r.fin || {}, ov.fin || {}), wallN, name: ov.name || r.autoName, autoName: r.autoName, code: r.code, h, H: Hk, Hsrc: ov.h > 0 ? 'elle girilen duvar yüksekliği' : ph.src, plan: pl ? pl.id : null, planName: pl ? pl.name : '', wet, area: r.area, perim: r.perim, pts: r.pts, rows, doubts, off: !!ov.off, src: r.src, drawnArea: r.drawnArea, doors, wins };
      res.rooms.push(out);
      byKey[r.key] = out;
    }

    // katman kalemleri
    const agg = new Map(); // roomKey|layer|doubt → row
    function addRow(roomKey, layer, q, doubt, why) {
      const unitK = q.m2 !== undefined && q.mtul !== undefined ? 'b' : q.m2 !== undefined ? 'a' : 'l';
      const k = (roomKey || '-') + '|' + layer + '|' + unitK;
      let row = agg.get(k);
      if (!row) { row = { roomKey, layer, kalem: layer, m2: 0, mtul: 0, adet: 0, doubt: false, why: '', not: why || '', group: 'katman', hasM2: false, hasMtul: false }; agg.set(k, row); }
      else if (why && row.not && !row.not.includes(why) && row.not.length < 200) row.not += ' · ' + why;
      else if (why && !row.not) row.not = why;
      if (q.m2 !== undefined) { row.m2 += q.m2; row.hasM2 = true; }
      if (q.mtul !== undefined) { row.mtul += q.mtul; row.hasMtul = true; }
      row.adet++;
    }
    for (const it of model.items) {
      const role = roleOf(it.layer);
      if (settings.onlyExplicit && role === 'auto') continue; // sade görünüm: yalnız m²/mtül seçilen katmanlar
      const nl = norm(it.layer);
      const roomKey = (settings.itemMove && settings.itemMove[it.room + '|' + it.layer] !== undefined) ? settings.itemMove[it.room + '|' + it.layer] : it.room;
      const rh = roomKey && byKey[roomKey] ? byKey[roomKey].h : H;
      // Birim kalemden gelir, her satır tek birimlidir (m² ya da mtül). Seçilen birimin gerekçesi satırın notunda yazar.
      if (it.kind === 'closed') {
        const thinL = longSide(it.area, it.perim);
        const width = thinL > 0 ? it.area / thinL : 0;
        const thin = it.area > 0 && width <= 0.40 && thinL / Math.max(width, 1e-9) >= 4;
        const thinNote = `ince uzun kapalı şekil (genişlik ≈ ${fmt(width * 100, 0)} cm); mtül = eşdeğer dikdörtgenin uzun kenarı`;
        if (role === 'm2') addRow(roomKey, it.layer, { m2: it.area });
        else if (role === 'mtul' || role === 'stair') addRow(roomKey, it.layer, { mtul: thin ? thinL : it.perim }, false, thin ? thinNote : 'mtül = çevre');
        else if (role === 'both') addRow(roomKey, it.layer, { m2: it.area, mtul: thin ? thinL : it.perim }, false, 'iki birim de istendi');
        else if (RX.linear.test(nl)) addRow(roomKey, it.layer, { mtul: thin ? thinL : it.perim }, false, thin ? thinNote : 'katman adı uzunluk kalemi; mtül = çevre');
        else if (RX.vertical.test(nl)) addRow(roomKey, it.layer, { m2: (thin ? thinL : it.perim) * rh }, false, `duvar yüzeyi kalemi; m² = ${thin ? 'uzunluk' : 'çevre'} × ${fmt(rh)} m`);
        else if (thin && !RX.areaLayer.test(nl)) addRow(roomKey, it.layer, { mtul: thinL }, false, thinNote);
        else addRow(roomKey, it.layer, { m2: it.area });
      } else {
        const nearlyClosed = it.closedArea > 0.05 && it.gap !== undefined && it.gap <= Math.max(0.05, it.len * 0.02);
        const ncNote = nearlyClosed ? `uçlar arası ${fmt(it.gap * 100, 0)} cm kapatılarak alan alındı` : '';
        if (role === 'mtul' || role === 'stair') addRow(roomKey, it.layer, { mtul: it.len });
        else if (role === 'm2') addRow(roomKey, it.layer, nearlyClosed ? { m2: it.closedArea } : { m2: it.len * rh }, false, nearlyClosed ? ncNote : `açık çizgi; m² = uzunluk × ${fmt(rh)} m`);
        else if (role === 'both') addRow(roomKey, it.layer, { mtul: it.len, m2: nearlyClosed ? it.closedArea : it.len * rh }, false, 'iki birim de istendi');
        else if (RX.vertical.test(nl)) addRow(roomKey, it.layer, { m2: it.len * rh }, false, `duvar yüzeyi kalemi; m² = uzunluk × ${fmt(rh)} m`);
        else if (nearlyClosed && !RX.linear.test(nl)) addRow(roomKey, it.layer, { m2: it.closedArea }, false, ncNote);
        else addRow(roomKey, it.layer, { mtul: it.len }, false, RX.areaLayer.test(nl) ? 'açık çizgi: uzunluğu sayıldı; alan için bu katmanda kapalı çizgi gerekir' : '');
      }
    }
    for (const row of agg.values()) {
      if (!row.hasM2) row.m2 = undefined;
      if (!row.hasMtul) row.mtul = undefined;
      const target = row.roomKey && byKey[row.roomKey] ? byKey[row.roomKey] : res.outside;
      target.rows.push(row);
    }
    res.mahal = computeMahal(res.rooms);
    res.walls = computeWalls(model, settings, planH, tSlab, doorH, winH);
    res.facade = computeFacade(model, settings, planH, doorH, winH);
    const ORDER = ['Zemin', 'Tavan', 'Oda çevresi', 'Duvar alanı, brüt', 'Boşluk düşümü', 'Boşluk yanakları', 'Duvar sıvası', 'Duvar boyası', 'Duvar seramiği', 'Su yalıtımı', 'Süpürgelik', 'Denizlik', 'Kapı', 'Pencere', 'Hacim'];
    const ord = k => { const i = ORDER.findIndex(o => String(k).startsWith(o)); return i < 0 ? 99 : i; };
    const sortRows = rows => rows.sort((a, b) => (a.group === b.group ? 0 : a.group === 'oda' ? -1 : 1) || (a.group === 'oda' ? ord(a.kalem) - ord(b.kalem) : 0) || String(a.kalem).localeCompare(String(b.kalem), 'tr'));
    res.rooms.forEach(r => sortRows(r.rows));
    sortRows(res.outside.rows);

    // genel toplam
    const tot = new Map();
    const addT = (row, fromOutside) => {
      if (row.group === 'oda' && /^(Boşluk düşümü|Boşluk yanakları|Duvar alanı, brüt)/.test(row.kalem)) return;
      let name = row.kalem;
      const key = name;
      let t = tot.get(key);
      if (!t) { t = { kalem: name, m2: undefined, mtul: undefined, m3: undefined, doubt: false, why: '', group: row.group, rooms: 0, strong: row.strong }; tot.set(key, t); }
      if (row.m2 !== undefined) t.m2 = (t.m2 || 0) + row.m2;
      if (row.mtul !== undefined) t.mtul = (t.mtul || 0) + row.mtul;
      if (row.m3 !== undefined) t.m3 = (t.m3 || 0) + row.m3;
      if (row.adet !== undefined && row.group === 'oda') {
        if (row.objs) { // iki odaya açılan kapı her iki odada görünür; toplamda bir kez sayılır
          t.set = t.set || new Set(); row.objs.forEach(o => t.set.add(o)); t.adet = t.set.size;
          t.sum = (t.sum || 0) + row.adet;
        } else t.adet = (t.adet || 0) + row.adet;
      }
      t.rooms++;
      if (fromOutside) t.outside = true;
    };
    res.rooms.filter(r => !r.off).forEach(r => r.rows.forEach(row => addT(row)));
    res.outside.rows.forEach(row => addT(row, true));
    // kapı ve pencere çizelgesi (doğrama): tip ve ölçüye göre, kat kat
    const roomPlan = new Map(res.rooms.filter(r => !r.off).map(r => [r.key, r.planName || '']));
    const pNames = (model.plans || []).map(p => p.name), pOrd = n => { const i = pNames.indexOf(n); return i < 0 ? 999 : i; };
    const dogramaOf = (t, kind) => {
      if (!t || !t.set) return [];
      const g = new Map();
      t.set.forEach(o => {
        const hh = o.h || (kind === 'kapi' ? doorH : winH);
        const k = (o.code || '') + '|' + o.w.toFixed(2) + '|' + hh.toFixed(2) + '|' + (o.h ? '' : 'v');
        let e = g.get(k);
        if (!e) { e = { code: o.code || '', w: o.w, h: hh, hDef: !o.h, sill: o.sill, adet: 0, plans: new Map() }; g.set(k, e); }
        e.adet++;
        const pn = (o.rooms || []).map(x => roomPlan.get(x)).find(x => x !== undefined) || '';
        e.plans.set(pn, (e.plans.get(pn) || 0) + 1);
      });
      return [...g.values()].map(e => Object.assign(e, { alan: e.w * e.h * e.adet, boy: e.w * e.adet, plans: [...e.plans.entries()].sort((x, y) => pOrd(x[0]) - pOrd(y[0])) }))
        .sort((a, b) => (a.code ? 0 : 1) - (b.code ? 0 : 1) || a.code.localeCompare(b.code, 'tr', { numeric: true }) || b.w - a.w);
    };
    res.dograma = { kapi: dogramaOf(tot.get('Kapı|'), 'kapi'), pencere: dogramaOf(tot.get('Pencere|'), 'pencere'), doorH, winH };
    if (!res.dograma.kapi.length && !res.dograma.pencere.length) res.dograma = null;
    for (const t of tot.values()) {
      if (!t.set) continue;
      const by = new Map();
      t.set.forEach(o => { const k = o.code || (fmt(o.w) + ' m'); by.set(k, (by.get(k) || 0) + 1); });
      const parts = [...by.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), 'tr', { numeric: true })).map(([k, c]) => `${k}: ${c}`);
      t.why = (t.sum > t.adet ? `iki odaya açılanlar bir kez sayıldı (oda oda toplam ${t.sum}) · ` : '') + parts.slice(0, 14).join(', ') + (parts.length > 14 ? ' …' : '');
      delete t.set;
    }
    res.totals = sortRows(Array.from(tot.values()));
    res.roomCount = res.rooms.filter(r => !r.off).length;
    if (model.kalip && model.kalip.n) {
      const hs = (model.plans || []).map(pl => planH(pl).H).filter(x => x > 0).sort((a, b) => a - b);
      const Hk = settings.kalipH > 0 ? settings.kalipH : (hs.length ? hs[Math.floor(hs.length / 2)] : H);
      res.kalip = computeKalip(model.kalip, Hk || 0, tSlab);
      res.kalip.H = Hk;
      res.kalip.Hset = (model.kalip.plans || []).every(p => p.H > 0 || p.temel);
    }
    return res;
  }

  const NF = {};
  function fmt(v, d = 2) {
    if (v === undefined || v === null || !Number.isFinite(v)) return '';
    const f = NF[d] || (NF[d] = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d }));
    return f.format(v);
  }

  /** Dosya baytlarından belge (DXF). */
  function loadDxfBytes(bytes, onProgress) {
    return DXF.parseBytes(bytes, onProgress);
  }


  // ---------------- donatı (demir) metrajı: çizimdeki etiket yazılarından ----------------
  // "10ƒ12/20 l=310", "2x7ƒ8/20 l= 388", "12ƒ14+8ƒ12 l=145", "4ƒ14 mon. l= 825" gibi: adet × çap × boy (cm).
  // ST4 çapı "ƒ" (Ø'nin kod sayfası karşılığı) yazar; AutoCAD %%c → Ø. Boyu ya da adedi olmayan etiketler sayılmaz, listelenir.
  const DONATI_SYM = '[ƒØøΦφ⌀]';
  const DONATI_RX = new RegExp('(?:(\\d+)\\s*[xX×]\\s*)?(\\d+)\\s*' + DONATI_SYM + '\\s*(\\d{1,2})(?:\\s*\\/\\s*(\\d+))?((?:\\s*\\+\\s*\\d+\\s*' + DONATI_SYM + '\\s*\\d{1,2})*)([^=]*?)\\b[lL]\\s*=\\s*(\\d+(?:[.,]\\d+)?)');
  const DONATI_ANY = new RegExp(DONATI_SYM + '\\s*\\d{1,2}');
  const kgM = d => 0.00617 * d * d; // kg/m (ρ=7850 kg/m³)
  function donati(texts) {
    const lbl = [], skip = new Map();
    for (const t of texts || []) {
      const s = String(t.s || '').replace(/[ÿ\u0000-\u001f]/g, ' ');
      if (!DONATI_ANY.test(s)) continue;
      const m = s.match(DONATI_RX);
      if (!m) { const k = s.replace(/\s+/g, ' ').trim(); skip.set(k, (skip.get(k) || 0) + 1); continue; }
      const mult = m[1] ? +m[1] : 1, L = parseFloat(m[7].replace(',', '.')) / 100;
      if (!(L > 0) || L > 40) { skip.set(s.trim(), (skip.get(s.trim()) || 0) + 1); continue; }
      const parts = [[+m[2], +m[3]]];
      if (m[5]) for (const q of m[5].matchAll(new RegExp('(\\d+)\\s*' + DONATI_SYM + '\\s*(\\d{1,2})', 'g'))) parts.push([+q[1], +q[2]]);
      for (const [n, d] of parts) {
        if (d < 6 || d > 50 || !n) continue;
        lbl.push({ n: mult * n, d, L, layer: t.l, x: t.x, y: t.y, s: s.trim(), sig: `${mult * n}x${d}@${m[7]}` });
      }
    }
    // aynı donatının iki katmanda tekrar yazılması (ör. perde donatısı hem planda hem açılımda):
    // küçük katmanın etiketlerinin %80'i büyük katmanda birebir varsa, ortak olanları bir kez say
    const byLayer = new Map();
    lbl.forEach(l => { if (!byLayer.has(l.layer)) byLayer.set(l.layer, []); byLayer.get(l.layer).push(l); });
    const sigMap = a => { const m = new Map(); a.forEach(l => m.set(l.sig, (m.get(l.sig) || 0) + 1)); return m; };
    const layers = [...byLayer.keys()].sort((a, b) => byLayer.get(b).length - byLayer.get(a).length);
    const dup = [];
    for (let i = 0; i < layers.length; i++) for (let j = i + 1; j < layers.length; j++) {
      const A = byLayer.get(layers[i]), B = byLayer.get(layers[j]);
      if (!A.length || !B.length) continue;
      const sa = sigMap(A.filter(l => !l.dup)), sb = sigMap(B.filter(l => !l.dup));
      let c = 0; sb.forEach((v, k) => { if (sa.has(k)) c += Math.min(v, sa.get(k)); });
      const nb = B.filter(l => !l.dup).length;
      if (nb >= 5 && c / nb >= 0.8) {
        const left = new Map(); sa.forEach((v, k) => left.set(k, v));
        let kg = 0;
        B.forEach(l => { const v = left.get(l.sig); if (!l.dup && v) { l.dup = layers[i]; left.set(l.sig, v - 1); kg += l.n * l.L * kgM(l.d); } });
        dup.push({ layer: layers[j], same: layers[i], n: c, kg });
      }
    }
    const byD = {}, src = {};
    lbl.forEach(l => {
      if (l.dup) return;
      const kg = l.n * l.L * kgM(l.d);
      const o = byD[l.d] || (byD[l.d] = { d: l.d, adet: 0, boy: 0, kg: 0 });
      o.adet += l.n; o.boy += l.n * l.L; o.kg += kg;
      const s = src[l.layer] || (src[l.layer] = { layer: l.layer, etiket: 0, kg: 0, byD: {} });
      s.etiket++; s.kg += kg; s.byD[l.d] = (s.byD[l.d] || 0) + kg;
    });
    const rows = Object.values(byD).sort((a, b) => a.d - b.d);
    const toplam = rows.reduce((s, r) => s + r.kg, 0);
    const sayilmayan = [...skip].sort((a, b) => b[1] - a[1]);
    return { rows, toplam, kaynak: Object.values(src).sort((a, b) => b.kg - a.kg), dup, etiket: lbl.filter(l => !l.dup).length, labels: lbl, sayilmayan, sayilmayanAdet: sayilmayan.reduce((s, x) => s + x[1], 0) };
  }

  // Katman içeriğinin geometrik özeti (metre cinsinden): kolon kesitine benzeyen dikdörtgenler, kapı yayları, merdiven basamakları.
  function layerGeometry(prims, k) {
    const g = {};
    const get = l => g[l] || (g[l] = { n: 0, closed: 0, colRect: 0, rects: 0, doorArc: 0, arcs: 0, segs: [], small: 0 });
    for (const p of prims) {
      if (p.t === 'text' || p.t === 'dim') continue;
      const s = get(p.layer); s.n++;
      if (p.t === 'arc') {
        s.arcs++; const deg = p.sweep * 180 / Math.PI, r = p.r * k;
        if (r >= 0.45 && r <= 1.5 && deg >= 70 && deg <= 110) s.doorArc++;
      } else if (p.t === 'poly' && p.closed && p.pts.length >= 4 && p.pts.length <= 5) {
        s.closed++;
        const P = p.pts.slice(0, 4).map(q => ({ x: q.x * k, y: q.y * k }));
        const sides = [0, 1, 2, 3].map(i => Math.hypot(P[(i + 1) % 4].x - P[i].x, P[(i + 1) % 4].y - P[i].y));
        const dots = [0, 1, 2, 3].map(i => { const a = P[i], b = P[(i + 1) % 4], c = P[(i + 2) % 4]; const ux = b.x - a.x, uy = b.y - a.y, vx = c.x - b.x, vy = c.y - b.y; return Math.abs(ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1); });
        if (dots.every(d => d < 0.05)) {
          s.rects++;
          const a = Math.min(sides[0], sides[1]), b = Math.max(sides[0], sides[1]);
          if (a >= 0.15 && b <= 1.2 && b / a <= 6) s.colRect++;
        }
      } else if (p.t === 'poly' && p.closed) s.closed++;
      else if (p.t === 'seg' && s.segs.length < 3000) {
        const L = Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y) * k;
        if (L >= 0.7 && L <= 2.2) s.segs.push({ x: (p.a.x + p.b.x) / 2 * k, y: (p.a.y + p.b.y) / 2 * k, ang: Math.atan2(p.b.y - p.a.y, p.b.x - p.a.x), L });
      }
    }
    // merdiven: aynı yönde, 24–34 cm arayla dizilmiş 5+ basamak çizgisi
    for (const l in g) {
      const s = g[l]; let best = 0;
      if (s.segs.length >= 5) {
        const byAng = new Map();
        for (const q of s.segs) { let a = ((q.ang % Math.PI) + Math.PI) % Math.PI; const kk = Math.round(a * 36 / Math.PI); if (!byAng.has(kk)) byAng.set(kk, []); byAng.get(kk).push(q); }
        for (const [kk, list] of byAng) {
          if (list.length < 5) continue;
          const a = kk * Math.PI / 36, nx = -Math.sin(a), ny = Math.cos(a), ux = Math.cos(a), uy = Math.sin(a);
          const byLine = new Map();
          for (const q of list) { const kk2 = Math.round((q.x * ux + q.y * uy) / 1.5); if (!byLine.has(kk2)) byLine.set(kk2, []); byLine.get(kk2).push(q.x * nx + q.y * ny); }
          for (const [, ds] of byLine) {
            ds.sort((x, y) => x - y); let run = 1;
            for (let i = 1; i < ds.length; i++) { const d = ds[i] - ds[i - 1]; if (d >= 0.24 && d <= 0.34) { run++; best = Math.max(best, run); } else if (d > 0.01) run = 1; }
          }
        }
      }
      s.stairRun = best; delete s.segs;
    }
    return g;
  }
  function inferRoleFromGeometry(s) {
    if (s.n < 2) return null;
    if (s.closed >= 3 && s.colRect >= 3 && s.colRect >= s.closed * 0.6 && s.colRect >= s.n * 0.4)
      return { role: 'column', why: `çizimden: ${s.colRect} kolon boyutunda dikdörtgen` };
    if (s.doorArc >= 2 && s.doorArc >= s.n * 0.3)
      return { role: 'door', why: `çizimden: ${s.doorArc} kapı yayı` };
    if (s.stairRun >= 5)
      return { role: 'stair', why: `çizimden: ${s.stairRun} basamak çizgisi` };
    return null;
  }

  function prepare(doc) {
    const fl = flatten(doc);
    const unit = guessUnit(doc, fl);
    const stats = layerStats(fl.prims, UNITS[unit.unit]);
    const layerNames = Array.from(new Set([...Object.keys(doc.layers), ...Object.keys(stats)])).filter(n => stats[n]);
    const roles = {}, why = {};
    layerNames.forEach(n => { roles[n] = defaultRole(n, stats[n]); });
    // adı tanınmayan katmanlar: içeriğinden rol çıkar (mühendisler benzer işi gören çizgileri aynı katmanda toplar)
    const kU = UNITS[unit.unit] || 0.01;
    const geo = layerGeometry(fl.prims, kU);
    // kolon adayı dikdörtgenler duvar çizgisine değmeli (malzeme lejantı, pafta kutusu değil)
    const wallGrid = new Map(), WG = 1;
    for (const p of fl.prims) {
      if (roles[p.layer] !== 'wall') continue;
      const ss = p.t === 'seg' ? [[p.a, p.b]] : (p.t === 'poly' && p.pts) ? p.pts.map((q, i) => [q, p.pts[(i + 1) % p.pts.length]]).slice(0, p.closed ? p.pts.length : p.pts.length - 1) : [];
      for (const [a0, b0] of ss) {
        const a = { x: a0.x * kU, y: a0.y * kU }, b = { x: b0.x * kU, y: b0.y * kU };
        const x0 = Math.floor(Math.min(a.x, b.x) / WG), x1 = Math.floor(Math.max(a.x, b.x) / WG), y0 = Math.floor(Math.min(a.y, b.y) / WG), y1 = Math.floor(Math.max(a.y, b.y) / WG);
        if ((x1 - x0 + 1) * (y1 - y0 + 1) > 200) continue;
        for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) { const kk = i + ',' + j; let l = wallGrid.get(kk); if (!l) wallGrid.set(kk, l = []); l.push([a, b]); }
      }
    }
    const nearWall = q => { const l = wallGrid.get(Math.floor(q.x / WG) + ',' + Math.floor(q.y / WG)); if (!l) return false; for (const [a, b] of l) if (distSeg(q, a, b) <= 0.03) return true; return false; };
    const touchShare = n => {
      let rect = 0, touch = 0;
      for (const p of fl.prims) {
        if (p.layer !== n || p.t !== 'poly' || !p.closed || p.pts.length < 4 || p.pts.length > 5) continue;
        rect++; if (p.pts.slice(0, 4).filter(q => nearWall({ x: q.x * kU, y: q.y * kU })).length >= 2) touch++;
        if (rect >= 300) break;
      }
      return rect ? touch / rect : 0;
    };
    layerNames.forEach(n => {
      if (roles[n] !== 'auto') return;
      const g = geo[n]; if (!g) return;
      if (/TEFR|MOBILYA|ESYA|FURN|BITKI|PEYZAJ|YAZI|TEXT|OLCU|DIM|MALZEME|LEJANT|ANTET|PAFTA|CERCEVE|DETAY|DETAIL|ALAN|NOKTA|DOT|IZDUSUM/.test(norm(n))) return;
      const r = inferRoleFromGeometry(g);
      if (!r) return;
      if (r.role === 'column') { const ts = touchShare(n); if (ts < 0.5) return; r.why += `, %${Math.round(ts * 100)}'i duvara değiyor`; }
      roles[n] = r.role; why[n] = r.why;
    });
    return { doc, fl, stats, layerNames, roles, why, unitInfo: unit };
  }

  const api = { wallPieces, openingOnWall, wallMaterial, facadeOutline, donati, DONATI_RX, RX, OPEN_RX, structuralModel, computeKalip, CODE_RX, clusterBoxes, bbox, interiorPoint, distSeg, distToBoundary, isDoorArc, UNITS, ROLE_LABELS, norm, nameScore, areaTextValue, polyArea, polyLen, centroid, inPoly, longSide, flatten, prepare, buildModel, compute, facesFromSegments, loadDxfBytes, fmt, defaultRole, layerStats, guessUnit, layerGeometry, inferRoleFromGeometry, labelParts };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MetrajCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
