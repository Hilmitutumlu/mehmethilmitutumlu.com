/* AYKOME Takip: veri katmanı.
   İki uygulama aynı arayüzü sunar:
     DemoApi      : örnek veri, tarayıcıda saklanır (ayar boşsa)
     SupabaseApi  : gerçek veritabanı, giriş ve fotoğraf deposu
   Yetki kuralları Supabase'de sunucuda (supabase/schema.sql) uygulanır;
   DemoApi aynı kuralları taklit eder. */
(function () {
  "use strict";
  const A = window.AYK;
  const AYAR = window.AYKOME_AYAR || {};
  const GUN = A.GUN;

  /* ---------- Fotoğraf: sıkıştırma, damga, küçük resim ---------- */

  function blobAl(canvas, kalite) {
    return new Promise(function (res, rej) {
      canvas.toBlob(function (b) { b ? res(b) : rej(new Error("Görüntü işlenemedi")); }, "image/jpeg", kalite);
    });
  }

  /* Telefon fotoğrafı (4-8 MB) -> uzun kenarı en çok 1600 px, JPEG %75 (yaklaşık 200-400 KB).
     etiket verilirse alt banda tarih, konum ve ruhsat no basılır. */
  A.fotoIsle = async function (dosya, etiket) {
    let kaynak;
    try { kaynak = await createImageBitmap(dosya); }
    catch (e) {
      kaynak = await new Promise(function (res, rej) {
        const im = new Image(), u = URL.createObjectURL(dosya);
        im.onload = function () { URL.revokeObjectURL(u); res(im); };
        im.onerror = function () { rej(new Error("Fotoğraf okunamadı")); };
        im.src = u;
      });
    }
    const olcek = Math.min(1, 1600 / Math.max(kaynak.width, kaynak.height));
    const w = Math.max(1, Math.round(kaynak.width * olcek)), h = Math.max(1, Math.round(kaynak.height * olcek));
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d");
    g.drawImage(kaynak, 0, 0, w, h);
    if (kaynak.close) kaynak.close();
    if (etiket) {
      const fs = Math.max(13, Math.round(w / 62)), bant = Math.round(fs * 1.9);
      g.fillStyle = "rgba(0,0,0,.62)";
      g.fillRect(0, h - bant, w, bant);
      g.fillStyle = "#fff";
      g.font = "600 " + fs + "px sans-serif";
      g.textBaseline = "middle";
      g.fillText(etiket, Math.round(fs * 0.6), h - bant / 2, w - fs * 1.2);
    }
    const full = await blobAl(c, 0.75);
    const ts = Math.min(1, 320 / Math.max(w, h));
    const t = document.createElement("canvas");
    t.width = Math.max(1, Math.round(w * ts)); t.height = Math.max(1, Math.round(h * ts));
    t.getContext("2d").drawImage(c, 0, 0, t.width, t.height);
    return { full: full, thumb: await blobAl(t, 0.7) };
  };

  A.konumAl = function (zamanAsimi) {
    return new Promise(function (res) {
      if (!navigator.geolocation) return res(null);
      navigator.geolocation.getCurrentPosition(
        function (p) { res({ lat: p.coords.latitude, lng: p.coords.longitude, dogruluk: p.coords.accuracy, zaman: Date.now() }); },
        function () { res(null); },
        { enableHighAccuracy: true, timeout: zamanAsimi || 8000, maximumAge: 30000 }
      );
    });
  };

  const rastgele = function () { return Math.random().toString(36).slice(2, 8); };
  const kucukYol = function (y) { return y.replace(/\.jpg$/, "_t.jpg"); };
  const sinirla = function (n, a, b) { return Math.max(a, Math.min(b, Number(n) || a)); };
  const kopya = function (o) { return o ? JSON.parse(JSON.stringify(o)) : o; };

  /* =========================================================
     DEMO
     ========================================================= */
  const IDB = (function () {
    let dbp = null;
    const bellek = new Map();
    function ac() {
      if (!dbp) {
        dbp = new Promise(function (res, rej) {
          if (!window.indexedDB) return rej(new Error("indexedDB yok"));
          const r = indexedDB.open("aykome-demo", 1);
          r.onupgradeneeded = function () { r.result.createObjectStore("foto"); };
          r.onsuccess = function () { res(r.result); };
          r.onerror = function () { rej(r.error); };
        });
      }
      return dbp;
    }
    return {
      put: async function (k, v) {
        bellek.set(k, v);
        try { const d = await ac(); await new Promise(function (res, rej) { const t = d.transaction("foto", "readwrite"); t.objectStore("foto").put(v, k); t.oncomplete = res; t.onerror = function () { rej(t.error); }; }); } catch (e) { /* yalnızca bellekte */ }
      },
      get: async function (k) {
        if (bellek.has(k)) return bellek.get(k);
        try { const d = await ac(); return await new Promise(function (res, rej) { const r = d.transaction("foto").objectStore("foto").get(k); r.onsuccess = function () { res(r.result || null); }; r.onerror = function () { rej(r.error); }; }); } catch (e) { return null; }
      },
      temizle: async function () {
        bellek.clear();
        try { const d = await ac(); await new Promise(function (res) { const t = d.transaction("foto", "readwrite"); t.objectStore("foto").clear(); t.oncomplete = res; t.onerror = res; }); } catch (e) { /* yok say */ }
      }
    };
  })();

  A.DemoApi = function () {
    const ANAHTAR = "aykome.demo.v1";
    let db = null, kalici = true;
    const urlOnbellek = new Map();

    function yukle() {
      try { const s = localStorage.getItem(ANAHTAR); if (s) { const d = JSON.parse(s); if (d && d.surum === 1) { db = d; return; } } } catch (e) { kalici = false; }
      db = A.uretDemo();
      kaydet();
    }
    function kaydet() { try { localStorage.setItem(ANAHTAR, JSON.stringify(db)); } catch (e) { kalici = false; } }
    function kullanici() { return db.profiller.find(function (u) { return u.id === db.aktifKullanici; }) || db.profiller[0]; }
    function gerek(roller) {
      const u = kullanici();
      if (roller.indexOf(u.rol) < 0) {
        throw new Error(roller.indexOf("KONTROL") >= 0 ? (roller.indexOf("KURUM") >= 0 ? "Yetkiniz yok" : "Bu işlem için kontrol mühendisi yetkisi gerekir") : "Düzeltme göndermek için kurum yetkisi gerekir");
      }
      return u;
    }
    function izinli(id) {
      const p = db.permits.find(function (x) { return x.id === id; });
      if (!p || !A.yetkiliMi(kullanici(), p.kurum, p.ilce)) throw new Error("Bu ruhsat yetki alanınızda değil");
      return p;
    }
    async function fotoKaydet(ruhsatId, fotolar) {
      const yollar = [];
      for (let i = 0; i < (fotolar || []).length; i++) {
        const taban = ruhsatId + "/" + Date.now() + "-" + rastgele();
        await IDB.put(taban + ".jpg", fotolar[i].full);
        await IDB.put(taban + "_t.jpg", fotolar[i].thumb);
        yollar.push(taban + ".jpg");
      }
      return yollar;
    }
    function olayYaz(p, tur, u, rolEtiketi, ekstra) {
      const o = Object.assign({
        id: "E-" + Date.now() + "-" + rastgele(), ruhsatId: p.id, tur: tur, kategori: null, aciklama: "",
        kullaniciAd: u.ad, rol: rolEtiketi, fotolar: [], enlem: null, boylam: null, uzaklikM: null, sonTarih: null,
        zaman: new Date().toISOString()
      }, ekstra);
      db.events.push(o);
      return o;
    }
    const mesafe = function (p, k) { return k ? A.haversineM(p.lat, p.lng, k.lat, k.lng) : null; };

    return {
      mod: "demo",
      demoKullaniciGecisi: true,
      profilOlusturabilir: true,
      init: async function () { yukle(); return kopya(kullanici()); },
      kullanici: function () { return kopya(kullanici()); },
      girisYap: async function () { throw new Error("Demo modunda giriş yoktur"); },
      cikisYap: async function () {},
      kullaniciGec: async function (id) { if (db.profiller.some(function (u) { return u.id === id; })) { db.aktifKullanici = id; kaydet(); } return kopya(kullanici()); },
      demoSifirla: async function () { await IDB.temizle(); urlOnbellek.clear(); db = A.uretDemo(); kaydet(); return kopya(kullanici()); },
      kalici: function () { return kalici; },

      listPermits: async function () {
        const u = kullanici();
        return db.permits.filter(function (p) { return A.yetkiliMi(u, p.kurum, p.ilce); }).map(function (p) { return Object.assign({}, p); });
      },
      listEvents: async function () {
        const u = kullanici(), ok = new Set();
        db.permits.forEach(function (p) { if (A.yetkiliMi(u, p.kurum, p.ilce)) ok.add(p.id); });
        return db.events.filter(function (e) { return ok.has(e.ruhsatId); }).map(function (e) { return { ruhsatId: e.ruhsatId, tur: e.tur, zaman: e.zaman }; });
      },
      getEvents: async function (id) {
        izinli(id);
        return db.events.filter(function (e) { return e.ruhsatId === id; }).sort(function (a, b) { return new Date(b.zaman) - new Date(a.zaman); }).map(kopya);
      },

      reportIssue: async function (id, o) {
        const u = gerek(["YONETICI", "KONTROL"]), p = izinli(id);
        if (!String(o.aciklama || "").trim()) throw new Error("Eksik açıklaması boş olamaz");
        const yollar = await fotoKaydet(id, o.fotolar);
        const son = new Date(Date.now() + sinirla(o.sureGun || 7, 1, 90) * GUN).toISOString();
        if (p.durum === "KONTROL_BEKLIYOR") p.tekrar += 1;
        p.durum = "EKSIK_VAR";
        p.aktifEksik = { kategori: o.kategori, aciklama: o.aciklama.trim(), tarih: new Date().toISOString() };
        p.sonTarih = son;
        olayYaz(p, "EKSIK_BILDIRILDI", u, "KONTROL", { kategori: o.kategori, aciklama: o.aciklama.trim(), fotolar: yollar, enlem: o.konum ? o.konum.lat : null, boylam: o.konum ? o.konum.lng : null, uzaklikM: mesafe(p, o.konum), sonTarih: son });
        kaydet();
        return Object.assign({}, p);
      },
      submitFix: async function (id, o) {
        const u = gerek(["YONETICI", "KURUM"]), p = izinli(id);
        if (p.durum !== "EKSIK_VAR") throw new Error("Bu ruhsatta düzeltilecek açık bir eksik yok");
        if (!String(o.aciklama || "").trim()) throw new Error("Açıklama boş olamaz");
        const yollar = await fotoKaydet(id, o.fotolar);
        p.durum = "KONTROL_BEKLIYOR";
        olayYaz(p, "DUZELTME_YAPILDI", u, "KURUM", { aciklama: o.aciklama.trim(), fotolar: yollar, enlem: o.konum ? o.konum.lat : null, boylam: o.konum ? o.konum.lng : null, uzaklikM: mesafe(p, o.konum) });
        kaydet();
        return Object.assign({}, p);
      },
      approve: async function (id, o) {
        const u = gerek(["YONETICI", "KONTROL"]), p = izinli(id);
        const yollar = await fotoKaydet(id, o.fotolar);
        p.durum = "ONAYLANDI"; p.aktifEksik = null; p.sonTarih = null;
        olayYaz(p, "ONAYLANDI", u, "KONTROL", { aciklama: String(o.aciklama || "").trim() || "Saha kontrolü tamamlandı, imalat ve üstyapı uygun bulundu.", fotolar: yollar, enlem: o.konum ? o.konum.lat : null, boylam: o.konum ? o.konum.lng : null, uzaklikM: mesafe(p, o.konum) });
        kaydet();
        return Object.assign({}, p);
      },
      addPermit: async function (r) {
        const u = gerek(["YONETICI", "KONTROL"]);
        if (!A.yetkiliMi(u, r.kurum, r.ilce)) throw new Error("Bu kurum ve ilçe için ruhsat ekleme yetkiniz yok");
        if (db.permits.some(function (x) { return x.ruhsatNo === r.ruhsatNo; })) throw new Error("Bu ruhsat numarası zaten kayıtlı");
        const p = { id: "PRM-" + Date.now(), ruhsatNo: r.ruhsatNo, kurum: r.kurum, ilce: r.ilce, adres: r.adres, isTanimi: r.isTanimi || "", metraj: r.metraj || "", bitis: r.bitis || null, lat: r.lat, lng: r.lng, durum: "KONTROL_EDILMEDI", aktifEksik: null, sonTarih: null, tekrar: 0 };
        db.permits.push(p);
        olayYaz(p, "RUHSAT_OLUSTU", u, "SYSTEM", { aciklama: p.ilce + " ilçesi " + p.adres + " için " + p.kurum + " kazı ruhsatı kaydedildi." });
        kaydet();
        return Object.assign({}, p);
      },

      fotoUrl: async function (yollar, kucuk) {
        const cikti = {};
        for (let i = 0; i < yollar.length; i++) {
          const k = kucuk ? kucukYol(yollar[i]) : yollar[i];
          if (!urlOnbellek.has(k)) { const b = await IDB.get(k); urlOnbellek.set(k, b ? URL.createObjectURL(b) : null); }
          cikti[yollar[i]] = urlOnbellek.get(k);
        }
        return cikti;
      },

      listProfiles: async function () { return kopya(db.profiller); },
      saveProfile: async function (p) {
        const v = { id: p.id || "USR-" + Date.now(), ad: p.ad, rol: p.rol, kurumlar: p.kurumlar, ilceler: p.ilceler };
        const i = db.profiller.findIndex(function (u) { return u.id === v.id; });
        if (i >= 0) db.profiller[i] = v; else db.profiller.unshift(v);
        kaydet();
        return kopya(v);
      }
    };
  };

  /* =========================================================
     SUPABASE
     ========================================================= */
  A.SupabaseApi = function () {
    const KOVA = "saha-foto";
    let sb = null, profil = null;
    const urlOnbellek = new Map();

    const ruhsatDb = function (r) {
      return { id: r.id, ruhsatNo: r.ruhsat_no, kurum: r.kurum, ilce: r.ilce, adres: r.adres, isTanimi: r.is_tanimi, metraj: r.metraj, bitis: r.bitis_tarihi, lat: r.lat, lng: r.lng, durum: r.durum, aktifEksik: r.aktif_eksik, sonTarih: r.son_tarih, tekrar: r.tekrar };
    };
    const olayDb = function (r) {
      return { id: r.id, ruhsatId: r.ruhsat_id, tur: r.tur, kategori: r.kategori, aciklama: r.aciklama, kullaniciAd: r.kullanici_ad, rol: r.rol, fotolar: r.fotolar || [], enlem: r.enlem, boylam: r.boylam, uzaklikM: r.uzaklik_m, sonTarih: r.son_tarih, zaman: r.zaman };
    };
    const hata = function (e) {
      const m = (e && e.message) || String(e);
      if (/Invalid login credentials/i.test(m)) return new Error("E-posta veya şifre hatalı");
      if (/Email not confirmed/i.test(m)) return new Error("E-posta adresi henüz doğrulanmamış");
      if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return new Error("Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin");
      return new Error(m);
    };
    function kutuphane() {
      return new Promise(function (res, rej) {
        if (window.supabase && window.supabase.createClient) return res();
        const s = document.createElement("script");
        s.src = "/assets/vendor/supabase/supabase.js";
        s.onload = res;
        s.onerror = function () { rej(new Error("Supabase kütüphanesi yüklenemedi")); };
        document.head.appendChild(s);
      });
    }
    async function profilYukle(user) {
      const r = await sb.from("profiller").select("*").eq("id", user.id).maybeSingle();
      if (r.error) throw hata(r.error);
      profil = r.data ? { id: r.data.id, ad: r.data.ad || user.email, rol: r.data.rol, kurumlar: r.data.kurumlar || [], ilceler: r.data.ilceler || [], eposta: user.email } : null;
      return profil;
    }
    async function tumSatirlar(tablo, secim, sirala) {
      const cikti = [], adim = 1000;
      for (let a = 0; ; a += adim) {
        const r = await sirala(sb.from(tablo).select(secim)).range(a, a + adim - 1);
        if (r.error) throw hata(r.error);
        for (let i = 0; i < r.data.length; i++) cikti.push(r.data[i]);
        if (r.data.length < adim) break;
      }
      return cikti;
    }
    async function fotoYukle(ruhsatId, fotolar) {
      const yollar = [];
      for (let i = 0; i < (fotolar || []).length; i++) {
        const taban = ruhsatId + "/" + Date.now() + "-" + rastgele();
        let r = await sb.storage.from(KOVA).upload(taban + ".jpg", fotolar[i].full, { contentType: "image/jpeg" });
        if (r.error) throw hata(r.error);
        r = await sb.storage.from(KOVA).upload(taban + "_t.jpg", fotolar[i].thumb, { contentType: "image/jpeg" });
        if (r.error) throw hata(r.error);
        yollar.push(taban + ".jpg");
      }
      return yollar;
    }
    const konumParam = function (k) { return { p_enlem: k ? k.lat : null, p_boylam: k ? k.lng : null }; };

    return {
      mod: "supabase",
      demoKullaniciGecisi: false,
      profilOlusturabilir: false,
      init: async function () {
        await kutuphane();
        sb = window.supabase.createClient(AYAR.supabaseUrl, AYAR.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
        const s = await sb.auth.getSession();
        if (s.data && s.data.session) await profilYukle(s.data.session.user);
        return profil;
      },
      kullanici: function () { return profil; },
      girisYap: async function (eposta, sifre) {
        const r = await sb.auth.signInWithPassword({ email: eposta, password: sifre });
        if (r.error) throw hata(r.error);
        await profilYukle(r.data.user);
        return profil;
      },
      cikisYap: async function () { await sb.auth.signOut(); profil = null; urlOnbellek.clear(); },
      kalici: function () { return true; },

      listPermits: async function () {
        const satirlar = await tumSatirlar("ruhsatlar", "*", function (q) { return q.order("ruhsat_no"); });
        return satirlar.map(ruhsatDb);
      },
      listEvents: async function () {
        const satirlar = await tumSatirlar("olaylar", "ruhsat_id,tur,zaman", function (q) { return q.order("zaman").order("id"); });
        return satirlar.map(function (r) { return { ruhsatId: r.ruhsat_id, tur: r.tur, zaman: r.zaman }; });
      },
      getEvents: async function (id) {
        const r = await sb.from("olaylar").select("*").eq("ruhsat_id", id).order("zaman", { ascending: false });
        if (r.error) throw hata(r.error);
        return r.data.map(olayDb);
      },

      reportIssue: async function (id, o) {
        const yollar = await fotoYukle(id, o.fotolar);
        const r = await sb.rpc("eksik_bildir", Object.assign({ p_ruhsat: id, p_kategori: o.kategori, p_aciklama: o.aciklama, p_sure_gun: o.sureGun || 7, p_fotolar: yollar }, konumParam(o.konum)));
        if (r.error) throw hata(r.error);
        return ruhsatDb(r.data);
      },
      submitFix: async function (id, o) {
        const yollar = await fotoYukle(id, o.fotolar);
        const r = await sb.rpc("duzeltme_gonder", Object.assign({ p_ruhsat: id, p_aciklama: o.aciklama, p_fotolar: yollar }, konumParam(o.konum)));
        if (r.error) throw hata(r.error);
        return ruhsatDb(r.data);
      },
      approve: async function (id, o) {
        const yollar = await fotoYukle(id, o.fotolar);
        const r = await sb.rpc("onayla", Object.assign({ p_ruhsat: id, p_aciklama: o.aciklama || "", p_fotolar: yollar }, konumParam(o.konum)));
        if (r.error) throw hata(r.error);
        return ruhsatDb(r.data);
      },
      addPermit: async function (p) {
        const r = await sb.from("ruhsatlar").insert({ ruhsat_no: p.ruhsatNo, kurum: p.kurum, ilce: p.ilce, adres: p.adres, is_tanimi: p.isTanimi || "", metraj: p.metraj || "", bitis_tarihi: p.bitis || null, lat: p.lat, lng: p.lng, olusturan: profil ? profil.id : null }).select().single();
        if (r.error) throw hata(/duplicate key/i.test(r.error.message) ? { message: "Bu ruhsat numarası zaten kayıtlı" } : r.error);
        return ruhsatDb(r.data);
      },

      fotoUrl: async function (yollar, kucuk) {
        const istek = yollar.map(function (y) { return kucuk ? kucukYol(y) : y; });
        const eksik = istek.filter(function (y) { const c = urlOnbellek.get(y); return !(c && c.son > Date.now()); });
        if (eksik.length) {
          const r = await sb.storage.from(KOVA).createSignedUrls(eksik, 3600);
          if (r.error) throw hata(r.error);
          r.data.forEach(function (d) { if (d.signedUrl) urlOnbellek.set(d.path, { url: d.signedUrl, son: Date.now() + 3300000 }); });
        }
        const cikti = {};
        yollar.forEach(function (y, i) { const c = urlOnbellek.get(istek[i]); cikti[y] = c ? c.url : null; });
        return cikti;
      },

      listProfiles: async function () {
        const r = await sb.from("profiller").select("*").order("ad");
        if (r.error) throw hata(r.error);
        return r.data.map(function (x) { return { id: x.id, ad: x.ad, rol: x.rol, kurumlar: x.kurumlar || [], ilceler: x.ilceler || [] }; });
      },
      saveProfile: async function (p) {
        const r = await sb.from("profiller").update({ ad: p.ad, rol: p.rol, kurumlar: p.kurumlar, ilceler: p.ilceler }).eq("id", p.id).select();
        if (r.error) throw hata(r.error);
        if (!r.data || !r.data.length) throw new Error("Kayıt güncellenemedi (yönetici yetkisi gerekir)");
        return p;
      }
    };
  };
})();
