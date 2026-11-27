/* Geodezik kubbe hesaplayıcı arayüzü */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var G = window.KubbeGeo, C = window.KubbeCizim;

  function sayi(x, d) {
    return new Intl.NumberFormat("tr-TR", { minimumFractionDigits: d, maximumFractionDigits: d }).format(x);
  }
  function oku(id, varsayilan) {
    var v = parseFloat(String($(id).value).replace(",", "."));
    return isFinite(v) ? v : varsayilan;
  }

  var durum = { az: 0.45, el: 0.32, sonuc: null };
  var levelCache = {};

  function kesitleriDoldur() {
    var f = +$("frekans").value;
    var lv = levelCache[f] || (levelCache[f] = G.cutLevels(f));
    var sel = $("kesit"), onceki = sel.value;
    sel.innerHTML = "";
    lv.forEach(function (l, i) {
      var o = document.createElement("option");
      o.value = String(i);
      var oran = "%" + Math.round(l.fraction * 100);
      o.textContent = (l.label ? l.label + " (" + oran + ")" : oran + " küre");
      sel.appendChild(o);
    });
    // varsayılan: 5/8 varsa o, yoksa 1/2, yoksa en yüksek
    var tercih = lv.findIndex(function (l) { return l.label === "5/8"; });
    if (tercih < 0) tercih = lv.findIndex(function (l) { return l.label === "1/2"; });
    if (tercih < 0) tercih = lv.length - 1;
    sel.value = (onceki && +onceki < lv.length && sel.dataset.f === String(f)) ? onceki : String(tercih);
    sel.dataset.f = String(f);
  }

  function hesapla() {
    var f = +$("frekans").value;
    var lv = levelCache[f][+$("kesit").value];
    var duz = lv.flat;
    $("duzle-kap").hidden = duz;
    var duzle = !duz && $("duzle").checked;

    var olcu = Math.max(0.1, oku("olcu", 6));
    var pay = Math.max(0, oku("pay", 0)) / 1000;
    var ezme = $("baglanti").value === "ezme";
    // önce birim kürede hesapla, sonra R'yi bul
    var birim = G.compute(1, f, lv.z, 0, duzle);
    var R = $("olcu-tur").value === "kure" ? olcu / 2 : (olcu / 2) / birim.baseRadius;
    var r = G.compute(R, f, lv.z, ezme ? -pay : pay, duzle);
    durum.sonuc = r;

    var bw = Math.max(0, oku("birim-agirlik", 0));
    var fire = Math.max(0, oku("fire", 0)) / 100;

    var ozet = [
      ["Küre yarıçapı", sayi(R, 2), "m"],
      ["Yükseklik", sayi(r.height, 2), "m"],
      ["Taban çapı", sayi(2 * r.baseRadius, 2), "m"],
      ["Taban alanı", sayi(r.baseArea, 1), "m²"],
      ["Kaplama alanı", sayi(r.surfaceArea, 1), "m²"],
      ["Fireli kaplama", sayi(r.surfaceArea * (1 + fire), 1), "m²"],
      ["İç hacim", sayi(r.volume, 1), "m³"],
      ["Çubuk", r.nStruts, "adet"],
      ["Düğüm", r.nHubs, "adet"],
      ["Üçgen", r.nFaces, "adet"],
      ["Toplam kesim boyu", sayi(r.totalCutLength, 1), "m"]
    ];
    if (bw > 0) ozet.push(["Çubuk ağırlığı", sayi(r.totalCutLength * bw, 0), "kg"]);
    $("ozet").innerHTML = ozet.map(function (o) {
      return "<div><dt>" + o[0] + "</dt><dd>" + o[1] + " <small>" + o[2] + "</small></dd></div>";
    }).join("");

    var notlar = [];
    if (r.flattened) notlar.push("Taban düğümleri aynı kota indirildi. Bu nedenle tabana bağlanan çubuklarda ek tipler oluştu.");
    else if (r.baseSpread > 1e-9) notlar.push("Taban düğümleri arasında " + sayi(r.baseSpread * 1000, 0) + " mm kot farkı var. Tabanı düz bir temele oturtmak için “Tabanı düzle” seçeneğini kullanın ya da farkı temel halkasında karşılayın.");
    if (r.types.some(function (t) { return t.cutLength <= 0; })) notlar.push("Uç payı çok büyük: bazı çubukların kesim boyu sıfırın altına düşüyor.");
    $("notlar").innerHTML = notlar.length ? '<div class="not">' + notlar.map(function (n) { return "<p>" + n + "</p>"; }).join("") + "</div>" : "";

    // Çubuk tablosu
    var toplamAdet = 0, toplamBoy = 0;
    var satir = r.types.map(function (t, i) {
      toplamAdet += t.count; toplamBoy += t.cutLength * t.count;
      return "<tr><td><span class=\"renk\" style=\"background:" + C.renk(i) + "\"></span>" + t.name + "</td>" +
        "<td>" + sayi(t.cf, 5) + "</td>" +
        "<td>" + sayi(t.chord * 1000, 0) + "</td>" +
        "<td>" + sayi(t.cutLength * 1000, 0) + "</td>" +
        "<td>" + t.count + "</td>" +
        "<td>" + sayi(t.cutLength * t.count, 2) + "</td>" +
        "<td>" + sayi(t.endAngle, 2) + "°</td></tr>";
    }).join("");
    $("cubuk-tablo").innerHTML =
      "<thead><tr><th>Tip</th><th>Kiriş katsayısı</th><th>Kiriş boyu (mm)</th><th>Kesim boyu (mm)</th><th>Adet</th><th>Toplam (m)</th><th>Uç açısı</th></tr></thead>" +
      "<tbody>" + satir + "</tbody>" +
      "<tfoot><tr><td>Toplam</td><td></td><td></td><td></td><td>" + toplamAdet + "</td><td>" + sayi(toplamBoy, 2) + "</td><td></td></tr></tfoot>";

    // Düğüm tablosu
    $("dugum-tablo").innerHTML =
      "<thead><tr><th>Düğüm</th><th class=\"sol\">Yeri</th><th>Adet</th></tr></thead><tbody>" +
      r.hubs.map(function (h) {
        return "<tr><td>" + h.ways + " kollu</td><td class=\"sol\">" + (h.where === "taban" ? "Taban" : "Gövde") + "</td><td>" + h.count + "</td></tr>";
      }).join("") +
      "</tbody><tfoot><tr><td>Toplam</td><td></td><td>" + r.nHubs + "</td></tr></tfoot>";

    // Üçgen tablosu
    var ut = Object.keys(r.triTypes).sort();
    $("ucgen-tablo").innerHTML =
      "<thead><tr><th>Kenar tipleri</th><th>Adet</th></tr></thead><tbody>" +
      ut.map(function (k) { return "<tr><td>" + k.split("").join("–") + "</td><td>" + r.triTypes[k] + "</td></tr>"; }).join("") +
      "</tbody>";

    // Bağlantı ipucu
    $("pay-etiket").innerHTML = ezme ? 'Delik ile uç arası <span class="birim">(mm)</span>' : 'Uçtan düşülecek pay <span class="birim">(mm)</span>';
    $("pay-ipucu").textContent = ezme
      ? "Kiriş boyu delik merkezleri arasıdır. Kesim boyu, her uçta delik ile boru ucu arasındaki mesafe kadar uzatılır."
      : "Kiriş boyu düğüm merkezleri arasıdır. Çubuk ucu düğüm merkezine kadar uzanmıyorsa, her uçtan aradaki mesafeyi girin.";

    ciz();
  }

  var cv = $("kubbe-3b"), c;
  function boyutla() { c = C.hazirla(cv, 0.6); ciz(); }
  function ciz() {
    if (!durum.sonuc || !c) return;
    var r = durum.sonuc, ctx = c.ctx;
    ctx.clearRect(0, 0, c.w, c.h);
    var zb = 1 - r.height / r.R;
    // dönüşten bağımsız sınırlar: her düğüm için en kötü azimut
    var ce = Math.cos(durum.el), se = Math.sin(durum.el);
    var ust = -Infinity, alt = Infinity, gen = 0;
    Object.keys(r.geometry.used).forEach(function (i) {
      var v = r.geometry.verts[i], rho = Math.hypot(v[0], v[1]);
      ust = Math.max(ust, v[2] * ce + rho * Math.abs(se));
      alt = Math.min(alt, v[2] * ce - rho * Math.abs(se));
      gen = Math.max(gen, rho);
    });
    var scale = Math.min(c.w * 0.86 / (2 * gen), c.h * 0.86 / (ust - alt));
    var uBase = zb * ce;
    var y0 = c.h / 2 + ((ust + alt) / 2 - uBase) * scale;
    // taban gölgesi
    ctx.fillStyle = "rgba(31,36,40,.06)";
    ctx.beginPath();
    var rb = r.baseRadius / r.R;
    ctx.ellipse(c.w / 2, y0, rb * scale, rb * scale * Math.sin(durum.el), 0, 0, Math.PI * 2);
    ctx.fill();
    C.ciz(ctx, r.geometry, {
      az: durum.az, el: durum.el, cx: c.w / 2, cy: y0, scale: scale,
      uBase: uBase, lineWidth: c.w < 500 ? 1.6 : 2.2, hubs: c.w < 500 ? 1.6 : 2.2
    });
  }

  // Sürükleyerek döndürme
  var surukle = null;
  cv.addEventListener("pointerdown", function (e) { surukle = { x: e.clientX, y: e.clientY, az: durum.az, el: durum.el }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener("pointermove", function (e) {
    if (!surukle) return;
    durum.az = surukle.az + (e.clientX - surukle.x) * 0.01;
    durum.el = Math.max(-0.1, Math.min(1.3, surukle.el + (e.clientY - surukle.y) * 0.006));
    ciz();
  });
  ["pointerup", "pointercancel"].forEach(function (t) { cv.addEventListener(t, function () { surukle = null; }); });
  cv.tabIndex = 0;
  cv.addEventListener("keydown", function (e) {
    var k = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, -0.08], ArrowDown: [0, 0.08] }[e.key];
    if (!k) return;
    e.preventDefault();
    durum.az += k[0]; durum.el = Math.max(-0.1, Math.min(1.3, durum.el + k[1])); ciz();
  });

  $("frekans").addEventListener("change", function () { kesitleriDoldur(); hesapla(); });
  $("kubbe-form").addEventListener("input", function (e) { if (e.target.id !== "frekans") hesapla(); });
  $("kubbe-form").addEventListener("change", function (e) { if (e.target.id !== "frekans") hesapla(); });
  window.addEventListener("resize", boyutla);

  kesitleriDoldur();
  hesapla();
  boyutla();
})();
