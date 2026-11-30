/* İhale Takip: tarih motoru, kurallar ve arayüz.
   Kurallar ihale-veri.js'teki kaynak anahtarlarına atıf yapar. */
(function () {
  "use strict";
  var V = window.IhaleVeri, KAY = V.KAYNAK, L = V.LIMIT;
  var $ = function (id) { return document.getElementById(id); };
  var GUN = 864e5;

  /* ---------------- Tarih yardımcıları ---------------- */
  function gunNo(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
    return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / GUN) : null;
  }
  function isoYaz(g) { return new Date(g * GUN).toISOString().slice(0, 10); }
  function bugunNo() { var d = new Date(); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / GUN); }
  var FMT = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", weekday: "short", timeZone: "UTC" });
  var FMT_KISA = new Intl.DateTimeFormat("tr-TR", { month: "short", year: "numeric", timeZone: "UTC" });
  function yaz(g) { return FMT.format(new Date(g * GUN)); }
  function yil(g) { return new Date(g * GUN).getUTCFullYear(); }
  function haftaGunu(g) { return ((g + 4) % 7 + 7) % 7; } // 0 pazar

  var TATIL = {}, YARIM = {}, YUKLU = {};
  function yilYukle(y) {
    if (YUKLU[y]) return;
    YUKLU[y] = true;
    V.SABIT.forEach(function (md) { TATIL[gunNo(y + "-" + md)] = 1; });
    V.SABIT_YARIM.forEach(function (md) { YARIM[gunNo(y + "-" + md)] = 1; });
    var d = V.DINI[y];
    if (d) {
      d.tam.forEach(function (md) { TATIL[gunNo(y + "-" + md)] = 1; });
      d.yarim.forEach(function (md) { YARIM[gunNo(y + "-" + md)] = 1; });
    }
  }
  function tatilMi(g) {
    yilYukle(yil(g));
    var w = haftaGunu(g);
    return w === 0 || w === 6 || !!TATIL[g];
  }
  function tatilAdi(g) {
    var w = haftaGunu(g);
    return w === 6 ? "cumartesiye" : w === 0 ? "pazara" : "resmî tatile";
  }
  // Sürenin son günü tatile denk gelirse ilk iş günü (TBK md. 93)
  function son(g) {
    var k = g;
    while (tatilMi(k)) k++;
    return { g: k, kaydi: k !== g ? tatilAdi(g) : null };
  }
  function isGunuEkle(g, n) { var k = g, s = 0; while (s < n) { k++; if (!tatilMi(k)) s++; } return k; }
  function isGunuCikar(g, n) { var k = g, s = 0; while (s < n) { k--; if (!tatilMi(k)) s++; } return k; }
  function isGunuSay(a, b) { var s = 0; for (var k = a; k <= b; k++) if (!tatilMi(k)) s++; return s; }
  function ayEkle(g, n) {
    var d = new Date(g * GUN), y = d.getUTCFullYear(), m = d.getUTCMonth() + n, gun = d.getUTCDate();
    var ayinSonu = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return Math.round(Date.UTC(y, m, Math.min(gun, ayinSonu)) / GUN);
  }
  function ayIlkIsGunleri(y, m, n) { // ayın ilk n iş gününün sonuncusu
    var g = Math.round(Date.UTC(y, m, 1) / GUN) - 1;
    return isGunuEkle(g, n);
  }

  /* ---------------- Sayılar ---------------- */
  var TL = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });
  function tl(x) { return TL.format(Math.round(x)) + " TL"; }
  function sayiOku(id) {
    var v = String($(id).value || "").replace(/[^\d]/g, "");
    return v ? +v : null;
  }
  function tamOku(id, vars) { var v = parseInt($(id).value, 10); return isFinite(v) ? v : vars; }

  /* ---------------- Öğe ve dayanak ---------------- */
  function dayanakHTML(list) {
    return list.map(function (d) {
      var k = KAY[d[0]], metin = k.kisa + (d[1] ? " " + d[1] : "");
      return k.url ? '<a href="' + k.url + '" target="_blank" rel="noopener" title="' + k.ad + '">' + metin + "</a>"
                   : '<span title="' + k.ad + '">' + metin + "</span>";
    }).join(", ");
  }
  var ETIKET = { son: "en geç", erken: "en erken", girdi: "girdiğiniz", tahmini: "tahmini", tekrar: "tekrarlı", bilgi: "bilgi" };

  /* ---------------- İlan kademesi ---------------- */
  function esikBul(tur, idareTur) {
    return tur === "yapim" ? L.esik.yapim : (idareTur === "genel" ? L.esik.malHizmetGenel : L.esik.malHizmetDiger);
  }
  function ilanKademe(tur, ym, usul, esikUstu, kisalt) {
    var yapim = tur === "yapim";
    if (usul === "pazarlik-bc" || usul === "pazarlik-f")
      return { gun: null, ad: "İlan zorunlu değil", aciklama: "21 inci maddenin (b), (c) ve (f) bentlerine göre yapılan pazarlıkta ilan zorunlu değildir; en az üç istekli davet edilir." };
    if (esikUstu) {
      if (usul === "belli") return { gun: 40, onYeterlik: 14, ad: "13/a: ön yeterlik 14, davet 40 gün", aciklama: "Eşik değer ve üstünde belli istekliler arasında ihalede ön yeterlik ilanı son başvuru tarihinden en az 14 gün önce yayımlanır; yeterli bulunan adaylara ihale tarihinden en az 40 gün önce davet gönderilir." };
      if (usul === "pazarlik-ade") return { gun: 25, ad: "13/a: 25 gün", aciklama: "Eşik değer ve üstünde 21/a, d, e pazarlıkta ilan ihale tarihinden en az 25 gün önce yayımlanır." };
      return kisalt
        ? { gun: 28, ad: "13/a: 28 gün (kısaltmalı)", aciklama: "Eşik değer ve üstünde açık ihalede ilan süresi 40 gündür. İlan elektronik ortamda hazırlanıp gönderilirse 7 gün, doküman EKAP'tan doğrudan erişime açılırsa 5 gün kısaltılabilir; böylece en az 28 gün olur." }
        : { gun: 40, ad: "13/a: 40 gün", aciklama: "Eşik değer ve üstünde açık ihalede ilan, ihale tarihinden en az 40 gün önce Kamu İhale Bülteninde yayımlanır. Elektronik ilan ve EKAP'tan doküman erişimiyle 28 güne kısaltılabilir." };
    }
    var b1 = yapim ? L.ilan.b1.yapim : L.ilan.b1.malHizmet, b2 = yapim ? L.ilan.b2.yapim : L.ilan.b2.malHizmet;
    var gun = ym <= b1 ? 7 : ym <= b2 ? 14 : 21, alt = ym <= b1 ? "13/b-1" : ym <= b2 ? "13/b-2" : "13/b-3";
    if (usul === "belli") return { gun: null, onYeterlik: 7, ad: alt + ": ön yeterlik 7 gün", aciklama: "Eşik değerin altında belli istekliler arasında ihalede ön yeterlik ilanı son başvuru tarihinden en az 7 gün önce yayımlanır. Davet süresi için 4734 md. 13'e ve ihale dokümanına bakın." };
    return { gun: gun, ad: alt + ": " + gun + " gün", aciklama: "Yaklaşık maliyet eşik değerin altında. 2026 kademelerine göre ilan, ihale tarihinden en az " + gun + " gün önce yayımlanır (" + (yapim ? "yapım" : "mal/hizmet") + ": 7 gün ≤ " + tl(b1) + ", 14 gün ≤ " + tl(b2) + ", üstü 21 gün)." };
  }
  function itirazBedeli(ym) { for (var i = 0; i < L.itirazBedeli.length; i++) if (ym <= L.itirazBedeli[i][0]) return L.itirazBedeli[i][1]; return null; }

  /* ================= İDARE ================= */
  function idareGirdi() {
    var tur = $("i-tur").value;
    return {
      tur: tur, usul: $("i-usul").value, idareTur: $("i-idaretur").value,
      ym: sayiOku("i-ym") || 0, ihale: gunNo($("i-ihale").value), gecerlilik: tamOku("i-gecerlilik", 90),
      kisalt: $("i-kisalt").checked, karar: gunNo($("i-karar").value), onay: gunNo($("i-onay").value),
      imza: gunNo($("i-imza").value), bedel: sayiOku("i-bedel"), yabanci: $("i-yabanci").checked,
      yer: gunNo($("i-yer").value), yerSure: tamOku("i-yersure", null), sure: tamOku("i-sure", null),
      sozTur: $("i-soztur").value, ff: $("i-ff").checked, garanti: tamOku("i-garanti", tur === "yapim" ? 12 : 0)
    };
  }

  function idareHesapla(G) {
    var A = [], U = [], ozet = [], tem = [];
    var yapim = G.tur === "yapim", mal = G.tur === "mal", bc = G.usul === "pazarlik-bc";
    var bedel = G.bedel || G.ym, esik = esikBul(G.tur, G.idareTur), esikUstu = G.ym >= esik;
    var ilan = ilanKademe(G.tur, G.ym, G.usul, esikUstu, G.kisalt);

    if (G.usul === "pazarlik-f" && G.ym > L.pazarlikF) U.push("Yaklaşık maliyet 21/f pazarlık sınırını (" + tl(L.pazarlikF) + ") aşıyor; bu usul kullanılamaz (4734 md. 21/f).");
    if (G.usul === "pazarlik-f" && G.tur === "yapim") U.push("21/f bendi yalnız mamul mal, malzeme ve hizmet alımları içindir; yapım işinde bu usul kullanılamaz.");

    ozet.push(["Eşik değer", esikUstu ? "Üstünde" : "Altında", tl(esik)]);
    ozet.push(["İlan", ilan.gun ? ilan.gun + " gün" : (ilan.onYeterlik ? "Ön yeterlik " + ilan.onYeterlik + " gün" : "Zorunlu değil"), ilan.gun || ilan.onYeterlik ? ilan.ad.split(":")[0] : "md. 21"]);

    /* --- İlan ve teklif --- */
    if (!G.ihale) {
      U.push("Hesaplama için ihale (son teklif) tarihini girin.");
    } else {
      if (ilan.gun) A.push({ faz: "ihale", g: G.ihale - ilan.gun, tur: "son", geri: true,
        baslik: G.usul === "belli" ? "Teklife davet mektupları için son gün" : "İlanın Kamu İhale Bülteninde yayımlanması için son gün",
        kisa: ilan.ad, detay: [ilan.aciklama, "İlan ve ihale dokümanı EKAP üzerinden erişime açılır. Uluslararası ilan yapılan ihalelerde bu sürelere 12 gün eklenir. Ödeneği bulunmayan iş için ihaleye çıkılamaz ve yaklaşık maliyet ilan tarihinden önce hesaplanıp gizli tutulur (md. 5, 9)."],
        dayanak: [["K4734", "md. 13"], ["TEB26", ""], ["KIGT", "md. 13"]] });
      else if (ilan.onYeterlik) A.push({ faz: "ihale", g: null, tur: "bilgi", baslik: "Ön yeterlik ilanı", kisa: "Son başvuru tarihinden en az " + ilan.onYeterlik + " gün önce", detay: [ilan.aciklama], dayanak: [["K4734", "md. 13, 20"]] });
      else A.push({ faz: "ihale", g: null, tur: "bilgi", baslik: "İlan", kisa: ilan.ad, detay: [ilan.aciklama], dayanak: [["K4734", "md. 21"]] });

      var zey = G.ihale - 10;
      if (!ilan.gun || zey > G.ihale - ilan.gun) A.push({ faz: "ihale", g: zey, tur: "son", geri: true, baslik: "Zeyilname için son gün",
        kisa: "Dokümanda değişiklik, son teklif gününden en az 10 gün önce bildirilmeli",
        detay: ["İhale dokümanında değişiklik gerekirse zeyilname düzenlenir ve dokümanı alan ya da EKAP'tan indiren herkese son teklif verme gününden en az 10 gün önce bildirilir.", "Zeyilname nedeniyle ihale tarihi bir defaya mahsus en fazla 20 gün ertelenebilir. Açıklama talepleri için süre idari şartnamede yazılıdır."],
        dayanak: [["K4734", "md. 29"]] });

      A.push({ faz: "ihale", g: isGunuCikar(G.ihale, 3), tur: "son", baslik: "İlana ve dokümana şikâyet için son gün",
        kisa: "İhale tarihinden 3 iş günü öncesine kadar idareye",
        detay: ["İlan veya ihale dokümanı hükümlerine yönelik şikâyetler, teklif verilmeden önce en geç ihale tarihinden üç iş günü öncesine kadar idareye yapılabilir. Bu şikâyetler aynı zamanda farkına varılan tarihten itibaren " + (bc ? "5" : "10") + " günlük genel süreyi de aşamaz."],
        dayanak: [["K4734", "md. 55"], ["BASVY", ""]] });

      var ihaleOge = { faz: "ihale", g: G.ihale, tur: "girdi", baslik: "İhale tarihi (son teklif günü)", kisa: "Teklifler belirtilen saatte açılır",
        detay: ["Teklifler, ihale dokümanında belirtilen saatte komisyonca açılır ve değerlendirilir. Değerlendirmede eksik belgeler tamamlatılabilir, aşırı düşük teklifler için açıklama istenir.", "İhale tarihi tatile denk gelirse ihale, tatili izleyen ilk iş gününde aynı yer ve saatte yapılır."],
        dayanak: [["K4734", "md. 36–38"], ["K4734", "md. 62/g"]] };
      if (tatilMi(G.ihale)) { ihaleOge.dikkat = "Girdiğiniz ihale tarihi " + tatilAdi(G.ihale) + " denk geliyor; ihale ilk iş gününde aynı saatte yapılır."; U.push(ihaleOge.dikkat); }
      A.push(ihaleOge);

      var gec = son(G.ihale + G.gecerlilik);
      A.push({ faz: "ihale", g: gec.g, kaydi: gec.kaydi, tur: "son", baslik: "Tekliflerin geçerlilik süresi biter",
        kisa: G.gecerlilik + " gün; sözleşme bu süre içinde imzalanmalı",
        detay: ["Teklif geçerlilik süresi idari şartnamede yazılıdır. Gerekirse idare, koşullar değişmeden ve isteklinin kabulüyle, bu süreyi en fazla şartnamedeki süre kadar uzatabilir. Geçici teminat mektuplarının süresi de buna göre uzatılır."],
        dayanak: [["K4734", "md. 32"]] });

      tem.push({ ad: "Geçici teminat", tutar: "Teklif bedelinin en az %3'ü" + (G.ym ? "<br><small>yaklaşık maliyet üzerinden ≈ " + tl(G.ym * 0.03) + "</small>" : ""),
        ne: "Teklifle birlikte. Teminat mektubunun bitiş tarihi en erken <strong>" + yaz(G.ihale + G.gecerlilik + 30) + "</strong> olmalı (teklif geçerlilik süresi + 30 gün).",
        iade: "İhale üzerinde kalan istekli kesin teminatı verip sözleşmeyi imzalayınca; diğer isteklilere idari şartnamedeki esaslara göre. İstekli sözleşmeyi imzalamazsa gelir kaydedilir.",
        dayanak: [["K4734", "md. 33–35, 44"]] });
    }

    /* --- Karar ve sözleşme --- */
    var onayG = null, onayTah = false;
    if (G.karar) {
      A.push({ faz: "karar", g: G.karar, tur: "girdi", baslik: "İhale komisyonu kararı", kisa: "Karar ihale yetkilisine sunulur", detay: ["Komisyon, ekonomik açıdan en avantajlı teklifi belirleyerek gerekçeli kararını ihale yetkilisinin onayına sunar."], dayanak: [["K4734", "md. 40"]] });
    }
    if (G.onay) { onayG = G.onay; }
    else if (G.karar) {
      onayG = isGunuEkle(G.karar, 5);
      A.push({ faz: "karar", g: onayG, tur: "son", baslik: "İhale kararının onayı için son gün", kisa: "Komisyon kararından itibaren 5 iş günü",
        detay: ["İhale yetkilisi, karar tarihini izleyen en geç beş iş günü içinde ihale kararını onaylar veya gerekçesini belirterek iptal eder."], dayanak: [["K4734", "md. 40"]] });
    }
    if (G.onay) A.push({ faz: "karar", g: G.onay, tur: "girdi", baslik: "İhale kararı onaylandı", kisa: "Onay tarihi", detay: ["Onay, komisyon kararından itibaren en geç beş iş günü içinde verilir."], dayanak: [["K4734", "md. 40"]] });

    var imzaSon = null, bekSon = null;
    if (onayG != null) {
      var bil = son(onayG + 3);
      A.push({ faz: "karar", g: bil.g, kaydi: bil.kaydi, tur: G.onay ? "son" : "tahmini", baslik: "Kesinleşen ihale kararının isteklilere bildirimi",
        kisa: "Onaydan itibaren en geç 3 gün", detay: ["Onaylanan ihale kararı, onay tarihini izleyen en geç üç gün içinde ihale üzerinde bırakılan dahil bütün isteklilere bildirilir.", "EKAP üzerinden ya da elektronik ortamda yapılan bildirimlerde bildirim tarihi tebliğ tarihi sayılır."],
        dayanak: [["K4734", "md. 41, 65"]] });
      var bk = son(bil.g + (bc ? 5 : 10));
      bekSon = bk.g;
      A.push({ faz: "karar", g: bk.g, kaydi: bk.kaydi, tur: G.onay ? "son" : "tahmini", baslik: "Bekleme ve şikâyet süresinin son günü",
        kisa: (bc ? "5" : "10") + " gün dolmadan sözleşme imzalanamaz",
        detay: ["Kesinleşen ihale kararının bildiriminden itibaren " + (bc ? "beş (21/b-c pazarlık)" : "on") + " gün geçmeden sözleşme imzalanamaz. Bu süre içinde karara karşı idareye şikâyet yapılabilir.", "Şikâyet olursa idare 10 gün içinde karar verir; itirazen şikâyet yapılırsa Kurum nihai kararını verene kadar sözleşme imzalanamaz. Süreleri aşağıdaki “Bir şey olursa” bölümünden hesaplayabilirsiniz."],
        dayanak: [["K4734", "md. 41, 55, 56"]] });
      var dv = son(bk.g + 3);
      A.push({ faz: "karar", g: dv.g, kaydi: dv.kaydi, tur: G.onay ? "son" : "tahmini", baslik: "Sözleşmeye davet için son gün",
        kisa: "Bekleme süresinin bitiminden itibaren 3 gün",
        detay: ["41 inci maddedeki sürelerin bitimini, ön mali kontrol gereken hallerde bu kontrolün tamamlandığı tarihi izleyen günden itibaren üç gün içinde ihale üzerinde kalan istekliye, tebliğden itibaren on gün içinde kesin teminatı verip sözleşmeyi imzalaması bildirilir."],
        dayanak: [["K4734", "md. 42"]] });
      var im = son(dv.g + 10 + (G.yabanci ? 12 : 0));
      imzaSon = im.g;
      var kurum = bedel > L.kurumPayiAlt ? "Sözleşme bedeli " + tl(L.kurumPayiAlt) + "'yi aştığı için onbinde beş Kurum payı (≈ " + tl(bedel * 0.0005) + ") yüklenici tarafından yatırılır; idare imza aşamasında bunu arar." : "Sözleşme bedeli " + tl(L.kurumPayiAlt) + "'yi aşmadığı için Kurum payı alınmaz.";
      A.push({ faz: "karar", g: im.g, kaydi: im.kaydi, tur: G.onay ? "son" : "tahmini", baslik: "Kesin teminat ve sözleşme imzası için son gün",
        kisa: "Davetin tebliğinden itibaren 10 gün" + (G.yabanci ? " + 12 gün (yabancı istekli)" : ""),
        detay: ["İstekli, davetin tebliğinden itibaren on gün içinde ihale bedelinin %6'sı oranında kesin teminatı verip sözleşmeyi imzalar. İdare imzadan önce isteklinin ihalelere katılmaktan yasaklı olmadığını Kurumdan teyit eder.", kurum,
          "İstekli imzalamazsa geçici teminatı gelir kaydedilir; idare ekonomik açıdan en avantajlı ikinci teklif sahibiyle sözleşme imzalayabilir. İdare süresinde imzalamazsa istekli, sürenin bitiminden itibaren beş gün içinde on gün süreli noter ihbarıyla taahhüdünden vazgeçebilir."],
        dikkat: "Sınır değerin altındaki tekliflerde kesin teminat oranı ve tutarı ihale dokümanında farklı belirlenmiş olabilir.",
        dayanak: [["K4734", "md. 42–45"], ["K4734", "md. 53/j"]] });
    } else if (G.ihale) {
      A.push({ faz: "karar", g: null, tur: "bilgi", baslik: "Karar ve sözleşme süreleri",
        kisa: "Komisyon kararı ya da onay tarihini girince tarihler hesaplanır",
        detay: ["Sıra: komisyon kararı → en geç 5 iş günü içinde onay → en geç 3 gün içinde bildirim → " + (bc ? "5" : "10") + " gün bekleme (şikâyet süresi) → 3 gün içinde sözleşmeye davet → tebliğden itibaren 10 gün içinde kesin teminat ve imza. Komisyon kararından imzaya kadar en çok yaklaşık 5 hafta geçer."],
        dayanak: [["K4734", "md. 40–42"]] });
    }

    var imzaG = G.imza != null ? G.imza : imzaSon, imzaTah = G.imza == null;
    if (G.imza != null) {
      A.push({ faz: "karar", g: G.imza, tur: "girdi", baslik: "Sözleşme imzalandı", kisa: "Bundan sonraki süreler bu tarihe göre", detay: ["Kesin teminat alınmış, Kurum payı (gerekiyorsa) yatırılmış ve yasaklılık teyidi yapılmış olmalıdır."], dayanak: [["K4734", "md. 42–43"]] });
      if (bekSon != null && G.imza <= bekSon) U.push("Girdiğiniz imza tarihi bekleme süresi dolmadan önce. 4734 md. 41'e göre bu süre geçmeden sözleşme imzalanamaz.");
      if (imzaSon != null && !(G.onay == null) && G.imza > imzaSon) U.push("Girdiğiniz imza tarihi, onay tarihine göre hesaplanan en geç imza tarihinden (" + yaz(imzaSon) + ") sonra. Davet tarihi farklıysa sorun olmayabilir; davetin tebliğ tarihini kontrol edin.");
    }
    if (G.ihale && imzaG != null && imzaG > son(G.ihale + G.gecerlilik).g) U.push("İmza tarihi teklif geçerlilik süresinin sonundan sonra kalıyor. İstekliden süre uzatımı alınması gerekir (4734 md. 32).");
    if (imzaG != null) ozet.push(["Sözleşme imzası", (imzaTah ? "≈ " : "") + yazKisa(imzaG), imzaTah ? "en geç (tahmini)" : "girdiğiniz"]);

    /* --- Yürütme --- */
    var basG = null, basTah = false;
    if (G.yer != null) basG = G.yer;
    else if (G.yerSure && imzaG != null) { basG = son(imzaG + G.yerSure).g; basTah = true; }

    var basAd = yapim ? "Yer teslimi" : mal ? "Teslim süresinin başlangıcı" : "İşe başlama";
    if (basG == null && mal && imzaG != null) { basG = imzaG; basTah = imzaTah; }
    if (basG == null) {
      A.push({ faz: "yurutme", g: null, tur: "bilgi", baslik: basAd, kisa: "Tarih ya da sözleşmedeki süre girilmedi",
        detay: [yapim ? "Tip sözleşmeye göre sözleşmenin imzalandığı tarihten itibaren sözleşmede yazılı gün içinde Yapım İşleri Genel Şartnamesine göre yer teslimi yapılarak işe başlanır." : "İşe başlama tarihi ya da süresi sözleşmede yazılıdır."],
        dayanak: yapim ? [["TIPYS", "md. 9"], ["YIGS", "md. 6"]] : [["K4735", "md. 7"]] });
    } else {
      if (yapim) {
        A.push({ faz: "yurutme", g: basG, tur: G.yer != null ? "girdi" : (imzaTah ? "tahmini" : "son"), baslik: "Yer teslimi ve işe başlama",
          kisa: G.yer != null ? "Yer teslim tutanağı" : "İmzadan itibaren " + G.yerSure + " gün (sözleşmedeki süre)",
          detay: ["Yer teslimi komisyonca yapılır ve tutanağa bağlanır; tutanağın imzalanmasıyla yer teslim edilmiş olur ve işin süresi başlar. Yüklenici hazır bulunmazsa durum tutanakla belirlenir, süre yine başlar.",
            "Yükleniciden kaynaklanmayan bir engel varsa yer teslimi bu durum tutanağa yazılarak yapılır; işin süresi başlamış ama iş durdurulmuş sayılır. Engel kalkınca idare işi en geç beş iş günü içinde yeniden başlatır.",
            "Uygulama projesini idare hazırlayacaksa, ilgili imalata başlamadan en az 15 gün önce yükleniciye teslim eder. Birim fiyatlı işlerde onaylı uygulama projesi olmayan kısımlara başlanamaz."],
          dikkat: "Yer teslimindeki gecikme işi geciktirirse iş süresi gecikme kadar uzatılır.",
          dayanak: [["TIPYS", "md. 9"], ["YIGS", "md. 6, 11, 12"]] });
        A.push({ faz: "yurutme", g: basG, tur: "bilgi", baslik: "İnşaat sigortası (bütün riskler) başlar", kisa: "İşe başlamadan geçici kabule kadar",
          detay: ["Yüklenici, işe başlama tarihinden geçici kabule kadar işi ve işyerindeki araç, makine ve malzemeyi doğal afet, yangın, hırsızlık, sabotaj gibi risklere karşı sigortalatır; geçici kabulden kesin kabule kadar genişletilmiş bakım devresi teminatlı sigorta gerekir. Üçüncü şahıs sorumluluk sigortası da yaptırılır.",
            "Tüm riskler için muafiyet en çok %2, deprem, sel, heyelan ve terör riskleri için müşterek sigorta en çok %20 olabilir. Her hakediş onayından önce poliçe ve prim ödeme belgesi istenir."],
          dayanak: [["K4735", "md. 9"], ["YIGS", "md. 9"]] });
        var ip = son(basG + 15);
        A.push({ faz: "yurutme", g: ip.g, kaydi: ip.kaydi, tur: basTah || G.yer == null ? "tahmini" : "son", baslik: "İş programının idareye verilmesi", kisa: "Yer tesliminden itibaren 15 gün",
          detay: ["Yüklenici iş programını yer tesliminden itibaren on beş gün içinde, sözleşme bedeli üzerinden, imalatların niteliği, yapım süreleri ve ödenek dağılımını dikkate alarak hazırlayıp idareye verir. İdare sözleşmede yazılı süre içinde onaylar.",
            "Uygun bulunmazsa gerekçesi bildirilir ve bir defaya mahsus olmak üzere cezasız beş gün süre verilir.",
            "Süre uzatımı, iş artışı ya da benzeri bir değişiklik bildirildiğinde revize iş programı bildirimden itibaren yedi gün içinde verilir."],
          dikkat: "Değişirse: süre uzatımı veya iş artışında revize iş programı 7 gün içinde. Hesap için “Bir şey olursa” bölümüne bakın.",
          dayanak: [["YIGS", "md. 17"], ["TIPYS", "md. 12"]] });
        A.push({ faz: "yurutme", g: null, tur: "bilgi", baslik: "Teknik personel bildirimi", kisa: "İş programının tebliğinden itibaren 10 gün",
          detay: ["Yüklenici teknik personelini iş programının tebliğinden itibaren on gün içinde idareye bildirir; idare on gün içinde yanıt vermezse personel kabul edilmiş sayılır. Usulüne uygun bildirim yapılmadan imalat yapılamaz; eksik ya da geç bildirimde personel başına günlük ceza uygulanır.", "Yüklenici, iş programına uygun olarak makine, araç ve yardımcı tesisleri hazır bulundurur."],
          dayanak: [["YIGS", "md. 19"]] });
        A.push({ faz: "yurutme", g: null, tur: "bilgi", baslik: "Alt yüklenici onayı", kisa: "Alt yüklenici işe başlamadan önce idare onayı",
          detay: ["Alt yükleniciler işe başlamadan önce idarenin onayına sunulur. İhale dokümanında başka oran yoksa bir alt yükleniciye sözleşme bedelinin %30'undan, alt yüklenicilerin tamamına %50'sinden fazlası yaptırılamaz.", "Aynı ihalede teklif veren ya da ön yeterlik başvurusu yapan ve ihalelere katılmaktan yasaklı olanlar alt yüklenici olamaz. Yüklenici alt yüklenicilerin işlerinden de sorumludur."],
          dayanak: [["YIGS", "md. 20"], ["K4735", "md. 7/d"]] });
      } else {
        A.push({ faz: "yurutme", g: basG, tur: G.yer != null ? "girdi" : (basTah || imzaTah ? "tahmini" : "son"), baslik: mal ? "Teslim süresi başlar" : "İşe başlama",
          kisa: mal ? (G.yer != null ? "Girdiğiniz tarih" : "Sözleşme imzası") : (G.yer != null ? "Girdiğiniz tarih" : "İmzadan itibaren " + G.yerSure + " gün"),
          detay: ["İşe başlama ve bitirme tarihleri ya da süreleri sözleşmede yazılıdır; sözleşmede bulunması zorunlu hususlardandır."],
          dayanak: [["K4735", "md. 7"]] });
      }

      if (G.sure) {
        var bitG = basG + G.sure;
        A.push({ faz: "yurutme", g: bitG, tur: basTah || G.yer == null ? "tahmini" : "son", baslik: mal ? "Teslim süresi biter" : "İşin bitim tarihi",
          kisa: G.sure + " gün" + (yapim ? " (yer tesliminden itibaren)" : ""),
          detay: [yapim ? "İş süresi yer teslim tarihinden başlar. Mücbir sebep ya da idareden kaynaklanan gecikmede süre uzatımı verilebilir; mücbir sebep olayından itibaren 20 gün içinde yazılı bildirim ve belgeler gerekir. İdareden kaynaklanan gecikmelerde 20 günlük bildirim şartı aranmaz." : "Mücbir sebep halinde yüklenici olaydan itibaren 20 gün içinde idareye yazılı bildirimde bulunmalı ve belgelendirmelidir.",
            "İş süresinde bitirilmezse sözleşmedeki gecikme cezası uygulanır. Gecikme ve aykırılıklar devam ederse idare en az 10 gün süreli ihtardan sonra sözleşmeyi feshedebilir; kesin ve ek kesin teminatlar gelir kaydedilir."],
          dikkat: "Değişirse: süre uzatımı verilirse bu tarih ve sonraki tüm kabul tarihleri ileri kayar.",
          dayanak: yapim ? [["TIPYS", "md. 9"], ["YIGS", "md. 29"], ["K4735", "md. 10, 20"]] : [["K4735", "md. 7, 10, 20"]] });
        ozet.push([mal ? "Teslim süresi sonu" : "İşin bitimi", (basTah || G.yer == null ? "≈ " : "") + yazKisa(bitG), G.sure + " gün"]);

        if (yapim) {
          // Hakediş: bugünden sonraki ilk dönem
          var hk = hakedisSonraki(basG, bitG);
          if (hk) A.push({ faz: "yurutme", g: hk, tur: "tekrar", baslik: "Aylık hakediş (her ayın ilk 5 iş günü)", kisa: "Sıradaki dönem gösteriliyor",
            detay: ["Geçici hakediş raporları yüklenicinin başvurusu üzerine her ayın ilk beş iş günü içinde düzenlenir; başvuru yoksa idare aynı ay içinde düzenleyebilir. Raporu yapı denetim görevlisi ve yüklenici imzalar.",
              "Tip sözleşmeye göre hakediş raporu, yüklenicinin imzalayıp idareye verdiği tarihten itibaren en geç 30 gün içinde onaylanır, onayı izleyen en geç 30 gün içinde tahakkuka bağlanır ve tahakkuktan itibaren en geç 15 gün içinde ödenir. Sözleşmede farklı süre yazılmış olabilir.",
              "Hakediş raporuna itiraz tahakkuka kadar yapılabilir; en geç kesin hesabın teslim tarihine kadar dilekçeyle bildirilir."],
            dayanak: [["YIGS", "md. 39"], ["TIPYS", "md. 11"]] });
        }
        A.push({ faz: "yurutme", g: null, tur: "bilgi", baslik: "İş artışı ve sözleşme değişikliği sınırları", kisa: G.sozTur === "goturu" && yapim ? "Anahtar teslimi götürü bedelde en çok %10" : "Birim fiyatlı işlerde en çok %20",
          detay: ["Öngörülemeyen durumlar nedeniyle zorunlu hale gelen iş artışı, sözleşmeye esas proje içinde kalmak ve asıl işten ayrılması teknik ya da ekonomik olarak mümkün olmamak şartıyla yapılabilir: anahtar teslimi götürü bedel yapım işlerinde sözleşme bedelinin %10'una, birim fiyatlı mal, hizmet ve yapım işlerinde %20'sine kadar (birim fiyatlı yapımda Cumhurbaşkanı %40'a kadar artırabilir).",
            "Bunun dışında sözleşmede yalnız işin yapılma ya da teslim yeri ile işin süresinden önce bitirilmesi kaydıyla süre ve ödeme şartları, bedel aşılmadan ve karşılıklı anlaşmayla değiştirilebilir."],
          dayanak: [["K4735", "md. 15, 24"]] });

        /* --- Kabul ve teminat --- */
        var kt = bedel * 0.06;
        if (yapim) {
          var tAy = Math.max(G.garanti || 0, 0);
          if (tAy < 12) U.push("Yapım işlerinde sözleşmede aksi yazmıyorsa teminat (bakım) süresi en az 12 aydır (YİGŞ md. 42).");
          var tAyH = tAy || 12;
          A.push({ faz: "kabul", g: bitG, tur: "tahmini", baslik: "Geçici kabul başvurusu", kisa: "İş bitince yüklenici yazıyla başvurur",
            detay: ["İş bitince yüklenici geçici kabul için idareye yazıyla başvurur; ön inceleme yapılır. İş kabule hazırsa geçici kabul komisyonu kurulur.",
              "Hazır değilse durum üç gün içinde rapora bağlanır ve yükleniciye eksikleri gidermesi için en az on gün süre verilir. Eksik ve kusurların bedeli sözleşme bedelinin %5'ini aşıyorsa komisyon gönderilmez.",
              "Kullanımı engellemeyen küçük kusurlar nefaset kesintisiyle kabul edilebilir; müstakil kullanıma uygun bölümler için kısmi kabul yapılabilir."],
            dayanak: [["YIGS", "md. 41"], ["YMKY", ""]] });
          A.push({ faz: "kabul", g: bitG, tur: "tahmini", baslik: "Kesin teminatın yarısının iadesi", kisa: "Geçici kabul tutanağının onayından sonra, SGK ilişiksizlik belgesiyle",
            detay: ["Eksik ve kusurlar giderilip geçici kabul tutanağı onaylandıktan sonra kesin teminatın ve varsa ek kesin teminatın yarısı (" + tl(kt / 2) + ") iade edilir. İade için SGK'dan ilişiksiz belgesi gerekir; getirilmezse idare SGK'ya sorar."],
            dikkat: G.sozTur === "birim" ? "Birim fiyatlı sözleşmelerde Tip Sözleşme md. 30'a göre (1.9.2025 değişikliği) kesin hesaplar için yapılan iş tutarının %3'ü karşılığında teminat mektubu alınır ve kesin hesaplar onaylanmadan iade edilmez. Koşullar için sözleşmenizin 30. maddesine bakın." : null,
            dayanak: G.sozTur === "birim" ? [["K4735", "md. 13"], ["YIGS", "md. 45"], ["TIPYS", "md. 30"]] : [["K4735", "md. 13"], ["YIGS", "md. 45"]] });
          A.push({ faz: "kabul", g: ayEkle(bitG, 6), tur: "tahmini", baslik: "Kesin hesapların tamamlanması", kisa: "Geçici kabulden itibaren en geç 6 ay",
            detay: ["Geçici kabulden sonra kesin metraj ve kesin hesaplar başlar ve geçici kabul tarihinden itibaren en geç altı ay içinde tamamlanır. Yükleniciye inceleme ve itiraz için 60 gün verilir; idare teslim edilen kesin hesapları altı ay içinde inceleyip onaylar; kesin hakediş raporu onaydan sonra 30 gün içinde düzenlenir."],
            dayanak: [["YIGS", "md. 40"]] });
          var kk = ayEkle(bitG, tAyH);
          A.push({ faz: "kabul", g: kk, tur: "tahmini", baslik: "Teminat süresi biter, kesin kabul", kisa: tAyH + " ay teminat (bakım) süresi",
            detay: ["Geçici kabul ile kesin kabul arasındaki teminat süresi, sözleşmede aksi yoksa yapım işlerinde en az 12 aydır. Bu sürede periyodik bakım ve gerekli değişiklikler yükleniciye aittir.",
              "Süre dolunca yüklenicinin yazılı başvurusu üzerine (başvurmazsa idarece) kesin kabul komisyonu kurulur. Kusur varsa süre verilir; gecikmede günlük gecikme cezasının %10'u uygulanır, gecikme 30 günü aşarsa idare kusurları yüklenici hesabına giderebilir."],
            dayanak: [["YIGS", "md. 42–44"], ["YMKY", ""]] });
          A.push({ faz: "kabul", g: kk, tur: "tahmini", baslik: "Kalan kesin teminatın iadesi", kisa: "Kesin kabul onayından sonra, SGK ilişiksizlikle",
            detay: ["SGK ilişiksiz belgesi getirilip kesin kabul tutanağı onaylandıktan sonra kalan teminat (" + tl(kt / 2) + ") iade edilir. Bu işten doğan idare ya da SGK borçları ve vergi kesintileri kesin kabule kadar ödenmezse teminat paraya çevrilip borca mahsup edilir."],
            dayanak: [["K4735", "md. 13"], ["YIGS", "md. 45"]] });
          A.push({ faz: "kabul", g: ayEkle(kk, 24), tur: "tahmini", baslik: "İade istenmeyen teminat mektupları hükümsüz kalır", kisa: "Kesin hesap ve kesin kabul onayından itibaren 2 yıl",
            detay: ["Kesin hesap ve kesin kabul onayından itibaren iki yıl içinde talep edilmeyen teminat mektupları hükümsüz kalır; diğer teminatlar Hazineye gelir kaydedilir."],
            dayanak: [["YIGS", "md. 45/4"]] });
          A.push({ faz: "kabul", g: ayEkle(kk, 180), tur: "tahmini", baslik: "15 yıllık sorumluluk süresi biter", kisa: "Kesin kabul onayından itibaren 15 yıl",
            detay: ["Yüklenici ve alt yükleniciler, yapının kesin kabul onayından itibaren 15 yıl süreyle fen ve sanat kurallarına aykırılıktan doğan zararlardan müteselsilen sorumludur."],
            dayanak: [["K4735", "md. 30"], ["YIGS", "md. 20"]] });
          ozet.push(["Kesin kabul", "≈ " + yazKisa(kk), tAyH + " ay sonra"]);
        } else if (mal) {
          A.push({ faz: "kabul", g: isGunuEkle(bitG, 5), tur: "tahmini", baslik: "Muayene ve kabul işlemlerine başlama", kisa: "Teslim ya da teslime hazır bildiriminden en geç 5 iş günü",
            detay: ["Yüklenici malı teslim ettiğini ya da teslime hazır olduğunu bildirdikten sonra idare en geç beş iş günü içinde muayene ve kabul işlemlerine başlar; tarih, yer ve saat yükleniciye yazıyla bildirilir. Mal teslim edilmedikçe muayene yapılamaz.",
              "Süre içinde getirilen mal uygun değilse yüklenici süre içinde yenisini getirebilir ya da itiraz muayenesi isteyebilir; süre dolmuşsa ihale dokümanındaki ihtarlı süre verilir.",
              "Komisyonun olumlu raporu ödeme belgesine esas alınır; ödeme süresi sözleşmede yazılıdır."],
            dikkat: "Bu tarih teslimin son gün yapıldığı varsayımıyla hesaplandı. Daha erken teslimde olay hesaplayıcıyı kullanın.",
            dayanak: [["MMKY", "md. 11, 19, 25"], ["K4735", "md. 11"]] });
        } else {
          A.push({ faz: "kabul", g: bitG, tur: "tahmini", baslik: "Kabul başvurusu ve muayene", kisa: "Kabul teklif belgesinden itibaren en geç 10 gün içinde komisyon",
            detay: ["İş tamamlanınca yüklenici kabul için yazıyla başvurur; kontrol teşkilatı ön inceleme yapar ve iş uygunsa Hizmet İşleri Kabul Teklif Belgesi yetkili makama sunulur. Bu tarihten itibaren on günü geçmemek üzere idarece belirlenen sürede muayene ve kabul komisyonu kurulur.", "Muayene ve kabulün hangi sürede tamamlanacağı sözleşmede yazılı olmak zorundadır."],
            dayanak: [["HMKY", "md. 4, 8"], ["K4735", "md. 11"]] });
        }
        if (!yapim) {
          var gar = G.garanti || 0;
          A.push({ faz: "kabul", g: bitG, tur: "tahmini", baslik: gar ? "Kesin teminatın yarısının iadesi" : "Kesin teminatın iadesi", kisa: "SGK ilişiksizlik belgesiyle",
            detay: ["Yapım dışındaki işlerde SGK ilişiksiz belgesinin getirildiği saptandıktan sonra, garanti süresi öngörülmüşse kesin teminatın yarısı (" + tl(kt / 2) + "), garanti süresi dolunca kalanı; garanti yoksa tamamı (" + tl(kt) + ") iade edilir."],
            dayanak: [["K4735", "md. 13"]] });
          if (gar) A.push({ faz: "kabul", g: ayEkle(bitG, gar), tur: "tahmini", baslik: "Garanti süresi biter, kalan teminat iadesi", kisa: gar + " ay garanti",
            detay: ["Garanti süresi dolduktan sonra kalan kesin teminat iade edilir. Borçlar garanti süresinin bitimine kadar ödenmezse teminat paraya çevrilip mahsup edilir."],
            dayanak: [["K4735", "md. 13"]] });
        }

        tem.push({ ad: "Kesin teminat", tutar: "Sözleşme bedelinin %6'sı<br><strong>" + tl(kt) + "</strong>",
          ne: "Sözleşme imzasından önce" + (imzaG != null ? ", en geç <strong>" + yaz(imzaG) + "</strong>" : ""),
          iade: yapim ? "Yarısı geçici kabul onayından sonra, kalanı kesin kabul onayından sonra; ikisinde de SGK ilişiksiz belgesi" : (G.garanti ? "Yarısı SGK ilişiksizlikten sonra, kalanı garanti süresi dolunca" : "SGK ilişiksizlik belgesinden sonra tamamı"),
          dayanak: [["K4734", "md. 43"], ["K4735", "md. 13"]] });
        if (G.ff) tem.push({ ad: "Ek kesin teminat", tutar: "Fiyat farkıyla artan tutarın %6'sı", ne: "Hakedişlerden kesinti yapılarak da alınabilir", iade: "Kesin teminatla aynı esaslarla", dayanak: [["K4735", "md. 12"]] });
      } else {
        U.push("İşin süresini girerseniz bitim, kabul ve teminat iadesi tarihleri de hesaplanır.");
      }
    }

    if (bedel > 0) {
      tem.push({ ad: "Kamu İhale Kurumu payı", tutar: bedel > L.kurumPayiAlt ? "Sözleşme bedelinin onbinde beşi<br><strong>" + tl(bedel * 0.0005) + "</strong>" : "Alınmaz",
        ne: bedel > L.kurumPayiAlt ? "Yüklenici yatırır; idare imza aşamasında arar" : "Sözleşme bedeli " + tl(L.kurumPayiAlt) + " ve altında", iade: "Sözleşme Kurul kararına karşı dava sonucunda ya da mücbir sebeple feshedilirse tamamlanmayan oran için iade istenebilir",
        dayanak: [["K4734", "md. 53/j"], ["TEB26", ""]] });
      var ib = itirazBedeli(G.ym);
      if (ib) tem.push({ ad: "İtirazen şikâyet başvuru bedeli", tutar: tl(ib), ne: "Kuruma itirazen şikâyet başvurusunda", iade: "Kurul kararıyla, başvuru sahibinin haklı bulunduğu oranda, talep halinde", dayanak: [["K4734", "md. 53/j"], ["TEB26", ""]] });
      ozet.push(["Kesin teminat (%6)", tl(bedel * 0.06), G.bedel ? "sözleşme bedeli" : "yaklaşık maliyet üzerinden"]);
    }

    yilUyarisi(A, U);
    return { ogeler: A, uyarilar: U, ozet: ozet, teminat: tem, fazlar: FAZ_IDARE };
  }

  function hakedisSonraki(basG, bitG) {
    var b = bugunNo(), d = new Date(Math.max(b, basG) * GUN), y = d.getUTCFullYear(), m = d.getUTCMonth();
    var ilk = new Date(basG * GUN); // ilk hakediş: yer tesliminden sonraki ay
    var aday = [];
    for (var i = 0; i < 3; i++) {
      var mm = m + i, yy = y + Math.floor(mm / 12); mm = ((mm % 12) + 12) % 12;
      if (yy < ilk.getUTCFullYear() || (yy === ilk.getUTCFullYear() && mm <= ilk.getUTCMonth())) continue;
      var g = ayIlkIsGunleri(yy, mm, 5);
      if (g >= b && g <= ayEkle(bitG, 1)) { aday.push(g); break; }
    }
    if (aday.length) return aday[0];
    // Bugün dönem dışındaysa ilk hakediş dönemi
    var ilkAy = ilk.getUTCMonth() + 1, ilkYil = ilk.getUTCFullYear() + Math.floor(ilkAy / 12);
    return ayIlkIsGunleri(ilkYil, ilkAy % 12, 5);
  }

  /* ================= YÜKLENİCİ / TAŞERON ================= */
  function yukleniciGirdi() {
    return {
      rol: $("y-rol").value, tur: $("y-tur").value, imza: gunNo($("y-imza").value), bas: gunNo($("y-baslama").value),
      sure: tamOku("y-sure", null), calisan: tamOku("y-calisan", 1), sinif: $("y-sinif").value, diger: $("y-diger").checked
    };
  }
  var SINIF = { cok: { ad: "çok tehlikeli", egitim: 16, tekrar: 1, muayene: 1, rd: 2, destek: 30 }, tehlikeli: { ad: "tehlikeli", egitim: 12, tekrar: 2, muayene: 3, rd: 4, destek: 40 }, az: { ad: "az tehlikeli", egitim: 8, tekrar: 3, muayene: 5, rd: 6, destek: 50 } };

  function yukleniciHesapla(Y) {
    var A = [], U = [], ozet = [], tem = [];
    var ana = Y.rol === "ana", yapim = Y.tur === "yapim", S = SINIF[Y.sinif], riskli = Y.sinif !== "az";
    if (Y.bas == null) { U.push("Hesaplama için " + (yapim ? "yer teslimi / sahaya giriş" : "işe başlama") + " tarihini girin."); return { ogeler: A, uyarilar: U, ozet: ozet, teminat: tem, fazlar: FAZ_YUK }; }
    var bas = Y.bas, bit = Y.sure ? bas + Y.sure : null;
    var isGun = bit ? isGunuSay(bas + 1, bit) : null, yevmiye = isGun ? isGun * Y.calisan : null;

    ozet.push(["Rol", ana ? "Yüklenici" : "Alt yüklenici", yapim ? "yapım işi" : Y.tur === "mal" ? "mal alımı" : "hizmet alımı"]);
    ozet.push(["Tehlike sınıfı", S.ad, "temel eğitim " + S.egitim + " saat"]);
    if (bit) ozet.push(["İşin bitimi", yazKisa(bit), Y.sure + " gün"]);
    if (yevmiye) ozet.push(["Tahmini yevmiye", TL.format(yevmiye), isGun + " iş günü × " + Y.calisan + " kişi"]);

    /* --- Sözleşme ve hazırlık --- */
    if (Y.imza != null) A.push({ faz: "hazirlik", g: Y.imza, tur: "girdi", baslik: ana ? "İdareyle sözleşme imzası" : "Alt yüklenici (taşeron) sözleşmesi",
      kisa: ana ? "Kesin teminat %6, gerekiyorsa Kurum payı" : "Asıl işveren – alt işveren ilişkisi kurulur",
      detay: ana ? ["Sözleşme, davetin tebliğinden itibaren 10 gün içinde kesin teminat verilerek imzalanır. Sözleşme bedeli " + tl(L.kurumPayiAlt) + "'yi aşıyorsa onbinde beş Kurum payı yatırılır."]
                 : ["Alt işverene yalnız yardımcı işler ya da asıl işin işletmenin ve işin gereği ile teknolojik nedenlerle uzmanlık gerektiren bir bölümü verilebilir. Asıl işveren, alt işverenin işçilerine karşı bu Kanundan, iş sözleşmesinden ve toplu iş sözleşmesinden doğan yükümlülüklerinden alt işverenle birlikte sorumludur.",
                    "Alt yüklenici, işin yapıldığı ihalede teklif vermiş ya da ihalelere katılmaktan yasaklı olamaz. Yüklenici alt yüklenicinin yaptığı işlerden de idareye karşı sorumludur."],
      dayanak: ana ? [["K4734", "md. 42–43"], ["K4734", "md. 53/j"]] : [["K4857", "md. 2"], ["YIGS", "md. 20"]] });

    if (yapim) A.push({ faz: "hazirlik", g: bas, tur: "son", baslik: ana ? "Alt yüklenicileriniz için idare onayı" : "İdarenin alt yüklenici onayı",
      kisa: "Alt yüklenici sahaya girmeden önce",
      detay: [ana ? "Çalıştıracağınız her alt yükleniciyi işe başlamadan önce idarenin onayına sunun. İhale dokümanında başka oran yoksa bir alt yükleniciye sözleşme bedelinin %30'undan, alt yüklenicilerin tamamına %50'sinden fazlası verilemez." : "Ana yüklenicinin sizi idarenin onayına sunması ve onay yazısının alınması gerekir. Onaydan önce sahada çalışmaya başlamayın. İhale dokümanında başka oran yoksa bir alt yükleniciye sözleşme bedelinin %30'undan fazlası verilemez."],
      dayanak: [["YIGS", "md. 20"]] });

    A.push({ faz: "hazirlik", g: bas, tur: "son", baslik: "SGK işyeri bildirgesi", kisa: "En geç sigortalı çalıştırmaya başlanan gün",
      detay: ["İşveren işyeri bildirgesini en geç sigortalı çalıştırmaya başladığı tarihte SGK'ya verir.", ana ? "İhale konusu işlerde işin sözleşmesi ya da işin üstlenildiğini gösteren idare yazısı eklenir." : "Asıl işverenden iş alan alt işveren, yükümlülükleri başlamadan önce asıl işverenle yaptığı sözleşmenin bir örneğini SGK'ya gönderir."],
      dayanak: [["K5510", "md. 11"], ["SSIY", "md. 29"]] });

    A.push({ faz: "hazirlik", g: bas, tur: "son", baslik: "İSG hizmetleri: iş güvenliği uzmanı ve işyeri hekimi",
      kisa: Y.sinif === "cok" && Y.calisan >= 10 ? "Ayrıca diğer sağlık personeli (çok tehlikeli, 10+ çalışan)" : "İşe başlamadan görevlendirin",
      detay: ["İşveren çalışanları arasından ya da ortak sağlık ve güvenlik biriminden (OSGB) hizmet alarak iş güvenliği uzmanı ve işyeri hekimi görevlendirir; on ve daha fazla çalışanı olan çok tehlikeli işyerlerinde diğer sağlık personeli de görevlendirilir. Görevlendirmeler İSG-KATİP üzerinden yapılır. Hizmet satın alınması işverenin sorumluluğunu ortadan kaldırmaz.", "50'den az çalışanı olan az tehlikeli işyerlerinde işveren, eğitimini tamamlayarak bu hizmetleri kendisi yürütebilir; işe giriş ve periyodik muayeneler hariç."],
      dayanak: [["K6331", "md. 4, 6"], ["ISGHY", ""]] });

    A.push({ faz: "hazirlik", g: bas, tur: "son", baslik: "Risk değerlendirmesi", kisa: "İşe başlamadan; " + S.rd + " yılda bir yenilenir",
      detay: ["İşveren risk değerlendirmesini kendi ekibiyle yapar ya da yaptırır. Değerlendirmede kullanılacak ekipman, kimyasallar, çalışma düzeni ve özel politika gerektiren gruplar (genç, gebe, engelli çalışanlar) dikkate alınır.", "Risk değerlendirmesi " + S.ad + " işyerlerinde en geç " + S.rd + " yılda bir yenilenir; yeni ekipman, iş kazası, mevzuat değişikliği gibi hallerde beklenmeden güncellenir."],
      dayanak: [["K6331", "md. 10"], ["RDY", "md. 12"]] });

    A.push({ faz: "hazirlik", g: bas, tur: "son", baslik: "Acil durum planı ve görevliler", kisa: "Her " + S.destek + " çalışana kadar en az birer destek elemanı",
      detay: ["Olası acil durumlar belirlenir, acil durum planı hazırlanır. Arama, kurtarma ve tahliye, yangınla mücadele ve ilk yardım için " + S.ad + " işyerlerinde her " + S.destek + " çalışana kadar en az birer destek elemanı görevlendirilir.", "Tatbikat en geç yılda bir yapılır. Plan " + S.ad + " işyerlerinde en geç " + S.rd + " yılda bir yenilenir."],
      dayanak: [["K6331", "md. 11"], ["ADY", "md. 11, 13, 14"]] });

    if (yapim) {
      A.push({ faz: "hazirlik", g: bas, tur: "son", baslik: "Sağlık ve güvenlik planı", kisa: ana ? "Yapı işine başlamadan önce hazırlanır" : "Plana ve koordinatör talimatlarına uyun",
        detay: [ana ? "İşveren ya da proje sorumlusu yapı işine başlamadan önce, projenin hazırlık aşamasında sağlık ve güvenlik planını hazırlar ya da hazırlatır. Aynı alanda birden fazla işveren ya da alt işveren varsa sağlık ve güvenlik koordinatörü görevlendirilir." : "Ana işverenin sağlık ve güvenlik planına ve koordinatörün uyarı ve talimatlarına uyarsınız. Kendi işlerinize ait riskler ve önlemler plana işlenmelidir.", "Plan iş ilerledikçe, tasarım ve süre değişikliklerine göre güncellenir."],
        dayanak: [["YISGY", "md. 5, 8"]] });
      var bildirim = isGun != null && ((isGun > 30 && Y.calisan > 20) || yevmiye > 500);
      if (bildirim) A.push({ faz: "hazirlik", g: bas, tur: "son", baslik: ana ? "Yapı işi bildirimi (Ek-3)" : "Yapı işi bildirimi (ana yükleniciden)",
        kisa: "30 iş gününden uzun ve 20'den fazla çalışan ya da 500 yevmiyeyi aşan iş",
        detay: ["İş 30 iş gününden uzun sürecek ve devamlı olarak 20'den fazla çalışan çalışacaksa ya da iş 500 yevmiyeden fazla sürecekse, işe başlamadan önce Ek-3'teki bilgilerle Çalışma ve İş Kurumu İl Müdürlüğüne bildirim yapılır ve bildirim yapı alanında görünür bir yere asılır.", "Bu iş için tahmini " + isGun + " iş günü ve " + TL.format(yevmiye) + " yevmiye hesaplandı." + (ana ? "" : " Bildirimi işveren (ana yüklenici) yapar; sizin bilgileriniz de Ek-3'te yer alır.")],
        dayanak: [["YISGY", "md. 8"]] });
    }

    A.push({ faz: "hazirlik", g: bas, tur: "son", baslik: riskli ? "İşe giriş sağlık raporu" : "İşe giriş sağlık muayenesi",
      kisa: riskli ? "Raporsuz çalışan işe başlatılamaz" : "İşe girişte",
      detay: ["Çalışanların sağlık muayenesi işe girişte, iş değişikliğinde, uzun süreli ayrılıştan dönüşte ve düzenli aralıklarla yaptırılır." + (riskli ? " Tehlikeli ve çok tehlikeli işlerde yapacağı işe uygun olduğunu gösteren sağlık raporu olmayan kişi işe başlatılamaz." : ""), "Periyodik muayene " + S.ad + " işlerde en geç " + S.muayene + " yılda bir tekrarlanır; çocuk, genç ve gebe çalışanlarda altı ayda bir."],
      dayanak: [["K6331", "md. 15"], ["IHY", "md. 9"]] });

    A.push({ faz: "hazirlik", g: bas, tur: "son", baslik: "İSG eğitimleri", kisa: "İşe başlama eğitimi en az 2 saat + temel eğitim " + S.egitim + " ders saati",
      detay: ["Çırak ve stajyerler dahil her çalışan fiilen çalışmaya başlamadan önce en az iki saat, yüz yüze ve uygulamalı işe başlama eğitimi alır; bu süre temel eğitimden sayılmaz. Temel eğitim " + S.ad + " işyerlerinde en az " + S.egitim + " ders saatidir.",
        (riskli ? "Tehlikeli ve çok tehlikeli işyerlerinde başka işyerlerinden gelen çalışanlar eğitim aldıklarını belgelemeden işe başlatılamaz. " : "") + "Asıl işveren-alt işveren ilişkisinde her işveren kendi çalışanının eğitiminden sorumludur; asıl işveren alt işveren çalışanlarının eğitim belgelerini kontrol eder ve işe başlamadan önce işyerine özgü riskleri anlatır.",
        "Eğitim maliyeti çalışana yansıtılamaz."],
      dayanak: [["K6331", "md. 17"], ["EGY", "md. 5, 7, 13, 22"]] });

    if (riskli) A.push({ faz: "hazirlik", g: bas, tur: "son", baslik: "Mesleki eğitim / mesleki yeterlilik belgeleri", kisa: "Belgesiz çalışan bu işlerde çalıştırılamaz",
      detay: ["Mesleki eğitim alma zorunluluğu bulunan tehlikeli ve çok tehlikeli işlerde, yapacağı işle ilgili mesleki eğitim aldığını belgeleyemeyen kişi çalıştırılamaz. Hangi işlerin kapsamda olduğu Mesleki Eğitim Yönetmeliğinin Ek-1 listesindedir."],
      dayanak: [["K6331", "md. 17"], ["MEY", "Ek-1"]] });

    A.push({ faz: "hazirlik", g: yapim ? bas : bas - 1, tur: "son", baslik: "SGK işe giriş bildirgeleri",
      kisa: yapim ? "İnşaat işyerinde en geç çalışmaya başlatılan gün" : "Çalışmaya başlamadan önce",
      detay: [yapim ? "İnşaat, balıkçılık ve tarım işyerlerinde sigortalı işe giriş bildirgesi en geç çalışmaya başlatıldığı gün verilir." : "Sigortalı işe giriş bildirgesi çalışmaya başlamadan önce verilir (ilk defa işyeri bildirgesi verilen işyerlerindeki istisna hariç).", "Süresinde bildirilmeyen sigortalı için iş kazası ya da meslek hastalığında Kurumca yapılan masraflar işverene ödettirilir; ayrıca idari para cezası uygulanır."],
      dayanak: [["K5510", "md. 8, 23, 102"], ["SSIY", "md. 11"]] });

    if (Y.calisan >= 50 && Y.sure > 183) A.push({ faz: "hazirlik", g: bas, tur: "bilgi", baslik: "İSG kurulu", kisa: "50+ çalışan ve 6 aydan uzun sürekli iş",
      detay: ["Elli ve daha fazla çalışanın bulunduğu ve altı aydan fazla süren sürekli işlerin yapıldığı işyerlerinde işveren iş sağlığı ve güvenliği kurulu oluşturur. Altı aydan uzun asıl işveren-alt işveren ilişkisinde iki tarafın çalışan sayısı ayrı ayrı 50 ve üzerindeyse ikisi de kurul kurar ve koordinasyonu asıl işveren sağlar; yalnız asıl işverende 50 ve üzerindeyse kurul asıl işverende kurulur ve alt işveren bu kurula yetkili görevlendirir. Diğer durumlar yönetmeliğin 4. maddesindedir."],
      dayanak: [["K6331", "md. 22"], ["KURY", "md. 4"]] });

    if (Y.diger) A.push({ faz: "hazirlik", g: bas, tur: "bilgi", baslik: "Aynı sahadaki işverenlerle İSG koordinasyonu", kisa: "Risk ve önlem bilgisi paylaşılır",
      detay: ["Aynı çalışma alanını paylaşan işverenler İSG önlemlerinde iş birliği yapar, faaliyetlerini koordine eder ve birbirlerini riskler konusunda bilgilendirir. Yapı işlerinde bu koordinasyon sağlık ve güvenlik koordinatörü aracılığıyla yürür."],
      dayanak: [["K6331", "md. 23"], ["YISGY", "md. 5, 8"]] });

    A.push({ faz: "hazirlik", g: bas, tur: "bilgi", baslik: "İş ekipmanlarının periyodik kontrolleri", kisa: "Kullanıma başlamadan ve Ek-III sürelerinde",
      detay: ["Kaldırma ve iletme ekipmanları, iş makineleri, basınçlı ekipmanlar gibi Ek-III tablolarındaki ekipmanlar kurulum sonrası kullanıma başlamadan ve Ek-III'te belirtilen azami sürelerde yetkili kişilerce periyodik kontrolden geçirilir. Kontroller EKİPNET (İSG-KATİP) üzerinden kayıt altına alınır. İşletme dışında kullanılan seyyar ekipmanla birlikte son periyodik kontrol raporu da bulundurulur."],
      dayanak: [["IEY", "md. 7, Ek-III"]] });

    /* --- İş sürerken --- */
    if (ana && yapim) {
      var ip = son(bas + 15);
      A.push({ faz: "is", g: ip.g, kaydi: ip.kaydi, tur: "son", baslik: "İş programını idareye verin", kisa: "Yer tesliminden itibaren 15 gün",
        detay: ["İş programı yer tesliminden itibaren 15 gün içinde verilir. Uygun bulunmazsa bir defaya mahsus cezasız 5 gün süre verilir. Süre uzatımı ya da iş artışı bildirilirse revize program 7 gün içinde verilir.", "Teknik personeli iş programının tebliğinden itibaren 10 gün içinde bildirin; bildirim yapılmadan imalata başlanamaz."],
        dayanak: [["YIGS", "md. 17, 19"]] });
      A.push({ faz: "is", g: bas, tur: "bilgi", baslik: "İnşaat sigortası poliçesi", kisa: "Her hakediş onayından önce poliçe ve prim belgesi",
        detay: ["İşe başlama tarihinden geçici kabule kadar bütün riskler sigortası, geçici kabulden kesin kabule kadar genişletilmiş bakım devresi teminatlı sigorta ve üçüncü şahıs sorumluluk sigortası yaptırılır. Poliçe geçici kabulden önce idarenin yazılı izni olmadan iptal edilemez."],
        dayanak: [["K4735", "md. 9"], ["YIGS", "md. 9"]] });
      if (bit) {
        var hk = hakedisSonraki(bas, bit);
        A.push({ faz: "is", g: hk, tur: "tekrar", baslik: "Aylık hakediş başvurusu", kisa: "Her ayın ilk 5 iş günü; sıradaki dönem",
          detay: ["Geçici hakediş başvurusu her ayın ilk beş iş günü içinde yapılır. Tip sözleşmeye göre idare raporu 30 gün içinde onaylar, onayı izleyen 30 gün içinde tahakkuka bağlar ve tahakkuktan itibaren 15 gün içinde öder (sözleşmede farklı süre yazılmış olabilir)."],
          dayanak: [["YIGS", "md. 39"], ["TIPYS", "md. 11"]] });
      }
    }
    var mp = muhtasarSonraki(bas, bit);
    if (mp) A.push({ faz: "is", g: mp.g, kaydi: mp.kaydi, tur: "tekrar", baslik: "Muhtasar ve prim hizmet beyannamesi", kisa: "Her ay, izleyen ayın 26'sına kadar; primler ay sonuna kadar",
      detay: ["Çalışanların prime esas kazanç ve hizmet bilgileri her ay, ilişkin olduğu ayı izleyen ayın 26'sı saat 23.59'a kadar muhtasar ve prim hizmet beyannamesiyle bildirilir. Primler izleyen ayın sonuna kadar ödenir.", "Prim borcu, hakediş ödemelerinde ve teminat iadesinde SGK sorgusuyla karşınıza çıkar."],
      dayanak: [["K5510", "md. 86, 88"], ["SSIY", ""]] });

    if (bit) {
      [[S.tekrar, "İSG eğitimlerinin tekrarı", "EGY", "md. 14", "Eğitimler " + S.ad + " işyerlerinde en az " + (S.tekrar === 1 ? "yılda bir" : S.tekrar + " yılda bir") + " tekrarlanır. İş kazası geçirenlere işe dönüşte, altı aydan uzun ayrılanlara dönüşte ayrıca eğitim verilir."],
       [1, "Acil durum tatbikatı", "ADY", "md. 13", "Tatbikat en geç yılda bir yapılır; sonuçlar rapora bağlanır ve plan buna göre gözden geçirilir."],
       [S.muayene, "Periyodik sağlık muayeneleri", "IHY", "md. 9", "Periyodik muayene " + S.ad + " işlerde en geç " + S.muayene + " yılda bir tekrarlanır; çocuk, genç ve gebe çalışanlarda altı ayda bir."],
       [S.rd, "Risk değerlendirmesinin yenilenmesi", "RDY", "md. 12", "Risk değerlendirmesi " + S.ad + " işyerlerinde en geç " + S.rd + " yılda bir yenilenir."]
      ].forEach(function (p) {
        var g = ayEkle(bas, 12 * p[0]);
        if (g <= bit) A.push({ faz: "is", g: g, tur: "son", baslik: p[1], kisa: p[0] === 1 ? "Yılda bir" : p[0] + " yılda bir", detay: [p[4]], dayanak: [[p[2], p[3]]] });
      });
    }

    /* --- Bitiş --- */
    if (bit) {
      A.push({ faz: "bitis", g: bit, tur: "son", baslik: "İşin bitimi", kisa: Y.sure + " gün",
        detay: [ana ? "Mücbir sebep halinde olaydan itibaren 20 gün içinde idareye yazılı bildirim ve belgeler verilmezse süre uzatımı verilmez. İdareden kaynaklanan gecikmelerde bu şart aranmaz." : "Alt yüklenici sözleşmenizdeki bitiş tarihi ve ana sözleşmedeki süre uzatımları için ana yükleniciyle yazışmaları saklayın."],
        dayanak: [["K4735", "md. 10"], ["YIGS", "md. 29"]] });
      A.push({ faz: "bitis", g: bit + 10, tur: "tahmini", baslik: "İşten ayrılış bildirgeleri", kisa: "Her çalışan için ayrılıştan itibaren 10 gün",
        detay: ["İş sözleşmesi sona eren her sigortalı için işten ayrılış bildirgesi ayrılış tarihinden itibaren on gün içinde SGK'ya verilir. Bitmiş ihale konusu işlerde son ayın muhtasar ve prim hizmet beyannamesi ay sonu beklenmeden verilebilir."],
        dayanak: [["K5510", "md. 9"]] });
      A.push({ faz: "bitis", g: bit, tur: "tahmini", baslik: "SGK ilişiksizlik belgesi", kisa: "Teminat iadesi için gerekli",
        detay: ["Kesin teminatın iadesi için SGK'dan bu işten borcu olmadığına dair ilişiksiz belgesi alınır. " + (ana ? "Yapım işlerinde teminatın yarısı geçici kabul, kalanı kesin kabul onayından sonra iade edilir." : "Alt yüklenicinin prim borcu, ana yüklenicinin teminat iadesini ve hakedişini de etkiler; asıl işveren alt işverenin prim borçlarından birlikte sorumludur.")],
        dayanak: [["K4735", "md. 13"], ["K5510", "md. 12"]] });
      if (yapim) {
        if (ana) {
          A.push({ faz: "bitis", g: bit, tur: "tahmini", baslik: "Geçici kabul başvurusu", kisa: "İş bitince yazıyla",
            detay: ["Hazır değilse eksikleri gidermeniz için en az 10 gün süre verilir. Eksik bedeli sözleşme bedelinin %5'ini aşarsa komisyon gönderilmez."], dayanak: [["YIGS", "md. 41"]] });
          A.push({ faz: "bitis", g: ayEkle(bit, 6), tur: "tahmini", baslik: "Kesin hesaplar", kisa: "Geçici kabulden itibaren 6 ay; size 60 gün inceleme ve itiraz süresi",
            detay: ["Kesin hesaplar geçici kabulden itibaren en geç 6 ay içinde tamamlanır. Tebliğ edilen kesin hesapları 60 gün içinde inceleyip itirazınızı bildirin."], dayanak: [["YIGS", "md. 40"]] });
          A.push({ faz: "bitis", g: ayEkle(bit, 12), tur: "tahmini", baslik: "Kesin kabul başvurusu", kisa: "En az 12 aylık teminat süresinin sonunda",
            detay: ["Teminat süresi boyunca bakım ve onarım sizdedir. Süre dolunca kesin kabul için yazıyla başvurun; kalan teminat kesin kabul onayı ve SGK ilişiksizlikten sonra iade edilir."], dayanak: [["YIGS", "md. 42–45"], ["K4735", "md. 13"]] });
        }
        A.push({ faz: "bitis", g: ayEkle(bit, 12 + 180), tur: "tahmini", baslik: "15 yıllık müteselsil sorumluluk biter", kisa: "Kesin kabul onayından itibaren 15 yıl",
          detay: ["Yüklenici ve alt yükleniciler, kesin kabul onayından itibaren 15 yıl süreyle yapının fen ve sanat kurallarına aykırılığından doğan zararlardan müteselsilen sorumludur. Proje, tutanak ve test kayıtlarınızı bu süre boyunca saklayın."],
          dayanak: [["K4735", "md. 30"], ["YIGS", "md. 20"]] });
      }
    } else {
      U.push("İşin süresini girerseniz periyodik yükümlülükler ve kapanış adımları da hesaplanır.");
    }
    yilUyarisi(A, U);
    return { ogeler: A, uyarilar: U, ozet: ozet, teminat: tem, fazlar: FAZ_YUK };
  }

  function muhtasarSonraki(bas, bit) {
    var b = Math.max(bugunNo(), bas), d = new Date(b * GUN), y = d.getUTCFullYear(), m = d.getUTCMonth();
    for (var i = 0; i < 3; i++) {
      var mm = m + i, yy = y + Math.floor(mm / 12); mm = mm % 12;
      var g0 = Math.round(Date.UTC(yy, mm, 26) / GUN), s = son(g0);
      var basAy = new Date(bas * GUN);
      var ilkDonem = Math.round(Date.UTC(basAy.getUTCFullYear(), basAy.getUTCMonth() + 1, 26) / GUN);
      if (g0 < ilkDonem) continue;
      if (bit && g0 > ayEkle(bit, 2)) return null;
      if (s.g >= bugunNo()) return s;
    }
    return null;
  }

  function yilUyarisi(A, U) {
    var kesin = 0, hepsi = 0;
    A.forEach(function (o) { if (o.g == null) return; if (o.g > hepsi) hepsi = o.g; if (o.tur !== "tahmini" && o.g > kesin) kesin = o.g; });
    if (kesin && yil(kesin) > V.DINI_SON_YIL) U.push(V.DINI_SON_YIL + " sonrasındaki dini bayram tarihleri araçta henüz yok; bu yıllardaki tarihler yalnız hafta sonu ve sabit bayramlara göre kaydırıldı. Son günün bayrama denk gelip gelmediğini kontrol edin.");
    else if (hepsi && yil(hepsi) > V.DINI_SON_YIL) A.notYil = true;
  }

  /* ---------------- Fazlar ---------------- */
  var FAZ_IDARE = [["ihale", "İlan ve teklif"], ["karar", "Karar ve sözleşme"], ["yurutme", "İşin yürütülmesi"], ["kabul", "Kabul ve teminat iadesi"]];
  var FAZ_YUK = [["hazirlik", "İşe başlamadan önce"], ["is", "İş sürerken"], ["bitis", "Bitiş ve kapanış"]];

  /* ---------------- Olaylar (süre hesaplayıcı) ---------------- */
  function s(g, n) { return son(g + n); }
  var OLAYLAR = [
    { id: "farkina", ad: "İhale işleminin hukuka aykırı olduğunu fark ettim", h: function (g) { return [["İdareye şikâyet için son gün", s(g, 10)], ["21/b–c pazarlıkta son gün", s(g, 5)]]; },
      not: "Şikâyet sözleşme imzalanmadan önce yapılmalıdır. İlan ve dokümana yönelik şikâyetler ayrıca ihale tarihinden 3 iş günü öncesini geçemez.", d: [["K4734", "md. 54–55"], ["BASVY", ""]] },
    { id: "sikayet", ad: "İdareye şikâyet başvurusu yaptım", h: function (g) { var k = s(g, 10); return [["İdarenin karar vermesi için son gün", k], ["Karar verilmezse Kuruma itirazen şikâyet için son gün", s(k.g, 10)]]; },
      not: "İdare kararını üç gün içinde bildirir. Karar süresinde verilmezse ya da uygun bulunmazsa Kuruma itirazen şikâyet yapılabilir.", d: [["K4734", "md. 55–56"]] },
    { id: "idarekarar", ad: "Şikâyete idarenin kararı tebliğ edildi", h: function (g) { return [["Kuruma itirazen şikâyet için son gün", s(g, 10)], ["21/b–c pazarlıkta son gün", s(g, 5)]]; },
      not: "Başvuru bedeli yaklaşık maliyete göre yatırılır. Kurum nihai kararını kural olarak 20 gün içinde verir; bu süre içinde sözleşme imzalanamaz.", d: [["K4734", "md. 53/j, 56"]] },
    { id: "kik", ad: "Kamu İhale Kurulu kararı tebliğ edildi", h: function (g) { return [["İdare mahkemesinde dava için son gün", s(g, 30)]]; },
      not: "İhale uyuşmazlıklarında ivedi yargılama usulü uygulanır.", d: [["K2577", "md. 20/A"], ["K4734", "md. 57"]] },
    { id: "davet", ad: "Sözleşmeye davet yazısı tebliğ edildi", h: function (g) { return [["Kesin teminat ve imza için son gün", s(g, 10)], ["Yabancı istekli için son gün", s(g, 22)]]; },
      not: "Süresinde imzalanmazsa geçici teminat gelir kaydedilir ve yasaklama kararı verilebilir.", d: [["K4734", "md. 42, 44, 58"]] },
    { id: "mucbir", ad: "Mücbir sebep olayı meydana geldi", h: function (g) { return [["İdareye yazılı bildirim ve belgeler için son gün", s(g, 20)]]; },
      not: "Süresinde yapılmayan bildirim dikkate alınmaz. Olay devam ediyorsa bildirim, tarihinden 20 gün öncesine kadar geçerli sayılabilir.", d: [["K4735", "md. 10"], ["YIGS", "md. 29"]] },
    { id: "ipret", ad: "İş programım uygun bulunmadı (gerekçe tebliğ edildi)", h: function (g) { return [["Düzeltilmiş iş programı için son gün", s(g, 5)]]; },
      not: "Bu süre bir defaya mahsus ve cezasızdır.", d: [["YIGS", "md. 17"]] },
    { id: "revize", ad: "Süre uzatımı, iş artışı ya da değişiklik bildirildi", h: function (g) { return [["Revize iş programı için son gün", s(g, 7)]]; },
      not: "Revize programda ödenek dağılımı ve kalan süre yeniden düzenlenir.", d: [["YIGS", "md. 17"]] },
    { id: "ipteblig", ad: "İş programı tebliğ edildi", h: function (g) { var k = s(g, 10); return [["Teknik personel bildirimi için son gün", k], ["İdarenin yanıtı için son gün (yoksa kabul sayılır)", s(k.g, 10)]]; },
      not: "Usulüne uygun bildirim yapılmadan imalat yapılamaz.", d: [["YIGS", "md. 19"]] },
    { id: "engel", ad: "Yer tesliminde kayda geçen engel ortadan kalktı", h: function (g) { return [["İdarenin işi yeniden başlatması için son gün", { g: isGunuEkle(g, 5), kaydi: null }]]; },
      not: "Engel süresince işin süresi başlamış ama iş durdurulmuş sayılır.", d: [["YIGS", "md. 6"]] },
    { id: "projedeg", ad: "Proje değişikliği onaylandı (yeni birim fiyat gerekiyor)", h: function (g) { return [["Yeni birim fiyatın belirlenmesi için son gün (imalattan önce)", s(g, 30)]]; },
      not: "Uyuşmazlıkta idare on gün içinde Yüksek Fen Kurulu'na intikal ettirir; yüklenici geçici fiyatla işe devam eder.", d: [["YIGS", "md. 22"]] },
    { id: "hakedis", ad: "Hakediş raporunu imzalayıp idareye verdim", h: function (g) { var o = s(g, 30), t = s(o.g, 30); return [["Onay için en geç", o], ["Tahakkuk için en geç", t], ["Ödeme için en geç", s(t.g, 15)]]; },
      not: "Tip sözleşmedeki süreler; sözleşmenizde farklı süre yazılmış olabilir. Hesap, her aşamanın en geç tarihte yapıldığı varsayımıyladır.", d: [["TIPYS", "md. 11"], ["YIGS", "md. 39"]] },
    { id: "ihtar", ad: "İdarenin ihtarı tebliğ edildi (fesih öncesi)", h: function (g) { return [["İhtarda verilen sürenin en kısa hali", s(g, 10)]]; },
      not: "İhtar süresi en az 10 gündür; ihtardaki süreyi esas alın. Aykırılık devam ederse sözleşme feshedilir, teminatlar gelir kaydedilir.", d: [["K4735", "md. 20"], ["YIGS", "md. 47"]] },
    { id: "gkeksik", ad: "Geçici kabul ön incelemesinde iş hazır bulunmadı", h: function (g) { return [["Durumun rapora bağlanması için son gün", s(g, 3)], ["Eksikler için verilecek sürenin en kısa sonu", s(g, 10)]]; },
      not: "Eksik ve kusurların bedeli sözleşme bedelinin %5'ini aşıyorsa kabul komisyonu gönderilmez.", d: [["YIGS", "md. 41"]] },
    { id: "kesinhesap", ad: "Kesin hesap ve metrajlar bana tebliğ edildi", h: function (g) { return [["İnceleme ve itiraz için son gün", s(g, 60)]]; },
      not: "İtirazsız imzalanan kesin hesaplara sonradan itiraz edilemez.", d: [["YIGS", "md. 40"]] },
    { id: "anlasmazlik", ad: "İdarenin bir kararına itiraz edeceğim (karar tebliğ edildi)", h: function (g) { var i = s(g, 15); return [["Yazılı itiraz için son gün", i], ["İdarenin karar vermesi için en geç (2 ay)", { g: ayEkle(i.g, 2), kaydi: null }]]; },
      not: "Sözleşme uygulamasındaki anlaşmazlıklarda.", d: [["YIGS", "md. 51"]] },
    { id: "malteslim", ad: "Malı teslim ettim ya da teslime hazır olduğunu bildirdim", h: function (g) { return [["Muayene ve kabule başlanması için son gün", { g: isGunuEkle(g, 5), kaydi: null }]]; },
      not: "Muayene tarih, yer ve saati yükleniciye yazıyla bildirilir.", d: [["MMKY", "md. 11"]] },
    { id: "hizmetkabul", ad: "Hizmet işleri kabul teklif belgesi yetkili makama sunuldu", h: function (g) { return [["Muayene ve kabul komisyonunun kurulması için son gün", s(g, 10)]]; },
      not: "Muayene ve kabulün tamamlanma süresi sözleşmede yazılıdır.", d: [["HMKY", "md. 8"]] },
    { id: "iskazasi", ad: "İş kazası oldu", h: function (g) { return [["SGK'ya bildirim için son gün", { g: isGunuEkle(g, 3), kaydi: null }]]; },
      not: "Kaza ayrıca kayda alınır, nedenleri araştırılır; çalışana işe dönüşünde ilave eğitim verilir.", d: [["K6331", "md. 14"], ["K5510", "md. 13"], ["EGY", "md. 19"]] },
    { id: "cikis", ad: "Bir çalışanın iş sözleşmesi sona erdi", h: function (g) { return [["İşten ayrılış bildirgesi için son gün", s(g, 10)]]; },
      not: "", d: [["K5510", "md. 9"]] }
  ];

  /* ---------------- Çizim ---------------- */
  function yazKisa(g) { return new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(g * GUN)); }
  function kalanMetin(f) {
    if (f < 60) return f + " gün var";
    var ay = Math.round(f / 30.44);
    return ay < 24 ? "≈ " + ay + " ay var" : "≈ " + Math.round(f / 365.25) + " yıl var";
  }
  function durum(o, b) {
    if (o.g == null) return { k: "yok", t: "" };
    var f = o.g - b;
    if (o.tur === "girdi") return f < 0 ? { k: "tamam", t: "gerçekleşti" } : f === 0 ? { k: "bugun", t: "bugün" } : { k: "ileri", t: kalanMetin(f) };
    if (o.tur === "bilgi") return f < 0 ? { k: "gecti", t: "" } : { k: "ileri", t: "" };
    if (f < 0) return { k: "gecti", t: (-f) + " gün geçti" };
    if (f === 0) return { k: "bugun", t: "bugün" };
    if (f <= 7) return { k: "yakin", t: f + " gün kaldı" };
    return { k: "ileri", t: kalanMetin(f) };
  }

  var SON = null, TARAF = "idare";

  function ciz() {
    TARAF = document.querySelector('input[name="taraf"]:checked').value;
    $("f-idare").hidden = TARAF !== "idare";
    $("f-yuklenici").hidden = TARAF !== "yuklenici";
    etiketleriGuncelle();
    var R = TARAF === "idare" ? idareHesapla(idareGirdi()) : yukleniciHesapla(yukleniciGirdi());
    SON = R;
    var b = bugunNo();

    $("ozet").innerHTML = R.ozet.map(function (o) { return "<div><dt>" + o[0] + "</dt><dd>" + o[1] + (o[2] ? " <small>" + o[2] + "</small>" : "") + "</dd></div>"; }).join("");
    $("uyarilar").innerHTML = R.uyarilar.length ? '<div class="not it-not">' + R.uyarilar.map(function (u) { return "<p>" + u + "</p>"; }).join("") + "</div>" : "";

    var tb = $("teminat");
    $("teminat-baslik").hidden = tb.hidden = !R.teminat.length;
    tb.parentNode.hidden = !R.teminat.length;
    tb.innerHTML = R.teminat.length ? "<thead><tr><th>Teminat / ödeme</th><th>Tutar</th><th>Ne zaman</th><th>İadesi</th><th>Dayanak</th></tr></thead><tbody>" +
      R.teminat.map(function (t) { return '<tr><td class="sol it-t-ad"><strong>' + t.ad + '</strong></td><td class="sol" data-k="Tutar">' + t.tutar + '</td><td class="sol" data-k="Ne zaman">' + t.ne + '</td><td class="sol" data-k="İadesi">' + t.iade + '</td><td class="sol it-dayanak-h" data-k="Dayanak">' + dayanakHTML(t.dayanak) + "</td></tr>"; }).join("") + "</tbody>" : "";

    var gizle = $("gecmis-gizle").checked;
    var html = "";
    R.fazlar.forEach(function (fz) {
      var list = R.ogeler.filter(function (o) { return o.faz === fz[0]; });
      if (!list.length) return;
      list.sort(function (x, y) { return (x.g == null ? 1e9 : x.g) - (y.g == null ? 1e9 : y.g); });
      var lis = list.map(function (o, i) {
        var d = durum(o, b);
        if (gizle && (d.k === "gecti" || d.k === "tamam")) return "";
        var tarih = o.g == null ? "—" : (o.tur === "tahmini" ? "≈ " : "") + yaz(o.g);
        var detay = o.detay.map(function (p) { return "<p>" + p + "</p>"; }).join("") +
          (o.kaydi ? '<p class="it-kayma">Süre ' + o.kaydi + " denk geldiği için izleyen ilk iş gününe kaydı (TBK md. 93).</p>" : "") +
          (o.geri && o.g != null && tatilMi(o.g) ? '<p class="it-kayma">Bu gün ' + tatilAdi(o.g) + " denk geliyor. Süre geriye doğru sayıldığı için işlemi en geç bir önceki iş günü, " + yaz(isGunuCikar(o.g, 1)) + " tarihinde yapın.</p>" : "") +
          (o.dikkat ? '<p class="it-dikkat"><strong>Dikkat:</strong> ' + o.dikkat + "</p>" : "") +
          '<p class="it-dayanak">Dayanak: ' + dayanakHTML(o.dayanak) + "</p>";
        return '<li class="it-oge d-' + d.k + " t-" + o.tur + '"><details><summary>' +
          '<span class="it-tarih">' + tarih + "</span>" +
          '<span class="it-ana"><span class="it-baslik">' + o.baslik + '</span><span class="it-kisa">' + o.kisa + "</span></span>" +
          '<span class="it-sag"><span class="it-rozet">' + ETIKET[o.tur] + '</span><span class="it-durum">' + d.t + "</span></span>" +
          '</summary><div class="it-detay">' + detay + "</div></details></li>";
      }).join("");
      if (lis) html += '<section class="it-faz"><h3>' + fz[1] + '</h3><ol class="it-liste">' + lis + "</ol></section>";
    });
    if (R.ogeler.notYil) html += '<p class="sessiz it-dipnot">' + V.DINI_SON_YIL + " sonrasındaki tahmini tarihlerde dini bayramlar hesaba katılmadı.</p>";
    $("cizelge").innerHTML = html || '<p class="sessiz">Gösterilecek adım yok.</p>';
    seritCiz(R, b);
    olayDoldur();
    olayHesapla();
    kaydet();
  }

  function seritCiz(R, b) {
    var el = $("serit");
    var ds = R.ogeler.filter(function (o) { return o.g != null; }).map(function (o) { return o.g; });
    // 15 yıl ve 2 yıl gibi uzak kuyrukları şeritten çıkar
    ds.sort(function (a, c) { return a - c; });
    if (ds.length < 2) { el.innerHTML = ""; return; }
    var min = ds[0], kes = ds.filter(function (g) { return g - min <= 365 * 4; }), max = kes[kes.length - 1];
    if (max - min < 10) { el.innerHTML = ""; return; }
    var pct = function (g) { return ((g - min) / (max - min) * 100).toFixed(2) + "%"; };
    var parcalar = R.fazlar.map(function (fz, i) {
      var gs = R.ogeler.filter(function (o) { return o.faz === fz[0] && o.g != null && o.g <= max; }).map(function (o) { return o.g; });
      if (!gs.length) return "";
      var a = Math.min.apply(null, gs), z = Math.max.apply(null, gs);
      return '<div class="it-s-faz f' + i + '" style="left:' + pct(a) + ";width:calc(" + pct(z) + " - " + pct(a) + ' + 4px)" title="' + fz[1] + '"><span>' + fz[1] + "</span></div>";
    }).join("");
    var noktalar = R.ogeler.filter(function (o) { return o.g != null && o.g <= max && o.tur !== "bilgi"; }).map(function (o) {
      return '<i class="it-s-nokta d-' + durum(o, b).k + '" style="left:' + pct(o.g) + '"></i>';
    }).join("");
    var bugun = b >= min && b <= max ? '<div class="it-s-bugun" style="left:' + pct(b) + '"><span>bugün</span></div>' : "";
    // eksen: ay ya da yıl başları
    var eksen = "", aralikAy = (max - min) > 900 ? 12 : (max - min) > 400 ? 3 : 1;
    var d = new Date(min * GUN), y = d.getUTCFullYear(), m = d.getUTCMonth() + 1;
    for (var k = 0; k < 80; k++) {
      var g = Math.round(Date.UTC(y, m, 1) / GUN);
      if (g > max) break;
      var mm = new Date(g * GUN).getUTCMonth();
      if (mm % aralikAy === 0) eksen += '<span class="it-s-tik" style="left:' + pct(g) + '">' + (aralikAy === 12 ? new Date(g * GUN).getUTCFullYear() : FMT_KISA.format(new Date(g * GUN))) + "</span>";
      m++;
    }
    el.innerHTML = '<div class="it-s-ray">' + parcalar + noktalar + bugun + '</div><div class="it-s-eksen">' + eksen + "</div>";
  }

  function etiketleriGuncelle() {
    var t = $("i-tur").value, yapim = t === "yapim", mal = t === "mal";
    $("i-idaretur-kap").hidden = yapim;
    $("i-soztur-kap").hidden = !yapim;
    $("i-yer-etiket").textContent = yapim ? "Yer teslim tarihi" : mal ? "Teslim süresinin başlangıcı" : "İşe başlama tarihi";
    $("i-yersure-kap").querySelector("label").innerHTML = (yapim ? "Sözleşmedeki yer teslim süresi" : "Sözleşmedeki işe başlama süresi") + ' <span class="birim">(gün)</span>';
    $("i-yersure-kap").hidden = mal;
    $("i-sure-etiket").innerHTML = (mal ? "Teslim süresi" : "İşin süresi") + ' <span class="birim">(gün)</span>';
    $("i-garanti-etiket").innerHTML = (yapim ? "Teminat (bakım) süresi" : "Garanti süresi") + ' <span class="birim">(ay)</span>';
    var yt = $("y-tur").value;
    $("y-baslama-etiket").textContent = yt === "yapim" ? ($("y-rol").value === "ana" ? "Yer teslim tarihi" : "Sahaya giriş tarihi") : "İşe başlama tarihi";
    $("y-imza-etiket").textContent = $("y-rol").value === "ana" ? "İdareyle sözleşme tarihi" : "Taşeron sözleşmesi tarihi";
  }

  /* ---------------- Olay hesaplayıcı ---------------- */
  var olayDolu = false;
  function olayDoldur() {
    if (olayDolu) return;
    $("o-olay").innerHTML = OLAYLAR.map(function (o) { return '<option value="' + o.id + '">' + o.ad + "</option>"; }).join("");
    olayDolu = true;
  }
  function olayHesapla() {
    var o = OLAYLAR.filter(function (x) { return x.id === $("o-olay").value; })[0], g = gunNo($("o-tarih").value);
    if (!o) return;
    if (g == null) { $("o-sonuc").innerHTML = '<p class="sessiz">Tarih girin.</p>'; return; }
    var b = bugunNo();
    $("o-sonuc").innerHTML = "<ul>" + o.h(g).map(function (r) {
      var d = durum({ g: r[1].g, tur: "son" }, b);
      return '<li class="d-' + d.k + '"><span>' + r[0] + "</span><strong>" + yaz(r[1].g) + '</strong><span class="it-durum">' + d.t + "</span>" +
        (r[1].kaydi ? '<small class="it-kayma">Son gün ' + r[1].kaydi + " denk geldiği için kaydı.</small>" : "") + "</li>";
    }).join("") + "</ul>" + (o.not ? "<p>" + o.not + "</p>" : "") + '<p class="it-dayanak">Dayanak: ' + dayanakHTML(o.d) + "</p>";
  }

  /* ---------------- Takvim dosyası ---------------- */
  function icsKacis(s) { return String(s).replace(/<[^>]+>/g, "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n"); }
  function icsSatir(s) { // 75 bayt kuralı için kaba katlama
    var out = [], str = s;
    while (str.length > 70) { out.push(str.slice(0, 70)); str = " " + str.slice(70); }
    out.push(str);
    return out.join("\r\n");
  }
  function icsIndir() {
    if (!SON) return;
    var damga = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
    var satirlar = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//mehmethilmitutumlu.com//Ihale Takip//TR", "CALSCALE:GREGORIAN"];
    SON.ogeler.forEach(function (o, i) {
      if (o.g == null || o.tur === "bilgi") return;
      var bas = isoYaz(o.g).replace(/-/g, ""), bit = isoYaz(o.g + 1).replace(/-/g, "");
      var aciklama = o.kisa + "\n" + o.detay.join("\n") + "\nDayanak: " + o.dayanak.map(function (d) { return KAY[d[0]].kisa + " " + d[1]; }).join(", ");
      satirlar.push("BEGIN:VEVENT", "UID:ihale-" + TARAF + "-" + i + "-" + bas + "@mehmethilmitutumlu.com", "DTSTAMP:" + damga,
        "DTSTART;VALUE=DATE:" + bas, "DTEND;VALUE=DATE:" + bit,
        icsSatir("SUMMARY:" + icsKacis((o.tur === "tahmini" ? "≈ " : "") + o.baslik)), icsSatir("DESCRIPTION:" + icsKacis(aciklama)), "END:VEVENT");
    });
    satirlar.push("END:VCALENDAR");
    var blob = new Blob([satirlar.join("\r\n")], { type: "text/calendar;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "ihale-takip-" + TARAF + ".ics";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  /* ---------------- Saklama ---------------- */
  var ANAHTAR = "ihaleTakip.v1";
  var ALANLAR = ["i-tur", "i-usul", "i-idaretur", "i-ym", "i-ihale", "i-gecerlilik", "i-kisalt", "i-karar", "i-onay", "i-imza", "i-bedel", "i-yabanci", "i-yer", "i-yersure", "i-sure", "i-soztur", "i-ff", "i-garanti",
    "y-rol", "y-tur", "y-imza", "y-baslama", "y-sure", "y-calisan", "y-sinif", "y-diger", "gecmis-gizle", "o-olay", "o-tarih"];
  function kaydet() {
    try {
      var v = { taraf: TARAF };
      ALANLAR.forEach(function (id) { var e = $(id); v[id] = e.type === "checkbox" ? e.checked : e.value; });
      localStorage.setItem(ANAHTAR, JSON.stringify(v));
    } catch (e) { /* saklama yoksa geç */ }
  }
  function yukle() {
    var v = null;
    try { v = JSON.parse(localStorage.getItem(ANAHTAR) || "null"); } catch (e) { v = null; }
    if (!v) {
      var b = bugunNo();
      $("i-ihale").value = isoYaz(b + 30);
      $("i-yersure").value = "30";
      $("y-imza").value = isoYaz(b);
      $("y-baslama").value = isoYaz(b + 10);
      $("o-tarih").value = isoYaz(b);
      return;
    }
    ALANLAR.forEach(function (id) { if (v[id] == null) return; var e = $(id); if (e.type === "checkbox") e.checked = !!v[id]; else e.value = v[id]; });
    if (v.taraf) { var r = $("taraf-" + v.taraf); if (r) r.checked = true; }
  }

  /* ---------------- Başlat ---------------- */
  function kaynaklarDoldur() {
    var kullanilan = {};
    Object.keys(KAY).forEach(function (k) { kullanilan[k] = KAY[k]; });
    $("kaynaklar").innerHTML = Object.keys(kullanilan).map(function (k) {
      var x = kullanilan[k];
      return "<li><strong>" + x.kisa + "</strong>: " + (x.url ? '<a href="' + x.url + '" target="_blank" rel="noopener">' + x.ad + "</a>" : x.ad) + "</li>";
    }).join("");
  }
  function sayiBicimle(e) { var n = String(e.target.value).replace(/[^\d]/g, ""); e.target.value = n ? TL.format(+n) : ""; }

  function baslat() {
    olayDoldur();
    yukle();
    kaynaklarDoldur();
    var form = $("ihale");
    form.addEventListener("input", function (e) { if (e.target.closest(".girdi, .it-olay, .sekme, .it-arac")) ciz(); });
    form.addEventListener("change", function (e) { if (e.target.closest(".girdi, .it-olay, .sekme, .it-arac")) ciz(); });
    ["i-ym", "i-bedel"].forEach(function (id) { $(id).addEventListener("blur", sayiBicimle); });
    $("i-tur").addEventListener("change", function () { // varsayılan garanti/teminat süresini türe göre ayarla
      var g = $("i-garanti");
      if (this.value === "yapim" && (g.value === "0" || g.value === "")) g.value = "12";
      else if (this.value !== "yapim" && g.value === "12") g.value = "0";
    });
    $("hepsini-ac").addEventListener("click", function () {
      var ds = document.querySelectorAll("#cizelge details"), acik = this.getAttribute("data-acik") === "1";
      ds.forEach(function (d) { d.open = !acik; });
      this.setAttribute("data-acik", acik ? "0" : "1");
      this.textContent = acik ? "Hepsini aç" : "Hepsini kapat";
    });
    $("ics").addEventListener("click", icsIndir);
    $("yazdir").addEventListener("click", function () { window.print(); });
    window.addEventListener("beforeprint", function () { document.querySelectorAll("#cizelge details").forEach(function (d) { d.setAttribute("data-onceki", d.open ? "1" : "0"); d.open = true; }); });
    window.addEventListener("afterprint", function () { document.querySelectorAll("#cizelge details").forEach(function (d) { d.open = d.getAttribute("data-onceki") === "1"; }); });
    ciz();
  }

  // Test ve hata ayıklama için motor fonksiyonları
  window.IhaleTakip = { gunNo: gunNo, isoYaz: isoYaz, son: son, isGunuEkle: isGunuEkle, isGunuCikar: isGunuCikar, tatilMi: tatilMi, ayEkle: ayEkle,
    idareHesapla: idareHesapla, yukleniciHesapla: yukleniciHesapla, ilanKademe: ilanKademe, OLAYLAR: OLAYLAR };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", baslat); else baslat();
})();
