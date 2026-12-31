/* Metraj Aracı – hesap motoru (Web Worker içinde ya da gerekirse sayfada çalışır)
 * Dosyayı parça parça okur, çizimi hazırlar, odaları ve metrajı çıkarır.
 * Sayfaya yalnız hafif sonuçlar gönderilir: model (şekil noktaları ayıklanmış),
 * çizim için katman katman sıkıştırılmış çizgi dizileri, yazı ve blok listeleri.
 */
(function (root) {
  'use strict';
  const C = root.MetrajCore, DXF = root.MetrajDXF;
  const st = { doc: null, prep: null, model: null };
  // birlikte kullanılan dosyalar: okunmuş ama henüz açılmamış çizimler (kasa) ve bu oturumda hesaplanmış mimari ve statik modeller (havuz)
  const KASA = new Map(), KASA_SINIR = 600000, havuz = { mimari: [], statik: [] }, HAVUZ_SINIR = 800000, TEK_SINIR = 400000, HAVUZ_ADET = 8; let sayac = 0;
  const boyuReq = r => r.size || (r.file && r.file.size) || (r.bytes && r.bytes.byteLength) || 0, anahtar = r => [r.name || (r.file && r.file.name) || '', boyuReq(r), r.ulke || 'tr', r.birim || ''].join('|');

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
    // statik pafta: her donatı etiketinin kaç kez yapılacağı (kat ve eş kolon çarpanı) ve boyu yazmayan etriyeler
    let demir = null, cerceve = null; { const DT = root.MetrajDemirTekrar; if (DT && texts.filter(t => /\d\s*[ØøƑƒΦφ⌀∅]\s*\d/.test(t.s)).length >= 5) try { cerceve = DT.paftalar(fl.prims); const D = C.donati(texts); if (D.labels.length && !D.tablo) demir = DT.hesapla(texts, D.labels, null, { cerceve }); } catch (e) { demir = null; } }
    // paftaya konmuş hazır metraj cetveli (Revit çizelgesi): yalnız gösterilir, hiçbir hesaba katılmaz
    let cetvel = null; { const CO = root.MetrajCetvel; if (CO) try { const bas = new Set(), Y = []; for (const p of fl.prims) if (p.t === 'text' && p.text) { Y.push(p); const b = CO.basMi(p.text); if (b) bas.add(b); }
      if (bas.has('tip') && (bas.has('hacim') || bas.has('alan')) && Y.length < 60000) { const Z = []; for (const p of fl.prims) { if (p.t === 'seg') Z.push(p); else if (p.pts && p.t !== 'text') for (let i = 0; i + 1 < p.pts.length + (p.closed ? 1 : 0); i++) Z.push({ a: p.pts[i], b: p.pts[(i + 1) % p.pts.length] }); }
        const L = CO.oku(Y, Z), var_ = rx => Y.some(t => rx.test(t.text)); if (L.length) cetvel = { liste: L, hacimB: var_(/\d\s*m(³|3)(?!\d)/) ? 'm³' : var_(/\d\s*CF\b/) ? 'ft³' : var_(/\d\s*CY\b/) ? 'yd³' : '', alanB: var_(/\d\s*m(²|2)(?!\d)/) ? 'm²' : var_(/\d\s*(SF|ft²)/) ? 'ft²' : '' }; } } catch (e) { cetvel = null; } }
    return { texts, blocks, icons, demir, cerceve, cetvel };
  }

  /** Çizimi okur ve katmanlarını hazırlar; oda ve metraj hesabı yapmaz. */
  async function oku(req, progress, dwgConvert) {
    let doc;
    const size = boyuReq(req);
    const tooFew = (n, geo) => (size > 300000 && n < size / 3000) || (n && !geo);
    let prep, n = 0, geo = 0, cv = null, tah = null;
    const check = () => {
      progress({ stage: 'prepare' });
      // ülke: yazılar aracın okuduğu biçime çevrilir (özgünü e.ham içinde kalır), kapı çizelgesindeki ölçüler koda işlenir. 'xx' = listede olmayan ülke: çizimin dilinden
      const UL = root.MetrajUlke; cv = tah = null;
      if (UL) { tah = UL.tahmin(doc); const kod = req.ulke === 'xx' ? (tah.kod || 'tr') : req.ulke || 'tr'; cv = UL.cevir(doc, UL.PROFIL[kod] ? kod : 'tr'); }
      // birim adayları: seçilen ülkenin ölçü sistemi (listede olmayan ülkede hepsi)
      prep = C.prepare(doc, { birimSistem: UL && req.ulke !== 'xx' ? UL.birimSistem(req.ulke || 'tr') : 'iki', birim: req.birim });
      // ham varlıklar artık gerekmiyor: belleği boşalt
      doc.entities = []; doc.blocks = {};
      n = prep.fl.prims.length; geo = 0;
      for (const p of prep.fl.prims) if (p.t !== 'text') geo++;
    };
    if (req.ext === 'qr') { // Quantiroom'un kaydettiği temiz kopya (temizle.js): okunmuş çizimin kendisi
      progress({ stage: 'read', pct: 0 }); doc = JSON.parse(new TextDecoder().decode(new Uint8Array(req.bytes || await req.file.arrayBuffer()))); if (doc.quantiroom !== 1) throw new Error('Bu dosya Quantiroom kopyası değil.'); check();
    } else if (req.ext === 'dwg') {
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
    return { doc, prep, cv, tah, n };
  }
  /** Quantiroom: dosyayı yeniden okur, kişi bilgisi silinmiş kopyayı sıkıştırılmış olarak verir. Çizim çözülemezse ya da silme hata verirse kopya çıkmaz. */
  async function kopya(req, progress, dwgConvert) {
    const T = root.MetrajTemizle; if (!T) throw new Error('Temizleyici yok.'); let doc = null; const say = d => d.entities.length + Object.values(d.blocks).reduce((n, b) => n + b.entities.length, 0);
    if (req.ext === 'dwg') { const b = new Uint8Array(req.bytes || await req.file.arrayBuffer()); let en = 0; for (const conv of [dwgConvert, dwgConvert && dwgConvert.alt].filter(Boolean)) { let d; try { d = DXF.parseBytes(await conv(b, progress), () => {}); } catch (_) { continue; } const n = say(d); if (n > en) { en = n; doc = d; } if (n >= b.length / 3000) break; } }
    else if (req.file && typeof req.file.stream === 'function') doc = await streamParse(req.file, progress); else doc = DXF.parseBytes(new Uint8Array(req.bytes || await req.file.arrayBuffer()), () => {});
    if (!doc || !say(doc)) throw new Error('Çizim okunamadı.');
    const { kopya: K, ozet } = T.temizle(doc); doc = null; const yazilar = T.yazilar(K), enc = new TextEncoder(), it = T.parcala(K);
    const akis = new ReadableStream({ pull(c) { const p = it.next(); if (p.done) c.close(); else c.enqueue(enc.encode(p.value)); } }).pipeThrough(new CompressionStream('gzip')), P = [], r = akis.getReader(); let n = 0; for (;;) { const { done, value } = await r.read(); if (done) break; P.push(value); n += value.length; }
    const veri = new Uint8Array(n); let i = 0; for (const p of P) { veri.set(p, i); i += p.length; } return { veri: veri.buffer, yazilar, ozet, resim: T.resim(K) };
  }
  /** Çizim ve yazı verisi, çizim biriminde. Hesap çizgileri yerinde metreye çevirdiği için ilk okunduğunda çıkarılır ve çizimle birlikte saklanır. */
  function cizimHazirla(K) { if (!K.draw) { K.draw = makeDraw(K.prep.fl.prims); K.extras = makeExtras(K.prep.fl); } return K; }
  /** Okunmuş çizimi yeniden okumamak için saklar; bellek sınırı aşılınca en eski bırakılır. */
  function kasala(k, K) { if (!K || K.n > KASA_SINIR) return; KASA.delete(k); KASA.set(k, K); let t = 0; for (const q of KASA.values()) t += q.n; for (const [a, q] of KASA) { if (t <= KASA_SINIR) break; KASA.delete(a); t -= q.n; } }

  /** Dosyanın yalnız türüne bakar (mimari, statik, mekanik, elektrik, vaziyet); açık olan çizime dokunmaz. Okunan çizim saklanır, sırası gelince yeniden okunmaz. */
  async function tani(req, progress, dwgConvert) {
    const k = anahtar(req); let K = KASA.get(k); if (!K) K = await oku(req, progress, dwgConvert);
    progress({ stage: 'tur' }); cizimHazirla(K); const t = C.dosyaTani(K.prep, req.name || (req.file && req.file.name) || ''); kasala(k, K);
    return { tur: t.tur, ad: t.ad, guven: t.guven, blok: t.blok, adaParsel: t.adaParsel, grup: t.grup, nedenler: t.nedenler, kiris: t.kiris, kalipPlan: t.kalipPlan, odaAdi: t.odaAdi, n: K.n };
  }

  async function open(req, progress, dwgConvert) {
    st.doc = st.prep = st.model = null;
    const k = req.pdf ? '' : anahtar(req); let K = KASA.get(k); if (!K) { if (boyuReq(req) > (req.ext === 'dwg' ? 12 : 120) * 1048576) KASA.clear(); K = await oku(req, progress, dwgConvert); }
    const { doc, prep, cv, tah, n } = K;
    st.doc = doc; st.prep = prep; st.cv = cv;
    progress({ stage: 'draw' }); cizimHazirla(K);
    let { draw, extras } = K; if (k && n <= KASA_SINIR) { kasala(k, K); draw = Object.assign({}, draw, { layers: draw.layers.map(l => ({ layer: l.layer, segs: l.segs.slice() })) }); } else K.draw = K.extras = null; // sayfaya giden diziler işçiden kopar, saklanan kopya kalır
    const info = { layerNames: prep.layerNames, stats: prep.stats, roles: prep.roles, why: prep.why || {}, unitInfo: prep.unitInfo, nPrims: n, layers: doc.layers, ulke: { okunan: cv ? cv.kod : 'tr', tahmin: tah, say: cv ? cv.say : null } };
    return { info, draw, extras };
  }

  const STAGES = ['açıklıklar', 'oda adayları', 'mode', 'adlar', 'metraj kalemi', 'kalemleri odalara', 'açıklıkları odalara'];
  function build(opts, progress) {
    if (!st.prep) throw new Error('Önce bir çizim açın.');
    let k = 0;
    const onStage = m => { let i = -1; STAGES.forEach((s, j) => { if (String(m).includes(s) && (i < 0 || s.length > STAGES[i].length)) i = j; }); /* "açıklıkları odalara ata" ilk adım "açıklıklar"ı da içerir: en uzun eşleşme */ if (i >= 0) k = Math.max(k, i + 1); progress({ stage: 'build', step: k, of: STAGES.length + 1 }); };
    progress({ stage: 'build', step: 0, of: STAGES.length + 1 });
    const model = C.buildModel(st.doc, st.prep.fl, Object.assign({}, opts, { onStage }));
    model.unit = opts.unit; if (st.cv) st.cv.geri(model); // odanın çizimdeki özgün adı: yerelAd
    st.model = model;
    // mimari ile statik birbirini tamamlar: bu oturumda okunan modeller bellekte kalır (çok büyük çizimde kalmaz), hangisinin hangisine oturduğuna kolonlarından bakılır
    const ad = opts.dosya || '', T = (() => { try { return C.projeTuru(ad, model.projeIpucu, opts.tur && opts.tur !== 'oto' ? opts.tur : ''); } catch (_) { return { tur: '', blok: null }; } })(), tur = model.mode === 'kalip' ? 'statik' : model.mode !== 'tesisat' && model.rooms.length >= 3 && T.tur !== 'vaziyet' ? 'mimari' : null;
    const id = opts.kimlik || ad, ben = { ad, id, model, roller: opts.roles || st.prep.roles, blok: T.blok, n: (model.prims || []).length }; st.ben = ben; st.es = null; model.iliski = null;
    for (const t of ['mimari', 'statik']) havuz[t] = havuz[t].filter(q => q.id !== id);
    if (tur) { try { model.iliski = iliski(ben, tur, opts.kullan || {}); } catch (_) { /* eşleşme bulunamazsa dosya tek başına hesaplanır */ } havuzaKoy(ben, tur); }
    // duvarların üstündeki kirişler: önce aynı dosyadaki, yoksa oturan statik dosyalardaki kalıp planlarından
    if (model.mode !== 'kalip' && model.mode !== 'tesisat' && !model.kirisler && (model.walls || []).length) try { kirisBagla(model, st.es || []); } catch (_) { /* kirişsiz sürer: duvarlar döşeme altına kadar */ }
    if (model.iliski && tur === 'mimari') for (const q of model.iliski) q.kiris = model.kirisler && model.kirisler.kaynak === 'statik' ? (model.kirisler.es || []).filter(e => e.id === q.id).length : 0;
    if (tur === 'mimari' && (st.es || []).length) try { model.tasiyici = tasiyici(model, st.es, opts); } catch (_) { /* bütçe m² kabulüyle sürer */ }
    return lite(model);
  }
  /** Bellek sınırı: önce bu dosyayla ilgisi olmayan en eski modeller bırakılır. */
  function havuzaKoy(ben, tur) {
    if (ben.n > TEK_SINIR) return; ben.no = ++sayac; havuz[tur].push(ben); const ilgili = new Set((ben.model.iliski || []).filter(q => q.kat).map(q => q.id));
    const L = () => havuz.mimari.concat(havuz.statik).filter(q => q !== ben).sort((a, b) => ilgili.has(a.id) - ilgili.has(b.id) || a.no - b.no), cik = q => { for (const t in havuz) havuz[t] = havuz[t].filter(z => z !== q); };
    for (let A = L(); A.length && (A.length >= 2 * HAVUZ_ADET || A.reduce((s, q) => s + q.n, ben.n) > HAVUZ_SINIR); A = L()) cik(A[0]);
  }
  /**
   * Bu dosya öbür türden hangi dosyalarla aynı binadır? Karar dosya adından değil, kolonların kat kat üst üste gelmesinden verilir.
   * Blok harfleri ikisinde de belli ve farklıysa kolonlar otursa bile kendiliğinden birleştirilmez (ikiz blok olabilir); kullanıcı isterse kullan[kimlik] = true der.
   * Döner: [{ ad, id, kat (kolonları oturan kat sayısı), kirisli, kullan, neden: ''|'blok'|'kapali' }]; hesapta kullanılacak statikler st.es'te kalır.
   */
  function iliski(ben, tur, kullan) {
    const D = root.MetrajDanisman, out = []; st.es = []; if (!D || !D.katEsle) return out;
    for (const o of havuz[tur === 'mimari' ? 'statik' : 'mimari']) {
      const mim = tur === 'mimari' ? ben : o, sta = tur === 'mimari' ? o : ben, E = D.katEsle(mim.model, sta.model).eslik, iyi = h => h && (h.h.n >= 6 && h.h.oran >= 0.55 || h.h.n >= 4 && h.h.oran >= 0.9), kat = E.filter(e => iyi(e.ust) || iyi(e.sec)).length;
      const blok = !!(mim.blok && sta.blok && mim.blok !== sta.blok), sec = kullan[o.id], kirisli = kirisVar(sta.model), q = { ad: o.ad, id: o.id, kat, kirisli, kiris: 0, kullan: kat > 0 && (sec === true || sec !== false && !blok), yer: kat ? E.filter(e => e.mp && (iyi(e.sec) || iyi(e.ust))).map(e => { const P = (mim.model.plans || []).find(p => p.id === e.mp.id), h = q => iyi(q) ? { ad: String(q.p.name).split('\n')[0], dx: q.h.dx, dy: q.h.dy, kutu: q.p.box ? { x0: q.p.box.x0, y0: q.p.box.y0, x1: q.p.box.x1, y1: q.p.box.y1 } : null } : null; return P && P.bbox ? { kat: P.name, kutu: P.bbox, sec: h(e.sec), ust: h(e.ust) } : null; }).filter(Boolean) : null, neden: !kat ? '' : sec === false ? 'kapali' : blok && sec !== true ? 'blok' : '', bloklar: blok ? [mim.blok, sta.blok] : null };
      out.push(q); if (q.kullan) st.es.push(Object.assign({ eslik: E, kat }, o));
    }
    st.es.sort((a, b) => b.kat - a.kat); return out;
  }
  /** Bu mimariye oturan statiklerin kaba inşaat metrajı (bütçe için): yalnız kolonları mimarinin katlarına oturan kalıp planları, onlarla aynı elemanları taşıyan öbür katlar ve temel.
   *  Aynı dosyadaki başka yapı (güvenlik kulübesi gibi) sayılmaz; aynı katları gösteren ikinci statik dosya bir daha sayılmaz. */
  function tasiyici(mim, es, opts) {
    const T = { dosya: [], beton: 0, kalip: 0, doseme: 0, temel: 0, kat: 0, tip: {} }, kap = new Set(), Hm = (mim.plans || []).map(p => p.H).filter(v => v > 0).sort((a, b) => a - b), H = Hm.length ? Hm[Hm.length >> 1] : opts.H > 0 ? opts.H : 3;
    for (const s of es) { const P = (s.model.kalip && s.model.kalip.plans || []), iyi = h => h && (h.h.n >= 6 && h.h.oran >= 0.55 || h.h.n >= 4 && h.h.oran >= 0.9), var1 = new Set(), mk = new Set();
      for (const e of s.eslik || []) for (const h of [e.ust, e.sec]) if (iyi(h)) { var1.add(h.p); mk.add(e.mp.id); } if (!var1.size || [...mk].every(k => kap.has(k))) continue;
      const ad = p => new Set((p.els || []).map(e => e.k + e.name)), A = [...var1].map(ad), benzer = p => { const a = ad(p); return a.size && A.some(b => [...a].filter(x => b.has(x)).length >= 0.5 * Math.min(a.size, b.size)); };
      const al = new Set(P.filter(p => p.temel || var1.has(p) || benzer(p))), R = C.compute(s.model, { H, kalipH: H, doorH: 2.1, winH: 1.5, t: 0.15, yanak: 0.1, plans: {}, rooms: {} }).kalip; if (!R || !R.rows) continue; let b = 0;
      for (const r of R.rows) { if (!al.has(P[r.pi])) continue; b += r.beton || 0; T.beton += r.beton || 0; T.kalip += r.kalip || 0; T.tip[r.tip] = (T.tip[r.tip] || 0) + (r.beton || 0); if (r.tip === 'Temel') T.temel += r.beton || 0; if (r.tip === 'Döşeme') T.doseme += r.kalip || 0; }
      if (b > 0) { T.dosya.push(s.ad); T.kat += [...al].filter(p => !p.temel).reduce((n, p) => n + (p.rep > 1 ? p.rep : 1), 0); mk.forEach(k => kap.add(k)); } }
    return T.beton > 0 ? T : null;
  }
  const kirisVar = m => (m.kalip && m.kalip.plans || []).some(p => (p.els || []).some(e => e.k === 'beam' && !e.foot));
  /** Mimari modele kirişleri bağlar: önce dosyanın kendi kalıp planları, yoksa aynı binaya oturan statik dosyalar (her kat, kolonları en iyi oturan plandan). es: [{ ad, model, eslik? }] ya da tek dosya */
  function kirisBagla(model, es) {
    const K = root.MetrajKiris, D = root.MetrajDanisman; if (!K || !D || !D.katEsle) return null; const var1 = kirisVar;
    if (var1(model)) { const r = K.statikten(model, model, D.katEsle(model, model).eslik, ''); if (r) { r.kaynak = 'dosya'; return r; } }
    const L = (Array.isArray(es) ? es : es ? [es] : []).filter(s => s.model !== model && var1(s.model)); return L.length ? K.dosyalardan(model, L.map(s => ({ ad: s.ad, id: s.id, model: s.model, eslik: s.eslik || D.katEsle(model, s.model).eslik }))) : null;
  }

  /** Proje danışmanı: okunan modele bir proje uzmanı gibi bakar, hiçbir şeyi değiştirmez. o: { ulke, ayar }.
   *  Yasal sınırlar yalnız kural dosyası olan ülkede denetlenir; çizim çelişkileri ve mimari ile statik karşılaştırması her ülkede çalışır. */
  function danis(o) {
    o = o || {}; const D = root.MetrajDanisman, m = st.model; if (!D || !m) return null; const K = (root.MetrajKural || {})[o.ulke] || null, t0 = Date.now(), TR = (root.MetrajKural || {}).tr, UK = !K && root.MetrajUlke ? root.MetrajUlke.VERI.find(u => u.kod === o.ulke) : null, UV = UK && Object.keys(UK.sinir || {}).length ? UK : null; D.kur(UV ? Object.assign({}, TR, { kurallar: TR.kurallar.concat({ id: 'ulke', durum: 'ikincil', deger: {} }) }) : K || TR);
    const statik = m.mode === 'kalip', es = (st.es || [])[0] || null, mim = statik ? es : { ad: o.dosya || '', model: m, roller: o.roles || st.prep.roles }, sta = statik ? { ad: o.dosya || '', model: m } : es; if (!statik && m.rooms.length < 3) return null;
    // beton ve çelik sınıfı: iki paftada farklı mı, tek paftada çelişki var mı; en düşük sınıf kuralı yalnız Türkiye'nin deprem yönetmeliğinden
    const Z = root.MetrajMalzeme, trMi = !o.ulke || o.ulke === 'tr', mzSuz = L => L.filter(b => trMi || !/^(beton-dusuk|celik-b|celik-s220)$/.test(b.id));
    if (!mim) { const L = Z ? mzSuz(Z.karsilastir([{ ad: 'statik proje', yazilar: (m.prims || []).filter(p => p.t === 'text').map(p => p.text) }])) : []; return L.length ? { bulgu: L.map(b => ({ id: b.id, onem: b.onem, baslik: b.baslik, metin: b.metin, cozum: b.cozum, kural: '', bolum: 'cizim', yer: [] })).sort((a, b) => b.onem - a.onem), kural: {}, toplam: [], statik, mimari: '', statikAd: o.dosya || '', capraz: 0, ulke: K ? o.ulke : '', ulkeOzet: !!UV, sure: Date.now() - t0 } : null; }
    const R = mim.roller || {}, T = D.odaTurleri(mim.model, R), X = sta && sta.model !== mim.model ? D.carpraz(mim.model, sta.model, T) : null, sade = (L, bolum) => L.map(b => ({ id: b.id, onem: b.onem, baslik: b.baslik, metin: b.metin, cozum: b.cozum, kural: b.kural, bolum, yer: (b.yer || []).filter(y => Number.isFinite(y.x) && Number.isFinite(y.y)).slice(0, 60).map(y => ({ x: y.x, y: y.y })) }));
    const Y = !statik && K ? D.yasal(mim.model, T, o.ayar) : !statik && UV ? D.yasalUlke(mim.model, T, UV, o.ayar) : null, C2 = !statik ? D.cizim(mim.model, T) : null, M = !statik ? D.metraj(mim.model, T, o.ayar) : null;
    const tut = X && !X.not, bulgu = (tut ? sade(X.bulgu, 'iki') : []).concat(D.malzemeler && sta && sta.model !== mim.model ? sade(mzSuz(D.malzemeler(mim.model, sta.model)), 'iki') : [], C2 ? sade(mzSuz(C2.bulgu), 'cizim') : [], Y ? sade(Y.bulgu, 'yasal') : []).sort((a, b) => b.onem - a.onem);
    const kural = {}; for (const b of bulgu) if (b.kural && !kural[b.kural]) { const k = D.kural(b.kural); kural[b.kural] = { durum: k.durum || '', madde: k.madde || '', kaynak: ((K || {}).kaynaklar || {})[k.kaynak] ? K.kaynaklar[k.kaynak].ad : '' }; }
    return { bulgu, kural, toplam: M ? M.toplam : [], statik, mimari: mim.ad, statikAd: sta ? sta.ad : '', capraz: X ? (tut ? X.es.filter(e => e.doseme || e.tavan).length : -1) : 0, sayim: Y && Y.asKat !== undefined ? { konut: Y.konut, kat: Y.asKat, asansor: Y.asansor, uyum: Y.uyum || [] } : null, ulke: K ? o.ulke : '', ulkeOzet: !!UV, sure: Date.now() - t0 };
  }

  /** 3 boyutlu gezintide gösterilecek eşyalar: yalnız gezinti açılınca istenir, metraja girmez. */
  function esya(o) { const D = root.MetrajDanisman, m = st.model; if (!D || !D.esyaListe || !m || !m.rooms || !m.prims) return []; try { return D.esyaListe(m, (o && o.roles) || (st.prep && st.prep.roles)); } catch (_) { return []; } }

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

  root.MetrajEngine = { kopya, open, tani, build, kirisBagla, danis, esya, makeDraw, makeExtras, lite, liteTransfer, expandItems };
})(typeof self !== 'undefined' ? self : globalThis);
