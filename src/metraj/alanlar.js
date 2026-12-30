/* Proje girişi: her proje türünün kendi alanı. Dosyalar burada bekler, "Metrajı çıkar" deyince app.js'e konduğu alanla birlikte gider ('metraj:yukle').
   Alan, türü anlamaya yardım eder: çizimden emin olunamayan dosya alanındaki türle okunur; çizim açıkça başka türse burada sorulur. Durumlar app.js'ten 'metraj:liste' ile gelir. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s), kutu = $('#alanlar'), basla = $('#alanBasla'), not = $('#alanNot'); if (!kutu) return;
  const S = 'fill="none" stroke="#161512" stroke-width="2.4"', T = 'fill="none" stroke="#b93a1f" stroke-width="2.4"';
  const ALAN = [
    { k: 'mimari', ad: 'Mimari proje', ne: 'Kat planları, kesitler, görünüşler, çatı planı. Oda oda metraj, duvar, cephe, kapı ve pencere buradan çıkar.', r: `<path d="M4 4h38v38H4zM24 4v16M24 30v12M4 24h12" ${S}/><path d="M24 20a10 10 0 0 1 10 10H24" ${T}/>` },
    { k: 'statik', ad: 'Statik proje', ne: 'Kalıp planları, temel, kolon ve kiriş detayları. Beton, kalıp ve demir buradan çıkar.', r: `<path d="M4 4h10v10H4zM32 4h10v10H32zM4 32h10v10H4zM32 32h10v10H32z" fill="#161512"/><path d="M14 9h18M14 37h18M9 14v18M37 14v18" ${T}/>` },
    { k: 'mekanik', ad: 'Mekanik tesisat', ne: 'Sıhhi tesisat, ısıtma, klima, havalandırma, yangın. Cihazlar sayılır, boru ve kanallar çapına göre ölçülür.', r: `<path d="M4 12h22a8 8 0 0 1 8 8v22M4 22h20v20" ${S}/><circle cx="37" cy="9" r="5" ${T}/>` },
    { k: 'elektrik', ad: 'Elektrik tesisatı', ne: 'Aydınlatma, priz, zayıf akım, kablo tavası. Armatür, priz ve cihazlar sayılır, hatlar ölçülür.', r: `<circle cx="14" cy="14" r="9" ${S}/><path d="M7.6 7.6l12.8 12.8M20.4 7.6L7.6 20.4" ${S}/><path d="M14 23v12h22M36 28v14" ${T}/>` },
    { k: 'vaziyet', ad: 'Vaziyet ve peyzaj', ne: 'Arsa yerleşimi ve çevre düzeni. Tek başına okunur, öbür projelerin metrajını değiştirmez.', r: `<path d="M5 9l34-5 3 33-35 5z" ${S}/><path d="M16 17h14v12H16z" ${T}/>` },
    { k: 'karisik', ad: 'Hepsi bir dosyada', ne: 'Birkaç proje tek dosyadaysa ya da türünü bilmiyorsanız buraya koyun. Türü çizimden anlaşılır.', r: `<path d="M4 12h26v30H4z" ${S}/><path d="M12 12V4h30v30H30" ${T}/>` },
  ];
  const TUR = { mimari: 'mimari', statik: 'statik', mekanik: 'mekanik tesisat', elektrik: 'elektrik', vaziyet: 'vaziyet' }, UZ = /\.(dwg|dxf|pdf|json)$/i;
  const bekleyen = []; let liste = [], calisiyor = false; const kimlik = f => f.name + '|' + f.size;
  kutu.innerHTML = ALAN.map(a => `<section class="alan" id="alan-${a.k}" data-alan="${a.k}"><div class="alanBas"><svg viewBox="0 0 46 46" aria-hidden="true">${a.r}</svg><div><h3>${a.ad}</h3><p>${a.ne}</p></div></div><div class="alanSatir"><label class="alanSec"><span>Dosya seç</span><input type="file" id="dosya-${a.k}" accept=".dwg,.dxf,.pdf,.json" multiple aria-label="${a.ad}: dosya seç"></label><span class="birak">ya da buraya bırakın: DWG, DXF, PDF</span></div><ul></ul></section>`).join('');
  function ekle(files, alan) {
    let kotu = 0; for (const f of files) { if (!UZ.test(f.name)) { kotu++; continue; } const i = bekleyen.findIndex(b => kimlik(b.file) === kimlik(f)); if (i >= 0) bekleyen.splice(i, 1); bekleyen.push({ file: f, alan }); }
    ciz(); if (kotu) not.textContent = 'Yalnızca .dwg, .dxf ve .pdf dosyaları okunur.';
  }
  const dugme = (yazi, is) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = yazi; b.addEventListener('click', is); return b; };
  function satir(ad, durum, sinif) { const li = document.createElement('li'); if (sinif) li.className = sinif; const b = document.createElement('b'), s = document.createElement('span'); b.dataset.cevirme = ''; b.textContent = ad; s.textContent = durum; li.append(b, s); return li; }
  function ciz() {
    for (const a of ALAN) {
      const ul = $('#alan-' + a.k + ' ul'); ul.textContent = '';
      for (const d of liste.filter(d => (d.alan || 'karisik') === a.k && !bekleyen.some(b => kimlik(b.file) === d.id))) {
        const li = satir(d.ad, d.durum === 'tamam' ? 'okundu' : d.durum, d.durum === 'tamam' ? 'tamam' : ''); if (d.ozet) { const o = document.createElement('span'); o.style.gridColumn = '1 / -1'; o.textContent = d.ozet; li.append(o); }
        if (d.uyusmaz && d.durum === 'tamam') { const u = document.createElement('div'); u.className = 'uyus'; const p = document.createElement('div'); p.textContent = `Bu çizim ${TUR[d.uyusmaz] || d.uyusmaz} projesi görünüyor ve öyle okundu.`; const sor = alan => document.dispatchEvent(new CustomEvent('metraj:alan-turu', { detail: { id: d.id, alan } })); const b1 = dugme('Doğru, böyle kalsın', () => sor(false)), b2 = dugme(`Hayır, ${TUR[a.k]} olarak oku`, () => sor(true)); b1.disabled = b2.disabled = calisiyor; u.append(p, b1, b2); li.append(u); }
        ul.append(li);
      }
      for (const b of bekleyen.filter(b => b.alan === a.k)) { const li = satir(b.file.name, '', ''); li.lastChild.replaceWith(dugme('Çıkar', () => { bekleyen.splice(bekleyen.indexOf(b), 1); ciz(); })); ul.append(li); }
    }
    const n = bekleyen.length; const sonucVar = !n && !calisiyor && !$('#sonuc').classList.contains('hidden'); basla.disabled = (!n && !sonucVar) || calisiyor; basla.textContent = sonucVar ? 'Sonucu göster' : n > 1 ? `Metrajı çıkar (${n} dosya)` : 'Metrajı çıkar';
    const m = bekleyen.some(b => b.alan === 'mimari') || liste.some(d => d.tur === 'mimari'), s = bekleyen.some(b => b.alan === 'statik') || liste.some(d => d.tur === 'statik');
    not.textContent = calisiyor ? 'Okunuyor…' : m && s ? 'Mimari ile statik birlikte: duvarlar statikteki kirişlerin altına kadar sayılır.' : m && n ? 'Statik projeyi de koyarsanız duvarlar kirişlerin altına göre sayılır, beton ve demir de çıkar.' : n || liste.length ? '' : 'En az bir çizim koyun. Hepsini koymanız gerekmez.';
  }
  kutu.addEventListener('change', e => { const i = e.target; if (i.type !== 'file') return; const F = [...i.files]; i.value = ''; if (F.length) ekle(F, i.closest('.alan').dataset.alan); });
  for (const ad of ['dragenter', 'dragover', 'dragleave', 'drop']) kutu.addEventListener(ad, e => { const a = e.target.closest('.alan'); if (!a) return; e.preventDefault(); if (ad === 'dragleave') { if (!a.contains(e.relatedTarget)) a.classList.remove('ustunde'); return; } a.classList.toggle('ustunde', ad !== 'drop'); if (ad === 'drop') ekle([...e.dataTransfer.files], a.dataset.alan); });
  basla.addEventListener('click', () => { if (!bekleyen.length) { $('#sonuc').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; } const L = bekleyen.splice(0); calisiyor = true; ciz(); document.dispatchEvent(new CustomEvent('metraj:yukle', { detail: { dosyalar: L } })); });
  document.addEventListener('metraj:liste', e => { liste = e.detail.dosyalar; calisiyor = e.detail.calisiyor; ciz(); });
  // tanıtım sayfasından gelen: app.html#statik o alanı gösterir, app.html#ornek örneği açar
  function hedef() {
    const h = location.hash.slice(1), g = () => !$('#girisKart').classList.contains('hidden'); if (!h) return;
    const git = () => { if (h === 'ornek') { const b = $('[data-ornek="ornek/ornek-apartman.dxf"]'); if (b) b.click(); return; } const a = $('#alan-' + h); if (!a) return; document.querySelectorAll('.alan.hedef').forEach(x => x.classList.remove('hedef')); a.classList.add('hedef'); a.scrollIntoView({ block: 'center' }); };
    if (h !== 'ornek' && !ALAN.some(a => a.k === h)) return; if (g()) { git(); return; }
    const mo = new MutationObserver(() => { if (g()) { mo.disconnect(); setTimeout(git, 50); } }); mo.observe($('#girisKart'), { attributes: true, attributeFilter: ['class'] });
  }
  document.addEventListener('metraj:hesaplandi', () => setTimeout(ciz, 0));
  ciz(); hedef(); window.addEventListener('hashchange', hedef);
})();
