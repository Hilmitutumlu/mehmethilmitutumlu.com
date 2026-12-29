/* ek-metraj.js : aracın bugün vermediği metraj türleri (Türkiye).
 * Kazı, dolgu, grobeton, temel ve perde yalıtımı, iskeleler, şap, sıva ayrımı, kör kasa, lento, denizlik m², korkuluk, elektrik sortisi.
 * Yeni çizim okumaz: buildModel() ve compute() sonucundan hesaplar. Ölçü kuralları Çevre, Şehircilik ve İklim Değişikliği Bakanlığı
 * 2026 birim fiyat tariflerindeki "Ölçü" satırlarından alınmıştır (OLCU-KURALLARI-TR.md). Tarayıcıda window.MetrajEk, Node'da module.exports. */
(function (root, factory) { const M = factory(); if (typeof module === 'object' && module.exports) module.exports = M; root.MetrajEk = M; })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const nr = s => String(s || '').toLocaleUpperCase('tr').replace(/İ/g, 'I').replace(/Ş/g, 'S').replace(/Ğ/g, 'G').replace(/Ü/g, 'U').replace(/Ö/g, 'O').replace(/Ç/g, 'C');
  const f2 = v => (Math.round(v * 100) / 100).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const top = (L, f) => L.reduce((t, x) => t + (f(x) || 0), 0);
  /** Kullanıcının değiştirebileceği girdiler. null: çizimden bulunur, bulunamazsa parantezdeki kabul kullanılır ve satır "tahmin" olur. */
  const AYAR = {
    dogalZemin: 0,        // m, doğal zemin kotu (±0,00'a göre)
    temelT: null,         // m, temel (radye) kalınlığı: kalıp planından, yoksa kesit yazısından, yoksa (0,50)
    temelTuru: null,      // 'radye' | 'surekli' ; bodrumsuz yapıda (radye sayılır)
    temelUstKotu: null,   // m, bodrumsuz yapıda temel üst kotu (−1,00)
    grobetonT: 0.10,      // m
    grobetonPay: 0.10,    // m, temelin her yanından taşma
    calismaPayi: null,    // m, kazıda temel dışından çalışma boşluğu (bodrumluda 1,00, bodrumsuzda 0,50)
    lentoOturma: 0.20,    // m, her uçta duvara oturma
    denizlikEn: 0.30,     // m, iç ve dış denizlik toplam genişliği
    kapiH: 2.20, pencereH: 1.50, // m, çizimde yükseklik yoksa
    basamakEn: 0.30       // m, çizimden bulunamayan basamak genişliği
  };

  /** Alanı A, çevresi P olan kapalı şekil her yandan c kadar büyütülürse yeni alan (dik köşeli yapı: A + P·c + 4c²). */
  const buyut = (A, P, c) => A + P * c + 4 * c * c;

  /** Kesit ve detaydaki katman yazılarından kalınlıklar ("Temel Betonu (80 cm)", "GROBETON 10cm", "5 cm GROBETON", "ŞAP (5 cm)").
   *  Yol tabakası yazıları (KGM, asfalt, alt temel) bina temeli değildir. En çok yazılan değer alınır, eşitse büyüğü. Dönüş m cinsinden. */
  const KATMAN = [['temel', /(^|[^A-Z])(B\.? ?A\.? ?|BETONARME )?(RADYE|TEMEL)( |$|\()/, 25, 250], ['grobeton', /GRO ?BETON/, 4, 25], ['blokaj', /BLOKAJ/, 8, 60], ['sap', /(^|[^A-Z])SAP(I|$|[^A-Z])/, 2, 12]];
  function katmanlar(yazilar) {
    const say = {}; for (const t of yazilar || []) for (const ham of String(t || '').split(/\r?\n|\\P/)) { const n = nr(ham).replace(/\s+/g, ' ').trim(); if (!n || n.length > 90 || !/\d ?CM/.test(n) || /KGM|ASFALT|YOL |ALT TEMEL|KOTU|KIRIS|DONATI|PAS PAYI|DERINLI|YUKSEKLI|ALANI/.test(n)) continue;
      for (const [k, rx, en, bo] of KATMAN) { if (!rx.test(n) || (k === 'sap' && /KORUMA|TAVAN|SAPKA/.test(n))) continue; const m = /(\d+(?:[.,]\d+)?) ?CM/.exec(n); const v = m && parseFloat(m[1].replace(',', '.')); if (!(v >= en && v <= bo)) continue; const g = say[k] = say[k] || {}; g[v] = (g[v] || 0) + 1; break; } }
    const out = {}; for (const k in say) out[k] = +Object.entries(say[k]).sort((x, y) => y[1] - x[1] || y[0] - x[0])[0][0] / 100; return out;
  }

  function hesapla(model, res, ayar) {
    const a = Object.assign({}, AYAR, ayar || {}), S = [], G = {};
    const KY = katmanlar(a.yazilar || (model.prims || []).filter(p => p.t === 'text').map(p => p.text)); if (Object.keys(KY).length) G.kesitYazisi = KY;
    if (!(a.temelT > 0) && KY.temel) { a.temelT = KY.temel; } if (!(ayar && ayar.grobetonT > 0) && KY.grobeton) a.grobetonT = KY.grobeton;
    const ek = (grup, kalem, birim, miktar, formul, o) => { if (!(miktar > 0.005)) return; S.push(Object.assign({ grup, kalem, birim, miktar, formul }, o || {})); };
    const plans = (model.plans || []).filter(p => p.rooms && p.rooms.length), katKot = p => (typeof p.kot === 'number' ? p.kot : null);
    const planOf = id => plans.find(p => p.id === id), cepT = ((res.facade && res.facade.plans) || []).filter(c => c.perim > 0 && c.area > 0);
    const ayriMi = c => { const p = planOf(c.id); return !!(p && p.ayriYapi) || /AYRI YAPI/.test(nr(c.name)); }, AYRI = cepT.filter(ayriMi), cepA = cepT.filter(c => !ayriMi(c));
    const BLOK = [...new Set(cepA.map(c => (planOf(c.id) || {}).blok || ''))], cok = BLOK.length > 1;
    const bodrumMu = c => { const p = planOf(c.id), n = nr(c.name); return /BODRUM|BASEMENT/.test(n) || (p && katKot(p) !== null && katKot(p) < a.dogalZemin - 0.5 && !/ZEMIN|GROUND/.test(n)); };
    const catiMi = c => /CATI/.test(nr(c.name));
    const ad = new Map(model.rooms.map(r => [r.key, nr(r.autoName)]));

    // ---------------- toprak işleri ve temel ----------------
    // Kazı projesi asıldır (15.120: "Kazının hacmi kazı projesi üzerinden hesaplanır"); proje yoksa temel dış hattı + çalışma payı, şevsiz.
    const kal = (res.kalip && res.kalip.katlar) || [];
    const radye = ((res.kalip && res.kalip.rows) || []).filter(r => /TEMEL|RADYE/.test(nr(r.tip)) && r.alan > 0);
    const tT = a.temelT > 0 ? a.temelT : radye.length ? Math.max(...radye.map(r => r.beton / r.alan)) : 0.5, tTah = !(a.temelT > 0) && !radye.length;
    for (const bl of BLOK) { const cep = cepA.filter(c => ((planOf(c.id) || {}).blok || '') === bl), blA = cok && bl ? bl + ': ' : '';
    const bod = cep.filter(bodrumMu).sort((x, y) => (katKot(planOf(x.id) || {}) || 0) - (katKot(planOf(y.id) || {}) || 0)), alt = bod[0] || cep.filter(c => !catiMi(c)).slice().sort((x, y) => (katKot(planOf(x.id) || {}) ?? 99) - (katKot(planOf(y.id) || {}) ?? 99))[0];
    if (alt) {
      const p = planOf(alt.id) || {}, gir = {}, bodVar = bod.length > 0, k0 = katKot(p), c = a.calismaPayi > 0 ? a.calismaPayi : bodVar ? 1.0 : 0.5;
      const ust = bodVar ? (k0 !== null ? k0 : a.dogalZemin - (alt.H || 3)) : a.temelUstKotu !== null ? a.temelUstKotu : a.dogalZemin - 1.0;
      const d = Math.max(0, a.dogalZemin - ust) + tT + a.grobetonT, tah = tTah || (bodVar ? k0 === null : a.temelUstKotu === null);
      // kalıp planında tekil ya da sürekli temel varsa her temel kendi çukuruyla, yoksa bütün oturum alanı (radye kabulü)
      const TK = !bodVar && radye.length && top(radye, r => r.alan) < 0.6 * alt.area ? radye.map(r => ({ A: r.alan, P: r.kalip && r.beton ? r.kalip / (r.beton / r.alan) : 4 * Math.sqrt(r.alan) })) : null;
      const Aot = TK ? top(TK, x => x.A) : alt.area, Ag = TK ? top(TK, x => x.A + x.P * a.grobetonPay) : buyut(alt.area, alt.perim, a.grobetonPay), Ak = TK ? Math.min(top(TK, x => x.A + x.P * c), buyut(alt.area, alt.perim, c)) : buyut(alt.area, alt.perim, c);
      // üst bodrum daha büyükse taşan kısmın çukuru kendi döşemesine kadar iner
      let Vek = 0, Yek = 0; const ekF = []; for (const b of bod) { if (b === alt || b.area < alt.area * 1.02) continue; const kb = katKot(planOf(b.id) || {}); if (kb === null) continue; const db = Math.max(0, a.dogalZemin - kb) + tT + a.grobetonT, dA = Math.max(0, buyut(b.area, b.perim, c) - Ak); Vek += dA * db; Yek += (b.area - alt.area) * db; ekF.push(`${b.name} taşan ${f2(dA)} m² × ${f2(db)} m`); break; }
      const V = Ak * d + Vek, Ytop = Aot * d + Yek, radyeNot = TK ? `kalıp planındaki ${TK.length} temel satırından` : bodVar ? '' : 'radye temel kabulü; tekil ya da sürekli temelde kalıp planı da yüklenirse temeller kendi ölçüsüyle alınır';
      Object.assign(gir, { kaziDerinligi: d, temelKalinligi: tT, temelUstKotu: ust, calismaPayi: c }); if (cok) (G.bloklar = G.bloklar || {})[bl || 'ortak'] = gir; else Object.assign(G, gir);
      const g = blA + 'Toprak işleri ve temel';
      ek(g, 'Makine ile geniş derin kazı', 'm³', V, (TK ? `temel alanları ${f2(Aot)} m² + çevreleri × ${f2(c)} m çalışma payı = ${f2(Ak)} m²` : `(${alt.name} dış alanı ${f2(alt.area)} m² + çevre ${f2(alt.perim)} m × ${f2(c)} m çalışma payı + köşeler)`) + ` × ${f2(d)} m derinlik (zemin ${f2(a.dogalZemin)}, temel üstü ${f2(ust)}, temel ${f2(tT)}, grobeton ${f2(a.grobetonT)})` + (ekF.length ? ' + ' + ekF.join(' + ') : ''), { poz: '15.120.1101', tahmin: tah, not: (radyeNot ? radyeNot + '; ' : '') + 'kazı projesi varsa o esastır; eğimli arazide çukur kenarının en alçak noktasından yukarısı serbest kazıdır (15.120.1001); şev ve iksa projesi olmadan eklenmez, makineli kazıda derinlik zammı ödenmez' + (AYRI.length ? `; ayrı ${AYRI.length} küçük yapının temeli bu hesapta yok` : '') });
      const D = V - (TK ? top(TK, x => x.A) * (tT + a.grobetonT) : Ytop); ek(g, 'Bina çevresine geri dolgu', 'm³', D, TK ? `kazı ${f2(V)} m³ − temel ve grobeton hacmi` : `kazı ${f2(V)} m³ − yapının toprak altındaki hacmi ${f2(Ytop)} m³`, { poz: '15.125', tahmin: tah, not: 'dolgu malzemesi (kum, çakıl, kırmataş) poz seçer' });
      ek(g, 'Kazı fazlasının taşınması', 'm³', V - D, 'kazı − geri dolgu; yerinde ölçülen hacim, kabarma eklenmedi', { tahmin: tah });
      ek(g, 'Grobeton', 'm³', Ag * a.grobetonT, `(${f2(Aot)} m² + çevre × ${f2(a.grobetonPay)} m taşma + köşeler = ${f2(Ag)} m²) × ${f2(a.grobetonT)} m`, { poz: '15.150.1001', tahmin: !TK && !bodVar, not: radyeNot });
      if (bodVar) ek(g, 'Temel altı su yalıtımı', 'm²', Ag, `grobeton üst yüzü ${f2(Ag)} m²`, { poz: '15.255' });
      if (KY.blokaj) ek(g, 'Blokaj', 'm³', alt.area * KY.blokaj, `${f2(alt.area)} m² × ${f2(KY.blokaj)} m (kesitte yazan kalınlık)`, { poz: '15.125' });
      if (bodVar) { const h = Math.max(0, a.dogalZemin - ust) + tT; ek(g, 'Bodrum perdesi dış yüzü su yalıtımı', 'm²', alt.perim * h, `çevre ${f2(alt.perim)} m × ${f2(h)} m (temel altından doğal zemine)`, { poz: '15.255', tahmin: tTah }); }
    }

    // ---------------- iskeleler ----------------
    const isk = blA + 'İskele';
    // 15.185.1021-1022: yapının üst kotu × tabandaki uzunluk; boşluk düşülmez; 3,00 m ve altında verilmez.
    { const ustK = cep.filter(c => !bodrumMu(c) && !(catiMi(c) && c.area < 0.5 * Math.max(...cep.map(x => x.area))) && c.H > 0);
      if (ustK.length) { const ilk = ustK.slice().sort((x, y) => (katKot(planOf(x.id) || {}) ?? 0) - (katKot(planOf(y.id) || {}) ?? 0))[0], k0 = katKot(planOf(ilk.id) || {}), sub = k0 !== null && k0 > a.dogalZemin && k0 - a.dogalZemin < 3 ? k0 - a.dogalZemin : 0, H = top(ustK, c => c.H) + sub, A = top(ustK, c => c.perim * c.H) + ilk.perim * sub; if (!cok) G.yapiYuksekligi = H; else if (G.bloklar && G.bloklar[bl || 'ortak']) G.bloklar[bl || 'ortak'].yapiYuksekligi = H;
        if (H > 3) ek(isk, 'Dış cephe iş iskelesi', 'm²', A, ustK.map(c => `${c.name} ${f2(c.perim)} × ${f2(c.H)}`).join(' + ') + (sub ? ` + su basman ${f2(ilk.perim)} × ${f2(sub)}` : ''), { poz: H > 51 ? '15.185.1021 / 1022' : '15.185.1021', not: 'pencere ve kapı boşlukları düşülmez; çatı saçağı ve parapet yüksekse eklenir' }); } }
    }
    for (const c of AYRI) if (c.H > 3) ek('İskele', `Dış cephe iş iskelesi, ${c.name}`, 'm²', c.perim * c.H, `${f2(c.perim)} m × ${f2(c.H)} m`, { poz: '15.185.1021' });
    // 15.185.1005-1008: kalıbın altı ile bastığı zemin arası boşluk, kiriş ve kolon hacmi düşülmez, yükseklik sınıfına göre
    { const L = kal.filter(k => !k.temel).map(k => { const R = ((res.kalip && res.kalip.rows) || []).filter(r => r.kat === k.kat && /DOSEME|KIRIS/.test(nr(r.tip))), kirA = r => { const m = /(\d+(?:[.,]\d+)?)\s*[/x]\s*(\d+(?:[.,]\d+)?)/.exec(String(r.olcu || '')); return m && r.beton > 0 ? r.beton / (parseFloat(m[2].replace(',', '.')) / 100) : 0; }; return { ad: k.kat, A: top(R, r => (/KIRIS/.test(nr(r.tip)) ? kirA(r) : r.kalip)) || 0, h: (k.H || 0) - (k.t || 0) }; }).filter(x => x.A > 0 && x.h > 0), kay = L.length ? 'kalıp planından döşeme ve kiriş altı' : 'mimari plandan kat brüt alanı';
      const K = L.length ? L : cepT.filter(c => c.H > 0 && !catiMi(c)).map(c => ({ ad: c.name, A: c.area, h: c.H - 0.15 })), sinif = h => (h <= 4 ? 0 : h <= 6 ? 1 : h <= 8 ? 2 : 3), AD = ['0 ile 4 m arası', '4 ile 6 m arası', '6 ile 8 m arası', '8 ile 10 m arası'];
      for (let s = 0; s < 4; s++) { const k = K.filter(x => sinif(x.h) === s); ek('İskele', `Kalıp iskelesi, ${AD[s]}`, 'm³', top(k, x => x.A * x.h), k.map(x => `${x.ad} ${f2(x.A)} m² × ${f2(x.h)} m`).join(' + '), { poz: '15.185.' + (1005 + s), tahmin: !L.length, not: kay }); } }
    // 15.185.1031: (tavan yüksekliği − 1,50) × alan; 3,00 m ve altında verilmez; duvarda da iş yapılıyorsa × 1,15
    { const R = res.rooms.filter(r => !r.bosluk && !r.balkon && r.h > 3.0 && !/MERDIVEN|BALKON|TERAS/.test(nr(r.name)) && !(r.off)); ek('İskele', 'Tavan ve duvar için iç iş iskelesi (3 m\'den yüksek mekân)', 'm³', top(R, r => r.area * (r.h - 1.5) * 1.15), `${R.length} mekân: Σ alan × (yükseklik − 1,50 m) × 1,15 (duvar da sıvandığı için)`, { poz: '15.185.1031', not: 'aynı mahalde iskele bir kez verilir' }); }
    { const A = res.rooms.filter(r => /ASANSOR|ASN|ELEVATOR/.test(nr(r.name)) && r.area < 12); ek('İskele', 'Asansör kuyusu içi iskelesi', 'm³', top(A, r => r.area * (r.H || r.h || 0)), `${A.length} kat kuyusu: Σ kuyu alanı × kat yüksekliği`, { not: 'işverenin keşfinde m² isteniyorsa kuyu çevresi × yükseklik alınır' }); }

    // ---------------- döşeme altı ----------------
    { const R = res.rooms.filter(r => !r.bosluk && !/MERDIVEN/.test(nr(r.name)) && !r.off), z = r => { const q = r.rows && r.rows.find(x => /^Zemin alanı/.test(x.kalem)); return q ? q.m2 : r.area; };
      ek('Şap ve tesviye', 'Tesviye tabakası ya da şap' + (KY.sap ? `, ${Math.round(KY.sap * 100)} cm` : ''), 'm²', top(R, z), `${R.length} mekânın döşeme alanı; merdiven, asansör, şaft ve boşluk girmez`, { poz: '15.250' }); }

    // ---------------- sıva ayrımı ----------------
    { const al = (r, rx) => { const q = (r.rows || []).filter(x => rx.test(x.kalem)); return top(q, x => x.m2); }, R = res.rooms.filter(r => !r.bosluk && !r.off), kuru = top(R, r => al(r, /^Duvar sıvası/)), ser = top(R, r => al(r, /^Duvar seramiği/));
      ek('Sıva ayrımı', 'Seramik altı kaba sıva (ıslak hacim)', 'm²', ser, 'duvar seramiği alanı kadar; alçı sıva yapılmaz', { poz: '15.275.1112' });
      ek('Sıva ayrımı', 'Kuru hacim duvarı: alçı sıva (altında kaba sıva)', 'm²', kuru - ser, 'duvar sıvası − seramik altı', { poz: '15.280', not: 'alçı doğrudan duvara yapılıyorsa kaba sıva satırı kalkar' }); }

    // ---------------- doğrama yan işleri ----------------
    const hK = d => d.h || a.kapiH, hP = w => w.h || w.hVars || a.pencereH, dis = d => (d.rooms || []).some(k => ad.has(k));
    { const D = model.doors.filter(d => dis(d) && !d.gecis && !d.asansor && d.w > 0.5 && d.w < 3.2), W = model.windows.filter(w => dis(w) && w.w > 0.2), bal = D.filter(d => (d.rooms || []).some(k => /BALKON|TERAS|VERANDA/.test(ad.get(k) || ''))), ic = D.filter(d => !bal.includes(d));
      const hTah = L => { const n = L.filter(d => !d.h && !d.hVars).length; return n ? `; ${n} tanesinin yüksekliği çizimde yok, varsayılan alındı` : ''; };
      ek('Doğrama yan işleri', 'Kapı kör kasası', 'm', top(ic, d => d.w + 2 * hK(d)), `${ic.length} kapı: Σ (genişlik + 2 × yükseklik)` + hTah(ic), { adet: ic.length, tahmin: ic.some(d => !d.h) });
      ek('Doğrama yan işleri', 'Pencere kör kasası', 'm', top(W, w => 2 * (w.w + hP(w))) + top(bal, d => 2 * (d.w + hK(d))), `${W.length} pencere ve ${bal.length} balkon kapısı: Σ 2 × (genişlik + yükseklik)` + hTah(W), { adet: W.length + bal.length, tahmin: W.some(w => !w.h) });
      const kalin = o => { const w = o.wall != null && model.walls && model.walls[o.wall]; return w && w.t > 0.05 && w.t < 0.6 ? Math.round(w.t * 100) : 0; }, g = new Map(); for (const d of ic) { const k = kalin(d); g.set(k, (g.get(k) || []).concat([d])); }
      for (const [k, L] of [...g].sort((x, y) => x[0] - y[0])) ek('Doğrama yan işleri', `Kapı lentosu${k ? `, ${k} cm duvarda` : ''}`, 'm', top(L, d => d.w + 2 * a.lentoOturma), `${L.length} kapı: Σ (genişlik + 2 × ${f2(a.lentoOturma)} m oturma)`, { poz: '15.220.161x (tuğla) ya da 15.225.14xx (gazbeton, m²)', adet: L.length, not: 'betonarme perde içindeki kapıda ve üstü kirişe dayanan pencerede lento yoktur' });
      ek('Doğrama yan işleri', 'Denizlik', 'm²', top(W.filter(w => w.sill !== 0), w => w.w) * a.denizlikEn, `Σ pencere genişliği × ${f2(a.denizlikEn)} m (iç ve dış toplam)`, { poz: '15.410.1411', not: 'Bakanlık tarifi denizliği m² ile ölçer; m satırı oda oda sayfasındadır' }); }

    // ---------------- merdiven ----------------
    { const kopya = new Map(); for (const p of plans) if (p.kopyaOf) kopya.set(p.kopyaOf, (kopya.get(p.kopyaOf) || 1) + 1);
      const M = (model.merdivenler || []).filter(m => !m.inis && m.st && (m.no >= 3 || /MERDIVEN/.test(nr(m.odaAd))) && !/ASANSOR/.test(nr(m.odaAd)) && m.rihtN >= 3); let L = 0, B = 0; const fm = [];
      for (const m of M) { const p = planOf(m.plan) || {}, n = m.rihtN, r = m.riht || (p.H > 0 && m.katA ? p.H / n : 0.17), b = m.genislik || a.basamakEn, k = kopya.get(m.plan) || 1, boy = n * Math.hypot(b, r); L += boy * k; B += n * (m.en > 2.4 ? m.en / 2 : m.en || 1.2) * k; fm.push(`${m.odaAd || p.name} ${n} rıht${k > 1 ? ' × ' + k + ' kat' : ''}`); }
      ek('Merdiven', 'Merdiven korkuluğu', 'm', L, `Σ rıht sayısı × basamak eğik boyu: ${fm.join(', ')}`, { tahmin: true, not: 'sahanlık dönüşleri ve son kat galeri korkuluğu ayrıca eklenir; iki yanı duvar olan kolda yalnız küpeşte' });
      ek('Merdiven', 'Merdiven basamağı kaplaması', 'm', B, 'Σ rıht sayısı × kol genişliği', { poz: '15.410.1311', tahmin: true, not: 'boy, süpürgelikten basamak ucuna kadardır' }); }
    return { satirlar: S, girdi: G, ayar: a };
  }

  /** Elektrik sortisi (35.160): çizimdeki sembol sayılarından.
   *  Normal anahtar 1 sorti + bağlı ilave armatürler paralel sorti; komütatörde ilk iki armatür 2 komütatör sorti, fazlası paralel;
   *  vaevien: çift 1 vaevien sorti. Priz sortisi priz adedidir. Armatürün kendisi ayrı pozdur (35.170). */
  function sorti(s) {
    const n = v => Math.max(0, Math.round(+v || 0)), A = n(s.armatur), N = n(s.normal), K = n(s.komutator), V = n(s.vaevien), cift = V / 2;
    const P = Math.max(0, A - N - 2 * K - cift), S = [];
    const ek = (kalem, miktar, formul) => { if (miktar > 0) S.push({ grup: 'Elektrik sortisi', kalem, birim: 'adet', miktar, formul }); };
    ek('Normal sorti', N, 'her normal anahtar 1 sorti'); ek('Komütatör sorti', K, 'her komütatör anahtar 1 sorti (iki armatürü içerir)'); ek('Vaevien sorti', cift, 'iki vaevien anahtar 1 sorti');
    ek('Paralel sorti', P, `armatür ${A} − normal ${N} − 2 × komütatör ${K} − vaevien ${cift}`); ek('Priz sortisi', n(s.priz), 'her priz 1 sorti (linye 35 m\'ye kadar)'); ek('Armatür', A, 'sortiden ayrı, cinsine göre adet');
    return S;
  }
  return { hesapla, katmanlar, sorti, AYAR, buyut };
});
