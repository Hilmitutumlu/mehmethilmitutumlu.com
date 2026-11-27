/*
 * Basit 3B yüzey çizici (canvas 2D, ressam algoritması).
 * Model: { yuzeyler: [{ p: [[x,y,z],...], renk: "#rrggbb", saydam: 0..1, cizgi: bool, ust: [nx,ny,nz] }], zemin: { r, z } }
 * ust: dışa dönük normali verilen kaplama yüzeyi (kapı vb.); yalnız izleyiciye dönükken en üstte çizilir.
 * z yukarı, birimler metre. window.Cizim3B
 */
(function () {
  "use strict";

  function hex(h) {
    var n = parseInt(h.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  var ISIK = (function () { var l = [-0.4, 0.75, -0.55], m = Math.hypot(l[0], l[1], l[2]); return [l[0] / m, l[1] / m, l[2] / m]; })();

  function hazirla(canvas, oran) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = canvas.clientWidth || canvas.width;
    var h = Math.round(w * oran);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    var ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: w, h: h };
  }

  function ciz(c, model, az, el) {
    var ctx = c.ctx, w = c.w, h = c.h;
    ctx.clearRect(0, 0, w, h);
    if (!model || !model.yuzeyler.length) return;

    // Dönüşten bağımsız ölçek: sınır küresi
    var mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    model.yuzeyler.forEach(function (f) {
      f.p.forEach(function (p) { for (var k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p[k]); mx[k] = Math.max(mx[k], p[k]); } });
    });
    var cen = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2];
    var rad = 0;
    model.yuzeyler.forEach(function (f) {
      f.p.forEach(function (p) { rad = Math.max(rad, Math.hypot(p[0] - cen[0], p[1] - cen[1], p[2] - cen[2])); });
    });
    var olcek = Math.min(w, h) * 0.46 / (rad || 1);
    var ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el);
    function P(p) {
      var x = p[0] - cen[0], y = p[1] - cen[1], z = p[2] - cen[2];
      var X = x * ca - y * sa, Y = x * sa + y * ca;
      return [X, z * ce + Y * se, Y * ce - z * se]; // sağ, yukarı, derinlik
    }
    function ekran(q) { return [w / 2 + q[0] * olcek, h / 2 - q[1] * olcek]; }

    // Zemin
    if (model.zemin) {
      var n = 48, zr = model.zemin.r, zz = model.zemin.z;
      ctx.beginPath();
      for (var i = 0; i <= n; i++) {
        var t = i / n * Math.PI * 2;
        var s = ekran(P([cen[0] + zr * Math.cos(t), cen[1] + zr * Math.sin(t), zz]));
        if (i === 0) ctx.moveTo(s[0], s[1]); else ctx.lineTo(s[0], s[1]);
      }
      ctx.fillStyle = "rgba(201,191,166,.35)";
      ctx.fill();
    }

    var ogeler = model.yuzeyler.map(function (f) {
      var q = f.p.map(P), d = 0;
      q.forEach(function (v) { d += v[2]; });
      d /= q.length;
      var e1 = [q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]];
      var e2 = [q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2]];
      var nn = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      var m = Math.hypot(nn[0], nn[1], nn[2]) || 1;
      var k = Math.abs((nn[0] * ISIK[0] + nn[1] * ISIK[1] + nn[2] * ISIK[2]) / m);
      return { f: f, q: q, d: d, k: k };
    });
    ogeler.sort(function (a, b) { return b.d - a.d; });
    // Üst kaplamalar (kapı vb.): yalnız izleyiciye dönükken, en sonda çizilir
    ogeler = ogeler.filter(function (o) { return !o.f.ust; }).concat(ogeler.filter(function (o) {
      if (!o.f.ust) return false;
      var n = o.f.ust, x = n[0] * ca - n[1] * sa, Y = n[0] * sa + n[1] * ca;
      return Y * ce - n[2] * se < 0;
    }));

    ogeler.forEach(function (o) {
      var rgb = hex(o.f.renk || "#C9C2B3");
      var g = 0.58 + 0.42 * o.k;
      var a = o.f.saydam == null ? 1 : o.f.saydam;
      ctx.beginPath();
      o.q.forEach(function (v, i) { var s = ekran(v); if (i === 0) ctx.moveTo(s[0], s[1]); else ctx.lineTo(s[0], s[1]); });
      ctx.closePath();
      ctx.fillStyle = "rgba(" + Math.round(rgb[0] * g) + "," + Math.round(rgb[1] * g) + "," + Math.round(rgb[2] * g) + "," + a + ")";
      ctx.fill();
      if (o.f.cizgi !== false) {
        ctx.strokeStyle = "rgba(31,36,40," + (0.22 * Math.max(a, 0.5)) + ")";
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }
    });
  }

  // Sürükleyerek / ok tuşlarıyla döndürme
  function dondur(canvas, durum, yeniden) {
    var s = null;
    canvas.addEventListener("pointerdown", function (e) { s = { x: e.clientX, y: e.clientY, az: durum.az, el: durum.el }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener("pointermove", function (e) {
      if (!s) return;
      durum.az = s.az + (e.clientX - s.x) * 0.01;
      durum.el = Math.max(0.05, Math.min(1.35, s.el + (e.clientY - s.y) * 0.006));
      yeniden();
    });
    ["pointerup", "pointercancel"].forEach(function (t) { canvas.addEventListener(t, function () { s = null; }); });
    canvas.tabIndex = 0;
    canvas.addEventListener("keydown", function (e) {
      var k = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, -0.08], ArrowDown: [0, 0.08] }[e.key];
      if (!k) return;
      e.preventDefault();
      durum.az += k[0];
      durum.el = Math.max(0.05, Math.min(1.35, durum.el + k[1]));
      yeniden();
    });
  }

  window.Cizim3B = { hazirla: hazirla, ciz: ciz, dondur: dondur };
})();
