/* Yasal kalem listesi (Türkiye): yönetmeliğin istediği işlerden hangisi metrajda var, hangisi çizimde görülüp metraja girmemiş, hangisine bakmak gerekiyor.
   Hiçbir metraj sayısını değiştirmez. Çizimde görülemeyen iş için "eksik" denmez, "kontrol edin" denir: iş başka paftada ya da projede olabilir.
   hesapla(o) → { L: [{ id, grup, ad, durum: 'var' | 'cizim' | 'kontrol' | 'yok', metin[], olcu, kanit, dayanak[], eski }], pafta: [...] } */
(function (root) {
  'use strict';
  const V = root.MetrajYasalVeri || (typeof require !== 'undefined' ? require('./yasal-tr.js') : null);
  const nr = s => String(s || '').toLocaleUpperCase('tr').replace(/[İI]/g, 'I').replace(/Ş/g, 'S').replace(/Ğ/g, 'G').replace(/Ü/g, 'U').replace(/Ö/g, 'O').replace(/Ç/g, 'C').replace(/Â/g, 'A').replace(/\s+/g, ' ').trim();
  const f = v => (Math.round(v * 100) / 100).toLocaleString('tr-TR', { maximumFractionDigits: 2 });
  /* çizimde aranan yazılar (büyük harf, Türkçe harfsiz) */
  const ARA = {
    temel: /(TEMEL|PERDE|BODRUM|RADYE).{0,40}(SU YALITIM|IZOLASYON|MEMBRAN)|(SU YALITIM|MEMBRAN).{0,30}(TEMEL|PERDE)/, islak: /(BANYO|ISLAK HACIM|WC).{0,30}(SU YALITIM|IZOLASYON)/,
    isi: /MANTOLAMA|ISI YALITIM|TAS ?YUNU|CAM ?YUNU|\bEPS\b|\bXPS\b/, asansor: /ASANSOR/, depo: /SU DEPO/, hidrofor: /HIDROFOR/, kupeste: /KUPESTE|KORKULUK/,
    aspirator: /ASPIRATOR|DAVLUMBAZ|MUTFAK (HAVA )?BACA/, hava: /HAVA(LANDIRMA)? ?(BACA|SAFT|BOSLU)|\bH\.? ?B\.?$/, duman: /DUMAN ?BACA|SOBA ?BACA|KOMBI ?BACA|SOMINE/, atik: /(COP|ATIK) ?(AYRISTIRMA )?(BACA|SAFT|ODA)/,
    rampa: /ENGELLI (RAMPA|PLATFORM|ASANSOR|LIFT)|(OZURLU|ERISILEBILIR).{0,12}RAMPA|RAMPA.{0,14}(%|ENGELLI|EGIM)/, engelliwc: /(ENGELLI|OZURLU|\bENG\.?).{0,8}(WC|TUVALET)|(WC|TUVALET).{0,8}(ENGELLI|OZURLU)/,
    kapici: /KAPICI|KONUT GOREVLISI/, bekci: /BEKCI|GUVENLIK (ODA|KULUB)/, siginak: /SIGINAK/, otopark: /OTOPARK|GARAJ/, sarj: /SARJ|ELEKTRIKLI ARAC/, yagmur: /YAGMUR SUYU ?(TOPLA|DEPO|HAVUZ|TANK|SARNIC)/
  };
  const PAFTA = [['Vaziyet planı', /VAZIYET/], ['Paylaşım tablosu (kat irtifakı, arsa payı)', /PAYLASIM|ARSA PAY/], ['Metrekare cetveli (brüt alanlar, toplam inşaat alanı)', /(METREKARE|ALAN) ?(CETVEL|TABLO|HESA)|INSAAT ALAN/], ['Kat planları', null], ['Çatı planı', /CATI (KATI )?PLAN/], ['En az iki kesit, biri merdivenden geçen', /KESIT/], ['Görünüşler', /GORUNUS|CEPHE(SI)?$/], ['Toprak kazı hesabı', /(KAZI|HAFRIYAT).{0,12}HESA/], ['Otopark hesabı', /OTOPARK.{0,12}HESA/], ['Sığınak hesabı', /SIGINAK.{0,12}HESA/], ['Ağaç hesabı', /AGAC.{0,12}HESA/]];

  /** o: { tur: 'konut'|'karma'|'umumi'|'', kat, bolum, yakit: 'kati'|'diger', ruhsat: 'YYYY-AA-GG', katTahmin, bolumTahmin, yukseklik, catiAlan, alan, satir: [{ ad, v, birim }], disi: [{ ad, v, birim }], yazi: [], oda: { tür: adet }, planN, catiVar } */
  function hesapla(o) {
    const E = V.E, L = [], Y = (o.yazi || []).map(t => ({ ham: String(t).replace(/\s+/g, ' ').trim(), n: nr(t) })).filter(q => q.n && q.n.length < 160), oda = o.oda || {}, S = o.satir || [], D = o.disi || [];
    const yazi = rx => { const q = Y.find(q => rx.test(q.n)); return q ? q.ham.slice(0, 60) : ''; }, satir = (rx, P) => { const Q = (P || S).filter(q => rx.test(q.ad) && q.v > 0.005); return Q.length ? { v: Q.reduce((t, q) => t + q.v, 0), birim: Q[0].birim } : null; };
    const konut = o.tur === 'konut' || o.tur === 'karma', bilinmez = !o.tur;
    /** Eşik: kullanıcı yazdıysa kesin; yazmadıysa araç saymış ve sayı eşiği geçiyorsa evet, geçmiyorsa bilinmiyor (null) */
    const esik = (v, t, n) => (v > 0 ? v >= n : t >= n ? true : null), kat = n => esik(o.kat, o.katTahmin, n), bol = n => esik(o.bolum, o.bolumTahmin, n), B = o.bolum > 0 ? o.bolum : o.bolumTahmin || 0;
    const SAY_KAT = 'Kesin sonuç için kat adedini yazın.', SAY_BOL = 'Kesin sonuç için bağımsız bölüm sayısını yazın.', SAY_TUR = 'Kesin sonuç için binanın türünü seçin.';
    /** ger: true zorunlu, false gerekmez, null bilinmiyor */
    const ek = (grup, id, ad, ger, kosul, q) => { q = q || {}; const olcu = q.var || q.disi || null, kanit = (!q.var && q.kanit) || '', metin = [].concat(kosul || [], q.not || []).filter(Boolean);
      let durum = q.var ? 'var' : q.disi || kanit || q.gorundu ? 'cizim' : ger === false ? 'yok' : 'kontrol'; if (ger === null && q.sor) metin.push(q.sor);
      const dayanak = (V.M[id] || []).map(m => ({ ad: V.K[m.k].ad, url: V.K[m.k].url, madde: m.madde, tarih: m.tarih || V.K[m.k].tarih })), eski = !!o.ruhsat && dayanak.some(d => o.ruhsat < d.tarih); if (eski && durum === 'yok') durum = 'kontrol';
      L.push({ id, grup, ad, durum, metin, olcu, kanit, dayanak, eski, tarih: dayanak.reduce((a, d) => (d.tarih > a ? d.tarih : a), '') }); };

    // yalıtım
    { const g = 'Yalıtım', t = satir(/^(Temel altı|Bodrum perdesi).*su yalıtımı/); ek(g, 'su-temel', 'Temel, zemine oturan döşeme ve bodrum duvarı su yalıtımı', true, 'Toprağa değen her yerde istenir, bodrumsuz binada da.', { var: t, kanit: yazi(ARA.temel), not: t ? '' : 'Araç bu satırı yalnız bodrumlu binada yazar.' });
      ek(g, 'su-cati', 'Çatı su yalıtımı', true, 'Eğimli çatıda da teras çatıda da istenir.', { var: satir(/^(Teras çatı alanı|Eğimli çatı yüzeyi)/) });
      if (oda.balkon || satir(/balkon zemini/)) ek(g, 'su-balkon', 'Balkon su yalıtımı', true, '', { var: satir(/^Su yalıtımı \(balkon/) });
      ek(g, 'su-islak', 'Banyo, tuvalet ve öbür ıslak hacimlerin su yalıtımı', true, 'Mutfak da ıslak hacim sayılır; araç mutfağın zeminini bu satıra katmaz.', { var: satir(/^Su yalıtımı \(ıslak/), kanit: yazi(ARA.islak) });
      ek(g, 'isi', 'Isı yalıtımı (dış cephe ve çatı)', true, 'Isı yalıtım projesi ya da raporu ruhsat ekidir; kalınlığı ondan alın.', { var: satir(/^Dış cephe/), kanit: yazi(ARA.isi), not: satir(/^Dış cephe/) ? 'Maliyet tablosu 8 cm mantolama kabul eder.' : '' }); }
    // düşey ulaşım ve erişim
    { const g = 'Asansör, merdiven, erişim', um = o.tur === 'umumi', asn = o.asansor || oda.asansor > 0, ger = o.kat > 0 || kat(E.asansor) ? (o.kat > 0 ? o.kat >= E.asansor || (um && o.kat > 1) : true) : null, yer = o.kat === E.asansorYer || (!(o.kat > 0) && o.katTahmin === E.asansorYer);
      ek(g, 'asansor', yer && !um ? 'Asansör yeri' : 'Asansör', o.tek && o.tur === 'konut' ? false : yer && !um ? true : ger, yer && !um ? 'Kat adedi 3 olan binada asansör yeri bırakılır.' : um ? 'Birden çok katlı umumi binada en az bir asansör zorunludur.' : 'Kat adedi 4 ve daha çoksa zorunludur; kullanılan bodrum da kat sayılır.', { gorundu: asn, kanit: asn ? '' : yazi(ARA.asansor), sor: SAY_KAT });
      const iki = o.kat >= E.asansor2Kat || (!(o.kat > 0) && o.katTahmin >= E.asansor2Kat) || (konut && B > E.asansor2Konut); ek(g, 'asansor2', 'İkinci asansör', iki ? true : o.kat > 0 && (o.bolum > 0 || !konut) ? false : null, 'Kat adedi 10 ve üstüyse ya da zemin kat üzerinde 20’den çok konut varsa en az iki asansör zorunludur.', { sor: SAY_KAT + ' ' + SAY_BOL });
      ek(g, 'korkuluk', 'Balkon, teras ve alçak pencere korkuluğu', true, 'Boşluğa bakan kenarda ve tabanı 0,90 m’den alçak pencerede en az 1,10 m yükseklikte istenir.', { disi: satir(/^(Korkuluk|Pencere korkuluğu)$/, D), kanit: oda.balkon || satir(/^(Korkuluk|Pencere korkuluğu)$/, D) ? '' : yazi(ARA.kupeste) });
      if (oda.merdiven || satir(/^Merdiven korkuluğu/)) ek(g, 'merdiven-korkuluk', 'Merdiven korkuluğu ve küpeştesi', true, 'Ortak merdivenin iki yanında da korkuluk ve küpeşte istenir.', { var: satir(/^Merdiven korkuluğu/), not: satir(/^Merdiven korkuluğu/) ? 'Araç merdivenin tek yanını ölçer; duvar tarafındaki küpeşteyi ekleyin.' : '' });
      ek(g, 'rampa', 'Girişte engelli rampası ya da kaldırma platformu', true, 'Bina girişinden parsel sınırına kadar erişim istenir.', { kanit: yazi(ARA.rampa) });
      if (!konut) ek(g, 'engelli-wc', 'Engelli tuvaleti', um ? true : null, 'İş hanı, büro, çarşı, otel ve resmî binada en az bir kadın ve bir erkek engelli tuvaleti ayrılır.', { kanit: yazi(ARA.engelliwc), sor: SAY_TUR }); }
    // su ve bacalar
    { const g = 'Su deposu ve bacalar', h = o.yukseklik || 0; let v = o.tur === 'umumi' ? E.depoUmumi : konut ? (B > E.depoBolum ? E.depoKonut + E.depoEk * (B - E.depoBolum) : B > 0 ? E.depoKonut : 0) : o.tur === 'diger' ? E.depoDiger : 0; if (h > E.yuksek) v = Math.max(v, E.depoUmumi); if (h > E.cokYuksek) v = Math.max(v, E.depoCokYuksek);
      ek(g, 'depo', 'Su deposu', true, v ? (konut && !(o.bolum > 0) && B > 0 ? `Aracın saydığı ${B} bağımsız bölüme göre en az ${f(v)} m³.` : `Bu bina için en az ${f(v)} m³.`) : '', { kanit: yazi(ARA.depo), not: ['Konutta 10 bağımsız bölüme kadar 3 m³, sonraki her bölüm için 0,5 m³ daha; umumi ve yüksek binada en az 15 m³, öbürlerinde 5 m³.', !v ? (o.tur ? SAY_BOL : SAY_TUR) : ''] });
      ek(g, 'hidrofor', 'Hidrofor', true, 'Su depodan katlara kendiliğinden akmıyorsa zorunludur.', { kanit: yazi(ARA.hidrofor) });
      if (o.tur !== 'umumi') ek(g, 'aspirator', 'Mutfak aspiratör bacası', konut || oda.mutfak ? true : null, 'Her dairenin mutfağında en az bir tane istenir.', { kanit: yazi(ARA.aspirator), sor: SAY_TUR });
      ek(g, 'hava', 'Banyo ve tuvalette hava bacası ya da mekanik havalandırma', true, '', { gorundu: oda.saft > 0 || oda.havabosluk > 0, kanit: oda.saft || oda.havabosluk ? '' : yazi(ARA.hava) });
      ek(g, 'duman', 'Duman bacası', true, 'Kaloriferli konutta oturma ya da yatak odalarından en az birinde, sobalı konutta her odada; sıcak su tesisatı olmayan banyo ve mutfakta da istenir.', { kanit: yazi(ARA.duman) }); }
    // ortak yerler
    { const g = 'Ortak yerler ve parsel', kati = o.yakit === 'kati', n = kati ? E.kapiciKati : E.kapici, ger = konut ? bol(n + 1) : o.tur ? false : null, iki = kati ? E.kapiciKati2 : E.kapici2;
      ek(g, 'kapici', 'Kapıcı dairesi', ger, `Bağımsız bölüm sayısı ${n}’tan çoksa bir, ${iki}’den çoksa iki tane zorunludur.`, { kanit: yazi(ARA.kapici), sor: o.tur ? SAY_BOL : SAY_TUR });
      ek(g, 'atik', 'Atık ayrıştırma bacası yeri', ger, 'Kapıcı dairesi zorunlu olan konutta yeri ayrılır.', { kanit: yazi(ARA.atik), sor: o.tur ? SAY_BOL : SAY_TUR });
      if (!konut) ek(g, 'bekci', 'Bekçi odası', o.tur === 'umumi' && o.alan > E.bekciAlan ? true : null, 'İşyeri ve büro binasında inşaat alanı 2.000 m²’den çoksa zorunludur.', { kanit: yazi(ARA.bekci) });
      ek(g, 'siginak', 'Sığınak', konut && o.tur === 'konut' ? bol(E.siginak) : null, 'Yalnız konut olan binada 10’dan az bağımsız bölüm varsa aranmaz.', { gorundu: oda.siginak > 0, kanit: oda.siginak ? '' : yazi(ARA.siginak), sor: o.tur === 'konut' ? SAY_BOL : '' });
      ek(g, 'otopark', 'Otopark', true, 'Yönetmelikteki istisnalar dışında parselinde karşılanır; kaç araçlık olacağı yönetmeliğin ek tablosuna göre bulunur.', { gorundu: oda.otopark > 0, kanit: oda.otopark ? '' : yazi(ARA.otopark) });
      ek(g, 'sarj', 'Elektrikli araç şarj yeri', null, 'Zorunlu otopark 20 ve üstüyse en az %5’i, birden az olmamak üzere şarj üniteli yapılır.', { kanit: yazi(ARA.sarj) });
      ek(g, 'yagmur', 'Yağmur suyu toplama deposu', null, 'Parsel 2.000 m²’den ya da çatı 1.000 m²’den büyükse ve depo ihtiyacı 7 m³’ü geçiyorsa zorunludur.', { kanit: yazi(ARA.yagmur), not: o.catiAlan > E.yagmurCati ? `Araç çatıyı ${f(o.catiAlan)} m² ölçtü.` : '' }); }
    const KES = new Set(); for (const q of Y) { const m = /\b([A-Z0-9]{1,2}) ?[-–/] ?([A-Z0-9]{1,2})\b.{0,4}KESIT|KESIT.{0,4}\b([A-Z0-9]{1,2}) ?[-–/] ?([A-Z0-9]{1,2})\b/.exec(q.n); if (m) KES.add((m[1] || m[3]) + '-' + (m[2] || m[4])); }
    const pafta = PAFTA.map(([ad, rx], i) => { const k = rx ? yazi(rx) : ''; const var_ = !rx ? o.planN > 0 : /kesit/.test(ad) ? KES.size > 1 || !!yazi(/KESITLER/) : /Çatı/.test(ad) ? !!k || !!o.catiVar : !!k; return { ad, durum: var_ ? 'var' : 'kontrol', kanit: /kesit/.test(ad) && KES.size ? [...KES].join(', ') : var_ && k ? k : '' }; });
    return { L, pafta, dayanakPafta: (V.M.pafta || []).map(m => ({ ad: V.K[m.k].ad, url: V.K[m.k].url, madde: m.madde })), SON: V.SON };
  }
  const api = { hesapla, nr, ARA }; root.MetrajYasal = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
