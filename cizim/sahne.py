#!/usr/bin/env python3
"""Ana sayfa sahnesi: isim harfleri, tranşe, kepçe, kamyon, bariyer, şerit, yol.
Kullanım: python3 sahne.py <newsreader.ttf> <cikti.svg>"""
import math
import sys

sys.path.insert(0, __import__("os").path.dirname(__file__))
import harfler  # noqa: E402

harfler.YOL = sys.argv[1]
OUT = sys.argv[2]

W, H = 1600, 620
G = 440          # yol yüzeyi
BOY = 170        # harf boyu (viewBox birimi)


def f(v):
    return ("%.1f" % v).rstrip("0").rstrip(".")


def yol_harfler(metin, x0, y0):
    hs, gen = harfler.sekillendir(metin, BOY, x0, y0)
    return hs, gen


# ------------------------------------------------------------------ harfler
s1, gen1 = yol_harfler("Mehmet Hilmi", 130, 200)
s2, gen2 = yol_harfler("Tutum", 130, G)
X_TUTUM_SON = 130 + gen2
L_X = X_TUTUM_SON + 26
L_TABAN = G - 22
sl, genl = yol_harfler("l", L_X, L_TABAN)
U_X = 822
U_TABAN = 368
su, genu = yol_harfler("u", U_X, U_TABAN)

out = []
A = out.append
A(f'<svg class="sahne" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" '
  f'preserveAspectRatio="xMidYMax meet" aria-hidden="true" focusable="false">')
A("""<style>
.sahne{--m:#17191C;--ar:#5B6066;--sari:#D9A441;--sari-k:#B7862F;--kir:#B23A1E;--bey:#FFFDF9;--cam:#B9C7C6;
--asf:#33363A;--tem:#CFC6B0;--zem:#B9A27A;--zem2:#A08561;--kum:#DCCFAE;--boru:#3E6A86;--duba:#D2582A;--kagit:#F3F1EB}
.sahne .h{fill:var(--m)}
.sahne .hh{fill:var(--m);stroke:var(--kagit);stroke-width:9;stroke-linejoin:round;paint-order:stroke}
.sahne .c{stroke:var(--m);stroke-width:2.2;stroke-linejoin:round;stroke-linecap:round}
.sahne .ci{stroke:var(--m);stroke-width:1.4}
.sahne .et{font:500 14px "Public Sans",system-ui,sans-serif;fill:#3F4448;letter-spacing:.02em}
.sahne .et-k{font:700 16px "Public Sans",system-ui,sans-serif;fill:var(--m);letter-spacing:.03em}
.sahne .serit-yazi{font:700 15.5px "Public Sans",system-ui,sans-serif;fill:var(--kir);letter-spacing:.08em}
.sahne .bom{transform-box:view-box;transform-origin:640px 330px;animation:bom 7s ease-in-out infinite alternate}
.sahne .kol{transform-box:view-box;transform-origin:706px 244px;animation:kol 7s ease-in-out infinite alternate}
.sahne .kova{transform-box:view-box;transform-origin:772px 352px;animation:kova 7s ease-in-out infinite alternate}
.sahne .govde-ek,.sahne .govde-kam{animation:titre .18s linear infinite alternate}
.sahne .yanip{animation:yanip 1.2s steps(1) infinite}
.sahne .yanip2{animation:yanip 1.2s steps(1) .6s infinite}
.sahne .tepe{animation:yanip .8s steps(1) infinite}
.sahne .duman circle{transform-box:fill-box;transform-origin:center;animation:duman 2.4s ease-out infinite;opacity:0}
.sahne .duman circle:nth-child(2){animation-delay:.8s}.sahne .duman circle:nth-child(3){animation-delay:1.6s}
.sahne .toprak circle{animation:dus 1.9s ease-in infinite;opacity:0}
.sahne .toprak circle:nth-child(2){animation-delay:.6s}.sahne .toprak circle:nth-child(3){animation-delay:1.2s}
.sahne .toprak circle:nth-child(4){animation-delay:.3s}
@keyframes bom{from{transform:rotate(-2.2deg)}to{transform:rotate(1.6deg)}}
@keyframes kol{from{transform:rotate(3deg)}to{transform:rotate(-3.5deg)}}
@keyframes kova{from{transform:rotate(-6deg)}to{transform:rotate(5deg)}}
@keyframes titre{from{transform:translateY(0)}to{transform:translateY(.8px)}}
@keyframes yanip{0%{opacity:1}50%{opacity:.18}}
@keyframes duman{0%{opacity:0;transform:translate(0,0) scale(.5)}15%{opacity:.55}100%{opacity:0;transform:translate(26px,-58px) scale(2.2)}}
@keyframes dus{0%{opacity:0;transform:translateY(0)}10%{opacity:1}100%{opacity:0;transform:translateY(120px)}}
.sahne.durgun *,.sahne.durgun *::before{animation-play-state:paused!important}
@media (prefers-reduced-motion:reduce){.sahne *{animation:none!important}}
@media (max-width:700px){.sahne .et,.sahne .et-k{display:none}}
</style>""")

# ------------------------------------------------------------------ desenler
A(f"""<defs>
<pattern id="p-asf" width="18" height="16" patternUnits="userSpaceOnUse"><rect width="18" height="16" fill="var(--asf)"/>
<circle cx="4" cy="5" r="1.3" fill="#5B5F63"/><circle cx="12" cy="11" r="1.1" fill="#6B6F73"/><circle cx="15" cy="3" r=".8" fill="#55595D"/></pattern>
<pattern id="p-tem" width="22" height="22" patternUnits="userSpaceOnUse"><rect width="22" height="22" fill="var(--tem)"/>
<circle cx="5" cy="6" r="2.6" fill="none" stroke="#8E8571" stroke-width="1"/><circle cx="15" cy="15" r="3.2" fill="none" stroke="#8E8571" stroke-width="1"/>
<circle cx="17" cy="4" r="1.2" fill="#8E8571"/><circle cx="6" cy="17" r="1" fill="#8E8571"/></pattern>
<pattern id="p-zem" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="14" height="14" fill="var(--zem)"/>
<line x1="0" y1="0" x2="0" y2="14" stroke="#8C744F" stroke-width="1.2" stroke-opacity=".55"/></pattern>
<pattern id="p-zem2" width="18" height="12" patternUnits="userSpaceOnUse"><rect width="18" height="12" fill="var(--zem2)"/>
<line x1="0" y1="4" x2="10" y2="4" stroke="#7A6448" stroke-width="1.2"/><line x1="9" y1="10" x2="18" y2="10" stroke="#7A6448" stroke-width="1.2"/></pattern>
<pattern id="p-kum" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="var(--kum)"/>
<circle cx="3" cy="3" r=".9" fill="#A6976F"/><circle cx="8" cy="7" r=".8" fill="#A6976F"/></pattern>
<pattern id="p-serit" width="28" height="40" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)">
<rect width="28" height="40" fill="var(--bey)"/><rect width="14" height="40" fill="var(--kir)"/></pattern>
<clipPath id="k-yer"><rect x="0" y="{G}" width="{W}" height="{H-G}"/></clipPath>
</defs>""")

# ------------------------------------------------------------------ yer altı kesiti
TR0, TR1, TRT = 690, 800, 592   # tranşe
KB0 = 1488                       # bordür başlangıcı
A('<g class="yeralti">')
# zemin katmanları (dalgalı sınır)
def dalga(x, i):
    return math.sin(x / 140 + i * 1.7) * 4 + math.sin(x / 61 + i) * 2


def serit_yol(y_ust, y_alt_f, x0=0, x1=W, adim=20):
    p = [f"M{x0} {f(y_ust(x0))}"]
    for x in range(x0, x1 + 1, adim):
        p.append(f"L{x} {f(y_ust(x))}")
    for x in range(x1, x0 - 1, -adim):
        p.append(f"L{x} {f(y_alt_f(x))}")
    return " ".join(p) + "Z"


A(f'<path d="{serit_yol(lambda x: 486, lambda x: 548 + dalga(x, 1))}" fill="url(#p-zem)"/>')
A(f'<path d="{serit_yol(lambda x: 548 + dalga(x, 1), lambda x: H)}" fill="url(#p-zem2)"/>')
A(f'<path d="{serit_yol(lambda x: 548 + dalga(x, 1), lambda x: 548 + dalga(x, 1), adim=10)}" fill="none" stroke="#6E5A3E" stroke-width="1.2"/>')
# yol: asfalt ve temel (tranşe ve kaldırım dışında)
A(f'<rect x="0" y="{G}" width="{KB0}" height="16" fill="url(#p-asf)"/>')
A(f'<rect x="0" y="{G+16}" width="{KB0}" height="30" fill="url(#p-tem)"/>')
# kaldırım: bordür, kilitli parke, kum yatak, temel
A(f'<rect x="{KB0}" y="{G-20}" width="22" height="62" fill="#C9C4B8" class="c"/>')
A(f'<rect x="{KB0+22}" y="{G-4}" width="{W-KB0-22}" height="12" fill="url(#p-kum)"/>')
A(f'<rect x="{KB0+22}" y="{G+8}" width="{W-KB0-22}" height="38" fill="url(#p-tem)"/>')
x = KB0 + 24
i = 0
while x < W:
    w = 44 if i % 2 == 0 else 30
    A(f'<rect x="{x}" y="{G-20}" width="{min(w, W-x)}" height="16" fill="#B65F45" stroke="#6E3324" stroke-width="1.2"/>')
    x += w + 2
    i += 1
# mevcut altyapılar (kurum adı + hat tipi)
def etiket(x, y, kurum, tip):
    return (f'<text class="et-k" x="{x}" y="{y}">{kurum}</text>'
            f'<text class="et" x="{x}" y="{y+16}">{tip}</text>')
# Telekom: üç HDPE boru
for cx in (150, 174, 198):
    A(f'<circle cx="{cx}" cy="524" r="10" fill="#7A8086" class="ci"/><circle cx="{cx}" cy="524" r="5" fill="none" stroke="#C9CDD0" stroke-width="1.2"/>')
A(etiket(216, 522, "Telekom", "HDPE boru"))
# Türksat: iki kablo borusu
for cx in (318, 340):
    A(f'<circle cx="{cx}" cy="512" r="9" fill="#3D4743" class="ci"/><circle cx="{cx}" cy="512" r="4.5" fill="none" stroke="#9DB3A6" stroke-width="1.2"/>')
A(etiket(358, 510, "Türksat", "kablo borusu"))
# MEDAŞ: kum yatakta üçgen dizili enerji kabloları, üstte koruma plakası
A('<rect x="452" y="500" width="68" height="44" fill="url(#p-kum)" class="ci"/>')
A('<rect x="448" y="494" width="76" height="7" fill="var(--kir)" class="ci"/>')
for cx, cy in ((478, 530), (494, 530), (486, 516)):
    A(f'<circle cx="{cx}" cy="{cy}" r="7" fill="#1F2226"/><circle cx="{cx}" cy="{cy}" r="3" fill="#B87333"/>')
A(etiket(532, 518, "MEDAŞ", "enerji kablosu"))
# Enerya: çelik doğalgaz borusu (dış kaplamalı)
A('<circle cx="962" cy="514" r="17" fill="#E2B43A" class="ci"/><circle cx="962" cy="514" r="13" fill="#6E747A"/><circle cx="962" cy="514" r="9" fill="#2A2D30"/>')
A(etiket(988, 512, "Enerya", "çelik doğalgaz borusu"))
# KOSKİ: beton kanalizasyon borusu
A('<circle cx="1180" cy="562" r="30" fill="#A39E93" class="ci"/><circle cx="1180" cy="562" r="22" fill="#4A4E52" stroke="none"/>')
A(etiket(1222, 558, "KOSKİ", "kanalizasyon"))
# tranşe boşluğu, iksa ve boru
A(f'<rect x="{TR0}" y="{G}" width="{TR1-TR0}" height="{TRT-G}" fill="var(--kagit)" fill-opacity=".92"/>')
A(f'<rect x="{TR0}" y="{TRT-26}" width="{TR1-TR0}" height="26" fill="url(#p-kum)"/>')
A(f'<circle cx="{(TR0+TR1)/2}" cy="{TRT-34}" r="21" fill="var(--boru)" class="c"/><circle cx="{(TR0+TR1)/2}" cy="{TRT-34}" r="14" fill="none" stroke="#9DB6C6" stroke-width="1.6"/>')
for xx in (TR0, TR1 - 8):
    A(f'<rect x="{xx}" y="{G+4}" width="8" height="{TRT-G-40}" fill="#C79A5B" class="ci"/>')
for yy in (482, 528):
    A(f'<rect x="{TR0+8}" y="{yy}" width="{TR1-TR0-16}" height="7" rx="2" fill="#8A8F94" class="ci"/>')
    A(f'<rect x="{(TR0+TR1)/2-6}" y="{yy-3}" width="12" height="13" fill="#5B6066"/>')
A(f'<path d="M{TR0} {G} V{TRT} H{TR1} V{G}" fill="none" class="c"/>')
# kesit kenarı ve kırık çizgi
A(f'<line x1="0" y1="{G}" x2="{KB0}" y2="{G}" class="c"/>')
kir = f"M0 {H-6} " + " ".join(f"L{x} {H-6 + (6 if (x//20)%2 else -6)}" for x in range(20, W+1, 20))
A(f'<path d="{kir}" fill="none" stroke="var(--m)" stroke-width="1.4"/>')
# etiketler
A(f'<text class="et" x="1594" y="{G+66}" text-anchor="end">Kilitli parke</text>')
A(f'<text class="et" x="1474" y="{G+13}" text-anchor="end" style="fill:#E7E2D6">Asfalt</text>')
A(f'<text class="et" x="1474" y="{G+37}" text-anchor="end">Temel</text>')
A(etiket(TR1 + 12, TRT - 38, "KOSKİ", "içme suyu"))
A('</g>')

# ------------------------------------------------------------------ ekskavatör (harflerin arkasında)
A('<g class="ekskavator"><g class="govde-ek">')
# palet
A('<rect x="448" y="398" width="214" height="42" rx="21" fill="#5B6066" class="c"/>')
for cx in (470, 510, 555, 600, 640):
    A(f'<circle cx="{cx}" cy="419" r="11" fill="#6B7075" class="ci"/>')
A('<rect x="520" y="382" width="70" height="16" fill="#4A4E52" class="c"/>')
# üst gövde ve karşı ağırlık
A('<path d="M455 312 H640 V382 H470 Q452 382 452 364 Z" fill="var(--sari)" class="c"/>')
A('<path d="M455 330 H520" class="ci"/><rect x="458" y="338" width="44" height="8" fill="var(--sari-k)"/>')
# kabin
A('<path d="M582 312 V246 H628 L642 272 V312 Z" fill="var(--sari)" class="c"/>')
A('<path d="M590 304 V254 H624 L634 274 V304 Z" fill="var(--cam)" class="ci"/>')
A('<rect x="596" y="236" width="12" height="10" rx="3" fill="var(--kir)" class="tepe"/>')
A('</g>')
# bom - kol - kova zinciri
A('<g class="bom">')
A('<path d="M628 336 Q646 262 704 236 L712 254 Q664 276 652 340 Z" fill="var(--sari)" class="c"/>')
A('<path d="M612 352 L668 290" stroke="#8A8F94" stroke-width="7" stroke-linecap="round"/><path d="M612 352 L646 314" stroke="var(--m)" stroke-width="4" stroke-linecap="round"/>')
A('<circle cx="640" cy="330" r="6" fill="var(--m)"/>')
A('<g class="kol">')
A('<path d="M698 238 L716 250 L780 348 L766 358 Z" fill="var(--sari-k)" class="c"/>')
A('<circle cx="706" cy="244" r="6" fill="var(--m)"/>')
A('<g class="kova">')
# kova arka yüzü, harf l, kova ön kenarı
A('<path d="M776 346 L782 398 Q776 424 742 426 Q716 426 702 410 L694 392" fill="#8C744F" class="c"/>')
for h in sl:
    A(f'<path class="hh" d="{h["d"]}"/>')
A('<path d="M782 398 Q776 424 742 426 Q716 426 702 410 L694 392" fill="none" stroke="var(--sari-k)" stroke-width="9" stroke-linecap="round"/>')
A('<path d="M694 392 l-8 -4 M700 404 l-9 -2" stroke="var(--m)" stroke-width="3" stroke-linecap="round"/>')
A('<circle cx="772" cy="352" r="5" fill="var(--m)"/>')
A('</g></g></g>')
A('<g class="toprak">' + "".join(
    f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="#8C744F"/>' for cx, cy, r in ((730, 430, 3), (748, 432, 2.4), (718, 428, 2.2), (760, 431, 2.8))) + '</g>')
A('</g>')

# ------------------------------------------------------------------ isim (ön plan)
A('<g class="isim">')
for h in s1:
    A(f'<path class="h" d="{h["d"]}"/>')
for h in s2:
    A(f'<path class="hh" d="{h["d"]}"/>')
A('</g>')

# ------------------------------------------------------------------ kamyon (0,84 ölçekli; u ölçeksiz)
KT = 'transform="translate(806 440) scale(.84) translate(-806 -440)"'
A(f'<g class="kamyon"><g class="govde-kam" {KT}>')
A('<rect x="806" y="384" width="292" height="12" fill="#4A4E52" class="c"/>')
A('<path d="M812 366 L826 330 Q900 314 1000 328 L1004 384 H812 Z" fill="#8C744F" class="ci"/>')
A('</g>')
for hh in su:
    A(f'<path class="hh" d="{hh["d"]}"/>')
A(f'<g class="govde-kam" {KT}>')
A('<path d="M806 358 H1006 V390 H814 Z" fill="var(--sari)" class="c"/>')
for xx in (850, 895, 940, 985):
    A(f'<line x1="{xx}" y1="362" x2="{xx}" y2="386" class="ci"/>')
A('<path d="M1010 396 V320 Q1010 312 1018 312 H1062 L1094 352 V396 Z" fill="var(--sari)" class="c"/>')
A('<path d="M1022 324 H1058 L1080 352 H1022 Z" fill="var(--cam)" class="ci"/>')
A('<rect x="1090" y="372" width="12" height="20" fill="#4A4E52" class="ci"/>')
A('<rect x="1000" y="282" width="8" height="58" fill="#4A4E52" class="ci"/>')
A('<g class="duman">' + "".join(f'<circle cx="1004" cy="278" r="{r}" fill="#9AA0A6"/>' for r in (6, 7, 6)) + '</g>')
A('</g>')
A(f'<g {KT}>')
for cx in (858, 922, 1052):
    A(f'<circle cx="{cx}" cy="411" r="29" fill="#2A2D30" class="c"/><circle cx="{cx}" cy="411" r="12" fill="#8A8F94" class="ci"/>')
A('</g></g>')


# ------------------------------------------------------------------ bariyerler, şerit, dubalar
def bariyer(x0):
    p = [f'<g class="bariyer">']
    p.append(f'<path d="M{x0+8} {G} L{x0+22} 300 M{x0+70} {G} L{x0+56} 300" class="c" fill="none"/>')
    p.append(f'<path d="M{x0+16} {G} L{x0+22} 300 M{x0+62} {G} L{x0+56} 300" stroke="var(--m)" stroke-width="2.2" fill="none"/>')
    for yy in (306, 352):
        p.append(f'<rect x="{x0-6}" y="{yy}" width="90" height="24" fill="url(#p-serit)" class="c"/>')
    p.append(f'<rect x="{x0+36}" y="244" width="6" height="62" fill="var(--m)"/>')
    p.append('</g>')
    return "".join(p)


A(bariyer(28))
A(bariyer(1300))
A(f'<circle cx="67" cy="238" r="9" fill="#F2C14E" class="c yanip"/>')
A(f'<circle cx="1339" cy="238" r="9" fill="#F2C14E" class="c yanip2"/>')

# şerit: iki bariyer arasında sarkan, üzerinde unvan
def serit_d(sark):
    x0, y0, x1, y1 = 67, 252, 1339, 252
    mx = (x0 + x1) / 2
    return f"M{x0} {y0} Q{mx} {y0 + sark} {x1} {y1}"


d1, d2 = serit_d(18), serit_d(30)
A(f'<path id="serit-yol" d="{d1}" fill="none"><animate attributeName="d" dur="5s" repeatCount="indefinite" '
  f'values="{d1};{d2};{d1}" calcMode="spline" keySplines=".45 0 .55 1;.45 0 .55 1"/></path>')
A(f'<use href="#serit-yol" stroke="var(--m)" stroke-width="22" stroke-linecap="butt"/>')
A(f'<use href="#serit-yol" stroke="var(--bey)" stroke-width="19"/>')
A(f'<use href="#serit-yol" stroke="var(--kir)" stroke-width="19" stroke-dasharray="16 16"/>')
yazi = "FEN İŞLERİ"
for bas in (96, 392, 688, 984):
    A(f'<use href="#serit-yol" stroke="var(--bey)" stroke-width="19" stroke-dasharray="0 {bas-14} 142 4000"/>')
    A(f'<text class="serit-yazi" dy="5.5"><textPath href="#serit-yol" startOffset="{bas}">{yazi}</textPath></text>')


def duba(cx, olcek=1.0):
    k = olcek
    p = [f'<g class="duba">']
    p.append(f'<rect x="{cx-24*k}" y="{G-7*k}" width="{48*k}" height="{7*k}" rx="2" fill="#2A2D30" class="c"/>')
    p.append(f'<path d="M{cx-18*k} {G-7*k} L{cx-5*k} {G-70*k} H{cx+5*k} L{cx+18*k} {G-7*k} Z" fill="var(--duba)" class="c"/>')
    for a, b in ((0.30, 0.42), (0.58, 0.68)):
        y1, y2 = G - 7 * k - 63 * k * b, G - 7 * k - 63 * k * a
        w1, w2 = 5 * k + 13 * k * (1 - b), 5 * k + 13 * k * (1 - a)
        p.append(f'<path d="M{cx-w2} {y2} L{cx-w1} {y1} H{cx+w1} L{cx+w2} {y2} Z" fill="var(--bey)"/>')
    p.append('</g>')
    return "".join(p)


A(duba(64, .82))
A(duba(1150))
A(duba(1226, .9))
A(duba(1418, .82))

# ------------------------------------------------------------------ mühendis bareti
A('<g class="baret">')
A(f'<path d="M1436 {G-2} Q1436 {G-46} 1470 {G-48} Q1506 {G-46} 1506 {G-2} Z" fill="var(--bey)" class="c"/>')
A(f'<path d="M1424 {G-2} H1518" stroke="var(--m)" stroke-width="5" stroke-linecap="round"/>')
A(f'<path d="M1470 {G-48} V{G-6}" stroke="#D9D5CB" stroke-width="5"/><path d="M1470 {G-48} V{G-6}" class="ci"/>')
A('</g>')

A('</svg>')
open(OUT, "w", encoding="utf-8").write("\n".join(out) + "\n")
print("yazıldı", OUT, "tutum sonu", round(X_TUTUM_SON), "l", round(L_X), "satır1 son", round(130 + gen1))
