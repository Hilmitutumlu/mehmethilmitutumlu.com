/* malzeme.js : paftalarda yazan beton ve çelik sınıfı, donatı çap listesi; farklıysa danışman bulgusu üretir.
 * Tarayıcıda window.MetrajMalzeme, Node'da module.exports. Bulgu biçimi danisman.js'teki bulguYap ile aynıdır. */
(function (root, factory) { const M = factory(); if (typeof module === 'object' && module.exports) module.exports = M; root.MetrajMalzeme = M; })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const nr = s => String(s || '').toLocaleUpperCase('tr').replace(/İ/g, 'I').replace(/Ş/g, 'S').replace(/Ğ/g, 'G').replace(/Ü/g, 'U').replace(/Ö/g, 'O').replace(/Ç/g, 'C');
  const POZ = { 16: '15.150.1003', 20: '15.150.1004', 25: '15.150.1005', 30: '15.150.1006', 35: '15.150.1007', 40: '15.150.1008', 45: '15.150.1009', 50: '15.150.1010' }, TAM = { 16: 'C16/20', 20: 'C20/25', 25: 'C25/30', 30: 'C30/37', 35: 'C35/45', 40: 'C40/50', 45: 'C45/55', 50: 'C50/60' };
  /** Yazılardan taşıyıcı beton ve donatı çeliği sınıfı. Grobeton, saha betonu, şap ve mukavemet tablosu ("fyk=420 MPa (S420)") sayılmaz. Dönüş: { beton: [[25, 12]], celik: [['B420C', 12]] } */
  function sinif(yazilar) {
    const b = {}, c = {};
    for (const t of yazilar || []) for (const ham of String(t || '').split(/\r?\n|\\P/)) { const n = nr(ham).replace(/\s+/g, ' ').trim(); if (!n || n.length > 160) continue;
      if (!/GRO ?BETON|SAHA BET|PERDAH|DOLGU|TESVIYE|(^|[^A-Z])SAP|KILITLI|BORDUR|YOL |KORUMA/.test(n)) for (const m of n.matchAll(/(?:^|[^A-Z0-9])C ?(\d{2})(?: ?\/ ?(\d{2}))?(?![0-9\/A-Z])/g)) { const v = +m[1]; if (!TAM[v] || (m[2] && TAM[v] !== `C${v}/${m[2]}`)) continue; if (!m[2] && !/^(BETON ?(SINIFI)? ?:? ?)?:? ?C ?\d{2} ?($|[(,;-])/.test(n) && !/BETON|MALZEME|FCK|ST ?420|S ?420|B ?420/.test(n)) continue; b[v] = (b[v] || 0) + 1; }
      if (!/FYK ?=/.test(n)) for (const m of n.matchAll(/(?:^|[^A-Z0-9])(B ?420 ?C|B ?420 ?B|B ?500 ?C|B ?500 ?B|ST? ?420|ST? ?220|S ?500)(?![0-9A-Z])/g)) { const k = m[1].replace(/ /g, '').replace(/^ST/, 'S'); c[k] = (c[k] || 0) + 1; }
      // eski yazım: "BÇ III" = S420, "BÇ I" = S220
      { const m = n.match(/(?:^|[^A-Z])BC ?-? ?(III|I)(?![IVA-Z])/); if (m && /CELIK|DONATI|DEMIR|^BC/.test(n)) { const k = m[1] === 'III' ? 'S420' : 'S220'; c[k] = (c[k] || 0) + 1; } } }
    // standart dayanım tablosu (C16'dan C50'ye art arda, hepsi aynı sayıda) projenin betonu değildir: her sınıftan tablo payı düşülür
    { const K = Object.keys(b); if (K.length >= 5) { const e = Math.min(...K.map(k => b[k])); for (const k of K) if (!(b[k] -= e)) delete b[k]; } }
    const sir = o => Object.entries(o).sort((x, y) => y[1] - x[1]); return { beton: sir(b).map(([k, n]) => [+k, n]), celik: sir(c) };
  }
  const bul = (B, id, onem, baslik, metin, cozum, kr) => B.push({ id, onem, baslik, metin, yer: [], cozum, kural: kr || '', kaynak: '', durum: '' });
  /** L: [{ ad: 'statik proje', yazilar: [...] }, { ad: 'mimari proje', yazilar }, { ad: 'keşif', yazilar }] */
  function karsilastir(L) {
    const B = [], S = (L || []).map(x => Object.assign({ ad: x.ad }, sinif(x.yazilar))).filter(x => x.beton.length || x.celik.length), yaz = a => a.map(([k, n]) => `${TAM[k] || k} (${n} yerde)`).join(', ');
    for (const s of S) if (s.beton.length > 1) bul(B, 'beton-iki-sinif', 2, 'İki ayrı beton sınıfı yazıyor', `${s.ad}: ${yaz(s.beton)}.`, 'Kolon ve döşeme için bilerek ayrı seçilmişse metrajda da ayrı kalem olmalı; değilse pafta düzeltilmeli.', 'beton');
    for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) { const a = S[i].beton[0], b = S[j].beton[0]; if (a && b && !S[j].beton.some(x => S[i].beton.some(y => y[0] === x[0]))) bul(B, 'beton-farkli', 3, 'Beton sınıfı tutmuyor', `${S[i].ad} ${TAM[a[0]]}, ${S[j].ad} ${TAM[b[0]]} diyor.`, `Statik proje esastır; ${S[j].ad} düzeltilmeli. Birim fiyat pozu sınıfa göre değişir (${POZ[a[0]]} ya da ${POZ[b[0]]}).`, 'beton'); }
    // TBDY 2018 madde 7.2.5.1: betonarme binada en az C25; madde 7.2.5.3 b: B420C ve B500C, koşullu S420
    for (const s of S) { const b = s.beton[0]; if (b && b[0] < 25) bul(B, 'beton-dusuk', 3, 'Beton sınıfı C25’ten düşük', `${s.ad}: taşıyıcı beton ${TAM[b[0]]} yazıyor.`, 'Yeni betonarme binada en az C25/30 kullanılır; eski proje değilse sınıf statikçiye sorulmalı.', 'beton');
      if (s.celik.some(([k]) => /0B$/.test(k)) && !s.celik.some(([k]) => /0C$/.test(k))) bul(B, 'celik-b', 2, 'Donatı çeliği B sınıfı yazıyor', `${s.ad}: ${s.celik.map(([k]) => k).join(', ')}.`, 'Deprem yükü alan elemanda B420C ya da B500C istenir; sınıf statikçiye sorulmalı.', 'beton'); }
    const yeni = S.filter(s => s.celik.some(([k]) => /S?220/.test(k))); for (const s of yeni) if (!s.celik.some(([k]) => /420|500/.test(k))) bul(B, 'celik-s220', 3, 'Donatı çeliği S220 yazıyor', `${s.ad}: donatı S220.`, 'Betonarme taşıyıcıda nervürlü B420C ya da B500C kullanılır; sınıf statikçiye sorulmalı.', 'beton');
    return B;
  }
  /** Donatı çap listeleri: a, b = { ad, rows: [{ d, kg }] } (etiketlerden toplanan ile paftadaki ya da keşifteki tablo). 100 kg altındaki fark ve etriye çapı (6) sessiz geçilir. */
  function capFarki(a, b) {
    const B = [], m = x => new Map((x.rows || []).filter(r => r.kg > 0).map(r => [+r.d, r.kg])), A = m(a), C = m(b); if (!A.size || !C.size) return B; const cap = L => L.map(d => 'Ø' + d).join(', '), top = x => [...x.values()].reduce((t, v) => t + v, 0), f = v => Math.round(v).toLocaleString('tr-TR');
    const yA = [...A.keys()].filter(d => !C.has(d) && A.get(d) >= 100).sort((x, y) => x - y), yC = [...C.keys()].filter(d => !A.has(d) && C.get(d) >= 100).sort((x, y) => x - y);
    if (yA.length || yC.length) bul(B, 'cap-listesi', 3, 'Donatı çapları tutmuyor', [yA.length ? `${cap(yA)} yalnız ${a.ad} listesinde` : '', yC.length ? `${cap(yC)} yalnız ${b.ad} listesinde` : ''].filter(Boolean).join('; ') + '.', 'Tablo eski paftadan kalmış olabilir; demir siparişinden önce statikçiye sorulmalı.', '');
    const tA = top(A), tC = top(C); if (Math.min(tA, tC) >= 500 && Math.abs(tA - tC) / Math.max(tA, tC) > 0.1) bul(B, 'demir-toplam', 2, 'Demir toplamı tutmuyor', `${a.ad}: ${f(tA)} kg, ${b.ad}: ${f(tC)} kg (fark %${Math.round(Math.abs(tA - tC) / Math.max(tA, tC) * 100)}).`, 'Etiketlerde eleman ya da kat tekrarı ayrı yazılmış olabilir; küçük olan sayı eksik olabilir.', '');
    return B;
  }
  const betonPoz = s => POZ[s] || null, tamAd = s => TAM[s] || '';
  return { sinif, karsilastir, capFarki, betonPoz, tamAd };
});
