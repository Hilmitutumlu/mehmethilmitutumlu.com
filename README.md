# mehmethilmitutumlu.com

Kişisel site: hesap araçları (jeodezik kubbe, ferrocement), hakkımda ve yazılar.
Site [Eleventy](https://www.11ty.dev/) ile derlenir; `main` dalına yapılan her değişiklikten sonra GitHub Actions siteyi otomatik olarak yayınlar (1–2 dakika).

## Yeni yazı eklemek (GitHub üzerinden)

1. Depoda `src/yazilar/` klasörünü açın.
2. **Add file → Create new file** seçin.
3. Dosya adını tarih ve kısa başlıkla verin: `2026-12-05-zaman-uzerine.md`
   (Tarih yazının tarihi olur; adres `/yazilar/zaman-uzerine/` olur.)
4. İçeriği şu şekilde yazın:

   ```markdown
   ---
   title: Zaman üzerine
   kategori: Felsefe
   ---

   Yazının ilk paragrafı.

   İkinci paragraf. Paragraflar arasında bir boş satır bırakın.

   > Alıntılar için satırın başına > koyun.

   ## Ara başlık
   ```

5. **Commit changes** ile kaydedin. Birkaç dakika içinde sitede görünür.

Kategori örnekleri: `Felsefe`, `Din`, `Mühendislik`, `Genel`.
Bir yazıyı yayımlamadan saklamak için başlığın altına `taslak: true` satırını ekleyin.

## Yazıyı düzeltmek ya da silmek

`src/yazilar/` içindeki dosyayı açıp kalem simgesiyle düzenleyin ya da çöp kutusu simgesiyle silin.

## Haftalık teknik yazılar

Altyapı, zemin stabilizasyonu ve AYKOME üzerine haftalık yazıların kuralları ve konu havuzu `YAZI-PLANI.md` dosyasındadır (sitede yayımlanmaz). Yazıların çizimleri `src/assets/img/yazilar/` altında durur.

## Klasörler

- `src/index.njk`: ana sayfa
- `src/hakkimda.md`: hakkımda sayfası
- `src/yazilar/`: yazılar
- `src/hesaplamalar/`: hesap sayfaları
- `src/ihale-takip.njk`: İhale Takip aracı (`src/assets/js/ihale-veri.js`: kaynaklar, tatiller, yıllık parasal limitler; `src/assets/js/ihale-takip.js`: kurallar ve arayüz). Her yıl 1 Şubat'ta `ihale-veri.js` içindeki `LIMIT` değerleri yeni Kamu İhale Tebliğine göre, yeni yılın dini bayramları da `DINI` listesine eklenmelidir.
- `src/aykome-takip.njk`: AYKOME Saha Kontrol ve Ruhsat Takip uygulaması (`src/assets/js/aykome-ayar.js`: Supabase bağlantısı, boşsa demo modu; `aykome-veri.js`: sabitler ve demo veri; `aykome-api.js`: demo ve Supabase katmanı, fotoğraf işleme; `aykome-takip.js`: arayüz; Leaflet `src/assets/vendor/leaflet/`, `markercluster/`, `supabase/`). Veritabanı kurulumu `supabase/schema.sql` ve `AYKOME-KURULUM.md` içindedir (sitede yayımlanmaz).
- `src/yapi-maliyet/index.html`: Yapı Maliyet Rehberi (tek dosya; oda/kat çizimi, metrajdan maliyet, ruhsat süreci, belge örnekleri, PDF rapor). PDF kütüphaneleri `src/assets/vendor/pdf/`. Birim fiyatlar dosyadaki `FIYAT` nesnesindedir (Ekim 2026).
- `src/3b-tasarim.njk`: Ölçüyle 3B aracı ve kullanım kılavuzu (`src/assets/js/olcuyle3b.js`, three.js `src/assets/vendor/three/`)
- `src/assets/js/`: hesap kodları (`kubbe-geo.js`, `kubbe.js`, `ferrocement.js`)
- `src/assets/css/site.css`: görünüm. Pafta ızgarası yalnız ana sayfada (`body.ana`); adımı `--s` (gövde yazısının satır aralığı), ana sayfadaki satır yükseklikleri ve boşluklar bunun katıdır.
- `src/assets/js/izgara.js`: ana sayfada ızgara çizgilerini satır tabanlarına oturtur; `kil.js`: ızgaraya oturan ince çizgi imleç (yalnız ana sayfa)
- `src/_includes/sahne.svg`: ana sayfadaki hareketli şantiye sahnesi (isim harfleri, kepçe, kamyon, bariyer, yer altı hatları). Elle düzenlemeyin; `cizim/sahne.py` ile üretilir: `python3 cizim/sahne.py <Newsreader değişken TTF> src/_includes/sahne.svg` (yazı tipi: `@fontsource-variable/newsreader`, woff2'den TTF'ye çevrilmiş)

## Bilgisayarda çalıştırmak

```bash
npm install
npm run serve   # http://localhost:8080
```

## Yardımcı Programlar menüsü

Mühendislikle ilgili tüm araçlar `src/_data/araclar.json` dosyasına eklenir (`url`, `ad`, `tanim`). Üst menüdeki açılır liste, `/yardimci-programlar/` sayfası ve ana sayfadaki bölüm bu dosyadan otomatik oluşur.
