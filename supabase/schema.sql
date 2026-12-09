-- ============================================================
-- AYKOME Takip: Supabase kurulum betiği
-- Supabase panelinde SQL Editor'a yapıştırıp bir kez çalıştırın.
-- Yeniden çalıştırmak güvenlidir (var olan tablolara dokunmaz).
--
-- Yetki modeli:
--   YONETICI : her şeyi görür, kullanıcı yetkilerini düzenler
--   KONTROL  : yetki alanındaki ruhsatlarda eksik bildirir, onaylar
--   KURUM    : yetki alanındaki ruhsatlarda eksiği giderip kontrole gönderir
-- Kurum ve ilçe yetkisi dizi olarak tutulur; {ALL} tümü demektir,
-- boş dizi ({}) hiçbir şey görmez.
-- Durum değişiklikleri yalnızca aşağıdaki fonksiyonlarla yapılır;
-- tablolara doğrudan UPDATE/DELETE izni verilmez.
-- ============================================================

-- ---------- Tablolar ----------

create table if not exists public.profiller (
  id         uuid primary key references auth.users(id) on delete cascade,
  ad         text not null default '',
  rol        text not null default 'KURUM' check (rol in ('YONETICI', 'KONTROL', 'KURUM')),
  kurumlar   text[] not null default '{}',
  ilceler    text[] not null default '{}',
  olusturma  timestamptz not null default now()
);

create table if not exists public.ruhsatlar (
  id           uuid primary key default gen_random_uuid(),
  ruhsat_no    text not null unique,
  kurum        text not null,
  ilce         text not null,
  adres        text not null,
  is_tanimi    text not null default '',
  metraj       text not null default '',
  bitis_tarihi date,
  lat          double precision not null,
  lng          double precision not null,
  durum        text not null default 'KONTROL_EDILMEDI'
               check (durum in ('KONTROL_EDILMEDI', 'EKSIK_VAR', 'KONTROL_BEKLIYOR', 'ONAYLANDI')),
  aktif_eksik  jsonb,
  son_tarih    timestamptz,
  tekrar       integer not null default 0,
  olusturan    uuid references auth.users(id),
  olusturma    timestamptz not null default now()
);
create index if not exists ruhsatlar_kurum_ilce on public.ruhsatlar (kurum, ilce);
create index if not exists ruhsatlar_durum on public.ruhsatlar (durum);

create table if not exists public.olaylar (
  id           uuid primary key default gen_random_uuid(),
  ruhsat_id    uuid not null references public.ruhsatlar(id) on delete cascade,
  tur          text not null check (tur in ('RUHSAT_OLUSTU', 'EKSIK_BILDIRILDI', 'DUZELTME_YAPILDI', 'ONAYLANDI')),
  kategori     text,
  aciklama     text not null default '',
  kullanici_id uuid references auth.users(id),
  kullanici_ad text not null default '',
  rol          text,
  fotolar      text[] not null default '{}',
  enlem        double precision,
  boylam       double precision,
  uzaklik_m    integer,
  son_tarih    timestamptz,
  zaman        timestamptz not null default now()
);
create index if not exists olaylar_ruhsat on public.olaylar (ruhsat_id, zaman desc);

-- ---------- Yardımcı fonksiyonlar ----------

create or replace function public.mesafe_m(lat1 double precision, lng1 double precision,
                                            lat2 double precision, lng2 double precision)
returns integer language sql immutable as $$
  select round(2 * 6371000 * asin(least(1.0, sqrt(
           power(sin(radians(lat2 - lat1) / 2), 2) +
           cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
         ))))::integer
$$;

create or replace function public.profil_rolu()
returns text language sql stable security definer set search_path = public as $$
  select rol from public.profiller where id = auth.uid()
$$;

create or replace function public.yetkili_mi(p_kurum text, p_ilce text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((
    select p.rol = 'YONETICI'
        or ((p.kurumlar @> array['ALL'] or p.kurumlar @> array[p_kurum])
        and (p.ilceler  @> array['ALL'] or p.ilceler  @> array[p_ilce]))
    from public.profiller p
    where p.id = auth.uid()
  ), false)
$$;

-- Yeni kullanıcı eklenince boş yetkili profil oluştur (yönetici sonra yetki verir)
create or replace function public.yeni_kullanici()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiller (id, ad)
  values (new.id, coalesce(nullif(new.raw_user_meta_data ->> 'ad', ''), split_part(coalesce(new.email, ''), '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists auth_yeni_kullanici on auth.users;
create trigger auth_yeni_kullanici after insert on auth.users
  for each row execute function public.yeni_kullanici();

-- Ruhsat eklenince geçmişe ilk kaydı yaz
create or replace function public.ruhsat_olustu()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_ad text;
begin
  select ad into v_ad from public.profiller where id = auth.uid();
  insert into public.olaylar (ruhsat_id, tur, aciklama, kullanici_id, kullanici_ad, rol)
  values (new.id, 'RUHSAT_OLUSTU',
          new.ilce || ' ilçesi ' || new.adres || ' için ' || new.kurum || ' kazı ruhsatı kaydedildi.',
          auth.uid(), coalesce(v_ad, 'Sistem'), 'SYSTEM');
  return new;
end $$;

drop trigger if exists ruhsat_olustu_tetik on public.ruhsatlar;
create trigger ruhsat_olustu_tetik after insert on public.ruhsatlar
  for each row execute function public.ruhsat_olustu();

-- ---------- Satır düzeyi güvenlik (RLS) ----------

alter table public.profiller enable row level security;
alter table public.ruhsatlar enable row level security;
alter table public.olaylar   enable row level security;

drop policy if exists profil_oku on public.profiller;
create policy profil_oku on public.profiller for select to authenticated
  using (id = auth.uid() or public.profil_rolu() = 'YONETICI');

drop policy if exists profil_yonet on public.profiller;
create policy profil_yonet on public.profiller for update to authenticated
  using (public.profil_rolu() = 'YONETICI')
  with check (public.profil_rolu() = 'YONETICI');

drop policy if exists ruhsat_oku on public.ruhsatlar;
create policy ruhsat_oku on public.ruhsatlar for select to authenticated
  using (public.yetkili_mi(kurum, ilce));

drop policy if exists ruhsat_ekle on public.ruhsatlar;
create policy ruhsat_ekle on public.ruhsatlar for insert to authenticated
  with check (public.profil_rolu() in ('YONETICI', 'KONTROL')
              and public.yetkili_mi(kurum, ilce)
              and durum = 'KONTROL_EDILMEDI' and aktif_eksik is null and tekrar = 0);

drop policy if exists olay_oku on public.olaylar;
create policy olay_oku on public.olaylar for select to authenticated
  using (exists (select 1 from public.ruhsatlar r where r.id = ruhsat_id));

-- ---------- İş akışı fonksiyonları (tek yazma yolu) ----------

-- Kontrol mühendisi eksik bildirir. Kurum için son tarih (gün) belirlenir.
create or replace function public.eksik_bildir(
  p_ruhsat uuid, p_kategori text, p_aciklama text,
  p_sure_gun integer default 7, p_fotolar text[] default '{}',
  p_enlem double precision default null, p_boylam double precision default null)
returns public.ruhsatlar language plpgsql security definer set search_path = public as $$
declare pr public.profiller; r public.ruhsatlar; v_son timestamptz;
begin
  select * into pr from public.profiller where id = auth.uid();
  if not found or pr.rol not in ('YONETICI', 'KONTROL') then
    raise exception 'Eksik bildirmek için kontrol mühendisi yetkisi gerekir' using errcode = '42501';
  end if;
  select * into r from public.ruhsatlar where id = p_ruhsat for update;
  if not found or not public.yetkili_mi(r.kurum, r.ilce) then
    raise exception 'Bu ruhsat yetki alanınızda değil' using errcode = '42501';
  end if;
  if coalesce(btrim(p_aciklama), '') = '' then
    raise exception 'Eksik açıklaması boş olamaz';
  end if;
  if exists (select 1 from unnest(p_fotolar) f where f not like p_ruhsat::text || '/%') then
    raise exception 'Fotoğraf yolu bu ruhsata ait değil';
  end if;
  v_son := now() + make_interval(days => greatest(1, least(coalesce(p_sure_gun, 7), 90)));

  update public.ruhsatlar set
    durum = 'EKSIK_VAR',
    aktif_eksik = jsonb_build_object('kategori', p_kategori, 'aciklama', btrim(p_aciklama), 'tarih', now()),
    son_tarih = v_son,
    tekrar = tekrar + case when r.durum = 'KONTROL_BEKLIYOR' then 1 else 0 end
  where id = r.id returning * into r;

  insert into public.olaylar (ruhsat_id, tur, kategori, aciklama, kullanici_id, kullanici_ad, rol,
                              fotolar, enlem, boylam, uzaklik_m, son_tarih)
  values (r.id, 'EKSIK_BILDIRILDI', p_kategori, btrim(p_aciklama), auth.uid(), pr.ad, 'KONTROL',
          coalesce(p_fotolar, '{}'), p_enlem, p_boylam, public.mesafe_m(r.lat, r.lng, p_enlem, p_boylam), v_son);
  return r;
end $$;

-- Kurum eksiği giderdiğini bildirir; kayıt kontrol onayına düşer.
create or replace function public.duzeltme_gonder(
  p_ruhsat uuid, p_aciklama text,
  p_fotolar text[] default '{}',
  p_enlem double precision default null, p_boylam double precision default null)
returns public.ruhsatlar language plpgsql security definer set search_path = public as $$
declare pr public.profiller; r public.ruhsatlar;
begin
  select * into pr from public.profiller where id = auth.uid();
  if not found or pr.rol not in ('YONETICI', 'KURUM') then
    raise exception 'Düzeltme göndermek için kurum yetkisi gerekir' using errcode = '42501';
  end if;
  select * into r from public.ruhsatlar where id = p_ruhsat for update;
  if not found or not public.yetkili_mi(r.kurum, r.ilce) then
    raise exception 'Bu ruhsat yetki alanınızda değil' using errcode = '42501';
  end if;
  if r.durum <> 'EKSIK_VAR' then
    raise exception 'Bu ruhsatta düzeltilecek açık bir eksik yok';
  end if;
  if coalesce(btrim(p_aciklama), '') = '' then
    raise exception 'Açıklama boş olamaz';
  end if;
  if exists (select 1 from unnest(p_fotolar) f where f not like p_ruhsat::text || '/%') then
    raise exception 'Fotoğraf yolu bu ruhsata ait değil';
  end if;

  update public.ruhsatlar set durum = 'KONTROL_BEKLIYOR' where id = r.id returning * into r;

  insert into public.olaylar (ruhsat_id, tur, aciklama, kullanici_id, kullanici_ad, rol,
                              fotolar, enlem, boylam, uzaklik_m)
  values (r.id, 'DUZELTME_YAPILDI', btrim(p_aciklama), auth.uid(), pr.ad, 'KURUM',
          coalesce(p_fotolar, '{}'), p_enlem, p_boylam, public.mesafe_m(r.lat, r.lng, p_enlem, p_boylam));
  return r;
end $$;

-- Kontrol mühendisi uygun bulur ve ruhsatı kapatır.
create or replace function public.onayla(
  p_ruhsat uuid, p_aciklama text default '',
  p_fotolar text[] default '{}',
  p_enlem double precision default null, p_boylam double precision default null)
returns public.ruhsatlar language plpgsql security definer set search_path = public as $$
declare pr public.profiller; r public.ruhsatlar;
begin
  select * into pr from public.profiller where id = auth.uid();
  if not found or pr.rol not in ('YONETICI', 'KONTROL') then
    raise exception 'Onaylamak için kontrol mühendisi yetkisi gerekir' using errcode = '42501';
  end if;
  select * into r from public.ruhsatlar where id = p_ruhsat for update;
  if not found or not public.yetkili_mi(r.kurum, r.ilce) then
    raise exception 'Bu ruhsat yetki alanınızda değil' using errcode = '42501';
  end if;
  if exists (select 1 from unnest(p_fotolar) f where f not like p_ruhsat::text || '/%') then
    raise exception 'Fotoğraf yolu bu ruhsata ait değil';
  end if;

  update public.ruhsatlar set durum = 'ONAYLANDI', aktif_eksik = null, son_tarih = null
  where id = r.id returning * into r;

  insert into public.olaylar (ruhsat_id, tur, aciklama, kullanici_id, kullanici_ad, rol,
                              fotolar, enlem, boylam, uzaklik_m)
  values (r.id, 'ONAYLANDI',
          coalesce(nullif(btrim(p_aciklama), ''), 'Saha kontrolü tamamlandı, imalat ve üstyapı uygun bulundu.'),
          auth.uid(), pr.ad, 'KONTROL',
          coalesce(p_fotolar, '{}'), p_enlem, p_boylam, public.mesafe_m(r.lat, r.lng, p_enlem, p_boylam));
  return r;
end $$;

-- Fonksiyon erişimi: yalnızca giriş yapmış kullanıcılar
revoke execute on function public.eksik_bildir(uuid, text, text, integer, text[], double precision, double precision) from public, anon;
revoke execute on function public.duzeltme_gonder(uuid, text, text[], double precision, double precision) from public, anon;
revoke execute on function public.onayla(uuid, text, text[], double precision, double precision) from public, anon;
revoke execute on function public.profil_rolu() from public, anon;
revoke execute on function public.yetkili_mi(text, text) from public, anon;
grant execute on function public.eksik_bildir(uuid, text, text, integer, text[], double precision, double precision) to authenticated;
grant execute on function public.duzeltme_gonder(uuid, text, text[], double precision, double precision) to authenticated;
grant execute on function public.onayla(uuid, text, text[], double precision, double precision) to authenticated;
grant execute on function public.profil_rolu() to authenticated;
grant execute on function public.yetkili_mi(text, text) to authenticated;

-- Tablolara doğrudan yazma: yalnızca RLS izin verdiği kadar
revoke all on public.profiller, public.ruhsatlar, public.olaylar from anon;
revoke insert, update, delete on public.olaylar from authenticated;
revoke delete on public.ruhsatlar, public.profiller from authenticated;
revoke update on public.ruhsatlar from authenticated;
revoke insert on public.profiller from authenticated;

-- ---------- Fotoğraf deposu ----------
-- Dosya yolu: <ruhsat_id>/<zaman>-<rastgele>.jpg ve küçük resim ..._t.jpg
-- Özel kova: yalnızca ruhsatı görebilen kullanıcı fotoğrafı görebilir ve yükleyebilir.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('saha-foto', 'saha-foto', false, 3145728, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 3145728, allowed_mime_types = array['image/jpeg'];

drop policy if exists foto_oku on storage.objects;
create policy foto_oku on storage.objects for select to authenticated
  using (bucket_id = 'saha-foto'
         and exists (select 1 from public.ruhsatlar r where r.id::text = (storage.foldername(name))[1]));

drop policy if exists foto_yukle on storage.objects;
create policy foto_yukle on storage.objects for insert to authenticated
  with check (bucket_id = 'saha-foto'
              and exists (select 1 from public.ruhsatlar r where r.id::text = (storage.foldername(name))[1]));

-- ---------- İlk yönetici ----------
-- 1) Supabase > Authentication > Users > Add user ile kendinize e-posta/şifre ile kullanıcı açın.
-- 2) Aşağıdaki satırdaki e-postayı değiştirip çalıştırın (başındaki -- işaretini kaldırın):
--
-- update public.profiller set rol = 'YONETICI', ad = 'Mehmet Hilmi Tutumlu'
-- where id = (select id from auth.users where email = 'EPOSTA@ORNEK.COM');
