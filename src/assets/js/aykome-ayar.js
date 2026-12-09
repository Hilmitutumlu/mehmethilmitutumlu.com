/* AYKOME Takip ayarları.

   Boş bırakılırsa uygulama DEMO modunda çalışır: örnek (kurgusal) veriler kullanılır
   ve yalnızca bu tarayıcıda saklanır.

   Gerçek kullanım için Supabase projenizin adresini ve anon (public) anahtarını yazın
   (kurulum adımları: AYKOME-KURULUM.md). Bu iki değer herkese açık olabilir; verileri
   supabase/schema.sql içindeki yetki kuralları korur.
   service_role anahtarını ASLA buraya yazmayın. */
window.AYKOME_AYAR = {
  supabaseUrl: "",
  supabaseAnonKey: "",

  // Eksik bildirilirken kuruma verilen varsayılan süre (gün)
  varsayilanSureGun: 7,

  // Fotoğrafın çekildiği konum ruhsat noktasından bu kadar metreden uzaksa kayıtta uyarı çıkar
  yakinlikUyariM: 300
};
