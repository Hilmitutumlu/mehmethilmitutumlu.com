/* Metraj Aracı – bağımlılıksız küçük .xlsx yazıcı (sıkıştırmasız zip). */
(function (root) {
  'use strict';
  // arayüz dili Türkçe değilse yazı hücreleri çevrilir (formülün içindeki yazı ölçütü de hücredeki yazıyla birlikte çevrilir: SUMIF(…,"Pencere",…))
  const TRN = v => { const D = (typeof window !== 'undefined' && window.MetrajDil) || (typeof globalThis !== 'undefined' && globalThis.MetrajDil); return D && typeof v === 'string' ? D.t(v) : v; };
  const dilNe = () => (typeof window !== 'undefined' && window.MetrajDil) || (typeof globalThis !== 'undefined' && globalThis.MetrajDil) || null;
  const SAYFA = v => { const D = dilNe(); return D && D.dil !== 'tr' ? (D.sayfa ? D.sayfa(v) : D.t(v)) : v; };
  const sayfaAdi = v => SAYFA(String(v)).replace(/[\\/?*\[\]:]/g, ' ').slice(0, 31);
  // formülde geçen sayfa adı da sayfanın kendisiyle birlikte çevrilir
  const FTR = f => String(f).replace(/'([^']+)'!/g, (m, x) => "'" + sayfaAdi(x).replace(/'/g, "''") + "'!").replace(/"([^"]+)"/g, (m, x) => '"' + TRN(x).replace(/"/g, '""') + '"');
  const enc = new TextEncoder();
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

  function zip(files) {
    const parts = [], central = [];
    let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.name), data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
      const crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
      parts.push(new Uint8Array(h.buffer), name, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true);
      c.setUint32(42, offset, true);
      central.push(new Uint8Array(c.buffer), name);
      offset += 30 + name.length + data.length;
    }
    const cSize = central.reduce((s, a) => s + a.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, cSize, true); e.setUint32(16, offset, true);
    return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  function colName(i) { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }

  /**
   * sheets: [{ name, cols:[genişlik], rows:[[hücre...]] }]
   * hücre: string | number | null | { v, s, f } (s: 'b' kalın, 'n' sayı 0,00, 'bn' kalın sayı, 'h' başlık, 'd' şüpheli sayı,
   *        'w' kaydırmalı metin, 'nz' sayı (sıfırsa boş), 'bt' kalın toplam (üst çizgili), 'i' elle doldurulacak sayı; f: formül, v: önceden hesaplanmış değer)
   * sayfa seçenekleri: freeze (üstte sabit satır sayısı), filter (başlık satırına süzgeç), landscape, fit (sayfa genişliğine sığdır), titles (her sayfada tekrar eden üst satır)
   */
  function definedNames(sheets, names) {
    const out = [];
    sheets.forEach((sh, i) => {
      const q = `'${names[i].replace(/'/g, "''")}'`;
      if (sh.filter && sh.rows.length > 1) { const ncol = Math.max(1, ...sh.rows.map(r => r.length)); out.push(`<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${q}!$A$${sh.filter}:$${colName(ncol - 1)}$${sh.filterEnd || sh.rows.length}</definedName>`); }
      if (sh.titles) out.push(`<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${q}!$1:$${sh.titles}</definedName>`);
    });
    return out.length ? `<definedNames>${out.join('')}</definedNames>` : '';
  }
  function build(sheets) {
    const STY = { '': 0, b: 1, n: 2, bn: 3, h: 4, d: 5, dt: 6, w: 7, nz: 8, bt: 9, i: 10, dw: 11 };
    const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.00"/><numFmt numFmtId="165" formatCode="#,##0.00;-#,##0.00;&quot;&quot;"/></numFmts>
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFDCE6F1"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFFFF2CC"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFE2EFDA"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="3"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FF8EA9C8"/></bottom><diagonal/></border><border><left/><right/><top style="thin"><color rgb="FF333333"/></top><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="12">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"><alignment vertical="top"/></xf>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"><alignment vertical="top"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"><alignment vertical="top"/></xf>
<xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"><alignment vertical="top"/></xf>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="164" fontId="0" fillId="3" borderId="0" xfId="0" applyNumberFormat="1" applyFill="1"><alignment vertical="top"/></xf>
<xf numFmtId="0" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"><alignment vertical="top"/></xf>
<xf numFmtId="164" fontId="1" fillId="0" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"><alignment vertical="top"/></xf>
<xf numFmtId="165" fontId="0" fillId="4" borderId="0" xfId="0" applyNumberFormat="1" applyFill="1"><alignment vertical="top"/></xf>
<xf numFmtId="0" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
    const files = [];
    const names = sheets.map((s, i) => esc(sayfaAdi(s.name || ('Sayfa' + (i + 1)))));
    sheets.forEach((sh, si) => {
      let xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">';
      if (sh.fit) xml += '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>';
      if (sh.freeze) xml += `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${sh.freeze}" topLeftCell="A${sh.freeze + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft"/></sheetView></sheetViews>`;
      if (sh.cols) xml += '<cols>' + sh.cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols>';
      xml += '<sheetData>';
      const merges = [];
      sh.rows.forEach((row, ri) => {
        // span: açıklama hücresi birkaç sütuna yayılır; Excel birleşik hücrenin yüksekliğini kendi ayarlamadığı için satır yüksekliği tahmin edilir
        let ht = 0;
        row.forEach((cell, ci) => {
          if (!cell || typeof cell !== 'object' || !(cell.span >= 1)) return;
          if (cell.span > 1) merges.push(`${colName(ci)}${ri + 1}:${colName(ci + cell.span - 1)}${ri + 1}`);
          const w = (sh.cols || []).slice(ci, ci + cell.span).reduce((a, x) => a + (x || 9), 0) || 60;
          const lines = String(cell.v || '').split('\n').reduce((a, t) => a + Math.max(1, Math.ceil(t.length * 1.0 / w)), 0);
          ht = Math.max(ht, lines * 15 + 3);
        });
        xml += ht > 18 ? `<row r="${ri + 1}" ht="${ht}" customHeight="1">` : `<row r="${ri + 1}">`;
        row.forEach((cell, ci) => {
          if (cell === null || cell === undefined || cell === '') return;
          const c = typeof cell === 'object' ? cell : { v: cell };
          if ((c.v === null || c.v === undefined || c.v === '') && !c.f) { if (c.s) xml += `<c r="${colName(ci)}${ri + 1}" s="${STY[c.s] || 0}"/>`; return; }
          let s = STY[c.s || ''] || 0;
          if (typeof c.v === 'number' && !c.s) s = STY.n;
          const ref = colName(ci) + (ri + 1);
          if (c.f && typeof c.v === 'string') { xml += `<c r="${ref}" s="${s}" t="str"><f>${esc(FTR(c.f))}</f><v>${esc(TRN(c.v))}</v></c>`; return; } // metin döndüren formül: önizlemede de yazı görünsün
          if (c.f) { xml += `<c r="${ref}" s="${s}"><f>${esc(FTR(c.f))}</f>${typeof c.v === 'number' && Number.isFinite(c.v) ? `<v>${Math.round(c.v * 1e6) / 1e6}</v>` : ''}</c>`; return; }
          if (typeof c.v === 'number' && Number.isFinite(c.v)) xml += `<c r="${ref}" s="${s}"><v>${Math.round(c.v * 1e6) / 1e6}</v></c>`;
          else xml += `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(TRN(c.v))}</t></is></c>`;
        });
        xml += '</row>';
      });
      xml += '</sheetData>';
      const ncol = Math.max(1, ...sh.rows.map(r => r.length));
      if (sh.filter && sh.rows.length > 1) xml += `<autoFilter ref="A${sh.filter}:${colName(ncol - 1)}${sh.filterEnd || sh.rows.length}"/>`;
      if (merges.length) xml += `<mergeCells count="${merges.length}">${merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`;
      xml += '<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>';
      if (sh.landscape || sh.fit) xml += `<pageSetup paperSize="9"${sh.landscape ? ' orientation="landscape"' : ''}${sh.fit ? ' fitToWidth="1" fitToHeight="0"' : ''}/>`;
      xml += `<headerFooter><oddFooter>&amp;L${esc(SAYFA(String(sh.name || '')))}&amp;R${esc(SAYFA('Sayfa'))} &amp;P / &amp;N</oddFooter></headerFooter>`;
      xml += '</worksheet>';
      files.push({ name: `xl/worksheets/sheet${si + 1}.xml`, data: xml });
    });
    files.unshift(
      { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>` },
      { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
      { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${definedNames(sheets, names)}<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>` },
      { name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
      { name: 'xl/styles.xml', data: styles }
    );
    return zip(files);
  }

  const api = { build, zip, crc32 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MetrajXLSX = api;
})(typeof window !== 'undefined' ? window : globalThis);
