/* Ölçüyle 3B: parçayı ölçüyle tanımla, yüzüne bağla. three.js r128 ile çizilir. */
{
const $ = id => document.getElementById(id);
if (!window.THREE || !THREE.OrbitControls) { const k = document.getElementById('sahne'); if (k) k.insertAdjacentHTML('beforeend', '<p class="u-ipucu">3B görüntüleyici yüklenemedi. Sayfayı yenileyin.</p>'); throw new Error('three.js yüklenemedi'); }
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = n => (Math.round(n * 10) / 10).toLocaleString('tr-TR');

// ---------- Veri ----------
const TIPLER = { kutu: 'Kutu', silindir: 'Silindir', kure: 'Küre' };
const OLCU = {
  kutu: [['x', 'En'], ['y', 'Derinlik'], ['z', 'Yükseklik']],
  silindir: [['d', 'Çap'], ['z', 'Yükseklik']],
  kure: [['d', 'Çap']]
};
const YUZ = { ust: 'üst', alt: 'alt', sag: 'sağ', sol: 'sol', on: 'ön', arka: 'arka' };
const KARSI = { ust: 'alt', alt: 'ust', sag: 'sol', sol: 'sag', on: 'arka', arka: 'on' };
const EKSEN_AD = { x: ['sol', 'sağ'], y: ['ön', 'arka'], z: ['alt', 'üst'] };
// yüz: merkez yönü, normal, u ve v eksenleri (yerel)
const YUZ_TANIM = {
  ust: { n: [0,0,1], u: 'x', v: 'y' }, alt: { n: [0,0,-1], u: 'x', v: 'y' },
  sag: { n: [1,0,0], u: 'y', v: 'z' }, sol: { n: [-1,0,0], u: 'y', v: 'z' },
  arka: { n: [0,1,0], u: 'x', v: 'z' }, on: { n: [0,-1,0], u: 'x', v: 'z' }
};
const EK = { x: [1,0,0], y: [0,1,0], z: [0,0,1] };

const ORNEK = [
  { id: 1, ad: 'Tabla', tip: 'kutu', o: { x: 1000, y: 600, z: 30 }, b: { h: 'zemin', yuz: 'ust', p: [0,0], k: [0,0], ara: 720, don: 0, eg: 0 } },
  { id: 2, ad: 'Ön sol ayak', tip: 'silindir', o: { d: 40, z: 720 }, b: { h: 1, yuz: 'alt', p: [-1,-1], k: [30,30], ara: 0, don: 0, eg: 0 } },
  { id: 3, ad: 'Ön sağ ayak', tip: 'silindir', o: { d: 40, z: 720 }, b: { h: 1, yuz: 'alt', p: [1,-1], k: [-30,30], ara: 0, don: 0, eg: 0 } },
  { id: 4, ad: 'Arka sol ayak', tip: 'silindir', o: { d: 40, z: 720 }, b: { h: 1, yuz: 'alt', p: [-1,1], k: [30,-30], ara: 0, don: 0, eg: 0 } },
  { id: 5, ad: 'Arka sağ ayak', tip: 'silindir', o: { d: 40, z: 720 }, b: { h: 1, yuz: 'alt', p: [1,1], k: [-30,-30], ara: 0, don: 0, eg: 0 } },
  { id: 6, ad: 'Vazo', tip: 'silindir', o: { d: 140, z: 260 }, b: { h: 1, yuz: 'ust', p: [0,0], k: [200,50], ara: 0, don: 0, eg: 0 } },
  { id: 7, ad: 'Top', tip: 'kure', o: { d: 180 }, b: { h: 6, yuz: 'ust', p: [0,0], k: [0,0], ara: 0, don: 0, eg: 0 } },
  { id: 8, ad: 'Kitap', tip: 'kutu', o: { x: 240, y: 170, z: 40 }, b: { h: 1, yuz: 'ust', p: [-1,0], k: [80,0], ara: 0, don: 20, eg: 0 } }
];

let parcalar = [], gecmis = [], secili = null, duzen = null; // duzen: düzenlenen parça id
try { const k = JSON.parse(localStorage.getItem('olcuyle3b') || 'null'); if (Array.isArray(k) && k.length) parcalar = k; } catch (e) {}
if (!parcalar.length) parcalar = JSON.parse(JSON.stringify(ORNEK));
const sakla = () => { try { localStorage.setItem('olcuyle3b', JSON.stringify(parcalar)); } catch (e) {} };
const yedekle = () => { gecmis.push(JSON.stringify(parcalar)); if (gecmis.length > 50) gecmis.shift(); };
const bul = id => parcalar.find(p => p.id === id);
const yarim = p => p.tip === 'kutu' ? [p.o.x/2, p.o.y/2, p.o.z/2] : p.tip === 'silindir' ? [p.o.d/2, p.o.d/2, p.o.z/2] : [p.o.d/2, p.o.d/2, p.o.d/2];
const altSoy = id => { const s = new Set([id]); let d = true; while (d) { d = false; parcalar.forEach(p => { if (!s.has(p.id) && s.has(p.b.h)) { s.add(p.id); d = true; } }); } return s; };

// ---------- Geometri ----------
function yuzBilgi(h, yuz) {
  const t = YUZ_TANIM[yuz], ix = { x: 0, y: 1, z: 2 };
  const ni = t.n.findIndex(v => v !== 0);
  const c = [0,0,0]; c[ni] = t.n[ni] * h[ni];
  return { c: new THREE.Vector3(...c), n: new THREE.Vector3(...t.n), u: new THREE.Vector3(...EK[t.u]), v: new THREE.Vector3(...EK[t.v]), hu: h[ix[t.u]], hv: h[ix[t.v]], ua: t.u, va: t.v };
}
const dunya = {};
function matrisler() {
  for (const k in dunya) delete dunya[k];
  const sira = [], kalan = [...parcalar];
  let tur = 0;
  while (kalan.length && tur++ < 500) {
    for (let i = 0; i < kalan.length; i++) {
      const p = kalan[i];
      if (p.b.h === 'zemin' || dunya[p.b.h]) { dunya[p.id] = hesapla(p); sira.push(p); kalan.splice(i, 1); i--; }
    }
  }
  return sira;
}
function hesapla(p) {
  const b = p.b, h = yarim(p);
  let Mp, P, F;
  if (b.h === 'zemin') {
    Mp = new THREE.Matrix4();
    F = { n: new THREE.Vector3(0,0,1), u: new THREE.Vector3(1,0,0) };
    P = new THREE.Vector3(b.k[0], b.k[1], b.ara);
  } else {
    const q = bul(b.h); Mp = dunya[q.id];
    F = yuzBilgi(yarim(q), b.yuz);
    P = F.c.clone().addScaledVector(F.u, b.p[0] * F.hu + b.k[0]).addScaledVector(F.v, b.p[1] * F.hv + b.k[1]).addScaledVector(F.n, b.ara);
  }
  const kendi = b.h === 'zemin' ? 'alt' : KARSI[b.yuz];
  const G = yuzBilgi(h, kendi);
  const pp = b.h === 'zemin' ? [0,0] : b.p;
  const Q = G.c.clone().addScaledVector(G.u, pp[0] * G.hu).addScaledVector(G.v, pp[1] * G.hv);
  const M = Mp.clone()
    .multiply(new THREE.Matrix4().makeTranslation(P.x, P.y, P.z))
    .multiply(new THREE.Matrix4().makeRotationAxis(F.n.clone().normalize(), (b.don || 0) * Math.PI / 180))
    .multiply(new THREE.Matrix4().makeRotationAxis(F.u.clone().normalize(), (b.eg || 0) * Math.PI / 180))
    .multiply(new THREE.Matrix4().makeTranslation(-Q.x, -Q.y, -Q.z));
  return M;
}

// ---------- Sahne ----------
const kap = $('sahne');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
kap.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 1, 200000);
camera.up.set(0,0,1);
camera.position.set(1800, -2200, 1500);
const kontrol = new THREE.OrbitControls(camera, renderer.domElement);
kontrol.enableDamping = true;
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a80, 0.75));
const gunes = new THREE.DirectionalLight(0xffffff, 0.75); gunes.position.set(-1, -1.6, 2.4); scene.add(gunes);
const izg = new THREE.GridHelper(4000, 40, 0xb4b4ae, 0xdadad5); izg.rotation.x = Math.PI / 2; scene.add(izg);
const grup = new THREE.Group(); scene.add(grup);
const yardim = new THREE.Group(); scene.add(yardim);
const MAT = { normal: new THREE.MeshStandardMaterial({ color: 0xD8D5CC, roughness: 0.85 }), secili: new THREE.MeshStandardMaterial({ color: 0xD9A441, roughness: 0.7 }), hedef: new THREE.MeshStandardMaterial({ color: 0xb8b8b2, roughness: 0.85 }), hayal: new THREE.MeshStandardMaterial({ color: 0xD9A441, transparent: true, opacity: 0.55, roughness: 0.6, depthWrite: false }) };
const KENAR = new THREE.LineBasicMaterial({ color: 0x1F2428 });

function geo(p) {
  if (p.tip === 'kutu') return new THREE.BoxGeometry(p.o.x, p.o.y, p.o.z);
  if (p.tip === 'silindir') { const g = new THREE.CylinderGeometry(p.o.d/2, p.o.d/2, p.o.z, 40); g.rotateX(Math.PI / 2); return g; }
  return new THREE.SphereGeometry(p.o.d/2, 32, 20);
}
function temizle(g) { while (g.children.length) { const c = g.children.pop(); c.traverse(o => { if (o.geometry) o.geometry.dispose(); }); } }

function ciz() {
  temizle(grup); temizle(yardim);
  matrisler();
  const hedefId = duzen != null || formAcik ? Number($('f-hedef').value) || null : null;
  parcalar.forEach(p => {
    if (!dunya[p.id]) return;
    const g = geo(p);
    const m = new THREE.Mesh(g, p.id === secili ? MAT.secili : p.id === hedefId ? MAT.hedef : MAT.normal);
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), KENAR);
    const o = new THREE.Group(); o.add(m, e);
    o.matrixAutoUpdate = false; o.matrix.copy(dunya[p.id]);
    grup.add(o);
  });
  // yeni parçanın önizlemesi
  if (duzen == null && formAcik && $('f-olcu').querySelector('input')) {
    const y = formOku(); y.id = -1;
    if (y.b.h === 'zemin' || dunya[y.b.h]) {
      const g = geo(y), o = new THREE.Group();
      o.add(new THREE.Mesh(g, MAT.hayal), new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), new THREE.LineDashedMaterial({ color: 0x141414, dashSize: 12, gapSize: 8 })));
      o.children[1].computeLineDistances();
      o.matrixAutoUpdate = false; o.matrix.copy(hesapla(y)); o.renderOrder = 4;
      yardim.add(o);
    }
  }
  // seçili hedef yüz ve nokta
  const hv = $('f-hedef').value;
  if (hv !== 'zemin' && dunya[+hv] && formAcik) {
    const q = bul(+hv), F = yuzBilgi(yarim(q), formDurum.yuz);
    const plan = new THREE.Mesh(new THREE.PlaneGeometry(F.hu * 2, F.hv * 2), new THREE.MeshBasicMaterial({ color: 0xD9A441, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthTest: false }));
    const basis = new THREE.Matrix4().makeBasis(F.u, F.v, F.n).setPosition(F.c.clone().addScaledVector(F.n, 0.5));
    plan.matrixAutoUpdate = false; plan.matrix.copy(dunya[q.id].clone().multiply(basis)); plan.renderOrder = 2;
    const P = F.c.clone().addScaledVector(F.u, formDurum.p[0] * F.hu).addScaledVector(F.v, formDurum.p[1] * F.hv);
    const r = Math.max(6, Math.min(F.hu, F.hv) * 0.08);
    const nok = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 10), new THREE.MeshBasicMaterial({ color: 0x141414, depthTest: false }));
    nok.matrixAutoUpdate = false; nok.matrix.copy(dunya[q.id].clone().multiply(new THREE.Matrix4().makeTranslation(P.x, P.y, P.z))); nok.renderOrder = 3;
    yardim.add(plan, nok);
  }
  listele();
  $('tarif').value = JSON.stringify(parcalar.map(({ id, ad, tip, o, b }) => ({ id, ad, tip, o, b })), null, 1);
  $('b-geri').disabled = !gecmis.length;
  sakla();
}
function sigdir() {
  const kutu = new THREE.Box3().setFromObject(grup);
  if (kutu.isEmpty()) kutu.set(new THREE.Vector3(-500,-500,0), new THREE.Vector3(500,500,500));
  const c = kutu.getCenter(new THREE.Vector3()), r = kutu.getSize(new THREE.Vector3()).length() / 2;
  const d = r / Math.sin(camera.fov * Math.PI / 360) * 1.05;
  const yon = new THREE.Vector3(0.55, -0.68, 0.48).normalize();
  kontrol.target.copy(c); camera.position.copy(c).addScaledVector(yon, d);
  camera.near = d / 100; camera.far = d * 20; camera.updateProjectionMatrix();
}
function boyut() { const w = kap.clientWidth, h = kap.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
new ResizeObserver(boyut).observe(kap);
(function dongu() { kontrol.update(); renderer.render(scene, camera); requestAnimationFrame(dongu); })();

// ---------- Liste ----------
function olcuMetni(p) { return p.tip === 'kutu' ? `${fmt(p.o.x)} × ${fmt(p.o.y)} × ${fmt(p.o.z)}` : p.tip === 'silindir' ? `Ø${fmt(p.o.d)} × ${fmt(p.o.z)}` : `Ø${fmt(p.o.d)}`; }
function noktaAdi(yuz, p) {
  const t = YUZ_TANIM[yuz], a = [];
  if (p[1]) a.push(EKSEN_AD[t.v][p[1] > 0 ? 1 : 0]);
  if (p[0]) a.push(EKSEN_AD[t.u][p[0] > 0 ? 1 : 0]);
  return a.length ? a.join(' ') + (a.length === 2 ? ' köşe' : ' kenar') : 'orta';
}
function baglantiMetni(p) {
  const b = p.b, ek = [];
  if (b.k[0] || b.k[1]) ek.push(`kaydır ${fmt(b.k[0])}, ${fmt(b.k[1])}`);
  if (b.ara) ek.push(`${fmt(b.ara)} uzak`);
  if (b.don) ek.push(`${fmt(b.don)}° döndür`);
  if (b.eg) ek.push(`${fmt(b.eg)}° eğ`);
  const bas = b.h === 'zemin' ? 'Zemine' : `${bul(b.h)?.ad || '?'}, ${YUZ[b.yuz]} yüz, ${noktaAdi(b.yuz, b.p)}`;
  return [bas, ...ek].join(', ');
}
function listele() {
  const sira = parcalar;
  $('adimlar').innerHTML = sira.map((p, i) => `<li data-id="${p.id}" class="${p.id === secili ? 'secili' : ''}" tabindex="0">
    <span class="no">${i + 1}</span><span><span class="ad">${esc(p.ad)}</span><br><span class="det">${esc(baglantiMetni(p))}</span></span>
    <span class="tip">${TIPLER[p.tip]} ${olcuMetni(p)}</span></li>`).join('') || '<li><span></span><span class="det">Henüz parça yok. Sağdaki formla ilk parçayı zemine ekleyin.</span><span></span></li>';
}
$('adimlar').addEventListener('click', e => { const li = e.target.closest('li[data-id]'); if (li) duzenle(+li.dataset.id); });
$('adimlar').addEventListener('keydown', e => { if (e.key === 'Enter') { const li = e.target.closest('li[data-id]'); if (li) duzenle(+li.dataset.id); } });

// ---------- Form ----------
let formAcik = true;
const formDurum = { tip: 'kutu', yuz: 'ust', p: [0,0] };
function tipCiz() {
  $('f-tip').innerHTML = Object.entries(TIPLER).map(([k, v]) => `<button type="button" data-k="${k}" aria-pressed="${k === formDurum.tip}">${v}</button>`).join('');
  const eski = {}; $('f-olcu').querySelectorAll('input').forEach(i => eski[i.dataset.k] = i.value);
  $('f-olcu').innerHTML = OLCU[formDurum.tip].map(([k, ad]) => `<div><label class="s" for="o-${k}">${ad}</label><input id="o-${k}" data-k="${k}" type="number" min="1" step="1" inputmode="decimal" value="${eski[k] || (k === 'z' ? 100 : k === 'd' ? 100 : 200)}"></div>`).join('');
}
function yuzCiz() {
  const zemin = $('f-hedef').value === 'zemin';
  $('yuz-kap').hidden = zemin;
  $('f-yuz').innerHTML = Object.entries(YUZ).map(([k, v]) => `<button type="button" data-k="${k}" aria-pressed="${k === formDurum.yuz}">${v}</button>`).join('');
  const t = YUZ_TANIM[formDurum.yuz], u = EKSEN_AD[t.u], v = EKSEN_AD[t.v], h = [];
  for (const pv of [1, 0, -1]) for (const pu of [-1, 0, 1]) {
    const ad = [pv ? v[pv > 0 ? 1 : 0] : '', pu ? u[pu > 0 ? 1 : 0] : ''].filter(Boolean).join(' ') || 'orta';
    h.push(`<button type="button" data-p="${pu},${pv}" aria-pressed="${pu === formDurum.p[0] && pv === formDurum.p[1]}">${ad}</button>`);
  }
  $('f-nokta').innerHTML = h.join('');
  const YON = { x: 'Sağa kaydır', y: 'Arkaya kaydır', z: 'Yukarı kaydır' };
  $('l-u').textContent = zemin ? YON.x : YON[t.u];
  $('l-v').textContent = zemin ? YON.y : YON[t.v];
}
function hedefCiz() {
  const yasak = duzen != null ? altSoy(duzen) : new Set();
  const once = $('f-hedef').value;
  $('f-hedef').innerHTML = `<option value="zemin">Zemin</option>` + parcalar.filter(p => !yasak.has(p.id)).map(p => `<option value="${p.id}">${esc(p.ad)}</option>`).join('');
  if ([...$('f-hedef').options].some(o => o.value === once)) $('f-hedef').value = once;
}
function formOku() {
  const o = {}; $('f-olcu').querySelectorAll('input').forEach(i => o[i.dataset.k] = Math.max(0.1, parseFloat(i.value) || 0));
  const n = id => parseFloat($(id).value) || 0;
  const hv = $('f-hedef').value;
  return { ad: $('f-ad').value.trim() || `Parça ${parcalar.length + 1}`, tip: formDurum.tip, o,
    b: { h: hv === 'zemin' ? 'zemin' : +hv, yuz: formDurum.yuz, p: [...formDurum.p], k: [n('f-u'), n('f-v')], ara: n('f-ara'), don: n('f-don'), eg: n('f-eg') } };
}
function formSifirla(tut) {
  duzen = null; secili = null;
  if (!tut) { formDurum.tip = 'kutu'; $('f-olcu').innerHTML = ''; }
  $('f-baslik').textContent = 'Yeni parça'; $('b-kaydet').textContent = 'Ekle';
  $('b-vazgec').hidden = true; $('b-sil').hidden = true; $('f-not').textContent = '';
  $('f-ad').value = ''; ['f-u', 'f-v', 'f-ara', 'f-don', 'f-eg'].forEach(i => $(i).value = 0);
  hedefCiz();
  if (parcalar.length) $('f-hedef').value = String(parcalar[parcalar.length - 1].id);
  formDurum.yuz = 'ust'; formDurum.p = [0, 0];
  tipCiz(); yuzCiz(); ciz();
}
function duzenle(id) {
  const p = bul(id); if (!p) return;
  duzen = id; secili = id;
  $('f-baslik').textContent = `Düzenle: ${p.ad}`; $('b-kaydet').textContent = 'Güncelle';
  $('b-vazgec').hidden = false; $('b-sil').hidden = false;
  const n = altSoy(id).size - 1;
  $('b-sil').textContent = n ? `Sil (+${n} bağlı parça)` : 'Sil';
  $('f-ad').value = p.ad; formDurum.tip = p.tip; formDurum.yuz = p.b.yuz || 'ust'; formDurum.p = [...(p.b.p || [0,0])];
  tipCiz(); OLCU[p.tip].forEach(([k]) => $('o-' + k).value = p.o[k]);
  hedefCiz(); $('f-hedef').value = String(p.b.h);
  $('f-u').value = p.b.k[0]; $('f-v').value = p.b.k[1]; $('f-ara').value = p.b.ara; $('f-don').value = p.b.don; $('f-eg').value = p.b.eg;
  yuzCiz(); ciz();
  $('form').scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
$('f-tip').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; formDurum.tip = b.dataset.k; tipCiz(); onizle(); });
$('f-yuz').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; formDurum.yuz = b.dataset.k; yuzCiz(); onizle(); });
$('f-nokta').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; formDurum.p = b.dataset.p.split(',').map(Number); yuzCiz(); onizle(); });
$('f-hedef').addEventListener('change', () => { yuzCiz(); onizle(); });
$('form').addEventListener('input', () => onizle());
// Düzenlerken değişiklik anında görünür; yeni parçada yalnız hedef yüz vurgulanır
function onizle() {
  if (duzen != null) {
    const p = bul(duzen), y = formOku();
    if (y.b.h !== 'zemin' && altSoy(duzen).has(y.b.h)) return;
    p.tip = y.tip; p.o = y.o; p.b = y.b; p.ad = y.ad;
  }
  ciz();
}
let duzenOncesi = null;
$('form').addEventListener('focusin', () => { if (duzen != null && duzenOncesi == null) duzenOncesi = JSON.stringify(parcalar); });
$('form').addEventListener('submit', e => {
  e.preventDefault();
  const y = formOku();
  if (duzen != null) {
    if (duzenOncesi) { gecmis.push(duzenOncesi); duzenOncesi = null; }
    Object.assign(bul(duzen), y);
    $('f-not').textContent = `${y.ad} güncellendi.`;
    const ad = y.ad; formSifirla(); $('f-not').textContent = `${ad} güncellendi.`;
  } else {
    yedekle();
    const id = Math.max(0, ...parcalar.map(p => p.id)) + 1;
    parcalar.push({ id, ...y });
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
    if (!Array.isArray(v) || !v.every(p => p && p.id != null && TIPLER[p.tip] && p.o && p.b)) throw new Error();
    yedekle(); parcalar = v; formSifirla(); sigdir(); $('tarif-not').textContent = `${v.length} parça yüklendi.`;
  } catch (e) { $('tarif-not').textContent = 'Tarif okunamadı. Metnin, kopyaladığınız biçimde tam olduğundan emin olun.'; }
});
$('b-temizle').addEventListener('click', () => { yedekle(); parcalar = []; formSifirla(); $('tarif-not').textContent = 'Boş sayfa açıldı. Geri al ile önceki modele dönebilirsiniz.'; });

formSifirla();
boyut(); sigdir();
}
