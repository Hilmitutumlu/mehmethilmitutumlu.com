/* Metraj Aracı – yedek DWG okuyucu (acad-ts, MIT). LibreDWG bir DWG'yi okuyamadığında kullanılır. */
import { DwgReader, DxfWriter, DwgStreamReaderBase } from './acad-ts.min.js';

// 32 bit taşmasını önle: 4 milyarı aşan tutamak numaraları (ST4 DWG'leri) doğru okunur
DwgStreamReaderBase.prototype.readModularChar = function () {
  let v = 0, m = 1;
  for (;;) { const b = this.readByte(); v += (b & 0x7f) * m; m *= 128; if (!(b & 0x80)) break; }
  return v;
};
DwgStreamReaderBase.prototype.readSignedModularChar = function () {
  let v = 0, m = 1;
  for (;;) {
    const b = this.readByte();
    if (b & 0x80) { v += (b & 0x7f) * m; m *= 128; }
    else { v += (b & 0x3f) * m; if (b & 0x40) v = -v; break; }
  }
  return v;
};

export function dwgToDxf(bytes) {
  const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const doc = DwgReader.readFromStream(ab, () => {});
  let size = Math.max(16 * 1048576, bytes.byteLength * 12);
  for (;;) {
    const out = new Uint8Array(size);
    try {
      new DxfWriter(out, doc).write();
    } catch (e) {
      if (/too small/i.test(String(e && e.message)) && size < 1024 * 1048576) { size *= 2; continue; }
      throw e;
    }
    let n = out.length; while (n > 0 && out[n - 1] === 0) n--;
    return out.slice(0, n);
  }
}
