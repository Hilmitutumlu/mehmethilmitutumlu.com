# Aylık teknik yazı planı

Her ay bir teknik yazı hazırlanır (Hilmi'nin 29.12.2026 kararıyla haftalıktan aylığa geçildi). Bu dosya sitede yayımlanmaz; serinin kuralları ve konu havuzu burada tutulur.

## Yayın akışı (Hilmi'nin 08.12.2026 kararı: onaysız yayın yok)

1. Taslak `taslak/<kisa-ad>` dalında hazırlanır. `main` dalına onaysız hiçbir yazı girmez (main'e push = yayın).
2. Taslağın tam metni ve görselleri e-postayla Hilmi'ye gönderilir (konu: "Onay bekliyor: <başlık>").
3. Hilmi onay verirse (e-posta yanıtı ya da sohbette) dal main'e alınır ve yayınlanır; "Yayında: <başlık>" e-postası atılır. Düzeltme isterse taslak düzeltilip yeniden onaya gönderilir.
4. Onay bekleyen ve yayımlanan yazılar aşağıdaki tablolarda tutulur.

## Yazı kuralları

- **Belediye kaynakları:** Belediye mevzuatı ve uygulamalarında yalnız Konya Büyükşehir Belediyesi kaynaklarına atıf yapılır; başka belediyelerin yönetmelik ve örnekleri kullanılmaz. Ulusal mevzuat (Resmî Gazete), standartlar ve bilimsel/teknik raporlar kullanılabilir.

- **Okuyucu:** Sahadaki teknik elemanlar (kontrol teknikerleri, AYKOME denetim ekipleri, altyapı kurumlarının ve yüklenicilerin şantiye şefleri). Makale değil, bir mühendisin meslektaşlarına yazdığı saha notu.
- **Dil:** Türkçe, sade, "biz" dili. Uydurma anekdot ve kişisel deneyim iddiası yok.
- **Uzunluk:** 1.000–1.600 kelime.
- **Kaynak:** En az 5 kaynak; mevzuatta Resmî Gazete tarihi ve sayısı, raporlarda yazar ve yıl. Metin içinde `[[n]](#kn)` biçiminde atıf, sonda `<ol class="kaynakca">` ile `id="kn"` taşıyan liste. Sayılar ve hükümler kaynağa birebir uymalı.
- **Görsel:** 2–3 adet, yazara ait SVG çizim (`src/assets/img/yazilar/<kisa-ad>/`). Site renkleri: mürekkep #1F2428, arduvaz #586267, okra #8C5E1A, açık okra #E7C98F, asma yeşili #3F5A36, uyarı #9A3412, çizgi #CDD2CA, kâğıt #FAFBF8. Her görselde `<title>`/`<desc>`, yazıda `<figure>` + `alt` + `<figcaption>`. Web'den fotoğraf indirilmez.
- **Ön bilgi:** `title`, `kategori: Mühendislik`, `ozet` (1–2 cümle), `description`.
- **Dosya adı:** `YYYY-AA-GG-kisa-baslik.md` (yayın günü).
- **Son paragraf:** Sonraki konulara kısa bir göz kırpma; e-posta ile soru daveti.

## Onay bekleyenler

| Gönderim | Dal | Yazı |
|---|---|---|

## Yayımlananlar

| Tarih | Yazı | Konu |
|---|---|---|
| 2026-12-29 | Zemine çimento ne zaman katılır? Çimento stabilizasyonu ve CBR | KTŞ 2013 CBR sınırları ve ÇBGT basınç dayanımı, modifikasyon/stabilizasyon, uygun zemin, UFC 3-250-11 ile oran tayini, büzülme çatlakları, saha süre/sıcaklık/kür, Konya Altyapı Hizmetleri Yönetmeliği md. 10 ve 13 (Hilmi onayıyla) |
| 2026-12-22 | Kazıdan çıkan toprak nereye gider? Altyapı kazılarında hafriyat ve moloz | Hafriyat Yönetmeliği (ayırma, asfalt atığı, bitkisel toprak, tehlikeli atık, atık taşıma ve kabul belgesi, taşıma izin belgesi, döküm yasağı), Konya Altyapı Hizmetleri Yönetmeliği md. 10 ve 13, Büyükşehir'in GPS ve taşıma izni uygulaması (Hilmi onayıyla) |
| 2026-12-16 | Geri dolgu zemini nasıl etkiler? Tranşede dayanım ve oturmanın mekaniği | Literatür derlemesi: sıkışma ve kalıcı deformasyon, derinlik, kabarma nemi ve çökme, kemerlenme, etki bölgesi (Hilmi'nin talimatıyla onaya gönderilmeden yayımlandı) |
| 2026-12-16 | Akışkan dolgu (CLSM): tranşede ne zaman mantıklı? | Tanım ve dayanım aralıkları, ne zaman mantıklı, kazılabilirlik, boru yüzdürme, çökme, don, korozyon, D6103/D6024 saha deneyleri, Konya'da AYKOME (Hilmi onayıyla) |
| 2026-12-15 | Killi zeminde kireç stabilizasyonu: ne zaman işe yarar, sahada nasıl yapılır? | Uygunluk, Eades–Grim, sülfat, saha adımları, kireçli tabakada kazı (Hilmi onayıyla) |
| 2026-12-13 | Çimentolu kırmataşta çimentonun bir kısmını atık puzolanla değiştirmek | Yüksek lisans tezinden: puzolan ikamesi, dayanım, geçirimlilik, donma-çözülme (Hilmi onayıyla) |
| 2026-12-13 | AYKOME nedir, kazı izni nasıl işler? | AYKOME yapısı, kazı izni süreci, tarife, tamirat, denetim (Hilmi onayıyla) |
| 2026-12-08 | Kazı kapandı, iş bitti mi? Altyapı kazılarında geri dolgu | Geri dolgu, sıkıştırma, saha kontrolü, Konya'da AYKOME'nin rolü (Hilmi onayıyla) |

## Konu havuzu (sırayla, gerektiğinde değiştirilebilir)

1. ~~AYKOME nedir, ne yapar? Kazı izni sürecinin adım adım anlatımı~~ (yayımlandı 2026-12-13)
2. ~~Kireçle zemin stabilizasyonu~~ (yayımlandı 2026-12-15)
3. ~~Akışkan dolgu (CLSM): tranşede ne zaman mantıklı?~~ (yayımlandı 2026-12-16)
4. ~~Sahada sıkışma kontrolü: kum konisi, nükleer yoğunluk ölçer, DCP~~ (2026-12-22 taslağı Hilmi tarafından reddedildi: niş ve uygulaması zor bulundu; gerçek yönetmelik ve uygulamalar tercih edilir)
5. ~~Çimento ile zemin stabilizasyonu ve CBR~~ (yayımlandı 2026-12-29)
6. Kazı güvenliği: şev, iksa ve derin kazıda iş güvenliği mevzuatı
7. Plaka yükleme deneyi (Ev2, Ev2/Ev1) ve hafif düşen ağırlık (LWD)
8. Don kabarması ve İç Anadolu'da altyapı derinlikleri
9. Asfalt yamada kenar kesimi, yapıştırma ve sıkıştırma
10. Kilitli parke kaldırımlarda kazı sonrası eski hale getirme
11. ~~Hafriyat toprağı ve inşaat atıkları: taşıma, döküm, geri kazanım~~ (yayımlandı 2026-12-22)
12. Zemin tahrip bedeli: neden alınır, nasıl hesaplanır?
13. Kazısız teknolojiler: yatay yönlendirmeli delgi ve mikrotünel
14. Geotekstil ve geogridin altyapıda kullanımı
15. Şişen killer: tanıma ve önlem
16. Sıvılaşma ve gömülü boru hatları
17. Boru yatağı sınıfları ve esnek/rijit boru davranışı
18. Kayıtsız altyapı: CBS, georadar (GPR) ve kazı öncesi tespit
19. Kışın altyapı çalışması ve kazı yasağı dönemleri
20. Saha denetim tutanağı nasıl yazılır? Fotoğraf, ölçü, imza
21. Granüler malzeme seçimi: gradasyon, stabilize, 0–31,5 mm
22. Ortak altyapı galerileri ve ortak tranşe uygulamaları
