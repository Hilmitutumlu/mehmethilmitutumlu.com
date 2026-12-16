/* Ana sayfa sahnesi: ekran dışındayken ve "hareketi azalt" tercihinde canlandırmayı durdurur. */
(function () {
  "use strict";
  var svg = document.querySelector(".sahne");
  if (!svg) return;
  var az = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  // dar ekranda sağdaki yol uzantısını ve üst-alt boşluğu kırp, harfler büyüsün
  var dar = window.matchMedia && window.matchMedia("(max-width: 700px)");
  function kutu() { svg.setAttribute("viewBox", dar && dar.matches ? "16 56 1374 556" : "0 0 1600 620"); if (window.IzgaraYenile) window.IzgaraYenile(); }
  if (dar) { kutu(); if (dar.addEventListener) dar.addEventListener("change", kutu); }
  function durdur(evet) {
    svg.classList.toggle("durgun", evet);
    try { if (evet) svg.pauseAnimations(); else svg.unpauseAnimations(); } catch (e) { /* eski tarayıcı */ }
  }
  if (az && az.matches) { durdur(true); return; }
  var gorunur = true;
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (g) { gorunur = g[0].isIntersecting; durdur(!gorunur || document.hidden); }).observe(svg);
  }
  document.addEventListener("visibilitychange", function () { durdur(!gorunur || document.hidden); });
})();
