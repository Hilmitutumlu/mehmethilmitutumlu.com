// Hesap: Supabase ile giriş ve projeyi hesaba kaydetme. Ayar boşsa hiçbir şey göstermez.
(function () {
  const A = window.METRAJ_SUPABASE || {};
  const $ = s => document.querySelector(s);
  if (!A.url || !A.anonKey) return;
  let sb = null, yuklen = null;
  const istemci = () => yuklen || (yuklen = new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js';
    s.onload = () => { sb = window.supabase.createClient(A.url, A.anonKey); ok(sb); };
    s.onerror = () => no(new Error('Hesap kitaplığı yüklenemedi; internet bağlantısını deneyin.'));
    document.head.appendChild(s);
  }));
  const btn = $('#hesabaKaydet'), dlg = $('#hesapDlg'), m = $('#hesapMsg'), durum = $('#hesapDurum');
  btn.classList.remove('hidden'); durum.classList.remove('hidden');
  const yaz = (t, cls) => { m.textContent = t || ''; m.className = 'msg' + (cls ? ' ' + cls : ''); };
  async function durumGoster() {
    const c = await istemci(); const { data } = await c.auth.getSession(); const u = data.session && data.session.user;
    durum.innerHTML = '';
    if (u) {
      durum.append('Hesap: ' + u.email + ' · ');
      const a = document.createElement('a'); a.href = '#'; a.textContent = 'Çıkış'; a.onclick = async e => { e.preventDefault(); await c.auth.signOut(); durumGoster(); }; durum.append(a);
    } else {
      const a = document.createElement('a'); a.href = '#'; a.textContent = 'Giriş yap ya da hesap aç'; a.onclick = e => { e.preventDefault(); ac(false); }; durum.append(a);
    }
    return u;
  }
  let sonra = null;
  function ac(kaydetSonra) { sonra = kaydetSonra; yaz(''); dlg.showModal(); }
  async function giris(yeni) {
    const c = await istemci(), email = $('#hesapEposta').value.trim(), sifre = $('#hesapSifre').value;
    if (!email || sifre.length < 8) { yaz('E-posta ve en az 8 karakterlik şifre girin.', 'err'); return; }
    yaz(yeni ? 'Hesap açılıyor…' : 'Giriş yapılıyor…');
    const r = yeni ? await c.auth.signUp({ email, password: sifre, options: { emailRedirectTo: location.origin + location.pathname } }) : await c.auth.signInWithPassword({ email, password: sifre });
    if (r.error) { yaz(r.error.message === 'Invalid login credentials' ? 'E-posta ya da şifre yanlış.' : r.error.message, 'err'); return; }
    if (yeni && !r.data.session) { yaz('E-postana gelen bağlantıyla hesabını onayla, sonra giriş yap.'); return; }
    dlg.close(); await durumGoster(); if (sonra) kaydet();
  }
  $('#hesapGiris').onclick = e => { e.preventDefault(); giris(false); };
  $('#hesapYeni').onclick = e => { e.preventDefault(); giris(true); };
  $('#hesapKapat').onclick = e => { e.preventDefault(); dlg.close(); };
  async function kaydet(sessiz) {
    const veri = window.__metrajMobilVeri && window.__metrajMobilVeri();
    if (!veri) return;
    let c; try { c = await istemci(); } catch (e) { alert(e.message); return; }
    const { data } = await c.auth.getSession();
    if (!data.session) { if (!sessiz) ac(true); return; }
    btn.disabled = true; const eski = btn.textContent; btn.textContent = 'Kaydediliyor…';
    try {
      const ad = veri.proje.ad;
      const var_ = await c.from('projeler').select('id').eq('ad', ad).limit(1);
      if (var_.error) throw var_.error;
      const satir = { ad, kaynak: veri.proje.kaynak, veri, guncelleme: new Date().toISOString() };
      const r = var_.data.length ? await c.from('projeler').update(satir).eq('id', var_.data[0].id) : await c.from('projeler').insert(satir);
      if (r.error) throw r.error;
      btn.textContent = var_.data.length ? 'Hesapta güncellendi ✓' : 'Hesaba kaydedildi ✓';
      setTimeout(() => { btn.textContent = eski; btn.disabled = false; }, 2500);
    } catch (e) { btn.textContent = eski; btn.disabled = false; if (!sessiz) alert('Kaydedilemedi: ' + (e.message || e)); else console.warn('Hesaba kaydedilemedi', e); }
  }
  btn.addEventListener('click', () => kaydet());
  // açılan her projeyi kendiliğinden hesaba kaydet (giriş yapılmışsa; kutu işaretliyse)
  const otoKutu = $('#otoKaydetKutu'), oto = $('#otoKaydet');
  if (otoKutu && oto) {
    otoKutu.classList.remove('hidden');
    oto.checked = localStorage.getItem('metraj.otoKaydet') !== '0';
    oto.addEventListener('change', () => localStorage.setItem('metraj.otoKaydet', oto.checked ? '1' : '0'));
    document.addEventListener('metraj:hesaplandi', async () => {
      if (!oto.checked) return;
      try { const c = await istemci(); const { data } = await c.auth.getSession(); if (!data.session) return; } catch (_) { return; }
      setTimeout(() => kaydet(true), 300);
    });
  }
  durumGoster().catch(() => { durum.textContent = ''; });
})();
