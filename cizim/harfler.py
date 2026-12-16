"""Newsreader'dan (wght 500, opsz 72) harf yollarını çıkarır."""
import sys, json
import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
YOL = sys.argv[1]
KONUM = {"wght": 500, "opsz": 72}
font = TTFont(YOL)
upm = font['head'].unitsPerEm
gs = font.getGlyphSet(location=KONUM)
blob = hb.Blob.from_file_path(YOL)
hbf = hb.Font(hb.Face(blob))
hbf.set_variations(KONUM)
order = font.getGlyphOrder()

def sekillendir(metin, boy, x0=0.0, y0=0.0):
    buf = hb.Buffer(); buf.add_str(metin); buf.guess_segment_properties()
    hb.shape(hbf, buf, {"kern": True, "liga": True})
    k = boy / upm; x = x0; harfler = []
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        ad = order[info.codepoint]
        pen = SVGPathPen(gs, ntos=lambda v: ("%.1f" % v).rstrip("0").rstrip("."))
        tp = TransformPen(pen, (k, 0, 0, -k, x + pos.x_offset * k, y0 - pos.y_offset * k))
        gs[ad].draw(tp)
        harfler.append({"ad": ad, "x": x, "gen": pos.x_advance * k, "d": pen.getCommands()})
        x += pos.x_advance * k
    return harfler, x - x0

if __name__ == "__main__":
    for m in ["Mehmet Hilmi", "Tutum", "l", "u", "Tutumlu"]:
        h, w = sekillendir(m, 170)
        print(m, round(w, 1), [ (g["ad"], round(g["gen"],1)) for g in h][:6])
