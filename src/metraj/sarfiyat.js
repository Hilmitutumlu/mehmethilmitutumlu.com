/* sarfiyat.js : metrajdan malzeme ihtiyacı (tuğla adedi, çimento, kum, alçı, boya, seramik …).
   Birim sarfiyatlar: Çevre, Şehircilik ve İklim Değişikliği Bakanlığı 2026 inşaat genel fiyat analizleri (malzeme satırları); harçlar yardımcı analizlerle (19.100.2501 …) çimento, kum ve kirece açıldı.
   Her pozun tarifinde "malzeme ve zayiatı" dahil yazar: olağan fire bu sayıların içindedir. Hiçbir metraj ve bütçe sayısını değiştirmez, yalnız okur. */
(function (root, f) { const M = f(); if (typeof module === 'object' && module.exports) module.exports = M; root.MetrajSarfiyat = M; })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const KAYNAK = 'Çevre, Şehircilik ve İklim Değişikliği Bakanlığı 2026 inşaat genel fiyat analizleri';
  // malzeme: [ad, birim, küme, analizdeki fire % (hesaplanabiliyorsa), paket büyüklüğü, paket adı]. Paket büyüklükleri kabuldür, kullanıcı değiştirir
  const B = 'Beton ve demir', D = 'Duvar', H = 'Harç', S = 'Sıva ve boya', Z = 'Zemin ve duvar kaplaması', Y = 'Yalıtım ve dış cephe', C = 'Çatı', T = 'Asma tavan';
  const MAL = {
    b16: ['Hazır beton C16/20', 'm³', B], b20: ['Hazır beton C20/25', 'm³', B], b25: ['Hazır beton C25/30', 'm³', B], b30: ['Hazır beton C30/37', 'm³', B], b35: ['Hazır beton C35/45', 'm³', B], b40: ['Hazır beton C40/50', 'm³', B], b45: ['Hazır beton C45/55', 'm³', B], b50: ['Hazır beton C50/60', 'm³', B],
    dInce: ['Nervürlü demir Ø8–Ø12', 'kg', B, 5], dKalin: ['Nervürlü demir Ø14–Ø28', 'kg', B, 7],
    t85: ['Yatay delikli tuğla 19×8,5×19', 'adet', D], t100: ['Yatay delikli tuğla 20×10×20', 'adet', D], t120: ['Yatay delikli tuğla 25×12×20', 'adet', D], t135: ['Yatay delikli tuğla 19×13,5×19', 'adet', D], t200: ['Yatay delikli tuğla 25×25×20', 'adet', D], t250: ['Yatay delikli tuğla 24×19×25', 'adet', D],
    g10: ['Gazbeton blok 10 cm', 'm²', D, 3], g135: ['Gazbeton blok 13,5 cm', 'm²', D, 3], g15: ['Gazbeton blok 15 cm', 'm²', D, 3], g175: ['Gazbeton blok 17,5 cm', 'm²', D, 3], g20: ['Gazbeton blok 20 cm', 'm²', D, 3], g25: ['Gazbeton blok 25 cm', 'm²', D, 3], g30: ['Gazbeton blok 30 cm', 'm²', D, 3], gt: ['Gazbeton tutkalı', 'kg', D, , 25, 'torba'],
    m10: ['Bims blok 10 cm', 'm²', D, 3], m135: ['Bims blok 13,5 cm', 'm²', D, 3], m15: ['Bims blok 15 cm', 'm²', D, 3], m175: ['Bims blok 17,5 cm', 'm²', D, 3], m19: ['Bims blok 19 cm', 'm²', D, 3], m25: ['Bims blok 25 cm', 'm²', D, 3], m30: ['Bims blok 30 cm', 'm²', D, 3], mt: ['Bims tutkalı', 'kg', D, , 25, 'torba'],
    cim: ['Çimento', 'kg', H, , 50, 'torba'], kum: ['Kum (harç kumu)', 'm³', H], ikum: ['İnce kum (sıva ve şap)', 'm³', H], tas: ['Kırmataş', 'm³', H], kirec: ['Sönmüş kireç', 'kg', H, , 25, 'torba'],
    alci: ['Makine sıva alçısı', 'kg', S, , 35, 'torba'], file: ['Sıva filesi', 'm²', S], kose: ['Alçı sıva köşe profili', 'm', S], astar: ['Boya astarı', 'litre', S, , 15, 'kova'], boya: ['İç cephe boyası', 'litre', S, , 15, 'kova'],
    yks: ['Yer seramiği', 'm²', Z, 6], dks: ['Duvar seramiği', 'm²', Z, 5], por: ['Porselen karo', 'm²', Z, 6], ytE: ['Karo yapıştırıcı (C2TE)', 'kg', Z, , 25, 'torba'], ytN: ['Karo yapıştırıcı (C1T)', 'kg', Z, , 25, 'torba'], derz: ['Derz dolgusu', 'kg', Z, , 20, 'torba'], lam: ['Laminat parke', 'm²', Z, 10], lmn: ['Lamine parke', 'm²', Z, 10], spc: ['Vinil (SPC) kaplama', 'm²', Z, 10], silte: ['Parke altı şiltesi', 'm²', Z], mer: ['Mermer levha 2 cm', 'm²', Z, 5], epA: ['Epoksi astar', 'kg', Z], epK: ['Epoksi zemin kaplaması', 'kg', Z], silis: ['Silis kumu', 'kg', Z],
    cyal: ['Çimento esaslı su yalıtım harcı', 'kg', Y, , 25, 'takım'], emul: ['Bitüm emülisyonu', 'kg', Y], ort1: ['Su yalıtım örtüsü, cam tülü taşıyıcılı', 'm²', Y, 15], ort2: ['Su yalıtım örtüsü, polyester taşıyıcılı', 'm²', Y, 15], eps: ['Isı yalıtım levhası EPS 8 cm', 'm²', Y, 5], eyap: ['Isı yalıtım yapıştırıcısı', 'kg', Y, , 25, 'torba'], esiv: ['Isı yalıtım levha sıvası', 'kg', Y, , 25, 'torba'], dubel: ['Isı yalıtım dübeli', 'adet', Y], ekose: ['Fileli köşe profili', 'm', Y], dastar: ['Dış cephe astarı', 'litre', Y, , 15, 'kova'], dboya: ['Dış cephe boyası', 'litre', Y, , 15, 'kova'],
    ker: ['Çam kerestesi', 'm³', C], osb: ['OSB levha 18 mm', 'm²', C, 10], kir: ['Kiremit', 'm²', C, 5], cort: ['Çatı su yalıtım örtüsü', 'm²', C, 10], cyun: ['Cam yünü şilte 16 cm', 'm²', C, 5], mah: ['Mahya kiremidi', 'm', C, 5], mbant: ['Mahya bandı', 'm', C, 5],
    alev: ['Alçı levha 12,5 mm', 'm²', T, 5], c60: ['Tavan C profili', 'm', T], u28: ['Tavan U profili', 'm', T], mpl: ['Metal tavan plakası 60×60', 'm²', T, 5], t24: ['T24 taşıyıcı profil', 'm', T]
  };
  // 1 m³ harç
  const HARC = { kirecli: { kum: 1, cim: 250, kirec: 76 }, d250: { kum: 1, cim: 250 }, i350: { ikum: 1, cim: 350 }, i400: { ikum: 1, cim: 400 }, d200: { kum: 1, cim: 200 }, t400: { kum: 0.3, tas: 0.7, cim: 400 } };
  const h = (ad, m3, ek) => { const o = Object.assign({}, ek); for (const k in HARC[ad]) o[k] = Math.round(((o[k] || 0) + HARC[ad][k] * m3) * 1e6) / 1e6; return o; };
  // poz → 1 birim iş için malzeme
  const SARF = {
    '15.150.1003': { b16: 1 }, '15.150.1004': { b20: 1 }, '15.150.1005': { b25: 1 }, '15.150.1006': { b30: 1 }, '15.150.1007': { b35: 1 }, '15.150.1008': { b40: 1 }, '15.150.1009': { b45: 1 }, '15.150.1010': { b50: 1 },
    '15.160.1003': { dInce: 1050 }, '15.160.1004': { dKalin: 1070 },
    '15.220.1011': h('kirecli', 0.01, { t85: 26 }), '15.220.1012': h('kirecli', 0.011, { t100: 24 }), '15.220.1013': h('kirecli', 0.012, { t120: 19 }), '15.220.1014': h('kirecli', 0.016, { t135: 26 }), '15.220.1015': h('kirecli', 0.027, { t135: 36 }), '15.220.1016': h('kirecli', 0.018, { t200: 15 }), '15.220.1018': h('kirecli', 0.027, { t250: 21 }),
    '15.225.1004': { g10: 1.03, gt: 2.2 }, '15.225.1006': { g135: 1.03, gt: 2.97 }, '15.225.1007': { g15: 1.03, gt: 3.3 }, '15.225.1008': { g175: 1.03, gt: 3.85 }, '15.225.1010': { g20: 1.03, gt: 4.4 }, '15.225.1012': { g25: 1.03, gt: 5.5 }, '15.225.1014': { g30: 1.03, gt: 6.6 },
    '15.230.1002': { m10: 1.03, mt: 2.2 }, '15.230.1003': { m135: 1.03, mt: 2.97 }, '15.230.1004': { m15: 1.03, mt: 3.3 }, '15.230.1005': { m175: 1.03, mt: 3.85 }, '15.230.1006': { m19: 1.03, mt: 4.18 }, '15.230.1007': { m25: 1.03, mt: 5.5 }, '15.230.1008': { m30: 1.03, mt: 6.6 },
    '15.250.1011': h('d200', 0.035), '15.250.1111': h('i400', 0.025), '15.255.1002': { emul: 0.4, ort1: 1.15, ort2: 1.15 }, '15.270.1006': { cyal: 3, file: 1.1 },
    '15.275.1111': (() => { const a = h('d250', 0.023), b = h('i350', 0.01); return { kum: a.kum, ikum: b.ikum, cim: a.cim + b.cim }; })(),
    '15.280.1012': { alci: 16, kose: 0.1 }, '15.280.1013': { alci: 21, kose: 0.1, file: 0.15 }, '15.540.1523': { astar: 0.07, boya: 0.135 }, '15.540.1515': { kirec: 0.25 }, '15.540.1601': { dastar: 0.07, dboya: 0.222 }, '15.540.1621': { dastar: 0.111, dboya: 0.2 },
    '15.375.1053': { yks: 1.06, ytE: 4, derz: 0.4 }, '15.380.1055': { dks: 1.05, ytN: 4, derz: 0.4 }, '15.385.1028': { por: 1.06, ytE: 4, derz: 0.4 }, '15.490.1002': { lam: 1.1, silte: 1.01 }, '15.485.1001': { lmn: 1.1, silte: 1.05 }, '15.491.1001': { spc: 1.1, silte: 1.05 }, '15.190.1014': { epA: 0.4, epK: 2, silis: 2.7 }, '15.410.1011': h('t400', 0.04, { mer: 1.05, derz: 0.5 }),
    '15.341.1003': { eps: 1.05, eyap: 4, esiv: 5, dubel: 6, file: 1.1, ekose: 0.25 }, '15.341.4005': { cyun: 1.05, cort: 1.1 }, '15.300.1002': { ker: 0.03, osb: 1.1 }, '15.305.1003': { kir: 1.05, ker: 0.01 }, '15.330.1003': { cort: 1.1 }, '15.305.1005': { mah: 1.05, mbant: 1.05, ker: 0.0025 }, '15.305.1215': { ker: 0.0015 },
    '15.530.1901': { alev: 1.05, c60: 3.675, u28: 0.84 }, '15.535.1001': { mpl: 1.05, t24: 3.6 }
  };
  /**
   * isler: [{ kalem, birim, miktar, liste: [[poz, kat]], tahmin }]; ayar: { sarf: { 'poz|malzeme': sayı }, fire: { malzeme: % }, paket: { malzeme: sayı } }
   * Döner: { malzeme: [{ k, ad, birim, kume, icFire, ihtiyac, fire, al, paket, paketAd, paketSay }], satir: [{ kalem, poz, birim, miktar, k, ad, sarf, elle, ihtiyac, mb }] } | null
   */
  function hesapla(isler, ayar) {
    const A = Object.assign({ sarf: {}, fire: {}, paket: {} }, ayar), top = new Map(), satir = [];
    for (const it of isler || []) { if (!(it.miktar > 0)) continue; for (const [poz, kat] of it.liste || []) { const s = SARF[poz]; if (!s || !(kat > 0)) continue;
      for (const k in s) { const a = A.sarf[poz + '|' + k], elle = typeof a === 'number' && a >= 0, sarf = elle ? a : s[k], mik = it.miktar * kat, v = mik * sarf;
        satir.push({ kalem: it.kalem, poz, birim: it.birim, miktar: mik, k, ad: MAL[k][0], mb: MAL[k][1], sarf, elle, ihtiyac: v }); top.set(k, (top.get(k) || 0) + v); } } }
    if (!satir.length) return null;
    const malzeme = Object.keys(MAL).filter(k => top.has(k)).map(k => { const [ad, birim, kume, icFire, pk, pa] = MAL[k], f = A.fire[k] > 0 ? A.fire[k] : 0, p = A.paket[k] > 0 ? A.paket[k] : pk, ihtiyac = top.get(k); let al = ihtiyac * (1 + f / 100); if (birim === 'adet') al = Math.ceil(al - 1e-6);
      return { k, ad, birim, kume, icFire: icFire || null, ihtiyac, fire: f, al, paket: p || null, paketAd: pa || '', paketSay: p ? Math.ceil(al / p - 1e-9) : null }; });
    return { malzeme, satir };
  }
  return { hesapla, MAL, SARF, HARC, KAYNAK };
});
