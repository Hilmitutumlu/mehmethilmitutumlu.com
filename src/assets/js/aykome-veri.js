/* AYKOME Takip: sabitler, yardımcılar ve DEMO örnek veri üreteci.
   Demo verideki ruhsat, adres ve olaylar tamamen kurgusaldır. */
(function () {
  "use strict";
  const A = (window.AYK = {});

  A.GUN = 86400000;

  /* ---------- Kurumlar ve simgeler ---------- */
  A.IKON = {
    droplet: '<path d="M12 3c3.6 4.2 6 7.1 6 10.4A6 6 0 0 1 6 13.4C6 10.1 8.4 7.2 12 3z"/>',
    bolt: '<path d="M13 2 5 13.5h6L10 22l8-11.5h-6z"/>',
    flame: '<path d="M12 2.5c.8 3.6 5 5.8 5 10.5a5 5 0 0 1-10 0c0-2 .9-3.3 2-4.4.2 1.6.9 2.6 2 2.9-.7-3.3-.4-5.9 1-9z"/>',
    wifi: '<path d="M2.5 9a14 14 0 0 1 19 0M5.7 12.4a9.5 9.5 0 0 1 12.6 0M9 15.7a5 5 0 0 1 6 0"/><circle cx="12" cy="19" r="1.2"/>',
    road: '<path d="M8 3 4.5 21M16 3l3.5 18M12 4.5v3M12 10.5v3M12 16.5v3"/>'
  };
  A.ikon = function (ad, boyut) {
    const b = boyut || 14;
    return '<svg viewBox="0 0 24 24" width="' + b + '" height="' + b + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (A.IKON[ad] || "") + "</svg>";
  };

  A.KURUMLAR = {
    "KOSKİ": {
      ad: "KOSKİ Genel Müdürlüğü", renk: "#1D6FA5", ikon: "droplet", aciklama: "Su / kanal",
      isler: ["İçme Suyu Şebeke Yenileme", "Kanalizasyon Parsel Bağlantısı", "Yağmur Suyu Izgara Hattı", "Ana İsale Vana Odası"],
      yuzeyler: ["24 m² Sıcak Asfalt", "42 m² Kilitli Parke", "18 m² Asfalt Yama", "65 m² Sathi Kaplama"]
    },
    "MEPAŞ": {
      ad: "MEPAŞ / MEDAŞ Elektrik", renk: "#C77700", ikon: "bolt", aciklama: "Elektrik",
      isler: ["Yeraltı AG/OG Kablo Geçişi", "Trafo Besleme Hattı Kazısı", "Aydınlatma Direği Besleme", "Kablo Arıza Onarım Kazısı"],
      yuzeyler: ["32 m² Kilitli Parke", "28 m² Kaldırım & Bordür", "50 m² Sıcak Asfalt", "15 m² Baskı Beton"]
    },
    "Enerya": {
      ad: "Enerya Konya Gaz Dağıtım", renk: "#C2410C", ikon: "flame", aciklama: "Doğalgaz",
      isler: ["Doğalgaz Servis Kutusu Bağlantısı", "PE Boru Şebeke Tevsiatı", "Çelik Hat Vana Kontrol Kazısı", "Bina Bağlantı Branşmanı"],
      yuzeyler: ["14 m² Sıcak Asfalt", "20 m² Kilitli Parke", "26 m² Asfalt Yama", "12 m² Tretuvar Parke"]
    },
    "Türk Telekom": {
      ad: "Türk Telekom Altyapı", renk: "#4F46E5", ikon: "wifi", aciklama: "Fiber / telekom",
      isler: ["Fiber Optik Çoklu Göz Boru", "Menhol Bağlantı ve Ek Odası", "Saha Dolabı Enerji & Fiber", "Bina Fiber Giriş Kazısı"],
      yuzeyler: ["30 m² Tretuvar Parke", "45 m² Sıcak Asfalt", "22 m² Kilitli Parke", "19 m² Asfalt Yama"]
    },
    "Fen İşleri": {
      ad: "Büyükşehir / İlçe Fen İşleri", renk: "#7E22CE", ikon: "road", aciklama: "Yol / üstyapı",
      isler: ["Menfez ve Sanat Yapısı Geçişi", "Kavşak Sinyalizasyon Altyapısı", "Bordür ve Yağmur Oluğu Yenileme", "Yol Genişletme Altyapı Deplasesi"],
      yuzeyler: ["80 m² Yol & Bordür", "55 m² Sıcak Asfalt", "40 m² Kilitli Parke", "95 m² BSK Asfalt"]
    }
  };
  A.KURUM_ADLARI = Object.keys(A.KURUMLAR);

  /* Konya'nın 31 ilçesi: yetki ve filtre listeleri için */
  A.ILCE_ADLARI = ["Ahırlı", "Akören", "Akşehir", "Altınekin", "Beyşehir", "Bozkır", "Cihanbeyli", "Çeltik", "Çumra",
    "Derbent", "Derebucak", "Doğanhisar", "Emirgazi", "Ereğli", "Güneysınır", "Hadim", "Halkapınar", "Hüyük", "Ilgın",
    "Kadınhanı", "Karapınar", "Karatay", "Kulu", "Meram", "Sarayönü", "Selçuklu", "Seydişehir", "Taşkent", "Tuzlukçu",
    "Yalıhüyük", "Yunak"];

  /* Yalnızca demo verisinin koordinat dağılımı için (yaklaşık merkezler) */
  A.DEMO_ILCELER = [
    { ad: "Selçuklu", lat: 37.9350, lng: 32.4920, yayilim: 0.048, agirlik: 26, mahalleler: ["Bosna Hersek Mah.", "Yazır Mah.", "Sancak Mah.", "Nişantaş Mah.", "Feritpaşa Mah.", "Buhara Mah.", "Parsana Mah.", "Horozluhan Mah.", "Hocacihan Mah."] },
    { ad: "Meram", lat: 37.8520, lng: 32.4480, yayilim: 0.045, agirlik: 19, mahalleler: ["Havzan Mah.", "Yenişehir Mah.", "Aydoğdu Mah.", "Alavardı Mah.", "Konevi Mah.", "Melikşah Mah.", "Ateşbaz Veli Mah.", "Lalebahçe Mah."] },
    { ad: "Karatay", lat: 37.8780, lng: 32.5350, yayilim: 0.045, agirlik: 18, mahalleler: ["Fetih Mah.", "Akabe Mah.", "Aziziye Mah.", "Karkent Mah.", "Mengene Mah.", "Sedirler Mah.", "Büyüksinan Mah.", "İstiklal Mah."] },
    { ad: "Ereğli", lat: 37.5130, lng: 34.0480, yayilim: 0.028, agirlik: 6, mahalleler: ["Hacı Mütahir Mah.", "Barbaros Mah.", "Yunuslu Mah.", "Cinler Mah.", "Namık Kemal Mah."] },
    { ad: "Akşehir", lat: 38.3570, lng: 31.4160, yayilim: 0.025, agirlik: 5, mahalleler: ["Selçuk Mah.", "İstasyon Mah.", "Kileci Mah.", "Seyran Mah.", "Yeni Mah."] },
    { ad: "Beyşehir", lat: 37.6770, lng: 31.7240, yayilim: 0.025, agirlik: 5, mahalleler: ["Hamidiye Mah.", "Bahçelievler Mah.", "Dalyan Mah.", "Esentepe Mah."] },
    { ad: "Çumra", lat: 37.5730, lng: 32.7740, yayilim: 0.022, agirlik: 4, mahalleler: ["İzzetbey Mah.", "Baraj Mah.", "Meydan Mah.", "Bakkalbaşı Mah."] },
    { ad: "Seydişehir", lat: 37.4190, lng: 31.8450, yayilim: 0.022, agirlik: 4, mahalleler: ["Alaylar Bir Mah.", "Kızılcalar Mah.", "Ulukapı Mah.", "Değirmenci Mah."] },
    { ad: "Ilgın", lat: 38.2800, lng: 31.9140, yayilim: 0.020, agirlik: 3, mahalleler: ["Camiatik Mah.", "Şıhcarullah Mah.", "Fahrettin Altay Mah."] },
    { ad: "Cihanbeyli", lat: 38.6590, lng: 32.9240, yayilim: 0.020, agirlik: 2, mahalleler: ["Atatürk Mah.", "Karşıyaka Mah.", "Yeşilöz Mah."] },
    { ad: "Kulu", lat: 39.0910, lng: 33.0790, yayilim: 0.020, agirlik: 2, mahalleler: ["Camikebir Mah.", "Fatih Sultan Mehmet Mah.", "Yeni Mah."] },
    { ad: "Karapınar", lat: 37.7160, lng: 33.5520, yayilim: 0.020, agirlik: 2, mahalleler: ["Hacı İsa Mah.", "Sandıklı Mah.", "Reşadiye Mah."] },
    { ad: "Kadınhanı", lat: 38.2390, lng: 32.2110, yayilim: 0.018, agirlik: 1.5, mahalleler: ["Ünveren Mah.", "Tepebaşı Mah.", "Gündoğdu Mah."] },
    { ad: "Sarayönü", lat: 38.2610, lng: 32.4040, yayilim: 0.018, agirlik: 1.5, mahalleler: ["Batı İstasyon Mah.", "Fatih Mah.", "İnönü Mah."] },
    { ad: "Bozkır", lat: 37.1890, lng: 32.2460, yayilim: 0.016, agirlik: 1, mahalleler: ["Demirasaf Mah.", "Yukarı Mah.", "Cumhuriyet Mah."] }
  ];
  A.SOKAKLAR = ["Mevlana Cad.", "Ankara Cad.", "Yeni İstanbul Cad.", "Vatan Cad.", "Gürses Sok.", "Hacıveyiszade Bulvarı",
    "Dr. Sadık Ahmet Cad.", "Şehit Ömer Halisdemir Cad.", "Fetih Cad.", "Millet Cad.", "Gülbahçe Sok.", "15204. Sok.", "Beyşehir Cad.", "Atatürk Cad."];

  A.DURUM = {
    EKSIK_VAR: { etiket: "Eksik bildirildi", renk: "#B42318", sinif: "eksik" },
    KONTROL_BEKLIYOR: { etiket: "Kontrol bekliyor", renk: "#B7791F", sinif: "bekliyor" },
    ONAYLANDI: { etiket: "Sorunsuz / onaylı", renk: "#2F6B3A", sinif: "onay" },
    KONTROL_EDILMEDI: { etiket: "Kontrol edilmedi", renk: "#7B858A", sinif: "yok" }
  };
  A.KATEGORILER = ["Üstyapı / Asfalt / Parke", "Dolgu / Sıkıştırma", "Trafik / Güvenlik", "Moloz / Temizlik", "Ruhsat Sınırı / Metraj"];
  A.ROL = { YONETICI: "Yönetici", KONTROL: "Kontrol mühendisi", KURUM: "Kurum saha elemanı" };
  A.SURELER = [3, 7, 14, 30];

  /* ---------- Yardımcılar ---------- */
  A.esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };

  A.haversineM = function (lat1, lng1, lat2, lng2) {
    const r = Math.PI / 180;
    const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2 +
      Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lng2 - lng1) * r) / 2) ** 2;
    return Math.round(2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(a))));
  };

  /* Sunucudaki yetki kuralıyla aynı: yönetici hepsini, diğerleri kurum VE ilçe kesişimini görür */
  A.yetkiliMi = function (profil, kurum, ilce) {
    if (!profil) return false;
    if (profil.rol === "YONETICI") return true;
    return (profil.kurumlar.indexOf("ALL") >= 0 || profil.kurumlar.indexOf(kurum) >= 0) &&
           (profil.ilceler.indexOf("ALL") >= 0 || profil.ilceler.indexOf(ilce) >= 0);
  };

  const tarihSaat = new Intl.DateTimeFormat("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
  const tarihBicim = new Intl.DateTimeFormat("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Istanbul" });
  A.tarihSaat = function (iso) { return iso ? tarihSaat.format(new Date(iso)).replace(",", "") : ""; };
  A.tarih = function (iso) { return iso ? tarihBicim.format(new Date(iso)) : ""; };

  /* Eksiği olan ruhsat için kalan / geciken süre */
  A.sureDurumu = function (p, simdi) {
    if (!p || p.durum !== "EKSIK_VAR" || !p.sonTarih) return null;
    const ms = new Date(p.sonTarih).getTime() - (simdi || Date.now());
    if (ms < 0) {
      const g = Math.floor(-ms / A.GUN);
      return { tip: "gec", gun: g, etiket: g >= 1 ? g + " gün gecikti" : "Süre doldu" };
    }
    const g = Math.ceil(ms / A.GUN);
    return { tip: g <= 2 ? "yakin" : "var", gun: g, etiket: g + " gün kaldı" };
  };

  A.mesafeEtiket = function (m) {
    if (m == null) return "";
    return m < 1000 ? Math.round(m) + " m" : (m / 1000).toFixed(1).replace(".", ",") + " km";
  };

  /* ---------- DEMO veri üreteci ---------- */
  const ORNEK_EKSIKLER = [
    { kat: "Üstyapı / Asfalt / Parke", t: "Kazı sonrası kilitli parke tamiratı yapılmamış, yüzey kot farkı oluşmuş." },
    { kat: "Dolgu / Sıkıştırma", t: "Kanal dolgusunda kademeli sıkıştırma yapılmadığı için araç geçişinde oturma oluşmuş." },
    { kat: "Trafik / Güvenlik", t: "Gece reflektörlü ikaz bariyeri ve yönlendirme levhası eksik bırakılmış." },
    { kat: "Moloz / Temizlik", t: "Kazıdan çıkan hafriyat ve asfalt kırıkları yaya kaldırımı üzerinde bırakılmış." },
    { kat: "Ruhsat Sınırı / Metraj", t: "Ruhsat krokisinde belirtilen güzergah sınırı 4 metre aşılmış." }
  ];
  const DUZELTME_METNI = "Bildirilen eksiklik sahada giderildi, sıkıştırma ve üstyapı tamiratı tamamlandı.";

  function sr(seed) { const x = Math.sin(seed) * 10000; return x - Math.floor(x); }

  A.demoProfiller = function () {
    return [
      { id: "USR-1", ad: "Baş Kontrol Mühendisi", rol: "YONETICI", kurumlar: ["ALL"], ilceler: ["ALL"] },
      { id: "USR-2", ad: "Kontrol Müh. Ahmet Y.", rol: "KONTROL", kurumlar: ["ALL"], ilceler: ["Selçuklu"] },
      { id: "USR-3", ad: "Kontrol Müh. Zeynep K.", rol: "KONTROL", kurumlar: ["ALL"], ilceler: ["Meram", "Karatay"] },
      { id: "USR-4", ad: "KOSKİ Merkez Ekibi", rol: "KURUM", kurumlar: ["KOSKİ"], ilceler: ["Selçuklu", "Meram", "Karatay"] },
      { id: "USR-5", ad: "KOSKİ Taşra Ekibi", rol: "KURUM", kurumlar: ["KOSKİ"], ilceler: ["Ereğli", "Beyşehir", "Seydişehir", "Çumra"] },
      { id: "USR-6", ad: "MEPAŞ Saha Sorumlusu", rol: "KURUM", kurumlar: ["MEPAŞ"], ilceler: ["ALL"] },
      { id: "USR-7", ad: "Enerya Selçuklu-Karatay Ekibi", rol: "KURUM", kurumlar: ["Enerya"], ilceler: ["Selçuklu", "Karatay"] },
      { id: "USR-8", ad: "Türk Telekom Konya Ekibi", rol: "KURUM", kurumlar: ["Türk Telekom"], ilceler: ["ALL"] }
    ];
  };

  A.uretDemo = function () {
    const SIMDI = Date.now();
    const once = function (gun) { return new Date(SIMDI - gun * A.GUN).toISOString(); };
    const permits = [], events = [];
    let en = 0;
    const olay = function (o) { events.push(Object.assign({ id: "E-" + (++en), fotolar: [], enlem: null, boylam: null, uzaklikM: null, sonTarih: null, kategori: null }, o)); };
    const toplam = A.DEMO_ILCELER.reduce(function (a, d) { return a + d.agirlik; }, 0);
    const kontrolAd = function (ilce) { return ilce === "Selçuklu" ? "Kontrol Müh. Ahmet Y." : (ilce === "Meram" || ilce === "Karatay") ? "Kontrol Müh. Zeynep K." : "Baş Kontrol Mühendisi"; };

    for (let i = 1; i <= 1000; i++) {
      const r1 = sr(i * 13 + 7), r2 = sr(i * 29 + 11), r3 = sr(i * 47 + 19), r4 = sr(i * 71 + 3), r5 = sr(i * 89 + 5), r6 = sr(i * 53 + 23);
      let pick = r1 * toplam, ilceO = A.DEMO_ILCELER[0];
      for (let k = 0; k < A.DEMO_ILCELER.length; k++) {
        if (pick <= A.DEMO_ILCELER[k].agirlik) { ilceO = A.DEMO_ILCELER[k]; break; }
        pick -= A.DEMO_ILCELER[k].agirlik;
      }
      const kurum = A.KURUM_ADLARI[Math.floor(r2 * A.KURUM_ADLARI.length)];
      const K = A.KURUMLAR[kurum];
      const aci = r3 * Math.PI * 2, uz = Math.sqrt(r4) * ilceO.yayilim;
      const lat = Number((ilceO.lat + Math.cos(aci) * uz * 0.78).toFixed(5));
      const lng = Number((ilceO.lng + Math.sin(aci) * uz * 1.05).toFixed(5));
      const mahalle = ilceO.mahalleler[Math.floor(r3 * ilceO.mahalleler.length)];
      const adres = mahalle + " " + A.SOKAKLAR[Math.floor(r4 * A.SOKAKLAR.length)] + " No:" + (Math.floor(r5 * 140) + 1);
      const id = "PRM-" + i;
      const kontrolci = kontrolAd(ilceO.ad), kurumEkibi = kurum + " Saha Ekibi";
      const kat = function (n) { return ORNEK_EKSIKLER[(i + n) % ORNEK_EKSIKLER.length]; };

      let durum = "KONTROL_EDILMEDI";
      if (r5 < 0.22) durum = "EKSIK_VAR"; else if (r5 < 0.36) durum = "KONTROL_BEKLIYOR"; else if (r5 < 0.74) durum = "ONAYLANDI";

      olay({ ruhsatId: id, tur: "RUHSAT_OLUSTU", aciklama: ilceO.ad + " ilçesi " + mahalle + " güzergahı için " + kurum + " kazı ruhsatı kaydedildi.", kullaniciAd: "AYKOMEBİS Entegrasyon", rol: "SYSTEM", zaman: once(40 + Math.floor(r6 * 20)) });

      let aktifEksik = null, sonTarih = null, tekrar = 0;
      const sure = [3, 7, 7, 7, 14][i % 5];

      /* Önceki (reddedilen veya kapanan) eksik döngüleri */
      const donguEkle = function (eksikGunOnce, n) {
        const e = kat(n), duzGun = 1 + Math.floor(sr(i * 31 + n) * 4);
        olay({ ruhsatId: id, tur: "EKSIK_BILDIRILDI", kategori: e.kat, aciklama: e.t, kullaniciAd: kontrolci, rol: "KONTROL", zaman: once(eksikGunOnce), sonTarih: once(eksikGunOnce - sure) });
        olay({ ruhsatId: id, tur: "DUZELTME_YAPILDI", aciklama: DUZELTME_METNI, kullaniciAd: kurumEkibi, rol: "KURUM", zaman: once(eksikGunOnce - duzGun) });
      };

      if (durum === "EKSIK_VAR" || durum === "KONTROL_BEKLIYOR") {
        const g = durum === "EKSIK_VAR" ? 1 + Math.floor(r1 * 12) : 4 + Math.floor(r2 * 6);
        if (r3 < 0.2) { donguEkle(g + 9, 3); tekrar = 1; }
        const e = kat(0);
        aktifEksik = { kategori: e.kat, aciklama: e.t, tarih: once(g) };
        sonTarih = new Date(SIMDI - g * A.GUN + sure * A.GUN).toISOString();
        olay({ ruhsatId: id, tur: "EKSIK_BILDIRILDI", kategori: e.kat, aciklama: e.t, kullaniciAd: kontrolci, rol: "KONTROL", zaman: once(g), sonTarih: sonTarih });
        if (durum === "KONTROL_BEKLIYOR") {
          olay({ ruhsatId: id, tur: "DUZELTME_YAPILDI", aciklama: DUZELTME_METNI, kullaniciAd: kurumEkibi, rol: "KURUM", zaman: once(g - 1 - Math.floor(r4 * 2)) });
        }
      } else if (durum === "ONAYLANDI") {
        const onayGun = 1 + Math.floor(r1 * 18);
        const dongu = r3 < 0.1 ? 2 : r3 < 0.4 ? 1 : 0;
        const baslangic = onayGun + dongu * 6 + 3;
        for (let k = 0; k < dongu; k++) donguEkle(baslangic - k * 6, k);
        tekrar = Math.max(0, dongu - 1);
        olay({ ruhsatId: id, tur: "ONAYLANDI", aciklama: "Kazı dolgusu ve üstyapı kaplaması teknik şartnameye uygun bulundu, ruhsat kapatıldı.", kullaniciAd: kontrolci, rol: "KONTROL", zaman: once(onayGun) });
      }

      permits.push({
        id: id, ruhsatNo: "2026-AYK-" + (1000 + i), kurum: kurum, ilce: ilceO.ad, adres: adres,
        isTanimi: K.isler[Math.floor(r2 * K.isler.length)], metraj: K.yuzeyler[Math.floor(r3 * K.yuzeyler.length)],
        bitis: new Date(SIMDI + ((i % 28) + 1) * A.GUN).toISOString().slice(0, 10),
        lat: lat, lng: lng, durum: durum, aktifEksik: aktifEksik, sonTarih: sonTarih, tekrar: tekrar
      });
    }
    return { surum: 1, permits: permits, events: events, profiller: A.demoProfiller(), aktifKullanici: "USR-1" };
  };
})();
