/* Güzergah aracı – arayüz. Mantık core.js'te (GuzergahCore). */
(function () {
  'use strict';
  var C = window.GuzergahCore;
  var AYAR = window.GUZERGAH_AYAR || {};
  var $ = function (id) { return document.getElementById(id); };
  var NOMINATIM = 'https://nominatim.openstreetmap.org/search';
  var GEO_PREFIX = 'gz-geo:';
  var STATE_KEY = 'gz-durum-v1';

  var S = {
    stops: [],        // ziyaret sırasıyla duraklar
    rows: null,       // yüklenen tablonun satırları (sütun seçimi için)
    cols: null,
    start: null,      // {lat, lon} başlangıç koordinatı (varsa)
    selectedId: null,
    busy: false,
    cancel: false
  };

  /* ---------- yardımcılar ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function msg(text, kind) { var m = $('mesaj'); m.textContent = text || ''; m.className = 'msg' + (kind ? ' ' + kind : ''); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function settings() {
    return {
      city: $('sehir').value.trim(),
      startType: $('baslangicTur').value,
      startAddress: $('baslangicAdres').value.trim(),
      mode: $('ulasim').value,
      maxStops: parseInt($('durakSayisi').value, 10) || 10,
      roundTrip: $('donus').checked
    };
  }
  function embedKey() { return ($('anahtar').value || '').trim() || AYAR.googleEmbedKey || ''; }
  function store(key, val) { try { localStorage.setItem(key, val); } catch (e) { /* dolu ya da kapalı */ } }
  function load(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }

  var PREC = {
    tam: 'adres bulundu', sokak: 'sokak düzeyinde', mahalle: 'mahalle düzeyinde, kontrol edin',
    dosya: 'dosyadaki koordinat', koordinat: 'koordinat', elle: 'elle yerleştirildi', yok: 'konum bulunamadı'
  };
  function precClass(s) { return s.precision ? 'p-' + s.precision : 'p-bekliyor'; }
  function hasXY(s) { return s.lat != null && s.lon != null; }

  /* ---------- durum kaydetme ---------- */
  function saveState() {
    store(STATE_KEY, JSON.stringify({ stops: S.stops, start: S.start, settings: settings() }));
  }
  function restoreState() {
    var raw = load(STATE_KEY);
    var st = null;
    try { st = raw ? JSON.parse(raw) : null; } catch (e) { st = null; }
    var set = (st && st.settings) || {};
    $('sehir').value = set.city != null ? set.city : (AYAR.varsayilanSehir || 'Konya, Türkiye');
    if (set.startType) $('baslangicTur').value = set.startType;
    $('baslangicAdres').value = set.startAddress || '';
    if (set.mode) $('ulasim').value = set.mode;
    if (set.maxStops) $('durakSayisi').value = String(set.maxStops);
    else if (/Mobi|Android|iPhone/i.test(navigator.userAgent)) $('durakSayisi').value = '4';
    $('donus').checked = !!set.roundTrip;
    $('anahtar').value = load('gz-embed-key') || '';
    toggleStartAddress();
    if (st && st.stops && st.stops.length) {
      S.start = st.start || null;
      setStops(st.stops, true);
      msg('Son çalıştığınız liste geri yüklendi (' + st.stops.length + ' ruhsat).', 'ok');
    }
  }

  /* ---------- giriş ---------- */
  function toggleStartAddress() {
    $('baslangicAdresWrap').classList.toggle('hidden', $('baslangicTur').value !== 'adres');
  }

  function withQueries(stops) {
    var city = settings().city;
    stops.forEach(function (s) {
      s.query = C.parseLatLngText(s.address) ? s.address : C.withCity(s.address, city);
    });
    return stops;
  }

  function setStops(stops, restoring) {
    S.stops = withQueries(stops);
    S.selectedId = null;
    var has = S.stops.length > 0;
    ['siralaBtn', 'aynenBtn', 'temizleBtn'].forEach(function (id) { $(id).disabled = !has || S.busy; });
    $('sonucKart').classList.toggle('hidden', !has);
    $('baglantiKart').classList.toggle('hidden', !has);
    if (!has) { saveState(); return; }
    ensureMap();
    render(true);
    if (!restoring) msg(S.stops.length + ' ruhsat listeye alındı. Şimdi "Konumları bul ve en kısa sıraya koy" düğmesine basın. İsterseniz aşağıdaki Google bağlantıları listedeki sırayla hemen kullanılabilir.', 'ok');
  }

  function headerOptions(rows, cols) {
    var header = cols.hasHeader ? rows[0] : rows[0].map(function (_, i) { return 'Sütun ' + String.fromCharCode(65 + (i % 26)); });
    var width = rows.reduce(function (m, r) { return Math.max(m, r.length); }, 0);
    var opts = ['<option value="-1">(yok)</option>'];
    for (var i = 0; i < width; i++) opts.push('<option value="' + i + '">' + esc(header[i] || ('Sütun ' + (i + 1))) + '</option>');
    var html = opts.join('');
    [['colAddress', 'address'], ['colLabel', 'label'], ['colOrg', 'org'], ['colNote', 'note'], ['colLat', 'lat'], ['colLon', 'lon']].forEach(function (p) {
      var el = $(p[0]); el.innerHTML = html; el.value = String(cols[p[1]] != null ? cols[p[1]] : -1);
    });
    $('sutunlar').classList.remove('hidden');
  }

  function guessColsWithoutHeader(rows) {
    var width = rows.reduce(function (m, r) { return Math.max(m, r.length); }, 0);
    var avg = [];
    for (var i = 0; i < width; i++) {
      var sum = 0; rows.forEach(function (r) { sum += String(r[i] || '').length; }); avg.push(sum / rows.length);
    }
    var addr = avg.indexOf(Math.max.apply(null, avg));
    var cols = { address: addr, label: -1, org: -1, note: -1, lat: -1, lon: -1, mahalle: -1, sokak: -1, kapi: -1, ilce: -1, il: -1, hasHeader: false };
    for (var j = 0; j < width; j++) if (j !== addr && avg[j] > 0) { cols.label = j; break; }
    return cols;
  }

  function loadRows(rows, name) {
    if (!rows.length) { msg('Dosyada okunacak satır bulunamadı.', 'err'); return; }
    var cols = C.detectColumns(rows[0]);
    if (!cols.hasHeader) cols = guessColsWithoutHeader(rows);
    S.rows = rows; S.cols = cols;
    headerOptions(rows, cols);
    S.start = null;
    var stops = C.rowsToStops(rows, cols);
    if (!stops.length) { msg('Adres sütunu bulunamadı. Aşağıdan adres sütununu seçin.', 'err'); return; }
    setStops(stops);
    if (cols.address < 0 && cols.sokak < 0 && cols.mahalle < 0) msg('Adres sütunu tanınamadı; aşağıdan seçin.', 'err');
    else if (name) msg('"' + name + '" okundu: ' + stops.length + ' ruhsat. Sıraya koymak için "Konumları bul ve en kısa sıraya koy" düğmesine basın.', 'ok');
  }

  function colsFromSelects() {
    var c = Object.assign({}, S.cols);
    c.address = +$('colAddress').value; c.label = +$('colLabel').value; c.org = +$('colOrg').value;
    c.note = +$('colNote').value; c.lat = +$('colLat').value; c.lon = +$('colLon').value;
    if (c.address >= 0) { c.mahalle = c.sokak = c.kapi = c.ilce = c.il = -1; }
    return c;
  }

  async function readFile(file) {
    if (!file) return;
    msg('"' + file.name + '" okunuyor…');
    try {
      var rows;
      if (/\.xlsx$/i.test(file.name)) rows = await C.readXlsx(await file.arrayBuffer());
      else if (/\.xls$/i.test(file.name)) throw new Error('Eski .xls biçimi okunamıyor. Excel\'de "Farklı Kaydet > Excel Çalışma Kitabı (.xlsx)" ya da CSV seçin.');
      else {
        var buf = await file.arrayBuffer();
        var text = new TextDecoder('utf-8').decode(buf);
        if (text.indexOf('�') >= 0) text = new TextDecoder('windows-1254').decode(buf); // Türkçe Excel CSV
        rows = C.parseCSV(text);
      }
      loadRows(rows, file.name);
    } catch (e) {
      msg(e.message || String(e), 'err');
    }
  }

  var ORNEK = [
    'Ruhsat No;Kurum;Adres;İş Türü',
    '2026/1041;KOSKİ;Feritpaşa Mah. Kerkük Cad. No:12 Selçuklu;İçme suyu bağlantısı',
    '2026/1042;Enerya;Musalla Bağları Mah. Ahmet Hilmi Nalçacı Cad. No:85 Selçuklu;Doğalgaz servis hattı',
    '2026/1043;MEDAŞ;Hocacihan Mah. Saray Cad. Selçuklu;Enerji kablosu',
    '2026/1044;Türk Telekom;Aziziye Mah. Mevlana Cad. No:3 Karatay;Fiber hat',
    '2026/1045;KOSKİ;Havzan Mah. Ankara Cad. Meram;Kanal bağlantısı',
    '2026/1046;Enerya;Bosna Hersek Mah. Yeni İstanbul Cad. Selçuklu;Doğalgaz',
    '2026/1047;MEDAŞ;Akabe Mah. Fetih Cad. Karatay;Trafo bağlantısı',
    '2026/1048;KOSKİ;Yaka Mah. Yeni Meram Cad. Meram;İçme suyu arıza'
  ].join('\n');

  /* ---------- konum bulma (Nominatim) ---------- */
  var lastRequest = 0;
  var cityCache = {};

  async function nominatim(q, viewbox) {
    var key = GEO_PREFIX + q;
    var cached = load(key);
    if (cached) {
      try {
        var c = JSON.parse(cached);
        if (c && (c.lat != null || Date.now() - (c.t || 0) < 864e5)) return c.lat != null ? c : null; // bulunamayanları 1 gün sonra yeniden dene
      } catch (e) { /* bozuk kayıt */ }
    }
    var wait = 1100 - (Date.now() - lastRequest); // kural: saniyede en fazla 1 istek
    if (wait > 0) await sleep(wait);
    lastRequest = Date.now();
    var url = NOMINATIM + '?format=jsonv2&limit=1&countrycodes=tr&accept-language=tr&q=' + encodeURIComponent(q) +
      (viewbox ? '&viewbox=' + viewbox : '');
    var res;
    try { res = await fetch(url, { headers: { 'Accept': 'application/json' } }); }
    catch (e) { throw new Error('Konum servisine ulaşılamadı. İnternet bağlantısını kontrol edin.'); }
    if (res.status === 429 || res.status === 403) throw new Error('Konum servisi şu an istek kabul etmiyor (çok sık sorgu). Birkaç dakika sonra yeniden deneyin.');
    if (!res.ok) throw new Error('Konum servisi hata verdi (' + res.status + ').');
    var data = await res.json();
    var out = data && data[0] ? { lat: parseFloat(data[0].lat), lon: parseFloat(data[0].lon), name: data[0].display_name, t: Date.now() } : { lat: null, t: Date.now() };
    store(key, JSON.stringify(out));
    return out.lat != null ? out : null;
  }

  async function cityCenter(city) {
    if (!city) return null;
    if (cityCache[city] !== undefined) return cityCache[city];
    var r = await nominatim(city);
    cityCache[city] = r;
    return r;
  }

  async function geocodeStop(stop, city, center) {
    var qs = C.geocodeQueries(stop.address, city);
    var vb = center ? [center.lon - 0.6, center.lat + 0.45, center.lon + 0.6, center.lat - 0.45].map(function (x) { return x.toFixed(4); }).join(',') : null;
    for (var i = 0; i < qs.length; i++) {
      if (S.cancel) return false;
      var r = await nominatim(qs[i].q, vb);
      if (r && center && C.haversine(r, center) > 80) r = null; // şehir dışına düşen sonucu alma
      if (r) {
        stop.lat = r.lat; stop.lon = r.lon; stop.source = 'osm'; stop.precision = qs[i].precision; stop.found = r.name;
        return true;
      }
    }
    stop.precision = 'yok';
    return false;
  }

  function progress(done, total, text) {
    $('ilerleme').classList.toggle('hidden', total === 0);
    $('ilerlemeBar').style.width = total ? Math.round(100 * done / total) + '%' : '0';
    $('ilerlemeYazi').textContent = text || '';
  }

  function getPosition() {
    return new Promise(function (resolve, reject) {
      if (!navigator.geolocation) return reject(new Error('Bu tarayıcı konum veremiyor.'));
      navigator.geolocation.getCurrentPosition(function (p) {
        resolve({ lat: p.coords.latitude, lon: p.coords.longitude });
      }, function () { reject(new Error('Konum izni verilmedi. Başlangıç için adres yazabilirsiniz.')); }, { enableHighAccuracy: true, timeout: 15000 });
    });
  }

  async function resolveStart(set) {
    if (set.startType === 'konum') return getPosition();
    if (set.startType === 'adres' && set.startAddress) {
      var ll = C.parseLatLngText(set.startAddress);
      if (ll) return ll;
      var center = await cityCenter(set.city);
      var r = await nominatim(C.withCity(set.startAddress, set.city));
      if (r && center && C.haversine(r, center) > 80) r = null;
      if (!r) throw new Error('Başlangıç adresi bulunamadı. Daha açık yazın ya da "Telefonun konumu" seçin.');
      return { lat: r.lat, lon: r.lon };
    }
    return null;
  }

  async function run(optimize) {
    if (S.busy || !S.stops.length) return;
    var set = settings();
    S.busy = true; S.cancel = false;
    ['siralaBtn', 'aynenBtn', 'temizleBtn'].forEach(function (id) { $(id).disabled = true; });
    try {
      withQueries(S.stops);
      msg('Başlangıç noktası ayarlanıyor…');
      S.start = await resolveStart(set);
      var center = await cityCenter(set.city);
      var todo = S.stops.filter(function (s) { return !hasXY(s); });
      for (var i = 0; i < todo.length; i++) {
        if (S.cancel) break;
        progress(i, todo.length, (i + 1) + ' / ' + todo.length + ' adresin konumu aranıyor…');
        await geocodeStop(todo[i], set.city, center);
        if (i % 3 === 2) render(false);
      }
      progress(0, 0);
      var missing = S.stops.filter(function (s) { return !hasXY(s); });
      if (optimize && !S.cancel) {
        var withXY = S.stops.filter(hasXY);
        var ord = C.optimizeOrder(withXY, S.start, set.roundTrip && !!S.start);
        S.stops = ord.map(function (i) { return withXY[i]; }).concat(missing);
      }
      render(true);
      var found = S.stops.length - missing.length;
      var rough = S.stops.filter(function (s) { return s.precision === 'mahalle' || s.precision === 'sokak'; }).length;
      var parts = [found + ' / ' + S.stops.length + ' ruhsatın konumu bulundu' + (optimize && !S.cancel ? ' ve en kısa sıraya konuldu.' : '.')];
      if (rough) parts.push(rough + ' tanesi yaklaşık (turuncu); haritada kontrol edin, gerekirse numarayı sürükleyin.');
      if (missing.length) parts.push(missing.length + ' adres bulunamadı (kırmızı); listenin sonuna kondu, Google\'a adres olarak gönderilecek.');
      if (S.cancel) parts.push('Arama durduruldu.');
      msg(parts.join(' '), missing.length ? '' : 'ok');
      $('yenidenSiralaBtn').classList.add('hidden');
    } catch (e) {
      progress(0, 0);
      msg(e.message || String(e), 'err');
      render(false);
    } finally {
      S.busy = false;
      ['siralaBtn', 'aynenBtn', 'temizleBtn'].forEach(function (id) { $(id).disabled = !S.stops.length; });
    }
  }

  /* ---------- harita ---------- */
  var map = null, layer = null, markers = {};
  function ensureMap() {
    if (map || typeof L === 'undefined') return;
    map = L.map('harita', { scrollWheelZoom: true });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> katkıcıları'
    }).addTo(map);
    map.setView([37.8746, 32.4932], 12);
    layer = L.layerGroup().addTo(map);
    setTimeout(function () { map.invalidateSize(); }, 50);
  }

  function renderMap(fit) {
    if (!map) return;
    layer.clearLayers(); markers = {};
    var line = [];
    var set = settings();
    if (S.start) {
      L.marker([S.start.lat, S.start.lon], { icon: L.divIcon({ className: 'mk-start', html: 'B', iconSize: [24, 24] }), title: 'Başlangıç', keyboard: false }).addTo(layer);
      line.push([S.start.lat, S.start.lon]);
    }
    S.stops.forEach(function (s, i) {
      if (!hasXY(s)) return;
      var m = L.marker([s.lat, s.lon], {
        draggable: true, title: (i + 1) + '. ' + (s.label || s.address),
        icon: L.divIcon({ className: 'mk ' + precClass(s) + (s.id === S.selectedId ? ' sel' : ''), html: String(i + 1), iconSize: [26, 26] })
      });
      m.on('click', function () { select(s.id, false); });
      m.on('dragend', function (e) {
        var p = e.target.getLatLng();
        s.lat = p.lat; s.lon = p.lng; s.source = 'elle'; s.precision = 'elle';
        $('yenidenSiralaBtn').classList.remove('hidden');
        render(false);
        select(s.id, false);
      });
      m.addTo(layer);
      markers[s.id] = m;
      line.push([s.lat, s.lon]);
    });
    if (S.start && set.roundTrip && line.length > 1) line.push([S.start.lat, S.start.lon]);
    if (line.length > 1) L.polyline(line, { color: '#1f6feb', weight: 3, opacity: 0.6, dashArray: '6 6' }).addTo(layer);
    if (fit && line.length) {
      map.invalidateSize();
      if (line.length === 1) map.setView(line[0], 16);
      else map.fitBounds(L.latLngBounds(line), { padding: [30, 30] });
    }
  }

  /* ---------- liste ---------- */
  function renderList() {
    var ol = $('liste');
    var mode = settings().mode;
    ol.innerHTML = S.stops.map(function (s, i) {
      var title = [s.label, s.org].filter(Boolean).join(' · ') || 'Ruhsat ' + (i + 1);
      var badge = s.precision ? '<span class="badge ' + precClass(s) + '">' + esc(PREC[s.precision] || s.precision) + '</span>' : '';
      return '<li class="stop' + (s.id === S.selectedId ? ' sel' : '') + '" data-id="' + esc(s.id) + '" tabindex="0">' +
        '<span class="num ' + precClass(s) + '">' + (i + 1) + '</span>' +
        '<div><div class="t">' + esc(title) + '</div><div class="a">' + esc(s.address) + '</div>' +
        '<div class="m">' + esc(s.note || '') + ' ' + badge + '</div></div>' +
        '<div class="ops"><div class="row">' +
        '<button type="button" class="iconbtn" data-op="up" title="Yukarı taşı" aria-label="Yukarı taşı"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
        '<button type="button" class="iconbtn" data-op="down" title="Aşağı taşı" aria-label="Aşağı taşı"' + (i === S.stops.length - 1 ? ' disabled' : '') + '>↓</button>' +
        '</div><a href="' + esc(C.singleStopUrl(s, mode)) + '" target="_blank" rel="noopener" data-op="git">Yol tarifi</a></div>' +
        '</li>';
    }).join('');
    var set = settings();
    var xy = S.stops.filter(hasXY);
    var km = xy.length > 1 ? C.pathLength(xy, xy.map(function (_, i) { return i; }), S.start, set.roundTrip && !!S.start) : 0;
    $('ozet').textContent = S.stops.length + ' ruhsat' + (km ? ' · kuş uçuşu yaklaşık ' + km.toFixed(1) + ' km' : '');
  }

  function move(id, dir) {
    var i = S.stops.findIndex(function (s) { return s.id === id; });
    var j = i + dir;
    if (i < 0 || j < 0 || j >= S.stops.length) return;
    var t = S.stops[i]; S.stops[i] = S.stops[j]; S.stops[j] = t;
    render(false);
  }

  /* ---------- sokak görünümü ---------- */
  function renderStreetView() {
    var box = $('sokak');
    var i = S.stops.findIndex(function (s) { return s.id === S.selectedId; });
    if (i < 0) { box.innerHTML = '<p class="sv-empty">Sokak görünümü için listeden bir ruhsata tıklayın.</p>'; return; }
    var s = S.stops[i];
    var mode = settings().mode;
    var key = embedKey();
    var title = (i + 1) + '. ' + ([s.label, s.org].filter(Boolean).join(' · ') || 'Ruhsat');
    var html = '<h3>' + esc(title) + '</h3><p class="hint">' + esc(s.address) + (s.precision ? ' · ' + esc(PREC[s.precision] || '') : '') + '</p>';
    var svLink = C.streetViewUrl(s);
    var embed = C.streetViewEmbedUrl(s, key);
    if (embed) {
      html += '<iframe src="' + esc(embed) + '" title="Sokak görünümü" loading="lazy" allowfullscreen></iframe>' +
        '<p class="hint">Bu noktada Google sokak görünümü çekimi yoksa çerçevede uyarı görünür.</p>';
    } else if (svLink) {
      html += '<p class="hint">Sokak görünümü Google Haritalar\'da açılır. Bu kutunun içinde kendiliğinden açılması için sayfanın altındaki ayara Google anahtarı girilmeli.</p>';
    } else {
      html += '<p class="hint">Bu ruhsatın konumu henüz bulunmadı. Önce "Konumları bul" düğmesine basın ya da adresi Google\'da arayıp sokak görünümüne oradan geçin.</p>';
    }
    html += '<div class="actions">' +
      (svLink ? '<a class="btn primary" href="' + esc(svLink) + '" target="_blank" rel="noopener">Sokak görünümünü aç</a>' : '') +
      '<a class="btn" href="' + esc(C.searchUrl(s)) + '" target="_blank" rel="noopener">Google Haritalar\'da göster</a>' +
      '<a class="btn" href="' + esc(C.singleStopUrl(s, mode)) + '" target="_blank" rel="noopener">Buraya yol tarifi</a>' +
      '</div>';
    box.innerHTML = html;
  }

  function select(id, fromList) {
    S.selectedId = id;
    document.querySelectorAll('#liste .stop').forEach(function (li) { li.classList.toggle('sel', li.getAttribute('data-id') === id); });
    Object.keys(markers).forEach(function (k) {
      var el = markers[k].getElement && markers[k].getElement();
      if (el) el.classList.toggle('sel', k === id);
    });
    var s = S.stops.find(function (x) { return x.id === id; });
    if (s && hasXY(s) && map) map.setView([s.lat, s.lon], Math.max(map.getZoom(), 16));
    if (!fromList) {
      var li = document.querySelector('#liste .stop[data-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
      if (li) li.scrollIntoView({ block: 'nearest' });
    }
    renderStreetView();
    if (fromList && window.innerWidth < 860) $('sokak').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  /* ---------- Google bağlantıları ---------- */
  function startRef(set) {
    if (set.startType === 'konum' && S.start) return S.start.lat.toFixed(6) + ',' + S.start.lon.toFixed(6);
    if (set.startType === 'adres' && set.startAddress) return C.parseLatLngText(set.startAddress) ? set.startAddress : C.withCity(set.startAddress, set.city);
    return null;
  }

  function currentLinks() {
    var set = settings();
    var sr = startRef(set);
    return C.buildRouteLinks(S.stops, { startRef: sr, endRef: set.roundTrip ? sr : null, maxStops: set.maxStops, mode: set.mode });
  }

  function renderLinks() {
    var set = settings();
    var links = currentLinks();
    var sr = startRef(set);
    function name(idx) {
      if (idx === -1) return 'başlangıç';
      var s = S.stops[idx]; return (idx + 1) + '. ' + (s.label || s.address);
    }
    $('baglantilar').innerHTML = links.map(function (l, k) {
      var real = l.stopIndexes.filter(function (x) { return x >= 0; });
      var range = real.length ? (real[0] + 1) + (real.length > 1 ? '–' + (real[real.length - 1] + 1) : '') : '';
      var from = l.fromIndex != null ? 'çıkış: ' + name(l.fromIndex) : (sr ? 'çıkış: başlangıç noktası' : 'çıkış: telefonun o anki konumu');
      var to = 'varış: ' + name(l.stopIndexes[l.stopIndexes.length - 1]);
      return '<li><a href="' + esc(l.url) + '" target="_blank" rel="noopener">Güzergah ' + (k + 1) + ' · ' +
        (range ? 'duraklar ' + range : 'başlangıca dönüş') + '</a>' +
        '<span class="m">' + esc(from) + ' → ' + esc(to) + '</span></li>';
    }).join('');
    var expl = [];
    if (links.length > 1) expl.push('Google bir bağlantıda en fazla ' + set.maxStops + ' durak kabul ediyor, bu yüzden liste ' + links.length + ' parçaya bölündü. Parçaları sırayla açın; her parça bir öncekinin son durağından başlar.');
    else expl.push('Bağlantıyı açınca tüm duraklar sırayla Google Haritalar\'da yol tarifi olarak gelir.');
    if (set.roundTrip && !sr) expl.push('Başlangıca dönüş için önce başlangıç noktası seçin.');
    $('baglantiAciklama').textContent = expl.join(' ');
  }

  function render(fit) {
    renderList();
    renderMap(fit);
    renderLinks();
    if (S.selectedId) renderStreetView();
    saveState();
  }

  /* ---------- olaylar ---------- */
  function bind() {
    document.querySelectorAll('.tab').forEach(function (b) {
      b.addEventListener('click', function () {
        document.querySelectorAll('.tab').forEach(function (x) { x.classList.toggle('active', x === b); x.setAttribute('aria-selected', x === b); });
        $('pane-dosya').classList.toggle('hidden', b.dataset.tab !== 'dosya');
        $('pane-elle').classList.toggle('hidden', b.dataset.tab !== 'elle');
      });
    });
    $('dosya').addEventListener('change', function (e) { readFile(e.target.files[0]); e.target.value = ''; });
    var drop = $('drop');
    ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
    drop.addEventListener('drop', function (e) { if (e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0]); });
    ['colAddress', 'colLabel', 'colOrg', 'colNote', 'colLat', 'colLon'].forEach(function (id) {
      $(id).addEventListener('change', function () {
        if (!S.rows) return;
        S.cols = colsFromSelects();
        setStops(C.rowsToStops(S.rows, S.cols));
      });
    });
    $('ornekBtn').addEventListener('click', function () { loadRows(C.parseCSV(ORNEK), 'Örnek liste'); });
    $('elleEkle').addEventListener('click', function () {
      var stops = C.parsePasted($('elleMetin').value);
      if (!stops.length) { msg('Önce en az bir adres yazın.', 'err'); return; }
      S.rows = null; $('sutunlar').classList.add('hidden'); S.start = null;
      setStops(stops);
    });
    $('baslangicTur').addEventListener('change', function () { toggleStartAddress(); S.start = null; render(false); });
    ['sehir', 'baslangicAdres', 'ulasim', 'durakSayisi', 'donus'].forEach(function (id) {
      $(id).addEventListener('change', function () {
        if (id === 'sehir') withQueries(S.stops);
        if (id === 'baslangicAdres') S.start = null;
        if (S.stops.length) render(false); else saveState();
      });
    });
    $('siralaBtn').addEventListener('click', function () { run(true); });
    $('aynenBtn').addEventListener('click', function () { run(false); });
    $('yenidenSiralaBtn').addEventListener('click', function () { run(true); });
    $('durdurBtn').addEventListener('click', function () { S.cancel = true; });
    $('temizleBtn').addEventListener('click', function () {
      if (!confirm('Liste silinsin mi?')) return;
      S.rows = null; S.start = null; $('sutunlar').classList.add('hidden');
      setStops([]); msg('Liste temizlendi.');
    });
    $('liste').addEventListener('click', function (e) {
      var li = e.target.closest('.stop'); if (!li) return;
      var id = li.getAttribute('data-id');
      var op = e.target.closest('[data-op]');
      if (op && op.dataset.op === 'up') { move(id, -1); return; }
      if (op && op.dataset.op === 'down') { move(id, 1); return; }
      if (op && op.dataset.op === 'git') return; // bağlantı kendisi açılır
      select(id, true);
    });
    $('liste').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.classList.contains('stop')) select(e.target.getAttribute('data-id'), true);
    });
    $('anahtar').addEventListener('change', function () { store('gz-embed-key', $('anahtar').value.trim()); renderStreetView(); });
    $('kopyalaBtn').addEventListener('click', function () {
      var text = currentLinks().map(function (l, k) { return 'Güzergah ' + (k + 1) + ': ' + l.url; }).join('\n');
      (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(
        function () { msg('Bağlantılar panoya kopyalandı.', 'ok'); },
        function () { window.prompt('Bağlantıları kopyalayın:', text); });
    });
    $('indirBtn').addEventListener('click', function () {
      var blob = new Blob([C.toCSV(S.stops)], { type: 'text/csv;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'guzergah-' + new Date().toISOString().slice(0, 10) + '.csv';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    });
  }

  bind();
  restoreState();
  window.GuzergahApp = { state: S, render: render, select: select, loadRows: loadRows, run: run }; // test ve hata ayıklama için
})();
