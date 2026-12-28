/* Yasal kalem listesinin Türkiye verisi: hangi iş hangi maddeye göre istenir, hangi eşikte.
   Metinler 27.12.2026'da resmî sitelerden okundu (mevzuat.gov.tr, resmigazete.gov.tr). Bir sınır değişince yalnız bu dosya değişir.
   tarih: maddenin son değiştiği ya da yürürlüğe girdiği gün; ruhsatı daha eski olan yapıda o günkü metin geçerli olabilir. */
(function (root) {
  const K = {
    paiy: { ad: 'Planlı Alanlar İmar Yönetmeliği', url: 'https://www.mevzuat.gov.tr/MevzuatMetin/yonetmelik/7.5.23722.pdf', tarih: '2017-07-03' },
    su: { ad: 'Binalarda Su Yalıtımı Yönetmeliği', url: 'https://www.resmigazete.gov.tr/eskiler/2017/10/20171027-1.htm', tarih: '2018-06-01' },
    otopark: { ad: 'Otopark Yönetmeliği', url: 'https://www.mevzuat.gov.tr/MevzuatMetin/yonetmelik/7.5.24408.pdf', tarih: '2018-09-15' },
    siginak: { ad: 'Sığınak Yönetmeliği', url: 'https://www.mevzuat.gov.tr/MevzuatMetin/yonetmelik/7.5.4883.pdf', tarih: '2025-11-07' }
  };
  const E = { asansorYer: 3, asansor: 4, asansor2Kat: 10, asansor2Konut: 20, depoKonut: 3, depoBolum: 10, depoEk: 0.5, depoDiger: 5, depoUmumi: 15, depoCokYuksek: 30, yuksek: 21.5, cokYuksek: 51.5, kapiciKati: 40, kapiciKati2: 80, kapici: 60, kapici2: 150, bekciAlan: 2000, siginak: 10, sarj: 20, yagmurParsel: 2000, yagmurCati: 1000, yagmurDepo: 7, otoparkTablo: [[80, 1 / 3], [120, 1 / 2], [180, 1], [Infinity, 2]], agacAlan: 30, emsalHarici: 0.3 };
  const p = (madde, tarih) => ({ k: 'paiy', madde, tarih });
  const M = {
    'su-temel': [{ k: 'su', madde: 'madde 2 ve 9' }, p('madde 51, fıkra 6')], 'su-cati': [{ k: 'su', madde: 'madde 2 ve 14' }], 'su-balkon': [{ k: 'su', madde: 'madde 2 ve 14' }], 'su-islak': [{ k: 'su', madde: 'madde 2 ve 19' }],
    isi: [p('madde 57, fıkra 2, b bendi', '2026-12-24')], 'isi-bodrum': [p('madde 51, fıkra 6')],
    asansor: [p('madde 34, fıkra 1', '2026-07-01')], asansor2: [p('madde 34, fıkra 4', '2019-12-27')],
    depo: [p('madde 36, fıkra 1 ve 2')], hidrofor: [p('madde 36, fıkra 3')],
    korkuluk: [p('madde 38, fıkra 1')], 'merdiven-korkuluk': [p('madde 31, fıkra 1, ç bendi')],
    aspirator: [p('madde 33, fıkra 10')], hava: [p('madde 32, fıkra 9')], duman: [p('madde 33, fıkra 1')], atik: [p('madde 33, fıkra 6')],
    rampa: [p('madde 30, fıkra 11')], 'engelli-wc': [p('madde 48, fıkra 1')],
    kapici: [p('madde 44, fıkra 1')], bekci: [p('madde 44, fıkra 1, ç bendi')],
    siginak: [{ k: 'siginak', madde: 'madde 7, a bendi' }], otopark: [{ k: 'otopark', madde: 'madde 4, fıkra 1, a bendi' }, { k: 'otopark', madde: 'ek 1' }], sarj: [{ k: 'otopark', madde: 'madde 5, fıkra 1, j bendi', tarih: '2021-03-25' }],
    yagmur: [p('madde 57/A, fıkra 5', '2025-03-11')],
    'kat-h': [p('madde 28, fıkra 1', '2023-08-12')], 'ic-h': [p('madde 28, fıkra 4')], piyes: [p('madde 29, fıkra 1')], koridor: [p('madde 29, fıkra 3')], kapi: [p('madde 39, fıkra 1', '2025-08-13')], merdiven: [p('madde 31, fıkra 1')],
    taks: [p('madde 4, fıkra 1, cccc bendi')], kaks: [p('madde 4, fıkra 1, tt bendi')], 'emsal-harici': [p('madde 5, fıkra 8', '2017-09-30')], agac: [p('madde 23, fıkra 6')], pafta: [p('madde 57, fıkra 2')]
  };
  const api = { K, E, M, SON: '2026-12-27' };
  root.MetrajYasalVeri = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
