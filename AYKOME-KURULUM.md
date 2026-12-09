# AYKOME Takip: Kurulum Kılavuzu

Bu dosya sitede yayımlanmaz. Sayfa: `https://mehmethilmitutumlu.com/aykome-takip/`

## Şu anki durum: demo modu

`src/assets/js/aykome-ayar.js` içindeki `supabaseUrl` ve `supabaseAnonKey` boş olduğu sürece sayfa **demo modunda** çalışır:

- 1000 adet **kurgusal** ruhsat, 8 kurgusal kullanıcı (yönetici, kontrol, kurum hesapları).
- Veriler yalnızca o kişinin tarayıcısında (localStorage + IndexedDB) durur; başka kimseyle paylaşılmaz.
- Sağ üstten kullanıcı değiştirerek yetki kurallarını deneyebilirsiniz. "Demo veriyi sıfırla" ile başa dönülür.
- Sunumda göstermek, ekip arkadaşlarına denetmek için yeterlidir. **Gerçek ruhsat verisi bu modda girilmemelidir**; sayfa herkese açık olduğu için gerçek veri yalnızca Supabase + giriş ile kullanılmalıdır.

Supabase bağlanmadan bile `?demo` ekleyerek (`/aykome-takip/?demo`) demo moduna zorlanabilir.

## Gerçek kullanım için Supabase kurulumu (yaklaşık 20 dakika)

### 1. Proje aç

1. <https://supabase.com> adresinde hesap açın, **New project** deyin.
2. Bölge olarak Avrupa'dan birini (ör. Frankfurt) seçin; veritabanı parolasını bir yere not edin.

### 2. Veritabanını kur

1. Sol menüde **SQL Editor** > **New query**.
2. Depodaki `supabase/schema.sql` dosyasının **tamamını** yapıştırıp **Run** deyin.
3. Bu işlem tabloları, yetki kurallarını (RLS), `eksik_bildir`, `duzeltme_gonder`, `onayla` fonksiyonlarını ve **özel** `saha-foto` fotoğraf kovasını oluşturur. Hata vermeden bitmelidir; tekrar çalıştırmak zararsızdır.

### 3. İlk yöneticiyi oluştur

1. **Authentication** > **Users** > **Add user** > e-posta ve parola girin ("Auto confirm user" açık olsun).
2. **SQL Editor**'de şunu çalıştırın (e-postayı kendinizinkiyle değiştirin):

```sql
update public.profiller
   set rol = 'YONETICI', ad = 'Mehmet Hilmi Tutumlu'
 where id = (select id from auth.users where email = 'EPOSTA@ORNEK.COM');
```

### 4. Siteyi Supabase'e bağla

**Project Settings** > **API** sayfasından iki değeri alın ve `src/assets/js/aykome-ayar.js` içine yazın:

```js
window.AYKOME_AYAR = {
  supabaseUrl: "https://XXXX.supabase.co",
  supabaseAnonKey: "eyJ...",      // "anon" / "publishable" anahtar
  varsayilanSureGun: 7,
  yakinlikUyariM: 300
};
```

> **Önemli:** Yalnızca `anon` (publishable) anahtarı yazın. **`service_role` / secret anahtarını asla depoya koymayın.** `anon` anahtarı herkese açık olacak şekilde tasarlanmıştır; veriyi koruyan şey giriş ve veritabanındaki yetki kurallarıdır.

Dosyayı kaydedip `main`'e gönderin; GitHub Actions 1–2 dakikada yayına alır.

### 5. Kullanıcıları ekle ve yetkilendir

1. Her kullanıcı için **Authentication** > **Users** > **Add user** ile hesap açın (kurum personeli, kontrol ekibi).
2. Sayfaya yönetici olarak girin, **Kullanıcılar ve yetki** penceresinden kişiye rol ve kapsam verin:
   - **YONETICI** (Yönetici): her şeyi görür, yetki verir.
   - **KONTROL** (Kontrol mühendisi): eksik bildirir, düzeltmeyi onaylar, ruhsat ekler. Kapsamı kurum ve ilçe listesiyle sınırlanabilir.
   - **KURUM** (Kurum saha elemanı): yalnızca kendi kurumunun (ve verilen ilçelerin) ruhsatlarını görür, düzeltme gönderir.
3. Kapsam kuralı: `ALL` = hepsi, boş = hiçbiri. Yeni açılan hesap **boş kapsamla** başlar; yetki verilene kadar hiçbir ruhsatı göremez.

### 6. Gerçek ruhsatları yükle

- Küçük sayıda: uygulamadaki **Ruhsat ekle** düğmesi (haritadan nokta seçerek ya da "konumum" ile).
- Toplu (AYKOMEBİS dışa aktarımı vb.): Supabase **Table Editor** > `ruhsatlar` > **Import data from CSV**. Zorunlu sütunlar: `ruhsat_no, kurum, ilce, adres, lat, lng`. İsteğe bağlı: `is_tanimi, metraj, bitis_tarihi`. `kurum` değerleri uygulamadaki kodlarla (`aykome-veri.js` > `KURUMLAR`) birebir aynı yazılmalıdır, `ilce` adı da öyle.
- Toplu yüklemeden sonra her ruhsat için "ruhsat oluştu" kaydı otomatik açılır (tetikleyici).

## Fotoğraf ve depolama

- Fotoğraflar telefonda sıkıştırılır (uzun kenar en çok 1600 px, JPEG): kare başına yaklaşık **150–400 KB**, bir de 320 px küçük resim.
- Her fotoğraf damga bandı taşır: tarih | enlem, boylam | ruhsat no | kullanıcı.
- Kova **özeldir**; fotoğraflar yalnızca giriş yapmış ve o ruhsatı görmeye yetkili kullanıcılara, süreli bağlantıyla gösterilir.
- Tahmini yük: günde 20 eksik/düzeltme olayı × ortalama 3 fotoğraf ≈ yılda **1,5–2 GB**.

## Supabase ücretsiz plan: bilinmesi gerekenler

Resmî fiyat sayfasına göre ücretsiz planda 500 MB veritabanı, 1 GB dosya depolama, 5 GB çıkış trafiği vardır ve **ücretsiz projeler 1 hafta hareketsizlik sonrası duraklatılır**. Pro plan aylık 25 dolardan başlar, duraklatma yoktur ve 100 GB dosya depolama içerir. Güncel değerler: <https://supabase.com/pricing>

Bunun anlamı:

- **Deneme/pilot için** ücretsiz plan yeterlidir (veritabanı kısmı: 1000 ruhsat + binlerce olay onlarca MB tutar).
- **Fotoğraf** kullanımı yoğunsa 1 GB'ı yaklaşık 6–10 ayda doldurursunuz.
- Haftalık kullanım yoksa proje duraklar; panelden elle devam ettirilir. Sürekli iş akışı için Pro plan gerekir.

## Kurumsal veri uyarısı

Belediye ruhsat verisi ve saha fotoğrafları kurum verisidir. Kişisel Supabase hesabında barındırmadan önce idarenin bilgi işlem birimi / veri güvenliği (KVKK, yerli barındırma) kuralları ve üst yönetim onayı alınmalıdır. Pilot aşamasında kurgusal ya da kamuya açık veriyle denemeniz önerilir.

## Sınırlar (bilerek yapılmadı)

- AYKOMEBİS ile otomatik entegrasyon yok; ruhsatlar CSV ile alınır.
- PDF tutanak/rapor çıktısı yok (kurum raporu CSV olarak indirilir).
- Canlı eşzamanlı güncelleme yok; başka kullanıcının işlemini görmek için sayfa yenilenir/`Yenile`.
- Bir olay kaydı sırasında fotoğraf yüklenip kayıt başarısız olursa kovada artık fotoğraf kalabilir (zararsız, periyodik temizlenebilir).

## Sorun giderme

- **Giriş yapıyor ama liste boş:** hesabın kapsamı boştur; yöneticiden kurum ve ilçe yetkisi isteyin.
- **"Fotoğraf yüklenemedi":** `saha-foto` kovası oluşmamıştır; `schema.sql` baştan çalıştırılır. Dosya 3 MB'ı geçmemelidir (uygulama zaten sıkıştırır).
- **Konum alınamıyor:** tarayıcı konum iznini kontrol edin; sayfa mutlaka `https` ile açılmalıdır.
- **Yanlışlıkla demo moduna düşüyor:** `aykome-ayar.js` içindeki değerlerin boş olmadığını ve adreste `?demo` bulunmadığını kontrol edin.
