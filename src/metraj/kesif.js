/* kesif.js : kullanıcının keşif Excel'ini okur, sütunlarını tahmin eder, satırlarını aracın kalemleriyle eşler ve farkı gösterir.
   Dosya yalnız tarayıcıda okunur, hiçbir yere gönderilmez. Hiçbir metraj sayısını değiştirmez. */
(function (root, f) { const M = f(); if (typeof module === 'object' && module.exports) module.exports = M; root.MetrajKesif = M; })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const duz = s => String(s == null ? '' : s).toLocaleUpperCase('tr').replace(/İ/g, 'I').replace(/Ş/g, 'S').replace(/Ğ/g, 'G').replace(/Ü/g, 'U').replace(/Ö/g, 'O').replace(/Ç/g, 'C').replace(/Â/g, 'A').replace(/\s+/g, ' ').trim();
  const say = v => { if (typeof v === 'number') return Number.isFinite(v) ? v : null; let s = String(v == null ? '' : v).replace(/[\s\u00a0]/g, ''); if (!/^[+-]?[\d.,]+$/.test(s) || !/\d/.test(s)) return null; if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if (/^[+-]?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); const n = Number(s); return Number.isFinite(n) ? n : null; };
  const BIRIM = [['m²', /^(M2|M²|METREKARE|M\^2|SQM)$/], ['m³', /^(M3|M³|METREKUP|M\^3|CUM)$/], ['mtül', /^(M|MT|MTUL|METRETUL|METRE|M\. ?TUL|MTL|TUL)$/], ['adet', /^(AD|ADET|ADT|PCS|TAKIM|TK)$/], ['ton', /^(TON|TN|T)$/], ['kg', /^(KG|KILOGRAM)$/]];
  const birimOku = s => { const n = duz(s).replace(/\.$/, ''); const b = BIRIM.find(q => q[1].test(n)); return b ? b[0] : ''; };

  // ---------------- xlsx ve csv okuma ----------------
  async function ac(u8, yontem) { if (yontem === 0) return u8; const c = new DecompressionStream('deflate-raw'), w = c.writable.getWriter(); w.write(u8).catch(() => {}); w.close().catch(() => {}); return new Uint8Array(await new Response(c.readable).arrayBuffer()); }
  const kac = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d)).replace(/&amp;/g, '&');
  const yazi = x => kac([...x.replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map(m => m[1]).join(''));
  async function xlsxOku(buf) {
    const u = new Uint8Array(buf), d = new DataView(u.buffer, u.byteOffset, u.byteLength), td = new TextDecoder(); let e = -1;
    for (let i = u.length - 22; i >= 0 && i > u.length - 66000; i--) if (d.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error('xlsx değil'); const D = new Map(); let p = d.getUint32(e + 16, true);
    for (let i = d.getUint16(e + 10, true); i > 0 && p + 46 <= u.length && d.getUint32(p, true) === 0x02014b50; i--) { const n = d.getUint16(p + 28, true), ad = td.decode(u.subarray(p + 46, p + 46 + n)); D.set(ad.replace(/^\//, ''), { y: d.getUint16(p + 10, true), b: d.getUint32(p + 20, true), acik: d.getUint32(p + 24, true), o: d.getUint32(p + 42, true) }); p += 46 + n + d.getUint16(p + 30, true) + d.getUint16(p + 32, true); }
    const oku = async ad => { const f = D.get(ad); if (!f) return null; if (f.acik > 120e6) throw new Error('sayfa çok büyük'); const s = f.o + 30 + d.getUint16(f.o + 26, true) + d.getUint16(f.o + 28, true); return td.decode(await ac(u.subarray(s, s + f.b), f.y)); };
    const wb = await oku('xl/workbook.xml'); if (!wb) throw new Error('xlsx değil'); const rel = new Map([...((await oku('xl/_rels/workbook.xml.rels')) || '').matchAll(/<(?:\w+:)?Relationship\b[^>]*>/g)].map(m => [(/\bId="([^"]*)"/.exec(m[0]) || [])[1], (/\bTarget="([^"]*)"/.exec(m[0]) || [])[1]]));
    const ss = await oku('xl/sharedStrings.xml'), S = ss ? [...ss.matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>|<(?:\w+:)?si\/>/g)].map(m => yazi(m[1] || '')) : [], L = [];
    for (const m of wb.matchAll(/<(?:\w+:)?sheet\b[^>]*>/g)) { const id = (/\br:id="([^"]*)"/.exec(m[0]) || /\b\w+:id="([^"]*)"/.exec(m[0]) || [])[1], ad = kac((/\bname="([^"]*)"/.exec(m[0]) || [])[1] || ''), t = rel.get(id); if (!t) continue; const x = await oku(t.startsWith('/') ? t.slice(1) : 'xl/' + t.replace(/^\.\//, '')); if (!x) continue; const R = []; let son = -1;
      for (const r of x.matchAll(/<(?:\w+:)?row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g)) { const no = +((/\br="(\d+)"/.exec(r[1]) || [])[1] || son + 2) - 1; son = no; if (no > 20000) break; const H = []; let k = -1;
        for (const c of (r[2] || '').matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) { const rf = (/\br="([A-Z]+)\d+"/.exec(c[1]) || [])[1]; k = rf ? [...rf].reduce((a, h) => a * 26 + h.charCodeAt(0) - 64, 0) - 1 : k + 1; if (k > 200) continue; const tip = (/\bt="(\w+)"/.exec(c[1]) || [])[1], g = c[2] || '', v = (/<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/.exec(g) || [])[1];
          H[k] = tip === 's' ? S[+v] || '' : tip === 'inlineStr' ? yazi(g) : v === undefined || tip === 'e' ? '' : tip === 'str' ? kac(v) : tip === 'b' ? '' : Number(v); }
        R[no] = H; }
      L.push({ ad, satir: Array.from(R, q => q || []) }); }
    return L;
  }
  function csvOku(t) { t = t.replace(/^\ufeff/, ''); const ilk = t.split('\n', 5).join('\n'), a = [';', '\t', ','].sort((x, y) => ilk.split(y).length - ilk.split(x).length)[0], R = []; let r = [], h = '', q = false; for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { h += '"'; i++; } else q = false; } else h += c; } else if (c === '"') q = true; else if (c === a) { r.push(h); h = ''; } else if (c === '\n') { r.push(h.replace(/\r$/, '')); R.push(r); r = []; h = ''; } else h += c; } if (h || r.length) { r.push(h); R.push(r); } return [{ ad: 'CSV', satir: R }]; }
  async function dosyaOku(buf, ad) { const u = new Uint8Array(buf); if (u[0] === 0x50 && u[1] === 0x4b) return xlsxOku(buf); if (u[0] === 0xd0 && u[1] === 0xcf) throw new Error('eski xls'); if (/\.(csv|txt)$/i.test(ad || '')) { let t; try { t = new TextDecoder('utf-8', { fatal: true }).decode(u); } catch (_) { t = new TextDecoder('windows-1254').decode(u); } return csvOku(t); } throw new Error('xlsx değil'); }

  // ---------------- sütun tahmini ----------------
  const BAS = { kalem: /IMALAT|KALEM|TANIM|ACIKLAMA|CINSI|YAPILACAK|ISIN (ADI|TURU)|^IS$|DESCRIPTION|^ITEM$/, birim: /^(OLCU )?(BIRIM|BIRIMI|BR|OLCU|OLCUSU|UNIT)\.?$/, miktar: /MIKTAR|METRAJ(I)?$|QUANTITY|^QTY/ };
  function sutunTahmin(satir) {
    let en = null; const N = Math.min(satir.length, 60);
    for (let i = 0; i < N; i++) { const b = {}; (satir[i] || []).forEach((h, k) => { if (typeof h !== 'string') return; const n = duz(h); if (n.length > 60) return; for (const a in BAS) if (b[a] === undefined && BAS[a].test(n) && !/FIYAT|TUTAR|NO$|ORAN/.test(n)) { b[a] = k; break; } }); const p = Object.keys(b).length; if (p >= 2 && (!en || p > en.p)) en = { p, bas: i, kalem: b.kalem, birim: b.birim, miktar: b.miktar }; if (en && en.p === 3) break; }
    const bas = en ? en.bas : -1, G = satir.slice(bas + 1, bas + 400), gen = G.reduce((a, r) => Math.max(a, r.length), 0), K = [];
    for (let k = 0; k < gen; k++) { let y = 0, uz = 0, s = 0, b = 0; for (const r of G) { const h = r[k]; if (h === undefined || h === '') continue; if (birimOku(h)) b++; if (say(h) !== null) s++; else { y++; uz += String(h).length; } } K.push({ k, y, uz: y ? uz / y : 0, s, b }); }
    const o = { bas, kalem: en && en.kalem, birim: en && en.birim, miktar: en && en.miktar };
    if (o.kalem === undefined || o.kalem === null) { const c = K.filter(q => q.y >= 2 && q.b < q.y / 2 && q.k !== o.birim).sort((a, b) => b.uz * Math.min(b.y, 50) - a.uz * Math.min(a.y, 50))[0]; o.kalem = c ? c.k : -1; }
    if (o.birim === undefined || o.birim === null) { const c = K.filter(q => q.b >= 2).sort((a, b) => b.b - a.b)[0]; o.birim = c ? c.k : -1; }
    if (o.miktar === undefined || o.miktar === null) { const c = K.filter(q => q.s >= 2 && q.k !== o.kalem && q.k !== o.birim && q.k > Math.max(o.kalem, 0)).sort((a, b) => (o.birim >= 0 ? Math.abs(a.k - o.birim) - Math.abs(b.k - o.birim) : 0) || b.s - a.s)[0]; o.miktar = c ? c.k : -1; }
    return Object.assign(o, { puan: (en ? en.p : 0) * 100 + satirlar(satir, o).length });
  }
  /** Seçilen sütunlardan keşif satırları: { no, kalem, birim, miktar, ust } (ust: üstündeki sayısız başlık satırı) */
  function satirlar(satir, s) {
    const L = []; if (!(s.kalem >= 0) || !(s.miktar >= 0)) return L; let ust = '';
    for (let i = s.bas + 1; i < satir.length; i++) { const r = satir[i] || [], ad = String(r[s.kalem] == null ? '' : r[s.kalem]).replace(/\s+/g, ' ').trim(), m = say(r[s.miktar]), n = duz(ad); if (!/[A-Z]{2}/.test(n)) continue; const b = s.birim >= 0 ? birimOku(r[s.birim]) : ''; if (/^(GENEL |ARA |KDV |NAKLI)?(TOPLAM|YEKUN)|^K\.?D\.?V/.test(n)) continue; if (!(m > 0)) { if (m === null && !b) ust = ad; continue; } L.push({ no: i + 1, kalem: ad, birim: b, birimYazi: s.birim >= 0 ? String(r[s.birim] == null ? '' : r[s.birim]).trim() : '', miktar: m, ust }); }
    return L;
  }

  // ---------------- eşleme ----------------
  /** Keşif yazısından aracın hedef kalemi. hedefler: [{ id, olc }] ; bulunamazsa '' */
  function esle(q, H) {
    const var_ = new Map(H.map(h => [h.id, h])), sec = (...ids) => ids.find(i => var_.has(i)) || '', dene = n => {
      const dis = /\bDIS\b|MANTOLAMA/.test(n) || (/CEPHE/.test(n) && !/\bIC\b/.test(n)), tavan = /TAVAN/.test(n), cm = (() => { const m = n.match(/(\d{1,2}(?:[.,]\d)?) ?CM/); return m ? +m[1].replace(',', '.') : null; })();
      if (/ISKELE|SOKUM|YIKIM|NAKLIYE/.test(n)) return sec(/ISKELE/.test(n) && /KALI[PB]/.test(n) ? 'ek:kaliIskele' : 'ek:iskele');
      if (/KALI[PB]/.test(n)) { const t = ['TEMEL', 'KOLON', 'PERDE', 'KIRIS', 'DOSEME'].filter(x => n.includes(x)); return t.length === 1 ? sec('kalip:' + t[0], 'kalip') : sec('kalip'); }
      if (/NERVURLU|BETON CELI|DONATI|INSAAT DEMIR|BETONARME DEMIR|\bDEMIR(I)?\b.*(8|10|12|14|16)/.test(n) && !/DOGRAMA|KORKULUK|KAPI/.test(n)) return /(14|16|KALIN)/.test(n) && !/\b(8|10)\b|Ø8|INCE/.test(n) ? sec('demir:kalin', 'demir') : /\b8\b|Ø8|INCE/.test(n) && !/(28|32|26)/.test(n) ? sec('demir:ince', 'demir') : sec('demir');
      if (/GAZBETON|GAZ BETON|TUGLA|BIMS|DUVAR (ORGU|YAPIL)|BRIKET/.test(n) && !/SIVA|BOYA/.test(n)) { const D = H.filter(h => h.t); if (cm !== null) { const u = D.map(h => [Math.abs(h.t * 100 - cm), h.id]).sort((a, b) => a[0] - b[0])[0]; if (u && u[0] <= 2) return u[1]; } const e = n.match(/(\d{1,2}(?:[.,]\d)?) ?[X×*] ?(\d{1,2}(?:[.,]\d)?) ?[X×*] ?(\d{1,2}(?:[.,]\d)?)/); if (e && cm === null) { const o = e.slice(1).map(v => +v.replace(',', '.')); for (const h of D) if (o.some(v => Math.abs(v - h.t * 100) < 0.6)) return h.id; } return sec('duvar'); }
      if (/GROBETON|GRO BETON/.test(n)) return sec('ek:grobeton');
      if (/KAZI|HAFRIYAT/.test(n)) return sec('ek:kazi');
      if (/\bBETON(U|ARME)?\b|C ?\d\d ?\/ ?\d\d/.test(n) && !/PARKE|PARE|BORDUR|SAP\b/.test(n)) { const t = ['TEMEL', 'KOLON', 'PERDE', 'KIRIS', 'DOSEME'].filter(x => n.includes(x)); return t.length === 1 ? sec('beton:' + t[0], 'beton') : sec('beton'); }
      if (/MANTOLAMA|ISI YALITIM.*(CEPHE|DUVAR|LEVHA)|CEPHE.*ISI YALITIM/.test(n)) return sec('cephe');
      if (/SUPURGELI[KG]/.test(n)) return sec('supurgelik');
      if (/DENIZLI[KG]/.test(n)) return sec('denizlik');
      if (/\bSAP\b|TESVIYE BETON/.test(n)) return sec('ek:sap', 'zemin');
      if (/BOYA|BADANA/.test(n) && !/KAPI|DEMIR|AHSAP|METAL/.test(n)) return dis ? sec('disboya', 'cephe') : tavan && !/DUVAR/.test(n) ? sec('tavan') : sec('boya');
      if (/SIVA/.test(n)) return dis ? sec('dissiva', 'cephe') : tavan && !/DUVAR/.test(n) ? sec('tavan') : sec('siva');
      if (/ASMA TAVAN/.test(n)) return sec('tavan');
      if (/PARKE|LAMINAT/.test(n) && !/KAPI|BETON|TAS/.test(n)) return sec('zemin:parke', 'zemin');
      if (/SERAMI[KG]|FAYANS|PORSELEN|GRANIT|KARO/.test(n)) return /DUVAR|FAYANS/.test(n) && !/YER|ZEMIN|DOSEME/.test(n) ? sec('duvarseramik') : sec('zemin:seramik', 'zemin');
      if (/KIREMIT|CATI (ORTU|YAPIL|KAPLA)|OTURTMA CATI/.test(n)) return sec('cati');
      if (/KAPI/.test(n) && !/KOLU|KILIT|MENTESE/.test(n)) return sec('kapi');
      if (/PENCERE|DOGRAMA|\bCAM\b/.test(n)) return sec('pencere');
      return ''; };
    return dene(duz(q.kalem)) || (q.ust && /\bKAT(I|LAR|TA)?\b|BLOK|DAIRE|BODRUM|ZEMIN|\bODA|SALON|BANYO|MUTFAK|^\d/.test(duz(q.kalem)) ? dene(duz(q.ust + ' ' + q.kalem)) : '');
  }
  /** Eşlenen satırları hedefe göre toplar. olc: { 'm²': n, … }. Fark = keşif − araç; yüzde aracın sayısına göredir */
  function karsilastir(L, H) {
    const G = new Map(), es = new Map(H.map(h => [h.id, h])), bos = [];
    for (const q of L) { const h = es.get(q.hedef); if (!h) { bos.push(q); continue; } let b = q.birim, m = q.miktar; if (b && h.olc[b] === undefined) { if (b === 'kg' && h.olc.ton !== undefined) { b = 'ton'; m /= 1000; } else if (b === 'ton' && h.olc.kg !== undefined) { b = 'kg'; m *= 1000; } } if (!b) b = Object.keys(h.olc)[0]; const k = h.id + '|' + b, g = G.get(k) || G.set(k, { hedef: h, birim: b, kesif: 0, arac: h.olc[b], satir: [] }).get(k); g.kesif += m; g.satir.push(q); }
    const grup = [...G.values()].map(g => { const v = g.arac !== undefined; return Object.assign(g, { fark: v ? g.kesif - g.arac : null, yuzde: v && g.arac ? (g.kesif - g.arac) / g.arac * 100 : null }); }).sort((a, b) => H.indexOf(a.hedef) - H.indexOf(b.hedef));
    // keşifte hiç görünmeyen kalemler: bir üst toplamı ya da parçası eşlenmişse görünüyor sayılır
    const kok = id => id.split(':')[0], gor = new Set(grup.map(g => kok(g.hedef.id))); if (gor.has('dissiva') || gor.has('disboya')) gor.add('cephe'); return { grup, bos, yok: H.filter(h => h.id === kok(h.id) || kok(h.id) === 'ek' ? !(kok(h.id) === 'ek' ? grup.some(g => g.hedef.id === h.id) : gor.has(h.id)) : false).filter(h => !h.ikincil) };
  }
  return { dosyaOku, xlsxOku, csvOku, sutunTahmin, satirlar, esle, karsilastir, birimOku, say, duz };
});
