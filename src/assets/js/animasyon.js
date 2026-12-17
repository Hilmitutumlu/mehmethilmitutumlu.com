/* Site canlandırmaları (GSAP + ScrollTrigger).
   - Yardımcı programlar: her aracın çizimi görününce çizilir, üzerine gelince yeniden oynar.
   - Yazılar: okuma çubuğu, başlık ve görsellerin kayarak gelmesi, liste satırlarının sırayla gelmesi.
   - Ana sayfa: hero metni, bölüm başlığı altındaki ölçü çizgisi ve sayaç.
   JS yoksa ya da "hareketi azalt" seçiliyse her şey olduğu gibi, sabit görünür. */
(function () {
  "use strict";
  if (!window.gsap) return;
  var g = window.gsap;
  if (window.ScrollTrigger) g.registerPlugin(window.ScrollTrigger);
  var mm = g.matchMedia();
  var $ = function (s, k) { return Array.prototype.slice.call((k || document).querySelectorAll(s)); };

  mm.add("(prefers-reduced-motion: no-preference)", function () {
    g.defaults({ ease: "power2.out" });

    /* 1. Araç çizimleri */
    $(".arac-gorsel").forEach(function (kutu) {
      var svg = kutu.querySelector("svg");
      if (!svg) return;
      var tl = g.timeline({ paused: true });
      var cizgiler = $(".c", svg);
      cizgiler.forEach(function (p) {
        var L = p.getTotalLength ? p.getTotalLength() : 200;
        p.style.strokeDasharray = L + " " + L;
        p.__L = L;
      });
      tl.fromTo(cizgiler, { strokeDashoffset: function (i, p) { return p.__L; } },
        { strokeDashoffset: 0, duration: 0.7, stagger: 0.09, ease: "power1.inOut" });
      var yuksel = $(".yuksel", svg);
      if (yuksel.length) tl.from(yuksel, { scaleY: 0, transformOrigin: "50% 100%", duration: 0.6, ease: "back.out(1.6)" }, "-=0.2");
      var dus = $(".dus", svg);
      if (dus.length) tl.from(dus, { y: -26, opacity: 0, duration: 0.55, stagger: 0.12, ease: "bounce.out" }, "-=0.25");
      var n = $(".n", svg);
      if (n.length) tl.from(n, { opacity: 0, scale: 0.4, transformOrigin: "50% 50%", duration: 0.35, stagger: 0.07, ease: "back.out(2)" }, "-=0.3");
      var rota = svg.querySelector(".rota"), nokta = svg.querySelector(".arac-nokta");
      if (rota && nokta) {
        var L = rota.getTotalLength(), d = { t: 0 };
        var yer = function () { var p = rota.getPointAtLength(d.t * L); g.set(nokta, { x: p.x, y: p.y }); };
        yer();
        tl.fromTo(d, { t: 0 }, { t: 1, duration: 1.6, ease: "power1.inOut", onUpdate: yer, onStart: function () { d.t = 0; yer(); } }, "-=0.2");
      }
      window.ScrollTrigger && window.ScrollTrigger.create({ trigger: kutu, start: "top 90%", once: true, onEnter: function () { tl.play(0); } });
      var a = kutu.closest("a");
      if (a) a.addEventListener("mouseenter", function () { if (!tl.isActive()) tl.restart(); });
    });

    /* 2. Liste satırları sırayla */
    $(".arac-liste, .yazi-liste").forEach(function (ul) {
      g.from(ul.children, { y: 24, opacity: 0, duration: 0.6, stagger: 0.08,
        scrollTrigger: { trigger: ul, start: "top 88%", once: true } });
    });

    /* 3. Bölüm başlıkları: ölçü çizgisi soldan çizilir, sayaç sayar */
    $(".bolum-bas").forEach(function (b) {
      b.classList.add("olcu-bas");
      g.fromTo(b, { "--cz": "0%" }, { "--cz": "100%", duration: 1.1, ease: "power2.inOut",
        scrollTrigger: { trigger: b, start: "top 90%", once: true } });
      var h = b.querySelector("h2"), liste = b.parentNode.querySelector(".arac-liste, .yazi-liste");
      if (h && liste && liste.children.length) {
        var s = document.createElement("span"); s.className = "olcu-sayi"; s.textContent = "00"; h.appendChild(s);
        var o = { v: 0 }, hedef = liste.children.length;
        g.to(o, { v: hedef, duration: 1.1, ease: "power1.out", onUpdate: function () { s.textContent = String(Math.round(o.v)).padStart(2, "0"); },
          scrollTrigger: { trigger: b, start: "top 90%", once: true } });
      }
    });

    /* 4. Ana sayfa hero metni (çizim olduğu gibi kalır) */
    var ha = document.querySelector(".hero-alt");
    if (ha) g.from(ha.querySelectorAll(".unvan, .giris, .eylemler > *"), { y: 18, opacity: 0, duration: 0.8, stagger: 0.12, delay: 0.25 });

    /* 5. Yazı sayfası */
    var cubuk = document.querySelector(".okuma-cubugu"), yazi = document.querySelector(".yazi");
    if (cubuk && yazi) g.to(cubuk, { scaleX: 1, ease: "none", scrollTrigger: { trigger: yazi, start: "top top", end: "bottom bottom", scrub: 0.3 } });
    var yb = document.querySelector(".yazi-bas");
    if (yb) g.from(yb.children, { y: 22, opacity: 0, duration: 0.7, stagger: 0.12 });
    $(".metin h2, .metin figure, .metin table, .metin blockquote").forEach(function (el) {
      g.from(el, { y: 26, opacity: 0, duration: 0.7, scrollTrigger: { trigger: el, start: "top 88%", once: true } });
    });
    $(".metin figure img").forEach(function (im) {
      g.from(im, { clipPath: "inset(0 100% 0 0)", duration: 1, ease: "power3.inOut", scrollTrigger: { trigger: im, start: "top 85%", once: true } });
    });
    var sayfaBas = document.querySelector(".sayfa > h1, .bolum > h1");
    if (sayfaBas) g.from(sayfaBas, { y: 18, opacity: 0, duration: 0.7 });

    if (window.ScrollTrigger) {
      window.addEventListener("load", function () { window.ScrollTrigger.refresh(); });
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { window.ScrollTrigger.refresh(); });
    }
  });
})();
