/*
 * Geodezik kubbe geometrisi (Class I, ikosahedron tabanlı).
 * Her ikosahedron yüzü düz olarak n eşit parçaya bölünür, noktalar
 * birim küreye izdüşürülür. İkosahedronun bir köşesi tepededir
 * (5'li simetri ekseni düşey).
 * Tarayıcıda window.KubbeGeo, Node'da module.exports olarak kullanılır.
 */
(function (root) {
  "use strict";

  function norm(v) {
    var l = Math.hypot(v[0], v[1], v[2]);
    return [v[0] / l, v[1] / l, v[2] / l];
  }
  function dist(a, b) {
    return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  }

  function icosahedron() {
    var v = [[0, 0, 1]];
    var zr = 1 / Math.sqrt(5), rr = 2 / Math.sqrt(5);
    var k;
    for (k = 0; k < 5; k++) {
      var a = (k * 72) * Math.PI / 180;
      v.push([rr * Math.cos(a), rr * Math.sin(a), zr]);
    }
    for (k = 0; k < 5; k++) {
      var b = (36 + k * 72) * Math.PI / 180;
      v.push([rr * Math.cos(b), rr * Math.sin(b), -zr]);
    }
    v.push([0, 0, -1]);
    var U = function (i) { return 1 + ((i % 5) + 5) % 5; };
    var L = function (i) { return 6 + ((i % 5) + 5) % 5; };
    var f = [];
    for (k = 0; k < 5; k++) {
      f.push([0, U(k), U(k + 1)]);
      f.push([U(k), L(k), U(k + 1)]);
      f.push([U(k + 1), L(k), L(k + 1)]);
      f.push([11, L(k + 1), L(k)]);
    }
    return { v: v, f: f };
  }

  // Tam küre: köşeler (birim küre), kenarlar, üçgenler
  function sphere(freq) {
    var ico = icosahedron();
    var verts = [], index = {}, faces = [];
    function key(p) {
      return p.map(function (x) { return (Math.round(x * 1e6) / 1e6).toFixed(6); }).join(",");
    }
    function add(p) {
      var q = norm(p), k = key(q);
      if (index[k] === undefined) { index[k] = verts.length; verts.push(q); }
      return index[k];
    }
    ico.f.forEach(function (tri) {
      var A = ico.v[tri[0]], B = ico.v[tri[1]], C = ico.v[tri[2]];
      var n = freq, grid = [];
      for (var i = 0; i <= n; i++) {
        grid[i] = [];
        for (var j = 0; j <= n - i; j++) {
          var p = [0, 1, 2].map(function (d) {
            return A[d] + (B[d] - A[d]) * i / n + (C[d] - A[d]) * j / n;
          });
          grid[i][j] = add(p);
        }
      }
      for (var i2 = 0; i2 < n; i2++) {
        for (var j2 = 0; j2 < n - i2; j2++) {
          faces.push([grid[i2][j2], grid[i2 + 1][j2], grid[i2][j2 + 1]]);
          if (i2 + j2 < n - 1) faces.push([grid[i2 + 1][j2], grid[i2 + 1][j2 + 1], grid[i2][j2 + 1]]);
        }
      }
    });
    return { verts: verts, faces: faces };
  }

  function edgesOf(faces) {
    var seen = {}, edges = [];
    faces.forEach(function (f) {
      for (var k = 0; k < 3; k++) {
        var a = f[k], b = f[(k + 1) % 3];
        var key = a < b ? a + "_" + b : b + "_" + a;
        if (!seen[key]) { seen[key] = { a: Math.min(a, b), b: Math.max(a, b), n: 0 }; edges.push(seen[key]); }
        seen[key].n++;
      }
    });
    return edges;
  }

  var COMMON = [
    [1 / 4, "1/4"], [3 / 8, "3/8"], [1 / 2, "1/2"], [5 / 8, "5/8"], [3 / 4, "3/4"]
  ];
  function fractionLabel(fr) {
    var best = null;
    COMMON.forEach(function (c) {
      var d = Math.abs(c[0] - fr);
      if (d < 0.045 && (!best || d < best.d)) best = { d: d, s: c[1] };
    });
    return best ? best.s : null;
  }

  // Kesilebilecek seviyeler: tabanı düz ya da neredeyse düz olanlar
  // (taban düğümleri arasındaki kot farkı 0.035R'den küçük)
  function cutLevels(freq) {
    var s = sphere(freq);
    var zs = {};
    s.verts.forEach(function (v) {
      var z = Math.abs(v[2]) < 5e-7 ? 0 : v[2];
      zs[z.toFixed(6)] = +z.toFixed(6);
    });
    var levels = Object.keys(zs).map(function (k) { return zs[k]; }).sort(function (a, b) { return b - a; });
    var out = [];
    levels.forEach(function (zc) {
      var d = cut(s, zc);
      if (!d.faces.length) return;
      var h = 1 - d.minZ, fr = h / 2;
      if (fr < 0.2 || fr > 0.9) return;
      if (d.baseSpread > 0.035) return;
      if (out.some(function (o) { return Math.abs(o.fraction - fr) < 1e-6; })) return;
      out.push({ z: zc, fraction: fr, label: fractionLabel(fr), flat: d.baseSpread < 1e-6, baseSpread: d.baseSpread });
    });
    return out;
  }

  // Küreyi z >= zc olan yüzlerle kes
  function cut(s, zc) {
    var eps = 1e-6;
    var faces = s.faces.filter(function (f) {
      return f.every(function (i) { return s.verts[i][2] >= zc - eps; });
    });
    var edges = edgesOf(faces);
    var used = {};
    faces.forEach(function (f) { f.forEach(function (i) { used[i] = true; }); });
    var boundary = edges.filter(function (e) { return e.n === 1; });
    var bz = [];
    boundary.forEach(function (e) { bz.push(s.verts[e.a][2], s.verts[e.b][2]); });
    var spread = bz.length ? Math.max.apply(null, bz) - Math.min.apply(null, bz) : 0;
    var minZ = Infinity;
    Object.keys(used).forEach(function (i) { minZ = Math.min(minZ, s.verts[i][2]); });
    return { verts: s.verts, faces: faces, edges: edges, used: used, boundary: boundary, baseSpread: spread, minZ: minZ };
  }

  /*
   * Tam hesap.
   * R: yarıçap (m), freq: frekans, zc: kesim seviyesi (birim küre),
   * hubOffset: her uçtan düşülecek düğüm payı (m)
   */
  function compute(R, freq, zc, hubOffset, flatten) {
    var s0 = sphere(freq);
    var d = cut(s0, zc);
    hubOffset = hubOffset || 0;
    // Köşelerin kopyası (tabanı düzlerken orijinali bozmamak için)
    var s = { verts: s0.verts.map(function (v) { return v.slice(); }), faces: s0.faces };
    d.verts = s.verts;
    var flattened = false;
    if (flatten && d.baseSpread > 1e-6) {
      // Taban düğümlerini en alttaki kota, aynı meridyen üzerinde küre yüzeyinde taşı
      var zb = Infinity, bset = {};
      d.boundary.forEach(function (e) { bset[e.a] = true; bset[e.b] = true; });
      Object.keys(bset).forEach(function (i) { zb = Math.min(zb, s.verts[i][2]); });
      var rb0 = Math.sqrt(1 - zb * zb);
      Object.keys(bset).forEach(function (i) {
        var v = s.verts[i], th = Math.atan2(v[1], v[0]);
        s.verts[i] = [rb0 * Math.cos(th), rb0 * Math.sin(th), zb];
      });
      d.baseSpread = 0;
      flattened = true;
    }

    // Çubuk tipleri
    var types = [];
    d.edges.forEach(function (e) {
      var cf = dist(s.verts[e.a], s.verts[e.b]);
      var t = null;
      for (var i = 0; i < types.length; i++) if (Math.abs(types[i].cf - cf) < 1e-5) { t = types[i]; break; }
      if (!t) { t = { cf: cf, count: 0 }; types.push(t); }
      t.count++;
      e.cf = cf;
    });
    types.sort(function (a, b) { return a.cf - b.cf; });
    types.forEach(function (t, i) {
      t.name = String.fromCharCode(65 + i);
      t.chord = t.cf * R;
      t.cutLength = t.chord - 2 * hubOffset;
      // çubuk ekseni ile düğümün teğet düzlemi arasındaki açı
      t.endAngle = Math.asin(t.cf / 2) * 180 / Math.PI;
      t.dihedralToRadius = 90 - t.endAngle;
    });
    d.edges.forEach(function (e) {
      for (var i = 0; i < types.length; i++) if (Math.abs(types[i].cf - e.cf) < 1e-5) { e.type = i; break; }
    });

    // Düğümler (hub) : kaç çubuk birleşiyor
    var valence = {};
    d.edges.forEach(function (e) {
      valence[e.a] = (valence[e.a] || 0) + 1;
      valence[e.b] = (valence[e.b] || 0) + 1;
    });
    var baseVerts = {};
    d.boundary.forEach(function (e) { baseVerts[e.a] = true; baseVerts[e.b] = true; });
    var hubs = {};
    Object.keys(valence).forEach(function (i) {
      var k = valence[i] + "|" + (baseVerts[i] ? "taban" : "gövde");
      hubs[k] = (hubs[k] || 0) + 1;
    });
    var hubList = Object.keys(hubs).map(function (k) {
      var p = k.split("|");
      return { ways: +p[0], where: p[1], count: hubs[k] };
    }).sort(function (a, b) { return (a.where === b.where ? a.ways - b.ways : (a.where === "gövde" ? -1 : 1)); });

    // Üçgen tipleri ve alan
    var area = 0, triTypes = {};
    d.faces.forEach(function (f) {
      var a = s.verts[f[0]], b = s.verts[f[1]], c = s.verts[f[2]];
      var ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      var ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      var cr = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
      area += Math.hypot(cr[0], cr[1], cr[2]) / 2;
      var names = [dist(a, b), dist(b, c), dist(c, a)].map(function (cf) {
        for (var i = 0; i < types.length; i++) if (Math.abs(types[i].cf - cf) < 1e-5) return types[i].name;
        return "?";
      }).sort().join("");
      triTypes[names] = (triTypes[names] || 0) + 1;
    });

    // Taban
    var baseR = 0, baseZ = 0, nb = 0;
    Object.keys(baseVerts).forEach(function (i) {
      var v = s.verts[i];
      baseR += Math.hypot(v[0], v[1]); baseZ += v[2]; nb++;
    });
    baseR = nb ? baseR / nb : 0; baseZ = nb ? baseZ / nb : zc;
    var h = (1 - baseZ) * R;                 // yükseklik
    var rb = baseR * R;                      // taban yarıçapı (köşelere)
    var nBase = nb;
    // taban çokgeni alanı (düzgün çokgen kabulü)
    var baseArea = nBase >= 3 ? 0.5 * nBase * rb * rb * Math.sin(2 * Math.PI / nBase) : 0;
    var capVolume = Math.PI * h * h * (3 * R - h) / 3; // küresel başlık hacmi (yaklaşık)
    var totalLen = 0, totalCut = 0;
    types.forEach(function (t) { totalLen += t.chord * t.count; totalCut += t.cutLength * t.count; });

    return {
      R: R, freq: freq, zc: zc,
      types: types, hubs: hubList, triTypes: triTypes,
      nStruts: d.edges.length, nHubs: Object.keys(valence).length, nFaces: d.faces.length,
      surfaceArea: area * R * R, height: h, baseRadius: rb, baseSides: nBase,
      baseArea: baseArea, volume: capVolume, totalLength: totalLen, totalCutLength: totalCut,
      baseSpread: d.baseSpread * R, flattened: flattened,
      geometry: { verts: s.verts, edges: d.edges, faces: d.faces, used: d.used }
    };
  }

  var api = { sphere: sphere, cutLevels: cutLevels, compute: compute, fractionLabel: fractionLabel };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.KubbeGeo = api;
})(typeof window !== "undefined" ? window : this);
