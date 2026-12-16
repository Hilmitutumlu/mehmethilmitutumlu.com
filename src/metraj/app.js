/* Metraj Aracı – sayfa davranışı */
(function () {
  'use strict';
  const C = window.MetrajCore;
  const $ = s => document.querySelector(s);
  const fmt = (v, d = 2) => C.fmt(v, d);
  const escH = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const parseNum = s => { const v = parseFloat(String(s ?? '').trim().replace(/\s/g, '').replace(',', '.')); return Number.isFinite(v) ? v : NaN; };
  const COLORS = ['#1f6feb', '#1a7f37', '#bf3989', '#9a6700', '#8250df', '#cf222e', '#0a7ea4', '#d4570b', '#57606a', '#116329', '#953800', '#6639ba'];
  const LS = 'metraj.';

  const S = {
    fileName: '', fileKey: '', doc: null, prep: null, model: null, res: null,
    roles: {}, unit: 'cm', mode: 'auto', H: NaN, doorH: 2.1, winH: 1.5, t: 0.15, yanak: 0.10, sade: true,
    roomOv: {}, itemMove: {}, planOv: {}, sel: null, view: null, colorOf: {}
  };

  // ---------------- dosya ----------------
  const drop = $('#drop'), fileIn = $('#dosya'), msgEl = $('#dosyaMsg');
  function msg(t, cls) { msgEl.textContent = t || ''; msgEl.className = 'msg' + (cls ? ' ' + cls : ''); }

  fileIn.addEventListener('change', () => { if (fileIn.files[0]) handleFile(fileIn.files[0]); fileIn.value = ''; });
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) handleFile(f); });
  document.querySelectorAll('[data-ornek]').forEach(b => b.addEventListener('click', async () => {
    const url = b.dataset.ornek;
    try {
      msg('Örnek çizim açılıyor…');
      const r = await fetch(url);
      if (!r.ok) throw new Error('indirilemedi');
      const buf = await r.arrayBuffer();
      await openBytes(url.split('/').pop(), new Uint8Array(buf), 'dxf');
    } catch (e) {
      msg('Örnek dosya açılamadı. Sayfa dosyaya çift tıklanarak açıldıysa örnekler çalışmaz; siteden ya da yerel sunucudan açın.', 'err');
    }
  }));

  async function handleFile(file) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (ext === 'pdf') {
      msg('PDF dosyasından metraj güvenilir çıkmaz: ölçek, katmanlar ve kapalı oda sınırları PDF\'te kaybolur. Aynı çizimi AutoCAD\'den DWG olarak verin ya da Farklı Kaydet (SAVEAS) ile DXF kaydedin.', 'err');
      return;
    }
    if (!['dxf', 'dwg'].includes(ext)) { msg('Yalnızca .dwg ve .dxf dosyaları okunur.', 'err'); return; }
    if (file.size > 150 * 1024 * 1024) { msg('Dosya çok büyük (150 MB üstü). Gereksiz katmanları ve xref\'leri silip PURGE (TEMİZLE) yaptıktan sonra deneyin.', 'err'); return; }
    msg('Dosya okunuyor…');
    const buf = new Uint8Array(await file.arrayBuffer());
    await openBytes(file.name, buf, ext, file.size);
  }

  let dwgLib = null;
  async function dwgToDxf(bytes) {
    if (location.protocol === 'file:') throw new Error('DWG okuyucu, sayfa dosyaya çift tıklanarak açıldığında çalışmaz. Sayfayı siteden açın ya da çizimi DXF kaydedin.');
    if (!dwgLib) {
      msg('DWG okuyucu yükleniyor (ilk seferde ~8 MB)…');
      const mod = await import('./lib/libredwg/dist/libredwg-web.js');
      dwgLib = await mod.LibreDwg.create();
    }
    msg('DWG çözülüyor…');
    await new Promise(r => setTimeout(r, 30));
    const out = dwgLib.dwg_write_dxf(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    if (!out || !out.length) throw new Error('Bu DWG dosyası okunamadı. AutoCAD\'de Farklı Kaydet (SAVEAS) ile DXF kaydedip onu yükleyin.');
    return out;
  }

  async function openBytes(name, bytes, ext, size) {
    try {
      let dxfBytes = bytes;
      if (ext === 'dwg') {
        const head = new TextDecoder('latin1').decode(bytes.subarray(0, 6));
        if (!/^AC10\d\d/.test(head)) throw new Error('Bu dosya DWG gibi görünmüyor.');
        dxfBytes = await dwgToDxf(bytes);
      }
      msg('Çizim çözümleniyor…');
      await new Promise(r => setTimeout(r, 20));
      const doc = C.loadDxfBytes(dxfBytes);
      const prep = C.prepare(doc);
      if (ext === 'dwg') {
        const n = prep.fl.prims.length, geo = prep.fl.prims.filter(p => p.t !== 'text').length;
        const sz = size || bytes.length;
        if ((sz > 300000 && n < sz / 3000) || (n && !geo)) throw new Error(`Bu DWG dosyası tarayıcıdaki okuyucuyla tam açılamadı: ${(sz / 1048576).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} MB dosyadan yalnız ${n.toLocaleString('tr-TR')} öğe${geo ? '' : ' (hiç çizgi yok)'} okunabildi. Bu durum çoğunlukla ST4, ideCAD, Probina gibi programların kaydettiği DWG'lerde olur. Dosyayı AutoCAD'de açıp Farklı Kaydet (SAVEAS) ile "AutoCAD 2013 DXF" olarak kaydedin ya da statik programından doğrudan DXF alın, sonra onu yükleyin.`);
      }
      if (!prep.fl.prims.length) throw new Error('Çizimin model alanında okunabilir çizgi bulunamadı.');
      S.fileName = name;
      S.fileKey = LS + 'f.' + name + '.' + (size || bytes.length);
      S.doc = doc; S.prep = prep;
      S.roles = Object.assign({}, prep.roles);
      S.unit = prep.unitInfo.unit;
      S.mode = 'auto'; S.roomOv = {}; S.itemMove = {}; S.planOv = {}; S.sadeSaved = undefined; S.sel = null; S.view = null;
      // bu dosya için daha önce yapılan düzeltmeler
      try {
        const saved = JSON.parse(localStorage.getItem(S.fileKey) || 'null');
        if (saved) {
          Object.keys(saved.roles || {}).forEach(l => { if (l in S.roles) S.roles[l] = saved.roles[l]; });
          if (saved.unit) S.unit = saved.unit;
          if (saved.mode) S.mode = saved.mode;
          S.roomOv = saved.roomOv || {}; S.itemMove = saved.itemMove || {}; S.planOv = saved.planOv || {};
          if (saved.sade !== undefined) S.sadeSaved = saved.sade;
        }
      } catch (_) { /* yok say */ }
      S.doorH = parseNum(localStorage.getItem(LS + 'doorH')) || 2.1;
      S.winH = parseNum(localStorage.getItem(LS + 'winH')) || 1.5;
      { const t = parseNum(localStorage.getItem(LS + 't')); S.t = t >= 0 && t <= 1 ? t : 0.15; }
      { const y = parseNum(localStorage.getItem(LS + 'yanak')); S.yanak = y >= 0 && y <= 1 ? y : 0.10; }
      const ents = prep.fl.prims.length;
      $('#dosyaAdi').textContent = '· ' + name;
      msg('Odalar, katlar ve kotlar aranıyor…');
      await new Promise(r => setTimeout(r, 20));
      buildOnly();
      msg(S.model.mode === 'kalip' ? `${name} okundu: ${prep.layerNames.length} katman, ${ents.toLocaleString('tr-TR')} çizim öğesi. Statik proje: ${S.model.kalip.plans.length} plan (kalıp ve temel) okundu.` : `${name} okundu: ${prep.layerNames.length} katman, ${ents.toLocaleString('tr-TR')} çizim öğesi, ${S.model.rooms.length} oda${S.model.plans.length ? ', ' + S.model.plans.length + ' kat planı' : ''}.`, 'ok');
      S.sade = S.sadeSaved !== undefined ? S.sadeSaved : S.model.plans.length > 0;
      // kat yüksekliği projede varsa sorma
      const plans = S.model.plans || [];
      const missing = plans.filter(pl => !(pl.H > 0) && !(S.planOv[pl.id] && S.planOv[pl.id].H > 0));
      const last = parseNum(localStorage.getItem(LS + 'H'));
      const kp = (S.model.kalip && S.model.kalip.plans || []).filter(p => !p.temel);
      if (plans.length && !missing.length) {
        const hs = plans.map(pl => pl.H).sort((a, b) => a - b);
        S.H = hs[Math.floor(hs.length / 2)];
      } else if (kp.length && kp.every(p => p.H > 0) && S.model.rooms.length < 3) {
        // statik/kalıp projesi: kat yükseklikleri kotlardan bulundu, sorulmaz
        const hs = kp.map(p => p.H).sort((a, b) => a - b);
        S.H = hs[Math.floor(hs.length / 2)];
      } else {
        S.H = await askHeight(plans.length ? missing.map(pl => pl.name) : null);
      }
      $('#sonuc').classList.remove('hidden');
      fillSettings();
      renderLayers();
      afterBuild();
      $('#ayarKart').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) {
      console.error(e);
      let t = e && e.message ? e.message : String(e);
      if (e && e.code === 'BINARY_DXF') t = 'Bu DXF ikili (binary) biçimde. AutoCAD\'de Farklı Kaydet → DXF seçerken Araçlar → Seçenekler\'den "ASCII" biçimini seçin ya da dosyayı DWG olarak yükleyin.';
      msg(t, 'err');
    }
  }

  // ---------------- kat yüksekliği sorusu ----------------
  function askHeight(missingPlans) {
    return new Promise(resolve => {
      const dlg = $('#yukseklikSor'), inp = $('#soruH'), m = $('#soruMsg');
      $('#soruNot').textContent = missingPlans && missingPlans.length
        ? `Şu paftalarda kat kotu bulunamadı: ${missingPlans.join(', ')}. Bunlar için kat yüksekliğini (döşeme üstünden bir üst döşemenin üstüne) yazın; duvar yüksekliği bundan döşeme kalınlığı düşülerek bulunur.`
        : 'Çizimde kat kotları bulunamadı. Döşeme üstünden bir üst döşemenin üstüne kat yüksekliğini yazın; duvar yüksekliği bundan döşeme kalınlığı düşülerek bulunur. Farklı yükseklikteki kat ya da odaları sonra tek tek değiştirebilirsiniz.';
      const last = localStorage.getItem(LS + 'H');
      inp.value = last ? fmtIn(parseNum(last)) : '';
      m.textContent = '';
      const form = $('#yukseklikForm');
      const onSubmit = e => {
        const v = parseNum(inp.value);
        if (!(v >= 0.5 && v <= 20)) { e.preventDefault(); m.textContent = 'Lütfen 0,5 ile 20 m arasında bir yükseklik yazın.'; inp.focus(); return; }
        form.removeEventListener('submit', onSubmit);
        dlg.removeEventListener('cancel', onCancel);
        localStorage.setItem(LS + 'H', String(v));
        resolve(v);
      };
      const onCancel = e => { e.preventDefault(); m.textContent = 'Hesap için kat yüksekliği gerekli.'; };
      form.addEventListener('submit', onSubmit);
      dlg.addEventListener('cancel', onCancel);
      if (typeof dlg.showModal === 'function') { if (!dlg.open) dlg.showModal(); }
      else { // çok eski tarayıcı
        const v = parseNum(window.prompt('Kat yüksekliği kaç metre?', inp.value || '2,80'));
        resolve(v >= 0.5 && v <= 20 ? v : 2.8);
        return;
      }
      setTimeout(() => { inp.focus(); inp.select(); }, 30);
    });
  }
  const fmtIn = v => Number.isFinite(v) ? String(Math.round(v * 1000) / 1000).replace('.', ',') : '';

  // ---------------- ayarlar ----------------
  function fillSettings() {
    $('#katH').value = fmtIn(S.H);
    $('#birim').value = S.unit;
    $('#kapiH').value = fmtIn(S.doorH);
    $('#pencereH').value = fmtIn(S.winH);
    $('#yontem').value = S.mode;
    $('#dosemeT').value = fmtIn(S.t);
    $('#yanak').value = fmtIn(S.yanak * 100);
    $('#sade').checked = S.sade;
    const ui = S.prep.unitInfo;
    $('#birimNot').textContent = ui.note || (ui.fromFile ? `Birim dosyadan okundu: ${ui.fromFile}.` : '');
  }
  function save() {
    try { localStorage.setItem(S.fileKey, JSON.stringify({ roles: S.roles, unit: S.unit, mode: S.mode, roomOv: S.roomOv, itemMove: S.itemMove, planOv: S.planOv, sade: S.sade })); } catch (_) { /* dolu */ }
  }
  $('#katH').addEventListener('change', e => {
    const v = parseNum(e.target.value);
    if (!(v >= 0.5 && v <= 20)) { e.target.value = fmtIn(S.H); return; }
    S.H = v; localStorage.setItem(LS + 'H', String(v)); e.target.value = fmtIn(v); recompute();
  });
  $('#kapiH').addEventListener('change', e => { const v = parseNum(e.target.value); if (v >= 0 && v <= 10) { S.doorH = v; localStorage.setItem(LS + 'doorH', String(v)); } e.target.value = fmtIn(S.doorH); recompute(); });
  $('#pencereH').addEventListener('change', e => { const v = parseNum(e.target.value); if (v >= 0 && v <= 10) { S.winH = v; localStorage.setItem(LS + 'winH', String(v)); } e.target.value = fmtIn(S.winH); recompute(); });
  $('#dosemeT').addEventListener('change', e => { const v = parseNum(e.target.value); if (v >= 0 && v <= 1) { S.t = v; localStorage.setItem(LS + 't', String(v)); } e.target.value = fmtIn(S.t); recompute(); });
  $('#yanak').addEventListener('change', e => { const v = parseNum(e.target.value); if (v >= 0 && v <= 100) { S.yanak = v / 100; localStorage.setItem(LS + 'yanak', String(v / 100)); } e.target.value = fmtIn(S.yanak * 100); recompute(); });
  $('#sade').addEventListener('change', e => { S.sade = e.target.checked; save(); recompute(); });
  $('#birim').addEventListener('change', e => { S.unit = e.target.value; S.view = null; save(); rebuild(); });
  $('#yontem').addEventListener('change', e => { S.mode = e.target.value; S.view = null; save(); rebuild(); });

  function renderLayers() {
    const tb = $('#katmanTablo tbody');
    const st = S.prep.stats;
    const names = S.prep.layerNames.slice().sort((a, b) => a.localeCompare(b, 'tr'));
    $('#katmanSay').textContent = `(${names.length})`;
    tb.innerHTML = names.map(n => {
      const s = st[n];
      const parts = [];
      if (s.closed) parts.push(`${s.closed} kapalı`);
      if (s.open) parts.push(`${s.open} açık çizgi`);
      if (s.text) parts.push(`${s.text} yazı`);
      const opts = Object.entries(C.ROLE_LABELS).map(([k, v]) => `<option value="${k}"${S.roles[n] === k ? ' selected' : ''}>${escH(v)}</option>`).join('');
      return `<tr><td>${escH(n)}</td><td>${parts.join(', ')}</td><td><select data-layer="${escH(n)}">${opts}</select></td></tr>`;
    }).join('');
    tb.querySelectorAll('select').forEach(sel => sel.addEventListener('change', () => {
      S.roles[sel.dataset.layer] = sel.value; save(); rebuild();
    }));
  }

  // ---------------- hesap ----------------
  function buildOnly() {
    S.model = C.buildModel(S.doc, S.prep.fl, { unit: S.unit, roles: S.roles, mode: S.mode });
  }
  function rebuild() { buildOnly(); afterBuild(); }
  function afterBuild() {
    S.colorOf = {};
    S.model.rooms.forEach((r, i) => { S.colorOf[r.key] = COLORS[i % COLORS.length]; });
    const w = $('#uyarilar');
    const ws = S.model.warnings.slice();
    if (S.model.mode === 'face' && S.model.rooms.length) ws.unshift('Çizimde oda sınırı katmanı bulunamadı; odalar duvar çizgileri ve oda adı yazılarından çıkarıldı. Planı kontrol edin.');
    w.innerHTML = ws.map(t => `<li>${escH(t)}</li>`).join('');
    renderPlans();
    renderChecks();
    renderPlan();
    recompute();
  }

  function recompute() {
    if (!S.model) return;
    S.res = C.compute(S.model, { H: S.H, t: S.t, yanak: S.yanak, onlyExplicit: S.sade, plans: S.planOv, doorH: S.doorH, winH: S.winH, rooms: S.roomOv, itemMove: S.itemMove }, S.roles);
    { const po = id => { const k = (S.model.plans || []).findIndex(p => p.id === id); return k < 0 ? 999 : k; };
      S.res.rooms.sort((a, b) => po(a.plan) - po(b.plan) || String(a.code || a.name).localeCompare(String(b.code || b.name), 'tr', { numeric: true })); }
    renderRooms();
    renderKalip();
    renderTotals();
    updatePlanLabels();
  }


  // ---------------- katlar ve proje kontrolü ----------------
  const fmtKot = v => v === null || v === undefined ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '±') + fmt(Math.abs(v));
  function renderPlans() {
    const box = $('#katlar');
    const pls = S.model.plans || [];
    if (!pls.length) { box.innerHTML = ''; return; }
    box.innerHTML = `<table><thead><tr><th>Kat planı</th><th>Oda</th><th>Döşeme kotu</th><th>Kat yüksekliği (m)</th><th>Nereden</th></tr></thead><tbody>${pls.map(pl => {
      const ov = S.planOv[pl.id] && S.planOv[pl.id].H;
      return `<tr><td>${escH(pl.name)}</td><td>${pl.rooms.length}</td><td>${pl.kotPair ? fmtKot(pl.kotPair[0]) + ' / ' + fmtKot(pl.kotPair[1]) : fmtKot(pl.kot)}</td>
        <td><input type="text" inputmode="decimal" data-plan="${pl.id}" value="${ov ? fmtIn(ov) : (pl.H ? fmtIn(pl.H) : '')}" placeholder="${fmtIn(S.H)}"></td>
        <td class="note">${escH(ov ? 'elle girildi' : pl.H ? pl.Hsrc : 'bulunamadı, üstteki kat yüksekliği kullanılıyor')}</td></tr>`;
    }).join('')}</tbody></table><p class="hint">Duvar yüksekliği = kat yüksekliği − döşeme kalınlığı (${fmt(S.t)} m). Kotlar planlardaki kot yazılarından okunur; çift yazılan kotlarda (kaba/bitmiş) küçük olan alınır.</p>`;
    box.querySelectorAll('input[data-plan]').forEach(inp => inp.addEventListener('change', () => {
      const id = inp.dataset.plan, v = parseNum(inp.value);
      const pl = pls.find(q => q.id === id);
      if (v >= 0.5 && v <= 20 && !(pl && pl.H && Math.abs(v - pl.H) < 1e-6)) S.planOv[id] = { H: v }; else delete S.planOv[id];
      save(); renderPlans(); recompute();
    }));
  }
  function renderChecks() {
    const box = $('#kontrol');
    const ch = S.model.checks;
    if (!ch || !(S.model.plans || []).length) { box.innerHTML = ''; return; }
    const li = (arr, cls) => arr.map(t => `<li class="${cls}">${escH(typeof t === 'string' ? t : t.text)}</li>`).join('');
    const bad = ch.axisIssues.length + ch.codeIssues.length + ch.areaIssues.length + ch.dimIssues.length;
    box.innerHTML = `<div class="kontrol"><h3>Proje kontrolü ${bad ? `· ${bad} nokta kontrol edilmeli` : '· sorun bulunmadı'}</h3>
      <ul>${li(ch.summary, 'good')}${(S.model.plans || []).map(pl => `<li class="good">${escH(pl.name)}: ${pl.rooms.length} oda${pl.kot !== null ? ', döşeme kotu ' + fmtKot(pl.kot) : ''}${pl.H ? ', kat yüksekliği ' + fmt(pl.H) + ' m' : ''}</li>`).join('')}</ul>
      ${ch.axisIssues.length ? `<strong>Akslar</strong><ul>${li(ch.axisIssues, 'bad')}</ul>` : ''}
      ${ch.codeIssues.length ? `<strong>Mahal numaraları</strong><ul>${li(ch.codeIssues, 'bad')}</ul>` : ''}
      ${ch.areaIssues.length ? `<strong>Yazılı alan ile hesaplanan alan farklı (%3 üstü)</strong><ul>${li(ch.areaIssues, 'bad')}</ul>` : ''}
      ${ch.dimIssues.length ? `<strong>Elle değiştirilmiş ölçü yazıları</strong><ul>${li(ch.dimIssues.slice(0, 30), 'bad')}${ch.dimIssues.length > 30 ? `<li>… ve ${ch.dimIssues.length - 30} ölçü daha</li>` : ''}</ul>` : ''}
    </div>`;
  }

  // ---------------- oda çizimi (ölçülü kroki) ----------------
  function simplifyPoly(pts) {
    let a = pts.slice();
    if (a.length > 2 && Math.hypot(a[0].x - a[a.length - 1].x, a[0].y - a[a.length - 1].y) < 1e-6) a.pop();
    let changed = true;
    while (changed && a.length > 3) {
      changed = false;
      for (let i = 0; i < a.length; i++) {
        const p = a[(i - 1 + a.length) % a.length], q = a[i], r = a[(i + 1) % a.length];
        const l1 = Math.hypot(q.x - p.x, q.y - p.y), l2 = Math.hypot(r.x - q.x, r.y - q.y);
        const cross = Math.abs((q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x));
        if (l1 < 0.02 || (l1 * l2 > 0 && cross / (l1 * l2) < 0.01)) { a.splice(i, 1); changed = true; break; }
      }
    }
    return a;
  }
  function roomSketch(r) {
    let pts = simplifyPoly(r.pts);
    if (C.polyArea(pts) < 0) pts = pts.slice().reverse();
    const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const W = 520, Hh = 330, m = 46;
    const sc = Math.min((W - 2 * m) / Math.max(x1 - x0, 0.1), (Hh - 2 * m) / Math.max(y1 - y0, 0.1));
    const ox = (W - (x1 - x0) * sc) / 2, oy = (Hh - (y1 - y0) * sc) / 2;
    const X = p => ox + (p.x - x0) * sc, Y = p => Hh - oy - (p.y - y0) * sc;
    let g = `<polygon points="${pts.map(p => X(p).toFixed(1) + ',' + Y(p).toFixed(1)).join(' ')}" fill="#eef4ff" stroke="#1f2937" stroke-width="1.5"/>`;
    const n = pts.length;
    const minL = n > 14 ? 0.5 : 0.25;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      const L = Math.hypot(b.x - a.x, b.y - a.y);
      if (L < minL) continue;
      const ax = X(a), ay = Y(a), bx = X(b), by = Y(b);
      const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1;
      // dışa dönük normal (ekranda y aşağı; saat yönü tersi poligon ekranda saat yönü)
      let nx = -dy / l, ny = dx / l;
      // yazıyı her zaman oda dışına koy: kenar ortasından biraz ötedeki nokta odanın içindeyse yönü çevir
      const tx = (ax + bx) / 2 + nx * 3, ty = (ay + by) / 2 + ny * 3;
      const inside = C.inPoly({ x: x0 + (tx - ox) / sc, y: y0 + (Hh - oy - ty) / sc }, pts);
      if (!inside) { nx = -nx; ny = -ny; }
      const mx = (ax + bx) / 2 - nx * 12, my = (ay + by) / 2 - ny * 12;
      let ang = Math.atan2(dy, dx) * 180 / Math.PI;
      if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
      g += `<text class="dimt" x="${mx.toFixed(1)}" y="${my.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" transform="rotate(${ang.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)})">${fmt(L)}</text>`;
    }
    // kapı ve pencereler: en yakın kenara izdüşüm
    const mark = (o, cls) => {
      let best = null, bd = Infinity;
      for (let i = 0; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % n];
        const vx = b.x - a.x, vy = b.y - a.y, L2 = vx * vx + vy * vy;
        if (!L2) continue;
        let t = ((o.mid.x - a.x) * vx + (o.mid.y - a.y) * vy) / L2; t = Math.max(0, Math.min(1, t));
        const px = a.x + vx * t, py = a.y + vy * t, d = Math.hypot(o.mid.x - px, o.mid.y - py);
        if (d < bd) { bd = d; best = { a, b, t, L: Math.sqrt(L2) }; }
      }
      if (!best) return '';
      const hw = Math.min(o.w / 2 / best.L, 0.5);
      const t0 = Math.max(0, best.t - hw), t1 = Math.min(1, best.t + hw);
      const P = t => ({ x: best.a.x + (best.b.x - best.a.x) * t, y: best.a.y + (best.b.y - best.a.y) * t });
      const p0 = P(t0), p1 = P(t1);
      return `<line class="${cls}" x1="${X(p0).toFixed(1)}" y1="${Y(p0).toFixed(1)}" x2="${X(p1).toFixed(1)}" y2="${Y(p1).toFixed(1)}"><title>${escH((o.code ? o.code + ' ' : '') + fmt(o.w) + (o.h ? ' × ' + fmt(o.h) : '') + ' m')}</title></line>`;
    };
    r.doors.forEach(d => { g += mark(d, 'door'); });
    r.wins.forEach(w => { g += mark(w, 'win'); });
    const ip = C.interiorPoint(pts);
    const nm = r.name.length > 26 ? r.name.slice(0, 25) + '…' : r.name;
    g += `<text class="nm" x="${X(ip).toFixed(1)}" y="${(Y(ip) - 4).toFixed(1)}" text-anchor="middle">${escH(nm)}</text>`;
    g += `<text class="ar" x="${X(ip).toFixed(1)}" y="${(Y(ip) + 11).toFixed(1)}" text-anchor="middle">${fmt(r.area)} m²</text>`;
    g += `<text class="sz" x="${W / 2}" y="${Hh - 4}" text-anchor="middle">dış ölçüler ${fmt(x1 - x0)} × ${fmt(y1 - y0)} m · çevre ${fmt(r.perim)} m · duvar yüksekliği ${fmt(r.h)} m</text>`;
    g += `<g class="leg"><line class="door" x1="6" y1="10" x2="20" y2="10"/><text x="24" y="13">kapı</text><line class="win" x1="56" y1="10" x2="70" y2="10"/><text x="74" y="13">pencere</text></g>`;
    return `<svg viewBox="0 0 ${W} ${Hh}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escH(r.name)} ölçülü çizimi">${g}</svg>`;
  }

  // ---------------- plan ----------------
  const planEl = $('#plan');
  function svgEl(tag, attrs) { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; }
  const P = p => `${+p.x.toFixed(3)},${+(-p.y).toFixed(3)}`;

  function renderPlan() {
    const m = S.model;
    planEl.innerHTML = '';
    const svg = svgEl('svg', { xmlns: 'http://www.w3.org/2000/svg' });
    const showAll = $('#tumCizim').checked;
    const k = C.UNITS[S.unit];
    const paths = { wall: [], geo: [], dim: [] };
    let count = 0;
    const roleOf = l => S.roles[l] || 'auto';
    for (const p of m.prims) {
      if (p.t === 'text') continue;
      const r = roleOf(p.layer);
      const cls = (r === 'wall' || r === 'window' || r === 'door' || r === 'room') ? 'wall' : r === 'ignore' ? 'dim' : 'geo';
      if (!showAll && cls !== 'wall') continue;
      if (++count > 120000) break;
      const arr = paths[cls];
      if (p.t === 'seg') arr.push(`M${P(p.a)}L${P(p.b)}`);
      else if (p.pts) arr.push('M' + p.pts.map(P).join('L') + ((p.closed || p.t === 'circle') ? 'Z' : ''));
      else if (p.loops) p.loops.forEach(l => arr.push('M' + l.map(P).join('L') + 'Z'));
    }
    for (const cls of ['dim', 'geo', 'wall']) if (paths[cls].length) svg.appendChild(svgEl('path', { class: 'geo ' + cls, d: paths[cls].join('') }));
    const roomsG = svgEl('g', { id: 'odaKatmani' });
    m.rooms.forEach(r => {
      const pg = svgEl('polygon', { class: 'room', points: r.pts.map(P).join(' '), fill: S.colorOf[r.key], stroke: S.colorOf[r.key], 'data-key': r.key });
      pg.addEventListener('click', ev => { ev.stopPropagation(); select(r.key, true); });
      roomsG.appendChild(pg);
    });
    svg.appendChild(roomsG);
    const lblG = svgEl('g', { id: 'etiketler' });
    m.rooms.forEach(r => {
      const t = svgEl('text', { class: 'lbl', x: r.ip.x, y: -r.ip.y, 'text-anchor': 'middle', 'data-key': r.key });
      lblG.appendChild(t);
    });
    svg.appendChild(lblG);
    planEl.appendChild(svg);
    if (!S.view) fit();
    applyView();
  }

  // görünüm: merkez (cx, cy) ve piksel başına birim (s); pencere boyutundan bağımsız
  const planSize = () => { const r = planEl.getBoundingClientRect(); return { W: Math.max(r.width, 50) || 800, H: Math.max(r.height, 50) || 500, r }; };
  function fit() {
    const m = S.model;
    let b = m.extent;
    if (m.rooms.length) {
      const xs = [], ys = [];
      m.rooms.forEach(r => { xs.push(r.bbox.x0, r.bbox.x1); ys.push(r.bbox.y0, r.bbox.y1); });
      b = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    }
    const w = Math.max(b.x1 - b.x0, 1), h = Math.max(b.y1 - b.y0, 1);
    const { W, H } = planSize();
    S.view = { cx: (b.x0 + b.x1) / 2, cy: -(b.y0 + b.y1) / 2, s: Math.max(w / W, h / H) * 1.12 };
  }
  function applyView() {
    const svg = planEl.querySelector('svg');
    if (!svg || !S.view) return;
    const { W, H } = planSize();
    const { cx, cy, s } = S.view;
    svg.setAttribute('viewBox', `${cx - s * W / 2} ${cy - s * H / 2} ${s * W} ${s * H}`);
    const fs = s * 13;
    svg.querySelectorAll('.lbl').forEach(t => { t.style.fontSize = fs + 'px'; t.style.strokeWidth = fs * 0.25 + 'px'; t.querySelectorAll('tspan').forEach((x, i) => { if (i) x.setAttribute('dy', fs * 1.15); }); });
  }
  function updatePlanLabels() {
    if (!S.res) return;
    const byKey = {};
    S.res.rooms.forEach(r => { byKey[r.key] = r; });
    planEl.querySelectorAll('text.lbl').forEach(t => {
      const r = byKey[t.dataset.key];
      if (!r) return;
      const x = t.getAttribute('x');
      t.innerHTML = `<tspan x="${x}">${escH(r.name)}</tspan><tspan class="a" x="${x}">${fmt(r.area)} m²</tspan>`;
    });
    planEl.querySelectorAll('polygon.room').forEach(pg => pg.classList.toggle('off', !!(byKey[pg.dataset.key] && byKey[pg.dataset.key].off)));
    applyView();
  }
  $('#sigdir').addEventListener('click', () => { fit(); applyView(); });
  $('#tumCizim').addEventListener('change', () => { renderPlan(); updatePlanLabels(); });
  window.addEventListener('resize', () => applyView());

  // yakınlaştırma / kaydırma
  planEl.addEventListener('wheel', e => {
    if (!S.view) return;
    e.preventDefault();
    const { W, H, r } = planSize();
    const v = S.view;
    const px = e.clientX - r.left - W / 2, py = e.clientY - r.top - H / 2;
    const z = Math.exp((e.deltaY > 0 ? 1 : -1) * 0.18);
    // imlecin altındaki nokta yerinde kalsın
    S.view = { cx: v.cx + px * v.s * (1 - z), cy: v.cy + py * v.s * (1 - z), s: v.s * z };
    applyView();
  }, { passive: false });
  let drag = null;
  planEl.addEventListener('pointerdown', e => { if (!S.view) return; drag = { x: e.clientX, y: e.clientY, v: Object.assign({}, S.view), moved: false }; planEl.setPointerCapture(e.pointerId); });
  planEl.addEventListener('pointermove', e => {
    if (!drag) return;
    if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) > 3) { drag.moved = true; planEl.classList.add('drag'); }
    if (!drag.moved) return;
    S.view = { cx: drag.v.cx - (e.clientX - drag.x) * drag.v.s, cy: drag.v.cy - (e.clientY - drag.y) * drag.v.s, s: drag.v.s };
    applyView();
  });
  const endDrag = e => {
    if (!drag) return;
    const moved = drag.moved; drag = null; planEl.classList.remove('drag');
    if (!moved && e.type === 'pointerup') {
      // tıklama: altındaki odayı seç
      const el = document.elementsFromPoint(e.clientX, e.clientY).find(x => x.classList && x.classList.contains('room'));
      if (el) select(el.dataset.key, true);
    }
  };
  planEl.addEventListener('pointerup', endDrag);
  planEl.addEventListener('pointercancel', endDrag);

  function select(key, scroll) {
    S.sel = key;
    planEl.querySelectorAll('polygon.room').forEach(p => p.classList.toggle('sel', p.dataset.key === key));
    document.querySelectorAll('.roomcard').forEach(c => c.classList.toggle('sel', c.dataset.key === key));
    if (scroll) { const c = document.querySelector(`.roomcard[data-key="${CSS.escape(key)}"]`); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  }

  // ---------------- oda tabloları ----------------
  function cell(v, cls = '') { return `<td class="n ${cls}">${v === undefined ? '' : fmt(v)}</td>`; }
  function rowHtml(row, roomKey, roomOpts) {
    const doubt = row.doubt;
    let note = '';
    if (row.m3 !== undefined) note = `${fmt(row.m3)} m³`;
    if (row.adet !== undefined && row.group === 'oda') note = `${row.adet} adet`;
    if (row.not) note += (note ? ' · ' : '') + `<small>${escH(row.not)}</small>`;
    if (row.group === 'katman') {
      const n = row.adet > 1 ? `${row.adet} parça` : '1 parça';
      note = escH(n) + (doubt ? ` · <span class="badge doubt">şüpheli</span> ${escH(row.why)}` : '');
      const cur = row.roomKey === null ? '' : row.roomKey;
      const orig = row.__orig;
      note += ` <select class="move" data-move="${escH(orig)}" title="Bu kalemi başka odaya taşı"><option value="">Oda dışı</option>${roomOpts.map(o => `<option value="${escH(o.key)}"${o.key === cur ? ' selected' : ''}>${escH(o.name)}</option>`).join('')}</select>`;
    }
    const cls = [doubt ? 'doubt' : '', row.strong ? 'strong' : ''].join(' ');
    return `<tr class="${cls}"><td>${escH(row.kalem)}</td>${cell(row.m2, row.m2 < 0 ? 'neg' : '')}${cell(row.mtul)}<td class="note">${note}</td></tr>`;
  }

  function attachOrig(res) {
    // taşıma anahtarı: kalemin özgün odası|katman
    const origOf = new Map();
    for (const it of S.model.items) origOf.set(((S.itemMove[it.room + '|' + it.layer] !== undefined) ? S.itemMove[it.room + '|' + it.layer] : it.room) + '|' + it.layer, it.room + '|' + it.layer);
    const all = res.rooms.flatMap(r => r.rows).concat(res.outside.rows);
    all.forEach(row => { if (row.group === 'katman') row.__orig = origOf.get(row.roomKey + '|' + row.layer) || (row.roomKey + '|' + row.layer); });
  }

  function renderRooms() {
    const res = S.res;
    attachOrig(res);
    const box = $('#odalar');
    const roomOpts = res.rooms.map(r => ({ key: r.key, name: r.name }));
    const inc = res.rooms.filter(r => !r.off);
    const totA = inc.reduce((s, r) => s + r.area, 0);
    const nDoubt = res.rooms.reduce((s, r) => s + r.rows.filter(x => x.doubt).length + (r.doubts.length ? 1 : 0), 0) + res.outside.rows.filter(x => x.doubt).length;
    $('#odaOzet').textContent = res.rooms.length ? `· ${inc.length} oda · ${fmt(totA)} m² taban${nDoubt ? ` · ${nDoubt} şüpheli nokta` : ''}` : '';
    if (!res.rooms.length) {
      box.innerHTML = res.kalip && res.kalip.rows.length ? `<p class="msg">Bu çizimde oda bulunmadı; kalıp planı olarak okundu. Kolon, kiriş ve döşeme metrajı aşağıda.</p>` : `<p class="msg err">Oda bulunamadı. Katman tablosunda odaların kapalı sınır çizgilerinin bulunduğu katmanı "Oda sınırı" yapın ya da duvar katmanlarını "Duvar / kolon çizgisi" seçin. En sağlam yol: AutoCAD'de her oda için BOUNDARY (SINIR) komutuyla kapalı çoklu çizgi oluşturup ODA adlı katmana koymak.</p>` +
        (res.outside.rows.length ? outsideHtml(res, roomOpts) : '');
      bindRoomInputs();
      return;
    }
    let html = '';
    let lastPlan = null;
    res.rooms.slice().sort((a, b) => {
      const pa = S.model.plans.findIndex(p => p.id === a.plan), pb = S.model.plans.findIndex(p => p.id === b.plan);
      return (pa < 0 ? 999 : pa) - (pb < 0 ? 999 : pb) || String(a.code || a.name).localeCompare(String(b.code || b.name), 'tr', { numeric: true });
    }).forEach(r => {
      const ov = S.roomOv[r.key] || {};
      if (r.plan !== lastPlan && S.model.plans.length) {
        lastPlan = r.plan;
        const pl = S.model.plans.find(p => p.id === r.plan);
        const rs = res.rooms.filter(x => x.plan === r.plan && !x.off);
        html += `<h3 class="plangrup">${escH(pl ? pl.name : 'Kat planı dışında')} <small>· ${rs.length} oda · ${fmt(rs.reduce((s2, x) => s2 + x.area, 0))} m²${pl && r.H ? ` · kat yüksekliği ${fmt(r.H)} m` : ''}</small></h3>`;
      }
      const doors = r.doors.length ? `${r.doors.length} kapı` : 'kapı yok';
      const wins = r.wins.length ? `${r.wins.length} pencere` : 'pencere yok';
      html += `<div class="roomcard foy${r.off ? ' off' : ''}${S.sel === r.key ? ' sel' : ''}" data-key="${escH(r.key)}">
        <div class="roomhead">
          <span class="swatch" style="background:${S.colorOf[r.key]}"></span>
          <label class="nm">Oda adı<input type="text" data-f="name" value="${escH(r.name)}" placeholder="${escH(r.autoName)}"></label>
          <label class="sm">Duvar yüksekliği (m)<input type="text" inputmode="decimal" data-f="h" value="${ov.h ? fmtIn(ov.h) : ''}" placeholder="${fmtIn(r.h)}"></label>
          <label class="sm">Ek düşüm (m²)<input type="text" inputmode="decimal" data-f="extra" value="${ov.extraDeduct ? fmtIn(ov.extraDeduct) : ''}" placeholder="0"></label>
          <label class="check inline"><input type="checkbox" data-f="wet"${r.wet ? ' checked' : ''}> Islak hacim (duvar seramik)</label>
          <label class="check inline"><input type="checkbox" data-f="on"${r.off ? '' : ' checked'}> Hesaba kat</label>
          <span class="facts">${escH(r.planName ? r.planName + ' · ' : '')}${escH(doors)} · ${escH(wins)} · kat yük. ${fmt(r.H)} m (${escH(r.Hsrc || '')}) · ${escH(r.src)}${r.drawnArea ? ` · çizimde yazan ${fmt(r.drawnArea)} m²` : ''}</span>
        </div>
        ${r.doubts.length ? `<ul class="doubts">${r.doubts.map(d => `<li>${escH(d)}</li>`).join('')}</ul>` : ''}
        <div class="roombody"><div class="sketch">${roomSketch(r)}</div>
        <div class="tablewrap"><table class="qty"><thead><tr><th>Kalem</th><th class="n">m²</th><th class="n">mtül</th><th>Not</th></tr></thead><tbody>
        ${r.rows.map((row, i) => (i > 0 && row.group === 'katman' && r.rows[i - 1].group === 'oda' ? '<tr class="sub"><td colspan="4">Bu odadaki çizim kalemleri (katman katman)</td></tr>' : '') + rowHtml(row, r.key, roomOpts)).join('')}
        </tbody></table></div></div>
      </div>`;
    });
    if (res.outside.rows.length) html += outsideHtml(res, roomOpts);
    box.innerHTML = html;
    bindRoomInputs();
  }

  function outsideHtml(res, roomOpts) {
    return `<div class="roomcard" data-key="">
      <div class="roomhead"><strong>Hiçbir odanın içinde olmayan kalemler</strong><span class="facts">Genel toplama eklenir. Bir odaya aitse yanındaki listeden taşıyın.</span></div>
      <div class="tablewrap"><table class="qty"><thead><tr><th>Kalem</th><th class="n">m²</th><th class="n">mtül</th><th>Not</th></tr></thead><tbody>
      ${res.outside.rows.map(row => rowHtml(row, null, roomOpts)).join('')}</tbody></table></div></div>`;
  }

  function bindRoomInputs() {
    document.querySelectorAll('.roomcard').forEach(card => {
      const key = card.dataset.key;
      card.querySelector('.roomhead').addEventListener('click', e => { if (key && e.target.tagName !== 'INPUT') select(key, false); });
      card.querySelectorAll('[data-f]').forEach(inp => inp.addEventListener('change', () => {
        const ov = S.roomOv[key] || (S.roomOv[key] = {});
        const f = inp.dataset.f;
        if (f === 'name') ov.name = inp.value.trim() || undefined;
        else if (f === 'h') { const v = parseNum(inp.value); ov.h = v >= 0.5 && v <= 20 ? v : undefined; }
        else if (f === 'extra') { const v = parseNum(inp.value); ov.extraDeduct = v > 0 ? v : undefined; }
        else if (f === 'on') ov.off = !inp.checked;
        else if (f === 'wet') ov.wet = inp.checked;
        save(); recompute();
      }));
    });
    document.querySelectorAll('select.move').forEach(sel => sel.addEventListener('change', () => {
      S.itemMove[sel.dataset.move] = sel.value === '' ? null : sel.value;
      save(); recompute();
    }));
  }

  // ---------------- kalıp planı ----------------
  function renderKalip() {
    const K = S.res.kalip, box = $('#kalipKart');
    if (!K || !K.rows.length) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    const kats = K.katlar || [];
    $('#kalipOzet').textContent = kats.length > 1 ? `· ${kats.length} plan` : (kats[0] && !kats[0].temel ? `· kat yüksekliği ${fmt(kats[0].H)} m` : '');
    const head = '<tr><th>Eleman</th><th>Ad</th><th>Kesit</th><th class="n">Adet</th><th class="n">Boy / alan</th><th class="n">Beton m³</th><th class="n">Kalıp m²</th><th>Not</th></tr>';
    let h = `<thead>${head}</thead><tbody>`;
    kats.forEach(k => {
      const info = k.temel ? '' : ` · kat yüksekliği ${fmt(k.H)} m (${escH(k.Hsrc || '')}) · döşeme ${Math.round(k.t * 100)} cm`;
      h += `<tr class="sub"><td colspan="8"><b>${escH(k.kat)}</b>${k.kot !== null && k.kot !== undefined ? ' · kot ' + escH((k.kot > 0 ? '+' : '') + k.kot.toFixed(2).replace('.', ',')) : ''}${info}</td></tr>`;
      K.rows.filter(r => r.pi === k.pi).forEach(r => {
        h += `<tr class="${r.doubt ? 'doubt' : ''}"><td>${escH(r.tip)}</td><td>${escH(r.ad)}</td><td>${escH(r.olcu)}</td><td class="n">${r.adet}</td>${cell(r.alan !== undefined ? r.alan : r.boy)}${cell(r.beton)}${cell(r.kalip)}<td class="note">${escH(r.not || '')}</td></tr>`;
      });
      if (k.tipler.length > 1 || kats.length === 1) k.tipler.forEach(t => { h += `<tr class="strong"><td>${escH(t.tip)} toplam</td><td></td><td></td><td></td><td></td>${cell(t.beton)}${cell(t.kalip)}<td></td></tr>`; });
      if (kats.length > 1) h += `<tr class="strong"><td>${escH(k.kat)} toplam</td><td></td><td></td><td></td><td></td>${cell(k.beton)}${cell(k.kalip)}<td></td></tr>`;
    });
    if (kats.length > 1) {
      h += '<tr class="sub"><td colspan="8"><b>Kat kat özet</b></td></tr>';
      kats.forEach(k => { h += `<tr><td>${escH(k.kat)}</td><td colspan="4">${escH(k.tipler.map(t => t.tip).join(', '))}</td>${cell(k.beton)}${cell(k.kalip)}<td></td></tr>`; });
    }
    h += '<tr class="sub"><td colspan="8">Genel toplam</td></tr>';
    K.totals.forEach(t => { h += `<tr class="strong"><td>${escH(t.tip)}</td><td></td><td></td><td class="n">${t.adet}</td><td></td>${cell(t.beton)}${cell(t.kalip)}<td class="note">${t.eksik ? `${t.eksik} elemanın ölçüsü bulunamadı, toplama girmedi` : ''}</td></tr>`; });
    const sb = K.totals.reduce((s, t) => s + t.beton, 0), sk = K.totals.reduce((s, t) => s + t.kalip, 0);
    h += `<tr class="strong"><td>Hepsi</td><td></td><td></td><td></td><td></td>${cell(sb)}${cell(sk)}<td>${K.dropped ? escH(`${K.dropped} kopya plan (donatı paftası, kolon aplikasyonu vb.) sayılmadı`) : ''}</td></tr></tbody>`;
    $('#kalipTablo').innerHTML = h;
  }


  // ---------------- toplam ----------------
  function renderTotals() {
    const res = S.res;
    const inc = res.rooms.filter(r => !r.off);
    let h = '<thead><tr><th>Kalem</th><th class="n">m²</th><th class="n">mtül</th><th>Not</th></tr></thead><tbody>';
    if (!inc.length && !res.totals.length && res.kalip && res.kalip.rows.length) {
      const K = res.kalip, sb = K.totals.reduce((s, t) => s + t.beton, 0), sk = K.totals.reduce((s, t) => s + t.kalip, 0);
      h += `<tr class="sub"><td colspan="4">Oda metrajı yok; beton ve kalıp (ayrıntı 4b'de)</td></tr><tr class="strong"><td>Kalıp</td>${cell(sk)}<td></td><td class="note">beton ${fmt(sb)} m³</td></tr>`;
    }
    if (inc.length) {
      h += `<tr class="sub"><td colspan="4">Oda listesi (${inc.length} oda)</td></tr>`;
      inc.forEach(r => {
        const net = r.rows.find(x => x.kalem.startsWith('Duvar sıvası'));
        h += `<tr><td>${escH(r.name)}</td>${cell(r.area)}${cell(r.perim)}<td class="note">${escH(r.planName ? r.planName + ' · ' : '')}taban alanı ve çevre · duvar sıvası ${fmt(net ? net.m2 : undefined)} m² · duvar yük. ${fmt(r.h)} m</td></tr>`;
      });
      h += `<tr class="total"><td>Toplam taban alanı</td>${cell(inc.reduce((s, r) => s + r.area, 0))}${cell(inc.reduce((s, r) => s + r.perim, 0))}<td class="note">çevre toplamı mtül sütununda</td></tr>`;
    }
    const odaT = res.totals.filter(t => t.group === 'oda');
    const katT = res.totals.filter(t => t.group !== 'oda');
    if (odaT.length) {
      h += '<tr class="sub"><td colspan="4">Oda kalemleri toplamı</td></tr>';
      odaT.forEach(t => { h += `<tr class="${t.strong ? 'strong' : ''}"><td>${escH(t.kalem)}</td>${cell(t.m2)}${cell(t.mtul)}<td class="note">${t.m3 !== undefined ? fmt(t.m3) + ' m³' : ''}${t.adet !== undefined ? t.adet + ' adet' : ''}</td></tr>`; });
      // kat kat özet
      if ((S.model.plans || []).length > 1) {
        h += '<tr class="sub"><td colspan="4">Kat kat özet</td></tr>';
        S.model.plans.forEach(pl => {
          const rs = inc.filter(r => r.plan === pl.id);
          if (!rs.length) return;
          const sum = k => rs.reduce((s2, r) => { const x = r.rows.find(q => q.kalem.startsWith(k)); return s2 + (x ? (x.m2 || x.mtul || 0) : 0); }, 0);
          h += `<tr><td>${escH(pl.name)}</td>${cell(rs.reduce((s2, r) => s2 + r.area, 0))}${cell(sum('Süpürgelik'))}<td class="note">${rs.length} oda · zemin m² · süpürgelik mtül · duvar sıvası ${fmt(sum('Duvar sıvası'))} m² · boya ${fmt(sum('Duvar boyası'))} m² · seramik ${fmt(sum('Duvar seramiği'))} m²</td></tr>`;
        });
      }
    }
    if (katT.length) {
      h += '<tr class="sub"><td colspan="4">Çizim kalemleri toplamı (katman katman, odalar + oda dışı)</td></tr>';
      katT.forEach(t => {
        h += `<tr class="${t.doubt ? 'doubt' : ''}"><td>${escH(t.kalem)}</td>${cell(t.m2)}${cell(t.mtul)}<td class="note">${t.doubt ? '<span class="badge doubt">şüpheli</span> iki birimde de hesaplandı; birini seçin' : ''}${t.outside ? (t.doubt ? ' · ' : '') + 'oda dışı kalem içerir' : ''}</td></tr>`;
      });
    }
    h += '</tbody>';
    $('#toplamTablo').innerHTML = h;
  }

  // ---------------- dışa aktarma ----------------
  function exportRows() {
    const res = S.res;
    const odaRows = [[{ v: 'Kat', s: 'h' }, { v: 'Oda', s: 'h' }, { v: 'Kalem', s: 'h' }, { v: 'm²', s: 'h' }, { v: 'mtül', s: 'h' }, { v: 'm³', s: 'h' }, { v: 'Adet', s: 'h' }, { v: 'Şüpheli', s: 'h' }, { v: 'Not', s: 'h' }]];
    res.rooms.filter(r => !r.off).forEach(r => {
      odaRows.push([r.planName || '', { v: r.name, s: 'b' }, `Kat yüksekliği ${fmt(r.H)} m (${r.Hsrc || ''}), duvar yüksekliği ${fmt(r.h)} m`]);
      r.rows.forEach(row => {
        const d = row.doubt;
        odaRows.push([r.planName || '', r.name, row.kalem, num(row.m2, d), num(row.mtul, d), num(row.m3, d), row.adet !== undefined && row.group === 'oda' ? row.adet : '', d ? { v: 'evet', s: 'dt' } : '', row.group === 'katman' ? `${row.adet} parça${d ? ' · ' + row.why : ''}` : (row.not || '')]);
      });
      if (r.doubts.length) odaRows.push([r.planName || '', r.name, { v: 'Uyarı: ' + r.doubts.join(' '), s: 'dt' }]);
      odaRows.push([]);
    });
    if (res.outside.rows.length) res.outside.rows.forEach(row => odaRows.push(['', 'Oda dışı', row.kalem, num(row.m2, row.doubt), num(row.mtul, row.doubt), '', '', row.doubt ? { v: 'evet', s: 'dt' } : '', `${row.adet} parça${row.doubt ? ' · ' + row.why : ''}`]));
    const tot = [[{ v: 'Kalem', s: 'h' }, { v: 'm²', s: 'h' }, { v: 'mtül', s: 'h' }, { v: 'm³', s: 'h' }, { v: 'Şüpheli', s: 'h' }, { v: 'Not', s: 'h' }]];
    const inc = res.rooms.filter(r => !r.off);
    tot.push([{ v: 'Oda listesi', s: 'b' }]);
    inc.forEach(r => tot.push([r.name, r.area, r.perim, r.area * r.h, '', `${r.planName ? r.planName + ' · ' : ''}duvar yüksekliği ${fmt(r.h)} m`]));
    tot.push([{ v: 'Toplam taban alanı', s: 'b' }, { v: inc.reduce((s, r) => s + r.area, 0), s: 'bn' }, { v: inc.reduce((s, r) => s + r.perim, 0), s: 'bn' }]);
    tot.push([]);
    tot.push([{ v: 'Oda kalemleri toplamı', s: 'b' }]);
    res.totals.filter(t => t.group === 'oda').forEach(t => tot.push([t.kalem, num(t.m2), num(t.mtul), num(t.m3), '', t.adet !== undefined ? t.adet + ' adet' : '']));
    tot.push([]);
    tot.push([{ v: 'Çizim kalemleri toplamı', s: 'b' }]);
    res.totals.filter(t => t.group !== 'oda').forEach(t => tot.push([t.kalem, num(t.m2, t.doubt), num(t.mtul, t.doubt), '', t.doubt ? { v: 'evet', s: 'dt' } : '', t.doubt ? 'iki birimde de hesaplandı' : '']));
    const info = [[{ v: 'Metraj Aracı', s: 'b' }], ['Dosya', S.fileName], ['Tarih', new Date().toLocaleString('tr-TR')], ['Çizim birimi', S.unit], ['Kat yüksekliği (m)', (S.model.plans || []).length ? S.model.plans.map(pl => `${pl.name}: ${fmt((S.planOv[pl.id] && S.planOv[pl.id].H) || pl.H || S.H)} m`).join('; ') : S.H], ['Döşeme kalınlığı (m)', S.t], ['Boşluk yanağı (m)', S.yanak], ['Kurallar', 'Duvar yüksekliği = kat yüksekliği − döşeme kalınlığı. Sıva: brüt duvar − bütün kapı/pencere boşlukları + boşluk yanakları. Tavan = taban alanı. Süpürgelik = çevre − kapı genişlikleri (ıslak hacimde yok). Denizlik = pencere genişlikleri.'], ['Kapı yüksekliği (m)', S.doorH], ['Pencere yüksekliği (m)', S.winH], ['Oda bulma', S.model.mode === 'poly' ? 'oda sınırı çizgileri' : 'duvar çizgileri ve oda adları'], [], ['Not', 'Şüpheli satırlar hem m² hem mtül olarak hesaplandı; hangisinin geçerli olduğuna siz karar verin.']];
    const kontrol = [[{ v: 'Proje kontrolü', s: 'b' }]];
    const ch = S.model.checks;
    if (ch) {
      ch.summary.forEach(t => kontrol.push([t]));
      (S.model.plans || []).forEach(pl => kontrol.push([`${pl.name}: ${pl.rooms.length} oda, döşeme kotu ${fmtKot(pl.kot)}, kat yüksekliği ${pl.H ? fmt(pl.H) + ' m (' + pl.Hsrc + ')' : 'bulunamadı'}`]));
      const sec = (title, arr) => { if (arr.length) { kontrol.push([]); kontrol.push([{ v: title, s: 'b' }]); arr.forEach(t => kontrol.push([{ v: typeof t === 'string' ? t : t.text, s: 'dt' }])); } };
      sec('Akslar', ch.axisIssues); sec('Mahal numaraları', ch.codeIssues); sec('Yazılı alan ile hesaplanan alan farklı', ch.areaIssues); sec('Elle değiştirilmiş ölçü yazıları', ch.dimIssues);
    }
    const kalip = [];
    if (res.kalip && res.kalip.rows.length) {
      kalip.push([{ v: 'Kat', s: 'h' }, { v: 'Eleman', s: 'h' }, { v: 'Ad', s: 'h' }, { v: 'Kesit', s: 'h' }, { v: 'Adet', s: 'h' }, { v: 'Boy / alan', s: 'h' }, { v: 'Beton m³', s: 'h' }, { v: 'Kalıp m²', s: 'h' }, { v: 'Not', s: 'h' }]);
      res.kalip.rows.forEach(r => kalip.push([r.kat || '', r.tip, r.ad, r.olcu, r.adet, num(r.alan !== undefined ? r.alan : r.boy, r.doubt), num(r.beton, r.doubt), num(r.kalip, r.doubt), r.not || '']));
      kalip.push([]);
      (res.kalip.katlar || []).forEach(k => kalip.push([{ v: k.kat + ' toplam', s: 'b' }, '', '', '', '', k.temel ? '' : `H = ${fmt(k.H)} m`, num(k.beton), num(k.kalip), k.temel ? '' : (k.Hsrc || '')]));
      kalip.push([]);
      res.kalip.totals.forEach(t => kalip.push([{ v: t.tip + ' toplam', s: 'b' }, '', '', '', t.adet, '', num(t.beton), num(t.kalip), t.eksik ? `${t.eksik} eleman eksik` : '']));
      kalip.push([]); kalip.push(['Kurallar: kolon/perde beton = kesit × H, kalıp = çevre × (H − döşeme); kiriş beton = b × h × net boy, kalıp = (b + 2(h − döşeme)) × net boy; döşeme kalıp = net alan, beton = alan × kalınlık; temel beton = alan × yükseklik, kalıp = çevre × yükseklik.']);
    }
    return { odaRows, tot, info, kontrol, kalip };
  }
  const num = (v, d) => v === undefined ? '' : { v, s: d ? 'd' : 'n' };

  $('#excelBtn').addEventListener('click', () => {
    if (!S.res) return;
    const { odaRows, tot, info, kontrol, kalip } = exportRows();
    const blob = window.MetrajXLSX.build([
      { name: 'Oda oda', cols: [16, 26, 40, 12, 12, 12, 8, 9, 60], rows: odaRows },
      { name: 'Genel toplam', cols: [46, 14, 14, 12, 9, 40], rows: tot },
      { name: 'Proje kontrolü', cols: [120], rows: kontrol },
      ...(kalip.length ? [{ name: 'Kalıp planı', cols: [18, 10, 30, 14, 8, 12, 12, 12, 60], rows: kalip }] : []),
      { name: 'Bilgi', cols: [24, 90], rows: info }
    ]);
    download(blob, baseName() + '-metraj.xlsx');
  });
  $('#csvBtn').addEventListener('click', () => {
    if (!S.res) return;
    const { odaRows, tot } = exportRows();
    const toCell = c => {
      const v = c && typeof c === 'object' ? c.v : c;
      if (v === undefined || v === null) return '';
      if (typeof v === 'number') return v.toFixed(2).replace('.', ',');
      const s = String(v);
      return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const lines = [...odaRows, [], ['GENEL TOPLAM'], ...tot].map(r => r.map(toCell).join(';'));
    download(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }), baseName() + '-metraj.csv');
  });
  $('#yazdirBtn').addEventListener('click', () => window.print());
  const baseName = () => (S.fileName || 'cizim').replace(/\.[^.]+$/, '');
  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  // test ve hata ayıklama için
  window.__metraj = S;
})();
