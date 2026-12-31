/* Danışmanın Türkiye bulguları için kaynak ve madde. Maddeler resmî metinlerden okundu (24.12.2026).
   k: kaynak, m: maddenin yeri, o: maddenin dediği (kısa). Kural sınırları kural-tr.js'te durur; burası yalnız "nereye bakılacağını" söyler. */
(function (root) {
  const K = {
    paiy: { ad: 'Planlı Alanlar İmar Yönetmeliği', url: 'https://www.mevzuat.gov.tr/MevzuatMetin/yonetmelik/7.5.23722.pdf' },
    siginak: { ad: 'Sığınak Yönetmeliği', url: 'https://www.mevzuat.gov.tr/MevzuatMetin/yonetmelik/7.5.4883.pdf' },
    ydu: { ad: 'Yapı Denetimi Uygulama Yönetmeliği', url: 'https://www.mevzuat.gov.tr/MevzuatMetin/yonetmelik/7.5.11951.pdf' },
    mpde: { ad: 'Bakanlık, Mimari Proje Düzenleme Esasları', url: 'https://toros.edu.tr/storage/dosya/671/dokuman/2019-12-26-GNS-Ds-001-cevre-ve-sehircilik-Bakanligi,-Yapi-isleri-Genel-Mudurlugu,-Mimari-Proje-Duzenleme-Esaslari.pdf' },
    tbdy: { ad: 'Türkiye Bina Deprem Yönetmeliği (Resmî Gazete 18.3.2018, sayı 30364 mükerrer)', url: '' },
    ts500: { ad: 'TS 500 Betonarme Yapıların Tasarım ve Yapım Kuralları', url: '' },
    isparta: { ad: 'Isparta Belediyesi betonarme statik proje kontrol föyü', url: 'https://www.isparta.bel.tr/kurumlar/isparta.bel.tr/Hizli-Menu/2023/KASIM/BetonarmeYaplarStatikProjeKontrolFy.pdf' }
  };
  const P = (m, o) => ({ k: 'paiy', m, o }), UYUM = { k: 'ydu', m: 'madde 7, fıkra 2', o: 'ruhsat eki projeler birbiri ile uyumlu olmalı' }, STATIK = P('madde 57, fıkra 6', 'statik proje mimari projeye uygun hazırlanır'), ADSAY = { k: 'mpde', m: 'genel esaslar 5', o: 'elemanlar tip ve sayılarına göre numaralanır, projenin her aşamasında aynı numara kullanılır' };
  const A = {
    'kat-h': [P('madde 28, fıkra 1', 'konutta kat yüksekliği en çok 3,60 m, bodrum hariç üç katı geçmeyen binada 4,00 m, ticaret olan zemin katta 4,50 m')],
    'ic-h': [P('madde 28, fıkra 4 ve 5', 'oturulan katlarda iç yükseklik en az 2,60 m; banyo, tuvalet, kiler ve geçitlerde 2,20 m')],
    'piyes': [P('madde 29, fıkra 1', 'oturma odası 3,00 m ve 12 m², yatak odası 2,50 m ve 9 m², mutfak 1,50 m ve 3,30 m², banyo 1,50 m ve 3 m², tuvalet 1,00 m ve 1,20 m²')],
    'koridor': [P('madde 29, fıkra 3', 'hol ve koridor genişliği en az 1,20 m')],
    'kapi-bina': [P('madde 39, fıkra 1, b bendi', 'bina giriş kapısı net en az 1,50 m')],
    'kapi-daire': [P('madde 39, fıkra 1, c bendi', 'daire giriş kapısı net en az 1,00 m')],
    'kapi-oda': [P('madde 39, fıkra 1, c bendi', 'öbür mahallerin kapısı net en az 0,90 m')],
    'merdiven-kol': [P('madde 31, fıkra 1, a bendi', 'ortak merdiven kolu konutta en az 1,20 m, öbür yapılarda 1,50 m, daire içinde 1,00 m')],
    'merdiven-riht': [P('madde 31, fıkra 2, a bendi', 'basamak yüksekliği asansörsüz binada en çok 16 cm, asansörlü binada 18 cm')],
    'merdiven-basamak': [P('madde 31, fıkra 2, b bendi', 'basamak genişliği en az 27 cm; 2 rıht + 1 basamak 60 ile 64 cm arası')],
    'merdiven-eksik': [{ k: 'mpde', m: 'uygulama projesi, planlar 19', o: 'merdivenin basamak adedi, genişliği ve rıht yüksekliği yazılır' }],
    'asansor': [P('madde 34, fıkra 1', 'kat adedi 4 ve daha fazla olan binada asansör zorunlu; bağımsız bölüm, ortak alan ya da eklenti bulunan bodrum da sayılır')],
    'asansor-bodrum': [P('madde 34, fıkra 8', 'asansör, içinde bağımsız bölüm, ortak alan ya da eklenti bulunan bodrum katlara da iner')],
    'yuksek-mekan': [{ k: 'mpde', m: 'uygulama projesi, kesitler 3 ve 4', o: 'bütün döşeme kotları ve kat yükseklikleri kesitte yazılır' }],
    'beton-dusuk': [{ k: 'tbdy', m: 'madde 7.2.5.1', o: 'betonarme binada C25 ten düşük dayanımlı beton kullanılamaz' }],
    'celik-b': [{ k: 'tbdy', m: 'madde 7.2.5.3', o: 'deprem yükü alan elemanda B420C ya da B500C donatı çeliği kullanılır' }], 'celik-s220': [{ k: 'tbdy', m: 'madde 7.2.5.3', o: 'betonarme taşıyıcıda nervürlü B420C ya da B500C donatı çeliği kullanılır' }],
    'beton-farkli': [UYUM], 'beton-iki-sinif': [UYUM], 'cap-listesi': [UYUM], 'demir-toplam': [UYUM],
    'asansor-yer': [P('madde 34, fıkra 1', 'kat adedi 3 olan binada asansör yeri bırakılır; kullanılan bodrumlar da sayılır')],
    'siginak': [{ k: 'siginak', m: 'madde 7, a bendi', o: 'yalnız konut olan ve 10’dan az bağımsız bölümü bulunan yapılarda sığınak aranmaz' }],
    'siginak-alan': [{ k: 'siginak', m: 'madde 8, a bendi', o: 'kişi başına en az 1 m²; bir odalı konut 2, iki odalı 3, üç ve daha çok odalı 4 kişi' }],
    'pencere-yok': [P('madde 32, fıkra 1', 'en az bir oturma odası ile yatak odaları dışarıdan doğrudan ışık ve hava alır')],
    'korkuluk': [P('madde 38, fıkra 1', 'alt kotu 0,90 m’den az olan pencerede 1,10 m yüksekliğe kadar korkuluk zorunlu')],
    'ayni-kod': [ADSAY], 'cizelge': [ADSAY],
    'en-farki': [{ k: 'mpde', m: 'uygulama projesi, planlar 11 ve 16', o: 'elemanlar gerçek ölçüsüyle çizilir, doğramanın eni ve yüksekliği yazılır (K7 90/220 gibi)' }],
    'ad-esya': [{ k: 'mpde', m: 'uygulama projesi, planlar 9 ve 13', o: 'her mahalle adı ve numarası yazılır, sabit elemanları çizilir' }],
    'merdiven-kot': [{ k: 'mpde', m: 'uygulama projesi, planlar 18 ve 19', o: 'döşeme kotları ile merdivenin basamak adedi ve rıht yüksekliği yazılır' }, UYUM],
    'plan-kesit-kot': [{ k: 'mpde', m: 'uygulama projesi, kesitler 3 ve 4', o: 'bütün döşeme kotları ve kat yükseklikleri kesitte yazılır, paftalar birbirini tutar' }, P('madde 57, fıkra 3', 'bina kotları mimari projede gösterilir')],
    'konsol-balkonsuz': [STATIK, UYUM], 'konsol-sacak': [STATIK, UYUM], 'balkon-konsolsuz': [STATIK, UYUM], 'saft-kalipta-yok': [STATIK, UYUM], 'kolon-kapida': [STATIK, UYUM],
    'kiris-alti': [P('madde 39, fıkra 1, a bendi', 'kapı yüksekliği en az 2,10 m'), UYUM],
    'konsol-uzun': [{ k: 'isparta', m: 'konsol döşemeler', o: '2 m’yi geçen konsolun ucu kirişle dönülür' }],
    'konsol-ince': [{ k: 'ts500', m: 'madde 11.2.2', o: 'konsol döşeme kalınlığı serbest açıklığın 1/12’sinden az olamaz' }]
  };
  const api = { K, A, /** bulgu kimliğinden kaynaklar: [{ ad, url, madde, ozet }] */ bul: id => (A[id] || []).map(q => ({ ad: K[q.k].ad, url: K[q.k].url, madde: q.m, ozet: q.o })) };
  root.MetrajAtif = root.MetrajAtif || {}; root.MetrajAtif.tr = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
