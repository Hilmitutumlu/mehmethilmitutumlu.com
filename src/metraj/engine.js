/* Metraj Aracı – hesap motoru (Web Worker içinde ya da gerekirse sayfada çalışır)
 * Dosyayı parça parça okur, çizimi hazırlar, odaları ve metrajı çıkarır.
 * Sayfaya yalnız hafif sonuçlar gönderilir: model (şekil noktaları ayıklanmış),
 * çizim için katman katman sıkıştırılmış çizgi dizileri, yazı ve blok listeleri.
 */
(function (root) {
  'use strict';
  const C = root.MetrajCore, DXF = root.MetrajDXF;
  const st = { doc: null, prep: null, model: null };

  /** Dosyayı akış olarak oku (tamamı belleğe tek parça alınmaz). */
  async function streamParse(file, progress) {
    const P = DXF.createParser(), D = DXF.createByteDecoder();
    const reader = file.stream().getReader();
    let read = 0, lastPct = -1;
    const size = file.size || 1;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      read += value.length;
      P.pushText(D.push(value, false));
      const pct = Math.floor(read / size * 100);
      if (pct !== lastPct) { lastPct = pct; progress({ stage: 'read', pct }); }
      if (P.done) { try { reader.cancel(); } catch (_) { /* yok */ } break; }
    }
    P.pushText(D.push(new Uint8Array(0), true));
    return P.finish();
  }

  /** Çizim: katman başına Float32 çizgi dizisi [x1,y1,x2,y2,…], orijine göre kaydırılmış (çizim biriminde). */
  function makeDraw(prims) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const counts = new Map();
    const each = (p, f) => {
      if (p.t === 'seg') f(p.a, p.b);
      else if (p.pts) { const a = p.pts; for (let i = 1; i < a.length; i++) f(a[i - 1], a[i]); if ((p.closed || p.t === 'circle') && a.length > 2) f(a[a.length - 1], a[0]); }
      else if (p.loops) p.loops.forEach(a => { for (let i = 1; i < a.length; i++) f(a[i - 1], a[i]); if (a.length > 2) f(a[a.length - 1], a[0]); });
    };
    for (const p of prims) {
      if (p.t === 'text' || p.t === 'dim') continue;
      let n = 0;
      each(p, (a, b) => {
        n++;
        if (a.x < x0) x0 = a.x; if (a.x > x1) x1 = a.x; if (a.y < y0) y0 = a.y; if (a.y > y1) y1 = a.y;
        if (b.x < x0) x0 = b.x; if (b.x > x1) x1 = b.x; if (b.y < y0) y0 = b.y; if (b.y > y1) y1 = b.y;
      });
      if (n) counts.set(p.layer, (counts.get(p.layer) || 0) + n);
    }
    if (!Number.isFinite(x0)) { x0 = y0 = 0; x1 = y1 = 1; }
    const ox = (x0 + x1) / 2, oy = (y0 + y1) / 2;
    const bufs = new Map(), pos = new Map();
    counts.forEach((n, l) => { bufs.set(l, new Float32Array(n * 4)); pos.set(l, 0); });
    for (const p of prims) {
      if (p.t === 'text' || p.t === 'dim' || !bufs.has(p.layer)) continue;
      const B = bufs.get(p.layer); let k = pos.get(p.layer);
      each(p, (a, b) => { B[k++] = a.x - ox; B[k++] = a.y - oy; B[k++] = b.x - ox; B[k++] = b.y - oy; });
      pos.set(p.layer, k);
    }
    const layers = [];
    bufs.forEach((segs, layer) => layers.push({ layer, segs }));
    return { ox, oy, box: { x0, y0, x1, y1 }, layers };
  }

  /** Yazılar ve bloklar (sayma ve arama için), çizim biriminde. */
  function makeExtras(fl) {
    const texts = [];
    for (const p of fl.prims) {
      if (p.t !== 'text' || !p.text) continue;
      texts.push(p.mt ? { s: p.ham || p.text, l: p.layer, x: p.mt.p.x, y: p.mt.p.y, h: p.h || 0, r: p.dr || 0, a: [((p.mt.ap - 1) % 3) / 2, Math.floor((p.mt.ap - 1) / 3) === 0 ? 1 : Math.floor((p.mt.ap - 1) / 3) === 1 ? 0.5 : 0], w: p.mt.w || 0, ls: p.mt.ls, m: 1 } : { s: p.ham || p.text, l: p.layer, x: p.p.x, y: p.p.y, h: p.h || 0, r: p.dr || 0, a: p.al || [0, 0], k: p.wf && p.wf !== 1 ? p.wf : undefined });
      if (texts.length >= 300000) break;
    }
    const blocks = fl.inserts.filter(r => !r.parent).map(r => ({ n: r.name, l: r.layer, x: r.p.x, y: r.p.y }));
    // her blok için küçük önizleme: ilk yerleşiminin çizgileri, 0..100 kutusuna sığdırılmış SVG yolu
    const icons = {};
    let nIcon = 0;
    for (const r of fl.inserts) {
      if (r.parent || icons[r.name] || !r.prims || /^\*/.test(r.name) || nIcon >= 2000) continue;
      const segs = [];
      for (let i = r.prims[0]; i < r.prims[1] && segs.length < 1600; i++) {
        const p = fl.prims[i];
        if (!p || p.t === 'text' || p.t === 'dim') continue;
        if (p.t === 'seg') segs.push(p.a.x, p.a.y, p.b.x, p.b.y);
        else if (p.pts) {
          const L = p.loops ? p.loops : [p.pts];
          for (const pts of L) {
            const cl = p.closed || p.t === 'circle' || p.t === 'hatch';
            for (let j = 0; j + 1 < pts.length; j++) segs.push(pts[j].x, pts[j].y, pts[j + 1].x, pts[j + 1].y);
            if (cl && pts.length > 2) { const a = pts[pts.length - 1], b = pts[0]; segs.push(a.x, a.y, b.x, b.y); }
          }
        }
      }
      if (!segs.length) continue;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < segs.length; i += 2) { const x = segs[i], y = segs[i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const sc = 100 / Math.max(x1 - x0, y1 - y0, 1e-9), w = (x1 - x0) * sc, h = (y1 - y0) * sc;
      let d = '';
      for (let i = 0; i < segs.length; i += 4) d += `M${((segs[i] - x0) * sc).toFixed(1)} ${((y1 - segs[i + 1]) * sc).toFixed(1)}L${((segs[i + 2] - x0) * sc).toFixed(1)} ${((y1 - segs[i + 3]) * sc).toFixed(1)}`;
      icons[r.name] = { d, w: Math.max(w, 1), h: Math.max(h, 1) };
      nIcon++;
    }
    return { texts, blocks, icons };
  }

  async function open(req, progress, dwgConvert) {
    st.doc = st.prep = st.model = null;
    let doc;
    const size = req.size || (req.file && req.file.size) || (req.bytes && req.bytes.byteLength) || 0;
    const tooFew = (n, geo) => (size > 300000 && n < size / 3000) || (n && !geo);
    let prep, n = 0, geo = 0, cv = null, tah = null;
    const check = () => {
      progress({ stage: 'prepare' });
      // ülke: yazılar aracın okuduğu biçime çevrilir (özgünü e.ham içinde kalır), kapı çizelgesindeki ölçüler koda işlenir. 'xx' = listede olmayan ülke: çizimin dilinden
      const UL = root.MetrajUlke; cv = tah = null;
      if (UL) { tah = UL.tahmin(doc); const kod = req.ulke === 'xx' ? (tah.kod || 'tr') : req.ulke || 'tr'; cv = UL.cevir(doc, UL.PROFIL[kod] ? kod : 'tr'); }
      prep = C.prepare(doc);
      // ham varlıklar artık gerekmiyor: belleği boşalt
      doc.entities = []; doc.blocks = {};
      n = prep.fl.prims.length; geo = 0;
      for (const p of prep.fl.prims) if (p.t !== 'text') geo++;
    };
    if (req.ext === 'dwg') {
      progress({ stage: 'read', pct: 0 });
      const bytes = req.bytes ? new Uint8Array(req.bytes) : new Uint8Array(await req.file.arrayBuffer());
      const head = new TextDecoder('latin1').decode(bytes.subarray(0, 6));
      if (!/^AC10\d\d/.test(head)) throw new Error('Bu dosya DWG gibi görünmüyor.');
      // önce LibreDWG; okuyamazsa ya da eksik okursa yedek okuyucu (acad-ts)
      const readers = [dwgConvert];
      if (dwgConvert && dwgConvert.alt) readers.push(dwgConvert.alt);
      let lastErr = null, best = null;
      for (const conv of readers) {
        let dxf;
        try { dxf = await conv(bytes, progress); } catch (e) { lastErr = e; continue; }
        progress({ stage: 'parse', pct: 0 });
        try { doc = DXF.parseBytes(dxf, f => progress({ stage: 'parse', pct: Math.floor(f * 100) })); } catch (e) { lastErr = e; continue; }
        dxf = null;
        check();
        if (!best || n > best.n) best = { doc, prep, n, geo, cv, tah };
        if (!tooFew(n, geo)) break;
      }
      if (!best) throw lastErr || new Error('Bu DWG dosyası okunamadı.');
      ({ doc, prep, n, geo, cv, tah } = best);
      if (tooFew(n, geo)) {
        throw new Error(`Bu DWG dosyası tarayıcıdaki okuyucularla tam açılamadı: ${(size / 1048576).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} MB dosyadan yalnız ${n.toLocaleString('tr-TR')} öğe${geo ? '' : ' (hiç çizgi yok)'} okunabildi. Dosyayı AutoCAD'de açıp Farklı Kaydet (SAVEAS) ile "AutoCAD 2013 DXF" olarak kaydedin ya da çizim programından doğrudan DXF alın, sonra onu yükleyin.`);
      }
    } else {
      if (req.file && typeof req.file.stream === 'function') {
        doc = await streamParse(req.file, progress);
      } else {
        const u8 = new Uint8Array(req.bytes || (req.file && await req.file.arrayBuffer()));
        doc = DXF.parseBytes(u8, f => progress({ stage: 'read', pct: Math.floor(f * 100) }));
      }
      check();
    }
    if (!n) throw new Error('Çizimin model alanında okunabilir çizgi bulunamadı.');
    st.doc = doc; st.prep = prep; st.cv = cv;
    progress({ stage: 'draw' });
    const draw = makeDraw(prep.fl.prims);
    const extras = makeExtras(prep.fl);
    const info = { layerNames: prep.layerNames, stats: prep.stats, roles: prep.roles, why: prep.why || {}, unitInfo: prep.unitInfo, nPrims: n, layers: doc.layers, ulke: { okunan: cv ? cv.kod : 'tr', tahmin: tah, say: cv ? cv.say : null } };
    return { info, draw, extras };
  }

  const STAGES = ['açıklıklar', 'oda adayları', 'mode', 'adlar', 'metraj kalemi', 'kalemleri odalara', 'açıklıkları odalara'];
  function build(opts, progress) {
    if (!st.prep) throw new Error('Önce bir çizim açın.');
    let k = 0;
    const onStage = m => { const i = STAGES.findIndex(s => String(m).includes(s)); if (i >= 0) k = i + 1; progress({ stage: 'build', step: k, of: STAGES.length + 1 }); };
    progress({ stage: 'build', step: 0, of: STAGES.length + 1 });
    const model = C.buildModel(st.doc, st.prep.fl, Object.assign({}, opts, { onStage }));
    model.unit = opts.unit; if (st.cv) st.cv.geri(model); // odanın çizimdeki özgün adı: yerelAd
    st.model = model;
    // danışman mimari ile statiği birlikte okur: iki türden en son okunan birer model bellekte kalır (çok büyük çizimde kalmaz)
    { const tur = model.mode === 'kalip' ? 'statik' : model.rooms.length >= 3 ? 'mimari' : null; if (tur) st[tur] = (model.prims || []).length <= 400000 ? { ad: opts.dosya || '', model, roller: opts.roles || st.prep.roles } : null; }
    // duvarların üstündeki kirişler: aynı dosyadaki ya da son okunan statik projedeki kalıp planından
    if (model.mode !== 'kalip' && model.mode !== 'tesisat' && !model.kirisler && (model.walls || []).length) try { kirisBagla(model, st.statik); } catch (_) { /* kirişsiz sürer: duvarlar döşeme altına kadar */ }
    return lite(model);
  }
  /** Mimari modele statikteki kirişleri bağlar: önce dosyanın kendi kalıp planları, yoksa bu oturumda okunan statik dosya. */
  function kirisBagla(model, sta) {
    const K = root.MetrajKiris, D = root.MetrajDanisman; if (!K || !D || !D.katEsle) return null;
    for (const s of [{ ad: '', model }, sta]) { if (!s || !(s.model.kalip && s.model.kalip.plans || []).some(p => (p.els || []).some(e => e.k === 'beam' && !e.foot))) continue; const r = K.statikten(model, s.model, D.katEsle(model, s.model).eslik, s.ad); if (r) { if (s.model === model) r.kaynak = 'dosya'; return r; } }
    return null;
  }

  /** Proje danışmanı: okunan modele bir proje uzmanı gibi bakar, hiçbir şeyi değiştirmez. o: { ulke, ayar }.
   *  Yasal sınırlar yalnız kural dosyası olan ülkede denetlenir; çizim çelişkileri ve mimari ile statik karşılaştırması her ülkede çalışır. */
  function danis(o) {
    o = o || {}; const D = root.MetrajDanisman, m = st.model; if (!D || !m) return null; const K = (root.MetrajKural || {})[o.ulke] || null, t0 = Date.now(), TR = (root.MetrajKural || {}).tr, UK = !K && root.MetrajUlke ? root.MetrajUlke.VERI.find(u => u.kod === o.ulke) : null, UV = UK && Object.keys(UK.sinir || {}).length ? UK : null; D.kur(UV ? Object.assign({}, TR, { kurallar: TR.kurallar.concat({ id: 'ulke', durum: 'ikincil', deger: {} }) }) : K || TR);
    const statik = m.mode === 'kalip', mim = statik ? st.mimari : { ad: o.dosya || '', model: m, roller: o.roles || st.prep.roles }, sta = statik ? { ad: o.dosya || '', model: m } : st.statik; if (!mim || (!statik && m.rooms.length < 3)) return null;
    const R = mim.roller || {}, T = D.odaTurleri(mim.model, R), X = sta && sta.model !== mim.model ? D.carpraz(mim.model, sta.model, T) : null, sade = (L, bolum) => L.map(b => ({ id: b.id, onem: b.onem, baslik: b.baslik, metin: b.metin, cozum: b.cozum, kural: b.kural, bolum, yer: (b.yer || []).filter(y => Number.isFinite(y.x) && Number.isFinite(y.y)).slice(0, 60).map(y => ({ x: y.x, y: y.y })) }));
    const Y = !statik && K ? D.yasal(mim.model, T, o.ayar) : !statik && UV ? D.yasalUlke(mim.model, T, UV, o.ayar) : null, C2 = !statik ? D.cizim(mim.model, T) : null, M = !statik ? D.metraj(mim.model, T, o.ayar) : null;
    const tut = X && !X.not, bulgu = (tut ? sade(X.bulgu, 'iki') : []).concat(C2 ? sade(C2.bulgu, 'cizim') : [], Y ? sade(Y.bulgu, 'yasal') : []).sort((a, b) => b.onem - a.onem);
    const kural = {}; for (const b of bulgu) if (b.kural && !kural[b.kural]) { const k = D.kural(b.kural); kural[b.kural] = { durum: k.durum || '', madde: k.madde || '', kaynak: ((K || {}).kaynaklar || {})[k.kaynak] ? K.kaynaklar[k.kaynak].ad : '' }; }
    return { bulgu, kural, toplam: M ? M.toplam : [], statik, mimari: mim.ad, statikAd: sta ? sta.ad : '', capraz: X ? (tut ? X.es.filter(e => e.doseme || e.tavan).length : -1) : 0, ulke: K ? o.ulke : '', ulkeOzet: !!UV, sure: Date.now() - t0 };
  }

  /** Sayfaya gönderilecek hafif model: şekil noktaları ve ham öğeler çıkarılır.
   *  Kalemler sütun sütun tipli dizilere çevrilir; yüz binlerce kalem sayfaya bir anda,
   *  donmadan geçer (expandItems ile geri açılır). */
  function lite(m) {
    const n = m.items.length, li = new Uint32Array(n), ri = new Int32Array(n), kind = new Uint8Array(n);
    const num = () => { const a = new Float64Array(n); a.fill(NaN); return a; };
    const area = num(), perim = num(), len = num(), gap = num(), closedArea = num();
    const layers = [], lix = new Map(), rooms = [], rix = new Map();
    for (let i = 0; i < n; i++) {
      const it = m.items[i];
      let a = lix.get(it.layer); if (a === undefined) { a = layers.length; layers.push(it.layer); lix.set(it.layer, a); } li[i] = a;
      if (it.room === undefined || it.room === null) ri[i] = -1;
      else { let b = rix.get(it.room); if (b === undefined) { b = rooms.length; rooms.push(it.room); rix.set(it.room, b); } ri[i] = b; }
      kind[i] = it.kind === 'closed' ? 1 : 0;
      if (it.area !== undefined) area[i] = it.area;
      if (it.perim !== undefined) perim[i] = it.perim;
      if (it.len !== undefined) len[i] = it.len;
      if (it.gap !== undefined) gap[i] = it.gap;
      if (it.closedArea !== undefined) closedArea[i] = it.closedArea;
    }
    const itemsCol = { n, layers, rooms, li, ri, kind, area, perim, len, gap, closedArea };
    return Object.assign({}, m, { items: null, itemsCol, prims: null, inserts: null });
  }
  function liteTransfer(m) { const c = m.itemsCol; return c ? [c.li, c.ri, c.kind, c.area, c.perim, c.len, c.gap, c.closedArea].map(a => a.buffer) : []; }
  function expandItems(m) {
    const c = m.itemsCol;
    if (!c) return m;
    const items = new Array(c.n);
    for (let i = 0; i < c.n; i++) {
      const o = { layer: c.layers[c.li[i]], kind: c.kind[i] ? 'closed' : 'open', room: c.ri[i] < 0 ? null : c.rooms[c.ri[i]] };
      if (c.area[i] === c.area[i]) o.area = c.area[i];
      if (c.perim[i] === c.perim[i]) o.perim = c.perim[i];
      if (c.len[i] === c.len[i]) o.len = c.len[i];
      if (c.gap[i] === c.gap[i]) o.gap = c.gap[i];
      if (c.closedArea[i] === c.closedArea[i]) o.closedArea = c.closedArea[i];
      items[i] = o;
    }
    m.items = items; m.itemsCol = null;
    return m;
  }

  root.MetrajEngine = { open, build, kirisBagla, danis, makeDraw, makeExtras, lite, liteTransfer, expandItems };
})(typeof self !== 'undefined' ? self : globalThis);
