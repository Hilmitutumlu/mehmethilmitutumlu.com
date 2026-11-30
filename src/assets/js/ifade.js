/* Güvenli matematik ifadesi çözücü (eval kullanmaz).
 * derle("100*cos(t)", ["t"]) -> function(t) {...}
 * Desteklenen: + - * / ^, parantez, ondalık nokta, örtük çarpma (2t, 2pi, 3(t+1)),
 * sabitler pi, e; işlevler sin cos tan asin acos atan atan2 sinh cosh tanh sqrt kok abs exp
 * ln log log10 floor ceil round sign pow min max mod.
 * Tarayıcıda window.Ifade, Node'da module.exports. */
(function (kok) {
  "use strict";
  function sozluk(o) { var d = Object.create(null); Object.keys(o).forEach(function (k) { d[k] = o[k]; }); return d; }
  var FN = sozluk({
    sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
    sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, sqrt: Math.sqrt, kok: Math.sqrt, abs: Math.abs,
    exp: Math.exp, ln: Math.log, log: Math.log, log10: Math.log10, floor: Math.floor, ceil: Math.ceil,
    round: Math.round, sign: Math.sign, atan2: Math.atan2, pow: Math.pow, min: Math.min, max: Math.max,
    mod: function (a, b) { return ((a % b) + b) % b; }
  });
  var SAB = sozluk({ pi: Math.PI, e: Math.E });
  function topla(a, b) { return function (v) { return a(v) + b(v); }; }
  function cikar(a, b) { return function (v) { return a(v) - b(v); }; }
  function carp(a, b) { return function (v) { return a(v) * b(v); }; }
  function bol(a, b) { return function (v) { return a(v) / b(v); }; }

  function hata(m) { var e = new Error(m); e.ifade = true; return e; }

  function derle(kaynak, adlar) {
    var s = String(kaynak == null ? "" : kaynak).toLowerCase()
      .replace(/π/g, "pi").replace(/×/g, "*").replace(/÷/g, "/").replace(/²/g, "^2").replace(/³/g, "^3")
      .replace(/−/g, "-").replace(/\s+/g, "");
    if (!s) throw hata("Boş ifade");
    var i = 0, degisken = Object.create(null);
    (adlar || []).forEach(function (a, k) { degisken[a] = k; });

    function bak() { return s[i]; }
    function al(c) { if (s[i] === c) { i++; return true; } return false; }

    function ifade() {
      var f = terim();
      for (;;) {
        if (al("+")) f = topla(f, terim());
        else if (al("-")) f = cikar(f, terim());
        else return f;
      }
    }
    function terim() {
      var f = tekli();
      for (;;) {
        if (al("*")) f = carp(f, tekli());
        else if (al("/")) f = bol(f, tekli());
        else if (bak() && /[a-z0-9_(.]/.test(bak())) f = carp(f, tekli()); // örtük çarpma
        else return f;
      }
    }
    function tekli() {
      if (al("-")) { var f = tekli(); return function (v) { return -f(v); }; }
      if (al("+")) return tekli();
      return us();
    }
    function us() {
      var taban = birincil();
      if (al("^")) { var ust = tekli(); return function (v) { return Math.pow(taban(v), ust(v)); }; }
      return taban;
    }
    function birincil() {
      var c = bak();
      if (c === undefined) throw hata("İfade yarıda kaldı");
      if (al("(")) { var f = ifade(); if (!al(")")) throw hata("Kapanmayan parantez"); return f; }
      if (/[0-9.]/.test(c)) {
        var m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/.exec(s.slice(i));
        if (!m) throw hata("Sayı okunamadı");
        i += m[0].length; var n = parseFloat(m[0]);
        return function () { return n; };
      }
      if (/[a-z_]/.test(c)) {
        var ad = /^[a-z_][a-z0-9_]*/.exec(s.slice(i))[0];
        // örtük çarpma için uzun adları parçala: "2pit" gibi
        if (!FN[ad] && !(ad in SAB) && !(ad in degisken)) {
          var parca = bolAd(ad);
          if (!parca) throw hata("Bilinmeyen ad: " + ad);
          ad = parca;
        }
        i += ad.length;
        if (FN[ad]) {
          if (!al("(")) throw hata(ad + " işlevinden sonra parantez gerekir");
          var arg = [];
          if (!al(")")) {
            do { arg.push(ifade()); } while (al(","));
            if (!al(")")) throw hata("Kapanmayan parantez");
          }
          var fn = FN[ad];
          return function (v) { return fn.apply(null, arg.map(function (a) { return a(v); })); };
        }
        if (ad in SAB) { var k = SAB[ad]; return function () { return k; }; }
        var ix = degisken[ad];
        return function (v) { return v[ix]; };
      }
      throw hata("Beklenmeyen karakter: " + c);
    }
    // "pit" -> "pi" (sonra t ayrı okunur); bilinen en uzun önek
    function bolAd(ad) {
      for (var L = ad.length - 1; L > 0; L--) {
        var on = ad.slice(0, L);
        if (on in SAB || on in degisken) return on;
      }
      return null;
    }

    var kod = ifade();
    if (i < s.length) throw hata("Fazladan karakter: " + s.slice(i));
    return function () { return kod(arguments); };
  }

  var api = { derle: derle, islevler: Object.keys(FN) };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else kok.Ifade = api;
})(typeof window !== "undefined" ? window : this);
