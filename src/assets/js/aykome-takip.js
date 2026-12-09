/* AYKOME Takip: arayüz. Veri katmanı aykome-api.js, sabitler aykome-veri.js içindedir. */
(function () {
  "use strict";
  const A = window.AYK;
  const AYAR = window.AYKOME_AYAR || {};
  const esc = A.esc;
  const SAYFA = 25;

  const $ = function (s, k) { return (k || document).querySelector(s); };
  const $$ = function (s, k) { return Array.prototype.slice.call((k || document).querySelectorAll(s)); };

  const S = {
    api: null, user: null,
    permits: [], events: [], byId: new Map(),
    secili: null, durumF: "ALL", sayfa: 1, sirala: "oncelik",
    konum: null, mesafe: new Map(),
    filtreli: [], map: null, kume: null, isaret: new Map(), konumIsareti: null,
    fotolar: [], islem: "eksik", detayJeton: 0, haritaSec: null,
    profiller: [], sonYukleme: 0
  };

  /* ---------- Küçük yardımcılar ---------- */
  let toastZaman = null;
  function toast(mesaj, tip) {
    const t = $("#ayk-toast");
    t.textContent = mesaj;
    t.className = "ayk-toast goster" + (tip ? " ayk-t-" + tip : "");
    clearTimeout(toastZaman);
    toastZaman = setTimeout(function () { t.className = "ayk-toast"; }, tip === "hata" ? 6000 : 3500);
  }
  function gorunum(ad) {
    $("#ayk-yukleniyor").hidden = ad !== "yukleniyor";
    $("#ayk-giris").hidden = ad !== "giris";
    $("#ayk-uygulama").hidden = ad !== "uyg";
    if (ad !== "hata") $("#ayk-hata").hidden = true;
  }
  function ciddiHata(m) {
    gorunum("hata");
    const h = $("#ayk-hata");
    h.hidden = false;
    h.textContent = m;
  }
  function kurumBilgi(k) { return A.KURUMLAR[k] || { renk: "#586267", ikon: "road", ad: k }; }

  /* =========================================================
     Açılış
     ========================================================= */
  async function boot() {
    kurOlaylar();
    const demo = !(AYAR.supabaseUrl && AYAR.supabaseAnonKey) || /[?&]demo(=|&|$)/.test(location.search);
    S.api = demo ? new A.DemoApi() : new A.SupabaseApi();
    try { S.user = await S.api.init(); }
    catch (e) { return ciddiHata("Başlatılamadı: " + e.message); }
    if (S.api.mod === "supabase" && !S.user) { gorunum("giris"); return; }
    await uygulamayiAc();
  }

  async function uygulamayiAc() {
    gorunum("uyg");
    ustCiz();
    $("#ayk-liste").innerHTML = '<p class="ayk-bos-kucuk">Ruhsatlar yükleniyor…</p>';
    haritaKur();
    try { await verileriCek(); }
    catch (e) { toast("Veriler yüklenemedi: " + e.message, "hata"); return; }
    S.secili = S.permits.length ? S.permits[0].id : null;
    S.sayfa = 1;
    filtreSecenekleri();
    yenile({ detay: true, sigdir: true });
  }

  async function verileriCek() {
    const r = await Promise.all([S.api.listPermits(), S.api.listEvents()]);
    S.permits = r[0];
    S.events = r[1];
    S.byId = new Map(S.permits.map(function (p) { return [p.id, p]; }));
    S.sonYukleme = Date.now();
    mesafeHesapla();
  }

  function ustCiz() {
    const u = S.user, demo = S.api.mod === "demo";
    $("#ayk-demo-serit").hidden = !demo;
    $("#ayk-b-sifirla").hidden = !demo;
    $("#ayk-b-cikis").hidden = demo;
    const kontrolcu = u.rol === "KONTROL" || u.rol === "YONETICI";
    $("#ayk-b-yeni").hidden = !kontrolcu;
    $("#ayk-b-kullanici").hidden = u.rol !== "YONETICI";

    if (demo) {
      S.api.listProfiles().then(function (liste) {
        $("#ayk-kimlik").innerHTML =
          '<label class="ayk-kimlik-etiket">Aktif kullanıcı <select id="ayk-kullanici-sec">' +
          liste.map(function (p) {
            return '<option value="' + esc(p.id) + '"' + (p.id === u.id ? " selected" : "") + ">[" + esc(A.ROL[p.rol]) + "] " + esc(p.ad) + "</option>";
          }).join("") + "</select></label>";
      });
    } else {
      $("#ayk-kimlik").innerHTML = '<span class="ayk-kimlik-ad">' + esc(u.ad) + '</span> <span class="ayk-rozet ayk-r-' + esc(u.rol) + '">' + esc(A.ROL[u.rol]) + "</span>";
    }
    const k = u.kurumlar.indexOf("ALL") >= 0 ? "tüm kurumlar" : u.kurumlar.join(", ") || "yok";
    const i = u.ilceler.indexOf("ALL") >= 0 ? "tüm ilçeler" : (u.ilceler.join(", ") || "yok");
    $("#ayk-kapsam").innerHTML = u.rol === "YONETICI"
      ? "Yetki alanı: <strong>tüm kurumlar, tüm ilçeler</strong> (yönetici)"
      : "Yetki alanı: <strong>" + esc(k) + "</strong> kurum, <strong>" + esc(i) + "</strong> ilçe";
    $("#ayk-lejant").innerHTML =
      '<div><b>Kurum</b>' + A.KURUM_ADLARI.map(function (k2) {
        const K = A.KURUMLAR[k2];
        return '<span class="ayk-lej"><span class="ayk-lej-nokta" style="background:' + K.renk + '">' + A.ikon(K.ikon, 11) + "</span>" + esc(k2) + "</span>";
      }).join("") + "</div>" +
      '<div><b>Durum halkası</b>' + Object.keys(A.DURUM).map(function (d) {
        return '<span class="ayk-lej"><span class="ayk-lej-halka" style="border-color:' + A.DURUM[d].renk + '"></span>' + esc(A.DURUM[d].etiket) + "</span>";
      }).join("") + "</div>";
  }

  /* =========================================================
     Filtre, sıralama, istatistik
     ========================================================= */
  function filtreSecenekleri() {
    const kurumlar = Array.from(new Set(S.permits.map(function (p) { return p.kurum; }))).sort();
    const ilceler = Array.from(new Set(S.permits.map(function (p) { return p.ilce; }))).sort(function (a, b) { return a.localeCompare(b, "tr"); });
    const k = $("#ayk-f-kurum"), i = $("#ayk-f-ilce"), kv = k.value, iv = i.value;
    k.innerHTML = '<option value="ALL">Kurum: tümü (' + kurumlar.length + ")</option>" + kurumlar.map(function (x) { return '<option value="' + esc(x) + '">' + esc(x) + "</option>"; }).join("");
    i.innerHTML = '<option value="ALL">İlçe: tümü (' + ilceler.length + ")</option>" + ilceler.map(function (x) { return '<option value="' + esc(x) + '">' + esc(x) + "</option>"; }).join("");
    k.value = kurumlar.indexOf(kv) >= 0 ? kv : "ALL";
    i.value = ilceler.indexOf(iv) >= 0 ? iv : "ALL";
  }

  function mesafeHesapla() {
    S.mesafe = new Map();
    if (!S.konum) return;
    S.permits.forEach(function (p) { S.mesafe.set(p.id, A.haversineM(S.konum.lat, S.konum.lng, p.lat, p.lng)); });
  }

  function oncelikSirasi(p) {
    const su = A.sureDurumu(p);
    if (su && su.tip === "gec") return 0;
    return { EKSIK_VAR: 1, KONTROL_BEKLIYOR: 2, KONTROL_EDILMEDI: 3, ONAYLANDI: 4 }[p.durum];
  }

  function filtrele() {
    const ara = $("#ayk-ara").value.trim().toLocaleLowerCase("tr");
    const kf = $("#ayk-f-kurum").value, jf = $("#ayk-f-ilce").value;
    const liste = S.permits.filter(function (p) {
      if (S.durumF === "GECIKEN") { const su = A.sureDurumu(p); if (!su || su.tip !== "gec") return false; }
      else if (S.durumF !== "ALL" && p.durum !== S.durumF) return false;
      if (kf !== "ALL" && p.kurum !== kf) return false;
      if (jf !== "ALL" && p.ilce !== jf) return false;
      if (ara && (p.ruhsatNo + " " + p.kurum + " " + p.ilce + " " + p.adres + " " + p.isTanimi).toLocaleLowerCase("tr").indexOf(ara) < 0) return false;
      return true;
    });
    if (S.sirala === "yakin" && S.konum) {
      liste.sort(function (a, b) { return S.mesafe.get(a.id) - S.mesafe.get(b.id); });
    } else if (S.sirala === "no") {
      liste.sort(function (a, b) { return a.ruhsatNo.localeCompare(b.ruhsatNo, "tr", { numeric: true }); });
    } else {
      liste.sort(function (a, b) {
        const d = oncelikSirasi(a) - oncelikSirasi(b);
        if (d) return d;
        if (a.sonTarih && b.sonTarih && a.durum === "EKSIK_VAR" && b.durum === "EKSIK_VAR") return new Date(a.sonTarih) - new Date(b.sonTarih);
        return a.ruhsatNo.localeCompare(b.ruhsatNo, "tr", { numeric: true });
      });
    }
    return liste;
  }

  function istatistik() {
    const say = { ALL: S.permits.length, EKSIK_VAR: 0, GECIKEN: 0, KONTROL_BEKLIYOR: 0, ONAYLANDI: 0, KONTROL_EDILMEDI: 0 };
    S.permits.forEach(function (p) {
      say[p.durum]++;
      const su = A.sureDurumu(p);
      if (su && su.tip === "gec") say.GECIKEN++;
    });
    const kartlar = [
      ["ALL", "Yetki alanı toplam", "yok"], ["EKSIK_VAR", "Eksik bildirildi", "eksik"], ["GECIKEN", "Süresi geçen", "gec"],
      ["KONTROL_BEKLIYOR", "Düzeltildi, onay bekliyor", "bekliyor"], ["ONAYLANDI", "Sorunsuz / onaylı", "onay"], ["KONTROL_EDILMEDI", "Kontrol bekleyen", "yok"]
    ];
    $("#ayk-istat").innerHTML = kartlar.map(function (k) {
      return '<button type="button" class="ayk-kutu ayk-k-' + k[2] + (S.durumF === k[0] ? " aktif" : "") + '" data-act="durum-f" data-f="' + k[0] + '" aria-pressed="' + (S.durumF === k[0]) + '">' +
        '<span class="ayk-kutu-ad">' + esc(k[1]) + '</span><span class="ayk-kutu-say">' + say[k[0]] + "</span></button>";
    }).join("");
  }

  function yenile(o) {
    o = o || {};
    istatistik();
    S.filtreli = filtrele();
    listeCiz();
    if (o.harita !== false) isaretleriCiz();
    if (o.detay) detayCiz();
    if (o.sigdir) setTimeout(sigdir, 120);
  }

  /* =========================================================
     Liste
     ========================================================= */
  function kartHtml(p) {
    const K = kurumBilgi(p.kurum), D = A.DURUM[p.durum] || A.DURUM.KONTROL_EDILMEDI, su = A.sureDurumu(p), m = S.mesafe.get(p.id);
    return '<button type="button" class="ayk-kart' + (p.id === S.secili ? " secili" : "") + '" data-act="sec" data-id="' + esc(p.id) + '">' +
      '<span class="ayk-kart-ust"><span class="ayk-no">' + esc(p.ruhsatNo) + '</span><span class="ayk-rozet ayk-d-' + D.sinif + '">' + esc(D.etiket) + "</span></span>" +
      '<span class="ayk-kart-orta"><span class="ayk-kurum" style="--k:' + K.renk + '">' + A.ikon(K.ikon, 12) + esc(p.kurum) + '</span><span class="ayk-ilce">' + esc(p.ilce) + "</span>" +
      (su ? '<span class="ayk-sure ayk-s-' + su.tip + '">' + esc(su.etiket) + "</span>" : "") + "</span>" +
      '<span class="ayk-kart-adres">' + esc(p.adres) + "</span>" +
      '<span class="ayk-kart-alt"><span>' + esc(p.metraj) + "</span><span>" + (m != null ? esc(A.mesafeEtiket(m)) + " uzakta" : (p.bitis ? "Bitiş: " + esc(A.tarih(p.bitis)) : "")) + "</span></span></button>";
  }

  function listeCiz() {
    const f = S.filtreli;
    const toplamSayfa = Math.max(1, Math.ceil(f.length / SAYFA));
    if (S.sayfa > toplamSayfa) S.sayfa = toplamSayfa;
    if (S.sayfa < 1) S.sayfa = 1;
    const b = (S.sayfa - 1) * SAYFA, e = Math.min(b + SAYFA, f.length);
    $("#ayk-sayac").textContent = f.length;
    $("#ayk-sayfa-bilgi").textContent = f.length ? "Sayfa " + S.sayfa + " / " + toplamSayfa + " (" + (b + 1) + "–" + e + ")" : "Kayıt yok";
    $("#ayk-onceki").disabled = S.sayfa <= 1;
    $("#ayk-sonraki").disabled = S.sayfa >= toplamSayfa;
    const kutu = $("#ayk-liste");
    kutu.innerHTML = f.length
      ? f.slice(b, e).map(kartHtml).join("")
      : '<p class="ayk-bos-kucuk">' + (S.permits.length ? "Bu filtreye uyan ruhsat yok." : "Yetki alanınızda ruhsat bulunmuyor. Yetki için yöneticiye başvurun.") + "</p>";
  }

  /* =========================================================
     Harita
     ========================================================= */
  function haritaKur() {
    if (S.map) return;
    S.map = L.map("ayk-harita", { zoomControl: true }).setView([37.902, 32.505], 10);
    const esri = function (ad) {
      return L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/" + ad + "/MapServer/tile/{z}/{y}/{x}", { attribution: "Altlık: Esri", maxZoom: 19 });
    };
    const cadde = esri("World_Street_Map").addTo(S.map);
    L.control.layers({ "Cadde haritası": cadde, "Uydu görüntüsü": esri("World_Imagery"), "Topografik": esri("World_Topo_Map") }, null, { position: "topright", collapsed: true }).addTo(S.map);
    S.kume = L.markerClusterGroup({
      maxClusterRadius: 48, showCoverageOnHover: false, spiderfyOnMaxZoom: true,
      iconCreateFunction: function (c) {
        const ch = c.getAllChildMarkers(), n = ch.length;
        const sorunlu = ch.some(function (m) { return m.options.durum === "EKSIK_VAR"; });
        return L.divIcon({ html: '<div class="ayk-kume' + (sorunlu ? " sorunlu" : "") + '">' + n + "</div>", className: "", iconSize: L.point(40, 40) });
      }
    });
    S.map.addLayer(S.kume);
    S.map.on("click", function (e) { if (S.haritaSec) S.haritaSec(e.latlng); });
  }

  function pinIkon(p, secili) {
    const K = kurumBilgi(p.kurum), D = A.DURUM[p.durum] || A.DURUM.KONTROL_EDILMEDI, su = A.sureDurumu(p);
    return L.divIcon({
      className: "", iconSize: [38, 38], iconAnchor: [19, 19],
      html: '<div class="ayk-pin' + (secili ? " secili" : "") + (su && su.tip === "gec" ? " darbe" : "") + '"><div class="ayk-pin-cek" style="background:' + K.renk + ";border-color:" + D.renk + '">' + A.ikon(K.ikon, 15) + "</div></div>"
    });
  }

  function isaretleriCiz() {
    if (!S.map) return;
    S.kume.clearLayers();
    S.isaret = new Map();
    const liste = S.filtreli.map(function (p) {
      const D = A.DURUM[p.durum];
      const m = L.marker([p.lat, p.lng], { icon: pinIkon(p, p.id === S.secili), durum: p.durum, keyboard: false });
      m.bindTooltip('<div class="ayk-ipucu-kutu"><b>' + esc(p.ruhsatNo) + " · " + esc(p.kurum) + "</b><br>" + esc(p.ilce) + ", " + esc(p.adres) + "<br><i>" + esc(D.etiket) + "</i></div>", { direction: "top", offset: [0, -14] });
      m.on("click", function () { sec(p.id, { panel: "detay", listeyeGit: true }); });
      S.isaret.set(p.id, m);
      return m;
    });
    S.kume.addLayers(liste);
    $("#ayk-pin-say").textContent = "(" + liste.length + " pin)";
  }

  function sigdir() {
    if (!S.map || !S.kume) return;
    const boyut = S.map.getSize();
    if (!boyut.x || !boyut.y) { S.fitBekliyor = true; return; }
    S.map.invalidateSize();
    const b = S.kume.getBounds();
    if (b && b.isValid()) S.map.fitBounds(b, { padding: [30, 30], maxZoom: 14 });
    else S.map.setView([37.902, 32.505], 10);
  }

  function konumIsaretle() {
    if (!S.map || !S.konum) return;
    if (S.konumIsareti) S.map.removeLayer(S.konumIsareti);
    S.konumIsareti = L.circleMarker([S.konum.lat, S.konum.lng], { radius: 8, color: "#fff", weight: 3, fillColor: "#2563EB", fillOpacity: 1 }).addTo(S.map).bindTooltip("Konumunuz");
  }

  /* =========================================================
     Seçim ve mobil panel
     ========================================================= */
  function panelGec(ad) {
    $("#ayk-izgara").dataset.panel = ad;
    $$(".ayk-sekmeler button").forEach(function (b) { b.setAttribute("aria-selected", String(b.dataset.p === ad)); });
    if (ad === "harita" && S.map) setTimeout(function () { S.map.invalidateSize(); if (S.fitBekliyor) { S.fitBekliyor = false; sigdir(); } }, 40);
  }

  function sec(id, o) {
    o = o || {};
    const onceki = S.secili;
    S.secili = id;
    S.islemElle = false;
    fotolariTemizle();
    [onceki, id].forEach(function (k) {
      const m = S.isaret.get(k), p = S.byId.get(k);
      if (m && p) m.setIcon(pinIkon(p, k === S.secili));
    });
    if (o.listeyeGit) {
      const i = S.filtreli.findIndex(function (p) { return p.id === id; });
      if (i >= 0) S.sayfa = Math.floor(i / SAYFA) + 1;
    }
    listeCiz();
    detayCiz();
    const p = S.byId.get(id);
    if (o.zoom && p && S.map) {
      S.map.setView([p.lat, p.lng], Math.max(S.map.getZoom(), 16), { animate: true });
    }
    if (o.panel) panelGec(o.panel);
  }

  /* =========================================================
     Detay paneli
     ========================================================= */
  function fotoAlaniHtml() {
    return '<div class="ayk-foto-alan">' +
      '<div class="ayk-foto-ust"><button type="button" class="ayk-ikincil" data-act="foto-sec">Fotoğraf çek / seç</button><span class="ayk-ipucu" data-konum-ipucu></span></div>' +
      '<input type="file" accept="image/*" capture="environment" multiple hidden data-foto-giris>' +
      '<div class="ayk-onizleme" data-onizleme></div></div>';
  }

  function islemHtml(p) {
    const rol = S.user.rol;
    if (rol === "KONTROL" || rol === "YONETICI") {
      const onayVar = p.durum !== "ONAYLANDI";
      if (!onayVar) S.islem = "eksik";
      else if (!S.islemElle) S.islem = p.durum === "KONTROL_BEKLIYOR" ? "onay" : "eksik";
      const uyari = p.durum === "KONTROL_BEKLIYOR"
        ? '<p class="ayk-bilgi ayk-bilgi-sari">Kurum düzeltme bildirdi. Onarımı teyit edip ruhsatı kapatabilir veya eksik sürüyorsa yeniden eksik bildirebilirsiniz.</p>' : "";
      return '<div class="ayk-islem">' + uyari +
        '<div class="ayk-segment" role="group" aria-label="İşlem">' +
        '<button type="button" data-act="islem" data-v="eksik" aria-pressed="' + (S.islem === "eksik") + '">Eksik bildir</button>' +
        (onayVar ? '<button type="button" data-act="islem" data-v="onay" aria-pressed="' + (S.islem === "onay") + '">Onayla ve kapat</button>' : "") + "</div>" +
        '<form class="ayk-form" data-form="eksik"' + (S.islem === "eksik" ? "" : " hidden") + ">" +
        '<label>Eksik türü <select name="kategori">' + A.KATEGORILER.map(function (k) { return "<option>" + esc(k) + "</option>"; }).join("") + "</select></label>" +
        '<label>Sahada tespit edilen eksik <textarea name="aciklama" rows="3" required maxlength="1000" placeholder="Ne eksik, nerede, ne kadar?"></textarea></label>' +
        '<label>Kuruma verilen süre <select name="sure">' + A.SURELER.map(function (g) { return '<option value="' + g + '"' + (g === (AYAR.varsayilanSureGun || 7) ? " selected" : "") + ">" + g + " gün</option>"; }).join("") + "</select></label>" +
        fotoAlaniHtml() +
        '<button type="submit" class="ayk-dugme ayk-d-kirmizi">Eksik bildir</button></form>' +
        (onayVar ? '<form class="ayk-form" data-form="onay"' + (S.islem === "onay" ? "" : " hidden") + ">" +
          '<label>Not (isteğe bağlı) <textarea name="aciklama" rows="2" maxlength="1000" placeholder="Saha kontrolü tamamlandı, imalat uygun."></textarea></label>' +
          fotoAlaniHtml() +
          '<button type="submit" class="ayk-dugme ayk-d-yesil">Onayla ve kapat</button></form>' : "") + "</div>";
    }
    if (p.durum === "EKSIK_VAR") {
      return '<div class="ayk-islem"><form class="ayk-form" data-form="duzeltme">' +
        '<h3>Eksik giderildi, kontrole gönder</h3>' +
        '<label>Yapılan işlem <textarea name="aciklama" rows="3" required maxlength="1000" placeholder="Onarım ve kaplama işlemini açıklayın"></textarea></label>' +
        fotoAlaniHtml() +
        '<p class="ayk-ipucu">Onarım sonrası en az bir fotoğraf zorunludur. Fotoğrafa tarih, konum ve ruhsat no otomatik yazılır.</p>' +
        '<button type="submit" class="ayk-dugme ayk-d-sari">Kontrole gönder</button></form></div>';
    }
    if (p.durum === "KONTROL_BEKLIYOR") return '<p class="ayk-bilgi ayk-bilgi-sari">Düzeltme bildiriminiz iletildi. Kontrol mühendisinin onayı bekleniyor.</p>';
    return '<p class="ayk-bilgi">Bu ruhsatta kurumunuza atanmış açık bir eksik yok.</p>';
  }

  function detayHtml(p) {
    const K = kurumBilgi(p.kurum), D = A.DURUM[p.durum] || A.DURUM.KONTROL_EDILMEDI, su = A.sureDurumu(p);
    let eksik = "";
    if (p.aktifEksik && (p.durum === "EKSIK_VAR" || p.durum === "KONTROL_BEKLIYOR")) {
      eksik = '<div class="ayk-eksik-kutu"><div class="ayk-eksik-ust"><b>Bildirilen eksik: ' + esc(p.aktifEksik.kategori) + "</b><span>" + esc(A.tarihSaat(p.aktifEksik.tarih)) + "</span></div><p>" + esc(p.aktifEksik.aciklama) + "</p>" +
        (p.sonTarih ? '<div class="ayk-eksik-son">Son tarih: <b>' + esc(A.tarih(p.sonTarih)) + "</b>" + (su ? ' <span class="ayk-sure ayk-s-' + su.tip + '">' + esc(su.etiket) + "</span>" : "") + "</div>" : "") +
        (p.tekrar ? '<div class="ayk-eksik-son">Bu ruhsatta eksik ' + p.tekrar + " kez yeniden bildirildi.</div>" : "") + "</div>";
    }
    const m = S.mesafe.get(p.id);
    return '<div class="ayk-d-bas"><div class="ayk-d-satir"><span class="ayk-no ayk-no-buyuk">' + esc(p.ruhsatNo) + '</span><span class="ayk-kurum" style="--k:' + K.renk + '">' + A.ikon(K.ikon, 13) + esc(p.kurum) + '</span><span class="ayk-rozet ayk-d-' + D.sinif + '">' + esc(D.etiket) + "</span></div>" +
      '<p class="ayk-d-is">' + esc(p.isTanimi || "") + "</p></div>" +
      '<div class="ayk-d-govde">' +
      '<dl class="ayk-bilgi-izgara"><div class="tam"><dt>Güzergah / adres</dt><dd>' + esc(p.ilce) + ", " + esc(p.adres) + "</dd></div>" +
      "<div><dt>Metraj ve üstyapı</dt><dd>" + esc(p.metraj || "-") + "</dd></div>" +
      "<div><dt>Bitiş</dt><dd>" + esc(p.bitis ? A.tarih(p.bitis) : "-") + "</dd></div>" +
      '<div class="tam"><dt>Koordinat</dt><dd>' + esc(Number(p.lat).toFixed(5)) + ", " + esc(Number(p.lng).toFixed(5)) + (m != null ? " · size " + esc(A.mesafeEtiket(m)) : "") +
      ' · <a href="https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(p.lat + "," + p.lng) + '" target="_blank" rel="noopener">Yol tarifi</a></dd></div></dl>' +
      eksik + islemHtml(p) +
      '<h3 class="ayk-k-baslik">Denetim ve iletişim geçmişi</h3><ol class="ayk-gecmis" id="ayk-gecmis"><li class="ayk-bos-kucuk">Yükleniyor…</li></ol></div>';
  }

  const OLAY_SINIF = { EKSIK_BILDIRILDI: "eksik", DUZELTME_YAPILDI: "bekliyor", ONAYLANDI: "onay", RUHSAT_OLUSTU: "yok" };
  const OLAY_AD = { EKSIK_BILDIRILDI: "Eksik bildirildi", DUZELTME_YAPILDI: "Düzeltme yapıldı", ONAYLANDI: "Onaylandı", RUHSAT_OLUSTU: "Ruhsat kaydı" };

  function olayHtml(o) {
    const fotos = (o.fotolar || []).map(function (y) {
      return '<button type="button" class="ayk-foto" data-act="foto" data-yol="' + esc(y) + '" aria-label="Fotoğrafı büyüt"><img alt="Saha fotoğrafı" data-kucuk="' + esc(y) + '"></button>';
    }).join("");
    let konum = "";
    if (o.uzaklikM != null) {
      const uzak = o.uzaklikM > (AYAR.yakinlikUyariM || 300);
      konum = '<div class="ayk-konum ' + (uzak ? "uzak" : "yakin") + '">' + (uzak ? "Uyarı: fotoğraf ruhsat noktasına " + esc(A.mesafeEtiket(o.uzaklikM)) + " uzaklıktan çekilmiş" : "Konum doğrulandı: ruhsat noktasına " + esc(A.mesafeEtiket(o.uzaklikM))) + "</div>";
    } else if (o.fotolar && o.fotolar.length) {
      konum = '<div class="ayk-konum belirsiz">Konum bilgisi yok</div>';
    }
    return '<li class="ayk-olay ayk-n-' + OLAY_SINIF[o.tur] + '"><div class="ayk-olay-ust"><b>' + esc(o.kullaniciAd) + '</b><time>' + esc(A.tarihSaat(o.zaman)) + "</time></div>" +
      '<div class="ayk-olay-tur">' + esc(OLAY_AD[o.tur] || o.tur) + (o.kategori ? " · " + esc(o.kategori) : "") + "</div>" +
      (o.aciklama ? "<p>" + esc(o.aciklama) + "</p>" : "") +
      (o.sonTarih ? '<div class="ayk-olay-not">Verilen son tarih: ' + esc(A.tarih(o.sonTarih)) + "</div>" : "") +
      konum + (fotos ? '<div class="ayk-fotolar">' + fotos + "</div>" : "") + "</li>";
  }

  async function detayCiz() {
    const kutu = $("#ayk-p-detay");
    const p = S.byId.get(S.secili);
    const jeton = ++S.detayJeton;
    if (!p) {
      kutu.innerHTML = '<div class="ayk-bos-kucuk ayk-ortala">Listeden veya haritadan bir ruhsat seçin.</div>';
      return;
    }
    kutu.innerHTML = detayHtml(p);
    onizlemeCiz();
    konumIpucuYaz();
    try {
      const ev = await S.api.getEvents(p.id);
      if (jeton !== S.detayJeton) return;
      const g = $("#ayk-gecmis");
      g.innerHTML = ev.length ? ev.map(olayHtml).join("") : '<li class="ayk-bos-kucuk">Kayıt yok.</li>';
      kucukFotolariYukle(g);
    } catch (e) {
      if (jeton !== S.detayJeton) return;
      $("#ayk-gecmis").innerHTML = '<li class="ayk-bos-kucuk">Geçmiş yüklenemedi: ' + esc(e.message) + "</li>";
    }
  }

  async function kucukFotolariYukle(kok) {
    const imgler = $$("img[data-kucuk]", kok);
    if (!imgler.length) return;
    try {
      const harita = await S.api.fotoUrl(imgler.map(function (i) { return i.dataset.kucuk; }), true);
      imgler.forEach(function (i) {
        const u = harita[i.dataset.kucuk];
        if (u) i.src = u; else i.closest(".ayk-foto").classList.add("yok");
      });
    } catch (e) { /* küçük resim yüklenemedi: sessiz geç */ }
  }

  async function fotoBuyut(yol) {
    try {
      const h = await S.api.fotoUrl([yol], false);
      if (!h[yol]) throw new Error("Fotoğraf bulunamadı");
      $("#ayk-foto-buyuk").src = h[yol];
      $("#ayk-d-foto").showModal();
    } catch (e) { toast("Fotoğraf açılamadı: " + e.message, "hata"); }
  }

  /* =========================================================
     Fotoğraf seçimi ve gönderim
     ========================================================= */
  function fotolariTemizle() {
    S.fotolar.forEach(function (f) { URL.revokeObjectURL(f.url); });
    S.fotolar = [];
  }

  function onizlemeCiz() {
    $$("[data-onizleme]").forEach(function (k) {
      k.innerHTML = S.fotolar.map(function (f, i) {
        return '<span class="ayk-on"><img src="' + f.url + '" alt="Eklenen fotoğraf ' + (i + 1) + '"><button type="button" data-act="foto-sil" data-i="' + i + '" aria-label="Fotoğrafı kaldır">×</button></span>';
      }).join("");
    });
  }

  function konumIpucuYaz() {
    const p = S.byId.get(S.secili);
    let t = "";
    if (p && S.konum && Date.now() - S.konum.zaman < 10 * 60000) {
      const m = A.haversineM(S.konum.lat, S.konum.lng, p.lat, p.lng);
      t = "Konum alındı. Ruhsat noktasına " + A.mesafeEtiket(m) + (m > (AYAR.yakinlikUyariM || 300) ? " uzaktasınız." : " yakınsınız.");
    } else if (S.fotolar.length) {
      t = "Konum alınıyor…";
    }
    $$("[data-konum-ipucu]").forEach(function (k) { k.textContent = t; });
  }

  async function fotoEklendi(giris) {
    const dosyalar = Array.prototype.slice.call(giris.files || []);
    giris.value = "";
    for (let i = 0; i < dosyalar.length; i++) {
      if (S.fotolar.length >= 6) { toast("En çok 6 fotoğraf eklenebilir.", "uyari"); break; }
      if (!/^image\//.test(dosyalar[i].type)) continue;
      S.fotolar.push({ dosya: dosyalar[i], url: URL.createObjectURL(dosyalar[i]) });
    }
    onizlemeCiz();
    konumIpucuYaz();
    if (S.fotolar.length && !(S.konum && Date.now() - S.konum.zaman < 5 * 60000)) {
      const k = await A.konumAl(8000);
      if (k) { S.konum = k; mesafeHesapla(); konumIsaretle(); }
      konumIpucuYaz();
      if (!k) $$("[data-konum-ipucu]").forEach(function (e) { e.textContent = "Konum alınamadı. Fotoğraf konumsuz kaydedilir."; });
    }
  }

  async function formGonder(form) {
    const p = S.byId.get(S.secili);
    if (!p) return;
    const tur = form.dataset.form;
    const btn = $("[type=submit]", form), metin = btn.textContent;
    const fd = new FormData(form);
    const aciklama = String(fd.get("aciklama") || "").trim();
    if (tur !== "onay" && !aciklama) { toast("Açıklama yazın.", "uyari"); return; }
    if (tur === "duzeltme" && !S.fotolar.length) { toast("Düzeltme için en az bir fotoğraf ekleyin.", "uyari"); return; }
    btn.disabled = true;
    btn.textContent = "Gönderiliyor…";
    try {
      let konum = null;
      if (S.fotolar.length) {
        konum = S.konum && Date.now() - S.konum.zaman < 10 * 60000 ? S.konum : await A.konumAl(7000);
        if (konum) { S.konum = konum; mesafeHesapla(); }
      }
      const etiket = A.tarihSaat(new Date().toISOString()) + "  |  " + (konum ? konum.lat.toFixed(5) + ", " + konum.lng.toFixed(5) : "konum yok") + "  |  " + p.ruhsatNo + "  |  " + S.user.ad;
      const fotolar = [];
      for (let i = 0; i < S.fotolar.length; i++) fotolar.push(await A.fotoIsle(S.fotolar[i].dosya, etiket));

      let yeni, olayTur;
      if (tur === "eksik") {
        yeni = await S.api.reportIssue(p.id, { kategori: String(fd.get("kategori")), aciklama: aciklama, sureGun: Number(fd.get("sure")) || 7, fotolar: fotolar, konum: konum });
        olayTur = "EKSIK_BILDIRILDI";
      } else if (tur === "duzeltme") {
        yeni = await S.api.submitFix(p.id, { aciklama: aciklama, fotolar: fotolar, konum: konum });
        olayTur = "DUZELTME_YAPILDI";
      } else {
        yeni = await S.api.approve(p.id, { aciklama: aciklama, fotolar: fotolar, konum: konum });
        olayTur = "ONAYLANDI";
      }
      const i = S.permits.findIndex(function (x) { return x.id === yeni.id; });
      if (i >= 0) S.permits[i] = yeni;
      S.byId.set(yeni.id, yeni);
      S.events.push({ ruhsatId: yeni.id, tur: olayTur, zaman: new Date().toISOString() });
      fotolariTemizle();
      S.islemElle = false;
      toast({ eksik: yeni.ruhsatNo + " için eksik kaydı " + yeni.kurum + " ekibine iletildi.", duzeltme: yeni.ruhsatNo + " düzeltmesi kontrol onayına gönderildi.", onay: yeni.ruhsatNo + " onaylandı ve kapatıldı." }[tur], tur === "eksik" ? "uyari" : "tamam");
      yenile({ detay: true });
    } catch (e) {
      toast("Gönderilemedi: " + e.message, "hata");
      btn.disabled = false;
      btn.textContent = metin;
    }
  }

  /* =========================================================
     Yakınımdakiler
     ========================================================= */
  async function yakinim() {
    toast("Konum alınıyor…");
    const k = await A.konumAl(10000);
    if (!k) { toast("Konum alınamadı. Tarayıcıda konum iznini kontrol edin.", "hata"); return; }
    S.konum = k;
    mesafeHesapla();
    konumIsaretle();
    S.sirala = "yakin";
    $("#ayk-sirala").value = "yakin";
    S.sayfa = 1;
    yenile({ harita: false });
    if (S.map) S.map.setView([k.lat, k.lng], 15);
    toast("Ruhsatlar size yakınlığa göre sıralandı.");
  }

  /* =========================================================
     Kurum performans raporu
     ========================================================= */
  function raporHesapla() {
    const gruplar = new Map();
    const al = function (k) {
      if (!gruplar.has(k)) gruplar.set(k, { kurum: k, ruhsat: 0, acik: 0, geciken: 0, bekleyen: 0, onayli: 0, eksikSay: 0, duzeltmeSay: 0, tekrar: 0, sureler: [] });
      return gruplar.get(k);
    };
    S.permits.forEach(function (p) {
      const g = al(p.kurum);
      g.ruhsat++;
      if (p.durum === "EKSIK_VAR") { g.acik++; const su = A.sureDurumu(p); if (su && su.tip === "gec") g.geciken++; }
      if (p.durum === "KONTROL_BEKLIYOR") g.bekleyen++;
      if (p.durum === "ONAYLANDI") g.onayli++;
    });
    const rutuk = new Map();
    S.events.forEach(function (e) {
      if (!rutuk.has(e.ruhsatId)) rutuk.set(e.ruhsatId, []);
      rutuk.get(e.ruhsatId).push(e);
    });
    rutuk.forEach(function (liste, id) {
      const p = S.byId.get(id);
      if (!p) return;
      const g = al(p.kurum);
      liste.sort(function (a, b) { return new Date(a.zaman) - new Date(b.zaman); });
      let acik = null, onceki = null;
      liste.forEach(function (e) {
        if (e.tur === "EKSIK_BILDIRILDI") { g.eksikSay++; if (onceki === "DUZELTME_YAPILDI") g.tekrar++; acik = e; }
        else if (e.tur === "DUZELTME_YAPILDI") { g.duzeltmeSay++; if (acik) { g.sureler.push((new Date(e.zaman) - new Date(acik.zaman)) / A.GUN); acik = null; } }
        onceki = e.tur;
      });
    });
    return Array.from(gruplar.values()).map(function (g) {
      g.ortGun = g.sureler.length ? g.sureler.reduce(function (a, b) { return a + b; }, 0) / g.sureler.length : null;
      g.tekrarOran = g.duzeltmeSay ? g.tekrar / g.duzeltmeSay : null;
      return g;
    }).sort(function (a, b) { return b.geciken - a.geciken || b.acik - a.acik || a.kurum.localeCompare(b.kurum, "tr"); });
  }

  const sayi1 = function (n) { return n == null ? "-" : n.toFixed(1).replace(".", ","); };
  const yuzde = function (n) { return n == null ? "-" : "%" + Math.round(n * 100); };

  function raporAc() {
    const satirlar = raporHesapla();
    const toplam = satirlar.reduce(function (t, g) {
      ["ruhsat", "acik", "geciken", "bekleyen", "onayli", "eksikSay", "duzeltmeSay", "tekrar"].forEach(function (k) { t[k] += g[k]; });
      t.sureler = t.sureler.concat(g.sureler);
      return t;
    }, { ruhsat: 0, acik: 0, geciken: 0, bekleyen: 0, onayli: 0, eksikSay: 0, duzeltmeSay: 0, tekrar: 0, sureler: [] });
    toplam.ortGun = toplam.sureler.length ? toplam.sureler.reduce(function (a, b) { return a + b; }, 0) / toplam.sureler.length : null;
    toplam.tekrarOran = toplam.duzeltmeSay ? toplam.tekrar / toplam.duzeltmeSay : null;
    const satir = function (g, ad, kalin) {
      return "<tr" + (kalin ? ' class="toplam"' : "") + "><th scope=\"row\">" + esc(ad) + "</th><td>" + g.ruhsat + "</td><td>" + g.acik + '</td><td class="' + (g.geciken ? "gec" : "") + '">' + g.geciken + "</td><td>" + g.bekleyen + "</td><td>" + g.onayli + "</td><td>" + g.eksikSay + "</td><td>" + sayi1(g.ortGun) + "</td><td>" + yuzde(g.tekrarOran) + "</td></tr>";
    };
    $("#ayk-rapor-govde").innerHTML =
      '<p class="ayk-ipucu">Yetki alanınızdaki ruhsatlara göre hesaplanır. <b>Ortalama düzeltme süresi</b>: eksik bildiriminden kurumun düzeltme göndermesine kadar geçen gün. <b>Tekrar eksik oranı</b>: kurumun gönderdiği düzeltmelerden kaçının kontrolde yeterli bulunmayıp yeniden eksik bildirildiği.</p>' +
      '<div class="ayk-tablo-kap"><table class="ayk-tablo"><thead><tr><th>Kurum</th><th>Ruhsat</th><th>Açık eksik</th><th>Süresi geçen</th><th>Onay bekleyen</th><th>Onaylı</th><th>Toplam eksik bildirimi</th><th>Ort. düzeltme (gün)</th><th>Tekrar eksik oranı</th></tr></thead><tbody>' +
      satirlar.map(function (g) { return satir(g, g.kurum); }).join("") + satir(toplam, "Toplam", true) +
      '</tbody></table></div><div class="ayk-form-alt"><button type="button" class="ayk-dugme" data-act="csv">CSV indir (Excel)</button></div>';
    S.sonRapor = satirlar.concat([Object.assign({}, toplam, { kurum: "Toplam" })]);
    $("#ayk-d-rapor").showModal();
  }

  function csvIndir() {
    const basliklar = ["Kurum", "Ruhsat", "Açık eksik", "Süresi geçen", "Onay bekleyen", "Onaylı", "Toplam eksik bildirimi", "Ort. düzeltme (gün)", "Tekrar eksik oranı"];
    const satirlar = (S.sonRapor || []).map(function (g) {
      return [g.kurum, g.ruhsat, g.acik, g.geciken, g.bekleyen, g.onayli, g.eksikSay, sayi1(g.ortGun), yuzde(g.tekrarOran)];
    });
    const metin = "﻿" + [basliklar].concat(satirlar).map(function (s) {
      return s.map(function (h) { return '"' + String(h).replace(/"/g, '""') + '"'; }).join(";");
    }).join("\r\n");
    const url = URL.createObjectURL(new Blob([metin], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "aykome-kurum-raporu-" + new Date().toISOString().slice(0, 10) + ".csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  /* =========================================================
     Yeni ruhsat
     ========================================================= */
  function yeniRuhsatAc() {
    S.haritaSec = null;
    const u = S.user;
    const kurumlar = u.rol === "YONETICI" || u.kurumlar.indexOf("ALL") >= 0 ? A.KURUM_ADLARI : u.kurumlar;
    const ilceler = u.rol === "YONETICI" || u.ilceler.indexOf("ALL") >= 0 ? A.ILCE_ADLARI : u.ilceler;
    $("#ayk-yr-kurum").innerHTML = kurumlar.map(function (k) { return '<option value="' + esc(k) + '">' + esc(k) + "</option>"; }).join("");
    $("#ayk-yr-ilce").innerHTML = ilceler.map(function (k) { return '<option value="' + esc(k) + '">' + esc(k) + "</option>"; }).join("");
    $("#ayk-yr-hata").hidden = true;
    const d = $("#ayk-d-ruhsat");
    if (!d.open) d.showModal();
  }

  async function yeniRuhsatKaydet(form) {
    const fd = new FormData(form), hata = $("#ayk-yr-hata");
    const lat = parseFloat(String(fd.get("lat")).replace(",", ".")), lng = parseFloat(String(fd.get("lng")).replace(",", "."));
    hata.hidden = true;
    if (!(lat >= 35 && lat <= 43 && lng >= 25 && lng <= 46)) { hata.textContent = "Enlem ve boylam Türkiye sınırları içinde olmalı (örnek: 37.87123 ve 32.49876)."; hata.hidden = false; return; }
    const btn = $("[type=submit]", form);
    btn.disabled = true;
    try {
      const yeni = await S.api.addPermit({
        ruhsatNo: String(fd.get("ruhsatNo")).trim(), kurum: String(fd.get("kurum")), ilce: String(fd.get("ilce")), adres: String(fd.get("adres")).trim(),
        isTanimi: String(fd.get("isTanimi")).trim(), metraj: String(fd.get("metraj")).trim(), bitis: String(fd.get("bitis")) || null, lat: lat, lng: lng
      });
      S.permits.unshift(yeni);
      S.byId.set(yeni.id, yeni);
      S.events.push({ ruhsatId: yeni.id, tur: "RUHSAT_OLUSTU", zaman: new Date().toISOString() });
      mesafeHesapla();
      filtreSecenekleri();
      $("#ayk-d-ruhsat").close();
      form.reset();
      S.durumF = "ALL"; S.sayfa = 1;
      $("#ayk-ara").value = "";
      yenile({});
      sec(yeni.id, { zoom: true, panel: "detay", listeyeGit: true });
      toast(yeni.ruhsatNo + " haritaya ve listeye eklendi.");
    } catch (e) {
      hata.textContent = e.message;
      hata.hidden = false;
    } finally { btn.disabled = false; }
  }

  /* =========================================================
     Kullanıcı ve yetki
     ========================================================= */
  function kutuHazirla(kutuId, liste, secili, sinif) {
    $(kutuId).innerHTML = liste.map(function (x) {
      return '<label class="ayk-sec"><input type="checkbox" class="' + sinif + '" value="' + esc(x) + '"' + (secili.indexOf(x) >= 0 || secili.indexOf("ALL") >= 0 ? " checked" : "") + "> " + esc(x) + "</label>";
    }).join("");
  }
  function hepsiDurumu(hepsiId, sinif) {
    const l = $$("." + sinif);
    $(hepsiId).checked = l.length > 0 && l.every(function (c) { return c.checked; });
  }

  function kullaniciFormu(p) {
    const f = $("#ayk-kullanici-form");
    f.elements.kullaniciId.value = p ? p.id : "";
    f.elements.ad.value = p ? p.ad : "";
    f.elements.rol.value = p ? p.rol : "KONTROL";
    const kurumlar = p ? p.kurumlar : [], ilceler = p ? p.ilceler : [];
    kutuHazirla("#ayk-kurum-kutu", A.KURUM_ADLARI, kurumlar, "kurum-cb");
    kutuHazirla("#ayk-ilce-kutu", A.ILCE_ADLARI, ilceler, "ilce-cb");
    hepsiDurumu("#ayk-kurum-hepsi", "kurum-cb");
    hepsiDurumu("#ayk-ilce-hepsi", "ilce-cb");
    $("#ayk-kul-baslik").textContent = p ? "Düzenle: " + p.ad : "Yeni kullanıcı";
    $("#ayk-kul-hata").hidden = true;
  }

  function kullaniciListesiCiz() {
    $("#ayk-kul-liste").innerHTML = S.profiller.map(function (p) {
      const k = p.kurumlar.indexOf("ALL") >= 0 ? "Tüm kurumlar" : (p.kurumlar.join(", ") || "Kurum yok");
      const i = p.ilceler.indexOf("ALL") >= 0 ? "Tüm ilçeler" : (p.ilceler.length > 3 ? p.ilceler.length + " ilçe" : (p.ilceler.join(", ") || "İlçe yok"));
      return '<button type="button" class="ayk-kul' + (p.id === S.user.id ? " aktif" : "") + '" data-act="kullanici-duzenle" data-id="' + esc(p.id) + '"><span><b>' + esc(p.ad) + '</b> <span class="ayk-rozet ayk-r-' + esc(p.rol) + '">' + esc(A.ROL[p.rol]) + "</span></span><span>" + esc(k) + " · " + esc(i) + "</span></button>";
    }).join("");
  }

  async function kullanicilariAc() {
    try { S.profiller = await S.api.listProfiles(); }
    catch (e) { toast("Kullanıcılar yüklenemedi: " + e.message, "hata"); return; }
    kullaniciListesiCiz();
    kullaniciFormu(null);
    const demo = S.api.mod === "demo";
    $("#ayk-kul-yeni").hidden = !demo;
    $("#ayk-kul-not").textContent = demo
      ? "Demo: yeni kullanıcı oluşturup ona geçebilirsiniz."
      : "Yeni kullanıcı için önce Supabase panelinde Authentication > Users bölümünden hesabı açın; hesap burada görünür ve rol ile yetkisini buradan verirsiniz. Yetkisi boş olan kullanıcı hiçbir ruhsat göremez.";
    if (!S.profiller.length) kullaniciFormu(null);
    $("#ayk-d-kullanici").showModal();
  }

  async function kullaniciKaydet(form) {
    const hata = $("#ayk-kul-hata");
    hata.hidden = true;
    const kAll = $("#ayk-kurum-hepsi").checked, iAll = $("#ayk-ilce-hepsi").checked;
    const kurumlar = kAll ? ["ALL"] : $$(".kurum-cb:checked").map(function (c) { return c.value; });
    const ilceler = iAll ? ["ALL"] : $$(".ilce-cb:checked").map(function (c) { return c.value; });
    const rol = form.elements.rol.value;
    if (rol !== "YONETICI" && (!kurumlar.length || !ilceler.length)) { hata.textContent = "En az bir kurum ve bir ilçe seçin (ya da Tümü)."; hata.hidden = false; return; }
    if (!form.elements.kullaniciId.value && S.api.mod !== "demo") { hata.textContent = "Listeden bir kullanıcı seçin."; hata.hidden = false; return; }
    try {
      const kaydedilen = await S.api.saveProfile({ id: form.elements.kullaniciId.value || null, ad: form.elements.ad.value.trim(), rol: rol, kurumlar: kurumlar, ilceler: ilceler });
      S.profiller = await S.api.listProfiles();
      kullaniciListesiCiz();
      toast("Kullanıcı kaydedildi.");
      if (S.api.mod === "demo" && !form.elements.kullaniciId.value) {
        $("#ayk-d-kullanici").close();
        await kullaniciGec(kaydedilen.id);
      } else if (kaydedilen.id === S.user.id) {
        $("#ayk-d-kullanici").close();
        if (S.api.mod === "demo") await kullaniciGec(kaydedilen.id); else location.reload();
      }
    } catch (e) { hata.textContent = e.message; hata.hidden = false; }
  }

  async function kullaniciGec(id) {
    S.user = await S.api.kullaniciGec(id);
    S.durumF = "ALL"; S.sayfa = 1;
    S.islemElle = false;
    fotolariTemizle();
    $("#ayk-ara").value = "";
    ustCiz();
    await verileriCek();
    S.secili = S.permits.length ? S.permits[0].id : null;
    filtreSecenekleri();
    yenile({ detay: true, sigdir: true });
    toast("Aktif kullanıcı: " + S.user.ad);
  }

  /* =========================================================
     Olaylar
     ========================================================= */
  function kurOlaylar() {
    const kok = $("#ayk");

    kok.addEventListener("click", function (e) {
      const el = e.target.closest("[data-act]");
      if (!el) return;
      const d = el.dataset;
      switch (d.act) {
        case "sec": sec(d.id, { zoom: true, panel: window.matchMedia("(max-width: 1000px)").matches ? "detay" : null }); break;
        case "durum-f": S.durumF = d.f; S.sayfa = 1; yenile({}); break;
        case "sayfa": S.sayfa += Number(d.d); listeCiz(); $("#ayk-liste").scrollTop = 0; break;
        case "tab": panelGec(d.p); break;
        case "islem": S.islem = d.v; S.islemElle = true; $$("[data-form]").forEach(function (f) { if (f.dataset.form === "eksik" || f.dataset.form === "onay") f.hidden = f.dataset.form !== S.islem; }); $$(".ayk-segment button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.v === S.islem)); }); break;
        case "foto-sec": el.closest(".ayk-foto-alan").querySelector("[data-foto-giris]").click(); break;
        case "foto-sil": { const f = S.fotolar.splice(Number(d.i), 1)[0]; if (f) URL.revokeObjectURL(f.url); onizlemeCiz(); break; }
        case "foto": fotoBuyut(d.yol); break;
        case "kapat": el.closest("dialog").close(); break;
        case "yakinim": yakinim(); break;
        case "sigdir": sigdir(); break;
        case "filtre-temizle": $("#ayk-ara").value = ""; $("#ayk-f-kurum").value = "ALL"; $("#ayk-f-ilce").value = "ALL"; S.durumF = "ALL"; S.sayfa = 1; yenile({}); break;
        case "yenile-veri": tazele(true); break;
        case "rapor": raporAc(); break;
        case "csv": csvIndir(); break;
        case "kullanici": kullanicilariAc(); break;
        case "kullanici-duzenle": kullaniciFormu(S.profiller.find(function (p) { return p.id === d.id; })); break;
        case "kullanici-yeni": kullaniciFormu(null); break;
        case "yeni-ruhsat": yeniRuhsatAc(); break;
        case "konum-ruhsat": A.konumAl(9000).then(function (k) { if (!k) return toast("Konum alınamadı.", "hata"); $("#ayk-yr-lat").value = k.lat.toFixed(5); $("#ayk-yr-lng").value = k.lng.toFixed(5); }); break;
        case "harita-sec":
          $("#ayk-d-ruhsat").close();
          panelGec("harita");
          toast("Haritada ruhsat noktasına dokunun.");
          S.haritaSec = function (ll) { S.haritaSec = null; $("#ayk-yr-lat").value = ll.lat.toFixed(5); $("#ayk-yr-lng").value = ll.lng.toFixed(5); $("#ayk-d-ruhsat").showModal(); };
          break;
        case "demo-sifirla":
          if (confirm("Demo veri ilk haline döner; bu tarayıcıda yaptığınız tüm değişiklikler silinir. Devam edilsin mi?")) {
            S.api.demoSifirla().then(function (u) { S.user = u; return kullaniciGec(u.id); });
          }
          break;
        case "cikis": S.api.cikisYap().then(function () { location.reload(); }); break;
      }
    });

    kok.addEventListener("change", function (e) {
      const t = e.target;
      if (t.id === "ayk-sirala") {
        if (t.value === "yakin" && !S.konum) { t.value = S.sirala; yakinim(); return; }
        S.sirala = t.value; S.sayfa = 1; yenile({ harita: false });
      } else if (t.id === "ayk-f-kurum" || t.id === "ayk-f-ilce") { S.sayfa = 1; yenile({}); }
      else if (t.id === "ayk-kullanici-sec") { kullaniciGec(t.value); }
      else if (t.matches("[data-foto-giris]")) { fotoEklendi(t); }
      else if (t.id === "ayk-kurum-hepsi") { $$(".kurum-cb").forEach(function (c) { c.checked = t.checked; }); }
      else if (t.id === "ayk-ilce-hepsi") { $$(".ilce-cb").forEach(function (c) { c.checked = t.checked; }); }
      else if (t.classList.contains("kurum-cb")) hepsiDurumu("#ayk-kurum-hepsi", "kurum-cb");
      else if (t.classList.contains("ilce-cb")) hepsiDurumu("#ayk-ilce-hepsi", "ilce-cb");
    });

    let araZaman = null;
    kok.addEventListener("input", function (e) {
      if (e.target.id !== "ayk-ara") return;
      clearTimeout(araZaman);
      araZaman = setTimeout(function () { S.sayfa = 1; yenile({}); }, 180);
    });

    kok.addEventListener("submit", function (e) {
      const f = e.target, fid = f.getAttribute("id");
      if (fid === "ayk-giris-form") { e.preventDefault(); girisYap(f); }
      else if (f.dataset && f.dataset.form) { e.preventDefault(); formGonder(f); }
      else if (fid === "ayk-ruhsat-form") { e.preventDefault(); yeniRuhsatKaydet(f); }
      else if (fid === "ayk-kullanici-form") { e.preventDefault(); kullaniciKaydet(f); }
    });

    $$("dialog", kok).forEach(function (d) {
      d.addEventListener("click", function (e) { if (e.target === d) d.close(); });
    });

    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible" && S.user && S.api.mod === "supabase" && Date.now() - S.sonYukleme > 120000) tazele(false);
    });
  }

  async function girisYap(form) {
    const hata = $("#ayk-giris-hata"), btn = $("[type=submit]", form);
    hata.hidden = true;
    btn.disabled = true;
    try {
      S.user = await S.api.girisYap(form.elements.eposta.value.trim(), form.elements.sifre.value);
      if (!S.user) throw new Error("Hesabınız için profil bulunamadı. Yöneticiye başvurun.");
      form.reset();
      await uygulamayiAc();
    } catch (e) {
      hata.textContent = e.message;
      hata.hidden = false;
    } finally { btn.disabled = false; }
  }

  async function tazele(elle) {
    try {
      const secili = S.secili;
      await verileriCek();
      S.secili = S.byId.has(secili) ? secili : (S.permits[0] && S.permits[0].id) || null;
      filtreSecenekleri();
      const formAcik = $$("[data-form]").some(function (f) { return f.querySelector("textarea") && f.querySelector("textarea").value; }) || S.fotolar.length;
      yenile({ detay: !formAcik });
      if (elle) toast("Veriler yenilendi.");
    } catch (e) { if (elle) toast("Yenilenemedi: " + e.message, "hata"); }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
