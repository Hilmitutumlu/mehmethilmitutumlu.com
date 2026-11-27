/* Kubbe tel kafes çizimi (canvas). window.KubbeCizim */
(function () {
  "use strict";

  // Okunaklı, birbirinden ayrışan çubuk tipi renkleri
  var RENKLER = ["#8C5E1A", "#3F5A36", "#2F5F8A", "#A23B2A", "#6B4E9B", "#1F7A72",
    "#B8467F", "#5E6A70", "#C27C2C", "#7C8B2E", "#3A3F8F", "#7A4A3A"];
  function renk(i) {
    if (i < RENKLER.length) return RENKLER[i];
    return "hsl(" + ((i * 47) % 360) + ",45%,38%)";
  }

  function proj(v, az, el) {
    var ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el);
    var X = v[0] * ca - v[1] * sa;
    var Y = v[0] * sa + v[1] * ca;
    var Z = v[2];
    return { x: X, u: Z * ce + Y * se, d: Y * ce - Z * se };
  }

  /*
   * geo: { verts, edges:[{a,b,type}] }
   * o: { az, el, cx, cy, scale, mono, color, lineWidth, zBase }
   */
  function ciz(ctx, geo, o) {
    var P = {};
    var edges = geo.edges.map(function (e) {
      var pa = P[e.a] || (P[e.a] = proj(geo.verts[e.a], o.az, o.el));
      var pb = P[e.b] || (P[e.b] = proj(geo.verts[e.b], o.az, o.el));
      return { e: e, pa: pa, pb: pb, d: (pa.d + pb.d) / 2 };
    });
    edges.sort(function (a, b) { return b.d - a.d; }); // arkadan öne
    var dmin = Infinity, dmax = -Infinity;
    edges.forEach(function (x) { dmin = Math.min(dmin, x.d); dmax = Math.max(dmax, x.d); });
    ctx.lineCap = "round";
    edges.forEach(function (x) {
      var t = dmax > dmin ? (x.d - dmin) / (dmax - dmin) : 0; // 0 ön, 1 arka
      var arka = x.d > 0.05;
      ctx.globalAlpha = arka ? 0.22 + 0.25 * (1 - t) : 1;
      ctx.strokeStyle = o.mono ? o.color : renk(x.e.type);
      ctx.lineWidth = (o.lineWidth || 2) * (arka ? 0.75 : 1);
      ctx.beginPath();
      ctx.moveTo(o.cx + x.pa.x * o.scale, o.cy - (x.pa.u - o.uBase) * o.scale);
      ctx.lineTo(o.cx + x.pb.x * o.scale, o.cy - (x.pb.u - o.uBase) * o.scale);
      ctx.stroke();
    });
    ctx.globalAlpha = 1;
    if (o.hubs) {
      Object.keys(P).forEach(function (i) {
        var p = P[i];
        if (p.d > 0.05) return;
        ctx.fillStyle = o.hubColor || "#1F2428";
        ctx.beginPath();
        ctx.arc(o.cx + p.x * o.scale, o.cy - (p.u - o.uBase) * o.scale, o.hubs, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }

  // Canvas'ı ekran yoğunluğuna göre boyutla; CSS genişliğini korur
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

  window.KubbeCizim = { ciz: ciz, renk: renk, hazirla: hazirla, proj: proj };
})();
