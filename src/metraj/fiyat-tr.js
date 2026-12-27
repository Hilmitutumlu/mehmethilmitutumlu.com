/* Türkiye: ortalama birim fiyatlar, işçilik payları ve takribi bütçe oranları.
   Fiyatlar: Çevre, Şehircilik ve İklim Değişikliği Bakanlığı "2026 Aralık ayı güncel birim fiyat listesi" (KDV hariç, %25 yüklenici kârı ve genel gider dahil).
   İşçilik payı: aynı Bakanlığın 2026 genel fiyat analizlerinde 10.100 ile başlayan işçilik satırları / malzeme + işçilik tutarı.
   Yeni ay çıkınca yalnız P tablosu ve DONEM değişir. */
(function (root) {
  const DONEM = 'Aralık 2026', KAYNAK = 'Çevre, Şehircilik ve İklim Değişikliği Bakanlığı Aralık 2026 birim fiyat listesi', KAR = 0.25;
  // poz: [birim fiyat TL (kâr dahil), işçilik payı %, kısa ad]
  const P = {
    '15.150.1005': [4365.25, 4, 'hazır beton C25/30'], '15.150.1006': [4519.31, 4, 'hazır beton C30/37, pompalı'],
    '15.150.1003': [4057.11, 4, 'hazır beton C16/20, pompalı'], '15.150.1004': [4211.19, 4, 'hazır beton C20/25, pompalı'], '15.150.1007': [4750.41, 4, 'hazır beton C35/45, pompalı'], '15.150.1008': [4904.48, 4, 'hazır beton C40/50, pompalı'], '15.150.1009': [5058.54, 4, 'hazır beton C45/55, pompalı'], '15.150.1010': [5212.60, 4, 'hazır beton C50/60, pompalı'],
    '15.160.1003': [58166.53, 31, 'nervürlü demir Ø8–Ø12, işçiliği dahil'], '15.160.1004': [55970.48, 27, 'nervürlü demir Ø14–Ø28, işçiliği dahil'],
    '15.180.1003': [1260.80, 91, 'plywood kalıp'], '15.185.1005': [157.46, 73, 'kalıp iskelesi (m³)'],
    '15.220.1011': [885.10, 74, '8,5 cm tuğla duvar'], '15.220.1012': [912.04, 73, '10 cm tuğla duvar'], '15.220.1013': [946.31, 71, '12 cm tuğla duvar'], '15.220.1014': [976.88, 70, '13,5 cm tuğla duvar'], '15.220.1015': [1111.06, 63, '19 cm tuğla duvar'], '15.220.1016': [1194.49, 62, '20 cm tuğla duvar'], '15.220.1018': [1342.96, 57, '25 cm tuğla duvar'],
    '15.225.1004': [886.14, 56, '10 cm gazbeton duvar'], '15.225.1006': [1045.48, 50, '13,5 cm gazbeton duvar'], '15.225.1007': [1111.46, 47, '15 cm gazbeton duvar'], '15.225.1008': [1224.16, 44, '17,5 cm gazbeton duvar'], '15.225.1010': [1352.63, 42, '20 cm gazbeton duvar'], '15.225.1012': [1577.98, 38, '25 cm gazbeton duvar'], '15.225.1014': [1811.24, 36, '30 cm gazbeton duvar'],
    '15.230.1002': [675.10, 74, '10 cm bims duvar'], '15.230.1003': [755.90, 69, '13,5 cm bims duvar'], '15.230.1004': [794.93, 67, '15 cm bims duvar'], '15.230.1005': [854.84, 64, '17,5 cm bims duvar'], '15.230.1006': [898.69, 62, '19 cm bims duvar'], '15.230.1007': [1050.40, 58, '25 cm bims duvar'], '15.230.1008': [1165.69, 56, '30 cm bims duvar'],
    '15.250.1011': [411.66, 77, 'tesviye tabakası'], '15.250.1111': [551.19, 82, '2,5 cm şap'], '15.255.1002': [1104.19, 34, 'iki kat bitümlü su yalıtımı'], '15.270.1006': [689.83, 68, 'çimento esaslı su yalıtımı'],
    '15.275.1111': [914.39, 90, 'dış cephe sıvası'], '15.280.1012': [570.11, 77, 'tavan alçı sıvası'], '15.280.1013': [613.16, 71, 'duvar alçı sıvası'], '15.540.1523': [221.91, 82, 'iki kat iç cephe boyası'], '15.540.1515': [318.46, 100, 'kireç badana'], '15.540.1601': [438.96, 86, 'dış cephe boyası'], '15.540.1621': [469.31, 80, 'yalıtım üstüne dış cephe boyası'],
    '15.375.1053': [870.83, 51, 'yer seramiği'], '15.380.1055': [866.44, 57, 'duvar seramiği'], '15.385.1028': [1110.08, 40, 'porselen karo'], '15.490.1002': [729.19, 26, 'laminat parke, süpürgeliği dahil'], '15.485.1001': [2109.26, 12, 'lamine parke, süpürgeliği dahil'], '15.491.1001': [801.33, 24, 'vinil (SPC) kaplama, süpürgeliği dahil'], '15.190.1014': [1896.20, 30, 'epoksi zemin'],
    '15.410.1011': [2650.23, 64, 'mermer döşeme'], '15.410.1411': [4494.41, 74, 'mermer denizlik (m²)'], '15.495.1001': [171.63, 36, 'ahşap süpürgelik'],
    '15.341.1003': [1460.69, 74, '8 cm mantolama'], '15.341.4005': [579.74, 21, 'çatı arasına 16 cm cam yünü'], '15.300.1002': [1897.56, 41, 'ahşap oturtma çatı'], '15.305.1003': [1285.64, 60, 'kiremit örtü'], '15.330.1003': [365.93, 65, 'kiremit altı su yalıtım örtüsü'], '15.305.1005': [669.80, 19, 'mahya kiremidi'], '15.305.1215': [571.51, 22, 'çatı deresi'], '15.315.1005': [543.01, 36, 'yağmur oluğu'],
    '15.455.1002': [378.23, 21, 'PVC doğrama (kg)'], '15.470.1014': [2140.40, 21, 'çift cam'], '15.510.1001': [2811.19, 28, 'iç kapı kasası ve pervazı (m²)'], '15.510.1103': [3929.14, 16, 'laminat kapı kanadı (m²)'],
    '15.530.1901': [1512.59, 81, 'alçı levha asma tavan'], '15.535.1001': [1347.71, 32, 'metal asma tavan']
  };
  // takribi oranlar: binalarda imalat yüzdeleri cetveli (4–8 katlı: elektrik 5, sıhhi 7 + kalorifer 8, müteferrik işler 7)
  const ORAN = { kazi: 4, tesisat: 15, elektrik: 5, kucuk: 7, proje: 5, baglanti: 3, beklenmeyen: 10, kdv: 20 };
  // m² başına taşıyıcı sistem kabulü (temel dahil, konut)
  const KARKAS = { beton: 0.42, demir: 45, kalip: 2.8 };
  // 2026 yapı yaklaşık birim maliyetleri (Resmî Gazete 3.2.2026, 33157), TL/m², KDV hariç; ARTIS: aynı pozların Ocak → Aralık 2026 ortanca artışı
  const M2 = { 'III-A': 19800, 'III-B': 21050, 'III-C': 23400, 'IV-A': 26450, 'IV-B': 33900 }, ARTIS = 1.23;
  const duz = s => String(s || '').toLocaleUpperCase('tr').replace(/İ/g, 'I').replace(/Ş/g, 'S').replace(/Ğ/g, 'G').replace(/Ü/g, 'U').replace(/Ö/g, 'O').replace(/Ç/g, 'C').replace(/\s+/g, ' ').trim();
  const LISTE = { tugla: [[0.085, 1011], [0.10, 1012], [0.12, 1013], [0.135, 1014], [0.19, 1015], [0.20, 1016], [0.25, 1018]].map(q => [q[0], '15.220.' + q[1]]), gazbeton: [[0.10, 1004], [0.135, 1006], [0.15, 1007], [0.175, 1008], [0.20, 1010], [0.25, 1012], [0.30, 1014]].map(q => [q[0], '15.225.' + q[1]]), bims: [[0.10, 1002], [0.135, 1003], [0.15, 1004], [0.175, 1005], [0.19, 1006], [0.25, 1007], [0.30, 1008]].map(q => [q[0], '15.230.' + q[1]]) };
  /** Bileşik fiyat: [[poz, kat sayısı], …] → bir birimin fiyatı, işçilik payı ve açıklaması */
  function topla(birim, L, ad) {
    let f = 0, i = 0; for (const [k, c] of L) { f += P[k][0] * c; i += P[k][0] * c * P[k][1] / 100; }
    const kat = c => Math.abs(c - 1) < 1e-9 ? '' : c.toLocaleString('tr-TR', { maximumFractionDigits: 2 }) + ' × ';
    return { birim, fiyat: Math.round(f * 100) / 100, isc: f ? i / f : 0, liste: L, poz: L.map(q => q[0]).join(' + '), ad: ad || L.map(q => kat(q[1]) + P[q[0]][2]).join(' + ') };
  }
  const SAP = ['15.250.1111', 1];
  // mahal listesindeki kaplama adından fiyat; tanınmayan ad ortalama kaplama sayılır
  function kaplama(tur, ad) {
    const n = duz(ad), S = (b, L) => topla(b, L);
    if (tur === 'doseme') {
      if (/PORSELEN|GRANIT SER/.test(n)) return S('m²', [SAP, ['15.385.1028', 1]]);
      if (/SERAMIK|KARO|FAYANS/.test(n)) return S('m²', [SAP, ['15.375.1053', 1]]);
      if (/LAMINE/.test(n)) return S('m²', [SAP, ['15.485.1001', 1]]);
      if (/LAMIN|PARKE|AHSAP/.test(n)) return S('m²', [SAP, ['15.490.1002', 1]]);
      if (/MERMER|GRANIT|TRAVERTEN|DOGAL TAS/.test(n)) return S('m²', [['15.410.1011', 1]]);
      if (/PVC|VINIL|SPC/.test(n)) return S('m²', [SAP, ['15.491.1001', 1]]);
      if (/EPOKSI/.test(n)) return S('m²', [['15.190.1014', 1]]);
      if (/TESVIYE/.test(n)) return S('m²', [['15.250.1011', 1]]);
      if (/SAP\b/.test(n)) return S('m²', [SAP]);
      if (/BETON/.test(n)) return S('m²', [['15.150.1005', 0.12]]);
    } else if (tur === 'duvar') {
      if (/SERAMIK|FAYANS|PORSELEN|KARO/.test(n)) return S('m²', [['15.380.1055', 1]]);
      if (/BADANA|KIREC/.test(n)) return S('m²', [['15.540.1515', 1]]);
      if (/BOYA|SIVA|ALCI/.test(n)) return S('m²', [['15.540.1523', 1]]);
    } else if (tur === 'tavan') {
      if (/METAL|ALUMINYUM|ALIMINYUM/.test(n)) return S('m²', [['15.535.1001', 1]]);
      if (/ASMA|ALCIPAN|ALCI PAN|ALCI LEV/.test(n)) return S('m²', [['15.530.1901', 1], ['15.540.1523', 1]]);
      if (/BADANA|KIREC/.test(n)) return S('m²', [['15.280.1012', 1], ['15.540.1515', 1]]);
      if (/BOYA|SIVA|ALCI/.test(n)) return S('m²', [['15.280.1012', 1], ['15.540.1523', 1]]);
    } else if (tur === 'supurgelik') {
      if (/LAMIN|PARKE|PVC|VINIL|SPC/.test(n)) return { yok: 'parke fiyatının içinde' };
      if (/SAP\b|BETON|EPOKSI/.test(n)) return { yok: 'bu döşemede süpürgelik yapılmaz' };
      return S('mtül', [['15.495.1001', 1]]);
    }
    return null;
  }
  function duvarFiyat(t, mat) {
    const n = duz(mat); if (/ALCIPAN|BOLME/.test(n)) return null;
    const L = /GAZBETON/.test(n) ? LISTE.gazbeton : /BIMS|BRIKET/.test(n) ? LISTE.bims : LISTE.tugla, son = L[L.length - 1];
    if (t > son[0] + 0.03) return topla('m²', [[son[1], Math.round(100 * (0.4 + 0.6 * t / son[0])) / 100]]);
    return topla('m²', [[L.slice().sort((a, b) => Math.abs(a[0] - t) - Math.abs(b[0] - t))[0][1], 1]]);
  }
  /**
   * Bir maliyet kaleminin ortalama fiyatı.
   * it: { src, kalem, key, tur, tip, t, mat }, c: { zemin: { parke, seramik, sap } (paylar), mahal: { doseme, duvar, tavan, supurgelik }, H }
   * Döner: { birim, fiyat, isc, poz, ad } | { yok: 'neden' } | null (fiyatı bilinmiyor)
   */
  function fiyat(it, c) {
    c = c || {}; const m = c.mahal || {}, z = c.zemin || { parke: 0.6, seramik: 0.4, sap: 0 }, k = it.kalem;
    if (it.src === 'Oda kalemleri') {
      if (/^Zemin alanı/.test(k)) { if (m.doseme) return { yok: 'döşeme tipleri aşağıdaki mahal listesinde' }; const L = [SAP], a = ['şap']; if (z.parke > 0.005) { L.push(['15.490.1002', z.parke]); a.push(`alanın %${Math.round(100 * z.parke)} kadarı laminat parke`); } if (z.seramik > 0.005) { L.push(['15.375.1053', z.seramik]); a.push(`%${Math.round(100 * z.seramik)} kadarı seramik`); } return topla('m²', L, a.join(', ')); }
      if (/^Tavan alanı/.test(k)) return m.tavan ? { yok: 'tavan tipleri aşağıdaki mahal listesinde' } : topla('m²', [['15.280.1012', 1], ['15.540.1523', 1]]);
      if (/^Duvar sıvası/.test(k)) return topla('m²', [['15.280.1013', 1]]);
      if (/^Duvar boyası/.test(k)) return m.duvar ? { yok: 'duvar tipleri aşağıdaki mahal listesinde' } : topla('m²', [['15.540.1523', 1]]);
      if (/^Duvar seramiği/.test(k)) return m.duvar ? { yok: 'duvar tipleri aşağıdaki mahal listesinde' } : topla('m²', [['15.380.1055', 1]]);
      if (/^Su yalıtımı/.test(k)) return topla('m²', [['15.270.1006', 1]]);
      if (/^Süpürgelik, merdiven/.test(k)) return topla('mtül', [['15.495.1001', 1]]);
      if (/^Süpürgelik/.test(k)) { if (m.supurgelik) return { yok: 'süpürgelik aşağıdaki mahal listesinde' }; const s = z.seramik; return s > 0.05 ? topla('mtül', [['15.495.1001', Math.round(s * 100) / 100]], `ahşap süpürgelik, boyun %${Math.round(100 * s)} kadarı (parkenin süpürgeliği kendi fiyatında)`) : { yok: 'parke fiyatının içinde' }; }
      if (/^Dış sıva/.test(k)) return topla('m²', [['15.275.1111', 1]]);
      if (/^Dış cephe boyası/.test(k)) return topla('m²', [['15.540.1601', 1]]);
      if (/^Denizlik/.test(k)) return topla('mtül', [['15.410.1411', 0.3]], '30 cm enli mermer denizlik');
      if (/^Oda çevresi|^Kapısız|boşluğu|kuyusu|^Şaft|^Hava/.test(k)) return { yok: 'ölçü bilgisi, ayrı iş değil' };
      if (/^Çıplak beton/.test(k)) return { yok: 'çıplak beton, kaplama yapılmaz' };
      if (/^Giriş saçağı üstü/.test(k)) return topla('m²', [['15.255.1002', 1]]);
      return null;
    }
    if (it.src === 'Mahal listesi') {
      if (!m[it.tur]) return { yok: 'oda kalemlerinin içinde' };
      return kaplama(it.tur, it.tip) || (it.tur === 'doseme' ? Object.assign(topla('m²', [SAP, ['15.375.1053', 1]]), { tahmin: true }) : it.tur === 'tavan' ? Object.assign(topla('m²', [['15.280.1012', 1], ['15.540.1523', 1]]), { tahmin: true }) : it.tur === 'duvar' ? Object.assign(topla('m²', [['15.540.1523', 1]]), { tahmin: true }) : null);
    }
    if (it.src === 'Kalıp planı') {
      if (/betonu$/.test(k)) { const z = c.beton && P[c.beton.poz]; return topla('m³', [[z ? c.beton.poz : '15.150.1006', 1]], z ? `${z[2]} (sınıf çizimden)` : 'hazır beton C30/37, pompalı (çizimde sınıf okunamadı)'); }
      if (/kalıbı$/.test(k)) return topla('m²', /^Döşeme/.test(k) ? [['15.180.1003', 1], ['15.185.1005', c.H > 2 && c.H < 6 ? Math.round(c.H * 100) / 100 : 3]] : [['15.180.1003', 1]], /^Döşeme/.test(k) ? 'plywood kalıp ve altındaki iskele' : '');
      return null;
    }
    if (it.src === 'Donatı') return topla('ton', [[/Ø8/.test(k) ? '15.160.1003' : '15.160.1004', 1]]);
    if (it.src === 'Duvar örgüsü') return duvarFiyat(it.t, it.mat);
    if (it.src === 'Dış cephe') return topla('m²', [['15.341.1003', 1], ['15.540.1621', 1]]);
    if (it.src === 'Çatı') {
      if (/^Çatı plan alanı/.test(k)) return topla('m²', [['15.300.1002', 1], ['15.341.4005', 1]]);
      if (/^Dik çatıda iskelet eki/.test(k)) return topla('m²', [['15.300.1002', 1]]);
      if (/^Eğimli çatı yüzeyi/.test(k)) return topla('m²', [['15.305.1003', 1], ['15.330.1003', 1]]);
      if (/mahya/i.test(k)) return topla('mtül', [['15.305.1005', 1]]);
      if (/^Dere/.test(k)) return topla('mtül', [['15.305.1215', 1]]);
      if (/oluğu/.test(k)) return topla('mtül', [['15.315.1005', 1]]);
      if (/^Teras|^Düz çatı/.test(k)) return topla('m²', [['15.255.1002', 1], ['15.250.1111', 1]]);
      return null;
    }
    if (it.src === 'Doğrama') {
      // kodu P ile başlayan ya da çok geniş "kapı" camlı doğramadır (balkon kapısı, sürme)
      if (/^Pencere/.test(k) || (/^Kapı/.test(k) && (/^P/i.test(it.kod || '') || it.en > 1.35))) return topla('m²', [['15.455.1002', 13], ['15.470.1014', 0.75]], 'm² başına 13 kg PVC doğrama ve 0,75 m² çift cam');
      if (/^Kapı/.test(k)) return topla('m²', [['15.510.1103', 0.85], ['15.510.1001', 1.05]], 'laminat iç kapı, kasası ve pervazıyla');
      return null;
    }
    return null;
  }
  /** Bakanlığın yapı sınıfı (konut kabulü): kat sayısı, yapı yüksekliği ve alandan */
  function sinif(g) { const h = g.yukseklik || (g.kat || 1) * 3; if (g.daire > 0 && g.daire <= 2 && g.kat <= 3) return g.alan < 200 ? 'III-B' : g.alan < 500 ? 'III-C' : 'IV-B'; return h > 51.5 ? 'IV-B' : h > 30.5 ? 'IV-A' : h > 21.5 ? 'III-C' : g.kat > 3 ? 'III-B' : 'III-A'; }
  /** Yapı denetim hizmet bedeli oranı (4708 sayılı Kanun madde 1 ve 5) */
  function denetim(g) { return g.alan <= 200 && g.kat <= 2 ? 0 : g.alan <= 1000 ? 1.75 : g.alan <= 50000 ? 1.5 : 1.25; }
  /** Asansör: 35.710.11xx, 630 kg, Ocak 2026 fiyatı; 4 duraklı 1.245.600 TL, her ek durak yaklaşık 50.000 TL */
  const asansor = durak => 1245600 + 50000 * (Math.max(2, durak) - 4);
  const karkasM2 = H => topla('m²', [['15.150.1006', KARKAS.beton], ['15.160.1003', KARKAS.demir * 0.45 / 1000], ['15.160.1004', KARKAS.demir * 0.55 / 1000], ['15.180.1003', KARKAS.kalip], ['15.185.1005', H > 2 && H < 6 ? H : 3]]);
  /**
   * Takribi bütçe. g: { cizim, cizimIsc, ince (odalardan çıkan işler var mı), statik, demirVar, beton, alan, taban, kat, H, asansor: { adet, durak }, catiVar, daire }, o: elle değiştirilen değerler
   * Döner: { yontem: 'cizim' | 'm2', bina, satir: [{ k, ad, deger, birim, tutar, not }], ek: […], ara, kdv, toplam, malzeme, iscilik, yuklenici, m2, sinif, m2Resmi }
   */
  function butce(g, o) {
    o = o || {}; const v = (k, d) => o[k] >= 0 ? o[k] : d, satir = [], ek = [], A = v('alan', g.alan || 0); g = Object.assign({}, g, { alan: A });
    const s = sinif(g), m2Resmi = M2[s], m2 = v('m2', Math.round(m2Resmi * ARTIS / 100) * 100); let bina = 0, isc = 0, yontem = 'cizim';
    if (g.ince && g.cizim > 0) {
      satir.push({ k: 'cizim', ad: 'Çizimden ölçülen işler', tutar: g.cizim }); bina = g.cizim; isc = g.cizimIsc;
      if (!g.statik && A > 0) { const K = karkasM2(g.H), f = v('karkas', Math.round(K.fiyat / 10) * 10), t = f * A; satir.push({ k: 'karkas', ad: 'Taşıyıcı sistem: temel, kolon, kiriş, döşeme', deger: f, birim: 'TL/m²', tutar: t }); bina += t; isc += t * K.isc; }
      else if (g.statik && !g.demirVar && g.beton > 0) { const kg = v('demirKg', 100), t = g.beton * kg / 1000 * (P['15.160.1003'][0] * 0.45 + P['15.160.1004'][0] * 0.55); satir.push({ k: 'demirKg', ad: 'Demir, beton hacminden', deger: kg, birim: 'kg/m³', tutar: t }); bina += t; isc += t * 0.29; }
      if (!g.catiVar && g.taban > 0) { const K = topla('m²', [['15.300.1002', 1], ['15.305.1003', 1.15], ['15.330.1003', 1.15], ['15.341.4005', 1]]), f = v('cati', Math.round(K.fiyat / 10) * 10), t = f * g.taban; satir.push({ k: 'cati', ad: 'Çatı, taban alanından', deger: f, birim: 'TL/m²', tutar: t }); bina += t; isc += t * K.isc; }
      const as = g.asansor || { adet: 0 }, asn = v('asansor', as.adet), asf = asansor(as.durak || g.kat || 4);
      const R = ['kazi', 'tesisat', 'elektrik', 'kucuk'].map(k => [k, v(k, ORAN[k])]), pay = Math.min(85, R.reduce((t, q) => t + q[1], 0)), T = bina / (1 - pay / 100);
      const ad = { kazi: 'Kazı, dolgu, grobeton, temel yalıtımı', tesisat: 'Su, atık su, ısıtma ve doğalgaz tesisatı', elektrik: 'Elektrik tesisatı', kucuk: 'Mutfak dolabı, merdiven, korkuluk ve küçük işler' };
      for (const [k, r] of R) satir.push({ k, ad: ad[k], deger: r, birim: '%', tutar: T * r / 100 }); isc += (T - bina) * 0.4; bina = T;
      if (asn > 0) { satir.push({ k: 'asansor', ad: 'Asansör', deger: asn, birim: 'adet', tutar: asn * asf }); bina += asn * asf; isc += asn * asf * 0.1; }
    } else if (A > 0) { yontem = 'm2'; bina = A * m2; satir.push({ k: 'm2', ad: 'Binanın tamamı, m² maliyetinden', deger: m2, birim: 'TL/m²', tutar: bina }); isc = bina * 0.4; }
    else return { yontem: 'alan', satir, ek, bina: 0, toplam: 0 };
    const E = [['proje', 'Projeler, zemin etüdü, ruhsat ve iskân giderleri', ORAN.proje], ['denetim', 'Yapı denetim', denetim(g)], ['baglanti', 'Elektrik, su, doğalgaz bağlantısı ve çevre düzeni', ORAN.baglanti], ['beklenmeyen', 'Beklenmeyen giderler', ORAN.beklenmeyen]];
    let ekT = 0; for (const [k, a, d] of E) { const r = v(k, d), t = bina * r / 100; ek.push({ k, ad: a, deger: r, birim: '%', tutar: t }); ekT += t; }
    const kd = v('kdv', ORAN.kdv), ara = bina + ekT, kdv = ara * kd / 100;
    const yuk = bina * KAR / (1 + KAR), isl = isc / (1 + KAR);
    return { yontem, satir, ek, bina, ekT, ara, kdvOran: kd, kdv, toplam: ara + kdv, iscilik: isl, yuklenici: yuk, malzeme: bina - yuk - isl, alan: A, m2: A > 0 ? (ara + kdv) / A : 0, sinif: s, m2Resmi, m2Guncel: Math.round(m2Resmi * ARTIS / 100) * 100, resmi: A * Math.round(m2Resmi * ARTIS / 100) * 100 };
  }
  const api = { DONEM, KAYNAK, KAR, P, ORAN, KARKAS, M2, ARTIS, fiyat, kaplama, butce, topla, karkasM2, sinif, denetim };
  root.MetrajFiyat = root.MetrajFiyat || {}; root.MetrajFiyat.tr = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
