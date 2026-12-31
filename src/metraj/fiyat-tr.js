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
    '15.455.1002': [378.23, 21, 'PVC doğrama (kg)'], '15.470.1014': [2140.40, 21, 'çift cam'], '15.460.1010': [646.14, 21, 'ısı yalıtımlı alüminyum doğrama (kg)'], '15.550.1001': [226.64, 35, 'profil ve sacdan metal kapı (kg)'], '15.550.1002': [269.29, 35, 'sac kapı kasası (kg)'], '15.510.1001': [2811.19, 28, 'iç kapı kasası ve pervazı (m²)'], '15.510.1103': [3929.14, 16, 'laminat kapı kanadı (m²)'],
    '15.530.1901': [1512.59, 81, 'alçı levha asma tavan'], '15.535.1001': [1347.71, 32, 'metal asma tavan']
  };
  /* Beklenen piyasa fiyatı = poz fiyatı × katsayı. Katsayılar Kasım ve Aralık 2026'da yayımlanmış firma ve taşeron fiyatlarından, işin türüne göre ayrı ayrı çıkarıldı (KDV hariç).
     Kapsam poz fiyatıyla aynıdır: yüklenici kârı ve genel gider içindedir. Malzemeli firma teklifinin kârı kendi içinde sayılır; malzeme ve taşeron işçiliği ayrı bulunduysa toplamına %25 eklenir.
     Listede olmayan pozun güvenilir piyasa fiyatı bulunamadı; orada poz fiyatı kullanılır. tahmin: kaynağı az ya da kaynakları birbirini tutmuyor.
     [anahtar, ad, pozlar, katsayı, aralık, endeks serisi, tahmin, dayanak] */
  const PIYASA = [
    ['beton', 'Hazır beton', ['15.150.'], 1, '0,95–1,05', 'toplam', 0, 'C30/37 mikserle 3.100–3.600 TL/m³, pompası 150–300 TL'],
    ['demir', 'Betonarme demiri', ['15.160.'], 1, '0,85–1,05', 'toplam', 1, 'demir 30.950–32.600 TL/ton, poztaki malzemeyle aynı; işçiliğine ayrı fiyat bulunamadı'],
    ['kalip', 'Kalıp', ['15.180.1003'], 0.72, '0,65–0,85', 'iscilik', 0, 'kalıp ve demir işçiliği inşaat m² başına 1.750–2.400 TL'],
    ['tugla', 'Tuğla duvar', ['15.220.'], 0.95, '0,75–1,10', 'toplam', 0, 'işçilik 350–600 TL/m², tuğla m² başına 185–310 TL'],
    ['blok', 'Gazbeton ve bims duvar', ['15.225.', '15.230.'], 1, '0,85–1,10', 'toplam', 0, 'işçilik 400–600 TL/m², gazbeton 250–500 TL/m²'],
    ['sap', 'Şap ve tesviye', ['15.250.'], 0.55, '0,40–0,70', 'toplam', 0, 'makineli şap işçiliği 65–170 TL/m², şap betonu 2.950 TL/m³'],
    ['membran', 'İki kat bitümlü su yalıtımı', ['15.255.1002'], 0.65, '0,40–0,85', 'toplam', 0, 'malzemeli 550–1.100 TL/m²'],
    ['suyalitim', 'Islak hacim su yalıtımı', ['15.270.1006'], 0.8, '0,55–1,00', 'toplam', 0, 'malzemeli 350–715 TL/m²'],
    ['dissiva', 'Dış cephe sıvası', ['15.275.1111'], 0.85, '0,70–1,00', 'toplam', 0, 'iskeleli ve malzemeli 520–750 TL/m²'],
    ['alcisiva', 'Alçı sıva', ['15.280.'], 0.8, '0,65–1,00', 'toplam', 0, 'malzemeli 320–440 TL/m², başka bir listede 600–760 TL/m²'],
    ['icboya', 'İç cephe boyası', ['15.540.1523'], 0.95, '0,70–1,15', 'toplam', 1, 'işçilik 80–180 TL/m²'],
    ['disboya', 'Dış cephe boyası', ['15.540.1601'], 0.9, '0,50–1,10', 'toplam', 1, 'malzemeli 180–600 TL/m²'],
    ['mantolama', 'Mantolama, boyasıyla', ['15.341.1003', '15.540.1621'], 0.65, '0,50–0,85', 'toplam', 0, '8 cm köpük levha, iskelesi ve boyasıyla 780–1.800 TL/m²'],
    ['yerser', 'Yer seramiği', ['15.375.1053'], 1.2, '1,00–1,30', 'toplam', 0, 'malzemeli 1.100 TL/m²; yalnız işçilik 300–700 TL/m²'],
    ['duvarser', 'Duvar seramiği', ['15.380.1055'], 1.35, '1,15–1,45', 'toplam', 0, 'malzemeli 1.200 TL/m²; yalnız işçilik 500–700 TL/m²'],
    ['porselen', 'Porselen karo', ['15.385.1028'], 1.7, '1,40–1,90', 'toplam', 1, 'malzemeli 1.900 TL/m²'],
    ['laminat', 'Laminat parke', ['15.490.1002'], 0.85, '0,70–1,00', 'toplam', 0, 'montajlı 590–750 TL/m²'],
    ['denizlik', 'Mermer denizlik', ['15.410.1411'], 0.75, '0,55–1,00', 'toplam', 1, 'malzemeli, metresi 750–1.200 TL'],
    ['cati', 'Ahşap çatı ve kiremit', ['15.300.1002', '15.305.'], 0.85, '0,40–1,30', 'toplam', 1, 'kiremidiyle 1.050–6.300 TL/m²; kaynaklar birbirini tutmuyor'],
    ['catiortu', 'Kiremit altı örtü', ['15.330.1003'], 0.55, '0,45–0,75', 'toplam', 1, 'örtü 76–132 TL/m², işçiliği ayrı'],
    ['catiyun', 'Çatı arası cam yünü', ['15.341.4005'], 0.55, '0,40–0,80', 'toplam', 1, '10 cm cam yünü yaklaşık 75 TL/m²'],
    ['oluk', 'Yağmur oluğu', ['15.315.1005'], 1, '0,80–1,60', 'toplam', 0, 'malzemeli, metresi 450–1.250 TL'],
    ['pvc', 'PVC pencere ve balkon kapısı', ['15.455.1002', '15.470.1014'], 0.75, '0,60–1,00', 'toplam', 0, '70 mm profil, çift cam, montajlı 3.560–4.890 TL/m²'],
    ['alu', 'Alüminyum doğrama ve cam cephe', ['15.460.1010'], 0.75, '0,50–0,95', 'toplam', 0, 'ısı yalıtımlı 4.000–8.000 TL/m²'],
    ['celikkapi', 'Çelik giriş kapısı', ['celik'], 0.75, '0,55–1,20', 'toplam', 0, 'daire kapısı montajlı 12.000–28.000 TL'],
    ['ickapi', 'İç kapı', ['15.510.'], 0.6, '0,50–0,75', 'toplam', 0, 'kasası, pervazı ve montajıyla adedi 8.200–11.250 TL, KDV dahil'],
    ['asma', 'Alçı levha asma tavan', ['15.530.1901'], 0.66, '0,45–0,75', 'toplam', 0, 'malzemeli 550–900 TL/m²']
  ].map(q => ({ k: q[0], ad: q[1], poz: q[2], kat: q[3], aralik: q[4], seri: q[5], tahmin: !!q[6], not: q[7] })), PIYASA_AY = '2026-12';
  /* Piyasa fiyatları TÜİK inşaat maliyet endeksine (bina inşaatı, 2015=100) bağlıdır: kalıp işçilik endeksine, öbürleri toplam endekse. Yeni ay yayımlanınca aşağıya eklenir;
     yayımlanmamış aylar son yıllık artışın aylık payıyla yürütülür, son yayımlanan aydan en çok 14 ay ileri gidilir. Fiyat böylece her ay kendiliğinden artar. */
  const ENDEKS = { toplam: { '2026-10': 2533.40 }, iscilik: { '2026-10': 3020.72 }, yillik: { toplam: 30.09, iscilik: 30.06 } }, aySay = a => +a.slice(0, 4) * 12 + +a.slice(5, 7);
  function endeks(seri, ay) { const S = ENDEKS[seri]; if (S[ay]) return S[ay]; const L = Object.keys(S).sort(), son = L.filter(a => a <= ay).pop() || L[0]; return S[son] * Math.pow(1 + ENDEKS.yillik[seri] / 100, Math.min(14, aySay(ay) - aySay(son)) / 12); }
  /** Piyasa fiyatının PIYASA_AY'dan verilen aya artış katı; saat geri kalmışsa 1 */
  const piyasaKat = (seri, ay) => ay > PIYASA_AY ? Math.max(1, endeks(seri, ay) / endeks(seri, PIYASA_AY)) : 1;
  const BU_AY = root.METRAJ_AY || (d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'))(new Date());
  /** Pozun piyasa grubu; camın katsayısı içinde durduğu doğramanındır, çelik kapının sacı da metal kapınınkinden ayrıdır (cins) */
  const grupBul = (poz, cins) => cins === 'celik' ? PIYASA.find(g => g.k === 'celikkapi') : cins === 'alu' ? PIYASA.find(g => g.k === 'alu') : PIYASA.find(g => g.poz.some(q => poz === q || (q.endsWith('.') && poz.startsWith(q)))) || null;
  /** Pozun piyasa katı: grubun katsayısı (kullanıcının yazdığı o[k] varsa o) × listeden sonra geçen ayların endeks artışı; güvenilir fiyat yoksa 1 */
  function pKat(poz, o, cins) { const g = grupBul(poz, cins); return g ? (o && o[g.k] > 0 ? o[g.k] : g.kat) * piyasaKat(g.seri, BU_AY) : 1; }
  // takribi oranlar: binalarda imalat yüzdeleri cetveli (4–8 katlı: elektrik 5, sıhhi 7 + kalorifer 8, müteferrik işler 7)
  const ORAN = { kazi: 4, tesisat: 15, elektrik: 5, kucuk: 7, proje: 5, baglanti: 3, beklenmeyen: 10, kdv: 20 };
  // m² başına taşıyıcı sistem kabulü (temel dahil): mimarisi ve statiği birlikte okunan üç bina ile gerçek keşfi olan bir binanın ortalaması (beton 0,32 / 0,36 / 0,42 / 0,46 m³, kalıp 2,0 / 2,1 / 3,1 / 1,5 m², demir 38 kg)
  const KARKAS = { beton: 0.39, demir: 37, kalip: 2.2 };
  // 2026 yapı yaklaşık birim maliyetleri (Resmî Gazete 3.2.2026, 33157), TL/m², KDV hariç; ARTIS: aynı pozların Ocak → Aralık 2026 ortanca artışı
  const M2 = { 'III-A': 19800, 'III-B': 21050, 'III-C': 23400, 'IV-A': 26450, 'IV-B': 33900 }, ARTIS = 1.23;
  const duz = s => String(s || '').toLocaleUpperCase('tr').replace(/İ/g, 'I').replace(/Ş/g, 'S').replace(/Ğ/g, 'G').replace(/Ü/g, 'U').replace(/Ö/g, 'O').replace(/Ç/g, 'C').replace(/\s+/g, ' ').trim();
  const LISTE = { tugla: [[0.085, 1011], [0.10, 1012], [0.12, 1013], [0.135, 1014], [0.19, 1015], [0.20, 1016], [0.25, 1018]].map(q => [q[0], '15.220.' + q[1]]), gazbeton: [[0.10, 1004], [0.135, 1006], [0.15, 1007], [0.175, 1008], [0.20, 1010], [0.25, 1012], [0.30, 1014]].map(q => [q[0], '15.225.' + q[1]]), bims: [[0.10, 1002], [0.135, 1003], [0.15, 1004], [0.175, 1005], [0.19, 1006], [0.25, 1007], [0.30, 1008]].map(q => [q[0], '15.230.' + q[1]]) };
  /** Bileşik fiyat: [[poz, kat sayısı], …] → bir birimin fiyatı, işçilik payı ve açıklaması */
  function topla(birim, L, ad, cins) {
    let f = 0, i = 0; for (const [k, c] of L) { f += P[k][0] * c; i += P[k][0] * c * P[k][1] / 100; }
    const kat = c => Math.abs(c - 1) < 1e-9 ? '' : c.toLocaleString('tr-TR', { maximumFractionDigits: 2 }) + ' × ';
    return { birim, fiyat: Math.round(f * 100) / 100, isc: f ? i / f : 0, liste: L, cins: cins || '', poz: L.map(q => q[0]).join(' + '), ad: ad || L.map(q => kat(q[1]) + P[q[0]][2]).join(' + ') };
  }
  /** Bileşik fiyatın beklenen piyasa karşılığı: { fiyat, isc, tahmin, gruplar } | null (hiçbir parçasının güvenilir piyasa fiyatı yok) */
  function piyasa(d, o) {
    if (!d || !d.liste) return null; let f = 0, i = 0, var_ = false, tahmin = false; const G = [];
    for (const [k, c] of d.liste) { const g = grupBul(k, d.cins), x = P[k][0] * c * pKat(k, o, d.cins); f += x; i += x * P[k][1] / 100; if (!g) tahmin = true; else { var_ = true; if (g.tahmin) tahmin = true; if (!G.includes(g.k)) G.push(g.k); } }
    return var_ ? { fiyat: Math.round(f * 100) / 100, isc: f ? i / f : 0, tahmin, gruplar: G } : null;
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
      if (/kalıbı$/.test(k)) return topla('m²', /^Döşeme/.test(k) ? [['15.180.1003', 1], ['15.185.1005', c.H > 2 && c.H < 6 ? Math.round(c.H * 100) / 100 : 3]] : [['15.180.1003', 1]], /^Döşeme/.test(k) ? 'kalıp ve altındaki iskele' : '');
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
      // kapının cinsi çizimden gelir (iki yanındaki yerlerden); cinsi belli değilse kodu P ile başlayan ya da çok geniş "kapı" camlı doğramadır
      if (it.cins === 'asansor') return { yok: 'asansörün fiyatının içinde' };
      const C = DOGRAMA[it.cins]; if (C) return topla('m²', C[1], C[0], it.cins === 'celik' ? 'celik' : it.cins === 'metal' ? '' : 'alu');
      if (it.cins === 'cift') { const w = it.en > 0.2 ? it.en : 1.4, h = it.boy > 0.2 ? it.boy : 2.2; return topla('m²', [['15.510.1103', 0.85], ['15.510.1001', Math.round(39.2 * (w + 2 * h) / (w * h)) / 100]], 'çift kanatlı laminat iç kapı, kasası ve pervazıyla'); }
      if (/^Pencere/.test(k) || it.cins === 'balkon' || (/^Kapı/.test(k) && (/^P/i.test(it.kod || '') || it.en > 1.35))) { const q = pvcOlcu(it.en, it.boy); return topla('m²', [['15.455.1002', q.kg], ['15.470.1014', q.cam]], `m² başına ${String(q.kg).replace('.', ',')} kg PVC doğrama ve ${String(q.cam).replace('.', ',')} m² çift cam`); }
      if (/^Kapı/.test(k)) return topla('m²', [['15.510.1103', 0.85], ['15.510.1001', 1.05]], 'laminat iç kapı, kasası ve pervazıyla');
      return null;
    }
    return null;
  }
  // ağırlıklar kabuldür (Bakanlık alüminyumu ve metal kapıyı kiloyla fiyatlar)
  const DOGRAMA = {
    camcephe: ['cam cephe: m² başına 10 kg alüminyum ve 0,9 m² çift cam', [['15.460.1010', 10], ['15.470.1014', 0.9]]],
    cambolme: ['cam bölme: m² başına 10 kg alüminyum ve 0,9 m² cam', [['15.460.1010', 10], ['15.470.1014', 0.9]]],
    camkapi: ['camlı giriş kapısı: m² başına 14 kg alüminyum ve 0,75 m² çift cam', [['15.460.1010', 14], ['15.470.1014', 0.75]]],
    metal: ['metal kapı, yangın ve teknik oda için: m² başına 30 kg kanat ve 12 kg kasa', [['15.550.1001', 30], ['15.550.1002', 12]]],
    celik: ['çelik giriş kapısı: m² başına 30 kg kanat ve 12 kg kasa', [['15.550.1001', 30], ['15.550.1002', 12]]]
  };
  /** PVC doğramanın m² başına ağırlığı ve camı, ölçüsünden: kasa çevresi, 80 cm'de bir orta kayıt, iki bölmeden biri açılır kanat. 1,20 × 1,40 m pencere 13 kg/m² ve 0,75 m² cam verir. */
  function pvcOlcu(w, h) {
    if (!(w > 0.2) || !(h > 0.2)) return { kg: 13, cam: 0.75 }; const n = Math.max(1, Math.round(w / 0.8)), a = Math.ceil(n / 2), b = w / n, L = 2 * (w + h) + (n - 1) * h + a * 2 * (b + h), A = w * h;
    return { kg: Math.round(Math.min(30, Math.max(7, 2.06 * L / A)) * 10) / 10, cam: Math.round(Math.min(0.9, Math.max(0.45, 1 - 0.0396 * L / A)) * 100) / 100 };
  }
  /** Bakanlığın yapı sınıfı (konut kabulü): kat sayısı, yapı yüksekliği ve alandan */
  function sinif(g) { const h = g.yukseklik || (g.kat || 1) * 3; if (g.daire > 0 && g.daire <= 2 && g.kat <= 3) return g.alan < 200 ? 'III-B' : g.alan < 500 ? 'III-C' : 'IV-B'; return h > 51.5 ? 'IV-B' : h > 30.5 ? 'IV-A' : h > 21.5 ? 'III-C' : g.kat > 3 ? 'III-B' : 'III-A'; }
  /** Yapı denetim hizmet bedeli oranı (4708 sayılı Kanun madde 1 ve 5) */
  function denetim(g) { return g.alan <= 200 && g.kat <= 2 ? 0 : g.alan <= 1000 ? 1.75 : g.alan <= 50000 ? 1.5 : 1.25; }
  /** Asansör: 35.710.11xx, 630 kg, Ocak 2026 fiyatı; 4 duraklı 1.245.600 TL, her ek durak yaklaşık 50.000 TL */
  const asansor = durak => 1245600 + 50000 * (Math.max(2, durak) - 4);
  const karkasM2 = H => topla('m²', [['15.150.1006', KARKAS.beton], ['15.160.1003', KARKAS.demir * 0.45 / 1000], ['15.160.1004', KARKAS.demir * 0.55 / 1000], ['15.180.1003', KARKAS.kalip], ['15.185.1005', H > 2 && H < 6 ? H : 3]]);
  /**
   * Takribi bütçe; g.piyasa verilirse (kullanıcının katsayıları ya da {}) taşıyıcı sistem ve çatı da beklenen piyasa fiyatıyla. g: { cizim, cizimIsc, ince (odalardan çıkan işler var mı), statik, demirVar, beton, alan, taban, kat, H, asansor: { adet, durak }, catiVar, daire }, o: elle değiştirilen değerler
   * Döner: { yontem: 'cizim' | 'm2', bina, satir: [{ k, ad, deger, birim, tutar, not }], ek: […], ara, kdv, toplam, malzeme, iscilik, yuklenici, m2, sinif, m2Resmi }
   */
  /** Eşleşen statiğin metrajı binanın bütününü anlatıyor mu: döşemesi inşaat alanının yarısından az ya da betonu olağan aralığın dışındaysa kullanılmaz, m² kabulü sürer. */
  const tasUygun = (t, A) => !!t && A > 0 && t.doseme >= 0.5 * A && t.beton >= 0.15 * A && t.beton <= 1.2 * A;
  function butce(g, o) {
    o = o || {}; const PF = k => P[k][0] * (g.piyasa ? pKat(k, g.piyasa) : 1), bil = d => g.piyasa ? Object.assign({}, d, piyasa(d, g.piyasa)) : d, v = (k, d) => o[k] >= 0 ? o[k] : d, satir = [], ek = [], A = v('alan', g.alan || 0); g = Object.assign({}, g, { alan: A });
    const s = sinif(g), m2Resmi = M2[s], m2 = v('m2', Math.round(m2Resmi * ARTIS / 100) * 100); let bina = 0, isc = 0, yontem = 'cizim';
    if (g.ince && g.cizim > 0) {
      satir.push({ k: 'cizim', ad: 'Çizimden ölçülen işler', tutar: g.cizim }); bina = g.cizim; isc = g.cizimIsc;
      const tas = !g.statik && tasUygun(g.tas, A) ? g.tas : null; let tasB = 0;
      if (tas) { // mimariyle birlikte yüklenen statik: beton ve kalıp oradan, temel okunamadıysa kabulle, demir beton hacminden
        const Hi = g.H > 2 && g.H < 6 ? g.H : 3, K = [[tas.beton * PF('15.150.1006'), P['15.150.1006'][1]], [tas.kalip * PF('15.180.1003'), P['15.180.1003'][1]], [tas.doseme * Hi * PF('15.185.1005'), P['15.185.1005'][1]]], t = K.reduce((s, q) => s + q[0], 0); tasB = tas.beton;
        satir.push({ k: 'statik', ad: 'Taşıyıcı sistem, statik projeden: beton ve kalıp', tutar: t }); bina += t; isc += K.reduce((s, q) => s + q[0] * q[1] / 100, 0);
        if (!(tas.temel > 0) && g.taban > 0) { const d = v('temel', g.kat <= 3 ? 0.25 : g.kat <= 6 ? 0.45 : 0.65), f = PF('15.150.1006') + 0.8 * PF('15.180.1003'), tt = d * g.taban * f; satir.push({ k: 'temel', ad: 'Temel, statikte okunamadı (taban alanından kabul)', deger: d, birim: 'm³/m²', tutar: tt, bf: f }); bina += tt; isc += tt * 0.25; tasB += d * g.taban; }
        const kg = v('demirKg', 100), td = tasB * kg / 1000 * (PF('15.160.1003') * 0.45 + PF('15.160.1004') * 0.55); satir.push({ k: 'demirKg', ad: 'Demir, beton hacminden', deger: kg, birim: 'kg/m³', tutar: td, beton: tasB }); bina += td; isc += td * 0.29; }
      else if (!g.statik && A > 0) { const K = bil(karkasM2(g.H)), f = v('karkas', Math.round(K.fiyat / 10) * 10), t = f * A; satir.push({ k: 'karkas', ad: 'Taşıyıcı sistem: temel, kolon, kiriş, döşeme', deger: f, birim: 'TL/m²', tutar: t }); bina += t; isc += t * K.isc; }
      else if (g.statik && !g.demirVar && g.beton > 0) { const kg = v('demirKg', 100), t = g.beton * kg / 1000 * (PF('15.160.1003') * 0.45 + PF('15.160.1004') * 0.55); satir.push({ k: 'demirKg', ad: 'Demir, beton hacminden', deger: kg, birim: 'kg/m³', tutar: t }); bina += t; isc += t * 0.29; }
      if (!g.catiVar && g.taban > 0) { const K = bil(topla('m²', [['15.300.1002', 1], ['15.305.1003', 1.15], ['15.330.1003', 1.15], ['15.341.4005', 1]])), f = v('cati', Math.round(K.fiyat / 10) * 10), t = f * g.taban; satir.push({ k: 'cati', ad: 'Çatı, taban alanından', deger: f, birim: 'TL/m²', tutar: t }); bina += t; isc += t * K.isc; }
      const as = g.asansor || { adet: 0 }, asn = v('asansor', as.adet), asf = v('asansorF', asansor(as.durak || g.kat || 4));
      // çizimde ölçülmeyen işlerin payı Bakanlığın m² maliyetinden: ölçülen tutarın yüzdesi olsa pahalı cam ya da çatı tesisatı da büyütürdü. Alan bilinmiyorsa eski yol
      const mG = Math.round(m2Resmi * ARTIS / 100) * 100, R = ['kazi', 'tesisat', 'elektrik', 'kucuk'].map(k => [k, v(k, ORAN[k])]), pay = Math.min(85, R.reduce((t, q) => t + q[1], 0)), T = A > 0 ? A * mG : bina / (1 - pay / 100), top = T * pay / 100;
      const ad = { kazi: 'Kazı, dolgu, grobeton, temel yalıtımı', tesisat: 'Su, atık su, ısıtma ve doğalgaz tesisatı', elektrik: 'Elektrik tesisatı', kucuk: 'Mutfak dolabı, merdiven, korkuluk ve küçük işler' };
      for (const [k, r] of R) satir.push(Object.assign({ k, ad: ad[k], deger: r, birim: '%', tutar: T * r / 100 }, A > 0 ? { taban: mG } : {})); isc += top * 0.4; bina += A > 0 ? R.reduce((t, q) => t + T * q[1] / 100, 0) : top;
      if (asn > 0) { satir.push({ k: 'asansor', ad: 'Asansör', deger: asn, birim: 'adet', bf: asf, tutar: asn * asf }); bina += asn * asf; isc += asn * asf * 0.1; }
    } else if (A > 0) { yontem = 'm2'; bina = A * m2; satir.push({ k: 'm2', ad: 'Binanın tamamı, m² maliyetinden', deger: m2, birim: 'TL/m²', tutar: bina }); isc = bina * 0.4; }
    else return { yontem: 'alan', satir, ek, bina: 0, toplam: 0 };
    const E = [['proje', 'Projeler, zemin etüdü, ruhsat ve iskân giderleri', ORAN.proje], ['denetim', 'Yapı denetim', denetim(g)], ['baglanti', 'Elektrik, su, doğalgaz bağlantısı ve çevre düzeni', ORAN.baglanti], ['beklenmeyen', 'Beklenmeyen giderler', ORAN.beklenmeyen]];
    let ekT = 0; for (const [k, a, d] of E) { const r = v(k, d), t = bina * r / 100; ek.push({ k, ad: a, deger: r, birim: '%', tutar: t }); ekT += t; }
    const kd = v('kdv', ORAN.kdv), ara = bina + ekT, kdv = ara * kd / 100;
    const yuk = bina * KAR / (1 + KAR), isl = isc / (1 + KAR);
    return { yontem, satir, ek, bina, ekT, ara, kdvOran: kd, kdv, toplam: ara + kdv, iscilik: isl, yuklenici: yuk, malzeme: bina - yuk - isl, alan: A, m2: A > 0 ? (ara + kdv) / A : 0, m2Yapim: A > 0 ? bina / A : 0, sinif: s, m2Resmi, m2Guncel: Math.round(m2Resmi * ARTIS / 100) * 100, resmi: A * Math.round(m2Resmi * ARTIS / 100) * 100 };
  }
  const api = { DONEM, KAYNAK, KAR, P, PIYASA, PIYASA_AY, BU_AY, piyasa, pKat, ENDEKS, endeks, piyasaKat, piyasaNot: { yillik: ENDEKS.yillik.toplam, kat: piyasaKat('toplam', BU_AY) }, ORAN, KARKAS, DOGRAMA, pvcOlcu, M2, ARTIS, fiyat, kaplama, butce, tasUygun, topla, karkasM2, sinif, denetim };
  root.MetrajFiyat = root.MetrajFiyat || {}; root.MetrajFiyat.tr = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
