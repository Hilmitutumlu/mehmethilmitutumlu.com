/* Ferrocement hesaplayıcı */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var form = $("fc-form");
  var GW = 9.81; // kN/m³ su

  function sayi(x, d) {
    if (!isFinite(x)) return "–";
    return new Intl.NumberFormat("tr-TR", { minimumFractionDigits: d, maximumFractionDigits: d }).format(x);
  }
  function oku(id) {
    var v = parseFloat(String($(id).value).replace(",", "."));
    return isFinite(v) ? v : 0;
  }
  function durum(ok, metinOk, metinHayir) {
    return ok ? '<span class="durum ok">' + (metinOk || "Uygun") + "</span>"
      : '<span class="durum hayir">' + (metinHayir || "Kontrol et") + "</span>";
  }

  // Eleman tipine göre kesit varsayılanları; kullanıcı değişiklikleri tip başına saklanır
  var KESIT = ["t", "N", "db", "s", "dr", "sr"];
  var DEGER = {
    kubbe: { t: 25, N: 4, db: 0.8, s: 10, dr: 6, sr: 150 },
    depo:  { t: 35, N: 8, db: 1.0, s: 9,  dr: 6, sr: 150 },
    panel: { t: 25, N: 4, db: 0.8, s: 10, dr: 0, sr: 150 }
  };
  var tur = "kubbe";
  function kesitYukle(t) { KESIT.forEach(function (k) { $(k).value = DEGER[t][k]; }); }
  function kesitSakla(t) { KESIT.forEach(function (k) { DEGER[t][k] = $(k).value; }); }

  function turGoster() {
    document.querySelectorAll("[data-tur]").forEach(function (el) { el.hidden = el.getAttribute("data-tur") !== tur; });
    $("d-kf-kap").hidden = $("d-kapak").value !== "kubbe";
  }

  // Küresel başlık: taban yarıçapı a, yükseklik f
  function baslik(a, f) {
    var R = (a * a + f * f) / (2 * f);
    var phi0 = Math.acos(Math.max(-1, Math.min(1, (R - f) / R)));
    return { R: R, phi0: phi0, alan: 2 * Math.PI * R * f };
  }

  // ---------- 3B model ----------
  var HARC = "#C9C2B3", HALKA = "#857D70", TABAN = "#B3AC9D", SU = "#4F86B5";
  function dortgen(a, b, c, d, renk, saydam) { return { p: [a, b, c, d], renk: renk, saydam: saydam }; }

  // Küresel başlık yüzeyi: taban yarıçapı a, yükseklik f, taban kotu z0
  function baslikYuzey(a, f, z0, renk, saydam, nTh, nPhi) {
    var R = (a * a + f * f) / (2 * f), phi0 = Math.acos(Math.max(-1, Math.min(1, (R - f) / R)));
    var zc = z0 + f - R, out = [];
    function nk(ph, th) { return [R * Math.sin(ph) * Math.cos(th), R * Math.sin(ph) * Math.sin(th), zc + R * Math.cos(ph)]; }
    for (var i = 0; i < nPhi; i++) {
      var p1 = phi0 * i / nPhi, p2 = phi0 * (i + 1) / nPhi;
      for (var j = 0; j < nTh; j++) {
        var t1 = 2 * Math.PI * j / nTh, t2 = 2 * Math.PI * (j + 1) / nTh;
        if (i === 0) out.push({ p: [nk(0, 0), nk(p2, t1), nk(p2, t2)], renk: renk, saydam: saydam });
        else out.push(dortgen(nk(p1, t1), nk(p2, t1), nk(p2, t2), nk(p1, t2), renk, saydam));
      }
    }
    return out;
  }
  function silindir(r, z1, z2, n, nz, renk, saydam) {
    var out = [];
    for (var k = 0; k < nz; k++) {
      var za = z1 + (z2 - z1) * k / nz, zb = z1 + (z2 - z1) * (k + 1) / nz;
      for (var j = 0; j < n; j++) {
        var a1 = 2 * Math.PI * j / n, a2 = 2 * Math.PI * (j + 1) / n;
        out.push(dortgen([r * Math.cos(a1), r * Math.sin(a1), za], [r * Math.cos(a2), r * Math.sin(a2), za],
          [r * Math.cos(a2), r * Math.sin(a2), zb], [r * Math.cos(a1), r * Math.sin(a1), zb], renk, saydam));
      }
    }
    return out;
  }
  function disk(r, z, n, renk, saydam) {
    var out = [];
    for (var j = 0; j < n; j++) {
      var a1 = 2 * Math.PI * j / n, a2 = 2 * Math.PI * (j + 1) / n;
      out.push({ p: [[0, 0, z], [r * Math.cos(a1), r * Math.sin(a1), z], [r * Math.cos(a2), r * Math.sin(a2), z]], renk: renk, saydam: saydam, cizgi: false });
    }
    return out;
  }
  // Izgaraya bölünmüş düz dikdörtgen (x-z düzleminde, y sabit)
  function izgaraYuz(x1, x2, z1, z2, y, adim, renk) {
    var nx = Math.max(1, Math.min(30, Math.round((x2 - x1) / adim))), nz = Math.max(1, Math.min(30, Math.round((z2 - z1) / adim)));
    var out = [];
    for (var i = 0; i < nx; i++) for (var k = 0; k < nz; k++) {
      var xa = x1 + (x2 - x1) * i / nx, xb = x1 + (x2 - x1) * (i + 1) / nx, za = z1 + (z2 - z1) * k / nz, zb = z1 + (z2 - z1) * (k + 1) / nz;
      out.push(dortgen([xa, y, za], [xb, y, za], [xb, y, zb], [xa, y, zb], renk));
    }
    return out;
  }

  function modelKur() {
    var m = { yuzeyler: [], zemin: null }, f = m.yuzeyler, not = "";
    var t = Math.max(1, oku("t")) / 1000;
    if (tur === "kubbe") {
      var a = Math.max(0.1, oku("k-D") / 2), h = Math.max(0.05, oku("k-f"));
      var hb = Math.min(0.2, Math.max(0.08, a * 0.05)); // mesnet halkası yüksekliği (görsel)
      [].push.apply(f, baslikYuzey(a, h, 0, HARC, 1, 32, 10));
      [].push.apply(f, silindir(a, -hb, 0, 32, 1, HALKA, 1));
      m.zemin = { r: a * 1.35, z: -hb };
      not = "Taban çapı " + sayi(2 * a, 2) + " m, yükseklik " + sayi(h, 2) + " m, kalınlık " + sayi(t * 1000, 0) + " mm. Koyu bant mesnet halkasıdır.";
    } else if (tur === "depo") {
      var r = Math.max(0.1, oku("d-D") / 2), H = Math.max(0.1, oku("d-H")), tf = Math.max(0.02, oku("d-tt") / 1000);
      [].push.apply(f, silindir(r, 0, H, 36, 4, HARC, 0.42));
      [].push.apply(f, silindir(r, -tf, 0, 36, 1, TABAN, 1));
      [].push.apply(f, disk(r, 0, 36, TABAN, 1));
      [].push.apply(f, silindir(r * 0.97, 0.005, H * 0.9, 36, 1, SU, 0.28).map(function (y) { y.cizgi = false; return y; }));
      [].push.apply(f, disk(r * 0.97, H * 0.9, 36, SU, 0.5));
      var kapak = $("d-kapak").value;
      if (kapak === "duz") [].push.apply(f, disk(r, H, 36, HARC, 0.55));
      if (kapak === "kubbe") [].push.apply(f, baslikYuzey(r, Math.max(0.02, oku("d-kf")), H, HARC, 0.55, 36, 5));
      m.zemin = { r: r * 1.45, z: -tf };
      not = "İç çap " + sayi(2 * r, 2) + " m, duvar yüksekliği " + sayi(H, 2) + " m, kapak: " + { kubbe: "kubbe", duz: "düz plak", yok: "yok" }[kapak] + ". Duvar, içindeki su görünsün diye yarı saydam çizildi.";
    } else {
      var L = Math.max(0.05, oku("p-L")), B = Math.max(0.05, oku("p-B")), n = Math.max(1, Math.round(oku("p-n")));
      var y1 = -t / 2, y2 = t / 2, x1 = -L / 2, x2 = L / 2;
      var adim = oku("dr") > 0 && oku("sr") > 0 ? oku("sr") / 1000 : 0.25;
      [].push.apply(f, izgaraYuz(x1, x2, 0, B, y1, adim, HARC));
      [].push.apply(f, izgaraYuz(x1, x2, 0, B, y2, adim, HARC));
      f.push(dortgen([x1, y1, B], [x2, y1, B], [x2, y2, B], [x1, y2, B], HARC));
      f.push(dortgen([x1, y1, 0], [x2, y1, 0], [x2, y2, 0], [x1, y2, 0], HARC));
      f.push(dortgen([x1, y1, 0], [x1, y2, 0], [x1, y2, B], [x1, y1, B], HARC));
      f.push(dortgen([x2, y1, 0], [x2, y2, 0], [x2, y2, B], [x2, y1, B], HARC));
      m.zemin = { r: Math.max(L, B) * 0.75, z: 0 };
      not = sayi(L, 2) + " × " + sayi(B, 2) + " m, kalınlık " + sayi(t * 1000, 0) + " mm, " + n + " adet." + (oku("dr") > 0 ? " Çizgiler iskelet donatısı aralığını gösterir." : "");
    }
    m.not = not;
    return m;
  }

  var gorunum = { az: -0.6, el: 0.42 }, model = null, cv = $("fc-3b"), cc = null;
  function ciz3b() {
    if (!cv) return;
    if (!cc) cc = Cizim3B.hazirla(cv, 0.58);
    Cizim3B.ciz(cc, model, gorunum.az, gorunum.el);
  }
  if (cv && window.Cizim3B) {
    Cizim3B.dondur(cv, gorunum, ciz3b);
    window.addEventListener("resize", function () { cc = Cizim3B.hazirla(cv, 0.58); ciz3b(); });
  }

  function hesapla() {
    var t = oku("t"), N = Math.max(0, Math.round(oku("N"))), db = oku("db"), s = oku("s");
    var dr = oku("dr"), sr = oku("sr"), cov = oku("c");
    var lap = oku("bindirme") / 100, fire = oku("fire") / 100;
    var kum = oku("kum"), wc = oku("wc"), fc = oku("fc"), fy = oku("fy"), fyr = oku("fyr"), gamma = oku("gamma");
    var aBas = oku("a-bas"), aCek = oku("a-cek"), aSu = oku("a-su"), aBurk = oku("a-burk");
    var suTutan = tur === "depo";

    // ---- Parçalar (alan m², kalınlık mm)
    var parcalar = [], ek = {};
    if (tur === "kubbe") {
      var D = oku("k-D"), f = oku("k-f");
      var b = baslik(D / 2, f);
      var A = Math.max(0, b.alan - oku("k-bosluk"));
      parcalar.push({ ad: "Kubbe kabuk", alan: A, t: t });
      ek.kubbe = { a: D / 2, f: f, R: b.R, phi0: b.phi0, alanBrut: b.alan };
    } else if (tur === "depo") {
      var Dd = oku("d-D"), H = oku("d-H"), r = Dd / 2;
      parcalar.push({ ad: "Duvar", alan: 2 * Math.PI * r * H, t: t });
      parcalar.push({ ad: "Taban", alan: Math.PI * r * r, t: oku("d-tt") });
      var kapak = $("d-kapak").value;
      if (kapak === "duz") parcalar.push({ ad: "Kapak (düz)", alan: Math.PI * r * r, t: t });
      if (kapak === "kubbe") parcalar.push({ ad: "Kapak (kubbe)", alan: baslik(r, Math.max(0.01, oku("d-kf"))).alan, t: t });
      ek.depo = { r: r, H: H, hacim: Math.PI * r * r * H };
    } else {
      parcalar.push({ ad: "Panel", alan: oku("p-L") * oku("p-B") * Math.max(1, Math.round(oku("p-n"))), t: t });
    }

    // ---- Metraj
    var harcNet = 0, alanTop = 0, agirlik = 0;
    parcalar.forEach(function (p) {
      p.harc = p.alan * p.t / 1000;
      harcNet += p.harc; alanTop += p.alan; agirlik += p.harc * gamma;
    });
    var harc = harcNet * (1 + fire);
    var cimentoM3 = 1000 * 0.98 / (1 / 3.15 + kum / 2.65 + wc); // kg / m³ harç
    var cimento = cimentoM3 * harc, kumKg = cimento * kum, su = cimento * wc;
    var hasirM2 = alanTop * N * (1 + lap);
    var hasirKgM2 = N > 0 ? 2 * (1000 / s) * (Math.PI / 4 * db * db * 1e-6) * 7850 : 0; // tek kat
    var iskeletM = dr > 0 ? alanTop * 2 * (1000 / sr) * (1 + lap) : 0;
    var iskeletKg = iskeletM * 0.0061654 * dr * dr;

    var m = [
      ["Yüzey alanı", sayi(alanTop, 1), "m²"],
      ["Harç (fireli)", sayi(harc, 2), "m³"],
      ["Çimento", sayi(cimento, 0), "kg (" + sayi(Math.ceil(cimento / 50), 0) + " torba)"],
      ["Kum", sayi(kumKg, 0), "kg (≈" + sayi(kumKg / 1600, 2) + " m³)"],
      ["Su", sayi(su, 0), "L"],
      ["Hasır", sayi(hasirM2, 0), "m² (" + sayi(hasirM2 * hasirKgM2, 0) + " kg)"]
    ];
    if (dr > 0) m.push(["İskelet donatı Ø" + sayi(dr, 0), sayi(iskeletM, 0), "m (" + sayi(iskeletKg, 0) + " kg)"]);
    m.push(["Eleman ağırlığı", sayi(agirlik, 1), "kN"]);
    if (ek.depo) m.push(["Depo hacmi", sayi(ek.depo.hacim, 2), "m³ (" + sayi(ek.depo.hacim * 1000, 0) + " L)"]);
    $("metraj").innerHTML = m.map(function (o) { return "<div><dt>" + o[0] + "</dt><dd>" + o[1] + " <small>" + o[2] + "</small></dd></div>"; }).join("");
    $("parca-tablo").innerHTML = "<thead><tr><th>Parça</th><th>Alan (m²)</th><th>Kalınlık (mm)</th><th>Harç, firesiz (m³)</th></tr></thead><tbody>" +
      parcalar.map(function (p) { return "<tr><td>" + p.ad + "</td><td>" + sayi(p.alan, 2) + "</td><td>" + sayi(p.t, 0) + "</td><td>" + sayi(p.harc, 3) + "</td></tr>"; }).join("") +
      "</tbody><tfoot><tr><td>Toplam</td><td>" + sayi(alanTop, 2) + "</td><td></td><td>" + sayi(harcNet, 3) + "</td></tr></tfoot>";

    // ---- Donatı parametreleri (duvar/kabuk kesiti için)
    var VfH = N > 0 && s > 0 && t > 0 ? N * Math.PI * db * db / (2 * s * t) : 0;
    var VfI = dr > 0 && sr > 0 && t > 0 ? Math.PI * dr * dr / (2 * sr * t) : 0;
    var Vf = VfH + VfI;
    var SrH = db > 0 ? 4 * VfH / db : 0, SrI = dr > 0 ? 4 * VfI / dr : 0, Sr = SrH + SrI;
    var SrMin = suTutan ? 0.16 : 0.08;
    var tGerek = 2 * cov + 2 * N * db + (dr > 0 ? 2 * dr : 0);
    var satirlar = [
      ["Hacim oranı, hasır (iki yön)", sayi(VfH * 100, 2) + " %", ""],
      ["Hacim oranı, iskelet (iki yön)", sayi(VfI * 100, 2) + " %", ""],
      ["Hacim oranı, toplam V<sub>f</sub>", sayi(Vf * 100, 2) + " % <small>(her yön " + sayi(Vf * 50, 2) + " %)</small>",
        suTutan ? durum(Vf >= 0.035, "≥ %3,5 uygun", "Su tutan yapıda ≥ %3,5 olmalı") : '<span class="durum bilgi">Bilgi</span>'],
      ["Özgül yüzey S<sub>r</sub>", sayi(Sr, 3) + " mm⁻¹",
        durum(Sr >= SrMin, "≥ " + sayi(SrMin, 2) + " uygun", (suTutan ? "Su tutan yapıda" : "En az") + " " + sayi(SrMin, 2) + " olmalı")],
      ["Göz aralığı ≤ kalınlık", sayi(s, 1) + " ≤ " + sayi(t, 0) + " mm", durum(s <= t)],
      ["Kesite sığma", "gereken ≈ " + sayi(tGerek, 1) + " mm", durum(tGerek <= t, "Sığıyor", "Kalınlık yetersiz")]
    ];
    $("donati-tablo").innerHTML = "<thead><tr><th>Parametre</th><th>Değer</th><th>Durum</th></tr></thead><tbody>" +
      satirlar.map(function (x) { return "<tr><td class=\"sol\">" + x[0] + "</td><td>" + x[1] + "</td><td>" + x[2] + "</td></tr>"; }).join("") + "</tbody>";

    // Birim genişlikte çember (bir yön) donatı alanı, mm²/m
    var AsHasir = N * (Math.PI / 4 * db * db) * (1000 / s);
    var AsIsk = dr > 0 ? (Math.PI / 4 * dr * dr) * (1000 / sr) : 0;
    var As = AsHasir + AsIsk;
    var fyEtkin = AsIsk > 0 ? (AsHasir * fy + AsIsk * fyr) / As : fy; // ağırlıklı
    var sigmaBasSinir = aBas * fc;

    // ---- Yapısal kontrol
    var html = "";
    if (tur === "kubbe") {
      var k = ek.kubbe, R = k.R, phi0 = k.phi0;
      var g = gamma * t / 1000 + oku("g-ek"); // kN/m² yüzey
      var p = oku("q-kar");                    // kN/m² yatay izdüşüm
      var c0 = Math.cos(phi0);
      var Nphi0 = -g * R / (1 + c0) - p * R / 2;
      var Nth0 = g * R * (1 / (1 + c0) - c0) - p * R / 2 * Math.cos(2 * phi0);
      var Ntep = -g * R / 2 - p * R / 2;
      var sigmaMax = Math.max(Math.abs(Nphi0), Math.abs(Ntep)) / t; // MPa
      var cekme = Nth0 > 0;
      var fsHalka = cekme && As > 0 ? Nth0 * 1000 / As : 0;
      var fsSinir = aCek * fyEtkin;
      var H = Math.abs(Nphi0) * c0;            // kN/m, + dışa
      var V = Math.abs(Nphi0) * Math.sin(phi0);
      var Thalka = H * k.a;                    // kN
      var AsHalka = Thalka > 0 ? Thalka * 1000 / (aCek * fyr) : 0;
      var E = 4700 * Math.sqrt(fc) * 1000;     // kN/m²
      var nu = 0.2;
      var qkl = 2 * E * Math.pow(t / 1000 / R, 2) / Math.sqrt(3 * (1 - nu * nu));
      var qcr = oku("kb") * qkl;
      var q = g + p;
      var gk = qcr / q;
      var acDer = phi0 * 180 / Math.PI;

      html += '<dl class="ozet-izgara">' +
        "<div><dt>Küre yarıçapı R</dt><dd>" + sayi(R, 2) + " <small>m</small></dd></div>" +
        "<div><dt>Kenar açısı φ₀</dt><dd>" + sayi(acDer, 1) + "°</dd></div>" +
        "<div><dt>Yayılı yük g + p</dt><dd>" + sayi(g, 2) + " + " + sayi(p, 2) + " <small>kN/m²</small></dd></div>" +
        "<div><dt>Toplam düşey yük</dt><dd>" + sayi(g * k.alanBrut + p * Math.PI * k.a * k.a, 1) + " <small>kN</small></dd></div>" +
        "</dl>";
      html += '<div class="tablo-kap"><table class="cizelge"><thead><tr><th>Kontrol</th><th>Değer</th><th>Sınır</th><th>Durum</th></tr></thead><tbody>' +
        "<tr><td class=\"sol\">Tepede membran kuvveti N<sub>φ</sub> = N<sub>θ</sub></td><td>" + sayi(Ntep, 2) + " kN/m</td><td></td><td><span class=\"durum bilgi\">Basınç</span></td></tr>" +
        "<tr><td class=\"sol\">Kenarda meridyen kuvveti N<sub>φ</sub></td><td>" + sayi(Nphi0, 2) + " kN/m</td><td></td><td><span class=\"durum bilgi\">Basınç</span></td></tr>" +
        "<tr><td class=\"sol\">Kenarda çember kuvveti N<sub>θ</sub></td><td>" + sayi(Nth0, 2) + " kN/m</td><td></td><td><span class=\"durum bilgi\">" + (cekme ? "Çekme" : "Basınç") + "</span></td></tr>" +
        "<tr><td class=\"sol\">En büyük basınç gerilmesi</td><td>" + sayi(sigmaMax, 2) + " MPa</td><td>" + sayi(sigmaBasSinir, 1) + " MPa</td><td>" + durum(sigmaMax <= sigmaBasSinir) + "</td></tr>" +
        (cekme ? "<tr><td class=\"sol\">Kenar bölgesinde çember donatısı gerilmesi</td><td>" + sayi(fsHalka, 1) + " MPa</td><td>" + sayi(fsSinir, 0) + " MPa</td><td>" + durum(fsHalka <= fsSinir) + "</td></tr>" : "") +
        "<tr><td class=\"sol\">Burkulma: kritik basınç q<sub>kr</sub></td><td>" + sayi(qcr, 1) + " kN/m²</td><td></td><td></td></tr>" +
        "<tr><td class=\"sol\">Burkulma güvenliği q<sub>kr</sub> / q</td><td>" + sayi(gk, 1) + "</td><td>≥ " + sayi(aBurk, 1) + "</td><td>" + durum(gk >= aBurk) + "</td></tr>" +
        "</tbody></table></div>";
      html += "<h2>Mesnet halkası</h2>";
      html += '<div class="tablo-kap"><table class="cizelge"><thead><tr><th>Büyüklük</th><th>Değer</th></tr></thead><tbody>' +
        "<tr><td class=\"sol\">Düşey mesnet kuvveti</td><td>" + sayi(V, 2) + " kN/m</td></tr>" +
        "<tr><td class=\"sol\">Yatay itki " + (c0 >= 0 ? "(dışa doğru)" : "(içe doğru)") + "</td><td>" + sayi(H, 2) + " kN/m</td></tr>" +
        "<tr><td class=\"sol\">Halka " + (c0 >= 0 ? "çekme" : "basınç") + " kuvveti</td><td>" + sayi(Math.abs(Thalka), 1) + " kN</td></tr>" +
        (c0 >= 0 ? "<tr><td class=\"sol\">Gereken halka donatısı (" + sayi(aCek, 2) + "·f<sub>y</sub>)</td><td>" + sayi(AsHalka, 0) + " mm² <small>(" + Math.max(2, Math.ceil(AsHalka / 113.1)) + " Ø12 ya da " + Math.max(2, Math.ceil(AsHalka / 78.5)) + " Ø10)</small></td></tr>" : "") +
        "</tbody></table></div>";
      var notlar = [];
      if (acDer > 51.8) notlar.push("Kenar açısı 51,8°'den büyük olduğu için kabuğun alt bölgesinde çember çekmesi oluşur. Bu bölgede hasır ve iskelet donatısı sürekli olmalı, bindirmeler iyi yapılmalıdır.");
      if (oku("k-bosluk") > 0) notlar.push("Kapı ve pencere boşluklarının çevresinde membran akışı bozulur; boşluk kenarları kalınlaştırılıp ek donatıyla çerçevelenmelidir.");
      if (notlar.length) html += '<div class="not">' + notlar.map(function (n) { return "<p>" + n + "</p>"; }).join("") + "</div>";
    } else if (tur === "depo") {
      var d = ek.depo;
      var pTaban = GW * d.H;
      var T = GW * d.H * d.r;           // kN/m
      var fs = As > 0 ? T * 1000 / As : Infinity;
      var fsSinirD = Math.min(aCek * fyEtkin, aSu);
      var sigmaHarc = T / t;           // MPa
      html += '<div class="tablo-kap"><table class="cizelge"><thead><tr><th>Kontrol</th><th>Değer</th><th>Sınır</th><th>Durum</th></tr></thead><tbody>' +
        "<tr><td class=\"sol\">Tabanda su basıncı</td><td>" + sayi(pTaban, 1) + " kN/m²</td><td></td><td></td></tr>" +
        "<tr><td class=\"sol\">En büyük çember çekmesi T = γ<sub>w</sub>·H·r</td><td>" + sayi(T, 2) + " kN/m</td><td></td><td></td></tr>" +
        "<tr><td class=\"sol\">Çember yönünde donatı alanı (hasır + iskelet)</td><td>" + sayi(As, 0) + " mm²/m</td><td></td><td></td></tr>" +
        "<tr><td class=\"sol\">Donatı gerilmesi</td><td>" + sayi(fs, 1) + " MPa</td><td>" + sayi(fsSinirD, 0) + " MPa</td><td>" + durum(fs <= fsSinirD) + "</td></tr>" +
        "<tr><td class=\"sol\">Harçta ortalama çekme gerilmesi T / t</td><td>" + sayi(sigmaHarc, 2) + " MPa</td><td></td><td><span class=\"durum bilgi\">Bilgi</span></td></tr>" +
        "</tbody></table></div>";
      html += '<div class="not"><p>Su tutan yapılarda çatlak genişliği 0,05 mm ile sınırlıdır; bunun için özgül yüzeyin yüksek, tel çapının ve göz aralığının küçük tutulması gerekir. Taban-duvar birleşiminde düşey eğilme oluşur; bu bölgede ek filiz donatısı ve pah önerilir.</p><p>Hasır metrajında taban ve kapak da duvarla aynı kat sayısıyla hesaplanır.</p></div>';
    } else {
      html = '<div class="not"><p>Panelde eğilme açıklığa ve mesnet koşullarına bağlıdır. Bu araç panel için yalnız metraj ve donatı parametrelerini verir.</p></div>';
    }
    $("yapisal").innerHTML = html;

    if (window.Cizim3B && cv) {
      model = modelKur();
      $("fc-3b-not").textContent = model.not + " Döndürmek için sürükleyin.";
      ciz3b();
    }
  }

  form.addEventListener("change", function (e) {
    if (e.target.name === "tur") {
      kesitSakla(tur);
      tur = e.target.value;
      kesitYukle(tur);
    }
    turGoster();
    hesapla();
  });
  form.addEventListener("input", hesapla);

  kesitYukle(tur);
  turGoster();
  hesapla();
})();
