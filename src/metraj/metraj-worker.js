/* Metraj Aracı – arka plan işçisi: ağır okuma ve hesap sayfayı dondurmadan burada yapılır. */
/* global importScripts, MetrajEngine */
const Q = self.location.search || '';
importScripts('dxf.js' + Q, 'tesisat.js' + Q, 'mekan.js' + Q, 'birlesik.js' + Q, 'cati.js' + Q, 'kiris.js' + Q, 'demir-tekrar.js' + Q, 'malzeme.js' + Q, 'cetvel-oku.js' + Q, 'ulke-veri.js' + Q, 'sozluk.js' + Q, 'ulke.js' + Q, 'core.js' + Q, 'danisman.js' + Q, 'kural-tr.js' + Q, 'engine.js' + Q);

let dwgLib = null;
async function dwgConvert(bytes, progress) {
  if (!dwgLib) {
    progress({ stage: 'dwglib' });
    const mod = await import(new URL('lib/libredwg/dist/libredwg-web.js', self.location.href).href);
    dwgLib = await mod.LibreDwg.create();
  }
  progress({ stage: 'dwg' });
  let out;
  try {
    out = dwgLib.dwg_write_dxf(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  } catch (e) {
    dwgLib = null; // bellek taşmasından sonra okuyucuyu baştan kur
    const m = String(e && e.message || e);
    if (/memory|OOM|Aborted/i.test(m)) throw new Error('DWG dosyası tarayıcıdaki DWG okuyucunun belleğine sığmadı. Dosyayı AutoCAD\'de Farklı Kaydet (SAVEAS) ile "AutoCAD 2013 DXF" olarak kaydedip onu yükleyin; DXF dosyaları parça parça okunduğu için çok daha büyük dosyalar açılabilir.');
    throw e;
  }
  if (!out || !out.length) throw new Error('Bu DWG dosyası okunamadı. AutoCAD\'de Farklı Kaydet (SAVEAS) ile DXF kaydedip onu yükleyin.');
  return out;
}

// yedek okuyucu: LibreDWG okuyamadığında ya da eksik okuduğunda (ör. ST4 DWG'leri)
let altLib = null;
dwgConvert.alt = async function (bytes, progress) {
  if (!altLib) {
    progress({ stage: 'dwglib2' });
    altLib = await import(new URL('lib/acadts/dwg2dxf.js' + Q, self.location.href).href);
  }
  progress({ stage: 'dwg2' });
  return altLib.dwgToDxf(bytes);
};

self.onmessage = async ev => {
  const m = ev.data || {};
  const progress = p => self.postMessage({ id: m.id, type: 'progress', p });
  try {
    if (m.cmd === 'open') {
      const r = await MetrajEngine.open(m.req, progress, dwgConvert);
      const transfer = r.draw.layers.map(l => l.segs.buffer);
      self.postMessage({ id: m.id, type: 'done', r }, transfer);
    } else if (m.cmd === 'tani') {
      self.postMessage({ id: m.id, type: 'done', r: await MetrajEngine.tani(m.req, progress, dwgConvert) });
    } else if (m.cmd === 'build') {
      const r = MetrajEngine.build(m.opts, progress);
      self.postMessage({ id: m.id, type: 'done', r }, MetrajEngine.liteTransfer(r));
    } else if (m.cmd === 'danis') {
      self.postMessage({ id: m.id, type: 'done', r: MetrajEngine.danis(m.o) });
    } else if (m.cmd === 'esya') {
      self.postMessage({ id: m.id, type: 'done', r: MetrajEngine.esya(m.o) });
    } else if (m.cmd === 'kopya') {
      if (!self.MetrajTemizle) importScripts('temiz-sozluk.js' + Q, 'temizle.js' + Q);
      const r = await MetrajEngine.kopya(m.req, () => {}, dwgConvert);
      self.postMessage({ id: m.id, type: 'done', r }, [r.veri, r.resim.buffer]);
    } else throw new Error('Bilinmeyen komut: ' + m.cmd);
  } catch (e) {
    self.postMessage({ id: m.id, type: 'error', message: String(e && e.message || e), code: e && e.code, dwgImport: (m.cmd === 'open' || m.cmd === 'tani' || m.cmd === 'kopya') && m.req && m.req.ext === 'dwg' && !dwgLib && /import|module|Failed to fetch|dynamically/i.test(String(e && e.message || e)) });
  }
};
