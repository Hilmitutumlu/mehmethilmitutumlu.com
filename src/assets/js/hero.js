/* Ana sayfa çizimi: zemin kesiti üzerinde dönen 3V 5/8 geodezik kubbe */
(function () {
  "use strict";
  var canvas = document.getElementById("hero-kubbe");
  if (!canvas || !window.KubbeGeo || !window.KubbeCizim) return;

  var levels = KubbeGeo.cutLevels(3);
  var lv = levels[levels.length - 1]; // 5/8
  var r = KubbeGeo.compute(1, 3, lv.z, 0, true);
  var geo = r.geometry;
  var zb = 1 - r.height; // taban kotu (birim küre)

  var ORAN = 520 / 640;
  var el = 0.3, az = 0.35;
  var hareketsiz = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var c, gorunur = true;

  var KATMANLAR = [
    { ad: "Bitkisel toprak", k: 0.12, renk: "#B7AE97", desen: "nokta-ince" },
    { ad: "Siltli kil", k: 0.30, renk: "#B9A27A", desen: "cizgi" },
    { ad: "Kumlu çakıl", k: 0.26, renk: "#D3C4A0", desen: "cakil" },
    { ad: "Ayrışmış kaya", k: 0.32, renk: "#7A604B", desen: "tarama" }
  ];

  function dalga(x, i, w) {
    return Math.sin(x / w * 6.1 + i * 1.7) * 3 + Math.sin(x / w * 13.3 + i * 0.9) * 1.6;
  }

  function zemin(ctx, w, h, y0) {
    var top = y0, kalan = h - y0;
    var sinirlar = [];
    KATMANLAR.forEach(function (L, i) {
      var yUst = top, yAlt = top + L.k * kalan;
      sinirlar.push([yUst, yAlt]);
      ctx.beginPath();
      for (var x = 0; x <= w; x += 8) {
        var y = i === 0 ? yUst : yUst + dalga(x, i, w);
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      for (var x2 = w; x2 >= 0; x2 -= 8) {
        var yb = i === KATMANLAR.length - 1 ? h : yAlt + dalga(x2, i + 1, w);
        ctx.lineTo(x2, yb);
      }
      ctx.closePath();
      ctx.fillStyle = L.renk;
      ctx.fill();
      ctx.save();
      ctx.clip();
      desen(ctx, L.desen, w, yUst - 6, yAlt + 6, i);
      ctx.restore();
      top = yAlt;
    });
    // katman sınır çizgileri
    ctx.strokeStyle = "rgba(31,36,40,.45)";
    ctx.lineWidth = 1;
    for (var i = 1; i < KATMANLAR.length; i++) {
      var y = sinirlar[i][0];
      ctx.beginPath();
      for (var x = 0; x <= w; x += 8) {
        var yy = y + dalga(x, i, w);
        if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    // zemin yüzü
    ctx.strokeStyle = "#1F2428";
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, y0); ctx.lineTo(w, y0); ctx.stroke();
    // etiketler
    ctx.font = "500 12px Archivo, system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    sinirlar.forEach(function (s, i) {
      var yOrta = (s[0] + s[1]) / 2 + 2;
      var koyu = i === KATMANLAR.length - 1;
      ctx.fillStyle = koyu ? "rgba(250,251,248,.9)" : "rgba(31,36,40,.78)";
      ctx.fillText(KATMANLAR[i].ad, w - 10, yOrta);
    });
  }

  // deterministik sözde-rastgele
  function rnd(seed) { var x = Math.sin(seed * 12.9898) * 43758.5453; return x - Math.floor(x); }

  function desen(ctx, tur, w, y1, y2, i) {
    var n, k;
    if (tur === "nokta-ince") {
      ctx.fillStyle = "rgba(60,52,40,.35)";
      for (k = 0; k < w * (y2 - y1) / 90; k++) {
        ctx.fillRect(rnd(k + 1) * w, y1 + rnd(k + 7.3) * (y2 - y1), 1.2, 1.2);
      }
    } else if (tur === "cizgi") {
      ctx.strokeStyle = "rgba(60,45,25,.28)";
      ctx.lineWidth = 1;
      for (var y = y1 + 6; y < y2; y += 7) {
        for (var x = (y * 3) % 22; x < w; x += 22) {
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 11, y); ctx.stroke();
        }
      }
    } else if (tur === "cakil") {
      ctx.strokeStyle = "rgba(70,55,35,.45)";
      ctx.lineWidth = 1;
      n = Math.floor(w * (y2 - y1) / 260);
      for (k = 0; k < n; k++) {
        var cx = rnd(k + 3.1) * w, cy = y1 + rnd(k + 9.7) * (y2 - y1), rr = 1.5 + rnd(k + 2.2) * 2.6;
        ctx.beginPath(); ctx.ellipse(cx, cy, rr * 1.3, rr, rnd(k) * 3, 0, Math.PI * 2); ctx.stroke();
      }
    } else if (tur === "tarama") {
      ctx.strokeStyle = "rgba(250,245,235,.18)";
      ctx.lineWidth = 1;
      for (var s = -200; s < w + 200; s += 9) {
        ctx.beginPath(); ctx.moveTo(s, y2); ctx.lineTo(s + (y2 - y1), y1); ctx.stroke();
      }
    }
  }

  function ciz() {
    var ctx = c.ctx, w = c.w, h = c.h;
    ctx.clearRect(0, 0, w, h);
    var ce = Math.cos(el), se = Math.sin(el);
    var rb = Math.sqrt(1 - zb * zb);
    var scale = Math.min(w * 0.3, h * 0.36);
    var elips = rb * scale * se, pay = 0.08 * scale;
    var y0 = h * 0.04 + (1 - zb) * ce * scale + 4;   // kubbe taban merkezi
    var yOn = Math.round(y0 + elips + pay);            // blok ön yüzü
    var cx = w * 0.5;

    // zemin üst yüzü: arkaya doğru kaybolan düzlem
    var gr = ctx.createLinearGradient(0, y0 - elips - 3 * pay, 0, yOn);
    gr.addColorStop(0, "rgba(201,191,166,0)");
    gr.addColorStop(1, "rgba(201,191,166,.75)");
    ctx.fillStyle = gr;
    ctx.fillRect(0, y0 - elips - 3 * pay, w, yOn - (y0 - elips - 3 * pay));

    zemin(ctx, w, h, yOn);

    // temel halkası
    ctx.strokeStyle = "#1F2428";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(cx, y0, rb * scale, elips, 0, 0, Math.PI * 2);
    ctx.stroke();

    KubbeCizim.ciz(ctx, geo, {
      az: az, el: el, cx: cx, cy: y0, scale: scale, uBase: zb * ce,
      mono: true, color: "#3F5A36", lineWidth: w < 500 ? 1.4 : 1.8, hubs: w < 500 ? 1.6 : 2.2, hubColor: "#1F2428"
    });
  }

  function boyutla() { c = KubbeCizim.hazirla(canvas, ORAN); ciz(); }

  function dongu() {
    if (gorunur) { az += 0.0022; ciz(); }
    requestAnimationFrame(dongu);
  }

  boyutla();
  window.addEventListener("resize", boyutla);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(ciz);
  if (!hareketsiz) {
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (en) { gorunur = en[0].isIntersecting; }).observe(canvas);
    }
    requestAnimationFrame(dongu);
  }
})();
