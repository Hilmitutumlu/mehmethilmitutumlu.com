/* İnce çizgi imleç: pafta ızgarasında imleci izleyen, ızgara çizgilerine oturan artı işareti.
   Araç sayfalarında (hesap, 3B, AYKOME) ve dokunmatik ekranlarda kapalıdır. */
(function () {
  "use strict";
  var kil = document.querySelector(".kil");
  if (!kil) return;
  if (document.querySelector(".hesap, .uc3b, .ayk")) { kil.remove(); return; }
  if (window.matchMedia && (window.matchMedia("(prefers-reduced-motion: reduce)").matches || window.matchMedia("(hover: none)").matches)) { kil.remove(); return; }
  var y = kil.querySelector(".kil-y"), x = kil.querySelector(".kil-x");
  var cx = -1, cy = -1, bekliyor = false;
  var kok = document.documentElement;

  function ciz() {
    bekliyor = false;
    var I = window.Izgara;
    if (!I || cx < 0) return;
    var cs = getComputedStyle(kok);
    var ox = parseFloat(cs.getPropertyValue("--izgara-x")) || 0;
    var oy = I.faz;
    var sy = window.scrollY;
    var px = Math.round((cx - ox) / I.u) * I.u + ox;
    var py = Math.round((cy + sy - oy) / I.u) * I.u + oy - sy;
    y.style.transform = "translateX(" + px + "px)";
    x.style.transform = "translateY(" + py + "px)";
  }
  function iste() { if (!bekliyor) { bekliyor = true; requestAnimationFrame(ciz); } }

  document.addEventListener("pointermove", function (e) {
    if (e.pointerType && e.pointerType !== "mouse") return;
    cx = e.clientX; cy = e.clientY;
    kok.classList.add("kil-acik");
    iste();
  }, { passive: true });
  window.addEventListener("scroll", iste, { passive: true });
  document.addEventListener("pointerleave", function () { kok.classList.remove("kil-acik"); });
  document.documentElement.addEventListener("mouseleave", function () { kok.classList.remove("kil-acik"); });
})();
