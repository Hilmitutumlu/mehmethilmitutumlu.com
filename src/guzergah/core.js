/*
 * Güzergah aracı – çekirdek mantık (arayüzden bağımsız).
 * Tarayıcıda window.GuzergahCore olarak, Node'da require/import ile kullanılır.
 * İçinde: CSV / XLSX okuma, sütun tanıma, mesafe, sıralama (en yakın komşu + 2-opt),
 * Google Haritalar bağlantıları, sokak görünümü bağlantıları, adres sadeleştirme.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GuzergahCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------------- Metin yardımcıları ---------------- */

  function trLower(s) {
    return String(s == null ? '' : s).replace(/I/g, 'ı').replace(/İ/g, 'i').toLowerCase();
  }
  // Sütun adı karşılaştırması için sade biçim: küçük harf, Türkçe harfler ASCII, boşluksuz.
  function norm(s) {
    return trLower(s)
      .replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's')
      .replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/â/g, 'a').replace(/î/g, 'i').replace(/û/g, 'u')
      .replace(/[^a-z0-9]/g, '');
  }

  /* ---------------- CSV ---------------- */

  function detectDelimiter(text) {
    var firstLine = text.split(/\r?\n/).find(function (l) { return l.trim() !== ''; }) || '';
    var cands = [';', '\t', ',', '|'];
    var best = ',', bestN = 0;
    cands.forEach(function (d) {
      var n = 0, q = false;
      for (var i = 0; i < firstLine.length; i++) {
        var ch = firstLine[i];
        if (ch === '"') q = !q;
        else if (!q && ch === d) n++;
      }
      if (n > bestN) { bestN = n; best = d; }
    });
    return bestN > 0 ? best : null;
  }

  function parseCSV(text, delim) {
    text = String(text).replace(/^﻿/, '');
    if (delim === undefined) delim = detectDelimiter(text);
    var rows = [], row = [], field = '', q = false;
    if (!delim) { // tek sütun
      return text.split(/\r?\n/).filter(function (l) { return l.trim() !== ''; }).map(function (l) { return [l.trim()]; });
    }
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; } else q = false;
        } else field += ch;
      } else if (ch === '"' && field === '') q = true;
      else if (ch === delim) { row.push(field); field = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(field); field = '';
        rows.push(row); row = [];
      } else field += ch;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows
      .map(function (r) { return r.map(function (c) { return c.trim(); }); })
      .filter(function (r) { return r.some(function (c) { return c !== ''; }); });
  }

  /* ---------------- XLSX (bağımlılıksız) ---------------- */

  // inflateRaw: (Uint8Array) => Promise<Uint8Array>|Uint8Array  (Node: zlib.inflateRawSync, tarayıcı: DecompressionStream)
  async function browserInflateRaw(bytes) {
    if (typeof DecompressionStream === 'undefined') throw new Error('Bu tarayıcı .xlsx açamıyor. Dosyayı CSV olarak kaydedip yükleyin.');
    var ds = new DecompressionStream('deflate-raw');
    var stream = new Blob([bytes]).stream().pipeThrough(ds);
    var buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  }

  async function unzip(buffer, wanted, inflateRaw) {
    var u8 = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    // Merkezi dizin sonunu bul
    var eocd = -1;
    for (var i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('Dosya geçerli bir .xlsx değil (zip yapısı bulunamadı). Eski .xls ise "Excel Çalışma Kitabı (.xlsx)" ya da CSV olarak kaydedin.');
    var count = dv.getUint16(eocd + 10, true);
    var cdOff = dv.getUint32(eocd + 16, true);
    var dec = new TextDecoder('utf-8');
    var out = {};
    var p = cdOff;
    for (var n = 0; n < count; n++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      var method = dv.getUint16(p + 10, true);
      var csize = dv.getUint32(p + 20, true);
      var nameLen = dv.getUint16(p + 28, true);
      var extraLen = dv.getUint16(p + 30, true);
      var commLen = dv.getUint16(p + 32, true);
      var localOff = dv.getUint32(p + 42, true);
      var name = dec.decode(u8.subarray(p + 46, p + 46 + nameLen));
      p += 46 + nameLen + extraLen + commLen;
      if (wanted && !wanted(name)) continue;
      var lNameLen = dv.getUint16(localOff + 26, true);
      var lExtraLen = dv.getUint16(localOff + 28, true);
      var start = localOff + 30 + lNameLen + lExtraLen;
      var data = u8.subarray(start, start + csize);
      var raw;
      if (method === 0) raw = data;
      else if (method === 8) raw = await inflateRaw(data);
      else throw new Error('Desteklenmeyen sıkıştırma yöntemi: ' + method);
      out[name] = dec.decode(raw);
    }
    return out;
  }

  function xmlDecode(s) {
    return s.replace(/&(lt|gt|amp|quot|apos|#x[0-9a-fA-F]+|#\d+);/g, function (m, e) {
      if (e === 'lt') return '<';
      if (e === 'gt') return '>';
      if (e === 'amp') return '&';
      if (e === 'quot') return '"';
      if (e === 'apos') return "'";
      if (e[1] === 'x') return String.fromCodePoint(parseInt(e.slice(2), 16));
      return String.fromCodePoint(parseInt(e.slice(1), 10));
    });
  }
  function attr(tag, name) {
    var m = new RegExp('\\s' + name + '="([^"]*)"').exec(tag);
    return m ? xmlDecode(m[1]) : null;
  }
  function textRuns(xml) {
    xml = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '');
    var s = '', re = /<t\b[^>]*>([\s\S]*?)<\/t>/g, m;
    while ((m = re.exec(xml))) s += xmlDecode(m[1]);
    return s;
  }
  function colIndex(ref) {
    var letters = /^[A-Z]+/.exec(ref)[0], n = 0;
    for (var i = 0; i < letters.length; i++) n = n * 26 + (letters.charCodeAt(i) - 64);
    return n - 1;
  }

  // Excel'in ilk (görünür) sayfasını satır dizisi olarak döndürür.
  async function readXlsx(buffer, inflateRaw) {
    inflateRaw = inflateRaw || browserInflateRaw;
    var files = await unzip(buffer, function (n) {
      return n === 'xl/workbook.xml' || n === 'xl/_rels/workbook.xml.rels' || n === 'xl/sharedStrings.xml' || /^xl\/worksheets\/[^/]+\.xml$/.test(n);
    }, inflateRaw);
    if (!files['xl/workbook.xml']) throw new Error('Excel dosyasında çalışma kitabı bulunamadı.');
    // İlk sayfanın dosya yolunu bul
    var sheetPath = null;
    var sheetTags = files['xl/workbook.xml'].match(/<sheet\b[^>]*>/g) || [];
    var firstVisible = sheetTags.find(function (t) { return attr(t, 'state') !== 'hidden' && attr(t, 'state') !== 'veryHidden'; }) || sheetTags[0];
    if (firstVisible && files['xl/_rels/workbook.xml.rels']) {
      var rid = attr(firstVisible, 'r:id');
      var rels = files['xl/_rels/workbook.xml.rels'].match(/<Relationship\b[^>]*>/g) || [];
      var rel = rels.find(function (t) { return attr(t, 'Id') === rid; });
      if (rel) {
        var target = attr(rel, 'Target');
        sheetPath = target.charAt(0) === '/' ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '');
      }
    }
    if (!sheetPath || !files[sheetPath]) {
      sheetPath = Object.keys(files).filter(function (n) { return /^xl\/worksheets\//.test(n); }).sort()[0];
    }
    if (!sheetPath) throw new Error('Excel dosyasında sayfa bulunamadı.');

    var shared = [];
    if (files['xl/sharedStrings.xml']) {
      var siRe = /<si\b[^>]*>([\s\S]*?)<\/si>|<si\b[^>]*\/>/g, m;
      while ((m = siRe.exec(files['xl/sharedStrings.xml']))) shared.push(m[1] ? textRuns(m[1]) : '');
    }

    var xml = files[sheetPath];
    var rows = [];
    var rowRe = /<row\b([^>]*)>([\s\S]*?)<\/row>|<row\b[^>]*\/>/g, rm, autoRow = 0;
    while ((rm = rowRe.exec(xml))) {
      var rAttr = rm[1] ? attr(' ' + rm[1], 'r') : null;
      var rIdx = rAttr ? parseInt(rAttr, 10) - 1 : autoRow;
      autoRow = rIdx + 1;
      if (!rm[2]) continue;
      var cells = [];
      var cRe = /<c\b([^>]*?)(\/>|>([\s\S]*?)<\/c>)/g, cm, autoCol = 0;
      while ((cm = cRe.exec(rm[2]))) {
        var a = ' ' + cm[1];
        var ref = attr(a, 'r');
        var ci = ref ? colIndex(ref) : autoCol;
        autoCol = ci + 1;
        var type = attr(a, 't');
        var inner = cm[3] || '';
        var val = '';
        if (type === 'inlineStr') val = textRuns(inner);
        else {
          var vm = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(inner);
          var v = vm ? xmlDecode(vm[1]) : '';
          if (type === 's') val = shared[parseInt(v, 10)] || '';
          else if (type === 'b') val = v === '1' ? 'DOĞRU' : 'YANLIŞ';
          else val = v;
        }
        cells[ci] = String(val).trim();
      }
      for (var k = 0; k < cells.length; k++) if (cells[k] === undefined) cells[k] = '';
      rows[rIdx] = cells;
    }
    return rows.filter(function (r) { return r && r.some(function (c) { return c !== ''; }); });
  }

  /* ---------------- Sütun tanıma ---------------- */

  var COLUMN_HINTS = {
    address: ['adres', 'acikadres', 'address', 'konum', 'calismaadresi', 'isadresi', 'kazıadresi', 'kaziadresi', 'lokasyon', 'yer'],
    label: ['ruhsatno', 'ruhsat', 'ruhsatnumarasi', 'izinno', 'basvuruno', 'dosyano', 'evrakno', 'no', 'id', 'kod', 'sirano'],
    org: ['kurum', 'firma', 'kurulus', 'yuklenici', 'basvurusahibi', 'altyapikurumu', 'sahibi', 'sirket'],
    note: ['aciklama', 'not', 'notlar', 'isturu', 'calismaturu', 'konu', 'durum'],
    lat: ['enlem', 'lat', 'latitude', 'y', 'kuzey'],
    lon: ['boylam', 'lon', 'lng', 'long', 'longitude', 'x', 'dogu'],
    mahalle: ['mahalle', 'mah', 'mahalleadi'],
    sokak: ['sokak', 'cadde', 'caddesokak', 'sokakadi', 'caddeadi', 'yol', 'bulvar'],
    kapi: ['kapino', 'kapi', 'binano', 'numara'],
    ilce: ['ilce', 'ilceadi'],
    il: ['il', 'sehir', 'iladi']
  };

  function detectColumns(header) {
    var h = header.map(norm);
    function find(key, exclude) {
      var hints = COLUMN_HINTS[key];
      for (var j = 0; j < hints.length; j++) {
        var i = h.indexOf(hints[j]);
        if (i >= 0 && exclude.indexOf(i) < 0) return i;
      }
      // içeren eşleşme (örn. "Ruhsat No:" -> "ruhsatno")
      for (var j2 = 0; j2 < hints.length; j2++) {
        if (hints[j2].length < 4) continue;
        for (var i2 = 0; i2 < h.length; i2++) if (exclude.indexOf(i2) < 0 && h[i2].indexOf(hints[j2]) >= 0) return i2;
      }
      return -1;
    }
    var used = [];
    var res = {};
    ['lat', 'lon', 'address', 'label', 'org', 'mahalle', 'sokak', 'kapi', 'ilce', 'il', 'note'].forEach(function (k) {
      var i = find(k, used);
      res[k] = i;
      if (i >= 0) used.push(i);
    });
    var recognized = Object.keys(res).filter(function (k) { return res[k] >= 0; }).length;
    res.hasHeader = recognized > 0;
    return res;
  }

  function parseCoord(v) {
    if (v == null) return NaN;
    var s = String(v).trim().replace(/\s/g, '');
    if (/^-?\d+,\d+$/.test(s)) s = s.replace(',', '.'); // Türkçe ondalık
    return parseFloat(s);
  }

  // "37.87, 32.49" gibi koordinat metni mi?
  function parseLatLngText(s) {
    var m = /^\s*(-?\d{1,2}(?:[.]\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:[.]\d+)?)\s*$/.exec(String(s));
    if (!m) return null;
    var lat = parseFloat(m[1]), lon = parseFloat(m[2]);
    if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
    return { lat: lat, lon: lon };
  }

  // Satırları durak listesine çevirir. cols verilmezse başlıktan tahmin edilir.
  function rowsToStops(rows, cols) {
    if (!rows.length) return [];
    var header = rows[0];
    cols = cols || detectColumns(header);
    var body = cols.hasHeader ? rows.slice(1) : rows;
    var stops = [];
    body.forEach(function (r, idx) {
      function g(i) { return i >= 0 && i < r.length ? String(r[i] || '').trim() : ''; }
      var address = '';
      if (cols.address >= 0) address = g(cols.address);
      if (!address) {
        var parts = [];
        if (cols.mahalle >= 0 && g(cols.mahalle)) parts.push(/mah/i.test(g(cols.mahalle)) ? g(cols.mahalle) : g(cols.mahalle) + ' Mah.');
        if (cols.sokak >= 0 && g(cols.sokak)) parts.push(g(cols.sokak));
        if (cols.kapi >= 0 && g(cols.kapi)) parts.push('No:' + g(cols.kapi));
        if (cols.ilce >= 0 && g(cols.ilce)) parts.push(g(cols.ilce));
        if (cols.il >= 0 && g(cols.il)) parts.push(g(cols.il));
        address = parts.join(' ');
      }
      if (!address && !cols.hasHeader) {
        // başlık yok: en uzun metin hücresini adres say, kısa olanı etiket say
        var cells = r.map(function (c) { return String(c || '').trim(); }).filter(Boolean);
        cells.sort(function (a, b) { return b.length - a.length; });
        address = cells[0] || '';
      }
      var lat = cols.lat >= 0 ? parseCoord(g(cols.lat)) : NaN;
      var lon = cols.lon >= 0 ? parseCoord(g(cols.lon)) : NaN;
      if (!isFinite(lat) || !isFinite(lon)) {
        var ll = parseLatLngText(address);
        if (ll) { lat = ll.lat; lon = ll.lon; }
      }
      if (!address && !(isFinite(lat) && isFinite(lon))) return;
      var label = cols.label >= 0 ? g(cols.label) : '';
      if (!label && !cols.hasHeader && r.length > 1) {
        var shortCells = r.map(function (c) { return String(c || '').trim(); }).filter(function (c) { return c && c !== address; });
        label = shortCells[0] || '';
      }
      var stop = {
        id: 's' + (idx + 1) + '_' + Math.random().toString(36).slice(2, 7),
        label: label,
        address: address,
        org: cols.org >= 0 ? g(cols.org) : '',
        note: cols.note >= 0 ? g(cols.note) : '',
        lat: null, lon: null, source: null, precision: null
      };
      if (isFinite(lat) && isFinite(lon)) { stop.lat = lat; stop.lon = lon; stop.source = 'dosya'; stop.precision = 'dosya'; }
      stops.push(stop);
    });
    return stops;
  }

  // Elle yapıştırılan metin: her satır bir durak. "RUHSAT-12 | adres" veya sekmeyle ayrılmış olabilir.
  function parsePasted(text) {
    var lines = String(text).replace(/^﻿/, '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    if (!lines.length) return [];
    // Excel'den kopyalanmış tablo mu? (sekme var ve ilk satır başlık gibi)
    if (lines[0].indexOf('\t') >= 0) {
      var rows = lines.map(function (l) { return l.split('\t').map(function (c) { return c.trim(); }); });
      var cols = detectColumns(rows[0]);
      if (cols.hasHeader) return rowsToStops(rows, cols);
    }
    return lines.map(function (l, i) {
      var label = '', address = l;
      var m = /^(.{1,40}?)\s*(?:\t|\s\|\s|\|)\s*(.+)$/.exec(l);
      if (m) { label = m[1].trim(); address = m[2].trim(); }
      var stop = { id: 'm' + (i + 1) + '_' + Math.random().toString(36).slice(2, 7), label: label, address: address, org: '', note: '', lat: null, lon: null, source: null, precision: null };
      var ll = parseLatLngText(address);
      if (ll) { stop.lat = ll.lat; stop.lon = ll.lon; stop.source = 'dosya'; stop.precision = 'koordinat'; }
      return stop;
    });
  }

  /* ---------------- Adres sorguları (konum bulma için) ---------------- */

  function withCity(address, city) {
    if (!city) return address;
    var a = norm(address), firstCity = norm(String(city).split(',')[0]);
    if (firstCity && a.indexOf(firstCity) >= 0) return address;
    return address + ', ' + city;
  }

  // Kısaltmaları açar: Mah. -> Mahallesi, Cad. -> Caddesi, Sk./Sok. -> Sokak, Bulv. -> Bulvarı
  function expandAbbr(a) {
    return String(a)
      .replace(/\b(mah|mh)\.?(?=\s|,|$)/gi, 'Mahallesi')
      .replace(/\b(cad|cd)\.?(?=\s|,|$)/gi, 'Caddesi')
      .replace(/\b(sok|sk)\.?(?=\s|,|$)/gi, 'Sokak')
      .replace(/\b(bulv|blv|bul)\.?(?=\s|,|$)/gi, 'Bulvarı')
      .replace(/\b(mevk|mvk)\.?(?=\s|,|$)/gi, 'Mevkii')
      .replace(/\s*\/\s*(?=[A-ZÇĞİÖŞÜ])/g, ', '); // "Selçuklu/Konya" -> "Selçuklu, Konya"
  }

  function stripNumber(a) {
    return a
      .replace(/\b(d[ıi]ş\s*)?kap[ıi]\s*no\s*[:.]?\s*[\w\/-]+/gi, ' ')
      .replace(/\bno\s*[:.]\s*[\w\/-]+/gi, ' ')
      .replace(/\bno\s+\d+[\w\/-]*/gi, ' ')
      .replace(/\b(daire|d)\s*[:.]\s*\d+/gi, ' ')
      .replace(/\bkat\s*[:.]?\s*\d+/gi, ' ')
      .replace(/\b\d+\s*\/\s*\d+\b/g, ' ');
  }

  // Tam adresten başlayıp sadeleşen sorgu listesi: tam -> kapı no'suz -> yalnız cadde/sokak + ilçe -> mahalle + ilçe
  function geocodeQueries(address, city) {
    var qs = [];
    function add(q, precision) {
      q = q.replace(/\s+/g, ' ').replace(/\s*,\s*,/g, ',').replace(/\s+,/g, ',').replace(/^[\s,]+|[\s,]+$/g, '');
      if (q && !qs.some(function (x) { return x.q === q; })) qs.push({ q: q, precision: precision });
    }
    var a = expandAbbr(address);
    add(withCity(a, city), 'tam');
    var noNumber = stripNumber(a);
    add(withCity(noNumber, city), 'sokak');
    var W = '[A-ZÇĞİÖŞÜa-zçğıöşü0-9.\\-]+';
    // İlçe: son cadde/sokak/mahalle sözcüğünden sonra gelen, şehir adı olmayan ilk kelime (Selçuklu, Meram…)
    var after = noNumber.split(/Mahallesi|Caddesi|Sokağı|Sokak|Bulvarı/).pop() || '';
    var cityN = norm(String(city || '').split(',')[0]);
    var ilce = after.split(/[\s,]+/).filter(function (t) {
      var n = norm(t); return n && n !== cityN && n !== 'turkiye' && !/^\d/.test(t) && n.length > 2;
    })[0] || '';
    var street = new RegExp('((?:' + W + '\\s+){1,4}(?:Caddesi|Sokak|Sokağı|Bulvarı))').exec(noNumber);
    if (street) {
      var st = street[1].replace(/^.*Mahallesi\s+/, '').trim();
      add(withCity(st + (ilce ? ', ' + ilce : ''), city), 'sokak');
    }
    var mah = new RegExp('((?:' + W + '\\s+){1,3})Mahallesi').exec(a);
    if (mah) add(withCity(mah[1].trim() + ' Mahallesi' + (ilce ? ', ' + ilce : ''), city), 'mahalle');
    return qs;
  }

  /* ---------------- Mesafe ve sıralama ---------------- */

  function haversine(a, b) {
    var R = 6371.0088, toR = Math.PI / 180;
    var dLat = (b.lat - a.lat) * toR, dLon = (b.lon - a.lon) * toR;
    var s = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
  }

  function pathLength(points, order, start, roundTrip) {
    var d = 0, prev = start || null;
    order.forEach(function (i) { if (prev) d += haversine(prev, points[i]); prev = points[i]; });
    if (roundTrip && start && order.length) d += haversine(points[order[order.length - 1]], start);
    return d;
  }

  /*
   * points: [{lat, lon}], start: {lat,lon}|null, roundTrip: bool
   * Döndürür: points dizisindeki indekslerin ziyaret sırası.
   * Yöntem: en yakın komşu (başlangıç yoksa her noktadan dener) + 2-opt iyileştirme.
   */
  function optimizeOrder(points, start, roundTrip) {
    var n = points.length;
    if (n <= 1) return points.map(function (_, i) { return i; });
    // Düğümler: 0..n-1 noktalar, n = başlangıç (varsa)
    var nodes = points.slice();
    var hasStart = !!start;
    if (hasStart) nodes.push(start);
    var N = nodes.length;
    var D = new Array(N);
    for (var i = 0; i < N; i++) {
      D[i] = new Float64Array(N);
      for (var j = 0; j < N; j++) D[i][j] = i === j ? 0 : haversine(nodes[i], nodes[j]);
    }
    function nn(first) {
      var seen = new Uint8Array(N), tour = [first], cur = first;
      seen[first] = 1;
      if (hasStart) seen[n] = 1;
      for (var k = 1; k < n; k++) {
        var best = -1, bd = Infinity;
        for (var c = 0; c < n; c++) if (!seen[c] && D[cur][c] < bd) { bd = D[cur][c]; best = c; }
        tour.push(best); seen[best] = 1; cur = best;
      }
      return tour;
    }
    // Tur: başlangıç varsa [S, ...noktalar, (S)] şeklinde değerlendirilir
    function full(t) {
      var f = hasStart ? [n].concat(t) : t.slice();
      if (hasStart && roundTrip) f.push(n);
      return f;
    }
    function len(f) { var d = 0; for (var k = 0; k + 1 < f.length; k++) d += D[f[k]][f[k + 1]]; return d; }
    function twoOpt(f) {
      // ilk eleman (başlangıç) sabit; dönüşlü turda son eleman da sabit
      var lo = hasStart ? 1 : 0;
      var hi = f.length - 1 - (hasStart && roundTrip ? 1 : 0);
      var improved = true, guard = 0;
      while (improved && guard++ < 200) {
        improved = false;
        for (var a = lo; a < hi; a++) {
          for (var b = a + 1; b <= hi; b++) {
            var before = a > 0 ? f[a - 1] : -1, after = b + 1 < f.length ? f[b + 1] : -1;
            var oldD = (before >= 0 ? D[before][f[a]] : 0) + (after >= 0 ? D[f[b]][after] : 0);
            var newD = (before >= 0 ? D[before][f[b]] : 0) + (after >= 0 ? D[f[a]][after] : 0);
            if (newD + 1e-9 < oldD) {
              for (var x = a, y = b; x < y; x++, y--) { var tmp = f[x]; f[x] = f[y]; f[y] = tmp; }
              improved = true;
            }
          }
        }
      }
      return f;
    }
    var candidates = [];
    if (hasStart) {
      var first = 0, bd = Infinity;
      for (var c = 0; c < n; c++) if (D[n][c] < bd) { bd = D[n][c]; first = c; }
      candidates.push(first);
    } else {
      var limit = Math.min(n, 40);
      for (var c2 = 0; c2 < limit; c2++) candidates.push(Math.floor(c2 * n / limit));
    }
    var bestF = null, bestL = Infinity;
    candidates.forEach(function (f0) {
      var f = twoOpt(full(nn(f0)));
      var L = len(f);
      if (L < bestL) { bestL = L; bestF = f; }
    });
    return bestF.filter(function (x) { return x !== n || !hasStart; });
  }

  /* ---------------- Google Haritalar bağlantıları ---------------- */

  function stopRef(stop) {
    // Konumu dosyadan gelen ya da elle düzeltilen duraklarda koordinat, diğerlerinde adres metni
    if (stop.lat != null && stop.lon != null && (stop.source === 'dosya' || stop.source === 'elle' || stop.useCoords)) {
      return stop.lat.toFixed(6) + ',' + stop.lon.toFixed(6);
    }
    return stop.query || stop.address;
  }

  function dirUrl(origin, destination, waypoints, mode) {
    var u = 'https://www.google.com/maps/dir/?api=1';
    if (origin) u += '&origin=' + encodeURIComponent(origin);
    u += '&destination=' + encodeURIComponent(destination);
    if (waypoints && waypoints.length) u += '&waypoints=' + waypoints.map(encodeURIComponent).join('%7C');
    u += '&travelmode=' + (mode || 'driving');
    return u;
  }

  /*
   * Sıralı durakları Google'ın sınırlarına göre parçalara böler.
   * opts: { startRef: 'adres veya lat,lng' | null (null = cihaz konumu), endRef, maxStops (bağlantı başına durak, başlangıç hariç), mode, maxLen }
   * Her parça bir öncekinin son durağından başlar.
   */
  function buildRouteLinks(stops, opts) {
    opts = opts || {};
    var maxStops = Math.max(1, Math.min(10, opts.maxStops || 10)); // 1 hedef + en fazla 9 ara durak
    var maxLen = opts.maxLen || 2000;
    var mode = opts.mode || 'driving';
    var refs = stops.map(stopRef);
    var stopIdx = stops.map(function (_, i) { return i; });
    if (opts.endRef) { refs = refs.concat([opts.endRef]); stopIdx = stopIdx.concat([-1]); }
    var links = [];
    var origin = opts.startRef || null;
    var originIdx = null;
    var i = 0;
    while (i < refs.length) {
      var take = Math.min(maxStops, refs.length - i);
      var url;
      while (true) {
        var group = refs.slice(i, i + take);
        url = dirUrl(origin, group[group.length - 1], group.slice(0, -1), mode);
        if (url.length <= maxLen || take === 1) break;
        take--;
      }
      var idxs = stopIdx.slice(i, i + take);
      links.push({
        url: url,
        fromIndex: originIdx,          // önceki parçanın son durağı (null: başlangıç / cihaz konumu)
        stopIndexes: idxs,             // bu bağlantıdaki duraklar (-1: dönüş noktası)
        length: url.length
      });
      origin = refs[i + take - 1];
      originIdx = idxs[idxs.length - 1];
      i += take;
    }
    return links;
  }

  function singleStopUrl(stop, mode) {
    return dirUrl(null, stopRef(stop), [], mode);
  }

  function searchUrl(stop) {
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(stopRef(stop));
  }

  function streetViewUrl(stop) {
    if (stop.lat == null || stop.lon == null) return null;
    return 'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=' + stop.lat.toFixed(6) + '%2C' + stop.lon.toFixed(6);
  }

  function streetViewEmbedUrl(stop, key) {
    if (!key || stop.lat == null || stop.lon == null) return null;
    return 'https://www.google.com/maps/embed/v1/streetview?key=' + encodeURIComponent(key) +
      '&location=' + stop.lat.toFixed(6) + ',' + stop.lon.toFixed(6) + '&fov=90&language=tr&region=TR';
  }

  /* ---------------- Dışa aktarma ---------------- */

  function toCSV(stops) {
    var head = ['Sıra', 'Ruhsat No', 'Adres', 'Kurum', 'Açıklama', 'Enlem', 'Boylam', 'Konum kaynağı', 'Google Haritalar'];
    function esc(v) { v = v == null ? '' : String(v); return /[";\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
    var lines = [head.join(';')];
    stops.forEach(function (s, i) {
      lines.push([i + 1, s.label, s.address, s.org, s.note,
        s.lat != null ? s.lat.toFixed(6) : '', s.lon != null ? s.lon.toFixed(6) : '',
        s.precision || '', singleStopUrl(s)].map(esc).join(';'));
    });
    return '﻿' + lines.join('\r\n');
  }

  return {
    norm: norm, trLower: trLower,
    detectDelimiter: detectDelimiter, parseCSV: parseCSV,
    unzip: unzip, readXlsx: readXlsx, browserInflateRaw: browserInflateRaw,
    detectColumns: detectColumns, rowsToStops: rowsToStops, parsePasted: parsePasted,
    parseLatLngText: parseLatLngText, parseCoord: parseCoord,
    withCity: withCity, geocodeQueries: geocodeQueries, expandAbbr: expandAbbr,
    haversine: haversine, pathLength: pathLength, optimizeOrder: optimizeOrder,
    stopRef: stopRef, dirUrl: dirUrl, buildRouteLinks: buildRouteLinks, singleStopUrl: singleStopUrl,
    searchUrl: searchUrl, streetViewUrl: streetViewUrl, streetViewEmbedUrl: streetViewEmbedUrl,
    toCSV: toCSV
  };
});
