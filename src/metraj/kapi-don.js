/* Şifreli deneme süresi: tanıtım sayfası da şifrenin arkasındadır. index.html girişi olmayan ziyaretçiyi buraya "?ilk=1" ile yollar; giriş olunca tanıtım sayfasına dönülür. */
{
  const kok = document.documentElement;
  if (/[?&]ilk=1/.test(location.search)) {
    const don = () => { if (!kok.classList.contains('kilitli')) location.replace('./'); };
    new MutationObserver(don).observe(kok, { attributes: true, attributeFilter: ['class'] }); don();
  }
}
