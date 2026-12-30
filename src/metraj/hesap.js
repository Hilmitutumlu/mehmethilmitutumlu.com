// Hesap: Supabase ile giriş ve projeyi hesaba kaydetme. Ayar boşsa hiçbir şey göstermez.
(function () {
  const A = window.METRAJ_SUPABASE || {};
  const $ = s => document.querySelector(s);
  if (!A.url || !A.anonKey) return;
  if ((window.METRAJ_AYAR || {}).hesap === false) { // ilk Quantiroom sürümünde hesap kapalı: giriş, üyelik ve e-posta alanı sayfadan kalkar; site sahibi adresin sonuna #yonetim yazınca yalnız giriş görür
    if (location.hash !== '#yonetim') { for (const k of ['#hesapDlg', '#hesabaKaydet', '#hesapDurum', '#otoKaydetKutu']) { const e = $(k); if (e) e.remove(); } return; }
    for (const k of ['#hesapYeni', '#otoKaydetKutu', '#hesabaKaydet']) { const e = $(k); if (e) e.style.display = 'none'; }
  }
  let sb = null, yuklen = null;
  // kitaplık sitenin kendi kopyasından yüklenir; yoksa (araç başka yerde açıldıysa) paket deposundan
  const betik = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = () => window.supabase ? ok() : no(new Error('yok')); s.onerror = () => no(new Error('yüklenemedi')); document.head.appendChild(s); });
  const istemci = () => yuklen || (yuklen = betik('/assets/vendor/supabase/supabase.js').catch(() => betik('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js'))
    .then(() => (sb = window.supabase.createClient(A.url, A.anonKey)), () => { yuklen = null; throw new Error('Hesap kitaplığı yüklenemedi; internet bağlantısını deneyin.'); }));
  // bu tarayıcıda hesap oturumu var mı: yoksa kitaplık hiç yüklenmez
  const oturumVar = () => { try { for (let i = 0; i < localStorage.length; i++) if (/^sb-.*-auth-token/.test(localStorage.key(i))) return true; } catch (_) { /* saklama kapalı */ } return /access_token=|[?&]code=/.test(location.hash + location.search); };
  const duyur = () => { try { document.dispatchEvent(new CustomEvent('metraj:hesap')); } catch (_) { /* eski tarayıcı */ } };
  const btn = $('#hesabaKaydet'), dlg = $('#hesapDlg'), m = $('#hesapMsg'), durum = $('#hesapDurum');
  btn.classList.remove('hidden'); durum.classList.remove('hidden');
  const yaz = (t, cls) => { m.textContent = t || ''; m.className = 'msg' + (cls ? ' ' + cls : ''); };
  async function durumGoster() {
    let u = null; if (oturumVar()) { const c = await istemci(); const { data } = await c.auth.getSession(); u = data.session && data.session.user; }
    durum.innerHTML = '';
    if (u) {
      durum.append('Hesap: ' + u.email + ' · ');
      const a = document.createElement('a'); a.href = '#'; a.textContent = 'Çıkış'; a.onclick = async e => { e.preventDefault(); await sb.auth.signOut(); durumGoster(); duyur(); }; durum.append(a);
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
    dlg.close(); await durumGoster(); duyur(); if (sonra) kaydet();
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
      try { if (!oturumVar()) return; const c = await istemci(); const { data } = await c.auth.getSession(); if (!data.session) return; } catch (_) { return; }
      setTimeout(() => kaydet(true), 300);
    });
  }
  // giris.js için: oturum jetonu (site sahibinin yönetim işleri) ve giriş penceresi
  window.METRAJ_HESAP = { var: oturumVar, ac: () => ac(false), jeton: async () => { if (!oturumVar()) return null; const { data } = await (await istemci()).auth.getSession(); return data.session ? data.session.access_token : null; } };
  durumGoster().catch(() => { durum.textContent = ''; });
})();
