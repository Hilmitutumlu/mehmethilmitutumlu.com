/* Hukuk sayfaları: dil seçimi. Bu sayfalar şifresiz okunur. */
{
  const U = window.QR_ULKE, s = document.querySelector('#dil'), kur = d => { s.value = d; document.documentElement.lang = d; document.querySelectorAll('article[data-dil]').forEach(a => { a.hidden = a.dataset.dil !== d; }); document.querySelectorAll('.hukukNav a').forEach(a => { a.textContent = a.dataset[d]; if (a.hasAttribute('aria-current')) document.title = a.dataset[d] + ' | Quantiroom'; }); };
  s.addEventListener('change', () => { U.sec(s.value); kur(s.value); }); kur(U.dil); U.kesin(kur);
}
