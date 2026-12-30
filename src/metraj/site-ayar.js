// Tanıtım sayfasının sonradan dolacak yerleri. Boşken sayfada hiçbir şey görünmez; buraya yalnız işletenin verdiği bilgi yazılır.
window.QR_SITE = {
  deneme: true, // şifreli deneme süresi: "çizim kaydedilir" yazıları (açık sürümde false; acik-surum/ klasörüne bakın)
  isleten: '',  // işletenin adı ve adresi: uygulamalar mağazaya girince
  yasal: [      // metinler hukuk/ klasöründen arac/hukuk-yaz.cjs ile sayfa olur
    { tr: 'Kullanım koşulları', en: 'Terms of use (in Turkish)', es: 'Condiciones de uso (en turco)', adres: 'kosullar.html' },
    { tr: 'Aydınlatma metni', en: 'Privacy notice (in Turkish)', es: 'Aviso de privacidad (en turco)', adres: 'gizlilik.html' },
    { tr: 'Ücretli hizmet koşulları', en: 'Paid service terms (in Turkish)', es: 'Condiciones del servicio de pago (en turco)', adres: 'ucretli.html' },
  ]
};
