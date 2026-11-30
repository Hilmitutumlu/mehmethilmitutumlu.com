/* İhale Takip: kaynaklar, tatiller ve 2026 parasal limitleri.
   Mevzuat son kontrol: 30.11.2026. Limitler her yıl 1 Şubat'ta değişir (4734 md. 67). */
(function () {
  "use strict";

  var MZ = "https://www.mevzuat.gov.tr/mevzuat?MevzuatTertip=5&";
  function kanun(no) { return MZ + "MevzuatTur=1&MevzuatNo=" + no; }
  function yonetmelik(no) { return MZ + "MevzuatTur=7&MevzuatNo=" + no; }
  function rg(y, a, g) { return "https://www.resmigazete.gov.tr/eskiler/" + y + "/" + a + "/" + y + a + g + ".htm"; }

  // Dayanak anahtarları: kısa ad, tam ad, bağlantı
  var KAYNAK = {
    K4734: { kisa: "4734", ad: "4734 sayılı Kamu İhale Kanunu", url: kanun(4734) },
    K4735: { kisa: "4735", ad: "4735 sayılı Kamu İhale Sözleşmeleri Kanunu", url: kanun(4735) },
    K6331: { kisa: "6331", ad: "6331 sayılı İş Sağlığı ve Güvenliği Kanunu", url: kanun(6331) },
    K5510: { kisa: "5510", ad: "5510 sayılı Sosyal Sigortalar ve Genel Sağlık Sigortası Kanunu", url: kanun(5510) },
    K4857: { kisa: "4857", ad: "4857 sayılı İş Kanunu", url: kanun(4857) },
    K2577: { kisa: "2577", ad: "2577 sayılı İdari Yargılama Usulü Kanunu", url: kanun(2577) },
    TBK: { kisa: "TBK", ad: "6098 sayılı Türk Borçlar Kanunu", url: kanun(6098) },
    YIIUY: { kisa: "Yapım Uyg. Yön.", ad: "Yapım İşleri İhaleleri Uygulama Yönetmeliği", url: yonetmelik(12916) },
    YIGS: { kisa: "YİGŞ", ad: "Yapım İşleri Genel Şartnamesi (Yapım İşleri İhaleleri Uygulama Yönetmeliği Ek-8)", url: yonetmelik(12916) },
    TIPYS: { kisa: "Tip Sözleşme", ad: "Yapım İşlerine Ait Tip Sözleşme (Yapım İşleri İhaleleri Uygulama Yönetmeliği Ek-7)", url: yonetmelik(12916) },
    YMKY: { kisa: "Yapım Muayene Kabul Yön.", ad: "Yapım İşleri Muayene ve Kabul Yönetmeliği", url: yonetmelik(12920) },
    MMKY: { kisa: "Mal Muayene Kabul Yön.", ad: "Mal Alımları Denetim, Muayene ve Kabul İşlemlerine Dair Yönetmelik", url: yonetmelik(4713) },
    HMKY: { kisa: "Hizmet Muayene Kabul Yön.", ad: "Hizmet Alımları Muayene ve Kabul Yönetmeliği", url: yonetmelik(4714) },
    KIGT: { kisa: "Genel Tebliğ", ad: "Kamu İhale Genel Tebliği", url: MZ + "MevzuatTur=9&MevzuatNo=13354" },
    TEB26: { kisa: "Tebliğ 2026/1", ad: "Kamu İhale Tebliği (No: 2026/1), eşik değerler ve parasal limitler (RG 22.01.2026/33145)", url: rg("2026", "01", "22") },
    BASVY: { kisa: "Başvurular Yön.", ad: "İhalelere Yönelik Başvurular Hakkında Yönetmelik", url: null },
    RDY: { kisa: "Risk Değ. Yön.", ad: "İş Sağlığı ve Güvenliği Risk Değerlendirmesi Yönetmeliği", url: yonetmelik(16925) },
    YISGY: { kisa: "Yapı İşleri İSG Yön.", ad: "Yapı İşlerinde İş Sağlığı ve Güvenliği Yönetmeliği", url: yonetmelik(18928) },
    ISGHY: { kisa: "İSG Hizmetleri Yön.", ad: "İş Sağlığı ve Güvenliği Hizmetleri Yönetmeliği", url: yonetmelik(16924) },
    IHY: { kisa: "İşyeri Hekimi Yön.", ad: "İşyeri Hekimi ve Diğer Sağlık Personelinin Görev, Yetki, Sorumluluk ve Eğitimleri Hakkında Yönetmelik", url: yonetmelik(18615) },
    KURY: { kisa: "İSG Kurulları Yön.", ad: "İş Sağlığı ve Güvenliği Kurulları Hakkında Yönetmelik", url: yonetmelik(17031) },
    ADY: { kisa: "Acil Durumlar Yön.", ad: "İşyerlerinde Acil Durumlar Hakkında Yönetmelik (RG 18.06.2013/28681)", url: rg("2013", "06", "18") },
    EGY: { kisa: "İSG Eğitimleri Yön.", ad: "Çalışanların İş Sağlığı ve Güvenliği Eğitimlerinin Usul ve Esasları Hakkında Yönetmelik (RG 02.04.2026/33212)", url: rg("2026", "04", "02") },
    IEY: { kisa: "İş Ekipmanları Yön.", ad: "İş Ekipmanlarının Kullanımında Sağlık ve Güvenlik Şartları Yönetmeliği (son değişiklik RG 23.12.2025/33116)", url: rg("2025", "12", "23") },
    MEY: { kisa: "Mesleki Eğitim Yön.", ad: "Tehlikeli ve Çok Tehlikeli Sınıfta Yer Alan İşlerde Çalıştırılacakların Mesleki Eğitimlerine Dair Yönetmelik (RG 13.07.2013/28706)", url: rg("2013", "07", "13") },
    SSIY: { kisa: "Sosyal Sigorta İşl. Yön.", ad: "Sosyal Sigorta İşlemleri Yönetmeliği", url: yonetmelik(13973) }
  };

  // Resmî tatiller. Tam gün tatiller süre hesabında iş günü sayılmaz.
  // Arefe günleri yarım gündür; süre hesabında iş günü kabul edilir ama araç uyarı gösterir.
  var SABIT = ["01-01", "04-23", "05-01", "05-19", "07-15", "08-30", "10-29"];
  var SABIT_YARIM = ["10-28"];
  // Dini bayramlar (Diyanet takvimi). Arefe ayrı tutulur.
  var DINI = {
    2025: { tam: ["03-30", "03-31", "04-01", "06-06", "06-07", "06-08", "06-09"], yarim: ["03-29", "06-05"] },
    2026: { tam: ["03-20", "03-21", "03-22", "05-27", "05-28", "05-29", "05-30"], yarim: ["03-19", "05-26"] },
    2027: { tam: ["03-09", "03-10", "03-11", "05-16", "05-17", "05-18", "05-19"], yarim: ["03-08", "05-15"] }
  };
  var DINI_SON_YIL = 2027;

  // 2026 eşik değerler ve parasal limitler (01.02.2026–31.01.2027), KDV hariç TL
  var LIMIT = {
    donem: "01.02.2026 – 31.01.2027",
    esik: { malHizmetGenel: 18734124, malHizmetDiger: 31223628, yapim: 686924429 },
    ilan: {
      b1: { malHizmet: 2043844, yapim: 4087898 },   // 7 gün kademesi üst sınırı
      b2: { malHizmet: 4087898, yapim: 34067732 }   // 14 gün kademesi üst sınırı
    },
    pazarlikF: 3406508,
    dogrudanTemin: { buyuksehir: 1021827, diger: 340391 },
    kurumPayiAlt: 6813294,   // 53/j-1: bu tutarın üzerindeki sözleşmelerden onbinde beş Kurum payı
    itirazBedeli: [[10785492, 64652], [43142132, 129385], [323566103, 194085], [Infinity, 258810]]
  };

  window.IhaleVeri = {
    KAYNAK: KAYNAK, SABIT: SABIT, SABIT_YARIM: SABIT_YARIM, DINI: DINI, DINI_SON_YIL: DINI_SON_YIL,
    LIMIT: LIMIT, KONTROL: "30.11.2026"
  };
})();
