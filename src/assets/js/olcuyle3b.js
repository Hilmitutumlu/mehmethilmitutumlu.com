/* Ölçüyle 3B (2. sürüm)
 * Her parça: 2B şekil (kalıp ya da noktalarla yol) + 3B biçim (kalınlık, döndürme, boru) + bağlantı (yüz ve nokta).
 * three.js r128 ile çizilir. */
{
const $ = id => document.getElementById(id);
if (!window.THREE || !THREE.OrbitControls || !THREE.BufferGeometryUtils || !THREE.ConvexGeometry || !window.Ifade) { const k = $('sahne'); if (k) k.insertAdjacentHTML('beforeend', '<p class="u-ipucu">3B görüntüleyici yüklenemedi. Sayfayı yenileyin.</p>'); throw new Error('three.js yüklenemedi'); }
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => (Math.round(n * 10) / 10).toLocaleString('tr-TR');
const RAD = Math.PI / 180;
const kopya = o => JSON.parse(JSON.stringify(o));
const sayi = (v, d = 0) => { const x = parseFloat(String(v).replace(',', '.')); return isFinite(x) ? x : d; };

// ---------- Yol adımları ----------
const N = (x, y) => ({ t: 'duz', m: 'nokta', a: x, b: y });
const G = (boy, aci) => ({ t: 'duz', m: 'goreli', a: boy, b: aci });
const Y = (x, y, kavis) => ({ t: 'yay', m: 'nokta', a: x, b: y, c: kavis });
const E = (x, y, cekim) => ({ t: 'egri', m: 'nokta', a: x, b: y, c: cekim });
const daireYol = cap => { const r = cap / 2; return { bas: [r, 0], kapali: true, adimlar: [Y(-r, 0, 180), Y(r, 0, 180)] }; };

// ---------- Kalıplar: noktaları üreten hazır şekiller ----------
const KALIP = {
  serbest: { ad: 'Serbest (noktalarla)', p: [] },
  dikdortgen: { ad: 'Dikdörtgen', p: [['en', 'En', 1000], ['boy', 'Boy', 600]],
    kur: k => ({ bas: [0, 0], kapali: true, adimlar: [G(k.en, 0), G(k.boy, 90), G(k.en, 180)] }) },
  ucgen: { ad: 'Üçgen', p: [['taban', 'Taban', 1000], ['yuk', 'Yükseklik', 600], ['tepe', 'Tepe konumu %', 50]],
    kur: k => ({ bas: [0, 0], kapali: true, adimlar: [N(k.taban, 0), N(k.taban * k.tepe / 100, k.yuk)] }) },
  eskenar: { ad: 'Eşkenar üçgen', p: [['kenar', 'Kenar', 800]],
    kur: k => ({ bas: [0, 0], kapali: true, adimlar: [N(k.kenar, 0), N(k.kenar / 2, k.kenar * Math.sqrt(3) / 2)] }) },
  cokgen: { ad: 'Düzgün çokgen', p: [['n', 'Kenar sayısı', 6], ['cap', 'Çevrel çap', 800]],
    kur: k => { const n = Math.max(3, Math.min(64, Math.round(k.n))), r = k.cap / 2, a = [];
      for (let i = 1; i < n; i++) a.push(N(r * Math.cos(2 * Math.PI * i / n), r * Math.sin(2 * Math.PI * i / n)));
      return { bas: [r, 0], kapali: true, adimlar: a }; } },
  daire: { ad: 'Daire', p: [['cap', 'Çap', 600]], kur: k => daireYol(k.cap) },
  halka: { ad: 'Halka (delikli daire)', p: [['dis', 'Dış çap', 600], ['ic', 'İç çap', 500]],
    kur: k => ({ ...daireYol(k.dis), delikler: k.ic > 0 && k.ic < k.dis ? [daireYol(k.ic)] : [] }) },
  yarimdaire: { ad: 'Yarım daire', p: [['cap', 'Çap', 600]],
    kur: k => ({ bas: [0, -k.cap / 2], kapali: true, adimlar: [Y(0, k.cap / 2, 180)] }) },
  kemer: { ad: 'Kemerli kapı', p: [['en', 'En', 900], ['yuk', 'Yükseklik', 2000]],
    kur: k => { const h = Math.max(0, k.yuk - k.en / 2); return { bas: [0, 0], kapali: true, adimlar: [N(k.en, 0), N(k.en, h), Y(0, h, 180)] }; } },
  L: { ad: 'L profil', p: [['en', 'En', 50], ['boy', 'Boy', 50], ['et', 'Et kalınlığı', 5]],
    kur: k => ({ bas: [0, 0], kapali: true, adimlar: [N(k.en, 0), N(k.en, k.et), N(k.et, k.et), N(k.et, k.boy), N(0, k.boy)] }) },
  U: { ad: 'U profil', p: [['en', 'En', 80], ['boy', 'Boy', 40], ['et', 'Et kalınlığı', 5]],
    kur: k => ({ bas: [0, 0], kapali: true, adimlar: [N(k.en, 0), N(k.en, k.boy), N(k.en - k.et, k.boy), N(k.en - k.et, k.et), N(k.et, k.et), N(k.et, k.boy), N(0, k.boy)] }) },
  T: { ad: 'T profil', p: [['en', 'En', 60], ['boy', 'Boy', 60], ['et', 'Et kalınlığı', 6]],
    kur: k => ({ bas: [-k.et / 2, 0], kapali: true, adimlar: [N(k.et / 2, 0), N(k.et / 2, k.boy - k.et), N(k.en / 2, k.boy - k.et), N(k.en / 2, k.boy), N(-k.en / 2, k.boy), N(-k.en / 2, k.boy - k.et), N(-k.et / 2, k.boy - k.et)] }) },
  denklem: { ad: 'Denklem eğrisi x(t), y(t)', p: [['x', 'x(t) =', '300*cos(t)', 'metin'], ['y', 'y(t) =', '200*sin(t)', 'metin'], ['t0', 't başlangıç', '0', 'metin'], ['t1', 't bitiş', '2*pi', 'metin'], ['n', 'Nokta sayısı', 96], ['kapali', 'Kapalı', 'evet', { evet: 'Evet', hayir: 'Hayır' }]],
    kur: k => {
      const fx = Ifade.derle(k.x, ['t']), fy = Ifade.derle(k.y, ['t']), t0 = Ifade.derle(k.t0, [])(), t1 = Ifade.derle(k.t1, [])();
      const n = Math.max(3, Math.min(2000, Math.round(sayi(k.n, 96)))), pts = [];
      for (let i = 0; i < n; i++) { const t = t0 + (t1 - t0) * i / (n - 1); const x = fx(t), y = fy(t); if (!isFinite(x) || !isFinite(y)) throw new Error(`t = ${fmt(t)} için sonuç sayı değil`); pts.push([x, y]); }
      return { bas: pts[0].map(v => +v.toFixed(3)), kapali: k.kapali !== 'hayir', adimlar: pts.slice(1).map(q => N(+q[0].toFixed(3), +q[1].toFixed(3))) };
    } }
};
const varsayilanKp = k => Object.fromEntries((KALIP[k].p || []).map(([a, , v]) => [a, v]));
const ISLEM_AD = { kalinlik: 'Kalınlık ver', dondur: 'Döndür (torna)', boru: 'Boru' };
const DUZLEM_AD = { yatay: 'Yatay', on: 'Önden', yan: 'Yandan' };

// Denklem varsayılanları
const DENK_YUZEY = { tur: 'yuzey', x: '(300+100*cos(v))*cos(u)', y: '(300+100*cos(v))*sin(u)', z: '100*sin(v)', u0: '0', u1: '2*pi', nu: 64, v0: '0', v1: '2*pi', nv: 32, t0: '0', t1: '8*pi', n: 240, cap: 10 };
const DENK_EGRI = { tur: 'egri', x: '100*cos(t)', y: '100*sin(t)', z: '20*t', u0: '0', u1: '2*pi', nu: 64, v0: '0', v1: '2*pi', nv: 32, t0: '0', t1: '8*pi', n: 240, cap: 10 };
const KOSE_VARS = { noktalar: '0 0 0\n600 0 0\n600 400 0\n0 400 0\n0 0 300\n600 0 300\n600 400 150\n0 400 150', mod: 'kabuk', yuzler: '', baglar: '', cap: 20 };
const YONTEM_AD = { sekil: 'Düz şekil', kose: 'Köşe koordinatları', denklem: 'Denklem (3B)' };

// Hazır parçalar: kalıp + 3B biçim
const HAZIR = {
  Kutu: { kalip: 'dikdortgen', kp: { en: 400, boy: 300 }, islem: { t: 'kalinlik', k: 200, duzlem: 'yatay' } },
  Silindir: { kalip: 'daire', kp: { cap: 300 }, islem: { t: 'kalinlik', k: 400, duzlem: 'yatay' } },
  Küre: { kalip: 'yarimdaire', kp: { cap: 300 }, islem: { t: 'dondur', aci: 360 } },
  Koni: { kalip: 'ucgen', kp: { taban: 200, yuk: 400, tepe: 0 }, islem: { t: 'dondur', aci: 360 } },
  'Üçgen prizma': { kalip: 'ucgen', kp: { taban: 1000, yuk: 500, tepe: 50 }, islem: { t: 'kalinlik', k: 800, duzlem: 'on' } },
  Boru: { kalip: 'halka', kp: { dis: 100, ic: 90 }, islem: { t: 'kalinlik', k: 1000, duzlem: 'yatay' } },
  Çubuk: { kalip: 'serbest', yol: { bas: [0, 0], kapali: false, adimlar: [G(1000, 0)] }, islem: { t: 'boru', cap: 30, duzlem: 'yatay' } },
  Köşebent: { kalip: 'L', kp: { en: 50, boy: 50, et: 5 }, islem: { t: 'kalinlik', k: 1000, duzlem: 'yan' } },
  Elips: { kalip: 'denklem', kp: {}, islem: { t: 'kalinlik', k: 100, duzlem: 'yatay' } },
  Piramit: { yontem: 'kose', kose: { noktalar: '0 0 0\n400 0 0\n400 400 0\n0 400 0\n200 200 350', mod: 'kabuk', yuzler: '', baglar: '', cap: 20 } },
  Simit: { yontem: 'denklem', denk: DENK_YUZEY },
  'Sarmal yay': { yontem: 'denklem', denk: DENK_EGRI }
};

// ---------- Yol örnekleme ----------
function yolAl(s) { return s.kalip === 'serbest' ? s.yol : KALIP[s.kalip].kur({ ...varsayilanKp(s.kalip), ...s.kp }); }
function ornekle(yol) {
  let P = [sayi(yol.bas[0]), sayi(yol.bas[1])];
  const pts = [P.slice()], uclar = [P.slice()];
  (yol.adimlar || []).forEach(s => {
    const a = sayi(s.a), b = sayi(s.b), c = sayi(s.c);
    const Q = s.m === 'goreli' ? [P[0] + a * Math.cos(b * RAD), P[1] + a * Math.sin(b * RAD)] : [a, b];
    const d = Math.hypot(Q[0] - P[0], Q[1] - P[1]);
    if (d > 1e-9 && s.t === 'yay' && Math.abs(c) > 0.01) {
      const th = Math.max(-359, Math.min(359, c)) * RAD;
      const u = [(Q[0] - P[0]) / d, (Q[1] - P[1]) / d], nl = [-u[1], u[0]];
      const m = [(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2], h = (d / 2) / Math.tan(th / 2);
      const C = [m[0] + nl[0] * h, m[1] + nl[1] * h], R = Math.hypot(P[0] - C[0], P[1] - C[1]);
      const a0 = Math.atan2(P[1] - C[1], P[0] - C[0]), n = Math.max(6, Math.ceil(Math.abs(th) / (7.5 * RAD)));
      for (let i = 1; i < n; i++) pts.push([C[0] + R * Math.cos(a0 + th * i / n), C[1] + R * Math.sin(a0 + th * i / n)]);
    } else if (d > 1e-9 && s.t === 'egri' && Math.abs(c) > 1e-9) {
      const u = [(Q[0] - P[0]) / d, (Q[1] - P[1]) / d], K = [(P[0] + Q[0]) / 2 - u[1] * c * 2, (P[1] + Q[1]) / 2 + u[0] * c * 2];
      for (let i = 1; i < 16; i++) { const t = i / 16, q = 1 - t; pts.push([q * q * P[0] + 2 * q * t * K[0] + t * t * Q[0], q * q * P[1] + 2 * q * t * K[1] + t * t * Q[1]]); }
    }
    pts.push(Q.slice()); uclar.push(Q.slice()); P = Q;
  });
  const temiz = pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 1e-6);
  const kapali = !!yol.kapali;
  if (kapali && temiz.length > 2 && Math.hypot(temiz[0][0] - temiz[temiz.length - 1][0], temiz[0][1] - temiz[temiz.length - 1][1]) < 1e-6) temiz.pop();
  return { pts: temiz, uclar, kapali };
}

// ---------- 3B geometri ----------
const onbellek = new Map();
function duzlemNokta(x, y, d) { return d === 'on' ? new THREE.Vector3(x, 0, y) : d === 'yan' ? new THREE.Vector3(0, x, y) : new THREE.Vector3(x, y, 0); }
// Noktadan noktaya boru (silindir + gerektiği yerde küre eklem)
function boruGeo(cizgiler, r) {
  const par = [], dugum = new Map(), anahtar = p => p.toArray().map(v => v.toFixed(4)).join(',');
  cizgiler.forEach(([a, b]) => {
    const L = a.distanceTo(b); if (L < 1e-6) return;
    const yon = b.clone().sub(a).normalize();
    const c = new THREE.CylinderGeometry(r, r, L, 14, 1, true);
    c.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), yon), new THREE.Vector3(1, 1, 1)));
    par.push(c);
    [[a, yon], [b, yon.clone().negate()]].forEach(([p, d]) => { const k = anahtar(p); if (!dugum.has(k)) dugum.set(k, { p, d: [] }); dugum.get(k).d.push(d); });
  });
  if (!par.length) throw new Error('Boru için en az iki farklı nokta gerekir');
  // Uçlarda, kollu düğümlerde ve kırılan köşelerde küre; düz devam eden eklemde gerek yok
  dugum.forEach(({ p, d }) => {
    if (d.length === 2 && d[0].dot(d[1]) < -Math.cos(6 * RAD)) return;
    const k = new THREE.SphereGeometry(r, 14, 9); k.translate(p.x, p.y, p.z); par.push(k);
  });
  return THREE.BufferGeometryUtils.mergeBufferGeometries(par);
}
// Pürüzsüz eğri boyunca kesintisiz boru (denklem eğrileri)
function egriBoru(pts, r) {
  if (pts.length < 2) throw new Error('Eğri için en az iki nokta gerekir');
  const egri = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const tup = new THREE.TubeGeometry(egri, Math.min(4000, pts.length * 2), r, 14, false);
  const u1 = new THREE.SphereGeometry(r, 14, 9), u2 = new THREE.SphereGeometry(r, 14, 9);
  u1.translate(pts[0].x, pts[0].y, pts[0].z); const z = pts[pts.length - 1]; u2.translate(z.x, z.y, z.z);
  return THREE.BufferGeometryUtils.mergeBufferGeometries([tup, u1, u2]);
}
// "x y z" satırları; ayraç boşluk, sekme ya da noktalı virgül; virgül ondalık olabilir
function noktaOku(metin) {
  const out = [];
  String(metin || '').split(/\n/).forEach((satir, i) => {
    const s = satir.trim(); if (!s || s.startsWith('#')) return;
    let p = s.includes(';') ? s.split(';') : s.split(/\s+/);
    if (p.length < 3 && s.includes(',')) p = s.split(',');
    p = p.map(v => v.trim()).filter(Boolean).map(v => Number(v.replace(',', '.')));
    if (p.length < 2 || p.some(v => !isFinite(v))) throw new Error(`${i + 1}. satır okunamadı: “${s}”`);
    out.push(new THREE.Vector3(p[0], p[1], p[2] || 0));
  });
  return out;
}
function listeOku(metin, n, ad) { // "1 2 3 4" ya da "1-2"
  const out = [];
  String(metin || '').split(/\n/).forEach((satir, i) => {
    const s = satir.trim(); if (!s || s.startsWith('#')) return;
    const p = s.split(/[\s,;\-–]+/).filter(Boolean).map(Number);
    if (p.some(v => !Number.isInteger(v) || v < 1 || v > n)) throw new Error(`${ad} ${i + 1}. satırda 1 ile ${n} arasında nokta numarası olmalı: “${s}”`);
    out.push(p.map(v => v - 1));
  });
  return out;
}
function koseGeo(k) {
  const P = noktaOku(k.noktalar);
  if (k.mod === 'cubuk') {
    let bag = listeOku(k.baglar, P.length, 'Bağlar');
    if (!bag.length) bag = P.slice(1).map((_, i) => [i, i + 1]);
    const ciz = [];
    bag.forEach(b => { for (let i = 0; i < b.length - 1; i++) ciz.push([P[b[i]], P[b[i + 1]]]); });
    return boruGeo(ciz, Math.max(0.5, sayi(k.cap, 20) / 2));
  }
  if (k.mod === 'yuz') {
    const yz = listeOku(k.yuzler, P.length, 'Yüzler'), pos = [];
    if (!yz.length) throw new Error('Yüz listesi boş. Her satıra bir yüzün köşe numaralarını yazın, örneğin: 1 2 3 4');
    yz.forEach(f => { if (f.length < 3) throw new Error('Her yüzde en az 3 köşe olmalı'); for (let i = 1; i < f.length - 1; i++) [f[0], f[i], f[i + 1]].forEach(j => pos.push(P[j].x, P[j].y, P[j].z)); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return g;
  }
  if (P.length < 4) throw new Error('Dış kabuk için aynı düzlemde olmayan en az 4 nokta gerekir');
  const g = new THREE.ConvexGeometry(P);
  if (!g.attributes.position || g.attributes.position.count < 3) throw new Error('Noktalar aynı düzlemde; dış kabuk için yükseklik farkı gerekir');
  return g;
}
function denklemGeo(d) {
  const fx = (ad) => Ifade.derle(d[ad], d.tur === 'egri' ? ['t'] : ['u', 'v']);
  const X = fx('x'), Yf = fx('y'), Z = fx('z'), deg = a => Ifade.derle(d[a], [])();
  const kontrol = (q, m) => { if (![q.x, q.y, q.z].every(isFinite)) throw new Error(`${m} için sonuç sayı değil`); return q; };
  if (d.tur === 'egri') {
    const t0 = deg('t0'), t1 = deg('t1'), n = Math.max(2, Math.min(3000, Math.round(sayi(d.n, 200)))), pts = [];
    for (let i = 0; i < n; i++) { const t = t0 + (t1 - t0) * i / (n - 1); pts.push(kontrol(new THREE.Vector3(X(t), Yf(t), Z(t)), `t = ${fmt(t)}`)); }
    return egriBoru(pts, Math.max(0.5, sayi(d.cap, 10) / 2));
  }
  const u0 = deg('u0'), u1 = deg('u1'), v0 = deg('v0'), v1 = deg('v1');
  const nu = Math.max(2, Math.min(400, Math.round(sayi(d.nu, 48)))), nv = Math.max(2, Math.min(400, Math.round(sayi(d.nv, 24))));
  const pos = [], idx = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const u = u0 + (u1 - u0) * i / (nu - 1), v = v0 + (v1 - v0) * j / (nv - 1);
    const q = kontrol(new THREE.Vector3(X(u, v), Yf(u, v), Z(u, v)), `u = ${fmt(u)}, v = ${fmt(v)}`);
    pos.push(q.x, q.y, q.z);
  }
  for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) {
    const a = j * nu + i, b = a + 1, c = a + nu, e = c + 1;
    idx.push(a, b, e, a, e, c);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  return g;
}
function sekilGeo(s) {
  const yol = yolAl(s), O = ornekle(yol), is = s.islem;
  if (is.t === 'kalinlik') {
    if (O.pts.length < 3) throw new Error('Kalınlık vermek için en az 3 nokta gerekir');
    const sh = new THREE.Shape(O.pts.map(([x, y]) => new THREE.Vector2(x, y)));
    (yol.delikler || []).forEach(dy => { const D = ornekle(dy); if (D.pts.length >= 3) sh.holes.push(new THREE.Path(D.pts.map(([x, y]) => new THREE.Vector2(x, y)))); });
    const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.1, sayi(is.k, 100)), bevelEnabled: false, curveSegments: 1 });
    if (is.duzlem === 'on') g.rotateX(Math.PI / 2);
    if (is.duzlem === 'yan') { g.rotateX(Math.PI / 2); g.rotateZ(Math.PI / 2); }
    return g;
  }
  if (is.t === 'dondur') {
    if (O.pts.length < 2) throw new Error('Döndürmek için en az 2 nokta gerekir');
    const p2 = O.pts.map(([x, y]) => new THREE.Vector2(Math.abs(x), y));
    if (O.kapali) p2.push(p2[0].clone());
    const g = new THREE.LatheGeometry(p2, 64, 0, Math.max(1, Math.min(360, sayi(is.aci, 360))) * RAD);
    g.rotateX(Math.PI / 2);
    return g;
  }
  const v = O.pts.map(([x, y]) => duzlemNokta(x, y, is.duzlem));
  if (O.kapali) v.push(v[0].clone());
  return boruGeo(v.slice(1).map((p, i) => [v[i], p]), Math.max(0.5, sayi(is.cap, 20) / 2));
}
function geoKur(s) {
  const yontem = s.yontem || 'sekil';
  const anahtar = JSON.stringify([yontem, s.kalip, s.kp, s.kalip === 'serbest' ? s.yol : 0, s.islem, s.kose, s.denk]);
  if (onbellek.has(anahtar)) return onbellek.get(anahtar);
  if (onbellek.size > 300) onbellek.clear();
  let g = null, hata = '';
  try {
    g = yontem === 'kose' ? koseGeo(s.kose || {}) : yontem === 'denklem' ? denklemGeo(s.denk || {}) : sekilGeo(s);
  } catch (e) { g = null; hata = e.message || 'Çizilemedi'; }
  if (!g) g = new THREE.BoxGeometry(20, 20, 20);
  g.computeBoundingBox();
  const c = g.boundingBox.getCenter(new THREE.Vector3());
  g.translate(-c.x, -c.y, -c.z); g.computeBoundingBox(); g.computeVertexNormals();
  const sz = g.boundingBox.getSize(new THREE.Vector3());
  const yumusak = yontem === 'denklem' || (yontem === 'kose' && s.kose?.mod === 'cubuk') || (yontem === 'sekil' && s.islem?.t === 'boru');
  const sonuc = { g, yarim: [sz.x / 2, sz.y / 2, sz.z / 2], kenar: hata || yumusak ? null : new THREE.EdgesGeometry(g, 25), boyut: sz, hata };
  onbellek.set(anahtar, sonuc);
  return sonuc;
}

// ---------- Bağlantı (yüz ve nokta) ----------
const YUZ = { ust: 'üst', alt: 'alt', sag: 'sağ', sol: 'sol', on: 'ön', arka: 'arka' };
const KARSI = { ust: 'alt', alt: 'ust', sag: 'sol', sol: 'sag', on: 'arka', arka: 'on' };
const EKSEN_AD = { x: ['sol', 'sağ'], y: ['ön', 'arka'], z: ['alt', 'üst'] };
const YUZ_TANIM = {
  ust: { n: [0, 0, 1], u: 'x', v: 'y' }, alt: { n: [0, 0, -1], u: 'x', v: 'y' },
  sag: { n: [1, 0, 0], u: 'y', v: 'z' }, sol: { n: [-1, 0, 0], u: 'y', v: 'z' },
  arka: { n: [0, 1, 0], u: 'x', v: 'z' }, on: { n: [0, -1, 0], u: 'x', v: 'z' }
};
const EK = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
function yuzBilgi(h, yuz) {
  const t = YUZ_TANIM[yuz], ix = { x: 0, y: 1, z: 2 }, ni = t.n.findIndex(v => v !== 0), c = [0, 0, 0];
  c[ni] = t.n[ni] * h[ni];
  return { c: new THREE.Vector3(...c), n: new THREE.Vector3(...t.n), u: new THREE.Vector3(...EK[t.u]), v: new THREE.Vector3(...EK[t.v]), hu: h[ix[t.u]], hv: h[ix[t.v]] };
}

// ---------- Model ----------
function eskiyiCevir(p) { // 1. sürüm tarifleri (kutu, silindir, küre)
  if (p.islem || p.yontem) return p;
  const o = p.o || {};
  if (p.tip === 'kutu') return { id: p.id, ad: p.ad, kalip: 'dikdortgen', kp: { en: o.x, boy: o.y }, islem: { t: 'kalinlik', k: o.z, duzlem: 'yatay' }, b: p.b };
  if (p.tip === 'silindir') return { id: p.id, ad: p.ad, kalip: 'daire', kp: { cap: o.d }, islem: { t: 'kalinlik', k: o.z, duzlem: 'yatay' }, b: p.b };
  return { id: p.id, ad: p.ad, kalip: 'yarimdaire', kp: { cap: o.d }, islem: { t: 'dondur', aci: 360 }, b: p.b };
}
const ORNEK = [
  { id: 1, ad: 'Taban', kalip: 'dikdortgen', kp: { en: 3200, boy: 2400 }, islem: { t: 'kalinlik', k: 150, duzlem: 'yatay' }, b: { h: 'zemin', yuz: 'ust', p: [0, 0], k: [0, 0], ara: 0, don: 0, eg: 0 } },
  { id: 2, ad: 'Gövde', kalip: 'dikdortgen', kp: { en: 3000, boy: 2200 }, islem: { t: 'kalinlik', k: 2200, duzlem: 'yatay' }, b: { h: 1, yuz: 'ust', p: [0, 0], k: [0, 0], ara: 0, don: 0, eg: 0 } },
  { id: 3, ad: 'Çatı', kalip: 'ucgen', kp: { taban: 3400, yuk: 1000, tepe: 50 }, islem: { t: 'kalinlik', k: 2600, duzlem: 'on' }, b: { h: 2, yuz: 'ust', p: [0, 0], k: [0, 0], ara: 0, don: 0, eg: 0 } },
  { id: 4, ad: 'Kapı', kalip: 'kemer', kp: { en: 900, yuk: 1900 }, islem: { t: 'kalinlik', k: 60, duzlem: 'on' }, b: { h: 2, yuz: 'on', p: [0, -1], k: [-500, 0], ara: 0, don: 0, eg: 0 } },
  { id: 5, ad: 'Pencere', kalip: 'halka', kp: { dis: 700, ic: 560 }, islem: { t: 'kalinlik', k: 60, duzlem: 'on' }, b: { h: 2, yuz: 'on', p: [0, 0], k: [700, 200], ara: 0, don: 0, eg: 0 } },
  { id: 6, ad: 'Çardak kemeri', kalip: 'serbest', yol: { bas: [0, 0], kapali: false, adimlar: [G(1800, 90), Y(1600, 1800, -180), G(1800, 270)] }, islem: { t: 'boru', cap: 50, duzlem: 'on' }, b: { h: 'zemin', yuz: 'ust', p: [0, 0], k: [3000, 0], ara: 0, don: 0, eg: 0 } },
  { id: 7, ad: 'Saksı', kalip: 'serbest', yol: { bas: [0, 0], kapali: true, adimlar: [N(160, 0), E(230, 400, -15), N(210, 400), N(145, 25), N(0, 25)] }, islem: { t: 'dondur', aci: 360 }, b: { h: 'zemin', yuz: 'ust', p: [0, 0], k: [-2300, -1000], ara: 0, don: 0, eg: 0 } },
  { id: 8, ad: 'Su deposu', kalip: 'daire', kp: { cap: 1000 }, islem: { t: 'kalinlik', k: 1200, duzlem: 'yatay' }, b: { h: 'zemin', yuz: 'ust', p: [0, 0], k: [-2400, 800], ara: 0, don: 0, eg: 0 } },
  { id: 9, ad: 'Sarmal bitki desteği', yontem: 'denklem', denk: { ...DENK_EGRI, x: '70*cos(t)', y: '70*sin(t)', z: '40*t', t1: '8*pi', n: 320, cap: 10 }, b: { h: 7, yuz: 'ust', p: [0, 0], k: [0, 0], ara: -300, don: 0, eg: 0 } },
  { id: 10, ad: 'Basamak taşı', yontem: 'kose', kose: { noktalar: '0 0 0\n520 30 0\n500 380 0\n40 420 0\n50 50 110\n460 70 120\n440 340 115\n80 370 100', mod: 'kabuk', yuzler: '', baglar: '', cap: 20 }, b: { h: 'zemin', yuz: 'ust', p: [0, 0], k: [-500, -1650], ara: 0, don: 0, eg: 0 } }
];
const ANAHTAR = 'olcuyle3b-v2';
let parcalar = [], gecmis = [], secili = null, duzen = null;
try { const k = JSON.parse(localStorage.getItem(ANAHTAR) || 'null'); if (Array.isArray(k) && k.length) parcalar = k.map(eskiyiCevir); } catch (e) {}
if (!parcalar.length) parcalar = kopya(ORNEK);
const sakla = () => { try { localStorage.setItem(ANAHTAR, JSON.stringify(parcalar)); } catch (e) {} };
const yedekle = () => { gecmis.push(JSON.stringify(parcalar)); if (gecmis.length > 50) gecmis.shift(); };
const bul = id => parcalar.find(p => p.id === id);
const yarim = p => geoKur(p).yarim;
const altSoy = id => { const s = new Set([id]); let d = true; while (d) { d = false; parcalar.forEach(p => { if (!s.has(p.id) && s.has(p.b.h)) { s.add(p.id); d = true; } }); } return s; };

const dunya = {};
function matrisler() {
  for (const k in dunya) delete dunya[k];
  const kalan = [...parcalar]; let tur = 0;
  while (kalan.length && tur++ < 500) {
    for (let i = 0; i < kalan.length; i++) { const p = kalan[i]; if (p.b.h === 'zemin' || dunya[p.b.h]) { dunya[p.id] = hesapla(p); kalan.splice(i, 1); i--; } }
  }
}
function hesapla(p) {
  const b = p.b; let Mp, P, F;
  if (b.h === 'zemin') {
    Mp = new THREE.Matrix4(); F = { n: new THREE.Vector3(0, 0, 1), u: new THREE.Vector3(1, 0, 0) };
    P = new THREE.Vector3(sayi(b.k[0]), sayi(b.k[1]), sayi(b.ara));
  } else {
    const q = bul(b.h); Mp = dunya[q.id]; F = yuzBilgi(yarim(q), b.yuz);
    P = F.c.clone().addScaledVector(F.u, b.p[0] * F.hu + sayi(b.k[0])).addScaledVector(F.v, b.p[1] * F.hv + sayi(b.k[1])).addScaledVector(F.n, sayi(b.ara));
  }
  const Gy = yuzBilgi(yarim(p), b.h === 'zemin' ? 'alt' : KARSI[b.yuz]), pp = b.h === 'zemin' ? [0, 0] : b.p;
  const Q = Gy.c.clone().addScaledVector(Gy.u, pp[0] * Gy.hu).addScaledVector(Gy.v, pp[1] * Gy.hv);
  return Mp.clone()
    .multiply(new THREE.Matrix4().makeTranslation(P.x, P.y, P.z))
    .multiply(new THREE.Matrix4().makeRotationAxis(F.n.clone().normalize(), sayi(b.don) * RAD))
    .multiply(new THREE.Matrix4().makeRotationAxis(F.u.clone().normalize(), sayi(b.eg) * RAD))
    .multiply(new THREE.Matrix4().makeTranslation(-Q.x, -Q.y, -Q.z));
}

// ---------- Sahne ----------
const kap = $('sahne');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
kap.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 1, 400000);
camera.up.set(0, 0, 1);
const kontrol = new THREE.OrbitControls(camera, renderer.domElement);
kontrol.enableDamping = true;
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a80, 0.75));
const gunes = new THREE.DirectionalLight(0xffffff, 0.75); gunes.position.set(-1, -1.6, 2.4); scene.add(gunes);
const izg = new THREE.GridHelper(16000, 32, 0xb4b4ae, 0xdadad5); izg.rotation.x = Math.PI / 2; scene.add(izg);
const grup = new THREE.Group(); scene.add(grup);
const yardim = new THREE.Group(); scene.add(yardim);
const MAT = {
  normal: new THREE.MeshStandardMaterial({ color: 0xD8D5CC, roughness: 0.85, side: THREE.DoubleSide }),
  secili: new THREE.MeshStandardMaterial({ color: 0xD9A441, roughness: 0.7, side: THREE.DoubleSide }),
  hedef: new THREE.MeshStandardMaterial({ color: 0xB8B5AC, roughness: 0.85, side: THREE.DoubleSide }),
  hayal: new THREE.MeshStandardMaterial({ color: 0xD9A441, transparent: true, opacity: 0.55, roughness: 0.6, depthWrite: false, side: THREE.DoubleSide })
};
const KENAR = new THREE.LineBasicMaterial({ color: 0x1F2428 });
function bosalt(g, sil) { while (g.children.length) { const c = g.children.pop(); if (sil) c.traverse(o => { if (o.geometry) o.geometry.dispose(); }); } }

function ciz() {
  bosalt(grup, false); bosalt(yardim, true);
  matrisler();
  const hedefId = $('f-hedef').value === 'zemin' ? null : +$('f-hedef').value;
  parcalar.forEach(p => {
    if (!dunya[p.id]) return;
    const G3 = geoKur(p), o = new THREE.Group();
    o.add(new THREE.Mesh(G3.g, p.id === secili ? MAT.secili : p.id === hedefId ? MAT.hedef : MAT.normal));
    if (G3.kenar) o.add(new THREE.LineSegments(G3.kenar, KENAR));
    o.matrixAutoUpdate = false; o.matrix.copy(dunya[p.id]); grup.add(o);
  });
  if (duzen == null) { // eklenecek parçanın önizlemesi
    const y = formOku(); y.id = -1;
    if (y.b.h === 'zemin' || dunya[y.b.h]) {
      const G3 = geoKur(y), m = new THREE.Mesh(G3.g, MAT.hayal);
      m.matrixAutoUpdate = false; m.matrix.copy(hesapla(y)); m.renderOrder = 4; yardim.add(m);
    }
  }
  if (hedefId && dunya[hedefId]) { // hedef yüz ve nokta
    const q = bul(hedefId), F = yuzBilgi(yarim(q), fd.yuz);
    const plan = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(1, F.hu * 2), Math.max(1, F.hv * 2)), new THREE.MeshBasicMaterial({ color: 0xD9A441, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthTest: false }));
    plan.matrixAutoUpdate = false; plan.matrix.copy(dunya[q.id].clone().multiply(new THREE.Matrix4().makeBasis(F.u, F.v, F.n).setPosition(F.c))); plan.renderOrder = 2;
    const P = F.c.clone().addScaledVector(F.u, fd.p[0] * F.hu).addScaledVector(F.v, fd.p[1] * F.hv);
    const nok = new THREE.Mesh(new THREE.SphereGeometry(Math.max(6, Math.min(F.hu, F.hv) * 0.06), 16, 10), new THREE.MeshBasicMaterial({ color: 0x1F2428, depthTest: false }));
    nok.matrixAutoUpdate = false; nok.matrix.copy(dunya[q.id].clone().multiply(new THREE.Matrix4().makeTranslation(P.x, P.y, P.z))); nok.renderOrder = 3;
    yardim.add(plan, nok);
  }
  listele(); profilCiz();
  $('tarif').value = JSON.stringify(parcalar, null, 1);
  $('b-geri').disabled = !gecmis.length;
  sakla();
}
function sigdir() {
  const kutu = new THREE.Box3().setFromObject(grup);
  if (kutu.isEmpty()) kutu.set(new THREE.Vector3(-500, -500, 0), new THREE.Vector3(500, 500, 500));
  const c = kutu.getCenter(new THREE.Vector3()), r = Math.max(200, kutu.getSize(new THREE.Vector3()).length() / 2);
  const d = r / Math.sin(camera.fov * Math.PI / 360) * 1.05;
  kontrol.target.copy(c); camera.position.copy(c).addScaledVector(new THREE.Vector3(0.55, -0.68, 0.48).normalize(), d);
  camera.near = d / 200; camera.far = d * 20; camera.updateProjectionMatrix();
}
function boyut() { const w = kap.clientWidth, h = kap.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
new ResizeObserver(boyut).observe(kap);
(function dongu() { kontrol.update(); renderer.render(scene, camera); requestAnimationFrame(dongu); })();

// ---------- Adım listesi ----------
function sekilMetni(p) {
  if (p.yontem === 'kose') {
    let n = 0; try { n = noktaOku(p.kose.noktalar).length; } catch (e) {}
    return `${n} köşe, ` + ({ kabuk: 'dış kabuk', yuz: 'elle yüzler', cubuk: `Ø${fmt(sayi(p.kose.cap))} çubuklar` }[p.kose.mod] || '');
  }
  if (p.yontem === 'denklem') return p.denk.tur === 'egri' ? `Denklem eğrisi, Ø${fmt(sayi(p.denk.cap))} boru` : 'Denklem yüzeyi';
  const k = { ...varsayilanKp(p.kalip), ...p.kp }, is = p.islem;
  let s = p.kalip === 'serbest' ? `${(p.yol.adimlar || []).length} adımlı yol` : p.kalip === 'denklem' ? 'Denklem eğrisi' :
    KALIP[p.kalip].ad + ' ' + (KALIP[p.kalip].p || []).map(([a]) => fmt(sayi(k[a]))).join(' × ');
  s += is.t === 'kalinlik' ? `, ${fmt(sayi(is.k))} kalınlık` : is.t === 'dondur' ? `, ${fmt(sayi(is.aci))}° döndürülmüş` : `, Ø${fmt(sayi(is.cap))} boru`;
  return s;
}
function noktaAdi(yuz, p) {
  const t = YUZ_TANIM[yuz], a = [];
  if (p[1]) a.push(EKSEN_AD[t.v][p[1] > 0 ? 1 : 0]);
  if (p[0]) a.push(EKSEN_AD[t.u][p[0] > 0 ? 1 : 0]);
  return a.length ? a.join(' ') + (a.length === 2 ? ' köşe' : ' kenar') : 'orta';
}
function baglantiMetni(p) {
  const b = p.b, ek = [];
  if (sayi(b.k[0]) || sayi(b.k[1])) ek.push(`kaydır ${fmt(sayi(b.k[0]))}, ${fmt(sayi(b.k[1]))}`);
  if (sayi(b.ara)) ek.push(`${fmt(sayi(b.ara))} uzak`);
  if (sayi(b.don)) ek.push(`${fmt(sayi(b.don))}° döndür`);
  if (sayi(b.eg)) ek.push(`${fmt(sayi(b.eg))}° eğ`);
  return [b.h === 'zemin' ? 'Zemine' : `${bul(b.h)?.ad || '?'}, ${YUZ[b.yuz]} yüz, ${noktaAdi(b.yuz, b.p)}`, ...ek].join(', ');
}
function listele() {
  $('adimlar').innerHTML = parcalar.map((p, i) => `<li data-id="${p.id}" class="${p.id === secili ? 'secili' : ''}" tabindex="0">
    <span class="no">${i + 1}</span><span><span class="ad">${esc(p.ad)}</span><br><span class="det">${esc(baglantiMetni(p))}</span></span>
    <span class="tip">${esc(sekilMetni(p))}</span></li>`).join('') || '<li><span></span><span class="det">Henüz parça yok. Formla ilk parçayı zemine ekleyin.</span><span></span></li>';
}
$('adimlar').addEventListener('click', e => { const li = e.target.closest('li[data-id]'); if (li) duzenle(+li.dataset.id); });
$('adimlar').addEventListener('keydown', e => { if (e.key === 'Enter') { const li = e.target.closest('li[data-id]'); if (li) duzenle(+li.dataset.id); } });

// ---------- Form durumu ----------
const fd = { yontem: 'sekil', kalip: 'dikdortgen', kp: varsayilanKp('dikdortgen'), yol: { bas: [0, 0], kapali: true, adimlar: [G(1000, 0), G(600, 90), G(1000, 180)] }, islem: { t: 'kalinlik', k: 200, duzlem: 'yatay', aci: 360, cap: 30 }, kose: { ...KOSE_VARS }, denk: { ...DENK_YUZEY }, yuz: 'ust', p: [0, 0] };
function formOku() {
  const n = id => sayi($(id).value), hv = $('f-hedef').value;
  const sekil = fd.yontem === 'kose' ? { yontem: 'kose', kose: { ...fd.kose } } : fd.yontem === 'denklem' ? { yontem: 'denklem', denk: { ...fd.denk } }
    : { kalip: fd.kalip, kp: { ...fd.kp }, ...(fd.kalip === 'serbest' ? { yol: kopya(fd.yol) } : {}), islem: { ...fd.islem } };
  return { ad: $('f-ad').value.trim() || `Parça ${parcalar.length + 1}`, ...sekil,
    b: { h: hv === 'zemin' ? 'zemin' : +hv, yuz: fd.yuz, p: [...fd.p], k: [n('f-u'), n('f-v')], ara: n('f-ara'), don: n('f-don'), eg: n('f-eg') } };
}
const btn = (k, ad, on, attr = 'data-k') => `<button type="button" ${attr}="${esc(k)}" aria-pressed="${on}">${esc(ad)}</button>`;

function hazirCiz() { $('f-hazir').innerHTML = Object.keys(HAZIR).map(k => btn(k, k, false)).join(''); }
function kalipCiz() {
  $('f-kalip').innerHTML = Object.entries(KALIP).map(([k, v]) => `<option value="${k}"${k === fd.kalip ? ' selected' : ''}>${esc(v.ad)}</option>`).join('');
  const serbest = fd.kalip === 'serbest';
  $('kalip-kap').hidden = serbest; $('yol-kap').hidden = !serbest;
  if (!serbest) {
    const k = { ...varsayilanKp(fd.kalip), ...fd.kp };
    $('f-kp').classList.toggle('genis', fd.kalip === 'denklem');
    $('f-kp').innerHTML = KALIP[fd.kalip].p.map(([a, ad, , tur]) => {
      const alan = tur === 'metin' ? `<input id="kp-${a}" data-kp="${a}" data-ham="1" type="text" spellcheck="false" autocapitalize="off" value="${esc(k[a])}">`
        : tur && typeof tur === 'object' ? `<select id="kp-${a}" data-kp="${a}" data-ham="1">${Object.entries(tur).map(([v, t]) => `<option value="${v}"${v === k[a] ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`
        : `<input id="kp-${a}" data-kp="${a}" type="number" step="1" inputmode="decimal" value="${sayi(k[a])}">`;
      return `<div${tur === 'metin' ? ' class="tam"' : ''}><label class="s" for="kp-${a}">${esc(ad)}</label>${alan}</div>`;
    }).join('');
  } else yolCiz();
}
function yolCiz() {
  const y = fd.yol;
  $('f-bx').value = y.bas[0]; $('f-by').value = y.bas[1]; $('f-kapali').checked = !!y.kapali;
  $('f-yol').innerHTML = y.adimlar.map((s, i) => {
    const goreli = s.m === 'goreli';
    const la = goreli ? 'boy' : 'x', lb = goreli ? 'açı°' : 'y';
    const c = s.t === 'yay' ? `<label>kavis°<input data-i="${i}" data-f="c" type="number" step="15" value="${sayi(s.c)}" title="Artı: sola dönerek, eksi: sağa dönerek"></label>` :
      s.t === 'egri' ? `<label>çekim<input data-i="${i}" data-f="c" type="number" step="10" value="${sayi(s.c)}" title="Artı: sola, eksi: sağa doğru bükülür"></label>` : '<span></span>';
    return `<div class="u-adim"><span class="no">${i + 1}</span>
      <select data-i="${i}" data-f="t" aria-label="${i + 1}. adımın gidiş biçimi"><option value="duz"${s.t === 'duz' ? ' selected' : ''}>Düz</option><option value="yay"${s.t === 'yay' ? ' selected' : ''}>Yay</option><option value="egri"${s.t === 'egri' ? ' selected' : ''}>Eğri</option></select>
      <select data-i="${i}" data-f="m" aria-label="${i + 1}. adımın hedef türü"><option value="nokta"${!goreli ? ' selected' : ''}>Noktaya</option><option value="goreli"${goreli ? ' selected' : ''}>Boy ve açı</option></select>
      <label>${la}<input data-i="${i}" data-f="a" type="number" step="10" value="${sayi(s.a)}"></label>
      <label>${lb}<input data-i="${i}" data-f="b" type="number" step="${goreli ? 15 : 10}" value="${sayi(s.b)}"></label>
      ${c}<button type="button" data-sil="${i}" aria-label="${i + 1}. adımı sil">×</button></div>`;
  }).join('');
}
function islemCiz() {
  const is = fd.islem;
  $('f-islem').innerHTML = Object.entries(ISLEM_AD).map(([k, v]) => btn(k, v, k === is.t)).join('');
  $('f-duzlem').innerHTML = Object.entries(DUZLEM_AD).map(([k, v]) => btn(k, v, k === (is.duzlem || 'yatay'))).join('');
  $('duzlem-kap').hidden = is.t === 'dondur';
  $('k-kap').hidden = is.t !== 'kalinlik'; $('aci-kap').hidden = is.t !== 'dondur'; $('cap-kap').hidden = is.t !== 'boru';
  $('f-k').value = sayi(is.k, 200); $('f-aci').value = sayi(is.aci, 360); $('f-cap').value = sayi(is.cap, 30);
  $('islem-not').textContent = is.t === 'kalinlik' ? 'Şekil, seçilen düzlemde çizilip dik yönde kalınlık kadar uzatılır. Açık yol kendiliğinden kapatılır.'
    : is.t === 'dondur' ? 'Şekil, düşey eksen (x = 0 çizgisi) etrafında döndürülür. Yatay koordinat yarıçap, düşey koordinat yükseklik olur.'
    : 'Yol boyunca verilen çapta bir boru çekilir. Çubuk, kafes ve çerçeve için uygundur.';
}
function yuzCiz() {
  const zemin = $('f-hedef').value === 'zemin';
  $('yuz-kap').hidden = zemin;
  $('f-yuz').innerHTML = Object.entries(YUZ).map(([k, v]) => btn(k, v, k === fd.yuz)).join('');
  const t = YUZ_TANIM[fd.yuz], u = EKSEN_AD[t.u], v = EKSEN_AD[t.v], h = [];
  for (const pv of [1, 0, -1]) for (const pu of [-1, 0, 1]) {
    const ad = [pv ? v[pv > 0 ? 1 : 0] : '', pu ? u[pu > 0 ? 1 : 0] : ''].filter(Boolean).join(' ') || 'orta';
    h.push(btn(`${pu},${pv}`, ad, pu === fd.p[0] && pv === fd.p[1], 'data-p'));
  }
  $('f-nokta').innerHTML = h.join('');
  const YON = { x: 'Sağa kaydır', y: 'Arkaya kaydır', z: 'Yukarı kaydır' };
  $('l-u').textContent = zemin ? YON.x : YON[t.u];
  $('l-v').textContent = zemin ? YON.y : YON[t.v];
}
function hedefCiz() {
  const yasak = duzen != null ? altSoy(duzen) : new Set(), once = $('f-hedef').value;
  $('f-hedef').innerHTML = '<option value="zemin">Zemin</option>' + parcalar.filter(p => !yasak.has(p.id)).map(p => `<option value="${p.id}">${esc(p.ad)}</option>`).join('');
  if ([...$('f-hedef').options].some(o => o.value === once)) $('f-hedef').value = once;
}
function yontemCiz() {
  $('f-yontem').innerHTML = Object.entries(YONTEM_AD).map(([k, v]) => btn(k, v, k === fd.yontem)).join('');
  $('sekil-kap').hidden = fd.yontem !== 'sekil'; $('bicim-kap').hidden = fd.yontem !== 'sekil';
  $('kose-kap').hidden = fd.yontem !== 'kose'; $('denk-kap').hidden = fd.yontem !== 'denklem';
  $('baglanti-baslik').textContent = fd.yontem === 'sekil' ? '3. Bağlantı' : '2. Bağlantı';
  if (fd.yontem === 'kose') koseCiz();
  if (fd.yontem === 'denklem') denkCiz();
}
function koseCiz() {
  const k = fd.kose;
  $('k-noktalar').value = k.noktalar; $('k-yuzler').value = k.yuzler || ''; $('k-baglar').value = k.baglar || ''; $('k-cap').value = sayi(k.cap, 20);
  $('k-mod').innerHTML = [['kabuk', 'Dış kabuk'], ['yuz', 'Yüzleri ben yazarım'], ['cubuk', 'Çubuklar']].map(([a, b]) => btn(a, b, a === k.mod)).join('');
  $('k-yuz-kap').hidden = k.mod !== 'yuz'; $('k-bag-kap').hidden = k.mod !== 'cubuk';
  $('k-mod-not').textContent = k.mod === 'kabuk' ? 'Noktaları dıştan saran en küçük kapalı cisim kendiliğinden oluşturulur. İçe dönük (girintili) cisimler için yüzleri elle yazın.'
    : k.mod === 'yuz' ? 'Her satıra bir yüzün köşe numaralarını, cismin dışından bakınca saat yönünün tersine yazın. Örnek: 1 2 3 4'
    : 'Her satır iki noktayı birleştiren bir çubuktur (örnek: 1-2). Boş bırakırsanız noktalar sırayla birleştirilir.';
}
function denkCiz() {
  const d = fd.denk, egri = d.tur === 'egri', dg = egri ? 't' : 'u,v';
  $('d-tur').innerHTML = [['yuzey', 'Yüzey x(u,v), y(u,v), z(u,v)'], ['egri', 'Eğri x(t), y(t), z(t)']].map(([a, b]) => btn(a, b, a === d.tur)).join('');
  ['x', 'y', 'z'].forEach(a => { $('d-' + a).value = d[a]; $('l-d' + a).textContent = `${a}(${dg}) =`; });
  ['u0', 'u1', 'v0', 'v1', 't0', 't1'].forEach(a => $('d-' + a).value = d[a]);
  ['nu', 'nv', 'n', 'cap'].forEach(a => $('d-' + a).value = sayi(d[a]));
  $('d-yuzey-kap').hidden = egri; $('d-egri-kap').hidden = !egri;
}
// 2B şekil önizlemesi
function olcuYaz() {
  const G3 = geoKur(formOku()), not = $('f-olcu-not');
  not.classList.toggle('u-hata', !!G3.hata);
  not.textContent = G3.hata ? `Çizilemedi: ${G3.hata}` : `3B dış ölçüler: ${fmt(G3.boyut.x)} × ${fmt(G3.boyut.y)} × ${fmt(G3.boyut.z)} mm (en × derinlik × yükseklik)`;
  if (fd.yontem === 'kose') { let n = 0; try { n = noktaOku(fd.kose.noktalar).length; } catch (e) {} $('k-bilgi').textContent = `${n} nokta okundu.`; }
}
function profilCiz() {
  olcuYaz();
  if (fd.yontem !== 'sekil') { $('f-profil').hidden = true; return; }
  let yol; try { yol = yolAl({ kalip: fd.kalip, kp: fd.kp, yol: fd.yol }); } catch (e) { $('f-profil').hidden = true; return; }
  $('f-profil').hidden = false;
  const O = ornekle(yol), D = (yol.delikler || []).map(ornekle);
  const tum = [...O.pts, ...D.flatMap(d => d.pts), [0, 0]];
  let x0 = Math.min(...tum.map(p => p[0])), x1 = Math.max(...tum.map(p => p[0])), y0 = Math.min(...tum.map(p => p[1])), y1 = Math.max(...tum.map(p => p[1]));
  const w = Math.max(x1 - x0, 1), h = Math.max(y1 - y0, 1), pad = Math.max(w, h) * 0.12;
  x0 -= pad; y0 -= pad; const W = w + 2 * pad, H = h + 2 * pad, k = Math.max(W, H) / 100;
  const P = ([x, y]) => `${(x).toFixed(2)},${(-y).toFixed(2)}`;
  const yolS = pts => pts.map((p, i) => (i ? 'L' : 'M') + P(p)).join(' ');
  const kapali = O.kapali || fd.islem.t === 'kalinlik';
  let svg = `<svg viewBox="${x0} ${-(y0 + H)} ${W} ${H}" role="img" aria-label="Şeklin üstten görünümü">`;
  svg += `<line x1="${x0}" y1="0" x2="${x0 + W}" y2="0" class="eksen"/><line x1="0" y1="${-y0}" x2="0" y2="${-(y0 + H)}" class="eksen"/>`;
  if (O.pts.length) svg += `<path d="${yolS(O.pts)}${kapali ? ' Z' : ''} ${D.map(d => yolS(d.pts) + ' Z').join(' ')}" class="${kapali ? 'dolu' : 'acik'}" fill-rule="evenodd"/>`;
  if (fd.kalip === 'serbest') O.uclar.forEach((p, i) => {
    svg += `<circle cx="${p[0]}" cy="${-p[1]}" r="${k * 1.4}" class="nokta"/><text x="${p[0] + k * 2}" y="${-p[1] - k * 2}" font-size="${k * 5.5}">${i === 0 ? 'B' : i}</text>`;
  });
  $('f-profil').innerHTML = svg + '</svg>';
}

function formYukle(p) {
  fd.yontem = p.yontem || 'sekil';
  if (fd.yontem === 'kose') fd.kose = { ...KOSE_VARS, ...p.kose };
  else if (fd.yontem === 'denklem') fd.denk = { ...DENK_YUZEY, ...p.denk };
  else {
    fd.kalip = p.kalip; fd.kp = { ...varsayilanKp(p.kalip), ...(p.kp || {}) };
    try { fd.yol = p.yol ? kopya(p.yol) : (p.kalip !== 'serbest' ? kopya(yolAl(p)) : fd.yol); } catch (e) { fd.yol = { bas: [0, 0], kapali: true, adimlar: [] }; }
    delete fd.yol.delikler;
    fd.islem = { k: 200, duzlem: 'yatay', aci: 360, cap: 30, ...p.islem };
  }
  yontemCiz(); kalipCiz(); islemCiz();
}
function formSifirla(tut) {
  duzen = null; secili = null;
  $('f-baslik').textContent = 'Yeni parça'; $('b-kaydet').textContent = 'Ekle';
  $('b-vazgec').hidden = true; $('b-sil').hidden = true; $('b-stl-parca').hidden = true; $('f-not').textContent = '';
  $('f-ad').value = ''; ['f-u', 'f-v', 'f-ara', 'f-don', 'f-eg'].forEach(i => $(i).value = 0);
  hedefCiz();
  if (parcalar.length) $('f-hedef').value = String(parcalar[parcalar.length - 1].id);
  fd.yuz = 'ust'; fd.p = [0, 0];
  if (!tut) formYukle({ kalip: 'dikdortgen', kp: varsayilanKp('dikdortgen'), islem: { t: 'kalinlik', k: 200, duzlem: 'yatay' } });
  else { kalipCiz(); islemCiz(); }
  yuzCiz(); ciz();
}
function duzenle(id) {
  const p = bul(id); if (!p) return;
  duzen = id; secili = id; duzenOncesi = JSON.stringify(parcalar);
  $('f-baslik').textContent = `Düzenle: ${p.ad}`; $('b-kaydet').textContent = 'Güncelle';
  $('b-vazgec').hidden = false; $('b-sil').hidden = false; $('b-stl-parca').hidden = false;
  const n = altSoy(id).size - 1; $('b-sil').textContent = n ? `Sil (+${n} bağlı parça)` : 'Sil';
  $('f-ad').value = p.ad; formYukle(p);
  fd.yuz = p.b.yuz || 'ust'; fd.p = [...(p.b.p || [0, 0])];
  hedefCiz(); $('f-hedef').value = String(p.b.h);
  $('f-u').value = p.b.k[0]; $('f-v').value = p.b.k[1]; $('f-ara').value = p.b.ara; $('f-don').value = p.b.don; $('f-eg').value = p.b.eg;
  yuzCiz(); ciz();
  $('form').scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
function onizle() {
  if (duzen != null) {
    const p = bul(duzen), y = formOku();
    if (y.b.h !== 'zemin' && altSoy(duzen).has(y.b.h)) return;
    Object.keys(p).forEach(k => { if (k !== 'id') delete p[k]; }); Object.assign(p, y);
  }
  ciz();
}

// ---------- Olaylar ----------
$('f-hazir').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const h = kopya(HAZIR[b.dataset.k]); formYukle(h);
  if (!$('f-ad').value.trim() || duzen == null) $('f-ad').value = $('f-ad').value.trim() || b.dataset.k;
  onizle();
});
$('f-kalip').addEventListener('change', e => {
  const k = e.target.value;
  if (k === 'serbest' && fd.kalip !== 'serbest') { try { fd.yol = kopya(yolAl({ kalip: fd.kalip, kp: fd.kp })); } catch (e) {} delete fd.yol.delikler; }
  fd.kalip = k; if (k !== 'serbest') fd.kp = varsayilanKp(k);
  kalipCiz(); onizle();
});
$('f-kp').addEventListener('input', e => { const a = e.target.dataset.kp; if (a) { fd.kp[a] = e.target.dataset.ham ? e.target.value : sayi(e.target.value); onizle(); } });
$('b-noktalara').addEventListener('click', () => {
  let y; try { y = kopya(yolAl({ kalip: fd.kalip, kp: fd.kp })); } catch (e) { $('f-not').textContent = `Kalıp çizilemedi: ${e.message}`; return; }
  const del = (y.delikler || []).length; delete y.delikler;
  fd.yol = y; fd.kalip = 'serbest'; kalipCiz(); onizle();
  $('f-not').textContent = del ? 'Kalıp noktalara çevrildi. Kalıptaki delik serbest yolda korunmaz.' : 'Kalıp noktalara çevrildi; adımları düzenleyebilirsiniz.';
});
$('f-yol').addEventListener('input', e => {
  const i = e.target.dataset.i, f = e.target.dataset.f; if (i == null) return;
  fd.yol.adimlar[+i][f] = f === 't' || f === 'm' ? e.target.value : sayi(e.target.value);
  if (f === 't' || f === 'm') { if (f === 'm') donustur(+i, e.target.value); yolCiz(); }
  onizle();
});
// Hedef türü değişince adımın vardığı nokta aynı kalsın
function donustur(i, yeni) {
  const s = fd.yol.adimlar[i], onceki = ornekleUc(i - 1), son = ornekleUcTek(i, yeni === 'nokta' ? 'goreli' : 'nokta');
  if (yeni === 'nokta') { s.a = +son[0].toFixed(2); s.b = +son[1].toFixed(2); }
  else { s.a = +Math.hypot(son[0] - onceki[0], son[1] - onceki[1]).toFixed(2); s.b = +(Math.atan2(son[1] - onceki[1], son[0] - onceki[0]) / RAD).toFixed(2); }
}
function ornekleUc(i) { return ornekle({ bas: fd.yol.bas, adimlar: fd.yol.adimlar.slice(0, i + 1) }).uclar[i + 1]; }
function ornekleUcTek(i, eskiMod) { const a = kopya(fd.yol.adimlar.slice(0, i + 1)); a[i].m = eskiMod; return ornekle({ bas: fd.yol.bas, adimlar: a }).uclar[i + 1]; }
$('f-yol').addEventListener('click', e => { const b = e.target.closest('button[data-sil]'); if (!b) return; fd.yol.adimlar.splice(+b.dataset.sil, 1); yolCiz(); onizle(); });
$('b-adim').addEventListener('click', () => { fd.yol.adimlar.push(G(500, 0)); yolCiz(); onizle(); const s = $('f-yol').querySelectorAll('.u-adim'); s[s.length - 1]?.querySelector('input')?.focus(); });
['f-bx', 'f-by'].forEach((id, j) => $(id).addEventListener('input', e => { fd.yol.bas[j] = sayi(e.target.value); onizle(); }));
$('f-kapali').addEventListener('change', e => { fd.yol.kapali = e.target.checked; onizle(); });
$('f-islem').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; fd.islem.t = b.dataset.k; islemCiz(); onizle(); });
$('f-duzlem').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; fd.islem.duzlem = b.dataset.k; islemCiz(); onizle(); });
[['f-k', 'k'], ['f-aci', 'aci'], ['f-cap', 'cap']].forEach(([id, a]) => $(id).addEventListener('input', e => { fd.islem[a] = sayi(e.target.value); onizle(); }));
$('f-yontem').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; fd.yontem = b.dataset.k; yontemCiz(); onizle(); });
$('k-mod').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; fd.kose.mod = b.dataset.k; koseCiz(); onizle(); });
[['k-noktalar', 'noktalar'], ['k-yuzler', 'yuzler'], ['k-baglar', 'baglar']].forEach(([id, a]) => $(id).addEventListener('input', e => { fd.kose[a] = e.target.value; onizle(); }));
$('k-cap').addEventListener('input', e => { fd.kose.cap = sayi(e.target.value, 20); onizle(); });
$('d-tur').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; fd.denk.tur = b.dataset.k; if (b.dataset.k === 'egri' && /\b[uv]\b/.test(fd.denk.x + fd.denk.y + fd.denk.z)) Object.assign(fd.denk, { x: DENK_EGRI.x, y: DENK_EGRI.y, z: DENK_EGRI.z }); if (b.dataset.k === 'yuzey' && /\bt\b/.test(fd.denk.x + fd.denk.y + fd.denk.z)) Object.assign(fd.denk, { x: DENK_YUZEY.x, y: DENK_YUZEY.y, z: DENK_YUZEY.z }); denkCiz(); onizle(); });
['x', 'y', 'z', 'u0', 'u1', 'v0', 'v1', 't0', 't1'].forEach(a => $('d-' + a).addEventListener('input', e => { fd.denk[a] = e.target.value; onizle(); }));
['nu', 'nv', 'n', 'cap'].forEach(a => $('d-' + a).addEventListener('input', e => { fd.denk[a] = sayi(e.target.value); onizle(); }));
$('f-yuz').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; fd.yuz = b.dataset.k; yuzCiz(); onizle(); });
$('f-nokta').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; fd.p = b.dataset.p.split(',').map(Number); yuzCiz(); onizle(); });
$('f-hedef').addEventListener('change', () => { yuzCiz(); onizle(); });
['f-ad', 'f-u', 'f-v', 'f-ara', 'f-don', 'f-eg'].forEach(id => $(id).addEventListener('input', onizle));

let duzenOncesi = null;
$('form').addEventListener('submit', e => {
  e.preventDefault();
  const y = formOku();
  if (duzen != null) {
    if (duzenOncesi) { gecmis.push(duzenOncesi); duzenOncesi = null; }
    const p = bul(duzen); Object.keys(p).forEach(k => { if (k !== 'id') delete p[k]; }); Object.assign(p, y);
    formSifirla(); $('f-not').textContent = `${y.ad} güncellendi.`;
  } else {
    yedekle();
    parcalar.push({ id: Math.max(0, ...parcalar.map(p => p.id)) + 1, ...y });
    formSifirla(true); $('f-not').textContent = `${y.ad} eklendi. Sıradaki parça varsayılan olarak buna bağlanır.`;
    if (parcalar.length === 1) sigdir();
  }
});
$('b-vazgec').addEventListener('click', () => { if (duzenOncesi) { parcalar = JSON.parse(duzenOncesi); duzenOncesi = null; } formSifirla(); });
$('b-sil').addEventListener('click', () => {
  if (duzen == null) return;
  if (duzenOncesi) { gecmis.push(duzenOncesi); duzenOncesi = null; } else yedekle();
  const s = altSoy(duzen), ad = bul(duzen).ad;
  parcalar = parcalar.filter(p => !s.has(p.id));
  formSifirla(); $('f-not').textContent = `${ad}${s.size > 1 ? ` ve ona bağlı ${s.size - 1} parça` : ''} silindi. Geri al ile döndürebilirsiniz.`;
});
$('b-geri').addEventListener('click', () => { if (!gecmis.length) return; parcalar = JSON.parse(gecmis.pop()); duzenOncesi = null; formSifirla(); $('f-not').textContent = 'Son değişiklik geri alındı.'; });
$('b-sigdir').addEventListener('click', sigdir);
$('b-kopya').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('tarif').value); $('tarif-not').textContent = 'Tarif panoya kopyalandı.'; } catch (e) { $('tarif').select(); $('tarif-not').textContent = 'Kopyalanamadı; metin seçildi, Ctrl+C ile kopyalayın.'; } });
$('b-yukle').addEventListener('click', () => {
  try {
    const v = JSON.parse($('tarif').value);
    if (!Array.isArray(v) || !v.every(p => p && p.id != null && p.b)) throw new Error();
    const c = v.map(eskiyiCevir);
    if (!c.every(p => p.yontem === 'kose' ? p.kose && typeof p.kose.noktalar === 'string' : p.yontem === 'denklem' ? p.denk && p.denk.x != null
      : KALIP[p.kalip] && p.islem && (p.kalip !== 'serbest' || (p.yol && Array.isArray(p.yol.adimlar))))) throw new Error();
    yedekle(); parcalar = c; formSifirla(); sigdir(); $('tarif-not').textContent = `${v.length} parça yüklendi.`;
  } catch (e) { $('tarif-not').textContent = 'Tarif okunamadı. Metnin, kopyaladığınız biçimde tam olduğundan emin olun.'; }
});
$('b-temizle').addEventListener('click', () => { yedekle(); parcalar = []; formSifirla(); $('tarif-not').textContent = 'Boş sayfa açıldı. Geri al ile önceki modele dönebilirsiniz.'; });
$('b-ornek').addEventListener('click', () => { yedekle(); parcalar = kopya(ORNEK); formSifirla(); sigdir(); $('tarif-not').textContent = 'Örnek model yüklendi. Geri al ile önceki modele dönebilirsiniz.'; });

// ---------- STL çıktısı ----------
const dosyaAdi = ad => (String(ad || 'parca').toLocaleLowerCase('tr-TR').replace(/[çğıöşü]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' }[c]))
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'parca') + '.stl';
function stlIndir(liste, ad) {
  matrisler();
  const ucgen = [];
  liste.forEach(p => {
    const M = dunya[p.id]; if (!M) return;
    const g = geoKur(p).g, pos = g.attributes.position, ix = g.index, n = ix ? ix.count : pos.count;
    const yuv = x => Math.round(x * 1e4) / 1e4; // dikişlerde çakışan noktalar birebir aynı olsun
    const v = i => { const q = new THREE.Vector3().fromBufferAttribute(pos, ix ? ix.getX(i) : i).applyMatrix4(M); return q.set(yuv(q.x), yuv(q.y), yuv(q.z)); };
    const parca = []; let hacim = 0;
    for (let i = 0; i + 2 < n; i += 3) {
      const a = v(i), b = v(i + 1), c = v(i + 2);
      if (b.clone().sub(a).cross(c.clone().sub(a)).lengthSq() < 1e-10) continue; // alansız üçgen (eksen üstü) atlanır
      parca.push([a, b, c]); hacim += a.dot(b.clone().cross(c));
    }
    if (hacim < 0) parca.forEach(t => t.reverse()); // yüzler dışa baksın
    ucgen.push(...parca);
  });
  if (!ucgen.length) return 0;
  const buf = new ArrayBuffer(84 + 50 * ucgen.length), dv = new DataView(buf);
  const bas = 'Olcuyle 3B - mehmethilmitutumlu.com - mm';
  for (let i = 0; i < 80; i++) dv.setUint8(i, i < bas.length ? bas.charCodeAt(i) : 32);
  dv.setUint32(80, ucgen.length, true);
  let o = 84;
  ucgen.forEach(([a, b, c]) => {
    const nrm = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    [nrm, a, b, c].forEach(w => { dv.setFloat32(o, w.x, true); dv.setFloat32(o + 4, w.y, true); dv.setFloat32(o + 8, w.z, true); o += 12; });
    dv.setUint16(o, 0, true); o += 2;
  });
  const url = URL.createObjectURL(new Blob([buf], { type: 'model/stl' }));
  const a = document.createElement('a'); a.href = url; a.download = ad;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return ucgen.length;
}
$('b-stl').addEventListener('click', () => {
  const n = stlIndir(parcalar, 'olcuyle3b-model.stl');
  $('f-not').textContent = n ? `Bütün model STL olarak indirildi (${n.toLocaleString('tr-TR')} üçgen, mm).` : 'İndirilecek parça yok.';
});
$('b-stl-parca').addEventListener('click', () => {
  const p = bul(duzen); if (!p) return;
  const n = stlIndir([p], dosyaAdi(p.ad));
  $('f-not').textContent = n ? `${p.ad} STL olarak indirildi (${n.toLocaleString('tr-TR')} üçgen, mm).` : 'Parça indirilemedi.';
});

// ---------- Tam sayfa ----------
function tamSayfa(ac) {
  document.body.classList.toggle('uc3b-tam', ac);
  $('b-tam').textContent = ac ? 'Sayfaya dön' : 'Tam sayfa';
  $('b-tam').setAttribute('aria-pressed', String(ac));
  try { localStorage.setItem('olcuyle3b-tam', ac ? '1' : ''); } catch (e) {}
  requestAnimationFrame(() => { boyut(); });
}
$('b-tam').addEventListener('click', () => tamSayfa(!document.body.classList.contains('uc3b-tam')));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('uc3b-tam')) tamSayfa(false); });

hazirCiz();
formSifirla();
try { if (localStorage.getItem('olcuyle3b-tam')) tamSayfa(true); } catch (e) {}
boyut(); sigdir();
}
