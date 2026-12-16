/* Pafta ızgarası: ızgara aralığı yazının satır aralığından (--s) gelir; yatay çizgiler
   her satırın tabanına (harflerin tam altına) oturur.
   1) Satır aralığını (u) ve gövde yazısının satır içindeki taban konumunu ölçer, ızgarayı ona göre kaydırır.
   2) Yüksekliği serbest bloklari (görsel, tablo, sahne) bir sonraki satıra tamamlar.
   3) Metin bloklarını, ilk satırlarının tabanı en yakın ızgara çizgisine gelecek kadar kaydırır (translate).
   Düzene dokunmaz; yalnız görsel kaydırma ve blok altı boşluğu ekler. */
(function () {
  "use strict";
  var kok = document.documentElement;

  var KAPSAM = ".ust-ic, main .hero-alt, main .sayfa, main .bolum, main .yazi, main .hesap-bas, main .ayk-bas, main .kilavuz";
  var METIN = "h1, h2, h3, h4, p, li, dt, dd, figcaption, blockquote, .tablo-kap, .eylemler, .isim, .ust nav > ul > li > a";
  var HARIC = "table, form, svg, dialog, .alt-menu, .hesap-izgara, .u-ana, .ayk-izgara, .girdi, .sonuc";
  var YUVARLA = ".metin figure > img, .metin figure > svg, .metin > img, .metin .tablo-kap, .hero-ad > svg";

  var kayitli = [];      // kaydırılan öğeler
  var yuvarlanan = [];   // alt boşluk eklenen öğeler
  var bekliyor = false;

  function olc() {
    var d = document.createElement("div");
    d.style.cssText = "position:absolute;left:0;top:0;visibility:hidden;white-space:nowrap;line-height:var(--s);font:inherit;line-height:var(--s)";
    d.innerHTML = 'Hg<span style="display:inline-block;width:0;height:0;vertical-align:baseline"></span>';
    document.body.appendChild(d);
    var r = d.getBoundingClientRect();
    var taban = d.lastChild.getBoundingClientRect().top - r.top;
    d.remove();
    return { u: r.height, taban: taban };
  }

  function temizle() {
    kayitli.forEach(function (el) { el.style.translate = ""; });
    yuvarlanan.forEach(function (o) { o.el.style[o.ozellik] = ""; });
    kayitli = []; yuvarlanan = [];
  }

  function adaylar() {
    var sonuc = [];
    var kapsamlar = document.querySelectorAll(KAPSAM);
    kapsamlar.forEach(function (k) {
      var liste = k.matches(METIN) ? [k] : [];
      k.querySelectorAll(METIN).forEach(function (el) { liste.push(el); });
      liste.forEach(function (el) {
        if (el.closest(HARIC)) return;
        if (sonuc.indexOf(el) !== -1) return;
        sonuc.push(el);
      });
    });
    // en dıştaki aday kalır (li > p gibi iç içe durumlarda yalnız li kayar)
    return sonuc.filter(function (el) {
      for (var p = el.parentElement; p; p = p.parentElement) {
        if (sonuc.indexOf(p) !== -1) return false;
      }
      return el.getClientRects().length > 0;
    });
  }

  function ilkMetin(el) {
    var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) { return /\S/.test(n.data) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP; }
    });
    return w.nextNode();
  }

  function sar(v, u) { // (-u/2, u/2] aralığına getir
    v = v % u;
    if (v > u / 2) v -= u;
    if (v <= -u / 2) v += u;
    return v;
  }
  function asagi(v, u) { // (-u/4, 3u/4]: kararsız durumda yazıyı alttaki çizgiye indir
    v = v % u;
    if (v > 0.75 * u) v -= u;
    if (v <= -0.25 * u) v += u;
    return v;
  }

  function uygula() {
    bekliyor = false;
    temizle();
    var o = olc();
    var u = o.u, faz = o.taban;
    if (!(u > 4)) return;
    kok.style.setProperty("--izgara-y", faz.toFixed(2) + "px");
    var ref = document.querySelector(".ust-ic") || document.querySelector(".kap");
    if (ref) {
      var cs = getComputedStyle(ref);
      var sol = ref.getBoundingClientRect().left + parseFloat(cs.paddingLeft);
      kok.style.setProperty("--izgara-x", (((sol % u) + u) % u).toFixed(2) + "px");
    }
    window.Izgara = { u: u, faz: faz };

    // 2) serbest yükseklikli blokları satıra tamamla
    var yv = [];
    document.querySelectorAll(YUVARLA).forEach(function (el) {
      var h = el.getBoundingClientRect().height;
      if (!h) return;
      var ek = Math.ceil((h + 6) / u) * u - h;
      yv.push([el, ek]);
    });
    yv.forEach(function (a) {
      var el = a[0], ozellik = el.classList.contains("tablo-kap") ? "paddingBottom" : "marginBottom";
      el.style[ozellik] = a[1].toFixed(2) + "px";
      yuvarlanan.push({ el: el, ozellik: ozellik });
    });

    // 3) metin tabanlarını ızgaraya oturt
    var liste = adaylar();
    var isaret = [];
    liste.forEach(function (el) {
      var t = ilkMetin(el);
      if (!t || !t.parentNode) { isaret.push(null); return; }
      var s = document.createElement("span");
      s.style.cssText = "display:inline-block;width:0;height:0;margin:0;padding:0;border:0;vertical-align:baseline";
      t.parentNode.insertBefore(s, t);
      isaret.push(s);
    });
    var sy = window.scrollY;
    var tabanlar = [];
    var kaymalar = liste.map(function (el, i) {
      var s = isaret[i];
      tabanlar.push(null);
      if (!s) return 0;
      var r = el.getBoundingClientRect();
      var cs = getComputedStyle(el);
      var icUst = r.top + sy + parseFloat(cs.borderTopWidth) + parseFloat(cs.paddingTop);
      var taban = s.getBoundingClientRect().top + sy;
      tabanlar[i] = taban;
      var satir = sar(-icUst, u);                 // içerik üstünü en yakın satır başına getiren kayma
      var ince = asagi(faz - (taban - icUst), u); // yazı tipinin satır içi taban farkı
      return satir + ince;
    });
    // aynı satırda yan yana duran öğeler (ör. başlık ve "Tümü") aynı kaymayı alır
    for (var i = 1; i < liste.length; i++) {
      if (tabanlar[i] === null) continue;
      for (var j = 0; j < i; j++) {
        if (tabanlar[j] !== null && Math.abs(tabanlar[j] - tabanlar[i]) < 2) { kaymalar[i] = kaymalar[j]; break; }
      }
    }
    isaret.forEach(function (s) { if (s) s.remove(); });
    liste.forEach(function (el, i) {
      var k = kaymalar[i];
      if (Math.abs(k) < 0.3) return;
      el.style.translate = "0 " + k.toFixed(2) + "px";
      kayitli.push(el);
    });
    kok.classList.add("izgara-hazir");
  }

  function iste() {
    if (bekliyor) return;
    bekliyor = true;
    requestAnimationFrame(uygula);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iste);
  else iste();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(iste);
  window.addEventListener("load", iste);
  var sonGen = window.innerWidth, zm;
  window.addEventListener("resize", function () {
    if (window.innerWidth === sonGen) return;
    sonGen = window.innerWidth;
    clearTimeout(zm); zm = setTimeout(iste, 120);
  });
  if ("ResizeObserver" in window) {
    var sonH = 0;
    new ResizeObserver(function () {
      var h = document.body.scrollHeight;
      if (Math.abs(h - sonH) > 2) { sonH = h; clearTimeout(zm); zm = setTimeout(iste, 150); }
    }).observe(document.body);
  }
  window.IzgaraYenile = iste;
})();
