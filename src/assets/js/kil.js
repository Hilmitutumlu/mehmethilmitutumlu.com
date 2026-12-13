/* İnce çizgi imleç: ana sayfa paftasında imleci izleyen artı işareti (yalnız transform) */
(function () {
  "use strict";
  var alan = document.querySelector(".hero-alan");
  if (!alan) return;
  if (window.matchMedia && (window.matchMedia("(prefers-reduced-motion: reduce)").matches || window.matchMedia("(hover: none)").matches)) return;
  var y = alan.querySelector(".kil-y"), x = alan.querySelector(".kil-x");
  if (!y || !x) return;
  var px = 0, py = 0, bekliyor = false;
  function ciz() {
    bekliyor = false;
    y.style.transform = "translateX(" + px + "px)";
    x.style.transform = "translateY(" + py + "px)";
  }
  alan.addEventListener("pointermove", function (e) {
    var r = alan.getBoundingClientRect();
    px = Math.round((e.clientX - r.left) / 32) * 32;
    py = Math.round((e.clientY - r.top) / 32) * 32;
    if (!bekliyor) { bekliyor = true; requestAnimationFrame(ciz); }
  });
})();
