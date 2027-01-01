/* Metraj Aracı – hesap çekirdeği
 * DXF modelini (dxf.js) metre cinsinden şekillere çevirir, odaları bulur, oda oda metraj çıkarır.
 * Tarayıcıda window.MetrajCore, Node'da module.exports.
 */
(function (root) {
  'use strict';
  const DXF = root.MetrajDXF || (typeof require !== 'undefined' ? require('./dxf.js') : null);
  const BIR = root.MetrajBirlesik || (typeof require !== 'undefined' ? require('./birlesik.js') : null); // katları üst üste bindirme
  const TES = root.MetrajTesisat || (typeof require !== 'undefined' ? require('./tesisat.js') : null); // mekanik, elektrik
  const MEK = root.MetrajMekan || (typeof require !== 'undefined' ? require('./mekan.js') : null); // görünüşler, adsız mekânlar, kapı ve boşluklar
  const DON_TABLO = /^(RESUMO (DO|DE) ACO|RESUMEN (DE|DEL) (ACERO|HIERRO))/; // donatı özet tablosunun başlığı: yalnız statik paftada olur
  let DOZ = null; try { DOZ = root.MetrajDonatiOzet || (typeof require !== 'undefined' ? require('./donati-ozet.js') : null); } catch (e) { DOZ = null; } // paftadaki donatı özet tabloları

  const KIR = root.MetrajKiris || (typeof require !== 'undefined' ? require('./kiris.js') : null); // kiriş altındaki duvarlar
  const CAT = root.MetrajCati || (typeof require !== 'undefined' ? require('./cati.js') : null); // çatı planı

  const UNITS = { mm: 0.001, cm: 0.01, m: 1, inch: 0.0254, ft: 0.3048 };
  const INSUNITS = { 1: 'inch', 2: 'ft', 4: 'mm', 5: 'cm', 6: 'm' };

  // ---------------- Türkçe metin yardımcıları ----------------
  const NORM_CACHE = new Map();
  function norm(s) {
    const k = String(s || '');
    let v = NORM_CACHE.get(k);
    if (v !== undefined) return v;
    v = k.toLocaleUpperCase('tr-TR')
      .replace(/İ/g, 'I').replace(/Ş/g, 'S').replace(/Ğ/g, 'G').replace(/Ü/g, 'U').replace(/Ö/g, 'O').replace(/Ç/g, 'C').replace(/Â/g, 'A').replace(/Î/g, 'I').replace(/Û/g, 'U');
    if (NORM_CACHE.size > 250000) NORM_CACHE.clear();
    NORM_CACHE.set(k, v);
    return v;
  }

  // Katman adı kalıpları (normalize edilmiş, büyük harf, Türkçe harfsiz)
  const RX = {
    room: /(^|[^A-Z])(ODA|ODALAR|MAHAL|MEKAN|ROOM|ROOMS|SPACE|SPACES|HACIM|BOLUM|ZONE|A-AREA|ALAN SINIR|ODA SINIR)([^A-Z]|$)|ODASINIR|MAHALSINIR/,
    wall: /DUVAR|WALL|KOLON|COLUMN|COLS|PERDE|BETONARME|BETON|BRIKET|TUGLA|GAZBETON|BIMS|YIGMA|PARAPET DUVAR|A-WALL|S-COL/,
    window: /PENCERE|PENC|WINDOW|PNC|GLAZ|DOGRAMA|VITRIN|CAMEKAN/,
    wet: /(^|[^A-Z])(WC|W\.C|DUS|BANYO|ABDEST|ABDESTHANE|LAVABO|LVB|TUVALET|HELA|ISLAK HACIM|SAUNA|HAMAM)/,
    door: /KAPI|DOOR|(^|[^A-Z])KP([^A-Z]|$)/,
    ignore: /DIM|OLCU|AKS|GRID|DEFPOINTS|MOBILYA|FURN|ESYA|BITKI|PLANT(?!A([^A-Z]|$))|TREE|AGAC|PEYZAJ|YAZI|TEXT|TXT|(^|[^A-Z])NOT([^A-Z]|$)|BASLIK|ANTET|CERCEVE|FRAME|VIEWPORT|VPORT|KESIT|HIDDEN|GIZLI|KOT|ISIM|ETIKET|LABEL|TAG|ANNO|SEMBOL|SYMBOL|OK$|ARROW|PAFTA|LOGO|KUZEY|NORTH|IMAJ|IMAGE|XREF|ARKA ?PLAN/,
    vertical: /SIVA|BOYA|FAYANS|KAPLAMA|ALCI|LAMBRI|DUVAR KAGIDI|DUVARKAGIDI|PANO|IZOLASYON DUVAR|MANTOLAMA|DIS CEPHE|CEPHE/,
    linear: /SUPURGELIK|DENIZLIK|KORKULUK|PARAPET|SOVE|KUPESTE|DERZ|OLUK|BORU|KABLO|(^|[^A-Z])HAT([^A-Z]|$)|KANAL|TRAVERS|CITA|PROFIL|KOSEBENT|BORDUR|SACAK|DAMLALIK|SUZGEC|LENTO|HATIL|KIRIS|SILME/,
    plaster: /SIVA|PLASTER/,
    roomArea: /(^|[^A-Z0-9])M2([^A-Z0-9]|$)|M²|(^|[^A-Z])(ALAN|AREA|NET ALAN)([^A-Z]|$)/,
    areaLayer: /SERAMIK|PARKE|SAP|LAMINE|MERMER|GRANIT|HALI|DOSEME|ZEMIN|TAVAN|ASMA|BETON ZEMIN|EPOKSI|TARAMA|HATCH|KAROLAJ|TAS|CATI|MEMBRAN|SERILIM/
  };

  const OPEN_RX = /^([A-Z]{1,5}\d{0,2}'?)\s*[\/ :-]?\s*(\d{2,3})\s*[\/X*]\s*(\d{2,3})/;
  const CODE_RX = /^(?!T[Iİ]P\b)(?:[A-Z0-9]{1,3}|[A-Z0-9]{1,2}(?:\.[A-Z0-9]{1,2}){1,2}\.?)\s*[-.]\s*\d{1,3}[A-Z]?$/; // TİP-1 malzeme etiketidir, mahal no değil
  // odanın içindeki eşyanın ve nişin adı: aynı yüzeyde gerçek bir oda adı varsa ayrı mekân sayılmaz (tek başına kapalı bir hacimdeyse kendi mekânıdır)
  const ESYA_AD = /^(KOMBI|KLIMA|DOLAP|GOMME DOLAP|GARDIROP|GARDROP|VESTIYER|PORTMANTO|BUZDOLABI|BUZ ?DOL|FIRIN|OCAK|DAVLUMBAZ|CAM(ASIR)?\.? ?MAK|BUL(ASIK)?\.? ?MAK|KURUTMA|AYK|AYAKKABI|RAF|SONT|BATARYA|KUVET|DUSAKABIN|DRY(ER)?$|WASHER|FRIDGE|OVEN|WARDROBE|LAVADORA|LAVAVAJILLAS|FRIGORIFICO|ARMARIO|HORNO)/;
  // duvara yaslanan dış yerlerin yazıları: bina girişi sahanlığı ve kapı üstü saçağı (markiz)
  const GIRIS_AD = /(BINA|ANA|BLOK|APARTMAN|DAIRE|SERVIS|YAPI) ?GIRIS|^GIRIS( SAHANLIGI| PLATFORMU)?$|MAIN ENTRANCE|^ENTRANCE|ENTRADA|ACCESO/, MARKIZ_AD = /MARKIZ|SUNDURMA|KANOPI|GIRIS SACAG|CANOPY|AWNING|MARQUESINA|TOLDO/;
  const ROOM_WORDS = /SALON|OTURMA|YATAK|MUTFAK|BANYO|(^|[^A-Z])WC([^A-Z]|$)|TUVALET|ANTRE|GIRIS|HOL|KORIDOR|BALKON|(^|[^A-Z])ODA|COCUK|EBEVEYN|DEPO|KILER|GIYINME|CAMASIR|TERAS|MERDIVEN|OFIS|BURO|YEMEK|VESTIYER|LOBI|SIGINAK|DUS|LAVABO|HAMAM|SAUNA|KAZAN|OTOPARK|GARAJ|BEKLEME|TOPLANTI|MUDUR|SEKRETER|ARSIV|SINIF|LABORATUVAR|REVIR|KANTIN|ATOLYE|SERVIS|ASANSOR|SAHANLIK|KOMBI|HAVALANDIRMA|MESCIT|KUTUPHANE|CALISMA|MISAFIR|AILE|KIS BAHCESI|BAHCE|GALERI|ASMA KAT|PATIO|LIVING|BEDROOM|KITCHEN|BATH|TOILET|CORRIDOR|STORAGE|OFFICE|HALL|LOBBY|ENTRANCE|DINING|LAUNDRY|CLOSET/;

  /** Yatay yazının tahmini yarı genişliği (m). */
  const yaziYari = t => Math.max(0.1, Math.min(2.5, Math.max(...String(t.text).split('\n').map(x => x.length)) * (t.h || 0.1) * 0.35));
  function areaTextValue(t) {
    const s = String(t).replace(/\s+/g, ' ');
    let m = s.match(/(\d{1,3}(?:\.\d{3})+,\d{1,2}|\d+(?:[.,]\d+)?)\s*(?:m2|m²|m\^2|m\s*2|M2|M²)/i);
    if (!m) m = s.match(/(?:A|ALAN|NET|BRUT|BRÜT)\s*[:=]\s*(\d+(?:[.,]\d+)?)/i);
    if (!m) return null;
    const v = parseFloat(/\.\d{3},/.test(m[1]) ? m[1].replace(/\./g, '').replace(',', '.') : m[1].replace(',', '.'));
    return Number.isFinite(v) ? v : null;
  }

  /** Çok satırlı oda etiketi ("Z.K.-01 / ANTRE / 8.42 m²"): numara, ad ve alan satırlarını ayırır. */
  function labelParts(t) {
    const lines = String(t || '').split('\n').map(x => x.trim()).filter(Boolean);
    const out = { code: '', name: '', area: null };
    for (const ln of lines) {
      if (!out.code && CODE_RX.test(norm(ln))) { out.code = ln; continue; }
      const v = areaTextValue(ln);
      if (v !== null && out.area === null && ((ln.match(/[A-Za-zÇĞİÖŞÜçğıöşü]/g) || []).length <= 3 || /^(NET |BRUT )?ALANI?\s*[:=]/.test(norm(ln)))) { out.area = v; continue; }
      if (!out.name && nameScore(ln) > 0.15) { out.name = ln;
        // ad iki satıra bölünmüş: "KAT / HOLÜ", "YANGIN / GÜV. HOLÜ", "YATAK / ODASI"
        const sn = lines[lines.indexOf(ln) + 1], ns = sn ? norm(sn).trim() : ''; if (sn && (ln + sn).length <= 30 && !/[\d:=%]/.test(sn) && ((!ROOM_WORDS.test(norm(ln)) && ROOM_WORDS.test(ns)) || /^(ODASI|HOLU?|ALANI|SALONU|MERDIVENI|BOSLUGU|DAIRESI|MAHALLI|KORIDORU)$/.test(ns)) && nameScore(sn) >= 1.4) out.name = ln + ' ' + sn; }
    }
    return out;
  }

  /** Metin oda adı olabilir mi? 0: hayır, büyük sayı: daha olası. */
  const KAT_ADI_RX = /^((\d{1,2}|[BZCAN]|ZEMIN|BODRUM|NORMAL|ASMA|CATI|CATI ARASI|TERAS|(ON|YIRMI|OTUZ)?\s?(BIRINCI|IKINCI|UCUNCU|DORDUNCU|BESINCI|ALTINCI|YEDINCI|SEKIZINCI|DOKUZUNCU)|ONUNCU|YIRMINCI|OTUZUNCU)\s*\.?\s*)+(KAT|KATI|BODRUM)$/;
  function nameScore(t) {
    const s = String(t || '').trim();
    if (!s) return 0;
    if (/^\s*(MN|MENFEZ)\s*:/i.test(s)) return 0.2;
    if (s.includes('\n')) { const lp = labelParts(s); if (lp.name && lp.name !== s && (lp.code || lp.area !== null)) { const v = nameScore(lp.name); return v >= 1 ? v + (lp.code ? 0.5 : 0) + (lp.area !== null ? 0.5 : 0) : v; } }
    const letters = (s.match(/[A-Za-zÇĞİÖŞÜçğıöşüÂâÎîÛû]/g) || []).length;
    if (letters < 2) return 0;
    const n = norm(s);
    if (SHAFT_RX.test(n.split('\n')[0].trim())) return 0; // H.B., şaft: oda değil
    if (MEK && MEK.cumleMi(s) || (s.length > 90 && !s.includes('\n'))) return 0.2; // yönetmelik ya da yapım notu: cümle, ad değil
    if (/KACIS\w*\s*(MESAFE\w*)?\s*[:=]?\s*\d+([.,]\d+)?\s*M\b/.test(n)) return 0.2; // "YANGIN KAÇIŞI 43,15M": kaçış mesafesi yazısı
    if (/^(SUS|SOVE|KAT) (CIKMA|SILME)\w*$|(^|\s)(BRIKET|TUGLA|GAZBETON|BIMS)(\s|$)/.test(n.trim()) && !ROOM_WORDS.test(n)) return 0.3; // "süs çıkması", "TAM DOLU BRİKET": cephe ve duvar notu
    if (/^MN\b|^MENFEZ|ASPIRAT|TAVANDAN|HAVL\.|^[KP]\s*:\s*\d|\bH\s*:\s*\d/.test(n) && !ROOM_WORDS.test(n.replace(/HAVL\..*/, ''))) return 0.2; // "MN:30/30 h:250", "TAVANDAN HAVL."
    if (/^(H|K|A|KOT|H\s*=|±|\+|-)\s*[=:]?\s*[\d.,±+-]+/.test(n) && letters <= 3) return 0;
    if (/^[\d.,\s×xX*/+-]+(M|CM|MM|M2|M²)?$/.test(n)) return 0;
    if (areaTextValue(s) !== null && letters <= 6) return 0;
    if (/^(D|P|K|PK|PN|KP|W|DR)\s*-?\s*\d+$/.test(n)) return 0.2; // kapı/pencere etiketi (P1, K2)
    if (/(^|[^A-Z])H\s*[=:]\s*\d/.test(n) && !s.includes('\n') && !ROOM_WORDS.test(n)) return 0.2; // "MURETA h=0,62m", "GRADIL h=1,58m": yükseklik notu
    if (/(^|\s)(KAPI(SI)?|PENCERE(SI)?|DILATASYON|DERZ|KORKULUK|PARAPET|SURGULU)(\s|$)/.test(n) && !ROOM_WORDS.test(n)) return 0.2; // "SÜRGÜLÜ KAPI", "DİLATASYON": eleman notu, oda değil
    if (OPEN_RX.test(n)) return 0.2; // LK1 100/220, ALP1/180/240
    if (/^(TIP|TİP)\s*-?\s*\d+$/.test(n) || /^(DOS|DUV|TAV|DÖŞ)\s*:?$/.test(n)) return 0; // malzeme tip etiketi
    if (/^(DOS|DÖŞ|DUV|TAV|SUP|SÜP)[A-ZÇĞİÖŞÜ]*\.?\s*:/.test(n)) return 0; // "Duv : Tip 1" kaplama satırı
    if (/\d{2,3}\s*[X*]\s*\d{2,3}/.test(n) && !ROOM_WORDS.test(n)) return 0.3; // ölçülü eşya etiketi
    if (/\d{2,3}\s*[X*×]\s*\d{2,3}/.test(n) && (/\bCM\b|TEKNE|LAVABO|KLOZET|PISUAR|PİSUAR|EVYE|DOLAP|MASA|BATARYA|KABİN|KABIN/.test(n))) return 0.3; // "DUŞ TEKNESİ 70X70 cm": eşya
    if (/^\(/.test(s) || /ESASTIR|ESASTİR/.test(n)) return 0.3; // "(Asansör Avan Projesi Esastır)": not
    // pafta/bölüm notları ve malzeme yazıları oda adı değildir ("1 NOLU BAĞIMSIZ BÖLÜM", "DETAY 2", "PVC DOĞRAMA", "%20 HESABI")
    if (/NOLU|BAGIMSIZ|(^|\s)BAG\s*\.?\s*BOLUM|NITELIGI|DETAY|PLANI|HESABI|KESIT|GORUNUS|OLCEK|PAFTA|EMSAL|TAKS|KAKS|^%|\bKAT PLANI\b/.test(n)) return 0.3;
    if (!ROOM_WORDS.test(n) && /DOGRAMA|PVC|TOPRAK|DOLGU|YALITIM|IZOLASYON|MEMBRAN|GEOTEKSTIL|DRENAJ|GROBETON|BLOKAJ|SIVA|BOYA|ALUMINYUM|PROFIL|DENIZLIK|PARAPET|KORKULUK|SUBASMAN/.test(n)) return 0.3;
    if (/\d\s*(M2|M²)?\s*[*×=<>]\s*\d/.test(n) || /MALZEME|YAPILABILIR/.test(n)) return 0.3; // "80.27 M2 * 0.2 = 16.05 M2 BALKON YAPILABİLİR": hesap notu
    // çatı planı ve kot yazıları, firma/adres satırları oda adı değildir ("EĞİM % 33", "SAÇAK KOTU", "+9.97 Ç.KAT(1172.00)", "... LTD. ŞTİ.")
    if (/^EGIM\b|^%\s*\d|(^|\s)(SACAK|MAHYA|DERE|OLUK)(\s|$)|SACAK KOTU/.test(n)) return 0.2;
    if (/^(%%P|±|\+|-)\s*\d{1,4}[.,]\d{2}/.test(n)) return 1; // kot yazısı: alanı bulmaya yarar ama oda adı değildir (aşağıda "Adı okunamayan alan" olur)
    if (/\bLTD\b|\bSTI\b|\bA\.\s?S\.?$|\bTIC\b\.?|\bSAN\.|\bMUH\.|\bMAH\.|\bMAHALLESI\b|\bCAD\.|\bCADDESI\b|\bSOK\.|\bSOKAK\b|\bBULVARI\b/.test(n)) return 0;
    if (/^BETONARME$/.test(n.trim())) return 0.2;
    if (/^(ALN|ALAN|DOS|DUV|TAV|SUP|SUPURGELIK|TAVAN|DUVAR|DOSEME|ZEMIN)\s*[.:=]*$/.test(n.trim())) return 0; // mahal kutusunun satır başlığı
    if (!ROOM_WORDS.test(n) && /(^|\s)(KUTUSU|KUTU|PANOSU|PANO|KOLLEKTOR(U)?|KOLEKTOR(U)?|SAYAC(I|LAR)?|BACA(SI)?|MENFEZ(I)?|PETEK|RADYATOR|SUZGEC|EGIM)(\s|$)/.test(n)) return 0.3; // "KOLLEKTÖR VE ELEKTRİK KUTUSU", "ŞÖNT BACA": tesisat parçası
    if (/^(MESKEN|KONUT|NITELIGI|BAGIMSIZ|ISYERI|IS YERI)\s*[.:]*$/.test(n.trim())) return 0.3; // bağımsız bölümün niteliği, mekân adı değil
    if (MALZEME_AD.test(n.trim())) return 0.3; // "SERAMİK", "LAMİNAT PARKE", "KAROLAM": kaplama malzemesi, mekân adı değil
    if (/(^|\s)(KAT|INSAAT|KULLANIM|TOPLAM|BRUT|EMSAL|OTURUM|TABAN|PARSEL|ARSA)\w*\s*(ALANI?)?\s*:+\s*:?\s*\d/.test(n) || /\d\s*(M2|M²)?\s*[<>]\s*\d/.test(n)) return 0.3; // "BODRUM KAT ALAN:644,00 m²": alan hesabı satırı
    if (/^(TAVAN|DOSEME|TABAN|ZEMIN|ALT|UST|KIRIS ALTI|SACAK|SUBASMAN)\s*KOTU?\b|^KOTU?\s*[:=]/.test(n)) return 0.2; // "tavan kotu:-1.10"
    if (KAT_ADI_RX.test(n.trim()) || /(^|\s)KAPA(GI|K)(\s|$)/.test(n)) return 0.3; // "ZEMİN KAT", "ÇATI ÇIKIŞ KAPAĞI": mekân adı değil
    if (/^(KOMBI|KLIMA|BUZDOLABI|FIRIN|OCAK|KAZAN|(BULASIK|CAMASIR) MAK\w*)\.?$/.test(n.trim())) return 1.6; // cihaz yazısı: odanın kendi adı varsa o seçilir
    if (/^(\d+\s*\.\s*|DAIRE\s+|BINA\s+|ANA\s+)GIRISI?$/.test(n.replace(/\s+/g, ' ').trim())) return 1.2; // "DAİRE GİRİŞİ": ok yazısı
    if (/^\d+\s*\.\s*GIRIS\b/.test(n)) return 1.2; // "1. GİRİŞ": bina giriş oku yazısı; odada asıl ad (SALON) varsa o seçilir
    if (/^(ELK|ELEKTRIK|TELEKOM|TELEFON|SIHHI TESISAT|MEKANIK|TESISAT|PIS SU|HAVALANDIRMA|YANGIN)\.?\s*SAFTI?$/.test(n.split('\n')[0].trim())) return 2; // tesisat şaftı
    if (/DAYANIKLI|DAYANIMLI|SIZDIRMAZ/.test(n) && !ROOM_WORDS.test(n)) return 0.2; // "Yangına 90 dk dayanıklı", "Duman sızdırmaz kapı": kapı notu
    if (/IZDUSUM/.test(n)) return 0.2; // "İZDÜŞÜM": üstteki elemanın yere düşen çizgisi
    if (/(CAKTIR|CEKTIR|MALIDIR|MELIDIR|MISTIR|MUSTUR|EDILIR|YAPILIR|OLUNUR)\.?$/.test(n.trim())) return 0.2; // "Döşeme yapılmayacaktır.": cümle, ad değil
    if (/^(AYK|ATIK B(ACASI)?|COP B(ACASI)?)\.?$|(^|\s)NISI?$/.test(n.trim())) return 0.3; // "AYK.", "Atık B.", "MUTFAK NİŞİ": oda içindeki küçük yer, odanın adı değil
    if (/(TABAN|TAVAN|DOSEME|ZEMIN) KOTU/.test(n)) return 0.2; // "OTOPARK TABAN KOTU 1087.00"
    if (/^(CAM|CAMASIR|BUL|BULASIK|KUR|KURUTMA)\.?\s*MAK\w*\.?$|^BUZD\.?$/.test(n.trim())) return 1.6; // "ÇAM.MAK.", "BUZD.": cihaz yeri
    let sc = 1;
    if (ROOM_WORDS.test(n) || /(^|[\s.])OD\.?$|^(HIDROFOR|JENERATOR|TRAFO|SU DEPOSU|Y\.? ?G\.? ?H\.?)$/.test(n.trim())) sc += 3;
    if (letters >= 3) sc += 0.5;
    if (s.length > 40) sc -= 0.7;
    return Math.max(sc, 0.1);
  }

  // ---------------- geometri ----------------
  function polyArea(pts) {
    // İlk köşeye göre işaretli üçgenler. Büyük dünya koordinatlarının
    // çarpımlarını birbirinden çıkarmadan aynı alanı hesapla.
    if (pts.length < 3) return 0;
    const o = pts[0];
    let a = 0;
    for (let i = 1; i + 1 < pts.length; i++) {
      const p = pts[i], q = pts[i + 1];
      a += (p.x - o.x) * (q.y - o.y) - (q.x - o.x) * (p.y - o.y);
    }
    return a / 2;
  }
  function polyLen(pts, closed) {
    let L = 0;
    const n = pts.length, segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) { const p = pts[i], q = pts[(i + 1) % n]; L += Math.hypot(q.x - p.x, q.y - p.y); }
    return L;
  }
  function centroid(pts) {
    const A = polyArea(pts);
    if (Math.abs(A) < 1e-12) {
      let x = 0, y = 0; pts.forEach(p => { x += p.x; y += p.y; });
      return { x: x / pts.length, y: y / pts.length };
    }
    let cx = 0, cy = 0;
    for (let i = 0, n = pts.length; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n], f = p.x * q.y - q.x * p.y;
      cx += (p.x + q.x) * f; cy += (p.y + q.y) * f;
    }
    return { x: cx / (6 * A), y: cy / (6 * A) };
  }
  function bbox(pts) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of pts) { if (p.x < x0) x0 = p.x; if (p.y < y0) y0 = p.y; if (p.x > x1) x1 = p.x; if (p.y > y1) y1 = p.y; }
    return { x0, y0, x1, y1 };
  }
  function inPoly(pt, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i], b = pts[j];
      if ((a.y > pt.y) !== (b.y > pt.y) && pt.x < (b.x - a.x) * (pt.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  }
  function distSeg(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
    let t = L2 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
  }
  function fmtK(v) { return (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v).toFixed(2).replace('.', ','); }
  function titleCase(t) { return t.toLocaleLowerCase('tr').replace(/(^|\s)(\S)/g, (a, b, c) => b + c.toLocaleUpperCase('tr')).replace(/Zemın/g, 'Zemin').replace(/Planı/g, 'Planı'); }
  function distToBoundary(p, pts) {
    let d = Infinity;
    for (let i = 0, n = pts.length; i < n; i++) d = Math.min(d, distSeg(p, pts[i], pts[(i + 1) % n]));
    return d;
  }
  /** İçeride kalan bir nokta (ağırlık merkezi dışarıdaysa tarama ile). */
  function interiorPoint(pts) {
    const c = centroid(pts);
    if (inPoly(c, pts)) return c;
    const b = bbox(pts);
    let best = null, bestD = -1;
    for (let k = 1; k < 12; k++) {
      const y = b.y0 + (b.y1 - b.y0) * k / 12;
      const xs = [];
      for (let i = 0, n = pts.length; i < n; i++) {
        const a = pts[i], q = pts[(i + 1) % n];
        if ((a.y > y) !== (q.y > y)) xs.push(a.x + (y - a.y) * (q.x - a.x) / (q.y - a.y));
      }
      xs.sort((u, v) => u - v);
      // her tarama çizgisinde en geniş aralığın ortası aday (büyük şekillerde hız için)
      let wi = -1, ww = -1;
      for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > ww) { ww = xs[i + 1] - xs[i]; wi = i; }
      if (wi < 0) continue;
      const p = { x: (xs[wi] + xs[wi + 1]) / 2, y };
      const d = pts.length <= 200 ? Math.min(ww / 2, distToBoundary(p, pts)) : ww / 2;
      if (d > bestD) { bestD = d; best = p; }
    }
    return best || c;
  }
  /** Adaları (kolon, çekirdek) olan mekânın boş yerinde bir nokta. */
  function adaliNokta(pts, ada) { const b = bbox(pts); let en = null; for (let k = 1; k < 40; k++) { const y = b.y0 + (b.y1 - b.y0) * k / 40 + 1e-5, X = []; for (const P of [pts].concat(ada.map(g => g.pts))) for (let i = 0; i < P.length; i++) { const a = P[i], q = P[(i + 1) % P.length]; if ((a.y > y) !== (q.y > y)) X.push(a.x + (y - a.y) * (q.x - a.x) / (q.y - a.y)); } X.sort((u, v) => u - v); for (let i = 0; i + 1 < X.length; i += 2) { const p = { x: (X[i] + X[i + 1]) / 2, y }, w = X[i + 1] - X[i]; if (en && w / 2 < en.d) continue; const d = Math.min(w / 2, distToBoundary(p, pts), ...ada.map(g => distToBoundary(p, g.pts))); if (!en || d > en.d) en = { p, d }; } } return en ? en.p : interiorPoint(pts); }
  /** Kutuları aradaki boşluk ≤ gap olacak şekilde kümele. Dönüş: [{x0,y0,x1,y1,members}] */
  function clusterBoxes(boxes, gap) {
    const n = boxes.length, par = boxes.map((_, i) => i);
    const find = i => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
    const order = boxes.map((b, i) => i).sort((a, b) => boxes[a].x0 - boxes[b].x0);
    for (let u = 0; u < n; u++) {
      const A = boxes[order[u]];
      for (let v = u + 1; v < n; v++) {
        const B = boxes[order[v]];
        if (B.x0 > A.x1 + gap) break;
        if (B.y0 <= A.y1 + gap && A.y0 <= B.y1 + gap) par[find(order[u])] = find(order[v]);
      }
    }
    // zincirleme birleşmeler için: kümeleri kutu olarak tekrar birleştir
    let groups = new Map();
    boxes.forEach((b, i) => { const r = find(i); let g = groups.get(r); if (!g) groups.set(r, g = { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1, members: [] }); g.members.push(i); g.x0 = Math.min(g.x0, b.x0); g.y0 = Math.min(g.y0, b.y0); g.x1 = Math.max(g.x1, b.x1); g.y1 = Math.max(g.y1, b.y1); });
    let out = Array.from(groups.values()), merged = true;
    while (merged) {
      merged = false;
      for (let i = 0; i < out.length && !merged; i++) for (let j = i + 1; j < out.length; j++) {
        const A = out[i], B = out[j];
        if (B.x0 <= A.x1 + gap && A.x0 <= B.x1 + gap && B.y0 <= A.y1 + gap && A.y0 <= B.y1 + gap) {
          A.x0 = Math.min(A.x0, B.x0); A.y0 = Math.min(A.y0, B.y0); A.x1 = Math.max(A.x1, B.x1); A.y1 = Math.max(A.y1, B.y1); A.members.push(...B.members); out.splice(j, 1); merged = true; break;
        }
      }
    }
    return out;
  }

  /** İnce kapalı şeklin uzun kenarı (dikdörtgen eşdeğeri). */
  function longSide(area, perim) {
    const disc = perim * perim - 16 * area;
    if (disc < 0) return perim / 4;
    return (perim + Math.sqrt(disc)) / 4;
  }

  // ---------------- dönüşüm / patlatma ----------------
  function mat(a, b, c, d, e, f) { return [a, b, c, d, e, f]; } // x' = a x + c y + e ; y' = b x + d y + f
  const I = mat(1, 0, 0, 1, 0, 0);
  function mul(m, n) { // m ∘ n
    return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
  }
  function ap(m, p) { return { x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] }; }
  function det(m) { return m[0] * m[3] - m[1] * m[2]; }
  function scaleOf(m) { return Math.sqrt(Math.abs(det(m))); }

  /**
   * DXF modelini düz primitif listesine çevir (çizim biriminde).
   * prim: {t:'seg'|'poly'|'arc'|'text'|'hatch', layer, ins (blok kökeni bilgisi), ...}
   */
  function flatten(doc, fo) {
    const out = [];
    const LY = doc.layers || {}, gizli = {}, gizliDahil = !!(fo && fo.gizliDahil);
    // kapalı (off) ya da donmuş (frozen) katman çizimde görünmez: metraja girmez, sayısı nota yazılır
    const gz = l => { const q = LY[l]; return q && (q.frozen || q.off) ? q : null; };
    const xrefs = new Set();
    const inserts = [], tum = []; // tum: iç içe bloklar dahil bütün blok yerleşimleri (tesisat cihazları kat bloğunun içinde olabilir)
    let insertSeq = 0;
    const MAXDEPTH = 8;

    function ocsMirror(e) { return e.ez !== undefined && e.ez < 0; }

    function walk(ents, m, parentLayer, depth, insRef, pc, pl, par) {
      for (const e of ents) {
        if (e.invisible) continue;
        const layer = (e.layer === '0' && parentLayer) ? parentLayer : e.layer;
        if (!gizliDahil) { const q = gz(layer); if (q && (e.type !== 'INSERT' || q.frozen)) { gizli[layer] = (gizli[layer] || 0) + 1; continue; } } // kapalı katmandaki bloğun içi kendi katmanıyla görünür
        // görünen renk ve çizgi tipi (lejant eşlemesi, boru ve hat ayrımı): nesnenin kendisi → blok → katman
        const lyr = LY[layer], col = e.color === 256 || e.color === undefined ? (lyr ? lyr.color : 7) : e.color === 0 ? (pc || 7) : e.color;
        const lt = e.lt === undefined ? (lyr && lyr.lt !== 'CONTINUOUS' ? lyr.lt : undefined) : e.lt === 'BYBLOCK' ? pl : e.lt === 'CONTINUOUS' ? undefined : e.lt;
        const at0 = out.length;
        const mm = ocsMirror(e) ? mul(m, mat(-1, 0, 0, 1, 0, 0)) : m;
        switch (e.type) {
          case 'LINE':
            out.push({ t: 'seg', layer, a: ap(m, e.a), b: ap(m, e.b), ins: insRef });
            break;
          case 'POLY': {
            if (e.verts.length < 2) break;
            // blok içindeki yaylar (tefriş, doğrama profili, döşeme deseni, bitki) metrajı etkilemez: daha seyrek nokta, daha az bellek
            let vv = e.verts;
            if (insRef && e.src === 'ELLIPSE' && vv.length > 24) vv = vv.filter((_, i) => i % 3 === 0);
            const pts0 = DXF.bulgeToPoints(vv, e.closed, insRef ? 10 : 3);
            const pts = pts0.map(p => ap(mm, p));
            const s = scaleOf(mm);
            const uniform = Math.abs(Math.hypot(mm[0], mm[1]) - Math.hypot(mm[2], mm[3])) < 1e-9 * Math.max(1, s);
            const len = uniform ? DXF.bulgeLength(e.verts, e.closed) * s : polyLen(pts, e.closed);
            out.push({ t: 'poly', layer, pts, closed: e.closed, len, src: e.src, approx: !!e.approx, ins: insRef });
            break;
          }
          case 'ARC': case 'CIRCLE': {
            const full = e.type === 'CIRCLE';
            const a0 = full ? 0 : e.a0, a1 = full ? Math.PI * 2 : e.a1;
            let pts = DXF.arcPoints(e.c.x, e.c.y, e.r, a0, a1, true, insRef ? (full ? 12 : 10) : (full ? 4 : 3)).map(p => ap(mm, p));
            if (full) pts.pop();
            let sweep = a1 - a0; while (sweep <= 0) sweep += Math.PI * 2;
            const s = scaleOf(mm);
            out.push({ t: full ? 'circle' : 'arc', layer, pts, c: ap(mm, e.c), r: e.r * s, sweep, len: e.r * s * sweep, ins: insRef });
            break;
          }
          case 'TEXT':
            if (e.text) { const ia = Math.atan2(m[1], m[0]) * 180 / Math.PI; out.push({ t: 'text', layer, p: ap(m, e.p), h: e.h * scaleOf(m), text: e.text, ham: e.ham, rot: ((e.rot || 0) + ia + 360) % 360, dr: ((e.drot !== undefined ? e.drot : (e.rot || 0)) + ia + 360) % 360, al: e.al, wf: e.wf, mt: e.mt ? { p: ap(m, e.mt.p), ap: e.mt.ap, w: e.mt.w * scaleOf(m), ls: e.mt.ls } : undefined, ins: insRef }); }
            break;
          case 'DIM':
            if (!insRef) out.push({ t: 'dim', layer, a: ap(m, e.p13), b: ap(m, e.p14), p: ap(m, e.p11), dline: ap(m, e.p10), measure: e.measure, text: e.text, dtype: e.dtype, rot: e.rot });
            break;
          case 'HATCH': {
            const loops = e.loops.map(L => DXF.bulgeToPoints(L.verts, true, insRef ? 10 : 3).map(p => ap(mm, p))).filter(l => l.length >= 3);
            if (loops.length) out.push({ t: 'hatch', layer, loops, pattern: e.pattern, ins: insRef });
            break;
          }
          case 'INSERT': {
            const blk = doc.blocks[e.name];
            if (blk && blk.xref && !blk.entities.length) xrefs.add(blk.xref);
            if (!blk || depth >= MAXDEPTH) break;
            for (let r = 0; r < Math.max(1, e.rows); r++) {
              for (let c = 0; c < Math.max(1, e.cols); c++) {
                const cos = Math.cos(e.rot), sin = Math.sin(e.rot);
                const off = { x: c * (e.dc || 0), y: r * (e.dr || 0) };
                // T = translate(p) * rotate * translate(off) * scale * translate(-base)
                let t = mat(1, 0, 0, 1, -blk.base.x, -blk.base.y);
                t = mul(mat(e.sx, 0, 0, e.sy, 0, 0), t);
                t = mul(mat(1, 0, 0, 1, off.x, off.y), t);
                t = mul(mat(cos, sin, -sin, cos, 0, 0), t);
                t = mul(mat(1, 0, 0, 1, e.p.x, e.p.y), t);
                if (ocsMirror(e)) t = mul(mat(-1, 0, 0, 1, 0, 0), t);
                const full = mul(m, t);
                const ref = { id: ++insertSeq, name: e.name, layer, parent: insRef || null };
                const startIdx = out.length, tk = { name: e.name, layer, par, p: ap(m, e.p), sx: Math.abs(e.sx), rot: Math.atan2(full[1], full[0]), prims: null, d: depth }; tum.push(tk);
                walk(blk.entities, full, layer, depth + 1, insRef || ref, col, lt, tk);
                tk.prims = [startIdx, out.length]; if (e.attribs.length) tk.at = e.attribs.filter(a => a.text).map(a => [a.tag, a.text]);
                if (!insRef) {
                  ref.prims = [startIdx, out.length];
                  ref.p = ap(m, e.p);
                  inserts.push(ref);
                }
                for (const at of e.attribs) if (at.text) out.push({ t: 'text', layer: at.layer === '0' ? layer : at.layer, p: ap(m, at.p), h: at.h * scaleOf(m), text: at.text, ham: at.ham, ins: insRef || ref, attrib: true, tag: at.tag });
              }
            }
            continue;
          }
          default: break;
        }
        for (let i = at0; i < out.length; i++) { out[i].col = col; if (lt !== undefined) out[i].lt = lt; }
      }
    }
    walk(doc.entities, I, null, 0, null);
    return { prims: out, inserts, tum, gizli, xrefs: [...xrefs] };
  }

  /** Ölçek (çizim birimi → m). Bellek için kopya yerine yerinde: fl.k o anki ölçektir,
   *  yeni birimle yeniden kurulursa yalnız oran uygulanır. Nokta nesneleri değiştirilmez, yenisi konur. */
  function scalePrims(fl, k) {
    const f = k / (fl.k || 1);
    if (Math.abs(f - 1) > 1e-12) {
      const sp = p => ({ x: p.x * f, y: p.y * f });
      for (const p of fl.prims) {
        if (p.a) p.a = sp(p.a);
        if (p.b) p.b = sp(p.b);
        if (p.p) p.p = sp(p.p);
        if (p.c) p.c = sp(p.c);
        if (p.pts) p.pts = p.pts.map(sp);
        if (p.loops) p.loops = p.loops.map(l => l.map(sp));
        if (p.r !== undefined) p.r = p.r * f;
        if (p.len !== undefined) p.len = p.len * f;
        if (p.h !== undefined) p.h = p.h * f;
        if (p.dline) p.dline = sp(p.dline);
        if (p.measure !== undefined && p.measure !== null) p.measure = p.measure * f;
        // başka birimli dosyadan gelmiş ölçü: kayıtlı ölçüm, ölçtüğü iki noktanın arasından onlarca kat büyük ya da küçükse onluk katı düzeltilir
        if (p.t === 'dim' && p.a && p.b && p.measure > 0 && !(p.dtype > 1)) { const dx = p.b.x - p.a.x, dy = p.b.y - p.a.y, L = Math.hypot(dx, dy), r = (p.rot || 0) * Math.PI / 180, g = p.dtype === 1 ? L : Math.abs(dx * Math.cos(r) + dy * Math.sin(r)), q = g > 0.05 ? p.measure / g : 1; if (q > 8 || q < 0.12) { const o = Math.pow(10, Math.round(Math.log10(q))); if (Math.abs(q / o - 1) < 0.02) p.measure /= o; } }
      }
      for (const r of fl.inserts) r.p = sp(r.p);
      if (fl.tum) for (const r of fl.tum) r.p = sp(r.p);
      fl.k = k;
    }
    return fl;
  }

  /** Alanı yazılmış odalar ve yazılı alanın çizimle karşılaştırması. oranci() → o => √(yazılı alan / duvardan duvara çizilen kutu): 1 ise k (birim → m) doğrudur, 0,4 ise çizim k'ya göre 2,5 kat büyüktür. */
  function alanYazilari(fl, roles, k) {
    const P = fl.prims, sp = q => ({ x: q.x * k, y: q.y * k }), T = []; for (const p of P) if (p.t === 'text') T.push({ t: 'text', layer: p.layer, p: sp(p.p), h: (p.h || 0) * k, text: p.text });
    const alanli = T.map(t => { const lp = labelParts(t.text); return lp.name && lp.area > 1 && lp.area < 3000 && nameScore(lp.name) >= 3 && !/BALKON|TERAS|OTOPARK/.test(norm(lp.name)) ? { p: t.p, A: lp.area } : null; }).filter(Boolean);
    // adı ve alanı ayrı yazılmış etiketler
    { const al = T.filter(t => areaTextValue(t.text) !== null), G = new Map(); for (const t of al) { const q = Math.floor(t.p.x) + ',' + Math.floor(t.p.y); if (!G.has(q)) G.set(q, []); G.get(q).push(t); }
      if (al.length) for (const t of T) { if (String(t.text).includes('\n') || nameScore(t.text) < 4 || /BALKON|TERAS|OTOPARK/.test(norm(t.text))) continue; let en = null; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const a of G.get((Math.floor(t.p.x) + i) + ',' + (Math.floor(t.p.y) + j)) || []) { if (a === t) continue; const d = Math.hypot(a.p.x - t.p.x, a.p.y - t.p.y); if (d < Math.max(0.3, t.h * 3) && (!en || d < en.d)) en = { d, v: areaTextValue(a.text) }; } if (en && en.v > 1 && en.v < 3000) alanli.push({ p: t.p, A: en.v }); } }
    const oranci = () => {
      // duvar çizgileri: ışınla en yakın duvara uzaklık
      const S = new Map(), C = 2, ek = (a, b) => { const x0 = Math.floor(Math.min(a.x, b.x) / C), x1 = Math.floor(Math.max(a.x, b.x) / C), y0 = Math.floor(Math.min(a.y, b.y) / C), y1 = Math.floor(Math.max(a.y, b.y) / C); if ((x1 - x0 + 1) * (y1 - y0 + 1) > 600) return; for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) { const q = i + ',' + j; let l = S.get(q); if (!l) S.set(q, l = []); l.push([a, b]); } };
      for (const p of P) { const r = roles[p.layer]; if (r !== 'wall' && r !== 'column' && r !== 'window') continue; if (p.t === 'seg') ek(sp(p.a), sp(p.b)); else if (p.t === 'poly') { const Q = p.pts.map(sp); for (let i = 0; i + 1 < Q.length; i++) ek(Q[i], Q[i + 1]); if (p.closed) ek(Q[Q.length - 1], Q[0]); } }
      const isin = (q, dx, dy) => { for (let n = 0; n < 25; n++) { let en = Infinity; const x = Math.floor(q.x / C) + dx * n, y = Math.floor(q.y / C) + dy * n; for (const [a, b] of S.get(x + ',' + y) || []) { const u = dx ? 'y' : 'x', v = dx ? 'x' : 'y', yon = dx || dy; if ((a[u] - q[u]) * (b[u] - q[u]) > 0 || Math.abs(a[u] - b[u]) < 1e-9) continue; const d = (a[v] + (b[v] - a[v]) * (q[u] - a[u]) / (b[u] - a[u]) - q[v]) * yon; if (d > 1e-6 && d < en) en = d; } if (en < Infinity) return en; } return null; };
      const oran = o => { const L = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => isin(o.p, x, y)); return L.some(v => v === null) ? null : Math.sqrt(o.A / ((L[0] + L[1]) * (L[2] + L[3]))); };
      return oran;
    };
    return { T, alanli, oranci };
  }
  /** Birimin son sınavı: odalarda yazan alanlar, çizilen odalarla hangi birimde en çok tutuyor? Seçilen birimden açıkça (üç katından) çok odada tutan başka birim varsa döner; o birim ülkenin sisteminde
   *  yoksa (disarida: true) birim değiştirilmez, yalnız uyarılır. En az 8 oda ister. */
  function alanBirimi(fl, roles, birim, sistem) {
    const say = {}, ADAY = BIRIM_SISTEM[sistem] || BIRIM_SISTEM.iki;
    const sina = u => { const { alanli, oranci } = alanYazilari(fl, roles, UNITS[u]); if (alanli.length < 8) return 0; const oran = oranci(), ad = Math.max(1, Math.floor(alanli.length / 500)); let n = 0; for (let i = 0; i < alanli.length; i += ad) { const v = oran(alanli[i]); if (v && Math.abs(v - 1) < 0.04) n += ad; } say[u] = n; return n / alanli.length; };
    // seçilen birim zaten tutuyorsa öbürleri aranmaz; yalnız inç, santimetreyle çizilip küçültülmüş paftaya benzediği için cm ile yeniden sınanır
    if (sina(birim) >= 0.15 && say[birim] >= 20) { if (birim !== 'inch') return null; sina('cm'); } else for (const u in UNITS) if (u !== birim) sina(u);
    const en = L => L.filter(u => say[u] >= 8).sort((a, b) => say[b] - say[a])[0], ic = en(ADAY), dis = en(Object.keys(UNITS).filter(u => !ADAY.includes(u))), simdi = say[birim] || 0;
    if (ic && ic !== birim && say[ic] > 3 * simdi) return { birim: ic, oda: say[ic], say };
    if (dis && say[dis] > 3 * Math.max(simdi, say[ic] || 0)) return { birim: dis, oda: say[dis], say, disarida: true };
    return null;
  }

  /** Öbür paftalardan başka ölçekte çizilmiş kat planı ("OTOPARK PLANI Ö: 1/100" yarı boyda): oda adlarının altındaki yazılı alanlar, duvardan duvara
   *  ölçülen kutunun hep aynı katıysa pafta o kat büyütülür ve çizimde boş bir yere taşınır; bütün ölçüler tek ölçeğe gelir. fl yerinde değişir.
   *  Dönüş: [{ ad, kat, eski: kutu, yeni: kutu }] (metre) */
  function paftaOlcekDuzelt(fl, roles, k) {
    const son = [], P = fl.prims, sp = q => ({ x: q.x * k, y: q.y * k }), A = [];
    for (const p of P) { if (p.t === 'poly' && p.pts.length >= 4 && p.pts.length <= 7) A.push({ t: 'poly', layer: p.layer, pts: p.pts.map(sp), closed: p.closed }); else if (p.t === 'seg' && Math.abs(p.a.x - p.b.x) + Math.abs(p.a.y - p.b.y) > 4.9 / k) A.push({ t: 'seg', layer: p.layer, a: sp(p.a), b: sp(p.b) }); }
    const { T, alanli, oranci } = alanYazilari(fl, roles, k);
    if (alanli.length < 5) return son;
    const GOR = MEK.gorunusler(A, T), ilk = t => String(t.text).split('\n')[0], plan = t => MEK.baslikTuru(ilk(t)) === 'plan' && MEK.KATLI.test(norm(ilk(t)));
    const ayni = (a, b) => a.basliklar.length === b.basliklar.length && a.basliklar.every(t => b.basliklar.includes(t)), F = [];
    for (const c of GOR.cerceveler) { if (c.basliklar.filter(plan).length !== 1 || c.basliklar.some(t => !plan(t))) continue; const i = F.findIndex(o => ayni(o, c)); if (i < 0) F.push(c); else if (c.A > F[i].A) F[i] = c; }
    if (!F.length) return son;
    const oran = oranci();
    const HEDEF = [2, 2.5, 4, 5, 10, 0.5, 0.4, 0.25, 0.2, 0.1], is = [];
    for (const c of F) { const R = alanli.filter(o => o.p.x > c.x0 && o.p.x < c.x1 && o.p.y > c.y0 && o.p.y < c.y1).map(oran).filter(v => v); if (R.length < 5) continue; const pay = f => R.filter(v => Math.abs(v / f - 1) < 0.07).length / R.length, bir = pay(1); let en = null; for (const f of HEDEF) { const q = pay(f); if (!en || q > en.q) en = { f, q }; } if (en.q >= 0.4 && en.q * R.length >= 4 && en.q > 2.5 * bir) is.push({ c, f: en.f }); }
    if (!is.length) return son;
    // boş yer: çizimde hiçbir şeyin olmadığı kutu
    const D = 10, dolu = new Set(), doldur = b => { for (let i = Math.floor(b.x0 / D); i <= Math.floor(b.x1 / D); i++) for (let j = Math.floor(b.y0 / D); j <= Math.floor(b.y1 / D); j++) dolu.add(i + ',' + j); };
    const kutusu = p => bbox(p.pts || (p.loops ? p.loops.flat() : p.a ? [p.a, p.b] : [p.p || p.c])); for (const p of P) { const b = kutusu(p); if (!Number.isFinite(b.x0) || (b.x1 - b.x0) * k > 400 || (b.y1 - b.y0) * k > 400) continue; doldur({ x0: b.x0 * k, y0: b.y0 * k, x1: b.x1 * k, y1: b.y1 * k }); }
    const bos = b => { for (let i = Math.floor(b.x0 / D); i <= Math.floor(b.x1 / D); i++) for (let j = Math.floor(b.y0 / D); j <= Math.floor(b.y1 / D); j++) if (dolu.has(i + ',' + j)) return false; return true; };
    for (const { c, f } of is) { const w = (c.x1 - c.x0) * f, h = (c.y1 - c.y0) * f; let y = null; for (let n = 1; n < 200 && !y; n++) for (const [x0, y0] of [[c.x0, c.y1 + n * D], [c.x0, c.y0 - h - n * D], [c.x0 - w - n * D, c.y0], [c.x1 + n * D, c.y0]]) { const b = { x0: x0 - D, y0: y0 - D, x1: x0 + w + D, y1: y0 + h + D }; if (bos(b)) { y = { x0, y0, x1: x0 + w, y1: y0 + h }; break; } } if (!y) continue; doldur(y);
      const e = 0.02 / k, B = { x0: c.x0 / k - e, y0: c.y0 / k - e, x1: c.x1 / k + e, y1: c.y1 / k + e }, tas = q => ({ x: y.x0 / k + (q.x - c.x0 / k) * f, y: y.y0 / k + (q.y - c.y0 / k) * f }), ic = q => q && q.x >= B.x0 && q.x <= B.x1 && q.y >= B.y0 && q.y <= B.y1;
      for (const p of P) { const b = kutusu(p); if (!(b.x0 >= B.x0 && b.x1 <= B.x1 && b.y0 >= B.y0 && b.y1 <= B.y1)) continue; for (const u of ['a', 'b', 'p', 'c', 'dline']) if (p[u]) p[u] = tas(p[u]); if (p.pts) p.pts = p.pts.map(tas); if (p.loops) p.loops = p.loops.map(l => l.map(tas)); if (p.mt) p.mt = Object.assign({}, p.mt, { p: tas(p.mt.p), w: (p.mt.w || 0) * f }); for (const u of ['r', 'len', 'h', 'measure']) if (p[u] !== undefined && p[u] !== null) p[u] *= f; }
      for (const L of [fl.inserts, fl.tum]) if (L) for (const r of L) if (ic(r.p)) r.p = tas(r.p);
      son.push({ ad: ilk(c.basliklar[0]).trim(), kat: f, eski: { x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1 }, yeni: y }); }
    return son;
  }

  // ---------------- katman rolleri ----------------
  const ROLE_LABELS = {
    room: 'Oda sınırı (kapalı çizgi)',
    wall: 'Duvar / kolon çizgisi',
    window: 'Pencere',
    door: 'Kapı',
    column: 'Kolon / perde (oda sınırı, duvar metrajına girmez)',
    stair: 'Merdiven çizgisi (oda ayırmada yardımcı)',
    auto: 'Metraj kalemi (otomatik)',
    m2: 'Metraj kalemi: m²',
    mtul: 'Metraj kalemi: mtül',
    both: 'Metraj kalemi: ikisi de',
    ignore: 'Yok say'
  };

  // şaft / hava boşluğu yazıları: bu yüzeyler oda değildir, komşu odaya da katılmaz
  const MALZEME_AD = (() => { const m = '(?:(?:LAMINAT|LAMINE|MASIF|AHSAP|DERZLI|DOGAL|YAPAY|GRANIT|MAT|PARLAK|KAYMAZ|PLASTIK|SATEN|TAVAN|SU BAZLI)\\s+)*(?:SERAMIK|FAYANS|PARKE|LAMINAT|KAROLAM|KAROLAJ|KARO|KARO MOZAIK|MOZAIK|MERMER|GRANIT|TRAVERTEN|EPOKSI|ALCIPAN|ALCI|KARTONPIYER|KARTONPIER|SAP|SIVA|BOYA|ASMA TAVAN|HALI|PVC|DUVAR KAGIDI|BRUT BETON)(?:\\s+KAPLAMA|\\s+LEVHA)?'; return new RegExp('^' + m + '(?:\\s*[+/,-]\\s*' + m + ')*$'); })();
  const ODA_DEGIL = /(BETON|CELIK|CIMENTO|ZEMIN|YUK) SINIF|KATSAYI|ODA (SICIL|VIZE|KAYIT)|TESCIL|DOSEMESI|APLIKASYON|ACILIM|DONATI|FILIZ|(^|\s)GIRISI?\b|CIKISI|OTOPARK|IZDUSUM|TAHLIYE|(^|\s)ARAC\b|VAZIYET|ASANSOR|SAFT|BOSLUK|^BOS\b|MERDIVEN|YURUYEN|RAMPA|^NOT\b|\d ?CM\b|TF\/M|KG\/M|CATI|MISAFIR|^[ØΦ\d]/;
  const SAFT_AD = /(^|[ .])SAFTI?$|(^|[ .])BACA(SI)?$|^H\.?\s*B\.?$|ASANSOR|ELEVATOR|(^|[ .])SHAFT$/;
  const SHAFT_RX = /^HVL?A?NDRM\.?$|^(H\.\s*B\.?|HB|H\.B|SAFT|SHAFT|((KAZAN|DUMAN|SOBA|HAVALANDIRMA|ASPIRATOR|SICAK HAVA) )?BACA(SI)?|TESISAT SAFTI|TESISAT BOSLUGU|HAVA BOSLUGU|HAVALANDIRMA BOSLUGU|HAVALANDIRMA SAFTI|IKLIM SAFTI|ASANSOR BOSLUGU|BOSLUK|GALERI BOSLUGU)$/;
  // eşya, vitrifiye, armatür: oda sınırı değildir, açıklık kanıtı değildir, metraj kalemi değildir
  const FURN_RX = /TEFRIS|MOBILYA|ESYA|FURN|VITRIFIYE|ARMATUR|SIHHI|FIXTURE|PLUMB|SANITARY|KOLTUK|KANEPE|YATAK|BED\b|SOFA|SANDALYE|CHAIR|MASA\b|TABLE|LAVABO|KLOZET|PISUVAR|PISUAR|TOILET|\bWC\b|KUVET|BATH|DUS TEKNE|SHOWER|EVYE|SINK|OCAK|FIRIN|BUZDOLAB|BULASIK|CAMASIR MAK|DOLAP|GARDIROP|WARDROBE|TEZGAH|COUNTER|BITKI|AGAC|TREE|PLANT|ARABA|CAR\b|INSAN|PEOPLE|PERSON|\bHALI\b|RUG|PIYANO|TV\b/;
  const TAGLAYER_RX = /MALZEME|LEJANT|LEGEND|ACIKLAMA|ETIKET|(^|[^A-Z])(TAG|LABEL|ANNO|YAZI|TEXT|TXT|NOT)([^A-Z]|$)|KAPLAMA LISTE|BITIS/;
  function isFurniture(p) {
    if (p.ins && p.ins.esya) return true;
    if (p.ins && !p.ins.odaBlok) { const bn = norm(p.ins.name || ''); if (FURN_RX.test(bn) && !/KAPI|DOOR|PENCERE|WINDOW/.test(bn)) return true; }
    return false;
  }
  function defaultRole(name, stats) {
    const n = norm(name);
    const furn = /TEFRIS|MOBILYA|ESYA|FURN/.test(n); // ör. "ISLAK HACİM TEFRİŞ" oda sınırı değildir
    if (!furn && RX.room.test(n) && (stats.closedBig > 0 || (stats.closedBig === undefined && stats.closed > 0))) return 'room';
    if (!furn && RX.roomArea.test(n) && stats.closedBig >= 2 && stats.closedBig >= stats.total * 0.3) return 'room';
    if (!furn && RX.room.test(n) && stats.closed > 0 && stats.closedBig === 0) return 'ignore'; // oda etiketi bloğu
    if (stats.total === stats.text) return 'ignore';
    if (RX.door.test(n)) return 'door';
    if (RX.window.test(n)) return 'window';
    // "KA_MALZEME DUVAR", "DUVAR ETİKET" gibi malzeme/etiket katmanları duvar değildir: odaların içindeki küçük
    // etiket kutuları duvar sayılırsa duvar metrajı şişer (bir projede 70 sahte duvar parçası)
    if (RX.wall.test(n) && TAGLAYER_RX.test(n)) return 'ignore';
    if (RX.wall.test(n)) return 'wall';
    if (furn || (FURN_RX.test(n) && !RX.room.test(n) && !/MERDIVEN|STAIR/.test(n))) return 'ignore'; // eşya/vitrifiye katmanı
    if (/MERDIVEN|STAIR|BASAMAK/.test(n) && !/KORKULUK|RAILING|PARAPET/.test(n)) return 'stair';
    if (RX.ignore.test(n)) return 'ignore';
    if (stats.total === stats.text) return 'ignore';
    return 'auto';
  }

  function layerStats(prims, k) {
    const st = {};
    const k2 = (k || 0.01) * (k || 0.01);
    for (const p of prims) {
      const s = st[p.layer] || (st[p.layer] = { total: 0, text: 0, closed: 0, open: 0, hatch: 0, arcs: 0, closedBig: 0 });
      s.total++;
      if (p.t === 'text') s.text++;
      else if (p.t === 'hatch') { s.hatch++; s.closed++; }
      else if ((p.t === 'poly' && p.closed) || p.t === 'circle') { s.closed++; if (p.t === 'poly' && Math.abs(polyArea(p.pts)) * k2 >= 1) s.closedBig++; }
      else { s.open++; if (p.t === 'arc') s.arcs++; }
    }
    return st;
  }

  // ---------------- birim tahmini ----------------
  // Hangi birimlerin deneneceğini projenin ülkesi belirler: metrik ülkede inç ve ayak, inç kullanan ülkede metrik birim hiç aday olmaz; ikisini de kullanan ülkede hepsi adaydır.
  const BIRIM_SISTEM = { metrik: ['m', 'cm', 'mm'], inc: ['ft', 'inch'], iki: ['m', 'cm', 'mm', 'ft', 'inch'] };
  const AYAK_INC = /\d\s*'\s*-?\s*\d{1,2}(\s+\d\/\d{1,2})?\s*("|'')|\d\s*'\s*[xX×*]\s*\d/; // 12'-6", 8'-0 1/2", 12' x 9'
  function guessUnit(doc, fl, sistem) {
    const code = parseInt(doc.header.$INSUNITS, 10);
    const fromFile = INSUNITS[code] || null, ADAY = BIRIM_SISTEM[sistem] || BIRIM_SISTEM.iki, ayakYazi = fl.prims.reduce((n, p) => n + ((p.t === 'text' || p.t === 'dim') && p.text && AYAK_INC.test(String(p.text)) ? 1 : 0), 0);
    // inç kanıtı: dosya öyle diyor ya da çizimde ayak inç yazısı var
    const incKanit = /^(inch|ft)$/.test(fromFile || '') || /^\s*[34]\s*$/.test(String(doc.header.$LUNITS || '')) || ayakYazi >= 3;
    // Kapalı şekillerin alan medyanı ve çizim boyutu üzerinden tahmin
    const areas = [];
    let all = [];
    for (const p of fl.prims) {
      if (p.t === 'poly' && p.closed && p.pts.length >= 3) areas.push(Math.abs(polyArea(p.pts)));
      if (p.t === 'hatch') areas.push(Math.abs(polyArea(p.loops[0])));
      if (p.pts) all.push(p.pts[0]); else if (p.a) all.push(p.a, p.b); else if (p.p) all.push(p.p);
    }
    let guess = null, why = '';
    // oda adları varsa onların yazı boyu esas alınır: aynı dosyada başka ölçekte çizilmiş vaziyet, pafta, görünüş yazıları yanıltmasın
    const roomTexts = fl.prims.filter(p => p.t === 'text' && p.h > 0 && nameScore(p.text) >= 4);
    const textH = (roomTexts.length >= 5 ? roomTexts : fl.prims.filter(p => p.t === 'text' && p.h > 0)).map(p => p.h).sort((a, b) => a - b);
    const medH = textH.length >= 3 ? textH[Math.floor(textH.length / 2)] : null;
    if (medH) {
      // model alanındaki yazı yüksekliği gerçekte genelde 0,1–0,5 m
      if (sistem === 'inc') guess = medH < 2 ? 'ft' : 'inch'; else if (medH < 2) guess = 'm'; else if (medH < 80) guess = 'cm'; else guess = 'mm';
      why = 'yazı boyuna göre';
    }
    // yazı yoksa kapı yayları: 60–130 cm yarıçaplı çeyrek daireler en güvenilir ölçü
    if (!guess) {
      const yr = []; for (const p of fl.prims) if (p.t === 'arc' && p.r > 0 && p.pts && p.pts.length > 2) { const a = p.pts[0], b = p.pts[p.pts.length - 1], k = Math.hypot(b.x - a.x, b.y - a.y) / p.r; if (k > 1.3 && k < 1.53) yr.push(p.r); }
      if (yr.length >= 3) { yr.sort((a, b) => a - b); const m = yr[yr.length >> 1]; const g = sistem === 'inc' ? (m >= 1.9 && m <= 4.4 ? 'ft' : m >= 22 && m <= 53 ? 'inch' : null) : m >= 0.5 && m <= 1.4 ? 'm' : m >= 50 && m <= 140 ? 'cm' : m >= 500 && m <= 1400 ? 'mm' : null; if (g) { guess = g; why = 'kapı yaylarının boyuna göre'; } }
    }
    // dosyada yazan birim akla yatkın bir bina boyu veriyorsa ona uyulur
    if (!guess && fromFile && ADAY.includes(fromFile) && all.length) { const b = bbox(all), d = Math.hypot(b.x1 - b.x0, b.y1 - b.y0) * (UNITS[fromFile] || 1); if (d > 6 && d < 600) { guess = fromFile; why = 'dosyadaki birime göre'; } }
    const big = areas.filter(a => a > 0).sort((a, b) => b - a).slice(0, 30);
    if (!guess && big.length >= 3) {
      const med = big[Math.floor(big.length / 2)];
      guess = sistem === 'inc' ? (med < 1500 ? 'ft' : 'inch') : med < 3000 ? 'm' : med < 1e7 ? 'cm' : 'mm';
      why = 'kapalı şekillerin boyuna göre';
    }
    if (!guess && all.length) {
      const b = bbox(all), d = Math.hypot(b.x1 - b.x0, b.y1 - b.y0);
      guess = sistem === 'inc' ? (d < 1500 ? 'ft' : 'inch') : d < 400 ? 'm' : d < 20000 ? 'cm' : 'mm';
      why = 'çizimin boyutuna göre';
    }
    guess = guess || (sistem === 'inc' ? 'inch' : 'cm');
    // kapı katmanındaki çeyrek daireler en sağlam ölçüdür: kapı kanadı 60 ile 130 cm arasındadır. Yazı boyu ya da dosyadaki birim bununla çelişirse kapıya uyulur
    let kapiBirim = null;
    // İnç (2,54 cm) metrik çizimdeki 1/2,5 ve 1/2 ölçekli paftaya benzer: 92 cm'lik kapı orada 37 ve 46 birimdir, ikisi de inç kapı boyuna girer. İki sistemi de kullanan ülkede
    // inç ve ayak, kapıdan ancak kanıtı varsa (dosya öyle diyorsa, ayak inç yazısı varsa) ya da kapıların hiçbiri metrik boya uymuyorsa kabul edilir.
    { const yr = []; for (const p of fl.prims) if (p.t === 'arc' && p.r > 0 && p.pts && p.pts.length > 2 && /KAPI|DOOR/.test(norm(p.layer))) { const a = p.pts[0], b = p.pts[p.pts.length - 1], k = Math.hypot(b.x - a.x, b.y - a.y) / p.r; if (k > 1.3 && k < 1.53) yr.push(p.r); }
      const BK = { m: 1, cm: 100, mm: 1000, inch: 1 / 0.0254, ft: 1 / 0.3048 }, metrikKapi = yr.filter(r => ['m', 'cm', 'mm'].some(u => r >= 0.6 * BK[u] && r <= 1.3 * BK[u])).length, uyar = u => BK[u] > 0 && ADAY.includes(u) && (sistem === 'inc' || !/^(inch|ft)$/.test(u) || incKanit || !metrikKapi) && yr.filter(r => r >= 0.6 * BK[u] && r <= 1.3 * BK[u]).length >= yr.length * 0.6;
      if (yr.length >= 8) { for (const u in BK) if (uyar(u)) kapiBirim = u; }
      // kapı az da olsa dosyadaki birimle uyuşuyor, yazı boyundan bulunan birimle uyuşmuyorsa dosyaya uyulur (inç ile çizilmiş küçük plan)
      else if (yr.length && fromFile && uyar(fromFile) && !uyar(guess)) kapiBirim = fromFile; }
    // dosyadaki birim, çizimin toplam boyutuyla uyuşuyorsa yalnız şekil boyuna bakıp değiştirme
    // (duvar parçaları ve kolonlar küçük kapalı şekil olduğundan şekil medyanı yanıltabilir)
    if (fromFile && ADAY.includes(fromFile) && sistem !== 'inc' && guess !== fromFile && why === 'kapalı şekillerin boyuna göre' && all.length) {
      const b = bbox(all), d = Math.hypot(b.x1 - b.x0, b.y1 - b.y0);
      const dGuess = d < 400 ? 'm' : d < 20000 ? 'cm' : 'mm';
      if (dGuess === fromFile) guess = fromFile;
    }
    let unit = fromFile || guess, note = '';
    if (fromFile && fromFile !== guess) {
      // dosyadaki birim ile boyutlar uyuşmuyorsa boyutlara güven
      unit = guess;
      note = `Dosyada birim "${fromFile}" yazıyor, ama ölçüler ${guess} ile çizilmiş görünüyor (${why}). ${guess} kullanıldı; yanlışsa değiştirin.`;
    } else if (!fromFile) {
      note = `Dosyada birim yazmıyor; ${why} "${unit}" tahmin edildi. Yanlışsa değiştirin.`;
    }
    if (kapiBirim && kapiBirim === fromFile) { unit = guess = fromFile; note = ''; }
    if (kapiBirim && kapiBirim !== unit) { unit = guess = kapiBirim; note = `${fromFile ? `Dosyada birim "${fromFile}" yazıyor, ama kapı` : 'Kapı'} kanatları ${unit} ile çizilmiş (60 ile 130 cm arası). ${unit} kullanıldı; yanlışsa değiştirin.`; }
    // seçilen ülkenin ölçü sistemi çizimin yazılarıyla açıkça çelişiyorsa birim sessizce değişmez, kullanıcıya söylenir
    const uyari = sistem === 'metrik' && ayakYazi >= 8 ? { tur: 'ayak', oda: ayakYazi, sistem } : sistem === 'inc' && !incKanit && BIRIM_SISTEM.metrik.includes(fromFile) ? { tur: 'dosya', birim: fromFile, sistem } : null;
    return { unit, fromFile, guess, note, sistem: BIRIM_SISTEM[sistem] ? sistem : 'iki', uyari };
  }

  // ---------------- düzlemsel yüzey (duvar çizgilerinden oda) ----------------
  // Duvar ucundaki kapak çizgileri (duvar kalınlığı kadar kısa, gövde bir yanda) karşılıklıysa
  // aradaki pencere/kapı boşluğunu iki çizgiyle kapatır (oda yüzeyi boşluktan dışarı taşmasın).
  // Yüzeyi bir doğruyla iki yarıya böler (yarım düzlem kırpma); alanlar ve kaba sınırlar için yeterli.
  function clipHalf(pts, P, nx, ny) {
    const out = [], n = pts.length, sd = q => (q.x - P.x) * nx + (q.y - P.y) * ny;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n], da = sd(a), db = sd(b);
      if (da >= 0) out.push(a);
      if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }); }
    }
    return out;
  }
  function splitFaceByLabels(f, ls, labelArea, prims, roleOf, inside, areaOf, toplamTut) {
    const bb = f.bb || bbox(f.pts);
    const la = new Map(ls.map(t => [t, labelArea(t)]));
    if (ls.some(t => !la.get(t))) return null;
    const aux = [];
    // yüzeyin kendi kenarlarının uzantıları (oda genişliğinin değiştiği köşeden geçen sınır: hol-merdiven, salon-antre)
    // uzun bir kenarın iç köşeden devamı: genişliğin değiştiği yer en doğal sınırdır, yazılarla biraz daha gevşek karşılaştırılır
    { const n = f.pts.length, yon = Math.sign(polyArea(f.pts)) || 1, ic = i => { const a = f.pts[(i + n - 1) % n], b = f.pts[i], c = f.pts[(i + 1) % n]; return ((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)) * yon < -1e-4; };
      for (let i = 0; i < n; i++) { const a = f.pts[i], b = f.pts[(i + 1) % n], L = Math.hypot(b.x - a.x, b.y - a.y); if (L >= 0.1) aux.push([a, b, L, L >= 0.6 && (ic(i) || ic((i + 1) % n))]); } }
    const inb = q => q.x >= bb.x0 - 0.05 && q.x <= bb.x1 + 0.05 && q.y >= bb.y0 - 0.05 && q.y <= bb.y1 + 0.05;
    for (const p of prims) {
      if (p.t === 'text' || p.t === 'dim' || p.t === 'hatch' || p.t === 'circle') continue;
      const r = roleOf(p.layer); if (r === 'wall' || r === 'column' || r === 'room' || r === 'ignore' || r === 'ignore_all' || isFurniture(p)) continue;
      const nl = norm(p.layer); if (RX.plaster.test(nl) || /OLCU|AKS|DIM|GRID|YAZI|TEXT|TEFRIS|MOBILYA|ESYA|FURN|TARAMA|HATCH|KOT/.test(nl)) continue;
      const ss = p.t === 'seg' ? [[p.a, p.b]] : p.pts ? p.pts.slice(1).map((q, i) => [p.pts[i], q]) : [];
      for (const [a, b] of ss) { const L = Math.hypot(b.x - a.x, b.y - a.y); if (L >= 0.5 && inb(a) && inb(b)) aux.push([a, b, L]); }
      if (aux.length > 4000) break;
    }
    // açık mekânın ortasındaki kolonların yüz hizası: fuaye, hol ve oturma alanı birbirinden çoğu zaman kolon hizasında ayrılır
    if (ls.length >= 3) { let kn = 0; for (const p of prims) { if (p.t === 'text' || p.t === 'dim' || p.t === 'hatch' || !p.closed || !p.pts || p.pts.length < 4 || p.pts.length > 6) continue; const r = roleOf(p.layer); if (r !== 'wall' && r !== 'column') continue; const k = bbox(p.pts); if (Math.max(k.x1 - k.x0, k.y1 - k.y0) > 1.6 || Math.min(k.x1 - k.x0, k.y1 - k.y0) < 0.15 || !inPoly({ x: (k.x0 + k.x1) / 2, y: (k.y0 + k.y1) / 2 }, f.pts)) continue;
      for (let i = 0; i < p.pts.length; i++) { const a = p.pts[i], b = p.pts[(i + 1) % p.pts.length], L = Math.hypot(b.x - a.x, b.y - a.y); if (L >= 0.15) aux.push([a, b, L, false, true]); } if (++kn > 60) break; } }
    // bölme çizgisi yüzeyin ana kenar yönlerinden birine paralel olmalı (merdiven kırık çizgisi gibi eğik çizgiler sonsuz uzatılıp odayı çapraz bölmesin)
    const dirs = [];
    for (let i = 0, n = f.pts.length; i < n; i++) { const a = f.pts[i], b = f.pts[(i + 1) % n], L = Math.hypot(b.x - a.x, b.y - a.y); if (L >= 0.5) dirs.push(Math.atan2(b.y - a.y, b.x - a.x)); }
    const okDir = (a, b) => { const t = Math.atan2(b.y - a.y, b.x - a.x); return dirs.some(d => { let x = Math.abs(t - d) % Math.PI; if (x > Math.PI / 2) x = Math.PI - x; return x < 0.026; }); };
    const sideErr = (pts, members) => {
      if (!members.length || pts.length < 3) return Infinity;
      const A = areaOf ? areaOf(pts) : Math.abs(polyArea(pts)), want = members.reduce((s, t) => s + la.get(t), 0);
      return Math.abs(A - want) / want;
    };
    let best = null, gevsek = null, kolonda = null;
    const duvarPay = (a, b, L) => { const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, n = f.pts.length, K = [], X = []; for (let i = 0; i < n; i++) { const p = f.pts[i], q = f.pts[(i + 1) % n], dp = (p.x - a.x) * -uy + (p.y - a.y) * ux, dq = (q.x - a.x) * -uy + (q.y - a.y) * ux; if ((dp >= 0) !== (dq >= 0)) { const t = dp / (dp - dq); X.push((p.x + (q.x - p.x) * t - a.x) * ux + (p.y + (q.y - p.y) * t - a.y) * uy); } }
      if (X.length < 2) return 0; const s0 = Math.min(...X), s1 = Math.max(...X); for (const p of prims) { if (p.t === 'text' || p.t === 'dim' || p.t === 'hatch' || p.t === 'circle' || roleOf(p.layer) !== 'wall') continue; const ss = p.t === 'seg' ? [[p.a, p.b]] : p.pts ? p.pts.slice(1).map((q, i) => [p.pts[i], q]) : []; for (const [u, v] of ss) { if (Math.abs((u.x - a.x) * -uy + (u.y - a.y) * ux) > 0.03 || Math.abs((v.x - a.x) * -uy + (v.y - a.y) * ux) > 0.03) continue; const x = (u.x - a.x) * ux + (u.y - a.y) * uy, y = (v.x - a.x) * ux + (v.y - a.y) * uy, p0 = Math.max(s0, Math.min(x, y)), p1 = Math.min(s1, Math.max(x, y)); if (p1 > p0 + 0.02) K.push([p0, p1]); } }
      K.sort((p, q) => p[0] - q[0]); let top = 0, son = s0; for (const [p, q] of K) if (q > son) { top += q - Math.max(p, son); son = q; } return top / (s1 - s0); };
    const seen = new Set();
    for (const [a, b, L, kose, kolon] of aux) {
      if (dirs.length && !okDir(a, b)) continue;
      const nx = -(b.y - a.y) / L, ny = (b.x - a.x) / L, c = nx * a.x + ny * a.y;
      const key = Math.round(Math.atan2(ny, nx) * 200) + ':' + Math.round(c * 50); if (seen.has(key)) continue; seen.add(key);
      const A = clipHalf(f.pts, a, nx, ny), B = clipHalf(f.pts, a, -nx, -ny);
      const mA = ls.filter(t => (t.p.x - a.x) * nx + (t.p.y - a.y) * ny >= 0), mB = ls.filter(t => !mA.includes(t));
      if (!mA.length || !mB.length) continue;
      const eA = sideErr(A, mA), eB = sideErr(B, mB), e = Math.max(eA, eB);
      // bir parça çizimdeki alanı tam tutuyorsa (%0,5) bu güçlü kanıttır; öbür parçanın etiketi hatalı olabilir
      const exact = (eA <= 0.01 ? 1 : 0) + (eB <= 0.01 ? 1 : 0);
      // iç köşeden geçen çizgi bir yanda yazılı alanı tam tutuyorsa sınır odur; öbür yandaki yazı yanlış olabilir (merdivenin yazılı alanı altındaki odayı da sayar, eski alan yazısı düzeltilmemiştir)
      const tamKose = kose && exact && L >= 0.6 && Math.abs(polyArea(eA <= 0.01 ? B : A)) > 2;
      if (toplamTut && kose && L >= 0.6 && ls.length === 2 && e <= 0.7 && (!gevsek || e < gevsek.e)) gevsek = { e, A, B, mA, mB, exact: 0, kose };
      if (kolon || (kose && ls.length >= 3)) { const k = eA <= eB ? [eA, mA, A] : [eB, mB, B]; if (e > 0.10 && k[0] <= (kolon && k[1].length === 1 ? 0.045 : 0.02) && (kolon || k[1].length === 1) && Math.abs(polyArea(k[2])) > (kolon ? 10 : 2) && e < 0.6 && (!kolonda || k[0] < kolonda.e)) kolonda = { e: k[0], A, B, mA, mB, exact: 0 }; }
      if (e > (tamKose ? 0.4 : exact ? 0.15 : kose && ls.length === 2 ? 0.13 : 0.10)) continue;
      // iki yazının toplamı yüzeyi tutuyorsa çizilmiş bölme duvarının üstünden geçen çizgi, boşluktan geçene yeğlenir (mutfak ile yemekhane arasındaki servis duvarı)
      const dv = toplamTut && Math.min(eA, eB) <= 0.025 ? duvarPay(a, b, L) : 0; if (best && dv > best.dv + 0.15 && dv >= 0.3) { best = { e, A, B, mA, mB, exact: Math.max(1, exact), kose, dv }; continue; } if (best && best.dv >= 0.3 && best.dv > dv + 0.15) continue;
      if (!best || exact > best.exact || (exact === best.exact && e < best.e)) best = { e, A, B, mA, mB, exact, kose, dv };
    }
    // iki yazının toplamı yüzeyi tutuyor ama ayrı ayrı tutmuyorlarsa (mimar ayrımı açık geçişin başka yerinden almış) genişliğin değiştiği köşeden bölünür
    if (!best) best = gevsek || kolonda;
    if (!best) return null;
    const mk = pts => { const ar = Math.abs(polyArea(pts)); return { pts: polyArea(pts) < 0 ? pts.slice().reverse() : pts, area: ar }; };
    const out = [];
    for (const [pts, m] of [[best.A, best.mA], [best.B, best.mB]]) {
      const g = mk(pts);
      if (m.length >= 2) { const sub = splitFaceByLabels(g, m, labelArea, prims, roleOf, inside, areaOf); if (sub) { out.push(...sub); continue; } }
      out.push({ f: g, ls: m });
    }
    return out;
  }

  // Kapı kirişlerini (menteşe→kanat ucu) iki yönde en yakın duvar çizgisine kadar uzatır (en çok 30 cm);
  // kapı yayı duvar yüzünden biraz içeride çizildiğinde oda yüzeyi kapı boşluğundan sızmasın.
  function doorClosures(doors, wsegs, kal, dg) {
    const out = [], C = 1, grid = new Map();
    wsegs.forEach((s, i) => { const x0 = Math.floor(Math.min(s.a.x, s.b.x) / C), x1 = Math.floor(Math.max(s.a.x, s.b.x) / C), y0 = Math.floor(Math.min(s.a.y, s.b.y) / C), y1 = Math.floor(Math.max(s.a.y, s.b.y) / C);
      if ((x1 - x0 + 1) * (y1 - y0 + 1) > 400) return;
      for (let a = x0; a <= x1; a++) for (let b = y0; b <= y1; b++) { const k = a + ',' + b; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(i); } });
    const EXT = +(typeof process !== "undefined" && process.env.DEXT || 0.30);
    const extend = (p, q) => {
      const dx = q.x - p.x, dy = q.y - p.y, L = Math.hypot(dx, dy); if (L < 0.2) return [p, q];
      const ux = dx / L, uy = dy / L, A = { x: p.x - ux * EXT, y: p.y - uy * EXT }, B = { x: q.x + ux * EXT, y: q.y + uy * EXT };
      let t0 = null, t1 = null; const seen = new Set();
      const x0 = Math.floor(Math.min(A.x, B.x) / C), x1 = Math.floor(Math.max(A.x, B.x) / C), y0 = Math.floor(Math.min(A.y, B.y) / C), y1 = Math.floor(Math.max(A.y, B.y) / C);
      for (let a = x0; a <= x1; a++) for (let b = y0; b <= y1; b++) for (const id of grid.get(a + ',' + b) || []) {
        if (seen.has(id)) continue; seen.add(id); const s = wsegs[id];
        const sx = s.b.x - s.a.x, sy = s.b.y - s.a.y, den = ux * sy - uy * sx; if (Math.abs(den) < 1e-9) continue;
        const t = ((s.a.x - p.x) * sy - (s.a.y - p.y) * sx) / den, u = ((s.a.x - p.x) * uy - (s.a.y - p.y) * ux) / den;
        if (u < -0.001 || u > 1.001) continue;
        if (t <= 0.02 && t >= -EXT && (t0 === null || t > t0)) t0 = t;
        if (t >= L - 0.02 && t <= L + EXT && (t1 === null || t < t1)) t1 = t;
      }
      const son = [t0 === null ? p : { x: p.x + ux * t0, y: p.y + uy * t0 }, t1 === null ? q : { x: p.x + ux * t1, y: p.y + uy * t1 }]; son.acik0 = t0 === null; son.acik1 = t1 === null; return son;
    };
    // Kapı boşluğunu duvar yüzlerinden kapat: kapalı kanat yönü (duvara paralel olan yarıçap) bulunur, iki yandaki duvar
    // çizgilerinin en dış ve en iç yüz hizasından eşik boyunca iki çizgi çekilir; eşik kendi başına küçük bir yüzey olur, odaya karışmaz.
    const near = (p, R) => { const ids = new Set(), x0 = Math.floor((p.x - R) / C), x1 = Math.floor((p.x + R) / C), y0 = Math.floor((p.y - R) / C), y1 = Math.floor((p.y + R) / C);
      for (let a = x0; a <= x1; a++) for (let b = y0; b <= y1; b++) for (const id of grid.get(a + ',' + b) || []) ids.add(id); return [...ids]; };
    const faceClose = (c, q, other) => {
      const dx0 = q.x - c.x, dy0 = q.y - c.y, r0 = Math.hypot(dx0, dy0); if (r0 < 0.3) return null;
      // yay ucu çoğu zaman duvara tam paralel değildir (ör. 93° yay): yönü yakındaki duvar çizgisinin yönüne oturt
      let ux = dx0 / r0, uy = dy0 / r0, bestC = Math.cos(10 * Math.PI / 180);
      for (const id of near({ x: c.x + dx0 / 2, y: c.y + dy0 / 2 }, r0 / 2 + 0.8)) {
        const s = wsegs[id], sx = s.b.x - s.a.x, sy = s.b.y - s.a.y, sl = Math.hypot(sx, sy); if (sl < 0.05) continue;
        const cs = (sx * dx0 + sy * dy0) / (sl * r0); if (Math.abs(cs) > bestC) { bestC = Math.abs(cs); ux = sx / sl * Math.sign(cs); uy = sy / sl * Math.sign(cs); }
      }
      const r = dx0 * ux + dy0 * uy, vx = -uy, vy = ux;
      // açık kanat hangi tarafta: duvar yüzleri bunun iki yanında aranır
      const side = Math.sign((other.x - c.x) * vx + (other.y - c.y) * vy) || 1;
      // duvar çizgisi kapıda kopmamışsa (kapı kesintisiz duvarın üstüne konmuş): eşik, kanadın önünden geçen iki duvar yüzünün arasıdır
      let surekli = [];
      { const m = new Map(); for (const id of near({ x: c.x + ux * r / 2, y: c.y + uy * r / 2 }, r / 2 + 0.5)) { const s = wsegs[id]; if (!s.w) continue; const sx = s.b.x - s.a.x, sy = s.b.y - s.a.y, sl = Math.hypot(sx, sy); if (sl < 0.03 || Math.abs(sx * vx + sy * vy) / sl > 0.02) continue; const o = ((s.a.x + s.b.x) / 2 - c.x) * vx + ((s.a.y + s.b.y) / 2 - c.y) * vy; if (Math.abs(o) > 0.45) continue; const ta = (s.a.x - c.x) * ux + (s.a.y - c.y) * uy, tb = (s.b.x - c.x) * ux + (s.b.y - c.y) * uy, k = Math.round(o * 100); (m.get(k) || m.set(k, { o, l: [] }).get(k)).l.push([Math.min(ta, tb), Math.max(ta, tb)]); }
        const u = []; for (const { o, l } of m.values()) { l.sort((x, y) => x[0] - y[0]); let q = 0.03; for (const [x, y] of l) if (x <= q + 0.01 && y > q) q = y; if (q >= r - 0.03 && l[0][0] <= 0.04) u.push(o); } surekli = u;
        let en = null; const K = kal || 0.2; for (const x of u) for (const y of u) { const D = y - x; if (D < 0.05 || D > Math.max(0.35, K * 1.7) || x > 0.1 || y < -0.1) continue; const f = Math.abs(D - K); if (!en || f < en.f) en = { f, x, y }; }
        if (en) { const P = (t, o) => ({ x: c.x + ux * t + vx * o, y: c.y + uy * t + vy * o }); return { score: 99, kap: en.x <= 0 && en.y >= 0 ? Math.min(-en.x, en.y) : Math.min(Math.abs(en.x), Math.abs(en.y)), segs: [[P(0, en.x), P(0, en.y)], [P(r, en.x), P(r, en.y)]], quad: [P(0, en.x), P(r, en.x), P(r, en.y), P(0, en.y)], w: r, depth: en.y - en.x }; } }
      const L = [], Rr = [];
      for (const id of near({ x: c.x + ux * r / 2, y: c.y + uy * r / 2 }, r / 2 + 0.8)) {
        const s = wsegs[id], sx = s.b.x - s.a.x, sy = s.b.y - s.a.y, sl = Math.hypot(sx, sy); if (sl < 0.03) continue;
        if (Math.abs(sx * vx + sy * vy) / sl > 0.04) continue; // paralel değil
        const oa = (s.a.x - c.x) * vx + (s.a.y - c.y) * vy, ob = (s.b.x - c.x) * vx + (s.b.y - c.y) * vy;
        const o = (oa + ob) / 2; if (Math.abs(o) > 0.45) continue;
        const ta = (s.a.x - c.x) * ux + (s.a.y - c.y) * uy, tb = (s.b.x - c.x) * ux + (s.b.y - c.y) * uy;
        const t0 = Math.min(ta, tb), t1 = Math.max(ta, tb);
        if (t1 >= -0.3 && t1 <= 0.3 && t0 < t1 - 0.02) L.push({ o, t: t1, w: s.w });
        else if (t0 >= r - 0.3 && t0 <= r + 0.3 && t1 > t0 + 0.02) Rr.push({ o, t: t0, w: s.w });
      }
      if (!L.length || !Rr.length) return null;
      // kaba duvar çizgileri varsa eşik onların yüzünden ölçülür (sıva çizgisi değil)
      if (L.some(x => x.w) && Rr.some(x => x.w)) { const Lw = L.filter(x => x.w), Rw = Rr.filter(x => x.w); L.length = 0; L.push(...Lw); Rr.length = 0; Rr.push(...Rw); }
      // duvar yüzleri: iki yanda da bulunan hizalar (aynı duvarın devamı); yoksa menteşeye bitişik, aralıksız hiza grubu
      const both = L.filter(x => Rr.some(y => Math.abs(y.o - x.o) < 0.03)).map(x => x.o);
      let oMin, oMax;
      if (both.length && Math.max(...both) - Math.min(...both) >= 0.05) { oMin = Math.min(...both); oMax = Math.max(...both);
        // iki yandaki kolonların kenarı da aynı hizadaysa eşik duvardan kalın çıkar: kanada bitişik ve duvar kalınlığına en yakın yüz çifti alınır
        if (kal && oMax - oMin > kal * 1.6 + 0.03) { const u = [...new Set(both.map(o => Math.round(o * 1000) / 1000))].sort((x, y) => x - y); let en = null; for (let i = 0; i < u.length; i++) for (let j = i + 1; j < u.length; j++) { const D = u[j] - u[i]; if (D < 0.05 || u[i] > 0.09 || u[j] < -0.09) continue; const f = Math.abs(D - kal); if (f <= Math.max(0.03, kal * 0.3) && (!en || f < en.f - 0.004)) en = { f, a: u[i], b: u[j] }; } if (en) { oMin = en.a; oMax = en.b; } } }
      else {
        const os = L.concat(Rr).map(x => x.o).sort((a, b) => a - b); let k = 0; for (let i = 1; i < os.length; i++) if (Math.abs(os[i]) < Math.abs(os[k])) k = i;
        let i0 = k, i1 = k; while (i0 > 0 && os[i0] - os[i0 - 1] <= 0.25) i0--; while (i1 < os.length - 1 && os[i1 + 1] - os[i1] <= 0.25) i1++;
        oMin = os[i0]; oMax = os[i1];
      }
      // duvarın bir yüzü kapıda kesilmiş, öbürü boydan boya çizilmişse eşik kesilen yüz ile sürekli yüzün arasıdır
      if (oMax - oMin < 0.05 && surekli.length) { const K = kal || 0.2; let en = null; for (const o of surekli) { const D = Math.abs(o - oMin), f = Math.abs(D - K); if (D >= 0.05 && D <= Math.max(0.35, K * 1.7) && (!en || f < en.f)) en = { o, f }; } if (en) { oMin = Math.min(oMin, en.o); oMax = Math.max(oMax, en.o); } }
      if (oMax - oMin < 0.05 || oMax - oMin > 0.7) return null;
      const tL = Math.max(...L.map(x => x.t)), tR = Math.min(...Rr.map(x => x.t)); if (tR - tL < 0.4) return null;
      const P = (t, o) => ({ x: c.x + ux * t + vx * o, y: c.y + uy * t + vy * o });
      // iki yüzün duvar uçları aynı hizada bitmeyebilir (5 cm kısa çizilmiş yüz): her yüzün çizgisi kendi duvar ucuna kadar uzar
      const uc = (Q, o, t, y) => { const u = Q.filter(x => Math.abs(x.o - o) < 0.03).map(x => x.t); if (!u.length) return t; const v = y > 0 ? Math.min(...u) : Math.max(...u); return Math.abs(v - t) <= 0.12 ? v : t; };
      return { score: L.length + Rr.length, segs: [[P(uc(L, oMin, tL, -1), oMin), P(uc(Rr, oMin, tR, 1), oMin)], [P(uc(L, oMax, tL, -1), oMax), P(uc(Rr, oMax, tR, 1), oMax)], [P(tL, oMin), P(tL, oMax)], [P(tR, oMin), P(tR, oMax)]],
        quad: [P(tL, oMin), P(tR, oMin), P(tR, oMax), P(tL, oMax)], w: tR - tL, depth: oMax - oMin };
    };
    out.thresholds = []; out.yan = []; const __fail = []; // yan: kapı kasasının yan çizgileri, yalnız kapanmayan yerlerin aramasında kullanılır
    // çift kanat: iki yayın ucu ortada buluşur, menteşeler karşılıklıdır; eşik iki menteşe arasındaki bütün boşluktur (tek kanada bakılırsa yandaki duvarın boşluğu eşik sanılabiliyor)
    const cift = new Map(); { const ug = new Map(), U = (p, q) => Math.hypot(p.x - q.x, p.y - q.y), Y = []; doors.forEach((d, i) => { if (!d.c || !d.s || !d.e) return; for (const [u, k] of [[d.s, d.e], [d.e, d.s]]) Y.push({ d, i, u, k }); });
      for (const y of Y) { const k = Math.floor(y.u.x / 0.5) + ',' + Math.floor(y.u.y / 0.5); if (!ug.has(k)) ug.set(k, []); ug.get(k).push(y); }
      for (const y of Y) { if (cift.has(y.i)) continue; let en = null; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const z of ug.get((Math.floor(y.u.x / 0.5) + i) + ',' + (Math.floor(y.u.y / 0.5) + j)) || []) { if (z.i === y.i || cift.has(z.i)) continue; const e = U(y.u, z.u), r1 = U(y.d.c, y.u), r2 = U(z.d.c, z.u), D = U(y.d.c, z.d.c); if (e > 0.08 || r1 < 0.3 || r2 < 0.3 || Math.abs(D - r1 - r2) > 0.1) continue;
          const nx = -(z.d.c.y - y.d.c.y) / D, ny = (z.d.c.x - y.d.c.x) / D, s1 = (y.k.x - y.d.c.x) * nx + (y.k.y - y.d.c.y) * ny, s2 = (z.k.x - z.d.c.x) * nx + (z.k.y - z.d.c.y) * ny; if (s1 * s2 <= 0) continue; if (!en || e < en.e) en = { e, z }; }
        if (!en) continue; const [p, q] = y.d.c.x <= en.z.d.c.x ? [y, en.z] : [en.z, y], f = faceClose(p.d.c, q.d.c, p.k); if (!f || Math.abs(f.w - U(p.d.c, q.d.c)) > 0.15) continue; cift.set(p.i, f); cift.set(q.i, null); } }
    doors.forEach((d, di) => { if (!d.c) return;
      if (cift.has(di)) { const f = cift.get(di); if (f) { for (const sg of f.segs) { sg.door = di; out.push(sg); } out.thresholds.push({ door: d, di, quad: f.quad, w: f.w, depth: f.depth }); } return; }
      const a = faceClose(d.c, d.s, d.e), b = faceClose(d.c, d.e, d.s);
      // iki yön de eşik verirse: boşluk genişliği kanat boyuna (yarıçapa) uyan yön kapalı kanattır; yakınsa duvar çizgisi sayısı belirler
      const fit = (x, q) => x ? Math.abs(x.w - Math.hypot(q.x - d.c.x, q.y - d.c.y)) : 9;
      const fa = fit(a, d.s), fb = fit(b, d.e);
      const kp = x => !!x && x.kap !== undefined, iyi = (x, f) => !!x && f <= 0.12 && x.depth <= Math.max(0.35, (kal || 0.2) * 1.7);
      const best = a && b && d.leafEnd ? (d.leafEnd === 's' ? b : a) : a && b && kp(a) && kp(b) && Math.abs(a.kap - b.kap) > 0.03 ? (a.kap < b.kap ? a : b)
        // bir yönde gerçekten kesilmiş duvar boşluğu varsa o alınır; kesintisiz duvar yalnız öbür yönde boşluk yoksa kapının duvarıdır
        : a && b && kp(a) !== kp(b) ? (kp(a) ? (iyi(b, fb) ? b : a) : (iyi(a, fa) ? a : b))
        : a && b ? (Math.abs(fa - fb) > 0.1 || a.score === b.score ? (fa <= fb ? a : b) : (a.score > b.score ? a : b)) : (a || b);
      if (typeof process !== 'undefined' && process.env && process.env.MACIK) console.log('EŞİK', d.mid.x.toFixed(2), d.mid.y.toFixed(2), best ? best.w.toFixed(2) + ' x ' + best.depth.toFixed(2) + ' ' + best.quad.map(q => q.x.toFixed(2) + ',' + q.y.toFixed(2)).join(' ') : 'yok');
      if (best) { for (const sg of best.segs) { sg.door = di; out.push(sg); } out.thresholds.push({ door: d, di, quad: best.quad, w: best.w, depth: best.depth }); }
      else { const x1 = extend(d.c, d.s), x2 = extend(d.c, d.e); x1.door = di; x2.door = di; out.push(x1, x2); __fail.push(d);
        // iki yanında sabit cam ya da kasa olan giriş kapısı: kanadın bittiği yerden duvara kadar olan aralığı kasa çizgileri kapatır
        if (dg && dg.S.length) for (const [q, x] of [[d.s, x1], [d.e, x2]]) for (const uc of [0, 1]) { if (!x['acik' + uc]) continue; const L0 = Math.hypot(q.x - d.c.x, q.y - d.c.y); if (L0 < 0.4) continue;
          const E = uc ? q : d.c, sg = uc ? 1 : -1, ux = sg * (q.x - d.c.x) / L0, uy = sg * (q.y - d.c.y) / L0; let en = null;
          for (const i of dg.at(E.x - 1.2, E.y - 1.2, E.x + 1.2, E.y + 1.2)) { const g = dg.S[i], sl = Math.hypot(g.b.x - g.a.x, g.b.y - g.a.y); let gx = (g.b.x - g.a.x) / sl, gy = (g.b.y - g.a.y) / sl; const cs = gx * ux + gy * uy; if (Math.abs(cs) < 0.99) continue; if (cs < 0) { gx = -gx; gy = -gy; }
            // çizginin kendi doğrultusunda: aynı hizadaki kasa çizgileri uç uca, duvara değene kadar izlenir
            const o0 = -(g.a.x - E.x) * gy + (g.a.y - E.y) * gx; if (Math.abs(o0) > 0.2 || (en && Math.abs(o0) >= Math.abs(en.o0))) continue; const R = []; for (const k of dg.at(E.x - 1.2, E.y - 1.2, E.x + 1.2, E.y + 1.2)) { const h = dg.S[k], oa = -(h.a.x - E.x) * gy + (h.a.y - E.y) * gx, ob = -(h.b.x - E.x) * gy + (h.b.y - E.y) * gx; if (Math.abs(oa - o0) > 0.02 || Math.abs(ob - o0) > 0.02) continue; const ta = (h.a.x - E.x) * gx + (h.a.y - E.y) * gy, tb = (h.b.x - E.x) * gx + (h.b.y - E.y) * gy; R.push([Math.min(ta, tb), Math.max(ta, tb)]); }
            R.sort((a, b) => a[0] - b[0]); let e = 0.15, t0 = null; for (const [a, b] of R) if (b > 0.02 && a <= e + (t0 === null ? 0 : 0.03) && b > (t0 === null ? 0 : e)) { if (t0 === null) t0 = Math.max(0, a); e = b; } if (t0 === null || e < 0.1 || e > 1.1) continue;
            const S = { x: E.x + gx * e - gy * o0, y: E.y + gy * e + gx * o0 }; if (!near(S, 0.12).some(id => distSeg(S, wsegs[id].a, wsegs[id].b) < 0.07)) continue; en = { o0, a: { x: E.x + gx * t0 - gy * o0, y: E.y + gy * t0 + gx * o0 }, S }; }
          if (en) for (const e of [[E, en.a], [en.a, en.S]]) if (Math.hypot(e[0].x - e[1].x, e[0].y - e[1].y) > 0.005) out.yan.push({ a: e[0], b: e[1] }); } }
    });
    return out;
  }

  /** Merdiven aramasının girdisi: duvar, kapı, pencere, aks ve ölçü dışındaki çizgiler, yakın yazılar ve küçük daireler. */
  function merdivenGirdi(prims, roleOf, ic) {
    const cizgi = [], yazi = [], daire = [], duvar = [], uy = new Map(); const say = new Map();
    for (const p of prims) { const r = roleOf(p.layer);
      if (p.t === 'text') { if (/\d/.test(p.text) && String(p.text).length < 40 && (!ic || ic(p.p))) yazi.push({ p: p.p, t: String(p.text).split('\n')[0], h: p.h }); continue; }
      const P = p.t === 'seg' ? [p.a, p.b] : p.t === 'poly' ? p.pts : null, W = r === 'wall' || r === 'column';
      if (p.t === 'circle' && p.r <= 0.15 && (!ic || ic(p.c || p.pts[0]))) { daire.push({ c: p.c || p.pts[0], r: p.r }); continue; }
      if (!P || P.length > 200) continue; if (ic && !ic(P[0])) continue;
      if (W) { for (let i = 0; i + 1 < P.length; i++) duvar.push({ a: P[i], b: P[i + 1] }); if (p.closed) duvar.push({ a: P[P.length - 1], b: P[0] }); }
      let ok = uy.get(p.layer); if (ok === undefined) { const n = norm(p.layer), st = r === 'stair' || /MERDIV|BASAMAK|STAIR/.test(n); uy.set(p.layer, ok = st ? 2 : r === 'wall' || r === 'column' || r === 'window' || r === 'door' || r === 'room' || /AKS|AXIS|OLCU|^DIM|GRID|TARAMA|HATCH|YAZI|TEXT|DEFPOINT|ANTET|LOGO|KOLON|SIVA|CERCEVE|PAFTA/.test(n) ? 0 : 1); }
      if (!ok || isFurniture(p) && ok < 2 || p.ins && p.ins.esya) continue;
      for (let i = 0; i + 1 < P.length; i++) cizgi.push({ a: P[i], b: P[i + 1], k: p.layer, st: ok === 2 }); if (p.closed) cizgi.push({ a: P[P.length - 1], b: P[0], k: p.layer, st: ok === 2 }); }
    return { cizgi, yazi, daire, duvar };
  }

  /** Planlardaki merdivenler: basamak çizgileri, kaç rıht, genişlik, hangi odada. Yön: cizgi[0] en alttaki basamak. */
  function merdivenBul(prims, roleOf, plans, rooms, aciklik) {
    const K = plans.map(p => ({ p, b: p.bbox })), plani = q => { let e = null, ea = Infinity; for (const k of K) { const b = k.b; if (q.x < b.x0 - 3 || q.x > b.x1 + 3 || q.y < b.y0 - 3 || q.y > b.y1 + 3) continue; const a = (b.x1 - b.x0) * (b.y1 - b.y0), ic = q.x > b.x0 && q.x < b.x1 && q.y > b.y0 && q.y < b.y1 ? 0 : 1e9; if (a + ic < ea) { ea = a + ic; e = k.p; } } return e; };
    // girişin önündeki dış basamaklar içerideki kola eklenmişse iki ayrı merdivendir: kapıdan geçen basamak yoktur
    const odada = (m, g) => { const c = { x: g.reduce((t, q) => t + q.x, 0) / g.length, y: g.reduce((t, q) => t + q.y, 0) / g.length }, pl = plani(m.m); return !!pl && rooms.some(r => r.plan === pl.id && c.x >= r.bbox.x0 && c.x <= r.bbox.x1 && c.y >= r.bbox.y0 && c.y <= r.bbox.y1 && inPoly(c, r.pts)); };
    const parcaM = (m, a, b) => { const C = m.cizgi.slice(a, b + 1), B = m.basamak.slice(a, b), q = B.map(g => ({ x: g.reduce((t, p) => t + p.x, 0) / g.length, y: g.reduce((t, p) => t + p.y, 0) / g.length })); return Object.assign({}, m, { cizgi: C, basamak: B, n: C.length, rihtN: C.length, alan: B.reduce((t, g) => t + Math.abs(polyArea(g)), 0), m: { x: q.reduce((t, p) => t + p.x, 0) / q.length, y: q.reduce((t, p) => t + p.y, 0) / q.length } }); };
    const disKol = m => { const parca = (a, b) => parcaM(m, a, b); const n = m.basamak.length, ic = m.basamak.map(g => odada(m, g)); if (n < 10 || ic.every(Boolean)) return [m]; let i0 = 0, i1 = n; while (i0 < n && !ic[i0]) i0++; while (i1 > i0 && !ic[i1 - 1]) i1--; if (ic.slice(i0, i1).some(q => !q) || i1 - i0 < 8 || (i0 > 0 && i1 < n) || n - (i1 - i0) < 4) return [m];
      const sah = i => Math.abs(polyArea(m.basamak[i])) > 2 * Math.abs(polyArea(m.basamak[i0 + 1])); // iki kolu bağlayan geniş parça hiçbirinin basamağı değildir
      if (i1 < n) { const k = i1 - 1 > i0 && sah(i1 - 1) ? i1 - 1 : i1, j = !sah(i1) ? i1 : i1 + 1; return [parca(i0, k), Object.assign(parca(j, n), { yazili: 0, no: 0, dis: true })]; } const k = sah(i0) ? i0 + 1 : i0, j = sah(i0 - 1) ? i0 - 1 : i0; return [parca(k, n), Object.assign(parca(0, j), { yazili: 0, no: 0, dis: true })]; };
    // asansör kabininin ve kapısının çizgileri yakındaki merdivenin ilk ya da son basamağı sanılmışsa kol, asansörden sonraki ilk gerçek basamakta başlar
    const ASN = r => r.boslukTur === 'asansor' || (/(^|[^A-Z])(ASANSOR|ELEVATOR|AUFZUG|ASCENSOR)/.test(norm(r.autoName || '')) && !/HOL|LOBI|KORIDOR|SAHANLIK|MERDIVEN/.test(norm(r.autoName || '')));
    const asnKol = m => { const n = m.basamak.length, pl = n >= 10 ? plani(m.m) : null; if (!pl) return m; const R = rooms.filter(r => r.plan === pl.id && ASN(r)); if (!R.length) return m; const orta = g => ({ x: g.reduce((t, q) => t + q.x, 0) / g.length, y: g.reduce((t, q) => t + q.y, 0) / g.length }), as = m.basamak.map(g => { const c = orta(g); return R.some(r => c.x >= r.bbox.x0 && c.x <= r.bbox.x1 && c.y >= r.bbox.y0 && c.y <= r.bbox.y1 && inPoly(c, r.pts)); }); if (!as.some(Boolean) || as.filter(Boolean).length > n / 3) return m;
      const A = m.basamak.map(g => Math.abs(polyArea(g))), md = A.slice().sort((a, b) => a - b)[n >> 1], genis = i => A[i] > 1.7 * md || A[i] < 0.5 * md; let i0 = 0, i1 = n; const ilk = as.lastIndexOf(true, Math.floor(n / 2) - 1), son = as.indexOf(true, Math.ceil(n / 2)); if (ilk >= 0) { i0 = ilk + 1; while (i0 < n && genis(i0)) i0++; } if (son >= 0) { i1 = son; while (i1 > i0 && genis(i1 - 1)) i1--; }
      if (as.slice(i0, i1).some(Boolean) || i1 - i0 < 8) return m; return parcaM(m, i0, i1); };
    // basamaklar plan üstünde birbirini örtmez: içinde başka basamakların ortası kalan geniş dörtgen korkuluk ya da çerçeve çizgisidir, kol ondan önce biter (ya da sonra başlar)
    const ustUste = m => { const n = m.basamak.length; if (n < 10) return m; const O = m.basamak.map(g => ({ x: g.reduce((t, q) => t + q.x, 0) / g.length, y: g.reduce((t, q) => t + q.y, 0) / g.length })), kotu = m.basamak.map((g, i) => O.reduce((t, c, j) => t + (Math.abs(i - j) > 1 && inPoly(c, g) ? 1 : 0), 0) >= 2); if (!kotu.some(Boolean)) return m; let i0 = 0, i1 = n; const son = kotu.indexOf(true, Math.floor(n / 2)), ilk = kotu.lastIndexOf(true, Math.floor(n / 2) - 1); if (son >= 0) i1 = son; if (ilk >= 0) i0 = ilk + 1; return i1 - i0 < 8 ? m : parcaM(m, i0, i1); };
    const out = []; for (const m of MEK.merdivenler(merdivenGirdi(prims, roleOf, q => !!plani(q))).flatMap(disKol).map(asnKol).map(ustUste)) { const pl = plani(m.m); if (!pl || /CATI/.test(norm((pl.title || '') + ' ' + (pl.name || ''))) && m.n < 8) continue;
      const say = new Map(); for (const g of m.basamak) { const c = { x: g.reduce((t, q) => t + q.x, 0) / g.length, y: g.reduce((t, q) => t + q.y, 0) / g.length }; let e = null; for (const r of rooms) if (r.plan === pl.id && (!e || r.area < e.area) && c.x >= r.bbox.x0 && c.x <= r.bbox.x1 && c.y >= r.bbox.y0 && c.y <= r.bbox.y1 && inPoly(c, r.pts)) e = r; if (e) say.set(e, (say.get(e) || 0) + 1); }
      const en = [...say.entries()].sort((p, q) => q[1] - p[1])[0], oda = en ? en[0] : null, ad = oda ? norm(oda.autoName || '') : '';
      // katmanı da basamak numarası da merdiven demiyorsa yalnız biçim konuşur: en az 8 basamak ister, ıslak hacim ya da yatak odasının içinde aranmaz
      if (!m.st && m.no < 3 && !m.dis) { if (m.n < 8 || m.en > 3.3 || (oda && /YATAK|BANYO|WC|MUTFAK|SALON|COCUK|BALKON|TERAS|GIYIN/.test(ad))) continue; }
      if (!m.st && m.no >= 3 && m.n < 6) continue;
      // basamak dizisi en az üç eşit aralıklı çizgidir (iç içe iki dörtgen merdiven değildir)
      { let k = 1, enK = 1; for (let i = 1; i < m.cizgi.length; i++) { const a = m.cizgi[i - 1].m, b = m.cizgi[i].m, u = Math.hypot(a.x - b.x, a.y - b.y); k = u > 0.17 && u < 0.42 ? k + 1 : 1; enK = Math.max(enK, k); } if (enK < 3) continue; }
      const H = pl.H > 1.8 ? pl.H : 3, r = H / m.n;
      if (oda && !m.yazili && !(m.no >= 3) && /(^|[^A-Z])(ASANSOR|ELEVATOR|AUFZUG|ASCENSOR)/.test(norm(oda.autoName || '')) && !/HOL|LOBI|KORIDOR|SAHANLIK|MERDIVEN/.test(norm(oda.autoName || ''))) continue; // asansör kabininin ve kapısının çizgileri basamak değildir
      out.push({ plan: pl.id, oda: oda ? oda.key : null, odaAd: oda ? oda.autoName : '', n: m.n, rihtN: m.rihtN, yazili: m.yazili, riht: m.riht, genislik: m.genislik, en: +m.en.toFixed(3), alan: +m.alan.toFixed(2), yonBelli: m.yonBelli, st: m.st, m: m.m,
        no: m.no, alttan: m.yazili > 0 && m.no >= 3 && m.noAz >= 4 && m.noCok >= m.yazili - 1 && m.n < m.yazili - 2, cizgi: m.cizgi.map(q => ({ a: { x: q.a.x, y: q.a.y }, b: { x: q.b.x, y: q.b.y } })), basamak: m.basamak, katA: r > 0.085 && r < 0.235 }); }
    // kat yüksekliği bulunamadıysa merdivenin üstünde yazandan çıkar: 17 rıht × 17,64 cm = 3,00 m. Alttan gelip bu katta biten kol bu katın yüksekliğini vermez.
    for (const pl of plans) { if (/CATI/.test(norm((pl.title || '') + ' ' + (pl.name || '')))) continue; const G = []; for (const m of out) { if (m.plan !== pl.id || m.alttan || !(m.yazili >= 8) || !(m.riht > 0.1) || m.n < m.yazili * 0.5) continue; const h = m.yazili * m.riht; if (h < 2.3 || h > 7) continue; const g = G.find(q => Math.abs(q.h - h) < 0.04); if (g) { g.n++; g.b = Math.max(g.b, m.n); } else G.push({ h, n: 1, b: m.n, m }); }
      if (!G.length) continue; G.sort((p, q) => q.n - p.n || q.b - p.b); const g = G[0];
      // başka yerden bulunan yükseklik ancak bu basamak sayısıyla olamayacak bir rıht veriyorsa (28 basamakla 3,00 m) bırakılır
      if (pl.H > 0) { if (pl.Hkesit && plans.some(q => q !== pl && Number.isFinite(q.kot) && Number.isFinite(pl.kot) && Math.abs(q.kot - pl.kot - pl.H) < 0.03)) continue; /* kesitteki kot bir üst katın kotunu tutuyor: merdivenin yazısı eksik bir kolu gösteriyordur */ const r = pl.H / g.m.yazili; if (Math.abs(pl.H - g.h) < 0.3 || (r > 0.13 && r < 0.215)) continue; }
      pl.H = +g.h.toFixed(2); pl.Hsrc = `merdivenden: ${g.m.yazili} rıht × ${fmt(g.m.riht * 100)} cm${G.length > 1 ? `; başka bir merdiven ${fmt(G[1].h)} m gösteriyor` : ''}`; for (const m of out) if (m.plan === pl.id) { const r = pl.H / m.n; m.katA = r > 0.085 && r < 0.235; } }
    if (aciklik) for (const m of out) basamakOda(m, rooms); if (aciklik) merdivenAyirHol(out, rooms, plans, aciklik);
    // basamakların kapladığı yer holün döşemesi değildir: merdiven ayrı ölçülür. Odanın projede yazan alanı zaten merdivenli hali tutuyorsa dokunulmaz.
    const top = new Map(); for (const m of out) { basamakOda(m, rooms); if (m.oda && (m.st || m.no >= 3)) top.set(m.oda, (top.get(m.oda) || 0) + Math.min(m.alan, m.icAlan)); }
    for (const r of rooms) { const t = top.get(r.key); if (!t || t > 0.6 * r.area || /MERDIVEN/.test(norm(r.autoName || '')) || r.boslukTur) continue; if (r.drawnArea > 0 && Math.abs(r.area - r.drawnArea) <= Math.abs(r.area - t - r.drawnArea)) continue; r.area -= t; r.merdivenAlan = +t.toFixed(2); r.note = [r.note, `içindeki merdiven basamakları (${fmt(t)} m²) ayrı ölçüldü`].filter(Boolean).join('; '); }
    return out;
  }

  /** Adı olan ama oda olamayacak kadar dar yer: eni (metre), değilse 0. Boru, cihaz yazısı 50 cm'den, oda adı 35 cm'den dar yere ad veremez */
  function oncaDar(f, L) {
    if (f.area > 12 || L.some(t => areaTextValue(t.text) !== null || String(t.text).split('\n').some(x => SHAFT_RX.test(norm(x).trim()) || /SAFT|SHAFT|BACA|BOSLUK|DOLAP|NIS([^A-Z]|$)|BALKON/.test(norm(x))))) return 0;
    const en = 2 * MEK.enIc(f.pts).r; return en < (L.every(t => nameScore(t.text) < 2) ? 0.5 : 0.35) ? en : 0;
  }

  /** Holün içinde duran merdiven, holden ayrı bir mahaldir: basamakların bittiği hizada, karşılıklı iki duvar arasında kesilir. Hol kendi adını ve anahtarını korur.
   *  Projede yazan hol alanı merdiveni de kapsıyorsa (mimar tek mahal saymış) ya da merdiven holün ortasında duruyorsa dokunulmaz. Dönüş: ayrılan merdiven sayısı */
  function merdivenAyirHol(M, rooms, plans, aciklik) {
    const ort = g => ({ x: g.reduce((t, q) => t + q.x, 0) / g.length, y: g.reduce((t, q) => t + q.y, 0) / g.length }), HOL = /HOL(U|LE)?([^A-Z]|$)|KORIDOR|SAHANLIK|ANTRE|LOBI|FUAYE|GIRIS|HALL|CORRIDOR|LOBBY/, uz = (p, a, b) => distSeg(p, a, b), kenar = (p, P) => { let e = Infinity; for (let i = 0; i < P.length; i++) e = Math.min(e, uz(p, P[i], P[(i + 1) % P.length])); return e; };
    let no = rooms.reduce((t, r) => { const q = /^MERDIVEN(?: \(TAHMIN\))?(?: (\d+))?$/.exec(norm(r.autoName || '').trim()); return q ? Math.max(t, +q[1] || 1) : t; }, 0), say = 0;
    const isin = (P, O, dx, dy) => { let en = null; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], ex = b.x - a.x, ey = b.y - a.y, D = dx * ey - dy * ex; if (Math.abs(D) < 1e-9) continue; const wx = a.x - O.x, wy = a.y - O.y, t = (wx * ey - wy * ex) / D, u = (wx * dy - wy * dx) / D; if (t > 1e-6 && u >= -1e-9 && u <= 1 + 1e-9 && (!en || t < en.t)) en = { t, i, p: { x: O.x + dx * t, y: O.y + dy * t } }; } return en; };
    const bol = (P, A, B) => { if (A.i === B.i) return null; const al = (s, e) => { const L = [s.p]; for (let i = (s.i + 1) % P.length; ; i = (i + 1) % P.length) { L.push(P[i]); if (i === e.i) break; } L.push(e.p); return cleanPoly(L); }; return [al(A, B), al(B, A)]; };
    for (const m of M) { if (m.dis || !m.oda || !(m.st || m.no >= 3) || (m.basamak || []).length < 6) continue; const r = rooms.find(q => q.key === m.oda); if (!r || !r.pts || r.yarik || r.boslukTur || !HOL.test(norm(r.autoName || '')) || /MERDIVEN/.test(norm(r.autoName || ''))) continue;
      const t = Math.min(m.alan, m.icAlan), kok = String(r.key); if (!(t > 2.5) || r.area - t < 1.5) continue; if (r.drawnArea > 0 && Math.abs(r.area - r.drawnArea) <= Math.abs(r.area - t - r.drawnArea)) continue;
      const ic = m.basamak.filter((g, i) => m.basOda[i] === kok), O = ic.map(ort); if (ic.length < 0.85 * m.basamak.length) continue;
      // merdivenin doğrultusu: en uzun basamak çizgisi
      const l = m.cizgi.reduce((e, q) => !e || Math.hypot(q.b.x - q.a.x, q.b.y - q.a.y) > Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y) ? q : e, null), aci = new Map(); for (const q of m.cizgi) { const k = Math.round((Math.atan2(q.b.y - q.a.y, q.b.x - q.a.x) * 180 / Math.PI + 360) % 90) % 90; aci.set(k, (aci.get(k) || 0) + 1); } const enA = [...aci].sort((p, q) => q[1] - p[1])[0], w0 = enA && enA[1] >= 3 ? m.cizgi.find(q => Math.round((Math.atan2(q.b.y - q.a.y, q.b.x - q.a.x) * 180 / Math.PI + 360) % 90) % 90 === enA[0]) : l, L0 = Math.hypot(w0.b.x - w0.a.x, w0.b.y - w0.a.y), ux = (w0.b.x - w0.a.x) / L0, uy = (w0.b.y - w0.a.y) / L0;
      const K = { u0: Infinity, u1: -Infinity, v0: Infinity, v1: -Infinity }; for (const g of ic) for (const q of g) { const u = q.x * ux + q.y * uy, v = -q.x * uy + q.y * ux; K.u0 = Math.min(K.u0, u); K.u1 = Math.max(K.u1, u); K.v0 = Math.min(K.v0, v); K.v1 = Math.max(K.v1, v); } const kutu = (K.u1 - K.u0) * (K.v1 - K.v0), nok = (u, v) => ({ x: u * ux - v * uy, y: u * uy + v * ux });
      const kp = aciklik.filter(d => d.mid && (d.rooms || []).includes(r.key)); let en = null;
      const dene = (A, B, gen, e) => { const Q = bol(r.pts, A, B); if (!Q) return; for (const [P, H] of [Q, [Q[1], Q[0]]]) { if (P.length < 3 || H.length < 3) continue; const a = Math.abs(polyArea(P)), ah = Math.abs(polyArea(H)); if (a > Math.max(1.7 * kutu, kutu + 1.6 * Math.hypot(A.p.x - B.p.x, A.p.y - B.p.y)) || a < 0.75 * t || ah < 1.5) continue; const n = O.filter(o => inPoly(o, P)).length; if (n < 0.93 * O.length) continue;
          if (kp.some(d => !(d.sill !== undefined || d.pencere) && !(d.w < 0.65) && kenar(d.mid, P) + 0.02 < kenar(d.mid, H))) continue; /* kapısı olan parça holdür */ const puan = n / O.length * 10 - a / kutu - Math.abs(e) - 0.05 * Math.abs(Math.hypot(A.p.x - B.p.x, A.p.y - B.p.y) - gen); if (!en || puan > en.puan) en = { puan, P, H, a, ah, A: A.p, B: B.p }; } };
      for (const [yon, k0, sg, b0, b1] of [[0, K.u0, -1, K.v0, K.v1], [0, K.u1, 1, K.v0, K.v1], [1, K.v0, -1, K.u0, K.u1], [1, K.v1, 1, K.u0, K.u1]]) for (let e = 0.06; e > -0.36; e -= 0.03) for (const f of [0.5, 0.25, 0.75]) { const k = k0 + sg * e, orta = b0 + (b1 - b0) * f, S = yon ? nok(orta, k) : nok(k, orta); if (!inPoly(S, r.pts)) continue; const dx = yon ? ux : -uy, dy = yon ? uy : ux, A = isin(r.pts, S, dx, dy), B = isin(r.pts, S, -dx, -dy); if (!A || !B || A.t + B.t > b1 - b0 + 0.9) continue;
dene(A, B, b1 - b0, e); }
      // duvarın köşesi basamak hizasından gerideyse kesim, basamak ucundan o köşeye gider
      const yakin = p => { let e = null; for (let i = 0; i < r.pts.length; i++) { const a = r.pts[i], b = r.pts[(i + 1) % r.pts.length], x = b.x - a.x, y = b.y - a.y, l2 = x * x + y * y; if (l2 < 1e-9) continue; const f = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.y - a.y) * y) / l2)), q = { x: a.x + x * f, y: a.y + y * f }, u = Math.hypot(p.x - q.x, p.y - q.y); if (!e || u < e.t - 1e-6) e = { t: u, i, p: q }; } return e; };
      if (!en) for (const [a, b] of [[nok(K.u0, K.v0), nok(K.u0, K.v1)], [nok(K.u1, K.v0), nok(K.u1, K.v1)], [nok(K.u0, K.v0), nok(K.u1, K.v0)], [nok(K.u0, K.v1), nok(K.u1, K.v1)]]) { const A = yakin(a), B = yakin(b); if (A.t > 0.7 || B.t > 0.7 || [0.1, 0.3, 0.5, 0.7, 0.9].some(f => !inPoly({ x: A.p.x + (B.p.x - A.p.x) * f, y: A.p.y + (B.p.y - A.p.y) * f }, r.pts))) continue; dene(A, B, Math.hypot(a.x - b.x, a.y - b.y), 0.3); }
      if (!en) continue; const cc = P => polyArea(P) < 0 ? P.slice().reverse() : P, P = cc(en.P), H = cc(en.H), ada = (r.ada || []).filter(g => inPoly(ort(g.pts), P)); if (ada.length) continue; const ip = interiorPoint(P), boy = Math.hypot(en.A.x - en.B.x, en.A.y - en.B.y);
      const key0 = Math.round(ip.x * 10) + ':' + Math.round(ip.y * 10) + ':' + Math.round(en.a * 10); if (rooms.some(q => q.key === key0)) continue; no++;
      const y = { pts: P, area: en.a, perim: polyLen(P, true), src: r.src, layer: '', note: 'holün içinden ayrıldı: ' + ic.length + ' basamak', exArea: 0, bbox: bbox(P), ip, texts: (r.texts || []).filter(q => q.p && inPoly(q.p, P)), code: '', autoName: 'MERDİVEN ' + no, _ham: 'MERDİVEN', named: true, boslukTur: null, fin: null, multiName: null, drawnArea: null, key: key0, idx: rooms.length, plan: r.plan, dimChk: null, holden: r.key, openLen: 0, openRuns: [], openSegs: [] };
      // açık kenarlar yerine göre paylaşılır; kesilen hizada duvar yoktur
      const S0 = r.openSegs || [], ait = q => kenar({ x: (q.a.x + q.b.x) / 2, y: (q.a.y + q.b.y) / 2 }, P) < kenar({ x: (q.a.x + q.b.x) / 2, y: (q.a.y + q.b.y) / 2 }, H) - 1e-4, bo = q => Math.hypot(q.b.x - q.a.x, q.b.y - q.a.y), giden = S0.filter(ait); y.openSegs = giden.concat([{ a: en.A, b: en.B, kosu: 'mer', tur: 'gecis', kom: r.key }]); y.openLen = giden.reduce((q, e) => q + bo(e), 0) + boy; y.openRuns = [y.openLen];
      const fark = giden.reduce((q, e) => q + bo(e), 0); r.openSegs = S0.filter(q => !giden.includes(q)).concat([{ a: { x: en.B.x, y: en.B.y }, b: { x: en.A.x, y: en.A.y }, kosu: 'mer', tur: 'gecis', kom: key0 }]); r.openLen = Math.max(0, (r.openLen || 0) - fark) + boy; r.openRuns = (r.openRuns || []).concat([boy]);
      const ekAlan = Math.abs(polyArea(r.pts)) - r.area; r.pts = H; r.area = en.ah - (ekAlan > 0.005 ? ekAlan : 0); r.perim = polyLen(H, true) + (r.ada || []).reduce((q, g) => q + polyLen(g.pts, true), 0); r.bbox = bbox(H); if (!inPoly(r.ip, H)) r.ip = (r.ada || []).length ? adaliNokta(H, r.ada) : interiorPoint(H); r.texts = (r.texts || []).filter(q => !y.texts.includes(q)); r.note = [r.note, `içindeki merdiven (${fmt(en.a)} m²) ayrı mahal sayıldı`].filter(Boolean).join('; ');
      for (const d of kp) if (kenar(d.mid, P) + 0.02 < kenar(d.mid, H)) d.rooms = d.rooms.map(k => k === r.key ? key0 : k);
      rooms.push(y); const pl = plans.find(q => q.id === r.plan); if (pl && pl.rooms) pl.rooms.push(key0); for (const q of M) if (q.plan === m.plan && (q === m || q.oda === r.key && (q.basamak || []).length && q.basamak.map(ort).filter(o => inPoly(o, P)).length > q.basamak.length / 2)) { q.oda = key0; q.odaAd = y.autoName; } for (const q of M) if (q.plan === m.plan) basamakOda(q, rooms); say++; }
    return say;
  }

  /** Dar geçit: birbirine birkaç santim kala duran ama duvar boyunca bağlı olmayan iki çizgi (köşede yarım santim tutmayan duvar, dilatasyon ağzı).
   *  Aralık oda sınırında delik sayılmaz, en kısa yerinden kapatılır. Yol: çizgiler boyunca 1,2 m içinde birbirine varılıyorsa zaten bağlıdır. */
  function darGecit(segs, g) {
    const { verts, adj } = facesFromSegments(segs, { tol: 0.005, gap: 0.01, cell: 0.5, grafik: true }), G = new Map(), C = 0.5, out = [], gor = new Set();
    for (let u = 0; u < verts.length; u++) for (const v of adj[u] || []) { if (v < u) continue; const a = verts[u], b = verts[v], x0 = Math.floor(Math.min(a.x, b.x) / C), x1 = Math.floor(Math.max(a.x, b.x) / C), y0 = Math.floor(Math.min(a.y, b.y) / C), y1 = Math.floor(Math.max(a.y, b.y) / C), e = [u, v]; const koy = (i, j) => { const k = i + ',' + j; let l = G.get(k); if (!l) G.set(k, l = []); l.push(e); };
      if ((x1 - x0 + 1) * (y1 - y0 + 1) <= 4) { for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) koy(i, j); } else { const L = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(L / C * 2), s = new Set(); for (let q = 0; q <= n; q++) { const i = Math.floor((a.x + (b.x - a.x) * q / n) / C), j = Math.floor((a.y + (b.y - a.y) * q / n) / C), k = i + ',' + j; if (!s.has(k)) { s.add(k); koy(i, j); } } } }
    for (let i = 0; i < verts.length; i++) { if (!adj[i] || !adj[i].length) continue; const P = verts[i]; let yakin = null;
      for (let a = Math.floor((P.x - g) / C); a <= Math.floor((P.x + g) / C); a++) for (let b = Math.floor((P.y - g) / C); b <= Math.floor((P.y + g) / C); b++) for (const e of G.get(a + ',' + b) || []) { if (e[0] === i || e[1] === i) continue; const A = verts[e[0]], B = verts[e[1]], dx = B.x - A.x, dy = B.y - A.y, L2 = dx * dx + dy * dy || 1e-12, t = Math.max(0, Math.min(1, ((P.x - A.x) * dx + (P.y - A.y) * dy) / L2)), Q = { x: A.x + dx * t, y: A.y + dy * t }, d = Math.hypot(P.x - Q.x, P.y - Q.y); if (d > g || d < 1e-6) continue; (yakin = yakin || []).push({ e, Q, d }); }
      if (!yakin) continue;
      const uz = new Map([[i, 0]]), kuy = [i]; while (kuy.length) { let m = 0; for (let q = 1; q < kuy.length; q++) if (uz.get(kuy[q]) < uz.get(kuy[m])) m = q; const u = kuy.splice(m, 1)[0], du = uz.get(u); for (const v of adj[u]) { const nd = du + Math.hypot(verts[v].x - verts[u].x, verts[v].y - verts[u].y); if (nd <= 1.2 && (!uz.has(v) || nd < uz.get(v) - 1e-9)) { uz.set(v, nd); if (!kuy.includes(v)) kuy.push(v); } } }
      yakin.sort((a, b) => a.d - b.d); let n = 0; for (const y of yakin) { if (n >= 2) break; const [u, v] = y.e; if (uz.has(u) && uz.get(u) + Math.hypot(verts[u].x - y.Q.x, verts[u].y - y.Q.y) <= 1.2 || uz.has(v) && uz.get(v) + Math.hypot(verts[v].x - y.Q.x, verts[v].y - y.Q.y) <= 1.2) continue;
        const k1 = Math.round(P.x * 100) + ',' + Math.round(P.y * 100), k2 = Math.round(y.Q.x * 100) + ',' + Math.round(y.Q.y * 100), k = k1 < k2 ? k1 + '|' + k2 : k2 + '|' + k1; if (gor.has(k)) continue; gor.add(k); out.push({ a: { x: P.x, y: P.y }, b: y.Q, bos: y.d }); n++; } }
    return out;
  }

  function bridgeOpenings(segs, evid) {
    const out = [], G = 0.02, ck = (x, y) => Math.floor(x / G) + ',' + Math.floor(y / G);
    const L = s => Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
    const ends = new Map();
    segs.forEach((s, i) => { for (const q of [s.a, s.b]) { const k = ck(q.x, q.y); let l = ends.get(k); if (!l) ends.set(k, l = []); l.push(i); } });
    const touching = (q, skip) => {
      const r = [], cx = Math.floor(q.x / G), cy = Math.floor(q.y / G);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const l = ends.get((cx + i) + ',' + (cy + j)); if (!l) continue;
        for (const id of l) { if (id === skip) continue; const s = segs[id];
          const o = Math.hypot(s.a.x - q.x, s.a.y - q.y) <= 0.01 ? s.b : (Math.hypot(s.b.x - q.x, s.b.y - q.y) <= 0.01 ? s.a : null);
          if (o) r.push(o); }
      }
      return r;
    };
    const caps = [];
    segs.forEach((s, i) => {
      const l = L(s); if (l < 0.07 || l > 0.45) return;
      const ux = (s.b.x - s.a.x) / l, uy = (s.b.y - s.a.y) / l, side = [];
      for (const q of [s.a, s.b]) for (const o of touching(q, i)) {
        const dx = o.x - q.x, dy = o.y - q.y, d = Math.hypot(dx, dy); if (d < 0.05) continue;
        if (Math.abs(dx * ux + dy * uy) / d < 0.1) side.push(Math.sign(-dx * uy + dy * ux));
      }
      if (side.length < 2 || !side.every(v => v === side[0])) return;
      caps.push({ i, s, l, ux, uy, nx: -uy * side[0], ny: ux * side[0], m: { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 } });
    });
    if (!caps.length) return out;
    // uzun duvar çizgileri (kesişme denetimi için)
    const C2 = 1, lg = new Map();
    segs.forEach((s, i) => { if (L(s) < 0.45) return; const x0 = Math.floor(Math.min(s.a.x, s.b.x) / C2), x1 = Math.floor(Math.max(s.a.x, s.b.x) / C2), y0 = Math.floor(Math.min(s.a.y, s.b.y) / C2), y1 = Math.floor(Math.max(s.a.y, s.b.y) / C2);
      if ((x1 - x0 + 1) * (y1 - y0 + 1) > 400) return;
      for (let a = x0; a <= x1; a++) for (let b = y0; b <= y1; b++) { const k = a + ',' + b; let l = lg.get(k); if (!l) lg.set(k, l = []); l.push(i); } });
    const crosses = (p, q, skip) => {
      const x0 = Math.floor(Math.min(p.x, q.x) / C2), x1 = Math.floor(Math.max(p.x, q.x) / C2), y0 = Math.floor(Math.min(p.y, q.y) / C2), y1 = Math.floor(Math.max(p.y, q.y) / C2);
      const seen = new Set();
      for (let a = x0; a <= x1; a++) for (let b = y0; b <= y1; b++) for (const id of lg.get(a + ',' + b) || []) {
        if (seen.has(id) || skip.has(id)) continue; seen.add(id); const s = segs[id];
        const rx = q.x - p.x, ry = q.y - p.y, sx = s.b.x - s.a.x, sy = s.b.y - s.a.y, den = rx * sy - ry * sx;
        if (Math.abs(den) < 1e-12) continue;
        const t = ((s.a.x - p.x) * sy - (s.a.y - p.y) * sx) / den, u = ((s.a.x - p.x) * ry - (s.a.y - p.y) * rx) / den;
        if (t > 0.02 && t < 0.98 && u > 0.001 && u < 0.999) return true;
      }
      return false;
    };
    const CG = 3.5, cg = new Map();
    caps.forEach((c, k) => { const kk = Math.floor(c.m.x / CG) + ',' + Math.floor(c.m.y / CG); let l = cg.get(kk); if (!l) cg.set(kk, l = []); l.push(k); });
    const done = new Set();
    caps.forEach((c, k) => {
      let best = null, bd = 1e9;
      const cx = Math.floor(c.m.x / CG), cy = Math.floor(c.m.y / CG);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of cg.get((cx + a) + ',' + (cy + b)) || []) {
        if (j === k) continue; const o = caps[j];
        if (Math.abs(c.ux * o.uy - c.uy * o.ux) > 0.03 || Math.abs(c.l - o.l) > 0.03) continue;
        if (c.nx * o.nx + c.ny * o.ny > -0.99) continue; // gövdeler karşı karşıya değil, sırt sırta
        const dx = o.m.x - c.m.x, dy = o.m.y - c.m.y, d = Math.hypot(dx, dy);
        if (d < 0.4 || d > 3.5 || d >= bd) continue;
        if ((dx * -c.nx + dy * -c.ny) / d < 0.995) continue; // boşluk gövdenin tersi yönünde
        if (Math.abs(dx * c.ux + dy * c.uy) > Math.max(0.03, c.l * 0.35)) continue; // iki uç aynı hizada değil: çapraz köprü olur
        best = j; bd = d;
      }
      if (best === null) return;
      const key = Math.min(k, best) + ':' + Math.max(k, best); if (done.has(key)) return; done.add(key);
      const o = caps[best];
      const skip = new Set([c.i, o.i]);
      if (crosses(c.m, o.m, skip)) return;
      // iki ucun arasında duvar çizgisi zaten kesintisiz gidiyorsa (duvara gömülü iki kolonun yüzleri) açıklık değildir
      { const D = Math.hypot(o.m.x - c.m.x, o.m.y - c.m.y), ex = (o.m.x - c.m.x) / D, ey = (o.m.y - c.m.y) / D, m = new Map(); let var1 = false;
        for (let a = Math.floor(Math.min(c.m.x, o.m.x) - 0.3); a <= Math.floor(Math.max(c.m.x, o.m.x) + 0.3) && !var1; a++) for (let b = Math.floor(Math.min(c.m.y, o.m.y) - 0.3); b <= Math.floor(Math.max(c.m.y, o.m.y) + 0.3); b++) for (const id of lg.get(a + ',' + b) || []) { const s = segs[id]; if (!s.w) continue; const sl = L(s); if (Math.abs((s.b.x - s.a.x) * ey - (s.b.y - s.a.y) * ex) / sl > 0.02) continue; const of = (s.a.x - c.m.x) * -ey + (s.a.y - c.m.y) * ex; if (Math.abs(of) > c.l / 2 - 0.02) continue; const k = Math.round(of * 100), t0 = (s.a.x - c.m.x) * ex + (s.a.y - c.m.y) * ey, t1 = (s.b.x - c.m.x) * ex + (s.b.y - c.m.y) * ey; let e = m.get(k); if (!e) m.set(k, e = new Map()); e.set(id, [Math.max(0, Math.min(t0, t1)), Math.min(D, Math.max(t0, t1))]); }
        for (const e of m.values()) { let q = 0, t = 0; for (const [u, v] of [...e.values()].sort((x, y) => x[0] - y[0])) { if (v <= q) continue; t += v - Math.max(q, u); q = v; } if (t >= D * 0.75) { var1 = true; break; } }
        if (var1) return; }
      // boşlukta pencere/kapı çizgisi olmalı (kapısız geçiş, açık mutfak gibi açıklıklar kapatılmaz)
      if (evid) {
        const ox = o.m.x - c.m.x, oy = o.m.y - c.m.y, D = Math.hypot(ox, oy), ex = ox / D, ey = oy / D;
        let tot = 0;
        const gx0 = Math.floor(Math.min(c.m.x, o.m.x) / 1) - 1, gx1 = Math.floor(Math.max(c.m.x, o.m.x) / 1) + 1, gy0 = Math.floor(Math.min(c.m.y, o.m.y) / 1) - 1, gy1 = Math.floor(Math.max(c.m.y, o.m.y) / 1) + 1;
        for (let a = gx0; a <= gx1 && tot < D * 0.5; a++) for (let b = gy0; b <= gy1; b++) for (const e of evid.grid.get(a + ',' + b) || []) {
          const mx = (e.a.x + e.b.x) / 2 - c.m.x, my = (e.a.y + e.b.y) / 2 - c.m.y;
          const along = mx * ex + my * ey, across = Math.abs(mx * ey - my * ex);
          if (along < 0.02 || along > D - 0.02 || across > c.l / 2 + 0.03) continue;
          const L2 = Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y); if (L2 < 0.05) continue;
          if (Math.abs(((e.b.x - e.a.x) * ex + (e.b.y - e.a.y) * ey) / L2) > 0.95) tot += Math.min(L2, D);
        }
        if (tot < D * 0.5) return;
      }
      const da = Math.hypot(o.s.a.x - c.s.a.x, o.s.a.y - c.s.a.y), db = Math.hypot(o.s.b.x - c.s.a.x, o.s.b.y - c.s.a.y);
      if (da <= db) { out.push({ a: c.s.a, b: o.s.a }, { a: c.s.b, b: o.s.b }); } else { out.push({ a: c.s.a, b: o.s.b }, { a: c.s.b, b: o.s.a }); }
    });
    return out;
  }

  /** Ucu verilen kutuya düşen çizgiler, listedeki sırasıyla. Her sorguda bütün listeyi taramamak için uçlar 4 m'lik gözlere dağıtılır. */
  function ucKova(L) {
    const C = 4, g = new Map(), koy = (p, i) => { const k = Math.floor(p.x / C) * 4194304 + Math.floor(p.y / C); let l = g.get(k); if (!l) g.set(k, l = []); if (l[l.length - 1] !== i) l.push(i); };
    for (let i = 0; i < L.length; i++) { koy(L[i].a, i); koy(L[i].b, i); }
    return b => { const s = []; for (let i = Math.floor(b.x0 / C); i <= Math.floor(b.x1 / C); i++) for (let j = Math.floor(b.y0 / C); j <= Math.floor(b.y1 / C); j++) { const l = g.get(i * 4194304 + j); if (l) for (const q of l) { const a = L[q].a, c = L[q].b; if ((a.x >= b.x0 && a.x <= b.x1 && a.y >= b.y0 && a.y <= b.y1) || (c.x >= b.x0 && c.x <= b.x1 && c.y >= b.y0 && c.y <= b.y1)) s.push(q); } } s.sort((p, q) => p - q); const o = []; for (let i = 0; i < s.length; i++) if (!i || s[i] !== s[i - 1]) o.push(L[s[i]]); return o; };
  }
  /** Üst üste çizilmiş aynı çizgilerin ve sıfır boyluların ayıklanmış hali (projede üç çizgiden biri böyle olabiliyor). */
  function tekil(L) { const s = new Set(), y = v => Math.round(v * 10000); return L.filter(q => { const a = y(q.a.x) + ' ' + y(q.a.y), b = y(q.b.x) + ' ' + y(q.b.y); if (a === b) return false; const k = (a < b ? a + ' ' + b : b + ' ' + a) + (q.L || '') + (q.door === undefined ? '' : '#' + q.door); if (s.has(k)) return false; s.add(k); return true; }); }
  /** p noktasından çıkan ışınların hepsi en çok m metrede bir çizgiye çarpıyor mu: çarpmıyorsa p'yi çevreleyen kapalı bir yüzey olamaz. */
  function cevrili(p, m, ...Ls) {
    for (let k = 0; k < 20; k++) { const ux = Math.cos(k * Math.PI / 10 + 0.03), uy = Math.sin(k * Math.PI / 10 + 0.03); let var_ = false;
      for (const L of Ls) { for (const q of L) { const ax = q.a.x - p.x, ay = q.a.y - p.y, bx = q.b.x - p.x, by = q.b.y - p.y, s1 = ux * ay - uy * ax, s2 = ux * by - uy * bx; if ((s1 > 0.06 && s2 > 0.06) || (s1 < -0.06 && s2 < -0.06)) continue; const d = s1 - s2, t = Math.abs(d) < 1e-9 ? Math.min(ax * ux + ay * uy, bx * ux + by * uy) : ((ax * ux + ay * uy) * -s2 + (bx * ux + by * uy) * s1) / d; const t1 = ax * ux + ay * uy, t2 = bx * ux + by * uy, tt = s1 * s2 <= 0 ? t : Math.max(t1, t2); if (tt > -0.06 && tt <= m) { var_ = true; break; } } if (var_) break; }
      if (!var_) return false; }
    return true; }
  /** Çizgilerden biri çokgenin içinden geçiyor ya da kenarına değiyor mu. */
  function cizgiDeger(L, P, pay) {
    const b = bbox(P), n = P.length; for (const q of L) { const a = q.a, c = q.b; if (Math.max(a.x, c.x) < b.x0 - pay || Math.min(a.x, c.x) > b.x1 + pay || Math.max(a.y, c.y) < b.y0 - pay || Math.min(a.y, c.y) > b.y1 + pay) continue; if (inPoly(a, P) || inPoly(c, P)) return true;
      const dx = c.x - a.x, dy = c.y - a.y; for (let i = 0; i < n; i++) { const u = P[i], v = P[(i + 1) % n], s1 = dx * (u.y - a.y) - dy * (u.x - a.x), s2 = dx * (v.y - a.y) - dy * (v.x - a.x); if (s1 * s2 > 0) continue; const ex = v.x - u.x, ey = v.y - u.y, t1 = ex * (a.y - u.y) - ey * (a.x - u.x), t2 = ex * (c.y - u.y) - ey * (c.x - u.x); if (t1 * t2 <= 0) return true; }
      if (distToBoundary(a, P) <= pay || distToBoundary(c, P) <= pay) return true; }
    return false; }
  // yüz bulucunun çalışma dizileri: her çağrıda yeniden ayrılırsa çöp toplama süresi asıl işi geçiyor. İçleri çağrıdan çağrıya kalır, kullanan temizler.
  const HAVUZ = {}, havF = (ad, n) => { let a = HAVUZ[ad]; if (!a || a.length < n) a = HAVUZ[ad] = new Float64Array(Math.max(1024, Math.ceil(n * 1.5))); return a; }, havI = (ad, n) => { let a = HAVUZ[ad]; if (!a || a.length < n) a = HAVUZ[ad] = new Int32Array(Math.max(1024, Math.ceil(n * 1.5))); return a; };
  function facesFromSegments(segs, opts) {
    const tol = opts.tol || 0.005;
    const gap = opts.gap || 0.04;
    // 1) uzay ızgarası. Bu fonksiyon büyük projede binlerce kez çağrılır: gözler ve köşeler Map yerine sayı dizilerinde tutulur
    const cell = opts.pencere ? 0.25 : Math.max(0.5, opts.cell || 1), nS = segs.length;
    let mx = Infinity, my = Infinity, Mx = -Infinity, My = -Infinity;
    const bx0 = havF('bx0', nS), by0 = havF('by0', nS), bx1 = havF('bx1', nS), by1 = havF('by1', nS);
    for (let i = 0; i < nS; i++) { const a = segs[i].a, b = segs[i].b; bx0[i] = Math.min(a.x, b.x) - tol; by0[i] = Math.min(a.y, b.y) - tol; bx1[i] = Math.max(a.x, b.x) + tol; by1[i] = Math.max(a.y, b.y) + tol;
      if (bx0[i] < mx) mx = bx0[i]; if (by0[i] < my) my = by0[i]; if (bx1[i] > Mx) Mx = bx1[i]; if (by1[i] > My) My = by1[i]; }
    if (!isFinite(mx) || !isFinite(my)) { mx = my = 0; Mx = My = 0; }
    // opts.pencere: yalnız bu kutunun içi aranıyorsa dışarı taşan uzun çizgilerin (pafta çerçevesi, aks) kesişimleri hesaplanmaz
    const W = opts.pencere, wx0 = W ? Math.max(mx, W.x0) : mx, wy0 = W ? Math.max(my, W.y0) : my, wx1 = W ? Math.max(wx0, Math.min(Mx, W.x1)) : Mx, wy1 = W ? Math.max(wy0, Math.min(My, W.y1)) : My;
    const CX = Math.floor(wx0 / cell), CY = Math.floor(wy0 / cell), NX = Math.floor(wx1 / cell) - CX + 1, NY = Math.floor(wy1 / cell) - CY + 1;
    const gozler = (q, is) => { if (W && (bx1[q] < wx0 || bx0[q] > wx1 || by1[q] < wy0 || by0[q] > wy1)) return; const x0 = Math.max(0, Math.floor(bx0[q] / cell) - CX), x1 = Math.min(NX - 1, Math.floor(bx1[q] / cell) - CX), y0 = Math.max(0, Math.floor(by0[q] / cell) - CY), y1 = Math.min(NY - 1, Math.floor(by1[q] / cell) - CY); for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) is(i, j, q); };
    const splits = new Array(nS).fill(null);
    // opts.on: { n, K } ilk n çizgi aynı kalıp yalnız sona eklenenler değişerek yeniden aranıyorsa, o n çizginin kendi aralarındaki kesişimleri bir kez hesaplanıp K'da saklanır (kesişimler aşağıda sıralandığı için sonuç aynıdır)
    const nT = opts.on ? opts.on.n : 0, KT = opts.on ? opts.on.K : null, hazirT = !!(KT && KT.sp), spT = KT ? KT.sp || (KT.sp = new Array(nT).fill(null)) : null; let hedef = splits; const bol = (k, w) => { (hedef[k] || (hedef[k] = [0, 1])).push(w); };
    const ciftler = (arr, p0, p1, ci, cj) => {
      let ekB = p0; if (hazirT) { ekB = p1; while (ekB > p0 && arr[ekB - 1] >= nT) ekB--; if (ekB === p1) return; }
      for (let u = p0; u < p1; u++) { const i = arr[u]; for (let v = u + 1 > ekB ? u + 1 : ekB; v < p1; v++) { const j = arr[v];
        let ox0 = bx0[i] > bx0[j] ? bx0[i] : bx0[j]; if (ox0 < wx0) ox0 = wx0; if (ox0 > bx1[i] || ox0 > bx1[j]) continue;
        let oy0 = by0[i] > by0[j] ? by0[i] : by0[j]; if (oy0 < wy0) oy0 = wy0; if (oy0 > by1[i] || oy0 > by1[j]) continue;
        // her çift yalnızca örtüşme kutusunun sol alt hücresinde işlenir
        if (Math.floor(ox0 / cell) !== ci || Math.floor(oy0 / cell) !== cj) continue;
        hedef = j < nT ? spT : splits; intersect(segs[i], segs[j], i, j); } } };
    if (NX * NY <= 4e6) {
      const bas = havI('bas', NX * NY + 1).fill(0, 0, NX * NY + 1); let top = 0;
      { const say = (i, j) => { bas[i * NY + j + 1]++; top++; }; for (let q = 0; q < nS; q++) gozler(q, say); }
      for (let k = 0; k < NX * NY; k++) bas[k + 1] += bas[k];
      const yer = havI('yer', NX * NY), liste = havI('liste', top); for (let k = 0; k < NX * NY; k++) yer[k] = bas[k];
      { const koy = (i, j, q) => { liste[yer[i * NY + j]++] = q; }; for (let q = 0; q < nS; q++) gozler(q, koy); }
      for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) { const k = i * NY + j; if (bas[k + 1] - bas[k] > 1) ciftler(liste, bas[k], bas[k + 1], i + CX, j + CY); }
    } else {
      const grid = new Map(), KC = 4194304; // birbirinden çok uzak görünüşler: yalnız dolu gözler tutulur
      { const koy = (i, j, q) => { const k = i * KC + j; let arr = grid.get(k); if (!arr) grid.set(k, arr = []); arr.push(q); }; for (let q = 0; q < nS; q++) gozler(q, koy); }
      for (const [gk, arr] of grid) { const kj = gk % KC; ciftler(arr, 0, arr.length, (gk - kj) / KC + CX, kj + CY); }
    }
    function intersect(s, t, i, j) {
      const rx = s.b.x - s.a.x, ry = s.b.y - s.a.y, qx = t.b.x - t.a.x, qy = t.b.y - t.a.y;
      const Ls = Math.hypot(rx, ry), Lt = Math.hypot(qx, qy);
      if (Ls < tol || Lt < tol) return;
      const den = rx * qy - ry * qx;
      if (Math.abs(den) > 1e-12 * Ls * Lt) {
        const wx = t.a.x - s.a.x, wy = t.a.y - s.a.y;
        const u = (wx * qy - wy * qx) / den, v = (wx * ry - wy * rx) / den;
        const eu = tol / Ls, ev = tol / Lt;
        if (u >= -eu && u <= 1 + eu && v >= -ev && v <= 1 + ev) {
          if (u > 1e-9 && u < 1 - 1e-9) bol(i, u);
          if (v > 1e-9 && v < 1 - 1e-9) bol(j, v);
        }
      }
      // uç noktalar diğer parçaya çok yakınsa (T birleşim / üst üste)
      ucYakin(s.a, t, j, Lt); ucYakin(s.b, t, j, Lt); ucYakin(t.a, s, i, Ls); ucYakin(t.b, s, i, Ls);
    }
    function ucYakin(P, seg, k, L) {
      const dx = seg.b.x - seg.a.x, dy = seg.b.y - seg.a.y;
      const w = ((P.x - seg.a.x) * dx + (P.y - seg.a.y) * dy) / (L * L);
      if (w <= 0 || w >= 1) return;
      const px = seg.a.x + w * dx - P.x, py = seg.a.y + w * dy - P.y;
      if (px * px + py * py <= tol * tol) bol(k, w);
    }
    if (spT) for (let q = 0; q < nT; q++) if (spT[q]) splits[q] = splits[q] ? splits[q].concat(spT[q]) : spT[q].slice();
    // 2) köşe birleştirme: gözün anahtarı → o gözdeki köşeler (geliş sırasıyla), açık adresli tablo
    const verts = [], VX = Math.floor(mx / tol) - 128, VY = Math.floor(my / tol) - 128, KV = 67108864;
    let TB = 1024; while (TB < nS * 5) TB *= 2; let tk = havF('tk' + TB, TB).fill(-1), ti = havI('ti' + TB, TB), dolu = 0; const son = [], ard = [];
    const yeri = k => { let h = (Math.imul(k % 4294967296 | 0, 0x9E3779B1) ^ Math.imul((k / 67108864) | 0, 0x85EBCA6B)); h = (h ^ h >>> 15) & (TB - 1); while (tk[h] !== -1 && tk[h] !== k) h = (h + 1) & (TB - 1); return h; };
    const tol2 = tol * tol;
    function vid(x, y) {
      const gx = Math.floor(x / tol) - VX, gy = Math.floor(y / tol) - VY;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const h = yeri((gx + a) * KV + gy + b); if (tk[h] === -1) continue;
        for (let id = ti[h]; id !== -1; id = ard[id]) { const q = verts[id], ex = q.x - x, ey = q.y - y; if (ex * ex + ey * ey <= tol2) return id; }
      }
      const id = verts.length; verts.push({ x, y }); ard.push(-1); son.push(id);
      const k = gx * KV + gy; let h = yeri(k);
      if (tk[h] === -1) { tk[h] = k; ti[h] = id; if (++dolu * 2 > TB) { const ek = tk, ei = ti, eB = TB; TB *= 2; tk = havF('tk' + TB, TB).fill(-1); ti = havI('ti' + TB, TB); for (let q = 0; q < eB; q++) if (ek[q] !== -1) { const w = yeri(ek[q]); tk[w] = ek[q]; ti[w] = ei[q]; } } }
      else { const ilk = ti[h]; ard[son[ilk]] = id; son[ilk] = id; }
      return id;
    }
    const adj = []; let nE = 0;
    function addEdge(a, b) {
      if (a === b) return; const A = adj[a] || (adj[a] = []); if (A.includes(b)) return;
      A.push(b); (adj[b] || (adj[b] = [])).push(a); nE++;
    }
    for (let i = 0; i < nS; i++) { const s = segs[i], dx = s.b.x - s.a.x, dy = s.b.y - s.a.y;
      if (!splits[i]) { const p = vid(s.a.x, s.a.y), q = vid(s.a.x + dx, s.a.y + dy); addEdge(p, q); continue; }
      const ts = splits[i]; for (let q = 0; q < ts.length; q++) ts[q] = Math.round(ts[q] * 1e9) / 1e9; ts.sort((a, b) => a - b);
      let prev = -1, onc = -1;
      for (const t of ts) {
        if (t === onc) continue; onc = t;
        const id = vid(s.a.x + t * dx, s.a.y + t * dy);
        if (prev !== -1) addEdge(prev, id);
        prev = id;
      }
    }
    // 3) küçük boşlukları kapat: tek bağlı uçları yakın köşeye / çizgiye bağla
    if (gap > 0 && Math.ceil(gap / tol) <= 40) {
      const deg1 = [], nV = verts.length; for (let i = 0; i < nV; i++) if (adj[i] && adj[i].length === 1) deg1.push(i);
      if (deg1.length) {
        // köşeler boşluk genişliğindeki gözlere dizilir; eşit uzaklıkta küçük göz, sonra küçük numara seçilir
        const G = gap, GX = Math.floor(mx / G) - 2, GY = Math.floor(my / G) - 2, B = 1 << Math.max(8, Math.ceil(Math.log2(nV * 2 + 1))), ilk = havI('ilk', B).fill(-1, 0, B), sonra = havI('sonra', nV), goz = (x, y) => (Math.imul(x, 0x9E3779B1) ^ Math.imul(y, 0x85EBCA6B)) >>> 7 & (B - 1);
        for (let i = 0; i < nV; i++) { const h = goz(Math.floor(verts[i].x / G) - GX, Math.floor(verts[i].y / G) - GY); sonra[i] = ilk[h]; ilk[h] = i; }
        for (const i of deg1) {
          if (!adj[i] || adj[i].length !== 1) continue;
          const p = verts[i], gx = Math.floor(p.x / G) - GX, gy = Math.floor(p.y / G) - GY; let best = -1, bd = gap, bx = 0, by = 0;
          for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let id = ilk[goz(gx + a, gy + b)]; id !== -1; id = sonra[id]) {
            if (id === i) continue; const q = verts[id], d = Math.hypot(q.x - p.x, q.y - p.y); if (d > bd || (d === bd && best === -1) || adj[i].includes(id)) continue;
            const cx = Math.floor(q.x / tol), cy = Math.floor(q.y / tol); if (d === bd && !(cx < bx || (cx === bx && (cy < by || (cy === by && id < best))))) continue; bd = d; best = id; bx = cx; by = cy; }
          if (best >= 0) addEdge(i, best);
        }
      }
    }
    if (opts.grafik) return { verts, adj };
    // 4) sarkan kenarları buda
    const nV = verts.length, alive = new Array(nV), yig = []; for (let i = 0; i < nV; i++) { alive[i] = adj[i] ? adj[i].slice() : []; if (alive[i].length === 1) yig.push(i); }
    while (yig.length) { const i = yig.pop(); if (alive[i].length !== 1) continue; const j = alive[i][0]; alive[i] = []; alive[j] = alive[j].filter(x => x !== i); if (alive[j].length === 1) yig.push(j); }
    // 5) yüzleri dolaş
    const ang = (a, b) => Math.atan2(verts[b].y - verts[a].y, verts[b].x - verts[a].x);
    const bas = new Int32Array(nV + 1), sorted = alive.map((nb, i) => { bas[i + 1] = nb.length; if (nb.length < 2) return nb; if (nb.length === 2) return ang(i, nb[0]) <= ang(i, nb[1]) ? nb : [nb[1], nb[0]]; return nb.map(q => [ang(i, q), q]).sort((p, q) => p[0] - q[0]).map(q => q[1]); });
    for (let i = 0; i < nV; i++) bas[i + 1] += bas[i]; const used = new Uint8Array(bas[nV] + 1);
    const faces = [], disler = [];
    for (let u = 0; u < nV; u++) {
      for (let s0 = 0; s0 < sorted[u].length; s0++) {
        if (used[bas[u] + s0]) continue;
        const cyc = [];
        let a = u, k = s0, guard = 0;
        while (guard++ < 200000) {
          if (used[bas[a] + k]) break;
          used[bas[a] + k] = 1;
          cyc.push(a);
          const b = sorted[a][k], nb = sorted[b], idx = nb.indexOf(a);
          k = (idx - 1 + nb.length) % nb.length; a = b;
        }
        if (cyc.length >= 3) {
          const pts = cyc.map(i => verts[i]);
          const A = polyArea(pts);
          if (A > 1e-6) faces.push({ pts, area: A }); else if (opts.dis && A < -1e-6) disler.push({ pts: pts.reverse(), area: -A });
        }
      }
    }
    return { faces, disler, vertexCount: verts.length, edgeCount: nE };
  }


  /** Dışa doğru ince çıkıntıyı (≤ maxW genişlikte, iki yanı ters yönlü paralel kenar) tabanından keser.
   *  Böyle bir çıkıntı oda değildir: komşu odanın ya da kapı eşiğinin altına sızmış çizgi artığıdır. */
  /** Dik kenarlı şeklin w'den dar kollarını atar, kalan en büyük (ya da q noktasını içeren) parçayı verir. Şaft yazısının bulunduğu
   *  boşluk çift duvarın arasına sızdığında yalnız gerçek şaft kalsın diye. */
  function kalinKisim(pts, w, q) {
    const P = cleanPoly(pts), n = P.length; if (n < 6 || n > 90) return null;
    for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; if (Math.min(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) > 0.004) return null; }
    const tek = v => { v.sort((a, b) => a - b); const o = []; for (const e of v) if (!o.length || e - o[o.length - 1] > 0.006) o.push(e); return o; }; const X = tek(P.map(p => p.x)), Y = tek(P.map(p => p.y)), nx = X.length - 1, ny = Y.length - 1; if (nx < 1 || ny < 1) return null;
    const ic = [], k = (i, j) => i * ny + j; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) ic.push(inPoly({ x: (X[i] + X[i + 1]) / 2, y: (Y[j] + Y[j + 1]) / 2 }, P) ? 1 : 0); const kal = new Uint8Array(ic.length);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { if (!ic[k(i, j)]) continue; let sonJ = ny; for (let i2 = i; i2 < nx; i2++) { let e = j; while (e < sonJ && ic[k(i2, e)]) e++; sonJ = e; if (sonJ <= j) break; if (X[i2 + 1] - X[i] >= w && Y[sonJ] - Y[j] >= w) for (let a = i; a <= i2; a++) for (let b = j; b < sonJ; b++) kal[k(a, b)] = 1; } }
    const isr = new Int16Array(kal.length); let par = []; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { if (!kal[k(i, j)] || isr[k(i, j)]) continue; const id = par.length + 1, y = [[i, j]]; isr[k(i, j)] = id; let A = 0, has = false; const h = []; while (y.length) { const [a, b] = y.pop(); h.push([a, b]); A += (X[a + 1] - X[a]) * (Y[b + 1] - Y[b]); if (q && q.x >= X[a] - 0.05 && q.x <= X[a + 1] + 0.05 && q.y >= Y[b] - 0.05 && q.y <= Y[b + 1] + 0.05) has = true; for (const [c, d] of [[a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]]) if (c >= 0 && d >= 0 && c < nx && d < ny && kal[k(c, d)] && !isr[k(c, d)]) { isr[k(c, d)] = id; y.push([c, d]); } } par.push({ id, A, has, h }); }
    if (!par.length) return null; par.sort((a, b) => (b.has - a.has) || b.A - a.A); const s = new Set(par[0].h.map(([a, b]) => a + ',' + b)), ken = new Map(); const ek = (a, b) => { const z = a.join(); if (!ken.has(z)) ken.set(z, []); ken.get(z).push(b); };
    for (const [a, b] of par[0].h) { if (!s.has(a + ',' + (b - 1))) ek([a, b], [a + 1, b]); if (!s.has((a + 1) + ',' + b)) ek([a + 1, b], [a + 1, b + 1]); if (!s.has(a + ',' + (b + 1))) ek([a + 1, b + 1], [a, b + 1]); if (!s.has((a - 1) + ',' + b)) ek([a, b + 1], [a, b]); }
    let en = null; while (ken.size) { const bas = ken.keys().next().value; let c = bas.split(',').map(Number); const yol = []; for (let g = 0; g < 2000; g++) { const z = c.join(), l = ken.get(z); if (!l) break; yol.push({ x: X[c[0]], y: Y[c[1]] }); c = l.pop(); if (!l.length) ken.delete(z); if (c.join() === bas) break; } const t = cleanPoly(yol); if (t.length >= 4 && (!en || Math.abs(polyArea(t)) > Math.abs(polyArea(en)))) en = t; }
    return en ? { pts: en, area: Math.abs(polyArea(en)) } : null;
  }
  /** Odadan dar bir ağızla (≤ gen) ayrılan ince uzun kuyruğu keser: balkonun korkuluğu ile cephe arasında kalan 10 cm'lik şerit gibi.
   *  Alanı küçüktür ama çevreyi iki katına çıkarır; duvar, sıva ve süpürgelik boyuna girer. Dönen: { pts, kesilen alan } ya da null. */
  function kuyrukKes(pts, gen) {
    let P = cleanPoly(pts), kes = 0; if (P.length < 6 || P.length > 400) return null; if (polyArea(P) < 0) P = P.slice().reverse();
    for (let tur = 0; tur < 12; tur++) { const n = P.length, A = polyArea(P); let en = null;
      for (let i = 0; i < n; i++) { const a = P[(i - 1 + n) % n], v = P[i], b = P[(i + 1) % n]; if ((v.x - a.x) * (b.y - v.y) - (v.y - a.y) * (b.x - v.x) >= 0) continue; // yalnız içe dönen köşe
        for (const u of [a, b]) { const L = Math.hypot(v.x - u.x, v.y - u.y); if (L < 0.05) continue; const dx = (v.x - u.x) / L, dy = (v.y - u.y) / L; let k = -1, t = gen; for (let j = 0; j < n; j++) { if (j === i || j === (i - 1 + n) % n) continue; const c = P[j], d = P[(j + 1) % n], ex = d.x - c.x, ey = d.y - c.y, D = dx * ey - dy * ex; if (Math.abs(D) < 1e-9) continue; const q = ((c.x - v.x) * ey - (c.y - v.y) * ex) / D, w = ((c.x - v.x) * dy - (c.y - v.y) * dx) / D; if (q > 0.002 && q <= t && w >= -1e-6 && w <= 1 + 1e-6) { t = q; k = j; } }
          if (k < 0) continue; const h = { x: v.x + dx * t, y: v.y + dy * t }, X = [v], Y = [h]; for (let j = (i + 1) % n; ; j = (j + 1) % n) { X.push(P[j]); if (j === k) break; } X.push(h); for (let j = (k + 1) % n; ; j = (j + 1) % n) { Y.push(P[j]); if (j === i) break; }
          const ax = Math.abs(polyArea(X)), ay = Math.abs(polyArea(Y)), [kes1, kal, ak] = ax < ay ? [X, Y, ax] : [Y, X, ay], cv = polyLen(kes1, true); if (cv < 2 || ak > 0.12 * A || ak / (cv / 2) > 0.11) continue; if (!en || cv > en.cv) en = { kal, ak, cv }; } }
      if (!en) break; const Q = cleanPoly(en.kal); if (Q.length < 3) break; kes += en.ak; P = polyArea(Q) < 0 ? Q.slice().reverse() : Q; }
    return kes ? { pts: P, kes } : null; }
  /** a-b kenarının n yönünde d0…d1 uzaklığında ona paralel duvar çizgilerinin örttüğü oran ve parçalar. */
  function yanDuvar(wq,a,b,nx,ny,d0,d1){const L=Math.hypot(b.x-a.x,b.y-a.y),ux=(b.x-a.x)/L,uy=(b.y-a.y)/L,e=d1+.02,K=[];for(const w of wq(Math.min(a.x,b.x)-e,Math.min(a.y,b.y)-e,Math.max(a.x,b.x)+e,Math.max(a.y,b.y)+e)){const wx=w.b.x-w.a.x,wy=w.b.y-w.a.y,l=Math.hypot(wx,wy);if(l<.04||Math.abs(wx*uy-wy*ux)/l>.02)continue;const d=((w.a.x+w.b.x)/2-a.x)*nx+((w.a.y+w.b.y)/2-a.y)*ny;if(d<d0||d>d1)continue;const s=(w.a.x-a.x)*ux+(w.a.y-a.y)*uy,t=(w.b.x-a.x)*ux+(w.b.y-a.y)*uy,p=Math.max(0,Math.min(s,t)),q=Math.min(L,Math.max(s,t));if(q-p>.02)K.push([p,q,d])}
    K.sort((p,q)=>p[0]-q[0]);let top=0,son=0;for(const[p,q]of K){if(q>son){top+=q-Math.max(p,son);son=q}}return{oran:L?top/L:0,K}}
  /** Duvarın iki yüzü arası odanın kolu sanılmışsa (kapı kasasının yanında açık kalan duvar ucundan sızma) kesilir. Duvar kalınlığı kadar dar, uzun kol oda olamaz.
   *  Kolun iki uzun yanı duvar çizgisidir ve hemen dışında ikinci bir duvar yüzü yoktur: kolun kendisi duvardır. Dönen: { pts, kesilen alan } ya da null. */
  function duvarKolu(pts,gen,wq){let P=cleanPoly(pts),kes=0;if(P.length<6||P.length>400)return null;if(polyArea(P)<0)P=P.slice().reverse();
    for(let tur=0;tur<14;tur++){const n=P.length,A=polyArea(P);let en=null;
      for(let i=0;i<n;i++){const a=P[(i-1+n)%n],v=P[i],b=P[(i+1)%n];if((v.x-a.x)*(b.y-v.y)-(v.y-a.y)*(b.x-v.x)>=0)continue;
        for(const u of[a,b]){const L=Math.hypot(v.x-u.x,v.y-u.y);if(L<.05)continue;const dx=(v.x-u.x)/L,dy=(v.y-u.y)/L;let k=-1,t=gen;for(let j=0;j<n;j++){if(j===i||j===(i-1+n)%n)continue;const c=P[j],d=P[(j+1)%n],ex=d.x-c.x,ey=d.y-c.y,D=dx*ey-dy*ex;if(Math.abs(D)<1e-9)continue;const q=((c.x-v.x)*ey-(c.y-v.y)*ex)/D,w=((c.x-v.x)*dy-(c.y-v.y)*dx)/D;if(q>.002&&q<=t&&w>=-1e-6&&w<=1+1e-6){t=q;k=j}}
          if(k<0)continue;const h={x:v.x+dx*t,y:v.y+dy*t},X=[v],Y=[h];for(let j=(i+1)%n;;j=(j+1)%n){X.push(P[j]);if(j===k)break}X.push(h);for(let j=(k+1)%n;;j=(j+1)%n){Y.push(P[j]);if(j===i)break}
          const ax=Math.abs(polyArea(X)),ay=Math.abs(polyArea(Y)),[k1,kal,ak]=ax<ay?[X,Y,ax]:[Y,X,ay],cv=polyLen(k1,true);if(cv<2.2||ak>.45*A||ak/(cv/2)>gen*.95)continue;
          // kolun uzun yanları: kendi kenarları, dışa normal
          let T=0,D=0,I=0;const Q=cleanPoly(k1),s=polyArea(Q)<0?-1:1;for(let j=0;j<Q.length;j++){const p=Q[j],q=Q[(j+1)%Q.length],l=Math.hypot(q.x-p.x,q.y-p.y);if(l<.35)continue;if(Math.abs((v.x-p.x)*(q.y-p.y)-(v.y-p.y)*(q.x-p.x))/l<.003&&Math.abs((h.x-p.x)*(q.y-p.y)-(h.y-p.y)*(q.x-p.x))/l<.003)continue;const nx=(q.y-p.y)/l*s,ny=-(q.x-p.x)/l*s;T+=l;D+=l*yanDuvar(wq,p,q,nx,ny,-.02,.02).oran;I+=l*yanDuvar(wq,p,q,nx,ny,.045,.32).oran}
          if(T<1.2||D<.75*T||I>.4*T)continue;if(!en||cv>en.cv)en={kal,ak,cv,Q,D:D/T,I:I/T}}}
      if(!en)break;const Q=cleanPoly(en.kal);if(Q.length<3)break;kes+=en.ak;P=polyArea(Q)<0?Q.slice().reverse():Q}
    return kes?{pts:P,kes}:null}
  /** Oda kenarı duvarın dış yüzüne (ya da kapı boşluğunun dış ağzına) oturmuş, duvarın iç yüzü odanın içinde kalmışsa kenar iç yüze çekilir.
   *  Yakınında ikinci bir duvar yüzü dışarıda olan kenar zaten iç yüzdedir, ona dokunulmaz. */
  function duvarSeridi(pts, gen, wq) {
    let P = cleanPoly(pts), kes = 0; if (P.length > 400) return null; if (polyArea(P) < 0) P = P.slice().reverse(); const olmadi = new Set();
    for (let tur = 0; tur < 8; tur++) {
      const n = P.length, A0 = polyArea(P); let yeni = null;
      for (let i = 0; i < n && !yeni; i++) {
        const p = P[i], q = P[(i + 1) % n], l = Math.hypot(q.x - p.x, q.y - p.y); if (l < 1.2) continue;
        const ad = [p.x, p.y, q.x, q.y].map(v => v.toFixed(3)).join(); if (olmadi.has(ad)) continue; olmadi.add(ad);
        const nx = -(q.y - p.y) / l, ny = (q.x - p.x) / l, o = yanDuvar(wq, p, q, nx, ny, 0.045, gen); if (!o.K.length) continue;
        const ken = yanDuvar(wq, p, q, nx, ny, -0.02, 0.02).oran; if (yanDuvar(wq, p, q, -nx, -ny, 0.045, gen).oran > 0.4) continue;
        const g = new Map(); for (const [s, t, d] of o.K) { const k = Math.round(d * 100), e = g.get(k) || { d, b: 0, L: [] }; e.b += t - s; e.L.push([s, t]); g.set(k, e); }
        let d = 0; for (const e of [...g.values()].sort((x, y) => y.b - x.b)) {
          if (o.oran >= 0.8 && ken >= 0.5 && e.b >= 0.75 * l) { d = e.d; break; }
          // iki uçta aynı hizada duvar ucu, arası kapı: boşluk iç yüzden kapanır
          e.L.sort((a, b) => a[0] - b[0]); let son = e.L[0][1], bos = 0; for (const [s, t] of e.L) { bos = Math.max(bos, s - son); son = Math.max(son, t); }
          if (e.L[0][0] < 0.06 && son > l - 0.06 && bos >= 0.6 && bos <= 2.6 && l - e.b - bos < 0.1 && (ken >= 0.5 || ken <= 0.1)) { d = e.d; break; } }
        if (!d) continue;
        const K = cleanPoly(clipHalf(P, { x: p.x + nx * d, y: p.y + ny * d }, nx, ny)), a = K.length > 2 ? polyArea(K) : 0;
        if (a > 0 && A0 - a <= 1.3 * l * d + 0.05) { yeni = K; continue; }
        const z = P[(i - 1 + n) % n], w = P[(i + 2) % n], kay = (c, h) => { const ex = h.x - c.x, ey = h.y - c.y, L = Math.hypot(ex, ey), k = (ex * nx + ey * ny) / L; return k < 0.9 || L < d / k + 0.02 ? null : { x: c.x + ex / L * d / k, y: c.y + ey / L * d / k }; }, u = kay(p, z), v = kay(q, w);
        if (u && v) { const Q = P.slice(); Q[i] = u; Q[(i + 1) % n] = v; yeni = cleanPoly(Q); } }
      if (!yeni) break; kes += A0 - polyArea(yeni); P = yeni; }
    return kes > 0.01 ? { pts: P, kes } : null; }
  /** Kolondan kolona çekilmiş, hiçbir duvar çizgisine oturmayan oda kenarı: hemen dışında duvar yüzü varsa kenar o yüze açılır (kolonlar odanın içinde köşe olarak kalır).
   *  Dönen: { pts, ek, serit: açılan şeritlerin orta noktaları } ya da null. */
  function duvaraAc(pts, gen, wq, oran) {
    let P = cleanPoly(pts); if (P.length > 200) return null; if (polyArea(P) < 0) P = P.slice().reverse(); const n = P.length, N = [], serit = []; let ek = 0;
    for (let i = 0; i < n; i++) { const p = P[i], q = P[(i + 1) % n], l = Math.hypot(q.x - p.x, q.y - p.y); N.push(p); if (l < 1) continue;
      const nx = (q.y - p.y) / l, ny = -(q.x - p.x) / l; if (yanDuvar(wq, p, q, nx, ny, -0.02, 0.02).oran > 0.15) continue;
      const o = yanDuvar(wq, p, q, nx, ny, 0.045, gen); if (o.oran < oran) continue; const g = new Map(); for (const [s, t, d] of o.K) { const k = Math.round(d * 50), e = g.get(k) || { d, b: 0 }; e.b += t - s; g.set(k, e); }
      const e = [...g.values()].filter(e => e.b >= oran * l).sort((x, y) => x.d - y.d)[0]; if (!e || [...g.values()].some(h => h.d < e.d - 0.02 && h.b > 0.2 * l)) continue;
      N.push({ x: p.x + nx * e.d, y: p.y + ny * e.d }, { x: q.x + nx * e.d, y: q.y + ny * e.d }); ek += l * e.d; serit.push({ x: (p.x + q.x) / 2 + nx * e.d / 2, y: (p.y + q.y) / 2 + ny * e.d / 2 }); }
    return ek > 0.01 ? { pts: cleanPoly(N), ek, serit } : null; }
  /** Çokgeni iki iç köşesi arasındaki dar ağızdan (en az w0, en çok w1) böler: ağzın iki yanı kısa duvar ucudur. { ic: q noktasını taşıyan parça, dis: öbür parça } ya da null. */
  function boyundanBol(pts, q, w0, w1) {
    let P = cleanPoly(pts); if (polyArea(P) < 0) P = P.slice().reverse(); const n = P.length, R = []; let en = null;
    for (let i = 0; i < n; i++) { const a = P[(i - 1 + n) % n], b = P[i], c = P[(i + 1) % n]; if ((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) < -1e-4) R.push(i); }
    for (const i of R) for (const j of R) { if (j <= i + 1) continue; const u = P[i], v = P[j], w = Math.hypot(u.x - v.x, u.y - v.y); if (w < w0 || w > w1 || !inPoly({ x: (u.x + v.x) / 2, y: (u.y + v.y) / 2 }, P)) continue;
      const A = P.slice(i, j + 1), B = P.slice(j).concat(P.slice(0, i + 1)), a = Math.abs(polyArea(A)), b = Math.abs(polyArea(B)); if (Math.min(a, b) < 1.5 || inPoly(q, A) === inPoly(q, B)) continue; const ic = inPoly(q, A) ? A : B; if (!en || w < en.w - 0.005 || (w < en.w + 0.005 && Math.abs(polyArea(ic)) < Math.abs(polyArea(en.ic)))) en = { w, ic: cleanPoly(ic), dis: cleanPoly(ic === A ? B : A) }; }
    return en; }
  function trimFingers(pts, maxW, maxA) {
    let a = cleanPoly(pts), cut = 0, guard = 0, ch = true;
    while (ch && a.length > 4 && guard++ < 20) {
      ch = false;
      const sg = polyArea(a) >= 0 ? 1 : -1, n = a.length;
      for (let i = 0; i < n; i++) {
        const P0 = a[i], P1 = a[(i + 1) % n], P2 = a[(i + 2) % n], P3 = a[(i + 3) % n];
        const e1x = P1.x - P0.x, e1y = P1.y - P0.y, e2x = P2.x - P1.x, e2y = P2.y - P1.y, e3x = P3.x - P2.x, e3y = P3.y - P2.y;
        const L1 = Math.hypot(e1x, e1y), w = Math.hypot(e2x, e2y), L3 = Math.hypot(e3x, e3y);
        if (!(w > 1e-6 && w <= maxW && L1 > 2 * w && L3 > 2 * w)) continue;
        if ((e1x * e3x + e1y * e3y) / (L1 * L3) > -0.999) continue;          // ters yönlü paralel değil
        if (Math.abs(e1x * e2x + e1y * e2y) / (L1 * w) > 0.05) continue;     // uç kenar dik değil
        const t1 = sg * (e1x * e2y - e1y * e2x), t2 = sg * (e2x * e3y - e2y * e3x);
        if (!(t1 > 0 && t2 > 0)) continue;                                   // dışa çıkıntı değil (içe yarık)
        const L = Math.min(L1, L3);
        if (w * L > maxA) continue;
        // L1 >= L3: P0 → (P1 − u·L3) → P3 ;  L1 < L3: P0 → (P0 + e2) → P3
        const base = L1 >= L3 ? { x: P1.x - e1x / L1 * L, y: P1.y - e1y / L1 * L } : { x: P0.x + e2x, y: P0.y + e2y };
        const o2 = [];
        for (let k = 0; k < n; k++) { if (k === (i + 1) % n) o2.push(base); else if (k !== (i + 2) % n) o2.push(a[k]); }
        a = cleanPoly(o2);
        cut += w * L; ch = true; break;
      }
    }
    return { pts: a, cut };
  }
  /** Çokgen temizliği: çakışan köşeler, doğrusal ara köşeler ve geri dönen sivri uçlar (sıfır genişlikli çıkıntı) atılır. */
  function cleanPoly(pts) {
    let a = pts.slice(), ch = true, guard = 0;
    while (ch && a.length > 3 && guard++ < 50) {
      ch = false;
      const out = [];
      for (let i = 0; i < a.length; i++) {
        const p = out.length ? out[out.length - 1] : a[(i - 1 + a.length) % a.length], q = a[i], r = a[(i + 1) % a.length];
        if (Math.hypot(q.x - p.x, q.y - p.y) < 1e-4) { ch = true; continue; }
        const ax = q.x - p.x, ay = q.y - p.y, bx = r.x - q.x, by = r.y - q.y, la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
        if (la > 1e-9 && lb > 1e-9 && Math.abs(ax * by - ay * bx) / Math.max(la, lb) < 1e-4) { ch = true; continue; }
        out.push(q);
      }
      a = out;
    }
    return a.length >= 3 ? a : pts;
  }
  /** A çokgeninden B'yi çıkar (iki çokgenin kenarlarından düzlemsel yüzeyler; A içinde B dışında kalanların birleşimi). En büyük parça döner. */
  function polyDiff(A, B) {
    const segs = [];
    for (const P of [A, B]) for (let i = 0; i < P.length; i++) segs.push({ a: P[i], b: P[(i + 1) % P.length] });
    const res = facesFromSegments(segs, { tol: 0.002, gap: 0.001, cell: 1 });
    const keep = res.faces.filter(f => { const ip = interiorPoint(f.pts); return inPoly(ip, A) && !inPoly(ip, B); });
    if (!keep.length) return null;
    // ortak kenarlar birbirini götürür; kalan yönlü kenarlar dış sınırı verir
    const key = (u, v) => u.x.toFixed(4) + ',' + u.y.toFixed(4) + '>' + v.x.toFixed(4) + ',' + v.y.toFixed(4);
    const E = new Map();
    for (const f of keep) { const P = f.pts; for (let i = 0; i < P.length; i++) { const u = P[i], v = P[(i + 1) % P.length], k = key(u, v), rk = key(v, u); if (E.has(rk)) E.delete(rk); else E.set(k, [u, v]); } }
    const nxt = new Map(); for (const [, [u, v]] of E) { const k = u.x.toFixed(4) + ',' + u.y.toFixed(4); (nxt.get(k) || nxt.set(k, []).get(k)).push(v); }
    const loops = [];
    for (const [, [u0, v0]] of E) {
      const k0 = u0.x.toFixed(4) + ',' + u0.y.toFixed(4);
      const lst = nxt.get(k0); const ix = lst ? lst.indexOf(v0) : -1; if (ix < 0) continue; lst.splice(ix, 1);
      const loop = [u0]; let v = v0, g = 0;
      while (g++ < 10000) { const k = v.x.toFixed(4) + ',' + v.y.toFixed(4); if (k === k0) break; loop.push(v); const l = nxt.get(k); if (!l || !l.length) break; v = l.pop(); }
      if (loop.length >= 3) loops.push(loop);
    }
    const best = loops.map(l => ({ l, a: polyArea(l) })).filter(o => o.a > 0.01).sort((x, y) => y.a - x.a)[0];
    return best ? cleanPoly(best.l) : null;
  }
  // Oda kenarlarını kaba duvar çizgisine oturt: sıva çizgisinden bulunan kenar, dışında maxD içinde paralel bir duvar çizgisi
  // varsa ona taşınır (mimari projedeki net alanlar ve ölçüler kaba duvardan verilir). Köşeler komşu kenar doğrularının kesişimi.
  function snapPolygonToWalls(pts, query, maxD) {
    const n = pts.length; if (n < 3) return null;
    const A0 = polyArea(pts), sg = Math.sign(A0) || 1;
    const lines = [];
    let moved = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n], dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy);
      if (L < 1e-6) { lines.push(null); continue; }
      const ux = dx / L, uy = dy / L, ox = sg > 0 ? uy : -uy, oy = sg > 0 ? -ux : ux;
      let best = 0;
      if (L >= 0.15) {
        for (const s of query(Math.min(a.x, b.x) - maxD, Math.min(a.y, b.y) - maxD, Math.max(a.x, b.x) + maxD, Math.max(a.y, b.y) + maxD)) {
          const sx = s.b.x - s.a.x, sy = s.b.y - s.a.y, sl = Math.hypot(sx, sy); if (sl < 0.05) continue;
          if (Math.abs(sx * uy - sy * ux) / sl > 0.02) continue;
          const oa = (s.a.x - a.x) * ox + (s.a.y - a.y) * oy, ob = (s.b.x - a.x) * ox + (s.b.y - a.y) * oy;
          if (Math.abs(oa - ob) > 0.006) continue;
          const o = (oa + ob) / 2; if (o < 0.004 || o > maxD) continue;
          const ta = (s.a.x - a.x) * ux + (s.a.y - a.y) * uy, tb = (s.b.x - a.x) * ux + (s.b.y - a.y) * uy;
          const ov = Math.min(L, Math.max(ta, tb)) - Math.max(0, Math.min(ta, tb));
          if (ov < Math.min(0.5 * L, 0.5)) continue;
          if (!best || o < best) best = o;
        }
      }
      if (best) moved++;
      lines.push({ px: a.x + ox * best, py: a.y + oy * best, ux, uy, o: best, ox, oy });
    }
    // duvarın düz yüzünde, yanındaki parça yerinde duran kısa parça duvarın içine itilmez: o hizadaki çizgi komşu odanın kolon kenarıdır
    if (moved) { const O = lines.map(l => l && l.o), bo = k => Math.hypot(pts[(k + 1) % n].x - pts[k].x, pts[(k + 1) % n].y - pts[k].y), ayni = (k, i) => { const p = lines[k], l = lines[i]; return !!p && !O[k] && p.ux * l.ux + p.uy * l.uy > 0.9998 && Math.abs((p.px - pts[i].x) * l.ox + (p.py - pts[i].y) * l.oy) < 0.004; }, dik = (k, i) => !!lines[k] && Math.abs(lines[k].ux * lines[i].ux + lines[k].uy * lines[i].uy) < 0.1;
      for (let i = 0; i < n; i++) { if (!lines[i] || !O[i] || bo(i) > 1.2) continue; const a = (i + n - 1) % n, b = (i + 1) % n, A = ayni(a, i), B = ayni(b, i); if (A && B || A && dik(b, i) && bo(a) > bo(i) || B && dik(a, i) && bo(b) > bo(i)) { lines[i].px = pts[i].x; lines[i].py = pts[i].y; lines[i].o = 0; moved--; } } }
    if (!moved) return null;
    const out = [];
    for (let i = 0; i < n; i++) {
      let pi = i - 1; while (pi >= -n && !lines[(pi + n) % n]) pi--;
      const l0 = lines[(pi + n) % n], l1 = lines[i], v = pts[i];
      if (!l1) continue;
      if (!l0) { out.push({ x: v.x + l1.ox * l1.o, y: v.y + l1.oy * l1.o }); continue; }
      const den = l0.ux * l1.uy - l0.uy * l1.ux;
      if (Math.abs(den) < 1e-4) {
        const p0 = { x: v.x + l0.ox * l0.o, y: v.y + l0.oy * l0.o }, p1 = { x: v.x + l1.ox * l1.o, y: v.y + l1.oy * l1.o };
        out.push(p0); if (Math.hypot(p1.x - p0.x, p1.y - p0.y) > 0.002) out.push(p1);
        continue;
      }
      const t = ((l1.px - l0.px) * l1.uy - (l1.py - l0.py) * l1.ux) / den;
      const q = { x: l0.px + l0.ux * t, y: l0.py + l0.uy * t };
      if (Math.hypot(q.x - v.x, q.y - v.y) > 0.12) return null;
      out.push(q);
    }
    const A1 = polyArea(out);
    if (Math.sign(A1) !== sg || Math.abs(A1) < Math.abs(A0) || Math.abs(A1) > Math.abs(A0) * 1.12) return null;
    return cleanPoly(out);
  }

  // ---------------- model kurma ----------------
  function isDoorArc(p) {
    if (p.t !== 'arc') return false;
    const deg = p.sweep * 180 / Math.PI;
    if (!(p.r >= 0.45 && p.r <= 1.5 && deg >= 55 && deg <= 135)) return false;
    return (deg >= 70 && deg <= 110) || /KAPI|DOOR/.test(norm(p.layer)); // kapı katmanında 114° açık çizilmiş kanat da, 68°'lik basık yay da kapıdır
  }
  /** Basık çizilmiş kapı yayında (80°'den az) yayın merkezi menteşe değildir: menteşe, yayın iki ucunu dik açıyla gören köşedir. */
  function kapiMentese(p) {
    if (p.sweep * 180 / Math.PI >= 80 || !/KAPI|DOOR/.test(norm(p.layer))) return { c: p.c, r: p.r };
    const s = p.pts[0], e = p.pts[p.pts.length - 1], m = { x: (s.x + e.x) / 2, y: (s.y + e.y) / 2 }, dx = p.c.x - m.x, dy = p.c.y - m.y, d = Math.hypot(dx, dy), h = Math.hypot(e.x - s.x, e.y - s.y) / 2;
    if (d < 1e-6 || h < 0.2) return { c: p.c, r: p.r };
    const o = { x: m.x + dx / d * h, y: m.y + dy / d * h }; let c = o, en = 0.09;
    for (const q of [{ x: s.x, y: e.y }, { x: e.x, y: s.y }]) { const u = Math.hypot(q.x - o.x, q.y - o.y); if (u < en) { en = u; c = q; } } // eksenlere paralel kapıda köşe
    return { c, r: Math.max(Math.hypot(s.x - c.x, s.y - c.y), Math.hypot(e.x - c.x, e.y - c.y)) };
  }

  /** Açık çizilmiş pencere kanadı: kanadın yayı, açık duran kanat ve kanadın önündeki kasa taşması duvar değildir; oda sınırı bunların arkasındaki duvar yüzüdür.
   *  Yay ayrı da olabilir, kanatla tek çoklu çizgi hâlinde de. Dönüş: oda sınırına katılmayacak öğeler. */
  function pencereKanatlari(prims, roleOf) {
    const sil = new Set(), Y = [], D = (p, q) => Math.hypot(p.x - q.x, p.y - q.y), aday = prims.filter(p => p.t !== 'text' && p.t !== 'dim' && p.t !== 'hatch' && p.t !== 'circle' && roleOf(p.layer) === 'window');
    const yayMi = (P, c, R) => P.every(q => Math.abs(D(q, c) - R) < 0.012 + 0.01 * R);
    for (const p of aday) {
      if (p.t === 'arc') { const d = p.sweep * 180 / Math.PI; if (p.r >= 0.25 && p.r <= 1.3 && d >= 60 && d <= 110) Y.push({ p, c: p.c, r: p.r, s: p.pts[0], e: p.pts[p.pts.length - 1] }); continue; }
      const P = p.pts; if (!P || p.closed || P.length < 6 || P.length > 80) continue;
      for (const [Q, bas] of [[P.slice(1), P[0]], [P.slice(0, -1), P[P.length - 1]], [P, null]]) { // kanat çizgisi başta, sonda ya da yok
        const a = Q[0], b = Q[Q.length >> 1], c = Q[Q.length - 1], d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y)); if (Math.abs(d) < 1e-6) continue; const A = a.x * a.x + a.y * a.y, B = b.x * b.x + b.y * b.y, E = c.x * c.x + c.y * c.y;
        const m = { x: (A * (b.y - c.y) + B * (c.y - a.y) + E * (a.y - b.y)) / d, y: (A * (c.x - b.x) + B * (a.x - c.x) + E * (b.x - a.x)) / d }, R = D(m, a); if (!(R >= 0.25 && R <= 1.3) || !yayMi(Q, m, R) || (bas && D(bas, m) > 0.06)) continue;
        const ac = Math.abs(Math.atan2((a.x - m.x) * (c.y - m.y) - (a.y - m.y) * (c.x - m.x), (a.x - m.x) * (c.x - m.x) + (a.y - m.y) * (c.y - m.y))) * 180 / Math.PI; if (ac < 60 || ac > 110) continue; Y.push(bas ? { p, c: bas, r: (D(bas, a) + D(bas, c)) / 2, s: a, e: c } : { p, c: m, r: R, s: a, e: c }); break; } } // yay merkezi menteşeden birkaç santim kayık çizilmiş olabilir: kanat çizgisi varsa menteşe onun ucudur
    if (!Y.length) return sil; const g = new Map(), H = q => Math.floor(q.x / 2) + ',' + Math.floor(q.y / 2), uc = p => p.t === 'seg' ? [p.a, p.b] : p.pts || [];
    for (const p of aday) { const s = new Set(uc(p).map(H)); for (const k of s) { let l = g.get(k); if (!l) g.set(k, l = []); l.push(p); } }
    for (const y of Y) { const L = new Set(); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of g.get((Math.floor(y.c.x / 2) + i) + ',' + (Math.floor(y.c.y / 2) + j)) || []) if (uc(p).every(q => D(q, y.c) < 2.4 * y.r + 0.4)) L.add(p);
      const yon = q => ({ x: (q.x - y.c.x) / y.r, y: (q.y - y.c.y) / y.r }), S = yon(y.s), E = yon(y.e), say = u => { let t = 0; for (const p of L) { const P = uc(p); for (let i = 0; i + 1 < P.length; i++) { const l = D(P[i], P[i + 1]); if (l > 0.15 && Math.abs((P[i + 1].x - P[i].x) * u.y - (P[i + 1].y - P[i].y) * u.x) < 0.05 * l) t += l; } } return t; };
      const s1 = say(S), s2 = say(E); if (Math.max(s1, s2) < 1.5 * Math.min(s1, s2) || Math.max(s1, s2) < 1.5 * y.r) continue; const kapali = s1 > s2 ? S : E, acik = s1 > s2 ? E : S; // pencerenin çizgileri kapalı kanat yönünde uzar
      sil.add(y.p); for (const p of L) { if (sil.has(p)) continue; const P = uc(p); if (!P.length) continue; let en = -9, az = 9, ic = true; for (const q of P) { const u = (q.x - y.c.x) * acik.x + (q.y - y.c.y) * acik.y, v = (q.x - y.c.x) * kapali.x + (q.y - y.c.y) * kapali.y; if (u > en) en = u; if (u < az) az = u; if (v < -0.08 || v > y.r + 0.08) ic = false; } if (ic && az > -0.02 && en > 0.12 && en < y.r + 0.08) sil.add(p); } }
    return sil;
  }

  /** Çokgenin kapı kanadı yarıçapında (0,5-1,6 m) çeyrek daire çizen kenar dizileri: [{ i, n, c, R, icbukey }]. i: ilk köşe, n: köşe sayısı, c: menteşe. */
  function kapiYaylari(P) {
    const n = P.length, out = [], D = (p, q) => Math.hypot(p.x - q.x, p.y - q.y); if (n < 6 || n > 400) return out; const yon = polyArea(P) > 0 ? 1 : -1;
    const daire = (a, b, c) => { const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y)); if (Math.abs(d) < 1e-7) return null; const A = a.x * a.x + a.y * a.y, B = b.x * b.x + b.y * b.y, E = c.x * c.x + c.y * c.y, m = { x: (A * (b.y - c.y) + B * (c.y - a.y) + E * (a.y - b.y)) / d, y: (A * (c.x - b.x) + B * (a.x - c.x) + E * (b.x - a.x)) / d }; return { c: m, R: D(m, a) }; };
    for (let i = 0; i < n; i++) { const q = k => P[(i + k) % n]; let k = 3; const o = daire(q(0), q(1), q(2)); if (!o || !(o.R > 0.4 && o.R < 1.8)) continue; const u0 = D(q(0), q(1)); while (k < n && Math.abs(D(q(k), o.c) - o.R) < 0.03 * o.R + 0.004 && D(q(k - 1), q(k)) < 2.2 * u0 + 0.03) k++; if (k < 5) continue; const s = daire(q(0), q((k - 1) >> 1), q(k - 1)); if (!s || !(s.R >= 0.5 && s.R <= 1.6)) continue;
      const a = q(0), b = q(k - 1), v = Math.abs(Math.atan2((a.x - s.c.x) * (b.y - s.c.y) - (a.y - s.c.y) * (b.x - s.c.x), (a.x - s.c.x) * (b.x - s.c.x) + (a.y - s.c.y) * (b.y - s.c.y))) * 180 / Math.PI; if (v < 72 || v > 102) continue; const m = q((k - 1) >> 1), don = (q(1).x - a.x) * (m.y - q(1).y) - (q(1).y - a.y) * (m.x - q(1).x); out.push({ i, n: k, c: s.c, R: s.R, icbukey: don * yon < 0 }); i += k - 2; }
    return out;
  }
  /** Kapının süpürdüğü çeyrek daire mi: oda, şaft ya da kolon değildir. */
  function kapiSupurmesi(P) { const A = Math.abs(polyArea(P)); if (A > 2.4) return false; return kapiYaylari(P).some(y => !y.icbukey && A < 1.25 * Math.PI * y.R * y.R / 4 && A > 0.5 * Math.PI * y.R * y.R / 4); }
  /** Kapı yayının ısırdığı oda: yay, menteşe köşesiyle değiştirilir. Değişmediyse null. */
  function yayGeriAl(P) { let Q = P, n = 0; for (let t = 0; t < 6; t++) { const y = kapiYaylari(Q).find(y => y.icbukey); if (!y) break; const N = [], L = Q.length; for (let k = y.n - 1; k < L; k++) N.push(Q[(y.i + k) % L]); N.push(Q[y.i], y.c); const e = Math.abs(polyArea(N)) - Math.abs(polyArea(Q)), b = Math.PI * y.R * y.R / 4; if (!(e > 0.8 * b && e < 1.2 * b)) break; Q = N; n++; } return n ? cleanPoly(Q) : null; }

  // Oda içindeki kaplama yazıları: "Döş : Tip 1", "DUV: 2 kat ipek mat boya", "Tav : Tip 3" (mahal bilgisi)
  const FIN_RX = /^(DOSEME|DOS|ZEMIN|ZEM|DUVAR|DUV|TAVAN|TAV|SUPURGELIK|SUP)\s*[:.]\s*(.*)$/;
  const FIN_KEY = { DOSEME: 'doseme', DOS: 'doseme', ZEMIN: 'doseme', ZEM: 'doseme', DUVAR: 'duvar', DUV: 'duvar', TAVAN: 'tavan', TAV: 'tavan', SUPURGELIK: 'supurgelik', SUP: 'supurgelik' };
  // kaplama tipi olamayacak yazılar: kot (+3,00) ve doğrama ölçüsü (90x220)
  const FIN_DEGIL = /^([+±\-−]?\s*\d+[.,]\d{2}|\d{2,3} ?[xX\/×] ?\d{2,3})$/;
  function readFinish(r, texts) {
    const fin = {};
    for (const t of r.texts) {
      const lines = String(t.text || '').split('\n');
      lines.forEach((ln, li) => {
        const m = norm(ln).trim().match(FIN_RX);
        if (!m) return;
        const key = FIN_KEY[m[1]];
        if (fin[key]) return;
        let val = ln.slice(ln.search(/[:.]/) + 1).trim();
        if (!val && lines.length === 1) {
          // değer yanındaki ayrı yazıda: aynı satırda, sağda en yakın yazı
          const h = Math.max(t.h || 0.1, 0.05);
          let best = null, bd = 1e9;
          for (const u of texts) {
            if (u === t || !u.text) continue;
            const dy = Math.abs(u.p.y - t.p.y), dx = u.p.x - t.p.x;
            if (dy > h * 0.8 || dx <= 0 || dx > 4) continue;
            if (FIN_RX.test(norm(u.text).trim()) || FIN_DEGIL.test(String(u.text).split('\n')[0].trim())) continue;
            if (dx < bd) { bd = dx; best = u; }
          }
          if (best) val = String(best.text).split('\n')[0].trim();
        }
        if (val && !FIN_DEGIL.test(val)) fin[key] = val.replace(/\s+/g, ' ');
      });
    }
    return Object.keys(fin).length ? fin : null;
  }

  /**
   * Model: şekiller, odalar, açıklıklar.
   * opts: { unit, roles:{layer:role}, mode:'auto'|'poly'|'face' }
   */
  const CAM_KAT = /(^|[^A-Z])(CAM|PROFIL|DOGRAMA|SEPERATOR)([^A-Z]|$)|BOLME|PARTITION|CAMEKAN|GIYDIRME|CURTAIN|GLASS/; // cam bölme, doğrama katmanları
  const ALAN_MAX = 20000; // oda yüzeyi üst sınırı, m² (fabrika holü, depo)
  /** Mimari planın üstüne sonradan konmuş kalıp planının katmanları: yazıları kiriş, döşeme, kolon pozudur ve oda adlarının arasında durur. */
  const POZ_GUCLU = /^(K|KB|KZ|KR|P|PB|PZ|S|SB|SZ)-?\d{2,4}[A-Z]? *\(? *\d{2,3} ?[\/X] ?\d{2,3} *\)?$|^[GQ] ?= ?\d+([.,]\d+)? ?(TF|T|KN|KG)\/M/, POZ_ZAYIF = /^(K|KB|KZ|KR|D|DB|DZ|S|SB|SZ|P|PB|PZ)-?\d{2,4}[A-Z]?$|^D ?= ?\d{1,2}( ?CM)?$|^\d{2,3} ?[\/X] ?\d{2,3}$/;
  function bindirmeler(prims, roles) {
    const K = new Map(), ad = [], boy = new Map(); let top = 0; const S = new Set();
    for (const p of prims) { if (p.t !== 'text') { const r = roles[p.layer]; if ((r === 'wall' || r === 'column') && !p.ins) { const Q = p.t === 'seg' ? [p.a, p.b] : p.t === 'poly' ? p.pts : null; if (Q) { const L = polyLen(Q, !!p.closed); top += L; boy.set(p.layer, (boy.get(p.layer) || 0) + L); } } continue; }
      const t = norm(String(p.text).split('\n')[0]).trim(), g = POZ_GUCLU.test(t) && !/(^|\D)(1[6-9]\d|2\d\d)\s*\)?$/.test(t), z = !g && POZ_ZAYIF.test(t); if (nameScore(p.text) >= 4) ad.push(p.p); const k = K.get(p.layer) || { n: 0, g: 0, z: 0, y: [] }; k.n++; if (g) k.g++; if (z) k.z++; if (g || z) k.y.push(p.p); K.set(p.layer, k); }
    if (ad.length < 5) return S; const ara = y => y.filter(q => ad.some(a => Math.abs(a.x - q.x) < 4 && Math.abs(a.y - q.y) < 4)).length / y.length;
    const G = [...K].filter(([, k]) => k.g >= 5 && ara(k.y) >= 0.6); if (!G.length) return S;
    for (const [l, k] of K) { if (!(k.g >= 5 || (k.g + k.z >= 5 && k.g + k.z >= 0.6 * k.n))) continue; if (ara(k.y) < 0.6) continue; if (top && (boy.get(l) || 0) > 0.4 * top) continue; if (prims.some(p => p.t === 'text' && p.layer === l && nameScore(p.text) >= 4 && areaTextValue(p.text) !== null)) continue; S.add(l); }
    return S;
  }
  /** Süzgeçten geçmeyen çizim öğelerini çıkarır, blokların öğe aralığını yeni sıraya göre düzeltir. */
  /** Çizimden çizgi ayrılınca iç içe blokların çizgi aralıkları da kayar. Kaydırılmazsa kapı bloğu, arkasından gelen prizlerin çizgisine sahip çıkar ve prizler sayılmaz. */
  function tumKaydir(tum, ix, n) { if (!tum) return tum; const Y = new Map(); return tum.map(t => { const q = Object.assign({}, t, t.prims ? { prims: [ix[t.prims[0]], ix[Math.min(t.prims[1], n)]] } : {}); if (t.par) q.par = Y.get(t.par) || t.par; Y.set(t, q); return q; }); }
  function primSuz(fl, kal) { const P = fl.prims, ix = new Int32Array(P.length + 1), N = []; for (let i = 0; i < P.length; i++) { ix[i] = N.length; if (kal(P[i])) N.push(P[i]); } ix[P.length] = N.length; return Object.assign({}, fl, { prims: N, inserts: fl.inserts.map(s => { const a = ix[s.prims[0]], b = ix[Math.min(s.prims[1], P.length)]; return a === s.prims[0] && b === s.prims[1] ? s : Object.assign({}, s, { prims: [a, b] }); }) , tum: tumKaydir(fl.tum, ix, P.length) }); }

  /** Ataşman çizgisi: bittikten sonra ölçü almak için duvar yüzlerinin üstünden geçilmiş kapalı çizgi. */
  function olcumAday(p, roles) { return p.t === 'poly' && p.closed && !p.ins && p.col >= 1 && p.col <= 6 && p.pts.length >= 4 && p.pts.length <= 200 && (roles[p.layer] || 'auto') === 'auto' && /^0$|ATASMAN|METRAJ|OLCUM/.test(norm(p.layer).trim()) && Math.abs(polyArea(p.pts)) > 0.6 && Math.abs(polyArea(p.pts)) < 2000; }
  function olcumCizgileri(prims, aday, roles) {
    const G = 1, grid = new Map(), W = []; for (const p of prims) { const r = roles[p.layer]; if (r !== 'wall' && r !== 'column' && r !== 'window') continue; const Q = p.t === 'seg' ? [p.a, p.b] : p.t === 'poly' ? (p.closed ? p.pts.concat([p.pts[0]]) : p.pts) : null; if (!Q) continue; for (let i = 0; i + 1 < Q.length; i++) { const a = Q[i], b = Q[i + 1], x0 = Math.floor(Math.min(a.x, b.x) / G), x1 = Math.floor(Math.max(a.x, b.x) / G), y0 = Math.floor(Math.min(a.y, b.y) / G), y1 = Math.floor(Math.max(a.y, b.y) / G); if ((x1 - x0 + 1) * (y1 - y0 + 1) > 400) continue; const w = { a, b }; W.push(w); for (let i2 = x0; i2 <= x1; i2++) for (let j2 = y0; j2 <= y1; j2++) { const k = i2 + ',' + j2, l = grid.get(k); if (l) l.push(w); else grid.set(k, [w]); } } }
    const S = new Set(); if (!W.length) return S;
    for (const p of aday) { let ust = 0, top = 0; const n = p.pts.length; for (let i = 0; i < n; i++) { const a = p.pts[i], b = p.pts[(i + 1) % n], L = Math.hypot(b.x - a.x, b.y - a.y), N = Math.max(1, Math.round(L / 0.1)); for (let j = 0; j < N; j++) { const t = (j + 0.5) / N, q = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; top += L / N; let v = false; for (let x = Math.floor((q.x - 0.015) / G); !v && x <= Math.floor((q.x + 0.015) / G); x++) for (let y = Math.floor((q.y - 0.015) / G); !v && y <= Math.floor((q.y + 0.015) / G); y++) v = (grid.get(x + ',' + y) || []).some(w => distSeg(q, w.a, w.b) < 0.015); if (v) ust += L / N; } }
      if (top > 0 && ust / top >= 0.6) S.add(p); }
    return S;
  }

  // Aramalar süreye ya da çizginin çokluğuna göre kesilmez (doğruluk hızdan önce gelir). Sonuç cihazın hızına bağlı olmasın diye buraya süre sınırı koymayın.
  function buildModel(doc, fl0, opts) {
    const T0 = Date.now(), dbg = m => { if (opts && typeof opts.onStage === 'function') opts.onStage(m); if (typeof process !== 'undefined' && process.env && process.env.MDEBUG) console.log('[dbg]', m, Date.now() - T0, 'ms'); };
    const warnings = [];
    const asamaHatasi = (ad, hata) => {
      const not = 'Çizim okuma adımı tamamlanamadı (' + ad + '). İlgili miktarlar eksik olabilir.';
      if (!warnings.includes(not)) warnings.push(not);
      dbg(ad + ': ' + String((hata && (hata.stack || hata.message)) || hata).split('\n').slice(0, 3).join(' '));
    };
    const k = UNITS[opts.unit] || 0.01;
    let fl = scalePrims(fl0, k);
    const roles = opts.roles, kirisIzi = new Set(), ANTETSIZ = []; let KAT_ADEDI = [], taranmis = false;
    // paftası ve antetinde kat adı olan projede, paftaların dışındaki adsız planlar (çalışma kopyası, altlık) baştan ayrılır: kat sayılmaz, hesabı da yavaşlatmaz
    if (MEK && !(opts.mode && opts.mode !== 'auto' && opts.mode !== 'face' && opts.mode !== 'poly')) try { const tx = fl.prims.filter(p => p.t === 'text'), G = MEK.gorunusler(fl.prims, tx); KAT_ADEDI = MEK.katAdedi(tx); const AO = { rol: l => roles[l] || 'auto', ad: t => nameScore(t.text) >= 4 }, A = MEK.antetsizler(fl.prims, tx, G, AO); A.cerceve = A.cerceve.concat(MEK.duvarCerceve(fl.prims, tx, G, AO));
      // paftanın kendi çerçevesi duvar katmanına çizilmişse duvar sayılmaz (sayılırsa bütün paftalar tek yüzeyde birleşir)
      const cerMi = p => { if (p.t !== 'poly' || p.pts.length < 4 || p.pts.length > 5) return false; const r = roles[p.layer]; if (r !== 'wall' && r !== 'column') return false; const b = bbox(p.pts); return b.x1 - b.x0 > 12 && A.cerceve.some(c => Math.abs(c.x0 - b.x0) < 0.02 && Math.abs(c.x1 - b.x1) < 0.02 && Math.abs(c.y0 - b.y0) < 0.02 && Math.abs(c.y1 - b.y1) < 0.02); };
      if (A.cerceve.length && fl.prims.some(cerMi)) { kirisIzi.add('__PAFTA'); fl = Object.assign({}, fl, { prims: fl.prims.map(p => cerMi(p) ? Object.assign({}, p, { layer: '__PAFTA' }) : p) }); }
      if (A.liste.length) { ANTETSIZ.push(...A.liste); const E = 1.5, disi = c => !G.cerceveler.some(g => c.x > g.x0 && c.x < g.x1 && c.y > g.y0 && c.y < g.y1), at = q => q && A.liste.some(b => q.x > b.x0 - E && q.x < b.x1 + E && q.y > b.y0 - E && q.y < b.y1 + E) && disi(q);
        const P = fl.prims, ix = new Int32Array(P.length + 1), N = []; for (let i = 0; i < P.length; i++) { ix[i] = N.length; const p = P[i]; if (!at(p.p || p.a || (p.pts && p.pts[0]) || (p.loops && p.loops[0] && p.loops[0][0]) || p.c)) N.push(p); } ix[P.length] = N.length;
        fl = Object.assign({}, fl, { prims: N, inserts: fl.inserts.map(s => { const a = ix[s.prims[0]], b = ix[Math.min(s.prims[1], P.length)]; return a === s.prims[0] && b === s.prims[1] ? s : Object.assign({}, s, { prims: [a, b] }); }) , tum: tumKaydir(fl.tum, ix, P.length) }); dbg(`antetsiz çizim ${A.liste.length}, ayrılan çizgi ${P.length - N.length} / ${P.length}, paftalı kat: ${A.kat.join('; ')}`); } } catch (e) { asamaHatasi('antetsiz çizim', e); }
    // kapı ve pencere çizgileri duvar katmanındaysa (ArchiCAD çıktısı) dolgu taramasına değmeyenler doğrama katmanına ayrılır
    if (MEK && fl.prims.reduce((n, p) => n + (p.t !== 'text' && (roles[p.layer] === 'window' || roles[p.layer] === 'door') ? 1 : 0), 0) < 100) try { const P = []; fl.prims.forEach((p, i) => { const r = roles[p.layer]; if ((r === 'wall' || r === 'column') && (p.t === 'seg' || p.t === 'poly' || p.t === 'hatch')) P.push(Object.assign({}, p, { i })); }); const yay = fl.prims.filter(p => p.t === 'arc' && isDoorArc(p));
      const dg = MEK.dolguDisiDograma(P, o => yay.some(y => y.c && Math.abs(y.c.x - o.mid.x) < o.w / 2 + 0.3 && Math.abs(y.c.y - o.mid.y) < o.w / 2 + 0.3)); if (dg.size) { taranmis = true; fl = Object.assign({}, fl, { prims: fl.prims.map((p, i) => dg.has(i) ? Object.assign({}, p, { layer: '__PENCERE DOGRAMA' }) : p) }); dbg('duvar katmanından ayrılan doğrama çizgisi ' + dg.size); } } catch (e) { asamaHatasi('dolgu dışı doğrama', e); }
    const OLCUM = [], BINDIRME = []; let KIRUST = null; // KIRUST: planın üstüne konmuş kalıp planındaki kirişler
    try { const L = bindirmeler(fl.prims, roles); if (L.size) { BINDIRME.push(...L); if (KIR) try { const P = fl.prims.filter(p => L.has(p.layer)), Y = kalipYazilari(P.filter(p => p.t === 'text'), P).els.filter(e => e.k === 'beam' && !e.foot), Z = []; for (const p of P) { if (p.t === 'seg') Z.push({ a: p.a, b: p.b }); else if (p.t === 'poly') { for (let i = 0; i + 1 < p.pts.length; i++) Z.push({ a: p.pts[i], b: p.pts[i + 1] }); if (p.closed) Z.push({ a: p.pts[p.pts.length - 1], b: p.pts[0] }); } } KIRUST = KIR.seritler(Y, Z); dbg(`üstteki kalıp planından kiriş: ${KIRUST.bulunan} / ${KIRUST.n} yazı, ${KIRUST.serit.length} parça`); } catch (e) { asamaHatasi('kiriş', e); } fl = primSuz(fl, p => !L.has(p.layer)); dbg('üst üste konmuş kalıp planı: ' + BINDIRME.join(', ')); } } catch (e) { asamaHatasi('kalıp bindirmesi', e); }
    try { const ad = fl.prims.filter(p => olcumAday(p, roles)); if (ad.length >= 3) { const L = olcumCizgileri(fl.prims, ad, roles); if (L.size >= 3) { kirisIzi.add('__OLCUM'); for (const p of L) OLCUM.push({ pts: p.pts, area: Math.abs(polyArea(p.pts)), perim: polyLen(p.pts, true), layer: p.layer }); fl = Object.assign({}, fl, { prims: fl.prims.map(p => L.has(p) ? Object.assign({}, p, { layer: '__OLCUM', asil: p.layer }) : p) }); dbg('ölçüm çizgisi ' + L.size); } } } catch (e) { asamaHatasi('ölçüm çizgisi', e); }
    const prims = fl.prims;
    const roleOf = l => kirisIzi.has(l) ? 'ignore' : l === '__PENCERE DOGRAMA' ? 'window' : roles[l] || 'auto';
    const cati = []; // çatı planlarından okunan çatılar
    const skippedViews = []; // oda sayılmayan görünüşler (çatı planı, vaziyet, kesit, görünüş, yangın tahliye, detay, tesisat)
    const ASNONU = []; // asansör ağzından kapatılınca önünde kalan sahanlıkların iç noktası
    let closureSrc = null, ikinciArama = null;
    let paftaCer = null; const KESIM = [], kolonEk = []; // kolon katmanında olmayan, biçiminden kolon sayılan kesitler
    const ACIK = [], DAR = [], ESYA = [], KUCUK = [], SIVAH = [], KAYAN = []; let duvarT = 0.2; // duvar açıklıkları, kapatılan küçük boşluklar, baskın duvar kalınlığı
    const droppedArcs = [];
    let wallQ;
    const getWallQuery = () => {
      if (wallQ !== undefined) return wallQ;
      const ws = [];
      for (const p of prims) {
        const r = roleOf(p.layer); if (r !== 'wall' && r !== 'column') continue; if (isFurniture(p)) continue;
        if (p.t === 'seg') ws.push({ a: p.a, b: p.b });
        else if (p.pts && p.t !== 'text' && p.t !== 'arc' && p.t !== 'circle') { const n = p.pts.length; for (let i = 0; i + 1 < n; i++) ws.push({ a: p.pts[i], b: p.pts[i + 1] }); if (p.closed) ws.push({ a: p.pts[n - 1], b: p.pts[0] }); }
      }
      if (!ws.length) return (wallQ = null);
      const G = 1, grid = new Map();
      ws.forEach((s2, i) => { const x0 = Math.floor(Math.min(s2.a.x, s2.b.x) / G), x1 = Math.floor(Math.max(s2.a.x, s2.b.x) / G), y0 = Math.floor(Math.min(s2.a.y, s2.b.y) / G), y1 = Math.floor(Math.max(s2.a.y, s2.b.y) / G);
        if ((x1 - x0 + 1) * (y1 - y0 + 1) > 400) return; for (let a = x0; a <= x1; a++) for (let b = y0; b <= y1; b++) { const kk = a + ',' + b; let l = grid.get(kk); if (!l) grid.set(kk, l = []); l.push(i); } });
      return (wallQ = (x0, y0, x1, y1) => { const ids = new Set(); for (let a = Math.floor(x0 / G); a <= Math.floor(x1 / G); a++) for (let b = Math.floor(y0 / G); b <= Math.floor(y1 / G); b++) for (const id of grid.get(a + ',' + b) || []) ids.add(id); return [...ids].map(id => ws[id]); });
    };

    // adı eşya adına benzeyen ama içinde kendi duvarı ve kapısı ya da penceresi olan blok ("WC-2" adıyla çizilmiş bütün ıslak hacim) eşya değildir, duvarları sayılır
    { const g = new Map(); for (const p of prims) { const n = p.ins; if (!n || p.t === 'text') continue; let o = g.get(n); if (o === undefined) { const a = norm(n.name || ''); g.set(n, o = FURN_RX.test(a) && !/KAPI|DOOR|PENCERE|WINDOW/.test(a) ? { w: 0, d: 0, x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity } : null); } if (!o) continue;
        const r = roleOf(p.layer); if (r === 'door' || r === 'window') o.d++; else if (r === 'wall' || r === 'column') { o.w++; for (const q of p.pts || (p.a ? [p.a, p.b] : [])) { if (q.x < o.x0) o.x0 = q.x; if (q.y < o.y0) o.y0 = q.y; if (q.x > o.x1) o.x1 = q.x; if (q.y > o.y1) o.y1 = q.y; } } }
      let nO = 0; for (const [n, o] of g) if (o && o.d && o.w >= 4 && Math.max(o.x1 - o.x0, o.y1 - o.y0) >= 1.5) { n.odaBlok = true; nO++; } if (nO) dbg('eşya adlı oda bloğu ' + nO); }
    // duvar katmanına konmuş küçük, eğrili bloklar (klozet, lavabo, ocak) duvar değildir; adları çoğu zaman anlamsızdır, boyuna ve eğrisine bakılır
    for (const ins of fl.inserts) { const r = roleOf(ins.layer); if (r !== 'wall' && r !== 'column' && r !== 'window') continue; if (/KAPI|DOOR|PENCERE|WINDOW|KOLON/.test(norm(ins.name))) continue;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, eg = 0, kapi = false, n = 0, ref = null;
      for (let i = ins.prims[0]; i < ins.prims[1]; i++) { const p = prims[i]; if (!p || p.t === 'text') continue; n++; ref = ref || p.ins; if (isDoorArc(p)) { kapi = true; break; } if (p.t === 'arc' || p.t === 'circle' || (p.pts && p.pts.length > 9)) eg++; for (const q of p.pts || (p.a ? [p.a, p.b] : [])) { if (q.x < x0) x0 = q.x; if (q.y < y0) y0 = q.y; if (q.x > x1) x1 = q.x; if (q.y > y1) y1 = q.y; } }
      const w = Math.max(x1 - x0, y1 - y0); if (!kapi && ref && eg >= 2 && n >= 4 && w >= 0.25 && w <= 0.95) ref.esya = true; }

    // --- metinler (oda adları) ---
    const texts = prims.filter(p => p.t === 'text' && roleOf(p.layer) !== 'ignore_all');
    // iki satıra yazılmış görünüş başlığı ("1. KAT / YANGIN TAHLİYE PLANI"): tek satır gibi okunur
    for (const t of texts) { const sat = String(t.text || '').split('\n').map(x => x.trim()).filter(Boolean); if (sat.length < 2 || sat.length > 3 || sat.some(x => x.length > 40)) continue;
      if (KAT_ADI_RX.test(norm(sat[0]).trim()) && MEK.baslikTuru(sat[1])) t.text = sat.join(' '); }

    // "14,74" ile "m²" ayrı yazılmışsa (blok özniteliği) tek alan yazısı sayılır
    const alanAyri = new Map();
    { const bir = texts.filter(t => /^M\s*[2²]$/.test(norm(String(t.text).trim()))), sg = new Map();
      if (bir.length) { const kk = p => Math.floor(p.x / 2) + ',' + Math.floor(p.y / 2); bir.forEach(t => { const k0 = kk(t.p); if (!sg.has(k0)) sg.set(k0, []); sg.get(k0).push(t); });
        for (const t of texts) { if (!/^\s*\d{1,5}([.,]\d{1,3})?\s*$/.test(String(t.text))) continue; const hh = Math.max(t.h || 0.1, 0.05);
          const gx = Math.floor(t.p.x / 2), gy = Math.floor(t.p.y / 2); let ok = false;
          for (let i = 0; i <= 1 && !ok; i++) for (let j = -1; j <= 1 && !ok; j++) for (const u of sg.get((gx + i) + ',' + (gy + j)) || []) if (Math.abs(u.p.y - t.p.y) < hh * 0.6 && u.p.x > t.p.x && u.p.x - t.p.x < hh * 9) { ok = true; break; }
          if (ok) { const v = parseFloat(String(t.text).trim().replace(',', '.')); if (v > 0.2 && v < 100000) alanAyri.set(t, v); } } } }
    const alanDeg = t => { const v = areaTextValue(t.text); return v !== null ? v : alanAyri.has(t) ? alanAyri.get(t) : null; };
    dbg('// --- açıklıklar ---');
    // --- açıklıklar ---
    const doors = [], windows = [], KOT_BLOK = /KOT ?ISARET|KOD ?ISARET|(^|[^A-Z])(KOT|KOD|SEVIYE|LEVEL|ELEVATION MARK)([^A-Z]|$)/, NOT_KATMAN = /YAZI|TEXT|OLCU|KOT|AKS|(^|[^A-Z])(DIM|POZ|NOT|ANTET)([^A-Z]|$)/;
    const doorArcIns = new Set();
    for (const p of prims) {
      if (roleOf(p.layer) === 'ignore') continue;
      if (isDoorArc(p)) {
        // pencere bloğundaki kanat yayı (açılır pencere) kapı değildir: blok pencere katmanında, adı kapı değil ve adı pencereyi andırıyor ya da kanat dar
        if (p.ins && (roleOf(p.layer) === 'window' || (roleOf(p.ins.layer) === 'window' && !(roleOf(p.layer) === 'door' && !/PENC|WINDOW|DOGRAMA/.test(norm(p.layer))))) && !RX.door.test(norm(p.ins.name)) && (RX.window.test(norm(p.ins.name)) || /^PEN/.test(norm(p.ins.name)) || p.r < 0.75)) continue;
        const s = p.pts[0], e = p.pts[p.pts.length - 1];
        // kapalı konumdaki uç: menteşe ile kiriş, kapı boşluğu çizgisi
        const mt = kapiMentese(p), c = mt.c;
        doors.push({ w: mt.r, c, s, e, mid: { x: (c.x + s.x + c.x + e.x) / 4, y: (c.y + s.y + c.y + e.y) / 4 }, layer: p.layer, src: p.ins ? 'blok ' + p.ins.name : 'yay', blokId: p.ins ? p.ins.id : undefined });
        if (p.ins) doorArcIns.add(p.ins.id);
      }
    }
    // tarama / mobilya / dolap katmanındaki yay kapı değildir (dolap kapağı, yatak, sandalye); çizimde başka kapılar varken atılır
    { const isRealDoor = d => d.src !== 'yay' || roleOf(d.layer) === 'door' || /KAP|DOOR/i.test(norm(d.layer || ''));
      if (doors.filter(isRealDoor).length >= 3) for (let i = doors.length - 1; i >= 0; i--) { const d = doors[i];
        if (!isRealDoor(d) && /TARAMA|HATCH|TEFRIS|MOBILYA|ESYA|FURN|DOLAP|BITKI/.test(norm(d.layer || ''))) { droppedArcs.push(d); doors.splice(i, 1); } } }
    // kanat çizgisi: menteşeden yay uçlarından birine giden çizgi açık kanattır; öbür uç kapalı konumdur (eşik o yönde)
    if (doors.length) {
      const dl = new Set(doors.map(d => d.layer)), lsegs = [];
      for (const p of prims) { if (!dl.has(p.layer) && roleOf(p.layer) !== 'door') continue; // kanat, yaydan başka bir kapı katmanında olabilir
        if (p.t === 'seg') lsegs.push([p.a, p.b]);
        else if (p.t !== 'arc' && p.t !== 'circle' && p.pts && p.pts.length > 1) { const n = p.pts.length; for (let i = 0; i + 1 < n; i++) lsegs.push([p.pts[i], p.pts[i + 1]]); if (p.closed) lsegs.push([p.pts[n - 1], p.pts[0]]); } }
      const on = (q, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy; if (L2 < 1e-9) return 9; const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / L2)); return Math.hypot(a.x + dx * t - q.x, a.y + dy * t - q.y); };
      const lg = new Map(); for (const l of lsegs) { const L = Math.hypot(l[1].x - l[0].x, l[1].y - l[0].y); if (L < 0.27 || L > 1.75) continue; const k = Math.floor((l[0].x + l[1].x) / 4) + ',' + Math.floor((l[0].y + l[1].y) / 4); let t = lg.get(k); if (!t) lg.set(k, t = []); t.push(l); }
      const lyakin = (c, R) => { const o = []; for (let i = Math.floor((c.x - R) / 2); i <= Math.floor((c.x + R) / 2); i++) for (let j = Math.floor((c.y - R) / 2); j <= Math.floor((c.y + R) / 2); j++) { const t = lg.get(i + ',' + j); if (t) o.push(...t); } return o; };
      for (const d of doors) { if (!d.c) continue; const tol = Math.max(0.02, d.w * 0.04);
        const yak = lyakin(d.c, d.w * 1.2);
        const hit = q => yak.some(([a, b]) => { const L = Math.hypot(b.x - a.x, b.y - a.y); return L > d.w * 0.6 && L < d.w * 1.15 && on(d.c, a, b) < tol && on(q, a, b) < tol; });
        // kalınlığıyla çizilmiş kanat: menteşeden yay ucuna giden, arası 1,5-7,5 cm iki paralel çizgi. Eşik çizgileri de menteşeden geçer ama araları duvar kalınlığı kadardır
        const kalin = q => { const L0 = Math.hypot(q.x - d.c.x, q.y - d.c.y) || 1, ux = (q.x - d.c.x) / L0, uy = (q.y - d.c.y) / L0, of = [];
          for (const [a, b] of yak) { const L = Math.hypot(b.x - a.x, b.y - a.y); if (L < d.w * 0.7 || L > d.w * 1.15 || Math.abs((b.x - a.x) * uy - (b.y - a.y) * ux) / L > 0.09) continue; const m = ((a.x + b.x) / 2 - d.c.x) * ux + ((a.y + b.y) / 2 - d.c.y) * uy, o = -((a.x + b.x) / 2 - d.c.x) * uy + ((a.y + b.y) / 2 - d.c.y) * ux; if (Math.abs(m - L0 / 2) < d.w * 0.15) { if (Math.abs(o) < 0.09) of.push(o); else if (Math.abs(o) < 0.3) return false; } } // 9 cm'den uzakta da paralel çizgi varsa bu kanat değil kasa ve eşiktir
          return of.some(o => of.some(r => r - o > 0.015 && r - o < 0.075)); };
        const ks = kalin(d.s), ke = kalin(d.e); if (ks !== ke) { d.leafEnd = ks ? 's' : 'e'; continue; }
        const hs = hit(d.s), he = hit(d.e); if (hs !== he) d.leafEnd = hs ? 's' : 'e'; }
    }
    const sayilanIns = new Set(doorArcIns); // kapı ya da pencere sayılmış bloklar
    for (const ins of fl.inserts) {
      const nm = norm(ins.name), lr = roleOf(ins.layer);
      const own = prims.slice(ins.prims[0], ins.prims[1]).filter(p => p.t !== 'text');
      if (!own.length) continue;
      const pts = [];
      own.forEach(p => { if (p.pts) pts.push(...p.pts); if (p.a) pts.push(p.a, p.b); if (p.loops) p.loops.forEach(l => pts.push(...l)); });
      if (!pts.length) continue;
      const b = bbox(pts);
      const w = Math.max(b.x1 - b.x0, b.y1 - b.y0);
      // kapı katmanına konmuş lavabo, klozet: bütün çizgileri tefriş katmanında, adı da kapı değil
      if (!RX.door.test(nm) && !RX.window.test(nm) && own.every(p => FURN_RX.test(norm(p.layer)))) continue;
      if (Math.min(b.x1 - b.x0, b.y1 - b.y0) > 2.2) sayilanIns.delete(ins.id); // tek kapı ya da pencere değil, bütün oda (ya da kat) blok yapılmış
      const center = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
      // pencere ya da kapı katmanına konmuş kot işareti, poz dairesi gibi not blokları açıklık değildir: çizgilerinin hepsi yazı katmanındadır
      const notBlok = (KOT_BLOK.test(nm) && !RX.window.test(nm) && !RX.door.test(nm)) || own.every(p => NOT_KATMAN.test(norm(p.layer)));
      const isWin = !notBlok && (RX.window.test(nm) || (lr === 'window' && !RX.door.test(nm)));
      const isDoor = !notBlok && (RX.door.test(nm) || lr === 'door');
      if (isWin && !doorArcIns.has(ins.id) && w >= 0.3 && w <= 6) { const ar = w >= 1 ? blokBosluk(own, b, roleOf) : null; sayilanIns.add(ins.id); windows.push(Object.assign({ w, mid: center, name: ins.name, layer: ins.layer }, ar)); }
      else if (isDoor && !doorArcIns.has(ins.id) && w >= 0.5 && w <= 4) sayilanIns.add(ins.id), doors.push({ w, mid: center, name: ins.name, layer: ins.layer, src: 'blok ' + ins.name, noArc: true });
    }

    // statik proje: kalıp elemanları baştan okunur; oda adı yoksa oda aranmaz (kenar çizgilerinden sahte oda çıkmasın)
    const kalip = structuralModel(prims.filter(p => p.t === 'text'), prims);
    const ZOR = opts.tur && opts.tur !== 'oto' ? opts.tur : ''; // kullanıcı dosyanın türünü elle seçtiyse karar onundur
    const statikMi = ZOR ? ZOR === 'statik' : ((kalip.n >= 8 || kalip.etiketN >= 20) && kalip.plans.some(p => p.title) || prims.filter(p => p.t === 'text' && DON_TABLO.test(norm(p.text))).length >= 2) && new Set(texts.filter(t => nameScore(t.text) >= 4 && !ODA_DEGIL.test(norm(t.text))).map(t => norm(t.text.split('\n')[0]).replace(/[\d.\s-]+/g, ' ').trim())).size < 3; // statik projede de geçen yazılar (beton sınıfı, oda sicil, otopark girişi) oda adı değildir
    // mimari planda kiriş izi tavandadır, odayı bölmez (statik projede kiriş katmanı olduğu gibi kalır)
    if (!statikMi && kalip.n < 8 && Object.keys(roles).some(k => roles[k] === 'wall')) for (const k of Object.keys(roles)) if (roles[k] === 'auto' && /(^|[^A-Z])KIRIS(LER)?([^A-Z]|$)|(^|[^A-Z])BEAMS?([^A-Z]|$)/.test(norm(k))) kirisIzi.add(k);
    let tesIp = null; try { if (TES && !/^(mimari|statik|vaziyet)$/.test(ZOR)) { tesIp = TES.turPuani(TES.ipuclari(prims, fl.inserts)); if (ZOR) { const T = tesIp.filter(t => t.ana === ZOR), VAR = ZOR === 'elektrik' ? { k: 'aydinlatma', ad: 'Aydınlatma' } : { k: 'sihhi', ad: 'Sıhhi tesisat' }; tesIp = T.length ? T.map((t, i) => i ? t : Object.assign({}, t, { kesin: true })) : [Object.assign({ ana: ZOR, puan: 1, kesin: true, neden: [], n: 0, b: 0 }, VAR)]; } } } catch (e) { asamaHatasi('tesisat ipucu', e); }
    // mekanik ve elektrik projesi: cihazlar, borular, kanallar, kablolar. Altındaki mimari planın odaları istenirse ayrıca hesaplanır.
    let tesisat = null;
    if (TES && tesIp && tesIp.some(t => t.kesin) && fl.tum) { try { const yz = prims.filter(p => p.t === 'text'); tesisat = TES.metraj({ prims, tum: fl.tum, texts: yz, GOR: MEK.gorunusler(prims, yz), MEK, tur: tesIp, roles }); delete tesisat.oku; tesisat.alt = tesIp.filter(t => t.kesin).map(t => ({ k: t.k, ad: t.ad, ana: t.ana })); if (!tesisat.satir.length) tesisat = null; } catch (e) { tesisat = null; asamaHatasi('tesisat metrajı', e); } }
    dbg('tesisat: ' + (tesisat ? tesisat.satir.length + ' kalem' : 'yok') + ' ' + !!fl.tum + ' ' + JSON.stringify((tesIp || []).slice(0, 2).map(t => [t.k, t.puan, t.kesin])));
    if (tesisat && !opts.altlik) {
      let ipucu = null; try { ipucu = projeIpucuBul(prims, fl.inserts, kalip, []); } catch (e) { asamaHatasi('proje türü', e); }
      const uc = []; for (const p of prims) { if (p.t === 'text' || p.t === 'dim') continue; const q = p.t === 'seg' ? p.a : p.pts && p.pts[0]; if (q) uc.push(q); }
      return { mode: 'tesisat', rooms: [], plans: [], skippedViews, checks: projectChecks([], [], [], []), kalip: Object.assign({}, kalip, { n: 0, plans: [] }), tesisat, items: [], doors: [], windows: [], walls: [], closure: null, prims, inserts: fl.inserts, warnings, ulke: ulkeBul(prims, opts && opts.unit), projeIpucu: ipucu, extent: uc.length ? bbox(uc) : { x0: 0, y0: 0, x1: 1, y1: 1 } };
    }
    // --- oda adayları ---
    const rooms = [], elenen = [];
    const polyCands = [];
    for (const p of prims) {
      if (roleOf(p.layer) !== 'room') continue;
      if (p.t === 'poly' && p.closed && p.pts.length >= 3) polyCands.push({ pts: p.pts, layer: p.layer, src: 'kapalı çoklu çizgi', perimExact: p.len });
      else if (p.t === 'poly' && !p.closed && p.pts.length >= 3) {
        const a = p.pts[0], z = p.pts[p.pts.length - 1], gapD = Math.hypot(a.x - z.x, a.y - z.y);
        if (gapD < 0.02) polyCands.push({ pts: p.pts.slice(0, -1), layer: p.layer, src: 'kapanan çoklu çizgi', perimExact: p.len });
        else if (gapD < Math.min(1.2, p.len * 0.08)) polyCands.push({ pts: p.pts, layer: p.layer, src: `açık çoklu çizgi (uçlar arası ${fmt(gapD * 100, 0)} cm kapatıldı)`, openGap: gapD });
      } else if (p.t === 'hatch') {
        p.loops.forEach((l, i) => polyCands.push({ pts: l, layer: p.layer, src: 'tarama sınırı', hatchHole: i > 0 }));
      }
    }
    let mode = opts.mode || 'auto';
    // görünüş başlıkları: "A-A KESİT", "ÖN GÖRÜNÜŞ", "ZEMİN KAT PLANI". Kesit ve görünüşe yazılmış oda etiketleri oda değildir.
    const GOR = MEK.gorunusler(prims, texts), viewTitles = GOR.basliklar;
    // pafta düzeni: yangın tahliye paftasındaki küçük kat planları kat değildir; iki bloğun takımı aynı dosyadaysa her pafta sırasının bloğu
    let DUZEN = { yangin: [], bloklar: [], blokBul: () => '', vaziyetli: () => false }; try { DUZEN = MEK.paftaDuzeni(GOR, texts, fl0.tasinan); } catch (e) { asamaHatasi('pafta düzeni', e); }
    for (const t of DUZEN.yangin) t.text = 'YANGIN TAHLİYE ' + t.text;
    if (DUZEN.yangin.length) warnings.push(`Yangın tahliye paftasındaki ${DUZEN.yangin.length} küçük plan kat sayılmadı; aynı katlar asıl paftalarından okundu.`);
    if (DUZEN.bloklar.length) { dbg('bloklar: ' + DUZEN.bloklar.join(', ')); warnings.push(`Dosyada ${DUZEN.bloklar.length} ayrı bloğun paftaları var (${DUZEN.bloklar.join(', ')}); katlar blok blok ayrıldı.`); }
    const yanginKutu = GOR.cerceveler.filter(c => DUZEN.yangin.some(t => c.basliklar.includes(t))), yanginda = p => yanginKutu.some(c => p.x > c.x0 && p.x < c.x1 && p.y > c.y0 && p.y < c.y1);
    let viewBoxes = null;
    const inSectionView = p => {
      if (!viewBoxes) {
        // görünüşler: duvar çizgilerinin 1,5 m aralıkla kümelenmesi (her plan, kesit, görünüş ayrı küme)
        // merkezi aynı 40 cm'lik hücreye düşen kutular zaten aynı kümededir: önce hücrede birleştirilir (kalabalık çizimde de hepsi okunur)
        const hc = new Map(), yok = new Map();
        for (const q of prims) {
          let at = yok.get(q.layer); if (at === undefined) yok.set(q.layer, at = roleOf(q.layer) === 'ignore' || /DEFPOINTS/.test(norm(q.layer))); if (at) continue;
          const pts = q.pts || (q.a ? [q.a, q.b] : null); if (!pts || !pts.length) continue;
          const b = bbox(pts); if (b.x1 - b.x0 > 25 || b.y1 - b.y0 > 25) continue; // pafta çerçevesi değil
          const k0 = Math.floor((b.x0 + b.x1) / 0.8) + ',' + Math.floor((b.y0 + b.y1) / 0.8), o = hc.get(k0);
          if (!o) { b.n = 1; hc.set(k0, b); } else { o.n++; if (b.x0 < o.x0) o.x0 = b.x0; if (b.y0 < o.y0) o.y0 = b.y0; if (b.x1 > o.x1) o.x1 = b.x1; if (b.y1 > o.y1) o.y1 = b.y1; }
        }
        const bs = [...hc.values()];
        viewBoxes = bs.length ? clusterBoxes(bs, 1.0).filter(g => g.members.reduce((a, i) => a + bs[i].n, 0) >= 8) : [];
      }
      const vb = viewBoxes.find(b => p.x >= b.x0 - 0.5 && p.x <= b.x1 + 0.5 && p.y >= b.y0 - 0.5 && p.y <= b.y1 + 0.5);
      if (!vb) return false;
      return kesitMi(vb);
    };
    const kesitMi = vb => {
      const secBas = t => { const n = norm(String(t.text).split('\n')[0]); return /KESIT|GORUNUS|SECTION|ELEVATION|CEPHE|FACADE/.test(n) && !/PLAN/.test(n); };
      // paftadaki başlıkların hepsi aynı türdense uzaklığa bakılmaz
      const paf = GOR.pafta(vb);
      if (paf) { const ns = paf.basliklar.filter(secBas).length; if (!ns) return false; if (ns === paf.basliklar.length) return true; }
      const best = kumeBaslik(vb, paf);
      return best ? secBas(best) : false;
    };
    /** Görünüş kümesinin altındaki (8 m) ya da üstündeki (3 m) en yakın başlık. */
    const kumeBaslik = (vb, paf) => {
      let best = null, bd = Infinity;
      for (const t of paf ? paf.basliklar : viewTitles) {
        if (t.p.x < vb.x0 - 1 || t.p.x > vb.x1 + 1) continue;
        let d;
        if (t.p.y < vb.y0 && vb.y0 - t.p.y <= 8) d = vb.y0 - t.p.y;
        else if (t.p.y > vb.y1 && t.p.y - vb.y1 <= 3) d = (t.p.y - vb.y1) * 2;
        else continue;
        if (d < bd) { bd = d; best = t; }
      }
      return best;
    };
    /** Kat planı olan görünüş kümeleri: yeterli duvar çizgisi var, başlığı kesit, görünüş, çatı, vaziyet, detay değil. */
    const planKumeleri = () => {
      inSectionView({ x: 1e15, y: 1e15 });
      const adliCizim = texts.filter(t => nameScore(String(t.text).split('\n')[0]) >= 4).length >= 10; // adları yazılı çizimde adsız küme plan sayılmaz
      const V = (viewBoxes || []).filter(v => { const w = v.x1 - v.x0, h = v.y1 - v.y0; return w >= 2.5 && h >= 2.5 && w <= 400 && h <= 400; }); if (!V.length) return [];
      const say = new Map(V.map(v => [v, { n: 0, L: 0, kapi: 0, ad: 0, kot: [] }]));
      const bul = q => V.find(v => q.x >= v.x0 - 0.3 && q.x <= v.x1 + 0.3 && q.y >= v.y0 - 0.3 && q.y <= v.y1 + 0.3);
      for (const p of prims) { const r = roleOf(p.layer); if ((r !== 'wall' && r !== 'column') || p.t === 'text' || isFurniture(p)) continue;
        const pts = p.t === 'seg' ? [p.a, p.b] : p.t === 'poly' ? p.pts : null; if (!pts) continue; const v = bul(pts[0]); if (!v) continue; const o = say.get(v); for (let i = 0; i + 1 < pts.length; i++) { o.n++; o.L += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y); } if (p.closed) o.n++; }
      for (const d of doors) if (d.mid) { const v = bul(d.mid); if (v) say.get(v).kapi++; }
      for (const t of texts) { const s0 = String(t.text).split('\n')[0]; const g = nameScore(s0) >= 4, k0 = /^\s*(%%P|±|\+|-)\s*\d{1,2}[.,]\d{2}/.test(norm(s0)); if (!g && !k0) continue; const v = bul(t.p); if (!v) continue; if (g) say.get(v).ad++; else say.get(v).kot.push(t.p); }
      const katBaslik = GOR.basliklar.some(t => { const s1 = String(t.text).split('\n')[0]; return MEK.baslikTuru(s1) === 'plan' && MEK.KATLI.test(norm(s1)); });
      return V.filter(v => { const o = say.get(v); if (o.n < 8 || o.L < 12) return false;
        if (!katBaslik && v.x0 > 2e5 && v.x1 < 9e5 && v.y0 > 3.8e6 && v.y1 < 4.8e6) return false; // ülke koordinatında çizilmiş yapı izi: vaziyet, kat planı değil
        const paf = GOR.pafta(v); let tur = null;
        if (paf) { const tt = [...new Set(paf.basliklar.map(t => MEK.baslikTuru(String(t.text).split('\n')[0])))]; if (tt.length === 1) tur = tt[0]; }
        if (!tur) { const b = kumeBaslik(v, paf); if (b) tur = MEK.baslikTuru(String(b.text).split('\n')[0]); }
        if (tur && tur !== 'plan') return false; if (tur === 'plan') return true;
        // başlıksız küme: düşey kot sütunu varsa kesit ya da görünüştür
        const kotS = o.kot.reduce((m, k) => Math.max(m, new Set(o.kot.filter(q => Math.abs(q.x - k.x) < 0.6).map(q => Math.round(q.y * 2))).size), 0);
        return kotS < 3 && (adliCizim ? o.ad >= 2 : o.kapi >= 1 || o.n >= 12); });
    };
    const POZ_KAT = /(^|[^A-Z])POZ([^A-Z]|$)/, POZ_NO = /^\s*\d{2}\.\d{3}\.\d{4}/; // birim fiyat pozu yazısı ("25.130.3201 - Tek kumandalı lavabo bataryası") oda adı değildir
    const nameTexts = texts.filter(t => nameScore(t.text) >= 1 && !POZ_NO.test(t.text) && !(POZ_KAT.test(norm(t.layer)) && !CODE_RX.test(norm(String(t.text).trim()))) && !/DEFPOINTS/.test(norm(t.layer)) && !yanginda(t.p) && !(viewTitles.length && inSectionView(t.p)));
    const sectionLabelN = texts.filter(t => nameScore(t.text) >= 4 && viewTitles.length && inSectionView(t.p)).length;
    if (sectionLabelN) warnings.push(`Kesit ve görünüşlerdeki ${sectionLabelN} oda yazısı oda sayılmadı (aynı odalar planlardan hesaplanır).`);
    const isStrongLabel = t => nameScore(t.text) >= 4 || /MAH|ISIM|NAME|ETIKET|ROOM|(^|[^A-Z])ODA/.test(norm(t.layer));

    if (mode === 'poly' || mode === 'auto') {
      const uniq = [];
      for (const c of polyCands) {
        const A = Math.abs(polyArea(c.pts));
        if (A < 0.3) continue;
        const ce = centroid(c.pts);
        const dup = uniq.find(u => Math.abs(u.area - A) < Math.max(0.01, A * 0.002) && Math.hypot(u.ce.x - ce.x, u.ce.y - ce.y) < 0.05);
        if (dup) continue;
        uniq.push({ c, area: A, ce });
      }
      uniq.forEach(u => {
        const pts = polyArea(u.c.pts) < 0 ? u.c.pts.slice().reverse() : u.c.pts;
        rooms.push({ pts, area: u.area, perim: u.c.perimExact || polyLen(pts, true), src: u.c.src, layer: u.c.layer, openGap: u.c.openGap });
      });
    }
    // kat sınırı ya da emsal çizgisi: içinde çok sayıda oda adı bulunan kapalı çizgi oda değildir, içindeki odalar duvarlardan aranır
    if (rooms.length) {
      const st = nameTexts.filter(isStrongLabel); let nz = 0;
      for (let i = rooms.length - 1; i >= 0; i--) { const r = rooms[i]; if (r.area < 40) continue; const b = bbox(r.pts); let n = 0;
        for (const t of st) { if (t.p.x < b.x0 || t.p.x > b.x1 || t.p.y < b.y0 || t.p.y > b.y1 || !inPoly(t.p, r.pts)) continue; if (++n >= 6) break; }
        // içinde alanı ayrı ayrı yazılmış birden çok mekân varsa (emsal hesabı çizgisi) yine oda değildir
        let coklu = n >= 4 && r.area >= 100; if (!coklu && n >= 2) { const al = []; for (const t of texts) { if (t.p.x < b.x0 || t.p.x > b.x1 || t.p.y < b.y0 || t.p.y > b.y1) continue; const v = alanDeg(t) || labelParts(t.text).area; if (v && v < 0.8 * r.area && v >= 1 && inPoly(t.p, r.pts)) al.push(v); } if (al.length >= 2 && al.reduce((q, v) => q + v, 0) <= 1.15 * r.area && (al.length >= 3 || al.reduce((q, v) => q + v, 0) >= 0.7 * r.area)) coklu = true; }
        if (n >= 6 || coklu) { rooms.splice(i, 1); nz++; } }
      if (nz) dbg('kat sınırı çizgisi atıldı: ' + nz);
    }
    dbg("if (mode === 'auto' || mode ==");
    if (mode === 'auto' || mode === 'face') {
      // oda sınırı çizgisi olmayan oda adları için duvar çizgilerinden yüzey bul
      let labels = nameTexts.filter(t => !rooms.some(r => inPoly(t.p, r.pts)));
      const namedPoly = mode === 'auto' && rooms.length >= 3 ? rooms.filter(r => { const b = bbox(r.pts); return nameTexts.some(t => t.p.x >= b.x0 && t.p.x <= b.x1 && t.p.y >= b.y0 && t.p.y <= b.y1 && inPoly(t.p, r.pts)); }).length : 0;
      const strongOut = labels.filter(isStrongLabel);
      if (mode === 'auto' && rooms.length >= 3 && namedPoly < rooms.length * 0.3 && strongOut.length >= Math.max(3, namedPoly)) {
        // kapalı şekillerin çoğu adsız (ör. ayrı çizilmiş NET ALAN/emsal krokisi): oda adları planın kendisinde, duvarlardan bul
        labels = strongOut;
      } else if (mode === 'auto' && rooms.length >= 3) {
        // yalnızca oda sınırı çizilmiş paftaların içindeki adlar (kesit/görünüşteki adlar değil)
        let boxes = clusterBoxes(rooms.map(r => bbox(r.pts)), 4).map(b => ({ x0: b.x0 - 1, y0: b.y0 - 1, x1: b.x1 + 1, y1: b.y1 + 1 }));
        // oda sınırı katmanı planın yalnız bir kısmına çizilmişse (ör. binanın bir kanadı) aynı planın geri kalanındaki adlar da sayılır:
        // oda sınırlarıyla kesişen çizim kümesinin (planın) tamamı
        inSectionView({ x: 1e15, y: 1e15 });
        if (viewBoxes && viewBoxes.length) {
          const ov = (a2, b2) => a2.x0 <= b2.x1 && a2.x1 >= b2.x0 && a2.y0 <= b2.y1 && a2.y1 >= b2.y0;
          const ext = viewBoxes.filter(v => v.x1 - v.x0 < 200 && v.y1 - v.y0 < 200 && boxes.some(b2 => ov(b2, v)));
          boxes = boxes.concat(ext.map(v => ({ x0: v.x0 - 0.5, y0: v.y0 - 0.5, x1: v.x1 + 0.5, y1: v.y1 + 0.5 })));
          // oda sınırı yalnız alan hesabı krokisinde çizilmiş olabilir: duvarlarla çizilmiş, içinde en az 3 güçlü oda adı
          // olan her kat planı kümesi de duvar çizgilerinden okunur
          const wq1 = getWallQuery();
          for (const v of viewBoxes) {
            if (v.x1 - v.x0 > 200 || v.y1 - v.y0 > 200 || v.x1 - v.x0 < 4 || v.y1 - v.y0 < 4) continue;
            const ls = labels.filter(t => isStrongLabel(t) && t.p.x >= v.x0 && t.p.x <= v.x1 && t.p.y >= v.y0 && t.p.y <= v.y1);
            // iki adlı küçük kat (çatı arası) da okunur: ikisinin de alanı yazılıysa
            const azAd = ls.length === 2 && ls.every(t => nameScore(t.text) >= 1 && texts.some(a => alanDeg(a) !== null && Math.hypot(a.p.x - t.p.x, a.p.y - t.p.y) < 1.2));
            if ((ls.length < 3 && !azAd) || !wq1) continue;
            const cev = ls.filter(t => wq1(t.p.x - 4, t.p.y - 4, t.p.x + 4, t.p.y + 4).length >= 6).length;
            if ((cev >= 3 || (azAd && cev === 2)) && cev >= ls.length * 0.5) boxes.push({ x0: v.x0 - 0.5, y0: v.y0 - 0.5, x1: v.x1 + 0.5, y1: v.y1 + 0.5 });
          }
        }
        labels = labels.filter(t => isStrongLabel(t) && boxes.some(b => t.p.x >= b.x0 && t.p.x <= b.x1 && t.p.y >= b.y0 && t.p.y <= b.y1));
      }
      // mahal numaralı etiketler (Z.K.-01, 1-02) yeterince varsa yalnızca onlar oda adıdır; "KOMBİ", "Bahçe ortak alandır" gibi notlar değil
      { const coded = labels.filter(t => { const lp = labelParts(t.text); if (lp.code && lp.name) return true; const n = norm(t.text.split('\n')[0]); return CODE_RX.test(n); });
        // mahal listesi tablosundaki numaralar sayılmaz: tabloda numaralar aynı satırda ya da sütunda birkaç yazı boyu arayla dizilir,
        // planda ise odalar arasında metrelerce mesafe vardır. Yalnız plandaki numaralı adlar varsa süzgeç uygulanır.
        const tableLike = t => { const hh = t.h || 0.2; return coded.some(o => o !== t && ((Math.abs(o.p.y - t.p.y) < hh * 0.6 && Math.abs(o.p.x - t.p.x) < hh * 8) || (Math.abs(o.p.x - t.p.x) < hh * 0.6 && Math.abs(o.p.y - t.p.y) < hh * 5))); };
        const wqC = getWallQuery();
        const inPlanC = t => !wqC || wqC(t.p.x - 6, t.p.y - 6, t.p.x + 6, t.p.y + 6).length >= 1;
        const sayi = t => /^\d+[.,]\d+\s*M?2?$/.test(norm(String(t.text).split('\n')[0]).trim()); // 13.80 gibi alan yazıları numara değildir
        const adSira = t => /^(HOL|ODA|WC|DUS|OFI|LAV|BAN|KAT)\s*[-.]\s*\d/.test(norm(String(t.text).split('\n')[0]).trim()); // "HOL-1", "ODA-2" mahal numarası değil, sıra numaralı oda adıdır: numarasız adları (MUTFAK, AÇIK OFİS, MERDİVEN) eletmez
        const codedReal = coded.filter(t => !sayi(t) && !tableLike(t) && !adSira(t));
        const codedPlan = codedReal.filter(inPlanC);
        if (codedPlan.length >= 3) { const cs = new Set(codedReal); const nearCode = t => texts.some(o => o !== t && CODE_RX.test(norm(o.text.trim())) && Math.hypot(o.p.x - t.p.x, o.p.y - t.p.y) <= Math.max(0.6, (t.h || 0.2) * 3)); labels = labels.filter(t => cs.has(t) || nearCode(t)); } }
      if (statikMi) labels = [];
      dbg('etiket ' + labels.length + ' / güçlü ' + labels.filter(isStrongLabel).length + ' / ad yazısı ' + nameTexts.length + ', kapalı çizgi oda ' + rooms.length);
      const wallNear = q => { const f = getWallQuery(); return !f || f(q.x - 12, q.y - 12, q.x + 12, q.y + 12).length >= 1; };
      const IZ = typeof process !== 'undefined' && process.env && process.env.MIZ ? process.env.MIZ.split(',').map(Number) : null; // ayıklama: MIZ=x,y noktasındaki etiketi izle
      if (IZ) for (const t of nameTexts) if (Math.hypot(t.p.x - IZ[0], t.p.y - IZ[1]) < 1.5) console.log('[iz] ad', JSON.stringify(t.text), 'etiket', labels.includes(t), 'güçlü', isStrongLabel(t));
      const adsizBolge = statikMi || (tesIp && tesIp[0] && tesIp[0].kesin) || opts.adsiz === false ? [] : planKumeleri();
      if (adsizBolge.length) dbg('adsız mekân aranacak plan ' + adsizBolge.length);
      if (labels.length || adsizBolge.length) {
        const zones = clusterBoxes(labels.map(t => ({ x0: t.p.x, y0: t.p.y, x1: t.p.x, y1: t.p.y })), 15).map(b => ({ x0: b.x0 - 15, y0: b.y0 - 15, x1: b.x1 + 15, y1: b.y1 + 15 }));
        const nEtiket = zones.length; // büyük salonların (fabrika, depo) duvarı addan 15 m'den uzakta olabilir: adı içeren görünüşün tamamı alınır
        inSectionView({ x: 1e15, y: 1e15 });
        for (const v of viewBoxes || []) { const w = v.x1 - v.x0, h = v.y1 - v.y0; if (Math.max(w, h) < 30 || Math.max(w, h) > 400) continue;
          if (labels.some(t => t.p.x > v.x0 && t.p.x < v.x1 && t.p.y > v.y0 && t.p.y < v.y1 && wallNear(t.p))) zones.push({ x0: v.x0 - 1, y0: v.y0 - 1, x1: v.x1 + 1, y1: v.y1 + 1 }); }
        // tek parça çizilmiş 25 m'den uzun duvar (fabrika, depo, otopark) görünüş kutusu vermez: hiç kutusu olmayan çizimde adın bölgesi o duvarın ucuna kadar genişler
        if (zones.length === nEtiket) { const uzun = []; for (const p of prims) { const r = roleOf(p.layer); if (r !== 'wall' || (p.t !== 'seg' && p.t !== 'poly')) continue; const P = p.t === 'seg' ? [p.a, p.b] : p.closed ? p.pts.concat([p.pts[0]]) : p.pts; for (let i = 0; i + 1 < P.length; i++) { const L = Math.hypot(P[i + 1].x - P[i].x, P[i + 1].y - P[i].y); if (L > 25 && L < 200) uzun.push(bbox([P[i], P[i + 1]])); } if (uzun.length > 400) break; }
          if (uzun.length && uzun.length <= 400) for (const z of zones.slice()) { const y = Object.assign({}, z); let n = 0; for (const u of uzun) if (u.x1 >= z.x0 && u.x0 <= z.x1 && u.y1 >= z.y0 && u.y0 <= z.y1) { y.x0 = Math.min(y.x0, u.x0 - 1); y.y0 = Math.min(y.y0, u.y0 - 1); y.x1 = Math.max(y.x1, u.x1 + 1); y.y1 = Math.max(y.y1, u.y1 + 1); n++; } if (n && y.x1 - y.x0 < 300 && y.y1 - y.y0 < 300) zones.push(y); } }
        for (const t of labels) { const A = alanDeg(t); if (!(A > 250 && A <= ALAN_MAX)) continue; const R = Math.min(220, Math.sqrt(A) * 1.3); if (!zones.some(z => z.x0 <= t.p.x - R && z.x1 >= t.p.x + R && z.y0 <= t.p.y - R && z.y1 >= t.p.y + R)) zones.push({ x0: t.p.x - R, y0: t.p.y - R, x1: t.p.x + R, y1: t.p.y + R }); } // yazılı alanı büyük hol
        for (const v of adsizBolge) zones.push({ x0: v.x0 - 1, y0: v.y0 - 1, x1: v.x1 + 1, y1: v.y1 + 1 });
        const inZ = (a, b2) => zones.some(z => Math.max(a.x, b2.x) >= z.x0 && Math.min(a.x, b2.x) <= z.x1 && Math.max(a.y, b2.y) >= z.y0 && Math.min(a.y, b2.y) <= z.y1);
        const segs = [], sivaP = [], sivaS = [], sivaA = [];
        const KANAT = pencereKanatlari(prims, roleOf); if (KANAT.size) dbg('açık pencere kanadı ve taşması ' + KANAT.size);
        let penSeg = false; const pushSeg = (a, b2, w) => { if (inZ(a, b2)) segs.push(w ? { a, b: b2, w: 1 } : penSeg ? { a, b: b2, pen: 1 } : { a, b: b2 }); };
        for (const p of prims) {
          const r = roleOf(p.layer);
          if (r !== 'wall' && r !== 'column' && r !== 'window' && r !== 'room' && !RX.plaster.test(norm(p.layer))) continue;
          if (isFurniture(p) || KANAT.has(p)) continue; // duvar katmanına konmuş eşya bloğu, açık pencere kanadı
          if (r === 'window' && !/PENCERE|WINDOW|PNC|CAMEKAN|VITRIN/.test(norm(p.layer))) continue; // doğrama detay katmanları değil
          const W = r === 'wall' || r === 'column'; penSeg = r === 'window';
          // odayı dolaşan kapalı sıva çizgisi sınır olarak duvar yüzüne taşınıp kullanılır (aşağıda); ham hâli duvarın 2-3 cm içinde sahte ince yüzey oluşturur
          if (RX.plaster.test(norm(p.layer)) && !W && r !== 'window' && r !== 'room' && p.t === 'poly' && p.pts.length >= 4 && (p.closed || Math.hypot(p.pts[0].x - p.pts[p.pts.length - 1].x, p.pts[0].y - p.pts[p.pts.length - 1].y) < 0.02) && inZ(p.pts[0], p.pts[1])) { sivaP.push(p); continue; }
          // açık çizilmiş sıva (kapılarda kopan çizgi): duvar yüzünün önünde gidiyorsa sınır değildir, oda kaba duvara kadar ölçülür
          if (!W && r !== 'window' && r !== 'room' && RX.plaster.test(norm(p.layer)) && (p.t === 'seg' || p.t === 'poly')) { const P = p.t === 'seg' ? [p.a, p.b] : p.closed ? p.pts.concat([p.pts[0]]) : p.pts; for (let i = 0; i + 1 < P.length; i++) if (inZ(P[i], P[i + 1])) sivaA.push({ a: P[i], b: P[i + 1] }); continue; }
          if (p.t === 'seg') pushSeg(p.a, p.b, W);
          else if (p.t === 'hatch') { if (W) p.loops.forEach(l => { if (l.length <= 64) for (let i = 0; i < l.length; i++) pushSeg(l[i], l[(i + 1) % l.length], W); }); }
          else if (p.pts && p.t !== 'text') {
            if (p.t === 'arc' && isDoorArc(p)) continue;
            const n = p.pts.length;
            for (let i = 0; i + 1 < n; i++) pushSeg(p.pts[i], p.pts[i + 1], W);
            if (p.closed || p.t === 'circle') pushSeg(p.pts[n - 1], p.pts[0], W);
          }
        }
        penSeg = false;
        if (sivaA.length) { const dv = segs.filter(q => q.w), dv0 = segs.slice(), K = MEK.sivaArtigi(sivaA, dv); segs.length = 0; for (const q of MEK.sivadanDuvara(dv0, sivaA, dv)) segs.push(q); for (const q of K) segs.push(q); dbg('açık sıva çizgisi ' + sivaA.length + ', duvar önünde olmayan parça ' + K.length); }
        // duvar katmanına çizilmiş boşluk çarpıları duvar sayılmaz
        const CARPI = MEK.carpilar(segs); if (CARPI.sil.size) { dbg('boşluk çarpısı ' + CARPI.merkez.length); for (let i = segs.length - 1; i >= 0; i--) if (CARPI.sil.has(i)) segs.splice(i, 1); }
        // çizim hatası küçük boşluklar: duvar çizgisinin ucu yarım duvar kalınlığından (en çok 12,5 cm) az bir farkla komşu çizgiye değmiyorsa kapatılır
        try { const dv = segs.filter(q => q.w); const kT = MEK.duvarKalinligi(dv, MEK.izgara(dv, 1)); for (const e of MEK.kucukBosluk(dv, Math.min(0.125, Math.max(0.05, kT / 2)))) { segs.push({ a: e.a, b: e.b, w: 1 }); KUCUK.push(e); } if (KUCUK.length) dbg('küçük boşluk ' + KUCUK.length); const cer0 = yaziCercevesi(), DZ = MEK.derzKapat(dv.filter(q => !cer0(q)), 0.115); for (const e of DZ) segs.push({ a: e.a, b: e.b, w: 1 }); if (DZ.length) dbg('derz ağzı ' + DZ.length); } catch (e) { asamaHatasi('küçük boşluk', e); }
        if (sivaP.length) { const dv = segs.filter(q => q.w), H = dv.length ? MEK.sivaHalkalari(sivaP.map(p => p.pts), dv) : { halka: [], dis: [] }, kul = new Set(H.halka.map(h => h.ham).concat(H.dis));
          for (const h of H.halka) { SIVAH.push(h); for (let i = 0, n = h.pts.length; i < n; i++) sivaS.push({ a: h.pts[i], b: h.pts[(i + 1) % n] }); }
          // duvar dibinde gitmeyen sıva çizgileri eskisi gibi sınır sayılır
          const kulK = new Set([...kul].map(P => P[0].x.toFixed(3) + ',' + P[0].y.toFixed(3) + ',' + P[1].x.toFixed(3) + ',' + P[1].y.toFixed(3)));
          for (const p of sivaP) { if (kulK.has(p.pts[0].x.toFixed(3) + ',' + p.pts[0].y.toFixed(3) + ',' + p.pts[1].x.toFixed(3) + ',' + p.pts[1].y.toFixed(3))) continue; const n = p.pts.length; for (let i = 0; i + 1 < n; i++) pushSeg(p.pts[i], p.pts[i + 1]); pushSeg(p.pts[n - 1], p.pts[0]); }
          dbg('sıva halkası ' + H.halka.length + ', dış sıva ' + H.dis.length + ', kullanılmayan ' + (sivaP.length - kul.size)); }
        // duvar çizgisi kopmadan üstüne çizilmiş pencereler: pencere sayılır, taşan denizlik ve kasa çizgileri oda sınırı olmaz
        try { const U = MEK.duvarUstuPencere(segs); let nU = 0;
          for (const w of U.liste) { if (windows.some(q => q.mid && Math.hypot(q.mid.x - w.mid.x, q.mid.y - w.mid.y) < Math.max(0.4, Math.min(q.w, w.w) * 0.45))) continue; windows.push({ w: w.w, mid: w.mid, layer: 'çizgi', src: 'duvar üstü' }); nU++; }
          for (let i = segs.length - 1; i >= 0; i--) if (U.sil.has(i)) segs.splice(i, 1);
          if (U.liste.length || U.sil.size) dbg('duvar üstüne çizilmiş pencere ' + U.liste.length + ' (yeni ' + nU + '), sınırdan çıkan çizgi ' + U.sil.size); } catch (e) { asamaHatasi('duvar üstü pencere', e); }
        let nWallSeg = segs.length;
        let bridgesE = [], bridgesAll = [];
        if (nWallSeg) {
          // açıklık kanıtı: duvar dışı katmanlardaki (pencere, kapı, cam, denizlik, katmansız) çizgiler; kesik/izdüşüm çizgileri değil
          const evid = { grid: new Map() }, evid2 = new Map(); // evid2: yalnız kapı, pencere, doğrama, cam katmanları
          const addE = (a, b2) => { if (!inZ(a, b2)) return; const kk = Math.floor((a.x + b2.x) / 2) + ',' + Math.floor((a.y + b2.y) / 2); let l = evid.grid.get(kk); if (!l) evid.grid.set(kk, l = []); const o = { a, b: b2, k: ac2 === 'door' || ac2 === 'cift', p: ac2 === true, m: ac2 === 'cift' }; l.push(o); if (ac2) { let m = evid2.get(kk); if (!m) evid2.set(kk, m = []); m.push(o); } }; let ac2 = false;
          for (const p of prims) {
            const r = roleOf(p.layer), nl = norm(p.layer);
            if (isFurniture(p) || r === 'wall' || r === 'column' || r === 'room' || r === 'stair' || r === 'ignore' || r === 'ignore_all' || RX.plaster.test(nl) || /IZDUSUM|KESIK|HIDDEN|GIZLI|DASH|AKS|OLCU|TEFRIS|MOBILYA|ESYA|FURN|BITKI|PEYZAJ|TARAMA|HATCH/.test(nl)) continue;
            ac2 = r === 'door' ? (/PENC|WINDOW/.test(nl) ? 'cift' : 'door') : r === 'window' || CAM_KAT.test(nl);
            if (p.t === 'seg') addE(p.a, p.b);
            else if (p.pts && (p.t === 'poly' || p.t === 'spline')) { const n = p.pts.length; for (let i = 0; i + 1 < n; i++) addE(p.pts[i], p.pts[i + 1]); if (p.closed) addE(p.pts[n - 1], p.pts[0]); }
          }
          const base = segs.slice(0, nWallSeg);
          bridgesE = bridgeOpenings(base, evid);
          bridgesAll = bridgeOpenings(base, null);
          // duvar uçlarından bulunan açıklıklar: karşısı duvar ucu ya da dik duvar olabilir. İçinde pencere/doğrama çizgisi ya da kapı kanadı
          // varsa kanıtlıdır; kanıtsız ve kapı genişliğindeyse yalnız "bütün açıklıklar kapalı" yorumunda kapatılır
          try {
            // baskın kalınlık oda yazılarının çevresindeki duvarlardan ölçülür: aynı dosyadaki detay ve kesit çizgileri ölçüyü bozmasın
            const dvr = base.filter(q => q.w); let yakin = null;
            { const g = new Set(); for (const t of labels) { if (!isStrongLabel(t)) continue; const a = Math.floor(t.p.x / 3), b = Math.floor(t.p.y / 3); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) g.add((a + i) + ',' + (b + j)); }
              if (g.size) yakin = dvr.filter(q => g.has(Math.floor((q.a.x + q.b.x) / 6) + ',' + Math.floor((q.a.y + q.b.y) / 6)) && Math.hypot(q.b.x - q.a.x, q.b.y - q.a.y) >= 0.6); }
            const kBase = yakin && yakin.length >= 12 ? yakin : base; duvarT = MEK.duvarKalinligi(kBase, MEK.izgara(kBase, 1));
            const var0 = (l, e) => l.some(o => (Math.hypot(o.a.x - e.a.x, o.a.y - e.a.y) < 0.03 && Math.hypot(o.b.x - e.b.x, o.b.y - e.b.y) < 0.03) || (Math.hypot(o.a.x - e.b.x, o.a.y - e.b.y) < 0.03 && Math.hypot(o.b.x - e.a.x, o.b.y - e.a.y) < 0.03));
            const dSorgu = MEK.izgara(base, 1);
            for (const o of MEK.acikliklar(base, 0.55, 6.5, duvarT, taranmis)) {
              o.kanit = MEK.aciklikKaniti(o, evid.grid, doors, evid2, base, dSorgu);
              const q = o.quad, e1 = { a: q[0], b: q[1] }, e2 = { a: q[3], b: q[2] };
              if (o.kanit.yay) { /* kapı yayı var: doorClosures kapatır */ } else if (o.kanit.pencere || o.kanit.kanat) { if (!var0(bridgesE, e1)) bridgesE.push(e1); if (!var0(bridgesE, e2)) bridgesE.push(e2); }
              if (o.w <= 1.3 || o.kanit.pencere || o.kanit.kanat) { if (!var0(bridgesAll, e1)) bridgesAll.push(e1); if (!var0(bridgesAll, e2)) bridgesAll.push(e2); }
              ACIK.push(o);
            }
            // aynı arama yalnız duvar çizgileriyle: duvar boşluğuna oturan pencere doğramasının çizgileri karşı duvar ucunu örtmesin
            if (dvr.length && dvr.length < base.length) { let nD = 0;
              for (const o of MEK.acikliklar(dvr, 0.4, 6.5, duvarT, taranmis)) { if (ACIK.some(q => Math.abs(q.ux * o.ux + q.uy * o.uy) > 0.9 && Math.hypot(q.mid.x - o.mid.x, q.mid.y - o.mid.y) < Math.max(0.2, o.w * 0.35) && (q.kanit.pencere || q.kanit.kanat || q.kanit.yay || Math.abs(-(q.mid.x - o.mid.x) * o.uy + (q.mid.y - o.mid.y) * o.ux) < Math.max(0.2, (o.depth + q.depth) / 2)))) continue; // yanındaki paralel duvarın kanıtsız boşluğu başka boşluktur
                o.kanit = MEK.aciklikKaniti(o, evid.grid, doors, evid2, base, dSorgu); if (!(o.kanit.penKat && o.kanit.pencere) && !o.kanit.kanat && !o.kanit.yay) continue;
                const q = o.quad; if (!o.kanit.yay) for (const e of [{ a: q[0], b: q[1] }, { a: q[3], b: q[2] }]) { if (!var0(bridgesE, e)) bridgesE.push(e); if (!var0(bridgesAll, e)) bridgesAll.push(e); }
                ACIK.push(o); nD++; }
              // boşluğu duvar yüzünden kapatılan pencerenin kendi çizgileri (denizlik, kasa taşması) artık oda sınırı değildir
              const kap = ACIK.filter(o => o.kanit.pencere && o.kanit.penKat && !o.kanit.yay && !o.kanit.kanat), kg = new Map();
              for (const o of kap) { const R = o.w / 2 + 0.6; for (let i = Math.floor((o.mid.x - R) / 2); i <= Math.floor((o.mid.x + R) / 2); i++) for (let j = Math.floor((o.mid.y - R) / 2); j <= Math.floor((o.mid.y + R) / 2); j++) { const k = i + ',' + j; (kg.get(k) || kg.set(k, []).get(k)).push(o); } }
              const ic = (o, p) => { const x = p.x - o.mid.x, y = p.y - o.mid.y; return Math.abs(x * o.ux + y * o.uy) <= o.w / 2 + 0.3 && Math.abs(-x * o.uy + y * o.ux) <= o.depth / 2 + 0.3; };
              let nP = 0; if (kap.length) for (let i = nWallSeg - 1; i >= 0; i--) { const q = segs[i]; if (!q.pen) continue; const l = kg.get(Math.floor((q.a.x + q.b.x) / 4) + ',' + Math.floor((q.a.y + q.b.y) / 4)); if (l && l.some(o => ic(o, q.a) && ic(o, q.b))) { segs.splice(i, 1); nWallSeg--; nP++; } }
              dbg('duvar çizgisinden pencere boşluğu ' + nD + ', sınırdan çıkarılan doğrama çizgisi ' + nP); }
            try { for (const o of MEK.dogramaBosluklari(dvr, evid.grid, duvarT)) DAR.push(o); } catch (e) { asamaHatasi('doğrama boşluğu', e); }
            for (const e of sivaS) { if (!var0(bridgesE, e)) bridgesE.push(e); if (!var0(bridgesAll, e)) bridgesAll.push(e); }
            { const kp = []; for (const l of evid2.values()) for (const e of l) if (e.k) kp.push(e);
              const SK = kp.length ? MEK.surguKapilar(kp, base, MEK.izgara(base, 1), doors) : []; let nS = 0;
              for (const o of SK) { if (ACIK.some(q => Math.hypot(q.mid.x - o.mid.x, q.mid.y - o.mid.y) < Math.max(0.3, o.w * 0.4))) continue; nS++; ACIK.push(o); bridgesE.push({ a: o.a, b: o.b }); bridgesAll.push({ a: o.a, b: o.b }); }
              if (nS) dbg('sürgülü kapı ' + nS); }
            if (typeof process !== 'undefined' && process.env && process.env.MACIK) for (const o of ACIK) console.log('AÇ', o.mid.x.toFixed(2), o.mid.y.toFixed(2), 'w', o.w.toFixed(2), 'd', o.depth.toFixed(2), o.karsi, 'kısa', o.kisa.toFixed(2), JSON.stringify({ yay: !!o.kanit.yay, pen: o.kanit.pencere, kanat: !!o.kanit.kanat, surgu: !!o.kanit.surgu }));
            dbg('duvar kalınlığı ' + duvarT.toFixed(3) + ', açıklık ' + ACIK.length + ' (pencere ' + ACIK.filter(o => o.kanit.pencere).length + ', kanat ' + ACIK.filter(o => o.kanit.kanat).length + ', yay ' + ACIK.filter(o => o.kanit.yay).length + ')');
          } catch (e) { asamaHatasi('açıklık', e); }
        }
        // pencere katmanı yoksa (ör. katmansız PDF): iki ucu da duvar çizgisi uçlarına oturan çizgiler
        // pencere/eşik çizgisidir, boşluğu kapatmak için alınır (mobilya ve tarama çizgileri duvar ucuna oturmaz)
        if (segs.length && !Object.values(roles).some(r => r === 'window')) {
          const G = 0.05, cellKey = (x, y) => Math.floor(x / G) + ',' + Math.floor(y / G);
          const ends = new Map();
          for (const sg of segs) for (const q of [sg.a, sg.b]) { const kk = cellKey(q.x, q.y); if (!ends.has(kk)) ends.set(kk, []); ends.get(kk).push(q); }
          const near = q => { const cx = Math.floor(q.x / G), cy = Math.floor(q.y / G); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = ends.get((cx + i) + ',' + (cy + j)); if (l) for (const e of l) if (Math.hypot(e.x - q.x, e.y - q.y) <= 0.03) return true; } return false; };
          const ek = [];
          const dene = (a, b2) => { const L = Math.hypot(b2.x - a.x, b2.y - a.y); if (L >= 0.3 && L <= 4 && near(a) && near(b2)) ek.push([a, b2]); };
          for (const p of prims) {
            if (roleOf(p.layer) !== 'auto' || p.t === 'text' || p.t === 'dim' || p.t === 'hatch' || p.t === 'circle' || p.t === 'arc') continue;
            if (p.t === 'seg') dene(p.a, p.b);
            else if (p.pts) { const n = p.pts.length; for (let i = 0; i + 1 < n; i++) dene(p.pts[i], p.pts[i + 1]); if (p.closed) dene(p.pts[n - 1], p.pts[0]); }
          }
          { const c = MEK.carpilar(ek.map(([a, b]) => ({ a, b }))).sil; ek.forEach(([a, b2], i) => { if (!c.has(i)) pushSeg(a, b2); }); }
        }
        // yazısı bölme duvarının üstüne taşmış oda adı: yazının (gerekirse altındaki mahal satırlarının) ortası esas alınır
        try { const dv = segs.slice(0, nWallSeg).filter(q => q.w), sq = MEK.izgara(dv, 1); const orta = l => { let x0 = 1e18, x1 = -1e18, y0 = 1e18, y1 = -1e18; for (const t of l) { const sat = String(t.text).split('\n'), h = Math.max(t.h || 0.1, 0.03), a = (t.rot || 0) * Math.PI / 180, W = Math.max(...sat.map(x => x.length)) * h * 0.72, H = sat.length > 1 ? h * 1.6 * (sat.length - 1) : 0; const k0 = t.mt ? 0.5 : t.al ? t.al[0] : 0, sX = -W * k0; for (const [u, v] of (t.mt ? [[sX, (h + H) / 2], [sX + W, (h + H) / 2], [sX, -(h + H) / 2], [sX + W, -(h + H) / 2]] : [[sX, h], [sX + W, h], [sX, -H], [sX + W, -H]])) { const x = t.p.x + u * Math.cos(a) - v * Math.sin(a), y = t.p.y + u * Math.sin(a) + v * Math.cos(a); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } } return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }; };
          // adın kendisi duvarın üstünde ya da öbür yanında kalmış, altındaki mahal satırları ("ALAN:14.40 m² / DÖŞEME: …") odanın içinde: ad o satırların odasınındır
          const mah = texts.filter(a => !a.rot && String(a.text).includes('\n') && /^(NET |BRUT )?ALANI?\s*[:=]/.test(norm(String(a.text).trim())));
          if (mah.length) for (const t of labels) { if (t.rot || nameScore(t.text) < 4 || KAYAN.includes(t)) continue; const h = Math.max(t.h || 0.1, 0.05); let en = null, eu = 0.35; for (const a of mah) { const dy = t.p.y - a.p.y; if (dy < 0 || dy > 6 * h) continue; const d = Math.max(0, Math.abs(a.p.x - t.p.x) - yaziYari(a)); if (d < eu) { eu = d; en = a; } } if (!en) continue;
            if (labels.some(o => o !== t && nameScore(o.text) >= 4 && o.p.y > en.p.y && Math.hypot(Math.max(0, Math.abs(en.p.x - o.p.x) - yaziYari(en)), o.p.y - en.p.y) < Math.hypot(eu, t.p.y - en.p.y) - 0.02)) continue;
            const f = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x), kes = [...sq(Math.min(t.p.x, en.p.x), Math.min(t.p.y, en.p.y), Math.max(t.p.x, en.p.x), Math.max(t.p.y, en.p.y))].some(i => { const s = dv[i]; return f(t.p, en.p, s.a) * f(t.p, en.p, s.b) < 0 && f(s.a, s.b, t.p) * f(s.a, s.b, en.p) < 0; });
            const yakD = (p, m) => [...sq(p.x - m, p.y - m, p.x + m, p.y + m)].some(i => distSeg(p, dv[i].a, dv[i].b) < m);
            if ((kes || yakD(t.p, 0.25)) && !yakD(en.p, 0.3) && !MEK.duvarIcinde(en.p, dv, sq, duvarT)) { t.p0 = t.p; t.p = { x: en.p.x, y: en.p.y }; KAYAN.push(t); } }
          for (const t of labels) { if (nameScore(t.text) < 4 || KAYAN.includes(t) || !MEK.duvarIcinde(t.p, dv, sq, duvarT)) continue; const h = Math.max(t.h || 0.1, 0.03);
            const alt = texts.filter(o => o !== t && Math.abs(o.p.x - t.p.x) < Math.max(0.35, h * 2.5) && t.p.y - o.p.y > 0 && t.p.y - o.p.y < h * 9 && (o.h || 0.1) <= h * 1.2 && nameScore(o.text) < 4);
            const y = [orta([t]), alt.length ? orta([t].concat(alt)) : null].find(q => q && !MEK.duvarIcinde(q, dv, sq, duvarT)); if (y) { t.p0 = t.p; t.p = y; KAYAN.push(t); } }
          if (KAYAN.length) dbg('duvar üstüne taşmış oda adı ' + KAYAN.length); } catch (e) { asamaHatasi('etiket kaydırma', e); }
        // plan bir blok sınırında kesilmişse duvar uçlarının dayandığı çizgi de sınırdır
        try { const uz = []; for (const p of prims) { const r = roleOf(p.layer); if (r === 'wall' || r === 'column' || p.t !== 'seg' && p.t !== 'poly' || /AKS|AXIS|OLCU|^DIM|GRID|LOGO/.test(norm(p.layer))) continue; const P = p.t === 'seg' ? [p.a, p.b] : p.pts; if (P.length > 40) continue; for (let i = 0; i + 1 < P.length; i++) if (Math.abs(P[i + 1].x - P[i].x) + Math.abs(P[i + 1].y - P[i].y) >= 5 && inZ(P[i], P[i + 1])) uz.push({ a: P[i], b: P[i + 1] }); }
          const K = uz.length ? MEK.kesimCizgisi(segs.slice(0, nWallSeg).filter(q => q.w), uz) : []; for (const e of K) { segs.push({ a: e.a, b: e.b }); KESIM.push(e); } if (K.length) dbg('kesim çizgisi ' + K.map(e => e.a.x.toFixed(1) + ',' + e.a.y.toFixed(1) + ' ' + e.uc + ' uç').join(' | ')); } catch (e) { asamaHatasi('kesim çizgisi', e); }
        // kapı boşluklarını kapat: menteşeden iki uca kiriş, uçları duvar köşesine uzatılmış
        const DGM = (() => { const S = []; for (const p of prims) { const r = roleOf(p.layer); if ((r !== 'window' && r !== 'door') || (p.t !== 'seg' && p.t !== 'poly')) continue; const P = p.t === 'seg' ? [p.a, p.b] : p.pts; if (P.length > 30) continue; const n = P.length; for (let i = 0; i < (p.closed ? n : n - 1); i++) { const a = P[i], b = P[(i + 1) % n], L = Math.hypot(b.x - a.x, b.y - a.y); if (L >= 0.12 && L <= 4) S.push({ a, b }); } } return S.length ? { S, at: MEK.izgara(S, 1) } : null; })();
        const doorSegs = doorClosures(doors, segs.slice(0, nWallSeg), duvarT, DGM);
        for (const sg of doorSegs) if (inZ(sg[0], sg[1])) segs.push({ a: sg[0], b: sg[1], door: sg.door });
        if (nWallSeg) try { const T5 = Date.now(), cer = yaziCercevesi(), D = darGecit(segs.slice(0, nWallSeg).filter(q => q.w && !cer(q)).concat(segs.slice(nWallSeg), bridgesE), 0.125); for (const e of D) segs.push({ a: e.a, b: e.b, dar: 1 }); if (D.length) dbg('dar geçit ' + D.length + ', ' + (Date.now() - T5) + ' ms'); } catch (e) { asamaHatasi('dar geçit', e); }
        if (!segs.length && !rooms.length) warnings.push('Oda sınırı katmanı ya da duvar çizgisi bulunamadı. Aşağıdaki katman tablosundan odaları içeren katmanı "Oda sınırı" ya da "Duvar" yapın.');
        // betonarme projede oda aranmaz: yüz binlerce donatı ve kesit çizgisi oda, kapı ve pencere sanılır (mimaride böyle bir sınır yoktur)
        if ((statikMi || kalip.n >= 100) && segs.length > 250000) segs.length = 0;
        if (segs.length) {
          const lens = segs.map(s2 => Math.hypot(s2.b.x - s2.a.x, s2.b.y - s2.a.y)).sort((a, b2) => a - b2);
          const cell = Math.min(2, Math.max(0.25, lens[Math.floor(lens.length * 0.5)] || 1));
          // üç yorum: açıklıklar kapatılmadan, yalnızca pencere/kapı çizgisi olan açıklıklar kapatılarak, bütün karşılıklı duvar uçları kapatılarak.
          // Her oda adı için, kendi alan yazısına en yakın (yoksa başka oda adı içermeyen) yüzey seçilir.
          const variants = [], onSeg = {};
          const addV = (extra, pri) => { const sg = extra.length ? segs.concat(extra.map(e => ({ a: e.a, b: e.b }))) : segs; variants.push({ pri, res: facesFromSegments(sg, { tol: 0.005, gap: 0.05, cell, on: { n: segs.length, K: onSeg } }) }); };
          addV(bridgesE, 0);
          if (bridgesAll.length > bridgesE.length) addV(bridgesAll, 1);
          if (bridgesE.length) addV([], 2);
          if (typeof process !== "undefined" && process.env.MDEBUG) { console.log("face segs", segs.length, "labels", labels.length, "cell", cell, "bridges", bridgesE.length, bridgesAll.length); }
          const areaTs = texts.filter(t => alanDeg(t) !== null);
          const laCache = new Map();
          const labelArea = t => { let v = laCache.get(t); if (v === undefined) laCache.set(t, v = labelArea0(t)); return v; };
          // aynı ad iki kez yazılıysa tek mekânın yinelenen etiketi sayılır; ikisinin yazılı alanı farklıysa ayrı iki mekândır (iki YATAK ODASI, 12,5 ve 14,2 m²)
          const ayniAd = (a, b) => { if (norm(a.text) !== norm(b.text)) return false; const u = labelArea(a), v = labelArea(b); return !(u && v && Math.abs(u - v) > 0.03 * Math.max(u, v)); };
          const labelArea0 = t => {
            const lp = labelParts(t.text); if (lp.area) return lp.area;
            let best = null, bd = Math.max(1.2, (t.h || 0.2) * 6);
            for (const a of areaTs) { if (a === t) continue; const d = Math.hypot(a.p.x - t.p.x, a.p.y - t.p.y); if (d >= bd) continue; const letters = (a.text.match(/[A-Za-zÇĞİÖŞÜçğıöşü]/g) || []).length; if (letters > 6) continue; bd = d; best = a; }
            if (best) return alanDeg(best);
            // çok satırlı mahal yazısı ("ALAN:14.40 m² / DÖŞEME: … / TAVAN: …"): ilk satırı alandır; uzaklık yazının ortasına değil kutusuna ölçülür, yazı en yakınındaki adındır
            const kutuUz = (a, o) => Math.hypot(Math.max(0, Math.abs(a.p.x - o.p.x) - yaziYari(a)), a.p.y - o.p.y);
            let en = null, eu = Math.max(0.6, (t.h || 0.1) * 5); for (const a of areaTs) { if (a === t || a.rot || t.rot || !/^(NET |BRUT )?ALANI?\s*[:=]/.test(norm(String(a.text).trim()))) continue; const d = kutuUz(a, t); if (d < eu && a.p.y < (t.p0 || t.p).y + 0.05) { eu = d; en = a; } }
            if (!en || labels.some(o => o !== t && nameScore(o.text) >= 1.4 && kutuUz(en, o) < eu - 0.02)) return null; const v = areaTextValue(String(en.text).split('\n')[0]); return v;
          };
          const inside = (f, t) => { const b = f.bb || (f.bb = bbox(f.pts)); return t.p.x >= b.x0 && t.p.x <= b.x1 && t.p.y >= b.y0 && t.p.y <= b.y1 && inPoly(t.p, f.pts); };
          // yüzeyler 2 m'lik ızgaraya konur, her etiketin en küçük yüzeyi bir kez aranır (yüzlerce etiketli çizimde süreyi belirleyen buydu)
          const yuzIzg = res => { if (res.izg) return res.izg; const g = new Map(); res.enk = new Map();
            for (const f of res.faces) { if (f.area < 0.8 || f.area > ALAN_MAX) continue; const b = f.bb || (f.bb = bbox(f.pts)); for (let i = Math.floor(b.x0 / 2); i <= Math.floor(b.x1 / 2); i++) for (let j = Math.floor(b.y0 / 2); j <= Math.floor(b.y1 / 2); j++) { const kk = i + ',' + j; let l = g.get(kk); if (!l) g.set(kk, l = []); l.push(f); } }
            for (const l of g.values()) l.sort((u, v) => u.area - v.area); return (res.izg = g); };
          const smallestAt = (res, t) => { const g = yuzIzg(res); if (res.enk.has(t)) return res.enk.get(t); let best = null; for (const f of g.get(Math.floor(t.p.x / 2) + ',' + Math.floor(t.p.y / 2)) || []) if (inside(f, t)) { best = f; break; } res.enk.set(t, best); return best; };
          // odadaki eşyanın adı (çamaşır makinesi, vestiyer, ayakkabılık) ikinci bir oda adı gibi yüzey bölmesin
          { const esya = labels.filter(t => ESYA_AD.test(norm(String(t.text).split('\n')[0]).trim())), at = new Set();
            for (const t of esya) { const f = variants.map(v => smallestAt(v.res, t)).filter(Boolean).sort((a, b) => b.area - a.area).find(f => f.area < 200 && labels.some(o => !esya.includes(o) && nameScore(o.text) >= 4 && inside(f, o))); if (f) { at.add(t); ESYA.push(t); } }
            if (at.size) { labels = labels.filter(t => !at.has(t)); dbg('odanın içindeki eşya adı ' + at.size); } }
          const etIzg = new Map(); for (const t of labels) { const kk = Math.floor(t.p.x / 5) + ',' + Math.floor(t.p.y / 5); let l = etIzg.get(kk); if (!l) etIzg.set(kk, l = []); l.push(t); }
          const etIc = f => { if (f._et) return f._et; const b = f.bb || (f.bb = bbox(f.pts)), out = []; for (let i = Math.floor(b.x0 / 5); i <= Math.floor(b.x1 / 5); i++) for (let j = Math.floor(b.y0 / 5); j <= Math.floor(b.y1 / 5); j++) for (const t of etIzg.get(i + ',' + j) || []) if (inside(f, t)) out.push(t); return (f._et = out); };
          const named = new Map();
          let alanTab = null; const ayniAlan = la => { if (!alanTab) { alanTab = new Map(); for (const o of labels) { const lo = labelArea(o); if (!lo) continue; const kk = Math.round(lo * 50); if (!alanTab.has(kk)) alanTab.set(kk, []); alanTab.get(kk).push(o); } } const k0 = Math.round(la * 50); return [].concat(alanTab.get(k0 - 1) || [], alanTab.get(k0) || [], alanTab.get(k0 + 1) || []); };
          const thrQ = (doorSegs.thresholds || []).map(t => ({ x: t.quad.reduce((a, q) => a + q.x, 0) / 4, y: t.quad.reduce((a, q) => a + q.y, 0) / 4 }));
          // cam bölme, doğrama ve bölme duvar katmanları da sınır sayılırsa (ofis, büro bölmeleri): yalnız bir yüzeyde birden çok oda adı
          // kalan, yüzeyi bulunamayan ya da alan yazısı tutmayan yerlerde denenir
          { const kut = [];
            const kutuR = (t, la) => { const R = la ? Math.min(200, Math.sqrt(la) * 1.8 + 4) : 8; return { x0: t.p.x - R, y0: t.p.y - R, x1: t.p.x + R, y1: t.p.y + R }; };
            for (const t of labels) { let e = Infinity, bf = null, bo = Infinity; const la = labelArea(t);
              for (const v of variants) { const f = smallestAt(v.res, t); if (!f) continue; const o = etIc(f).filter(q => q !== t && !ayniAd(q, t)).length, er = la ? Math.abs(f.area - la) / la : 0; if (o < bo || (o === bo && er < e)) { bo = o; e = er; bf = f; } }
              if (bf && bo === 0 && e <= 0.03) continue;
              const b = bf ? bf.bb || bbox(bf.pts) : kutuR(t, la); kut.push({ x0: b.x0 - 0.6, y0: b.y0 - 0.6, x1: b.x1 + 0.6, y1: b.y1 + 0.6, dar: bf ? kutuR(t, la) : b, e: Math.max(b.x1 - b.x0, b.y1 - b.y0) }); }
            const uniq = []; for (const b of kut) if (!uniq.some(u => u.x0 <= b.x0 && u.y0 <= b.y0 && u.x1 >= b.x1 && u.y1 >= b.y1)) uniq.push(b);
            const inK = (a, c) => { const x0 = Math.min(a.x, c.x), x1 = Math.max(a.x, c.x), y0 = Math.min(a.y, c.y), y1 = Math.max(a.y, c.y); return uniq.some(u => x1 >= u.x0 && x0 <= u.x1 && y1 >= u.y0 && y0 <= u.y1); };
            const cam = [], uy = new Map();
            if (uniq.length) for (const p of prims) { const r = roleOf(p.layer); if ((r !== 'auto' && r !== 'window' && r !== 'door') || p.t === 'text' || p.t === 'hatch' || p.t === 'dim' || p.t === 'arc' || p.t === 'circle' || isFurniture(p)) continue;
              // geniş kapıların (garaj, sürgülü, sanayi kapısı) duvar boyunca giden kanat çizgisi boşluğu kapatır
              if (r === 'door') { const kp = (a, b) => { if (Math.hypot(b.x - a.x, b.y - a.y) >= 1.4 && inZ(a, b) && inK(a, b)) cam.push({ a, b }); }; if (p.t === 'seg') kp(p.a, p.b); else if (p.pts && p.pts.length < 40) { for (let i = 0; i + 1 < p.pts.length; i++) kp(p.pts[i], p.pts[i + 1]); if (p.closed) kp(p.pts[p.pts.length - 1], p.pts[0]); } continue; }
              let ok = uy.get(p.layer); if (ok === undefined) { const nl = norm(p.layer); uy.set(p.layer, ok = (r === 'window' || CAM_KAT.test(nl)) && !/IZDUSUM|KESIK|HIDDEN|TARAMA|POZ|YAZI|OLCU/.test(nl)); } if (!ok) continue;
              if (p.t === 'seg') { if (inZ(p.a, p.b) && inK(p.a, p.b)) cam.push({ a: p.a, b: p.b }); }
              else if (p.pts && p.pts.length < 40) { const n = p.pts.length; for (let i = 0; i + 1 < n; i++) if (inZ(p.pts[i], p.pts[i + 1]) && inK(p.pts[i], p.pts[i + 1])) cam.push({ a: p.pts[i], b: p.pts[i + 1] }); if (p.closed && inZ(p.pts[n - 1], p.pts[0]) && inK(p.pts[n - 1], p.pts[0])) cam.push({ a: p.pts[n - 1], b: p.pts[0] }); } }
            if (sivaA.length && cam.length) { const u = MEK.sivadanDuvara(cam, sivaA, segs.filter(q => q.w)); cam.length = 0; for (const q of u) cam.push(q); }
            dbg('cam bölme: ' + uniq.length + ' bölge, ' + cam.length + ' çizgi');
            if (cam.length && cam.length < 1500000) { const yz = [];
              // bölgeler kümelenir, her küme ayrı çözülür: çok paftalı büyük dosyada da cam bölmeler atlanmaz
              // küme bir seferde çözülemeyecek kadar kalabalıksa (balkon adı, pafta çerçevesiyle bina arasındaki yüzeye düşer ve bütün paftalar tek küme olur)
              // her ad yalnız kendi çevresinde aranır
              const kare = K => { const M = new Map(); for (const b of K) { const q = Math.floor((b.x0 + b.x1) / 60) + ',' + Math.floor((b.y0 + b.y1) / 60); let g = M.get(q); if (!g) M.set(q, g = { members: [], x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 }); g.members.push(K.indexOf(b)); g.x0 = Math.min(g.x0, b.x0); g.y0 = Math.min(g.y0, b.y0); g.x1 = Math.max(g.x1, b.x1); g.y1 = Math.max(g.y1, b.y1); } return [...M.values()]; };
              const coz = (kutular, son) => { for (const g of son ? kare(kutular) : clusterBoxes(kutular, 0.5)) { const us = g.members.map(i => kutular[i]), inG = (a, c) => { const x0 = Math.min(a.x, c.x), x1 = Math.max(a.x, c.x), y0 = Math.min(a.y, c.y), y1 = Math.max(a.y, c.y); return x1 >= g.x0 && x0 <= g.x1 && y1 >= g.y0 && y0 <= g.y1 && us.some(u => x1 >= u.x0 && x0 <= u.x1 && y1 >= u.y0 && y0 <= u.y1); };
                const camG = cam.filter(q => inG(q.a, q.b)); if (!camG.length) continue; const duv = []; for (let i = 0; i < nWallSeg; i++) if (inG(segs[i].a, segs[i].b)) duv.push(segs[i]); if (!son && duv.length + camG.length > 90000) { const ic = kut.filter(b => us.some(u => b.x0 >= u.x0 - 1e-6 && b.x1 <= u.x1 + 1e-6 && b.y0 >= u.y0 - 1e-6 && b.y1 <= u.y1 + 1e-6)).map(b => b.e > 40 ? b.dar : b), ky = [];
                  for (const b of ic) if (!ky.some(u => u.x0 <= b.x0 && u.y0 <= b.y0 && u.x1 >= b.x1 && u.y1 >= b.y1)) ky.push(b); dbg('cam bölme: kalabalık küme ' + (duv.length + camG.length) + ' çizgi, ' + ky.length + ' ad çevresine bölündü'); coz(ky, true); continue; }
                const ek = duv.concat(camG, bridgesE.filter(e => inG(e.a, e.b)).map(e => ({ a: e.a, b: e.b })));
                for (const sg of doorClosures(doors.filter(d => d.mid && us.some(u => d.mid.x > u.x0 && d.mid.x < u.x1 && d.mid.y > u.y0 && d.mid.y < u.y1)), duv.concat(camG), duvarT, DGM)) if (inZ(sg[0], sg[1])) ek.push({ a: sg[0], b: sg[1] });
                // ad çevresinde çözülen yerde kutudan taşan yüzeyin dışarıda kalan duvarı eksik olabilir: alınmaz
                for (const f of facesFromSegments(ek, { tol: 0.005, gap: 0.05, cell: 0.5 }).faces) { if (son) { const b = f.bb || (f.bb = bbox(f.pts)); if (!us.some(u => b.x0 >= u.x0 - 0.3 && b.x1 <= u.x1 + 0.3 && b.y0 >= u.y0 - 0.3 && b.y1 <= u.y1 + 0.3)) continue; } yz.push(f); } } };
              coz(uniq, false);
              if (yz.length) variants.push({ pri: 3, res: { faces: yz } });
              dbg('cam bölme bitti, yüzey ' + yz.length);
            } }
          // yüzeyin içindeki ayrı mekân adlarının yazılı alanları toplamı (iki ve daha çok güçlü ad, hepsinin alanı yazılı)
          const alanTop = f => { if (f._top !== undefined) return f._top; const l = etIc(f).filter(o => nameScore(o.text) >= 4), g = []; for (const o of l) { const v = labelArea(o); if (!v) return (f._top = null); if (!g.some(q => q.ad === norm(o.text) && Math.abs(q.v - v) < 0.006)) g.push({ ad: norm(o.text), v }); } return (f._top = g.length >= 2 ? g.reduce((q, x) => q + x.v, 0) : null); };
          const buyukte = []; // yazılı alanından çok büyük yüzeye düşen adlar: önce kendi çevrelerinde aranır, bulunamazsa eski kurala döner
          const yuzSec = (t, zorla) => { for (const _ of [0]) {
            let la = labelArea(t);
            const cands = [];
            for (const v of variants) { const f = smallestAt(v.res, t); if (f) cands.push({ f, pri: v.pri, others: etIc(f).filter(o => o !== t && !ayniAd(o, t)).length, top: la ? alanTop(f) : null }); }
            if (IZ && Math.hypot(t.p.x - IZ[0], t.p.y - IZ[1]) < 1.5) console.log('[iz] yüzey', JSON.stringify(t.text), 'yazı', la, cands.map(c => c.pri + ':' + c.f.area.toFixed(2) + ' başka ' + c.others).join(' | '));
            if (!cands.length) continue;
            // alan yazısı hiçbir yorumla %8 içinde tutmuyorsa yazı güvenilmez (başka odadan kopyalanmış, eski): seçimde kullanılmaz
            // birbirine açık iki mekânın (mutfak ile kiler) ortak yüzeyi: yazılı alanların toplamını %1 içinde tutuyorsa doğru yüzeydir, sonra yazılı alanlara göre bölünür
            // (bütün daireyi içine alan yüzey de toplamı tutar; daha az adla yazılı toplama %8'den yakın bir yüzey varsa büyüğü alınmaz)
            const topUy = la ? cands.filter(c => c.top && Math.abs(c.f.area - c.top) / c.top <= 0.01 && !cands.some(o => o.others < c.others && o.top && Math.abs(o.f.area - o.top) / o.top <= 0.08)).sort((x, y) => Math.abs(x.f.area - x.top) / x.top - Math.abs(y.f.area - y.top) / y.top)[0] : null;
            if (topUy && Math.min(...cands.map(c => Math.abs(c.f.area - la) / la)) > 0.02) { if (!named.has(topUy.f)) { let k0 = topUy.f; for (const f of named.keys()) if (Math.abs(f.area - k0.area) < 0.01 * k0.area && inPoly(interiorPoint(k0.pts), f.pts)) { k0 = f; break; } if (!named.has(k0)) named.set(k0, []); named.get(k0).push(t); } else named.get(topUy.f).push(t); continue; }
            // en küçük yüzey bile yazılı alanın 6 katından büyükse (teras yazısı bahçe yüzeyine düşmüş) bu yüzey o mekân değildir: aşağıda kendi çevresinde aranır
            { const k = la ? Math.min(...cands.map(c => c.f.area)) : 0; if (!zorla && la && k > 6 * la && k - la > 25) { buyukte.push(t); continue; } }
            if (la && Math.min(...cands.map(c => Math.abs(c.f.area - la) / la)) > 0.08) la = null;
            // aynı alan yazısı başka bir odada da var ve orada %1 içinde tutuyorsa, burada tutmuyorsa yazı oradan kopyalanmıştır
            if (la && Math.min(...cands.map(c => Math.abs(c.f.area - la) / la)) > 0.01 && ayniAlan(la).some(o => { if (o === t) return false; const lo = labelArea(o); if (!lo || Math.abs(lo - la) > 0.006) return false;
              return variants.some(v => { const f = smallestAt(v.res, o); return f && !inside(f, t) && Math.abs(f.area - lo) / lo <= 0.01; }); })) la = null;
            const minOthers = Math.min(...cands.map(c => c.others));
            const ok = cands.filter(c => c.others === minOthers);
            const err = c => la ? Math.abs(c.f.area - la) / la : 0;
            // alan yazısı varsa: alana yakınlık esas, başka oda adı içermek cezalı; yoksa başka oda adı içermeyen yüzey
            const pool = la ? cands : ok;
            const sc = c => la ? err(c) + (err(c) < 0.005 ? 0.1 : 0.25) * c.others : 0; // yazılı alanı binde beş içinde tutan yüzeyde öbür yazılar (şaft adı, kot) az sayılır
            // aynı yüzeyin farklı yorumlardaki alanı milyonda bir oynar; bu oynama sırayı belirlemesin diye puan binde bire yuvarlanır (birbirinin aynısı iki katta farklı sonuç çıkıyordu)
            const sy = c => Math.round(sc(c) * 1000);
            pool.sort((x, y) => (sy(x) - sy(y)) || (x.pri - y.pri));
            let best = pool[0].f;
            // seçilen yüzey bir kapı eşiğini içine alıyorsa ve eşiksiz bir yorum da varsa: yazı ancak çok iyi tutuyorsa (eşiksizi %2'den kötü, eşiklisi %0,5 içinde) eşikli alınır
            // aynı ilke pencere/kapı boşluğu kapatılmamış yorum için de geçerli: boşluk kapatılmış, daha küçük yüzey varsa o esas alınır
            if (la) { const thrIn = f => thrQ.filter(q => inside(f, { p: q })).length, b0 = pool[0], tb = thrIn(b0.f);
              const alt = pool.filter(c => c !== b0 && c.others === b0.others && c.f.area < b0.f.area * 0.997 && (thrIn(c.f) < tb || c.pri < b0.pri)).sort((x, y) => sc(x) - sc(y))[0];
              // eşik ya da boşluk payı alanın küçük bir bölümüdür: yazılı alana yakın yüzey bırakılıp yarısı alınmaz
              if (alt && !(err(b0) < 0.005 && err(alt) > 0.02) && !(err(alt) > 0.2 && err(alt) > 2 * err(b0))) best = alt.f; }
            if (rooms.some(r => inPoly(interiorPoint(best.pts), r.pts) && Math.abs(r.area - best.area) < 0.05 * best.area)) continue;
            // aynı alanı kaplayan (başka yorumdan gelen) yüzey zaten seçildiyse onu kullan
            let key = best;
            for (const f of named.keys()) if (Math.abs(f.area - best.area) < 0.01 * best.area && inPoly(interiorPoint(best.pts), f.pts)) { key = f; break; }
            if (!named.has(key)) named.set(key, []); named.get(key).push(t);
          } };
          for (const t of labels) yuzSec(t, false);
          // seçilen yüzeyler üst üste biniyorsa (biri ötekini içine alıyorsa) büyük olanı at
          const keys = [...named.keys()];
          for (const f of keys) for (const g of keys) if (f !== g && named.has(f) && named.has(g) && g.area > f.area * 1.05 && inPoly(interiorPoint(f.pts), g.pts)) {
            const gl = named.get(g), rest = gl.filter(t => !inside(f, t));
            // büyük yüzey bir adın yazılı alanını tam tutuyor, içindeki küçük yüzeyi yalnız not ya da cihaz yazısı seçmişse küçük olan düşer
            if (!rest.length && gl.some(t => { const v = labelArea(t); return v && Math.abs(g.area - v) / v < 0.005; }) && !named.get(f).some(t => nameScore(t.text) >= 4 || (labelArea(t) && Math.abs(f.area - labelArea(t)) / labelArea(t) < 0.02))) { gl.push(...named.get(f)); named.delete(f); continue; }
            if (rest.length) named.set(g, rest); else named.delete(g);
          }
          let auxAllC = null;
          const getAux = () => {
            if (auxAllC) return auxAllC;
            const out = [];
            for (const p of prims) {
              if (p.t === 'text' || p.t === 'dim' || p.t === 'hatch' || (p.t === 'arc' && isDoorArc(p))) continue;
              const r = roleOf(p.layer); if (r === 'wall' || r === 'column' || r === 'room' || r === 'ignore' || r === 'ignore_all' || isFurniture(p)) continue;
              const nl = norm(p.layer); if (RX.plaster.test(nl) || /OLCU|AKS|DIM|GRID|YAZI|TEXT|TEFRIS|MOBILYA|ESYA|FURN|TARAMA|HATCH|KOT|BITKI|PEYZAJ/.test(nl)) continue;
              const L0 = p.layer;
              if (p.t === 'seg') { if (inZ(p.a, p.b)) out.push({ a: p.a, b: p.b, L: L0 }); }
              else if (p.pts) { const n = p.pts.length; for (let i = 0; i + 1 < n; i++) if (inZ(p.pts[i], p.pts[i + 1])) out.push({ a: p.pts[i], b: p.pts[i + 1], L: L0 }); if ((p.closed || p.t === 'circle') && inZ(p.pts[n - 1], p.pts[0])) out.push({ a: p.pts[n - 1], b: p.pts[0], L: L0 }); }
            }
            return (auxAllC = sivaA.length ? MEK.sivadanDuvara(out, sivaA, segs.filter(q => q.w)) : out);
          };
          // 2. geçiş: duvar çizgileriyle kapanmayan (balkon, teras, merdiven boşluğu gibi) adlar için çevredeki yardımcı çizgileri
          // (parapet, döşeme kenarı, korkuluk, kesik çizgi) de katıp yerel olarak yeniden dene; alan yazısına %10 içinde uyan yüzey alınır.
          {
            const faced = t => [...named.values()].some(l => l.includes(t));
            const miss = labels.filter(t => !faced(t) && labelArea(t));
            if (miss.length) {
              const auxAll = tekil(getAux());
              const allS = tekil(segs.concat(bridgesE.map(e => ({ a: e.a, b: e.b, kop: 1 })), doorSegs.yan.filter(e => inZ(e.a, e.b))));
              const namedFaces = () => [...named.keys()], T2 = Date.now(); let n2 = 0;
              dbg('yüzeysiz alanlı etiket ' + miss.length);
              // güçlü adlar önce; alan hesabı tablosundaki satırlar (çevresinde duvar yok) denenmez
              miss.sort((a, b) => (isStrongLabel(b) ? 1 : 0) - (isStrongLabel(a) ? 1 : 0));
              const wq2 = getWallQuery(), allK = ucKova(allS), auxK = ucKova(auxAll);
              let kc = null; const kapaliCizgi = () => kc || (kc = prims.filter(q => q.t === 'poly' && q.pts.length >= 4 && !isFurniture(q) && (q.closed || Math.hypot(q.pts[0].x - q.pts[q.pts.length - 1].x, q.pts[0].y - q.pts[q.pts.length - 1].y) < 0.02)).map(p => ({ p, A: Math.abs(polyArea(p.pts)), b: bbox(p.pts) })).filter(q => q.A >= 1));
              for (const t of miss) {
                
                // projeyi çizenin kendi alan çizgisi (hangi katmanda olursa olsun): yazıyı içine alan ve yazılı alanı binde beş içinde tutan kapalı çizgi
                if (labelArea(t) <= ALAN_MAX) { const w = labelArea(t); let en = null, ee = 0.005;
                  for (const q of kapaliCizgi()) { const e = Math.abs(q.A - w) / w; if (e >= ee || t.p.x < q.b.x0 || t.p.x > q.b.x1 || t.p.y < q.b.y0 || t.p.y > q.b.y1 || !inPoly(t.p, q.p.pts)) continue; en = q; ee = e; }
                  if (en && !namedFaces().some(g => inPoly(interiorPoint(g.pts), en.p.pts) || inPoly(interiorPoint(en.p.pts), g.pts))) { const pts = cleanPoly(en.p.pts); named.set({ pts: polyArea(pts) < 0 ? pts.slice().reverse() : pts, area: en.A, bb: en.b, refined: `projedeki alan çizgisinden (${en.p.layer} katmanı), yazılı alanı tutuyor`, alanCizgisi: true }, [t]); n2++; continue; } }
                if (labelArea(t) > ALAN_MAX || (wq2 && wq2(t.p.x - 5, t.p.y - 5, t.p.x + 5, t.p.y + 5).length < 4)) continue; n2++;
                const la = labelArea(t), R = Math.sqrt(la) * 2 + 1.5;
                const box = { x0: t.p.x - R, x1: t.p.x + R, y0: t.p.y - R, y1: t.p.y + R };
                const base2 = allK(box), auxL = auxK(box);
                
                // yardımcı katmanları tek tek ve hep birlikte dene (paralel parapet/denizlik çizgileri alanı gereksiz böler)
                const layersHere = [...new Set(auxL.map(q => q.L))];
                const sets = layersHere.length > 1 ? layersHere.map(Ln => auxL.filter(q => q.L === Ln)).concat([auxL]) : [auxL];
                let best = null, be = 0.10;
                for (const set of sets) {
                if (base2.length + set.length < 4 || !cevrili(t.p, R * 3, base2, set)) continue; const loc = base2.concat(set);
                const res2 = facesFromSegments(loc, { tol: 0.005, gap: 0.05, cell: 0.5, pencere: box });
                for (const f of res2.faces) {
                  if (f.area < 0.8 || f.area > ALAN_MAX || !inside(f, t)) continue;
                  const e = Math.abs(f.area - la) / la; if (e > be) continue;
                  // eğim, kot gibi not yazıları (oda adı sayılmayan) yüzeyi reddettirmez
                  if (labels.some(o => o !== t && !ayniAd(o, t) && nameScore(String(o.text).split('\n')[0]) >= 2 && inside(f, o))) continue;
                  const ip = interiorPoint(f.pts);
                  // bahçe ya da saçak yüzeyini tutmuş bir not yazısı, içindeki terasın bulunmasını engellemez
                  if (namedFaces().some(g => (inPoly(ip, g.pts) || inPoly(interiorPoint(g.pts), f.pts)) && !(g.area > 5 * f.area && inPoly(ip, g.pts) && !named.get(g).some(o => { const v = labelArea(o); return v && Math.abs(g.area - v) / v < 0.1; })))) continue;
                  best = f; be = e;
                }
                }
                if (best) named.set(best, [t]);
              }
            }
          }
          { let nB = 0; for (const t of buyukte) if (![...named.values()].some(l => l.includes(t))) { yuzSec(t, true); nB++; } if (buyukte.length) dbg('büyük yüzeye düşen ad ' + buyukte.length + ', çevresinde bulunamayan ' + nB); }
          // bir yüzeyde birden çok oda adı varsa (merdiven-antre, açık geçiş): yüzeyi içindeki yardımcı çizgilerden (merdiven, izdüşüm,
          // kesik çizgi) biriyle ikiye böl; etiket alanlarına en uygun bölme seçilir, uymuyorsa yüzey bölünmez.
          // adı ve sınırı bulunmuş küçük mekân (rüzgarlık) büyük yüzeyin ucunda kalmışsa oradan ayrılır: arasındaki geniş kapı kapatılmamıştır
          for (const [f, ls] of [...named.entries()]) { const T = ls.filter((t, i) => labelArea(t) && ls.findIndex(o => ayniAd(o, t)) === i); if (!T.length) continue; const want = T.reduce((q, t) => q + labelArea(t), 0); let F = f;
            for (const [g, gl] of named) { if (g === f || !(g.area < 0.5 * F.area) || !(g.area >= 0.8) || gl.some(t => ls.some(o => ayniAd(o, t))) || !gl.some(t => { const v = labelArea(t); return (v && Math.abs(g.area - v) / v < 0.15) || (!v && /ASANSOR|ELEVATOR|ASCENSOR/.test(norm(t.text))); })) continue; const ip = interiorPoint(g.pts); if (!inPoly(ip, F.pts)) continue; let en = null;
              for (let i = 0; i < g.pts.length; i++) { const p = g.pts[i], q = g.pts[(i + 1) % g.pts.length], L = Math.hypot(q.x - p.x, q.y - p.y); if (L < 0.6) continue; let nx = -(q.y - p.y) / L, ny = (q.x - p.x) / L; if ((ip.x - p.x) * nx + (ip.y - p.y) * ny > 0) { nx = -nx; ny = -ny; } if (ls.some(t => (t.p.x - p.x) * nx + (t.p.y - p.y) * ny < 0)) continue;
                const K = cleanPoly(clipHalf(F.pts, p, nx, ny)); if (K.length < 3) continue; const A = Math.abs(polyArea(K)), k = F.area - A; if (k < 0.95 * g.area || k > 1.2 * g.area + 0.6) continue; if (!en || A > en.area) en = { pts: polyArea(K) < 0 ? K.slice().reverse() : K, area: A }; }
              if (en && (T.length > 1 || Math.abs(en.area - want) < Math.abs(F.area - want) - 0.02 * want)) { dbg(`uçtaki mekân ayrıldı ${F.area.toFixed(2)} → ${en.area.toFixed(2)} ${String(ls[0].text).slice(0, 14)} / ${String(gl[0].text).slice(0, 14)}`); F = en; } }
            if (F !== f) { named.delete(f); named.set(F, ls); } }
          for (const [f, ls] of [...named.entries()]) {
            // adı aynı, yazılı alanı farklı iki mahal (iki ayrı fuaye) aynı mahal değildir
            const ayniMahal = (o, t) => { if (!ayniAd(o, t)) return false; const u = labelArea(o), v = labelArea(t); return !(u && v && Math.abs(u - v) > 0.01 * v && Math.hypot(o.p.x - t.p.x, o.p.y - t.p.y) > 3); };
            let distinct = ls.filter((t, i) => ls.findIndex(o => ayniMahal(o, t)) === i);
            { const al = distinct.filter(t => labelArea(t)); if (al.length >= 2 && distinct.every(t => al.includes(t) || nameScore(t.text) < 4)) distinct = al; } // alanı yazılı oda adlarının yanındaki notlar bölmeyi engellemez
            // alanı yazılı adların toplamı yüzeyi tutuyorsa (yemekhane + mutfak, oda + giyinme) yüzey onlarındır; alanı yazılmamış alt bölüm adları (mutfak bacası, ders çalışma bölümü) bölmeyi engellemez
            let toplamTut = false; { const al = distinct.filter(t => labelArea(t)), top = al.reduce((q, t) => q + labelArea(t), 0); if (al.length >= 2 && Math.abs(f.area - top) <= 0.05 * top) { toplamTut = true; distinct = al; } }
            // asansör kuyusu, kapısız çizilmiş ağzından önündeki sahanlığa açılmışsa iki duvar ucu arasından kapanır; sahanlık ayrı mekân olarak kalır
            const asn = f.pts.length >= 8 && ls.find(t => /^((SEDYE|YUK|INSAN|SERVIS|PANORAMIK) )?ASANSORU?\.?$/.test(norm(String(t.text).split('\n')[0]).trim()));
            if (asn && distinct.every(t => t === asn || ayniAd(t, asn) || ((!labelArea(t) || labelArea(t) === labelArea(asn)) && !/HOL|KORIDOR|MERDIVEN|SAHANLIK|ODA|LOBI|GIRIS/.test(norm(t.text))))) { const b = boyundanBol(f.pts, asn.p, 0.7, 1.8); if (b) { ASNONU.push(interiorPoint(b.dis)); named.delete(f); named.set({ pts: b.ic, area: Math.abs(polyArea(b.ic)), bb: bbox(b.ic) }, ls); dbg('asansör ağzından kapandı ' + f.area.toFixed(2) + ' → ' + Math.abs(polyArea(b.ic)).toFixed(2)); } }
            if (distinct.length < 2) continue;
            const wq0 = getWallQuery(); const parts = splitFaceByLabels(f, distinct, labelArea, prims, roleOf, inside, wq0 ? (pts => { const np = snapPolygonToWalls(pts, wq0, 0.05); return Math.abs(polyArea(np || pts)); }) : null, toplamTut);
            if (!parts) continue;
            named.delete(f);
            for (const pt of parts) named.set(pt.f, pt.ls);
          }
          // 3. geçiş: denetim. Yüzeyin içinde hava boşluğu/şaft yazısı varsa ya da kaba duvara oturtulmuş alanı etiketteki alandan
          // %2'den fazla sapıyorsa yerel olarak yeniden dene: (a) ince bölme, şaft duvarı ve doğrama çizgileri katılarak,
          // (b) kapıyla bağlı adsız bölümler (WC kabini, kiler) odaya katılarak. Etiket tek başına kabul edilmez: yeni yüzey
          // başka oda adı ya da şaft yazısı içermemeli, başka odayla çakışmamalı; değişiklik odanın notuna yazılır.
          {
            const wq = getWallQuery();
            const snapA = f => { if (!wq) return f.area; const np = snapPolygonToWalls(f.pts, wq, 0.05); return np ? Math.abs(polyArea(np)) : f.area; };
            const shaftTs = texts.filter(t => SHAFT_RX.test(norm(String(t.text).split('\n')[0]).trim()));
            const hasShaft = f => shaftTs.some(t => inside(f, t));
            const allS = tekil(segs.concat(bridgesE.map(e => ({ a: e.a, b: e.b, kop: 1 })), doorSegs.yan.filter(e => inZ(e.a, e.b))));
            const thr = doorSegs.thresholds || [];
            const aux = tekil(getAux());
            const winS = [];
            for (const p of prims) { if (roleOf(p.layer) !== 'window' || isFurniture(p)) continue; const L0 = p.layer;
              if (p.t === 'seg') { if (inZ(p.a, p.b)) winS.push({ a: p.a, b: p.b, L: L0 }); }
              else if (p.pts && p.t !== 'text') { const n = p.pts.length; for (let i = 0; i + 1 < n; i++) if (inZ(p.pts[i], p.pts[i + 1])) winS.push({ a: p.pts[i], b: p.pts[i + 1], L: L0 }); if (p.closed && inZ(p.pts[n - 1], p.pts[0])) winS.push({ a: p.pts[n - 1], b: p.pts[0], L: L0 }); } }
            const T0r = Date.now(), allK = ucKova(allS), auxK = ucKova(aux), winK = ucKova(tekil(winS));
            const search = (f, t, others, multi) => {
              const la = labelArea(t), sh = hasShaft(f), force = sh || multi;
              const a0 = snapA(f), e0 = la ? Math.abs(a0 - la) / la : null;
              if (!force && !(la && e0 > 0.02)) return null;
              // farkın yeri belliyse (çamaşır makinesi nişi, kapı eşiği, köşedeki kolon) yüzey doğrudur: yazıya yaklaşsın diye başka çizgilerle kırpılmaz
              if (!force) { const sp = wq && snapPolygonToWalls(f.pts, wq, 0.05) || f.pts, nd = MEK.alanNedeni({ pts: sp, area: a0, perim: polyLen(sp, true), y: la, esya: ESYA.map(t => ({ p: t.p, ad: t.text })) }); if (nd && (nd.tur === 'esya' || (nd.l && nd.l.some(e => e.tur === 'esya')) || nd.tur === 'yuvarlama' || (nd.l && nd.l.length === 1 && /^(esik|kolon|kolonlar)$/.test(nd.tur)))) return null; }
              const b = bbox(f.pts), R = 1.2, box = { x0: b.x0 - R, x1: b.x1 + R, y0: b.y0 - R, y1: b.y1 + R };
              const base2 = allK(box), on2 = { n: base2.length, K: {} };
              
              const ok = g => g.area >= 0.8 && inside(g, t) && !hasShaft(g) && !labels.some(o => o !== t && !ayniAd(o, t) && inside(g, o)) &&
                !others.some(o => inPoly(interiorPoint(g.pts), o.pts) || inPoly(interiorPoint(o.pts), g.pts));
              let best = null, be = force ? Infinity : e0 - 0.005, how = '';
              let bestEx = 0, bestSet = null;
              const tryRes = (res, h, exA, exSet) => { for (const g of res.faces) { if (!ok(g)) continue; const e = la ? Math.abs(snapA(g) - (exA || 0) - la) / la : 0; if (e < be && (!la || (force ? e <= 0.15 || sh : e <= 0.10))) { best = g; be = e; how = h; bestEx = exA || 0; bestSet = exSet || null; } } };
              const auxL = auxK(box).filter(q => roleOf(q.L) !== 'door'), winL = winK(box); // kapı kanadı ve kasası oda sınırı değildir
              const both = auxL.concat(winL), layersHere = [...new Set(both.map(q => q.L))];
              const sets = [[winL, 'doğrama'], [auxL, 'yardımcı'], [both, 'yardımcı+doğrama']].concat(layersHere.length > 1 ? layersHere.map(Ln => [both.filter(q => q.L === Ln), Ln]) : []);
              for (const [set, h] of sets) if (set.length && cizgiDeger(set, f.pts, 0.06)) tryRes(facesFromSegments(base2.concat(set), { tol: 0.005, gap: 0.05, cell: 0.5, pencere: box, on: on2 }), 'ince bölme/şaft çizgileri (' + h + ')');
              if (la && (multi || a0 < la * 0.9)) {
                const cand = [];
                for (const th of thr) {
                  const q = th.quad, cx = (q[0].x + q[2].x) / 2, cy = (q[0].y + q[2].y) / 2;
                  if (cx < b.x0 - 0.5 || cx > b.x1 + 0.5 || cy < b.y0 - 0.5 || cy > b.y1 + 0.5) continue;
                  const nx = q[3].x - q[0].x, ny = q[3].y - q[0].y, nl = Math.hypot(nx, ny) || 1, d = th.depth / 2 + 0.08;
                  const p1 = { x: cx + nx / nl * d, y: cy + ny / nl * d }, p2 = { x: cx - nx / nl * d, y: cy - ny / nl * d };
                  const i1 = inPoly(p1, f.pts), i2 = inPoly(p2, f.pts); if (i1 === i2) continue;
                  const po = i1 ? p2 : p1; if (others.some(o => inPoly(po, o.pts))) continue;
                  cand.push(th.di); if (cand.length >= 4) break;
                }
                const R2 = Math.sqrt(la) + 1.5, box2 = { x0: b.x0 - R2, x1: b.x1 + R2, y0: b.y0 - R2, y1: b.y1 + R2 };
                const base3 = allK(box2);
                for (let m = 1; m < (1 << cand.length); m++) {
                  const ex = new Set(cand.filter((_, k) => m & (1 << k)));
                  // duvar çizgisi kapının altına taşmışsa aynı boşluk ayrıca kapatılmıştır: birleştirirken o kapama çizgileri de kalkar
                  const EQ = thr.filter(th => ex.has(th.di)).map(th => { const q = bbox(th.quad); return { x0: q.x0 - 0.06, y0: q.y0 - 0.06, x1: q.x1 + 0.06, y1: q.y1 + 0.06 }; }), kapama = q => { if (!q.kop && !q.dar) return false; const x = (q.a.x + q.b.x) / 2, y = (q.a.y + q.b.y) / 2; return EQ.some(e => x > e.x0 && x < e.x1 && y > e.y0 && y < e.y1); };
                  const rr = facesFromSegments(base3.filter(q => (q.door === undefined || !ex.has(q.door)) && !kapama(q)), { tol: 0.005, gap: 0.05, cell: 0.5, pencere: box2 });
                  const exA = thr.filter(th => ex.has(th.di)).reduce((acc, th) => acc + Math.abs(polyArea(th.quad)), 0);
                  tryRes(rr, 'kapıyla bağlı ' + ex.size + ' bölüm katıldı, aradaki kapı eşikleri (' + exA.toFixed(2) + ' m²) alana katılmadı', exA, ex);
                }
                // duvar çizgisi kapı boşluğunda kesilmemişse (kapı duvarın üstüne çizilmiş) çizginin kapı enindeki parçası çıkarılıp bir daha denenir
                if (!best && la) { be = Math.min(be, 0.035); for (let m = 1; m < (1 << cand.length); m++) {
                  const ex = new Set(cand.filter((_, k) => m & (1 << k))), TH = thr.filter(th => ex.has(th.di)), EQ = TH.map(th => { const q = bbox(th.quad); return { x0: q.x0 - 0.06, y0: q.y0 - 0.06, x1: q.x1 + 0.06, y1: q.y1 + 0.06 }; }); let B = base3.filter(q => { if (q.door !== undefined && ex.has(q.door)) return false; if (!q.kop && !q.dar) return true; const x = (q.a.x + q.b.x) / 2, y = (q.a.y + q.b.y) / 2; return !EQ.some(e => x > e.x0 && x < e.x1 && y > e.y0 && y < e.y1); }), n = 0;
                  for (const th of TH) { const q = th.quad, w = Math.hypot(q[1].x - q[0].x, q[1].y - q[0].y); if (!(w > 0.4)) continue; const ux = (q[1].x - q[0].x) / w, uy = (q[1].y - q[0].y) / w, c = { x: (q[0].x + q[2].x) / 2, y: (q[0].y + q[2].y) / 2 }, yeni = [];
                    for (const s of B) { const L = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y), o = Math.abs(-((s.a.x + s.b.x) / 2 - c.x) * uy + ((s.a.y + s.b.y) / 2 - c.y) * ux); if (s.door !== undefined || L < 0.5 * w || Math.abs((s.b.x - s.a.x) * uy - (s.b.y - s.a.y) * ux) / L > 0.01 || o > th.depth / 2 + 0.03) { yeni.push(s); continue; }
                      let t0 = (s.a.x - c.x) * ux + (s.a.y - c.y) * uy, t1 = (s.b.x - c.x) * ux + (s.b.y - c.y) * uy; const A = t0 < t1 ? s.a : s.b, D = t0 < t1 ? s.b : s.a; if (t0 > t1) [t0, t1] = [t1, t0]; if (t0 > -0.5 * w + 0.05 || t1 < 0.5 * w - 0.05) { yeni.push(s); continue; }
                      n++; const nk = t => ({ x: A.x + (D.x - A.x) * (t - t0) / (t1 - t0), y: A.y + (D.y - A.y) * (t - t0) / (t1 - t0) }); if (-0.5 * w - t0 > 0.005) yeni.push(Object.assign({}, s, { a: A, b: nk(-0.5 * w) })); if (t1 - 0.5 * w > 0.005) yeni.push(Object.assign({}, s, { a: nk(0.5 * w), b: D })); }
                    B = yeni; }
                  if (!n) continue; const rr = facesFromSegments(B, { tol: 0.005, gap: 0.05, cell: 0.5, pencere: box2 }), exA = TH.reduce((acc, th) => acc + Math.abs(polyArea(th.quad)), 0);
                  tryRes(rr, 'kapıyla bağlı ' + ex.size + ' bölüm katıldı, aradaki kapı eşikleri (' + exA.toFixed(2) + ' m²) alana katılmadı', exA, ex);
                } }
              }
              return best ? { g: best, how: how + (sh ? '; hava boşluğu/şaft ayrıldı' : ''), ex: bestEx, exSet: bestSet } : null;
            };
            // odanın iki bölümü arasındaki iç kapı (WC kabini): kapının iki yanı aynı odadır; yakındaki kapı etiketi ona başka oda eklemez
            // (ör. WC kabin kapısının etiketi ANTRE duvarına 0,45 m'den yakın)
            const markInner = r => { if (r && r.exSet) for (const th of thr) if (r.exSet.has(th.di) && th.door) th.door.inner = true; };
            for (const [f, ls] of [...named.entries()]) {
              
              if (!named.has(f)) continue;
              const distinct = ls.filter((t, i) => ls.findIndex(o => ayniAd(o, t)) === i);
              const others = [...named.keys()].filter(g => g !== f);
              if (distinct.length === 1) {
                const r = search(f, distinct[0], others, false);
                if (r) { named.delete(f); r.g.refined = r.how; r.g.exArea = r.ex; named.set(r.g, ls); markInner(r); }
              } else {
                // bölünemeyen çok adlı yüzey (ör. banyo + duş): her ad için ayrı kapalı yüzey ara; hepsi bulunursa değiştir
                const found = [];
                for (const t of distinct) { const r = search(f, t, others.concat(found.map(x => x.g)), true); if (!r) break; found.push(r); }
                if (found.length === distinct.length) { named.delete(f); found.forEach((r, k) => { r.g.refined = r.how; r.g.exArea = r.ex; named.set(r.g, ls.filter(t => norm(t.text) === norm(distinct[k].text))); markInner(r); }); }
              }
            }
          }
          closureSrc = { faces: variants[0].res.faces, thr: doorSegs.thresholds || [], sinir: segs.concat(bridgesAll, bridgesE), duvar: segs.filter(q => q.w || q.door !== undefined || q.dar).concat(bridgesE) };
          const r0 = rooms.length, onceki = new Set(rooms);
          // eni 50 cm'den dar yer oda olamaz: duvarın iki yüzü arasına düşen boru ya da cihaz yazısı oraya ad vermez (alanı ya da şaft, baca olduğu yazıyorsa kalır)
          for (const [f, L] of [...named]) { const en = labelArea(L[0]) ? 0 : oncaDar(f, L); if (en) { named.delete(f); dbg('oda olamayacak kadar dar yer: ' + String(L[0].text).split('\n')[0] + ' ' + (en * 100).toFixed(0) + ' cm'); } }
          for (const f of named.keys()) rooms.push({ pts: f.pts, area: f.area - (f.exArea || 0), perim: polyLen(f.pts, true), src: 'duvar çizgilerinden', layer: '', note: f.refined || '', exArea: f.exArea || 0, _la: labelArea(named.get(f)[0]), _ref: !!f.refined, _lbl: named.get(f)[0].text.split('\n')[0], _zayif: named.get(f).every(t => nameScore(t.text) < 2 && !CODE_RX.test(norm(t.text.split('\n')[0]).trim())), _guclu: named.get(f).some(t => nameScore(t.text) >= 4 || CODE_RX.test(norm(t.text.split('\n')[0]).trim())) });
          // adlı odaları bulunan her planın kendi çevresi de taranır: çizimdeki bütün görünüşler tek kümeye karışmış olsa bile adı yazılmamış mekân (WC kabini gibi) eksik kalmasın
          if (!statikMi && opts.adsiz !== false && !(tesIp && tesIp[0] && tesIp[0].kesin)) { const R = rooms.slice(r0).filter(r => r.area > 0 && r.area < 400 && r._guclu).map(r => bbox(r.pts)), yayli = b => doors.filter(d => d.c && d.mid.x > b.x0 && d.mid.x < b.x1 && d.mid.y > b.y0 && d.mid.y < b.y1).length;
            if (R.length >= 3) for (const g of clusterBoxes(R, 1.2)) { if ((g.members || []).length < 3 || yayli(g) < 2 || g.x1 - g.x0 > 150 || g.y1 - g.y0 > 150) continue; const c = { x0: g.x0 - 0.8, y0: g.y0 - 0.8, x1: g.x1 + 0.8, y1: g.y1 + 0.8, ek: true }; if (adsizBolge.some(v => v.x0 - 1 <= c.x0 && v.y0 - 1 <= c.y0 && v.x1 + 1 >= c.x1 && v.y1 + 1 >= c.y1)) continue; if (inSectionView({ x: (c.x0 + c.x1) / 2, y: (c.y0 + c.y1) / 2 })) continue; adsizBolge.push(c); } }
          try { adsizMekanlar(segs, nWallSeg, bridgesE, doorSegs, adsizBolge, inZ); } catch (e) { asamaHatasi('adsız mekân', e); }
          const saftY = texts.filter(t => SHAFT_RX.test(norm(String(t.text).split('\n')[0]).trim())), shaftVar = P => saftY.some(t => inPoly(t.p, P));
          // üst üste binen odalar: ortak alan, etiketteki alanla daha uyumlu sonucu veren odadan çıkarılır (alan yazısı yoksa yardımcı çizgilerle bulunan odadan)
          { const wq0 = getWallQuery(), snapA = pts => Math.abs(polyArea(snapPolygonToWalls(pts, wq0, 0.05) || pts));
            const nr = rooms.filter(r => !onceki.has(r));
            nr.forEach(r => { r._bb = bbox(r.pts); });
            for (let i = 0; i < nr.length; i++) for (let j = i + 1; j < nr.length; j++) {
              const A = nr[i], B = nr[j];
              if (A._bb.x1 < B._bb.x0 || B._bb.x1 < A._bb.x0 || A._bb.y1 < B._bb.y0 || B._bb.y1 < A._bb.y0) continue;
              const ov = interArea(ccw(A.pts), ccw(B.pts)); if (!(ov > 0.05)) continue;
              // yazılı alanı tutan odanın içinde kalan ve yalnız şaft, baca ya da asansör yazısından doğan büyük yüzey ayrı oda değildir (şaftın kenarı açık çizilmiş)
              { const sahte = [[A, B], [B, A]].find(([P, Q]) => P._la && !Q._la && Q.area > 8 && ov > 0.95 * Q.area && Math.abs(P.area - P._la) <= 0.03 * P._la && ov > 0.1 * P._la && SAFT_AD.test(norm(Q._lbl || ''))); if (sahte) { const Q = sahte[1]; rooms.splice(rooms.indexOf(Q), 1); nr.splice(nr.indexOf(Q), 1); if (Q === A) { i--; break; } j--; continue; } }
              const opts = [];
              for (const [X, Y] of [[A, B], [B, A]]) {
                const d = polyDiff(ccw(X.pts), ccw(Y.pts)); if (!d) continue;
                const ax = snapA(d) - (X.exArea || 0), ay = snapA(Y.pts) - (Y.exArea || 0);
                const e = (X._la ? Math.abs(ax - X._la) / X._la : 0) + (Y._la ? Math.abs(ay - Y._la) / Y._la : 0);
                opts.push({ X, Y, d, e: e + (X._la || Y._la ? 0 : (X._ref ? 0 : 1)) });
              }
              if (!opts.length) continue;
              opts.sort((u, v) => u.e - v.e);
              const o = opts[0];
              o.X.pts = o.d; o.X.area = Math.abs(polyArea(o.d)) - (o.X.exArea || 0); o.X.perim = polyLen(o.d, true); o.X._bb = bbox(o.d);
              o.X.note = (o.X.note ? o.X.note + '; ' : '') + o.Y._lbl + ' ile üst üste binen ' + fmt(ov) + ' m² bu odadan çıkarıldı';
            }
          }
          // duvarla çevrili bir yüzeyin odalara girmeyen kalanı: komşu odanın yazılı alanı bununla tutuyorsa odaya katılır, tutmuyorsa ayrı satır olur
          try { const nr = rooms.filter(r => !onceki.has(r)), bol = adsizBolge.concat(clusterBoxes(nr.filter(r => r._la || r._guclu).map(r => bbox(r.pts)), 1.2).filter(g => g.members.length >= 3)); let nK = 0, nY = 0; const T3 = Date.now();
            for (const f of variants[0].res.faces) { if (f.area < 0.8 || f.area > 400) continue; const b = f.bb || (f.bb = bbox(f.pts)), c = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }; if (!bol.some(v => c.x > v.x0 && c.x < v.x1 && c.y > v.y0 && c.y < v.y1)) continue;
              const F0 = ccw(f.pts), R = []; let ort = 0; for (const r of nr) { const q = r._bb || (r._bb = bbox(r.pts)); if (q.x1 < b.x0 || q.x0 > b.x1 || q.y1 < b.y0 || q.y0 > b.y1) continue; const a = interArea(F0, ccw(r.pts)); if (a > Math.max(0.05, 0.02 * Math.min(f.area, r.area))) { R.push(r); ort += a; } }
              const kal = f.area - ort; if (!R.length || R.length > 6 || kal < 0.4 || kal < 0.015 * f.area || kal > 0.6 * f.area) continue;
              // oda yüzeyin ortasında ada gibi duruyorsa bu yüzey binanın çevresidir
              if (R.some(r => !r.pts.some(q => distToBoundary(q, f.pts) < 0.05))) continue;
              let D = F0; for (const r of R) { D = polyDiff(D, ccw(r.pts)); if (!D) break; } if (!D) continue; const A = Math.abs(polyArea(D)); if (A < 0.4 || A < kal * 0.5 || MEK.enIc(D).r < Math.max(0.28, duvarT)) continue;
              const ip = interiorPoint(D); if (shaftVar(D) || texts.some(t => /ASANSOR|ELEVATOR/.test(norm(t.text)) && inPoly(t.p, D))) continue;
              if (labels.some(t => (nameScore(t.text) >= 4 || CODE_RX.test(norm(t.text.split('\n')[0]).trim())) && inPoly(t.p, D) && labelArea(t) && Math.abs(labelArea(t) - A) > 0.1 * A)) continue; // kendi adı ve başka bir alanı yazılı mekân aşağıdaki adımlara kalır
              const h = R.filter(r => r._la && Math.abs(r.area + A - r._la) < Math.abs(r.area - r._la) - 0.01 * r._la && Math.abs(r.area + A - r._la) <= 0.05 * r._la).sort((x, y) => Math.abs(x.area + A - x._la) / x._la - Math.abs(y.area + A - y._la) / y._la)[0];
              if (h) { let U = F0; for (const r of R) if (r !== h) { U = polyDiff(U, ccw(r.pts)); if (!U) break; } if (U && Math.abs(Math.abs(polyArea(U)) - h.area - A) < 0.1) { h.pts = U; h.area = Math.abs(polyArea(U)) - (h.exArea || 0); h.perim = polyLen(U, true); h._bb = bbox(U); h.note = (h.note ? h.note + '; ' : '') + 'dış duvardan kontrolde açıkta kalan ' + fmt(A) + ' m² bu odaya katıldı (yazılı alanı tutuyor)'; nK++; continue; } }
              if (nr.some(r => inPoly(ip, r.pts))) continue;
              const y = { pts: D, area: A, perim: polyLen(D, true), src: 'duvar çizgilerinden', layer: '', exArea: 0, _adsiz: true, _artan: true, _ad: 'Adsız alan', _lbl: 'Adsız alan', _la: null, tahmin: { tur: 'oda', guven: 0.4, kanit: ['dış duvardan kontrolde hiçbir odaya girmediği görüldü'] }, note: 'oda yazısı yok; dış duvardan kontrolde hiçbir odaya girmeyen alan olarak bulundu, adını kontrol edin', _bb: bbox(D) }; rooms.push(y); nr.push(y); nY++; }
            if (nK + nY) dbg('artan alan: ' + nK + ' odaya katıldı, ' + nY + ' ayrı satır'); } catch (e) { asamaHatasi('artan alan', e); }
          // dış duvardan kontrol, ikinci arama: bina dışarıdan çevrilir, odalar düşülür; oda büyüklüğünde açıkta kalan yer çevresindeki çizgilerle yeniden kapatılır
          ikinciArama = () => { try { const nr = rooms.filter(r => r.pts && r.pts.length >= 3), T4 = Date.now(); let nA = 0;
            for (const g of nr.length < 3 ? [] : clusterBoxes(nr.map(r => bbox(r.pts)), 1.2)) { if (g.x1 - g.x0 > 150 || g.y1 - g.y0 > 150) continue; if (doors.filter(d => d.c && d.mid.x > g.x0 && d.mid.x < g.x1 && d.mid.y > g.y0 && d.mid.y < g.y1).length < 2 || inSectionView({ x: (g.x0 + g.x1) / 2, y: (g.y0 + g.y1) / 2 })) continue; // alan tablosu, kesit, detay değil: kapıları çizilmiş plan
              const rs = nr.filter(r => { const b = bbox(r.pts), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2; return cx >= g.x0 && cx <= g.x1 && cy >= g.y0 && cy <= g.y1; }); if (rs.length < 3 || rs.filter(r => !onceki.has(r) && (r._la || r._guclu)).length < 3) continue;
              const acikMi = r => /BALKON|TERAS|VERANDA|BAHCE|LOGIA|LOJYA/.test(norm(r._lbl || r._ad || '')) || (r.tahmin && r.tahmin.tur === 'balkon');
              let ilk = null; for (let tur = 0; tur < 4; tur++) { const K = MEK.disKontrol({ segs: closureSrc.sinir, odalar: rs.filter(r => !acikMi(r)).map(r => r.pts), acik: rs.filter(acikMi).map(r => r.pts), kal: duvarT }); if (!K || K.sizinti > 0.25) break; let ek = 0; if (!ilk) ilk = K.artan.map(q => q.kutu);
                for (const q of K.artan) { if (q.a < 1 || q.a > 400 || q.r < 0.4 || !ilk.some(k => q.x > k.x0 && q.x < k.x1 && q.y > k.y0 && q.y < k.y1)) continue; const k = q.kutu, Z = 0.6, ic = p => p.x > k.x0 - Z && p.x < k.x1 + Z && p.y > k.y0 - Z && p.y < k.y1 + Z, S = [];
                  const kes = (u, v) => Math.min(u.x, v.x) < k.x1 + Z && Math.max(u.x, v.x) > k.x0 - Z && Math.min(u.y, v.y) < k.y1 + Z && Math.max(u.y, v.y) > k.y0 - Z;
                  for (const e of closureSrc.sinir) if (kes(e.a, e.b)) S.push({ a: e.a, b: e.b });
                  for (const r of rs) for (let i = 0; i < r.pts.length; i++) { const u = r.pts[i], v = r.pts[(i + 1) % r.pts.length]; if (kes(u, v)) S.push({ a: u, b: v }); }
                  // pencere kutusu da çizgi sayılır: duvar gövdesine açılan ince bir yarık yeri sonsuza açık bırakmasın
                  { const c = [[k.x0 - Z, k.y0 - Z], [k.x1 + Z, k.y0 - Z], [k.x1 + Z, k.y1 + Z], [k.x0 - Z, k.y1 + Z]].map(([x, y]) => ({ x, y })); c.forEach((u, i) => S.push({ a: u, b: c[(i + 1) % 4] })); }
                  let en = null; const P0 = { x: q.x, y: q.y }; for (const gap of [0.06, 0.15, 0.27]) { for (const f of facesFromSegments(S, { tol: 0.005, gap, cell: 0.5 }).faces) if (f.area > q.a * 0.85 && (!en || f.area < en.area) && inPoly(P0, f.pts)) en = f; if (en && en.area > q.a * 1.12) { const kk = kalinKisim(en.pts, Math.max(0.3, duvarT * 1.2), P0); if (kk && kk.area > Math.max(0.6, q.a * 0.3)) en = kk; } if (en && en.area <= q.a * 1.35 + 0.6) break; en = null; }
                  if (!en || en.area > q.a * 1.35 + 0.6 || MEK.enIc(en.pts).r < Math.max(0.35, duvarT)) continue; const F1 = ccw(en.pts); if (rs.some(r => interArea(F1, ccw(r.pts)) > 0.06 * en.area)) continue;
                  if (shaftVar(F1) || texts.some(t => /ASANSOR|ELEVATOR/.test(norm(t.text)) && inPoly(t.p, F1))) continue;
                  const ad = texts.filter(t => (nameScore(t.text) >= 4 || CODE_RX.test(norm(String(t.text).split('\n')[0]).trim())) && inPoly(t.p, F1)).sort((x, y) => nameScore(y.text) - nameScore(x.text))[0], ya = ad ? labelArea(ad) : null; if (ya && Math.abs(ya - en.area) > 0.1 * ya) continue;
                  const y = { pts: F1, area: Math.abs(polyArea(F1)), perim: polyLen(F1, true), src: 'duvar çizgilerinden', layer: '', exArea: 0, _artan: true, _bb: bbox(F1) };
                  const kapili = !ad && y.area < 6 && (closureSrc.thr || []).filter(t => t.door && t.door.c && t.quad && t.quad.length >= 4 && [0, 1, 2, 3].some(i => { const u = t.quad[i], v = t.quad[(i + 1) % 4], l = Math.hypot(v.x - u.x, v.y - u.y); return l > 0.55 && distToBoundary({ x: (u.x + v.x) / 2, y: (u.y + v.y) / 2 }, F1) < 0.05; })).length;
                  if (ad) Object.assign(y, { _lbl: String(ad.text).split('\n')[0].trim(), _la: ya || null, note: 'ilk aramada kapanmamıştı; dış duvardan kontrolde bulundu' }); else if (kapili >= 2) Object.assign(y, { _adsiz: true, _ad: 'Hol (tahmin)', _lbl: 'Hol', _la: null, tahmin: { tur: 'hol', guven: 0.7, kanit: [kapili + ' kapı buraya açılıyor'] }, note: 'oda yazısı yok; ' + kapili + ' kapının açıldığı yer' }); else if (y.area < 3 && !prims.some(p => p.t === 'arc' && p.c && isDoorArc(p) && Math.abs(p.c.x - q.x) < 3 && Math.abs(p.c.y - q.y) < 3 && (inPoly(p.c, F1) || distToBoundary(p.c, F1) < Math.max(0.12, duvarT * 0.6)))) Object.assign(y, { _adsiz: true, _ad: 'Şaft (tahmin)', _lbl: 'Şaft', _la: null, bosluk: true, tahmin: { tur: 'saft', guven: 0.6, kanit: ['kapısı yok', 'dış duvardan kontrolde hiçbir odaya girmediği görüldü'] }, note: 'oda yazısı yok; kapısı olmayan küçük boşluk, dış duvardan kontrolde bulundu' });
                  else Object.assign(y, { _adsiz: true, _ad: 'Adsız alan', _lbl: 'Adsız alan', _la: null, tahmin: { tur: 'oda', guven: 0.4, kanit: ['dış duvardan kontrolde hiçbir odaya girmediği görüldü'] }, note: 'oda yazısı yok; dış duvardan kontrolde hiçbir odaya girmeyen alan olarak bulundu, adını kontrol edin' });
                  rooms.push(y); rs.push(y); ek++; nA++; }
                if (!ek) break; } }
            if (nA) dbg('dış duvardan ikinci arama: ' + nA + ' yer bulundu, ' + (Date.now() - T4) + ' ms'); } catch (e) { asamaHatasi('ikinci arama', e); } };
          if (!rooms.length) warnings.push('Duvar çizgilerinden kapalı oda çıkarılamadı. Çizimde oda sınırlarını AutoCAD\'de BOUNDARY (SINIR) komutuyla kapalı çoklu çizgi yapıp ayrı bir katmana (ör. ODA) koymanız en sağlam yoldur.');
        }
      }
    }
    /** Oda yazısı olmayan mekânlar: bütün duvar yüzeylerinden adlı odalarla örtüşmeyenler. Tür (yatak odası, ıslak hacim, hol, hava boşluğu, şaft...)
     *  kapı, pencere, içindeki çizimler ve biçimden çıkarılır, "(tahmin)" diye ve kanıtıyla yazılır. */
    function adsizMekanlar(segs, nW, brE, doorSegs, bolge, inZ) {
      if (!bolge.length) return;
      const T0a = Date.now(), inB = q => bolge.some(v => q.x >= v.x0 - 1 && q.x <= v.x1 + 1 && q.y >= v.y0 - 1 && q.y <= v.y1 + 1);
      const seg2 = o => [{ a: o.quad[0], b: o.quad[1] }, { a: o.quad[3], b: o.quad[2] }];
      const kalin = o => o.depth > Math.max(0.45, duvarT * 2.2) && !o.kanit.yay && !o.kanit.pencere && !o.kanit.kanat && !o.kanit.surgu; // niş ağzı: duvar açıklığı değil
      const S0 = segs.filter(q => inB(q.a)).concat(brE.filter(q => inB(q.a)).map(e => ({ a: e.a, b: e.b })), (doorSegs.yan || []).filter(q => inB(q.a))), A = ACIK.filter(o => inB(o.mid) && !kalin(o)), qS0 = MEK.izgara(S0, 1);
      const yuz = L => { const r = facesFromSegments(S0.concat(L), { tol: 0.005, gap: 0.05, cell: 0.5 }).faces.filter(f => f.area >= 0.12); const g = new Map();
        for (const f of r) { const b = f.bb = bbox(f.pts); for (let i = Math.floor(b.x0 / 2); i <= Math.floor(b.x1 / 2); i++) for (let j = Math.floor(b.y0 / 2); j <= Math.floor(b.y1 / 2); j++) { const k2 = i + ',' + j; let l = g.get(k2); if (!l) g.set(k2, l = []); l.push(f); } }
        for (const l of g.values()) l.sort((u, v) => u.area - v.area);
        return { F: r, at: q => { for (const f of g.get(Math.floor(q.x / 2) + ',' + Math.floor(q.y / 2)) || []) if (q.x >= f.bb.x0 && q.x <= f.bb.x1 && q.y >= f.bb.y0 && q.y <= f.bb.y1 && inPoly(q, f.pts)) return f; return null; } }; };
      const yan = o => { const m = o.mid, d = o.depth / 2 + 0.12; return [{ x: m.x - o.uy * d, y: m.y + o.ux * d }, { x: m.x + o.uy * d, y: m.y - o.ux * d }]; };
      // önce bütün açıklıklar kapalı: içi neresi, dışı neresi; sonra iki yanı da içeride olan geniş (kapı olmayan) geçişler açılır
      const kanitsiz = A.filter(o => !o.kanit.yay && !o.kanit.pencere && !o.kanit.kanat), genis = kanitsiz.filter(o => o.w > 1.3);
      let Y1 = yuz(kanitsiz.flatMap(seg2));
      const acik = new Set(genis.filter(o => { const [p, q] = yan(o); return Y1.at(p) && Y1.at(q); }));
      if (acik.size) Y1 = yuz(kanitsiz.filter(o => !acik.has(o)).flatMap(seg2));
      const F = Y1.F;
      const balk = [];
      // dolu kesitler: kolon, perde (kolon/duvar katmanındaki küçük kapalı şekil, tarama)
      const dolu = []; for (const p of prims) { const r = roleOf(p.layer); if (r !== 'column' && r !== 'wall') continue; const L = p.t === 'hatch' ? p.loops : (p.t === 'poly' && (p.closed || Math.hypot(p.pts[0].x - p.pts[p.pts.length - 1].x, p.pts[0].y - p.pts[p.pts.length - 1].y) < 0.005)) ? [p.pts] : []; for (const l of L) { if (l.length < 3) continue; const a2 = Math.abs(polyArea(l)); if (a2 < 0.04 || a2 > 4 || !inB(l[0])) continue; const b = bbox(l); dolu.push({ pts: l, area: a2, b, tar: p.t === 'hatch', kolon: r === 'column' || /KOLON|BETONARME|PERDE|COLUMN|S-COL/.test(norm(p.layer)) }); } }
      const kolonMax = dolu.filter(d => d.kolon && Math.min(d.b.x1 - d.b.x0, d.b.y1 - d.b.y0) >= 0.2 && d.area <= 1.6).reduce((m, d) => Math.max(m, d.area), 0.25);
      const doluMu = f => dolu.some(d => d.b.x0 <= f.bb.x1 && d.b.x1 >= f.bb.x0 && d.b.y0 <= f.bb.y1 && d.b.y1 >= f.bb.y0 && ((d.kolon && d.area < 1.06 * f.area && d.area > (f.area <= 1.6 ? 0.68 : 0.94) * f.area) || (d.tar && d.area > f.area * 0.85)) && inPoly(interiorPoint(d.pts), f.pts));
      for (const o of A) if (o.kanit.kanat && !o.kanit.kanat.k && !o.kanit.yay && o.kanit.pencere >= 1.5) { const [p, q] = yan(o); if (!Y1.at(p) !== !Y1.at(q)) o.kanit.kanat = null; } // dış duvarda iki cam çizgisi: pencere
      for (const o of A) if (o.kanit.pencere && !o.kanit.penKat && !o.kanit.yay && !o.kanit.kanat && !o.kanit.surgu && o.w >= 0.6 && o.w <= 1.35) { const [p, q] = yan(o), u = Y1.at(p), v = Y1.at(q); if (u && v && u !== v) o.kanit.surgu = o.kanit.icKapi = true; }
      // kapılar: yay eşiği, kanat çizgisi ya da kapı genişliğinde açıklık; her birinin iki yan noktası
      const kapi = [], thr = doorSegs.thresholds || [], thrD = new Set(thr.map(t => t.door));
      for (const t of thr) { const q = t.quad, c = { x: (q[0].x + q[2].x) / 2, y: (q[0].y + q[2].y) / 2 }, nx = q[3].x - q[0].x, ny = q[3].y - q[0].y, nl = Math.hypot(nx, ny) || 1, d = nl / 2 + 0.12; kapi.push({ yan: [{ x: c.x + nx / nl * d, y: c.y + ny / nl * d }, { x: c.x - nx / nl * d, y: c.y - ny / nl * d }], w: t.w, tur: 'kapi' }); }
      for (const o of A) if (!o.kanit.yay && (o.kanit.kanat || o.kanit.surgu || (!o.kanit.pencere && o.w <= 1.3))) kapi.push({ yan: yan(o), w: o.w, o, tur: 'kapi' });
      for (const o of acik) kapi.push({ yan: yan(o), w: o.w, o, tur: 'gecis' });
      const kD = doors.filter(d => d.mid && !thrD.has(d) && inB(d.mid));
      const pen = A.filter(o => o.kanit.pencere && !o.kanit.kanat && !o.kanit.surgu).map(o => ({ mid: o.mid, w: o.w, d: o.depth, yan: yan(o) })).concat(windows.filter(w => w.mid && inB(w.mid) && !A.some(o => o.kanit.pencere && Math.hypot(o.mid.x - w.mid.x, o.mid.y - w.mid.y) < 0.8)).map(w => ({ mid: w.mid, w: w.w, d: 0.25, blok: true })));
      const icG = new Map(); { for (const p of prims) { const r = roleOf(p.layer); if (((r === 'wall' || r === 'column' || r === 'window') && !(p.ins && p.ins.esya) && !isFurniture(p)) || r === 'room' || r === 'door' || p.t === 'hatch') continue; if (/AKS|OLCU|DIM|KOT|GRID/.test(norm(p.layer))) continue; const pts = p.pts || (p.a ? [p.a, p.b] : p.p ? [p.p] : p.c ? [p.c] : null); if (!pts || !pts.length) continue; const b = bbox(pts), c = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }; if (!inB(c) || b.x1 - b.x0 > 60 || b.y1 - b.y0 > 60) continue; const k2 = Math.floor(c.x / 2) + ',' + Math.floor(c.y / 2); let l = icG.get(k2); if (!l) icG.set(k2, l = []); l.push({ c, p }); } }
      const icinde = f => { const out = []; for (let i = Math.floor(f.bb.x0 / 2); i <= Math.floor(f.bb.x1 / 2); i++) for (let j = Math.floor(f.bb.y0 / 2); j <= Math.floor(f.bb.y1 / 2); j++) for (const e of icG.get(i + ',' + j) || []) if (e.c.x > f.bb.x0 && e.c.x < f.bb.x1 && e.c.y > f.bb.y0 && e.c.y < f.bb.y1 && inPoly(e.c, f.pts)) out.push(e.p); return out; };
      // çizilmiş ama adı yazılmamış oda sınırları (kapalı çizgi): planın içindeyse, içinde başka oda sınırı yoksa mekân sayılır
      const adVar = r => texts.some(t => { const n0 = String(t.text).split('\n')[0]; return t.p.x > r.bb.x0 && t.p.x < r.bb.x1 && t.p.y > r.bb.y0 && t.p.y < r.bb.y1 && (nameScore(n0) >= 1 || CODE_RX.test(norm(n0).trim())) && inPoly(t.p, r.pts); });
      const cizili = []; { const P = rooms.filter(r => r.src !== 'duvar çizgilerinden').map(r => ({ r, pts: r.pts, bb: bbox(r.pts), area: r.area, ip: interiorPoint(r.pts) }));
        for (const x of P) { if (!inB(x.ip) || x.area < 0.3 || x.area > 1000 || adVar(x)) continue; if (P.some(y => y !== x && y.area < x.area * 0.98 && y.area > 0.8 && inPoly(y.ip, x.pts))) { x.r._zarf = true; continue; } if (P.some(y => y !== x && y.r._ciz && Math.abs(y.area - x.area) < 0.02 * x.area && inPoly(y.ip, x.pts))) continue; x.r._ciz = true; cizili.push(x); }
        for (let i = rooms.length - 1; i >= 0; i--) if (rooms[i]._zarf || rooms[i]._ciz) rooms.splice(i, 1); }
      // binayı çepeçevre saran yüzey (saçak izdüşümü, bahçe) ve yalnız cihaz ya da not yazısı taşıyan yüzey, içindeki mekânın aranmasını engellemesin
      const zayif = rooms.filter(r => r._lbl && !r._la && r.src === 'duvar çizgilerinden' && r._zayif), zarfS = new Set();
      { const ip0 = rooms.map(r => interiorPoint(r.pts)); rooms.forEach((r, i) => { if (r.area < 40) return; const b = bbox(r.pts); let n = 0; for (let j = 0; j < rooms.length && n < 3; j++) { const q = ip0[j]; if (j !== i && rooms[j].area < r.area && q.x > b.x0 && q.x < b.x1 && q.y > b.y0 && q.y < b.y1 && inPoly(q, r.pts)) n++; } if (n >= 3) zarfS.add(r); }); }
      const adli = rooms.filter(r => !zarfS.has(r) && !zayif.includes(r)).map(r => ({ pts: r.pts, bb: bbox(r.pts), area: r.area })), kal = [], ips = new Map(F.map(f => [f, interiorPoint(f.pts)]));
      for (const x of cizili) { x.ciz = true; ips.set(x, x.ip); }
      // iç içe iki yüzey (kaba duvar çizgisi ile içindeki sıva çizgisi): dıştaki alınır
      const icIce = new Map(); { const B = F.filter(f => f.area >= 0.35).sort((a, b) => a.area - b.area); for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length && B[i].area > B[j].area * 0.7; j++) { const a = B[i], b = B[j]; if (a.bb.x0 >= b.bb.x0 - 0.01 && a.bb.x1 <= b.bb.x1 + 0.01 && a.bb.y0 >= b.bb.y0 - 0.01 && a.bb.y1 <= b.bb.y1 + 0.01 && inPoly(ips.get(a), b.pts)) { icIce.set(a, b); break; } } }
      for (const f of cizili.concat(F)) {
        if (!f.ciz && cizili.some(x => !(x.bb.x1 < f.bb.x0 || x.bb.x0 > f.bb.x1 || x.bb.y1 < f.bb.y0 || x.bb.y0 > f.bb.y1) && (inPoly(ips.get(f), x.pts) || inPoly(x.ip, f.pts)))) continue;
        const d = MEK.enIc(f.pts); if (2 * d.r < Math.max(0.33, duvarT * 1.35)) continue; // duvar gövdesi, eşik, pencere boşluğu
        if (!f.ciz && (doluMu(f) || icIce.has(f))) continue;
        if (f.area > 60) { let n = 0; for (const g of F) if (g !== f && g.area >= 1 && g.area < f.area && inPoly(ips.get(g), f.pts) && ++n >= 3) break; if (n >= 3) continue; } // bina çevresi, bahçe
        // içinde kapısız çizilmiş asansör ya da adlı küçük bir mekân kalan koridor: o mekânlar kesilip çıkarılır, kalan yer koridordur (atılırsa daireler hole bağlanamaz)
        if (!f.ciz && f.area >= 8) { const ici = adli.filter(x => x.area < 0.4 * f.area && x.bb.x0 > f.bb.x0 - 0.3 && x.bb.x1 < f.bb.x1 + 0.3 && x.bb.y0 > f.bb.y0 - 0.3 && x.bb.y1 < f.bb.y1 + 0.3 && interArea(ccw(f.pts), ccw(x.pts)) > 0.7 * x.area), t = ici.reduce((q, x) => q + x.area, 0);
          if (ici.length && ici.length <= 4 && t < 0.45 * f.area && f.area - t >= 4) { let P = ccw(f.pts); for (const x of ici) { P = P && polyDiff(P, ccw(x.pts)); } if (P && P.length >= 3 && Math.abs(Math.abs(polyArea(P)) - (f.area - t)) < 0.15 * f.area) { f.pts = P; f.area = Math.abs(polyArea(P)); f.bb = bbox(P); ips.set(f, interiorPoint(P)); } } }
        const ip = ips.get(f), fb = f.bb;
        if (adli.some(x => !(x.bb.x1 < fb.x0 || x.bb.x0 > fb.x1 || x.bb.y1 < fb.y0 || x.bb.y0 > fb.y1) && (inPoly(ip, x.pts) || inPoly(interiorPoint(x.pts), f.pts) || interArea(ccw(f.pts), ccw(x.pts)) > Math.max(0.1, 0.05 * f.area)))) continue;
        const ek = { kapi: 0, gecis: 0, pencere: 0 };
        for (const q of kapi) if (q.yan.some(p => p.x > fb.x0 && p.x < fb.x1 && p.y > fb.y0 && p.y < fb.y1 && inPoly(p, f.pts))) ek[q.tur]++;
        for (const q of kD) { const ns = q.c && q.s && q.e ? [q.s, q.e].map(t => ({ x: (q.c.x + t.x) / 2, y: (q.c.y + t.y) / 2 })) : [q.mid]; if (ns.some(m => m.x > fb.x0 - 0.5 && m.x < fb.x1 + 0.5 && m.y > fb.y0 - 0.5 && m.y < fb.y1 + 0.5 && distToBoundary(m, f.pts) <= 0.25)) ek.kapi++; }
        for (const q of pen) if (q.mid.x > fb.x0 - 0.9 && q.mid.x < fb.x1 + 0.9 && q.mid.y > fb.y0 - 0.9 && q.mid.y < fb.y1 + 0.9 && distToBoundary(q.mid, f.pts) <= (q.blok ? Math.min(0.8, duvarT + 0.35) : q.d / 2 + 0.12)) ek.pencere++;
        // iki duvar arasında kalan uzun dar boşluk (duvar gövdesi, dilatasyon) mekân değildir
        if (!f.ciz && !ek.kapi && !ek.gecis) { const ort = 2 * f.area / polyLen(f.pts, true); if ((f.area >= 0.8 && ort < 0.32) || (f.area >= 2 && ort < 0.4)) continue; const g = 2 * d.r, oran = f.area / (g * g); if ((g <= 0.5 && oran >= 3.2) || (g < 0.8 && oran >= 6)) continue; }
        kal.push({ f, d, ek, ip });
      }
      // balkon, teras: dışarı açılan kapının (ya da pencere kapının) önünde parapet, korkuluk, döşeme kenarı çizgisiyle kapanan alan
      { const dis = []; for (const q of kapi.concat(pen.filter(p => p.yan && p.w >= 0.65))) { const [a, b] = q.yan.map(p => Y1.at(p)); if (!a === !b) continue; dis.push(a ? q.yan[1] : q.yan[0]); }
        for (const p of prims) { if (roleOf(p.layer) !== 'window' || p.t === 'text') continue; const pts = p.t === 'seg' ? [p.a, p.b] : p.t === 'poly' ? p.pts : null; if (!pts) continue; for (let i = 0; i + 1 < pts.length; i++) { const u = pts[i], v = pts[i + 1], L = Math.hypot(v.x - u.x, v.y - u.y); if (L < 0.75 || L > 7 || !inB(u)) continue; const m = { x: (u.x + v.x) / 2, y: (u.y + v.y) / 2 }, nx = -(v.y - u.y) / L * 0.4, ny = (v.x - u.x) / L * 0.4, a = { x: m.x + nx, y: m.y + ny }, b = { x: m.x - nx, y: m.y - ny }, fa = Y1.at(a), fb = Y1.at(b); if (!fa !== !fb && !dis.some(q => Math.hypot(q.x - (fa ? b : a).x, q.y - (fa ? b : a).y) < 0.6)) dis.push(Object.assign(fa ? b : a, { n: fa ? { x: -nx / 0.4, y: -ny / 0.4 } : { x: nx / 0.4, y: ny / 0.4 } })); } }
        if (dis.length && dis.length < 400) { const aux = [];
          for (const p of prims) { const r = roleOf(p.layer); if (r === 'wall' || r === 'column' || r === 'room' || r === 'ignore' || r === 'ignore_all' || p.t === 'text' || p.t === 'dim' || p.t === 'hatch' || p.t === 'circle' || (p.t === 'arc' && isDoorArc(p)) || isFurniture(p)) continue; const nl = norm(p.layer); if (RX.plaster.test(nl) || /OLCU|AKS|DIM|GRID|YAZI|TEXT|TEFRIS|MOBILYA|ESYA|FURN|TARAMA|HATCH|KOT|BITKI|PEYZAJ/.test(nl)) continue; const pu = /KORKULUK|PARAPET|BALKON|TERAS|HARPUSTA|RAILING/.test(nl) ? 2 : /IZDUSUM|KESIK|SACAK|KIRIS|HIDDEN/.test(nl) || /DASH|HIDDEN|KESIK/.test(norm(p.lt || '')) ? 0 : 1;
            const e = (a, b) => { if (inB(a) || inB(b)) aux.push({ a, b, L: p.layer, pu }); }; if (p.t === 'seg') e(p.a, p.b); else if (p.pts) { const n = p.pts.length; for (let i = 0; i + 1 < n; i++) e(p.pts[i], p.pts[i + 1]); if (p.closed) e(p.pts[n - 1], p.pts[0]); } }
          const ax = tekil(aux), qa = MEK.izgara(ax, 2), S1 = tekil(S0.concat(kanitsiz.filter(o => !acik.has(o)).flatMap(seg2))), qs = MEK.izgara(S1, 2), bul = [], T1 = Date.now();
          for (const p of dis) { if (bul.some(f => inPoly(p, f.pts))) continue; const R = 9;
            // önünde 0,3–5 m içinde paralel, iki yanında da bir çizgi yoksa balkon aranmaz
            if (p.n) { const h1 = MEK.isin(p, p.n.x, p.n.y, 5, ax, qa); if (!h1) continue; const m = { x: p.x + p.n.x * Math.min(0.3, h1.t / 2), y: p.y + p.n.y * Math.min(0.3, h1.t / 2) }; if (![1, -1].every(k => MEK.isin(m, -p.n.y * k, p.n.x * k, 12, ax, qa) || MEK.isin(m, -p.n.y * k, p.n.x * k, 12, S1, qs))) continue; }
            const yak = [...qa(p.x - R, p.y - R, p.x + R, p.y + R)].map(i => ax[i]), duv = [...qs(p.x - R, p.y - R, p.x + R, p.y + R)].map(i => S1[i]); if (!yak.length || yak.length > 6000 /* tarama çizgisi yığını: içinden uydurma yer çıkar (süre için değil) */) continue;
            const kat = [...new Set(yak.map(a => a.L))], set = kat.slice(0, 14).map(L => yak.filter(a => a.L === L)); if (kat.length > 1) set.push(yak.filter(a => a.pu > 0)); let en = null;
            // bu katmanın hiçbir çizgisi, araya duvar girmeden buradan görülmüyorsa çevresini o katman kapatmıyordur
            const YN = [], ND = 24; for (let k = 0; k < ND; k++) { const ux = Math.cos(k * 2 * Math.PI / ND + 0.03), uy = Math.sin(k * 2 * Math.PI / ND + 0.03), h = MEK.isin(p, ux, uy, 13, S1, qs); YN.push([ux, uy, h ? h.t : 13]); }
            const gorur = st => st.some(a => YN.some(([ux, uy, m]) => { const ex = a.b.x - a.a.x, ey = a.b.y - a.a.y, d = ux * ey - uy * ex; if (Math.abs(d) < 1e-9) return false; const wx = a.a.x - p.x, wy = a.a.y - p.y, t = (wx * ey - wy * ex) / d, v = (wx * uy - wy * ux) / d; return t > 0 && t <= m + 0.02 && v >= 0 && v <= 1; }));
            for (const st of set) { if (!gorur(st) || !cevrili(p, 13, duv, st)) continue; const pu = Math.max(...st.map(a => a.pu)); let bf = null;
              for (const f of facesFromSegments(duv.concat(st.map(a => ({ a: a.a, b: a.b }))), { tol: 0.005, gap: 0.06, cell: 0.5, pencere: { x0: p.x - R, y0: p.y - R, x1: p.x + R, y1: p.y + R } }).faces) if (f.area >= 0.9 && f.area <= 80 && (!bf || f.area < bf.area) && inPoly(p, f.pts)) bf = f;
              if (!bf || MEK.enIc(bf.pts).r < 0.35) continue; if (F.some(g => g.area > 0.5 && inPoly(ips.get(g), bf.pts))) continue; if (!en || pu > en.pu || (pu === en.pu && bf.area > en.f.area)) en = { f: bf, pu }; }
            if (en) { const f = en.f; f.bb = bbox(f.pts); f.balkon = true; bul.push(f); } }
          // yapının ana doğrultusu: kenarlarının çoğu buna eğik giden yüzey çatı mahyası, saçak çizgisidir; balkon değildir
          const yon = (() => { const h = new Map(); for (const q of S0) { const L = Math.hypot(q.b.x - q.a.x, q.b.y - q.a.y); if (L < 0.3) continue; const k = ((Math.round(Math.atan2(q.b.y - q.a.y, q.b.x - q.a.x) * 180 / Math.PI) % 90) + 90) % 90; h.set(k, (h.get(k) || 0) + L); } let en = 0, ek = 0; for (const [k, v] of h) if (v > en) { en = v; ek = k; } return ek; })();
          const egik = P => { let e = 0, t = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b.x - a.x, b.y - a.y); let d = Math.abs((((Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI - yon) % 90) + 90) % 90); d = Math.min(d, 90 - d); t += L; if (d > 7) e += L; } return t ? e / t : 0; };
          for (const f of bul) { const ip = interiorPoint(f.pts), fb = f.bb; ips.set(f, ip); if (bolge.some(v => v.ek) && !bolge.some(v => !v.ek && ip.x >= v.x0 - 1 && ip.x <= v.x1 + 1 && ip.y >= v.y0 - 1 && ip.y <= v.y1 + 1) && !texts.some(t => MEK.adTuru(String(t.text).split('\n')[0]) === 'balkon' && inPoly(t.p, f.pts))) continue; if (egik(f.pts) > 0.35 && !texts.some(t => MEK.adTuru(String(t.text).split('\n')[0]) === 'balkon' && inPoly(t.p, f.pts))) continue; // adları yazılı planda balkonun da adı yazılıdır: çatı çizgisi, saçak ve bordür balkon sanılmasın
            if (adli.some(x => !(x.bb.x1 < fb.x0 || x.bb.x0 > fb.x1 || x.bb.y1 < fb.y0 || x.bb.y0 > fb.y1) && (inPoly(ip, x.pts) || interArea(ccw(f.pts), ccw(x.pts)) > Math.max(0.1, 0.05 * f.area)))) continue;
            const ek = { kapi: 0, gecis: 0, pencere: 0 }; for (const q of kapi) if (q.yan.some(p => inPoly(p, f.pts))) ek[q.tur]++; for (const q of pen) if (q.yan && q.yan.some(p => inPoly(p, f.pts))) { if (q.w >= 0.65 && !ek.kapi) ek.kapi++; else ek.pencere++; }
            kal.push({ f, d: MEK.enIc(f.pts), ek, ip }); balk.push(f); } dbg('balkon ' + balk.length); } }
      // açıklıkların iki yanındaki mekânlar
      const kayit = new Map(kal.map(o => [o.f, o])); for (const [a, b] of icIce) { let c = b; while (icIce.has(c)) c = icIce.get(c); if (kayit.has(c)) kayit.set(a, kayit.get(c)); }
      const yer = p => { for (const x of cizili.concat(balk)) if (p.x > x.bb.x0 && p.x < x.bb.x1 && p.y > x.bb.y0 && p.y < x.bb.y1 && inPoly(p, x.pts)) return x; return Y1.at(p); };
      for (const o of kal) o.kom = [];
      const bagla = (q, tur) => { if (!q.yan) return; const [a, b] = q.yan.map(yer), A1 = kayit.get(a), B1 = kayit.get(b); if (A1 === B1) return; if (A1) A1.kom.push({ o: B1 || null, ic: !!b, tur, w: q.w }); if (B1) B1.kom.push({ o: A1 || null, ic: !!a, tur, w: q.w }); };
      for (const q of kapi) bagla(q, q.tur); for (const q of pen) bagla(q, 'pencere');
      // bağımsız küçük dikdörtgen: en az 25x30 cm, kolon kesiti
      const kolonMu = (f, d) => { if (f.area < 0.06 || f.area > 1.8 || 2 * d.r < 0.18) return false; const o = MEK.dondurulmusKutu(f.pts); return f.area > 0.88 * o.w * o.h && Math.max(o.w, o.h) >= 0.28 && Math.max(o.w, o.h) <= 3.2; };
      let n = 0; const say = {};
      for (const o of kal) { const { f, d, ek } = o;
        const ic = o.icr = MEK.icerik(f, icinde(f), roleOf, fl.inserts);
        const icPen = o.kom.filter(k => k.tur === 'pencere' && k.ic), asn = icPen.filter(k => k.w >= 0.7 && k.w <= 1.45);
        o.asnKapi = !ek.kapi && !ek.gecis && asn.length === 1 ? asn[0].w : 0; o.islakPen = icPen.filter(k => k.w < 1.45).length - (o.asnKapi ? 1 : 0); }
      for (const o of kal) { const { f, d, ek, asnKapi, islakPen } = o, ic = o.icr; o.area = f.area;
        o.yz = texts.filter(t => t.p.x > f.bb.x0 && t.p.x < f.bb.x1 && t.p.y > f.bb.y0 && t.p.y < f.bb.y1 && inPoly(t.p, f.pts)).map(t => String(t.text).split('\n')[0].trim());
        const saft = o.saft = o.yz.find(t => SHAFT_RX.test(norm(t).trim())) || (f.area < 8 ? o.yz.find(t => /(^|[ .])SAFTI?$/.test(norm(t).trim())) || (f.area < 4 && texts.some(t => t.p.x > f.bb.x0 && t.p.x < f.bb.x1 && t.p.y > f.bb.y0 && t.p.y < f.bb.y1 && /^(ATIK|COP)\b.*BACA(SI)?$/.test(norm(t.text).replace(/\s+/g, ' ').trim()) && inPoly(t.p, f.pts)) ? 'atık bacası' : undefined) : undefined), kapali = !ek.kapi && !ek.gecis;
        if (kapali && f.area < 0.35 && !ic.capraz && !saft) continue;
        if (!saft && kapiSupurmesi(f.pts)) { say.supurme = (say.supurme || 0) + 1; continue; } // çeyrek daire: kapının süpürdüğü yer
        // eni 50 cm'den dar yer oda ya da şaft olamaz (kolon gövdesi, duvarın iki yüzü arası); içinde baca dairesi, boşluk çarpısı ya da yazısı varsa kalır
        if (kapali && !saft && !ic.capraz && 2 * d.r < 0.5 && !texts.some(q => q.p.x > f.bb.x0 && q.p.x < f.bb.x1 && q.p.y > f.bb.y0 && q.p.y < f.bb.y1 && areaTextValue(q.text) !== null && inPoly(q.p, f.pts)) && !icinde(f).some(p => p.t === 'circle' && p.r >= 0.04 && p.r <= 0.25)) { if (kolonMu(f, d)) kolonEk.push({ pts: f.pts, area: f.area }); continue; }
        if (kapali && f.area > 60 && !ek.pencere) { elenen.push({ pts: f.pts, area: f.area, perim: polyLen(f.pts, true), bbox: f.bb, texts: [], _elenen: true }); continue; } // duvarla çevrili bahçe, avlu; alanı yazılı bir odanın kopuk parçasıysa aşağıda ona katılır
        // kenarın ne kadarı dışarıya bakıyor: kenar ortalarından duvar kalınlığı kadar dışarıdaki nokta hiçbir yüzeyde değilse dışarısı
        let dis = 0, disInce = 0; const per = o.per = polyLen(f.pts, true); for (let i = 0; i < f.pts.length; i++) { const a = f.pts[i], b = f.pts[(i + 1) % f.pts.length], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 0.2) continue; const nx = (b.y - a.y) / L, ny = -(b.x - a.x) / L; const q = { x: (a.x + b.x) / 2 + nx * (duvarT + 0.15), y: (a.y + b.y) / 2 + ny * (duvarT + 0.15) }; if (!Y1.at(q)) { dis += L; const h = MEK.isin({ x: (a.x + b.x) / 2 + nx * 0.02, y: (a.y + b.y) / 2 + ny * 0.02 }, nx, ny, 0.6, S0, qS0); if (!h || h.t < 0.11) disInce += L; } }
        const t = o.t = MEK.turBul({ area: f.area, r: d.r, perim: per, kapi: ek.kapi, gecis: ek.gecis, pencere: ek.pencere, disPay: dis / per, disInce: dis ? disInce / dis : 0, kolonMax, ic, asnKapi, islakPen, parapet: f.balkon });
        if (saft) { t.ad = titleCase(saft); t.tur = /HAVA|AYDINLIK|GALERI|^H/.test(norm(saft)) ? 'havabosluk' : /ASANSOR/.test(norm(saft)) ? 'asansor' : 'saft'; t.kanit.unshift('çizimdeki yazı: ' + saft); t.guven = 0.95; } else if (ASNONU.some(q => inPoly(q, f.pts))) { t.ad = 'Hol'; t.tur = 'hol'; t.kanit.unshift('asansör kapısının önü'); t.guven = 0.9; } }
      MEK.daireTahmini(kal.filter(o => o.t));
      { const ek2 = []; for (const o of kal) { if (!o.t || o.t.tur !== 'merdiven' || o.f.ciz || o.f.area < 9) continue; const kp = kapi.flatMap(q => q.yan).filter(p => inPoly(p, o.f.pts)); if (!kp.length) continue;
          const m = MEK.merdivenAyir(o.f, o.icr, kp, clipHalf); if (!m) continue; { const hf = { pts: m.hol, area: Math.abs(polyArea(m.hol)), bb: bbox(m.hol) }; if (MEK.icerik(hf, icinde(hf), roleOf, fl.inserts).basamak >= 4) continue; } /* hol denen parçada da bir kol var: dört yanı basamaklı kova bölünmez */ const cc = pts => polyArea(pts) < 0 ? pts.slice().reverse() : pts;
          const mk = (pts, tur, ad, kanit) => { const q = cc(pts), a = Math.abs(polyArea(q)); return { f: { pts: q, area: a, bb: bbox(q) }, per: polyLen(q, true), yz: o.yz.filter(() => false), saft: null, t: { tur, ad, guven: 0.8, kanit } }; };
          o.t = null; ek2.push(mk(m.merdiven, 'merdiven', 'Merdiven', [`${o.icr.basamak} paralel basamak çizgisi`, 'holden ilk basamak çizgisinde ayrıldı']), mk(m.hol, 'hol', 'Hol', [`${kp.length} kapı açılıyor`, 'merdivenden ilk basamak çizgisinde ayrıldı'])); }
        kal.push(...ek2); }
      for (const { f, t, yz, saft, per } of kal) { if (!t) continue;
        const adYazi = yz.find(x => nameScore(x) >= 4 && !SHAFT_RX.test(norm(x).trim()) && !/^(KOMBI|KLIMA|DOLAP|GARDIROP|VESTIYER|BUZDOLABI|FIRIN|OCAK)\b/.test(norm(x).trim()) && !(t.tur === 'balkon' && MEK.adTuru(x) !== 'balkon')), bosluk = t.tur === 'havabosluk' || t.tur === 'saft';
        const bol = x => norm(x).replace(/\s*[\/|\n-]\s*/g, ' ').trim(), yakinGiris = () => texts.some(q => q.p.x > f.bb.x0 - 0.5 && q.p.x < f.bb.x1 + 0.5 && q.p.y > f.bb.y0 - 0.5 && q.p.y < f.bb.y1 + 0.5 && (/(^| )RAMPA( |$)/.test(bol(String(q.text))) || /^\d{1,2} ?X ?\d{1,2}[.,]\d+ ?\/ ?\d{2}/.test(norm(String(q.text)).trim()))) && texts.some(q => q.p.x > f.bb.x0 - 3 && q.p.x < f.bb.x1 + 3 && q.p.y > f.bb.y0 - 3 && q.p.y < f.bb.y1 + 3 && /^(BINA|ANA|BLOK|APARTMAN|YAPI) GIRIS|MAIN ENTRANCE/.test(bol(String(q.text))) && distToBoundary(q.p, f.pts) < 2.5); // "BİNA / GİRİŞİ" yazısı basamakların önünde durur
        const giris = t.tur === 'balkon' && !adYazi && (yz.some(x => GIRIS_AD.test(bol(x))) || yakinGiris()); if (giris) t.kanit = ['çizimdeki yazı: bina girişi']; if (t.tur === 'balkon' && !adYazi && yz.some(x => MARKIZ_AD.test(norm(x)))) continue; // kapı üstü saçağı: aşağıda dış gezgin ölçer
        rooms.push({ pts: f.pts, area: f.area, perim: per, src: f.ciz ? f.r.src : 'duvar çizgilerinden', layer: f.ciz ? f.r.layer : '', exArea: 0, _adsiz: true, disTur: giris ? 'giris' : undefined, _ad: giris ? 'Bina girişi' : adYazi || (saft ? t.ad : t.ad + ' (tahmin)'), _lbl: t.ad, tahmin: { tur: t.tur, guven: t.guven, kanit: t.kanit }, bosluk,
          note: `oda yazısı yok; tür çizimden tahmin edildi: ${t.kanit.join(', ')} (güven %${Math.round(t.guven * 100)})` });
        n++; say[t.tur] = (say[t.tur] || 0) + 1;
      }
      duvardakiAd();
      // aynı yeri kaplayan zayıf yazılı yüzey düşer, tahmin edilen mekân kalır
      { const Y2 = rooms.filter(r => r._adsiz); for (const z of zayif) { const zb = bbox(z.pts), zc = ccw(z.pts); let ort = 0; for (const y of Y2) { const b = bbox(y.pts); if (b.x1 < zb.x0 || b.x0 > zb.x1 || b.y1 < zb.y0 || b.y0 > zb.y1) continue; ort += interArea(zc, ccw(y.pts)); } if (ort > 0.6 * z.area) { const i = rooms.indexOf(z); if (i >= 0) rooms.splice(i, 1); } } }
      dbg('adsız mekân ' + n + ' ' + JSON.stringify(say) + ', yüzey ' + F.length + ', ' + (Date.now() - T0a) + ' ms');
    }
    // kaba duvara oturtma (duvar çizgilerinden bulunan odalar)
    {
      const query = rooms.some(r => r.src === 'duvar çizgilerinden') ? getWallQuery() : null;
      if (query) {
        for (const r of rooms) {
          if (r.src !== 'duvar çizgilerinden') continue;
          const np = snapPolygonToWalls(r.pts, query, 0.05);
          if (!np) continue;
          const na = Math.abs(polyArea(np));
          r.snapFrom = r.area; r.pts = polyArea(np) < 0 ? np.slice().reverse() : np; r.area = na - (r.exArea || 0); r.perim = polyLen(r.pts, true);
        }
      }
    }
    mode = rooms.some(r => r.src === 'duvar çizgilerinden') ? (rooms.some(r => r.src !== 'duvar çizgilerinden') ? 'hybrid' : 'face') : 'poly';

    // kapı eşiği ya da komşu oda altına sızan 3 cm'den ince çıkıntılar odaya ait değildir
    for (const r of rooms) {
      if (!r.pts || r.pts.length < 6) continue;
      const t = trimFingers(r.pts, 0.03, 0.12);
      if (t.cut > 1e-4) { r.pts = t.pts; r.area -= t.cut; r.perim = polyLen(r.pts, true); r.fingerCut = (r.fingerCut || 0) + t.cut; }
    }
    // birbirinin aynısı çizilmiş katlar: birinde birleşen ya da kaçan oda, öbür katta temiz bulunduysa oradan onarılır
    if (BIR && rooms.length >= 6) { try { const t0 = Date.now(), adT = texts.filter(t => nameScore(t.text) >= 4).map(t => ({ p: t.p, s: norm(t.text.split('\n')[0]).trim() }));
      const adN = P => { const b = bbox(P), s = new Set(); for (const t of adT) if (t.p.x > b.x0 && t.p.x < b.x1 && t.p.y > b.y0 && t.p.y < b.y1 && inPoly(t.p, P)) s.add(t.s); return s.size; };
      const k = BIR.kardesOnar({ rooms, prims, rol: roleOf, adN, iz: typeof process !== 'undefined' && process.env && process.env.MDEBUG ? m => dbg('  kardeş ' + m) : null }); if (k.bolunen || k.eklenen) warnings.push(`${k.bolunen + k.eklenen} odanın sınırı bu katta kapanmıyordu; aynı çizilmiş öbür kattan tamamlandı${k.bolunen ? ` (${k.bolunen} birleşmiş alan bölündü)` : ''}.`);
      dbg('kardeş kat: ' + JSON.stringify(k) + ' ' + (Date.now() - t0) + ' ms'); } catch (e) { asamaHatasi('kardeş kat', e); } }
    if (ikinciArama) { ikinciArama(); duvardakiAd(); }
    // kapı ağızları duvar yüzüne getirilir: eğik kapanan kapı 3 cm içeri, geçiş eşiği 10 cm dışarı kaçırmasın
    { const wq = rooms.some(r => r.src === 'duvar çizgilerinden') ? getWallQuery() : null; let n = 0; if (wq) for (const r of rooms) { if (r.src !== 'duvar çizgilerinden' || !r.pts || r.pts.length > 400) continue; const Q = MEK.agizDuzelt(r.pts, wq); if (!Q) continue; const a = Math.abs(polyArea(r.pts)), b = Math.abs(polyArea(Q)); if (!(b > 0.8 * a && b < 1.1 * a)) continue; r.pts = polyArea(Q) < 0 ? Q.slice().reverse() : Q; r.area += b - a; r.perim = polyLen(r.pts, true); if (Math.abs(b - a) > 0.004) n++; } if (n) dbg('kapı ağzı düzeltilen oda ' + n); }
    if (typeof process !== 'undefined' && process.env && process.env.MSINIR && closureSrc) require('fs').writeFileSync(process.env.MSINIR, require('v8').serialize({ sinir: closureSrc.sinir }));
    // duvarların içeri dönüp çevrelediği niş (çamaşır makinesi, dolap yeri): ağzında duvar yoksa odanın parçasıdır. Projede yazan alan nişi saymadığında ağzı kapatılmış yorum seçiliyordu; niş ayrı yer olarak eklenir, aşağıdaki 85 cm kuralı onu odasına katar
    if (closureSrc && rooms.length) { try { const wq = getWallQuery(), ek = []; const duvarda = (x, y, ux, uy) => !!wq && wq(x - 0.05, y - 0.05, x + 0.05, y + 0.05).some(w => { const sx = w.b.x - w.a.x, sy = w.b.y - w.a.y, l = Math.hypot(sx, sy); if (l < 0.05 || Math.abs((sx * uy - sy * ux) / l) > 0.1) return false; const o = ((x - w.a.x) * sx + (y - w.a.y) * sy) / (l * l); return o > -0.02 && o < 1.02 && Math.abs((x - w.a.x) * sy - (y - w.a.y) * sx) / l < 0.03; });
      for (const r of rooms) { if (r.src !== 'duvar çizgilerinden' || r._adsiz || r.disTur || r.area > 80 || !r.pts || r.pts.length > 300) continue; const ip = interiorPoint(r.pts), rb = bbox(r.pts), R = ccw(r.pts);
        for (const f of closureSrc.faces) { if (f.area < r.area + 0.3 || f.area > r.area + 3) continue; const b = f.bb || (f.bb = bbox(f.pts)); if (rb.x0 < b.x0 - 0.1 || rb.x1 > b.x1 + 0.1 || rb.y0 < b.y0 - 0.1 || rb.y1 > b.y1 + 0.1 || !inPoly(ip, f.pts)) continue; const F = ccw(f.pts); if (interArea(F, R) < 0.97 * r.area) continue;
          const N = polyDiff(F, R); if (!N || N.length < 3) continue; const na = Math.abs(polyArea(N)), en = 2 * MEK.enIc(N).r; if (Math.abs(na - (f.area - r.area)) > 0.05 * na + 0.02 || en < 0.5 || en >= 1.1) continue;
          if (texts.some(t => inPoly(t.p, N) && !ESYA.includes(t)) || rooms.some(q => q !== r && !inPoly(ip, q.pts) && interArea(ccw(q.pts), ccw(N)) > 0.05)) continue; // içinde başka yer adı ya da ölçüsü yazan parça niş değildir
          let agiz = 0, agizDuvar = 0, yan = 0, yanDuvar = 0; for (let i = 0; i < N.length; i++) { const a = N[i], c = N[(i + 1) % N.length], L = Math.hypot(c.x - a.x, c.y - a.y); if (L < 0.02) continue; const k = Math.max(2, Math.round(L / 0.05)), ux = (c.x - a.x) / L, uy = (c.y - a.y) / L; for (let j = 0; j < k; j++) { const t = L * (j + 0.5) / k, x = a.x + ux * t, y = a.y + uy * t, d = duvarda(x, y, ux, uy) ? L / k : 0; if (distToBoundary({ x, y }, r.pts) < 0.03 && r.pts.some((p, m) => { const q = r.pts[(m + 1) % r.pts.length], l = Math.hypot(q.x - p.x, q.y - p.y); return l > 0.05 && Math.abs((q.x - p.x) * uy - (q.y - p.y) * ux) / l < 0.1 && ((x - p.x) * (q.x - p.x) + (y - p.y) * (q.y - p.y)) / (l * l) > 0 && ((x - p.x) * (q.x - p.x) + (y - p.y) * (q.y - p.y)) / (l * l) < 1 && Math.abs((x - p.x) * (q.y - p.y) - (y - p.y) * (q.x - p.x)) / l < 0.03; })) { agiz += L / k; agizDuvar += d; } else { yan += L / k; yanDuvar += d; } } }
          if (agiz < 0.6 || agizDuvar > 0.25 * agiz || yanDuvar < 0.9 * yan) continue; ek.push({ pts: ccw(N), area: na, perim: polyLen(N, true), src: 'duvar çizgilerinden', layer: '', exArea: 0, _adsiz: true, _ad: 'Niş', _lbl: 'Niş', tahmin: { tur: 'nis', guven: 0.9, kanit: ['üç yanı duvar, ağzında duvar yok'] }, note: 'komşu odaya açık niş; yazılı alana katılmamış' }); break; } }
      if (ek.length) { rooms.push(...ek); dbg('duvarla çevrili açık niş ' + ek.length + ' = ' + ek.reduce((t, q) => t + q.area, 0).toFixed(2) + ' m²'); } } catch (e) { asamaHatasi('niş', e); } }
    // ayrı kalmış eşya nişi kendi adını alır; 0,3 m²'den küçük, şaft olmayan tahmin mekân sayılmaz
    for (let i = rooms.length - 1; i >= 0; i--) { const r = rooms[i]; if (!r._adsiz || r.area > 1.6) continue; const b = bbox(r.pts), e = ESYA.find(t => t.p.x > b.x0 && t.p.x < b.x1 && t.p.y > b.y0 && t.p.y < b.y1 && inPoly(t.p, r.pts)); if (e) { r._ad = String(e.text).split('\n')[0].trim() + ' nişi'; r._lbl = r._ad; r.tahmin = { tur: 'nis', guven: 0.9, kanit: ['içinde eşya adı yazıyor'] }; r.note = 'komşu odaya açık niş; yazılı alana katılmamış'; } else if (r.area < 0.3 && !r.bosluk && !/^(saft|havabosluk|asansor)$/.test((r.tahmin || {}).tur || '')) rooms.splice(i, 1); }
    // --- dışarıdaki hayali gezgin: her katın dış çevresi dolaşılır, duvardan çıkıp duvara dönen çizgilerin çevirdiği balkon, teras, giriş ve markizler bulunur
    const GEZ = { kat: [], markiz: [], dis: 0 };
    if (closureSrc && rooms.length >= 3 && opts.gezgin !== false) { try { const t0 = Date.now(); let ek = 0;
      const kap = doors.concat(windows).filter(d => d.mid).map(d => ({ m: d.mid, w: d.w || 0.9 })).concat(ACIK.map(o => ({ m: o.mid, w: o.w })));
      const merd = new Set(), aux = [], zayif = []; for (const p of prims) { if (p.t !== 'seg' && p.t !== 'poly' && p.t !== 'spline') continue; const r = roleOf(p.layer); if (r === 'wall' || r === 'column' || r === 'room' || r === 'ignore_all' || isFurniture(p)) continue; const nl = norm(p.layer); if (RX.plaster.test(nl) || (r === 'ignore' && FURN_RX.test(nl)) || /OLCU|AKS|DIM|GRID|TEFRIS|MOBILYA|ESYA|FURN|TARAMA|HATCH|KOT|BITKI|PEYZAJ|AGAC/.test(nl)) continue;
        const gizli = r === 'ignore' || /YAZI|TEXT/.test(nl), pu = gizli ? 0 : /KORKULUK|PARAPET|BALKON|TERAS|HARPUSTA|RAILING/.test(nl) ? 2 : /IZDUSUM|KESIK|SACAK|KIRIS|HIDDEN/.test(nl) || /DASH|HIDDEN|KESIK/.test(norm(p.lt || '')) ? 0 : 1;
        const e = (a, b) => { const o = { a, b, L: p.layer, pu }; (gizli ? zayif : aux).push(o); if (r === 'stair') merd.add(o); }; if (p.t === 'seg') e(p.a, p.b); else { const n = p.pts.length; if (n > 400) continue; for (let i = 0; i + 1 < n; i++) e(p.pts[i], p.pts[i + 1]); if (p.closed) e(p.pts[n - 1], p.pts[0]); } }
      const RB = rooms.map(r => bbox(r.pts)), ilk = t => String(t.text).split('\n')[0].trim(), adliBalkon = texts.some(t => MEK.adTuru(ilk(t)) === 'balkon' && rooms.some((r, i) => t.p.x > RB[i].x0 && t.p.x < RB[i].x1 && t.p.y > RB[i].y0 && t.p.y < RB[i].y1 && inPoly(t.p, r.pts)));
      const markizY = texts.filter(t => MARKIZ_AD.test(norm(ilk(t))) && ilk(t).length < 40);
      for (const g of clusterBoxes(RB, 3)) { const rs = g.members.map(i => rooms[i]), top = rs.reduce((t, r) => t + r.area, 0); if (rs.length < 3 || top < 25 || g.x1 - g.x0 > 400 || g.y1 - g.y0 > 400) continue; 
        const B = { x0: g.x0 - 7, y0: g.y0 - 7, x1: g.x1 + 7, y1: g.y1 + 7 }, ic = s => Math.max(s.a.x, s.b.x) > B.x0 && Math.min(s.a.x, s.b.x) < B.x1 && Math.max(s.a.y, s.b.y) > B.y0 && Math.min(s.a.y, s.b.y) < B.y1, my = markizY.filter(t => t.p.x > B.x0 && t.p.x < B.x1 && t.p.y > B.y0 && t.p.y < B.y1), segG = closureSrc.sinir.filter(ic), auxG = aux.filter(ic), yaz = texts.filter(t => t.p.x > B.x0 && t.p.x < B.x1 && t.p.y > B.y0 && t.p.y < B.y1);
        // balkonlar dolu sayılmadan dolaşılır: böylece onların da korkuluğun dış çizgisine kadar alanı bilinir
        const acikMek = r => (r.tahmin && r.tahmin.tur === 'balkon') || MEK.adTuru(r._lbl || r._ad || '') === 'balkon' || yaz.some(t => MEK.adTuru(ilk(t)) === 'balkon' && inPoly(t.p, r.pts) && r.area < 200 && !yaz.some(o => nameScore(o.text) >= 4 && MEK.adTuru(ilk(o)) !== 'balkon' && inPoly(o.p, r.pts))), balkonlar = rs.filter(acikMek), kapaliO = rs.filter(r => !balkonlar.includes(r));
        const gez = (ax, od) => MEK.gezDis({ segs: segG, odalar: (od || rs).map(r => r.pts), aux: ax, yuzeyler: facesFromSegments }), K = gez(auxG, kapaliO.length >= 2 ? kapaliO : rs); if (!K) continue;
        for (const r of balkonlar) { const c0 = ccw(r.pts); let en = null, eo = 0; for (const f of K.liste) { const o = interArea(c0, ccw(f.dis)); if (o > eo) { eo = o; en = f; } } if (en && eo > 0.75 * r.area && en.brut >= r.area * 0.98 && en.brut < r.area * 1.45) { r.brutAlan = en.brut; r.brutPts = en.dis; r.gezL = en.L;
          // döşeme, korkuluğun iç yüzüne kadardır: bütün balkonlarda aynı çizgi kullanılır (kimi iç, kimi dış çizgiden ölçülmesin)
          if (!en.izgara && en.area > 0.8 * r.area && en.area <= r.area * 1.06 && Math.abs(en.area - r.area) > 0.004 * r.area) { const wq = getWallQuery(), N = (wq && MEK.agizDuzelt(en.pts, wq)) || en.pts; r.pts = polyArea(N) < 0 ? N.slice().reverse() : N; r.area = Math.abs(polyArea(N)); r.perim = polyLen(r.pts, true); } } } const kayit = { x: (g.x0 + g.x1) / 2, y: (g.y0 + g.y1) / 2, cevre: K.cevre, bulunan: 0, kapisiz: [] }; GEZ.kat.push(kayit); GEZ.dis += K.cevre;
        if (my.length) { const yk = zayif.filter(s => ic(s) && my.some(t => distSeg(t.p, s.a, s.b) < 8)); if (yk.length) { const Z = gez(yk); if (Z) for (const f of Z.liste) if (my.some(t => inPoly(t.p, f.dis))) K.liste.push(f); } }
        if (typeof process !== 'undefined' && process.env && process.env.MGEZ) for (const f of K.liste) console.log('GEZ', f.L.slice(0, 40), f.pu, f.area.toFixed(2), f.brut.toFixed(2), 'yas', f.yas.toFixed(1), Object.values(f.kutu).map(v => v.toFixed(1)).join(' '));
        for (const f of K.liste) { if (kapiSupurmesi(f.pts)) continue; const P = f.pts, D = f.dis, yz = yaz.filter(t => inPoly(t.p, D)), markiz = yz.find(t => MARKIZ_AD.test(norm(ilk(t)))), ad = yz.find(t => MEK.adTuru(ilk(t)) === 'balkon'), gir = yz.find(t => GIRIS_AD.test(norm(ilk(t)))), fb = bbox(P), d = MEK.enIc(P), kn = kap.filter(q => q.w >= 0.6 && q.m.x > fb.x0 - 1 && q.m.x < fb.x1 + 1 && q.m.y > fb.y0 - 1 && q.m.y < fb.y1 + 1 && distToBoundary(q.m, P) < 0.45), bas = [...merd].filter(q => { const m = { x: (q.a.x + q.b.x) / 2, y: (q.a.y + q.b.y) / 2 }; return m.x > fb.x0 && m.x < fb.x1 && m.y > fb.y0 && m.y < fb.y1 && inPoly(m, D); }).length;
          if (markiz) { const db = bbox(D); if (!GEZ.markiz.some(m => Math.hypot(m.ip.x - (db.x0 + db.x1) / 2, m.ip.y - (db.y0 + db.y1) / 2) < 0.5)) GEZ.markiz.push({ ad: 'Markiz', pts: D, area: f.brut, cevre: polyLen(D, true), ip: { x: (db.x0 + db.x1) / 2, y: (db.y0 + db.y1) / 2 }, L: f.L }); continue; }
          if (rooms.some((r, i) => { const b = RB[i] || bbox(r.pts); if (b.x1 < fb.x0 || b.x0 > fb.x1 || b.y1 < fb.y0 || b.y0 > fb.y1) return false; return interArea(ccw(P), ccw(r.pts)) > 0.15 * Math.min(f.area, r.area); })) continue;
          // içinde güçlü bir oda adı yazan, doğrama çizgisiyle kapanan yer dışarısı değil: cam cepheli oda (vitrinli dükkân)
          const oda = !ad && !gir && f.pu >= 0.5 ? yz.find(t => (nameScore(t.text) >= 4 || (nameScore(t.text) >= 1.4 && yz.some(o => o !== t && alanDeg(o) !== null && Math.hypot(o.p.x - t.p.x, o.p.y - t.p.y) < 2))) && !ESYA_AD.test(norm(ilk(t)).trim()) && !rooms.some((r, i) => RB[i] && t.p.x > RB[i].x0 && t.p.x < RB[i].x1 && t.p.y > RB[i].y0 && t.p.y < RB[i].y1 && inPoly(t.p, r.pts))) : null;
          if (oda && f.area >= 2 && f.area <= 1500 && f.yas >= 2) { kayit.bulunan++; ek++; rooms.push({ pts: polyArea(P) < 0 ? P.slice().reverse() : P, area: f.area, perim: polyLen(P, true), src: 'duvar çizgilerinden', layer: '', exArea: 0, _gezgin: true, note: 'binanın dışı dolaşılırken bulundu: cephesi duvar değil, ' + f.L.split(' + ')[0] + ' çizgisi (cam cephe)' }); continue; }
          if (d.r < 0.3 || f.area < 0.9 || f.area > (ad ? 400 : 60)) continue; let tur = null, guven = 0;
          if (ad) { tur = 'balkon'; guven = 0.95; } else if (gir) { tur = 'giris'; guven = 0.9; } else if (f.pu === 2 && kn.length && f.area >= 1) { tur = 'balkon'; guven = 0.8; } else if (f.pu === 2 && d.r >= 0.4 && f.area >= 1.5) { tur = 'balkon'; guven = 0.55; } else if (kn.length && f.area <= 25 && f.yas >= 1.2 && d.r >= 0.4 && /MERDIVEN|STAIR|ESCALERA|RAMPA|RAMP/.test(norm(f.L.split(' + ')[0]))) { tur = 'giris'; guven = 0.6; } else if (f.pu === 1 && !adliBalkon && kn.length && d.r >= 0.4 && d.r <= 2.2 && f.yas >= 1.2 && f.area <= 25) { tur = 'balkon'; guven = 0.5; }
          if (!tur) continue; kayit.bulunan++; ek++; if (!kn.length && tur === 'balkon') kayit.kapisiz.push({ x: d.x, y: d.y });
          const o = { pts: polyArea(P) < 0 ? P.slice().reverse() : P, area: f.area, perim: polyLen(P, true), src: 'duvar çizgilerinden', layer: '', exArea: 0, _gezgin: true, disTur: tur === 'giris' ? 'giris' : undefined, kapiYok: !kn.length && tur === 'balkon', brutAlan: f.brut < f.area * 1.45 ? f.brut : undefined, brutPts: f.brut < f.area * 1.45 ? D : undefined, note: 'binanın dışı dolaşılırken bulundu: ' + f.L.split(' + ')[0] + ' çizgisi duvardan çıkıp duvara dönüyor' + (kn.length || tur !== 'balkon' ? '' : ', çıkılan kapı okunamadı') };
          if (!ad) Object.assign(o, { _adsiz: true, _ad: tur === 'giris' ? 'Bina girişi' : 'Balkon (tahmin)', _lbl: tur === 'giris' ? 'Bina girişi' : 'Balkon', tahmin: { tur: 'balkon', guven, kanit: ['dışarıdan dolaşırken duvardan çıkıp duvara dönen çizgi'] } }); rooms.push(o); } }
      dbg('dış gezgin: ' + GEZ.kat.length + ' kat, çevre ' + GEZ.dis.toFixed(0) + ' m, eklenen ' + ek + ', markiz ' + GEZ.markiz.length + ', ' + (Date.now() - t0) + ' ms'); } catch (e) { asamaHatasi('dış gezgin', e); } }
    // kapalı otopark: rampa ağzı açık ya da plan komşu blokta kesilmiş olduğu için kapanmayan büyük mekân, adının çevresinden bulunur
    if (closureSrc && closureSrc.duvar && rooms.length >= 3) { try { const OT = texts.filter(t => /^(KAPALI |ACIK KAPALI )?OTOPARK( ALANI)?$/.test(norm(String(t.text).split('\n')[0]).trim())), RB = rooms.map(r => bbox(r.pts)), icte = q => rooms.some((r, i) => { const b = RB[i] || (RB[i] = bbox(r.pts)); return q.x > b.x0 && q.x < b.x1 && q.y > b.y0 && q.y < b.y1 && inPoly(q, r.pts); }); let sekil = null;
      for (const t of OT) { if (icte(t.p) || RB.filter(b => Math.hypot((b.x0 + b.x1) / 2 - t.p.x, (b.y0 + b.y1) / 2 - t.p.y) < 80).length < 3) continue;
        if (!sekil) { sekil = []; for (const p of prims) { const r = roleOf(p.layer); if (r === 'wall' || r === 'column' || p.t !== 'seg' && p.t !== 'poly' || isFurniture(p) || /AKS|AXIS|OLCU|^DIM|GRID|LOGO/.test(norm(p.layer))) continue; if (p.t === 'seg') sekil.push([p.a, p.b]); else if (p.pts.length >= 2 && p.pts.length <= 40) sekil.push(p.closed ? p.pts.concat([p.pts[0]]) : p.pts); } }
        const F = MEK.acikOtopark({ p: t.p, sinir: closureSrc.sinir, duvar: closureSrc.duvar.filter(q => q.w), sekil, yuzey: facesFromSegments }); if (!F) continue; const ici = rooms.filter(r => inPoly(interiorPoint(r.pts), F.pts)).length; if (ici < 2) continue;
        const P = cleanPoly(ccw(F.pts)); rooms.push({ pts: P, area: Math.abs(polyArea(P)), perim: polyLen(P, true), src: 'duvar çizgilerinden', layer: '', exArea: 0, _otopark: true, note: 'rampa ağzı ve komşu bloğun kesim çizgisi sınır sayıldı' }); for (const e of F.ek) KESIM.push(e); dbg('kapanmayan otopark bulundu ' + F.area.toFixed(1) + ' m², içinde ' + ici + ' mekân'); } } catch (e) { asamaHatasi('kapalı otopark', e); } }
    dbg('// --- adlar, çizimdeki alan y');
    // --- adlar, çizimdeki alan yazısı ---
    rooms.forEach((r, i) => {
      r.bbox = bbox(r.pts);
      r.ip = interiorPoint(r.pts);
      r.texts = texts.filter(t => t.p.x >= r.bbox.x0 && t.p.x <= r.bbox.x1 && t.p.y >= r.bbox.y0 && t.p.y <= r.bbox.y1 && inPoly(t.p, r.pts));
    });
    // bir metin birden çok odanın içindeyse (iç içe), en küçük odaya ver
    for (const t of texts) {
      const owners = rooms.filter(r => r.texts.includes(t));
      if (owners.length > 1) {
        owners.sort((a, b) => a.area - b.area);
        owners.slice(1).forEach(o => { o.texts = o.texts.filter(x => x !== t); });
      }
    }
    const adYazi1 = r => { let b = null, bs = 0; for (const t of r.texts) { const v = nameScore(t.text); if (v > bs) { bs = v; b = t; } } return b ? b.text.split('\n')[0].trim() : 'başka bir'; };
    // holün ortasında duran asansör ya da şaft (camlı, çelik kuleli): yazısını çevreleyen kapalı çizgi ayrı mekân olur, holün alanından düşülür
    for (const r of rooms.filter(q => q.area > 20 && q.texts.length)) {
      const T = r.texts.filter(t => /^(asansor|saft)$/.test(MEK.boslukTuru(t.text.split('\n')[0].trim(), '') || '')); if (!T.length || !r.texts.some(t => !T.includes(t) && nameScore(t.text) >= 1.4)) continue;
      for (const t of T) { const asn = MEK.boslukTuru(t.text.split('\n')[0].trim(), '') === 'asansor', al = [];
        for (const p of prims) { if (p.t !== 'poly' || !p.closed || p.pts.length < 4 || p.pts.length > 40) continue; const ro = roleOf(p.layer); if (ro === 'ignore' || ro === 'ignore_all' || isFurniture(p)) continue; const b = bbox(p.pts); if (t.p.x < b.x0 || t.p.x > b.x1 || t.p.y < b.y0 || t.p.y > b.y1) continue;
          const a = Math.abs(polyArea(p.pts)); if (a < (asn ? 1.2 : 0.15) || a > (asn ? 14 : 8) || a > r.area * 0.4 || !inPoly(t.p, p.pts) || !p.pts.every(q => inPoly(q, r.pts))) continue; al.push({ pts: p.pts, a, layer: p.layer }); }
        if (!al.length) continue; al.sort((u, v) => v.a - u.a);
        let w = alanDeg(t); if (!(w > 0)) { let ed = 1; for (const q of r.texts) { const v = alanDeg(q), d = Math.hypot(q.p.x - t.p.x, q.p.y - t.p.y); if (v > 0 && d < ed) { ed = d; w = v; } } }
        const ic = (w > 0 && al.find(q => Math.abs(q.a - w) < 0.06 * w)) || al.find(q => q.a < al[0].a * 0.92 && q.a > al[0].a * 0.5) || al[0], dis = al.find(q => q.a <= ic.a * 2.2);
        const pts = ccw(ic.pts), y = { pts, area: ic.a, perim: polyLen(pts, true), src: 'kapalı çoklu çizgi', layer: ic.layer, note: 'holün ortasındaki kapalı çizgiden', exArea: 0, bbox: bbox(pts), ip: interiorPoint(pts) };
        if (rooms.some(q => q !== r && inPoly(q.ip, dis.pts))) continue;
        y.texts = r.texts.filter(q => inPoly(q.p, pts)); r.texts = r.texts.filter(q => !y.texts.includes(q)); (r.ada = r.ada || []).push({ pts: ccw(dis.pts), area: dis.a, ic: ic.a }); r.area -= dis.a;
        r.note = (r.note ? r.note + '; ' : '') + `içindeki ${asn ? 'asansör' : 'şaft'} (${fmt(dis.a)} m²) bu alandan düşüldü`; rooms.push(y); } }
    // alan çizgisi olduğu için baştan ayrı oda okunan asansör ya da şaft: ortasında durduğu holden, çevresindeki kuyu duvarıyla birlikte düşülür
    for (const y of rooms.filter(q => q.area < 14 && q.texts.some(t => /^(asansor|saft)$/.test(MEK.boslukTuru(t.text.split('\n')[0].trim(), String(t.text).match(/^\s*[A-Z]{1,2}-?\d{1,3}/) ? String(t.text).match(/^\s*[A-Z]{1,2}-?\d{1,3}/)[0] : '') || '')))) {
      const r = rooms.filter(q => q !== y && q.area > 20 && q.area > y.area * 2.5 && y.bbox.x0 > q.bbox.x0 && y.bbox.x1 < q.bbox.x1 && y.bbox.y0 > q.bbox.y0 && y.bbox.y1 < q.bbox.y1 && y.pts.every(p => inPoly(p, q.pts))).sort((p, q) => p.area - q.area)[0]; if (!r || (r.ada || []).some(g => inPoly(y.ip, g.pts)) || Math.abs(polyArea(r.pts)) - r.area > y.area * 0.5) continue;
      const al = [{ pts: y.pts, a: y.area }]; for (const p of prims) { if (p.t !== 'poly' || p.pts.length < 4 || p.pts.length > 40 || !(p.closed || Math.hypot(p.pts[0].x - p.pts[p.pts.length - 1].x, p.pts[0].y - p.pts[p.pts.length - 1].y) < 0.01)) continue; const ro = roleOf(p.layer); if (ro === 'ignore_all' || isFurniture(p) || !inPoly(y.ip, p.pts)) continue; const a = Math.abs(polyArea(p.pts)); if (a < y.area * 1.02 || a > y.area * 2.2 || !p.pts.every(q => inPoly(q, r.pts)) || !y.pts.every(q => p.pts.some((u, i) => distSeg(q, u, p.pts[(i + 1) % p.pts.length]) < 0.02) || inPoly(q, p.pts))) continue; al.push({ pts: p.pts, a }); }
      const v = r.texts.map(alanDeg).filter(q => q > 0 && q < r.area * 1.02 && q > r.area - y.area * 2.6), dis = v.length ? al.sort((p, q) => Math.min(...v.map(w => Math.abs(r.area - p.a - w))) - Math.min(...v.map(w => Math.abs(r.area - q.a - w))))[0] : al.sort((p, q) => q.a - p.a)[0];
      if (v.length && v.some(w => Math.abs(r.area - w) < Math.abs(r.area - dis.a - w))) continue; // yazılı alan kuyuyu da sayıyor
      (r.ada = r.ada || []).push({ pts: ccw(dis.pts), area: dis.a, ic: y.area }); r.area -= dis.a; r.note = (r.note ? r.note + '; ' : '') + `içindeki asansör (${fmt(dis.a)} m²) bu alandan düşüldü`; dbg('holden düşülen kuyu ' + dis.a.toFixed(2)); }
    // oda sınırı komşu odayı da içine alarak çizilmişse (engelli WC, lavabo sınırının içinde) ortak alan iki kez sayılmaz: içteki oda dıştakinden düşülür
    { const ad1 = r => r.texts.some(t => nameScore(t.text) >= 1.4), P = rooms.filter(r => r.src === 'kapalı çoklu çizgi' && !r._adsiz && r.pts.length >= 3 && ad1(r)); let n = 0;
      for (const ic of P) { let dis = null; for (const d of P) if (d !== ic && !d.ada && d.area > ic.area * 1.1 && ic.area > 0.4 && ic.ip.x > d.bbox.x0 && ic.ip.x < d.bbox.x1 && ic.ip.y > d.bbox.y0 && ic.ip.y < d.bbox.y1 && inPoly(ic.ip, d.pts) && (!dis || d.area < dis.area)) dis = d; if (!dis) continue;
        const say = P.filter(q => q !== dis && q.area < dis.area && inPoly(q.ip, dis.pts)).length; if (say > 2) continue; // daire ya da kat sınırı
        const ov = interArea(ccw(ic.pts), ccw(dis.pts)); if (ov < ic.area * 0.9 || ov > dis.area * 0.7) continue;
        const f = polyDiff(ccw(dis.pts), ccw(ic.pts)), fa = f ? Math.abs(polyArea(f)) : 0;
        if (f && Math.abs(fa - (dis.area - ov)) < 0.05 * dis.area) { dis.pts = f; dis.area = fa; dis.perim = polyLen(f, true); dis.bbox = bbox(f); dis.ip = interiorPoint(f); } else { dis.ada = [{ pts: ccw(ic.pts), area: ov, ic: ov }]; dis.area -= ov; dis.perim += ic.perim; }
        dis.note = (dis.note ? dis.note + '; ' : '') + `sınırı ${adYazi1(ic)} odasını da içine alıyordu, ${fmt(ov)} m² düşüldü`; n++; }
      if (n) warnings.push(`${n} odanın çizilmiş sınırı yanındaki odayı da içine alıyordu; ortak alan iki kez sayılmasın diye dıştaki odadan düşüldü. Çizimdeki alan yazısı bu yüzden tutmayabilir.`); }
    // odanın yazılı alanı: adıyla aynı yazıda ya da adının hemen altında/yanında
    const adYazisi = r => { let b = null, bs = 1; for (const t of r.texts) { const v = nameScore(t.text) + Math.min(t.h || 0, 0.6); if (v > bs && nameScore(t.text) >= 1.4) { bs = v; b = t; } } return b; };
    const ozAlan = r => { const t = adYazisi(r); if (!t) return null; const v = alanDeg(t); if (v > 0) return v; let en = null, ed = Math.max(1.2, (t.h || 0.15) * 6); for (const q of r.texts) { const w = alanDeg(q); if (!(w > 0)) continue; const d = Math.hypot(q.p.x - t.p.x, q.p.y - t.p.y); if (d < ed) { ed = d; en = w; } } return en; };
    if (rooms.length) { try { const wq = getWallQuery();
      const duvar = (p, ux, uy) => !!wq && wq(p.x - 0.05, p.y - 0.05, p.x + 0.05, p.y + 0.05).some(q => { const sx = q.b.x - q.a.x, sy = q.b.y - q.a.y, l = Math.hypot(sx, sy); if (l < 0.05 || Math.abs((sx * uy - sy * ux) / l) > 0.1) return false; const w = ((p.x - q.a.x) * sx + (p.y - q.a.y) * sy) / (l * l); return w > -0.02 && w < 1.02 && Math.abs((p.x - q.a.x) * sy - (p.y - q.a.y) * sx) / l < 0.025; });
      const bos = r => r.tahmin && /merdiven|asansor|havabosluk|saft|balkon/.test(r.tahmin.tur || ''), otop = r => r.texts.some(t => /OTOPARK|GARAJ/.test(norm(t.text))), dusMu = (r, k) => k && r.area < 4 && k.texts.some(t => /^(EBV\.? ?)?(BANYO|WC|ISLAK HACIM|DUS\/?WC)/.test(norm(t.text).trim())) && r.texts.some(t => /^DUS( TEKNESI|AKABIN)?$/.test(norm(t.text).trim())) && r.texts.every(t => nameScore(t.text) < 1.4 || /^DUS( TEKNESI|AKABIN)?$/.test(norm(t.text).trim())) /* banyonun içindeki duş bölmesi ayrı oda değil, yazılı alanı tutuyorsa banyoya katılır */, adli = (r, k) => dusMu(r, k) ? false : bos(r) || (r.area < 2.5 && r.perim < 7) || r.texts.some(t => nameScore(t.text) >= 1.4 && !(k && /ENGELLI|OTOPARK/.test(norm(t.text)) && otop(k)) && !/^\s*(%%P|±|\+|-)/.test(t.text) && !/SAFT|BACA|KACIS MESAFE|MALZEME|KAPISI|DOLABI|ASMA TAVAN/.test(norm(t.text)));
      const oz = new Map(); const S = MEK.yaziliBirlestir({ rooms, ek: elenen, yazili: r => { if (!oz.has(r)) oz.set(r, ozAlan(r)); return oz.get(r); }, adli, duvar, bolme: dusMu });
      for (const b of S) { b.r.pts = b.pts; b.r.area = b.alan - (b.r.exArea || 0); b.r.yarik = b.yarik || 0; b.r.perim = polyLen(b.pts, true) - b.r.yarik; b.r.bbox = bbox(b.pts); b.r.ip = interiorPoint(b.pts); b.r.texts = b.r.texts.concat(...b.parca.map(u => u.texts)); b.r.birlesen = b.parca.length + 1;
        for (const u of b.parca) { const i = rooms.indexOf(u); if (i >= 0) rooms.splice(i, 1); } }
      if (S.length) { dbg('yazılı alanla birleşen ' + S.map(b => b.yazili + '=' + b.alan.toFixed(2)).join(', ')); warnings.push(`${S.length} oda geniş geçişten bölünmüş görünüyordu; projede yazan alanı tuttuğu için parçaları birleştirildi.`); }
      // duvar hizasındaki açık geçişin payı (iki mekân arasında duvar kalınlığı kadar şerit): yazılı alanı bu şeritle tutan mekânındır
      { const acikMi = (p, q) => { const L = Math.hypot(q.x - p.x, q.y - p.y), ux = (q.x - p.x) / L, uy = (q.y - p.y) / L; let d = 0, t = 0; for (let k = 0.1; k < L - 0.05; k += 0.1) { t++; if (duvar({ x: p.x + ux * k, y: p.y + uy * k }, ux, uy)) d++; } return t > 0 && d <= 0.1 * t; }; let n = 0;
        for (const r of rooms) { const v = ozAlan(r); if (!v || !(v - r.area > Math.max(0.15, 0.01 * v)) || r.pts.length > 60) continue; let en = null; const P = polyArea(r.pts) < 0 ? r.pts.slice().reverse() : r.pts;
          for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 1.2) continue; const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
            for (const q of rooms) { if (q === r || q.bbox.x0 > m.x + 1 || q.bbox.x1 < m.x - 1 || q.bbox.y0 > m.y + 1 || q.bbox.y1 < m.y - 1) continue; const Q = polyArea(q.pts) < 0 ? q.pts.slice().reverse() : q.pts;
              for (let j = 0; j < Q.length; j++) { const c = Q[j], d = Q[(j + 1) % Q.length], K = Math.hypot(d.x - c.x, d.y - c.y); if (K < 0.5 || Math.abs((d.x - c.x) * uy - (d.y - c.y) * ux) / K > 0.03 || (d.x - c.x) * ux + (d.y - c.y) * uy > 0) continue; // karşı kenar ters yönde gider
                const ar = (c.x - a.x) * uy - (c.y - a.y) * ux; if (ar < 0.08 || ar > 0.6) continue; const t0 = Math.min((c.x - a.x) * ux + (c.y - a.y) * uy, (d.x - a.x) * ux + (d.y - a.y) * uy), t1 = Math.max((c.x - a.x) * ux + (c.y - a.y) * uy, (d.x - a.x) * ux + (d.y - a.y) * uy); if (Math.min(L, t1) - Math.max(0, t0) < 0.97 * L) continue;
                const A = L * ar; if (Math.abs(r.area + A - v) > 0.35 * Math.abs(r.area - v)) continue; const a2 = { x: a.x + uy * ar, y: a.y - ux * ar }, b2 = { x: b.x + uy * ar, y: b.y - ux * ar }; if (!acikMi(a, b) || !acikMi(a2, b2)) continue; const f = Math.abs(r.area + A - v); if (!en || f < en.f) en = { f, i, a2, b2, A, q }; } } }
          if (!en) continue; const N = P.slice(); N.splice(en.i + 1, 0, en.a2, en.b2); const T = cleanPoly(N); r.pts = T; r.area += en.A; r.perim = polyLen(T, true); r.bbox = bbox(T); r.ip = interiorPoint(T); r.gecisPayi = +en.A.toFixed(2); n++; dbg(`açık geçiş payı ${en.A.toFixed(2)} m² ${String(adYazisi(r).text).slice(0, 20)}`); }
      }
      // döşemesi cama kadar giden cephe (kolonlar arasında giydirme cam): iki kolon arasındaki cam payı, yazılı alan ancak onunla tutuyorsa odanındır
      { let n = 0; for (const r of rooms) { const v = ozAlan(r); if (!v || !(v - r.area > 0.03 * v) || r.pts.length > 60) continue; const P = polyArea(r.pts) < 0 ? r.pts.slice().reverse() : r.pts, E = [];
          for (const o of ACIK) { if (!o.kanit || !o.kanit.pencere || !o.quad || o.w < 1.2 || !(o.depth >= 0.1 && o.depth <= 0.6) || o.mid.x < r.bbox.x0 - 0.5 || o.mid.x > r.bbox.x1 + 0.5 || o.mid.y < r.bbox.y0 - 0.5 || o.mid.y > r.bbox.y1 + 0.5) continue;
            for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 0.9 * o.w) continue; const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L; if (Math.abs(ux * o.uy - uy * o.ux) > 0.03) continue; const Q = o.quad.map(q => ({ t: (q.x - a.x) * ux + (q.y - a.y) * uy, d: (q.x - a.x) * uy - (q.y - a.y) * ux })), d0 = Math.min(...Q.map(q => q.d)), d1 = Math.max(...Q.map(q => q.d)), t0 = Math.max(0, Math.min(...Q.map(q => q.t))), t1 = Math.min(L, Math.max(...Q.map(q => q.t)));
              if (Math.abs(d0) > 0.04 || d1 < 0.1 || t1 - t0 < 0.95 * o.w || E.some(e => e.i === i && e.t0 < t1 && e.t1 > t0)) continue; E.push({ i, t0, t1, d: d1, A: (t1 - t0) * d1, a, ux, uy }); break; } }
          const T = E.reduce((q, e) => q + e.A, 0); if (!E.length || Math.abs(r.area + T - v) > 0.012 * v) continue; const N = []; P.forEach((p, i) => { N.push(p); for (const e of E.filter(e => e.i === i).sort((x, y) => x.t0 - y.t0)) for (const [t, d] of [[e.t0, 0], [e.t0, e.d], [e.t1, e.d], [e.t1, 0]]) N.push({ x: e.a.x + e.ux * t + e.uy * d, y: e.a.y + e.uy * t - e.ux * d }); });
          const C = cleanPoly(N); r.pts = C; r.area += T; r.perim = polyLen(C, true); r.bbox = bbox(C); n++; dbg(`cam cepheye kadar ${T.toFixed(2)} m² ${String(adYazisi(r).text).slice(0, 20)}`); } }
      // kat holü, koridor: karşılıklı duvar uçlarında ya da dilatasyonda bölünen parçalar tek mekân olur
      const HOLAD = /^(KAT HOL|KORIDOR|CORRIDOR|HALLWAY|SIRKULASYON|KAT KORIDOR)/, turu = r => { if (r.area < 0.8) return ''; const T = r.texts.filter(t => nameScore(t.text) >= 1.4 && !/^\s*(%%P|±|\+|-)/.test(t.text) && !/SAFT|BACA|KACIS MESAFE|MALZEME|DOLABI/.test(norm(t.text))); if (T.some(t => HOLAD.test(norm(t.text).trim()))) return T.every(t => HOLAD.test(norm(t.text).trim())) && !ozAlan(r) ? 'hol' : ''; if (T.length) return ''; return r._adsiz && r.tahmin && (r.tahmin.tur === 'hol' || /ve kat holü/i.test(r._ad || '') && r.area > 18 /* küçüğü merdiven kovasının kendisidir, hole katılmaz */ || (r.tahmin.tur === 'oda' && r.perim * r.perim / r.area > 40)) ? 'tahmin' : ''; };
      const kapiVar = (a, b, d) => doors.some(q => { if (!q.mid || q.noArc && !(q.c && q.s)) return false; const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, L = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, c = q.c || q.mid; return Math.abs((c.x - mx) * ux + (c.y - my) * uy) < L / 2 + 0.25 && Math.abs(-(c.x - mx) * uy + (c.y - my) * ux) < d / 2 + 0.3 && q.w > 0.45 * L; });
      const H = MEK.dolasimBirlestir({ rooms, tur: turu, duvar, kapi: kapiVar });
      for (const b of H) { b.r.pts = b.pts; b.r.area = b.alan - (b.r.exArea || 0); b.r.yarik = b.yarik || 0; b.r.perim = polyLen(b.pts, true) - b.r.yarik; b.r.bbox = bbox(b.pts); b.r.ip = interiorPoint(b.pts); b.r.texts = b.r.texts.concat(...b.parca.map(u => u.texts)); b.r.birlesen = (b.r.birlesen || 1) + b.parca.length; b.r.note = [b.r.note, `${b.parca.length + 1} parçaya bölünmüş görünen hol tek mekân olarak birleştirildi`].filter(Boolean).join('; ');
        for (const u of b.parca) { const i = rooms.indexOf(u); if (i >= 0) rooms.splice(i, 1); } }
      if (H.length) dbg('birleşen kat holü ' + H.map(b => b.parca.length + 1 + '=' + b.alan.toFixed(1)).join(', '));
      // camekânla kolon sırası arasında kalan dar şerit ayrı oda değildir, dükkânın parçasıdır
      { const G5 = MEK.seritBirlestir({ rooms, aday: r => r._adsiz && !bos(r) && r.area > 0.1 && !ozAlan(r) && !r.texts.some(t => nameScore(t.text) >= 1.4), yazili: ozAlan, duvar });
        for (const b of G5) { if (b.pts === b.r.pts) { b.r.texts = b.r.texts.concat(...b.parca.map(u => u.texts)); for (const u of b.parca) { const i = rooms.indexOf(u); if (i >= 0) rooms.splice(i, 1); } continue; } b.r.pts = b.pts; b.r.area = b.alan - (b.r.exArea || 0); b.r.yarik = b.yarik || 0; b.r.perim = polyLen(b.pts, true) - b.r.yarik; b.r.bbox = bbox(b.pts); b.r.ip = interiorPoint(b.pts); b.r.texts = b.r.texts.concat(...b.parca.map(u => u.texts)); b.r.birlesen = (b.r.birlesen || 1) + b.parca.length; for (const u of b.parca) { const i = rooms.indexOf(u); if (i >= 0) rooms.splice(i, 1); } }
        if (G5.length) dbg('dar şerit odaya katıldı ' + G5.map(b => b.parca.map(u => u.area.toFixed(2)).join('+')).join(', ')); }
      // duvarda içeri çekilmiş kapının önündeki girinti, açıldığı hole katılır
      if (closureSrc) { const K = MEK.kapiGirintisi({ rooms, esik: closureSrc.thr, cizgi: ucKova(closureSrc.duvar), duvar, uygun: (r, f) => { const y = ozAlan(r); return !texts.some(t => SHAFT_RX.test(norm(t.text).trim()) && inPoly(t.p, f.pts)) && !(y > 0 && Math.abs(r.area + f.area - y) > Math.max(Math.abs(r.area - y), 0.03 * y)); } });
        for (const { r, f, alan } of K) { r.area = alan - (r.exArea || 0); r.perim = polyLen(r.pts, true) - (r.yarik || 0); r.bbox = bbox(r.pts); r.ip = interiorPoint(r.pts); r.girinti = (r.girinti || 0) + f.area; }
        if (K.length) dbg('kapı girintisi odaya katılan ' + K.length + ' = ' + K.reduce((t, k) => t + k.f.area, 0).toFixed(2) + ' m²'); } } catch (e) { asamaHatasi('yazılı alan', e); } }
    // oda adının yanına yalnız alan rakamı yazılmış çizimde (16.08) bu rakam mahal numarası değildir: numara diye okunursa
    // "aynı numara iki odada" ve "katın ön ekiyle başlamıyor" gibi yanlış uyarılar çıkar
    const ALAN_SAYI = /^\d{1,3}[.,]\d{1,2}$/, alanSayi = (() => { let n = 0, tut = 0; for (const r of rooms) { const v = r.texts.map(t => t.text.trim()).filter(x => ALAN_SAYI.test(x)).map(x => +x.replace(',', '.')); if (!v.length) continue; n++; if (v.some(x => Math.abs(x - r.area) < 0.03 * r.area)) tut++; } return tut >= 3 && tut >= 0.5 * n; })();
    rooms.forEach((r, i) => {
      const cands = r.texts.map(t => ({ t, s: nameScore(t.text) + (RX.room.test(norm(t.layer)) || /ISIM|NAME|ETIKET/.test(norm(t.layer)) ? 1 : 0) + Math.min(t.h, 0.6) }))
        .filter(c => nameScore(c.t.text) > 0.15).sort((a, b) => b.s - a.s);
      // duvarsız birleşen yerde geçiş adı (antre, hol, giriş) mekânın adı olmaz: aynı güçte salon ya da mutfak adı varsa o öne geçer
      { const GECIS = /^(ANTRE|HOL|GIRIS|KORIDOR|GECIS|ENTRY|HALL|PASO)( HOLU)?$/, YASAM = /^(SALON|OTURMA|YASAM|OTURMA ODASI|YASAM ALANI)$/, ilk = c => norm(c.t.text.split('\n')[0]).trim(), sira = c => YASAM.test(ilk(c)) ? 0 : GECIS.test(ilk(c)) ? 2 : 1;
        if (cands.length > 1 && cands.some(c => nameScore(c.t.text) >= 4 && sira(c) === 0) && cands.some(c => nameScore(c.t.text) >= 4 && sira(c) > 0)) cands.sort((a, b) => (nameScore(b.t.text) >= 4 ? 1 : 0) - (nameScore(a.t.text) >= 4 ? 1 : 0) || (sira(a) - sira(b)) || b.s - a.s); }
      // büyük odanın içindeki asansör ya da şaft yazısı odanın adı değildir: odanın kendi adı varsa o seçilir
      { const bos = c => { const b = MEK.boslukTuru(c.t.text.split('\n')[0].trim(), ''); return b === 'saft' ? r.area > 8 : b === 'asansor' ? r.area > 14 : false; }, kendi = cands.filter(c => !bos(c) && nameScore(c.t.text) >= 1.4);
        if (kendi.length && kendi.length < cands.length) { r.icBosluk = cands.filter(bos).map(c => c.t); cands.splice(0, cands.length, ...kendi); } }
      let best = cands.length ? cands[0].t : null;
      r.code = '';
      // mahal numarası ve hemen altındaki ad (aynı katmanda) en güvenilir eşleşme
      const codeTs = r.texts.filter(t => CODE_RX.test(norm(t.text.trim())));
      let pair = null, lpName = '';
      const multi = r.texts.filter(t => t.text.includes('\n')).map(t => ({ t, lp: labelParts(t.text) })).filter(x => x.lp.code && x.lp.name).sort((a, b) => b.t.h - a.t.h);
      if (multi.length) { pair = { ct: multi[0].t, nt: multi[0].t }; r.code = multi[0].lp.code; lpName = multi[0].lp.name; best = multi[0].t; }
      for (const ct of (pair ? [] : codeTs)) {
        const under = r.texts.filter(t => t !== ct && !(r.icBosluk && r.icBosluk.includes(t)) && t.layer === ct.layer && !CODE_RX.test(norm(t.text.trim())) && nameScore(t.text) > 0.15 && Math.abs(t.p.x - ct.p.x) < 0.6 && ct.p.y - t.p.y > 0.02 && ct.p.y - t.p.y < 0.6)
          .sort((a, b) => (ct.p.y - a.p.y) - (ct.p.y - b.p.y));
        if (under.length) { pair = { ct, nt: under[0] }; break; }
      }
      if (pair && !lpName) { best = pair.nt; r.code = pair.ct.text.trim(); }
      if (!lpName && best && best.text.includes('\n')) { const lp = labelParts(best.text); if (lp.name && lp.name !== best.text.split('\n')[0].trim()) lpName = lp.name; if (lp.code && !r.code) r.code = lp.code; }
      r.autoName = best ? (lpName || best.text.split('\n')[0].trim()) : '';
      { const T2 = best ? best.text.split('\n').map(q => q.trim()) : []; if (T2.length > 1 && !lpName && /^(BACASI|SAFTI)$/.test(norm(T2[1]).trim())) r.autoName = T2[0] + ' ' + T2[1]; } // adı iki satıra yazılmış baca
      if (r._adsiz && r._ad) { r.autoName = r._ad; best = null; }
      if (r.code) { /* bulundu */ } else if (best) {
        const codes = r.texts.filter(t => CODE_RX.test(norm(t.text.trim()))).sort((a, b) => Math.hypot(a.p.x - best.p.x, a.p.y - best.p.y) - Math.hypot(b.p.x - best.p.x, b.p.y - best.p.y));
        if (codes.length && Math.hypot(codes[0].p.x - best.p.x, codes[0].p.y - best.p.y) < 3) r.code = codes[0].text.trim();
      } else {
        const codes = r.texts.filter(t => CODE_RX.test(norm(t.text.trim())));
        if (codes.length === 1) r.code = codes[0].text.trim();
      }
      if (alanSayi && ALAN_SAYI.test(r.code)) { r.code = ''; r._alanKod = !!r.autoName; }
      if (r.code && r.autoName) r.autoName = r.code + ' ' + r.autoName;
      else if (r.code) r.autoName = r.code;
      r.named = (!!best && nameScore(best.text) >= 1) || !!r._adsiz;
      r.boslukTur = r._adsiz && r.tahmin ? (/^(havabosluk|saft|asansor)$/.test(r.tahmin.tur) ? r.tahmin.tur : null) : MEK.boslukTuru(r.autoName, r.code);
      if (r.boslukTur && r.area > (r.boslukTur === 'saft' ? 8 : r.boslukTur === 'asansor' ? 14 : 400)) { // asansör ya da şaft bu kadar büyük olmaz: yazı, içinde ada gibi duran asansöre ait, alan onun çevresindeki hol
        if (r.boslukTur !== 'havabosluk' && !r._adsiz) { r.icYazi = r.autoName; { const uz = r.perim * r.perim / (16 * r.area); r.autoName = uz > 1.6 ? 'Koridor (tahmin)' : r.area < 25 ? 'Hol (tahmin)' : 'Adı okunamayan alan'; } r.code = ''; r.tahmin = r.tahmin || { tur: 'hol', guven: 0.6, kanit: [`içinde "${r.icYazi}" yazıyor ama ${Math.round(r.area)} m² asansör ya da şaft olamaz; yazı içteki asansörün ya da şaftın`] }; } r.boslukTur = null; }
      if ((r.boslukTur === 'saft' || r.boslukTur === 'havabosluk') && r.area < 12 && r.perim * r.perim > 48 * r.area) { const yt = best || r.texts.find(t => SHAFT_RX.test(norm(t.text).trim())), kk = kalinKisim(r.pts, 0.24, yt && yt.p); if (kk && kk.area > 0.08 && kk.area < 0.95 * r.area) { r.sizinti = r.area; r.pts = kk.pts; r.area = kk.area; r.perim = polyLen(kk.pts, true); r.bbox = bbox(r.pts); r.ip = interiorPoint(r.pts); } }
      // duvarın içi oda değildir: duvar kalınlığındaki kol ve duvarın dış yüzüne taşmış kenar atılır
      if (r.src === 'duvar çizgilerinden' && r.pts && r.pts.length >= 4 && !r.ada && !r.yarik && (r.boslukTur || r.area > 1)) { const wqD = (r.texts || []).some(t => { const v = alanDeg(t); return v > 0 && Math.abs(v - r.area) <= 0.01 * r.area; }) ? null : getWallQuery(); /* yazılı alanı tutan odaya dokunulmaz */ if (wqD) for (const [fn, ad] of [[duvarKolu, 'kolu'], [duvarSeridi, 'şeridi']]) { const kk = fn(r.pts, 0.32, wqD); if (!kk || kk.kes < 0.05 || kk.kes > 0.45 * r.area || (r.ip && !inPoly(r.ip, kk.pts) && !r.texts) || (r.drawnArea > 0 && Math.abs(r.area - kk.kes - r.drawnArea) > Math.abs(r.area - r.drawnArea) + 0.05)) continue; dbg('duvar içi ' + ad + ' kesildi: ' + (r.autoName || '') + ' alan ' + r.area.toFixed(2) + ' → ' + (r.area - kk.kes).toFixed(2)); r.duvarIci = (r.duvarIci || 0) + kk.kes; r.pts = kk.pts; r.area -= kk.kes; r.perim = polyLen(kk.pts, true); r.bbox = bbox(r.pts); r.ip = interiorPoint(r.pts); } }
      if (r.src === 'duvar çizgilerinden' && r.pts && r.pts.length >= 6 && !r.ada && !r.yarik && !r.boslukTur) { const kk = kuyrukKes(r.pts, 0.15), c2 = kk && polyLen(kk.pts, true); if (kk && c2 < r.perim - 1 && !(r.drawnArea > 0 && Math.abs(r.area - kk.kes - r.drawnArea) > Math.abs(r.area - r.drawnArea) + 0.05)) { r.kuyruk = +(r.perim - c2).toFixed(2); dbg('kuyruk kesildi: ' + (r.autoName || '') + ' çevre ' + r.perim.toFixed(2) + ' → ' + c2.toFixed(2) + ', alan −' + kk.kes.toFixed(2)); r.pts = kk.pts; r.area -= kk.kes; r.perim = c2; r.bbox = bbox(r.pts); r.ip = interiorPoint(r.pts); } }
      // kolondan kolona kapanmış oda: kenar hiçbir duvara oturmuyor, duvar yüzü hemen dışında. Yazılı alan varsa ondan uzaklaştıran açma yapılmaz
      if (r.src === 'duvar çizgilerinden' && r.pts && r.area > 1 && !r.ada && !r.yarik && !r.boslukTur) { const wqA = getWallQuery(), yz = (r.texts || []).map(alanDeg).filter(v => v > 0).sort((u, v) => Math.abs(u - r.area) - Math.abs(v - r.area))[0] || 0, sap = e => Math.abs(r.area + e - yz);
        if (wqA && !(yz && sap(0) <= 0.01 * yz)) { let kk = duvaraAc(r.pts, 0.36, wqA, 0.5); if (yz && sap(0) > 0.03 * yz && !(kk && sap(kk.ek) < 0.03 * yz)) { const k2 = duvaraAc(r.pts, 0.36, wqA, 0.15); if (k2 && sap(k2.ek) < 0.03 * yz) kk = k2; }
          if (kk && !(yz && sap(kk.ek) > sap(0)) && !rooms.some(o => o !== r && o.pts && o.bbox && o.bbox.x0 < r.bbox.x1 + 0.4 && o.bbox.x1 > r.bbox.x0 - 0.4 && o.bbox.y0 < r.bbox.y1 + 0.4 && o.bbox.y1 > r.bbox.y0 - 0.4 && kk.serit.some(q => inPoly(q, o.pts)))) {
            dbg('kolon arası kenar duvara açıldı: ' + (r.autoName || '') + ' ' + r.area.toFixed(2) + ' → ' + (r.area + kk.ek).toFixed(2)); r.duvaraAcik = kk.ek; r.pts = kk.pts; r.area += kk.ek; r.perim = polyLen(kk.pts, true); r.bbox = bbox(r.pts); r.ip = interiorPoint(r.pts); } } }
      r.fin = readFinish(r, texts);
      const strong = cands.filter(c => nameScore(c.t.text) >= 4 && !ESYA_AD.test(norm(String(c.t.text).split('\n')[0]).trim()));
      r.multiName = strong.length > 1 && new Set(strong.map(c => norm(c.t.text.split('\n')[0]))).size > 1 ? strong.map(c => c.t.text.split('\n')[0]) : null;
      r.drawnArea = null;
      { // odanın yazılı alanı: önce adıyla aynı yazıdaki, sonra hesaba en yakın olan; içerideki şaftın ya da hesap notunun rakamı alınmaz
        const oz = best ? alanDeg(best) || ozAlan(r) : null, al = r.texts.map(alanDeg).filter(v => v !== null && v > 0), uz = v => Math.abs(Math.log(v / r.area));
        const yak = al.sort((u, v) => uz(u) - uz(v))[0];
        if (yak !== undefined && uz(yak) < 0.03) r.drawnArea = yak; else if (oz !== null && oz > r.area / 3) r.drawnArea = oz; else if (yak !== undefined && uz(yak) < 1.1) r.drawnArea = yak; }
      const c = r.ip;
      r.key = Math.round(c.x * 10) + ':' + Math.round(c.y * 10) + ':' + Math.round(r.area * 10);
      r.idx = i;
    });
    // iki duvar yüzünün arası (ortalama eni 20 cm'den dar, yazısı yok) şaft değildir, duvarın kendisidir
    for (let i = rooms.length - 1; i >= 0; i--) { const r = rooms[i]; if (r.tahmin && !r.drawnArea && !(r.texts || []).length && r.pts && r.perim > 0 && 2 * r.area / r.perim < 0.2) { dbg('duvar içi atıldı: ' + r.autoName + ' ' + r.area.toFixed(2)); rooms.splice(i, 1); } }
    // başka odanın alan yazısı bu odaya taşmışsa (rüzgarlığın içine düşen giriş holü yazısı) alınmaz: sayı o odada tutuyor, burada yarısından küçük ya da iki katından büyük
    for (const r of rooms) if (r.drawnArea && Math.abs(Math.log(r.drawnArea / r.area)) > 0.7 && rooms.some(o => o !== r && o.drawnArea === r.drawnArea && Math.abs(o.area - o.drawnArea) < 0.03 * o.drawnArea && norm(String(o.autoName).split(' ')[0]) !== norm(String(r.autoName).split(' ')[0]) && Math.hypot(o.ip.x - r.ip.x, o.ip.y - r.ip.y) < 25)) r.drawnArea = null;
    // çok sayıda adlı oda varsa adsız kapalı şekilleri (kat sınırı, emsal alanı vb.) at
    const namedCount = rooms.filter(r => r.named || r.drawnArea).length;
    if (namedCount >= 3) {
      const before = rooms.length;
      for (let i = rooms.length - 1; i >= 0; i--) if (!rooms[i].named && !rooms[i].drawnArea && !rooms[i].code) rooms.splice(i, 1);
      // zarf yüzey: içinde en az üç başka odanın iç noktası olan "oda" (dış sınır, bahçe yazısıyla adlanmış bina çevresi) oda değildir
      { const ips = rooms.map(r => (r.pts && r.pts.length >= 3) ? interiorPoint(r.pts) : null);
        // duvarla çevrili büyük iç mekân (kapalı otopark, salon, koridor halkası): içindeki çekirdekler, odalar ve kolonlar ada olarak düşülür
        let adalar = null, adalar2 = null; const icMekan = r => { if (r.src !== 'duvar çizgilerinden' || r._adsiz || !closureSrc || !closureSrc.duvar) return false;
          const bb = bbox(r.pts), kucuk = rooms.filter(o => o !== r && o.pts && o.area < r.area && o.bbox.x0 < bb.x1 && o.bbox.x1 > bb.x0 && o.bbox.y0 < bb.y1 && o.bbox.y1 > bb.y0), oz = r.texts.filter(t => !kucuk.some(o => t.p.x > o.bbox.x0 && t.p.x < o.bbox.x1 && t.p.y > o.bbox.y0 && t.p.y < o.bbox.y1 && inPoly(t.p, o.pts))), N = t => norm(String(t.text).split('\n')[0]).trim();
          if (oz.some(t => /ACIK OTOPARK|BAHCE|PEYZAJ|YESIL ALAN|YAYA YOLU|KALDIRIM|PARSEL|CEKME MESAFE/.test(N(t)))) return false;
          const ad = oz.filter(t => nameScore(t.text) >= 4 && /KAPALI OTOPARK|^OTOPARK( ALANI)?$|GARAJ|KORIDOR|HOL|FUAYE|SERGI|OFIS|DEPO|ATOLYE|MAGAZA|DUKKAN|SALON/.test(N(t))).sort((u, v) => (/OTOPARK/.test(N(v)) ? 1 : 0) - (/OTOPARK/.test(N(u)) ? 1 : 0) || v.h - u.h)[0]; if (!ad) return false;
          if (paftaCercevesi().some(f => (bb.x0 - f.x0 < 1 && bb.x0 > f.x0 - 0.1 ? 1 : 0) + (f.x1 - bb.x1 < 1 && bb.x1 < f.x1 + 0.1 ? 1 : 0) + (bb.y0 - f.y0 < 1 && bb.y0 > f.y0 - 0.1 ? 1 : 0) + (f.y1 - bb.y1 < 1 && bb.y1 < f.y1 + 0.1 ? 1 : 0) >= 3)) return false;
          const wq = getWallQuery(); let T = 0, D = 0; for (let i = 0; i < r.pts.length; i++) { const a = r.pts[i], b = r.pts[(i + 1) % r.pts.length], L = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.ceil(L / 0.5)); for (let k = 0; k < n; k++) { const q = { x: a.x + (b.x - a.x) * (k + 0.5) / n, y: a.y + (b.y - a.y) * (k + 0.5) / n }; T += L / n; if (wq && wq(q.x - 0.06, q.y - 0.06, q.x + 0.06, q.y + 0.06).some(s => distSeg(q, s.a, s.b) < 0.05)) D += L / n; } } if (D < 0.55 * T) return false;
          if (!adalar) adalar = facesFromSegments(closureSrc.duvar, { tol: 0.005, gap: 0.05, cell: 0.5, dis: true }).disler.filter(f => f.area >= 0.05).map(f => ({ pts: f.pts, area: f.area, bb: bbox(f.pts), ip: interiorPoint(f.pts) }));
          const ic = adalar.filter(f => f.area < 0.95 * Math.abs(polyArea(r.pts)) && f.bb.x0 >= bb.x0 - 0.01 && f.bb.x1 <= bb.x1 + 0.01 && f.bb.y0 >= bb.y0 - 0.01 && f.bb.y1 <= bb.y1 + 0.01 && inPoly(f.ip, r.pts) && f.pts.every((p, i) => i % 7 || inPoly(p, r.pts) || distToBoundary(p, r.pts) < 0.05)).sort((u, v) => v.area - u.area), ada = []; for (const f of ic) if (!ada.some(g => f.ip.x > g.bb.x0 && f.ip.x < g.bb.x1 && f.ip.y > g.bb.y0 && f.ip.y < g.bb.y1 && inPoly(f.ip, g.pts))) ada.push(f);
          // dış duvarında kapı ya da geçiş boşluğu olan çekirdek duvar çizgilerinden kapanmaz: içindeki oda boşta kalıyorsa kapı boşlukları kapatılmış sınırdan bakılır
          const icinde = (p, f) => p.x > f.bb.x0 && p.x < f.bb.x1 && p.y > f.bb.y0 && p.y < f.bb.y1 && inPoly(p, f.pts), kacan = rooms.filter((o, j) => o !== r && ips[j] && o.area < 0.5 * r.area && ips[j].x > bb.x0 && ips[j].x < bb.x1 && ips[j].y > bb.y0 && ips[j].y < bb.y1 && inPoly(ips[j], r.pts) && !ada.some(g => icinde(ips[j], g)));
          if (kacan.length) { if (!adalar2) adalar2 = facesFromSegments(closureSrc.sinir || closureSrc.duvar, { tol: 0.005, gap: 0.05, cell: 0.5, dis: true }).disler.filter(f => f.area >= 1).map(f => ({ pts: f.pts, area: f.area, bb: bbox(f.pts), ip: interiorPoint(f.pts) }));
            for (const o of kacan) { const q = ips[rooms.indexOf(o)]; if (ada.some(g => icinde(q, g))) continue;
              // otoparkın köşesi, kolondan duvara çekilen kapatma çizgisiyle ayrı bir oda gibi kalmış olabilir: adı yok ve bir yanı en az 2 m boyunca duvarsızsa otoparkın parçasıdır
              if (r._otopark && wq && !(o.texts || []).some(t => nameScore(t.text) >= 4)) { let ac = 0; for (let i = 0; i < o.pts.length; i++) { const a = o.pts[i], b = o.pts[(i + 1) % o.pts.length], L = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.ceil(L / 0.25)); for (let k = 0; k < n; k++) { const z = { x: a.x + (b.x - a.x) * (k + 0.5) / n, y: a.y + (b.y - a.y) * (k + 0.5) / n }; if (!wq(z.x - 0.06, z.y - 0.06, z.x + 0.06, z.y + 0.06).some(s => distSeg(z, s.a, s.b) < 0.05)) ac += L / n; } } if (ac >= 2 && ac > 0.15 * polyLen(o.pts, true)) { env.add(o); continue; } }
              let f = adalar2.filter(g => g.area < 0.5 * Math.abs(polyArea(r.pts)) && icinde(q, g) && g.pts.every((p, i) => i % 7 || inPoly(p, r.pts) || distToBoundary(p, r.pts) < 0.05)).sort((u, v) => v.area - u.area)[0]; if (!f) f = { pts: o.pts, area: Math.abs(polyArea(o.pts)), bb: bbox(o.pts), ip: q };
              for (let k = ada.length - 1; k >= 0; k--) if (icinde(ada[k].ip, f)) ada.splice(k, 1); ada.push(f); } dbg('açık çekirdek ' + kacan.length); }
          const brut = Math.abs(polyArea(r.pts)), net = brut - ada.reduce((q, f) => q + f.area, 0); if (net < 0.2 * brut || net < 25) return false;
          r.ada = ada.map(f => ({ pts: ccw(f.pts), area: f.area, ic: f.area })); r.area = net; r.perim = polyLen(r.pts, true) + ada.reduce((q, f) => q + polyLen(f.pts, true), 0); r.ip = adaliNokta(r.pts, r.ada); r.texts = oz; r.autoName = titleCase(String(ad.text).split('\n')[0].trim()) === ad.text ? ad.text : String(ad.text).split('\n')[0].trim(); r.code = ''; r.named = true; r.drawnArea = null; r.multiName = null; r.buyukIc = true; r.key = Math.round(r.ip.x * 10) + ':' + Math.round(r.ip.y * 10) + ':' + Math.round(r.area * 10); r.note = (r.note ? r.note + '; ' : '') + `içindeki ${ada.length} kolon, oda ve çekirdek alandan düşüldü`; dbg('büyük iç mekân ' + r.autoName + ' ' + net.toFixed(1) + ' m², ada ' + ada.length); return true; };
        const env = new Set();
        rooms.forEach((r, i) => { if (!r.pts || r.area < 40) return; const bb = bbox(r.pts); let n = 0;
          for (let j = 0; j < rooms.length && n < 3; j++) { if (j === i || !ips[j] || rooms[j].area >= r.area) continue; const q = ips[j]; if (q.x < bb.x0 || q.x > bb.x1 || q.y < bb.y0 || q.y > bb.y1) continue; if (inPoly(q, r.pts)) n++; }
          if ((n >= 3 || r._otopark) && !icMekan(r)) env.add(r); });
        if (env.size) { for (let i = rooms.length - 1; i >= 0; i--) if (env.has(rooms[i])) rooms.splice(i, 1); dbg('zarf yüzey atıldı: ' + env.size); }
      }
      if (before > rooms.length) warnings.push(`İçinde oda adı ya da alan yazısı olmayan ${before - rooms.length} kapalı alan oda sayılmadı (kat sınırı, emsal alanı gibi).`);
      rooms.forEach((r, i) => { r.idx = i; });
    }
    // en geniş yeri 85 cm'den dar olan yer oda sayılmaz. Komşusuna duvarsız açılan niş o odaya katılır; açılmayan (Fransız balkon) listede ayrı durur, duvarı ve döşemesi metrajda kalır
    if (rooms.length && mode !== 'kalip') { try { const wq = getWallQuery(), duvar = (p, ux, uy) => !!wq && wq(p.x - 0.05, p.y - 0.05, p.x + 0.05, p.y + 0.05).some(q => { const sx = q.b.x - q.a.x, sy = q.b.y - q.a.y, l = Math.hypot(sx, sy); if (l < 0.05 || Math.abs((sx * uy - sy * ux) / l) > 0.1) return false; const w = ((p.x - q.a.x) * sx + (p.y - q.a.y) * sy) / (l * l); return w > -0.02 && w < 1.02 && Math.abs((p.x - q.a.x) * sy - (p.y - q.a.y) * sx) / l < 0.025; });
      const kapi = (a, b, d, en) => doors.concat(windows, ACIK).some(q => { if (!q.mid) return false; const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, L = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / L, uy = (b.y - a.y) / L; return [q.esik ? null : q.c && q.e && q.s ? null : q.c, q.mid].some(c => c && Math.abs((c.x - mx) * ux + (c.y - my) * uy) < L / 2 + 0.05 && (c.x - mx) * uy - (c.y - my) * ux > -d / 2 - 0.2 && (c.x - mx) * uy - (c.y - my) * ux < d / 2 + Math.min(0.2, 0.4 * en)) && q.w > 0.45 * L; }) /* nişin öbür yüzündeki kapı aradaki kapı değildir */, dis = r => /BALKON|TERAS|VERANDA|BAHCE/.test(norm(r.autoName || '')) || (r.tahmin || {}).tur === 'balkon';
      const eski = new Map(rooms.map(r => [r, { P: r.pts, y: r.yarik || 0 }])), D = MEK.darYerler({ rooms, duvar, kapi, dis, bosluk: r => !!r.boslukTur || !!r.disTur || /^(saft|havabosluk|asansor|merdiven)$/.test((r.tahmin || {}).tur || '') || /HVL|HAVALAND|HVLNDRM|(^|[^A-Z])H\.? ?B(\.|$)|SAFT|SHAFT|BACA|ASANSOR|MERDIVEN|GALERI|BOSLUK|BOSLUG|ISIKLIK|AYDINLIK/.test(norm(r.autoName || '')) });
      const cm = v => fmt(v * 100, 0) + ' cm', at = u => { const i = rooms.indexOf(u); if (i >= 0) rooms.splice(i, 1); };
      for (const { r, u, pts, ek, yarik, en } of D.nis) { const e = eski.get(r), once = r.area; r.pts = pts; r.perim += polyLen(pts, true) - yarik - (polyLen(e.P, true) - e.y); eski.set(r, { P: pts, y: yarik }); r.yarik = yarik; r.area += ek; r.bbox = bbox(pts); r.ip = r.ada && r.ada.length ? r.ip : interiorPoint(pts); r.texts = r.texts.concat(u.texts || []); if (r.drawnArea > 0 && Math.abs(once - (r.nisPay || 0) - r.drawnArea) < Math.abs(once - (r.nisPay || 0) + ek - r.drawnArea)) r.nisPay = (r.nisPay || 0) + ek; r.note = (r.note ? r.note + '; ' : '') + `${cm(en)} eninde niş (${fmt(ek)} m²) bu odaya katıldı`; at(u); }
      for (const { r, u, en } of D.ic) { r.note = (r.note ? r.note + '; ' : '') + `içindeki ${cm(en)} eninde yer ayrı oda sayılmadı`; at(u); }
      for (const { r, en } of D.ayri) { r.dar = +en.toFixed(3); r.note = (r.note ? r.note + '; ' : '') + `eni ${cm(en)}, oda sayılmadı`; }
      if (D.nis.length + D.ic.length + D.ayri.length) dbg('85 cm kuralı: ' + D.nis.map(q => (q.u.autoName || '') + ' ' + (q.en * 100).toFixed(0) + ' → ' + (q.r.autoName || '')).concat(D.ic.map(q => (q.u.autoName || '') + ' içinde ' + (q.r.autoName || '')), D.ayri.map(q => (q.r.autoName || '') + ' ' + (q.en * 100).toFixed(0) + ' ayrı')).join(', ')); rooms.forEach((r, i) => { r.idx = i; }); } catch (e) { asamaHatasi('85 cm kuralı', e); } }
    // Kapısız geçişte ince bir çizgiyle (eşik, döşeme değişimi) ayrılmış parça, içindeki malzeme notuyla ("Bazalt Kap.",
    // "Süzgeç") ya da adsız çıkıyordu. Mahal numarası olmayan, güçlü adı da olmayan parça, aynı çizgiyi paylaştığı
    // (araya duvar girmeyen) numaralı odanın parçası diye adlanır; alanı ayrı satırda kalır, toplam değişmez.
    { const segsOf = r => { const P = r.pts, out = []; for (let i = 0; i < P.length; i++) out.push([P[i], P[(i + 1) % P.length]]); return out; };
      const ortak = (A, B) => { let L = 0;
        for (const [a, b] of A) { const dx = b.x - a.x, dy = b.y - a.y, la = Math.hypot(dx, dy); if (la < 0.2) continue; const ux = dx / la, uy = dy / la;
          for (const [c2, d2] of B) { const ex = d2.x - c2.x, ey = d2.y - c2.y, lb = Math.hypot(ex, ey); if (lb < 0.2 || Math.abs(ux * ey - uy * ex) / lb > 0.02) continue;
            if (Math.abs((c2.x - a.x) * -uy + (c2.y - a.y) * ux) > 0.04) continue;
            const t1 = (c2.x - a.x) * ux + (c2.y - a.y) * uy, t2 = (d2.x - a.x) * ux + (d2.y - a.y) * uy;
            L += Math.max(0, Math.min(la, Math.max(t1, t2)) - Math.max(0, Math.min(t1, t2))); } }
        return L; };
      const zayif = r => !r.code && !r._alanKod && !r.multiName && (!r.named || !r.autoName || nameScore(r.autoName) < 4) && r.pts && r.pts.length >= 3;
      let np = 0;
      for (let tur = 0; tur < 4; tur++) { // parça parçaya bağlı olabilir (hol → parça → parça)
        const host = rooms.filter(r => (r.code || r._alanKod || r.parcaOf) && r.pts); let yeni = 0;
        for (const r of rooms) {
          if (r.parcaOf || !zayif(r)) continue;
          const A = segsOf(r); let best = null, bl = 0;
          for (const h of host) { if (h === r || h.bbox.x0 > r.bbox.x1 + 0.05 || h.bbox.x1 < r.bbox.x0 - 0.05 || h.bbox.y0 > r.bbox.y1 + 0.05 || h.bbox.y1 < r.bbox.y0 - 0.05) continue;
            const L = ortak(A, segsOf(h)); if (L > bl) { bl = L; best = h; } }
          if (best && bl >= 0.5) { const ana = best.parcaOf || best.autoName; r.parcaOf = ana; r.parcaNot = r.autoName; r.autoName = ana + ' parçası'; r.named = true; np++; yeni++; }
        }
        if (!yeni) break;
      }
      // kalan zayıf adlar malzeme ya da donatı notuysa ("Bazalt Kap. (48.410.3002)", "Süzgeç") oda adı gibi gösterme
      const NOT_RX = /\(\s*\d{2}\.\d{3}\.\d{3,4}\s*\)|(^|[^A-Z])(KAP|KAPLAMA|SUZGEC|EURONORM|CAM|PROFIL|SILIKON|MEMBRAN|IZOLASYON|YALITIM|BORU|GRANIT|SERAMIK|PARKE|BOYA|SIVA)([^A-Z]|$)/;
      const notlar = [];
      for (const r of rooms) if (r.autoName && /^(%%P|±|\+|-)\s*\d{1,4}[.,]\d{2}/.test(norm(r.autoName))) { r.kotNot = r.autoName; r.autoName = 'Adı okunamayan alan'; }
      for (const r of rooms) if (!r.code && !r.parcaOf && r.autoName && nameScore(r.autoName) < 4 && NOT_RX.test(norm(r.autoName))) { notlar.push(r.autoName); r.parcaNot = r.autoName; r.autoName = 'Adı okunamayan alan'; }
      if (notlar.length) warnings.push(`${notlar.length} alanın içinde oda adı yok, yalnız malzeme ya da donatı notu var (${[...new Set(notlar)].slice(0, 4).join('; ')}); "Adı okunamayan alan" diye gösterildi. Oda değilse katman tablosundan ya da çizimden çıkarın.`);
      if (np) warnings.push(`${np} alan, numaralı bir odaya araya duvar girmeden (kapısız geçiş, eşik ya da döşeme değişim çizgisiyle) bağlı; "… parçası" diye ayrı satırda gösterildi. Tek oda sayılacaksa o çizgiyi çizimden kaldırın ya da katmanını yok sayın.`);
    }
    // aynı adlı odalara numara (kopya planlar ayıklandıktan sonra yeniden verilir)
    rooms.forEach(r => { r._ham = r.autoName; });
    const numaraVer = () => {
      const cnt = {}, seenN = {};
      rooms.forEach(r => { const n = r._ham || 'Oda'; cnt[n] = (cnt[n] || 0) + 1; });
      rooms.forEach(r => { const n = r._ham || 'Oda'; r.autoName = r._ham; if (cnt[n] > 1 || !r._ham) { seenN[n] = (seenN[n] || 0) + 1; r.autoName = n + ' ' + seenN[n]; } });
    };
    numaraVer();
    // sıralama: yukarıdan aşağı, soldan sağa
    rooms.sort((a, b) => (b.bbox.y1 - a.bbox.y1) || (a.bbox.x0 - b.bbox.x0));

    dbg('// --- metraj kalemi şekilleri');
    // --- metraj kalemi şekilleri ---
    const items = [];
    for (const p of prims) {
      const role = roleOf(p.layer);
      if (!['auto', 'm2', 'mtul', 'both'].includes(role)) continue;
      if (p.t === 'text') continue;
      if (p.t === 'hatch') {
        // dış/iç döngüler: çift-tek kuralı
        let A = 0, P = 0;
        const L = p.loops, nL = L.length;
        const areas = L.map(l => Math.abs(polyArea(l)));
        const boxes = nL > 1 ? L.map(bbox) : null;
        let oi = 0;
        for (let i = 0; i < nL; i++) {
          let depth = 0;
          if (nL > 1) {
            const q = L[i][0];
            for (let j = 0; j < nL; j++) {
              if (j === i || areas[j] <= areas[i]) continue;
              const b = boxes[j];
              if (q.x < b.x0 || q.x > b.x1 || q.y < b.y0 || q.y > b.y1) continue;
              if (inPoly(q, L[j])) depth++;
            }
          }
          A += depth % 2 ? -areas[i] : areas[i];
          P += polyLen(L[i], true);
          if (areas[i] > areas[oi]) oi = i;
        }
        const outer = L[oi];
        items.push({ layer: p.layer, kind: 'closed', area: Math.max(0, A), perim: P, at: interiorPoint(outer), pts: outer, src: 'tarama' });
      } else if ((p.t === 'poly' && p.closed) || p.t === 'circle') {
        const A = Math.abs(polyArea(p.pts));
        items.push({ layer: p.layer, kind: 'closed', area: A, perim: p.len, at: interiorPoint(p.pts), pts: p.pts, src: p.t === 'circle' ? 'daire' : 'kapalı çoklu çizgi' });
      } else if (p.t === 'poly') {
        const a = p.pts[0], z = p.pts[p.pts.length - 1];
        const gapD = Math.hypot(a.x - z.x, a.y - z.y);
        const mid = p.pts[Math.floor(p.pts.length / 2)];
        items.push({ layer: p.layer, kind: 'open', len: p.len, at: mid, pts: p.pts, gap: gapD, closedArea: p.pts.length >= 3 ? Math.abs(polyArea(p.pts)) : 0, src: 'açık çoklu çizgi' });
      } else if (p.t === 'seg') {
        items.push({ layer: p.layer, kind: 'open', len: Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y), at: { x: (p.a.x + p.b.x) / 2, y: (p.a.y + p.b.y) / 2 }, pts: [p.a, p.b], src: 'çizgi' });
      } else if (p.t === 'arc') {
        if (isDoorArc(p) && (p.ins || roleOf(p.layer) === 'door')) continue;
        items.push({ layer: p.layer, kind: 'open', len: p.len, at: p.pts[Math.floor(p.pts.length / 2)], pts: p.pts, src: 'yay' });
      }
    }
    dbg('// kalemleri odalara ata');
    // kalemleri odalara ata (en küçük kapsayan oda)
    for (const it of items) {
      let best = null;
      for (const r of rooms) {
        const b = r.bbox;
        if (it.at.x < b.x0 || it.at.x > b.x1 || it.at.y < b.y0 || it.at.y > b.y1) continue;
        if (inPoly(it.at, r.pts) && (!best || r.area < best.area)) best = r;
      }
      it.room = best ? best.key : null;
    }
    dbg('// açıklıkları odalara ata');
    // açıklıkları odalara ata
    function assignOpenings(list, maxD) {
      for (const o of list) {
        o.rooms = [];
        for (const r of rooms) {
          const b = r.bbox;
          if (o.mid.x < b.x0 - maxD || o.mid.x > b.x1 + maxD || o.mid.y < b.y0 - maxD || o.mid.y > b.y1 + maxD) continue;
          const d = distToBoundary(o.mid, r.pts);
          if (d <= maxD || inPoly(o.mid, r.pts) && d <= maxD * 2) o.rooms.push(r.key);
        }
      }
    }
    assignOpenings(doors, 0.45);
    // eşiği bulunan kapı: kapı iki yanındaki odaya aittir. Eşiğin iki yüzünün hemen dışına bakılır;
    // kapının yakınındaki üçüncü bir oda (köşedeki merdiven, karşıdaki banyo) kapıyı almaz.
    if (closureSrc && closureSrc.thr) {
      const roomAt = pt => { let best = null; for (const r of rooms) { const b = r.bbox; if (pt.x < b.x0 || pt.x > b.x1 || pt.y < b.y0 || pt.y > b.y1) continue; if (inPoly(pt, r.pts) && (!best || r.area < best.area)) best = r; } return best; };
      for (const t of closureSrc.thr) {
        const d = t.door; if (!d || !d.rooms || !t.quad || t.quad.length < 4) continue;
        const q = t.quad, c = { x: (q[0].x + q[2].x) / 2, y: (q[0].y + q[2].y) / 2 };
        const nx = q[3].x - q[0].x, ny = q[3].y - q[0].y, nl = Math.hypot(nx, ny); if (nl < 1e-6) continue;
        const off = nl / 2 + 0.06, hits = [];
        for (const sgn of [1, -1]) { const r = roomAt({ x: c.x + sgn * nx / nl * off, y: c.y + sgn * ny / nl * off }); if (r && !hits.includes(r.key)) hits.push(r.key); }
        if (hits.length) d.rooms = hits;
      }
    }
    // duvarda boşluğu bulunamayan, kapı katmanında olmayan, blok olmayan yay: dolap kanadı, sandalye ya da yatak çizimi.
    // Çizimde gerçek kapılar (blok ya da kapı katmanı) varken bu yaylar kapı sayılmaz.
    if (closureSrc && closureSrc.thr) {
      const hasThr = new Set(closureSrc.thr.map(t => t.door));
      const real = doors.filter(d => d.src !== 'yay' || roleOf(d.layer) === 'door' || hasThr.has(d)).length;
      if (real >= 3) for (let i = doors.length - 1; i >= 0; i--) {
        const d = doors[i];
        if (d.src === 'yay' && !hasThr.has(d) && roleOf(d.layer) !== 'door' && !/KAP|DOOR/i.test(norm(d.layer || ''))) { droppedArcs.push(d); doors.splice(i, 1); }
      }
    }
    // eşiği bulunamayan kapı üç odaya düştüyse: kapı kanadının kapalı konumu (menteşeden duvar boyunca) boşluk çizgisidir;
    // bu çizginin iki yanındaki oda kapının odalarıdır. O da bulunamazsa kapıya en yakın iki oda kalır.
    {
      const roomAt = pt => { let best = null; for (const r of rooms) { const b = r.bbox; if (pt.x < b.x0 || pt.x > b.x1 || pt.y < b.y0 || pt.y > b.y1) continue; if (inPoly(pt, r.pts) && (!best || r.area < best.area)) best = r; } return best; };
      const side = (m, nx, ny) => { for (let k = 0.05; k <= 0.5; k += 0.05) { const r = roomAt({ x: m.x + nx * k, y: m.y + ny * k }); if (r) return r; } return null; };
      for (const d of doors) {
        if (!d.rooms || d.rooms.length <= 2) continue;
        let pick = null;
        if (d.c && d.s && d.e) for (const p of [d.s, d.e]) {
          const ux = p.x - d.c.x, uy = p.y - d.c.y, L = Math.hypot(ux, uy); if (L < 0.3) continue;
          const m = { x: (d.c.x + p.x) / 2, y: (d.c.y + p.y) / 2 }, nx = -uy / L, ny = ux / L;
          const A = side(m, nx, ny), B = side(m, -nx, -ny);
          if (A && B && A !== B && d.rooms.includes(A.key) && d.rooms.includes(B.key)) { pick = [A.key, B.key]; break; }
        }
        if (!pick) {
          const byKey = {}; rooms.forEach(r => { byKey[r.key] = r; });
          pick = d.rooms.map(k => byKey[k]).filter(Boolean).map(r => ({ k: r.key, dd: inPoly(d.mid, r.pts) ? 0 : distToBoundary(d.mid, r.pts) })).sort((a, b) => a.dd - b.dd).slice(0, 2).map(x => x.k);
        }
        d.rooms = pick;
      }
    }
    // --- blok olmadan, pencere katmanında çizgiyle çizilmiş pencereler ---
    const KUME = [], CZ = [];
    // Duvar boşluğunda, iki ucu boşluğun yanaklarına (duvara dik kısa duvar çizgisi) değen pencere çizgisi bir penceredir.
    // Aynı boşluktaki çerçeve ve cam çizgileri tek pencere sayılır. (3B kontrolde bulundu: bu pencereler hiç sayılmıyordu.)
    {
      const wl = [], jam = [];
      const edges = (p, out) => {
        if (p.t === 'seg') out.push([p.a, p.b]);
        else if (p.t === 'poly' && p.pts && p.pts.length > 1) { const n = p.pts.length; for (let i = 0; i + 1 < n; i++) out.push([p.pts[i], p.pts[i + 1]]); if (p.closed) out.push([p.pts[n - 1], p.pts[0]]); }
      };
      for (const p of prims) {
        if (p.ins && sayilanIns.has(p.ins.id)) continue; // bloktaki pencereler yukarıda sayıldı; odanın tamamı blok yapılmışsa içindeki doğrama burada aranır
        const r = roleOf(p.layer);
        if (r === 'window') edges(p, wl);
        else if (r === 'wall' || r === 'column') { const e = []; edges(p, e); for (const s of e) { const L = Math.hypot(s[1].x - s[0].x, s[1].y - s[0].y); if (L >= 0.05 && L <= 0.8) jam.push(s); } }
      }
      if (wl.length && jam.length) {
        const cell = 1, grid = new Map(), key = (x, y) => Math.floor(x / cell) + ',' + Math.floor(y / cell);
        jam.forEach((s, i) => { const xs = [s[0].x, s[1].x], ys = [s[0].y, s[1].y]; for (let gx = Math.floor(Math.min(...xs) / cell); gx <= Math.floor(Math.max(...xs) / cell); gx++) for (let gy = Math.floor(Math.min(...ys) / cell); gy <= Math.floor(Math.max(...ys) / cell); gy++) { const kk = gx + ',' + gy; if (!grid.has(kk)) grid.set(kk, []); grid.get(kk).push(i); } });
        const jambAt = (q, ux, uy) => (grid.get(key(q.x, q.y)) || []).some(i => { const [a, b] = jam[i], L = Math.hypot(b.x - a.x, b.y - a.y); return Math.abs(((b.x - a.x) * ux + (b.y - a.y) * uy) / L) < 0.1 && distSeg(q, a, b) < 0.02; });
        const cand = [];
        // cam çizgisi yanağa değil köşedeki küçük kasa kutusuna varıyorsa kutunun öbür kenarına kadar uzatılır (kutu en çok 12 cm)
        const kucuk = wl.filter(([a, b]) => { const L = Math.hypot(b.x - a.x, b.y - a.y); return L >= 0.02 && L <= 0.13; }), kg = new Map(); for (const k of kucuk) { const q = key((k[0].x + k[1].x) / 2, (k[0].y + k[1].y) / 2); if (!kg.has(q)) kg.set(q, []); kg.get(q).push(k); }
        const uzat = (q, ux, uy) => { let en = null; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [a, b] of kg.get((Math.floor(q.x / cell) + i) + ',' + (Math.floor(q.y / cell) + j)) || []) { const ta = (a.x - q.x) * ux + (a.y - q.y) * uy, tb = (b.x - q.x) * ux + (b.y - q.y) * uy, na = Math.abs((a.x - q.x) * -uy + (a.y - q.y) * ux), nb = Math.abs((b.x - q.x) * -uy + (b.y - q.y) * ux); if (Math.min(ta, tb) < -0.012 || Math.min(ta, tb) > 0.012 || Math.max(ta, tb) < 0.02 || Math.max(na, nb) > 0.07) continue; const p = { x: q.x + ux * Math.max(ta, tb), y: q.y + uy * Math.max(ta, tb) }; if (jambAt(p, ux, uy)) en = p; } return en; };
        // kanadı ve kasası parça parça çizilmiş doğrama: aynı bantta birbirine değen çizgiler toplanır; toplamın iki ucu da duvar yanağına değiyorsa boşluk odur
        const wg = new Map(); wl.forEach((s, i) => { const n = Math.max(1, Math.ceil(Math.hypot(s[1].x - s[0].x, s[1].y - s[0].y) / 0.9)), g = new Set(); for (let k = 0; k <= n; k++) g.add(key(s[0].x + (s[1].x - s[0].x) * k / n, s[0].y + (s[1].y - s[0].y) * k / n)); for (const q of g) { if (!wg.has(q)) wg.set(q, []); wg.get(q).push(i); } });
        const kume = (a, b, ux, uy) => { let t0 = 0, t1 = Math.hypot(b.x - a.x, b.y - a.y), n0 = 0, n1 = 0; const al = new Set();
          for (let tur = 0; tur < 12; tur++) { const e0 = t0, e1 = t1; for (const t of [t0, t1]) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const w of wg.get((Math.floor((a.x + ux * t) / cell) + i) + ',' + (Math.floor((a.y + uy * t) / cell) + j)) || []) { if (al.has(w)) continue; const T = wl[w].map(q => (q.x - a.x) * ux + (q.y - a.y) * uy), M = wl[w].map(q => (q.x - a.x) * -uy + (q.y - a.y) * ux); if (Math.max(...M) > 0.16 || Math.min(...M) < -0.16 || Math.max(...M) - n0 > 0.22 || n1 - Math.min(...M) > 0.22) continue; if (Math.min(...T) > t1 + 0.02 || Math.max(...T) < t0 - 0.02) continue; al.add(w); t0 = Math.min(t0, ...T); t1 = Math.max(t1, ...T); n0 = Math.min(n0, ...M); n1 = Math.max(n1, ...M); } if (t0 === e0 && t1 === e1) break; if (t1 - t0 > 4.2) return null; } /* daha genişi cam cephedir, aşağıda ayrıca okunur */
          if (t1 - t0 < 0.4 || t1 - t0 > 4.2) return null; const yan = t => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const k of grid.get((Math.floor((a.x + ux * t) / cell) + i) + ',' + (Math.floor((a.y + uy * t) / cell) + j)) || []) { const [p, q] = jam[k], l = Math.hypot(q.x - p.x, q.y - p.y); if (Math.abs(((q.x - p.x) * ux + (q.y - p.y) * uy) / l) > 0.1) continue; const T = [p, q].map(z => (z.x - a.x) * ux + (z.y - a.y) * uy), M = [p, q].map(z => (z.x - a.x) * -uy + (z.y - a.y) * ux); if (Math.abs((T[0] + T[1]) / 2 - t) < 0.03 && Math.min(...M) < n1 && Math.max(...M) > n0) return true; } return false; };
          return yan(t0) && yan(t1) ? [{ x: a.x + ux * t0, y: a.y + uy * t0 }, { x: a.x + ux * t1, y: a.y + uy * t1 }] : null; };
        for (let [a, b] of wl) {
          let L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 0.25 || L > 6) continue;
          const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, ja = jambAt(a, ux, uy), jb = jambAt(b, ux, uy);
          if (!ja || !jb) { const a2 = ja ? a : uzat(a, -ux, -uy), b2 = jb ? b : uzat(b, ux, uy); if (!a2 || !b2) { const K = kume(a, b, ux, uy); if (K) KUME.push({ a: K[0], b: K[1], ux, uy }); continue; } a = a2; b = b2; L = Math.hypot(b.x - a.x, b.y - a.y);
            // içinde kapısı olan camekân (dükkân girişi) ayrıca pencere sayılmaz: kapının menteşesi bu çizginin üstündedir
            if (doors.some(d => { const q = d.c || d.mid; if (!q || d.gecis) return false; const t = (q.x - a.x) * ux + (q.y - a.y) * uy, n = Math.abs((q.x - a.x) * -uy + (q.y - a.y) * ux); return t > -0.05 && t < L + 0.05 && n < (d.c ? 0.45 : 1.2); })) continue; }
          cand.push({ a, b, L, ux, uy, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } });
        }
        cand.sort((p, q) => q.L - p.L);
        const kept = [];
        for (const c of cand) {
          const dup = kept.find(o => Math.abs(o.ux * c.uy - o.uy * c.ux) < 0.1 && Math.abs((c.mid.x - o.mid.x) * o.ux + (c.mid.y - o.mid.y) * o.uy) < 0.2 * o.L && Math.abs((c.mid.x - o.mid.x) * -o.uy + (c.mid.y - o.mid.y) * o.ux) < 0.8);
          if (dup) { dup.lines.push(c.mid); continue; }
          c.lines = [c.mid];
          if (windows.some(w => w.mid && Math.hypot(w.mid.x - c.mid.x, w.mid.y - c.mid.y) < Math.max(0.5, c.L / 2))) continue;
          // yanında "sür. kapı 145/220" yazan doğrama kapıdır, pencere değil
          if (texts.some(t => /KAPI/.test(norm(t.text)) && Math.hypot(t.p.x - c.mid.x, t.p.y - c.mid.y) < Math.max(0.6, c.L * 0.45))) continue;
          // kapının eşiğinde yanaktan yanağa giden çizgi kapı kasasıdır, pencere değil
          if (closureSrc && (closureSrc.thr || []).some(t => { if (!t.door || !t.quad || t.quad.length < 4) return false; const q = t.quad, m = { x: (q[0].x + q[2].x) / 2, y: (q[0].y + q[2].y) / 2 }; return Math.hypot(m.x - c.mid.x, m.y - c.mid.y) < 0.3 && c.L < t.door.w * 1.3 + 0.1; })) continue;
          kept.push(c);
        }
        for (const c of kept) {
          // aynı doğramanın içinde yayıyla çizilmiş kapı varsa cam yalnız kalan parçadır (aynı boşluk iki kez düşülmesin)
          const D = doors.map(d => { if (!d.c || d.gecis || d.src === 'etiket') return null; const q = d.s && d.e ? [d.s, d.e].map(z => ({ t: (z.x - c.mid.x) * c.ux + (z.y - c.mid.y) * c.uy, n: Math.abs((z.x - c.mid.x) * -c.uy + (z.y - c.mid.y) * c.ux) })).sort((x, y) => x.n - y.n)[0] : null; if (!q || q.n > 0.2) return null; const h = (d.c.x - c.mid.x) * c.ux + (d.c.y - c.mid.y) * c.uy, hn = Math.abs((d.c.x - c.mid.x) * -c.uy + (d.c.y - c.mid.y) * c.ux); if (hn > 0.2) return null; const t0 = Math.min(h, q.t), t1 = Math.max(h, q.t); return t1 - t0 > 0.5 && t0 > -c.L / 2 - 0.1 && t1 < c.L / 2 + 0.1 ? [t0, t1] : null; }).filter(Boolean);
          if (D.length === 1) { const sol = D[0][0] + c.L / 2, sag = c.L / 2 - D[0][1]; const bas = sol >= sag ? -c.L / 2 : D[0][1], son = sol >= sag ? D[0][0] : c.L / 2; if (son - bas < 0.3) continue; if (Math.min(sol, sag) < 0.3) { const t = (bas + son) / 2; c.mid = { x: c.mid.x + c.ux * t, y: c.mid.y + c.uy * t }; c.L = son - bas; } }
          // iki odanın önünden tek parça geçen cam: her odanın önündeki parça o odanın penceresidir
          if (c.L >= 1.6) { const N = Math.ceil(c.L / 0.1), oda = (t, y) => { const q = { x: c.mid.x + c.ux * t - c.uy * y, y: c.mid.y + c.uy * t + c.ux * y }; return rooms.find(r => q.x > r.bbox.x0 && q.x < r.bbox.x1 && q.y > r.bbox.y0 && q.y < r.bbox.y1 && inPoly(q, r.pts)); };
            const tara = y => { const A = []; for (let i = 0; i <= N; i++) { const t = -c.L / 2 + c.L * i / N, r = oda(t, y), s = A[A.length - 1]; if (!r) continue; if (s && s.r === r) s.t1 = t; else A.push({ r, t0: t, t1: t }); } return A.filter(a => a.t1 - a.t0 > 0.5); }, X = tara(0.4), Y = tara(-0.4), Z = X.length > 1 && Y.length < 2 ? X : Y.length > 1 && X.length < 2 ? Y : null;
            if (Z && new Set(Z.map(a => a.r)).size === Z.length) { if (texts.some(t => /GIYDIRME|CAM CEPHE/.test(norm(t.text)) && Math.hypot(t.p.x - c.mid.x, t.p.y - c.mid.y) < c.L)) continue; /* giydirme cephe aşağıda kendi yazısıyla okunur */ for (const a of Z) { const yan = t => Math.abs(Math.abs(t) - c.L / 2) < 0.11 ? Math.sign(t) * c.L / 2 : t, t0 = yan(a.t0), t1 = yan(a.t1), mid = { x: c.mid.x + c.ux * (t0 + t1) / 2, y: c.mid.y + c.uy * (t0 + t1) / 2 }; CZ.push({ w: t1 - t0, mid, ux: c.ux, uy: c.uy }); windows.push({ w: t1 - t0, mid, layer: 'çizgi', src: 'çizgi', lines: [mid] }); } continue; } }
          CZ.push({ w: c.L, mid: c.mid, ux: c.ux, uy: c.uy }); windows.push({ w: c.L, mid: c.mid, layer: 'çizgi', src: 'çizgi', lines: c.lines }); }
      }
    }
    assignOpenings(windows, 0.45);
    for (let i = windows.length - 1; i >= 0; i--) if ((windows[i].src === 'çizgi' || windows[i].src === 'duvar üstü') && !windows[i].rooms.length) windows.splice(i, 1);
    // --- yayı çizilmemiş kapılar, kapısız geçişler, başka katmana çizilmiş pencereler: duvardaki boşluktan ---
    try { acikliktanKapi(); } catch (e) { asamaHatasi('açıklıktan kapı', e); }
    // boydan boya çizilmiş doğramanın içinde, duvardaki boşluktan ayrıca bulunmuş ölçüsüz cam aynı camdır
    if (CZ.length) for (let i = windows.length - 1; i >= 0; i--) { const o = windows[i]; if (o.src !== 'boşluk' || !o.tahmin || o.label || !o.mid) continue; if (CZ.some(c => o.w < c.w - 0.1 && Math.abs((o.mid.x - c.mid.x) * c.ux + (o.mid.y - c.mid.y) * c.uy) < (c.w - o.w) / 2 + 0.15 && Math.abs((o.mid.x - c.mid.x) * -c.uy + (o.mid.y - c.mid.y) * c.ux) < 0.3 && windows.some(q => q.src === 'çizgi' && q.mid === c.mid))) windows.splice(i, 1); }
    // parça parça çizilmiş doğrama: başka hiçbir yoldan açıklık bulunmamış boşlukta penceredir
    { const yeni = []; for (const k of KUME) { const L = Math.hypot(k.b.x - k.a.x, k.b.y - k.a.y), mid = { x: (k.a.x + k.b.x) / 2, y: (k.a.y + k.b.y) / 2 }; if (doors.concat(windows, yeni).some(o => { const q = o.mid; if (!q) return false; const t = Math.abs((q.x - mid.x) * k.ux + (q.y - mid.y) * k.uy), n = Math.abs((q.x - mid.x) * -k.uy + (q.y - mid.y) * k.ux); return t < (L + (o.w || 0)) / 2 - 0.05 && n < (o.c ? Math.max(0.6, o.w * 0.75) : 0.6); })) continue; yeni.push({ w: L, mid, layer: 'çizgi', src: 'çizgi', lines: [mid], _k: k }); }
      if (yeni.length) { assignOpenings(yeni, 0.45); const Y = yeni.filter(w => (w.rooms || []).length); windows.push(...Y); if (Y.length) dbg('parça parça çizilmiş doğrama ' + Y.length); } }
    function acikliktanKapi() {
      if (!ACIK.length || !rooms.length) return;
      const roomAt = pt => { let best = null; for (const r of rooms) { const b = r.bbox; if (pt.x < b.x0 || pt.x > b.x1 || pt.y < b.y0 || pt.y > b.y1) continue; if (inPoly(pt, r.pts) && (!best || r.area < best.area)) best = r; } return best; };
      for (const o of ACIK) { const k = o.kanit, m = o.mid; if (!k.kanat || k.kanat.k || k.yay || !(k.pencere >= 1.5)) continue; const d = o.depth / 2 + 0.06; if (!roomAt({ x: m.x - o.uy * d, y: m.y + o.ux * d }) !== !roomAt({ x: m.x + o.uy * d, y: m.y - o.ux * d })) k.kanat = null; }
      const yay = doors.filter(d => d.mid && d.src !== 'etiket'), kesin = yay.map(d => d.mid).concat(ACIK.filter(o => o.kanit.kanat || o.kanit.surgu).map(o => o.mid));
      let nK = 0, nG = 0, nP = 0;
      for (const o of ACIK) { const k = o.kanit, m = o.mid; if (k.yay || o.w < 0.55 || o.depth > Math.max(0.65, duvarT * 2)) continue;
        let kapiKanit = k.kanat || k.surgu; if (!kapiKanit && !k.pencere && o.w > 1.35) continue; if (kapiKanit && o.w > 6) continue;
        const d = o.depth / 2 + 0.06, A = roomAt({ x: m.x - o.uy * d, y: m.y + o.ux * d }), B = roomAt({ x: m.x + o.uy * d, y: m.y - o.ux * d }); if (A === B) continue; // iki yanı aynı mekân ya da ikisi de dışarı
        // boşluğun yüzü odanın sınırında olmalı
        const q = o.quad, y1 = { x: (q[0].x + q[1].x) / 2, y: (q[0].y + q[1].y) / 2 }, y2 = { x: (q[3].x + q[2].x) / 2, y: (q[3].y + q[2].y) / 2 };
        if (![A, B].every(r => !r || Math.min(distToBoundary(y1, r.pts), distToBoundary(y2, r.pts)) < 0.1)) continue;
        const yakin = (L, R) => L.some(x => x.mid && Math.hypot(x.mid.x - m.x, x.mid.y - m.y) < R);
        if (yakin(doors, Math.max(0.6, o.w * 0.7)) || yakin(windows, Math.max(0.6, o.w * 0.6))) continue;
        const ks = [A, B].filter(Boolean).map(r => r.key);
        // kapı ve pencere aynı katmandaysa ("Kapı-Pencere") çizgi tek başına kapı demek değildir: dışa, balkona ya da terasa bakan kanatsız boşluk pencere doğramasıdır
        if (k.surguCift && !k.kanat) { const acikMek = r => !r || /BALKON|TERAS|VERANDA|BAHCE/.test(norm(r.autoName || r.name || '')) || (r.tahmin && r.tahmin.tur === 'balkon'); if (acikMek(A) || acikMek(B)) { windows.push({ w: o.w, mid: m, layer: 'boşluk', src: 'boşluk', tahmin: true, rooms: ks }); nP++; continue; } }
        const icKapi = !kapiKanit && k.pencere && !k.penKat && A && B && !A.bosluk && !B.bosluk && o.w <= 1.35; // iç duvardaki kapı genişliğinde boşlukta, katmanı tanınmayan çizgi: kapı
        if (!kapiKanit && k.pencere && !icKapi) { if (A && B && !A.bosluk && !B.bosluk && !k.pencere) continue; windows.push({ w: o.w, mid: m, layer: 'boşluk', src: 'boşluk', tahmin: true, rooms: ks }); nP++; continue; }
        const asn = [A, B].some(r => r && r.tahmin && r.tahmin.tur === 'asansor') || [A, B].some(r => r && (r.boslukTur === 'asansor' || /ASANSOR|(^|[^A-Z])ASN([^A-Z]|$)/.test(norm(r._ad || r.autoName || r.name || ''))) && !/HOL|ONU|MAK(?!INE ?DAIRESIZ)/.test(norm(r._ad || r.autoName || r.name || '')));
        if ([A, B].some(r => r && r.bosluk) && !kapiKanit) continue;
        const kapili = kesin.filter(p => Math.hypot(p.x - m.x, p.y - m.y) < 40).length >= 3; // çizimde kapılar gösterilmişse çizgisiz boşluk geçiştir
        if (!kapiKanit && !icKapi && !(A && B) && (kapili || o.w < 0.75)) continue; // dışa açılan kanıtsız boşluk
        const D = { w: o.w, mid: m, layer: 'boşluk', src: 'boşluk', noArc: true, tahmin: true, rooms: ks, quad: q };
        if (asn) D.asansor = true; else if (!kapiKanit && !icKapi && kapili) D.gecis = true;
        D.not = asn ? 'asansör kapısı' : k.kanat ? 'kanat çizgisinden' : k.surgu || icKapi ? 'boşluktaki kapı çizgisinden' : D.gecis ? 'kapısız geçiş' : 'duvardaki kapı genişliğinde boşluktan';
        doors.push(D); if (D.gecis) nG++; else nK++; }
      // 55 cm'den dar pencereler ve dış yüzü duvar çizgisiyle kapalı çizilmiş doğramalar: yalnız bir yanı oda, öbür yanı dışarı ya da boşluksa
      for (const o of DAR) {  const m = o.mid, d = o.depth / 2 + 0.06, P = [1, -1].map(s => ({ x: m.x - s * o.uy * d, y: m.y + s * o.ux * d })), R = P.map(roomAt), ic = R.map(r => !!r && !r.bosluk); if (ic[0] === ic[1]) continue; const r = ic[0] ? R[0] : R[1], p = ic[0] ? P[0] : P[1]; if (distToBoundary(p, r.pts) > 0.12) continue;
        const yk = (L, R0) => L.some(x => x.mid && Math.hypot(x.mid.x - m.x, x.mid.y - m.y) < R0); if (yk(doors, Math.max(0.45, o.w * 0.6)) || yk(windows, Math.max(0.2, o.w * 0.6))) continue;
        windows.push({ w: o.w, mid: m, layer: 'boşluk', src: 'boşluk', tahmin: true, rooms: R.filter(Boolean).map(q => q.key) }); nP++; }
      dbg('boşluktan kapı ' + nK + ', geçiş ' + nG + ', pencere ' + nP);
    }

    // --- açıklık etiketleri: "LK1 100/220", "ALP1 180/240 H:60CM" (genişlik/yükseklik cm) ---
    const roomByKey = {}; rooms.forEach(r => { roomByKey[r.key] = r; });
    const nearRooms = (pt, maxD) => rooms.map(r => {
      const b = r.bbox;
      if (pt.x < b.x0 - maxD || pt.x > b.x1 + maxD || pt.y < b.y0 - maxD || pt.y > b.y1 + maxD) return null;
      return { r, d: inPoly(pt, r.pts) ? 0 : distToBoundary(pt, r.pts) };
    }).filter(x => x && x.d <= maxD).sort((a, b) => a.d - b.d);
    const openLabels = [];
    // kod ile ölçü ayrı yazılmış etiketler: "P3" ve altında "180" / "190" (genişlik üstte, yükseklik altta) tek etiket sayılır
    const openTexts = texts.slice();
    if (rooms.length) {
      const nums = texts.filter(t => /^\s*\d{2,3}\s*(\n|\/)\s*\d{2,3}\s*$/.test(String(t.text)));
      // genişlik ve yükseklik iki ayrı yazıysa (üstte 280, altta 160) çift olarak okunur; yazı dönükse kendi yönüne göre bakılır
      const tek = texts.filter(t => /^\s*\d{2,3}\s*$/.test(String(t.text))), tg = new Map(); tek.forEach(t => { const k = Math.floor(t.p.x) + ',' + Math.floor(t.p.y); if (!tg.has(k)) tg.set(k, []); tg.get(k).push(t); });
      const kodlar = texts.filter(t => /^[A-Z]{1,4}\d{1,2}'?$/.test(norm(String(t.text).trim()))), ikili = nums.slice();
      for (const c of kodlar) { const hh = Math.max(c.h || 0.1, 0.05), Y = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const n of tg.get((Math.floor(c.p.x) + i) + ',' + (Math.floor(c.p.y) + j)) || []) if (Math.hypot(n.p.x - c.p.x, n.p.y - c.p.y) < Math.max(hh * 7, 0.6)) Y.push(n);
        let en = null, ed = Infinity; for (const a of Y) for (const b of Y) { if (a === b || Math.abs((a.rot || 0) - (b.rot || 0)) > 2 || Math.abs((a.h || 0) - (b.h || 0)) > 0.02) continue; const ra = (a.rot || 0) * Math.PI / 180, dx = b.p.x - a.p.x, dy = b.p.y - a.p.y, u = dx * Math.cos(ra) + dy * Math.sin(ra), v = -dx * Math.sin(ra) + dy * Math.cos(ra), h = Math.max(a.h || 0.1, 0.05);
          if (!(v < -0.6 * h && v > -3 * h && Math.abs(u) < 1.2 * h)) continue; const d = Math.hypot((a.p.x + b.p.x) / 2 - c.p.x, (a.p.y + b.p.y) / 2 - c.p.y); if (d < ed) { ed = d; en = [a, b]; } }
        if (en) ikili.push({ text: String(en[0].text).trim() + '/' + String(en[1].text).trim(), p: { x: (en[0].p.x + en[1].p.x) / 2, y: (en[0].p.y + en[1].p.y) / 2 }, ins: null }); }
      for (const t of texts) {
        const c = norm(String(t.text).trim()); if (!/^[A-Z]{1,4}\d{1,2}'?$/.test(c)) continue;
        const hh = Math.max(t.h || 0.1, 0.05);
        let best = null, bd = hh * 6;
        for (const n of ikili) { if (t.ins && n.ins && t.ins.id !== n.ins.id) continue; const d = Math.hypot(n.p.x - t.p.x, n.p.y - t.p.y); if (d < bd) { bd = d; best = n; } }
        if (!best) continue;
        const [w0, h0] = String(best.text).split(/\n|\//).map(x => x.trim());
        openTexts.push({ ...t, text: c + ' ' + w0 + '/' + h0 });
      }
    }
    // parapet yüksekliği çoğu projede etiketin altında ayrı bir yazıdır: "h=90"
    const parY = texts.map(t => { const q = norm(String(t.text).trim()).match(/^(?:H|PARAPET)\s*[:=]\s*(\d{1,3})\s*(CM)?$/); return q ? { p: t.p, q } : null; }).filter(Boolean);
    const parapetYani = t => { let e = null, ed = Math.max(0.45, (t.h || 0.1) * 5); for (const o of parY) { const d = Math.hypot(o.p.x - t.p.x, o.p.y - t.p.y); if (d < ed) { ed = d; e = o.q; } } return e; };
    if (rooms.length) for (const t of openTexts) {
      let tx = norm(String(t.text).split('\n')[0].trim());
      if (/^[A-Z]{1,4}\d{1,2}'?$/.test(tx) && String(t.text).includes('\n')) { const Z = String(t.text).split('\n').slice(1).map(q => norm(q.trim())).filter(Boolean), z = /^\d{2,3}\s*[\/X*]\s*\d{2,3}/.test(Z[0] || '') ? Z[0] : /^\d{2,3}$/.test(Z[0] || '') && /^\d{2,3}$/.test(Z[1] || '') ? Z[0] + '/' + Z[1] : ''; if (z) tx += ' ' + z; } // tek yazıda alt alta: "K1" ve altında "90/210"
      const m = tx.match(OPEN_RX);
      if (!m) continue;
      const letters = (m[1].match(/^[A-Z]+/) || [''])[0];
      const kind = /K$/.test(letters) ? 'door' : /P$/.test(letters) ? 'window' : null;
      if (!kind) continue;
      const w = +m[2] / 100, h = +m[3] / 100;
      if (!(w >= 0.3 && w <= 6 && h >= 0.3 && h <= 4)) continue;
      const sm = tx.match(/H\s*[:=]\s*(\d{1,3})\s*(CM)?/) || (kind === 'window' ? String(t.text).split('\n').slice(1).map(q => norm(q.trim()).match(/^(?:H|PARAPET)\s*[:=]?\s*(\d{1,3})\s*(CM)?$/)).find(Boolean) || parapetYani(t) : null);
      // yazının ortası (yerleştirme noktası sol alttadır)
      const half = String(t.text).split('\n')[0].trim().length * (t.h || 0.1) * 0.3, ra = (t.rot || 0) * Math.PI / 180;
      const yer = t.mt ? 0 : t.al ? 1 - 2 * t.al[0] : 1, cp = { x: t.p.x + Math.cos(ra) * half * yer, y: t.p.y + Math.sin(ra) * half * yer }; // MTEXT'te ve ortalı yazıda t.p zaten yazının ortasıdır
      const near = nearRooms(cp, 1.6);
      if (!near.length) continue; // kesit/görünüş paftasındaki etiketler
      if (openLabels.some(L => { if (L.kind !== kind || L.w !== w || L.h !== h) return false; const ex = cp.x - L.p.x, ey = cp.y - L.p.y; return Math.abs(-ex * Math.sin(ra) + ey * Math.cos(ra)) < Math.max(0.06, 0.85 * (t.h || 0.1)) && Math.abs(ex * Math.cos(ra) + ey * Math.sin(ra)) < 0.16; })) continue; // aynı ölçünün etiketi üst üste iki kez yazılmış (kodu farklı da olsa okunan tek kapıdır)
      openLabels.push({ code: m[1].replace(/'$/, ''), kind, w, h, sill: sm ? +sm[1] / 100 : null, p: cp, ins: t.ins || null, near, text: OPEN_RX.test(norm(String(t.text).split('\n')[0].trim())) ? String(t.text).split('\n')[0].trim() : tx });
    }
    // doğrama katmanında çizilmiş kenarlar (uzunluk ve orta nokta)
    let dogK = null; const dogKenar = () => { if (dogK) return dogK; dogK = []; for (const p of prims) if (roleOf(p.layer) === 'window' && (p.t === 'seg' || p.t === 'poly')) { const P = p.t === 'seg' ? [p.a, p.b] : p.closed ? p.pts.concat([p.pts[0]]) : p.pts; for (let i = 0; i + 1 < P.length; i++) { const l = Math.hypot(P[i + 1].x - P[i].x, P[i + 1].y - P[i].y); if (l > 0.45) dogK.push({ l, x: (P[i].x + P[i + 1].x) / 2, y: (P[i].y + P[i + 1].y) / 2 }); } } return dogK; };
    // etiketi ters dönmüş pencere ("210" üstte, "170" altta): pencerelerde en sık yükseklik 210 ise ve çizilen doğrama 1,70 m ise genişlik 1,70'tir
    { const W = openLabels.filter(L => L.kind === 'window'), say = new Map(); for (const L of W) say.set(L.h, (say.get(L.h) || 0) + 1); const en = [...say].sort((p, q) => q[1] - p[1])[0]; let n = 0;
      if (en && en[1] >= 4 && en[1] >= 0.4 * W.length) { const A = W.filter(L => Math.abs(L.w - en[0]) < 0.005 && Math.abs(L.h - en[0]) > 0.05); if (A.length) { const D = dogKenar();
          for (const L of A) { const Y = D.filter(q => Math.hypot(q.x - L.p.x, q.y - L.p.y) < 1.3); if (Y.some(q => Math.abs(q.l - L.h) < 0.12) && !Y.some(q => Math.abs(q.l - L.w) < 0.12)) { [L.w, L.h] = [L.h, L.w]; L.text = L.code + ' ' + Math.round(L.w * 100) + '/' + Math.round(L.h * 100); n++; } } } } if (n) dbg('ölçüsü ters yazılmış pencere etiketi ' + n); }
    // kodsuz ölçü yazıları: kapının ya da pencerenin yanında yalnız "100/210" ya da üst üste (yan yana) "180" "160"
    const olculer = [];
    if (rooms.length) { const S = v => { const m = String(v).trim().match(/^(\d{2,3})\s*[\n\/xX*]\s*(\d{2,3})(\s*CM)?$/i); return m ? [+m[1] / 100, +m[2] / 100] : null; };
      for (const t of texts) { const m = S(t.text); if (m) olculer.push({ w: m[0], h: m[1], p: t.p, layer: t.layer }); }
      const tek = texts.filter(t => /^\s*\d{2,3}\s*$/.test(String(t.text))), tg = new Map(); tek.forEach(t => { const k = Math.floor(t.p.x) + ',' + Math.floor(t.p.y); if (!tg.has(k)) tg.set(k, []); tg.get(k).push(t); });
       for (const a of tek) { const ra = (a.rot || 0) * Math.PI / 180, h = Math.max(a.h || 0.1, 0.05); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const b of tg.get((Math.floor(a.p.x) + i) + ',' + (Math.floor(a.p.y) + j)) || []) { if (a === b || Math.abs((a.rot || 0) - (b.rot || 0)) > 2 || Math.abs((a.h || 0) - (b.h || 0)) > 0.02) continue; const dx = b.p.x - a.p.x, dy = b.p.y - a.p.y, u = dx * Math.cos(ra) + dy * Math.sin(ra), v = -dx * Math.sin(ra) + dy * Math.cos(ra);
        if ((v < -0.6 * h && v > -3 * h && Math.abs(u) < 1.2 * h) || (Math.abs(v) < 0.3 * h && u > 0.8 * h && u < 5 * h)) olculer.push({ layer: a.layer, w: +a.text / 100, h: +b.text / 100, p: { x: (a.p.x + b.p.x) / 2, y: (a.p.y + b.p.y) / 2 } }); } } }
    // üst üste iki kez çizilmiş kapı (aynı menteşe, aynı kanat): bir kez sayılır
    { const g = new Map(), k = p => Math.round(p.x * 10) + ',' + Math.round(p.y * 10); let n = 0; for (let i = 0; i < doors.length; i++) { const d = doors[i]; if (!d.c || !d.s || !d.e) continue; const X = Math.round(d.c.x * 10), Y = Math.round(d.c.y * 10); let es = null; for (let a = -1; a <= 1 && !es; a++) for (let b = -1; b <= 1 && !es; b++) es = (g.get((X + a) + ',' + (Y + b)) || []).find(o => { const u = (p, q) => Math.hypot(p.x - q.x, p.y - q.y); return u(o.c, d.c) < 0.06 && ((u(o.s, d.s) < 0.1 && u(o.e, d.e) < 0.1) || (u(o.s, d.e) < 0.1 && u(o.e, d.s) < 0.1)); });
        if (es) { if (es.blokId == null && d.blokId != null) es.blokId = d.blokId; doors.splice(i--, 1); n++; } else { const q = k(d.c); if (!g.has(q)) g.set(q, []); g.get(q).push(d); } } if (n) dbg('üst üste çizilmiş kapı ' + n); }
    // eşit çift kanat (75+75, 90+90): iki yay ortada buluşur, menteşeleri iki sövede, kanatları aynı yana açılır; iki kapı değil tek kapıdır
    { let n = 0; const YK = doors.filter(d => d.c && d.s && d.e && !d.gecis && !d.kanat2 && d.w >= 0.45 && d.w <= 1.35), al = new Set(), D0 = (p, q) => Math.hypot(p.x - q.x, p.y - q.y); YK.sort((p, q) => p.c.x - q.c.x);
      for (let i = 0; i < YK.length; i++) { const p = YK[i]; if (al.has(p)) continue; let en = null; for (let j = i + 1; j < YK.length && YK[j].c.x - p.c.x < 2.9; j++) { const q = YK[j]; if (al.has(q) || Math.abs(q.c.y - p.c.y) > 2.9) continue; const D = D0(p.c, q.c), r1 = D0(p.s, p.c), r2 = D0(q.s, q.c); if (Math.abs(D - r1 - r2) > 0.14 || Math.abs(r1 - r2) > 0.08) continue;
          const ux = (q.c.x - p.c.x) / D, uy = (q.c.y - p.c.y) / D, uc = (o, sg) => [o.s, o.e].find(z => Math.abs(-(z.x - o.c.x) * uy + (z.y - o.c.y) * ux) < 0.12 && ((z.x - o.c.x) * ux + (z.y - o.c.y) * uy) * sg > 0), k1 = uc(p, 1), k2 = uc(q, -1); if (!k1 || !k2 || D0(k1, k2) > 0.16) continue;
          const l1 = k1 === p.s ? p.e : p.s, l2 = k2 === q.s ? q.e : q.s, y1 = -(l1.x - p.c.x) * uy + (l1.y - p.c.y) * ux, y2 = -(l2.x - q.c.x) * uy + (l2.y - q.c.y) * ux; if (Math.abs(y1) < 0.5 * r1 || y1 * y2 <= 0) continue; const f = Math.abs(D - r1 - r2) + D0(k1, k2); if (!en || f < en.f) en = { q, f, D, l1 }; }
        if (!en) continue; const EL = openLabels.filter(L => L.kind === 'door' && D0(L.p, { x: (p.c.x + en.q.c.x) / 2, y: (p.c.y + en.q.c.y) / 2 }) < 1.8); if (EL.filter(L => Math.abs(L.w - p.w) < 0.16).length > 1 && !EL.some(L => Math.abs(L.w - en.D) < 0.36)) continue; // her kanadın kendi etiketi varsa ayrı sayılmıştır
        al.add(p); al.add(en.q); p.kanat1 = p.w; p.kanat2 = en.q.w; p.w = +en.D.toFixed(3); p.mid = { x: (p.mid.x + en.q.mid.x) / 2, y: (p.mid.y + en.q.mid.y) / 2 }; { const ort = (p.rooms || []).filter(k => (en.q.rooms || []).includes(k)); p.rooms = ort.length ? ort : [...new Set((p.rooms || []).concat(en.q.rooms || []))].slice(0, 2); } doors.splice(doors.indexOf(en.q), 1); n++; }
      if (n) dbg('çift kanatlı kapı ' + n); }
    // Etiketten gelen açıklığın yeri yazının yeri değildir: etiketin bloğundaki doğrama çizgilerinin ortasıdır, blok yoksa en yakın oda kenarıdır.
    // (Yazı duvardan 1 m uzakta durunca pencere cepheden düşülmüyor, 3 boyutluda da çıkmıyordu.)
    const blokCizgi = new Map(); { const ist = new Set(openLabels.filter(L => L.ins).map(L => L.ins.id)); if (ist.size) for (const p of prims) { if (!p.ins || !ist.has(p.ins.id) || p.t === 'text') continue; const r = roleOf(p.layer); if (!/^(window|door|wall|column)$/.test(r)) continue;
      for (const k of [p.ins.id + ':hepsi', p.ins.id + ':' + r]) { let b = blokCizgi.get(k); if (!b) blokCizgi.set(k, b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }); for (const q of p.pts || (p.a ? [p.a, p.b] : [])) { if (q.x < b.x0) b.x0 = q.x; if (q.x > b.x1) b.x1 = q.x; if (q.y < b.y0) b.y0 = q.y; if (q.y > b.y1) b.y1 = q.y; } } } }
    const etiketYeri = L => { if (L.dog) return L.dog;
      const orta = k => { const b = L.ins && blokCizgi.get(L.ins.id + ':' + k); return b && Number.isFinite(b.x0) ? { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, en: Math.max(b.x1 - b.x0, b.y1 - b.y0) } : null; }, kenarda = m => rooms.some(r => { const c = r.bbox; return m.x > c.x0 - 0.45 && m.x < c.x1 + 0.45 && m.y > c.y0 - 0.45 && m.y < c.y1 + 0.45 && distToBoundary(m, r.pts) < 0.45; });
      // önce doğrama ile birlikte çizilmiş duvar yanakları (tam en), sonra yalnız doğrama çizgileri
      const tum = orta('hepsi'), dog = orta(L.kind === 'door' ? 'door' : 'window'); for (const [m, pay] of [[tum, 0.2], [dog, 0.6]]) if (m && Math.abs(m.en - L.w) < pay && Math.hypot(m.x - L.p.x, m.y - L.p.y) < 2.5 && kenarda(m)) return { x: m.x, y: m.y };
      const p0 = dog && Math.hypot(dog.x - L.p.x, dog.y - L.p.y) < 2.5 ? dog : L.p, yak = p0 === L.p ? L.near : nearRooms(p0, 1.6); let en = null;
      for (const x of yak) { const P = x.r.pts; for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length], vx = c.x - a.x, vy = c.y - a.y, l = Math.hypot(vx, vy); if (l < L.w * 0.7) continue; const y = Math.min(L.w, l) / 2, t = Math.max(y, Math.min(l - y, ((p0.x - a.x) * vx + (p0.y - a.y) * vy) / l)), q = { x: a.x + vx * t / l, y: a.y + vy * t / l }, d = Math.hypot(q.x - p0.x, q.y - p0.y); if (!en || d < en.d - 0.02) en = { d, q }; } }
      return en && en.d < 1.8 ? en.q : L.p; };
    const usedDoor = new Set(), usedWin = new Set();
    // etiket kapıyla aynı bloktaysa o kapınındır; yanındaki kapının etiketi onu alamaz
    const kendi = new Map(), ayrilan = new Set(); for (const L of openLabels) if (L.kind === 'door' && L.ins) { const d = doors.find(d => d.blokId === L.ins.id && !ayrilan.has(d)); if (d) { kendi.set(L, d); ayrilan.add(d); } }
    // etiket ile kapı birlikte eşlenir: sıradaki etiket en yakın kapıyı kapmaz; yakınlık ve en uyumu en iyi olan çiftten başlanır (yan yana kapılarda etiketler yer değiştirmesin)
    const eslesen = new Map(); { const cift = [], alinan = new Set(); for (const [L, d] of kendi) { const i = doors.indexOf(d); if (i >= 0) { eslesen.set(L, i); alinan.add(i); } } openLabels.forEach((L, li) => { if (L.kind === 'door' && !kendi.has(L)) doors.forEach((d, i) => { if (!d.mid || alinan.has(i)) return; const dd = Math.hypot(d.mid.x - L.p.x, d.mid.y - L.p.y); if (dd < 1.6) cift.push([dd + 3 * Math.max(0, Math.min(Math.abs(d.w - L.w), Math.abs(2 * d.w - L.w)) - 0.03), li, i]); }); }); cift.sort((x, y) => x[0] - y[0]); for (const [, li, i] of cift) if (!eslesen.has(openLabels[li]) && !alinan.has(i)) { eslesen.set(openLabels[li], i); alinan.add(i); } }
    for (const L of openLabels) {
      if (L.kind === 'door') {
        const best = eslesen.has(L) ? eslesen.get(L) : null;
        if (best !== null) {
          const d = doors[best]; usedDoor.add(best);
          const en = d.kanat1 && Math.abs(L.w - d.kanat1) < 0.6 * Math.abs(L.w - d.w) ? 2 * L.w : L.w; // çift kanatta etiket tek kanadın ölçüsüyse iki katı
          if (Math.abs(d.w - en) > 0.25) d.wDrawn = d.w;
          d.w = en; d.h = L.h; d.code = L.code; d.label = L.text;
          // etiketin bitişiğindeki odalar da bu kapıyı görür
          if (!d.inner) L.near.filter(x => x.d <= 0.45).slice(0, 2).forEach(x => { if (!d.rooms.includes(x.r.key) && d.rooms.length < 2) d.rooms.push(x.r.key); });
        } else {
          // yazı, etiketi olan aynı ölçüde bir kapının kendi ağzında duruyorsa (kod sonradan yeniden yazılmış: K1'in yanına K7) o kapı ikinci kez sayılmaz
          { const agiz = d => { if (!d.c || !d.s || !d.e) return d.mid ? Math.hypot(d.mid.x - L.p.x, d.mid.y - L.p.y) + 0.2 : 9; return Math.min(...(d.leafEnd === 's' ? [d.e] : d.leafEnd === 'e' ? [d.s] : [d.s, d.e]).map(q => distSeg(L.p, d.c, q))); };
            const esL = new Map([...eslesen].map(([l, i]) => [doors[i], l])), es = doors.find(d => { const l = esL.get(d) || (d.code && d.src !== 'etiket' ? { w: d.w, h: d.h, code: d.code } : null); return l && Math.abs(l.w - L.w) < 0.06 && (!l.h || Math.abs(l.h - L.h) < 0.06) && agiz(d) < 0.35; }); if (es) { dbg(`aynı kapının ikinci etiketi ${L.code}`); es.code2 = L.code; continue; } }
          let bw = null, bd = Math.max(1.6, L.w * 0.6); windows.forEach((w, i) => { if (usedWin.has(i) || (w.src !== 'boşluk' && w.src !== 'çizgi') || !w.mid || w.code) return; const dd = Math.hypot(w.mid.x - L.p.x, w.mid.y - L.p.y); if (dd < bd && Math.abs(w.w - L.w) < 0.1) { bd = dd; bw = i; } });
          if (bw !== null && !(L.w < 1.3)) { const w = windows[bw]; windows.splice(bw, 1); const u2 = [...usedWin].map(i => i > bw ? i - 1 : i); usedWin.clear(); u2.forEach(i => usedWin.add(i)); doors.push({ w: L.w, h: L.h, code: L.code, label: L.text, mid: w.mid, layer: w.layer, src: 'boşluk', noArc: true, rooms: w.rooms || [], not: 'sürme cam kapı' }); usedDoor.add(doors.length - 1); continue; }
          doors.push({ w: L.w, h: L.h, code: L.code, label: L.text, mid: L.p, _L: L, src: 'etiket', noArc: true, rooms: L.near.filter(x => x.d <= 0.45).slice(0, 2).map(x => x.r.key) });
        }
      } else {
        // çizimde blok ya da çizgi olarak bulunmuş pencere varsa etiket ona yazılır (aynı pencere iki kez sayılmaz)
        let best = null, bd = 1.6;
        windows.forEach((w, i) => { if (usedWin.has(i) || w.src === 'etiket' || !w.mid) return; const dd = Math.hypot(w.mid.x - L.p.x, w.mid.y - L.p.y); if (dd < bd && Math.abs(w.w - L.w) < 0.6) { bd = dd; best = i; } });
        // boşluktan kapı sanılmış doğrama: etiketi pencere kodluysa penceredir
        if (best === null) { let bk = null, bdk = 1.6; const esD = new Set(eslesen.values()); doors.forEach((d, i) => { if (usedDoor.has(i) || esD.has(i) || d.src !== 'boşluk' || !d.mid || d.gecis) return; const dd = Math.hypot(d.mid.x - L.p.x, d.mid.y - L.p.y); if (dd < bdk && Math.abs(d.w - L.w) < 0.6) { bdk = dd; bk = i; } });
          if (bk !== null) { const d = doors[bk]; windows.push({ w: d.w, mid: d.mid, layer: d.layer, src: 'boşluk', tahmin: true, rooms: d.rooms }); doors.splice(bk, 1); const u2 = [...usedDoor].map(i => i > bk ? i - 1 : i); usedDoor.clear(); u2.forEach(i => usedDoor.add(i)); for (const [k, v] of eslesen) if (v > bk) eslesen.set(k, v - 1); best = windows.length - 1; } }
        if (best !== null) {
          const w = windows[best]; usedWin.add(best);
          if (Math.abs(w.w - L.w) > 0.25) w.wDrawn = w.w;
          w.w = L.w; w.h = L.h; w.sill = L.sill; w.code = L.code; w.label = L.text;
        } else {
          // yazı pencerenin dışına, başka bir odanın yakınına konmuş olabilir: aynı ende çizilmiş doğrama yakındaysa pencere oradadır ve onun değdiği odanındır
          let en = null, ed = 1.3; for (const q of dogKenar()) { if (Math.abs(q.l - L.w) > 0.03) continue; const d = Math.hypot(q.x - L.p.x, q.y - L.p.y); if (d >= ed || windows.some(w => w.mid && Math.hypot(w.mid.x - q.x, w.mid.y - q.y) < 0.4) || doors.some(k => k.mid && !k.gecis && Math.abs(k.w - L.w) < 0.6 && Math.hypot(k.mid.x - q.x, k.mid.y - q.y) < Math.max(0.35, 0.3 * L.w))) continue; /* kapı olarak okunmuş doğrama aşağıda etiketiyle birleşir */ const Y = nearRooms(q, 0.45); if (Y.length) { ed = d; en = { q, Y }; } }
          if (en) L.dog = { x: en.q.x, y: en.q.y };
          windows.push({ w: L.w, h: L.h, sill: L.sill, code: L.code, label: L.text, mid: L.dog || L.p, _L: L, src: 'etiket', rooms: [(en ? en.Y : L.near)[0].r.key] }); }
      }
    }
    for (let i = doors.length - 1; i >= 0; i--) if (!doors[i].rooms || !doors[i].rooms.length) { if (doors[i].src === 'etiket') doors.splice(i, 1); }
    // parça parça çizilmiş doğramanın içinde yazısından okunmuş kapı varsa o doğrama kapının kendisidir (kanadı pencere katmanına çizilmiş giriş kapısı)
    for (let i = windows.length - 1; i >= 0; i--) { const w = windows[i], k = w._k; if (!k) continue; delete w._k; if (!w.code && !w.label && doors.some(d => d.mid && !d.gecis && Math.abs((d.mid.x - w.mid.x) * k.ux + (d.mid.y - w.mid.y) * k.uy) < w.w / 2 + 0.1 && Math.abs((d.mid.x - w.mid.x) * -k.uy + (d.mid.y - w.mid.y) * k.ux) < 0.8)) windows.splice(i, 1); }
    // kodsuz ölçü yazısı: eni açıklığın eniyle tutan en yakın "100/210"
    const parTek = texts.filter(t => /^\s*\d{1,3}\s*$/.test(String(t.text)) && +t.text <= 250 && roleOf(t.layer) === 'window');
    if (olculer.length) { const og = new Map(); olculer.forEach(L => { const k = Math.floor(L.p.x / 2) + ',' + Math.floor(L.p.y / 2); if (!og.has(k)) og.set(k, []); og.get(k).push(L); }); let n = 0;
      for (const [arr, kapi] of [[doors, true], [windows, false]]) for (const o of arr) { const kuyu = kapi && o.asansor && o.tahmin; if (o.h || o.code || o.gecis || !o.mid || !(o.rooms || []).length) continue; const cx = Math.floor(o.mid.x / 2), cy = Math.floor(o.mid.y / 2); let en = null, ed = Infinity;
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const L of og.get((cx + i) + ',' + (cy + j)) || []) { if (kapi ? (L.h < 1.8 && !(L.h >= 1.2 && L.w <= 1 && Math.abs(L.w - o.w) < 0.1 && texts.some(t => /CATI(YA)? CIKIS KAPI/.test(norm(t.text)) && Math.hypot(t.p.x - L.p.x, t.p.y - L.p.y) < 1.5))) || L.h > 3.2 || L.w > 4 : L.h < 0.3 || L.h > 3.2) continue; const dw = Math.abs(L.w - o.w), d = Math.hypot(L.p.x - o.mid.x, L.p.y - o.mid.y); if (dw > (kapi && L.w > o.w && d < 0.9 ? 0.25 : Math.max(0.16, 0.1 * o.w)) || (kuyu && L.h < 1.9) || d > 1.4) continue; // kanat 60 ya da 74 cm çizilir, yazıdaki 80 ya da 90 duvar boşluğudur
          const s = d + 3 * dw + (!kapi && L.h >= 2.1 && L.w <= 1.2 ? 1 : 0); /* 80/220 kapı yazısıdır, pencere önce kendi yazısını arar */ if (s < ed) { ed = s; en = L; } }
        // yazı bloğu ters dönmüş pencere ("200" solda, "120" sağda; doğrama 1,20 m çizili): en ile boy yer değiştirir
        // "190 200" yazısında çizilen en tam 2,00 m ise de böyledir
        if (en && !kapi && Math.abs(en.w - o.w) > 0.05 && Math.abs(en.h - o.w) < 0.02) en = { w: en.h, h: en.w, p: en.p, rot: en.rot };
        if (!en && !kapi) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const L of og.get((cx + i) + ',' + (cy + j)) || []) { const dw = Math.abs(L.h - o.w), d = Math.hypot(L.p.x - o.mid.x, L.p.y - o.mid.y); if (dw > 0.16 || d > 0.7 || Math.abs(L.w - o.w) < (dw < 0.02 ? 0.17 : 0.3) || L.w < 0.4 || L.w > 3.2) continue; const s = d + 3 * dw; if (s < ed) { ed = s; en = { w: L.h, h: L.w, p: L.p, rot: L.rot }; } }
        if (en) { if (Math.abs(o.w - en.w) > 0.25) o.wDrawn = o.w; o.w = en.w; o.h = en.h; o.label = Math.round(en.w * 100) + '/' + Math.round(en.h * 100); if (!kapi && o.sill == null) { // ölçü yazısının tam karşısında, camın öbür yanında tek başına duran sayı parapettir ("395/190" dışarıda, "100" içeride); yoksa yanındaki "h=90"
              const vx = en.p.x - o.mid.x, vy = en.p.y - o.mid.y, l = Math.hypot(vx, vy); if (l > 0.12 && l < 1.2) { const Z = parTek.filter(t => { const x = t.p.x - o.mid.x, y = t.p.y - o.mid.y, u = -(x * vx + y * vy) / l, k = Math.abs(x * -vy + y * vx) / l; return u > 0.12 && u < 0.9 && k < 0.3; }); if (Z.length === 1 && +Z[0].text + Math.round(o.h * 100) <= 400) o.sill = +Z[0].text / 100; }
              if (o.sill == null) { const q = parapetYani(en); if (q && (+q[1] <= 180 || +q[1] / 100 + o.h <= 3)) o.sill = +q[1] / 100; } } n++; } }
      // kapı boyunda ve eninde, kodsuz "pencere" kapıdır (balkona ya da odaya açılan, kanadı çizilmemiş)
      for (let i = windows.length - 1; i >= 0; i--) { const w = windows[i]; if (w.code || !w.label || !(w.h >= 2) || w.w > 1.25 || w.src !== 'boşluk') continue; windows.splice(i, 1); doors.push({ w: w.w, h: w.h, mid: w.mid, layer: w.layer, src: 'boşluk', label: w.label, noArc: true, tahmin: true, rooms: w.rooms, not: 'ölçü yazısından' }); }
      if (n) dbg('kodsuz ölçü yazısı ' + n);
      // cam bölmedeki kapı: yayı yoktur, kanadı ile kanat ucundan öbür söveye inen köşegen üçgen çizilmiştir, yanında "100/220" yazar
      { const K = olculer.filter(L => L.w >= 0.6 && L.w <= 1.3 && L.h >= 1.9 && L.h <= 2.6 && !doors.some(d => d.mid && !d.gecis && Math.hypot(d.mid.x - L.p.x, d.mid.y - L.p.y) < 1.1)); let u = 0;
        if (K.length) { const S = []; for (const p of prims) { const ro = roleOf(p.layer); if ((ro !== 'window' && ro !== 'door') || (p.t !== 'seg' && p.t !== 'poly')) continue; const P = p.t === 'seg' ? [p.a, p.b] : p.closed ? p.pts.concat([p.pts[0]]) : p.pts; for (let i = 0; i + 1 < P.length; i++) { const l = Math.hypot(P[i + 1].x - P[i].x, P[i + 1].y - P[i].y); if (l > 0.5 && l < 2.2) S.push([P[i], P[i + 1], l]); } }
          const D0 = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
          for (const L of K) { const Y = S.filter(q => D0({ x: (q[0].x + q[1].x) / 2, y: (q[0].y + q[1].y) / 2 }, L.p) < 1); let en = null;
            for (const k of Y) { if (k[2] < L.w - 0.17 || k[2] > L.w + 0.06) continue; for (const [m, uc] of [[k[0], k[1]], [k[1], k[0]]]) for (const c of Y) { if (c === k) continue; const es = D0(c[0], uc) < 0.06 ? c[1] : D0(c[1], uc) < 0.06 ? c[0] : null; if (!es) continue; const w = D0(es, m); if (Math.abs(w - L.w) > 0.17 || Math.abs(((es.x - m.x) * (uc.x - m.x) + (es.y - m.y) * (uc.y - m.y)) / (w * k[2])) > 0.08) continue; en = { m, es, uc }; } }
            if (!en) continue; const mid = { x: (en.m.x + en.es.x) / 2, y: (en.m.y + en.es.y) / 2 }, R = nearRooms(mid, 0.45); if (!R.length || !R.some(x => distToBoundary(mid, x.r.pts) < 0.2)) continue; if (doors.some(d => d.mid && D0(d.mid, mid) < 0.5)) continue;
            // aynı boşluk daha önce ölçüsüz bir cam sanılmışsa kapı ondan düşülür
            const wi = windows.findIndex(d => d.mid && D0(d.mid, mid) < d.w / 2 + 0.1); if (wi >= 0) { const o = windows[wi]; if (!o.tahmin || o.label) continue; if (o.w - L.w < 0.3) windows.splice(wi, 1); else { const t = D0(o.mid, mid) || 1, k = L.w / 2 / t; o.mid = { x: o.mid.x + (o.mid.x - mid.x) * k, y: o.mid.y + (o.mid.y - mid.y) * k }; o.w -= L.w; } }
            // oda sınırı kanadın üçgenini dolanmışsa kanat ucu sınırdan çıkarılır: süpürdüğü yer de odadır
            for (const { r } of R) { const N = r.pts.filter(p => D0(p, en.uc) > 0.13); if (N.length === r.pts.length || N.length < 4) continue; r.pts = N; r.area = Math.abs(polyArea(N)); r.perim = polyLen(N, true); r.bbox = bbox(N); }
            doors.push({ w: L.w, h: L.h, label: Math.round(L.w * 100) + '/' + Math.round(L.h * 100), mid, layer: 'çizgi', src: 'boşluk', noArc: true, rooms: R.slice(0, 2).map(x => x.r.key), not: 'cam bölmedeki kapı' }); u++; } }
        if (u) dbg('cam bölmedeki üçgen kapı ' + u); } }
    // eşit olmayan çift kanat (90+50): dar kanadın yayı tek başına kapı sayılmaz, bitiştiği kapının enine eklenir
    { let n = 0; const kulYay = new Set(), dar = prims.filter(p => p.t === 'arc' && p.r >= 0.28 && p.r < 0.45 && p.sweep * 180 / Math.PI >= 70 && p.sweep * 180 / Math.PI <= 110 && !isFurniture(p) && !/^IGNORE/i.test(roleOf(p.layer)) && !/TEFRIS|MOBILYA|ESYA|FURN|DOLAP/.test(norm(p.layer)));
      if (dar.length) for (const d of doors) { if (!d.c || !d.s || !d.e || d.gecis || d.kanat2) continue; let en = null;
        for (const a of dar) { if (kulYay.has(a) || Math.abs(a.c.x - d.c.x) > 2.2 || Math.abs(a.c.y - d.c.y) > 2.2) continue; const D = Math.hypot(a.c.x - d.c.x, a.c.y - d.c.y), R = Math.hypot(d.s.x - d.c.x, d.s.y - d.c.y); if (Math.abs(D - R - a.r) > 0.16) continue;
          const ux = (a.c.x - d.c.x) / D, uy = (a.c.y - d.c.y) / D, uc = [d.s, d.e].some(q => Math.abs((q.x - d.c.x) * -uy + (q.y - d.c.y) * ux) < 0.12 && (q.x - d.c.x) * ux + (q.y - d.c.y) * uy > 0.8 * R), uc2 = [a.pts[0], a.pts[a.pts.length - 1]].some(q => Math.abs((q.x - a.c.x) * -uy + (q.y - a.c.y) * ux) < 0.12 && (q.x - a.c.x) * -ux + (q.y - a.c.y) * -uy > 0.75 * a.r); if (!uc || !uc2) continue;
          const f = Math.abs(D - R - a.r); if (!en || f < en.f) en = { a, f }; }
        if (!en) continue; kulYay.add(en.a); let w = en.a.r; const L = olculer.filter(L => L.w >= 0.3 && L.w <= 0.7 && L.h >= 1.8 && Math.abs(L.w - en.a.r) < 0.13).sort((x, y) => Math.hypot(x.p.x - en.a.c.x, x.p.y - en.a.c.y) - Math.hypot(y.p.x - en.a.c.x, y.p.y - en.a.c.y))[0]; if (L && Math.hypot(L.p.x - en.a.c.x, L.p.y - en.a.c.y) < 1.2) w = L.w;
        const w1 = d.w; d.kanat2 = +w.toFixed(2); d.w = +(w1 + w).toFixed(3); d.label = Math.round(w1 * 100) + '+' + Math.round(w * 100) + (d.h ? '/' + Math.round(d.h * 100) : ''); n++;
        // iki kanadın ortak ölçüsü yanında yazılıysa (150/220) boşluk odur; dar kanat ayrı blok olarak da çizilmişse ikinci kapı değildir
        const om = { x: (d.c.x + en.a.c.x) / 2, y: (d.c.y + en.a.c.y) / 2 }, O = d.h || d.code ? null : olculer.filter(q => q.h >= 1.8 && q.h <= 3.2 && q.w - d.w > -0.06 && q.w - d.w < 0.26).map(q => ({ q, u: Math.hypot(q.p.x - om.x, q.p.y - om.y) })).filter(q => q.u < 1.2).sort((p, q) => p.u - q.u)[0]; if (O) { d.w = O.q.w; d.h = O.q.h; d.label = Math.round(d.w * 100) + '/' + Math.round(d.h * 100); }
        const ik = doors.findIndex(q => q !== d && q.mid && !q.c && !q.code && !q.gecis && q.w < 0.75 && Math.hypot(q.mid.x - en.a.c.x, q.mid.y - en.a.c.y) < en.a.r + 0.15 && (q.rooms || []).some(k => (d.rooms || []).includes(k))); if (ik >= 0) { doors.splice(ik, 1); dbg('dar kanadın ikinci kaydı'); } }
      if (n) dbg('eşit olmayan çift kanatlı kapı ' + n); }
    // pencere katmanına çizilmiş iç boşluklar: asansöre bakan açıklık asansör kapısı, tesisat şaftına koridordan açılan dar açıklık şaft kapağıdır;
    // ıslak hacimden hava boşluğuna açılan dar pencere havalandırma penceresidir (yükseklik varsayılanı 0,50 m)
    { const say = { asn: 0, kapak: 0, hav: 0 }; const turu = r => { const n = norm(r.autoName || ''); return r.boslukTur === 'asansor' || (/ASANSOR/.test(n) && !/MAK(?!INE ?DAIRESIZ)/.test(n)) ? 'asansor' : /(ELEKTRIK|TELEKOM|TESISAT|MEKANIK|DOGALGAZ|YANGIN|SU|KABLO|ELK\.?|ZAYIF AKIM) ?SAFT/.test(n) ? 'tesisat' : r.boslukTur ? 'bosluk' : 'ic'; };
      for (let i = windows.length - 1; i >= 0; i--) { const w = windows[i]; if (w.code || !w.mid || !w.rooms || w.rooms.length < 2) continue; const T = w.rooms.map(k => roomByKey[k]).filter(Boolean).map(turu); const ic = T.filter(t => t === 'ic').length;
        // ölçüsü yazılmış olanda (120/250, 50/50) yalnız türü değişir, yazılan ölçü kalır
        if (w.h && !(ic && w.w <= 1.6 && ((T.includes('asansor') && w.w >= 0.7 && w.h >= 1.9) || (T.includes('tesisat') && w.w >= 0.35 && w.w <= 1.3)))) continue; const olcu = w.h ? { h: w.h, label: w.label } : {};
        if (T.includes('asansor') && ic && w.w >= 0.7 && w.w <= 1.6) { windows.splice(i, 1);
          if (!w.h) { const L = olculer.filter(q => q.h >= 1.9 && q.h <= 2.6 && q.w - w.w > -0.1 && q.w - w.w < 0.26 && Math.hypot(q.p.x - w.mid.x, q.p.y - w.mid.y) < 0.9).sort((p, q) => Math.hypot(p.p.x - w.mid.x, p.p.y - w.mid.y) - Math.hypot(q.p.x - w.mid.x, q.p.y - w.mid.y))[0]; if (L) { w.w = L.w; olcu.h = L.h; olcu.label = Math.round(L.w * 100) + '/' + Math.round(L.h * 100); } } // kabin kapısı 1,00 m çizilir, duvardaki boşluk 1,20 m yazılır
          doors.push({ w: w.w, mid: w.mid, layer: w.layer, src: 'pencere katmanı', noArc: true, tahmin: true, rooms: w.rooms, asansor: true, not: 'asansör kapısı', ...olcu }); say.asn++; }
        else if (T.includes('tesisat') && ic && w.w >= 0.35 && w.w <= 1.3) { windows.splice(i, 1); doors.push({ w: w.w, mid: w.mid, layer: w.layer, src: 'pencere katmanı', noArc: true, tahmin: true, rooms: w.rooms, not: 'şaft kapağı', kapak: true, ...olcu }); say.kapak++; }
        else if (T.includes('bosluk') && ic && w.w <= 0.6) { w.hVars = 0.5; say.hav++; }
        else if (ic === 2 && w.w >= 2.4 && !w.rooms.some(k => { const r = roomByKey[k]; return !r || /BALKON|TERAS|VERANDA|BAHCE|LOCA|KIS BAHCESI/.test(norm(r.autoName || '')) || (r.tahmin && r.tahmin.tur === 'balkon'); })) { w.sill = 0; w.icBolme = true; say.bolme = (say.bolme || 0) + 1; } } // iki oda arasındaki ölçüsü yazılmamış geniş doğrama yerden tavana cam bölmedir: denizliği yoktur
      if (say.asn + say.kapak + say.hav + (say.bolme || 0)) dbg('iç boşluk ' + JSON.stringify(say)); }
    // etiketli doğramanın (ör. P3 285/220) içindeki açılır kanat ayrı kapı değildir: aynı boşluk iki kez düşülmesin
    { const PW = windows.filter(w => w.code && w.mid && w.w >= 0.5); let n = 0;
      if (PW.length) for (let i = doors.length - 1; i >= 0; i--) { const d = doors[i]; if (d.code || !d.mid || d.gecis) continue; if (PW.some(w => d.w < w.w - 0.05 && Math.hypot(w.mid.x - d.mid.x, w.mid.y - d.mid.y) <= w.w / 2 + 0.15 && (d.rooms || []).some(k => (w.rooms || []).includes(k)))) { doors.splice(i, 1); n++; } }
      if (n) dbg('doğrama içindeki kanat ' + n); }
    // kapı yayının ısırdığı oda ve sahanlık: kanadın süpürdüğü yer de döşemedir
    { let n = 0; for (const r of rooms) { const N = yayGeriAl(r.pts); if (!N) continue; const A = Math.abs(polyArea(N)), v = ozAlan(r); if (v && Math.abs(A - v) > Math.abs(r.area - v) + 0.02 * v) continue; r.pts = polyArea(N) < 0 ? N.slice().reverse() : N; r.area = A; r.perim = polyLen(N, true); r.bbox = bbox(N); n++; } if (n) dbg('kapı yayının ısırdığı oda ' + n); }
    // iki şaftın arasındaki boşluk geçiş değildir: oradan kimse geçmez, duvardaki kolon ya da tesisat yeridir
    { let n = 0; for (let i = doors.length - 1; i >= 0; i--) { const d = doors[i]; if (!d.gecis || (d.rooms || []).length !== 2) continue; if (d.rooms.every(k => { const r = roomByKey[k]; return r && r.boslukTur; })) { doors.splice(i, 1); n++; } } if (n) dbg('iki şaft arasındaki boşluk ' + n); }
    // seksiyonel kapı, kepenk: kanadı ve yayı çizilmez, yalnız yazısı vardır; iki kolonun ya da duvar ucunun arasındaki kenar boydan boya kapıdır
    { const wq = getWallQuery(), GK = /SEKSIYONEL|SEKSIYONAL|SARMAL KAPI|(OTOMATIK|SARMA|MOTORLU|CELIK) KEPENK|^KEPENK|(OTOPARK|GARAJ) KAPISI|PANEL KAPI|SECTIONAL DOOR|ROLL(ER|ING)? SHUTTER|GARAGE DOOR/; let n = 0;
      if (wq) for (const t of texts) { const y = norm(String(t.text)); if (y.length > 48 || !GK.test(y)) continue; let en = null;
        for (const r of rooms) { if (t.p.x < r.bbox.x0 - 1.2 || t.p.x > r.bbox.x1 + 1.2 || t.p.y < r.bbox.y0 - 1.2 || t.p.y > r.bbox.y1 + 1.2) continue; const P = r.pts, yon = polyArea(P) > 0 ? 1 : -1; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 2 || L > 9) continue; const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, v = (t.p.x - a.x) * ux + (t.p.y - a.y) * uy, u = Math.abs((t.p.x - a.x) * -uy + (t.p.y - a.y) * ux); if (v < 0 || v > L || u > 1.2 || (en && u >= en.u)) continue; en = { r, a, b, L, ux, uy, u, nx: uy * yon, ny: -ux * yon }; } }
        if (!en) continue; const m = { x: (en.a.x + en.b.x) / 2, y: (en.a.y + en.b.y) / 2 }, es = doors.concat(windows).find(o => o.mid && o.w >= 1.8 && Math.hypot(o.mid.x - m.x, o.mid.y - m.y) < en.L / 2 + 0.3 && Math.abs((o.mid.x - m.x) * en.nx + (o.mid.y - m.y) * en.ny) < 0.6); if (es) { if (doors.includes(es)) es.garaj = true; continue; }
        // kenarın arkasında boydan boya ikinci bir duvar yüzü varsa orası dolu duvardır, kapının yeri bilinmez
        let dolu = 0; const N = 12; for (let k = 0; k < N; k++) { const q = { x: en.a.x + (en.b.x - en.a.x) * (k + 0.5) / N, y: en.a.y + (en.b.y - en.a.y) * (k + 0.5) / N }; if (wq(q.x - 0.5, q.y - 0.5, q.x + 0.5, q.y + 0.5).some(s => { const l = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y); if (l < 0.3 || Math.abs((s.b.x - s.a.x) * en.uy - (s.b.y - s.a.y) * en.ux) / l > 0.05) return false; const d = (s.a.x - q.x) * en.nx + (s.a.y - q.y) * en.ny, a0 = (s.a.x - q.x) * en.ux + (s.a.y - q.y) * en.uy, a1 = (s.b.x - q.x) * en.ux + (s.b.y - q.y) * en.uy; return d > 0.07 && d < 0.46 && Math.min(a0, a1) < 0 && Math.max(a0, a1) > 0; })) dolu++; } if (dolu > N / 2) continue;
        const o = y.match(/(\d{2,3}([.,]\d+)?) ?[X\/] ?(\d{2,3}([.,]\d+)?)/), w = o && +o[1] >= 180 && +o[1] / 100 <= en.L + 0.1 ? +o[1] / 100 : +en.L.toFixed(3), h = o && +o[3] >= 180 ? +o[3] / 100 : 2.5;
        doors.push({ w, h, hVarsayim: !(o && +o[3] >= 180), mid: m, layer: t.layer, src: 'kapı yazısı', noArc: true, tahmin: true, garaj: true, rooms: [en.r.key], not: 'çizimdeki kapı yazısından' + (o ? '' : ' (yüksekliği yazmıyor, 2,50 m alındı)') }); n++; }
      if (n) dbg('garaj kapısı ' + n); }
    // "500/500", "400/450": kanadı çizilmemiş büyük kapı. Yazının yanındaki oda kenarında, iki sövesinin arası yazılan en kadardır
    { let n = 0; const B = olculer.filter(q => q.w >= 2.2 && q.w <= 8 && q.h >= 2.3 && q.h <= 8 && (q.w > 4 || q.h > 3.2)); if (B.length) { const SV = []; for (const p of prims) { const ro = roleOf(p.layer); if ((ro !== 'door' && ro !== 'window') || (p.t !== 'seg' && p.t !== 'poly')) continue; const P = p.t === 'seg' ? [p.a, p.b] : p.closed ? p.pts.concat([p.pts[0]]) : p.pts; for (let i = 0; i + 1 < P.length; i++) { const l = Math.hypot(P[i + 1].x - P[i].x, P[i + 1].y - P[i].y); if (l >= 0.02 && l <= 0.5) SV.push({ cam: ro === 'window', x: (P[i].x + P[i + 1].x) / 2, y: (P[i].y + P[i + 1].y) / 2, ux: (P[i + 1].x - P[i].x) / l, uy: (P[i + 1].y - P[i].y) / l }); } }
      for (const q of B) { let en = null; for (const { r } of nearRooms(q.p, 1.6)) { if (r.boslukTur) continue; const P = r.pts, yon = polyArea(P) > 0 ? 1 : -1; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 0.5 * q.w) continue; const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, v = (q.p.x - a.x) * ux + (q.p.y - a.y) * uy, u = Math.abs((q.p.x - a.x) * -uy + (q.p.y - a.y) * ux); if (v < -0.5 * q.w || v > L + 0.5 * q.w || u > 1.6 || (en && u >= en.u)) continue; en = { r, a, ux, uy, u, v, nx: uy * yon, ny: -ux * yon }; } }
        if (!en) continue; const T = SV.map(z => ({ t: (z.x - en.a.x) * en.ux + (z.y - en.a.y) * en.uy, d: (z.x - en.a.x) * en.nx + (z.y - en.a.y) * en.ny, cam: z.cam, k: Math.abs(z.ux * en.ux + z.uy * en.uy) })).filter(z => z.k < 0.1 && z.d > -0.3 && z.d < 0.6 && Math.abs(z.t - en.v) < q.w); let o = null; for (const x of T) for (const y of T) { const w = y.t - x.t; if (Math.abs(w - q.w) > 0.12) continue; const c = (x.t + y.t) / 2, f = Math.abs(c - en.v) + 3 * Math.abs(w - q.w); if (Math.abs(c - en.v) < q.w * 0.6 && (!o || f < o.f)) o = { f, c, cam: x.cam || y.cam }; }
        if (!o) continue; const mid = { x: en.a.x + en.ux * o.c + en.nx * 0.05, y: en.a.y + en.uy * o.c + en.ny * 0.05 }; if (doors.some(d => d.mid && !d.gecis && d.w >= 1.8 && Math.hypot(d.mid.x - mid.x, d.mid.y - mid.y) < 1)) continue;
        // söveleri pencere katmanındaysa ve yazısı kapı katmanında değilse kapı değil, o boyda penceredir; çizginin öbür yanındaki tek sayı ("10") denizlik yüksekliğidir
        if (o.cam && roleOf(q.layer) !== 'door') { let sill = null, su = 0.8; for (const t of texts) { const k = /^\d{1,3}$/.test(String(t.text).trim()) ? +t.text : -1; if (k < 0 || k > 150) continue; const e = Math.hypot(t.p.x - q.p.x, t.p.y - q.p.y); if (e >= su || ((t.p.x - mid.x) * en.nx + (t.p.y - mid.y) * en.ny) * ((q.p.x - mid.x) * en.nx + (q.p.y - mid.y) * en.ny) > 0) continue; su = e; sill = k / 100; }
          const K = windows.filter(z => z.mid && Math.abs((z.mid.x - mid.x) * en.ux + (z.mid.y - mid.y) * en.uy) < 0.4 && Math.abs((z.mid.x - mid.x) * en.nx + (z.mid.y - mid.y) * en.ny) < 0.5 && Math.abs(z.w - q.w) < 0.4 && !z.code); let z = K[0]; if (z && z.h && z.h >= q.h - 0.1) continue; if (!z) windows.push(z = { mid, layer: 'yazı', src: 'pencere yazısı', tahmin: true, rooms: [en.r.key] }); z.w = q.w; z.h = q.h; z.label = Math.round(q.w * 100) + '/' + Math.round(q.h * 100); if (sill != null) z.sill = sill; delete z.hVars; n++; continue; }
        for (let i = windows.length - 1; i >= 0; i--) { const z = windows[i]; if (z.mid && !z.label && !z.code && Math.abs((z.mid.x - mid.x) * en.ux + (z.mid.y - mid.y) * en.uy) < q.w / 2 && Math.abs((z.mid.x - mid.x) * en.nx + (z.mid.y - mid.y) * en.ny) < 0.5) windows.splice(i, 1); }
        // büyük kapının içindeki geçit kapısı ayrı boşluk değildir: aynı boşluk iki kez düşülmesin, notta kalır
        let ic = null; for (let i = doors.length - 1; i >= 0; i--) { const z = doors[i]; if (!z.mid || z.gecis || z.w > 1.3) continue; if (Math.abs((z.mid.x - mid.x) * en.ux + (z.mid.y - mid.y) * en.uy) + z.w / 2 < q.w / 2 + 0.15 && Math.abs((z.mid.x - mid.x) * en.nx + (z.mid.y - mid.y) * en.ny) < 0.5) { ic = z; doors.splice(i, 1); } }
        doors.push({ w: q.w, h: q.h, label: Math.round(q.w * 100) + '/' + Math.round(q.h * 100), mid, layer: 'yazı', src: 'kapı yazısı', noArc: true, tahmin: true, garaj: true, rooms: [en.r.key], not: 'yazılı büyük kapı' + (ic ? ', içinde ' + Math.round(ic.w * 100) + (ic.h ? '/' + Math.round(ic.h * 100) : '') + ' geçit kapısı' : '') }); n++; } } if (n) dbg('yazılı büyük kapı ' + n); }
    // dış merdivenin basamakları arasında kalan yüzey balkon değildir: kapısı yoktur, basamak çizgileri içinden geçer
    { const BS = prims.filter(p => (p.t === 'seg' || p.t === 'poly') && roleOf(p.layer) === 'stair').flatMap(p => p.t === 'seg' ? [[p.a, p.b]] : p.pts.slice(1).map((q, i) => [p.pts[i], q])).filter(([a, b]) => { const L = Math.hypot(b.x - a.x, b.y - a.y); return L >= 0.8 && L <= 6; }), sil = new Set();
      for (const r of rooms) { if (!r._adsiz || !r.tahmin || r.tahmin.tur !== 'balkon' || r.disTur === 'giris' || r.drawnArea > 0 || r.area > 15 || doors.some(d => (d.rooms || []).includes(r.key))) continue; const L = []; for (const [a, b] of BS) { if (Math.max(a.x, b.x) < r.bbox.x0 || Math.min(a.x, b.x) > r.bbox.x1 || Math.max(a.y, b.y) < r.bbox.y0 || Math.min(a.y, b.y) > r.bbox.y1) continue; let ic = 0; for (let k = 1; k < 20; k++) { const q = { x: a.x + (b.x - a.x) * k / 20, y: a.y + (b.y - a.y) * k / 20 }; if (inPoly(q, r.pts) && distToBoundary(q, r.pts) > 0.03) ic++; } const l = Math.hypot(b.x - a.x, b.y - a.y); if (ic / 20 * l >= 0.6) L.push({ yon: Math.abs((b.x - a.x) / l), o: -(b.y - a.y) / l * a.x + (b.x - a.x) / l * a.y }); }
        const g = new Set(L.filter(q => Math.abs(q.yon - L[0].yon) < 0.05).map(q => Math.round(Math.abs(q.o) * 10))); if (g.size >= 4) sil.add(r.key); }
      if (sil.size) { for (let i = rooms.length - 1; i >= 0; i--) if (sil.has(rooms[i].key)) { delete roomByKey[rooms[i].key]; rooms.splice(i, 1); } for (const o of doors.concat(windows)) if (o.rooms) o.rooms = o.rooms.filter(k => !sil.has(k)); dbg('dış merdivenin basamakları, balkon değil ' + sil.size); } }
    // yalnız lavabodan (LVB, el yıkama) girilen, adı yazılmamış küçük yer depo değil WC'dir
    { let n = 0; for (const r of rooms) { if (!r._adsiz || !r.tahmin || r.tahmin.tur !== 'depo' || !(r.area >= 0.8 && r.area <= 3)) continue; const K = doors.filter(d => !d.gecis && (d.rooms || []).includes(r.key)); if (K.length !== 1) continue; const o = K[0].rooms.map(k => roomByKey[k]).find(q => q && q !== r); if (!o || o._adsiz || !/^(LVB|LAVABO|EL YIKAMA|WC ON|WC HOL|TUVALET ON|LAV\.)/.test(norm(o.autoName || '').trim())) continue;
        r.tahmin = Object.assign({}, r.tahmin, { tur: 'islak', ad: 'WC', guven: 0.8, kanit: ['kapısı yalnız lavaboya açılıyor'] }); r._ad = r._ham = r.autoName = 'WC (tahmin)'; r._lbl = 'WC'; n++; } if (n) dbg('lavabodan girilen WC ' + n); }
    // balkona binadan çıkılır. Adı yazılmamış dış sahanlık: rüzgarlığa ya da fotoselli kapıya açılıyorsa, önünde basamak ya da rampa varsa bina girişidir; içeriden kapısı, penceresi olmayan yer balkon değildir
    { const say = { giris: 0, yok: 0 }, GRS = /FOTOSEL|OTOMATIK KA(YAR|PI)|OTOMATIK CAM|DONER KAPI|BINA GIRIS|ANA GIRIS|AUTOMATIC DOOR|MAIN ENTRANCE|PUERTA AUTOMATICA/, BSM = prims.filter(p => (p.t === 'seg' || p.t === 'poly') && roleOf(p.layer) === 'stair'), sil = new Set(), uzk = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
      for (const r of rooms) { if (!r._adsiz && !(r.tahmin && /tahmin/i.test(r.autoName || ''))) continue; if (!r.tahmin || r.tahmin.tur !== 'balkon' || r.disTur === 'giris') continue; const b = r.bbox; if (texts.some(t => t.p.x > b.x0 && t.p.x < b.x1 && t.p.y > b.y0 && t.p.y < b.y1 && /BALKON|TERAS|VERANDA|LOCA|LOGIA/.test(norm(t.text)) && inPoly(t.p, r.pts))) continue; const kap = doors.filter(d => d.mid && ((d.rooms || []).includes(r.key) || distToBoundary(d.mid, r.pts) < 0.5)), pen = windows.filter(w => w.mid && ((w.rooms || []).includes(r.key) || (w.w >= 0.6 && distToBoundary(w.mid, r.pts) < 0.5)));
        const yakinY = texts.filter(t => t.p.x > b.x0 - 2.5 && t.p.x < b.x1 + 2.5 && t.p.y > b.y0 - 2.5 && t.p.y < b.y1 + 2.5), ruz = kap.some(d => (d.rooms || []).some(k => k !== r.key && roomByKey[k] && /RUZGARLIK|VESTIBUL/.test(norm(roomByKey[k].autoName || '')))), foto = yakinY.some(t => GRS.test(norm(t.text)) && (kap.some(d => uzk(d.mid, t.p) < 2.5) || inPoly(t.p, r.pts) || distToBoundary(t.p, r.pts) < 0.6));
        const rampa = yakinY.some(t => /(^|[^A-Z])RAMPA|RAMP([^A-Z]|$)/.test(norm(t.text)) && distToBoundary(t.p, r.pts) < 2.5), bas = BSM.filter(p => { const P = p.t === 'seg' ? [p.a, p.b] : p.pts; if (P.length !== 2 || uzk(P[0], P[1]) < 0.9) return false; const m = { x: (P[0].x + P[1].x) / 2, y: (P[0].y + P[1].y) / 2 }; return m.x > b.x0 - 1.3 && m.x < b.x1 + 1.3 && m.y > b.y0 - 1.3 && m.y < b.y1 + 1.3 && !inPoly(m, r.pts) && distToBoundary(m, r.pts) < 1.3 && !rooms.some(o => o !== r && !(o.tahmin && o.tahmin.tur === 'balkon') && m.x > o.bbox.x0 && m.x < o.bbox.x1 && m.y > o.bbox.y0 && m.y < o.bbox.y1 && inPoly(m, o.pts)); }).length >= 2; // binanın içindeki merdivenin basamakları değil
        const neden = ruz ? 'rüzgarlığın kapısı buraya açılıyor' : foto ? 'fotoselli giriş kapısı buraya açılıyor' : (kap.length || !pen.length) && (rampa || bas) ? (rampa ? 'rampa' : 'basamak') + ' buraya çıkıyor' : '';
        if (neden) { r.disTur = 'giris'; r._ad = r._ham = r.autoName = 'Bina girişi'; r._lbl = 'Bina girişi'; r.tahmin = Object.assign({}, r.tahmin, { guven: 0.9, kanit: [neden] }); r.note = 'oda yazısı yok; ' + neden + ', bina girişi sayıldı'; say.giris++; } else if (!kap.length && !pen.length) { say.yok++; if (typeof process !== 'undefined' && process.env && process.env.MBALK) console.log('BALKYOK', r.key, r.area.toFixed(2), r.src, r.tahmin.guven, r.tahmin.kanit.join('; ')); sil.add(r.key); } }
      if (sil.size) { for (let i = rooms.length - 1; i >= 0; i--) if (sil.has(rooms[i].key)) { delete roomByKey[rooms[i].key]; rooms.splice(i, 1); } dbg('içinden çıkılamayan balkon, oda sayılmadı ' + sil.size); } if (say.giris) dbg('bina girişi ' + say.giris); }
    // iki kolonun arasında, camın geri çekilmesiyle kalan dar şerit şaft değil vitrin önüdür: 3 boyutluda camın önünü kapatmaz
    { let n = 0; for (const r of rooms) { if (!r.tahmin || r.tahmin.tur !== 'saft' || r.drawnArea > 0) continue; const b = r.bbox, X = b.x1 - b.x0, Y = b.y1 - b.y0, l = Math.max(X, Y), e = Math.min(X, Y); if (l < 2 || e > 0.8 || r.area < 0.85 * l * e) continue; const c = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }; if (windows.some(w => w.mid && w.w >= 0.8 * l && w.w <= 1.1 * l && Math.abs(w.mid.x - c.x) < (X > Y ? 0.2 : e / 2 + 0.1) && Math.abs(w.mid.y - c.y) < (X > Y ? e / 2 + 0.1 : 0.2))) { r.vitrin = true; n++; } } if (n) dbg('vitrin önü ' + n); }
    { let n = 0; for (const g of rooms) if (g.disTur === 'giris') for (const o of rooms) if (o !== g && o.plan === g.plan && /RUZGARLIK|VESTIBUL/.test(norm(o.autoName || '')) && (o.area || 0) < 40) { const N = girisSar(g.pts, o.pts, rooms.filter(q => q !== g && q !== o).map(q => q.pts)); if (!N) continue; g.pts = N; g.area = Math.abs(polyArea(N)); g.perim = polyLen(N, true); g.bbox = bbox(N); g.ip = interiorPoint(N); n++; } if (n) dbg('rüzgarlığı saran giriş ' + n); }
    { const L = ruzgarlikCam(rooms, doors, windows, prims, roleOf, texts); if (L.length) { windows.push(...L); dbg('duvarı cam olan kenar ' + L.length); } }
    { const L = camKenari(rooms, doors, windows, prims, roleOf, olculer, closureSrc && closureSrc.thr, texts); if (L.length) dbg('duvar çizgisi olmayan cam kenar ' + L.length); }
    // balkon kapıları: "P1 220/250", "SK2 150/210" gibi etiketli cam doğrama çoğu projede pencere katmanındadır; balkona ondan çıkılır, kapı sayılmalıdır
    { const say = { ters: 0, yerine: 0, cift: 0, kapi: 0 }, balkonMu = r => !!r && r.disTur !== 'giris' && ((r.tahmin && r.tahmin.tur === 'balkon') || /BALKON|TERAS|VERANDA|LOGIA|LOJYA/.test(norm(r.autoName || ''))), uzk = (p, q) => Math.hypot(p.x - q.x, p.y - q.y), R2 = o => (o.rooms || []).map(k => roomByKey[k]).filter(Boolean);
      const odaN = p => { let e = null; for (const r of rooms) if (p.x > r.bbox.x0 && p.x < r.bbox.x1 && p.y > r.bbox.y0 && p.y < r.bbox.y1 && (!e || r.area < e.area) && inPoly(p, r.pts)) e = r; return e; }, yanlar = o => { const m = o.mid, d = o.depth / 2 + 0.12; return [odaN({ x: m.x - o.uy * d, y: m.y + o.ux * d }), odaN({ x: m.x + o.uy * d, y: m.y - o.ux * d })]; };
      // üst üste yazılmış ölçü ters okunmuşsa (250 üstte, 220 altta) çizilen en hangisini tutuyorsa en odur
      for (const w of windows) if (w.wDrawn && w.h && w.w >= 1.5 && Math.abs(w.wDrawn - w.h) < 0.06 && Math.abs(w.w - w.wDrawn) > 0.1) { const t = w.w; w.w = w.h; w.h = t; w.label = String(w.code || '') + ' ' + Math.round(w.w * 100) + '/' + Math.round(w.h * 100); delete w.wDrawn; say.ters++; }
      // tek yanı okunmuş etiket: yanındaki, eni tutan duvar boşluğuna yerleştirilir
      for (const arr of [windows, doors]) for (let i = arr.length - 1; i >= 0; i--) { const w = arr[i]; if (w.src !== 'etiket' || (w.rooms || []).length > 1 || !w.mid) continue;
        // dış duvardaki pencerenin öbür yanında oda olmaz: tek odası eksiklik değildir, iç duvardaki başka bir boşluğa taşınmaz
        if (arr === windows) { const r = roomByKey[(w.rooms || [])[0]]; if (r && r.pts) { const yon = polyArea(r.pts) > 0 ? 1 : -1, E = []; for (let k = 0; k < r.pts.length; k++) { const a = r.pts[k], b = r.pts[(k + 1) % r.pts.length], L = uzk(a, b), d = distSeg(w.mid, a, b); if (L > 0.3) E.push({ a, b, L, d }); }
          E.sort((x, y) => x.d - y.d); if (E.length && E[0].d < 0.5 && E.every(e => { if (e.d > E[0].d + 0.3) return true; const ux = (e.b.x - e.a.x) / e.L, uy = (e.b.y - e.a.y) / e.L, t = Math.max(0, Math.min(e.L, (w.mid.x - e.a.x) * ux + (w.mid.y - e.a.y) * uy)), m = { x: e.a.x + ux * t, y: e.a.y + uy * t }; return [0.12, 0.2, 0.3, 0.42, 0.55].every(dd => { const z = odaN({ x: m.x + uy * yon * dd, y: m.y - ux * yon * dd }); return !z || z === r; }); })) continue; } }
        let en = null; for (const o of ACIK) { const d = uzk(o.mid, w.mid); if (d > 1.9 || !(Math.abs(o.w - w.w) < 0.16 || (w.h && arr === windows && Math.abs(o.w - w.h) < 0.1))) continue; const [p, q] = yanlar(o); if (!p || !q || p === q || !(w.rooms || []).some(k => k === p.key || k === q.key)) continue; if (!en || d < en.d) en = { o, d, p, q }; }
        // açıklık listesinde yoksa: odanın o yandaki kenarında, iki yüzünde de duvar çizgisi olmayan, karşısı başka odaya bakan boşluk
        if (!en) { const wq = getWallQuery(), r = roomByKey[(w.rooms || [])[0]]; if (wq && r) { const bos = q => !wq(q.x - 0.04, q.y - 0.04, q.x + 0.04, q.y + 0.04).some(s => distSeg(q, s.a, s.b) < 0.03), yon = polyArea(r.pts) > 0 ? 1 : -1;
          for (let k = 0; k < r.pts.length; k++) { const a = r.pts[k], b = r.pts[(k + 1) % r.pts.length], L = uzk(a, b); if (L < 0.8 || distSeg(w.mid, a, b) > 1.6) continue; const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, nx = uy * yon, ny = -ux * yon; let bas = -1; const N = Math.ceil(L / 0.05);
            for (let t = 0; t <= N + 1; t++) { const q = { x: a.x + ux * Math.min(L, t * 0.05), y: a.y + uy * Math.min(L, t * 0.05) }; let es = null; if (t <= N && bos(q)) for (const dd of [0.12, 0.2, 0.3, 0.42]) { es = odaN({ x: q.x + nx * dd, y: q.y + ny * dd }); if (es && es !== r) break; es = null; } if (es) { if (bas < 0) bas = t; continue; }
              if (bas >= 0) { const s0 = bas * 0.05, s1 = Math.min(L, (t - 1) * 0.05), g = s1 - s0, m = { x: a.x + ux * (s0 + s1) / 2, y: a.y + uy * (s0 + s1) / 2 }; bas = -1; if (!(Math.abs(g - w.w) < 0.2 || (w.h && arr === windows && Math.abs(g - w.h) < 0.12))) continue; let q2 = null, der = 0.15; for (const dd of [0.08, 0.12, 0.2, 0.3, 0.42]) { const z = odaN({ x: m.x + nx * dd, y: m.y + ny * dd }); if (z && z !== r) { q2 = z; der = dd; break; } } if (!q2) continue; const d = uzk(m, w.mid); if (d < 1.9 && (!en || d < en.d)) { const h = g / 2, D = Math.max(0.08, der), Q = [[-h, 0], [h, 0], [h, D], [-h, D]].map(([u, v]) => ({ x: m.x + ux * u + nx * v, y: m.y + uy * u + ny * v })); en = { o: { mid: { x: m.x + nx * D / 2, y: m.y + ny * D / 2 }, w: +g.toFixed(2), quad: Q }, d, p: r, q: q2 }; } } } } } }
        if (!en) { // iki yanı oda olan boşluk bulunamadı (dış duvar): açıklık yazının durduğu yerde kalmaz, duvardaki yerine oturur
          if (!w._L) continue; const y = etiketYeri(w._L), yan = [{ mid: y }]; if (y === w._L.p) continue; const es = windows.concat(doors).find(x => x !== w && !x.code && !x.gecis && x.mid && uzk(x.mid, y) < Math.max(0.35, 0.3 * w.w) && Math.abs(x.w - w.w) < 0.6); if (es) { es.h = es.h || w.h; es.code = w.code; es.label = w.label; if (es.sill === undefined) es.sill = w.sill; arr.splice(i, 1); say.cift++; continue; }
          assignOpenings(yan, 0.45); w.mid = y; const rk = yan[0].rooms.map(k => roomByKey[k]).sort((a, b) => distToBoundary(y, a.pts) - distToBoundary(y, b.pts)).slice(0, 2).map(r => r.key); if (rk.length) w.rooms = rk; say.oturan = (say.oturan || 0) + 1; continue; }
        const var1 = doors.concat(windows).find(x => x !== w && x.mid && uzk(x.mid, en.o.mid) < Math.max(0.35, 0.3 * en.o.w)); if (var1) { if (!var1.code) { var1.h = var1.h || w.h; var1.code = w.code; var1.label = w.label; if (var1.sill === undefined) var1.sill = w.sill; } arr.splice(i, 1); say.cift++; continue; }
        if (Math.abs(en.o.w - w.w) >= 0.16 && w.h) { const t = w.w; w.w = w.h; w.h = t; w.label = String(w.code || '') + ' ' + Math.round(w.w * 100) + '/' + Math.round(w.h * 100); } w.mid = { x: en.o.mid.x, y: en.o.mid.y }; w.rooms = [en.p.key, en.q.key]; w.src = 'boşluk'; w.tahmin = true; if (en.o.quad) w.esik = en.o.quad.map(q => ({ x: q.x, y: q.y })); say.yerine++; }
      for (const o of doors) delete o._L; for (const o of windows) delete o._L;
      // aynı boşluk hem etiketli kapı hem çizgiden pencere okunmuş: etiketli olan kalır, yeri çizgiden alınır
      for (const d of doors) { if (d.src !== 'etiket' || (d.rooms || []).length !== 2) continue; const j = windows.findIndex(w => !w.code && w.mid && (w.rooms || []).length === 2 && w.rooms.every(k => d.rooms.includes(k)) && Math.abs(w.w - d.w) <= 0.2 * d.w + 0.05 && uzk(w.mid, d.mid) < 0.6 * d.w + 0.2); if (j < 0) continue; d.mid = windows[j].mid; d.lines = windows[j].lines; windows.splice(j, 1); say.cift++; }
      const kapili = new Set(); for (const d of doors) for (const k of d.rooms || []) kapili.add(k); const sira = windows.filter(w => { const r = R2(w); return r.length === 2 && balkonMu(r[0]) !== balkonMu(r[1]); }).sort((a, b) => (b.h || 0) - (a.h || 0) || b.w - a.w);
      for (const w of sira) { const r = R2(w), b = balkonMu(r[0]) ? r[0] : r[1]; const boy = w.h >= 2 && !(w.sill > 0.3) && w.w >= 0.6; if (!boy && !(!w.h && w.w >= 0.65 && !kapili.has(b.key))) continue; windows.splice(windows.indexOf(w), 1); const o = ACIK.find(o => uzk(o.mid, w.mid) < 0.35 && Math.abs(o.w - w.w) < 0.35); const d = Object.assign({}, w, { noArc: true, balkonKapisi: true, not: boy ? 'balkon kapısı (cam doğrama)' : 'balkona başka çıkış yok; cam doğrama balkon kapısı sayıldı', tahmin: !boy || w.tahmin }); if (!d.esik && o && o.quad) d.esik = o.quad.map(q => ({ x: q.x, y: q.y })); delete d.sill; doors.push(d); kapili.add(b.key); say.kapi++; }
      // aynı kodlu ve aynı ölçülü doğrama (P1 200/240) başka katta balkon kapısıysa zeminde de bahçeye, terasa çıkan kapıdır: denizliği yoktur
      { const BK = new Set(doors.filter(d => d.balkonKapisi && d.code && d.h >= 2.1).map(d => d.code + '|' + d.w.toFixed(2) + '|' + d.h.toFixed(2))); if (BK.size) for (let i = windows.length - 1; i >= 0; i--) { const w = windows[i]; if (!w.code || !(w.h >= 2.1) || w.sill > 0.3 || (w.rooms || []).length !== 1 || !BK.has(w.code + '|' + w.w.toFixed(2) + '|' + w.h.toFixed(2))) continue; windows.splice(i, 1); const d = Object.assign({}, w, { noArc: true, balkonKapisi: true, not: 'dışarı açılan cam kapı (öteki katlarda aynı doğrama balkon kapısı)' }); delete d.sill; doors.push(d); say.dis = (say.dis || 0) + 1; } }
      // iki balkonun arasındaki bölme pencere değildir: etiketi, ölçüsü yazılmamış boşluktan pencere sayılmaz
      for (let i = windows.length - 1; i >= 0; i--) { const w = windows[i], r = R2(w); if (!w.code && !w.label && !w.h && w.src === 'boşluk' && r.length === 2 && r.every(balkonMu)) { windows.splice(i, 1); say.bolme = (say.bolme || 0) + 1; } }
      // bina giriş kapısı: tek yanı okunmuş kapının önünde giriş sahanlığı varsa kapı ikisini bağlar
      for (const d of doors) { if (!d.mid || d.gecis || (d.rooms || []).length !== 1) continue; const g = rooms.find(r => r.disTur === 'giris' && r.key !== d.rooms[0] && (inPoly(d.mid, r.pts) || distToBoundary(d.mid, r.pts) < 0.9)); if (g) { d.rooms.push(g.key); d.anaGiris = true; } }
      // balkon kapısının açılır kanadı ayrı kapı değildir; aynı yere iki kez yazılmış etiket ve aynı noktadaki ikinci blok bir kapıdır
      for (let i = doors.length - 1; i >= 0; i--) { const d = doors[i]; if (!d.mid || d.gecis || d.balkonKapisi) continue; const ort = q => (d.rooms || []).some(k => (q.rooms || []).includes(k));
        if ((!d.code && doors.some(q => q !== d && q.balkonKapisi && d.w < q.w - 0.05 && uzk(q.mid, d.mid) <= q.w / 2 + 0.15 && ort(q))) || (d.src === 'etiket' && (d.rooms || []).length < 2 && doors.some(q => q !== d && q.mid && !q.gecis && Math.abs(q.w - d.w) < 0.12 && uzk(q.mid, d.mid) < 0.8 && ort(q) && (q.src !== 'etiket' || q.rooms.length === 2))) || (!d.c && doors.some((q, j) => j < i && q.mid && uzk(q.mid, d.mid) < 0.05 && Math.abs(q.w - d.w) < 0.05))) { doors.splice(i, 1); say.kanat = (say.kanat || 0) + 1; } }
      // iki kapı aynı boşluğa bağlanmışsa uzaktaki, kendi yanındaki boş duvar açıklığına taşınır
      { const es = new Map(); ((closureSrc && closureSrc.thr) || []).forEach(t => { if (t.door && t.quad && t.quad.length >= 4) es.set(t.door, t); }); const doluMu = o => doors.some(d => d.mid && !d.gecis && (() => { const t = es.get(d); const c = t ? { x: (t.quad[0].x + t.quad[2].x) / 2, y: (t.quad[0].y + t.quad[2].y) / 2 } : d.mid; return uzk(c, o.mid) < 0.3; })()); const L = [...es.entries()].map(([d, t]) => ({ d, t, c: { x: (t.quad[0].x + t.quad[2].x) / 2, y: (t.quad[0].y + t.quad[2].y) / 2 } }));
        for (const a of L) for (const b of L) { if (a === b || uzk(a.c, b.c) > 0.12 || !a.d.mid || !b.d.mid || uzk(a.d.mid, a.c) <= uzk(b.d.mid, b.c) + 0.05 || uzk(a.d.mid, b.d.mid) < 0.3 || !doors.includes(a.d) || !doors.includes(b.d) || a.d._tas) continue; let en = null; for (const o of ACIK) { const u = uzk(o.mid, a.d.mid); if (u > 1 || Math.abs(o.w - a.d.w) > 0.16 || uzk(o.mid, a.c) < 0.3 || doluMu(o)) continue; const [p, q] = yanlar(o); if (!p || !q || p === q) continue; if (!en || u < en.u) en = { o, u, p, q }; }
          if (!en) continue; a.d._tas = true; a.d.rooms = [en.p.key, en.q.key]; a.d.esikYeni = en.o.quad.map(q => ({ x: q.x, y: q.y })); say.tasinan = (say.tasinan || 0) + 1; } }
      if (Object.values(say).some(v => v)) dbg('balkon kapıları ' + JSON.stringify(say)); }

    // --- paftalar (kat planları) ve kotlar ---
    const plans = [];
    if (rooms.length) {
      let boxes = clusterBoxes(rooms.map(r => r.bbox), 4);
      // aynı pafta çerçevesinde tek kat planı başlığı varsa birbirinden uzak oda kümeleri (fabrika holü, idari bölüm) tek plandır
      { const gr = new Map(), kal = [];
        for (const b of boxes) { const pf = GOR.pafta(b); const kt = pf ? pf.basliklar.filter(t => MEK.KATLI.test(norm(String(t.text).split('\n')[0]))) : [];
          const adlar = new Set(kt.map(t => norm(String(t.text).split('\n')[0]).trim()));
          if (!pf || adlar.size !== 1 || pf.basliklar.some(t => MEK.baslikTuru(String(t.text).split('\n')[0]) !== 'plan')) { kal.push(b); continue; }
          const o = gr.get(pf); if (!o) { gr.set(pf, b); kal.push(b); } else { o.x0 = Math.min(o.x0, b.x0); o.y0 = Math.min(o.y0, b.y0); o.x1 = Math.max(o.x1, b.x1); o.y1 = Math.max(o.y1, b.y1); o.members = o.members.concat(b.members); } }
        boxes = kal; }
      const KOT_RX = /^\s*(%%P|±|\+|-)?\s*(\d{1,4}[.,]\d{2})\s*$/;
      // "+3.97 1.KAT(1166.00)", "±0.00 Z.KAT" gibi kat adıyla yazılmış kotlar
      const KOT_AD_RX = /^\s*(%%P|±|\+|-)\s*(\d{1,2}[.,]\d{2})(\s*\(\d{3,4}[.,]\d{2}\)|\s*\([+-]?\d{1,2}[.,]\d{2}\)\s*S\.?B\.?K|\s+\S{0,8}?(KAT|ZEMIN|BODRUM|ASMA|CATI|NORMAL))/;
      const kotTexts = texts.map(t => {
        const raw = String(t.text).split('\n')[0].trim(), m = norm(raw).match(KOT_RX) || norm(raw).match(KOT_AD_RX);
        if (!m) return null;
        const kotLayer = /KOT|LEVEL|ELEV|SEVIYE/.test(norm(t.layer));
        if (!kotLayer && !m[1]) return null;
        let v = +m[2].replace(',', '.');
        if (m[1] === '-') v = -v;
        return { v, p: t.p, layer: t.layer, h: t.h || 0 };
      }).filter(Boolean);
      // denizden yükseklik (+1093,00) kat kotu değildir: çizimde ±0,00'a göre yazılmış kotlar varken atılır
      if (kotTexts.some(k => Math.abs(k.v) < 100)) for (let i = kotTexts.length - 1; i >= 0; i--) if (kotTexts[i].v >= 150) kotTexts.splice(i, 1);
      const titleTexts = texts.filter(t => /PLAN/.test(norm(t.text)) && /KAT|BODRUM|ZEMIN|ZEMİN|CATI|ÇATI|NORMAL|ASMA|OTOPARK PLAN/.test(norm(t.text)) && !/HESAP|TABLO|ALAN/.test(norm(t.text)) && !MEK.cumleMi(t.text));
      boxes.forEach((b, i) => {
        const rs = rooms.filter(r => b.members.some(m2 => m2 === r.bbox) || (r.ip.x >= b.x0 && r.ip.x <= b.x1 && r.ip.y >= b.y0 && r.ip.y <= b.y1));
        if (!rs.length) return;
        const w = b.x1 - b.x0, h = b.y1 - b.y0;
        // başlık: paftanın altında, yatayda içinde kalan "... KAT PLANI"
        let title = null, td = Infinity;
        // pafta çerçevesindeki tek kat planı başlığı (başlık planın çok altında ya da antette olabilir)
        const paf = GOR.pafta(b), pafT = paf ? paf.basliklar.filter(t => /^(plan|yangin)$/.test(MEK.baslikTuru(String(t.text).split('\n')[0]) || '') && MEK.KATLI.test(norm(String(t.text).split('\n')[0]))) : [];
        const pafAd = [...new Set(pafT.map(t => norm(String(t.text).split('\n')[0]).trim()))];
        if (pafAd.length === 1 && !paf.basliklar.some(t => /KESIT|GORUNUS|CEPHE/.test(norm(t.text)))) { title = String(pafT[0].text).split('\n')[0].trim(); td = -1; }
        const icPafta = pafT.length ? new Set(pafT) : null;
        for (const t of td < 0 ? [] : icPafta && titleTexts.some(q => icPafta.has(q)) ? titleTexts.filter(q => icPafta.has(q)) : titleTexts) {
          if (t.p.x < b.x0 - Math.max(2, w * 0.5) || t.p.x > b.x1 + Math.max(2, w * 0.5)) continue;
          // başlık çoğu çizimde planın altında, bazılarında üstünde: ikisinden yakın olan
          const dy = b.y0 - t.p.y, dyU = t.p.y - b.y1;
          const okA = dy >= -1 && dy <= Math.max(15, h * 0.6), okU = dyU >= -1 && dyU <= Math.max(8, h * 0.3);
          if (!okA && !okU) continue;
          const d = Math.min(okA ? Math.abs(dy) : Infinity, okU ? Math.abs(dyU) : Infinity) + Math.abs(t.p.x - (b.x0 + b.x1) / 2) * 0.2 + (/APLIKASYON|VAZIYET|HAFRIYAT|YANGIN/.test(norm(t.text)) ? 10 : 0);
          if (d < td) { td = d; title = String(t.text).split('\n')[0].trim(); }
        }
        // mahal numarası ön ekleri (B-, Z-, 1-)
        const pre = {};
        rs.forEach(r => { const m3 = (r.code || '').match(/^([A-Z0-9]{1,3})\s*[-.]/); if (m3) pre[m3[1]] = (pre[m3[1]] || 0) + 1; });
        const prefix = Object.keys(pre).sort((a, c) => pre[c] - pre[a])[0] || '';
        // kot: oda içindeki kot yazıları; çiftli yazımda (kaba/bitmiş) en sık değer
        const ks = kotTexts.filter(k => rs.some(r => k.p.x >= r.bbox.x0 && k.p.x <= r.bbox.x1 && k.p.y >= r.bbox.y0 && k.p.y <= r.bbox.y1 && inPoly(k.p, r.pts)));
        const freq = {}, boy = {}; // boy: kotun en büyük yazısı; sayılar eşitse büyük yazılan kattır, küçük yazılan şaft ya da merdiven notudur
        ks.forEach(k => { const key = k.v.toFixed(2); freq[key] = (freq[key] || 0) + 1; boy[key] = Math.max(boy[key] || 0, k.h); });
        const ordered = Object.keys(freq).sort((a, c) => freq[c] - freq[a] || (Math.abs(boy[c] - boy[a]) > 0.15 * Math.max(boy[c], boy[a]) ? boy[c] - boy[a] : 0) || (+a - +c));
        let kot = ordered.length ? +ordered[0] : null, kotPair = null;
        if (kot !== null) {
          const partner = ordered.find(k2 => Math.abs(+k2 - kot) > 0.001 && Math.abs(+k2 - kot) <= 0.15 && freq[k2] >= freq[ordered[0]] * 0.5);
          if (partner) { kotPair = [Math.min(kot, +partner), Math.max(kot, +partner)]; kot = kotPair[0]; }
        }
        const kotlar = [...new Set(kotTexts.filter(k => k.p.x > b.x0 - 1.5 && k.p.x < b.x1 + 1.5 && k.p.y > b.y0 - 1.5 && k.p.y < b.y1 + 1.5).map(k => +k.v.toFixed(2)))];
        plans.push({ id: 'P' + (i + 1), title, prefix, kot, kotPair, kotlar, kotAday: ordered.map(Number), kotSay: ordered.map(k => freq[k]), blok: DUZEN.blokBul(b), ortak: /OTOPARK PLAN/.test(norm(title || '')) || DUZEN.vaziyetli(b), kotCount: ks.length, bbox: { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 }, rooms: rs.map(r => r.key) });
        rs.forEach(r => { r.plan = 'P' + (i + 1); });
      });
      // her katın planında aynen duran kot (su basman kotu gibi) o katın kotu değildir: planın başka kotu varsa o alınır
      // sahanlık kotu: aynı kot başka bir katın planında da duruyor ve bu katta tek başına başka bir kot daha yazıyorsa, kat o yazılandır (ara sahanlık iki katın planında da görünür)
      { const kk = pl => MEK.katlar(pl.title || '').join(','), bas = (pl, v) => plans.some(q => q !== pl && kk(q) && kk(q) !== kk(pl) && q.kotlar.some(w => Math.abs(w - v) < 0.011));
        for (const pl of plans) { if (pl.kot === null || !kk(pl) || pl.kotAday.length < 2 || !bas(pl, pl.kot)) continue; const i = pl.kotAday.findIndex((v, j) => pl.kotSay[j] >= pl.kotSay[0] && Math.abs(v - pl.kot) > 0.5 && !bas(pl, v)); if (i < 0) continue; dbg(`kat kotu ${pl.kot} yerine ${pl.kotAday[i]} (sahanlık kotu)`); pl.kot = pl.kotAday[i]; pl.kotPair = null; } }
      { const kk = pl => MEK.katlar(pl.title || '').join(','), say = new Map(); for (const pl of plans) if (kk(pl)) for (const v of pl.kotAday) { const k = v.toFixed(2); if (!say.has(k)) say.set(k, new Set()); say.get(k).add(kk(pl)); }
        let n = 0; for (const pl of plans) { if (pl.kot === null || pl.kotAday.length < 2) continue; const cok = v => (say.get(v.toFixed(2)) || new Set()).size; if (cok(pl.kot) < 3) continue; const o = pl.kotAday.find(v => cok(v) < 3); if (o === undefined) continue; pl.kot = o; pl.kotPair = null; n++; }
        if (n) dbg('ortak kot yerine kendi kotu alınan kat ' + n); }
      // banyo ve balkon 1-4 cm düşük yazılır; o kot daha sık geçince kat kotu sanılıyor (2,88 yerine 2,90). Kat kotları arasındaki fark 5 cm'nin katıdır: ona uyan kot alınır
      { const kat5 = v => Math.abs(v * 20 - Math.round(v * 20)) < 0.02, uyan = (pl, v) => plans.filter(o => o !== pl && o.kot !== null && Math.abs(o.kot - v) > 2 && Math.abs(o.kot - v) < 6 && kat5(o.kot - v)).length;
        const oneri = plans.map(pl => { if (pl.kot === null || uyan(pl, pl.kot)) return null; return pl.kotAday.filter(v => v - pl.kot > 0.005 && v - pl.kot < 0.045 && uyan(pl, v)).sort((a, c) => uyan(pl, c) - uyan(pl, a))[0]; });
        oneri.forEach((v, i) => { if (v != null) { dbg(`kat kotu ${plans[i].kot} yerine ${v} (ıslak hacim kotu)`); plans[i].kot = v; } }); }
      { const B = MEK.bodrumAdi(plans); if (B.length) dbg('antette zemin yazan bodrum ' + B.length); }
      // kat yüksekliği: bir üst katın kotu − bu katın kotu
      const withKot = plans.filter(pl => pl.kot !== null).sort((a, c) => a.kot - c.kot);
      const allK = [...new Set(kotTexts.map(k => +k.v.toFixed(2)))].sort((a, c) => a - c);
      withKot.forEach((pl, i) => {
        let up = withKot.slice(i + 1).find(q => q.kot - pl.kot >= 2.4 && q.kot - pl.kot <= 7);
        // üstteki paftanın kotu tipik kat aralığından çok farklıysa (çatı katı, makine dairesi) çizimde tipik aralıkta bir kot varsa o alınır
        if (up && withKot.length >= 3) {
          const gaps = withKot.slice(1).map((q, j) => q.kot - withKot[j].kot).filter(g => g >= 2.4 && g <= 7).sort((a, c) => a - c);
          const step0 = gaps.length ? gaps[Math.floor(gaps.length / 2)] : null;
          if (step0 && Math.abs(up.kot - pl.kot - step0) > 0.3) { const alt = allK.find(v => Math.abs(v - pl.kot - step0) < 0.02); if (alt !== undefined) { pl.H = +(alt - pl.kot).toFixed(2); pl.Hsrc = `kotlardan (${fmtK(pl.kot)} → ${fmtK(alt)}, üst kat)`; return; } }
        }
        if (up) { pl.H = +(up.kot - pl.kot).toFixed(2); pl.Hsrc = `kotlardan (${fmtK(pl.kot)} → ${fmtK(up.kot)}, ${up.title || 'üst kat'})`; return; }
        // en üst kat: çizimdeki (kesitlerdeki) bir sonraki kot
        const bot = pl.kotPair ? pl.kotPair[0] : pl.kot;
        const step = withKot.length >= 2 ? withKot[1].kot - withKot[0].kot : null;
        let nk = null;
        if (step) nk = allK.find(v => Math.abs(v - bot - step) < 0.02);
        if (nk === undefined || nk === null) nk = allK.find(v => v - bot >= 2.4 && v - bot <= 6);
        if (nk !== undefined && nk !== null) { pl.H = +(nk - bot).toFixed(2); pl.Hsrc = `kotlardan (${fmtK(bot)} → ${fmtK(nk)}, kesit/çatı kotu)`; }
      });
      // açık yazılmış kat yüksekliği ("KAT YÜKSEKLİĞİ = 3.20", "H=3.00")
      const hTexts = texts.map(t => { const m4 = norm(String(t.text)).match(/(KAT YUKSEKLIGI|KAT YÜKSEKLİĞİ|KAT YUK\.?|H\s*KAT)\s*[:=]?\s*(\d[.,]\d{1,2})/); return m4 ? { v: +m4[2].replace(',', '.'), p: t.p } : null; }).filter(x => x && x.v >= 2.2 && x.v <= 7);
      plans.forEach(pl => {
        const ht = hTexts.find(x => x.p.x >= pl.bbox.x0 - 5 && x.p.x <= pl.bbox.x1 + 5 && x.p.y >= pl.bbox.y0 - 20 && x.p.y <= pl.bbox.y1 + 5);
        if (ht && !pl.H) { pl.H = ht.v; pl.Hsrc = 'çizimde yazan kat yüksekliği'; }
      });
      const nm = { B: 'Bodrum kat', Z: 'Zemin kat', '1': '1. kat', '2': '2. kat', '3': '3. kat', '4': '4. kat', '5': '5. kat', A: 'Asma kat', C: 'Çatı katı', N: 'Normal kat' };
      const baslikAd = t => titleCase(t.replace(/\s*\(?(ÖLÇEK|OLCEK|ÖLÇ|Ö|O)?\s*[:.=]?\s*1\s*[/:\\]\s*\d{2,3}\)?\s*$/i, '').replace(/\s*[:=]\s*[\d.,]+\s*M[2²]\s*$/i, '').trim() || t);
      plans.forEach((pl, i) => { pl.name = pl.title ? (pl.katOku ? 'Bodrum Kat Planı' : baslikAd(pl.title)) : (nm[pl.prefix] || ('Pafta ' + (i + 1))); });
      plans.sort((a, c) => (a.kot === null ? 1e9 : a.kot) - (c.kot === null ? 1e9 : c.kot) || a.bbox.x0 - c.bbox.x0);
      // --- görünüş türü: kat planı mı, yoksa çatı planı, vaziyet, kesit, görünüş, yangın tahliye, detay, tesisat planı mı?
      // Kat planı dışındaki görünüşlerin odaları sayılmaz (aynı mekânlar kat planlarından hesaplanır).
      const odaN = rooms.length;
      try { classifyViews(); } catch (e) { asamaHatasi('görünüş türü', e); }
      if (rooms.length !== odaN) numaraVer(); // görünüş ve kesitteki adlar çıkınca "MUTFAK 1" tek kaldıysa yalnız "MUTFAK" olur
      try { ayriYapilar(); } catch (e) { asamaHatasi('ayrı yapı', e); }
      try { kopyaAyikla(); } catch (e) { asamaHatasi('kopya plan', e); }
      // çatı planı: üçgenler oda, bacalar şaft, saçak şeridi balkon değildir; çatı kendi kurallarıyla okunur, uydurma odalar silinir
      if (CAT) try { const t0 = Date.now(), C = catiBul({ prims, roleOf, texts, rooms, doors, plans, skippedViews, kesitte: p => viewTitles.length ? inSectionView(p) : false }); cati.push(...C.liste); if (C.sil.size) { odaSil(C.sil); rooms.forEach((r, i) => { r.idx = i; }); numaraVer(); }
        for (const c of C.liste) { const pl = plans.find(p => p.id === c.id); if (!pl) continue; pl.cati = true; if (!pl.rooms.length) { plans.splice(plans.indexOf(pl), 1); skippedViews.push({ id: pl.id, ad: pl.name, tur: 'cati', turAd: 'çatı planı', neden: 'çatı kurallarıyla okundu', oda: 0, bbox: pl.bbox }); } } dbg('çatı: ' + C.liste.length + ' plan, ' + C.sil.size + ' uydurma oda silindi, ' + (Date.now() - t0) + ' ms'); } catch (e) { asamaHatasi('çatı', e); }
      // planların dışında tek başına duran adsız, kapısız boşluk ayrı bir kat değildir
      { const byK = new Map(rooms.map(r => [r.key, r])), sil = new Set(); if (plans.some(p => p.rooms.length >= 5)) for (const pl of plans) { if (pl.title || pl.rooms.length > 2) continue; const R = pl.rooms.map(k => byK.get(k)); if (R.every(r => r && r._adsiz && !r.drawnArea && /havabosluk|saft/.test(r.boslukTur || (r.tahmin && r.tahmin.tur) || '')) && !doors.some(d => (d.rooms || []).some(k => pl.rooms.includes(k)))) pl.rooms.forEach(k => sil.add(k)); }
        if (sil.size) { odaSil(sil); for (let i = plans.length - 1; i >= 0; i--) if (!plans[i].rooms.length) plans.splice(i, 1); rooms.forEach((r, i) => { r.idx = i; }); numaraVer(); } }
      // "WC 4,42 m²" yazısı ön bölümle kabini birlikte veriyor olabilir: iki göz yan yana, aradaki ince bölme dahil toplam yazıyı tutuyorsa
      // fark hata değildir; yazı iki gözün ortak alanı diye not edilir
      for (const r of rooms) { const y = r.drawnArea; if (!(y > r.area * 1.1) || y > r.area * 4) continue;
        const o = rooms.find(q => { if (q === r || q.plan !== r.plan || q.drawnArea || !q._adsiz || r.area + q.area > y || r.area + q.area < y * 0.85) return false;
          const X0 = Math.min(r.bbox.x0, q.bbox.x0), X1 = Math.max(r.bbox.x1, q.bbox.x1), Y0 = Math.min(r.bbox.y0, q.bbox.y0), Y1 = Math.max(r.bbox.y1, q.bbox.y1); return Math.abs((X1 - X0) * (Y1 - Y0) - y) < 0.015 * y; });
        if (o) { r.birlikte = { ad: o.autoName, yazi: y }; o.birlikte = { ad: r.autoName, yazi: y }; r.drawnArea = null; continue; }
        // ikiden çok göz: yalnız bu odadan girilen adsız küçük kabinler (WC, duş, lavabo) odayla toplanınca yazıyı, aradaki bölme duvarları kadar eksikle tutuyorsa yazı hepsinin ortak alanıdır
        const K = rooms.filter(q => { if (q === r || q.plan !== r.plan || q.drawnArea || !q._adsiz || q.bosluk || q.area > 6) return false; const D = doors.filter(d => (d.rooms || []).includes(q.key)); return D.length > 0 && D.every(d => d.rooms.includes(r.key)); }), top = K.reduce((s, q) => s + q.area, r.area);
        if (K.length > 1 && top <= y * 1.02 && top >= y * 0.8 && /BANYO|(^|[^A-Z])WC([^A-Z]|$)|TUVALET|DUS|LAVABO|LVB|LWB|BATH|TOILET/.test(norm(r.autoName))) { r.birlikte = { ad: K.length + ' kabin', yazi: y, say: K.length + 1 }; for (const q of K) q.birlikte = { ad: r.autoName, yazi: y, say: K.length + 1 }; r.drawnArea = null; } }
      try { const sut = MEK.kotSutunlari(texts); const sb = texts.map(t => norm(t.text).match(/(?:S\s*\.?\s*B\s*\.?\s*K\b|SU ?BASMAN\s*KOTU?)[^\d+-]{0,6}([+-]?)\s*(\d{1,2}[.,]\d{2})/)).filter(Boolean).map(m => (m[1] === '-' ? -1 : 1) * +m[2].replace(',', '.')).filter(v => v > -0.5 && v < 3); const n = MEK.katYuksekligi(plans.filter(p => !p.ayriYapi), sut, fmtK, sb.length ? sb[0] : null); dbg('kot sütunu ' + sut.length + ', kesitten düzelen kat yüksekliği ' + n); } catch (e) { asamaHatasi('kesit kotları', e); }
      // birden çok blok varsa kat adının başına bloğu yazılır; "Zemin Kat Planı" iki kez geçince hangisi olduğu bilinsin
      { const pl = plans.filter(p => p.blok && !p.ortak && !p.ayriYapi); if (new Set(pl.map(p => p.blok)).size > 1) for (const p of pl) if (!norm(p.name).includes(norm(p.blok))) { p.blokOn = p.blok + ' '; p.name = p.blokOn + p.name; } }
      // aynı adı taşıyan iki kat karışmasın: kotları yazılır
      { const say = new Map(); for (const p of plans) say.set(p.name, (say.get(p.name) || []).concat(p)); for (const [ad, L] of say) if (L.length > 1 && L.every(p => Number.isFinite(p.kot)) && new Set(L.map(p => p.kot)).size === L.length) for (const p of L) p.name = `${ad} (${fmtK(p.kot)})`; }
    }
    /** Duvar katmanına çizilmiş pafta çerçeveleri: içinde plan başlığı duran büyük, eksenlere paralel dörtgen. Bina duvarı değildir. */
    function paftaCercevesi() {
      if (paftaCer) return paftaCer; paftaCer = []; const T = texts.filter(t => /PLANI|KESIT|GORUNUS|CEPHE/.test(norm(String(t.text))) && MEK.baslikTuru(String(t.text).split('\n')[0]));
      for (const p of prims) { if (p.t !== 'poly' || p.pts.length < 4 || p.pts.length > 5 || roleOf(p.layer) !== 'wall' && roleOf(p.layer) !== 'column') continue; const b = bbox(p.pts), w = b.x1 - b.x0, h = b.y1 - b.y0; if (w < 8 || h < 8 || !p.pts.every(q => (Math.abs(q.x - b.x0) < 0.01 || Math.abs(q.x - b.x1) < 0.01) && (Math.abs(q.y - b.y0) < 0.01 || Math.abs(q.y - b.y1) < 0.01))) continue; if (T.some(t => t.p.x > b.x0 && t.p.x < b.x1 && t.p.y > b.y0 && t.p.y < b.y1)) paftaCer.push(b); }
      return paftaCer; }
    /** Duvar katmanına çizilmiş yazı çerçeveleri (basamak numarasının, ölçünün kutusu): içinde yazı duran küçük kapalı dörtgen. Dönen: çizgi böyle bir kutunun kenarı mı. */
    function yaziCercevesi() {
      const K = new Map(), kk = (x, y) => Math.floor(x) + ',' + Math.floor(y), T = texts.map(t => { const h = t.h || 0.12, w = h * String(t.text).split('\n')[0].length * 0.9 * (t.wf || 0.8), r = (t.rot || 0) * Math.PI / 180, u = w * (0.5 - (t.al ? t.al[0] : 0)), v = h * (0.5 - (t.al ? t.al[1] : 0)); return { x: t.p.x + u * Math.cos(r) - v * Math.sin(r), y: t.p.y + u * Math.sin(r) + v * Math.cos(r) }; }), G = new Map(); for (const t of T) { const k = kk(t.x, t.y); if (!G.has(k)) G.set(k, []); G.get(k).push(t); }
      let n = 0; const sekil = []; for (const p of prims) { const r = roleOf(p.layer); if (r !== 'wall' && r !== 'column') continue; if (p.t === 'poly') sekil.push({ pts: p.pts, closed: p.closed }); else if (p.t === 'hatch') for (const l of p.loops) sekil.push({ pts: l, closed: true }); }
      for (const p of sekil) { if (p.pts.length < 4 || p.pts.length > 6) continue; const b = bbox(p.pts), w = b.x1 - b.x0, h = b.y1 - b.y0; if (Math.min(w, h) > 0.45 || Math.max(w, h) > 2 || Math.max(w, h) < 0.08) continue; if (!p.closed && Math.hypot(p.pts[0].x - p.pts[p.pts.length - 1].x, p.pts[0].y - p.pts[p.pts.length - 1].y) > 0.01) continue;
        let ic = false; for (let i = Math.floor(b.x0); i <= Math.floor(b.x1) && !ic; i++) for (let j = Math.floor(b.y0); j <= Math.floor(b.y1) && !ic; j++) ic = (G.get(i + ',' + j) || []).some(t => t.x > b.x0 && t.x < b.x1 && t.y > b.y0 && t.y < b.y1); if (!ic) continue; n++; for (const q of p.pts) { const k = Math.round(q.x * 200) + ',' + Math.round(q.y * 200); K.set(k, b); } }
      if (n) dbg('yazı çerçevesi ' + n); const bul = q => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const b = K.get((Math.round(q.x * 200) + i) + ',' + (Math.round(q.y * 200) + j)); if (b) return b; } return null; };
      const PF = paftaCercevesi(), pf = q => PF.some(b => ((Math.abs(q.a.x - b.x0) < 0.02 && Math.abs(q.b.x - b.x0) < 0.02) || (Math.abs(q.a.x - b.x1) < 0.02 && Math.abs(q.b.x - b.x1) < 0.02)) && q.a.y > b.y0 - 0.02 && q.a.y < b.y1 + 0.02 || ((Math.abs(q.a.y - b.y0) < 0.02 && Math.abs(q.b.y - b.y0) < 0.02) || (Math.abs(q.a.y - b.y1) < 0.02 && Math.abs(q.b.y - b.y1) < 0.02)) && q.a.x > b.x0 - 0.02 && q.a.x < b.x1 + 0.02);
      return s => { if (PF.length && pf(s)) return true; if (!n) return false; const b = bul(s.a); return !!b && bul(s.b) === b; };
    }
    /** Adın tutunma noktası duvarın içine düşmüş olabilir (dar odaya sığmayan yazı): hiçbir odanın sahiplenmediği ad, yazısının üstünde durduğu adsız odanındır. */
    function duvardakiAd() {
      { const A = rooms.filter(r => r._adsiz && !r.bosluk && r.area >= 0.9 && r.area < 60 && /\(tahmin\)$|^Adsız/.test(r._ad || '')); if (A.length) { const BB = new Map(rooms.map(r => [r, bbox(r.pts)])), icb = (q, r) => { const b = BB.get(r); return q.x >= b.x0 && q.x <= b.x1 && q.y >= b.y0 && q.y <= b.y1 && inPoly(q, r.pts); };
        for (const l of texts) { const ad = String(l.text).split('\n')[0].trim(); if (nameScore(ad) < 4 || SHAFT_RX.test(norm(ad)) || rooms.some(r => !A.includes(r) && icb(l.p, r))) continue; const h = l.h || 0.15, w = h * ad.length * 0.9 * (l.wf || 0.8), c = { x: l.p.x + w * (0.5 - (l.al ? l.al[0] : 0)), y: l.p.y + h * 0.4 }, r = A.find(q => icb(l.p, q)) || A.find(q => icb(c, q)); if (!r || !/\(tahmin\)$|^Adsız/.test(r._ad)) continue; r._ad = ad; r.tahmin.kanit.unshift('adı duvarın içinden başlıyor'); } } }
    }
    function viewTypeOf(t) { return MEK.baslikTuru(t); }
    /** Odaları ve onlara bağlı her şeyi (kapı, pencere, plan listesi) modelden çıkarır. */
    function odaSil(drop) {
      if (!drop.size) return;
      for (let i = rooms.length - 1; i >= 0; i--) if (drop.has(rooms[i].key)) rooms.splice(i, 1);
      for (const arr of [doors, windows]) for (let i = arr.length - 1; i >= 0; i--) { const o = arr[i]; if (o.rooms && o.rooms.length) { if (o.rooms.every(k => drop.has(k))) arr.splice(i, 1); else o.rooms = o.rooms.filter(k => !drop.has(k)); } }
      for (const pl of plans) pl.rooms = pl.rooms.filter(k => !drop.has(k));
    }
    /** Aynı dosyadaki küçük yardımcı yapı (kulübe, sosyal tesis, trafo): paftasında "ZEMİN KAT PLANI" yazar ama binanın zemin katı değildir.
     *  Kendi adıyla ayrı yapı olur, katlarla üst üste oturtulmaz; her bloğun pafta takımına yeniden konmuş kopyası bir kez sayılır. */
    function ayriYapilar() {
      const byKey = new Map(rooms.map(r => [r.key, r])), L = plans.map(pl => { const rs = pl.rooms.map(k => byKey.get(k)).filter(Boolean); return { pl, rs, a: rs.reduce((t, r) => t + r.area, 0), z: MEK.katlar(pl.title || '').join() === 'Z' }; });
      const son = [], drop = new Set(), sil = [];
      for (const x of L) { if (!x.z || !x.rs.length || x.rs.length > 6 || x.a > 80 || x.pl.katOku || !L.some(q => q !== x && q.z && q.rs.length >= 4 && q.a > 5 * x.a)) continue;
        const adli = x.rs.filter(r => r.autoName && !r.tahmin && !/okunamayan|adsız/i.test(r.autoName)).sort((p, q) => q.area - p.area)[0], ad = adli ? titleCase(String(adli._ham || adli.autoName).split('\n')[0].replace(/\(.*$/, '').replace(/\s+\d+$/, '').trim()) : '';
        const es = son.find(q => q.ad === ad && q.rs.length === x.rs.length && Math.abs(q.a - x.a) < 0.02 * q.a); if (es) { x.rs.forEach(r => drop.add(r.key)); es.n++; continue; }
        x.pl.ayriYapi = true; x.pl.name = (ad || 'Küçük yapı') + ' (ayrı yapı)'; son.push(Object.assign(x, { ad, n: 1 })); }
      for (const q of son) if (q.n > 1) warnings.push(`${q.pl.name} çizimde ${q.n} paftada duruyor; bir kez sayıldı.`);
      if (drop.size) { odaSil(drop); for (let i = plans.length - 1; i >= 0; i--) if (!plans[i].rooms.length) plans.splice(i, 1); rooms.forEach((r, i) => { r.idx = i; }); numaraVer(); }
      if (son.length) dbg('ayrı yapı ' + son.map(q => q.pl.name + ' x' + q.n).join(', '));
    }
    /** Aynı planın başka paftadaki kopyası: katı aynı (ya da başlığı okunamayan) iki planda oda adları aynı yerleşimle tekrar ediyorsa
     *  mekânlar bir kez sayılır. Bir planın içinde aynı numara ve adla tekrar eden odalar (tip odalar) ayrı odalardır. */
    function kopyaAyikla() {
      const byKey = new Map(rooms.map(r => [r.key, r])), drop = new Set(); let nd = 0; const kop = [];
      const L = plans.map(pl => ({ pl, kat: MEK.planKatlari(pl), rs: pl.rooms.map(k => byKey.get(k)).filter(Boolean) }));
      const ad = r => norm(r._ham || '').replace(/\s+/g, ' ').trim();
      const puan = x => x.rs.length - (/YERLESIM|TEFRIS/.test(norm(x.pl.title || '')) ? 0.5 : 0) - 0.5 * x.rs.filter(r => r.drawnArea && Math.abs(r.area - r.drawnArea) / r.drawnArea > 0.03).length;
      const sira = L.slice().sort((a, c) => puan(c) - puan(a));
      for (let i = 0; i < sira.length; i++) for (let j = i + 1; j < sira.length; j++) {
        const A = sira[i], B = sira[j]; if (A.sil || B.sil) continue;
        // tefriş / kat yerleşim planı, aynı katın asıl kat planı varsa onun kopyasıdır
        const tef = q => /YERLESIM|TEFRIS/.test(norm(q.pl.title || ''));
        if (tef(A) !== tef(B) && A.kat.length && A.kat.join() === B.kat.join()) { const T = tef(A) ? A : B, D = T === A ? B : A; if (D.rs.length >= T.rs.length * 0.4) { T.rs.forEach(r => { drop.add(r.key); nd++; }); T.sil = true; kop.push(`${T.pl.name} (${T.rs.length})`); continue; } }
        // iki ayrı bloğun aynı katı kopya değildir; ortak otopark ve vaziyet paftası her bloğun takımında yeniden çizilir
        if (A.pl.blok && B.pl.blok && A.pl.blok !== B.pl.blok && !(A.pl.ortak || B.pl.ortak)) continue;
        const ayniKat = A.kat.length && B.kat.length && A.kat.some(k => B.kat.includes(k)), farkli = A.kat.length && B.kat.length && !ayniKat;
        if (farkli) continue;
        // öteleme oylaması: aynı adlı, alanı yakın oda çiftleri
        const oy = new Map(); let top = 0;
        for (const r of B.rs) { const n = ad(r); if (!n) continue; top++; for (const q of A.rs) { if (ad(q) !== n || Math.abs(q.area - r.area) > 0.05 * Math.max(q.area, r.area)) continue;
          const dx = q.ip.x - r.ip.x, dy = q.ip.y - r.ip.y, kk = Math.round(dx / 0.5) + ',' + Math.round(dy / 0.5); const e = oy.get(kk) || { n: 0, dx: 0, dy: 0, kod: 0 }; e.n++; e.dx += dx; e.dy += dy; if (r.code) e.kod++; oy.set(kk, e); } }
        if (!oy.size) continue;
        const say = [...oy.entries()].map(([kk, e]) => { const [a2, b2] = kk.split(',').map(Number); let n = 0, kod = 0, dx = 0, dy = 0; for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) { const o = oy.get((a2 + u) + ',' + (b2 + v)); if (o) { n += o.n; kod += o.kod; dx += o.dx; dy += o.dy; } } return { n, kod, dx: dx / n, dy: dy / n }; }).sort((a2, b2) => b2.n - a2.n)[0];
        const esik = ayniKat ? Math.max(2, top * 0.4) : Math.max(3, top * 0.6); // başlığı okunamayan planda daha güçlü kanıt aranır
        if (say.n < esik || (!ayniKat && say.kod < say.n * 0.5)) continue;
        let k = 0;
        for (const r of B.rs) { const q = { x: r.ip.x + say.dx, y: r.ip.y + say.dy };
          if (A.rs.some(o => inPoly(q, o.pts)) || A.rs.some(o => ad(o) && ad(o) === ad(r) && Math.hypot(o.ip.x - q.x, o.ip.y - q.y) < 2)) { drop.add(r.key); k++; } }
        if (k) { nd += k; kop.push(`${B.pl.name} (${k})`); if (k >= B.rs.length * 0.6) { B.rs.forEach(r => { if (!drop.has(r.key)) { drop.add(r.key); nd++; } }); B.sil = true; } }
      }
      // başlıksız planlarda eski kural: aynı mahal numarası ve ad başka bir planda da varsa ve iki planın katı bilinmiyorsa bir kez sayılır
      const g = new Map();
      for (const x of L) if (!x.sil) for (const r of x.rs) if (r.code && ad(r) && !drop.has(r.key)) { const n = ad(r); if (!g.has(n)) g.set(n, new Map()); const m = g.get(n); if (!m.has(x)) m.set(x, []); m.get(x).push(r); }
      const err = r => r.drawnArea ? Math.abs(r.area - r.drawnArea) / r.drawnArea : 1;
      const carpis = (x, y) => !(x.kat.length && y.kat.length && !x.kat.some(k => y.kat.includes(k)));
      for (const [, m] of g) if (m.size > 1) {
        const xs = [...m.keys()].sort((x, y) => (y.kat.length ? 1 : 0) - (x.kat.length ? 1 : 0) || m.get(y).length - m.get(x).length || Math.min(...m.get(x).map(err)) - Math.min(...m.get(y).map(err)));
        const kal = [];
        for (const x of xs) if (kal.some(y => carpis(x, y))) m.get(x).forEach(r => { drop.add(r.key); nd++; }); else kal.push(x);
      }
      if (!drop.size) return;
      odaSil(drop); for (let i = plans.length - 1; i >= 0; i--) if (!plans[i].rooms.length) plans.splice(i, 1);
      rooms.forEach((r, i) => { r.idx = i; }); numaraVer();
      warnings.push(`${nd} oda, planın çizimdeki ikinci kopyasında da bulundu${kop.length ? ' (' + kop.slice(0, 6).join(', ') + ')' : ''}; her oda bir kez sayıldı.`);
    }
    function classifyViews() {
      const VT_LABEL = { cati: 'çatı planı', vaziyet: 'vaziyet planı', kesit: 'kesit', gorunus: 'görünüş', yangin: 'yangın tahliye planı', detay: 'detay', tavan: 'tavan planı', ikinci: 'aynı katın ikinci çizimi', tesisat: 'tesisat planı', kroki: 'alan krokisi', tablo: 'tablo', kopya: 'küçük ölçekli kopya' };
      const vTitles = GOR.basliklar;
      inSectionView({ x: 1e15, y: 1e15 });
      const ov = (a2, b2) => a2.x0 <= b2.x1 && a2.x1 >= b2.x0 && a2.y0 <= b2.y1 && a2.y1 >= b2.y0;
      const byKey = new Map(rooms.map(r => [r.key, r]));
      const KOTCOL_RX = /^(%%P|±|\+|-)\s*\d{1,2}[.,]\d{2}\b/;
      const ROOF_RX = /^EGIM\b|^%\s*\d|(^|\s)(MAHYA|DERE|OLUK)(\s|$)|SACAK/;
      const SITE_RX = /(^|\s)YOL(\s|$)|Y O L|PARSEL|(^|\s)ADA(\s|$)|TAKS|KAKS|CEKME MESAFE|KOMSU PARSEL|IMAR/;
      const ANTET_RX = /ONAYI?(\s|$)|SICIL|TES\.? ?NO|MIMARLAR ODASI|MUHENDISLERI ODASI|KONTROLL|CIZEN|PROJE(NIN)? ADI|PAFTA (NO|ADI)|UYGULAMA PROJE|MUELLIF|IMZA|KASE/;
      const ARSA_RX = /PARSEL|KOORDINAT|TRETUAR|(^|\s)ARSA|KALDIRIM|OTOPARK|PEYZAJ|YESIL ALAN|S\.B\. ?KOTU/;
      const drop = new Set(), skipped = [];
      const enCok = Math.max(0, ...plans.map(pl => pl.rooms.filter(k => byKey.has(k)).length));
      /** Oda kenarının ne kadarında duvarın ikinci çizgisi var (0..1): kenar ortasından dışa doğru 6..60 cm'de paralel çizgi aranır. */
      const ciftKenar = r => {
        const P = r.pts, bb = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }; P.forEach(q => { bb.x0 = Math.min(bb.x0, q.x - 0.7); bb.y0 = Math.min(bb.y0, q.y - 0.7); bb.x1 = Math.max(bb.x1, q.x + 0.7); bb.y1 = Math.max(bb.y1, q.y + 0.7); });
        const S = []; const ek = (a, c) => { if (Math.max(a.x, c.x) < bb.x0 || Math.min(a.x, c.x) > bb.x1 || Math.max(a.y, c.y) < bb.y0 || Math.min(a.y, c.y) > bb.y1) return; const L = Math.hypot(c.x - a.x, c.y - a.y); if (L > 0.15) S.push([a, c, L]); };
        for (const p of prims) { if (p.t === 'seg') ek(p.a, p.b); else if (p.pts && p.t !== 'text' && p.t !== 'circle') { for (let i = 0; i + 1 < p.pts.length; i++) ek(p.pts[i], p.pts[i + 1]); if (p.closed && p.pts.length > 2) ek(p.pts[p.pts.length - 1], p.pts[0]); } }
        let top = 0, var2 = 0;
        for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length], L = Math.hypot(c.x - a.x, c.y - a.y); if (L < 0.4) continue; const ux = (c.x - a.x) / L, uy = (c.y - a.y) / L;
          const N = Math.min(12, Math.max(2, Math.round(L / 0.5))); let k = 0;
          for (let j = 0; j < N; j++) { const t = (j + 0.5) / N * L, m = { x: a.x + ux * t, y: a.y + uy * t };
            if (S.some(([u, v, l]) => { const vx = (v.x - u.x) / l, vy = (v.y - u.y) / l; if (Math.abs(vx * uy - vy * ux) > 0.03) return false; const d = Math.abs((m.x - u.x) * -vy + (m.y - u.y) * vx), w = (m.x - u.x) * vx + (m.y - u.y) * vy; return d > 0.06 && d < 0.45 && w >= 0 && w <= l; })) k++; }
          top += L; var2 += L * k / N; }
        return top ? var2 / top : 1;
      };
      // aynı planın küçük ölçekli kopyası (1/200 pafta özeti, kat şeması): kapısı çizilmemiştir, oda adları asıl planla aynı, alanları kat kat küçüktür
      const kopyaMi = new Map();
      { const ad = r => norm(r.name || r.autoName || '').replace(/[\d.,()+-]+/g, ' ').replace(/\s+/g, ' ').trim();
        const kapN = new Map(plans.map(pl => { const K = new Set(pl.rooms); return [pl, doors.filter(d => (d.rooms || []).some(k => K.has(k))).length]; }));
        // 1/200 kesit ya da kat şeması kapılarıyla çizilmiş olsa da oda adlarının yanındaki alanlar 1-2 m²'dir
        const kucuk = pl => { const a = pl.rooms.map(k => byKey.get(k)).filter(r => r && ad(r)).map(r => r.area).sort((u, v) => u - v); return a.length >= 6 && a[a.length >> 1] < 2.2; };
        const asil = new Map(); for (const pl of plans) if (kapN.get(pl) >= 3 && !kucuk(pl)) for (const k of pl.rooms) { const r = byKey.get(k), n = r && ad(r); if (n && !/TAHMIN|OKUNAMAYAN/.test(n)) { if (!asil.has(n)) asil.set(n, []); asil.get(n).push(r.area); } }
        const oranlar = [];
        if (asil.size) for (const pl of plans) { const kn = kapN.get(pl), kp = kn ? '' : ', kapı çizilmemiş'; if (kn && !kucuk(pl)) continue; const o = []; for (const k of pl.rooms) { const r = byKey.get(k), A = r && asil.get(ad(r)); if (A) o.push(Math.min(...A.map(a => a / r.area).sort((u, v) => u - v).filter(v => v > 0))); }
          { // tek bir ölçek oranı oylanır (1/200 kopyada bütün alanlar 4 kat küçüktür)
            const oy = new Map(); let eslesen = 0; for (const k of pl.rooms) { const r = byKey.get(k), A = r && asil.get(ad(r)); if (!A) continue; eslesen++; for (const g of new Set(A.map(a => a / r.area).filter(v => v >= 1.8 && v < 60).flatMap(v => { const q = Math.log(v) / 0.05; return [Math.floor(q), Math.ceil(q)]; }))) oy.set(g, (oy.get(g) || 0) + 1); }
            const en = [...oy.entries()].sort((u, v) => v[1] - u[1])[0];
            if (en && en[1] >= 3 && en[1] >= eslesen * 0.4 && eslesen >= pl.rooms.length * 0.4) { const R = Math.exp(en[0] * 0.05); kopyaMi.set(pl, `oda adları asıl kat planıyla aynı, alanlar ${R.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} kat küçük${kp}`); oranlar.push(R); continue; } }
          if (o.length < 3 || o.length < pl.rooms.length * 0.4) continue; o.sort((u, v) => u - v); const med = o[o.length >> 1];
          if (med >= 1.8 && o.filter(v => v >= 1.6).length >= o.length * 0.7) { kopyaMi.set(pl, `oda adları asıl kat planıyla aynı, alanlar ${med.toLocaleString('tr-TR', { maximumFractionDigits: 1 })} kat küçük${kp}`); oranlar.push(med); } }
        if (oranlar.length) for (const pl of plans) { if (kapN.get(pl) || kopyaMi.has(pl) || pl.title) continue; const rs = pl.rooms.map(k => byKey.get(k)).filter(Boolean); if (!rs.length || rs.length > 8) continue;
          const n = rs.filter(r => { const A = asil.get(ad(r)); return A && A.some(a => oranlar.some(q => Math.abs(a / r.area / q - 1) < 0.1)); }).length;
          if (n >= rs.length * 0.5) kopyaMi.set(pl, 'küçük ölçekli kopyanın parçası'); } }
      for (const pl of plans) {
        if (kopyaMi.has(pl)) { pl.tur = 'kopya'; pl.turNeden = kopyaMi.get(pl); pl.rooms.forEach(k => drop.add(k)); skipped.push({ id: pl.id, ad: pl.name, tur: 'kopya', turAd: VT_LABEL.kopya, neden: pl.turNeden, oda: pl.rooms.length, bbox: pl.bbox }); continue; }
        const b = pl.bbox;
        // planın içinde olduğu çizim kümesi (görünüşün tamamı); başlık bu kümenin altında ya da üstünde aranır
        let E = { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 };
        for (const v of (viewBoxes || [])) if (v.x1 - v.x0 < 200 && v.y1 - v.y0 < 200 && ov(v, b)) E = { x0: Math.min(E.x0, v.x0), y0: Math.min(E.y0, v.y0), x1: Math.max(E.x1, v.x1), y1: Math.max(E.y1, v.y1) };
        const w = E.x1 - E.x0, h = E.y1 - E.y0;
        const paf = GOR.pafta(b);
        const findTitle = B => {
          const hB = B.y1 - B.y0; let bt = null, bdist = Infinity;
          for (const t of paf ? paf.basliklar : vTitles) {
            if (t.p.x < E.x0 - Math.max(3, w * 0.75) || t.p.x > E.x1 + Math.max(3, w * 0.75)) continue;
            const dy = B.y0 - t.p.y, dyU = t.p.y - B.y1;
            const okA = dy >= -1 && dy <= Math.max(15, hB * 0.6), okU = dyU >= -1 && dyU <= Math.max(8, hB * 0.3);
            if (!okA && !okU) continue;
            const d = Math.min(okA ? Math.abs(dy) : Infinity, okU ? Math.abs(dyU) : Infinity) + Math.abs(t.p.x - (E.x0 + E.x1) / 2) * 0.2;
            if (d < bdist) { bdist = d; bt = t; }
          }
          return [bt, bdist];
        };
        let [best, bd] = findTitle(E);
        // paftadaki bütün başlıklar aynı türdense görünüş odur (başlık planın çok altında olabilir)
        if (paf) { const tt = [...new Set(paf.basliklar.map(t => viewTypeOf(String(t.text).split('\n')[0])))]; if (tt.length === 1) { best = paf.basliklar.slice().sort((u, v) => (MEK.KATLI.test(norm(v.text)) ? 1 : 0) - (MEK.KATLI.test(norm(u.text)) ? 1 : 0) || (v.h || 0) - (u.h || 0))[0]; bd = 0; } }
        // alt alta dizilmiş kesit ve görünüşler tek küme olabilir: başlık kümenin içinde kalır, planın kendi kutusuna göre aranır
        if (!best && h > (b.y1 - b.y0) * 1.8) [best, bd] = findTitle(b);
        let tur = best ? viewTypeOf(String(best.text).split('\n')[0]) : null, why = best ? 'başlık: ' + String(best.text).split('\n')[0].trim() : '';
        // kat planı başlığı kendi araması bulduysa (pl.title) o daha güvenilir: yalnız daha yakın bir görünüş başlığı varsa değiştirilir
        if (pl.title && tur !== 'plan' && best && norm(String(best.text)) !== norm(pl.title)) {
          const tt = texts.find(t => String(t.text).split('\n')[0].trim() === pl.title);
          if (tt) { const dT = Math.min(Math.abs(E.y0 - tt.p.y), Math.abs(tt.p.y - E.y1)); if (dT <= bd + 1) { tur = viewTypeOf(pl.title) || 'plan'; why = 'başlık: ' + pl.title; } }
        }
        // başlık yoksa kümenin içindeki başlıklar (bir paftada birkaç küçük görünüş: yangın tahliye planları, pafta listesi)
        if (!tur) {
          const ins = vTitles.filter(t => t.p.x >= E.x0 - Math.max(3, w * 0.75) && t.p.x <= E.x1 + Math.max(3, w * 0.75) && t.p.y >= E.y0 && t.p.y <= E.y1).map(t => viewTypeOf(String(t.text).split('\n')[0]));
          const nonPlan = ins.filter(x => x && x !== 'plan');
          if (ins.length >= 2 && nonPlan.length > ins.length / 2) { const f = {}; nonPlan.forEach(x => f[x] = (f[x] || 0) + 1); tur = Object.keys(f).sort((a2, c2) => f[c2] - f[a2])[0]; why = 'paftadaki başlıklar'; }
        }
        // içerik belirleyicileri
        const inE = t => t.p.x >= E.x0 - 3 && t.p.x <= E.x1 + 3 && t.p.y >= E.y0 - 3 && t.p.y <= E.y1 + 3;
        const nearT = texts.filter(inE);
        const rs = pl.rooms.map(k => byKey.get(k)).filter(Boolean);
        const strong = rs.filter(r => nameScore(r.name || r.autoName || '') >= 4).length;
        const roofN = nearT.filter(t => ROOF_RX.test(norm(String(t.text).split('\n')[0]))).length;
        const siteN = nearT.filter(t => SITE_RX.test(norm(String(t.text).split('\n')[0]))).length;
        // görünüş ve kesitte kotlar düşey bir sütunda dizilir (±0.00, +3.00, +6.00 ...); kat planında dağınıktır
        let kotCol = 0;
        { const ks = nearT.filter(t => KOTCOL_RX.test(norm(String(t.text).split('\n')[0]))).map(t => t.p);
          for (const k of ks) { const col = ks.filter(o => Math.abs(o.x - k.x) < 0.6); const ys = [...new Set(col.map(o => Math.round(o.y * 2)))]; const span = col.length ? Math.max(...col.map(o => o.y)) - Math.min(...col.map(o => o.y)) : 0; if (ys.length >= 4 && span >= 4 && ys.length > kotCol) kotCol = ys.length; } }
        if (!tur || tur === 'plan') {
          if (!pl.title && !tur && kotCol >= 4 && strong <= 3) { tur = 'gorunus'; why = `düşey kot sütunu (${kotCol} kot)`; }
          else if (!pl.title && !tur && siteN >= 3 && strong <= 2) { tur = 'vaziyet'; why = 'yol, ada, parsel, TAKS yazıları'; }
          else if (roofN >= 3 && strong === 0 && (!pl.title || viewTypeOf(pl.title) !== 'plan' || /CATI/.test(norm(pl.title)))) { tur = 'cati'; why = `eğim ve saçak yazıları (${roofN})`; }
        }
        if (tur === 'detay' && siteN >= 3) tur = 'vaziyet';
        // kapısı ve adı yazılı odası olan küme plandır. Planın yanındaki "FACHADA", "GÖRÜNÜŞ" oku başlık değildir; kesitte kapı yayı aranır ve başlık 5 m'den uzaktaysa yandaki çizimindir
        if ((tur === 'gorunus' || tur === 'kesit') && !pl.title && strong >= 1 && best) { const kp = doors.filter(d => (d.rooms || []).some(k => pl.rooms.includes(k)));
          if (tur === 'gorunus' ? kp.some(d => (d.rooms || []).length >= 2) : kp.some(d => d.src === 'yay') && Math.max(b.y0 - best.p.y, best.p.y - b.y1, 0) > 5) { tur = 'plan'; why = 'kapısı ve adı yazılı odası var'; } }
        // alan krokisi (emsal hesabı, plan şekilli m² cetveli): yalnız dış hat çizilidir. Duvarın ikinci çizgisi, kapısı ve oda bölmesi yoktur;
        // aynı dosyada bölmeli gerçek bir kat planı vardır.
        const kapili = doors.some(d => (d.rooms || []).some(k => pl.rooms.includes(k)));
        if ((!tur || tur === 'plan') && rs.length && enCok >= 5 && rs.length <= 8 && rs.length <= enCok * 0.5 && Math.max(...rs.map(r => r.area)) >= 25 && !kapili) {
          const top = rs.reduce((t2, r) => t2 + r.area, 0), ck = rs.reduce((t2, r) => t2 + r.area * ciftKenar(r), 0) / top; pl._ck = ck;
          if (ck < 0.25) { tur = /CATI/.test(norm(pl.title || '')) ? 'cati' : 'kroki'; why = 'yalnız dış hat çizili, duvarı, kapısı ve bölmesi yok'; }
        }
        // tablo (alan cetveli, bağımsız bölüm listesi, pafta antedi): hücreler birbirine değer, arada duvar kalınlığı ve kapı yoktur
        const adlar = rs.map(r => norm(r.name || r.autoName || ''));
        if (tur !== 'plan' || !pl.title) { if (!kapili && adlar.filter(n => ANTET_RX.test(n)).length >= 2) { tur = 'tablo'; why = 'pafta antedi'; } }
        if ((!tur || tur === 'plan') && !kapili && rs.some(r => r.area > 400) && adlar.filter(n => ARSA_RX.test(n)).length >= 2) { tur = 'vaziyet'; why = 'parsel, tretuar ve koordinat yazıları'; }
        if (!tur && !pl.title && rs.length >= 3 && !kapili) {
          const say = rs.slice().sort((u, v) => v.area - u.area).slice(0, 40), cks = say.map(ciftKenar), az = cks.filter(v => v < 0.35).length / say.length; pl._ck = az;
          // kapılı başka kat planı yoksa ve hücrelerin çoğu oda adı taşıyorsa bu, yalnız oda sınırlarıyla çizilmiş planın kendisidir (tablo değil)
          const plan1 = !doors.some(d => (d.rooms || []).length) && adlar.filter(n => nameScore(n) >= 4 && !/TAHMIN/.test(n)).length >= rs.length * 0.6;
          if (az >= 0.7 && !plan1) { tur = 'tablo'; why = 'hücreler birbirine değiyor, duvar ve kapı yok'; }
        }
        // kalıp ve detay paftası: en büyük parçası 4 m²'yi bulmaz, hiçbirinde oda adı yoktur (kiriş kesiti, kolon, donatı kutusu); aynı dosyada gerçek kat planı vardır
        if (!tur && !pl.title && rs.length && enCok >= 5 && rs.length < enCok * 0.5 && !strong) { const by = Math.max(...rs.map(r => r.area)); if (by < 4) { tur = 'detay'; why = `en büyük parçası ${by.toFixed(1).replace('.', ',')} m², oda adı yok`; } }
        if ((!tur || tur === 'plan') && !kapili && !adlar.some(n => nameScore(n) >= 4 && !/TAHMIN/.test(n)) && enCok >= 5 && /CATI/.test(norm(pl.title || ''))) { tur = 'cati'; why = 'çatı planı: adı yazılı oda ve kapı yok'; }
        pl.tur = tur || 'plan'; pl.turNeden = why;
        // başlığı bulunamamış kat planı: kümenin altındaki kat planı başlığı ad olur ("Pafta 8" yerine "Çatı Kat Planı")
        if (pl.tur === 'plan' && !pl.title && best && viewTypeOf(String(best.text).split('\n')[0]) === 'plan' && /KAT|BODRUM|ZEMIN|CATI|NORMAL|ASMA/.test(norm(String(best.text)))) { pl.title = String(best.text).split('\n')[0].trim(); pl.name = titleCase(pl.title.replace(/\s*(OLCEK|ÖLÇEK)\s*:?.*$/i, '')); }
        // adı da kotu da olmayan, yazılı odalarının çoğu adı ve kotu belli tek bir katın odalarıyla aynı olan çizim o katın ikinci çizimidir (tavan, kaplama, tefriş planı); kat sayılmaz
        if (pl.tur === 'plan' && !pl.title && pl.kot === null) { const tm = n => norm(n || '').replace(/\s+\d+$/, '').trim(), ya = l => new Set(l.map(r => tm(r.name || r.autoName)).filter(n => nameScore(n) >= 4 && !/TAHMIN/.test(n))), A = ya(rs);
          if (A.size >= 3) { const es = plans.find(q => q !== pl && q.title && q.kot !== null && /KAT|BODRUM|ZEMIN/.test(norm(q.title)) && (() => { const B = ya(rooms.filter(r => q.rooms.includes(r.key))); return [...A].filter(n => B.has(n)).length >= 0.7 * A.size; })()); if (es) { pl.tur = 'ikinci'; pl.turNeden = why = `odaları ${es.title} ile aynı, adı ve kotu yok`; } } }
        if (VT_LABEL[pl.tur]) {
          pl.rooms.forEach(k => drop.add(k));
          skipped.push({ id: pl.id, ad: pl.name, tur: pl.tur, turAd: VT_LABEL[pl.tur], neden: why, oda: pl.rooms.length, bbox: pl.bbox });
        }
      }
      // tablonun hemen yanındaki adsız, kapısız bir iki hücre de tablonun parçasıdır
      for (const pl of plans) { if (VT_LABEL[pl.tur] || pl.title || pl.rooms.length > 2 || enCok < 5 || doors.some(d => (d.rooms || []).some(k => pl.rooms.includes(k)))) continue; const b = pl.bbox;
        const T = skipped.find(v => (v.tur === 'tablo' || v.tur === 'kroki') && v.bbox.x0 - 8 < b.x1 && v.bbox.x1 + 8 > b.x0 && v.bbox.y0 - 8 < b.y1 && v.bbox.y1 + 8 > b.y0); if (!T) continue;
        pl.tur = T.tur; pl.turNeden = T.neden; pl.rooms.forEach(k => drop.add(k)); skipped.push({ id: pl.id, ad: pl.name, tur: pl.tur, turAd: VT_LABEL[pl.tur], neden: T.neden, oda: pl.rooms.length, bbox: pl.bbox }); }
      if (!drop.size) return;
      for (let i = rooms.length - 1; i >= 0; i--) if (drop.has(rooms[i].key)) rooms.splice(i, 1);
      for (const arr of [doors, windows]) for (let i = arr.length - 1; i >= 0; i--) { const o = arr[i]; if (o.rooms && o.rooms.length && o.rooms.every(k => drop.has(k))) arr.splice(i, 1); }
      for (let i = plans.length - 1; i >= 0; i--) if (VT_LABEL[plans[i].tur]) plans.splice(i, 1);
      skippedViews.push(...skipped);
      for (let i = warnings.length - 1; i >= 0; i--) if (/Adı okunamayan alan/.test(warnings[i]) && !rooms.some(r => /Adı okunamayan/.test(r.name || r.autoName || ''))) warnings.splice(i, 1);
      const grp = {}; skipped.forEach(sv => { grp[sv.turAd] = (grp[sv.turAd] || 0) + sv.oda; });
      warnings.push(`Kat planı olmayan görünüşlerdeki alanlar oda sayılmadı: ${Object.entries(grp).map(([k, v]) => `${k} (${v})`).join(', ')}. Yanlışsa katman tablosundan ya da çizimden kontrol edin.`);
    }

    { const L = ANTETSIZ.filter(b => b.oda >= 2 || b.cizgi >= 400); L.forEach((b, i) => skippedViews.push({ id: 'AZ' + (i + 1), ad: `Antetsiz çizim ${i + 1}`, tur: 'antetsiz', turAd: 'antetsiz çizim', neden: 'pafta çerçevesi ve kat adı yazan anteti yok; katlar antetli paftalardan okundu', oda: b.oda, bbox: { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 } }));
      if (L.length) warnings.push(`Paftaların dışında duran, antetinde kat adı yazmayan ${L.length} çizim kat sayılmadı (içlerinde ${L.reduce((t, b) => t + b.oda, 0)} oda yazısı var); katlar adı yazılı paftalardan okundu.`); }
    // toplam çizim sınırı (önizleme)
    const allPts = [];
    prims.forEach(p => { if (p.pts) { allPts.push(p.pts[0], p.pts[p.pts.length - 1]); } else if (p.a) allPts.push(p.a, p.b); else if (p.p) allPts.push(p.p); else if (p.loops) allPts.push(p.loops[0][0]); });

    // ölçü çizgisi ile oda kenarı uyuşmuyorsa (çoğunlukla kapı boşluğundaki kapatma çizgisi), kenarı ölçüye taşı
    try { dimCorrect(prims, rooms, closureSrc ? closureSrc.thr : []); } catch (e) { asamaHatasi('ölçü düzeltme', e); }
    if (kalip.n) dbg('kalıp elemanı ' + kalip.n);
    // statik / kalıp projesi: pafta başlıklı kalıp planları var, gerçek oda yok → kenar çizgilerinden çıkan sahte odaları at
    if (ZOR ? ZOR === 'statik' && kalip.plans.length : (statikMi || kalip.n >= 20 || (kalip.n >= 8 && !rooms.length)) && new Set(rooms.filter(r => !r.tahmin && !/\(TAHMIN\)/.test(norm(r.autoName || '')) && nameScore(r.autoName || '') >= 4 && !ODA_DEGIL.test(norm(r.autoName))).map(r => norm(r.autoName).replace(/[\d.\s-]+/g, ' ').trim())).size < 3 && kalip.plans.some(p => p.title)) { rooms.splice(0, rooms.length); items.splice(0, items.length); doors.length = 0; windows.length = 0; /* kalıp planının boşlukları kapı ya da pencere değildir */ mode = 'kalip'; }
    dbg('// --- duvar parçaları');
    const walls = mode === 'kalip' ? [] : wallPieces(prims, roleOf, plans);
    // kapı eşiği bulunan kapılar: boşluğun doğrultusu ve duvar içindeki merkezi bellidir. Kapı bir duvara takılır;
    // o duvar boşlukla aynı doğrultudadır (menteşe yanındaki dik duvar değil).
    const thrOf = new Map(); ((closureSrc && closureSrc.thr) || []).forEach(t => { if (t.door && t.quad && t.quad.length >= 4) thrOf.set(t.door, t); });
    thrOf.forEach((t, d) => { if (d.esikYeni) { d.esik = d.esikYeni; delete d.esikYeni; delete d._tas; return; } d.esik = t.quad.slice(0, 4).map(q => ({ x: q.x, y: q.y })); }); // 3 boyutlu gezintide kapı boşluğunun tam yeri
    if (walls.length) for (const o of doors.concat(windows)) {
      if (!o.mid || !(o.w > 0)) continue;
      const th = thrOf.get(o);
      let r = null;
      if (th) {
        const q = th.quad, ux = q[1].x - q[0].x, uy = q[1].y - q[0].y, L = Math.hypot(ux, uy);
        if (L > 1e-6) {
          const mid = { x: (q[0].x + q[1].x + q[2].x + q[3].x) / 4, y: (q[0].y + q[1].y + q[2].y + q[3].y) / 4 };
          const par = walls.filter(pc => { const dx = pc.b.x - pc.a.x, dy = pc.b.y - pc.a.y, l2 = Math.hypot(dx, dy) || 1e-9; return Math.abs((dx * ux + dy * uy) / (l2 * L)) > 0.95; });
          r = openingOnWall({ mid, w: o.w }, par, Math.max(0.3, th.depth));
        }
      }
      if (!r) r = openingOnWall(o, walls, o.src === 'etiket' ? 1.6 : 0.5);
      if (r) { o.wall = walls.indexOf(r.pc); o.wallCov = r.covered; }
    }
    // görünüşlerden pencere ve kapı yükseklikleri: cephedeki dikdörtgen, plandaki açıklıkla genişliği ve yeri tutunca eşlenir
    let gorunusEs = null;
    if (mode !== 'kalip' && rooms.length && plans.length) { try { const gr = MEK.gorunusAciklik(prims, viewTitles, MEK.kotSutunlari(texts)); if (gr.length) { gorunusEs = MEK.gorunustenYukseklik({ plans, windows, doors, walls, rooms, gor: gr }); dbg(`görünüş: ${gr.length} dikdörtgen, ${gorunusEs.es} açıklık eşlendi, ${gorunusEs.yaz} yükseklik alındı, ${gorunusEs.fark.length} fark`); } } catch (e) { asamaHatasi('görünüş', e); } }
    // açık oda sınırı: duvar, kolon ya da boşluk (kapı, pencere) üzerinde olmayan kenar parçaları (sanal sınır:
    // antre-vestiyer ayrımı, kemerli geçiş). Bu parçalarda sıva ve süpürgelik yoktur.
    if (mode !== 'kalip' && rooms.length) { try { const opSegs = [];
      for (const p of prims) { const rr = roleOf(p.layer); if (rr !== 'window' && rr !== 'door') continue;
        if (p.t === 'seg') opSegs.push({ a: p.a, b: p.b }); else if (p.pts && p.t !== 'text' && p.t !== 'arc' && p.t !== 'circle') for (let i = 0; i + 1 < p.pts.length; i++) opSegs.push({ a: p.pts[i], b: p.pts[i + 1] }); }
      openEdges(rooms, getWallQuery(), doors.concat(windows), opSegs); if (getWallQuery()) dbg('duvarsız kenarlar ' + JSON.stringify(acikSinifla(rooms, doors, getWallQuery(), KESIM))); if (getWallQuery()) dbg('pencere altı duvar payı ' + pencereAlti(rooms, windows, getWallQuery())); } catch (e) { asamaHatasi('açık kenar', e); } }
      for (const d of doors) if (d.src === 'asansör kuyusundaki boşluk' && !d.h) { const L = olculer.filter(q => q.h >= 1.9 && q.h <= 2.6 && q.w - d.w > -0.1 && q.w - d.w < 0.26 && Math.hypot(q.p.x - d.mid.x, q.p.y - d.mid.y) < 0.9).sort((p, q) => Math.hypot(p.p.x - d.mid.x, p.p.y - d.mid.y) - Math.hypot(q.p.x - d.mid.x, q.p.y - d.mid.y))[0]; if (L) { d.w = L.w; d.h = L.h; d.label = Math.round(L.w * 100) + '/' + Math.round(L.h * 100); } } // yazısı yanında duran kuyu kapısı
    if (mode !== 'kalip' && rooms.length && plans.length) { try { const g = anaGirisler({ rooms, doors, windows, plans, basamak: prims.filter(p => (p.t === 'seg' || p.t === 'poly') && roleOf(p.layer) === 'stair') }); if (g.yer || g.kapi) dbg(`ana giriş: ${g.yer} sahanlık, ${g.kapi} kapı`); } catch (e) { asamaHatasi('ana giriş', e); } }
    // dışarıya açık girinti hava boşluğu değildir: adı çizimde yazmayan, bir kenarı en az 1,5 m boyunca duvarsız dışarıya bakan "hava boşluğu" binanın dışıdır
    if (mode !== 'kalip') { const sil = new Set(); for (const r of rooms) { if (!(r.tahmin && r.tahmin.tur === 'havabosluk') || !r._adsiz && !/TAHMIN/.test(norm(r.autoName || '')) || r.drawnArea) continue; const yon = polyArea(r.pts) > 0 ? 1 : -1; // hava boşluğunun dışa bakan geniş penceresi olmaz: o çizgi saçak ya da eşik çizgisidir, açık kenar sayılır
        let dis = windows.filter(w => w.tahmin && !w.code && !w.h && w.w >= 1.5 && (w.rooms || []).length === 1 && w.rooms[0] === r.key).reduce((t, w) => t + w.w, 0);
        for (const q of r.openSegs || []) { const L = Math.hypot(q.b.x - q.a.x, q.b.y - q.a.y); if (L < 0.3) continue; const nx = (q.b.y - q.a.y) / L * yon, ny = -(q.b.x - q.a.x) / L * yon, m = { x: (q.a.x + q.b.x) / 2, y: (q.a.y + q.b.y) / 2 }; if (![0.3, 0.8, 1.5, 3].some(u => { const t = { x: m.x + nx * u, y: m.y + ny * u }; return rooms.some(o => o !== r && o.plan === r.plan && t.x > o.bbox.x0 && t.x < o.bbox.x1 && t.y > o.bbox.y0 && t.y < o.bbox.y1 && inPoly(t, o.pts)); })) dis += L; }
        if (dis >= 1.5) sil.add(r.key); }
      // içinde çatı kaplaması yazan "balkon" alt katın çatısıdır (kiremit, shingle, çatı eğimi): oda sayılmaz
      for (const r of rooms) if (r.tahmin && r.tahmin.tur === 'balkon' && !r.drawnArea && /TAHMIN/.test(norm(r.autoName || '')) && texts.some(t => t.p.x > r.bbox.x0 && t.p.x < r.bbox.x1 && t.p.y > r.bbox.y0 && t.p.y < r.bbox.y1 && /KIREMIT|SHINGLE|SINGIL|CATI (KAPLAMA|ORTU|EGIM)|TRAPEZ SAC|SANDVIC PANEL/.test(norm(String(t.text))) && inPoly(t.p, r.pts))) sil.add(r.key);
      if (sil.size) { for (let i = rooms.length - 1; i >= 0; i--) if (sil.has(rooms[i].key)) rooms.splice(i, 1); for (const p of plans) p.rooms = p.rooms.filter(k => !sil.has(k)); for (const arr of [doors, windows]) for (let i = arr.length - 1; i >= 0; i--) { const o = arr[i]; if (!o.rooms || !o.rooms.some(k => sil.has(k))) continue; o.rooms = o.rooms.filter(k => !sil.has(k)); if (!o.rooms.length) arr.splice(i, 1); } dbg('dışarıya açık girinti ' + sil.size); } }
    // --- içerideki hayali gezgin: her katta kapıdan kapıya bütün odalar gezilir; kapı ve geçiş dışında duvarsız kalan kenar, içinden duvar çizgisi geçen oda ve hiçbir kapıdan ulaşılamayan oda yazılır
    let gezgin = null; if (mode !== 'kalip' && rooms.length && plans.length && getWallQuery()) { try { gezgin = gezIc(rooms, doors, windows, plans, getWallQuery(), prims, roleOf); for (const g of gezgin.kat) { const p = plans.find(q => q.id === g.id), b = p && p.bbox, k = b && GEZ.kat.find(q => q.x > b.x0 && q.x < b.x1 && q.y > b.y0 && q.y < b.y1); if (k) { g.cevre = k.cevre; g.kapisiz = k.kapisiz; } } gezgin.markiz = GEZ.markiz.map(q => Object.assign({}, q, { plan: (plans.find(p => q.ip.x > p.bbox.x0 - 8 && q.ip.x < p.bbox.x1 + 8 && q.ip.y > p.bbox.y0 - 8 && q.ip.y < p.bbox.y1 + 8) || {}).id })); gezgin.markiz = gezgin.markiz.filter(q => q.plan || !gezgin.markiz.some(o => o.plan && Math.abs(o.area - q.area) < 0.02 * q.area && Math.abs(o.cevre - q.cevre) < 0.02 * q.cevre)); // tavan planı gibi kat sayılmayan paftada yeniden çizilen saçak ikinci saçak değildir
      dbg('iç gezgin: ' + JSON.stringify(gezgin.kat.map(g => [g.id, g.oda, g.gezilen, g.cizgi.length, g.icte.length, g.kopuk.length]))); } catch (e) { asamaHatasi('iç gezgin', e); } }
    const checks = projectChecks(texts, prims, rooms, plans, { pafta: b => GOR.pafta(b), doors, windows, wq: getWallQuery(), esya: ESYA.map(t => ({ p: t.p, ad: String(t.text).split('\n')[0].trim() })), siva: Object.keys(roles || {}).some(k => RX.plaster.test(norm(k))) || SIVAH.length ? 0.025 : 0 });
    let closure = null;
    // iki kat boyunca süren yüksek hacim (atölye, spor salonu): iki katın planında da aynı ad ve alanla yazılıdır, döşemesi tektir
    { const gor = new Map(); for (const r of rooms) { if (r.area < 300 || !r.drawnArea || !/ATOLYE|URETIM|FABRIKA|HANGAR|IMALAT|SPOR SALON|KAPALI YUZME/.test(norm(r.autoName || ''))) continue; const ad = String(r.autoName).replace(/\s+\d+$/, ''), k = norm(ad) + '|' + r.drawnArea; const o = gor.get(k); if (!o) gor.set(k, r); else if (o.plan !== r.plan) { r.yuksekHacim = o.yuksekHacim = true; const pn = id => (plans.find(q => q.id === id) || {}).name || ''; warnings.push(`${ad} ${pn(o.plan)} ve ${pn(r.plan)} paftalarında aynı alanla (${fmt(r.drawnArea)} m²) yazılı. İki kat yüksekliğinde tek hacimse döşemesi iki kez sayılıyor; üst kattakinin "Hesaba kat" işaretini kaldırın.`); } } }
    if (closureSrc && mode !== 'kalip' && rooms.length) { try { closure = closureCheck(closureSrc, rooms, plans, prims, roleOf, duvarT); } catch (e) { asamaHatasi('kapanış', e); }
      // dış duvardan kontrol: bina dışarıdan çevrilir, içeriden odalar ve duvarlar düşülür, oda genişliğinde artan yer varsa planda işaretlenir
      try { const T1 = Date.now(), dolu = []; for (const p of prims) { const r = roleOf(p.layer); if (r !== 'column' && r !== 'wall') continue; for (const l of p.t === 'hatch' ? p.loops : r === 'column' && p.t === 'poly' && p.closed ? [p.pts] : []) if (l.length >= 3 && Math.abs(polyArea(l)) < 6) dolu.push(l); }
        for (const pl of plans) { const rs = rooms.filter(r => r.plan === pl.id && r.pts && r.pts.length >= 3); if (rs.length < 3 || /CATI/.test(norm((pl.title || '') + ' ' + (pl.name || '')))) continue;
          const acikMi = r => /BALKON|TERAS|VERANDA|BAHCE|LOGIA|LOJYA/.test(norm(r.autoName || r.name || '')) || (r.tahmin && r.tahmin.tur === 'balkon'); const K = MEK.disKontrol({ segs: closureSrc.sinir, odalar: rs.filter(r => !acikMi(r)).map(r => r.pts), acik: rs.filter(acikMi).map(r => r.pts), dolu, kal: duvarT }); if (!K) continue;
          const yan = q => { let b = null, bd = Infinity; for (const r of rs) { const d = inPoly(q, r.pts) ? 0 : distToBoundary(q, r.pts); if (d < bd) { bd = d; b = r; } } return b ? b.autoName || b.name || '' : ''; };
          const saftT = q => texts.some(t => SHAFT_RX.test(norm(String(t.text).split('\n')[0]).trim()) && t.p.x > q.kutu.x0 - 0.3 && t.p.x < q.kutu.x1 + 0.3 && t.p.y > q.kutu.y0 - 0.3 && t.p.y < q.kutu.y1 + 0.3);
          // çift çizgiyle çizilmiş kolon karesi eksik yer değildir
          const kolonG = q => { const k = q.kutu, w = k.x1 - k.x0, h = k.y1 - k.y0; if (q.a > 1.2 || w > 1.3 || h > 1.3) return false; return prims.some(p => { if (p.t !== 'poly' || !p.closed || p.pts.length < 4 || p.pts.length > 8) return false; const b = bbox(p.pts); return b.x0 > k.x0 - 0.12 && b.x1 < k.x1 + 0.12 && b.y0 > k.y0 - 0.12 && b.y1 < k.y1 + 0.12 && Math.abs(polyArea(p.pts)) > 0.5 * w * h; }); };
          const l = K.artan.filter(q => !saftT(q) && !kolonG(q)).slice(0, 12).map(q => ({ ip: { x: q.x, y: q.y }, a: +q.a.toFixed(2), r: +q.r.toFixed(2), kutu: q.kutu, near: yan({ x: q.x, y: q.y }) }));
          pl.disKontrol = { ic: +K.ic.toFixed(2), artan: l, top: +l.reduce((t, q) => t + q.a, 0).toFixed(2), sizinti: K.sizinti > 0.25, oda: rs.reduce((t, r) => t + r.area, 0) }; }
        if (opts.denetim) opts.denetim.veri = { segs: closureSrc.sinir, dolu, kal: duvarT };
        for (const pl of plans) { const D = pl.disKontrol; if (!D) continue; const P = closure && closure.plans.find(q => q.id === pl.id); if (P) P.dis = D;
          if (D.sizinti) D.artan = []; else if (D.artan.length && D.top >= 0.5) warnings.unshift(`${pl.name}: dış duvardan kontrolde hiçbir odaya girmeyen ${fmt(D.top)} m² yer kaldı; en büyüğü ${fmt(D.artan[0].a)} m²${D.artan[0].near ? ', ' + D.artan[0].near + ' yanında' : ''}. Planda kırmızı çerçeveyle işaretli.`); }
        dbg('dış duvardan kontrol: ' + plans.filter(p => p.disKontrol).map(p => p.name + ' artan ' + p.disKontrol.top + (p.disKontrol.sizinti ? ' SIZINTI' : '')).join('; ')); } catch (e) { asamaHatasi('dış kontrol', e); } }
    let merdivenler = []; if (mode !== 'kalip' && rooms.length && plans.length && MEK.merdivenler) { try { const t0 = Date.now(); merdivenler = merdivenBul(prims, roleOf, plans, rooms, doors.concat(windows)); dbg('merdiven: ' + merdivenler.map(m => m.plan + ' ' + m.n + ' basamak' + (m.odaAd ? ' (' + m.odaAd + ')' : '')).join(', ') + ' ' + (Date.now() - t0) + ' ms'); } catch (e) { asamaHatasi('merdiven', e); } }
    const ulke = ulkeBul(prims, opts && opts.unit);
    if (BINDIRME.length) warnings.push(`Planın üstüne konmuş kalıp planı (${BINDIRME.length} katman: ${BINDIRME.join(', ')}) oda ve duvar hesabına katılmadı.`);
    if (OLCUM.length) { let tut = 0; const fark = []; for (const o of OLCUM) { const b = bbox(o.pts), R = rooms.filter(r => r.ip && r.ip.x > b.x0 && r.ip.x < b.x1 && r.ip.y > b.y0 && r.ip.y < b.y1 && inPoly(r.ip, o.pts)), a = R.reduce((t, r) => t + r.area, 0); if (!R.length) continue; if (Math.abs(a - o.area) <= Math.max(0.05, 0.015 * o.area)) tut++; else if (R.length === 1) fark.push(`${R[0].autoName} çizgi ${fmt(o.area)} m², araç ${fmt(a)} m²`); }
      warnings.push(`Duvarların üstünden geçilmiş ${OLCUM.length} kapalı ölçüm çizgisi oda sınırına katılmadı; ${tut} tanesinin alanı aracın bulduğu odayla tutuyor.${fark.length ? ' Farklı olanlar: ' + fark.slice(0, 6).join('; ') + '.' : ''}`); }
    let projeIpucu = null; try { projeIpucu = projeIpucuBul(prims, fl.inserts, kalip, rooms); } catch (e) { asamaHatasi('proje türü', e); }
    // katları üst üste oturtup denetle: kolon kolonun, şaft şaftın üstüne gelmeli; planla görünüş ve kesit tutmalı
    // planlarda çizilmiş merdiven çizgileri: 3 boyutluda üst döşemenin merdivenin üstünde sürüp sürmediğine bunlarla karar verilir
    const merCizgi = merdivenler.length ? prims.filter(p => p.a && p.b && roleOf(p.layer) === 'stair').map(p => ({ a: p.a, b: p.b })) : [];
    let birlesik = null; if (BIR) { try { const t0 = Date.now(); birlesik = BIR.modeldenYap({ rooms, plans, prims, kalip, mode, gorunusEs, merdivenler }, roleOf); if (birlesik) dbg(`bindirme: ${birlesik.kat.length} kat, ${birlesik.bulgu.length} bulgu, ${Date.now() - t0} ms`); } catch (e) { asamaHatasi('bindirme', e); } }
    // döşeme kotu yazılmamış katlar üst üste oturtulamaz ama kolonları ayrıca tutulur: statik projeyle kat adından ve kolonlardan eşlenir
    let kotsuzKat = null; if (BIR && BIR.katOku && !['kalip', 'tesisat'].includes(mode)) { try { const L = plans.filter(p => p.bbox && !p.ayriYapi && !Number.isFinite(p.kot) && (p.rooms || []).length && (p.bbox.x1 - p.bbox.x0) * (p.bbox.y1 - p.bbox.y0) > 25).slice(0, 30).map(p => ({ id: p.id, kolon: BIR.katOku(prims, roleOf, p.bbox, {}).kolon.map(z => ({ x: z.x, y: z.y, w: z.w, h: z.h, A: z.A })) })).filter(k => k.kolon.length >= 4); if (L.length) kotsuzKat = L; } catch (e) { asamaHatasi('kotsuz kat', e); } }
    // iki plana bölünmüş merdiven: alt katın planı ilk basamakları, üst katın planı son basamakları çizer; basamaklar üst üste oturtulup tek kol yapılır
    if (birlesik && merdivenler.length > 1) { try { const n = sonKatInis(merdivenler, birlesik, cati, texts, rooms); if (n) dbg('son katta alttan gelen merdiven: ' + n); } catch (e) { asamaHatasi('son kat merdiveni', e); } }
    if (birlesik && merdivenler.length > 1) { try { const n = kolBirlestir(merdivenler, birlesik); if (n) dbg('iki plana bölünmüş merdiven birleştirildi: ' + n); } catch (e) { asamaHatasi('kol birleştirme', e); } }
    // en üst katta merdivenin üstünde kat yoktur: holün tavanı basamakların üstünde de sürer
    if (birlesik && mode !== 'kalip') { const K = birlesik.kat.filter(k => k.bagli && Number.isFinite(k.kot) && rooms.some(r => r.plan === k.id)); if (K.length > 1) for (const r of rooms) { if (!r.merdivenAlan) continue; const k = K.find(k => k.id === r.plan); if (k && !K.some(q => q.kot > k.kot + 1.5 && (!q.blok || !k.blok || q.blok === k.blok))) r.tavanEk = r.merdivenAlan; } }
    if (merdivenler.length > 1 && birlesik && mode !== 'kalip') { try { const n = merdivenYon(merdivenler, birlesik); if (n) dbg('yönü üst üste katlardan düzelen merdiven: ' + n); } catch (e) { asamaHatasi('merdiven yönü', e); } }
    if (merdivenler.length && mode !== 'kalip') { try { const n = merdivenAlti(merdivenler, birlesik, rooms, plans); if (n) dbg('altında döşeme olan merdiven: ' + merdivenler.filter(m => m.altAlan).map(m => `${m.plan} ${m.odaAd} ${m.altAlan} m²`).join(', ')); } catch (e) { asamaHatasi('merdiven altı', e); } }
    if (birlesik && mode !== 'kalip') { try { const k = kardesIsle(rooms, doors, windows, birlesik, getWallQuery()); if (k.kapi + k.kenar) { dbg('aynı katlardan işlenen: ' + JSON.stringify(k)); if (k.kapi) warnings.push(`${k.kapi} kapı bu katta bulunamadı, aynı çizilmiş öteki kattan alındı.`); } } catch (e) { asamaHatasi('kardeş kapı', e); } }
    // çatı planı yoksa: her yapının üstünde bir çatı vardır; en üst katın dış hattından tahmin edilir, toplama katılmaz
    if (CAT && mode !== 'kalip' && mode !== 'tesisat' && !cati.length && rooms.length >= 3) { try { const t = catiTahmin(rooms, plans, birlesik); if (t) { cati.push(t); dbg('çatı planı yok, tahmin: ' + t.ustKat + ' ' + t.plan.toFixed(1) + ' m²'); } } catch (e) { asamaHatasi('çatı tahmini', e); } }
    if (gorunusEs) gorunusEs.yok = gorunusEs.yok.map(y => ({ mid: y.w.mid, w: y.w.w, plan: y.plan && y.plan.id, ad: y.ad })); // sayfaya plan nesnesi taşınmasın
    // antetteki "KAT ADEDİ: B+Z+4": tek "NORMAL KAT PLANI" paftası kaç kat içindir, bulunan katlar antetle tutuyor mu
    let katAdedi = []; if (mode !== 'kalip' && mode !== 'tesisat') try { katAdedi = KAT_ADEDI; katAdediIsle(katAdedi, plans, checks, t => DUZEN.sira ? DUZEN.sira(t.p) : ''); } catch (e) { asamaHatasi('kat adedi', e); }
    // odanın içinde, sınırına değmeden duran bölme ve kolon yüzleri: çevrede yoktur, sıva ve seramikte ayrıca sayılır
    if (mode !== 'kalip' && mode !== 'tesisat' && MEK.icYuzey) try { const wq = getWallQuery(); if (wq) { const uc = p => { const a = p.pts[0], c = p.pts[p.pts.length - 1]; return Math.hypot(a.x - c.x, a.y - c.y) < 0.012; }, kol = prims.filter(p => p.t === 'poly' && p.pts.length >= (p.closed ? 4 : 5) && p.pts.length <= 40 && (p.closed || uc(p)) && !isFurniture(p) && (roleOf(p.layer) === 'column' || roleOf(p.layer) === 'wall')).map(p => !p.closed || uc(p) ? p.pts.slice(0, -1) : p.pts).filter(p => { const b = bbox(p), a = Math.abs(polyArea(p)); return a >= 0.04 && a <= 3 && a > 0.6 * (b.x1 - b.x0) * (b.y1 - b.y0); });
        let nI = 0; for (const r of rooms) { if (!r.pts || r.pts.length < 3 || r.boslukTur || (r.tahmin && r.tahmin.tur === 'balkon') || /BALKON|TERAS|BAHCE|MERDIVEN|ASANSOR|SAFT/.test(norm(r.autoName || ''))) continue; const b = bbox(r.pts), dis = rooms.filter(o => o !== r && o.pts && o.ip && o.area < r.area && o.ip.x > b.x0 && o.ip.x < b.x1 && o.ip.y > b.y0 && o.ip.y < b.y1 && inPoly(o.ip, r.pts)).map(o => o.pts);
          const q = MEK.icYuzey(r, wq(b.x0 - 0.4, b.y0 - 0.4, b.x1 + 0.4, b.y1 + 0.4), kol, dis); if (q) { r.icYuz = q; nI++; for (const t of r.texts || []) { const z = norm(String(t.text)).match(/^\s*H\s*[:=]\s*(\d{2,3})\s*CM\s*$/); if (z && +z[1] >= 20 && +z[1] <= 160 && t.p) (q.alcak = q.alcak || []).push({ x: t.p.x, y: t.p.y, h: +z[1] / 100 }); } } } if (nI) dbg('oda içi bölme yüzü ' + nI + ' odada ' + rooms.reduce((t, r) => t + (r.icYuz ? r.icYuz.boy : 0), 0).toFixed(1) + ' m'); } } catch (e) { asamaHatasi('oda içi yüz', e); }
    if (mode !== 'kalip' && mode !== 'tesisat') try { const n = tavanBolgeleri(rooms, texts, getWallQuery(), texts.some(t => /TAVAN KOTU/.test(norm(String(t.text)))) ? prims.filter(p => (p.t === 'seg' || p.t === 'poly') && !isFurniture(p) && /SIVA|KIRIS|TAVAN|PLASTER|BEAM/.test(norm(p.layer))).flatMap(p => p.t === 'seg' ? [[p.a, p.b]] : p.pts.map((q, i) => [q, p.pts[(i + 1) % p.pts.length]]).slice(0, p.closed ? undefined : -1)).filter(([a, c]) => Math.hypot(c.x - a.x, c.y - a.y) >= 0.25) : []); if (n) dbg('alçak tavanlı bölge ' + n + ' ' + JSON.stringify(rooms.flatMap(r => (r.tavanBolge || []).map(z => [r.autoName, z.kot, z.fark, z.alan, z.duvar, z.basamak])))); } catch (e) { asamaHatasi('tavan kotu', e); }
    // iki odanın arasında, kapı boyunda (2,10 m ve üstü) yazılmış ve ucunda kanadı çizili doğrama pencere değil kapıdır: içinde kapısı olan parmaklık, camlı bölme kapısı
    if (mode !== 'kalip' && mode !== 'tesisat') { const Y = prims.filter(p => p.t === 'arc' && p.r > 0.5 && p.r < 1.4 && Math.abs(p.sweep || 0) > 1.2 && Math.abs(p.sweep || 0) < 1.95); let n = 0; if (Y.length) for (let i = windows.length - 1; i >= 0; i--) { const w = windows[i], K = (w.rooms || []).map(k => rooms.find(r => r.key === k)).filter(Boolean); if (!w.mid || !w.code || !(w.h >= 2.1 && w.h <= 2.6) || w.w > 2.6 || K.length !== 2 || w.src === 'cam kenar' || K.some(r => r.boslukTur || r.disTur || (r.tahmin && r.tahmin.tur === 'balkon') || /BALKON|TERAS|VERANDA|LOGIA/.test(norm(r.autoName || '')))) continue;
        const y = Y.find(p => (Math.abs(p.r - w.w) < 0.15 || Math.abs(p.r * 2 - w.w) < 0.15) && Math.abs(Math.hypot(p.c.x - w.mid.x, p.c.y - w.mid.y) - w.w / 2) < 0.25); if (!y || doors.some(d => d.mid && Math.hypot(d.mid.x - w.mid.x, d.mid.y - w.mid.y) < w.w / 2 + 0.2)) continue; windows.splice(i, 1); delete w.sill; delete w.hVars; doors.push(Object.assign(w, { metal: /^DP/.test(w.code) || undefined, not: 'kanadı çizili doğrama', noArc: true })); n++; } if (n) dbg('kanadı çizili doğrama kapı sayıldı ' + n); }
    // üst katta tek yanı oda, öbür yanı boşluk olan "P" yazılı doğrama kapı değil, yerden başlayan penceredir (balkona açılıyorsa öbür yanında balkon vardır)
    if (mode !== 'kalip' && mode !== 'tesisat') { let n = 0; for (let i = doors.length - 1; i >= 0; i--) { const d = doors[i]; if (!/^P[ -]?\d/.test(norm(d.code || '')) || !d.mid || d.balkonKapisi || (d.rooms || []).length !== 1 || !(d.w >= 1.2)) continue; const r = rooms.find(r => r.key === d.rooms[0]), p = r && plans.find(p => p.id === r.plan); if (!p || !/(^|[^0-9])(\d{1,2})\s*\.?\s*(NORMAL )?KAT|BIRINCI|IKINCI|UCUNCU|DORDUNCU|BESINCI|ALTINCI|YEDINCI|SEKIZINCI|DOKUZUNCU|ONUNCU|NORMAL KAT/.test(norm(p.title || p.name || '')) || /BODRUM|ZEMIN|CATI/.test(norm(p.title || p.name || ''))) continue; const b = d.esik && d.esik.length === 4 ? { x: (d.esik[0].x + d.esik[1].x + d.esik[2].x + d.esik[3].x) / 4, y: (d.esik[0].y + d.esik[1].y + d.esik[2].y + d.esik[3].y) / 4 } : d.mid; if (rooms.some(q => q !== r && q.plan === r.plan && q.pts && distToBoundary(b, q.pts) < 0.6)) continue; doors.splice(i, 1); d.mid = b; d.sill = 0; delete d.garaj; windows.push(d); n++; } if (n) dbg('boşluğa bakan P doğraması pencere sayıldı ' + n); }
    // iki kat yüksek salon iki kat planında da çizilir: alt kata sığmayan yazılı büyük kapı üst katta ikinci kapı değil, aynı kapının üst parçasıdır
    if (mode !== 'kalip' && mode !== 'tesisat') { let n = 0; const G = doors.filter(d => d.src === 'kapı yazısı' && d.mid && (d.rooms || []).length); for (const d of G) { const r = rooms.find(r => r.key === d.rooms[0]); if (!r || !r.bbox) continue; const p = plans.find(p => p.id === r.plan); for (const a of G) { if (a === d || a.ustParca || a.w !== d.w || a.h !== d.h) continue; const q = rooms.find(z => z.key === a.rooms[0]), k = q && plans.find(p => p.id === q.plan); if (!k || !p || k === p || !(k.kot < p.kot) || !(k.H > 0) || !(d.h > k.H - 0.1)) continue; if (Math.abs(q.area - r.area) > 0.01 * r.area || Math.abs((d.mid.x - r.bbox.x0) - (a.mid.x - q.bbox.x0)) > 0.3 || Math.abs((d.mid.y - r.bbox.y0) - (a.mid.y - q.bbox.y0)) > 0.3) continue; if (plans.some(z => z !== k && z !== p && z.kot > k.kot && z.kot < p.kot)) continue; d.ustParca = true; /* kapı döşemeyi geçiyor: salonun iki katı arasında döşeme yok, döşemesi altta, tavanı üstte birer kezdir */ if (r.area > 40 && !r.altVar && !q.ustVar) { r.altVar = q.key; q.ustVar = r.key; } d.gecis = true; d.garaj = false; d.h = Math.max(0.1, +(d.h - k.H).toFixed(2)); d.not = 'alt kattaki ' + d.label + ' kapının bu kata çıkan üst parçası'; n++; break; } } if (n) dbg('iki kat yüksek kapının üst parçası ' + n); }
    for (const o of doors) if (o.kapak || o.garaj || o.asansor || (o.rooms || []).some(k => { const r = rooms.find(r => r.key === k); return r && /YANGIN|KAZAN|TRAFO|SIGINAK|JENERATOR|TELEKOM ODA|ENERJI ODA|ELEKTRIK (ODA|PANO)|ISI MERKEZ/.test(norm(r.autoName || '')); })) o.metal = true; // 3 boyutluda ahşap değil metal görünür
    // iki yanı cam olan kapının duvarı da eşiği de yoktur: yeri kapalı duran kanadıdır, yoksa 3 boyutluda açık kanadın yanında, odanın içinde durur
    { let n = 0; const Y = kanatYay(prims); for (const d of doors) { if (d.esik || d.wall >= 0 || !d.mid) continue; const P = kapaliKanat(d, rooms, Y); if (!P) continue; const m = { x: (P[0].x + P[1].x) / 2, y: (P[0].y + P[1].y) / 2 }; if (!(d.rooms || []).some(k => { const r = rooms.find(r => r.key === k); return r && r.pts && distToBoundary(m, r.pts) < 0.35; })) continue; d.mid = m; { const l = Math.hypot(P[1].x - P[0].x, P[1].y - P[0].y) || 1; d.kanatYon = { ux: (P[1].x - P[0].x) / l, uy: (P[1].y - P[0].y) / l }; } n++; } if (n) dbg('camların arasındaki kapı yerine oturdu ' + n); }
    if (mode !== 'kalip' && mode !== 'tesisat') katCogalt({ rooms, plans, doors, windows, walls, items, warnings }, (opts && opts.katRep) || {});
    if (walls.length) try { const n = uzakDuvarlar(doors, windows, walls, rooms); if (n) dbg('kolonun öbür yanındaki duvara bağlanan boşluk ' + n); } catch (e) { asamaHatasi('uzak duvar', e); }
    let kirisler = null; if (KIRUST && KIRUST.serit.length && walls.length) try { const M = new Map(); for (const k of KIRUST.serit) { const m = { x: (k.a.x + k.b.x) / 2, y: (k.a.y + k.b.y) / 2 }; for (const p of plans) if (p.bbox && m.x > p.bbox.x0 - 1 && m.x < p.bbox.x1 + 1 && m.y > p.bbox.y0 - 1 && m.y < p.bbox.y1 + 1) (M.get(p.id) || M.set(p.id, []).get(p.id)).push(k); } kirisler = KIR.uygula({ walls, doors, windows }, M, 'ust'); kirisler.n = KIRUST.n; kirisler.bulunan = KIRUST.bulunan; } catch (e) { asamaHatasi('kiriş altı', e); }
    if (mode !== 'kalip' && mode !== 'tesisat') { try { terasOrtu(rooms, plans, birlesik, cati); tezgahlar(rooms, prims); } catch (e) { asamaHatasi('teras ve tezgâh', e); } }
    let odaYazi = null; if (mode !== 'kalip' && mode !== 'tesisat') try { odaYazi = odaYazilari(rooms, plans, texts, nameTexts.filter(isStrongLabel)); } catch (e) { asamaHatasi('oda yazıları', e); }
    if (mode !== 'kalip' && mode !== 'tesisat') { const n = giydirme(windows, texts); if (n) dbg('giydirme cephe camı ' + n); }
    // etiketi olmayan pencere: etiketli pencerelerin en az %70'i aynı yükseklikteyse (küçük havalandırma pencereleri dışında) o yükseklik alınır, genel varsayılan değil
    { const E = windows.filter(w => w.h > 0 && w.code && w.w > 0.6), say = new Map(); for (const w of E) { const k = w.h.toFixed(2); say.set(k, (say.get(k) || 0) + 1); } const en = [...say].sort((p, q) => q[1] - p[1])[0]; if (en && en[1] >= 6 && en[1] >= 0.7 * E.length) { let n = 0; for (const w of windows) if (!w.h && !w.hVars && !w.icBolme && w.w > 0.6 && w.w <= 3.2 && !w.camYuz && !w.giydirme) { w.hVars = +en[0]; w.hKomsu = true; n++; } if (n) dbg('etiketsiz ' + n + ' pencereye etiketlilerin yüksekliği ' + en[0]); } }
    for (const w of windows) if (w.icBolme && !w.h) { const r = rooms.find(r => (w.rooms || []).includes(r.key)), p = r && plans.find(p => p.id === r.plan); w.hVars = Math.max(2.1, ((p && p.H) || 3) - 0.15); }
    return { mode, kirisler, rooms, plans, odaYazi, skippedViews, checks, cati, gezgin, kalip, tesisat, gorunusEs, birlesik, items, doors, windows, walls, closure, merdivenler, merCizgi, prims: OLCUM.length ? prims.map(p => p.layer === '__OLCUM' ? Object.assign({}, p, { layer: p.asil }) : p) : prims, olcumler: OLCUM, kotsuzKat, inserts: fl.inserts, warnings, ulke, projeIpucu, extent: allPts.length ? bbox(allPts) : { x0: 0, y0: 0, x1: 1, y1: 1 } };
  }



  // ---------------- tek paftada çizilmiş aynı katlar ("2.,3. KAT PLANI", "1-5. NORMAL KAT PLANI") ----------------
  /** Kat planı başlığındaki kat numaraları: [2,3]; tek kat, bodrum ya da zemin adı geçiyorsa null. */
  function katNumaralari(title) {
    const s0 = norm(String(title || '')).replace(/[+\-±]?\s*\d{1,3}[.,]\d{2}\b/g, ' ').replace(/\b(OLCEK|O)\s*[:=]?\s*1\s*[\/\\]\s*\d+/g, ' ');
    if (/BODRUM|ZEMIN|ASMA|CATI|TERAS|TEMEL/.test(s0)) return null;
    const i = s0.search(/(^|[^A-Z])(NORMAL )?KAT(LAR|I|LARI)?([^A-Z]|$)/); if (i < 0) return null;
    const pre = s0.slice(0, i + 1), son = (s0.slice(i).match(/KAT[^()]*\(([^)]*)\)/) || [])[1] || '';
    for (const x of [pre, son]) {
      const t = x.replace(/(\d{1,2})\s*\./g, '$1 ').replace(/\s+VE\s+/g, ',').trim(); if (!/^\D{0,3}\d{1,2}(\s*[-–,&+ ]\s*\d{1,2})+\D{0,8}$/.test(t)) continue;
      const n = t.match(/\d{1,2}/g).map(Number); if (n.some(v => v < 1 || v > 60)) continue;
      if (n.length === 2 && /\d\s*[-–]\s*\d/.test(t) && n[1] > n[0]) { const l = []; for (let v = n[0]; v <= n[1]; v++) l.push(v); return l; }
      if (n.every((v, k) => !k || v > n[k - 1])) return n;
    }
    return null;
  }
  /** Tek paftada çizilmiş aynı katların odaları, kapıları, pencereleri ve duvarları kat sayısı kadar çoğaltılır. kr: { planId: kat sayısı } elle girilen. */
  /** Antetteki kat adedi ile okunan kat planlarını karşılaştırır. A: MEK.katAdedi çıktısı; checks.summary ve checks.katIssues'a yazar, plan.antetKat'ı doldurur. */
  function katAdediIsle(A, plans, checks, blokOf) {
    checks.katIssues = checks.katIssues || []; checks.katAdedi = [];
    for (const p of plans) if (p.katOku && /ZEMIN/.test(norm(p.title || ''))) { const z = plans.find(q => q !== p && (q.blok || '') === (p.blok || '') && MEK.katlar(q.title || '').join() === 'Z'); checks.katIssues.push(`${fmtK(p.kot)} kotundaki paftanın antetinde de "${String(p.title).split('\n')[0].trim()}" yazıyor${z ? `; ${fmtK(z.kot)} kotunda ayrı bir zemin kat paftası var` : ''}. Bu pafta bodrum kat olarak okundu, antetteki adı düzeltilmeli.`); }
    plans = plans.filter(p => !p.ayriYapi); if (!A.length || !plans.length) return;
    const grup = new Map(); for (const a of A) { const b = blokOf(a) || ''; if (!grup.has(b)) grup.set(b, new Map()); const m = grup.get(b); m.set(a.ad, Object.assign({}, a, { n: ((m.get(a.ad) || {}).n || 0) + 1 })); }
    const blk = [...new Set(plans.map(p => p.blok || ''))]; const KA = k => k === 'Z' ? 'zemin kat' : k === 'A' ? 'asma kat' : k === 'C' ? 'çatı katı' : /^B/.test(k) ? (k === 'B1' ? 'bodrum kat' : k.slice(1) + '. bodrum kat') : k + '. kat';
    for (const [b, m] of grup) { const P = plans.filter(p => b ? p.blok === b || p.ortak : !p.blok); if (!P.length || (b && !P.some(p => p.blok === b))) continue; if (!b && blk.filter(Boolean).length >= 2) continue; // bloklu dosyada bloksuz sıra (kulübe, sosyal tesis) ayrı yapıdır
      // aynı dosyada farklı adetler yazılıysa (iki yapı) en çok yazılanı, eşitse en çok katlısı
      const a = [...m.values()].sort((x, y) => y.n - x.n || y.toplam - x.toplam)[0], S = new Set(), nP = []; for (const p of P) { const k = MEK.planKatlari(p); if (k.includes('N')) nP.push(p); k.forEach(q => { if (q !== 'N') S.add(q); }); }
      const say = [...S].filter(k => /^\d+$/.test(k)).map(Number).sort((x, y) => x - y), bod = [...S].filter(k => /^B/.test(k)).length, on = b ? b + ': ' : ''; if (!S.size && !nP.length && P.every(p => !p.title)) { // paftada kat adı hiç yazmıyor: yalnız sayı karşılaştırılır
        const n = P.filter(p => p.rooms && p.rooms.length >= 2).length; if (!n) continue; checks.katAdedi.push({ blok: b, yazi: a.ad, ok: n === a.toplam }); if (n === a.toplam) checks.summary.push(`${on}Kat adedi: antette ${a.ad} (${a.toplam} kat) yazıyor, çizimde ${n} kat planı bulundu; tutuyor.`); else if (n > a.toplam + 1) checks.katIssues.push(`${on}Kat adedi: antette ${a.ad} (${a.toplam} kat) yazıyor, çizimde adı yazılmamış ${n} kat planı bulundu. Fazla olan bir kopya olabilir.`); continue; }
      // yazılı kat adedinden, tek "NORMAL KAT PLANI" paftasının kaç kat olduğu
      if (nP.length === 1 && a.normal > say.length) { nP[0].antetKat = a.normal - say.length; if (nP[0].antetKat > 1) for (let i = 1; i <= a.normal; i++) if (!S.has(String(i))) S.add(String(i)); }
      const nor = [...S].filter(k => /^\d+$/.test(k)).map(Number), eksik = [], fazla = []; if (a.yalnizToplam) { const n = S.size - (S.has('C') ? 1 : 0) + (nP.length && !nP[0].antetKat ? nP.length : 0); if (n !== a.toplam && n + (S.has('C') ? 1 : 0) !== a.toplam) (n < a.toplam ? eksik : fazla).push(`${Math.abs(a.toplam - n)} kat`); }
      else { if (a.zemin && !S.has('Z')) eksik.push('Z'); if (!a.zemin && S.has('Z')) fazla.push('Z'); for (let i = 1; i <= a.bodrum; i++) if (i > bod) eksik.push('B' + i); if (bod > a.bodrum) for (const k of [...S].filter(k => /^B/.test(k)).sort().slice(a.bodrum)) fazla.push(k);
        if (!nP.length || nP[0].antetKat) for (let i = 1; i <= a.normal; i++) if (!nor.includes(i)) eksik.push(String(i)); for (const i of nor) if (i > a.normal) fazla.push(String(i)); if (a.asma && !S.has('A')) eksik.push('A'); if (a.cati && !S.has('C')) eksik.push('C'); }
      const sir = k => k === 'Z' ? 0 : /^B/.test(k) ? -k.slice(1) : k === 'A' ? 0.5 : k === 'C' ? 99 : +k, ad = L => { const n = L.filter(k => /^\d+$/.test(k)).map(Number).sort((x, y) => x - y), o = L.filter(k => !/^\d+$/.test(k)).sort((x, y) => sir(x) - sir(y)), ar = n.length > 3 && n[n.length - 1] - n[0] === n.length - 1 ? `${n[0]} ile ${n[n.length - 1]} arası katlar` : n.length ? n.join(', ') + '. kat' : ''; return o.filter(k => sir(k) <= 0.5).map(KA).concat(ar || [], o.filter(k => sir(k) > 0.5 || Number.isNaN(sir(k))).map(k => /kat$/.test(k) ? k : KA(k))).join(', '); };
      const bul = ad([...S]) || `${P.length} kat planı`; checks.katAdedi.push({ blok: b, yazi: a.ad, bulunan: [...S].sort((x, y) => sir(x) - sir(y)), ok: !eksik.length && !fazla.length });
      if (!eksik.length && !fazla.length) checks.summary.push(`${on}Kat adedi: antette ${a.ad} yazıyor; okunan katlar ${bul}. Tutuyor.`);
      else checks.katIssues.push(`${on}Kat adedi: antette ${a.ad} yazıyor; okunan katlar ${bul}. ${[eksik.length ? 'Paftası bulunamayan: ' + ad(eksik) : '', fazla.length ? 'Antette olmayan: ' + ad(fazla) : ''].filter(Boolean).join('. ')}.`); }
  }
  function katCogalt(M, kr) {
    const yalin = pl => { const n = String(pl.name || ''); return pl.blokOn && n.startsWith(pl.blokOn) ? n.slice(pl.blokOn.length) : n; };
    const say = pl => katNumaralari(pl.title) || (/^\D*\d{1,2}\s*\./.test(yalin(pl)) ? katNumaralari(yalin(pl)) : null);
    const tek = new Set(M.plans.map(pl => (say(pl) ? null : (norm(String(pl.title || pl.name || '')).match(/^\D{0,3}(\d{1,2})\s*\.?\s*(NORMAL )?KAT/) || [])[1])).filter(Boolean).map(Number));
    for (const pl of M.plans.slice()) {
      const L0 = say(pl), L = L0 ? L0.filter(v => !tek.has(v)) : null, oto = L && L.length > 1 ? L.length : pl.antetKat > 1 ? pl.antetKat : 1, n = kr[pl.id] >= 1 ? Math.min(60, Math.round(kr[pl.id])) : oto;
      pl.katAd = pl.name; pl.katSay = n; pl.katOto = oto; if (n < 2 || !pl.rooms.length) continue;
      const ad = i => L && L.length === n ? `${pl.blokOn || ''}${L[i]}. Kat Planı` : i ? `${pl.katAd} (${i + 1})` : pl.katAd, ana = pl.rooms.slice(), anaS = new Set(ana);
      const od = M.rooms.filter(r => anaS.has(r.key)), kp = M.doors.filter(d => (d.rooms || []).some(k => anaS.has(k))), pn = M.windows.filter(d => (d.rooms || []).some(k => anaS.has(k)));
      const du = M.walls.map((w, i) => [w, i]).filter(q => q[0].plan === pl.id), it = M.items.filter(q => q.room && anaS.has(q.room));
      pl.name = ad(0); let yer = M.plans.indexOf(pl);
      for (let i = 1; i < n; i++) { const ek = '#' + (i + 1), k2 = k => anaS.has(k) ? k + ek : k, ix = new Map();
        const p2 = Object.assign({}, pl, { id: pl.id + ek, name: ad(i), rooms: ana.map(k2), kopyaOf: pl.id, kot: pl.kot !== null && pl.kot !== undefined && pl.H > 0 ? +(pl.kot + pl.H * i).toFixed(3) : pl.kot, kotPair: null }); M.plans.splice(++yer, 0, p2);
        for (const r of od) M.rooms.push(Object.assign({}, r, { key: k2(r.key), plan: r.plan === pl.id ? p2.id : r.plan, tekrar: r.key }));
        for (const [w, j] of du) { ix.set(j, M.walls.length); M.walls.push(Object.assign({}, w, { plan: p2.id })); }
        for (const [src, arr] of [[kp, M.doors], [pn, M.windows]]) for (const d of src) arr.push(Object.assign({}, d, { rooms: d.rooms.map(k2), tekrar: true }, d.wall != null && ix.has(d.wall) ? { wall: ix.get(d.wall) } : null, d.plan === pl.id ? { plan: p2.id } : null));
        for (const q of it) M.items.push(Object.assign({}, q, { room: k2(q.room), tekrar: true })); }
      M.warnings.push(`${pl.katAd} tek paftada ${n} kat için çizilmiş${pl.antetKat === n ? ' (antetteki kat adedinden)' : ''}; odaları, kapıları ve duvarları ${n} kat olarak sayıldı. Sayı yanlışsa kat tablosundaki "Kaç kat" kutusundan değiştirin.`);
    }
    if (M.plans.length > 1 && M.plans.every(p => Number.isFinite(p.kot))) M.plans.sort((a, b) => a.kot - b.kot); // alttan üste
    M.rooms.forEach((r, i) => { r.idx = i; });
  }

  // ---------------- kapanış denetimi: dıştan dışa alan = odalar + duvar + kapı eşiği + pencere + şaft + kolon ----------------
  function openEdges(rooms, wq, ops, opSegs) {
    if (!wq) return;
    opSegs = (opSegs || []).map(s => ({ a: s.a, b: s.b, x0: Math.min(s.a.x, s.b.x), x1: Math.max(s.a.x, s.b.x), y0: Math.min(s.a.y, s.b.y), y1: Math.max(s.a.y, s.b.y) }));
    const TOL = 0.06, STEP = 0.05, MINRUN = 0.6;
    const dSeg = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy; let t = l2 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy); };
    for (const r of rooms) {
      r.openLen = 0; r.openRuns = []; r.openSegs = [];
      if (!r.pts || r.pts.length < 3 || !(r.perim > 0)) continue;
      const bb = bbox(r.pts);
      const wsegs = wq(bb.x0 - 0.5, bb.y0 - 0.5, bb.x1 + 0.5, bb.y1 + 0.5);
      if (wsegs.length < 3) continue;
      const segs = wsegs.concat(opSegs.filter(s => s.x1 > bb.x0 - 0.5 && s.x0 < bb.x1 + 0.5 && s.y1 > bb.y0 - 0.5 && s.y0 < bb.y1 + 0.5));
      const near = ops.filter(o => o.mid && o.w > 0 && o.mid.x > bb.x0 - 3 && o.mid.x < bb.x1 + 3 && o.mid.y > bb.y0 - 3 && o.mid.y < bb.y1 + 3);
      const n = r.pts.length; let open = 0, run = 0; const runs = [];
      // açıklık yalnız kendi duvarı boyunca kapalı sayılır: köşedeki pencere, yanındaki korkuluğu ya da açık kenarı kapatmaz (yaylı kapının orta noktası duvarda olmayabilir, onda aranmaz)
      const acYon = new Map(); for (const o of near) { if (o.c) continue; let en = null; for (let i = 0; i < n; i++) { const a = r.pts[i], b = r.pts[(i + 1) % n], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 0.3) continue; const d = dSeg(o.mid, a, b); if (!en || d < en.d) en = { d, ux: (b.x - a.x) / L, uy: (b.y - a.y) / L }; } if (en) acYon.set(o, en); }
      let yer = []; const yerler = []; const close = () => { if (run >= MINRUN) { open += run; runs.push(run); yer.forEach(u => { u.kosu = runs.length; }); yerler.push(...yer); } run = 0; yer = []; };
      for (let i = 0; i < n; i++) {
        const a = r.pts[i], b = r.pts[(i + 1) % n], L = Math.hypot(b.x - a.x, b.y - a.y);
        const k = Math.max(1, Math.round(L / STEP));
        for (let j = 0; j < k; j++) {
          const t = (j + 0.5) / k, p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
          const onWall = segs.some(s => dSeg(p, s.a, s.b) <= TOL);
          const onOp = !onWall && near.some(o => { if (Math.hypot(p.x - o.mid.x, p.y - o.mid.y) > Math.max(o.w, o.wDrawn || 0) / 2 + 0.35) return false; const y = acYon.get(o); if (!y) return true; if (o.src === 'cam kenar' && y.d > 0.8 && !(o.rooms || []).includes(r.key)) return false; /* holün öbür ucundaki geniş cam, karşısındaki kuyunun kapısını kapatmaz */ if (Math.abs((p.x - o.mid.x) * y.uy - (p.y - o.mid.y) * y.ux) > y.d + 0.12) return false; /* balkonun önündeki korkuluk, arkasındaki pencereyle aynı hizada olsa da onun duvarı değildir */ return L < 0.3 || Math.abs((b.x - a.x) * y.uy - (b.y - a.y) * y.ux) / L < 0.5; });
          if (onWall || onOp) close(); else { run += L / k; const t0 = j / k, t1 = (j + 1) / k, u = yer[yer.length - 1]; if (u && u.i === i) u.t1 = t1; else yer.push({ i, t0, t1 }); }
        }
      }
      close();
      // ilk ve son parça çevrenin başında ve sonunda birleşiyor olabilir; bu ayrım toplamı değiştirmez
      if (r.yarik) open = Math.max(0, open - r.yarik);
      const balk = (r.tahmin && r.tahmin.tur === 'balkon') || /BALKON|BLK\b|TERAS|VERANDA|BALCON/.test(norm(r.autoName || r.name || '')); // balkonun üç yanı açıktır: çevrenin %60'ından çoğu korkuluk olabilir
      if (open > (balk ? 0.9 : 0.6) * r.perim) continue; // duvar katmanı eksik: güvenilmez, düşme
      r.openLen = open; r.openRuns = runs;
      r.openSegs = yerler.map(u => { const a = r.pts[u.i], b = r.pts[(u.i + 1) % n], q = t => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }); return { a: q(u.t0), b: q(u.t1), kosu: u.kosu }; });
    }
  }
  /** Zemin katta binaya en az bir kapıdan girilir. Antreye, hole ya da rüzgarlığa açılan kanatlı dış kapı ana giriştir; önündeki teras ya da adsız sahanlık balkon değildir:
   *  girilen kenarında korkuluk olmaz. Terasın başka kapısı da varsa (mutfak, salon) yalnız basamağın ya da kapının karşısındaki kenarı açılır.
   *  Yazar: kapı.anaGiris, oda.anaGiris, oda.girisKenar [{ a, b }]. Dönüş: { yer, kapi } */
  function anaGirisler(o) {
    const { rooms, doors, windows, plans } = o, ad = r => norm(r.autoName || r.name || ''), RK = new Map(rooms.map(r => [r.key, r])), son = { yer: 0, kapi: 0 }, pAd = p => norm(p.name || p.title || '');
    const IC = /ANTRE|GIRIS|RUZGARLIK|VESTIBUL|LOBI|FUAYE|(^|[^A-Z])HOL([^A-Z]|$)|HOLU|KORIDOR|SOFA([^A-Z]|$)|ENTRANCE|FOYER|HALL|ENTRADA|RECIBIDOR|VESTIBULO/, GECE = /GECE|YATAK/, acik = r => r.disTur === 'giris' || (r.tahmin && r.tahmin.tur === 'balkon') || /TERAS|VERANDA|BALKON|SUNDURMA/.test(ad(r));
    let Z = plans.filter(p => /ZEMIN|GIRIS KAT|GROUND FLOOR|PLANTA BAJA/.test(pAd(p))); if (!Z.length) { const q = plans.filter(p => !/BODRUM|CATI|ASMA|\d ?\. ?(NORMAL )?KAT|BASEMENT|ROOF/.test(pAd(p)) && Number.isFinite(p.kot) && Math.abs(p.kot) <= 1.5); if (q.length === 1) Z = q; } // katı bilinmeyen tek planda balkon balkon kalır
    for (const p of Z) { const rs = rooms.filter(r => r.plan === p.id), ks = new Set(rs.map(r => r.key)); let var1 = rs.some(r => r.disTur === 'giris');
      const D = doors.filter(d => d.mid && !d.gecis && !d.balkonKapisi && !d.asansor && d.w >= 0.85 && (d.rooms || []).length && d.rooms.every(k => ks.has(k))), yeni = [];
      for (const r of rs) { if (!acik(r) || r.disTur === 'giris') continue; const k = D.filter(d => d.rooms.includes(r.key) && d.rooms.some(q => q !== r.key && IC.test(ad(RK.get(q))) && !GECE.test(ad(RK.get(q))) && !acik(RK.get(q)))); if (!k.length) continue; k.forEach(d => { d.anaGiris = true; }); son.yer++; son.kapi += k.length; var1 = true;
        if (r.tahmin && /TAHMIN/.test(ad(r))) { yeni.push(r); continue; }
        r.anaGiris = true; const baska = doors.some(d => !k.includes(d) && !d.gecis && (d.rooms || []).includes(r.key)) || windows.some(w => (w.rooms || []).includes(r.key) && w.w >= 1.2), kn = r.openSegs || [];
        if (!baska) { r.girisKenar = kn.map(q => ({ a: q.a, b: q.b })); continue; }
        const kes = []; for (const q of kn) { const L = Math.hypot(q.b.x - q.a.x, q.b.y - q.a.y); if (L < 0.5) continue; const ux = (q.b.x - q.a.x) / L, uy = (q.b.y - q.a.y) / L; let e0 = Infinity, e1 = -Infinity, n = 0;
          for (const b of o.basamak) { const P = b.t === 'seg' ? [b.a, b.b] : b.pts; if (!P || P.length > 12) continue; for (let i = 0; i + 1 < P.length; i++) { const c = P[i], d = P[i + 1], l = Math.hypot(d.x - c.x, d.y - c.y); if (l < 0.8 || l > 8 || Math.abs((d.x - c.x) * uy - (d.y - c.y) * ux) / l > 0.05) continue; const t0 = (c.x - q.a.x) * ux + (c.y - q.a.y) * uy, t1 = (d.x - q.a.x) * ux + (d.y - q.a.y) * uy, u = Math.abs((c.x - q.a.x) * uy - (c.y - q.a.y) * ux), m = { x: (c.x + d.x) / 2, y: (c.y + d.y) / 2 }; if (u > 1.3 || Math.min(L, Math.max(t0, t1)) - Math.max(0, Math.min(t0, t1)) < 0.6 * l || (u > 0.06 && inPoly(m, r.pts))) continue; n++; e0 = Math.min(e0, t0, t1); e1 = Math.max(e1, t0, t1); } }
          if (n >= 2) kes.push({ q, L, ux, uy, t0: Math.max(0, e0), t1: Math.min(L, e1), n }); }
        if (!kes.length) for (const d of k) { let en = null; for (const q of kn) { const L = Math.hypot(q.b.x - q.a.x, q.b.y - q.a.y); if (L < d.w) continue; const ux = (q.b.x - q.a.x) / L, uy = (q.b.y - q.a.y) / L, t = (d.mid.x - q.a.x) * ux + (d.mid.y - q.a.y) * uy, u = Math.abs((d.mid.x - q.a.x) * uy - (d.mid.y - q.a.y) * ux); if (t < 0 || t > L || (en && en.u <= u)) continue; const w = d.w / 2 + 0.15, m = Math.max(Math.min(w, L / 2), Math.min(L - Math.min(w, L / 2), t)); en = { q, L, ux, uy, u, t0: Math.max(0, m - w), t1: Math.min(L, m + w) }; } if (en) kes.push(en); }
        r.girisKenar = kes.map(e => ({ a: { x: e.q.a.x + e.ux * e.t0, y: e.q.a.y + e.uy * e.t0 }, b: { x: e.q.a.x + e.ux * e.t1, y: e.q.a.y + e.uy * e.t1 } })); }
      const once = rooms.filter(r => /^BINA GIRISI( \d+)?$/.test(ad(r))).length; yeni.forEach((r, i) => { /* duvarı, döşemesi balkon gibi hesaplanır (cephe bu girintiyi saymaz); adı ve korkuluğu değişir */ r.anaGiris = true; r.girisKenar = (r.openSegs || []).map(q => ({ a: q.a, b: q.b })); r.autoName = 'Bina girişi' + (once + yeni.length > 1 ? ' ' + (once + i + 1) : ''); r._lbl = 'Bina girişi'; r.tahmin = Object.assign({}, r.tahmin, { guven: 0.9, kanit: ['zemin katta antrenin dış kapısı buraya açılıyor'] }); r.note = 'oda yazısı yok; zemin katta antrenin dış kapısı buraya açılıyor, bina girişi sayıldı'; });
      if (var1) continue; const on = r => { const n = ad(r); return /RUZGARLIK|GIRIS|ANTRE|VESTIBUL|ENTRANCE|FOYER/.test(n) ? 3 : IC.test(n) && !GECE.test(n) ? 2 : /MERDIVEN/.test(n) || (r.tahmin && r.tahmin.tur === 'merdiven') ? 1 : 0; }, T = D.filter(d => d.rooms.length === 1 && !acik(RK.get(d.rooms[0])) && on(RK.get(d.rooms[0]))).sort((a, b) => on(RK.get(b.rooms[0])) - on(RK.get(a.rooms[0])) || b.w - a.w); if (T.length && (on(RK.get(T[0].rooms[0])) === 3 || rs.length <= 20)) { T[0].anaGiris = true; son.kapi++; } }
    for (const d of doors) if (d.anaGiris && !/ana giriş/.test(d.not || '')) d.not = (d.not ? d.not + ', ' : '') + 'ana giriş kapısı';
    return son;
  }
  /** Duvarı olmayan oda kenarının nedeni. Hepsi okuma hatası değildir:
   *  kesim: plan orada bitiyor (blok ya da pafta sınırı); asansor: kuyunun kapı boşluğu (kapı olarak eklenir); gecis: iki oda arasında kapısız geçiş
   *  ya da projede çizgisiz ayrılmış iki alan (ikisinin alanı da projedekini tutuyor); nis: dolap, baca nişi (arkası duvarla kapalı); cam: alanı projedekini tutan odanın dışarı bakan duvarsız kenarı (cam cephe); ufak: 10 cm'den kısa artık. */
  /** Oda ile balkon arasındaki duvar boydan boya pencereyse ve pencerenin altı parapetse, o duvarın kalınlığı odanın döşemesi değildir: oda kenarı duvarın iç yüzüne çekilir. */
  function pencereAlti(rooms, windows, wq) {
    const by = new Map(rooms.map(r => [r.key, r])), balk = r => (r.tahmin && r.tahmin.tur === 'balkon') || /BALKON|TERAS|VERANDA|LOGIA|LOJYA/.test(norm(r.autoName || '')); let n = 0;
    for (const w of windows) { if (!(w.w >= 1.2) || !(w.h > 0.3 && w.h < 2.1) || w.sill === 0 || !w.mid) continue; const R = (w.rooms || []).map(k => by.get(k)).filter(Boolean); if (R.length !== 2) continue; const B = R.find(balk), A = R.find(r => r !== B); if (!B || balk(A) || A.boslukTur || A.ada || distToBoundary(w.mid, A.pts) > 0.04 || distToBoundary(w.mid, B.pts) > 0.04) continue;
      const P = A.pts, N = P.length, i = P.findIndex((p, k) => { const q = P[(k + 1) % N], L = Math.hypot(q.x - p.x, q.y - p.y); return L > w.w * 0.8 && L < w.w + 0.4 && distSeg(w.mid, p, q) < 0.04; }); if (i < 0) continue;
      const a = P[i], b = P[(i + 1) % N], z = P[(i + N - 1) % N], y = P[(i + 2) % N], L = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, yon = polyArea(P) > 0 ? 1 : -1, nx = -uy * yon, ny = ux * yon, dik = (p, q) => { const l = Math.hypot(q.x - p.x, q.y - p.y); return l > 0.45 && Math.abs((q.x - p.x) * ux + (q.y - p.y) * uy) < 0.05 * l && ((q.x - p.x) * nx + (q.y - p.y) * ny) > 0; }; if (!dik(a, z) || !dik(b, y)) continue;
      const say = new Map(); let dis = 0; for (const s of wq(Math.min(a.x, b.x) - 1.6, Math.min(a.y, b.y) - 1.6, Math.max(a.x, b.x) + 1.6, Math.max(a.y, b.y) + 1.6)) { const l = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y); if (l < 0.2 || Math.abs((s.b.x - s.a.x) * uy - (s.b.y - s.a.y) * ux) > 0.02 * l) continue; const d = (s.a.x - a.x) * nx + (s.a.y - a.y) * ny, t0 = (s.a.x - a.x) * ux + (s.a.y - a.y) * uy, t1 = (s.b.x - a.x) * ux + (s.b.y - a.y) * uy, lo = Math.min(t0, t1), hi = Math.max(t0, t1); if (hi > 0.05 && lo < L - 0.05) continue; const uz = lo >= L - 0.05 ? lo - L : -hi; if (uz > 0.8) continue; if (Math.abs(d) < 0.025) dis += l; else if (d > 0.07 && d < 0.31) { const k = Math.round(d * 100); say.set(k, (say.get(k) || 0) + l); } }
      if (dis < 0.2 || !say.size) continue; const T = [...say].sort((p, q) => q[1] - p[1])[0][0] / 100, Q = P.slice(); Q[i] = { x: a.x + nx * T, y: a.y + ny * T }; Q[(i + 1) % N] = { x: b.x + nx * T, y: b.y + ny * T }; const e = A.area, yeni = Math.abs(polyArea(Q)); if (!(yeni > 0.8 * e && yeni < e)) continue;
      A.pts = Q; A.area = yeni; A.perim = polyLen(Q, true); A.bbox = bbox(Q); A.penAlti = (A.penAlti || 0) + e - yeni; A.note = [A.note, `pencerenin altındaki duvarın yeri (${fmt(e - yeni)} m²) döşemeden düşüldü`].filter(Boolean).join('; '); n++; }
    return n;
  }
  function acikSinifla(rooms, doors, wq, KESIM) {
    const say = {}, uz = (p, q) => Math.hypot(p.x - q.x, p.y - q.y), kat = new Map(); for (const r of rooms) { if (!kat.has(r.plan)) kat.set(r.plan, []); kat.get(r.plan).push(r); }
    const icMi = (p, r) => p.x >= r.bbox.x0 && p.x <= r.bbox.x1 && p.y >= r.bbox.y0 && p.y <= r.bbox.y1 && inPoly(p, r.pts) && !(r.ada || []).some(g => inPoly(p, g.pts));
    const asn = r => r.boslukTur === 'asansor' || (r.tahmin && r.tahmin.tur === 'asansor') || (/ASANSOR/.test(norm(r.autoName || '')) && !/MAK(?!INE ?DAIRESIZ)/.test(norm(r.autoName || ''))), tutar = r => r.drawnArea > 0 ? Math.abs(r.area - r.drawnArea) <= Math.max(0.12, 0.035 * r.drawnArea) : null, yakin = r => r.drawnArea > 0 && Math.abs(r.area - r.drawnArea) <= 0.055 * r.drawnArea;
    const isaret = (s, t) => { s.tur = t; say[t] = (say[t] || 0) + 1; };
    for (const r of rooms) { if (!r.openSegs || !r.openSegs.length) continue; const yon = polyArea(r.pts) > 0 ? 1 : -1, L = kat.get(r.plan) || [];
      const boy = {}; for (const s of r.openSegs) boy[s.kosu] = (boy[s.kosu] || 0) + uz(s.a, s.b);
      for (const s of r.openSegs.slice()) { if (s.tur) continue; const u = uz(s.a, s.b); if (u < 1e-6) { isaret(s, 'ufak'); continue; } const ux = (s.b.x - s.a.x) / u, uy = (s.b.y - s.a.y) / u, nx = uy * yon, ny = -ux * yon, m = { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 };
        // odanın sınırı aynı çizgiden gidip geri dönüyorsa (kiriş ya da kot çizgisi) iki yanı da aynı odadır: duvar da cam da değildir
        if (r.openSegs.some(q => q !== s && ((uz(q.a, s.b) < 0.08 && uz(q.b, s.a) < 0.08) || (distSeg(s.a, q.a, q.b) < 0.02 && distSeg(s.b, q.a, q.b) < 0.02 && (q.b.x - q.a.x) * ux + (q.b.y - q.a.y) * uy < 0)))) { isaret(s, 'gecis'); s.yarik = true; continue; }
        if (KESIM.some(k => distSeg(s.a, k.a, k.b) < 0.08 && distSeg(s.b, k.a, k.b) < 0.08)) { isaret(s, 'kesim'); continue; }
        if (u < 0.1) { isaret(s, 'ufak'); continue; }
        const bul = t => { let e = null; const p = { x: m.x + nx * t, y: m.y + ny * t }; for (const q of L) if (q !== r && icMi(p, q) && (!e || q.area < e.area)) e = q; return e; };
        const kom0 = bul(0.04), kom = kom0 || bul(0.12), an = q => norm(q.autoName || '');
        if (kom && u <= 2.4 && ((/GIY|SOYUNMA|VESTIYER/.test(an(r)) && /YATAK|Y\. ?OD|EBEVEYN|ANTRE|HOL|GIRIS/.test(an(kom))) || (/GIY|SOYUNMA|VESTIYER/.test(an(kom)) && /YATAK|Y\. ?OD|EBEVEYN|ANTRE|HOL|GIRIS/.test(an(r))))) { isaret(s, 'gecis'); continue; } // giyinme bölümü yatak odasına açıktır
        { const mrd = q => !!q && (/^MERDIVEN/.test(an(q)) || (q.tahmin && q.tahmin.tur === 'merdiven') || q.boslukTur === 'merdiven'), hol = q => !!q && (/HOL|KORIDOR|SAHANLIK|ANTRE|GIRIS/.test(an(q)) || (q.tahmin && q.tahmin.tur === 'hol')); if ((u <= 3.6 || (u <= 8 && [r, kom].every(q => q && q.tahmin && (q.tahmin.kanit || []).some(x => /basamak çizgisinde ayrıldı/.test(x))))) && ((mrd(r) && (hol(kom) || mrd(kom))) || (hol(r) && mrd(kom)) || (hol(r) && hol(kom) && !r._adsiz && !kom._adsiz && an(r).replace(/[\s\d]+$/, '') !== an(kom).replace(/[\s\d]+$/, '')))) { isaret(s, 'gecis'); continue; } } // merdiven çıktığı hole, adı ayrı yazılmış iki hol birbirine kapısız açılır
        // karşıda, duvar kalınlığı kadar ötede aynı genişlikte ikinci bir açıklık: duvardaki boşluk
        let es = null; if (!kom0) for (const q of L) { if (q === r || !q.openSegs || !q.openSegs.length || q.bbox.x0 > m.x + 2 || q.bbox.x1 < m.x - 2 || q.bbox.y0 > m.y + 2 || q.bbox.y1 < m.y - 2) continue; for (const w of q.openSegs) { const v = uz(w.a, w.b), dx = (w.a.x + w.b.x) / 2 - m.x, dy = (w.a.y + w.b.y) / 2 - m.y, il = dx * nx + dy * ny, ya = Math.abs(dx * ux + dy * uy); if (il < 0.05 || il > 0.6 || ya > 0.2 || Math.abs(u - v) > 0.25 * Math.max(u, v) || Math.abs((w.b.x - w.a.x) * uy - (w.b.y - w.a.y) * ux) > 0.05 * v) continue; es = { q, w, il }; } }
        if (kom && (r.gecisPayi || kom.gecisPayi) && u <= 6) { isaret(s, 'gecis'); continue; } // duvar hizasındaki açık geçiş: şeridi yazılı alanı tutan mekâna eklendi
        if (kom0 || (kom && !es)) { const a = tutar(r), b = tutar(kom); if ((a !== false || b && yakin(r)) && (b !== false || a && yakin(kom)) && (a || b)) isaret(s, 'gecis'); continue; }
        if (es && u >= 0.55 && u <= 6) { const as = asn(r) || asn(es.q);
          if (as && u <= 2.4) { const w0 = Math.min(u, uz(es.w.a, es.w.b)), mid = { x: m.x + nx * es.il / 2, y: m.y + ny * es.il / 2 }; doors.push({ w: +w0.toFixed(3), mid, layer: '', src: 'asansör kuyusundaki boşluk', noArc: true, tahmin: true, rooms: [r.key, es.q.key], asansor: true, not: 'asansör kapısı' }); for (const [o, t] of [[r, s], [es.q, es.w]]) { o.openSegs.splice(o.openSegs.indexOf(t), 1); o.openLen = Math.max(0, o.openLen - uz(t.a, t.b)); } say.asansor = (say.asansor || 0) + 1; }
          else { isaret(s, 'gecis'); isaret(es.w, 'gecis'); s.kom = es.q.key; es.w.kom = r.key; } continue; }
        // niş: açıklığın arkası 75 cm içinde boydan boya duvar
        const W = wq(m.x - u / 2 - 1.2, m.y - u / 2 - 1.2, m.x + u / 2 + 1.2, m.y + u / 2 + 1.2); let tut = 0; const N = [0.12, 0.32, 0.5, 0.68, 0.88], der = [];
        for (const t of N) { const o = { x: s.a.x + (s.b.x - s.a.x) * t + nx * 0.02, y: s.a.y + (s.b.y - s.a.y) * t + ny * 0.02 }; let dk = 9; if (W.some(w => { const wx = w.b.x - w.a.x, wy = w.b.y - w.a.y, dd = nx * wy - ny * wx; if (Math.abs(dd) < 1e-9) return false; const k = ((w.a.x - o.x) * wy - (w.a.y - o.y) * wx) / dd, e = ((w.a.x - o.x) * ny - (w.a.y - o.y) * nx) / dd; if (k > 0 && k < 0.78 && e >= -0.01 && e <= 1.01) { dk = Math.min(dk, k + 0.02); return false; } return false; }) || dk < 9) { tut++; der.push(dk); } }
        if (tut === N.length && boy[s.kosu] < 4) { isaret(s, 'nis'); der.sort((p, q) => p - q); s.derin = +der[2].toFixed(3); // elle kaldırılınca niş bu derinlikle odaya katılır
          // vestiyer, dolap nişi: odanın yazan alanı nişi de sayıyorsa niş odaya katılır
          const D = der[2], ek = u * D; if (D > 0.12 && der[4] - der[0] < 0.06 && r.drawnArea > 0 && Math.abs(r.area + ek - r.drawnArea) < 0.02 * r.drawnArea && Math.abs(r.area - r.drawnArea) > 0.03 * r.drawnArea) { const i = r.pts.findIndex((p, k) => { const q = r.pts[(k + 1) % r.pts.length]; return distSeg(s.a, p, q) < 1e-4 && distSeg(s.b, p, q) < 1e-4; });
            if (i >= 0) { const o = t => ({ x: t.x + nx * D, y: t.y + ny * D }), Q = r.pts.slice(); Q.splice(i + 1, 0, { x: s.a.x, y: s.a.y }, o(s.a), o(s.b), { x: s.b.x, y: s.b.y }); r.pts = cleanPoly(Q); r.area += ek; r.perim = polyLen(r.pts, true) + (r.ada || []).reduce((q, g) => q + polyLen(g.pts, true), 0); r.bbox = bbox(r.pts); r.openSegs.splice(r.openSegs.indexOf(s), 1); r.openLen = Math.max(0, r.openLen - u); r.note = [r.note, `${fmt(ek)} m² niş (vestiyer, dolap) odaya katıldı`].filter(Boolean).join('; '); say.nisEk = (say.nisEk || 0) + 1; } } }
        // odanın alanı projede yazanı tutuyor, dışarısı başka oda değil: sınır doğru, orada duvar yerine cam cephe var
        else if (r.drawnArea > 0 && Math.abs(r.area - r.drawnArea) <= 0.02 * r.drawnArea) isaret(s, 'cam'); }
      // yuvarlak baca, yuvarlak kolon: peş peşe gelen küçük kenarlar en az çeyrek tur dönüyorsa bu bir açıklık değil, eğri duvar yüzüdür; sıvası ve boyası sayılır
      const kos = new Map(); for (const s of r.openSegs) if (s.kosu !== undefined) { if (!kos.has(s.kosu)) kos.set(s.kosu, []); kos.get(s.kosu).push(s); }
      for (const [, K] of kos) { const top = K.reduce((t, s) => t + uz(s.a, s.b), 0); if (K.length < 6 || top < 0.5 || K.some(s => s.tur !== 'ufak')) continue; let don = 0; for (let i = 1; i < K.length; i++) { const p = K[i - 1], q = K[i], d = Math.atan2(q.b.y - q.a.y, q.b.x - q.a.x) - Math.atan2(p.b.y - p.a.y, p.b.x - p.a.x); don += Math.atan2(Math.sin(d), Math.cos(d)); } if (Math.abs(don) < Math.PI / 2) continue; r.openSegs = r.openSegs.filter(s => !K.includes(s)); r.openLen = Math.max(0, r.openLen - top); say.egri = (say.egri || 0) + 1; } }
    return say;
  }
  /** En üst katın planında çizili merdiven, alt kattan gelen merdivenin kendisidir: üstünde çıkılacak kat yoksa ikinci kez sayılmaz. Kanıt, çatı planı olması ve orada merdivenin görünmemesidir. */
  function sonKatInis(M, bir, cati, texts, rooms) {
    const K = bir.kat.filter(k => k.bagli), C = (cati || []).filter(c => !c.tahmin && c.bbox); let n = 0; if (!C.length) return 0;
    // çatı katı planı: çatısı aynı planda çizilidir, üstünde ayrı çatı planı yoktur. Orada görünen merdiven alttan gelendir (çatıya çıkış yazmıyorsa)
    const kendi = new Set(C.filter(c => K.some(k => k.id === c.id && /CATI/.test(norm(String(k.ad || '')))) && !texts.some(t => t.p.x > c.bbox.x0 && t.p.x < c.bbox.x1 && t.p.y > c.bbox.y0 && t.p.y < c.bbox.y1 && /CATI CIKIS|CATIYA CIKIS|ROOF ACCESS/.test(norm(t.text)) && !/KAPA[KG]/.test(norm(t.text)) /* kapakla çıkılıyorsa merdiven çatıya gitmez */)).map(c => c.id));
    if (C.some(c => !kendi.has(c.id) && (M.some(m => m.plan === c.id) || texts.some(t => t.p.x > c.bbox.x0 && t.p.x < c.bbox.x1 && t.p.y > c.bbox.y0 && t.p.y < c.bbox.y1 && /MERDIVEN|CATI CIKIS|CATIYA CIKIS|STAIR/.test(norm(t.text)))))) return 0;
    K.forEach((k, i) => { if (K.some((q, j) => j > i && (!q.blok || !k.blok || q.blok === k.blok)) || (C.some(c => c.id === k.id) && !kendi.has(k.id))) return; const ai = BIR.altKat(K, i); if (ai < 0) return; const alt = K[ai];
      for (const m of M) { if (m.plan !== k.id || m.alttan || m.n < 8) continue; const x = m.m.x - k.ox + alt.ox, y = m.m.y - k.oy + alt.oy; if (!M.some(d => d.plan === alt.id && !d.alttan && Math.abs(d.n - m.n) <= 3 && Math.abs(d.en - m.en) < 0.3 && Math.hypot(d.m.x - x, d.m.y - y) < 0.9)) continue; m.alttan = true; m.inis = true; n++;
        // merdiven bu katta ayrı bir mahalse ve son basamak kapı ağzına varıyorsa mahallin tamamı boşluktur, döşemesi yoktur
        const r = rooms.find(r => r.key === m.oda), l = m.cizgi[m.cizgi.length - 1]; if (r && /MERDIVEN/.test(norm(r.autoName || '')) && m.alan > 0.7 * r.area && distToBoundary({ x: (l.a.x + l.b.x) / 2, y: (l.a.y + l.b.y) / 2 }, r.pts) < 0.4) { r.merdivenBos = true; r.note = [r.note, 'alttan gelen merdivenin boşluğu: döşemesi ve basamak dibi süpürgeliği alt kattaki merdivende'].filter(Boolean).join('; '); } } });
    return n;
  }
  /** Alt katın planında kesik çizgiyle biten kol ile üst katın planında alttan gelen kolu birleştirir. Alt kattaki merdiven tam basamağına kavuşur, üst kattaki "alttan" kalır. */
  function kolBirlestir(M, bir) {
    const K = bir.kat.filter(k => k.bagli), kat = new Map(K.map((k, i) => [k.id, { k, i }])), orta = q => ({ x: (q.a.x + q.b.x) / 2, y: (q.a.y + q.b.y) / 2 }), uz = (p, q) => Math.hypot(p.x - q.x, p.y - q.y); let n = 0;
    for (const U of M) { const u = kat.get(U.plan); const ai = u ? BIR.altKat(K, u.i) : -1; if (!U.alttan || !u || ai < 0 || !U.cizgi.length) continue; const alt = K[ai], dx = alt.ox - u.k.ox, dy = alt.oy - u.k.oy, tas = p => ({ x: p.x + dx, y: p.y + dy }), UC = U.cizgi.map(q => ({ a: tas(q.a), b: tas(q.b) })); let en = null;
      for (const D of M) { if (D.plan !== alt.id || D.alttan || D.birlesik || Math.abs(D.en - U.en) > 0.25) continue; const DC = D.cizgi, o0 = orta(UC[0]); let i0 = DC.findIndex(q => uz(orta(q), o0) < 0.16); let ort = 0; for (const q of UC) if (DC.some(w => uz(orta(w), orta(q)) < 0.16)) ort++; if (i0 < 0) { const s = uz(orta(DC[DC.length - 1]), o0); if (s > 0.16 && s < 1.7) i0 = DC.length; } if (i0 < 0) continue; const top = i0 + UC.length, f = Math.abs(top - U.yazili); if (f > 2) continue; if (!en || f < en.f || (f === en.f && ort > en.ort)) en = { D, i0, top, f, ort }; }
      if (!en) continue; const D = en.D; D.birlesik = true; D.cizgi = D.cizgi.slice(0, en.i0).concat(UC); const b1 = D.basamak.slice(0, Math.max(0, en.i0 - 1)), ara = en.i0 > 0 && en.i0 <= D.basamak.length ? [D.basamak[en.i0 - 1]] : [{ q: 1 }]; if (ara[0] && ara[0].q) { const p = D.cizgi[en.i0 - 1], q = UC[0]; ara[0] = p ? [p.a, p.b, uz(p.b, q.b) < uz(p.b, q.a) ? q.b : q.a, uz(p.b, q.b) < uz(p.b, q.a) ? q.a : q.b] : null; }
      D.basamak = b1.concat(ara.filter(Boolean), U.basamak.map(b => b.map(tas))); D.n = D.cizgi.length; D.rihtN = Math.max(D.n, U.yazili); D.yazili = U.yazili; D.riht = U.riht; D.genislik = U.genislik || D.genislik; D.bosIlk = b1.length + ara.filter(Boolean).length; D.alan = +D.basamak.reduce((t, b) => t + Math.abs(polyArea(b)), 0).toFixed(2); D.not = 'ilk ' + en.i0 + ' basamağı bu katın, kalanı üst katın planında çizili'; U.altKol = true; const o = D.cizgi[Math.floor(D.cizgi.length / 2)]; D.m = orta(o); n++; }
    return n;
  }
  /** Her basamak hangi odanın içinde: m.basOda[i] (odasızsa null; duvarın üstündedir ya da dışarıdadır). m.icAlan: merdivenin kendi odasında kalan basamak alanı.
   *  Kolun altında ya da üstünde ayrı bir mahal (enerji odası, banyo) varsa oraya düşen basamak merdiven mahallinin döşemesinden düşülmez, o yer zaten onun alanında değildir. */
  function basamakOda(m, rooms) {
    const R = rooms.filter(r => r.plan === m.plan && r.pts && r.bbox), kok = k => String(k || '').replace(/#\d+$/, '');
    m.basOda = (m.basamak || []).map(g => { const c = { x: g.reduce((t, q) => t + q.x, 0) / g.length, y: g.reduce((t, q) => t + q.y, 0) / g.length }; let e = null; for (const r of R) if ((!e || r.area < e.area) && c.x >= r.bbox.x0 && c.x <= r.bbox.x1 && c.y >= r.bbox.y0 && c.y <= r.bbox.y1 && inPoly(c, r.pts)) e = r; return e ? kok(e.key) : null; });
    // terası dolanan dış basamakların köşesindeki 'sahanlık' terasın kendi döşemesidir: içinde basamak çizgisi olmayan teras merdivene yazılmaz
    const T = R.find(r => kok(r.key) === kok(m.oda) && r.key === m.oda), ic = T ? m.basamak.map((g, i) => i).filter(i => m.basOda[i] === kok(m.oda)) : [], genis = g => Math.abs(polyArea(g)) / Math.max(...g.map((q, j) => Math.hypot(q.x - g[(j + 1) % g.length].x, q.y - g[(j + 1) % g.length].y))) > 0.6;
    if (ic.length && ic.length < m.basamak.length && /TERAS|VERANDA|BALKON|GIRIS/.test(norm(T.autoName || '')) && ic.every(i => genis(m.basamak[i]))) { m.alan = +Math.max(0, m.alan - ic.reduce((t, i) => t + Math.abs(polyArea(m.basamak[i])), 0)).toFixed(2); m.basamak = m.basamak.filter((g, i) => !ic.includes(i)); m.basOda = m.basOda.filter((k, i) => !ic.includes(i)); }
    m.icAlan = +(m.basamak || []).reduce((t, g, i) => t + (m.basOda[i] && m.basOda[i] === kok(m.oda) ? Math.abs(polyArea(g)) : 0), 0).toFixed(2);
  }
  /** Pencere bloğu iki yanındaki duvar parçalarını da taşıyorsa pencere, blok boyu değil o parçaların arasındaki boşluktur. Kanıt: duvarın iki yüzü de bloğun iki ucundan başlar ve ortada aynı yerde kesilir. */
  function blokBosluk(own, b, roleOf) {
    const yatay = b.x1 - b.x0 >= b.y1 - b.y0, u = q => yatay ? q.x : q.y, v = q => yatay ? q.y : q.x, u0 = yatay ? b.x0 : b.y0, u1 = yatay ? b.x1 : b.y1, L = [];
    for (const p of own) { if (roleOf(p.layer) !== 'wall' || p.t === 'arc' || p.t === 'circle' || p.t === 'hatch') continue; const P = p.pts || (p.a ? [p.a, p.b] : []); for (let i = 0; i + 1 < P.length + (p.closed ? 1 : 0); i++) { const q = P[i], r = P[(i + 1) % P.length], l = Math.abs(u(r) - u(q)); if (l >= 0.08 && Math.abs(v(r) - v(q)) < 0.01 * l + 0.002) L.push({ a: Math.min(u(q), u(r)), b: Math.max(u(q), u(r)), v: (v(q) + v(r)) / 2 }); } }
    const Y = []; for (const l of L.sort((p, q) => p.v - q.v)) { const g = Y[Y.length - 1]; if (g && l.v - g.v < 0.01) g.l.push(l); else Y.push({ v: l.v, l: [l] }); }
    const C = []; for (const g of Y) { const l = g.l.sort((p, q) => p.a - q.a); if (l[0].a > u0 + 0.05 || Math.max(...l.map(q => q.b)) < u1 - 0.05) continue; let s = l[0].b, en = null, n = 0; for (const q of l.slice(1)) { if (q.a - s > 0.02) { n++; en = [s, q.a]; } s = Math.max(s, q.b); } if (n === 1 && en[1] - en[0] >= 0.3) C.push({ v: g.v, a: en[0], b: en[1] }); }
    for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) { const d = C[j].v - C[i].v; if (d < 0.07 || d > 0.6 || Math.abs(C[i].a - C[j].a) > 0.1 || Math.abs(C[i].b - C[j].b) > 0.1) continue; const a = Math.max(C[i].a, C[j].a), c = Math.min(C[i].b, C[j].b), m = (a + c) / 2, n = (C[i].v + C[j].v) / 2; return { w: c - a, mid: yatay ? { x: m, y: n } : { x: n, y: m }, blokW: Math.max(b.x1 - b.x0, b.y1 - b.y0) }; }
    return null;
  }
  /** Üst üste iki katın merdiveni aynı yerdeyse aralarında baş yüksekliği kalmalıdır. Alttaki kolun basamakları üsttekinin basamaklarına değecek kadar yakınsa birinin yönü ters okunmuştur; numarası olmayan çevrilir, ikisi de numaralıysa alttaki (yukarıdan aşağı numaralanmış bodrum merdiveni).
   *  Dönüş: çevrilen merdiven sayısı */
  function merdivenYon(M, bir) {
    const K = bir && BIR ? bir.kat.filter(k => k.bagli && Number.isFinite(k.kot)) : []; let n = 0; if (K.length < 2) return 0; const ort = g => ({ x: g.reduce((t, q) => t + q.x, 0) / g.length, y: g.reduce((t, q) => t + q.y, 0) / g.length });
    const cak = (d, m, a, u, Da, Du) => { let c = 0; const P = m.basamak.map(g => g.map(q => BIR.gecir(q, u, a))); d.basamak.forEach((g, j) => { const o = ort(g), z = (j + 1) * Da / d.n; if (P.some((p, t) => { const y = Da + (t + 1) * Du / m.n - z; return y < 1.9 && inPoly(o, p); })) c++; }); return c; };
    const cevir = m => Object.assign({}, m, { basamak: m.basamak.slice().reverse(), cizgi: (m.cizgi || []).slice().reverse() }), yaz = m => { m.basamak.reverse(); if (m.cizgi) m.cizgi.reverse(); if (m.basOda) m.basOda.reverse(); m.cevrildi = true; n++; };
    for (let i = 1; i < K.length; i++) { const ai = BIR.altKat(K, i); if (ai < 0) continue; const a = K[ai], u = K[i], Da = u.kot - a.kot, ust = K.slice(i + 1).find(k => !k.blok || !u.blok || k.blok === u.blok), Du = ust ? ust.kot - u.kot : u.H > 1.8 ? u.H : 3; if (!(Da > 1.8 && Da < 7) || !(Du > 1.8 && Du < 7)) continue; const uy = m => (m.basamak || []).length >= 8 && !m.alttan && !m.inis && !m.birlesik && !m.altKol && !m.dis;
      for (const d of M.filter(m => m.plan === a.id && uy(m))) for (const m of M.filter(m => m.plan === u.id && uy(m))) { const c = cak(d, m, a, u, Da, Du); if (c < 3) continue; const dn = d.no >= 3, mn = m.no >= 3, cd = dn && !mn ? 99 : cak(cevir(d), m, a, u, Da, Du), cm = mn ? 99 : cak(d, cevir(m), a, u, Da, Du); if (Math.min(cd, cm) > c / 3) continue; yaz(cd <= cm ? d : m); } }
    return n;
  }
  /** Merdivenin en altta başladığı katta kolun altı da döşemedir, kaplanır (üst katlarda orası döşeme boşluğudur). Kolun yere oturduğu ilk basamak ve altında ayrı mahal olan basamaklar girmez.
   *  m.altBas: altında döşeme olan basamaklar, m.altAlan: onların alanı (m²). Alttaki katın merdiveni okunamadıysa oranın boşluk olup olmadığı bilinmez, sayılmaz. */
  function merdivenAlti(M, bir, rooms, plans) {
    const K = bir ? bir.kat.filter(k => k.bagli) : [], P = new Map(plans.map(p => [p.id, p])), oda = new Map(rooms.map(r => [r.key, r])), kok = k => String(k || '').replace(/#\d+$/, ''), ort = g => ({ x: g.reduce((t, q) => t + q.x, 0) / g.length, y: g.reduce((t, q) => t + q.y, 0) / g.length }); let n = 0; for (const m of M) basamakOda(m, rooms);
    for (const m of M) { const r = oda.get(m.oda), p = P.get(m.plan); if (!r || !p || m.alttan || m.inis || r.merdivenBos || r.boslukTur || r.disTur || !(m.basamak || []).length || !(m.n >= 8) || !(m.katA || m.yazili >= 10)) continue;
      const ad = norm((p.title || '') + ' ' + (p.name || '') + ' ' + (p.katAd || '')), i = K.findIndex(k => k.id === p.id); if (/CATI/.test(ad)) continue; let bos = null;
      if (i < 0) { if (K.length || plans.filter(q => (q.rooms || []).length).length > 1 || !/ZEMIN|BODRUM/.test(ad)) continue; }
      else { const ai = BIR.altKat(K, i); if (ai < 0) { if ((!/BODRUM/.test(ad) && plans.some(q => (q.rooms || []).length && !K.some(k => k.id === q.id) && /BODRUM/.test(norm((q.title || '') + ' ' + (q.name || ''))))) || (/NORMAL|(^|[^\d.,-])[1-9]\d?\s*\.?\s*KAT/.test(ad) && !/ZEMIN|BODRUM/.test(ad))) continue; }
        else { const a = K[ai], u = K[i], L = M.filter(d => d.plan === a.id && !d.inis && (d.basamak || []).length && d.n >= 8); if (!L.length) continue; const tas = q => BIR.gecir(q, u, a), kb = L.map(d => ({ b: bbox(d.basamak.flat()), g: d.basamak }));
          // boşluk, alttaki merdivenin basamaklarının üstüdür: yalnız oraya ya da hemen yanına (kollar arası boşluk) düşen basamağın altı açıktır
          const acik = c => kb.some(({ b, g }) => c.x > b.x0 - 0.45 && c.x < b.x1 + 0.45 && c.y > b.y0 - 0.45 && c.y < b.y1 + 0.45 && g.some(P => inPoly(c, P) || distToBoundary(c, P) < 0.45));
          bos = m.basamak.map(g => acik(tas(ort(g)))); if (bos.every(Boolean)) continue; } }
      const H = p.H > 1.8 ? p.H : 3, rh = H / Math.max(m.n, m.yazili || 0); // kolun alt yüzü: basamak ortasının altında plak kalınlığı kadar
      m.altBas = m.basamak.filter((g, j) => !(bos && bos[j]) && (j + 0.5) * rh - 0.18 >= 0.05 && m.basOda[j] && m.basOda[j] === kok(m.oda));
      m.altAlan = +m.altBas.reduce((t, g) => t + Math.abs(polyArea(g)), 0).toFixed(2); if (m.altAlan > 0) n++; else delete m.altBas; }
    return n;
  }
  /** Çatı planı olmayan projede en üst katın dış hattından çatı: eğim yazılmadığı için %33 (kiremit çatıda yaygın eğim) kabul edilir, sayfadan değiştirilir. */
  function catiTahmin(rooms, plans, bir) {
    const T = p => norm((p.title || '') + ' ' + (p.name || '')), P = plans.filter(p => !/BODRUM|VAZIYET|TEMEL/.test(T(p)) && !(p.kot < -1) && rooms.filter(r => r.plan === p.id && r.area > 2).length >= 3); if (!P.length) return null;
    const kotu = p => { const k = bir && bir.kat.find(q => q.id === p.id); return k && Number.isFinite(k.kot) ? k.kot : Number.isFinite(p.kot) ? p.kot : /CATI|TERAS/.test(T(p)) ? 1e6 : null; }; const L = P.filter(p => kotu(p) !== null); const ust = L.length ? L.reduce((a, b) => kotu(b) > kotu(a) ? b : a) : P.length === 1 && P[0].title ? P[0] : null; if (!ust) return null;
    const rs = rooms.filter(r => r.plan === ust.id && !/TERAS|VERANDA|SACAK|BAHCE/.test(norm(r.autoName || r.name || ''))), o = facadeOutline(rs.map(r => r.pts), { d: 0.25 }); // çatı en üst katın balkonlarını da örter
    if (!o || !(o.area >= 25)) return null; const bolum = [];
    for (const l of o.loops) { const Q = CAT.temizle(l, []); if (!Q) continue; const K = CAT.kur(Q, 0.33, { goz: 0.1 }); if (!K || K.plan < 12) continue; bolum.push({ P: K.P, plan: K.plan, alan: K.alan, cevre: CAT.cevre(K.P), K: { yuz: K.yuz.map(y => ({ i: y.i, plan: y.plan, egim: y.egim, pts: y.pts, n: y.n, a: y.a })), cizgi: K.cizgi, kenar: K.kenar }, hMax: K.hMax }); } if (!bolum.length) return null;
    const c = { id: ust.id, ad: 'Çatı (çatı planı yok)', tahmin: true, ustKat: ust.name, bbox: ust.bbox, bolum, baca: [], kule: [], egim: 0.33, kaynak: 'varsayilan', teras: false, isaret: 0, dis: null, serit: null, parapet: false }; return Object.assign(c, CAT.boylar(c));
  }

  /** Üstünde kat olmayan döşeme: bodrumun ya da otoparkın bahçe altında kalan üstü, geniş alt katın terası. Üstü su yalıtımı ve koruma betonu ister, hiçbir odanın zemini değildir.
   *  Katlar kolonlarından üst üste oturtulur; alt katın dış hattından üstteki bütün katlar ve çatı çıkarılır. Dar şeritler (duvar kalınlığı, çıkma kenarı) sayılmaz.
   *  Dönüş: { alan, katlar: [{ alt, ust, ad, alan, serit: [[x0, x1, y0, y1]] }] }; şeritler üst katın kendi çizim yerindedir. */
  function acikDoseme(model) {
    const bir = model.birlesik, son = { alan: 0, katlar: [] }; if (!bir || !bir.kat) return son; const PL = new Map((model.plans || []).map(p => [p.id, p])), adi = k => norm(((PL.get(k.id) || {}).title || '') + ' ' + ((PL.get(k.id) || {}).name || k.ad || '')), K = bir.kat.filter(k => k.bagli && Number.isFinite(k.kot)).sort((p, q) => p.kot - q.kot); if (K.length < 2) return son;
    const od = new Map(); for (const r of model.rooms || []) if (!r.off && r.pts && r.pts.length > 2) { if (!od.has(r.plan)) od.set(r.plan, []); od.get(r.plan).push(r); }
    const C = 0.2, tas = (P, k) => P.map(p => k.don ? BIR.yere(k, p) : { x: p.x - k.ox, y: p.y - k.oy });
    for (const alt of K) { const ustler = K.filter(k => k.kot > alt.kot + 1.5 && (!k.blok || !alt.blok || k.blok === alt.blok)), ust = ustler[0]; if (!ust || /CATI/.test(adi(alt)) || /CATI/.test(adi(ust))) continue;
      const AR = (od.get(alt.id) || []).filter(r => !/RAMPA|KURANGLEZ|ISIKLIK|AYDINLIK|AVLU|BAHCE/.test(norm(r.autoName || r.name || '')) && r.disTur !== 'giris'), A = AR.length >= 3 ? facadeOutline(AR.map(r => tas(r.pts, alt)), { cell: 0.1, d: 0.2 }) : null; if (!A || !(A.area > 40)) continue;
      const b = bbox(A.loops.flat()), nx = Math.ceil((b.x1 - b.x0) / C) + 2, ny = Math.ceil((b.y1 - b.y0) / C) + 2; if (nx * ny > 4e6) continue; const M = new Uint8Array(nx * ny);
      const doldur = (P, v, hepsi) => { const q = bbox(P); for (let j = Math.max(0, Math.floor((q.y0 - b.y0) / C)); j < Math.min(ny, Math.ceil((q.y1 - b.y0) / C) + 1); j++) { const y = b.y0 + (j + 0.5) * C, X = []; for (let i = 0, n = P.length; i < n; i++) { const c = P[i], d = P[(i + 1) % n]; if ((c.y > y) !== (d.y > y)) X.push(c.x + (y - c.y) * (d.x - c.x) / (d.y - c.y)); } X.sort((c, d) => c - d); for (let i = 0; i + 1 < X.length; i += 2) for (let k = Math.max(0, Math.ceil((X[i] - b.x0) / C - 0.5)); k < nx && b.x0 + (k + 0.5) * C < X[i + 1]; k++) if (hepsi || M[j * nx + k]) M[j * nx + k] = v; } };
      const L = A.loops.slice().sort((p, q) => Math.abs(polyArea(q)) - Math.abs(polyArea(p))); for (const P of L) doldur(P, 1, true); let top = 0; for (const v of M) top += v; if (!top) continue;
      // üstteki katlar: duvar kalınlığı ve odalar arası boşluk da örtülüdür
      let ortulu = 0, ustA = 0; for (const u of ustler) { const UR = od.get(u.id) || [], acikR = r => r.disTur === 'giris' || (r.tahmin && r.tahmin.tur === 'balkon') || /BALKON|TERAS|VERANDA/.test(norm(r.autoName || r.name || '')), o = facadeOutline(UR.filter(r => !acikR(r)).map(r => tas(r.pts, u)), { cell: 0.1, d: 0.3 }); if (!o) continue; const once = M.reduce((t, v) => t + v, 0); for (const P of o.loops.concat(UR.filter(acikR).map(r => tas(r.pts, u)))) doldur(P, 0, false); /* balkonun ve girişin dışında duvar yoktur, kendi yeri kadar örter */ if (u === ust) { ustA = o.area; ortulu = (once - M.reduce((t, v) => t + v, 0)) * C * C; } }
      if (!(ustA > 0) || ustA < Math.min(100, 0.25 * A.area) || ortulu < 0.6 * Math.min(ustA, A.area)) continue; // üst kat okunamamış ya da yanlış oturmuş
      let catiVar = false; for (const c of model.cati || []) { const k = K.find(q => q.id === c.id), U = ustler[ustler.length - 1]; if (k) { if (k.kot > alt.kot + 1.5) for (const q of c.bolum || []) doldur(tas(q.P, k), 0, false); } else if (!c.tahmin && (c.bolum || []).reduce((t, q) => t + Math.abs(polyArea(q.P)), 0) > Math.max(1.5 * (od.get(U.id) || []).reduce((t, r) => t + r.area, 0), 0.4 * M.reduce((t, v) => t + v, 0) * C * C)) catiVar = true; } // yeri bilinmeyen çatı planı ancak açık kalan yeri örtecek büyüklükteyse oradadır
      if (catiVar) continue;
      // 60 cm'den dar kalan yer (duvar kalınlığı, çizim kayması) atılır (aşındır, sonra genişlet)
      const R = 1, T = new Int32Array((nx + 1) * (ny + 1)), kur = X => { for (let j = 0; j < ny; j++) { let t = 0; for (let i = 0; i < nx; i++) { t += X[j * nx + i]; T[(j + 1) * (nx + 1) + i + 1] = T[j * (nx + 1) + i + 1] + t; } } }, kut = (i, j) => { const i0 = Math.max(0, i - R), i1 = Math.min(nx, i + R + 1), j0 = Math.max(0, j - R), j1 = Math.min(ny, j + R + 1); return T[j1 * (nx + 1) + i1] - T[j0 * (nx + 1) + i1] - T[j1 * (nx + 1) + i0] + T[j0 * (nx + 1) + i0]; }, dolu = (2 * R + 1) ** 2;
      kur(M); const E = new Uint8Array(nx * ny); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (M[j * nx + i] && kut(i, j) === dolu) E[j * nx + i] = 1; kur(E); const S = []; let n = 0; for (let j = 0; j < ny; j++) { let s = -1; for (let i = 0; i <= nx; i++) { const v = i < nx && M[j * nx + i] && kut(i, j) > 0; if (v) { n++; if (s < 0) s = i; } else if (s >= 0) { const p = BIR.yerden(ust, { x: b.x0 + s * C, y: b.y0 + j * C }), q = BIR.yerden(ust, { x: b.x0 + i * C, y: b.y0 + (j + 1) * C }); S.push([Math.min(p.x, q.x), Math.max(p.x, q.x), Math.min(p.y, q.y), Math.max(p.y, q.y)]); s = -1; } } }
      const alan = n * C * C; if (alan < 8) continue; son.katlar.push({ alt: alt.id, ust: ust.id, ad: (PL.get(alt.id) || {}).name || alt.ad, bodrum: /BODRUM|OTOPARK/.test(adi(alt)) || alt.kot < -1, alan, serit: S }); son.alan += alan; }
    return son;
  }

  /** Çatı metrajı: eğimli alan, mahya, dere, saçak, parapet, baca dibi. settings.catiEgim (oran) verilirse okunan eğimin yerine geçer; 0 yazılırsa teras çatı. */
  function computeCati(model, settings) {
    const L = (model.cati || []).filter(c => !(settings.catiYok && settings.catiYok[c.id])), MRK = (model.gezgin && model.gezgin.markiz) || [], ACD = model._acikDos || (model._acikDos = acikDoseme(model)); if (!CAT || (!L.length && !MRK.length && !ACD.katlar.length)) return null; const el = settings.catiEgim, elV = el !== undefined && el !== null && el !== '' && Number.isFinite(+el), out = [];
    for (const c of L) {
      const duz = elV ? +el === 0 : c.teras, b = CAT.boylar(c, elV && +el > 0 ? +el : 0), e = duz ? 0 : elV ? +el : c.egim, rows = [], ek = (kalem, birim, v, not) => { if (v > 0.005) rows.push({ kalem, birim, v, not: not || '' }); }; if (duz) b.alan = b.plan;
      // çatının üstüne çıkan merdiven kulesi ve makine dairesi: içinden çatı yüzeyi, mahya ve dere geçmez
      let delA = 0; if (!duz && (c.kule || []).length) { const pl = (model.plans || []).find(p => p.id === c.id), zk = pl && Number.isFinite(pl.kot) && Number.isFinite(c.sacakKot) && Math.abs(c.sacakKot - pl.kot) < 1.5 ? c.sacakKot - pl.kot : 0, kt = c.egim > 0 ? e / c.egim : 1, dp = CAT.delenPay(c, CAT.delen(c, zk, kt), kt); if (dp.plan > 0 && dp.plan < 0.6 * b.plan) { delA = dp.plan; b.alan -= dp.plan * b.alan / b.plan; b.plan -= dp.plan; for (const k of ['mahya', 'egik', 'dere']) b[k] = Math.max(0, b[k] - dp[k]); b.delCevre = dp.cevre; } }
      const kuleA = (c.kule || []).reduce((t, k) => t + polyArea(k.pts), 0), par = c.dis && (c.parapet || c.serit) ? CAT.cevre(c.dis) : 0, bC = c.baca.reduce((t, q) => t + q.cevre, 0) + (b.delCevre || 0), bA = c.baca.reduce((t, q) => t + q.A, 0), eg = `%${fmt(e * 100, e * 100 % 1 ? 1 : 0)}`;
      if (duz) { const kc = (c.kule || []).reduce((t, k) => t + CAT.cevre(k.pts), 0); ek('Teras çatı alanı (su yalıtımı, eğim betonu, kaplama)', 'm²', Math.max(0, b.plan - kuleA), kuleA ? `merdiven, asansör gibi çatıya çıkan ${fmt(kuleA)} m² düşüldü` : ''); ek('Parapet ve duvar dibi (yalıtım dönüşü)', 'mtül', b.sacak + b.kalkan + kc, 'terasın çevresi' + (kc ? ' ve çatıya çıkan duvarların çevresi' : '')); }
      else {
        ek('Eğimli çatı yüzeyi (örtü, su yalıtımı, kaplama)', 'm²', b.alan, `plan alanı ${fmt(b.plan)} m² × √(1 + ${fmt(e)}²) = ${fmt(Math.sqrt(1 + e * e), 4)}; eğim ${eg}${bA ? `; bacalar (${fmt(bA)} m²) düşülmedi` : ''}${delA ? `; merdiven, asansör gibi çatıya çıkan ${fmt(delA)} m² düşüldü` : ''}`);
        ek('Çatı plan alanı (yatay izdüşüm)', 'm²', b.plan, 'çatı arası döşemesine serilen ısı yalıtımı için yaklaşık alan');
        if (e > 1 / 3 + 0.004 && (!settings._K || settings._K.kod === 'tr')) ek('Dik çatıda iskelet eki (izdüşümün %10 u)', 'm²', b.plan * 0.1, `eğim 1/3 ten dik (${eg}); Bakanlığın ahşap çatı tarifinde (15.300) iskelet alanı %10 artırılır`);
        ek('Mahya (yatay)', 'mtül', b.mahya); ek('Eğik mahya', 'mtül', b.egik, 'eğim boyunca gerçek uzunluk'); ek('Dere (iki yüzeyin birleştiği iç köşe)', 'mtül', b.dere, 'eğim boyunca gerçek uzunluk'); ek('Saçak ve yağmur oluğu', 'mtül', b.sacak, c.serit ? `saçakla parapet arasında yaklaşık ${fmt(c.serit.en * 100, 0)} cm gizli dere var` : ''); ek('Kalkan kenarı', 'mtül', b.kalkan, 'eğim boyunca gerçek uzunluk'); }
      ek('Parapet', 'mtül', par, 'dış çevre; harpuşta boyu'); ek('Baca dibi (etek sacı, yalıtım dönüşü)', 'mtül', bC, `${c.baca.length} baca ve havalandırma çıkışı${b.delCevre ? ' ve çatıya çıkan duvarların çevresi' : ''}`);
      const tut = c.bolum.filter(q => q.tut && q.tut.hesap.top > 0), top = tut.reduce((t, q) => t + q.tut.hesap.top, 0), oran = top ? tut.reduce((t, q) => t + q.tut.hesap.oran * q.tut.hesap.top, 0) / top : null;
      const n = []; if (c.tahmin) n.push(`Projede çatı planı bulunamadı. ${c.ustKat} dış hattından, saçak payı eklenmeden ve ${elV ? 'girdiğiniz' : '%33'} eğimle tahmin edildi; genel toplama girmez.`);
      else { n.push(elV ? `Eğim elle girildi: ${eg}.` : c.kaynak === 'yazi' ? `Eğim çizimde yazıyor: ${eg}.` : c.teras ? 'Teras çatı olarak okundu.' : 'Çizimde eğim yazısı bulunamadı; eğimi yazarsanız eğimli alan hesaplanır.'); if (oran !== null && !duz) n.push(oran >= 0.6 ? `Saçaktan eğimle kurulan yüzeyler, çizilmiş mahya ve dere çizgilerinin %${fmt(oran * 100, 0)}'iyle üst üste geliyor.` : `Çizilmiş mahya ve dere çizgileri hesapla %${fmt(oran * 100, 0)} tutuyor; mahya ve dere boylarını plandan kontrol edin.`); if (c.kopya) n.push('Aynı çatı başka bir paftada da çizilmiş, bir kez sayıldı.'); }
      const mahyaKot = Number.isFinite(c.sacakKot) && b.hMax > 0 && !duz ? c.sacakKot + b.hMax : null;
      out.push({ id: c.id, ad: c.ad, tahmin: !!c.tahmin, doubt: !!c.tahmin || (oran !== null && oran < 0.6 && !duz) || (!c.teras && !(e > 0)), egim: e, teras: duz, rows, plan: b.plan, alan: b.alan, mahya: b.mahya, egik: b.egik, dere: b.dere, sacak: b.sacak, parapet: par, baca: c.baca.length, bacaCevre: bC, tut: oran, sacakKot: c.sacakKot, mahyaKot, hMax: b.hMax, not: n });
    }
    // giriş saçağı (markiz) da üstten örtülür: alanı ve dış kenarı
    if (MRK.length) { const a = MRK.reduce((t, q) => t + q.area, 0), c = MRK.reduce((t, q) => t + q.cevre, 0); out.push({ id: 'markiz', ad: 'Giriş saçağı (markiz)', markiz: true, tahmin: false, doubt: false, egim: 0, teras: true, rows: [{ kalem: 'Giriş saçağı üstü (su yalıtımı, kaplama)', birim: 'm²', v: a, not: `${MRK.length} adet` }, { kalem: 'Giriş saçağı çevresi', birim: 'mtül', v: c, not: 'duvara yaslanan kenar dahil' }], plan: a, alan: a, mahya: 0, egik: 0, dere: 0, sacak: 0, parapet: 0, baca: 0, bacaCevre: 0, tut: null, mahyaKot: null, hMax: 0, not: [] }); }
    for (const k of ACD.katlar) out.push({ id: 'acikdos:' + k.alt, ad: k.bodrum ? `${k.ad} üstü (bahçe ve otopark altı)` : `${k.ad} üstü (teras)`, acikDos: true, markiz: true, tahmin: false, doubt: false, egim: 0, teras: true, rows: [{ kalem: 'Teras, bahçe ve otopark üstü döşeme (su yalıtımı, koruma betonu)', birim: 'm²', v: k.alan, not: `${k.ad} üstünde kat olmayan yer` }], plan: k.alan, alan: k.alan, mahya: 0, egik: 0, dere: 0, sacak: 0, parapet: 0, baca: 0, bacaCevre: 0, tut: null, mahyaKot: null, hMax: 0, not: [] });
    return { planlar: out, kesin: out.filter(c => !c.tahmin) };
  }

  /** Çizimdeki çatı planlarını bulur ve okur (cati.js). Aday yerler: adı çatı olan planlar, çatı planı diye ayrılmış görünüşler ve eğim, saçak, mahya yazılarının toplandığı yerler.
   *  Dönen: { liste: [{ id, ad, bbox, ...çatı }], sil: Set (silinecek uydurma odaların anahtarları) } */
  function catiBul(g) {
    const out = { liste: [], sil: new Set() }, T = CAT.isaretler(g.texts).filter(t => !g.kesitte(t.p)), adi = p => norm((p.title || p.ad || '') + ' ' + (p.name || '')), ADAY = [];
    const ica = (p, b, m) => p.x > b.x0 - m && p.x < b.x1 + m && p.y > b.y0 - m && p.y < b.y1 + m;
    const adli = p => g.rooms.filter(r => r.plan === p.id && !r.tahmin && !r._adsiz && (r.named || r.code || r.drawnArea) && !/CATI ARASI|SACAK|EGIM|MAHYA|^DERE|OLUK|CATI$/.test(norm(r.autoName || r.name || ''))), oturulan = p => adli(p).filter(r => !/MERDIVEN|ASANSOR|MAKINE|HAVALANDIRMA|SAFT|TERAS|KULE|DEPO|HIDROFOR|YANGIN/.test(norm(r.autoName || r.name || '')));
    for (const p of g.plans) if (/CATI|(^|\s)DAM(\s|$)/.test(adi(p)) && p.bbox) ADAY.push({ id: p.id, ad: p.name, bbox: Object.assign({}, p.bbox), plan: p, basli: true });
    for (const v of g.skippedViews) if (v.tur === 'cati' && v.bbox) ADAY.push({ id: v.id, ad: v.ad, bbox: Object.assign({}, v.bbox), basli: /CATI/.test(adi(v)) });
    const BASL = g.texts.filter(t => (t.h || 0) >= 0.14 && /^CATI( ARASI)? PLANI/.test(norm(String(t.text).split('\n')[0].trim())) && !g.kesitte(t.p));
    // yazı kümeleri: birbirine 12 m'den yakın çatı işaretleri
    { const kal = new Set(T); while (kal.size) { const [t0] = kal, K = [t0]; kal.delete(t0); for (let i = 0; i < K.length; i++) for (const q of kal) if (Math.abs(q.p.x - K[i].p.x) < 12 && Math.abs(q.p.y - K[i].p.y) < 12) { kal.delete(q); K.push(q); }
        const dik = K.filter(t => t.tur === 'oran' && t.e >= 0.08).length, diger = K.filter(t => t.tur !== 'oran' && t.tur !== 'egim').length, b = bbox(K.map(t => t.p));
        // başlığı "ÇATI PLANI" olan çizimde tek eğim yazısı da yeter (beşik çatıda iki, tek yöne eğimli çatıda bir yazı olur)
        const basl = BASL.find(t => t.p.x > b.x0 - 15 && t.p.x < b.x1 + 15 && t.p.y < b.y0 + 1 && t.p.y > b.y0 - 22) || BASL.find(t => ica(t.p, b, 12)); if (!basl && (K.length < 3 || dik + diger < 2)) continue;
        const es = ADAY.find(a => K.some(t => ica(t.p, a.bbox, 2))); if (es) { es.isaret = (es.isaret || 0) + K.length; if (!es.plan && (es.bbox.x1 - es.bbox.x0 > 2.5 * (b.x1 - b.x0) + 10 || es.bbox.y1 - es.bbox.y0 > 2.5 * (b.y1 - b.y0) + 10)) { es.bbox = Object.assign({}, b); continue; } for (const [u, f] of [['x0', Math.min], ['y0', Math.min], ['x1', Math.max], ['y1', Math.max]]) es.bbox[u] = f(es.bbox[u], b[u]); continue; }
        // kat planının içindeki eğim yazıları (rampa, teras, ıslak hacim) çatı planı değildir
        const pl = g.plans.find(p => p.bbox && K.filter(t => ica(t.p, p.bbox, 1)).length > 0.3 * K.length); if ((!basl && dik < 2) || (pl && (K.length < 6 || oturulan(pl).length >= 3))) continue; if (pl) { for (const [u, f] of [['x0', Math.min], ['y0', Math.min], ['x1', Math.max], ['y1', Math.max]]) b[u] = f(pl.bbox[u], b[u]); ADAY.push({ id: pl.id, ad: pl.title ? pl.name : (pl.name = 'Çatı planı'), bbox: b, plan: pl, isaret: K.length }); } else ADAY.push({ id: 'cati' + (ADAY.length + 1), ad: 'Çatı planı', bbox: b, isaret: K.length, basli: !!basl, dar: basl && K.length < 4 ? basl.p.y + 0.5 : null }); } }
    if (!ADAY.length) return out;
    const DIS = /ACIKLAMA|TARAMA|HATCH|MERDIVEN|STAIR|KAPI|DOOR|SIVA|TEFRIS|(^|[^A-Z])OK(LAR)?([^A-Z]|$)/, segs = [], kapali = [], koy = (a, b, L) => { if (Math.hypot(a.x - b.x, a.y - b.y) > 0.02) segs.push({ a, b, L }); };
    for (const p of g.prims) { if (p.t !== 'seg' && p.t !== 'poly') continue; const r = g.roleOf(p.layer), nl = norm(p.layer); if (r === 'stair' || r === 'door' || r === 'dim' || DIS.test(nl) || (r === 'ignore' && RX.ignore.test(nl) && !/HIDDEN|GIZLI|KESIK|IZDUSUM/.test(nl))) continue;
      if (p.t === 'seg') { koy(p.a, p.b, p.layer); continue; } const P = p.pts, n = P.length; if (n < 2) continue; for (let i = 0; i + 1 < n; i++) koy(P[i], P[i + 1], p.layer); const u = Math.hypot(P[0].x - P[n - 1].x, P[0].y - P[n - 1].y); if (p.closed && u > 0.02) koy(P[n - 1], P[0], p.layer); if ((p.closed || u < 0.02) && n >= 4 && r !== 'column') kapali.push(P); }
    for (const a of ADAY) {
      const rs = a.plan ? g.rooms.filter(r => r.plan === a.id) : [], ad2 = a.plan ? adli(a.plan) : [];
      // çatı katı planı (içinde yaşanan odalar) çatı planı değildir: çatı işareti de yoksa okunmaz
      const ot = a.plan ? oturulan(a.plan).length : 0; if (ot >= 3 && !(a.isaret >= 6)) continue; if (!a.basli && !(a.isaret >= 3)) continue;
      // çizimin bütünü: yazı kümesinin dışına taşan çizgiler kadar büyür
      // tek ya da iki yazıdan kurulan kutu, en az dört uzun çizgi ucunu içine alana kadar (baca kutusu yetmez) açılır (alttaki başlığa kadar)
      if (a.dar != null) for (let r = 2; r <= 18; r += 2) { const q = { x0: a.bbox.x0 - r, x1: a.bbox.x1 + r, y0: Math.min(a.bbox.y0, Math.max(a.bbox.y0 - r, a.dar)), y1: a.bbox.y1 + r }; let n = 0; for (const s of segs) { if (Math.hypot(s.a.x - s.b.x, s.a.y - s.b.y) < 3) continue; if (ica(s.a, q, 0)) n++; if (ica(s.b, q, 0)) n++; } if (n >= 4) { Object.assign(a.bbox, q); break; } }
      const B = a.bbox, w0 = Math.max(12, B.x1 - B.x0), h0 = Math.max(12, B.y1 - B.y0), SX = Math.min(w0 * 1.6 + 6, w0 + 40), SY = Math.min(h0 * 1.6 + 6, h0 + 40); for (let t = 0, d = 1; t < 25 && d; t++) { d = 0; for (const s of segs) { const ic = ica(s.a, B, 0.3), id = ica(s.b, B, 0.3); if (ic === id) continue; const q = ic ? s.b : s.a, x0 = Math.min(B.x0, q.x), x1 = Math.max(B.x1, q.x), y0 = Math.min(B.y0, q.y), y1 = Math.max(B.y1, q.y); if (x1 - x0 > SX || y1 - y0 > SY) continue; if (x0 < B.x0 - 0.01 || x1 > B.x1 + 0.01 || y0 < B.y0 - 0.01 || y1 > B.y1 + 0.01) { B.x0 = x0; B.x1 = x1; B.y0 = y0; B.y1 = y1; d = 1; } } }
      // ölçüsü ve çatı yazısı sayısı okunmuş bir çatınınkiyle aynı olan ikinci çizim kopyadır, yeniden okunmaz
      { const en2 = B.x1 - B.x0, bo = B.y1 - B.y0, es = out.liste.find(q => Math.abs(q.bbox.x1 - q.bbox.x0 - en2) < 0.02 * en2 && Math.abs(q.bbox.y1 - q.bbox.y0 - bo) < 0.02 * bo && Math.abs((q.isaret || 0) - (a.isaret || 0)) <= 0.25 * Math.max(4, q.isaret || 0)); if (es && !a.plan) { es.kopya = (es.kopya || 0) + 1; continue; } }
      const kule = rs.filter(r => !/CATI ARASI|SACAK|EGIM|MAHYA/.test(norm(r.autoName || r.name || '')) && (ad2.includes(r) || g.doors.some(d => d.rooms && d.rooms.includes(r.key)) || r.boslukTur === 'merdiven' || (r.tahmin && /merdiven|asansor/.test(r.tahmin.tur || ''))));
      // merdiven kapısının açıldığı adsız boşluk, içinden eğik mahya ya da dere çizgisi geçiyorsa çatı arasıdır: üstü çatıyla örtülü, balkon değildir
      { const egik = segs.filter(s => { const dx = Math.abs(s.a.x - s.b.x), dy = Math.abs(s.a.y - s.b.y); return Math.hypot(dx, dy) > 2 && Math.min(dx, dy) > 0.35 * Math.max(dx, dy); }); for (let i = kule.length - 1; i >= 0; i--) { const r = kule[i]; if (ad2.includes(r) || r.drawnArea > 0 || !r.tahmin || /merdiven|asansor|saft|havabosluk/.test(r.tahmin.tur || '') || r.boslukTur || !(r.area > 8)) continue; let boy = 0; for (const s of egik) { const l = Math.hypot(s.a.x - s.b.x, s.a.y - s.b.y), m = Math.max(4, Math.ceil(l / 0.25)); let ic = 0; for (let j = 0; j < m; j++) { const t = (j + 0.5) / m, q = { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t }; if (inPoly(q, r.pts)) ic += l / m; } boy = Math.max(boy, ic); } if (boy > 0.6 * Math.sqrt(r.area)) kule.splice(i, 1); } }
      const S = segs.filter(s => ica(s.a, B, 3) || ica(s.b, B, 3)), K = kapali.filter(P => ica(P[0], B, 1)); const R = CAT.plan({ segs: S, kapali: K, texts: g.texts, bbox: B, kule: kule.map(r => ({ pts: r.pts, ad: r.autoName })), teras: /TERAS/.test(adi(a)), egim: 0 }); if (!R) { continue; }
      const cizim = R.bolum.reduce((t, b) => t + (b.tut ? b.tut.cizim.top : b.cizim.length), 0); if (!R.isaret && !(R.kaynak === 'yazi') && cizim < 4) continue; // yalnız dış hat: eğim, mahya, saçak yok
      const sk = g.texts.filter(t => /SACAK KOT/.test(norm(t.text)) && ica(t.p, B, 2)), kotT = g.texts.filter(t => ica(t.p, B, 2)).map(t => { const m = String(t.text).match(/^\s*(%%P|±|\+|-)\s*(\d{1,3}[.,]\d{2})\s*$/); return m ? { v: (m[1] === '-' ? -1 : 1) * +m[2].replace(',', '.'), p: t.p } : null; }).filter(Boolean), say = new Map(); for (const t of sk) { let en = null, ed = 1.5; for (const k of kotT) { const d = Math.hypot(k.p.x - t.p.x, k.p.y - t.p.y); if (d < ed) { ed = d; en = k; } } if (en) say.set(en.v, (say.get(en.v) || 0) + 1); }
      const kot = [...say].sort((p, q) => q[1] - p[1])[0]; if (kot) R.sacakKot = kot[0];
      // uydurma odalar: çatının içinde ya da saçak şeridinde kalan, adı yazılmamış, kapısı olmayan yüzeyler
      const oku2 = R.teras || R.isaret >= 5 || R.bolum.some(b => b.tut && b.tut.hesap.oran > 0.4); if (a.plan && oku2) for (const r of rs) { if (kule.includes(r) || ot >= 3 && r.tahmin && /saft|havabosluk/.test(r.tahmin.tur || '')) continue; out.sil.add(r.key); }
      for (const b of R.bolum) { delete b.cizim; if (b.K) { b.K = { yuz: b.K.yuz.map(y => ({ i: y.i, plan: y.plan, egim: y.egim, pts: y.pts, n: y.n, a: y.a })), cizgi: b.K.cizgi, kenar: b.K.kenar }; } }
      // aynı çatı iki paftada çizilmiş olabilir (çatı katı planı ve çatı planı): ölçüleri tutuyorsa bir kez sayılır
      { const es = out.liste.find(q => Math.abs(q.plan - R.plan) < 0.03 * R.plan && Math.abs((q.bbox.x1 - q.bbox.x0) - (B.x1 - B.x0)) < 0.05 * (B.x1 - B.x0) && Math.abs((q.bbox.y1 - q.bbox.y0) - (B.y1 - B.y0)) < 0.05 * (B.y1 - B.y0)); if (es) { es.kopya = (es.kopya || 0) + 1; continue; } }
      out.liste.push(Object.assign({ id: a.id, ad: a.ad, bbox: B, kule: kule.map(r => ({ key: r.key, ad: r.autoName, pts: r.pts })) }, R));
    }
    // aynı çatının ikinci çizimi (çatı katı planı ile çatı planı, kenarda döndürülüp yeniden çizilmiş parça): dış hattında art arda gelen kenar boyları ve aradaki açılar tutar.
    // En geniş okunan kalır; kat planı olanın yerine geçer ki 3 boyutluda kendi katında dursun
    if (out.liste.length > 1) { const koseler = c => { const L = []; for (const b of c.bolum) { let P = b.P; if (polyArea(P) < 0) P = P.slice().reverse(); const n = P.length; for (let i = 0; i < n; i++) { const p = P[i], q = P[(i + 1) % n], r = P[(i + 2) % n], u = Math.hypot(q.x - p.x, q.y - p.y), v = Math.hypot(r.x - q.x, r.y - q.y); L.push({ u, v, a: Math.atan2((q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x), (q.x - p.x) * (r.x - q.x) + (q.y - p.y) * (r.y - q.y)), p }); } } return L; };
      const es = (A, C) => { let top = 0, tut = 0; const kay = []; for (const x of A) { top += x.u; if (x.u < 0.3 || x.v < 0.3) continue; const y = C.find(y => Math.abs(y.u - x.u) < 0.03 && Math.abs(y.v - x.v) < 0.03 && Math.abs(Math.sin((y.a - x.a) / 2)) < 0.02); if (y) { tut += x.u; kay.push({ x: y.p.x - x.p.x, y: y.p.y - x.p.y }); } } return { oran: top ? tut / top : 0, kay }; };
      const ort = v => v.sort((p, q) => p - q)[v.length >> 1], blokU = c => (g.plans.find(p => p.id === c.id) || {}).blok || '', odali = c => ((g.plans.find(p => p.id === c.id) || {}).rooms || []).length > 0 || (c.kule || []).length > 0, tasi = (o, dx, dy) => { if (Array.isArray(o)) { o.forEach(q => tasi(q, dx, dy)); return; } if (!o || typeof o !== 'object') return; if (typeof o.x === 'number' && typeof o.y === 'number') { o.x += dx; o.y += dy; return; } for (const k of Object.keys(o)) if (k !== 'n') tasi(o[k], dx, dy); };
      // yönü aynı iki çizim kutu ortasından üst üste konur: alanlarının en az %85'i ortaksa aynı çatıdır (biri saçağın iç, öbürü dış çizgisinden okunmuş olabilir); kayma bacalardan inceltilir
      const ortus = (A, C) => { const kt = c => bbox([].concat(...c.bolum.map(b => b.P))), a = kt(A), c = kt(C); if (Math.abs((a.x1 - a.x0) - (c.x1 - c.x0)) > 0.05 * (a.x1 - a.x0) || Math.abs((a.y1 - a.y0) - (c.y1 - c.y0)) > 0.05 * (a.y1 - a.y0)) return null;
        let dx = (c.x0 + c.x1 - a.x0 - a.x1) / 2, dy = (c.y0 + c.y1 - a.y0 - a.y1) / 2; const F = []; for (const p of A.baca || []) for (const q of C.baca || []) if (p.c && q.c && Math.hypot(q.c.x - p.c.x - dx, q.c.y - p.c.y - dy) < 1) F.push([q.c.x - p.c.x, q.c.y - p.c.y]); if (F.length >= 4) { dx = ort(F.map(f => f[0])); dy = ort(F.map(f => f[1])); }
        const g = Math.max(0.3, Math.sqrt((a.x1 - a.x0) * (a.y1 - a.y0) / 2500)), ic = (p, L) => L.some(b => inPoly(p, b.P)); let k = 0, t = 0; for (let x = a.x0 + g / 2; x < a.x1; x += g) for (let y = a.y0 + g / 2; y < a.y1; y += g) { const u = ic({ x, y }, A.bolum), v = ic({ x: x + dx, y: y + dy }, C.bolum); if (u || v) t++; if (u && v) k++; } return t && k >= 0.85 * t ? { dx, dy } : null; };
      const L = out.liste.slice().sort((a, b) => b.plan - a.plan), K = new Map(L.map(c => [c, koseler(c)])); for (let i = 0; i < L.length; i++) { const A = L[i]; if (!out.liste.includes(A)) continue; for (let j = i + 1; j < L.length; j++) { const C = L[j]; if (!out.liste.includes(C) || blokU(A) && blokU(C) && blokU(A) !== blokU(C)) continue; const e = es(K.get(C), K.get(A)), u = ortus(A, C); if (!u && (e.oran < 0.5 || e.kay.length < 6)) continue;
        let dx, dy, duz; if (u) { dx = -u.dx; dy = -u.dy; duz = true; } else { dx = ort(e.kay.map(q => q.x)); dy = ort(e.kay.map(q => q.y)); duz = e.kay.filter(q => Math.hypot(q.x - dx, q.y - dy) < 0.1).length >= 0.6 * e.kay.length; }
        if (odali(C) && !odali(A)) { if (!duz) continue; const Y = JSON.parse(JSON.stringify(A)); for (const k of ['bolum', 'baca', 'dis', 'serit']) if (Y[k]) tasi(Y[k], -dx, -dy); Object.assign(A, Y, { id: C.id, ad: C.ad, bbox: C.bbox, kule: C.kule, sacakKot: A.sacakKot !== undefined ? A.sacakKot : C.sacakKot }); K.set(A, koseler(A)); }
        A.kopya = (A.kopya || 0) + 1; out.liste.splice(out.liste.indexOf(C), 1); } } }
    // vaziyet planındaki ya da küçük ölçekli özetteki çatı, asıl çatı planının kopyasıdır
    if (out.liste.length > 1) { const SITE = /(^|\s)YOL(\s|$)|PARSEL|(^|\s)ADA(\s|$)|TAKS|KAKS|CEKME MESAFE|TRETUAR|KALDIRIM|IMAR/, tut = c => { const l = c.bolum.filter(b => b.tut && b.tut.hesap.top > 0), t = l.reduce((q, b) => q + b.tut.hesap.top, 0); return t ? l.reduce((q, b) => q + b.tut.hesap.oran * b.tut.hesap.top, 0) / t : 0; }, saha = c => g.texts.filter(t => ica(t.p, c.bbox, 5) && SITE.test(norm(String(t.text).split('\n')[0]))).length >= 2, planli = c => g.plans.some(p => p.id === c.id), puan = c => tut(c) + (planli(c) ? 0.3 : 0) - (saha(c) ? 0.5 : 0);
      const en = out.liste.reduce((a, b) => puan(b) > puan(a) ? b : a), sekil = c => c.sacak * c.sacak / c.plan; out.liste = out.liste.filter(c => { if (c === en || planli(c)) return true; const kucuk = Math.abs(sekil(c) / sekil(en) - 1) < 0.06 && c.plan < 0.9 * en.plan; if (kucuk || saha(c) || (tut(c) < 0.5 && tut(en) > tut(c) + 0.15)) { en.kopya = (en.kopya || 0) + 1; return false; } return true; }); }
    return out;
  }

  /** İçerideki hayali gezgin. Dönen: { kat: [{ id, oda, gezilen, cizgi: duvardan çıkıp duvara giren, kapı ya da geçiş olmayan kenarlar, icte: içinden duvar çizgisi geçen odalar, kopuk: kapıyla hiçbir yere bağlanmayan odalar }] } */
  function gezIc(rooms, doors, windows, plans, wq, prims, roleOf) {
    const uz = (p, q) => Math.hypot(p.x - q.x, p.y - q.y), son = { kat: [] }, bosluk = r => !!r.boslukTur || /^(saft|havabosluk|asansor|nis|dis)$/.test((r.tahmin || {}).tur || ''), acik = r => (r.tahmin && r.tahmin.tur === 'balkon') || /BALKON|TERAS|VERANDA|BAHCE|OTOPARK|GIRISI$/.test(norm(r.autoName || ''));
    for (const pl of plans) { if (pl.cati) continue; const L = rooms.filter(r => r.plan === pl.id && r.bbox); if (L.length < 2) continue; const N = new Map(L.map(r => [r.key, new Set()])), bag = (a, b) => { if (a !== b && N.has(a) && N.has(b)) { N.get(a).add(b); N.get(b).add(a); } }, dis = new Set();
      const od = (p, r0) => { let e = null; for (const q of L) if (q !== r0 && p.x > q.bbox.x0 && p.x < q.bbox.x1 && p.y > q.bbox.y0 && p.y < q.bbox.y1 && (!e || q.area < e.area) && inPoly(p, q.pts)) e = q; return e; };
      for (const d of doors) { const l = d.rooms || []; if (l.length > 1) bag(l[0], l[1]); else if (l.length === 1) dis.add(l[0]); } const cizgi = [];
      for (const r of L) { const yon = polyArea(r.pts) > 0 ? 1 : -1; for (const s of r.openSegs || []) { const u = uz(s.a, s.b); if (u < 0.3) continue; if (s.kom) { bag(r.key, s.kom); } const ux = (s.b.x - s.a.x) / u, uy = (s.b.y - s.a.y) / u, m = { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 }; let k = null; for (const t of [0.05, 0.15, 0.25, 0.4]) { k = od({ x: m.x + uy * yon * t, y: m.y - ux * yon * t }, r); if (k) break; } if (k) bag(r.key, k.key); if (!s.tur && !acik(r) && !(k && acik(k))) cizgi.push({ oda: r.autoName, key: r.key, a: s.a, b: s.b, uz: u, kom: k ? k.autoName : null }); } }
      // içinden duvar çizgisi geçen oda: iki oda birleşmiş olabilir (kapalı kolon ve baca kesitleri sayılmaz)
      const icte = []; for (const r of L) { if (bosluk(r) || acik(r) || r.area < 2) continue; let top = 0, en = null; for (const w of wq(r.bbox.x0, r.bbox.y0, r.bbox.x1, r.bbox.y1)) { const l = uz(w.a, w.b); if (l < 0.6) continue; const K = Math.max(3, Math.ceil(l / 0.15)); let t = 0; for (let i = 0; i < K; i++) { const p = { x: w.a.x + (w.b.x - w.a.x) * (i + 0.5) / K, y: w.a.y + (w.b.y - w.a.y) * (i + 0.5) / K }; if (inPoly(p, r.pts) && distToBoundary(p, r.pts) > 0.06) t += l / K; } if (t > 0.6) { top += t; if (!en || t > en.t) en = { t, a: w.a, b: w.b }; } } const en2 = Math.min(r.bbox.x1 - r.bbox.x0, r.bbox.y1 - r.bbox.y0); if (en && en.t > Math.max(1, 0.5 * en2)) icte.push({ oda: r.autoName, key: r.key, a: en.a, b: en.b, uz: en.t }); }
      // kapıdan kapıya: merdiven, asansör, hol ya da dışarı açılan kapıdan başlanır
      const gor = new Set(), Q = []; const bas = r => { if (!gor.has(r.key)) { gor.add(r.key); Q.push(r.key); } }; for (const r of L) if (dis.has(r.key) || r.disTur === 'giris' || /MERDIVEN|KAT HOLU|KORIDOR|SAHANLIK|OTOPARK/.test(norm(r.autoName || '')) || (r.tahmin && r.tahmin.tur === 'merdiven')) bas(r); if (!Q.length) { const e = L.slice().sort((a, b) => N.get(b.key).size - N.get(a.key).size)[0]; if (e) bas(e); }
      for (let i = 0; i < Q.length; i++) for (const k of N.get(Q[i])) if (!gor.has(k)) { gor.add(k); Q.push(k); }
      // giyinme bölümü gibi kapısız bölümler komşusuyla ortak duvarsız kenardan geçilir; hâlâ ulaşılamayanlar yazılır
      const kopuk = L.filter(r => !gor.has(r.key) && !bosluk(r)).map(r => ({ oda: r.autoName, key: r.key, area: r.area, ip: r.ip }));
      son.kat.push({ id: pl.id, ad: pl.name, oda: L.length, gezilen: L.length - kopuk.length, cizgi, icte, kopuk }); }
    return son;
  }
  /** Aynı çizilmiş katlar birbirini tamamlar: odaları yer ve alan olarak %2 içinde tutan iki katta, birinde bulunan kapı ötekinde aynı duvar boşluğunda
   *  yoksa oraya da işlenir; birinde duvarı kapalı okunan kenar ötekinde çizgi birleşmediği için açık kalmışsa kapanır. Boşluk yerine duvar çiziliyse kat farkıdır, dokunulmaz. */
  function kardesIsle(rooms, doors, windows, bir, wq) {
    const son = { kapi: 0, kenar: 0, cift: 0 }, K = bir.kat.filter(k => k.bagli); if (K.length < 2 || !wq) return son; const od = new Map(); for (const r of rooms) { if (!od.has(r.plan)) od.set(r.plan, []); od.get(r.plan).push(r); }
    const uz = (p, q) => Math.hypot(p.x - q.x, p.y - q.y), icb = (p, r) => p.x >= r.bbox.x0 && p.x <= r.bbox.x1 && p.y >= r.bbox.y0 && p.y <= r.bbox.y1 && inPoly(p, r.pts), kapilar = new Map();
    for (const d of doors) for (const k of d.rooms || []) { if (!kapilar.has(k)) kapilar.set(k, []); kapilar.get(k).push(d); } const penc = new Map(); for (const d of windows) for (const k of d.rooms || []) { if (!penc.has(k)) penc.set(k, []); penc.get(k).push(d); }
    // boşluğun iki yüzünde duvar çizgisi var mı (varsa orada kapı yok, duvar var)
    const dolu = (a, b) => { const W = wq(Math.min(a.x, b.x) - 0.3, Math.min(a.y, b.y) - 0.3, Math.max(a.x, b.x) + 0.3, Math.max(a.y, b.y) + 0.3); let n = 0; for (const t of [0.2, 0.35, 0.5, 0.65, 0.8]) { const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; if (W.some(s => distSeg(p, s.a, s.b) < 0.03)) n++; } return n >= 3; };
    for (const X of K) for (const Y of K) { if (X === Y || (X.don || 0) !== (Y.don || 0)) continue; const A = od.get(X.id) || [], C = od.get(Y.id) || []; if (A.length < 3 || C.length < 3 || Math.min(A.length, C.length) < 0.7 * Math.max(A.length, C.length)) continue;
      const dx = Y.ox - X.ox, dy = Y.oy - X.oy, es = new Map(); for (const r of A) { const p = { x: r.ip.x + dx, y: r.ip.y + dy }; let e = null; for (const q of C) if (icb(p, q) && (!e || q.area < e.area)) e = q; if (e && Math.abs(e.area - r.area) <= Math.max(0.12, 0.02 * r.area)) es.set(r.key, e); } if (es.size < 0.7 * Math.min(A.length, C.length)) continue; son.cift++;
      const tas = p => ({ x: p.x + dx, y: p.y + dy });
      for (const r of A) for (const d of kapilar.get(r.key) || []) { if (d.kardes || d.rooms[0] !== r.key || !d.mid || !d.esik || !d.rooms.every(k => es.has(k))) continue; const R = d.rooms.map(k => es.get(k)), m = tas(d.mid); if (R.some(q => (kapilar.get(q.key) || []).concat(penc.get(q.key) || []).some(e => e.mid && uz(e.mid, m) < Math.max(0.45, d.w * 0.6)))) continue;
        const Q = d.esik.map(tas), u = uz(Q[0], Q[1]), v = uz(Q[1], Q[2]), ilk = Math.abs(u - d.w) < Math.abs(v - d.w), F = ilk ? [[Q[0], Q[1]], [Q[2], Q[3]]] : [[Q[1], Q[2]], [Q[3], Q[0]]]; if (dolu(F[0][0], F[0][1]) || dolu(F[1][0], F[1][1])) continue;
        const n = Object.assign({}, d, { mid: m, rooms: R.map(q => q.key), esik: Q, kardes: X.ad, tahmin: true, not: 'aynı çizilmiş kattan' }); for (const k of ['c', 's', 'e', 'leafEnd']) if (n[k] && n[k].x !== undefined) n[k] = tas(n[k]); delete n.wall; doors.push(n); for (const q of R) { if (!kapilar.has(q.key)) kapilar.set(q.key, []); kapilar.get(q.key).push(n); } son.kapi++; }
      // Y'de açık kalan kenar X'te duvar
      for (const [k, q] of es) { if (!(q.openSegs || []).some(s => !s.tur)) continue; const r = A.find(z => z.key === k), acik = r.openSegs || []; for (const s of q.openSegs) { if (s.tur || uz(s.a, s.b) > 3) continue; const m = { x: (s.a.x + s.b.x) / 2 - dx, y: (s.a.y + s.b.y) / 2 - dy }; if (acik.some(w => distSeg(m, w.a, w.b) < 0.25)) continue; const a = { x: s.a.x - dx, y: s.a.y - dy }, b = { x: s.b.x - dx, y: s.b.y - dy }; if (!dolu(a, b)) continue; s.tur = 'kardes'; q.openLen = Math.max(0, q.openLen - uz(s.a, s.b)); son.kenar++; } } }
    return son;
  }
  /** Kesişim alanı, yatay dilimlerle: her dilimin ortasındaki ortak uzunluk × dilim yüksekliği (kenarları birbirine milimetre yakın giden çokgenlerde de doğru). */
  function interArea(A, B) {
    const y0 = Math.max(Math.min(...A.map(p => p.y)), Math.min(...B.map(p => p.y))), y1 = Math.min(Math.max(...A.map(p => p.y)), Math.max(...B.map(p => p.y)));
    if (!(y1 > y0)) return 0;
    const ys = [y0, y1]; for (const p of A) if (p.y > y0 && p.y < y1) ys.push(p.y); for (const p of B) if (p.y > y0 && p.y < y1) ys.push(p.y);
    ys.sort((a, b) => a - b);
    const kes = (P, y) => { const x = []; for (let i = 0, n = P.length; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; if ((a.y > y) !== (b.y > y)) x.push(a.x + (y - a.y) / (b.y - a.y) * (b.x - a.x)); } return x.sort((p, q) => p - q); };
    let S = 0;
    for (let i = 0; i + 1 < ys.length; i++) {
      const h = ys[i + 1] - ys[i]; if (h < 1e-9) continue;
      const k = Math.max(1, Math.min(8, Math.ceil(h / 0.25))); // eğik kenarların kesiştiği dilimlerde ince adım
      for (let j = 0; j < k; j++) {
        const y = ys[i] + h * (j + 0.5) / k, a = kes(A, y), b = kes(B, y);
        for (let m = 0; m + 1 < a.length; m += 2) for (let n = 0; n + 1 < b.length; n += 2) { const d = Math.min(a[m + 1], b[n + 1]) - Math.max(a[m], b[n]); if (d > 0) S += d * h / k; }
      }
    }
    return S;
  }
  const ccw = pts => { const c = cleanPoly(pts); return polyArea(c) < 0 ? c.slice().reverse() : c; };

  /**
   * Her kat planında: duvar çizgilerinin oluşturduğu yüzeylerin toplamı (dıştan dışa alan) ile
   * odalar + duvar + kapı eşiği + pencere boşluğu + şaft + kolon toplamını karşılaştırır.
   * Fark: hiçbir sınıfa girmeyen yüzeyler (adsız boşluk) + üst üste binen oda alanları + duvar dışına taşan oda alanları.
   */
  function closureCheck(src, rooms, plans, prims, roleOf, kal) {
    kal = kal || 0.2;
    const t0 = Date.now();
    const faces = src.faces.filter(f => f.area >= 1e-5 && f.area <= ALAN_MAX);
    if (!faces.length) return null;
    faces.forEach(f => { f.bb = f.bb || bbox(f.pts); f.ip = f.ip || interiorPoint(f.pts); });
    // yüzeyleri ortak köşelerden bileşenlere ayır
    const par = faces.map((f, i) => i), vid = new Map();
    const find = i => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
    faces.forEach((f, i) => { for (const v of f.pts) { const j = vid.get(v); if (j === undefined) vid.set(v, i); else { const a = find(j), b = find(i); if (a !== b) par[a] = b; } } });
    faces.forEach((f, i) => { f.comp = find(i); });
    // ızgara
    const G = 2, grid = new Map(), gk = (x, y) => Math.floor(x / G) + ',' + Math.floor(y / G);
    faces.forEach(f => { for (let x = Math.floor(f.bb.x0 / G); x <= Math.floor(f.bb.x1 / G); x++) for (let y = Math.floor(f.bb.y0 / G); y <= Math.floor(f.bb.y1 / G); y++) { const k = x + ',' + y; (grid.get(k) || grid.set(k, []).get(k)).push(f); } });
    const faceAt = (p, notComp, minA) => { let best = null; for (const g of grid.get(gk(p.x, p.y)) || []) { if (g.comp === notComp || (minA && g.area <= minA)) continue; if (p.x < g.bb.x0 || p.x > g.bb.x1 || p.y < g.bb.y0 || p.y > g.bb.y1) continue; if (inPoly(p, g.pts) && (!best || g.area < best.area)) best = g; } return best; };
    // bileşen bir başka bileşenin yüzeyinin içinde mi (ada: kolon, şaft, adsız kutu)?
    const comps = new Map(); faces.forEach(f => { (comps.get(f.comp) || comps.set(f.comp, []).get(f.comp)).push(f); });
    const compParent = new Map();
    for (const [c, fs] of comps) { const rep = fs.reduce((a, b) => b.area > a.area ? b : a); const cA = fs.reduce((s2, f) => s2 + f.area, 0); const pf = faceAt(rep.ip, c, cA); if (pf) compParent.set(c, pf); }
    const islandsOf = new Map();
    for (const [c, pf] of compParent) { const a = comps.get(c).reduce((s, f) => s + f.area, 0); (islandsOf.get(pf) || islandsOf.set(pf, []).get(pf)).push({ c, a }); }
    // sınıf ipuçları
    const shaftTs = prims.filter(p => p.t === 'text' && SHAFT_RX.test(norm(String(p.text || '').split('\n')[0]))).map(p => p.p);
    const winSegs = [], colPolys = [];
    for (const p of prims) {
      const r = roleOf(p.layer);
      if (r === 'window' && p.t !== 'text') { if (p.t === 'seg') winSegs.push([p.a, p.b]); else if (p.pts) for (let i = 0; i + 1 < p.pts.length; i++) winSegs.push([p.pts[i], p.pts[i + 1]]); }
      else if (r === 'column') { if (p.t === 'hatch') p.loops.forEach(l => colPolys.push(l)); else if (p.pts && p.closed && p.pts.length >= 3) colPolys.push(p.pts); }
    }
    const kovaS = MEK.kova(winSegs), kolKova = new Map(); colPolys.forEach(l => { const b = bbox(l); for (let x = Math.floor(b.x0 / G); x <= Math.floor(b.x1 / G); x++) for (let y = Math.floor(b.y0 / G); y <= Math.floor(b.y1 / G); y++) { const k = x + ',' + y; (kolKova.get(k) || kolKova.set(k, []).get(k)).push(l); } });
    const thr = (src.thr || []).map(th => ({ q: ccw(th.quad), c: { x: (th.quad[0].x + th.quad[2].x) / 2, y: (th.quad[0].y + th.quad[2].y) / 2 } }));
    const kindOf = f => {
      const per = polyLen(f.pts, true), t = per ? 2 * f.area / per : 0;
      if (thr.some(th => inPoly(f.ip, th.q) || inPoly(th.c, f.pts))) return 'kapı eşiği';
      if (shaftTs.some(p => p.x >= f.bb.x0 && p.x <= f.bb.x1 && p.y >= f.bb.y0 && p.y <= f.bb.y1 && inPoly(p, f.pts))) return 'şaft / hava boşluğu';
      if ((kolKova.get(gk(f.ip.x, f.ip.y)) || []).some(L => inPoly(f.ip, L))) return 'kolon';
      // içine duvardan belirgin geniş bir daire sığıyorsa duvar gövdesi ya da pencere boşluğu olamaz (küçük WC kabini, dolap nişi)
      if (t > 0.3 && f.area >= 0.35 && 2 * MEK.enIc(f.pts).r > Math.max(0.6, 2.1 * kal)) return 'adsız alan';
      if (t <= 0.45 && kovaS(f.ip, 0.5).some(([a, b]) => distSeg(f.ip, a, b) <= Math.max(0.12, t))) return 'pencere boşluğu';
      if (t <= 0.75) return 'duvar';
      return 'adsız alan';
    };
    const out = [];
    for (const pl of plans.length ? plans : [null]) {
      
      const rs = rooms.filter(r => (!pl || r.plan === pl.id) && r.pts && r.pts.length >= 3);
      if (rs.length < 2) continue;
      const rp = rs.map(r => ({ r, pts: ccw(r.pts), bb: bbox(r.pts), poly: Math.abs(polyArea(r.pts)) - (r.ada || []).reduce((q, g) => q + g.area, 0), ex: r.exArea || 0 }));
      // bu plana ait bileşenler: bir odanın iç noktasını taşıyan yüzeylerin bileşenleri (+ onların içindeki adalar)
      const hit = new Set();
      // teras, balkon gibi duvarla kapanmayan mekânın iç noktası bahçe ya da pafta çerçevesi yüzeyine düşer: o yüzey binanın dış sınırı değildir
      for (const x of rp) { const f = faceAt(interiorPoint(x.pts), null); if (f && f.area <= Math.max(2.5 * x.poly, x.poly + 15)) hit.add(f.comp); }
      // odası olan bileşen, yine odası olan bir bileşenin içindeyse ada; değilse (çevresinde istinat duvarı, parsel gibi odasız bir çizgi varsa) kat planının dış sınırıdır
      const keep = new Set([...hit].filter(c => !compParent.has(c) || !hit.has(compParent.get(c).comp)));
      if (!keep.size) continue;
      const topFaces = faces.filter(f => keep.has(f.comp));
      const islandFaces = [];
      for (const [c, pf] of compParent) if (keep.has(pf.comp) && !keep.has(c)) islandFaces.push(...comps.get(c));
      const cov = f => { let s = 0, hits = 0; for (const x of rp) { if (x.bb.x1 < f.bb.x0 || x.bb.x0 > f.bb.x1 || x.bb.y1 < f.bb.y0 || x.bb.y0 > f.bb.y1) continue; let a = interArea(ccw(f.pts), x.pts); if (a > 1e-6 && x.r.ada) for (const g of x.r.ada) a -= interArea(ccw(f.pts), g.pts); if (a > 1e-6) { s += a; hits++; } } return { s, hits }; };
      const halka = f => { let s = 0; for (const x of rp) for (const g of x.r.ada || []) { const b = bbox(g.pts); if (b.x1 < f.bb.x0 || b.x0 > f.bb.x1 || b.y1 < f.bb.y0 || b.y0 > f.bb.y1) continue; s += interArea(ccw(f.pts), g.pts) * (1 - g.ic / g.area); } return s; }; // ortadaki asansörün kasası
      const cati = !!pl && /CATI/.test(norm((pl.title || '') + ' ' + (pl.name || ''))), adaVar = rs.some(r => r.ada), cat = {}, undef = [], overl = []; const govde = [];
      let Aout = 0, covered = 0, overlap = 0;
      const addF = (f, net, isl) => {
        const c = cov(f); let cs = c.s;
        if (isl) cs -= isl.reduce((s, g) => s + g.cov, 0);
        f.cov = c.s;
        const inRoom = Math.min(Math.max(cs, 0), net);
        covered += inRoom;
        if (cs > net + 1e-4) { overlap += cs - net; overl.push({ ip: f.ip, a: cs - net }); }
        let rem = net - inRoom; const hk = adaVar ? halka(f) : 0; if (hk > 1e-5) { const h = Math.min(rem, hk); cat['duvar'] = (cat['duvar'] || 0) + h; rem -= h; }
        if (rem > 1e-5) { let k = kindOf(f); if (k === 'adsız alan' && inRoom > 1e-3 && rem <= 0.6 && rem <= 0.2 * net) k = 'kapı eşiği'; /* odanın dışında bırakılmış kapı girintisi (asansör kapısı gibi) */ if (k === 'adsız alan' && cati && rem >= 5) k = 'çatı yüzeyi';  cat[k] = (cat[k] || 0) + rem; if (rem > 0.5 * net && (k === 'duvar' || k === 'kolon' || k === 'pencere boşluğu') && f.pts.length <= 600) govde.push(Object.assign({ k: k[0], halka: !!(isl && isl.length), pts: f.pts.map(q => ({ x: q.x, y: q.y })) }, isl && isl.length && isl.length <= 300 ? { delik: isl.map(g => g.pts.map(q => ({ x: q.x, y: q.y }))) } : {})); if (k === 'adsız alan' && rem >= 0.05) undef.push({ ip: f.ip, a: rem, pts: f.pts }); }
      };
      for (const f of islandFaces) addF(f, f.area, null);
      for (const f of topFaces) {
        const isl = (islandsOf.get(f) || []).filter(g => !keep.has(g.c));
        const islA = isl.reduce((s, g) => s + g.a, 0);
        const iFaces = isl.length ? [].concat(...isl.map(g => comps.get(g.c))) : null;
        Aout += f.area;
        addF(f, f.area - islA, iFaces);
      }
      const polySum = rp.reduce((s, x) => s + x.poly, 0), exSum = rp.reduce((s, x) => s + x.ex, 0);
      const Arep = rs.reduce((s, r) => s + r.area, 0);
      if (exSum > 0) { cat['kapı eşiği'] = (cat['kapı eşiği'] || 0) + exSum; covered -= exSum; }
      // duvar dışına taşan oda alanı (balkon, teras gibi duvar çizgisiyle kapanmayan)
      const outside = Math.max(0, polySum - exSum - covered - overlap);
      const nonRoom = Object.values(cat).reduce((s, v) => s + v, 0) - (cat['adsız alan'] || 0);
      // dıştan dışa (duvar dışı oda alanı dahil) − odalar − diğer kalemler
      const gross = Aout + outside;
      const diff = gross - nonRoom - Arep;
      // oda bazında: oda alanı ile oda çokgeninin yüzeylerle örtüşen kısmı
      const nearName = ip => { let b = null, bd = Infinity; for (const x of rp) { const d = inPoly(ip, x.pts) ? 0 : distToBoundary(ip, x.pts); if (d < bd) { bd = d; b = x.r; } } return b ? (b.autoName || b.name || '') : ''; };
      const inName = ip => rp.filter(x => inPoly(ip, x.pts)).map(x => x.r.autoName || x.r.name || '');
      undef.forEach(u => { u.near = nearName(u.ip); if (u.pts.length > 60) delete u.pts; });
      overl.forEach(u => { u.rooms = inName(u.ip); });
      const lab = rs.filter(r => r.drawnArea > 0);
      out.push({ govde, labN: lab.length, labSum: lab.reduce((s2, r) => s2 + r.drawnArea, 0), labCalc: lab.reduce((s2, r) => s2 + r.area, 0), id: pl ? pl.id : '', name: pl ? pl.name : 'Çizim', Aout, outside, gross, rooms: Arep, cat, nonRoom, undef: undef.sort((a, b) => b.a - a.a).slice(0, 12), undefA: cat['adsız alan'] || 0, overlap, overl: overl.sort((a, b) => b.a - a.a).slice(0, 8), diff, pct: gross > 0 ? Math.abs(diff) / gross * 100 : 0 });
    }
    return out.length ? { plans: out, ms: Date.now() - t0 } : null;
  }

  // ---------------- kalıp planı: kolon, perde, kiriş, döşeme, temel ----------------
  // Kalıp planında elemanlar etiketle yazılır (ölçüler cm). Tek satır: S101 30/60, K101 25/50, D101 h=15.
  // İki satır (STA4-CAD, ideCAD vb.): "S101" altında "(30/60)", "D101" altında "d=15cm" ya da "15cm".
  // Planlar pafta başlığından (… KAT KALIP PLANI, +3.70 KOTU) ayrılır; kat yüksekliği kot farkından bulunur.
  const KOT = /^([+\-±]?)\s*(\d{1,2})[.,](\d{2})$/;
  const kotVal = s => { const m = String(s).trim().replace(/\s+/g, '').match(KOT); if (!m) return null; const v = +(m[2] + '.' + m[3]); return m[1] === '-' ? -v : v; };
  const COL1 = /^(S[PO]?[SBZ]?|P[SBZ]?)\s*-?\s*(\d{1,4}[A-Z]?)\s*\(?\s*(\d{2,3})\s*[\/X*]\s*(\d{2,4})\s*\)?$/;
  // üç ölçülü perde: boy / yükseklik / kalınlık. Son katta tavandan yüksek biten perde (asansör kulesi) böyle yazılır: P206 340/420/25
  const PER3 = /^(SP[BZ]?|P[SBZ]?)\s*-?\s*(\d{1,4}[A-Z]?)\s*\(?\s*(\d{2,4})\s*[\/X*]\s*(\d{3})\s*[\/X*]\s*(\d{2})\s*\)?$/;
  const COLN = /^(S[PO]?[SBZ]?|P[SBZ]?)\s*-?\s*(\d{1,4}[A-Z]?)$/;
  // blok harfli adlar (E-F blok: SE4, PÇE10, KF15, DE02): yalnız kolon, perde, kiriş ve döşeme katmanlarında aranır
  const COLB1 = /^([SP][A-Z]{1,2})\s*-?\s*(\d{1,4}[A-Z]?)\s*\(?\s*(\d{2,3})\s*[\/X*]\s*(\d{2,4})\s*\)?$/, COLBN = /^([SP][A-Z]{1,2})\s*-?\s*(\d{1,4}[A-Z]?)$/;
  const BEAMB1 = /^(K[A-Z]{1,2})\s*-?\s*(\d{1,4}[A-Z]?)\s*\(?\s*(\d{2,3})\s*[\/X*]\s*(\d{2,3})\s*\)?$/, BEAMN = /^(K[A-Z]{0,2}|BK)\s*-?\s*(\d{1,4}[A-Z]?)$/;
  const SLABBN = /^(D[A-Z]{1,2})\s*-?\s*(\d{1,4}[A-Z]?)(?:\s+(.*))?$/, isSlabL = l => /DOSEME|SLAB/.test(norm(l)) && !/DONATI|REBAR/.test(norm(l));
  const DIM = /^\(\s*(\d{2,3})\s*[\/X*]\s*(\d{2,4})\s*\)$|^(\d{2,3})\s*[\/X*]\s*(\d{2,4})$/;
  const BEAM1 = /^(KB|KZ|KS|K|BK)\s*-?\s*(\d{1,4}[A-Z]?)\s*\(?\s*(\d{2,3})\s*[\/X*]\s*(\d{2,3})\s*\)?$/;
  const FOOT1 = /^(TK[BZ]?|TB|TM|MT|T)\s*-?\s*(\d{1,4}[A-Z]?)\s*\(?\s*(\d{2,3})\s*[\/X*]\s*(\d{2,3})\s*\)?$/;
  const isFootL = l => /FOUND|FOOT|FND|TEMEL|RADYE|MAT/.test(norm(l));
  const SLABN = /^(DS|DB|DZ|D)\s*-?\s*(\d{1,4}[A-Z]?)(?:\s+(.*))?$/;
  const THK = /(?:^|\s)[DH]\s*[=:]\s*(\d{1,2})\s*(?:CM)?\b|^(\d{1,2})\s*CM$/;
  const TITLE = /KALIP|(TEMEL|RADYE) ?(APL|PLANI|KALIP|VE )|DOSEME PLANI/;
  const RADN = /^(RD|R)\s*-?\s*(\d{1,3})$/, THKR = /(?:^|\s)[DH]\s*[=:]\s*(\d{2,3})\s*(?:CM)?\b/;
  const isBeamL = l => /KIRIS|BEAM|(^|[^A-Z])K[0-9]?$|S-BEAM/.test(norm(l));
  const isColL = l => /KOLON|COLUMN|PERDE|PANEL|PENC|S-COL/.test(norm(l));

  /** Kalıp planındaki eleman yazıları: kolon, perde, kiriş, temel ve döşeme etiketleri, ölçüleri ve yerleri. */
  function kalipYazilari(allTexts, prims) {

    const tx = allTexts.map(t => ({ t, s: norm(String(t.text).replace(/×/g, 'X')).replace(/\s+/g, ' ').trim(), th: t.h > 0 ? t.h : 0.125 }));
    const used = new Set();
    // dik yazılmış adın alt satırı yazının kendi yönünde aranır, orada yoksa sayfanın altında
    const below = (a, pred, maxDy) => { const r = (a.t.rot || 0) * Math.PI / 180; return (Math.abs(Math.sin(r)) > 0.02 && belowR(a, pred, maxDy, Math.cos(r), Math.sin(r))) || belowR(a, pred, maxDy, 1, 0); };
    const belowR = (a, pred, maxDy, ux, uy) => {
      let best = null;
      for (const o of tx) {
        if (o === a || used.has(o)) continue;
        const ex = o.t.p.x - a.t.p.x, ey = o.t.p.y - a.t.p.y, dy = ex * uy - ey * ux, dx = Math.abs(ex * ux + ey * uy);
        if (dy < a.th * 0.4 || dy > maxDy * a.th || dx > 2.5 * a.th) continue;
        if (!pred(o.s)) continue;
        if (!best || dy + dx < best.d) best = { o, d: dy + dx };
      }
      return best && best.o;
    };
    const secPolys = prims.filter(p => p.t === 'poly' && p.closed && p.pts && p.pts.length >= 4 && (isColL(p.layer) || isBeamL(p.layer)))
      .map(p => ({ pts: p.pts, A: Math.abs(polyArea(p.pts)), P: polyLen(p.pts, true), bb: bbox(p.pts) })).filter(c => c.A > 0.01 && c.A < 6);
    const els = [];
    for (const a of tx) {
      let m;
      const kolL = isColL(a.t.layer) && !isBeamL(a.t.layer), kirL = isBeamL(a.t.layer);
      if ((m = a.s.match(COL1)) || (kolL && (m = a.s.match(COLB1)))) { els.push({ k: 'col', pre: m[1], name: m[1] + m[2], b: +m[3] / 100, h: +m[4] / 100, p: a.t.p, layer: a.t.layer }); used.add(a); }
      else if ((m = a.s.match(PER3)) && +m[3] > +m[5] && +m[5] <= 60 && +m[4] >= 150) { els.push({ k: 'col', pre: m[1], name: m[1] + m[2], b: +m[3] / 100, h: +m[5] / 100, Hy: +m[4] / 100, p: a.t.p, layer: a.t.layer }); used.add(a); }
      else if ((m = a.s.match(FOOT1)) && (isFootL(a.t.layer) || /^TK/.test(m[1]))) { els.push({ k: 'beam', foot: true, name: m[1] + m[2], b: +m[3] / 100, h: +m[4] / 100, p: a.t.p, rot: a.t.rot || 0, layer: a.t.layer }); used.add(a); }
      else if ((m = a.s.match(BEAM1)) || (kirL && (m = a.s.match(BEAMB1)))) { els.push({ k: 'beam', name: m[1] + m[2], b: +m[3] / 100, h: +m[4] / 100, p: a.t.p, rot: a.t.rot || 0, layer: a.t.layer }); used.add(a); }
    }
    for (const a of tx) {
      if (used.has(a)) continue;
      let m;
      if ((m = a.s.match(COLN)) || (isColL(a.t.layer) && !isBeamL(a.t.layer) && (m = a.s.match(COLBN)))) {
        const d = below(a, s => DIM.test(s), 2.6);
        if (!d) {
          // ölçüsü yazılmamış kolon/perde: yakındaki kapalı kesit çizgisinden
          let best = null;
          for (const c of secPolys) {
            if (a.t.p.x < c.bb.x0 - 1.2 || a.t.p.x > c.bb.x1 + 1.2 || a.t.p.y < c.bb.y0 - 1.2 || a.t.p.y > c.bb.y1 + 1.2) continue;
            const dd = inPoly(a.t.p, c.pts) ? 0 : distToBoundary(a.t.p, c.pts);
            if (dd > 1.0) continue;
            if (!best || dd < best.dd) best = { c, dd };
          }
          if (!best) continue;
          const c = best.c, w = c.bb.x1 - c.bb.x0, hh = c.bb.y1 - c.bb.y0;
          used.add(a);
          els.push({ k: 'col', pre: m[1], name: m[1] + m[2], b: Math.min(w, hh), h: Math.max(w, hh), A: c.A, P: c.P, p: a.t.p, layer: a.t.layer, fromPoly: true });
          continue;
        }
        const q = d.s.match(DIM), b = +(q[1] || q[3]), h = +(q[2] || q[4]);
        used.add(a); used.add(d);
        els.push({ k: 'col', pre: m[1], name: m[1] + m[2], b: b / 100, h: h / 100, p: a.t.p, layer: a.t.layer, two: true });
      } else if (isBeamL(a.t.layer) && (m = a.s.match(BEAMN))) { // ölçüsü alt satırda ya da adın devamında ayrı yazılmış kiriş
        const r0 = (a.t.rot || 0) * Math.PI / 180, ux = Math.cos(r0), uy = Math.sin(r0); let en = null;
        for (const o of tx) { if (o === a || used.has(o) || !DIM.test(o.s)) continue; const dx = o.t.p.x - a.t.p.x, dy = o.t.p.y - a.t.p.y; if (Math.abs(dx) > 9 * a.th || Math.abs(dy) > 9 * a.th) continue; const al = dx * ux + dy * uy, yn = -dx * uy + dy * ux; const alt = yn < -0.4 * a.th && yn > -2.8 * a.th && Math.abs(al) < 4 * a.th, yan = Math.abs(yn) < 0.5 * a.th && al > a.th && al < 9 * a.th; if (!alt && !yan) continue; const d = Math.abs(al) * (alt ? 0.5 : 1) + Math.abs(yn); if (!en || d < en.d) en = { o, d }; }
        if (!en) continue; const q = en.o.s.match(DIM), b = +(q[1] || q[3]), h = +(q[2] || q[4]); if (b > 250 || h > 250) continue; used.add(a); used.add(en.o);
        els.push({ k: 'beam', name: m[1] + m[2], b: b / 100, h: h / 100, p: a.t.p, rot: a.t.rot || 0, layer: a.t.layer, two: true });
      } else if ((m = a.s.match(RADN)) && !/DONATI|REBAR/.test(norm(a.t.layer))) { const d = below(a, s => THKR.test(s), 4.2), q = d && d.s.match(THKR); if (q && +q[1] >= 25 && +q[1] <= 400) { used.add(a); used.add(d); els.push({ k: 'slab', radye: true, name: m[1] + m[2], t: +q[1] / 100, p: a.t.p, layer: a.t.layer }); }
      } else if ((m = a.s.match(SLABN)) || (isSlabL(a.t.layer) && (m = a.s.match(SLABBN)))) {
        let th = null;
        if (m[3]) { const q = (' ' + m[3]).match(THK); if (q) th = +(q[1] || q[2]); }
        if (th === null) {
          const d = below(a, s => THK.test(s), 4.2);
          if (d) { const q = d.s.match(THK); th = +(q[1] || q[2]); used.add(d); }
        }
        if (th === null || th < 6 || th > 60) continue;
        used.add(a);
        els.push({ k: 'slab', name: m[1] + m[2], t: th / 100, p: a.t.p, layer: a.t.layer });
      }
    }
    // perde/kolon: P harfli etiket mimari pencere de olabilir; en az 3 S-kolonu yoksa P'leri at
    if (els.filter(e => e.k === 'col' && /^S/.test(e.pre)).length < 3) for (let i = els.length - 1; i >= 0; i--) if (els[i].k === 'col' && /^P/.test(els[i].pre)) els.splice(i, 1);
    return { els, tx };
  }

  function structuralModel(allTexts, prims) {
    const { els, tx } = kalipYazilari(allTexts, prims), n = els.length;
    if (n < 3) return { plans: [], cols: [], beams: [], slabs: [], n: 0 };

    // ---- planlara ayır ----
    const pad = 0.5;
    let cl = clusterBoxes(els.map(e => ({ x0: e.p.x - pad, y0: e.p.y - pad, x1: e.p.x + pad, y1: e.p.y + pad })), 4.0);
    if (cl.length >= 80) cl = cl.filter(g => g.members.length >= 2);
    // küçük yapıda etiketler seyrektir: aynı katın adlarını taşıyan (SZ001, PZ004) ve birbirini tekrar etmeyen yakın kümeler tek plandır
    // geniş açıklıklı katta da öyledir: kenar aksın etiketleri 4 m'den uzakta ayrı küme kalır. Her adımda birbirine en yakın iki küme birleşir ki parça komşu paftanın planına değil kendi planına katılsın
    const adOn = g => { if (!g.ad) { g.ad = new Set(g.members.map(k => els[k].k + els[k].name)); g.on = new Set(g.members.map(k => els[k].name.replace(/\d{2}[A-Z]?$/, ''))); } return g; };
    for (let tur = 0; tur < 60 && cl.length < 80; tur++) { let en = null;
      for (let i = 0; i < cl.length; i++) for (let j = i + 1; j < cl.length; j++) { const A = cl[i], B = cl[j], n1 = A.members.length, n2 = B.members.length; if (n1 + n2 > 40 && (Math.min(n1, n2) > 12 || n1 + n2 > 90)) continue; const gx = Math.max(0, Math.max(A.x0, B.x0) - Math.min(A.x1, B.x1)), gy = Math.max(0, Math.max(A.y0, B.y0) - Math.min(A.y1, B.y1)), g = Math.hypot(gx, gy); if (g > 9 || (gx > 0.5 && gy > 0.5) || (en && g >= en.g)) continue;
        adOn(A); adOn(B); if ([...A.ad].some(x => B.ad.has(x)) || ![...A.on].some(x => B.on.has(x))) continue; en = { i, j, g }; }
      if (!en) break; const A = cl[en.i], B = cl[en.j]; cl[en.i] = { members: A.members.concat(B.members), x0: Math.min(A.x0, B.x0), y0: Math.min(A.y0, B.y0), x1: Math.max(A.x1, B.x1), y1: Math.max(A.y1, B.y1) }; cl.splice(en.j, 1); }
    for (let i = cl.length - 1; i >= 0; i--) if (cl[i].members.length < 3) cl.splice(i, 1);
    const titles = tx.filter(o => TITLE.test(o.s) && /PLAN/.test(o.s));
    const kotTitles = tx.filter(o => /KOTU?\b/.test(o.s) && /[+\-±]?\d{1,2}[.,]\d{2}/.test(o.s));
    // kotlar santimetre yazılmış olabilir (ideCAD: +430.00 = 4,30 m)
    const KOTCM = /^([+\-±])\s*(\d{2,4})[.,](\d{2})$/, kotCm = o => { if (o.kcm !== undefined) return o.kcm; const m = o.s.match(KOTCM); return o.kcm = m ? (m[1] === '-' ? -1 : 1) * +(m[2] + '.' + m[3]) / 100 : null; };
    const cmL = tx.filter(o => /^[+\-±]\s*\d{3,4}[.,]\d{2}$/.test(o.s)), cmVar = cmL.length >= 2;
    let cerc = null;
    let plans = cl.map(g => {
      const mem = g.members.map(i => els[i]);
      const w = g.x1 - g.x0, cx = (g.x0 + g.x1) / 2;
      const gen = o => o.gen === undefined ? (o.gen = Math.max(...String(o.t.text).split('\n').map(q => q.length)) * o.th * 0.75) : o.gen; // yazı soldan başlar, plan ortada durur
      const near = arr => arr.filter(o => o.t.p.x + gen(o) > g.x0 - 0.3 * w && o.t.p.x < g.x1 + 0.3 * w && o.t.p.y < g.y0 + 0.2 * (g.y1 - g.y0) && o.t.p.y > g.y0 - 0.6 * (g.y1 - g.y0) - 15)
        .sort((a, b) => Math.hypot(a.t.p.x - cx, a.t.p.y - g.y0) - Math.hypot(b.t.p.x - cx, b.t.p.y - g.y0));
      let tt = near(titles)[0];
      if (!tt && TES && titles.length) { // başlık pafta antetindeyse: planı içine alan en küçük çerçevedeki kalıp ya da temel başlığı
        if (cerc === null) { try { cerc = TES.cerceveler(prims); } catch (e) { cerc = []; } }
        const cy = (g.y0 + g.y1) / 2, icte = cerc.filter(c => cx > c.x0 && cx < c.x1 && cy > c.y0 && cy < c.y1).sort((a, b) => (a.x1 - a.x0) * (a.y1 - a.y0) - (b.x1 - b.x0) * (b.y1 - b.y0));
        for (const c of icte) { const l = titles.filter(o => o.t.p.x > c.x0 && o.t.p.x < c.x1 && o.t.p.y > c.y0 && o.t.p.y < c.y1); if (l.length) { tt = l.sort((a, b) => b.th - a.th)[0]; break; } } }
      const kt = near(kotTitles)[0];
      let kot = null, kotSrc = '';
      if (kt) { const m = kt.s.match(/([+\-±]?)\s*(\d{1,2})[.,](\d{2})/); kot = (m[1] === '-' ? -1 : 1) * +(m[2] + '.' + m[3]); kotSrc = 'pafta başlığı'; }
      let kotAlt = null; if (tt || kt) { const v = [...String((kt || tt).t.text).matchAll(/([+\-±]?)\s*(\d{1,2})[.,](\d{2})/g)].map(q => (q[1] === '-' ? -1 : 1) * +(q[2] + '.' + q[3])); if (/ARASI/.test((kt || tt).s) && v.length === 2 && Math.abs(v[0] - v[1]) > 1.5) { kot = Math.max(...v); kotAlt = Math.min(...v); kotSrc = 'pafta başlığı'; } }
      if (kot === null) {
        const cnt = {};
        tx.forEach(o => { if (o.t.p.x < g.x0 || o.t.p.x > g.x1 || o.t.p.y < g.y0 || o.t.p.y > g.y1) return; const v = kotVal(o.s); if (v !== null) cnt[v] = (cnt[v] || 0) + 1; });
        const best = Object.entries(cnt).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
        if (best && best[1] >= 2) { kot = +best[0]; kotSrc = 'döşeme kotları'; }
      }
      let cm = false; if (cmVar && kotSrc !== 'pafta başlığı') { // aynı yerdeki (asansör üstü gibi) kotlar bir kez sayılır; eşitlikte alttaki
        const Q = []; tx.forEach(o => { if (o.t.p.x < g.x0 || o.t.p.x > g.x1 || o.t.p.y < g.y0 || o.t.p.y > g.y1) return; const v = kotCm(o); if (v !== null && !Q.some(q => q.v === v && Math.hypot(q.x - o.t.p.x, q.y - o.t.p.y) < 5)) Q.push({ v, x: o.t.p.x, y: o.t.p.y }); });
        const metre = tx.some(o => { if (o.t.p.x < g.x0 || o.t.p.x > g.x1 || o.t.p.y < g.y0 || o.t.p.y > g.y1) return false; const m = o.s.replace(/\s+/g, '').match(/^[+\-±]?(\d{1,2})[.,](\d{2})$/); return !!m && (m[2] !== '00' || (m[1].length === 1 && m[1] !== '0')); }); // santimetre kotun kuruşu olmaz: +16.40 ya da +3.00 metredir
        if (Q.length && !metre) { const c = v => Q.filter(q => q.v === v).length, V = [...new Set(Q.map(q => q.v))].sort((a, b) => c(b) - c(a) || a - b); kot = V[0]; kotSrc = 'döşeme kotları'; cm = true; } }
      let nameTxt = tt ? String(tt.t.text) : null;
      // iki satırlı başlık: "ZEMİN-1.-2.-3. KAT TAVANI" / "KALIP VE DONATI PLANLARI" ise kat adı üst satırdadır
      if (tt && !/BODRUM|ZEMIN|KAT|TEMEL|CATI|\d/.test(tt.s.replace(/\(\s*1\s*\/\s*\d+\s*\)/g, ''))) {
        const up = tx.filter(o => o !== tt && o.t.p.y > tt.t.p.y && o.t.p.y - tt.t.p.y < 3.5 * tt.th && Math.abs(o.t.p.x - tt.t.p.x) < 8 * tt.th && /BODRUM|ZEMIN|KAT|CATI|TEMEL/.test(o.s))
          .sort((a, b) => (a.t.p.y - b.t.p.y))[0];
        if (up) nameTxt = String(up.t.text).trim() + ' ' + nameTxt;
      }
      const name = nameTxt ? nameTxt.replace(/\s+ve\s+DONATI|\s+VE\s+DONATI/i, '').trim() : null;
      const sig = mem.map(e => e.k + e.name).sort().join('|');
      return { box: { x0: g.x0, y0: g.y0, x1: g.x1, y1: g.y1 }, els: mem, name, title: tt, kot, kotSrc, kotCm: cm, kotL: kt && kotSrc === 'pafta başlığı' ? [...String(kt.t.text).matchAll(/([+\-±]?)\s*(\d{1,2})[.,](\d{2})/g)].map(q => (q[1] === '-' ? -1 : 1) * +(q[2] + '.' + q[3])) : [], kotAra: kotAlt, sig, dTitle: tt ? Math.hypot(tt.t.p.x - cx, tt.t.p.y - g.y0) : 1e9 };
    });
    // ideCAD temel ve su basman katını aynı "TEMEL APLİKASYON PLANI" yazısıyla verir; antette "SUBASMAN KAT KALIP PLANI" da yazar. Temel etiketi olmayan, perdesi ve kirişi olan plan su basman katıdır
    const SUB = /SU ?BASMAN/, perdeE = e => e.k === 'col' && /^(P|SP)/.test(e.pre);
    { const sb = titles.filter(o => SUB.test(o.s) && /KALIP/.test(o.s)); if (sb.length && plans.some(p => p.els.filter(e => e.foot).length >= 3)) for (const p of plans) { if (!p.title || !/TEMEL/.test(p.title.s) || SUB.test(p.title.s) || p.els.some(e => e.foot || e.radye || /^BK/.test(e.name)) || p.els.filter(perdeE).length < 3 || !p.els.some(e => e.k === 'beam')) continue;
      const w = p.box.x1 - p.box.x0, h = p.box.y1 - p.box.y0, o = sb.find(o => o.t.p.x > p.box.x0 - 0.3 * w && o.t.p.x < p.box.x1 + 0.3 * w && o.t.p.y > p.box.y0 - 0.3 * h && o.t.p.y < p.box.y1 + 0.3 * h); if (o) { p.sub = true; p.name = 'SUBASMAN KAT'; p.title = { t: o.t, s: o.s, th: o.th }; } } }
    // pafta başlığında KALIP geçen planlar varsa yalnız onları al (kolon aplikasyonu, merdiven detayı vb. dışarıda)
    // anahtar (dilatasyon) planları bütün blokları küçük ölçekte gösterir: metraja girmez
    plans = plans.filter(p => !(p.title && /ANAHTAR|KEY PLAN/.test(p.title.s)));
    const n0 = plans.length;
    if (plans.some(p => p.title)) plans = plans.filter(p => p.title);
    // aynı planın kopyaları (kalıp + donatı paftası) ya da aynı başlığa düşen iki küme: birini tut
    const cesit = p => (p.els.some(e => e.k === 'beam') ? 1 : 0) + (p.els.some(e => e.k === 'slab') ? 1 : 0); // yalnız kolon gösteren aplikasyon değil, kirişi ve döşemesi olan kalıp planı
    const bySig = {};
    plans.forEach(p => { const k = p.sub ? 'SUB' + p.sig : p.title ? 'T' + tx.indexOf(p.title) : p.sig; const o = bySig[k]; if (!o || (cesit(p) !== cesit(o) ? cesit(p) > cesit(o) : p.dTitle < o.dTitle)) bySig[k] = p; });
    plans = Object.values(bySig);
    // aynı etiketler ayrı katlarda da kullanılabilir: başlıklarındaki kat adı farklıysa iki plan kopya değildir
    const katAnah = p => { const s = p.title ? norm(p.name || p.title.s) : '', L = s.match(/\d{1,2}\s*\.\s*BODRUM|BODRUM|ZEMIN|SU ?BASMAN|CATI|ASMA|\d{1,2}\s*\.?\s*(NORMAL\s*)?KAT/g); return L ? L.map(q => q.replace(/[\s.]|NORMAL/g, '')).sort().join('|') : ''; }, ayriKat = (a, b) => { const x = katAnah(a), y = katAnah(b); return x !== '' && y !== '' && x !== y; };
    const bySig2 = {};
    plans.forEach(p => { const k = p.sig + '#' + katAnah(p), o = bySig2[k]; if (!o || p.dTitle < o.dTitle) bySig2[k] = p; });
    plans = Object.values(bySig2);
    // aynı planın ikinci kopyası (kalıp ve donatı paftası, ya da iki pafta yan yana): etiketlerin %90'ı ortaksa
    // ikisi de ölçülür, sonra döşemesi daha iyi bulunan tutulur (aşağıda)
    const dupPairs = [], temelMi = pl => !!(pl.title && /TEMEL/.test(pl.title.s)) || pl.els.some(e => e.foot); plans.forEach(p => { p.temel = temelMi(p); }); // temel planı üstteki katın kolon ve perde adlarını da taşır: o katın kopyası değildir
    {
      const U = plans.map(p => new Set(p.els.map(e => e.k + e.name)));
      plans.forEach((p, i) => { p.dupR = 1 - U[i].size / Math.max(1, p.els.length); p.uniq = U[i].size; p.uSet = U[i]; });
      for (let i = 0; i < plans.length; i++) for (let j = i + 1; j < plans.length; j++) {
        const a = U[i], b = U[j];
        if (a.size < 5 || b.size < 5 || !!plans[i].temel !== !!plans[j].temel || ayriKat(plans[i], plans[j])) continue;
        let c = 0; a.forEach(x => { if (b.has(x)) c++; });
        if (c / Math.min(a.size, b.size) < 0.9) continue;
        // çok küçük olan büyüğün içinde kalıyorsa (ör. "+0,00 KOTU" kısmi planı) küçük olan bir parça görünüştür
        if (Math.max(a.size, b.size) / Math.min(a.size, b.size) > 1.3) { (a.size < b.size ? plans[i] : plans[j]).subset = true; continue; }
        dupPairs.push([plans[i], plans[j]]);
      }
    }
    let dropped = n0 - plans.length;
    // temel planında kolon/perde etiketleri filiz gösterimidir: üstteki katta sayılır
    plans.forEach(pl => { pl.temel = temelMi(pl); if (pl.temel) pl.els = pl.els.filter(e => e.foot || e.k === 'slab'); else pl.els = pl.els.filter(e => !e.foot); });
    plans = plans.filter(pl => pl.els.length);
    // aynı plan içinde aynı konumda yinelenen etiket
    plans.forEach(pl => { const s = new Set(); pl.els = pl.els.filter(e => { const k = e.k + e.name + '@' + Math.round(e.p.x * 5) + ',' + Math.round(e.p.y * 5); if (s.has(k)) return false; s.add(k); return true; }); });

    // su basman katının kotları perde ve kolon açılımlarında yazar: "SUBASMAN KAT" yazısının üstündeki ve altındaki kot
    const subH = plans.some(p => !p.temel && p.name && SUB.test(norm(p.name))) ? (() => {
      const L = []; for (const o of tx) { const v = kotVal(o.s); if (v !== null && /^[+\-±]/.test(o.s)) L.push({ v, x: o.t.p.x, y: o.t.p.y }); } const say = new Map();
      for (const o of tx) { if (!/^SU ?BASMAN( KATI?)?$/.test(o.s)) continue; let ust = null, alt = null; for (const q of L) { const dy = q.y - o.t.p.y; if (Math.abs(q.x - o.t.p.x) > 6 || Math.abs(dy) > 4) continue; if (dy > 0 && (!ust || dy < ust.d)) ust = { v: q.v, d: dy }; if (dy <= 0 && (!alt || -dy < alt.d)) alt = { v: q.v, d: -dy }; } if (!ust || !alt || !(ust.v - alt.v >= 0.3 && ust.v - alt.v <= 3)) continue; const k = alt.v + '|' + ust.v; say.set(k, (say.get(k) || 0) + 1); }
      const e = [...say.entries()].sort((a, b) => b[1] - a[1])[0]; if (e) { const [a, u] = e[0].split('|').map(Number); return { a, u, src: 'perde ve kolon açılımındaki kotlar' }; }
      const c = new Map(); for (const q of L) if (q.v >= -3 && q.v <= 1.5) c.set(q.v, (c.get(q.v) || 0) + 1); const S = [...c.entries()].sort((a, b) => b[1] - a[1]); // açılım yoksa: döşeme altındaki en çok yazılmış iki kot
      return S.length > 1 && S[1][1] >= 3 && (!S[2] || S[2][1] <= 0.5 * S[1][1]) && Math.abs(S[0][0] - S[1][0]) >= 0.3 ? { a: Math.min(S[0][0], S[1][0]), u: Math.max(S[0][0], S[1][0]), src: 'en çok yazılmış iki kot' } : null; })() : null;
    if (subH) plans.forEach(p => { if (!p.temel && p.name && SUB.test(norm(p.name)) && (p.kot === null || p.kot === subH.u || p.sub)) { p.kot = subH.u; p.kotAlt0 = subH.a; p.kotCm = plans.some(q => q.kotCm); } });

    // ---- kat yüksekliği: kot farkından ----
    const colKots = new Set();
    tx.forEach(o => { if (isColL(o.t.layer)) { const v = kotVal(o.s); if (v !== null) colKots.add(v); } });
    plans.forEach(p => { if (p.kot !== null) colKots.add(p.kot); if (p.kotL && p.kotL.length > 1 && !(p.kotAra !== null && p.kotAra !== undefined)) p.kotL.forEach(v => colKots.add(v)); }); // "+3.97 +6.97 KOTU ZEMİN - 1. KAT": üstteki katın altı +6.97'dir
    const ks = [...colKots].sort((a, b) => a - b);
    plans.forEach(p => {
      if (p.kot === null) return;
      if (p.kotAlt0 !== undefined) { p.H = +(p.kot - p.kotAlt0).toFixed(3); p.Hsrc = `${subH.src}: ${fmtK(p.kotAlt0)} → ${fmtK(p.kot)}`; p.kotAlt = p.kotAlt0; return; }
      if (p.kotAra !== null && p.kotAra !== undefined) { p.H = +(p.kot - p.kotAra).toFixed(3); p.Hsrc = `pafta başlığı ${fmtK(p.kotAra)} → ${fmtK(p.kot)}`; p.kotAlt = p.kotAra; return; }
      const lower = (p.kotCm ? [...new Set(plans.filter(q => q.kotCm && q.kot !== null).map(q => q.kot))].sort((a, b) => a - b) : ks).filter(k => k < p.kot - 0.5);
      if (lower.length) { p.H = +(p.kot - lower[lower.length - 1]).toFixed(3); p.Hsrc = `kot farkı ${fmtK(lower[lower.length - 1])} → ${fmtK(p.kot)}`; p.kotAlt = lower[lower.length - 1]; }
    });
    // kotu yazılmamış bir kat (ör. bodrum) varken temel kotu üstteki katın alt kotu sayılmasın: kat yüksekliği katlar arası adım olur
    {
      const temelK = new Set(plans.filter(p => p.temel && p.kot !== null).map(p => p.kot));
      const noKot = plans.some(p => !p.temel && p.kot === null);
      const steps = plans.filter(p => p.H > 0 && !temelK.has(p.kotAlt)).map(p => p.H).sort((a, b) => a - b);
      const step = steps.length ? steps[Math.floor(steps.length / 2)] : null;
      if (noKot) plans.forEach(p => {
        if (p.temel || !temelK.has(p.kotAlt)) return;
        if (step && p.H > 1.5 * step) { p.H = step; p.kotAlt = +(p.kot - step).toFixed(3); p.Hsrc = `kot farkı ${fmtK(p.kotAlt)} → ${fmtK(p.kot)}`; }
        else if (!step) { delete p.H; delete p.Hsrc; delete p.kotAlt; }
      });
    }
    // 2,2 m'den kısa kot farkı kat yüksekliği değildir (rampa, sahanlık ya da yerel kot): girilen yükseklik kullanılır; su basman ve ara kat hariç
    plans.forEach(p => { if (!p.temel && p.H > 0 && p.H < 2.2 && !(p.name && /SU ?BASMAN|ASMA|ARA ?KAT|MEZAN|PODYUM/.test(norm(p.name)))) { delete p.H; delete p.Hsrc; delete p.kotAlt; } });
    // kotu hiç yazılmamış su basman katına normal kat yüksekliği verilmez
    plans.forEach(p => { if (!p.temel && !(p.H > 0) && p.name && SUB.test(norm(p.name))) { p.H = 1; p.Hsrc = 'su basman yüksekliği çizimde bulunamadı, 1,00 m alındı'; } });
    // bir plan birden çok katı gösteriyorsa ("ZEMİN-1.-2.-3. KAT", "2.-3. NORMAL KAT") metrajı kat sayısıyla çarpılır
    plans.forEach(p => {
      p.rep = 1;
      if (!p.name || p.temel) return;
      const s0 = norm(p.name).replace(/\(.*?\)/g, ' ').replace(/[+\-±]?\s*\d{1,2}[.,]\d{2}\b/g, ' ');
      const i = s0.search(/\bKAT/);
      if (i < 0) return;
      const pre = s0.slice(0, i);
      const tok = pre.match(/\d{1,2}\s*\.\s*BODRUM|BODRUM|ZEMIN|\b\d{1,2}\s*\.(?!\s*BODRUM)/g) || [];
      if (tok.length < 2) return;
      const nums = tok.filter(t => /\d/.test(t)).map(t => parseInt(t, 10));
      if (tok.length === 2 && nums.length === 2 && nums[1] - nums[0] > 1 && /^\s*\d{1,2}\s*\.\s*-\s*\d{1,2}\s*\.\s*$/.test(pre.trim() + ' ').valueOf()) p.rep = nums[1] - nums[0] + 1;
      else p.rep = new Set(tok.map(t => t.replace(/\s/g, ''))).size;
    });
    plans.sort((a, b) => (a.kot ?? 1e9) - (b.kot ?? 1e9) || a.box.x0 - b.box.x0);

    // ---- geometri ----
    const segsOf = (box, test, haric) => {
      const out = [];
      const inside = q => q.x >= box.x0 - 3 && q.x <= box.x1 + 3 && q.y >= box.y0 - 3 && q.y <= box.y1 + 3;
      for (const p of prims) {
        if (!test(p.layer) || (haric && (haric.has(cizKey(p)) || /CENTER|DASHDOT/i.test(p.lt || '')))) continue; // haric: ölçü renkleri; aks ve kesit çizgisi de (nokta kesik) sınır değildir
        if (p.t === 'seg') { if (inside(p.a) || inside(p.b)) out.push({ a: p.a, b: p.b }); }
        else if (p.t === 'poly' && p.pts && p.pts.length >= 2 && inside(p.pts[0])) {
          for (let i = 0; i + 1 < p.pts.length; i++) out.push({ a: p.pts[i], b: p.pts[i + 1] });
          if (p.closed) out.push({ a: p.pts[p.pts.length - 1], b: p.pts[0] });
        }
      }
      return out;
    };
    // Ölçü çizgisi ayrı katmanda olmayabilir (hepsi "Standart", yalnız rengi başka). Kanıt: ortasında kendi boyu yazan çizgilerin rengi. O renkteki çizgiler döşeme sınırı sayılmaz.
    const cizKey = p => p.layer + '|' + p.col + '|' + (p.lt || ''); let _olcu = null;
    const olcuRenk = () => {
      if (_olcu) return _olcu; _olcu = new Set(); const Y = new Map(), g = v => Math.floor(v / 2); for (const t of allTexts) { const v = t.p && /^\d{2,4}$/.test(String(t.text).trim()) ? +t.text : 0; if (v < 30) continue; const k = g(t.p.x) + ',' + g(t.p.y); if (!Y.has(k)) Y.set(k, []); Y.get(k).push({ v, p: t.p }); } if (!Y.size) return _olcu;
      const S = new Map(), bak = (q, a, b) => { const L = Math.hypot(b.x - a.x, b.y - a.y) * 100; if (L < 30) return; const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; if (L >= 60) q.n++; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const t of Y.get((g(m.x) + i) + ',' + (g(m.y) + j)) || []) if (L - t.v > -1 && L - t.v < 22 && Math.hypot(t.p.x - m.x, t.p.y - m.y) < 0.4) { q.es.add(t); return; } };
      for (const p of prims) { const P = p.t === 'seg' ? [p.a, p.b] : p.t === 'poly' && p.pts ? p.pts : null; if (!P) continue; const k = cizKey(p); let q = S.get(k); if (!q) S.set(k, q = { n: 0, es: new Set() }); for (let i = 0; i + 1 < P.length; i++) bak(q, P[i], P[i + 1]); }
      for (const [k, q] of S) if (q.es.size >= 30 && q.es.size >= 0.15 * q.n) _olcu.add(k); return _olcu;
    };
    // kirişler ayrı katmanda değilse (hepsi "Standart" gibi genel bir katmanda): etiketin yanında, araları tam kiriş genişliği kadar olan paralel çizgi çifti
    const ciftBoy = (bm, pl) => {
      if (!pl.gsegs) { const L = new Set(pl.els.filter(e => e.k === 'beam').map(e => e.layer)); pl.gsegs = segsOf(pl.box, l => L.has(l) || (!/OLCU|DIM|AKS|AXIS|DONATI|REBAR|YAZI|TEXT/.test(norm(l)) && /STANDART|STANDARD|^0$|TEMEL|KIRIS/.test(norm(l)))); }
      const u = bm.u, H = new Map(); for (const g of pl.gsegs) { const dx = g.b.x - g.a.x, dy = g.b.y - g.a.y, L = Math.hypot(dx, dy); if (L < 0.1 || Math.abs((dx * u.x + dy * u.y) / L) < 0.9998) continue; const o = -(g.a.x - bm.p.x) * u.y + (g.a.y - bm.p.y) * u.x; if (Math.abs(o) > bm.b + 1.2) continue; let t0 = (g.a.x - bm.p.x) * u.x + (g.a.y - bm.p.y) * u.y, t1 = (g.b.x - bm.p.x) * u.x + (g.b.y - bm.p.y) * u.y; if (t0 > t1) [t0, t1] = [t1, t0]; const k = Math.round(o * 100); if (!H.has(k)) H.set(k, { o, l: [] }); H.get(k).l.push([t0, t1]); }
      const Z = []; for (const { o, l } of H.values()) { l.sort((a, b) => a[0] - b[0]); let c = null; for (const [a, b] of l) { if (c && a <= c.b + 0.02) c.b = Math.max(c.b, b); else { c = { o, a, b }; Z.push(c); } } }
      let en = null; for (let i = 0; i < Z.length; i++) for (let j = 0; j < Z.length; j++) { const p = Z[i], q = Z[j]; const w = q.o - p.o; if (Math.abs(w - bm.b) > 0.015) continue; const a = Math.max(p.a, q.a), b = Math.min(p.b, q.b); if (b - a < 0.35 || a > 1.2 || b < -0.2) continue; const m = (p.o + q.o) / 2, d = Math.max(0, Math.abs(m) - bm.b / 2) + 0.3 * Math.max(0, a, -b); if (d > 0.8) continue; if (!en || d < en.d - 0.02 || (Math.abs(d - en.d) <= 0.02 && b - a > en.L)) en = { d, L: b - a, a, b, o1: p.o, o2: q.o }; }
      if (!en) return false; bm.L = en.L; const nk = (t, o) => ({ x: bm.p.x + t * u.x - o * u.y, y: bm.p.y + t * u.y + o * u.x }); (pl.kirSeg || (pl.kirSeg = [])).push({ a: nk(en.a, en.o1), b: nk(en.b, en.o1) }, { a: nk(en.a, en.o2), b: nk(en.b, en.o2) }); return true;
    };
    plans.forEach(pl => {
      const bsegs = segsOf(pl.box, pl.temel ? isFootL : isBeamL);
      // kiriş boyu: kiriş kenar çizgilerini, aynı doğrultudaki en yakın (öndeki) etikete dağıt; boy = kenarlar toplamı / 2
      const beams = pl.els.filter(e => e.k === 'beam');
      beams.forEach(bm => { const ang = bm.rot * Math.PI / 180; bm.u = { x: Math.cos(ang), y: Math.sin(ang) }; bm.sum = 0; bm.nseg = 0; });
      // kirişin kısa ucunu kapatan çizgi (iki ucundan aynı yöne giden kenarlar başlar) dik kirişin kenarı değildir, boya katılmaz
      const ucG = new Map(), uk = p => Math.round(p.x * 50) + ',' + Math.round(p.y * 50); bsegs.forEach(s => { for (const [p, q] of [[s.a, s.b], [s.b, s.a]]) { const k = uk(p); if (!ucG.has(k)) ucG.set(k, []); ucG.get(k).push([p, q]); } });
      const yonler = (p, dx, dy) => { const o = new Set(), X = Math.round(p.x * 50), Y = Math.round(p.y * 50); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [u, v] of ucG.get((X + i) + ',' + (Y + j)) || []) { if (Math.hypot(u.x - p.x, u.y - p.y) > 0.015) continue; const l = Math.hypot(v.x - u.x, v.y - u.y); if (l < 0.3) continue; const n = (-(v.x - u.x) * dy + (v.y - u.y) * dx) / l; if (Math.abs(n) > 0.97) o.add(n > 0 ? 1 : -1); } return o; };
      const ucKapagi = (s, L) => { if (L > 0.62) return false; const dx = (s.b.x - s.a.x) / L, dy = (s.b.y - s.a.y) / L, A = yonler(s.a, dx, dy), B = yonler(s.b, dx, dy); return (A.has(1) && B.has(1)) || (A.has(-1) && B.has(-1)); };
      for (const s of bsegs) {
        const L = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y); if (L < 0.05 || ucKapagi(s, L)) continue;
        const dx = (s.b.x - s.a.x) / L, dy = (s.b.y - s.a.y) / L;
        const mx = (s.a.x + s.b.x) / 2, my = (s.a.y + s.b.y) / 2;
        let best = null;
        for (const bm of beams) {
          const ux = bm.u.x, uy = bm.u.y;
          if (Math.abs(dx * ux + dy * uy) < 0.985) continue;
          const off = -(mx - bm.p.x) * uy + (my - bm.p.y) * ux;
          if (Math.abs(off) > bm.b + (bm.foot ? 0.06 : 0.2)) continue; // kiriş etiketi kirişin hemen dışına yazılmış olabilir; temelde dıştaki çizgi grobetondur
          const t = (mx - bm.p.x) * ux + (my - bm.p.y) * uy; // segment ortası, etiketten ileride mi
          const sc = t >= -0.35 ? t : 1e3 - t;
          if (!best || sc < best.sc) best = { bm, sc };
        }
        if (best) { best.bm.sum += L; best.bm.nseg++; }
      }
      beams.forEach(bm => {
        if (bm.nseg >= 2) { bm.L = bm.sum / 2; bm.Lsrc = 'kenar çizgileri'; }
        else if (ciftBoy(bm, pl)) { bm.Lsrc = 'çift çizgi'; }
        else {
          let best = null;
          for (const s of bsegs) {
            const L = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y); if (L < 0.5) continue;
            if (Math.abs(((s.b.x - s.a.x) * bm.u.x + (s.b.y - s.a.y) * bm.u.y) / L) < 0.985) continue;
            const d = distSeg(bm.p, s.a, s.b); if (d > Math.max(1.0, bm.h * 2.5)) continue;
            if (!best || L > best.L) best = { L };
          }
          bm.L = best ? best.L : null; bm.Lsrc = best ? 'yakın çizgi' : null; bm.doubt = true;
        }
        delete bm.u;
      });
      // temel planı: temel çizgilerinin çevrelediği alan (iç boşluklar düşülür) × temel yüksekliği
      if (pl.temel) {
        const seen = new Set(), fs = [];
        const kk = q => Math.round(q.x * 200) + ',' + Math.round(q.y * 200);
        for (const s of bsegs) { const a = kk(s.a), b = kk(s.b); if (a === b) continue; const key = a < b ? a + '|' + b : b + '|' + a; if (seen.has(key)) continue; seen.add(key); fs.push(s); }
        const F = facesFromSegments(fs, { tol: 0.005, gap: 0.03, cell: 2 }).faces.filter(f => f.area > 0.05);
        if (F.length) {
          F.forEach(f => { f.bb = bbox(f.pts); f.ip = interiorPoint(f.pts); });
          const outer = F.reduce((a, b) => (b.area > a.area ? b : a));
          const ins = (g, f) => g !== f && g.area < f.area && g.bb.x0 >= f.bb.x0 - 1e-6 && g.bb.x1 <= f.bb.x1 + 1e-6 && g.bb.y0 >= f.bb.y0 - 1e-6 && g.bb.y1 <= f.bb.y1 + 1e-6 && g.ip && inPoly(g.ip, f.pts);
          const inner = F.filter(g => ins(g, outer));
          const holes = inner.filter(g => !inner.some(h => h !== g && ins(g, h)));
          const per = fs.reduce((x, s) => x + Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y), 0);
          const hs = pl.els.filter(e => e.foot).map(e => e.h).sort((a, b) => a - b);
          const bs = pl.els.filter(e => e.foot).map(e => e.b).sort((a, b) => a - b), bMed = bs[Math.floor(bs.length / 2)];
          // dış çizgi kapanmıyorsa (dilatasyon, açık uç) en büyük yüz bir iç boşluktur: alanı çizgi boyu / 2 × temel genişliğinden al
          const open = !inner.length && F.length > 1 && bMed > 0;
          pl.footing = open
            ? { A: per / 2 * bMed, P: per, h: hs[Math.floor(hs.length / 2)], holes: F.length, open: true, b: bMed, names: pl.els.filter(e => e.foot).map(e => e.name) }
            : { A: outer.area - holes.reduce((x, g) => x + g.area, 0), P: per, h: hs[Math.floor(hs.length / 2)], holes: holes.length, names: pl.els.filter(e => e.foot).map(e => e.name) };
        }
      }
      // döşeme alanı: kiriş + kolon + döşeme + perde çizgilerinden oluşan kapalı bölge
      const slabs = pl.els.filter(e => e.k === 'slab');
      if (slabs.length) {
        const mkFaces = segs => {
          const F = facesFromSegments(segs, { tol: 0.005, gap: 0.03, cell: 2 }).faces.filter(f => f.area >= 0.3 && f.area <= (pl.els.some(e => e.radye) ? 20000 : 400));
          F.forEach(f => { f.bb = bbox(f.pts); f.ip = interiorPoint(f.pts); });
          const insideF = (g, f) => g !== f && g.area < f.area && g.bb.x0 >= f.bb.x0 - 1e-6 && g.bb.x1 <= f.bb.x1 + 1e-6 && g.bb.y0 >= f.bb.y0 - 1e-6 && g.bb.y1 <= f.bb.y1 + 1e-6 && g.ip && inPoly(g.ip, f.pts);
          F.net = f => {
            if (f.net !== undefined) return f.net;
            const inner = F.filter(g => insideF(g, f));
            const top = inner.filter(g => !inner.some(h => h !== g && insideF(g, h)));
            f.holes = top.length;
            return (f.net = f.area - top.reduce((x, g) => x + g.area, 0));
          };
          return F;
        };
        const within = (F, p) => { let best = null; for (const f of F) { if (p.x < f.bb.x0 || p.x > f.bb.x1 || p.y < f.bb.y0 || p.y > f.bb.y1) continue; if (!inPoly(p, f.pts)) continue; if (!best || f.area < best.area) best = f; } return best; };
        const strictL = l => isBeamL(l) || isColL(l) || /DOSEME|SLAB|BOSLUK|OPENING/.test(norm(l)) && !/LGP|DONATI|REBAR|DETAY/.test(norm(l));
        const sSegs = segsOf(pl.box, strictL);
        const F = mkFaces(sSegs);
        const Rf = slabs.some(s => s.radye) ? mkFaces(segsOf({ x0: pl.box.x0 - 15, y0: pl.box.y0 - 15, x1: pl.box.x1 + 15, y1: pl.box.y1 + 15 }, l => /RADYE|TEMEL|FOUND|(^|[^A-Z])MAT([^A-Z]|$)/.test(norm(l)) && !/DONATI|YAZI|REBAR/.test(norm(l)))) : null;
        slabs.forEach(s => {
          if (s.radye && Rf) { let b = null; for (const f of Rf) if ((inPoly(s.p, f.pts) || distToBoundary(s.p, f.pts) < 1) && (!b || f.area > b.area)) b = f; if (b) { s.face = b; s.F = Rf; return; } }
          let best = within(F, s.p);
          if (!best) { // yazı döşemenin hemen dışında kalmış olabilir
            let bd = 1.0;
            for (const f of F) { if (s.p.x < f.bb.x0 - 1 || s.p.x > f.bb.x1 + 1 || s.p.y < f.bb.y0 - 1 || s.p.y > f.bb.y1 + 1) continue; const d = distToBoundary(s.p, f.pts); if (d < bd || (d === bd && best && f.area < best.area)) { bd = d; best = f; } }
            if (best) s.near = true;
          }
          s.face = best || null; s.F = F;
        });
        // Kiriş/kolon katmanıyla kapanmayan döşemeler: perde, saçak ve konsol kenarı çoğu zaman genel
        // bir katmanda (ör. "Standart", "0") çizilir. Bulunamayan, yakındaki bölgeye bağlanan ya da
        // başka döşeme yazısıyla aynı bölgeye düşen döşemeler için bu katmanlar da sınır sayılır.
        const cnt = new Map();
        slabs.forEach(s => { if (s.face && !s.near) cnt.set(s.face, (cnt.get(s.face) || 0) + 1); });
        const weak = slabs.filter(s => !s.face || s.near || cnt.get(s.face) > 1);
        if (weak.length) {
          const genL = l => !/OLCU|DIM|AKS|AXIS|YAZI|TEXT|DONATI|REBAR|LGP|MERDIVEN|STAIR|HATCH|TARAMA|KAPAK|ANTET|CERCEVE|FRAME|DEFPOINT|DETAY|KESIT|SECTION|TABLO|TABLE|LEJANT|MOBILYA|FURN/.test(norm(l));
          // planı boydan boya kesen kesit/aks benzeri çizgiler (3'ten çok kiriş/kolon çizgisini keser) sınır sayılmaz
          const cross = (p1, p2, p3, p4) => {
            const d = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
            const d1 = d(p3, p4, p1), d2 = d(p3, p4, p2), d3 = d(p1, p2, p3), d4 = d(p1, p2, p4);
            return ((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9)) && ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9));
          };
          const gSegs = segsOf(pl.box, l => genL(l) && !strictL(l), olcuRenk()).filter(g => {
            if (Math.hypot(g.b.x - g.a.x, g.b.y - g.a.y) < 3) return true;
            const gx0 = Math.min(g.a.x, g.b.x), gx1 = Math.max(g.a.x, g.b.x), gy0 = Math.min(g.a.y, g.b.y), gy1 = Math.max(g.a.y, g.b.y);
            let n = 0;
            for (const t of pl.kirSeg ? sSegs.concat(pl.kirSeg) : sSegs) {
              if (Math.max(t.a.x, t.b.x) < gx0 || Math.min(t.a.x, t.b.x) > gx1 || Math.max(t.a.y, t.b.y) < gy0 || Math.min(t.a.y, t.b.y) > gy1) continue;
              if (cross(g.a, g.b, t.a, t.b) && ++n > 3) return false;
            }
            return true;
          });
          const F2 = mkFaces(sSegs.concat(gSegs));
          weak.forEach(s => {
            const g = within(F2, s.p);
            if (!g) return;
            if (s.face && !s.near && g.area >= s.face.area - 0.01) return;
            s.face = g; s.F = F2; s.near = false; s.gen = true;
          });
        }
        slabs.forEach(s => {
          const best = s.face;
          if (!best) { s.A = null; return; }
          s.A = s.radye ? best.area : s.F.net(best); s.pts = best.pts; s.ring = best.holes > 0;
        });
        // aynı bölgeye düşen etiketler (ör. bina çevresindeki saçak/konsol halkası): alan bir kez sayılır
        const byFace = new Map();
        slabs.forEach(s => { if (!s.face) return; const a = byFace.get(s.face) || []; a.push(s); byFace.set(s.face, a); });
        for (const [f, arr] of byFace) if (arr.length > 1) {
          const tot = f.net, names = arr.map(x => x.name).join(', ');
          arr.forEach((x, k) => { x.shared = names; x.Ashare = k === 0 ? tot : 0; });
        }
        slabs.forEach(s => { delete s.face; delete s.F; });
      }
    });
    // kopya planlardan birini seç: etiketleri iki kez yazılmış (iki pafta tek küme) olanı bırak, sonra döşemesi daha iyi bulunanı tut
    if (dupPairs.length) {
      const q = p => { const sl = p.els.filter(e => e.k === 'slab'); return { bad: sl.filter(e => !e.A || e.near).length, A: sl.reduce((x, e) => x + (e.A || 0), 0) }; };
      const drop = new Set();
      dupPairs.forEach(([a, b]) => {
        if (drop.has(a) || drop.has(b)) return;
        let k;
        if ((a.dupR > 0.25) !== (b.dupR > 0.25)) k = a.dupR > 0.25 ? a : b;
        else if ((() => { let ua = 0, ub = 0; a.uSet.forEach(x => { if (!b.uSet.has(x)) ua++; }); b.uSet.forEach(x => { if (!a.uSet.has(x)) ub++; }); a.ua = ua; b.ua = ub; return Math.abs(ua - ub) >= 3; })()) k = a.ua < b.ua ? a : b; // birinde öbüründe olmayan öğe daha çok: o daha eksiksiz
        else { const qa = q(a), qb = q(b); k = Math.abs(qa.A - qb.A) > 0.1 * Math.max(qa.A, qb.A) ? (qa.A < qb.A ? a : b) : qa.bad !== qb.bad ? (qa.bad > qb.bad ? a : b) : qa.A !== qb.A ? (qa.A < qb.A ? a : b) : (a.uniq >= b.uniq ? b : a); }
        drop.add(k);
      });
      plans = plans.filter(p => !drop.has(p));
      dropped += drop.size;
    }
    { const n1 = plans.length; plans = plans.filter(p => !p.subset); dropped += n1 - plans.length; }
    plans.forEach(p => { delete p.dupR; delete p.uniq; delete p.subset; delete p.uSet; delete p.ua; });
    plans.forEach((p, i) => { p.id = i; p.els.forEach(e => { e.pi = i; }); });
    plans.forEach(p => { delete p.gsegs; delete p.kirSeg; });
    const flat = k => [].concat(...plans.map(p => p.els.filter(e => e.k === k)));
    return { plans, cols: flat('col'), beams: flat('beam'), slabs: flat('slab'), n: plans.reduce((s, p) => s + p.els.length, 0), etiketN: n, dropped };
  }

  // Kurallar (STA4-CAD keşif özetiyle karşılaştırılarak seçildi):
  //  kolon/perde beton = kesit × kat yüksekliği (H), kalıp = çevre × (H − döşeme kalınlığı)
  //  kiriş beton = b × h × net boy, kalıp = (b + 2(h − t)) × net boy  (net boy: kolon yüzleri arası, çizgiden)
  //  döşeme kalıp = kirişler arası net alan, beton = alan × kalınlık
  //  temel beton = temel alanı × yükseklik, kalıp = çevre × yükseklik (iki yan yüz)
  function computeKalip(kal, Hdef, tDef) {
    const rows = [], katlar = [];
    if (!kal || !kal.n) return { rows, totals: [], katlar };
    const grp = (arr, f) => { const g = new Map(); arr.forEach(o => { const k = f(o); if (!g.has(k)) g.set(k, []); g.get(k).push(o); }); return Array.from(g.values()); };
    const cm = v => Math.round(v * 100);
    kal.plans.forEach((pl, pi) => {
      const kat = pl.name ? titleCase(pl.name.replace(/KOLON\s*APL[İI]KASYONU?\s*[,\/]?\s*/i, '').replace(/\s*(ÖLÇEK|OLCEK|ÖLÇEĞİ|SCALE)\b.*$/i, '').replace(/\s*ÖLÇEK\s*[:=]?.*$/i, '').replace(/\s*\(?\s*1\s*[\/:]\s*\d{2,3}\s*\)?\s*$/, '').replace(/\s*KALIP( VE DONATI)?( PLANI)?/i, '').replace(/\s*APL[İI]KASYON( PLANI)?/i, '').trim()) || pl.name : (kal.plans.length > 1 ? 'Plan ' + (pi + 1) : 'Kalıp planı');
      const H = pl.H > 0 ? pl.H : Hdef, Hsrc = pl.H > 0 ? pl.Hsrc : 'girilen kat yüksekliği';
      const ts = pl.els.filter(e => e.k === 'slab').map(e => e.t), tc = {};
      ts.forEach(t => { tc[t] = (tc[t] || 0) + 1; });
      const t = ts.length ? +Object.entries(tc).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0] : tDef;
      const hn = Math.max(0, H - t);
      const base = { kat, pi };
      const cols = pl.els.filter(e => e.k === 'col');
      grp(cols, c => (/^(P|SP)/.test(c.pre) ? 'P' : 'S') + (c.fromPoly ? c.name : cm(c.b) + '/' + cm(c.h)) + (c.Hy ? '/' + cm(c.Hy) : '')).forEach(cs => {
        const c = cs[0], n = cs.length, perde = /^(P|SP)/.test(c.pre);
        const A = c.A || c.b * c.h, P = c.P || 2 * (c.b + c.h), Hc = c.Hy || H, hk = c.Hy ? Math.max(0, c.Hy - t) : hn;
        rows.push(Object.assign({ tip: perde ? 'Perde' : 'Kolon', ad: cs.map(x => x.name).slice(0, 6).join(', ') + (n > 6 ? ` … (${n})` : ''), olcu: c.fromPoly ? `${cm(c.b)}/${cm(c.h)} cm (çizimden)` : `${cm(c.b)}/${cm(c.h)} cm`, adet: n, boy: Hc,
          beton: n * A * Hc, kalip: n * P * hk, doubt: !(Hc > 0), not: `beton: kesit × ${fmt(Hc)} m; kalıp: çevre × ${fmt(hk)} m` }, base));
      });
      pl.els.filter(e => e.k === 'beam' && !e.foot).forEach(b => {
        const net = Math.max(0, b.h - t);
        rows.push(Object.assign({ tip: 'Kiriş', ad: b.name, olcu: `${cm(b.b)}/${cm(b.h)} cm`, adet: 1, boy: b.L,
          beton: b.L ? b.b * b.h * b.L : undefined, kalip: b.L ? (b.b + 2 * net) * b.L : undefined,
          doubt: !b.L || b.doubt, not: b.L ? (b.doubt ? 'boy yakındaki çizgiden tahmin, kontrol edin' : 'net boy kiriş kenar çizgilerinden') : 'kiriş çizgisi bulunamadı' }, base));
      });
      const seenShare = new Set();
      pl.els.filter(e => e.k === 'slab').forEach(s => {
        if (s.shared) {
          if (seenShare.has(s.shared)) return; seenShare.add(s.shared);
          const grpS = pl.els.filter(e => e.k === 'slab' && e.shared === s.shared), tt = grpS.map(e => e.t), tcs = {};
          tt.forEach(x => { tcs[x] = (tcs[x] || 0) + 1; });
          const tg = +Object.entries(tcs).sort((a, b) => b[1] - a[1])[0][0];
          rows.push(Object.assign({ tip: 'Döşeme', ad: s.shared, olcu: `h = ${[...new Set(tt.map(cm))].join('/')} cm`, adet: grpS.length, alan: s.A,
            beton: s.A * tg, kalip: s.A, not: `aralarında ayırıcı çizgi olmayan ${grpS.length} döşeme tek bölge olarak ölçüldü (alan bir kez sayıldı), beton ${cm(tg)} cm ile` }, base));
          return;
        }
        if (s.radye) { const P = s.pts ? polyLen(s.pts, true) : 0; rows.push(Object.assign({ tip: 'Temel', ad: s.name + ' radye', olcu: `h = ${cm(s.t)} cm`, adet: 1, alan: s.A, beton: s.A ? s.A * s.t : undefined, kalip: s.A ? P * s.t : undefined, doubt: !s.A, not: s.A ? `radye alanı ${fmt(s.A)} m², çevre ${fmt(P)} m; kalıp yan yüzlerden` : 'radyenin kapalı sınırı bulunamadı' }, base)); return; }
        rows.push(Object.assign({ tip: 'Döşeme', ad: s.name, olcu: `h = ${cm(s.t)} cm`, adet: 1, alan: s.A,
          beton: s.A ? s.A * s.t : undefined, kalip: s.A ? s.A : undefined, doubt: !s.A || s.near, not: s.A ? (s.near ? 'yazı döşeme sınırının dışında; en yakın bölge alındı' : s.gen ? 'net alan; sınırın bir kısmı kiriş/perde katmanında değil, genel katmandaki çizgiden (perde, saçak ya da konsol kenarı), kontrol edin' : 'net alan, kirişler arası') : 'döşemenin kapalı sınırı bulunamadı' }, base));
      });
      if (pl.footing) {
        const f = pl.footing;
        rows.push(Object.assign({ tip: 'Temel', ad: f.names.slice(0, 8).join(', ') + (f.names.length > 8 ? ' …' : ''), olcu: `h = ${cm(f.h)} cm`, adet: 1, alan: f.A,
          beton: f.A * f.h, kalip: f.P * f.h, doubt: !!f.open, not: f.open ? `temel alanı ${fmt(f.A)} m² = çizgi boyu ${fmt(f.P)} m / 2 × genişlik ${cm(f.b)} cm (dış çizgi kapanmıyor, kontrol edin)` : `temel alanı ${fmt(f.A)} m² (${f.holes} iç boşluk düşüldü), çevre ${fmt(f.P)} m` }, base));
      } else pl.els.filter(e => e.k === 'beam' && e.foot).forEach(b => {
        rows.push(Object.assign({ tip: 'Temel', ad: b.name, olcu: `${cm(b.b)}/${cm(b.h)} cm`, adet: 1, boy: b.L,
          beton: b.L ? b.b * b.h * b.L : undefined, kalip: b.L ? 2 * b.h * b.L : undefined, doubt: !b.L, not: 'temel kirişi; kalıp iki yan yüz' }, base));
      });
      const rep = pl.rep > 1 ? pl.rep : 1;
      if (rep > 1) rows.filter(r => r.pi === pi).forEach(r => { r.adet *= rep; if (r.beton !== undefined) r.beton *= rep; if (r.kalip !== undefined) r.kalip *= rep; r.kat = kat + ` (×${rep})`; });
      const rs = rows.filter(r => r.pi === pi);
      katlar.push({ kat: rep > 1 ? kat + ` (×${rep})` : kat, rep, pi, kot: pl.kot, H, Hsrc, t, temel: !!pl.temel, beton: rs.reduce((x, r) => x + (r.beton || 0), 0), kalip: rs.reduce((x, r) => x + (r.kalip || 0), 0),
        tipler: ['Temel', 'Kolon', 'Perde', 'Kiriş', 'Döşeme'].map(tip => { const q = rs.filter(r => r.tip === tip); return q.length ? { tip, beton: q.reduce((x, r) => x + (r.beton || 0), 0), kalip: q.reduce((x, r) => x + (r.kalip || 0), 0) } : null; }).filter(Boolean) });
    });
    katlar.sort((a, b) => (b.temel - a.temel) || ((a.kot ?? 1e9) - (b.kot ?? 1e9)));
    const totals = ['Temel', 'Kolon', 'Perde', 'Kiriş', 'Döşeme'].map(tip => {
      const rs = rows.filter(r => r.tip === tip);
      return { tip, adet: rs.reduce((s, r) => s + r.adet, 0), beton: rs.reduce((s, r) => s + (r.beton || 0), 0), kalip: rs.reduce((s, r) => s + (r.kalip || 0), 0), eksik: rs.filter(r => r.beton === undefined).length };
    }).filter(t => t.adet);
    return { rows, totals, katlar, dropped: kal.dropped || 0 };
  }

  // Ölçü çizgisi ↔ oda kenarı karşılaştırması. Ölçü yazısı da hatalı olabilir: yazı ile çizginin
  // kendi ölçüsü farklıysa ikisi de denenir, hangisi oda kenarını tutuyorsa o not edilir.
  function dimValue(d) {
    const raw = String(d.text || '').replace(/\\[A-Za-z][^;]*;|[{}]/g, '').trim();
    if (!raw || /<>/.test(raw)) return { v: d.measure, override: false };
    const v = parseFloat(raw.replace(',', '.'));
    if (!Number.isFinite(v)) return { v: d.measure, override: false };
    const c = [v, v / 100, v / 1000].sort((a, b) => Math.abs(a - d.measure) - Math.abs(b - d.measure))[0];
    return { v: c, override: Math.abs(c - d.measure) > 0.005 };
  }
  /** Çokgenin, o noktasından u yönünde geçen doğru üzerindeki kesit boyu (t = tm'yi içeren parça). */
  function kesitBoy(P, o, u, tm) { const ts = []; for (let i = 0, n = P.length; i < n; i++) { const p = P[i], q = P[(i + 1) % n], ex = q.x - p.x, ey = q.y - p.y, d = u.x * ey - u.y * ex; if (Math.abs(d) < 1e-12) continue; const wx = p.x - o.x, wy = p.y - o.y, s2 = (wx * u.y - wy * u.x) / d; if (s2 >= -1e-9 && s2 <= 1 + 1e-9) ts.push((wx * ey - wy * ex) / d); } ts.sort((a, b) => a - b); for (let i = 0; i + 1 < ts.length; i++) if (ts[i] <= tm && ts[i + 1] >= tm) return ts[i + 1] - ts[i]; return -1; }
  function dimCorrect(prims, rooms, thr) {
    roomDimCheck(prims, rooms);
    const quads = (thr || []).map(t => t.quad).filter(q => q && q.length >= 3);
    const nearQuad = p => quads.some(q => { if (inPoly(p, q)) return true; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; if (distSeg(p, a, b) <= 0.03) return true; } return false; });
    const same = (p, q) => Math.hypot(p.x - q.x, p.y - q.y) <= 0.005;
    for (const r of rooms) {
      const moved = [];
      for (let it = 0; it < 4; it++) {
      const D = r.dimChk; if (!D || !D.bad.length) break;
      let did = false;
      for (const b of D.bad) {
        let from = null, to = null;
        if (same(b.ca, b.pa) && !same(b.cb, b.pb)) { from = b.cb; to = b.pb; }
        else if (same(b.cb, b.pb) && !same(b.ca, b.pa)) { from = b.ca; to = b.pa; }
        else if (!same(b.ca, b.pa)) { from = b.ca; to = b.pa; }
        if (!from) continue;
        const dx = to.x - from.x, dy = to.y - from.y, dl = Math.hypot(dx, dy);
        if (dl < 0.01 || dl > 0.12) continue;
        const ux = dx / dl, uy = dy / dl;
        const P = r.pts, n = P.length;
        let ei = -1;
        for (let i = 0; i < n; i++) if (distSeg(from, P[i], P[(i + 1) % n]) <= 1e-4) { ei = i; break; }
        if (ei < 0) continue;
        const p0 = P[ei], p1 = P[(ei + 1) % n], pm = P[(ei - 1 + n) % n], pn = P[(ei + 2) % n];
        const ex = p1.x - p0.x, ey = p1.y - p0.y, el = Math.hypot(ex, ey);
        if (el < 0.3 || el > 2.6 || Math.abs(ex * ux + ey * uy) > 0.002 * el) continue;
        // komşu kenarlar ölçü doğrultusunda olmalı ki kenar kayınca şekil bozulmasın
        const par = (a, c) => { const vx = c.x - a.x, vy = c.y - a.y, vl = Math.hypot(vx, vy); return vl > 1e-6 && Math.abs(vx * uy - vy * ux) <= 0.002 * vl; };
        if (!par(pm, p0) || !par(p1, pn)) continue;
        const door = nearQuad({ x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 });
        const np = P.map(q => ({ x: q.x, y: q.y }));
        np[ei] = { x: p0.x + dx, y: p0.y + dy }; np[(ei + 1) % n] = { x: p1.x + dx, y: p1.y + dy };
        const dA = Math.abs(polyArea(np)) - Math.abs(polyArea(P));
        if (!door) {
          // kapı değilse yalnız alan yazısı da aynı yönü gösteriyorsa düzelt
          if (!r.drawnArea || Math.abs(r.area + dA - r.drawnArea) >= Math.abs(r.area - r.drawnArea) - Math.abs(dA) * 0.5) continue;
        }
        r.pts = cleanPoly(np); r.area += dA; r.perim = polyLen(r.pts, true); r.bbox = bbox(r.pts);
        moved.push(`${fmt(b.dim)} m ölçüsüne göre ${door ? 'kapı boşluğundaki ' : ''}kenar ${Math.round(dl * 100)} cm kaydırıldı (${dA >= 0 ? '+' : ''}${dA.toFixed(2).replace('.', ',')} m²)`);
        roomDimCheck(prims, [r]);
        did = true; break;
      }
      if (!did) break;
      }
      if (moved.length) { r.dimFix = moved; r.note = [r.note, moved.join('; ')].filter(Boolean).join('; '); }
    }
  }
  const OLCU = new WeakMap(); // çizimin ölçüleri bir kez ayıklanır
  function roomDimCheck(prims, rooms) {
    let dims = OLCU.get(prims); if (!dims) OLCU.set(prims, dims = prims.filter(p => p.t === 'dim' && p.a && p.b && p.measure > 0.3 && p.measure < 60));
    rooms.forEach(r => { r.dimChk = null; });
    if (!dims.length) return;
    const rs = rooms.filter(r => r.pts && r.pts.length >= 3 && r.bbox);
    for (const d of dims) {
      const ab = { x: d.b.x - d.a.x, y: d.b.y - d.a.y };
      const cands = [];
      const L = Math.hypot(ab.x, ab.y); if (L > 1e-6) cands.push({ x: ab.x / L, y: ab.y / L });
      cands.push({ x: 1, y: 0 }, { x: 0, y: 1 });
      if (Number.isFinite(d.rot)) { const t = d.rot * Math.PI / 180; cands.push({ x: Math.cos(t), y: Math.sin(t) }); }
      let u = null, best = Infinity;
      for (const c of cands) { const e = Math.abs(Math.abs(ab.x * c.x + ab.y * c.y) - d.measure); if (e < best) { best = e; u = c; } }
      if (!u || best > 0.01) continue;
      const o = d.dline || { x: (d.a.x + d.b.x) / 2, y: (d.a.y + d.b.y) / 2 };
      const ta = (d.a.x - o.x) * u.x + (d.a.y - o.y) * u.y, tb = (d.b.x - o.x) * u.x + (d.b.y - o.y) * u.y;
      const t0 = Math.min(ta, tb), t1 = Math.max(ta, tb), tm = (t0 + t1) / 2;
      const mid = { x: o.x + u.x * tm, y: o.y + u.y * tm };
      for (const r of rs) {
        const b = r.bbox;
        if (mid.x < b.x0 || mid.x > b.x1 || mid.y < b.y0 || mid.y > b.y1 || !inPoly(mid, r.pts)) continue;
        // ölçü çizgisi doğrultusunda odanın kesiti
        const ts = [];
        const P = r.pts, n = P.length;
        for (let i = 0; i < n; i++) {
          const p = P[i], q = P[(i + 1) % n];
          const ex = q.x - p.x, ey = q.y - p.y;
          const den = u.x * ey - u.y * ex;
          if (Math.abs(den) < 1e-12) continue;
          const wx = p.x - o.x, wy = p.y - o.y;
          const t = (wx * ey - wy * ex) / den, s2 = (wx * u.y - wy * u.x) / den;
          if (s2 >= -1e-9 && s2 <= 1 + 1e-9) ts.push(t);
        }
        ts.sort((x, y) => x - y);
        let c0 = null, c1 = null;
        for (let i = 0; i < ts.length - 1; i++) if (ts[i] <= tm && ts[i + 1] >= tm) { c0 = ts[i]; c1 = ts[i + 1]; }
        if (c0 === null) break;
        const edge = c1 - c0;
        const dv = dimValue(d);
        // yalnız oda genişliğini ölçen ölçüler: iki ucu da oda kenarına yakın
        const eA = Math.abs(c0 - t0), eB = Math.abs(c1 - t1), endErr = Math.max(eA, eB);
        // bir ucu tam oda kenarında olmalı (ya da iki ucu da birkaç cm içinde); iki ucu da eşit açıklıkta
        // kalan ölçü çoğunlukla kapı/niş genişliğidir, odayı ölçmez
        const near = (Math.min(eA, eB) <= 0.005 && endErr <= 0.15) || endErr <= 0.03 || (dv.override && Math.abs(edge - dv.v) <= 0.15 && Math.abs(edge - d.measure) <= 0.3);
        if (!near) break;
        const D = r.dimChk || (r.dimChk = { ok: [], bad: [] });
        const eT = Math.abs(edge - dv.v), eM = Math.abs(edge - d.measure);
        const item = { dim: dv.v, edge, line: d.measure, text: d.text || "", pa: { x: o.x + u.x * t0, y: o.y + u.y * t0 }, pb: { x: o.x + u.x * t1, y: o.y + u.y * t1 }, ca: { x: o.x + u.x * c0, y: o.y + u.y * c0 }, cb: { x: o.x + u.x * c1, y: o.y + u.y * c1 }, layer: d.layer };
        if (eT <= 0.015) D.ok.push(item);
        else if (r.brutPts && Math.abs(kesitBoy(r.brutPts, o, u, tm) - dv.v) <= 0.02) { item.note = 'ölçü korkuluğun dış yüzüne kadar'; D.ok.push(item); }
        else if (dv.override && eM <= 0.015) { item.note = 'yazı elle değiştirilmiş, çizgi oda kenarını tutuyor'; D.ok.push(item); }
        else D.bad.push(item);
        break;
      }
    }
  }

  function projectChecks(texts, prims, rooms, plans, ek0) {
    const EK = ek0 || {}, out = { axes: [], axisIssues: [], codeIssues: [], areaIssues: [], areaNeden: [], areaYazi: [], dimIssues: [], summary: [] };
    if (!plans || !plans.length) return out;
    // aks balonları: AKS katmanında kısa yazı + yakında daire
    const circles = prims.filter(p => p.t === 'circle' && /AKS|GRID/.test(norm(p.layer)) && p.r >= 0.1 && p.r <= 1.5);
    const bubbles = texts.filter(t => /AKS|GRID/.test(norm(t.layer)) && /^[A-Z0-9]{1,3}'?$/.test(norm(String(t.text).trim())))
      .filter(t => !circles.length || circles.some(c => Math.hypot(c.c.x - t.p.x, c.c.y - t.p.y) <= c.r * 1.3));
    const atlanan = [];
    plans.forEach(pl => {
      const b = pl.bbox, m = Math.max(12, (b.x1 - b.x0) * 0.4);
      // yan yana dizilmiş paftalarda komşu planın aks balonu bu plana karışmaz: pafta çerçevesinin içinde kalan, çerçeve yoksa en yakın planın olan balon alınır
      const cer = EK.pafta ? EK.pafta(b) : null, uz = (p, q) => Math.hypot(Math.max(q.x0 - p.x, 0, p.x - q.x1), Math.max(q.y0 - p.y, 0, p.y - q.y1));
      const bs = bubbles.filter(t => t.p.x >= b.x0 - m && t.p.x <= b.x1 + m && t.p.y >= b.y0 - m && t.p.y <= b.y1 + m && (cer ? t.p.x > cer.x0 && t.p.x < cer.x1 && t.p.y > cer.y0 && t.p.y < cer.y1 : true) && (() => { const d = uz(t.p, b); return !plans.some(q => q !== pl && q.bbox && uz(t.p, q.bbox) < d - 1e-6); })());
      const groups = {};
      bs.forEach(t => { const n = norm(String(t.text).trim()); (groups[n] = groups[n] || []).push(t.p); });
      // her ad için: balonlar bir doğru üzerindeyse (aynı x ya da aynı y) tek aks
      const axes = [], dupNames = [];
      for (const [n, ps] of Object.entries(groups)) {
        const xs = ps.map(p => p.x), ys = ps.map(p => p.y), or = L => L.reduce((a, c) => a + c, 0) / L.length;
        const dx = Math.max(...xs) - Math.min(...xs), dy = Math.max(...ys) - Math.min(...ys);
        const ekle = (dir, L) => { // aynı yöndeki balonlar: 1,5 m'den yakın olanlar tek akstır (yazı sığsın diye kırık çizgiyle yana kaydırılmış)
          const S = L.slice().sort((a, c) => a - c), G = [[S[0]]]; for (let i = 1; i < S.length; i++) if (S[i] - S[i - 1] < 1.5) G[G.length - 1].push(S[i]); else G.push([S[i]]);
          if (G.length > 1) dupNames.push(n); for (const g of G) axes.push(Object.assign({ name: n, dir, pos: or(g) }, g[g.length - 1] - g[0] > 0.05 ? { kay: true } : null)); };
        // aksın yönü: iki ucundaki balonlar aynı x'te ise düşey, aynı y'de ise yatay; tek balonda planın hangi yanında durduğuna bakılır
        if (ps.length >= 2 && dx < 1.5 && dy >= dx) ekle('x', xs); else if (ps.length >= 2 && dy < 1.5) ekle('y', ys);
        else { const yon = p => { const ox = Math.max(b.x0 - p.x, p.x - b.x1), oy = Math.max(b.y0 - p.y, p.y - b.y1); return Math.max(ox, oy) < 0 ? (/^\d/.test(n) ? 'x' : 'y') : oy > ox ? 'x' : 'y'; }, X = ps.filter(p => yon(p) === 'x').map(p => p.x), Y = ps.filter(p => yon(p) === 'y').map(p => p.y); if (X.length && Y.length) { if (X.length >= Y.length) ekle('x', X); else ekle('y', Y); } else if (X.length) ekle('x', X); else ekle('y', Y); }
      }
      const xAx = axes.filter(a => a.dir === 'x').sort((a, c) => a.pos - c.pos), yAx = axes.filter(a => a.dir === 'y').sort((a, c) => c.pos - a.pos);
      { const al = a => a.kay ? { name: a.name, pos: a.pos, kay: true } : { name: a.name, pos: a.pos }; pl.axes = { x: xAx.map(al), y: yAx.map(al) }; }
      // sıra kontrolü: 1,2,3… ve A,B,C…
      const seqCheck = (list, label) => {
        const nm = list.map(a => a.name);
        const isNum = nm.every(x => /^\d+$/.test(x)), isLet = nm.every(x => /^[A-Z]'?$/.test(x));
        if (!isNum && !isLet) return;
        const keyf = x => isNum ? +x : x.charCodeAt(0); if (nm.length > 2 && keyf(nm[0]) > keyf(nm[nm.length - 1])) nm.reverse(); // sağdan sola ya da alttan üste numaralanmış akslar da sıralıdır
        for (let i = 1; i < nm.length; i++) if (keyf(nm[i]) <= keyf(nm[i - 1]) && nm[i] !== nm[i - 1]) { out.axisIssues.push({ plan: pl.name, text: `${pl.name}: ${label} akslar sırasız: ${nm.join(', ')}.` }); return; }
        const miss = [];
        for (let i = 1; i < nm.length; i++) for (let k = keyf(nm[i - 1]) + 1; k < keyf(nm[i]); k++) miss.push(isNum ? String(k) : String.fromCharCode(k));
        if (miss.length) atlanan.push({ pl, label, miss, nm });
      };
      const dupIn = list => dupNames.filter(n => list.filter(a => a.name === n).length > 1);
      [[xAx, 'düşey'], [yAx, 'yatay']].forEach(([list, label]) => {
        const d = dupIn(list);
        if (d.length) out.axisIssues.push({ plan: pl.name, text: `${pl.name}: ${d.map(n => '"' + n + '"').join(', ')} adı iki ayrı ${label} aksta kullanılmış (sıra: ${list.map(a => a.name).join(', ')}).` });
        else seqCheck(list, label);
      });
    });
    // atlanan aks adı başka bir katın paftasında varsa (o katta kullanılmayan aks) hata değildir
    { const hepsi = new Set(plans.flatMap(pl => pl.axes ? pl.axes.x.concat(pl.axes.y).map(a => a.name) : [])); for (const { pl, label, miss, nm } of atlanan) { const M = miss.filter(n => !hepsi.has(n) && !hepsi.has(n + "'")); if (M.length) out.axisIssues.push({ plan: pl.name, text: `${pl.name}: ${label} akslarda atlanan ad var: ${M.join(', ')} (${nm.join(', ')}).` }); } }
    // katlar arası aks aralığı karşılaştırması: her blok kendi içinde, en çok aksı çizilmiş paftaya göre; yalnız iki paftada da olan akslar ölçülür
    const aksN = pl => pl.axes ? pl.axes.x.length + pl.axes.y.length : 0, refOf = bl => plans.filter(pl => aksN(pl) >= 2 && !pl.ayriYapi && (!bl || !pl.blok || pl.ortak || pl.blok === bl)).reduce((a, q) => !a || aksN(q) > aksN(a) ? q : a, null), ref = refOf('');
    if (ref) {
      const aralik = new Map(); // aynı fark birçok katta tekrarlıyorsa tek satır yazılır
      plans.forEach(pl => {
        const rf = refOf(pl.blok || ''); if (!rf || pl === rf || !pl.axes || pl.ayriYapi) return; // ayrı yapının aksları kendine aittir
        ['x', 'y'].forEach(d => {
          const B = pl.axes[d], ort = L => B.filter(q => L.some(a => a.name === q.name)).length, o = d === 'x' ? 'y' : 'x', A = ort(rf.axes[o]) > ort(rf.axes[d]) ? rf.axes[o] : rf.axes[d]; // pafta döndürülerek çizilmiş olabilir
          if (!A.length || !B.length) return;
          const say = (L, n) => L.filter(a => a.name === n).length, tek = [...new Set(B.map(a => a.name))].filter(n => say(A, n) === 1 && say(B, n) === 1), fB = [...new Set(B.map(a => a.name))].filter(n => !say(A, n)), fA = [...new Set(A.map(a => a.name))].filter(n => !say(B, n));
          if (fA.length && fB.length && (tek.length >= 2 || A.length === B.length)) out.axisIssues.push({ plan: pl.name, text: `${pl.name} ile ${rf.name} aks adları farklı: ${fB.join(',')} / ${fA.join(',')}.` });
          const L = B.filter(a => tek.includes(a.name) && !a.kay && !A.find(q => q.name === a.name).kay), yer = n => A.find(a => a.name === n).pos;
          for (let i = 1; i < L.length; i++) { const da = Math.abs(yer(L[i].name) - yer(L[i - 1].name)), db = Math.abs(L[i].pos - L[i - 1].pos);
            if (Math.abs(da - db) > 0.02 && Math.min(da, db) > 0.3) { const k = `${L[i - 1].name}–${L[i].name} aks aralığı ${rf.name} paftasında ${fmt(da)} m, |${fmt(db)}`; if (!aralik.has(k)) aralik.set(k, []); aralik.get(k).push(pl.name); } }
        });
      });
      for (const [k, P] of aralik) { const [a, v] = k.split('|'); out.axisIssues.push({ plan: P[0], text: P.length < 3 ? P.map(q => `${a}${q} paftasında ${v} m.`)[0] : `${a}${P[0]} ve ${P.length - 1} kat paftasında daha ${v} m.` }); if (P.length === 2) out.axisIssues.push({ plan: P[1], text: `${a}${P[1]} paftasında ${v} m.` }); }
      const sum = ref.name;
      if (sum) {
        const fmtList = list => list.map((a, i) => i ? `${fmt(Math.abs(a.pos - list[i - 1].pos))} ${a.name}` : a.name).join(' – ');
        out.summary.push(`Akslar (${sum}): düşey ${fmtList(ref.axes.x)}; yatay ${fmtList(ref.axes.y)}.`);
      }
    }
    // aynı mahal numaraları iki ayrı planda: plan iki kez çizilmiş olabilir (ör. 1/50 ve 1/100 kopyası), odalar iki kez sayılır
    { const byPlan = plans.map(pl => ({ pl, codes: new Set(rooms.filter(r => r.plan === pl.id && r.code).map(r => r.code)) })).filter(x => x.codes.size >= 3);
      for (let i = 0; i < byPlan.length; i++) for (let j = i + 1; j < byPlan.length; j++) {
        const A = byPlan[i], B = byPlan[j], ort = [...A.codes].filter(c => B.codes.has(c));
        if (ort.length >= 3 && ort.length >= 0.5 * Math.min(A.codes.size, B.codes.size))
          out.codeIssues.push(`"${A.pl.name}" ile "${B.pl.name}" planlarında ${ort.length} mahal numarası ortak (${ort.slice(0, 5).join(', ')}${ort.length > 5 ? ' …' : ''}). Aynı kat iki kez çizilmiş olabilir; öyleyse fazla olan planın odalarını "Hesaba kat" kutusundan çıkarın, yoksa iki kez sayılır.`);
      } }
    // mahal numaraları: her katta aynı numara bir kez; ön ek kat ile uyumlu
    plans.forEach(pl => {
      const rs = rooms.filter(r => r.plan === pl.id && r.code);
      const seen = {};
      rs.forEach(r => { seen[r.code] = (seen[r.code] || 0) + 1; });
      Object.entries(seen).filter(([, n]) => n > 1).forEach(([c, n]) => out.codeIssues.push(`${pl.name}: ${c} numarası ${n} odada kullanılmış.`));
      const wrong = rs.filter(r => pl.prefix && !r.code.startsWith(pl.prefix));
      if (wrong.length) out.codeIssues.push(`${pl.name}: ${wrong.map(r => r.code).join(', ')} numarası bu katın ön ekiyle (${pl.prefix}-) başlamıyor.`);
      // sırada atlanan numara
      const nums = rs.map(r => +((r.code.match(/(\d+)[A-Z]?$/) || [])[1])).filter(n => n > 0).sort((a, c) => a - c);
      const miss = [];
      for (let i = 1; i < nums.length; i++) for (let k = nums[i - 1] + 1; k < nums[i]; k++) miss.push(k);
      if (miss.length && miss.length <= 6) {
        const desc = miss.map(k => {
          const code = (pl.prefix ? pl.prefix + '-' : '') + String(k).padStart(2, '0');
          const b = pl.bbox;
          const ct = texts.find(t => norm(String(t.text).trim()) === norm(code) && t.p.x >= b.x0 - 5 && t.p.x <= b.x1 + 5 && t.p.y >= b.y0 - 8 && t.p.y <= b.y1 + 5);
          if (!ct) return code + ' (yazısı da yok)';
          const nt = texts.find(t => t !== ct && t.layer === ct.layer && Math.abs(t.p.x - ct.p.x) < 0.6 && ct.p.y - t.p.y > 0.02 && ct.p.y - t.p.y < 0.6);
          return code + (nt ? ' ' + String(nt.text).split('\n')[0].trim() : '') + ' (yazısı var, kapalı oda sınırı çizilmemiş)';
        });
        out.codeIssues.push(`${pl.name}: alanı hesaplanamayan mahal: ${desc.join(', ')}.`);
      }
    });
    // ölçü çizgileri ile oda kenarları: oda içinden geçen ölçü, odanın o yöndeki genişliğini vermeli
    roomDimCheck(prims, rooms);
    out.roomDimIssues = [];
    // odanın kenarı gerçekten duvar yüzündeyse ya da orası açık geçişse ölçü odanın o kenarını değil, başka bir çizgiyi (duvarın öbür yüzü, sıva) gösteriyordur: hata sayılmaz
    if (EK.wq) for (const r of rooms) { const D = r.dimChk; if (!D || !D.bad.length) continue; const ac = (r.openSegs || []).concat((EK.doors || []).filter(d => (d.rooms || []).includes(r.key) && d.esik && d.esik.length === 4).flatMap(d => d.esik.map((q, i) => ({ a: q, b: d.esik[(i + 1) % 4] }))));
      // kenarın kendisi duvarın yüzüyle aynı doğrudaysa (ölçü kapı boşluğuna denk gelmiş olsa da) kenar gerçektir
      const hiza = c => { for (let i = 0, n = r.pts.length; i < n; i++) { const p = r.pts[i], q = r.pts[(i + 1) % n], L = Math.hypot(q.x - p.x, q.y - p.y); if (L < 0.15 || distSeg(c, p, q) > 0.004) continue; const ux = (q.x - p.x) / L, uy = (q.y - p.y) / L; if (EK.wq(Math.min(p.x, q.x) - 0.02, Math.min(p.y, q.y) - 0.02, Math.max(p.x, q.x) + 0.02, Math.max(p.y, q.y) + 0.02).some(w => { const sx = w.b.x - w.a.x, sy = w.b.y - w.a.y, sl = Math.hypot(sx, sy); if (sl < 0.1 || Math.abs(sx * uy - sy * ux) / sl > 0.01 || Math.abs((w.a.x - p.x) * uy - (w.a.y - p.y) * ux) > 0.012) return false; const t0 = (w.a.x - p.x) * ux + (w.a.y - p.y) * uy, t1 = (w.b.x - p.x) * ux + (w.b.y - p.y) * uy; return Math.min(L, Math.max(t0, t1)) - Math.max(0, Math.min(t0, t1)) > 0.1; })) return true; } return false; };
      const gercek = (c, u) => hiza(c) || ac.some(s => distSeg(c, s.a, s.b) < 0.03) || EK.wq(c.x - 0.03, c.y - 0.03, c.x + 0.03, c.y + 0.03).some(w => { const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y); return L > 0.05 && Math.abs(((w.b.x - w.a.x) * u.x + (w.b.y - w.a.y) * u.y) / L) < 0.12 && distSeg(c, w.a, w.b) < 0.012; });
      const kal = []; D.diger = []; for (const b of D.bad) { const L = Math.hypot(b.cb.x - b.ca.x, b.cb.y - b.ca.y) || 1, u = { x: (b.cb.x - b.ca.x) / L, y: (b.cb.y - b.ca.y) / L }; if ([[b.pa, b.ca], [b.pb, b.cb]].every(([p, c]) => Math.hypot(p.x - c.x, p.y - c.y) <= 0.015 || gercek(c, u) || (r.brutAlan && Math.hypot(p.x - c.x, p.y - c.y) <= 0.12))) { b.note = 'oda kenarı duvar yüzünde; ölçü başka bir çizgiyi gösteriyor'; D.diger.push(b); } else kal.push(b); } D.bad = kal; }
    rooms.forEach(r => { const D = r.dimChk; if (D && D.bad.length) out.roomDimIssues.push(`${r.autoName}: ${D.bad.map(b => `ölçü ${fmt(b.dim)} m, oda kenarı ${fmt(b.edge)} m`).join('; ')}.`); });
    // yazılı alan ile hesaplanan alan: her fark için kendi nedeni aranır (niş, kapı eşiği, korkuluk bandı, köşedeki kolon, ölçü çizgileri, kopyalanmış yazı).
    // Aynı neden, aynı oda adı ve aynı sayılar tek satırda toplanır: birbirinin eşi katlar listeyi aynı satırla doldurmasın.
    const bare = n => norm(String(n || '')).replace(/^\S*\d\S*\s+/, '').replace(/\s+\d+$/, ''), sade = n => String(n || '').replace(/\s+\d+$/, '');
    const kapiOda = new Map(); for (const d of EK.doors || []) for (const k of d.rooms || []) { if (!kapiOda.has(k)) kapiOda.set(k, []); kapiOda.get(k).push(d); }
    const ayniYazi = new Map(); for (const r of rooms) if (r.drawnArea) { const k = r.drawnArea.toFixed(2); (ayniYazi.get(k) || ayniYazi.set(k, []).get(k)).push(r); }
    const GR = { areaIssues: new Map(), areaNeden: new Map(), areaYazi: new Map() }, yaz = (liste, r, metin) => { const k = bare(r.autoName) + '|' + r.drawnArea.toFixed(2) + '|' + r.area.toFixed(1) + '|' + metin.replace(/[\d.,]+/g, '#'), g = GR[liste].get(k); if (g) { g.n++; g.adlar.push(r.autoName); } else GR[liste].set(k, { n: 1, adlar: [r.autoName], r, metin }); };
    // bazı ülkelerde (Japonya, Şili, Arjantin) yazılı oda alanı duvarın ekseninden ölçülür: yazılar her odada iç yüz alanından yarım duvar payı kadar büyükse fark hata değildir
    const eksenPay = r => { if (!(r.drawnArea > r.area) || !(r.perim > 0)) return 0; return (Math.sqrt(r.perim * r.perim + 16 * (r.drawnArea - r.area)) - r.perim) / 8; };
    { const yz = rooms.filter(r => r.drawnArea && r.perim > 0 && !r.brutAlan), pay = yz.map(eksenPay), uy = pay.filter(d => d >= 0.03 && d <= 0.2), sr = uy.slice().sort((x, y) => x - y), o = sr[sr.length >> 1] || 0;
      if (uy.length >= Math.max(3, 0.75 * yz.length) && uy.filter(d => d > o * 0.5 && d < o * 1.7).length >= 0.6 * yz.length) out.alanEksen = o; }
    // yazı eski demeden önce: içinde başka bir mahal de yazıyorsa iki mahal tek oda okunmuştur, yandaki yazısız bölümle yazıyı tutuyorsa oda ikiye bölünmüştür
    const bolunme = (r, y) => {
      const T = (r.texts || []).filter(t => t && t.p && t.text), ad = T.filter(t => nameScore(t.text) >= 4), birim = T.filter(t => /^\s*m\s*(2|²|\^2)\s*$/i.test(t.text)), al = T.map(t => ({ t, v: areaTextValue(t.text) || (/^\s*\d{1,5}[.,]\d{1,2}\s*$/.test(t.text) && birim.some(b => Math.abs(b.p.y - t.p.y) < 0.1 && Math.abs(b.p.x - t.p.x) < 1.5) ? parseFloat(t.text.trim().replace(',', '.')) : null) })).filter(e => e.v >= 1.2), uz = (a, b) => Math.hypot(a.p.x - b.p.x, a.p.y - b.p.y);
      if (ad.length >= 2 && al.length >= 2) { const baska = o => rooms.some(q => q !== r && q.pts && q.area < r.area && q.bbox && o.p.x > q.bbox.x0 && o.p.x < q.bbox.x1 && o.p.y > q.bbox.y0 && o.p.y < q.bbox.y1 && inPoly(o.p, q.pts)), kim = e => ad.slice().sort((a, b) => uz(a, e.t) - uz(b, e.t))[0];
        const oz = al.filter(e => Math.abs(e.v - y) <= 0.005 * y)[0]; if (oz && !baska(oz.t)) { const n0 = kim(oz); for (const e of al) { if (e === oz || uz(e.t, oz.t) < 1 || baska(e.t)) continue; const n = kim(e); if (n === n0 || uz(n, e.t) > 1.5) continue;
          if (Math.abs(e.v - y) > 0.01 * y && r.area > y * 1.03) return `aynı mekânın içinde ${String(n.text).split('\n')[0].trim()} (${fmt(e.v)} m²) de yazıyor; aralarında çizilmiş duvar yok, iki mahal tek oda ölçüldü.`;
          if (Math.abs(e.v - y) <= 0.01 * y && bare(n.text) === bare(n0.text) && r.area > 1.5 * y) return `aynı ad ve alan iki kez yazılmış; aradaki bölme çizilmemiş, ikisi tek oda ölçüldü.`; } } }
      if (y > r.area * 1.03) { const k = rooms.find(q => q !== r && q.plan === r.plan && !q.drawnArea && !(q.texts || []).some(t => nameScore(t.text) >= 4) && !q.boslukTur && q.area > 0.3 && Math.abs(r.area + q.area - y) <= 0.03 * y && (kapiOda.get(r.key) || []).some(d => (d.rooms || []).includes(q.key))); if (k) return `yandaki yazısız bölümle (${fmt(k.area)} m²) birlikte yazıyı tutuyor; oda ikiye bölünmüş görünüyor.`; }
      return ''; };
    rooms.forEach(r => {
      if (!(r.drawnArea && Math.abs(r.drawnArea - (r.area - (r.nisPay || 0))) / r.area > 0.03)) return; // sonradan katılan niş yazılı alanda yoksa karşılaştırmaya girmez
      if (out.alanEksen) { const d = eksenPay(r); if (d >= 0.02 && d <= 0.22) { r.yaziNeden = { tur: 'eksen', fark: r.drawnArea - r.area }; r.areaVerdict = 'eksen'; yaz('areaNeden', r, 'yazı duvar ekseninden ölçülmüş; hesap odanın iç yüzünden.'); return; } }
      const y = r.drawnArea, f = y - r.area, D = r.dimChk, m2 = v => fmt(Math.abs(v)) + ' m²', tut = v => Math.abs(v - y) <= Math.max(0.012 * y, 0.03);
      const ek = []; if (r.brutAlan > r.area * 1.002) ek.push({ a: r.brutAlan - r.area, tur: 'korkuluk', c: 0 }); { const m = /üst üste binen ([\d.,]+) m²/.exec(r.note || ''); if (m) ek.push({ a: parseFloat(m[1].replace(',', '.')), tur: 'komsu', c: 1 }); }
      const esik = (kapiOda.get(r.key) || []).filter(d => d.w > 0.4 && d.w < 3).map(d => ({ a: d.esik && d.esik.length === 4 ? Math.abs(polyArea(d.esik)) : d.w * 0.1 })).filter(e => e.a > 0.02 && e.a < 1);
      const b = r.bbox || bbox(r.pts), esya = (EK.esya || []).filter(e => e.p.x > b.x0 - 0.3 && e.p.x < b.x1 + 0.3 && e.p.y > b.y0 - 0.3 && e.p.y < b.y1 + 0.3);
      const nd = Math.abs(f) <= 0.35 * y ? MEK.alanNedeni({ pts: r.pts, area: r.area, perim: r.perim, y, esik, esya, ek, siva: EK.siva }) : null;
      const olcu = D && D.ok.length ? [...new Set(D.ok.map(o => fmt(o.dim)))].slice(0, 4).join(', ') : '';
      const AD = { korkuluk: e => `korkuluğun altındaki bant (${m2(e.a)}) yazıya katılmış`, komsu: e => `yandaki bölümle ortak ${m2(e.a)} yazıda bu odaya da sayılmış`, esya: e => `${e.ad || 'eşya'} nişi (${m2(e.a)}) yazıya katılmamış`, esik: e => `kapı boşluğundaki eşik (${m2(e.a)}) yazıya katılmamış`, nis: e => `${m2(e.a)} niş yazıya katılmamış`, kolon: e => `köşedeki kolon ya da baca (${m2(e.a)}) yazıda düşülmemiş`, kolonlar: e => `köşelerdeki ${e.n} kolon ve baca (${m2(e.a)}) yazıda düşülmemiş`, kose: e => `odaya girmeyen ${m2(e.a)} köşe yazıya katılmış`, esikEk: e => `${e.n > 1 ? 'kapı eşikleri' : 'kapı eşiği'} (${m2(e.a)}) yazıya katılmış`, siva: e => `yazı sıvanın iç yüzünden alınmış (${m2(e.a)})` };
      if (nd && nd.tur === 'yuvarlama') { r.yaziNeden = nd; r.areaVerdict = 'yazı'; yaz('areaNeden', r, 'fark 5 dm² içinde, yazı yuvarlanmış.'); return; }
      const kopya = (ayniYazi.get(y.toFixed(2)) || []).filter(o => o !== r && bare(o.autoName) === bare(r.autoName) && Math.abs(o.area - r.area) > 0.012 * r.area), twin = kopya.find(o => Math.abs(o.area - y) / y <= 0.01);
      const basit = nd && nd.l && nd.l.every(e => e.tur !== 'nis' && e.tur !== 'kose' && e.tur !== 'siva');
      if (basit || (nd && !(D && D.ok.length >= 2 && !D.bad.length) && !twin)) { r.yaziNeden = nd; r.areaVerdict = 'yazı'; yaz('areaNeden', r, nd.l.map(e => AD[e.tur] ? AD[e.tur](e) : e.tur).join(', ') + '.'); return; }
      if (r.penAlti && Math.abs(r.area + r.penAlti - y) <= 0.03 * y) { r.yaziNeden = { tur: 'pencere', fark: f }; r.areaVerdict = 'yazı'; yaz('areaNeden', r, `pencerenin altındaki duvarın yeri (${m2(r.penAlti)}) yazıya katılmış.`); return; }
      if (r.brutAlan && y > r.area * 0.99 && y < r.brutAlan * 1.02) { r.yaziNeden = { tur: 'korkuluk', fark: f }; r.areaVerdict = 'yazı'; yaz('areaNeden', r, `korkuluğun altındaki bant yazıya katılmış (korkuluğun dışına kadar ${m2(r.brutAlan)}).`); return; }
      const bol = bolunme(r, y); if (bol) { r.areaVerdict = 'sınır'; r.bolunme = true; yaz('areaIssues', r, bol); return; }
      if (twin) { r.copiedFrom = twin.autoName; r.areaVerdict = 'yazı'; yaz('areaYazi', r, `aynı yazı ${twin.autoName} odasında da var ve orada tutuyor; kopyalanmış, burada güncellenmemiş.`); return; }
      if (D && D.ok.length && !D.bad.length) { r.areaVerdict = 'yazı'; yaz('areaYazi', r, `odanın içindeki ölçüler (${olcu} m) hesabı doğruluyor.`); return; }
      if (kopya.length >= 2) { r.areaVerdict = 'yazı'; yaz('areaYazi', r, `aynı ${fmt(y)} m² yazısı alanları birbirinden farklı ${kopya.length + 1} odada var; kopyalanmış görünüyor.`); return; }
      // odanın her kenarı çizilmiş duvara, kapıya ya da pencereye oturuyorsa sınır doğrudur: yazı eskidir
      const bosta = (r.openSegs || []).reduce((t, q) => t + (q.tur && !q.kom ? 0 : Math.hypot(q.b.x - q.a.x, q.b.y - q.a.y)), 0);
      if (!(D && D.bad.length) && EK.wq && bosta < 0.3) { r.areaVerdict = 'yazı'; if (Math.abs(f) <= 0.2) yaz('areaNeden', r, `oda kenarları çizilmiş duvarların üstünde; yazı ${m2(f)} kadar kaba.`); else yaz('areaYazi', r, 'odanın bütün kenarları çizilmiş duvara, kapıya ya da pencereye oturuyor; yazı eski görünüyor.'); return; }
      r.areaVerdict = D && D.bad.length ? 'sınır' : ''; yaz('areaIssues', r, D && D.bad.length ? 'ölçü çizgisi de oda kenarını tutmuyor; oda sınırı yanlış okunmuş olabilir.' : 'nedeni bulunamadı; 3 boyutluda ve planda bu odaya bakın.');
    });
    for (const k of Object.keys(GR)) out[k] = [...GR[k].values()].sort((p, q) => Math.abs(q.r.drawnArea - q.r.area) * q.n - Math.abs(p.r.drawnArea - p.r.area) * p.n).map(g => `${g.n > 1 ? sade(g.r.autoName) + ' (' + g.n + ' oda)' : g.r.autoName}: çizimde ${fmt(g.r.drawnArea)} m², hesaplanan ${fmt(g.r.area)} m²; ${g.metin}`);
    const okA = rooms.filter(r => r.drawnArea && Math.abs(r.drawnArea - (r.area - (r.nisPay || 0))) / r.area <= 0.03).length;
    const withA = rooms.filter(r => r.drawnArea).length;
    if (withA) out.summary.push(`Oda alanları: ${withA} odada alan yazısı var, ${okA} tanesi hesapla %3 içinde tutuyor.`);
    if (out.alanEksen) out.summary.push(`Bu çizimde oda alanları duvar ekseninden yazılmış: ${rooms.filter(r => r.yaziNeden && r.yaziNeden.tur === 'eksen').length} odada yazı, iç yüzden hesaplanan alandan yarım duvar payı kadar büyük. Metraj iç yüzden hesaplanır.`);
    // ölçü çizgileri: elle değiştirilmiş ölçü yazıları
    const dims = prims.filter(p => p.t === 'dim' && p.measure > 0 && p.text && /\d/.test(p.text) && !/<>/.test(p.text));
    const olcuFark = [];
    dims.forEach(d => {
      const v = parseFloat(String(d.text).replace(/\\[A-Za-z][^;]*;|[{}]/g, '').replace(',', '.'));
      if (!Number.isFinite(v)) return;
      // yazı cm ya da m olabilir: ölçüyle en yakın birimi seç
      const cands = [v, v / 100, v / 1000].map(x => Math.abs(x - d.measure));
      const diff = Math.min(...cands);
      if (diff > 0.02 && diff / d.measure > 0.005) {
        const pl = plans.find(q => d.p && d.p.x >= q.bbox.x0 - 5 && d.p.x <= q.bbox.x1 + 5 && d.p.y >= q.bbox.y0 - 5 && d.p.y <= q.bbox.y1 + 5);
        if (pl) olcuFark.push({ ad: pl.name, yazi: d.text, m: d.measure, oran: d.measure / [v, v / 100, v / 1000].sort((a, b) => Math.abs(a - d.measure) - Math.abs(b - d.measure))[0] });
      }
    });
    // aynı paftadaki farkların oranı hep aynıysa yazılar tek tek değiştirilmiş değildir: pafta başka ölçekte çizilmiş ya da birim yanlıştır, tek satırda söylenir
    for (const ad of new Set(olcuFark.map(o => o.ad))) { const L = olcuFark.filter(o => o.ad === ad).sort((a, b) => b.m - a.m), kalan = new Set(L);
      for (const o of L) { if (!kalan.has(o)) continue; const G = [...kalan].filter(q => Math.abs(q.oran / o.oran - 1) < 0.004 + 0.006 / q.m); if (G.length < 4) continue; G.forEach(q => kalan.delete(q)); out.dimIssues.push(`${ad}: ${G.length} ölçüde çizgi, yazının hep ${fmt(o.oran, 3)} katı (ör. "${o.yazi}" yazan yer ${fmt(o.m)} m). Yazılar değil, paftanın ölçeği ya da çizimin birimi farklı; Ayarlar'daki birimi kontrol edin.`); }
      for (const o of kalan) out.dimIssues.push(`${ad}: ölçü yazısı "${o.yazi}" ama çizgi ${fmt(o.m)} m ölçüyor.`); }
    return out;
  }

  // ---------------- metraj hesabı ----------------
  /**
   * settings: { H, doorH, winH, roles, rooms: {key:{name,h,off}}, itemMove: {} }
   * Dönüş: { rooms:[{key,name,h,rows:[{kalem,m2,mtul,m3,adet,doubt,why,group}]...}], outside:{rows}, totals:[...] }
   */

  // ---------------- duvar örgüsü: duvar katmanındaki paralel çizgi çiftleri ----------------
  const CONCRETE_RX = /KOLON|COLUMN|COLS|PERDE|BETONARME|(^|[^A-Z])BETON|S-COL|ISTINAT|WASH|TARAMA|HATCH/;
  function wallMaterial(layer) {
    const n = norm(layer);
    if (/GAZBETON|GAZ BETON|YTONG|AAC/.test(n)) return 'Gazbeton';
    if (/BIMS|BIMSBLOK|PERLIT/.test(n)) return 'Bims blok';
    if (/BRIKET/.test(n)) return 'Briket';
    if (/TUGLA|BRICK/.test(n)) return 'Tuğla';
    if (/ALCIPAN|ALCI PANEL|GYPSUM|BOLME/.test(n)) return 'Alçıpan bölme';
    return '';
  }
  /**
   * Duvar katmanlarındaki (beton dışı) paralel çizgi çiftlerinden duvar parçaları.
   * Kalınlık 7–45 cm arası; bir çizginin aynı yandaki en yakın eşi alınır (üçlü çizgide iki kez sayılmaz).
   * Dönen parça: { a, b (orta çizgi uçları), len, t (m, 0,5 cm'e yuvarlı), layer, plan }
   */
  function wallPieces(prims, roleOf, plans) {
    const segs = [];
    for (const p of prims) {
      if (roleOf(p.layer) !== 'wall' || p.t === 'text' || p.t === 'dim' || p.t === 'hatch' || p.t === 'circle') continue;
      if (CONCRETE_RX.test(norm(p.layer))) continue;
      const add = (a, b) => { const L = Math.hypot(b.x - a.x, b.y - a.y); if (L >= 0.05) segs.push({ a, b, L, ux: (b.x - a.x) / L, uy: (b.y - a.y) / L, layer: p.layer, cov: [[], []] }); };
      if (p.t === 'seg') add(p.a, p.b);
      else if (p.pts && p.pts.length > 1 && !p.r) { const a = p.pts; for (let i = 1; i < a.length; i++) add(a[i - 1], a[i]); if (p.closed && a.length > 2) add(a[a.length - 1], a[0]); }
      
    }
    // yöne göre kova (1°), kova içinde dik ofsete göre sırala
    const buckets = new Map();
    segs.forEach((s, i) => {
      // yönü sabitle: ters çizilmiş çizgi aynı yönde sayılsın. Dönüş sınırı 0°'ye değil az rastlanan bir açıya konur;
      // 0°'de olursa yuvarlama payı kadar aşağı eğik yatay çizgi ters döner, karşı yüzüyle eşleşmez ve duvar hiç sayılmaz.
      const DON = 0.1234; let ang = Math.atan2(s.uy, s.ux), ters = false; if (ang < -DON) { ang += Math.PI; ters = true; } else if (ang >= Math.PI - DON) { ang -= Math.PI; ters = true; }
      if (ters) { const t = s.a; s.a = s.b; s.b = t; s.ux = -s.ux; s.uy = -s.uy; }
      const k = ((Math.round(ang * 180 / Math.PI) % 180) + 180) % 180;
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(i);
    });
    const cand = [];
    const MAXT = 0.45, MINT = 0.07;
    buckets.forEach((idx, k) => {
      const near = idx.concat(buckets.get((k + 1) % 180) || [], buckets.get((k + 179) % 180) || []);
      const arr = near.map(i => segs[i]);
      // Aynı eksende izdüşüm aralıkları. Farklı normallerle hesaplanan
      // ofsetler, uzak koordinatlarda geçerli çiftleri aramadan eliyordu.
      const rad = k * Math.PI / 180, nx = -Math.sin(rad), ny = Math.cos(rad);
      const ref = segs[idx[0]].a;
      const izd = p => (p.x - ref.x) * nx + (p.y - ref.y) * ny;
      let maxSpan = 0;
      for (const r of arr) {
        const a = izd(r.a), b = izd(r.b);
        r.low = Math.min(a, b);
        r.high = Math.max(a, b);
        maxSpan = Math.max(maxSpan, r.high - r.low);
      }
      arr.sort((a, b) => a.low - b.low);
      for (const i of idx) {
        const s = segs[i];
        // d2, d1'den en çok 1 cm farklı olabilir. Kesin sınamalar aşağıda.
        const pay = MAXT + 0.010001, min = s.low - pay, max = s.high + pay;
        let lo = 0, hi = arr.length;
        while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m].low < min - maxSpan) lo = m + 1; else hi = m; }
        for (let j = lo; j < arr.length && arr[j].low <= max; j++) {
          if (arr[j].high < min) continue;
          const q = arr[j];
          if (q === s || Math.abs(s.ux * q.uy - s.uy * q.ux) > 0.012) continue;
          const d1 = (q.a.x - s.a.x) * -s.uy + (q.a.y - s.a.y) * s.ux, d2 = (q.b.x - s.a.x) * -s.uy + (q.b.y - s.a.y) * s.ux;
          if (Math.abs(d1 - d2) > 0.01 || d1 < MINT || d1 > MAXT) continue;
          const t1 = (q.a.x - s.a.x) * s.ux + (q.a.y - s.a.y) * s.uy, t2 = (q.b.x - s.a.x) * s.ux + (q.b.y - s.a.y) * s.uy;
          const o0 = Math.max(0, Math.min(t1, t2)), o1 = Math.min(s.L, Math.max(t1, t2));
          if (o1 - o0 < 0.05) continue;
          cand.push({ s, q, d: (d1 + d2) / 2, o0, o1 });
        }
      }
    });
    cand.sort((x, y) => x.d - y.d);
    const sub = (iv, list) => { // iv=[a,b] eksi list aralıkları
      let parts = [iv];
      for (const [c0, c1] of list) {
        const np = [];
        for (const [a, b] of parts) { if (c1 <= a || c0 >= b) np.push([a, b]); else { if (c0 > a) np.push([a, c0]); if (c1 < b) np.push([c1, b]); } }
        parts = np; if (!parts.length) break;
      }
      return parts.filter(([a, b]) => b - a >= 0.05);
    };
    const pieces = [];
    for (const c of cand) {
      const { s, q, d } = c;
      // s'nin sol yanı (+), q'nun sağ yanı (−); s parametresinden q parametresine geçiş
      const qT = t => { const x = s.a.x + s.ux * t, y = s.a.y + s.uy * t; return (x - q.a.x) * q.ux + (y - q.a.y) * q.uy; };
      const qCovInS = q.cov[1].map(([a, b]) => { const x = s.a.x + 0, tA = (q.a.x + q.ux * a - s.a.x) * s.ux + (q.a.y + q.uy * a - s.a.y) * s.uy, tB = (q.a.x + q.ux * b - s.a.x) * s.ux + (q.a.y + q.uy * b - s.a.y) * s.uy; return [Math.min(tA, tB), Math.max(tA, tB)]; });
      const parts = sub([c.o0, c.o1], s.cov[0].concat(qCovInS));
      for (const [a, b] of parts) {
        s.cov[0].push([a, b]);
        const qa = qT(a), qb = qT(b); q.cov[1].push([Math.min(qa, qb), Math.max(qa, qb)]);
        const nx = -s.uy * d / 2, ny = s.ux * d / 2;
        const A = { x: s.a.x + s.ux * a + nx, y: s.a.y + s.uy * a + ny }, B = { x: s.a.x + s.ux * b + nx, y: s.a.y + s.uy * b + ny };
        pieces.push({ a: A, b: B, len: b - a, t: Math.round(d * 200) / 200, layer: s.layer === q.layer ? s.layer : s.layer + ' / ' + q.layer, mat: wallMaterial(s.layer) || wallMaterial(q.layer) });
      }
    }
    // aynı orta çizgide üst üste binen parçalar (aynı duvar iki katmanda çizilmiş) bir kez sayılır
    pieces.sort((x, y) => y.len - x.len);
    const lines = [];
    const kept = [];
    for (const pc of pieces) {
      const ux = (pc.b.x - pc.a.x) / pc.len, uy = (pc.b.y - pc.a.y) / pc.len, off = -pc.a.x * uy + pc.a.y * ux;
      const ln = lines.find(l => Math.abs(l.ux * uy - l.uy * ux) < 0.012 && Math.abs(l.off - (-pc.a.x * l.uy + pc.a.y * l.ux)) < Math.max(0.03, Math.min(l.t, pc.t) / 3));
      const ta = (pc.a.x * (ln ? ln.ux : ux) + pc.a.y * (ln ? ln.uy : uy)), tb = (pc.b.x * (ln ? ln.ux : ux) + pc.b.y * (ln ? ln.uy : uy));
      const iv = [Math.min(ta, tb), Math.max(ta, tb)];
      if (!ln) { lines.push({ ux, uy, off, t: pc.t, cov: [iv] }); kept.push(pc); continue; }
      const parts = sub(iv, ln.cov);
      const tot = parts.reduce((a, [x, y]) => a + y - x, 0);
      if (tot < 0.05) continue;
      ln.cov.push(iv);
      if (tot < pc.len - 0.01) { pc.lenFull = pc.len; pc.len = tot; pc.part = true; }
      kept.push(pc);
    }
    pieces.length = 0; kept.forEach(pc => pieces.push(pc));
    // köşe: iki duvarın orta çizgileri köşede yarım kalınlık kısa kalır; dik birleşen uçları kesişime uzat
    const ends = [];
    pieces.forEach(pc => { ends.push({ pc, e: 'a' }, { pc, e: 'b' }); });
    const grid = new Map(), G = 0.5, gk = (x, y) => Math.floor(x / G) + ',' + Math.floor(y / G);
    ends.forEach(o => { const p = o.pc[o.e], k = gk(p.x, p.y); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(o); });
    const done = new Set();
    for (const o of ends) {
      if (done.has(o)) continue;
      const p = o.pc[o.e], gx = Math.floor(p.x / G), gy = Math.floor(p.y / G);
      let best = null;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of grid.get((gx + i) + ',' + (gy + j)) || []) {
        if (q.pc === o.pc || done.has(q)) continue;
        const P = q.pc[q.e], d = Math.hypot(P.x - p.x, P.y - p.y);
        if (d > Math.max(o.pc.t, q.pc.t) * 0.8) continue;
        const u1x = (o.pc.b.x - o.pc.a.x) / o.pc.len, u1y = (o.pc.b.y - o.pc.a.y) / o.pc.len, u2x = (q.pc.b.x - q.pc.a.x) / q.pc.len, u2y = (q.pc.b.y - q.pc.a.y) / q.pc.len;
        if (Math.abs(u1x * u2x + u1y * u2y) > 0.2) continue;
        if (!best || d < best.d) best = { q, d, u1x, u1y, u2x, u2y };
      }
      if (!best) continue;
      const { q, u1x, u1y, u2x, u2y } = best, P = q.pc[q.e];
      const den = u1x * u2y - u1y * u2x;
      if (Math.abs(den) < 1e-6) continue;
      const s1 = ((P.x - p.x) * u2y - (P.y - p.y) * u2x) / den, s2 = ((P.x - p.x) * u1y - (P.y - p.y) * u1x) / den;
      const X = { x: p.x + u1x * s1, y: p.y + u1y * s1 };
      const e1 = Math.hypot(X.x - p.x, X.y - p.y), e2 = Math.hypot(X.x - P.x, X.y - P.y);
      // yalnız dışa doğru uzatma (parçayı kısaltma yok), en çok kalınlık kadar
      const out1 = o.e === 'b' ? s1 > 0 : s1 < 0, out2 = q.e === 'b' ? s2 > 0 : s2 < 0;
      if (!out1 || !out2 || e1 > o.pc.t || e2 > q.pc.t) continue;
      o.pc[o.e] = X; o.pc.len += e1; q.pc[q.e] = { x: X.x, y: X.y }; q.pc.len += e2;
      done.add(o); done.add(q);
    }
    // pafta (kat planı) ataması
    pieces.forEach(pc => {
      const m = { x: (pc.a.x + pc.b.x) / 2, y: (pc.a.y + pc.b.y) / 2 };
      const pl = (plans || []).find(p => m.x >= p.bbox.x0 - 1 && m.x <= p.bbox.x1 + 1 && m.y >= p.bbox.y0 - 1 && m.y <= p.bbox.y1 + 1);
      pc.plan = pl ? pl.id : null;
    });
    return pieces;
  }
  /** Bir açıklığı en yakın duvar parçasına bağla: duvar çizgisi açıklıktan geçiyor mu (covered) yoksa kesik mi. */
  function openingOnWall(o, pieces, maxD) {
    let best = null;
    for (const pc of pieces) {
      const dx = pc.b.x - pc.a.x, dy = pc.b.y - pc.a.y, L = pc.len || 1e-9, ux = dx / L, uy = dy / L;
      const t = (o.mid.x - pc.a.x) * ux + (o.mid.y - pc.a.y) * uy;
      const perp = Math.abs((o.mid.x - pc.a.x) * -uy + (o.mid.y - pc.a.y) * ux);
      if (perp > maxD) continue;
      const out = t < 0 ? -t : t > L ? t - L : 0; // parçanın ucundan dışarı taşma
      if (out > o.w / 2 + 0.3) continue;
      const score = perp + out * 2;
      if (!best || score < best.score) best = { pc, score, perp, covered: out === 0 && perp <= pc.t / 2 + 0.06 };
    }
    return best;
  }


  /**
   * İki yanı kolon olan boşluk: üstündeki ve altındaki duvar vardır ama yakınında duvar çizgisi yoktur, bu yüzden hiçbir duvara bağlanmaz.
   * Kolonun öbür yanında aynı doğrultuda süren duvarın kalınlığını alır (o.uzakDuvar). Yüksekliği bilinmeyen vitrin ve geçişler ile asansör kapıları dışarıda kalır.
   */
  function uzakDuvarlar(doors, windows, walls, rooms) {
    const by = new Map(rooms.map(r => [r.key, r])), UC = 1.6, DIK = 0.45; let n = 0;
    for (const [L, kapi] of [[doors, true], [windows, false]]) for (const o of L) { delete o.uzakDuvar; if ((o.wall >= 0 && walls[o.wall]) || !o.mid || !(o.w > 0) || /asans/i.test(o.src || '') || o.asansor) continue; if (!(o.h > 0) && (!kapi || o.gecis || o.src === 'boşluk')) continue;
      const R = (o.rooms || []).map(k => by.get(k)).filter(Boolean); if (!R.length) continue; let u = null, m = o.mid;
      if (o.esik && o.esik.length >= 4) { const a = o.esik[0], b = o.esik[1], l = Math.hypot(b.x - a.x, b.y - a.y); if (l > 1e-6) { u = { x: (b.x - a.x) / l, y: (b.y - a.y) / l }; m = { x: o.esik.reduce((t, p) => t + p.x, 0) / o.esik.length, y: o.esik.reduce((t, p) => t + p.y, 0) / o.esik.length }; } }
      if (!u) { let d0 = 0.6; for (const r of R) for (let i = 0; i < r.pts.length; i++) { const a = r.pts[i], b = r.pts[(i + 1) % r.pts.length], l = Math.hypot(b.x - a.x, b.y - a.y); if (l < 0.5 * o.w) continue; const d = distSeg(m, a, b); if (d < d0) { d0 = d; u = { x: (b.x - a.x) / l, y: (b.y - a.y) / l }; } } }
      if (!u) continue; const pl = R[0].plan; let en = null;
      for (let i = 0; i < walls.length; i++) { const w = walls[i]; if (pl && w.plan && w.plan !== pl || !(w.len > 0.3) || w.t < 0.075 || w.t > 0.41) continue; const dx = w.b.x - w.a.x, dy = w.b.y - w.a.y, l = Math.hypot(dx, dy) || 1e-9; if (Math.abs(dx * u.y - dy * u.x) > 0.035 * l) continue;
        const dik = Math.abs(-((w.a.x + w.b.x) / 2 - m.x) * u.y + ((w.a.y + w.b.y) / 2 - m.y) * u.x); if (dik > DIK) continue; const s0 = (w.a.x - m.x) * u.x + (w.a.y - m.y) * u.y, s1 = (w.b.x - m.x) * u.x + (w.b.y - m.y) * u.y, ara = Math.max(Math.min(s0, s1), -Math.max(s0, s1), 0) - o.w / 2; if (ara > UC) continue;
        const puan = Math.max(0, ara) + 2 * dik; if (!en || puan < en.puan) en = { i, puan }; }
      if (en) { o.uzakDuvar = en.i; n++; } }
    return n;
  }

  /** Duvar örgüsü: kat planı ve kalınlık başına uzunluk, brüt alan, boşluk düzeltmesi, net alan. */
  // Dış cephe çevresi: oda poligonlarını ızgaraya dök, kapat (dilate+fill+erode), dış sınırı izle.
  /** Mutfak mı: adında MUTFAK olan (dolabı, ofisi değil) ya da çizimdeki eşyadan mutfak olduğu anlaşılan oda */
  const mutfakMi = r => { const n = norm(r.autoName || ''); return /MUTFAK|MUTFAG/.test(n) ? !/DOLAP|DOLAB|OFIS|DEPO/.test(n) : !!r.tahmin && r.tahmin.tur === 'mutfak'; };
  /** Yanında "cam giydirme cephe" yazan pencere yerden başlar, denizliği yoktur. Yüksekliği yazılmamışsa aynı yazıyı taşıyan pencerelerin görünüşten okunan yüksekliği, o da yoksa oda yüksekliğidir. */
  function giydirme(windows, texts) {
    const T = (texts || []).filter(GIYDIRME); if (!T.length || !windows.length) return 0;
    const L = []; for (const w of windows) { if (!w.mid || w.camYuz) continue; const u = Math.min(...T.map(t => Math.hypot(t.p.x - w.mid.x, t.p.y - w.mid.y))); if (w.giydirme || u <= Math.max(1.3, w.w / 2 + 0.6)) L.push(w); }
    if (L.length < 2) return 0; // aynı cephe çizgisinde, aynı ende olan yazısız pencere de o sistemin parçasıdır
    for (const w of windows) { if (!w.mid || w.camYuz || L.includes(w)) continue; if (L.some(q => Math.abs(q.w - w.w) < 0.03 && ((Math.abs(q.mid.x - w.mid.x) < 0.3 && Math.abs(q.mid.y - w.mid.y) < 12) || (Math.abs(q.mid.y - w.mid.y) < 0.3 && Math.abs(q.mid.x - w.mid.x) < 12)))) L.push(w); }
    const say = new Map(); for (const w of L) { const h = w.h || 0; if (h >= 2.2 && !(w.sill > 0.3)) { const k = h.toFixed(2); say.set(k, (say.get(k) || 0) + 1); } } const en = [...say].sort((a, b) => b[1] - a[1])[0];
    for (const w of L) { w.giydirme = true; if (!w.h) { if (en) { w.h = +en[0]; w.hKaynak = 'giydirme cephe yazısı, görünüşteki yükseklik'; } else w.icBolme = true; w.sill = 0; } else if (w.h >= 2.2 && !(w.sill > 0)) w.sill = 0; }
    return L.length;
  }
  /** Rüzgarlığın çevresinde kalan boş çentik giriş sahanlığının döşemesidir. Çentik, ardışık dört köşenin çevirdiği dikdörtgendir; rüzgarlığın iki yanında 40 cm'den geniş kalan yer sahanlığa katılır (dar kalan yer duvardır). */
  function girisSar(P, Z, oteki) {
    const n = P.length, u2 = (a, b) => Math.hypot(b.x - a.x, b.y - a.y), yon = polyArea(P) > 0 ? 1 : -1, zc = { x: Z.reduce((t, p) => t + p.x, 0) / Z.length, y: Z.reduce((t, p) => t + p.y, 0) / Z.length };
    for (let i = 0; i < n; i++) { const A = P[i], B = P[(i + 1) % n], C = P[(i + 2) % n], D = P[(i + 3) % n], ab = u2(A, B), bc = u2(B, C), cd = u2(C, D); if (n < 6 || ab < 0.5 || bc < 1 || cd < 0.5) continue;
      const ux = (C.x - B.x) / bc, uy = (C.y - B.y) / bc, U = p => (p.x - B.x) * ux + (p.y - B.y) * uy, V = p => ((p.x - B.x) * -uy + (p.y - B.y) * ux) * -yon; if (Math.abs(U(A)) > 0.05 || Math.abs(U(D) - bc) > 0.05 || V(A) < 0.5 || V(D) < 0.5) continue; // iki kol da dibe dik ve aynı yana
      const zu = Z.map(U), zv = Z.map(V), u0 = Math.min(...zu), u1 = Math.max(...zu), v0 = Math.min(...zv), v1 = Math.max(...zv), der = Math.min(V(A), V(D)), cu = U(zc), cv = V(zc); if (!(cu > 0 && cu < bc && cv > 0 && cv < der + 0.3) || u0 < -0.05 || u1 > bc + 0.05 || Math.abs(v0) > 0.35 || v1 < der - 0.35) continue;
      if (Math.abs(polyArea(Z)) < 0.9 * (u1 - u0) * (v1 - v0)) continue; const T = 0.05, s0 = u0 - T, s1 = bc - u1 - T, X = (u, v) => ({ x: B.x + ux * u - uy * v * -yon, y: B.y + uy * u + ux * v * -yon }), dolu = (a, b) => (oteki || []).some(q => { for (const f of [0.25, 0.5, 0.75]) if (inPoly(X(a + (b - a) / 2, der * f), q)) return true; return false; });
      const sol = s0 >= 0.4 && s0 <= 2 && !dolu(0, s0), sag = s1 >= 0.4 && s1 <= 2 && !dolu(bc - s1, bc); if (!sol && !sag) continue;
      const N = []; for (let k = 0; k < n - 2; k++) N.push(P[(i + 3 + k) % n]); // D … A
      if (sol) N.push(X(u0 - T, V(A)), X(u0 - T, 0)); else N.push(B); if (sag) N.push(X(u1 + T, 0), X(u1 + T, V(D))); else N.push(C); return N; }
    return null;
  }
  /** Rüzgarlığın duvarı çoğunlukla camdır: kenarı boyunca doğrama çizgisi gidiyor, duvar çizgisi yoksa kapıların dışında kalan parça yerden tavana camdır. */
  const GIYDIRME = t => t.p && String(t.text || '').length < 120 && /GIYDIRME CEPHE|CURTAIN WALL|MURO CORTINA|FACHADA LIGERA/.test(norm(String(t.text || '')).replace(/\s+/g, ' '));
  function ruzgarlikCam(rooms, doors, windows, prims, rol, texts) {
    const out = [], ruzMu = r => /RUZGARLIK|VESTIBUL/.test(norm(r.autoName || '')), T = (texts || []).filter(GIYDIRME), yaziY = (a, c) => T.some(t => distSeg(t.p, a, c) < 1.5);
    // öbür odalarda yalnız yanında "cam giydirme cephe" yazan, dışarı bakan kenar
    const R = rooms.filter(r => r.pts && r.pts.length >= 3 && r.disTur !== 'giris' && !r.boslukTur && !(r.tahmin && r.tahmin.tur === 'balkon') && !/BALKON|TERAS|ASANSOR|SAFT/.test(norm(r.autoName || '')) && (ruzMu(r) ? r.pts.length <= 40 : T.length > 0 && r.pts.length <= 120 && r.pts.some((a, i) => { const c = r.pts[(i + 1) % r.pts.length]; return Math.hypot(c.x - a.x, c.y - a.y) >= 0.8 && yaziY(a, c); }))); if (!R.length) return out;
    for (const r of R) { const ruz = ruzMu(r), b = r.bbox || bbox(r.pts), C = [], W = []; for (const p of prims) { if (p.t !== 'seg' && p.t !== 'poly') continue; const ro = rol(p.layer), cam = ro === 'window' || /(^|[^A-Z])(CAM|PENCERE|DOGRAMA|CEPHE|GIYDIRME|GLASS|GLAZ\w*|CURTAIN)([^A-Z]|$)/.test(norm(p.layer)); if (!cam && ro !== 'wall' && ro !== 'column') continue; const P = p.t === 'seg' ? [p.a, p.b] : p.closed ? p.pts.concat([p.pts[0]]) : p.pts; for (let i = 0; i + 1 < P.length; i++) { const a = P[i], c = P[i + 1]; if (Math.max(a.x, c.x) < b.x0 - 0.4 || Math.min(a.x, c.x) > b.x1 + 0.4 || Math.max(a.y, c.y) < b.y0 - 0.4 || Math.min(a.y, c.y) > b.y1 + 0.4) continue; (cam ? C : W).push([a, c]); } }
      if (!C.length) continue; const yon = polyArea(r.pts) > 0 ? 1 : -1, n = r.pts.length;
      for (let i = 0; i < n; i++) { const a = r.pts[i], c = r.pts[(i + 1) % n], L = Math.hypot(c.x - a.x, c.y - a.y); if (L < 0.4 || (!ruz && (L < 0.8 || !yaziY(a, c)))) continue; const ux = (c.x - a.x) / L, uy = (c.y - a.y) / L, nx = uy * yon, ny = -ux * yon; if (!ruz && [0.3, 0.5].some(d => { const z = { x: (a.x + c.x) / 2 + nx * d, y: (a.y + c.y) / 2 + ny * d }; return rooms.some(q => q !== r && q.disTur !== 'giris' && q.pts && inPoly(z, q.pts)); })) continue; const N = Math.max(1, Math.round(L / 0.05)), es = (S, d0, d1) => { const m = new Uint8Array(N); for (const [p, q] of S) { const l = Math.hypot(q.x - p.x, q.y - p.y); if (l < 0.05 || Math.abs((q.x - p.x) * ux + (q.y - p.y) * uy) / l < 0.98) continue; const d = ((p.x + q.x) / 2 - a.x) * nx + ((p.y + q.y) / 2 - a.y) * ny; if (d < d0 || d > d1) continue; const s = [(p.x - a.x) * ux + (p.y - a.y) * uy, (q.x - a.x) * ux + (q.y - a.y) * uy].sort((x, y) => x - y); for (let k = Math.max(0, Math.floor(s[0] / L * N)); k < Math.min(N, Math.ceil(s[1] / L * N)); k++) m[k] = 1; } return m; };
        // yazısının durduğu yerde kalmış kapı, doğramanın iki dikmesi arasındaki kendi boşluğuna oturur
        const K = []; for (const [p, q] of C) { const l = Math.hypot(q.x - p.x, q.y - p.y); if (l < 0.02 || l > 0.3 || Math.abs((q.x - p.x) * nx + (q.y - p.y) * ny) / l < 0.98) continue; const m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, d = (m.x - a.x) * nx + (m.y - a.y) * ny, u = (m.x - a.x) * ux + (m.y - a.y) * uy; if (Math.abs(d) < 0.3 && u > -0.05 && u < L + 0.05) K.push(u); }
        for (const d of doors) { if (!d.mid || d.src !== 'etiket' || !(d.rooms || []).includes(r.key)) continue; const e = (d.mid.x - a.x) * nx + (d.mid.y - a.y) * ny, u = (d.mid.x - a.x) * ux + (d.mid.y - a.y) * uy; if (Math.abs(e) > 0.4) continue; let en = null; for (const p of K) for (const q of K) { if (q <= p || Math.abs(q - p - d.w) > 0.06) continue; const f = Math.abs((p + q) / 2 - L / 2) + 0.2 * Math.abs((p + q) / 2 - u); if (Math.abs((p + q) / 2 - u) < 1 && (!en || f < en.f)) en = { f, u: (p + q) / 2 }; } if (ruz) d.camKapi = true; if (en) d.mid = { x: d.mid.x + ux * (en.u - u), y: d.mid.y + uy * (en.u - u) }; }
        const cm = es(C, -0.32, 0.25), wm = es(W, -0.05, 0.35), dm = new Uint8Array(N); for (const d of doors.concat(windows)) { if (!d.mid) continue; const e = Math.abs((d.mid.x - a.x) * nx + (d.mid.y - a.y) * ny), s = (d.mid.x - a.x) * ux + (d.mid.y - a.y) * uy; if (e > 0.4) continue; for (let k = 0; k < N; k++) if (Math.abs((k + 0.5) / N * L - s) < d.w / 2 + 0.02) dm[k] = 1; }
        let s = -1; for (let k = 0; k <= N; k++) { const bos = k < N && !dm[k]; if (bos && s < 0) s = k; if (bos || s < 0) continue; const e = k, w = (e - s) / N * L; let cn = 0, wn = 0; for (let q = s; q < e; q++) { cn += cm[q]; wn += wm[q]; } const s0 = s; s = -1; if (w < (ruz ? 0.3 : 0.8) || cn < 0.75 * (e - s0) || wn > 0.3 * (e - s0)) continue; const t = (s0 + e) / 2 / N * L; out.push({ w: +w.toFixed(3), mid: { x: a.x + ux * t + nx * 0.03, y: a.y + uy * t + ny * 0.03 }, layer: 'cam', src: 'cam cephe', tahmin: true, rooms: [r.key].concat((() => { const z = { x: a.x + ux * t + nx * 0.3, y: a.y + uy * t + ny * 0.3 }, o = rooms.find(q => q !== r && q.disTur !== 'giris' && q.pts && inPoly(z, q.pts)); return o ? [o.key] : []; })()), sill: 0, ...(ruz ? { icBolme: true, camYuz: true } : { giydirme: true }) }); } }
    }
    return out;
  }
  /** Yaylı kapının kapalı duran kanadı: [menteşe, kilit yanı]. Açık kanadın hangi uçta olduğu bilinmiyorsa null */
  function kapaliKanat(d, rooms, yaylar) { if (!d.c || !d.s || !d.e || d.kanat2) return null; const h = (p, q) => Math.hypot(p.x - q.x, p.y - q.y), rd = h(d.c, d.s);
    // iki kanadın kapalı uçları ortada buluşur (100 + 50): en kesin kanıt odur
    for (const y of yaylar || []) { const D = h(y.c, d.c); if (D < 0.3 || Math.abs(D - rd - y.r) > 0.16) continue; for (const q of [d.s, d.e]) { const g = Math.abs(h(q, y.c) - y.r); if (g < 0.12 && Math.abs(h(d.c, q) + h(q, y.c) - D) < 0.06) return Object.assign([d.c, q], { cift: true }); } }
    const uz = q => Math.min(...(d.rooms || []).map(k => { const r = (rooms || []).find(r => r.key === k); return r && r.pts ? Math.max(distToBoundary({ x: (d.c.x + q.x) / 2, y: (d.c.y + q.y) / 2 }, r.pts), distToBoundary({ x: d.c.x * 0.2 + q.x * 0.8, y: d.c.y * 0.2 + q.y * 0.8 }, r.pts)) : 9; })), us = uz(d.s), ue = uz(d.e);
    if (us < 0.2 && ue > 0.28) return [d.c, d.s]; if (ue < 0.2 && us > 0.28) return [d.c, d.e]; /* oda sınırında duran uç kapalı uçtur: kapalı kanadın yerinde cam çizgisi de varsa açık kanat yanlış seçilebiliyor */
    return d.leafEnd === 's' || d.leafEnd === 'e' ? [d.c, d.leafEnd === 's' ? d.e : d.s] : null; }
  /** Dükkân vitrini, kapının yanındaki sabit cam, yazısı olmayan cephe camı: oda kenarının o parçasında pencere katmanının çizgisi gidiyor, duvarın hiçbir yüzü çizilmemiş ve başka bir açıklık da okunmamışsa orası camdır.
   *  Kapıya bitişikse kapı boyundadır; dışarı bakan dükkân camı yerden tavanadır; ötekilerin boyu varsayılan pencere boyudur. windows'a ekler, eklenenleri döndürür */
  const kanatYay = prims => prims.filter(p => p.t === 'arc' && p.c && p.r > 0.3 && p.r < 1.5 && Math.abs(p.sweep || 0) > 1.1 && Math.abs(p.sweep || 0) < 2);
  function camKenari(rooms, doors, windows, prims, rol, olculer, thr, texts) {
    const esik = new Map(); for (const t of thr || []) if (t.door && t.quad && t.quad.length >= 4) esik.set(t.door, t);
    const yeri = d => { const t = esik.get(d), K0 = kapaliKanat(d, rooms, yaylar); let P = null; if (K0 && K0.cift) P = K0; else if (t) { const q = t.quad, m = k => ({ x: (q[k].x + q[(k + 1) % 4].x) / 2, y: (q[k].y + q[(k + 1) % 4].y) / 2 }), u = Math.hypot(m(0).x - m(2).x, m(0).y - m(2).y), v = Math.hypot(m(1).x - m(3).x, m(1).y - m(3).y); P = u > v ? [m(0), m(2)] : [m(1), m(3)]; } else P = K0; if (!P) return d.mid; const l = Math.hypot(P[1].x - P[0].x, P[1].y - P[0].y) || 1; return yerler.get(d) || (yerler.set(d, { x: (P[0].x + P[1].x) / 2, y: (P[0].y + P[1].y) / 2, ux: (P[1].x - P[0].x) / l, uy: (P[1].y - P[0].y) / l }), yerler.get(d)); }, yerler = new Map(), yaylar = kanatYay(prims);
    const out = [], vit = new Set(), H = 2, C = new Map(), W = new Map(), koy = (M, a, c) => { const n = Math.max(1, Math.ceil(Math.hypot(c.x - a.x, c.y - a.y) / 0.9)); let son = ''; const s = [a, c]; for (let k = 0; k <= n; k++) { const q = Math.floor((a.x + (c.x - a.x) * k / n) / H) + ',' + Math.floor((a.y + (c.y - a.y) * k / n) / H); if (q === son) continue; son = q; if (!M.has(q)) M.set(q, []); const L = M.get(q); if (L[L.length - 1] !== s) L.push(s); } };
    for (const p of prims) { if ((p.t !== 'seg' && p.t !== 'poly') || isFurniture(p)) continue; const ro = rol(p.layer); if (ro !== 'window' && ro !== 'wall' && ro !== 'column') continue; const P = p.t === 'seg' ? [p.a, p.b] : p.closed ? p.pts.concat([p.pts[0]]) : p.pts; for (let i = 0; i + 1 < P.length; i++) koy(ro === 'window' ? C : W, P[i], P[i + 1]); }
    if (!C.size) return out;
    const topla = (M, a, c) => { const o = new Set(), n = Math.max(1, Math.ceil(Math.hypot(c.x - a.x, c.y - a.y) / H)); for (let k = 0; k <= n; k++) { const x = Math.floor((a.x + (c.x - a.x) * k / n) / H), y = Math.floor((a.y + (c.y - a.y) * k / n) / H); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const s of M.get((x + i) + ',' + (y + j)) || []) o.add(s); } return [...o]; };
    const balkonMu = q => (q.tahmin && q.tahmin.tur === 'balkon') || /BALKON|TERAS|VERANDA|LOGIA/.test(norm(q.autoName || '')), dukkan = q => /DUKKAN|MAGAZA|MARKET|LOKANTA|RESTORAN|KAFE|CAFE|FIRIN|BUFE|ECZANE|SHOWROOM|(^|[^A-Z])SHOP|STORE([^A-Z]|$)|LOCAL COMERCIAL/.test(norm(q.autoName || '')), odaN = z => rooms.find(q => q.pts && q.bbox && z.x > q.bbox.x0 && z.x < q.bbox.x1 && z.y > q.bbox.y0 && z.y < q.bbox.y1 && inPoly(z, q.pts)), acik = doors.concat(windows).filter(d => d.mid), ag = new Map(); acik.forEach(d => { const q = Math.floor(d.mid.x / 5) + ',' + Math.floor(d.mid.y / 5); if (!ag.has(q)) ag.set(q, []); ag.get(q).push(d); });
    for (const r of rooms) { if (!r.pts || r.pts.length < 3 || r.disTur === 'giris' || r.boslukTur || r.vitrin || balkonMu(r) || /ASANSOR|SAFT/.test(norm(r.autoName || ''))) continue; const yon = polyArea(r.pts) > 0 ? 1 : -1, n = r.pts.length;
      for (let i = 0; i < n; i++) { const a = r.pts[i], c = r.pts[(i + 1) % n], L = Math.hypot(c.x - a.x, c.y - a.y); if (L < 0.35) continue; const Cy = topla(C, a, c); if (!Cy.length) continue; const ux = (c.x - a.x) / L, uy = (c.y - a.y) / L, nx = uy * yon, ny = -ux * yon, N = Math.max(1, Math.round(L / 0.05));
        const es = (S, d0, d1) => { const m = new Uint8Array(N); for (const [p, q] of S) { const l = Math.hypot(q.x - p.x, q.y - p.y); if (l < 0.05 || Math.abs((q.x - p.x) * ux + (q.y - p.y) * uy) / l < 0.98) continue; const d = ((p.x + q.x) / 2 - a.x) * nx + ((p.y + q.y) / 2 - a.y) * ny; if (d < d0 || d > d1) continue; const s = [(p.x - a.x) * ux + (p.y - a.y) * uy, (q.x - a.x) * ux + (q.y - a.y) * uy].sort((x, y) => x - y); for (let k = Math.max(0, Math.floor(s[0] / L * N)); k < Math.min(N, Math.ceil(s[1] / L * N)); k++) m[k] = 1; } return m; };
        const cm = es(Cy, -0.04, 0.32), Wy = topla(W, a, c), wm = es(Wy, -0.06, 0.36); { const uzak = es(Cy, 0.32, 0.6); if (uzak.some(v => v)) { const wu = es(Wy, -0.06, 0.64); for (let k = 0; k < N; k++) if (!cm[k] && uzak[k] && !wu[k]) cm[k] = 1; } } /* kolonun iç yüzünden geçen oda sınırı camdan yarım metre içeride kalabilir */ if (!cm.some(v => v)) continue; const dm = new Uint8Array(N), KP = [];
        for (let x = Math.floor((Math.min(a.x, c.x) - 4) / 5); x <= Math.floor((Math.max(a.x, c.x) + 4) / 5); x++) for (let y = Math.floor((Math.min(a.y, c.y) - 4) / 5); y <= Math.floor((Math.max(a.y, c.y) + 4) / 5); y++) for (const d of ag.get(x + ',' + y) || []) { let e = Math.abs((d.mid.x - a.x) * nx + (d.mid.y - a.y) * ny), s = (d.mid.x - a.x) * ux + (d.mid.y - a.y) * uy; if (e > 0.7) continue; { const z = yeri(d); if (z !== d.mid) { e = Math.abs((z.x - a.x) * nx + (z.y - a.y) * ny); s = (z.x - a.x) * ux + (z.y - a.y) * uy; if (Math.abs(z.ux * ux + z.uy * uy) < 0.7) continue; } } /* yaylı kapının orta noktası kanadın taradığı yerdedir; boşluk eşiktedir */ if (e > 0.5) continue; if (doors.includes(d) && !d.gecis) KP.push([s - d.w / 2, s + d.w / 2, d]); for (let k = Math.max(0, Math.floor((s - d.w / 2 - 0.04) / L * N)); k < Math.min(N, Math.ceil((s + d.w / 2 + 0.04) / L * N)); k++) dm[k] = 1; }
        let s = -1; for (let k = 0; k <= N; k++) { const ok = k < N && cm[k] && !wm[k] && !dm[k]; if (ok) { if (s < 0) s = k; continue; } if (s < 0) continue; const s0 = s; s = -1; const w = (k - s0) / N * L; if (w < 0.35) continue; const t = (s0 + k) / 2 / N * L, mid = { x: a.x + ux * t + nx * 0.03, y: a.y + uy * t + ny * 0.03 }, o = [0.2, 0.32, 0.45].map(d => odaN({ x: a.x + ux * t + nx * d, y: a.y + uy * t + ny * d })).find(q => q && q !== r) || null; if (doors.some(d => { const P = d.mid && Math.hypot(d.mid.x - mid.x, d.mid.y - mid.y) < 1.6 && w < d.w + 0.1 ? kapaliKanat(d, rooms, yaylar) : null, u = P && (P[1] === d.s ? d.e : d.s); return u && distSeg(mid, d.c, u) < 0.12 && Math.abs((u.x - d.c.x) * ux + (u.y - d.c.y) * uy) > 0.9 * Math.hypot(u.x - d.c.x, u.y - d.c.y); })) continue; /* camlı kapının açık duran kanadı pencere değildir */ if (acik.some(d => { const z = yeri(d); return Math.hypot(z.x - mid.x, z.y - mid.y) < 0.3; })) continue;
          const kp = KP.find(q => Math.abs(q[1] - (t - w / 2)) < 0.3 || Math.abs(q[0] - (t + w / 2)) < 0.3), q = { w: +w.toFixed(3), mid, layer: 'cam', src: 'cam kenar', tahmin: true, rooms: [r.key].concat(o ? [o.key] : []) }, dis = !o || o.disTur === 'giris' || balkonMu(o);
          if (dis && dukkan(r)) { q.sill = 0; q.giydirme = q.icBolme = true; vit.add(r.key); } else if (kp) { q.sill = 0; q.hVars = kp[2].h || 2.1; q.kapiYani = true; } else if (o && o.boslukTur && w <= 0.6) q.hVars = 0.5; else if (!dis && w >= 2.4) { q.sill = 0; q.icBolme = true; }
          if (!q.giydirme) { const y = (olculer || []).filter(z => Math.abs(z.w - w) < 0.2 && z.h >= 0.3 && z.h <= 3 && Math.hypot(z.p.x - mid.x, z.p.y - mid.y) < 0.8 && !acik.some(d => d.h && Math.hypot(d.mid.x - z.p.x, d.mid.y - z.p.y) < Math.hypot(z.p.x - mid.x, z.p.y - mid.y))).sort((e, f) => Math.hypot(e.p.x - mid.x, e.p.y - mid.y) - Math.hypot(f.p.x - mid.x, f.p.y - mid.y))[0]; if (y) { q.w = y.w; q.h = y.h; q.label = Math.round(y.w * 100) + '/' + Math.round(y.h * 100); delete q.hVars; if (y.h < 1.9) { delete q.sill; delete q.kapiYani; delete q.icBolme; } }
            else { const z = (olculer || []).filter(z => rol(z.layer) === 'window' && z.w >= 1.2 && z.h >= 0.9 && z.h <= 5).map(z => ({ z, u: Math.abs((z.p.x - mid.x) * ux + (z.p.y - mid.y) * uy), v: Math.abs((z.p.x - mid.x) * nx + (z.p.y - mid.y) * ny) })).filter(k => w >= 1.2 && k.v < 0.9 && k.u < w / 2 && Math.abs(k.z.w - w) < 0.3 * w).sort((e, f) => Math.abs(e.z.w - w) - Math.abs(f.z.w - w) || e.v - f.v)[0]; /* geniş camın yazısı ortasında durmaz; en çizgiden, boy ve denizlik yazıdan alınır */ if (z) { q.h = z.z.h; q.label = Math.round(z.z.w * 100) + '/' + Math.round(z.z.h * 100); delete q.hVars; delete q.sill; const t = (texts || []).filter(t => /^\d{1,3}$/.test(String(t.text).trim()) && +t.text <= 150 && Math.abs(+t.text / 100 - z.z.h) > 0.01 && Math.hypot(t.p.x - z.z.p.x, t.p.y - z.z.p.y) < 0.4).sort((e, f) => Math.hypot(e.p.x - z.z.p.x, e.p.y - z.z.p.y) - Math.hypot(f.p.x - z.z.p.x, f.p.y - z.z.p.y))[0]; if (t) q.sill = +t.text / 100; } } }
          out.push(q); windows.push(q); acik.push(q); } } }
    for (const w of windows) if (!w.h && !w.code && !w.label && !w.giydirme && (w.rooms || []).length === 1 && vit.has(w.rooms[0]) && w.w >= 1.2) { w.sill = 0; w.giydirme = w.icBolme = true; } // aynı dükkânın aynı vitrininden daha önce pencere diye okunan parça
    return out;
  }
  /** Bir odanın içinde iki ayrı tavan kotu yazılıysa (otoparkta tavan kotu +0,20 ve -1,10) alçak tavanlı bölge bulunur. Bölgeyi çizimdeki duvar ve kolon çizgileri ayırır:
   *  yazının durduğu yerden oda içinde yayılınca başka kot yazısına varılmayan yer o kotundur. r.tavanBolge = [{ kot, fark, alan, duvar, basamak, yer, yuz }]
   *  fark: tavanın ne kadar alçak olduğu; duvar: bölgenin duvar boyu; basamak: iki tavan arasındaki düşey yüzün boyu; yer, yuz: 3 boyutlu için dörtgenler ve çizgiler */
  function tavanBolgeleri(rooms, texts, wq, ek) {
    const RXK = /TAVAN KOTU ?[:=]? ?([+-]? ?\d{1,2}[.,]\d{2})(?!\d)/, G = 0.1; let n = 0; const T = texts.map(t => { const m = norm(String(t.text)).replace(/%%P|±/g, '').match(RXK); return m ? { p: t.p, k: parseFloat(m[1].replace(/\s/g, '').replace(',', '.')) } : null; }).filter(Boolean); if (T.length < 2 || !wq) return 0;
    for (const r of rooms) { if (!r.pts || r.boslukTur || !(r.area > 20) || r.area > 6000) continue; const b = r.bbox, L = T.filter(t => t.p.x > b.x0 && t.p.x < b.x1 && t.p.y > b.y0 && t.p.y < b.y1 && inPoly(t.p, r.pts)); if (L.length < 2) continue; const enUst = Math.max(...L.map(t => t.k)); if (!L.some(t => enUst - t.k > 0.15 && enUst - t.k < 3)) continue;
      let uz = null; r.pts.forEach((a, i) => { const c = r.pts[(i + 1) % r.pts.length], l = Math.hypot(c.x - a.x, c.y - a.y); if (!uz || l > uz.l) uz = { l, ux: (c.x - a.x) / l, uy: (c.y - a.y) / l }; }); const { ux, uy } = uz, O = r.pts[0], U = p => (p.x - O.x) * ux + (p.y - O.y) * uy, V = p => -(p.x - O.x) * uy + (p.y - O.y) * ux, geri = (u, v) => ({ x: O.x + ux * u - uy * v, y: O.y + uy * u + ux * v });
      const Pu = r.pts.map(p => ({ x: U(p), y: V(p) })), q = bbox(Pu), x0 = q.x0 - G * 1.5, y0 = q.y0 - G * 1.5, nx = Math.ceil((q.x1 - x0) / G) + 2, ny = Math.ceil((q.y1 - y0) / G) + 2; if (nx * ny > 1.5e6) continue; const M = new Uint8Array(nx * ny); // 1: oda içi, 2: ayıran çizgi
      for (let j = 0; j < ny; j++) { const y = y0 + (j + 0.5) * G, X = []; for (let i = 0; i < Pu.length; i++) { const a = Pu[i], c = Pu[(i + 1) % Pu.length]; if ((a.y > y) !== (c.y > y)) X.push(a.x + (y - a.y) * (c.x - a.x) / (c.y - a.y)); } X.sort((a, c) => a - c); for (let k = 0; k + 1 < X.length; k += 2) for (let i = Math.max(0, Math.ceil((X[k] - x0) / G - 0.5)); i < nx && x0 + (i + 0.5) * G < X[k + 1]; i++) M[j * nx + i] = 1; }
      const ic = M.slice(), ciz = (a, c) => { const l = Math.hypot(c.x - a.x, c.y - a.y), k = Math.max(1, Math.ceil(l / (G * 0.45))); for (let i = 0; i <= k; i++) { const u = Math.floor((U(a) + (U(c) - U(a)) * i / k - x0) / G), v = Math.floor((V(a) + (V(c) - V(a)) * i / k - y0) / G); if (u >= 0 && v >= 0 && u < nx && v < ny) M[v * nx + u] = 2; } };
      for (const s of wq(b.x0, b.y0, b.x1, b.y1)) ciz(s.a, s.b); for (const [a, c] of ek || []) if (Math.max(a.x, c.x) > b.x0 && Math.min(a.x, c.x) < b.x1 && Math.max(a.y, c.y) > b.y0 && Math.min(a.y, c.y) < b.y1) ciz(a, c); for (let i = 0; i < r.pts.length; i++) ciz(r.pts[i], r.pts[(i + 1) % r.pts.length]);
      { const kp = []; for (let j = 1; j < ny - 1; j++) for (let x = 1; x < nx - 1; x++) { const c = j * nx + x; if (M[c] !== 1) continue; for (const e of [1, nx]) if ((M[c - e] === 2 && (M[c + e] === 2 || M[c + 2 * e] === 2)) || (M[c + e] === 2 && M[c - 2 * e] === 2)) kp.push(c); } for (const c of kp) M[c] = 2; } // dilatasyonda çizgi 10-20 cm kesilir
      const Z = new Int32Array(nx * ny), B = []; for (const t of L) { const c = Math.floor((V(t.p) - y0) / G) * nx + Math.floor((U(t.p) - x0) / G); let c0 = -1; for (const e of [0, 1, -1, nx, -nx, 2, -2, 2 * nx, -2 * nx]) if (M[c + e] === 1) { c0 = c + e; break; } if (c0 < 0) continue; if (Z[c0]) { const o = B[Z[c0] - 1]; if (Math.abs(o.k - t.k) > 0.01) o.celiski = true; continue; }
        const no = B.length + 1, S = [c0]; Z[c0] = no; for (let i = 0; i < S.length; i++) for (const e of [1, -1, nx, -nx]) { const w = S[i] + e; if (M[w] === 1 && !Z[w]) { Z[w] = no; S.push(w); } } B.push({ k: t.k, S }); }
      const son = []; for (const [i, o] of B.entries()) { const fark = +(enUst - o.k).toFixed(2); if (o.celiski || fark <= 0.15 || fark >= 3 || o.S.length * G * G < 4 || B.some(u => u.celiski && u !== o && u.k === o.k)) continue; const no = i + 1;
        // çizgilerin üstüne düşen gözler bölgeye katılır (oda içindeyse), duvar ve basamak boyu bölgenin kenarında yürünerek bulunur
        const K = new Uint8Array(nx * ny); for (const c of o.S) K[c] = 1; for (const c of o.S) for (const e of [1, -1, nx, -nx]) if (ic[c + e] && M[c + e] === 2) K[c + e] = 1;
        let alan = 0, duvar = 0, basamak = 0; const kn = []; for (let j = 1; j < ny - 1; j++) for (let x = 1; x < nx - 1; x++) { const c = j * nx + x; if (!K[c]) continue; alan += G * G; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy], yon) => { if (K[c + dx + dy * nx]) return; let ac = false; for (let a = 1; a <= 3 && !ac; a++) { const X = x + dx * a, Y = j + dy * a; if (X < 0 || Y < 0 || X >= nx || Y >= ny) break; const w = Y * nx + X; if (Z[w] === no) break; if (M[w] === 1 && !K[w]) ac = true; } if (ac) { basamak += G; kn.push([yon, x, j]); } else duvar += G; }); }
        const S2 = []; for (let j = 0; j < ny; j++) { let a = -1; for (let x = 0; x <= nx; x++) { const v = x < nx && K[j * nx + x]; if (v && a < 0) a = x; if (!v && a >= 0) { const e = S2.find(q => q[0] === a && q[1] === x && q[3] === j); if (e) e[3] = j + 1; else S2.push([a, x, j, j + 1]); a = -1; } } }
        const yz = []; for (const yon of [0, 1, 2, 3]) { const D = kn.filter(k => k[0] === yon), g = new Map(); for (const [, x, j] of D) { const s = yon < 2 ? x : j, t = yon < 2 ? j : x; if (!g.has(s)) g.set(s, []); g.get(s).push(t); } for (const [s, A] of g) { A.sort((a, c) => a - c); let a = A[0], e = A[0]; const koy = () => { const w = s + (yon === 0 || yon === 2 ? 1 : 0); const P = t => yon < 2 ? geri(x0 + w * G, y0 + t * G) : geri(x0 + t * G, y0 + w * G); yz.push([P(a), P(e + 1)]); }; for (const t of A.slice(1)) { if (t === e + 1) e = t; else { koy(); a = e = t; } } koy(); } }
        son.push({ kot: o.k, fark, alan: +Math.min(alan, r.area).toFixed(2), duvar: +duvar.toFixed(2), basamak: +basamak.toFixed(2), yer: S2.map(([a, c, e, f]) => [geri(x0 + a * G, y0 + e * G), geri(x0 + c * G, y0 + e * G), geri(x0 + c * G, y0 + f * G), geri(x0 + a * G, y0 + f * G)]), yuz: yz }); }
      if (son.length) { r.tavanBolge = son; n += son.length; } }
    return n;
  }
  /** Terasın üstünü örten pay (r.ortu = { pay, kaynak }): önce bir üst katın odaları, üst kat yoksa çatı planının dış çizgisi. İkisi de yoksa üstü açık sayılır. */
  function terasOrtu(rooms, plans, birlesik, cati) {
    const T = rooms.filter(r => { const n = norm(r.autoName || ''); return ((/TERAS/.test(n) && !/KAPALI|CATI/.test(n)) || r.disTur === 'giris') && r.pts; }); if (!T.length) return;
    const yakin = (q, P) => { if (inPoly(q, P)) return true; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / L)) : 0; if (Math.hypot(a.x + t * dx - q.x, a.y + t * dy - q.y) <= 0.2) return true; } return false; };
    const kutu = L => L.reduce((b, p) => ({ x0: Math.min(b.x0, p.x), y0: Math.min(b.y0, p.y), x1: Math.max(b.x1, p.x), y1: Math.max(b.y1, p.y) }), { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
    const noktalar = r => { const b = kutu(r.pts), N = [], ad = Math.max(0.2, Math.sqrt((b.x1 - b.x0) * (b.y1 - b.y0)) / 40); for (let x = b.x0 + ad / 2; x < b.x1; x += ad) for (let y = b.y0 + ad / 2; y < b.y1; y += ad) if (inPoly({ x, y }, r.pts)) N.push({ x, y }); return N; };
    const K = (birlesik && birlesik.tur === 'mimari' && birlesik.kat) || [], kot = p => { const k = K.find(q => q.id === p.id); return k ? k.kot : p.kot; }, yuvar = v => v < 0.1 ? 0 : v > 0.9 ? 1 : v;
    for (const r of T) {
      const pl = plans.find(p => p.id === r.plan || (p.rooms || []).includes(r.key)), N = noktalar(r); r.ortu = { pay: 0, kaynak: 'yok' }; if (!pl || !N.length) continue;
      const ust = plans.filter(p => p !== pl && (p.blok || '') === (pl.blok || '') && kot(p) > kot(pl) + 1 && !/CATI/.test(norm(p.name || ''))).sort((a, b) => kot(a) - kot(b))[0], a = K.find(k => k.id === pl.id), u = ust && K.find(k => k.id === ust.id);
      if (ust) { if (!a || !u || !(a.bagli && u.bagli) || (a.don || 0) !== (u.don || 0)) continue; const R = rooms.filter(o => o.plan === ust.id && o.pts).map(o => ({ P: o.pts, b: kutu(o.pts) })), dx = u.ox - a.ox, dy = u.oy - a.oy;
        const I = N.filter(q => { const z = { x: q.x + dx, y: q.y + dy }; return R.some(o => z.x > o.b.x0 - 0.2 && z.x < o.b.x1 + 0.2 && z.y > o.b.y0 - 0.2 && z.y < o.b.y1 + 0.2 && yakin(z, o.P)); }); r.ortu = { pay: yuvar(I.length / N.length), kaynak: 'ust', ad: ust.name }; if (r.ortu.pay > 0 && r.ortu.pay < 1) { r.ortu.yer = I.map(q => [q.x, q.y]); r.ortu.goz = Math.sqrt(r.area / N.length); } continue; }
      // en üst kat: çatının dış çizgisi binanın (teraslarla birlikte) dış ölçüsüne oturuyorsa ona bakılır
      const B = kutu(rooms.filter(o => o.plan === r.plan && o.pts).flatMap(o => o.pts)); let en = null;
      for (const c of cati || []) for (const b of c.bolum || []) { if (c.tahmin || !b.P || b.P.length < 3) continue; const Q = kutu(b.P), fx = (Q.x1 - Q.x0) - (B.x1 - B.x0), fy = (Q.y1 - Q.y0) - (B.y1 - B.y0); if (fx < -0.1 || fy < -0.1 || fx > 3 || fy > 3) continue; const dx = (Q.x0 + Q.x1 - B.x0 - B.x1) / 2, dy = (Q.y0 + Q.y1 - B.y0 - B.y1) / 2, n = N.filter(q => inPoly({ x: q.x + dx, y: q.y + dy }, b.P)).length / N.length; if (en === null || n > en) en = n; }
      if (en !== null) r.ortu = { pay: yuvar(en), kaynak: 'cati' };
    }
  }
  /** Mutfak tezgâhının duvar boyunca uzunluğu (r.tezgah, m): duvara 50–70 cm paralel çizgilerin izdüşümü. Bütün mutfaklar çizim bir kez taranarak bulunur. */
  function tezgahlar(rooms, prims) {
    const M = rooms.filter(r => r.pts && !r.boslukTur && mutfakMi(r)).map(r => { const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }; for (const p of r.pts) { b.x0 = Math.min(b.x0, p.x); b.y0 = Math.min(b.y0, p.y); b.x1 = Math.max(b.x1, p.x); b.y1 = Math.max(b.y1, p.y); } return { r, b, C: [] }; }); if (!M.length) return;
    const G = new Map(), g = 5; for (const m of M) for (let i = Math.floor(m.b.x0 / g); i <= Math.floor(m.b.x1 / g); i++) for (let j = Math.floor(m.b.y0 / g); j <= Math.floor(m.b.y1 / g); j++) { const k = i + ',' + j; if (!G.has(k)) G.set(k, []); G.get(k).push(m); }
    for (const p of prims) { if (p.t !== 'seg' && p.t !== 'poly') continue; const P = p.pts || [p.a, p.b]; if (P.length > 12) continue; for (let i = 0; i + 1 < P.length + (p.closed ? 1 : 0); i++) { const a = P[i], b = P[(i + 1) % P.length]; if (Math.hypot(a.x - b.x, a.y - b.y) < 0.9) continue; const q = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; for (const m of G.get(Math.floor(q.x / g) + ',' + Math.floor(q.y / g)) || []) if (inPoly(q, m.r.pts)) m.C.push([a, b]); } }
    for (const { r, C } of M) { let T = 0; const Y = [], n = r.pts.length, yon = polyArea(r.pts) < 0 ? -1 : 1;
      for (let i = 0; i < n; i++) { const a = r.pts[i], b = r.pts[(i + 1) % n], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 1) continue; const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, ar = [];
        for (const [p, q] of C) { const l = Math.hypot(q.x - p.x, q.y - p.y); if (Math.abs((q.x - p.x) * uy - (q.y - p.y) * ux) / l > 0.03) continue; const d = (-(p.x - a.x) * uy + (p.y - a.y) * ux) * yon; if (d < 0.5 || d > 0.7) continue; const t0 = (p.x - a.x) * ux + (p.y - a.y) * uy, t1 = (q.x - a.x) * ux + (q.y - a.y) * uy; ar.push([Math.max(0, Math.min(t0, t1)), Math.min(L, Math.max(t0, t1))]); }
        ar.sort((x, y) => x[0] - y[0]); let s = -1, t = 0; const yr = []; for (const [x, y] of ar) { if (y <= x) continue; const x2 = Math.max(x, s); if (y > x2) { t += y - x2; s = y; yr.push([a.x + ux * x2, a.y + uy * x2, a.x + ux * y, a.y + uy * y]); } } if (t >= 1) { T += t; Y.push(...yr); } }
      r.tezgah = T; if (T) r.tezgahYer = Y; }
  }
  function facadeOutline(polys, opt = {}) {
    const c = opt.cell || 0.05, R = opt.R || 0.6, d = opt.d == null ? 0.25 : opt.d;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const P of polys) for (const p of P) { if (p.x < x0) x0 = p.x; if (p.y < y0) y0 = p.y; if (p.x > x1) x1 = p.x; if (p.y > y1) y1 = p.y; }
    if (!(x1 > x0)) return null;
    const pad = R + 2 * c + 0.2; x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
    const nx = Math.ceil((x1 - x0) / c), ny = Math.ceil((y1 - y0) / c);
    if (nx * ny > 2.5e7) return null; // çok büyük
    const N = nx * ny, g = new Uint8Array(N);
    // tarama satırı dolgusu
    for (const P of polys) {
      const n = P.length; if (n < 3) continue;
      let py0 = Infinity, py1 = -Infinity; for (const p of P) { if (p.y < py0) py0 = p.y; if (p.y > py1) py1 = p.y; }
      const j0 = Math.max(0, Math.floor((py0 - y0) / c)), j1 = Math.min(ny - 1, Math.ceil((py1 - y0) / c));
      const xs = [];
      for (let j = j0; j <= j1; j++) {
        const y = y0 + (j + 0.5) * c; xs.length = 0;
        for (let i = 0, k = n - 1; i < n; k = i++) {
          const a = P[k], b = P[i];
          if ((a.y > y) !== (b.y > y)) xs.push(a.x + (y - a.y) * (b.x - a.x) / (b.y - a.y));
        }
        xs.sort((u, v) => u - v);
        for (let q = 0; q + 1 < xs.length; q += 2) {
          const i0 = Math.max(0, Math.round((xs[q] - x0) / c)), i1 = Math.min(nx - 1, Math.round((xs[q + 1] - x0) / c) - 1);
          for (let i = i0; i <= i1; i++) g[j * nx + i] = 1;
        }
      }
    }
    // chamfer uzaklık (hücre cinsinden, 3-4 ağırlık / 3)
    const dist = (src, val) => {
      const D = new Float32Array(N); const INF = 1e9;
      for (let i = 0; i < N; i++) D[i] = src[i] === val ? 0 : INF;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; let v = D[k]; if (!v) continue;
        if (i > 0) v = Math.min(v, D[k - 1] + 1); if (j > 0) { v = Math.min(v, D[k - nx] + 1); if (i > 0) v = Math.min(v, D[k - nx - 1] + 1); if (i < nx - 1) v = Math.min(v, D[k - nx + 1] + 1); } D[k] = v; }
      for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { const k = j * nx + i; let v = D[k]; if (!v) continue;
        if (i < nx - 1) v = Math.min(v, D[k + 1] + 1); if (j < ny - 1) { v = Math.min(v, D[k + nx] + 1); if (i < nx - 1) v = Math.min(v, D[k + nx + 1] + 1); if (i > 0) v = Math.min(v, D[k + nx - 1] + 1); } D[k] = v; }
      return D;
    };
    let D = dist(g, 1);
    const m = new Uint8Array(N); for (let i = 0; i < N; i++) m[i] = D[i] * c <= R ? 1 : 0;
    // delikleri doldur: kenardan dışarıya taşma
    const out = new Uint8Array(N), st = [];
    for (let i = 0; i < nx; i++) { st.push(i, (ny - 1) * nx + i); } for (let j = 0; j < ny; j++) st.push(j * nx, j * nx + nx - 1);
    while (st.length) { const k = st.pop(); if (out[k] || m[k]) continue; out[k] = 1; const i = k % nx, j = (k - i) / nx;
      if (i > 0) st.push(k - 1); if (i < nx - 1) st.push(k + 1); if (j > 0) st.push(k - nx); if (j < ny - 1) st.push(k + nx); }
    D = dist(out, 1); // dışarıya uzaklık
    const f = new Uint8Array(N); for (let i = 0; i < N; i++) f[i] = !out[i] && D[i] * c > (R - d) ? 1 : 0;
    // sınır uzunluğu: bileşen bileşen Moore izleme + Douglas-Peucker
    const seen = new Uint8Array(N); let perim = 0, area = 0; const loops = [];
    const isF = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && f[j * nx + i] === 1;
    const DIR = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i; if (!f[k] || seen[k] || isF(i - 1, j)) continue;
      // bu bileşeni işaretle (taşma)
      const comp = [k]; seen[k] = 1; let cnt = 0;
      while (comp.length) { const q = comp.pop(); cnt++; const a = q % nx, b = (q - a) / nx;
        for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const A = a + u, B = b + v; if (isF(A, B) && !seen[B * nx + A]) { seen[B * nx + A] = 1; comp.push(B * nx + A); } } }
      if (cnt * c * c < 1) continue; // 1 m² altı kırıntı
      // Moore izleme (dış sınır, başlangıç soldaki boş komşu)
      const pts = []; let ci = i, cj = j, bdir = 4; const si = i, sj = j; let guard = 0;
      do {
        pts.push({ x: x0 + (ci + 0.5) * c, y: y0 + (cj + 0.5) * c });
        let found = false;
        for (let t = 0; t < 8; t++) { const dd = (bdir + 1 + t) % 8; const A = ci + DIR[dd][0], B = cj + DIR[dd][1];
          if (isF(A, B)) { bdir = (dd + 4) % 8; ci = A; cj = B; found = true; break; } }
        if (!found) break;
        // geri dönüş yönünü bir önceki boş komşuya ayarla
        bdir = (bdir + 6) % 8 === bdir ? bdir : bdir;
      } while ((ci !== si || cj !== sj) && ++guard < 4 * N);
      const simp = dp(pts, 1.5 * c);
      let L = 0, A2 = 0; for (let q = 0; q < simp.length; q++) { const a = simp[q], b = simp[(q + 1) % simp.length]; L += Math.hypot(b.x - a.x, b.y - a.y); A2 += a.x * b.y - b.x * a.y; }
      perim += L; area += Math.abs(A2) / 2; loops.push(simp);
    }
    return { perim, area, loops };
  }
  function dp(pts, tol) {
    if (pts.length < 4) return pts;
    // kapalı halka: en uzak iki noktadan böl
    let far = 0, fd = -1; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i].x - pts[0].x, pts[i].y - pts[0].y); if (d > fd) { fd = d; far = i; } }
    const rec = (a, b, out) => { let md = -1, mi = -1; const A = pts[a], B = pts[b % pts.length]; const L = Math.hypot(B.x - A.x, B.y - A.y) || 1e-9;
      for (let i = a + 1; i < b; i++) { const P = pts[i % pts.length]; const d = Math.abs((B.x - A.x) * (A.y - P.y) - (A.x - P.x) * (B.y - A.y)) / L; if (d > md) { md = d; mi = i; } }
      if (md > tol) { rec(a, mi, out); rec(mi, b, out); } else out.push(A); };
    const out = []; rec(0, far, out); rec(far, pts.length, out); return out;
  }

  // Dış cephe (yaklaşık): her planda odaların dış sınırı × kat yüksekliği − pencereler − dış kapılar
  function computeFacade(model, settings, planH, doorH, winH) {
    const rooms = model.rooms || [];
    if (!rooms.length || model.mode === 'kalip') return null;
    const plans = (model.plans || []).length ? model.plans : [null];
    const D_EXT = 0.25, out = [];
    const segDist = (p, L) => { let m = Infinity; for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length]; const vx = b.x - a.x, vy = b.y - a.y, l2 = vx * vx + vy * vy; let t = l2 ? ((p.x - a.x) * vx + (p.y - a.y) * vy) / l2 : 0; t = Math.max(0, Math.min(1, t)); m = Math.min(m, Math.hypot(p.x - a.x - vx * t, p.y - a.y - vy * t)); } return m; };
    for (const pl of plans) {
      const rs = rooms.filter(r => !pl || r.plan === pl.id);
      // adı ya da numarası okunmamış kapalı çizgiler (vaziyet, parsel, pafta çerçevesi) bina değildir
      if (!rs.length || !rs.some(r => r.named || r.code || r.drawnArea)) continue;
      const dy = new Set(rs.filter(r => r.disTur === 'giris').map(r => r.key)), ic = rs.filter(r => !dy.has(r.key)); // giriş sahanlığının duvarı yoktur, binanın dışındadır
      const o = facadeOutline((ic.length ? ic : rs).map(r => r.pts), { d: D_EXT });
      if (!o || !(o.perim > 0)) continue;
      const ph = planH(pl), H = ph.H > 0 ? ph.H : 0;
      const keys = new Set(rs.map(r => r.key));
      const near = q => o.loops.some(L => segDist(q, L) < D_EXT + 0.45);
      const wins = (model.windows || []).filter(w => w.rooms && w.rooms.some(k => keys.has(k)) && !(w.camYuz && w.rooms.length > 1) && near(w.mid));
      const doors = (model.doors || []).filter(d => { const L = d.rooms ? d.rooms.filter(k => !dy.has(k)) : []; return L.length === 1 && keys.has(L[0]) && near(d.mid); });
      const Kc = (settings._K && settings._K.cephe) || 0;
      const wa = w => w.w * Math.min(w.h || w.hVars || winH, H || 99), da = d => d.w * Math.min(d.h || doorH, H || 99);
      const winA = wins.filter(w => wa(w) > Kc).reduce((a, w) => a + wa(w), 0);
      const doorA = doors.filter(d => da(d) > Kc).reduce((a, d) => a + da(d), 0);
      // balkonun duvarsız açık kenarı (korkuluk önü) cephe duvarı değildir; oda sayfasında balkonun duvarından nasıl düşülüyorsa cepheden de öyle düşülür
      const openW = ic.filter(r => /BALKON|TERAS|VERANDA|LOCA/.test(norm(r.autoName || r.name || '')) || (r.tahmin && r.tahmin.tur === 'balkon')).reduce((a, r) => a + (r.openSegs || []).filter(q => near({ x: (q.a.x + q.b.x) / 2, y: (q.a.y + q.b.y) / 2 })).reduce((t, q) => t + Math.hypot(q.b.x - q.a.x, q.b.y - q.a.y), 0), 0), openA = Math.min(openW * H, o.perim * H);
      const gross = o.perim * H, net = Math.max(0, gross - winA - doorA - openA);
      const below = pl && Number.isFinite(pl.kot) && pl.kot < -0.5;
      out.push({ id: pl ? pl.id : '', name: pl ? pl.name : 'Çizim', H, Hsrc: ph.src, perim: o.perim, area: o.area, gross, winA, nWin: wins.length, doorA, nDoor: doors.length, openW, openA, loops: o.loops, acik: wins.filter(w => wa(w) > Kc).map(w => [w, wa(w) / w.w]).concat(doors.filter(d => da(d) > Kc).map(d => [d, da(d) / d.w, 1])), net, doubt: below, why: below ? `döşeme kotu ${fmtK(pl.kot)}: dış duvarın toprak altında kalan kısmı cephe değil, su yalıtımı metrajıdır` : '' });
    }
    if (!out.length) return null;
    return { plans: out, d: D_EXT, net: out.filter(p => !p.doubt).reduce((a, p) => a + p.net, 0), perim: out.filter(p => !p.doubt).reduce((a, p) => a + p.perim, 0), netDoubt: out.filter(p => p.doubt).reduce((a, p) => a + p.net, 0), noH: out.some(p => !(p.H > 0)) };
  }

  /** Zincir denetimi: aynı kapı ve pencere ölçümde, cephede ve oda sayfasında aynı yerde mi, toplamlar birbirini tutuyor mu.
   *  Burada çıkan her satır projenin değil aracın okuma hatasıdır; Proje kontrolünde ve geliştirme kaydında ayrı başlıkta durur. */
  function zincirDenetimi(model, res) {
    const out = [], rooms = model.rooms || [], RK = new Map(rooms.map(r => [r.key, r])), plans = (model.plans || []).filter(p => rooms.some(r => r.plan === p.id)); if (!rooms.length || model.mode === 'kalip') return out;
    const kat = o => { const r = (o.rooms || []).map(k => RK.get(k)).find(Boolean); return r && r.plan; }, uz = o => Math.min(...(o.rooms || []).map(k => RK.get(k)).filter(r => r && r.pts).map(r => distToBoundary(o.mid, r.pts))), ad = r => norm(r.autoName || r.name || ''), acikYer = r => /BALKON|TERAS|VERANDA|BAHCE|LOCA/.test(ad(r)) || (r.tahmin && r.tahmin.tur === 'balkon');
    for (const p of plans) {
      const R = rooms.filter(r => r.plan === p.id), W = (model.windows || []).filter(w => w.mid && kat(w) === p.id), D = (model.doors || []).filter(d => d.mid && kat(d) === p.id);
      const uzakP = W.filter(w => uz(w) > 0.6).length, uzakK = D.filter(d => !d.esik && uz(d) > 0.9).length;
      if (uzakP) out.push({ plan: p.id, tur: 'yer', text: `${p.name}: ${uzakP} pencerenin yeri duvara oturmuyor; cepheden düşülmemiş ve 3 boyutluda görünmüyor olabilir.` });
      if (uzakK) out.push({ plan: p.id, tur: 'yer', text: `${p.name}: ${uzakK} kapının yeri duvara oturmuyor; 3 boyutluda görünmüyor olabilir.` });
      const F = res.facade && res.facade.plans.find(q => q.id === p.id), dis = W.filter(w => w.rooms.length === 1 && !acikYer(RK.get(w.rooms[0]) || {}) && !(RK.get(w.rooms[0]) || {}).bosluk).length;
      if (F && !F.doubt && dis >= 2 && F.nWin && F.nWin < dis * 0.5) out.push({ plan: p.id, tur: 'cephe', text: `${p.name}: dışa bakan ${dis} pencereden yalnız ${F.nWin} tanesi dış cepheden düşüldü; cephe alanı fazla çıkmış olabilir.` });
      if (F && !F.doubt && !F.nWin && F.perim > 25 && R.length >= 5 && D.length >= 5) out.push({ plan: p.id, tur: 'cephe', text: `${p.name}: dış cephede hiç pencere okunamadı; cephe alanı pencere düşülmeden verildi.` });
      const G = model.gezgin && model.gezgin.kat.find(k => k.id === p.id); if (G && D.length >= 5 && G.oda >= 8 && (G.kopuk || []).length > G.oda * 0.25) out.push({ plan: p.id, tur: 'kapi', text: `${p.name}: ${G.oda} odanın ${G.kopuk.length} tanesine kapıdan ulaşılamıyor; kapılar yanlış odaya bağlanmış ya da bazı kapılar okunamamış olabilir.` });
      for (const r of R) if (/^(KAT HOLU|MERDIVEN HOLU|KAT KORIDORU)/.test(ad(r)) && r.area > 5 && D.length >= 5 && !D.some(d => d.rooms.includes(r.key))) out.push({ plan: p.id, tur: 'kapi', text: `${p.name}: ${r.name || r.autoName} için hiç kapı bulunamadı; daire giriş kapıları okunamamış olabilir.` });
    }
    // oda sayfasının toplamı genel toplamla aynı olmalı
    for (const [kalem, al] of [['Duvar sıvası (net)', 'm2'], ['Zemin alanı (döşeme kaplaması)', 'm2'], ['Süpürgelik', 'mtul']]) { const t = (res.totals || []).find(x => x.kalem === kalem); if (!t) continue; const o = res.rooms.filter(r => !r.off).reduce((a, r) => a + r.rows.filter(q => q.kalem === kalem).reduce((b, q) => b + (q[al] || 0), 0), 0); if (Math.abs(o - (t[al] || 0)) > Math.max(0.05, 1e-4 * o)) out.push({ tur: 'toplam', text: `${kalem}: odaların toplamı ${fmt(o)}, genel toplam ${fmt(t[al] || 0)}; iki sayfa birbirini tutmuyor.` }); }
    return out;
  }

  /** Duvar toplamına girmeyen çizgi çifti: 8 ila 40 cm dışında ya da katta çok kısa (kolon, kasa, parapet). len: o kalınlığın, tot: katın bütün boyu. */
  const duvarSupheli = (t, len, tot) => t > 0.40 || t < 0.08 || len < Math.max(3, tot * 0.03);
  function computeWalls(model, settings, planH, tSlab, doorH, winH) {
    const W = model.walls || [];
    if (!W.length) return null;
    const plans = (model.plans || []).slice();
    const byPlan = new Map();
    const getP = id => {
      if (!byPlan.has(id)) {
        const pl = plans.find(p => p.id === id) || null;
        const ph = planH(pl);
        const H = ph.H > 0 ? ph.H : 0;
        byPlan.set(id, { id, name: pl ? pl.name : (plans.length ? 'Plan dışı' : 'Çizim'), H, Hsrc: ph.src, h: Math.max(0, H - tSlab), cls: new Map(), out: !!(plans.length && !pl) });
      }
      return byPlan.get(id);
    };
    const kal = pc => pc.t.toFixed(3) + (pc.elle ? 'e' + (pc.mat || '') : ''); // elle eklenen duvar kendi satırında, malzemesiyle durur
    // çatı planı: saçak, dere ve baca çizgisi duvar katmanında çizilmiş olabilir; duvar yalnız oradaki bir mekânı (merdiven evi, makine dairesi) çevreliyorsa ya da ona değen kısa bir parçaysa (çatı penceresinin yan duvarı) sayılır
    const catiOda = new Map(); for (const p of plans) if (/CATI|ROOF/.test(norm(p.title || p.name || ''))) catiOda.set(p.id, (model.rooms || []).filter(r => r.plan === p.id && r.pts && r.pts.length > 2));
    const catiBoy = pc => { const R = catiOda.get(pc.plan); if (!R || pc.elle || !pc.a || !pc.b) return pc.len; if (pc.len <= 4 && R.some(r => distToBoundary(pc.a, r.pts) < pc.t / 2 + 0.35 || distToBoundary(pc.b, r.pts) < pc.t / 2 + 0.35)) return pc.len; const n = Math.max(1, Math.ceil(pc.len / 0.25)); let k = 0; for (let j = 0; j < n; j++) { const u = (j + 0.5) / n, q = { x: pc.a.x + (pc.b.x - pc.a.x) * u, y: pc.a.y + (pc.b.y - pc.a.y) * u }; if (R.some(r => distToBoundary(q, r.pts) < pc.t / 2 + 0.2)) k++; } return pc.len * k / n; };
    let catiCizgi = 0;
    W.forEach((pc, i) => {
      const boy = catiBoy(pc); if (boy < pc.len) catiCizgi += pc.len - boy; if (!(boy > 0)) return;
      const P = getP(pc.plan);
      const k = kal(pc);
      if (!P.cls.has(k)) P.cls.set(k, { t: pc.t, elle: !!pc.elle, mat: pc.elle ? pc.mat || '' : null, len: 0, add: 0, sub: 0, nAdd: 0, nSub: 0, layers: new Map(), mats: new Set(), kir: new Map() });
      const c = P.cls.get(k);
      c.len += boy;
      // kiriş altındaki duvar: döşemeye kadar değil kirişin altına kadar örülür
      for (const q of pc.kiris || []) { const e = c.kir.get(q.h) || { h: q.h, len: 0, eksik: Math.max(0, Math.min(P.h, q.h - tSlab)), ad: new Set() }; e.len += q.len; (q.ad || []).forEach(a => e.ad.add(a)); c.kir.set(q.h, e); }
      pc.layer.split(' / ').forEach(l => c.layers.set(l, (c.layers.get(l) || 0) + pc.len));
    });
    const bagsiz = []; // yanında duvar bulunmayan boşluklar: perdedeki kapı, asansör, vitrin
    const ops = (model.doors || []).map(o => [o, 'door']).concat((model.windows || []).map(o => [o, 'win']));
    for (const [o, kind] of ops) {
      const wi = o.wall >= 0 && W[o.wall] ? o.wall : o.uzakDuvar;
      if (!(wi >= 0) || !W[wi]) { if ((o.rooms || []).length && o.w > 0) bagsiz.push({ o, kind }); continue; }
      const pc = W[wi], P = getP(pc.plan), c = P.cls.get(kal(pc));
      if (!c || !(P.h > 0)) continue;
      const hK = Math.max(0, P.h - (o.kirisH > 0 ? Math.max(0, o.kirisH - tSlab) : 0)); // boşluğun olduğu yerde duvarın üst sınırı
      const oh = Math.min(o.h || (kind === 'door' ? doorH : o.hVars || winH), hK);
      { // boşluğun çevresinde örülen parçalar: üstü kirişe (yoksa döşemeye) kadar, pencerede altı döşemeden denizliğe kadar
        const kalan = Math.max(0, hK - oh), pr = kind === 'win' && typeof o.sill === 'number' && o.sill >= 0, alt = pr ? Math.min(o.sill, kalan) : 0, k = kind === 'door' ? 'kapiUst' : pr ? 'penUst' : 'penBir', e = P.parca || (P.parca = { kapiUst: [0, 0], penUst: [0, 0], penAlt: [0, 0], penBir: [0, 0] });
        if (o.w * (kalan - alt) > 0.005) { e[k][0]++; e[k][1] += o.w * (kalan - alt); } if (o.w * alt > 0.005) { e.penAlt[0]++; e.penAlt[1] += o.w * alt; }
      }
      const _K = settings._K, kucuk = o.w * oh <= ((_K && (_K.alcipan && (pc.mat || wallMaterial(String(pc.layer || '').split(' / ')[0])) === 'Alçıpan bölme' ? _K.alcipan : _K.duvar)) || 0); // kurala göre düşülmeyen küçük boşluk (Türkiye'de alçı levha bölmede eşik ayrıdır)
      if (o.wallCov) { if (!kucuk) { c.sub += o.w * oh; c.nSub++; } } // duvar çizgisi boşluktan geçiyor: boşluğu düş
      else { c.add += o.w * (kucuk ? hK : Math.max(0, hK - oh)); c.nAdd++; } // çizgi boşlukta kesik: boşluğun üstü (ve parapeti) eklenir
    }
    const out = [];
    byPlan.forEach(P => {
      const tot = Array.from(P.cls.values()).reduce((a, c) => a + (c.elle ? 0 : c.len), 0); // elle duvar öbürlerinin payını değiştirmez
      const rows = Array.from(P.cls.values()).sort((a, b) => b.len - a.len).map(c => {
        const kir = P.h > 0 ? Array.from(c.kir.values()).filter(q => q.len > 0.05 && q.eksik > 0.001).sort((a, b) => b.len - a.len).map(q => ({ h: q.h, len: q.len, eksik: q.eksik, m2: q.len * q.eksik, ad: [...q.ad].slice(0, 12) })) : [], kirM2 = kir.reduce((a, q) => a + q.m2, 0);
        const gross = c.len * P.h, net = Math.max(0, gross - kirM2 + c.add - c.sub);
        const doubt = !c.elle && duvarSupheli(c.t, c.len, tot); // kullanıcının çizdiği duvar şüpheli sayılmaz
        const r = { t: c.t, elle: c.elle, len: c.len, gross, add: c.add, sub: c.sub, nAdd: c.nAdd, nSub: c.nSub, kiris: kir, kirM2, kirL: kir.reduce((a, q) => a + q.len, 0), net, doubt, layers: Array.from(c.layers.entries()).sort((a, b) => b[1] - a[1]).map(x => x[0]) , mat: '' }; r.mat = c.elle ? c.mat : wallMaterial(r.layers[0] || ''); return r;
      });
      out.push({ id: P.id, name: P.name, H: P.H, Hsrc: P.Hsrc, h: P.h, out: P.out, rows, parca: P.parca || null, len: rows.reduce((a, q) => a + q.len, 0) });
    });
    const po = id => { const i = plans.findIndex(p => p.id === id); return i < 0 ? 1e9 : i; };
    out.sort((a, b) => po(a.id) - po(b.id));
    // kalınlığa göre toplam (plan dışı ve duvar sayılmayan parçalar ayrı)
    const sum = new Map();
    out.forEach(P => { if (P.out) return; P.rows.forEach(r => {
      const k = r.t.toFixed(3) + (r.doubt ? 'd' : r.mat); // aynı kalınlıkta iki malzeme ayrı satır
      if (!sum.has(k)) sum.set(k, { t: r.t, doubt: r.doubt, len: 0, gross: 0, kirM2: 0, net: 0, mat: new Set() });
      const s = sum.get(k); s.len += r.len; s.gross += r.gross; s.kirM2 += r.kirM2; s.net += r.net; if (r.mat) r.mat.split(', ').forEach(m => s.mat.add(m));
    }); });
    const totals = Array.from(sum.values()).map(s => Object.assign(s, { mat: Array.from(s.mat).join(', ') })).sort((a, b) => (a.doubt - b.doubt) || b.len - a.len);
    const outLen = out.filter(P => P.out).reduce((a, P) => a + P.len, 0);
    const noH = out.some(P => !P.out && !(P.h > 0));
    return { plans: out, totals, net: totals.filter(t => !t.doubt).reduce((a, t) => a + t.net, 0), netDoubt: totals.filter(t => t.doubt).reduce((a, t) => a + t.net, 0), outLen, catiCizgi, noH, tSlab, bagsiz: bagsiz.map(({ o, kind }) => ({ kapi: kind === 'door', w: o.w, code: o.code || '', src: o.src || '', rooms: o.rooms })), kirM2: totals.filter(t => !t.doubt).reduce((a, t) => a + t.kirM2, 0), kirL: out.reduce((a, P) => a + (P.out ? 0 : P.rows.reduce((b, r) => b + (r.doubt ? 0 : r.kirL), 0)), 0), kiris: model.kirisler ? { kaynak: model.kirisler.kaynak, dosya: model.kirisler.dosya || '', kat: model.kirisler.kat.map(k => k.id) } : null };
  }

  // mahal listesi: kaplama tipine göre toplam (döşeme ve tavan = taban alanı, duvar = net sıva alanı, süpürgelik = mtül)
  function computeMahal(rooms) {
    const inc = rooms.filter(r => !r.off && !r.bosluk);
    if (!inc.some(r => r.fin && Object.keys(r.fin).length)) return null;
    const out = {};
    // süpürgelik tipi yazılmamışsa süpürgelik odanın döşeme tipiyle gruplanır (genelde aynı malzeme)
    const supDos = !inc.some(r => r.fin && r.fin.supurgelik);
    out.supurgelikKaynak = supDos ? 'doseme' : '';
    for (const k of ['doseme', 'duvar', 'tavan', 'supurgelik']) {
      const m = new Map();
      let eksik = 0;
      for (const r of inc) {
        let tip = r.fin && r.fin[k];
        if (k === 'supurgelik') {
          const sr = r.rows.find(x => x.kalem === 'Süpürgelik');
          if (!sr || !(sr.mtul > 0)) continue;
          if (!tip && supDos) tip = r.fin && r.fin.doseme;
        }
        if (!tip) { if (k !== 'supurgelik') eksik++; continue; }
        const e = m.get(tip) || { tip, adet: 0, m2: 0, mtul: 0, odalar: [] };
        e.adet++;
        e.odalar.push(r.name);
        if (k === 'duvar') e.m2 += r.wallN || 0;
        else if (k === 'supurgelik') { const sr = r.rows.find(x => x.kalem === 'Süpürgelik'); e.mtul += sr ? sr.mtul || 0 : 0; }
        else e.m2 += k === 'doseme' && r.zeminN !== undefined ? r.zeminN : k === 'tavan' && r.tavanN !== undefined ? r.tavanN : r.area;
        m.set(tip, e);
      }
      out[k] = [...m.values()].sort((a, b) => String(a.tip).localeCompare(String(b.tip), 'tr', { numeric: true }));
      out[k + 'Eksik'] = eksik;
    }
    return out;
  }

  // ---------------- mobil uygulama verisi ----------------
  // Proje → Blok → Kat → Oda → Duvar; her oda için iş kalemi miktarları ve oda tanıma (parmak izi) bilgisi.
  const MOBIL_KALEMLER = [
    ['doseme', 'Zemin kaplaması', 'm2', /^Zemin alanı/],
    ['tavan', 'Tavan (sıva, boya)', 'm2', /^Tavan alanı/],
    ['siva', 'Duvar sıvası', 'm2', /^(Duvar sıvası \(net\)|Dış sıva)/],
    ['boya', 'Duvar boyası', 'm2', /^(Duvar boyası|Dış cephe boyası)/],
    ['seramik', 'Duvar seramiği', 'm2', /^Duvar seramiği/],
    ['yalitim', 'Su yalıtımı', 'm2', /^Su yalıtımı/],
    ['supurgelik', 'Süpürgelik', 'mtul', /^Süpürgelik/],
    ['denizlik', 'Denizlik', 'mtul', /^Denizlik/],
    ['kapi', 'Kapı', 'adet', /^Kapı$/],
    ['pencere', 'Pencere', 'adet', /^Pencere$/]
  ];
  const DUVAR_KALEMLERI = { siva: 1, boya: 1, seramik: 1, supurgelik: 1 };
  function mobilVeri(res, meta) {
    meta = meta || {};
    const r3 = v => Math.round(v * 1000) / 1000;
    const kalemler = MOBIL_KALEMLER.map(([id, ad, birim]) => ({ id, ad, birim, duvarda: !!DUVAR_KALEMLERI[id] }));
    const katMap = new Map();
    for (const r of res.rooms) {
      if (r.off || !r.pts || r.pts.length < 3) continue;
      const katAd = r.planName || 'Kat';
      if (!katMap.has(katAd)) katMap.set(katAd, []);
      // oda kalemleri
      const miktar = {};
      for (const [id, , birim, rx] of MOBIL_KALEMLER) {
        const row = (r.rows || []).find(x => x.group === 'oda' && rx.test(x.kalem || ''));
        const v = row ? (birim === 'm2' ? row.m2 : birim === 'mtul' ? row.mtul : row.adet) : 0;
        if (v) miktar[id] = r3(v);
      }
      // duvarlar: çokgen kenarları, saat yönü tersine; aynı doğrultudaki ardışık kenarlar birleşir
      let P = r.pts.map(q => ({ x: q.x, y: q.y }));
      if (polyArea(P) < 0) P = P.slice().reverse();
      // duvar = köşeden köşeye uzanan kenar grubu; 30 cm'den kısa girinti/çıkıntılar komşu duvara katılır
      const E = P.map((a, i) => ({ a, b: P[(i + 1) % P.length] })).map(e => ({ ...e, L: Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y), ang: Math.atan2(e.b.y - e.a.y, e.b.x - e.a.x) })).filter(e => e.L > 0.005);
      const angD = (x, y) => { let d = Math.abs(x - y) % (2 * Math.PI); return d > Math.PI ? 2 * Math.PI - d : d; };
      const longI = E.map((e, i) => i).filter(i => E[i].L >= 0.3);
      let groups = [];
      if (longI.length >= 2) {
        let st = 0;
        for (let k = 0; k < longI.length; k++) { const prev = longI[(k - 1 + longI.length) % longI.length]; if (angD(E[longI[k]].ang, E[prev].ang) > 0.5) { st = k; break; } }
        let cur = null;
        for (let k = 0; k < longI.length; k++) {
          const i = longI[(st + k) % longI.length];
          if (!cur || angD(E[i].ang, cur.ang) > 0.5) { cur = { ang: E[i].ang, start: i, edges: [] }; groups.push(cur); }
          cur.end = i;
        }
        // her grup, başlangıç kenarından bir sonraki grubun başlangıcına kadarki bütün kenarları alır
        for (let g = 0; g < groups.length; g++) {
          const from = groups[g].start, to = groups[(g + 1) % groups.length].start;
          let i = from; do { groups[g].edges.push(E[i]); i = (i + 1) % E.length; } while (i !== to && groups[g].edges.length <= E.length);
        }
      } else groups = E.map(e => ({ edges: [e] }));
      const h = r.h || r.H || 0;
      const duvarlar = groups.map((g, i) => ({ no: i + 1, uzunluk: r3(g.edges.reduce((s, e) => s + e.L, 0)), aciklik: [], _g: g }));
      const yerlestir = (o, tur) => {
        const m = o.mid || o.c; if (!m) return;
        let best = null, bd = 1e9, bpos = 0;
        for (const d of duvarlar) {
          let acc = 0;
          for (const e of d._g.edges) {
            const t = ((m.x - e.a.x) * (e.b.x - e.a.x) + (m.y - e.a.y) * (e.b.y - e.a.y)) / (e.L * e.L), tc = Math.max(0, Math.min(1, t));
            const dist = Math.hypot(e.a.x + (e.b.x - e.a.x) * tc - m.x, e.a.y + (e.b.y - e.a.y) * tc - m.y);
            if (dist < bd) { bd = dist; best = d; bpos = acc + tc * e.L; }
            acc += e.L;
          }
        }
        if (!best || bd > 0.6) return;
        const L = best.uzunluk || 1, w = o.w || 0;
        best.aciklik.push({ tur, kod: o.label || o.code || '', genislik: r3(w), yukseklik: r3(o.h || 0), bas: r3(Math.max(0, (bpos - w / 2) / L)), son: r3(Math.min(1, (bpos + w / 2) / L)) });
      };
      (r.doors || []).forEach(o => yerlestir(o, 'kapi'));
      (r.wins || []).forEach(o => yerlestir(o, 'pencere'));
      // duvar başına miktar: odanın toplamı duvarlara net yüzey (ve süpürgelikte net uzunluk) oranında dağıtılır
      const netA = duvarlar.map(d => Math.max(0, d.uzunluk * h - d.aciklik.reduce((s, o) => s + o.genislik * Math.min(o.yukseklik || h, h), 0)));
      const netL = duvarlar.map(d => Math.max(0, d.uzunluk - d.aciklik.filter(o => o.tur === 'kapi').reduce((s, o) => s + o.genislik, 0)));
      const sA = netA.reduce((s, v) => s + v, 0), sL = netL.reduce((s, v) => s + v, 0);
      duvarlar.forEach((d, i) => {
        d.miktar = {};
        for (const id in DUVAR_KALEMLERI) {
          if (!miktar[id]) continue;
          const pay = id === 'supurgelik' ? (sL ? netL[i] / sL : 0) : (sA ? netA[i] / sA : 0);
          if (pay) d.miktar[id] = r3(miktar[id] * pay);
        }
        d.aciklik.sort((x, y) => x.bas - y.bas);
        delete d._g;
      });
      // oda parmak izi: ölçekten bağımsız oranlar (kamera eşleştirmesi için)
      const xs = P.map(q => q.x), ys = P.map(q => q.y);
      const bw = Math.max(...xs) - Math.min(...xs), bh = Math.max(...ys) - Math.min(...ys);
      const cevre = duvarlar.reduce((s, d) => s + d.uzunluk, 0) || 1;
      katMap.get(katAd).push({
        kod: r.code || '', ad: (r.name || r.autoName || '').replace(r.code || '\u0000', '').trim() || r.name || '',
        alan: r3(r.area), cevre: r3(r.perim), yukseklik: r3(h), islak: !!r.wet, bosluk: r.bosluk || undefined, tahmin: r.tahmin ? { tur: r.tahmin.tur, guven: r.tahmin.guven } : undefined,
        miktar, duvarlar,
        // plan çizimi: oda sınırı (m, çizim koordinatı, y yukarı), 2 cm altı ara noktalar atılır
        cizim: P.filter((q, i) => i === 0 || Math.hypot(q.x - P[i - 1].x, q.y - P[i - 1].y) > 0.02).map(q => [Math.round(q.x * 100) / 100, Math.round(q.y * 100) / 100]),
        parmakIzi: {
          kose: duvarlar.length,
          enBoy: r3(Math.min(bw, bh) / (Math.max(bw, bh) || 1)),
          duvarOrani: duvarlar.map(d => r3(d.uzunluk / cevre)),
          kapi: duvarlar.reduce((s, d) => s + d.aciklik.filter(o => o.tur === 'kapi').length, 0),
          pencere: duvarlar.reduce((s, d) => s + d.aciklik.filter(o => o.tur === 'pencere').length, 0)
        }
      });
    }
    // statik (kalıp) projesi: oda yok; her kat planı bir "kat", her eleman tipi ve ölçüsü bir satır, miktar kalıp m²
    if (!katMap.size && res.kalip && res.kalip.rows && res.kalip.rows.length) {
      const kk = new Map();
      for (const row of res.kalip.rows) {
        if (!(row.kalip > 0)) continue;
        const katAd = row.kat || 'Kat';
        if (!kk.has(katAd)) kk.set(katAd, new Map());
        const g = kk.get(katAd), key = row.tip + ' ' + (row.olcu || '');
        const o = g.get(key) || { kod: '', ad: key.trim(), adet: 0, kalip: 0, boy: row.boy || 0 };
        o.adet += row.adet || 1; o.kalip += row.kalip; g.set(key, o);
      }
      const katlarK = [...kk].map(([ad, g]) => ({ ad, odalar: [...g.values()].sort((a, b) => b.kalip - a.kalip).map(o => ({
        kod: '', ad: `${o.ad} · ${o.adet} adet`, alan: 0, cevre: 0, yukseklik: r3(o.boy), islak: false, miktar: { kalip: r3(o.kalip) }, duvarlar: [],
        parmakIzi: { kose: 0, enBoy: 0, duvarOrani: [], kapi: 0, pencere: 0 } })) }));
      const top = katlarK.reduce((s2, k) => s2 + k.odalar.reduce((a, o) => a + o.miktar.kalip, 0), 0);
      return {
        bicim: 'metraj-mobil', surum: 1,
        proje: { id: meta.id || '', ad: meta.ad || 'Proje', kaynak: meta.kaynak || '', tarih: meta.tarih || '' },
        kalemler: [{ id: 'kalip', ad: 'Kalıp', birim: 'm2', duvarda: false }], toplam: { kalip: r3(top) },
        bloklar: [{ ad: meta.blok || 'A Blok', katlar: katlarK }],
        ...(meta.analiz ? { analiz: meta.analiz } : {})
      };
    }
    const katlar = [...katMap].map(([ad, odalar]) => ({ ad, odalar }));
    const toplam = {};
    for (const [id, , birim, rx] of MOBIL_KALEMLER) {
      const t = (res.totals || []).find(x => x.group === 'oda' && rx.test(x.kalem || ''));
      if (t) { const v = birim === 'm2' ? t.m2 : birim === 'mtul' ? t.mtul : t.adet; if (v) toplam[id] = r3(v); }
    }
    return {
      bicim: 'metraj-mobil', surum: 1,
      proje: { id: meta.id || '', ad: meta.ad || 'Proje', kaynak: meta.kaynak || '', tarih: meta.tarih || '' },
      kalemler, toplam,
      bloklar: [{ ad: meta.blok || 'A Blok', katlar }],
      ...(meta.analiz ? { analiz: meta.analiz } : {})
    };
  }

  // Ülkeye göre ölçme kuralları: eşikten küçük ya da eşit boşluk o kalemde düşülmez (übermessen / "no deduction for voids").
  // Kaynaklar: VOB/C DIN 18350 ve 18363 5.3.1 (sıva, boya 2,5 m²), DIN 18352 5.3.1 (fayans 0,1 m²), DIN 18330 (duvar 2,5 m²),
  // 5.3.2 (uzunlukta ≤ 1 m kesinti), 5.2.3 (yanak her zaman ayrı); RICS NRM2 iş bölümü 28 not 3 (bitirme ≤ 1 m² düşülmez),
  // iş bölümü 14 (duvarda ≤ 0,5 m², ikincil kaynaklardan), yanaklar dar genişlik olarak ayrı.
  const KURALLAR = {
    // tr duvar: ÇŞB 2026 birim fiyat analizleri, duvar pozları ölçüsü: 0,10 m² den küçük boşluk düşülmez (0,10 un kendisi düşülür)
    tr: { kod: 'tr', ad: 'Türkiye', siva: 0, fayans: 0, duvar: 0.0999, alcipan: 0.4999, /* 15.530: 0,50 m² den küçük boşluk düşülmez */ cephe: 0, supBosluk: 0, yanakAyri: false, not: 'bütün kapı ve pencereler düşülür (duvar örgüsünde 0,10 m² den küçük boşluk düşülmez); yanaklar sıvaya eklenir' },
    de: { kod: 'de', ad: 'Almanya (VOB/C)', siva: 2.5, fayans: 0.1, duvar: 2.5, cephe: 2.5, supBosluk: 1.0, yanakAyri: true, not: 'DIN 18350/18363: 2,5 m²ye kadar boşluk sıva ve boyadan düşülmez; DIN 18352: fayansta 0,1 m² üstü düşülür; DIN 18330: duvarda 2,5 m²; süpürgelikte 1 m ye kadar kesinti düşülmez; yanaklar ayrı mtül' },
    uk: { kod: 'uk', ad: 'İngiltere (RICS NRM2)', siva: 1.0, fayans: 1.0, duvar: 0.5, cephe: 1.0, supBosluk: 0, yanakAyri: true, not: 'NRM2 iş bölümü 28: 1 m²ye kadar boşluk bitirmelerden düşülmez; duvarda 0,5 m²; yanaklar dar genişlik olarak ayrı mtül' },
    // İspanya: bağlayıcı ulusal kural yok; en yaygın ölçüt CYPE Generador de precios: guarnecido/enlucido ve boyada 4 m² altı
    // düşülmez, büyük boşlukta yalnız 4 m² yi aşan kısım düşülür; alicatado 3 m² üstü düşülür; yanak birim fiyata dahildir
    es: { kod: 'es', ad: 'İspanya (CYPE ölçütü)', siva: 4, sivaFazla: true, fayans: 3, duvar: 0, cephe: 0, supBosluk: 0, yanakAyri: false, yanakDahil: true, not: 'CYPE Generador de precios: sıva ve boyada 4 m² altı boşluk düşülmez, büyük boşlukta 4 m² yi aşan kısım düşülür; fayansta 3 m² üstü düşülür; yanaklar birim fiyata dahil' },
    us: { kod: 'us', ad: 'ABD (ulusal kural yok)', siva: 0, fayans: 0, duvar: 0, cephe: 0, supBosluk: 0, yanakAyri: false, not: 'ABD de bağlayıcı ulusal ölçme kuralı yok; bütün boşluklar düşüldü' }
  };
  // öbür ülkeler ve boya, sıva, ince duvar gibi ayrımlar ülke kaydından gelir (ulke.js); eski beş kural aynen kalır
  const UL = root.MetrajUlke || (() => { try { return typeof require !== 'undefined' ? require('./ulke.js') : null; } catch (e) { return null; } })();
  if (UL) for (const u of UL.VERI) { const k = UL.motorKural(u.kod); if (!KURALLAR[u.kod] || u.kod === 'us') KURALLAR[u.kod] = k; else if (u.kod !== 'tr') Object.assign(KURALLAR[u.kod], { dogru: k.dogru, not: k.not }); }
  /** Çizimdeki oda adlarının dilinden ülke: Türkçe → tr, Almanca → de, İngilizce → uk (çizim birimi inç/fit ise us). */

  // ---------------- proje türü: mimari, statik, elektrik, mekanik, vaziyet/peyzaj; blok ve ada/parsel ----------------
  // Toplu yüklenen dosyalarda hangisinin hangi proje olduğunu anlamak için: dosya adı, katman adları (her katmandaki öğe sayısıyla
  // ağırlıklı), antet ve pafta başlıkları, blok (INSERT) adları ve çizim içeriği (oda adları, kalıp elemanları) birlikte puanlanır.
  const DISIPLIN = {
    mimari: { ad: 'Mimari proje', katman: /DUVAR|WALL|KAPI|DOOR|PENCERE|WINDOW|DOGRAMA|TEFRIS|MOBILYA|MAHAL|(^|[^A-Z])GMM|A-WALL|A-DOOR|MERDIVEN|SIVA|KUPESTE|KORKULUK|FERFORJE|IZDUSUM|KORKASA|SUPURGELIK/, yazi: /MIMARI (UYGULAMA )?PROJE|MIMARI AVAN|MIMAR(LIK)? PROJE|ARCHITECTURAL|KAT PLANI|BAGIMSIZ BOLUM PLANI|MAHAL LISTESI|YANGIN TAHLIYE/ },
    statik: { ad: 'Statik (betonarme) proje', katman: /KOLON|COLUMN|KIRIS|BEAM|PERDE|DONATI|REBAR|(^|[^A-Z])LGP|SLAB|RADYE|S-COL|S-BEAM|ETRIYE|NERVUR|ASMOLEN|HASIR|PASPAYI|KALIP/, yazi: /STATIK PROJE|BETONARME (UYGULAMA )?PROJE|KALIP PLANI|TEMEL PLANI|DONATI|ST4|STA4|IDECAD|PROBINA|BETON SINIFI|C\d{2}\/\d{2}|S420|B420/ },
    elektrik: { ad: 'Elektrik projesi', katman: /ELEKTRIK|(^|[^A-Z])ELK|AYDINLATMA|(^|[^A-Z])AYD|PRIZ|ANAHTAR|ARMATUR|LAMBA|(^|[^A-Z])PANO|KABLO|ZAYIF ?AKIM|(^|[^A-Z])DATA|TELEFON|CCTV|ALGILAMA|TOPRAKLAMA|PARAFUDR|E-LIGHT|E-POWER/, yazi: /ELEKTRIK (TESISAT )?PROJE|AYDINLATMA PLANI|PRIZ PLANI|ZAYIF AKIM|KUVVETLI AKIM|TEK HAT SEMASI|KOLON SEMASI|PANO SEMASI/ },
    mekanik: { ad: 'Mekanik tesisat projesi', katman: /SIHHI|PIS ?SU|TEMIZ ?SU|KALORIFER|RADYATOR|DOGALGAZ|HAVALANDIRMA|(^|[^A-Z])KANAL|SPRINKLER|YANGIN TESISAT|(^|[^A-Z])BORU|VRF|KLIMA|ISITMA|SOGUTMA|M-HVAC|P-PIPE|TESISAT|(^|[^A-Z])HVL|TESHIN|MEKANIK|YAGMUR ?SUYU/, yazi: /MEKANIK (TESISAT )?PROJE|SIHHI TESISAT|ISITMA TESISAT|DOGALGAZ (TESISAT )?PROJE|HAVALANDIRMA PROJE|YANGIN TESISAT|KOLON SEMASI/ },
    vaziyet: { ad: 'Vaziyet / harita / peyzaj', katman: /PARSEL|IMAR|KADASTRO|HALIHAZIR|NKOT|CEKME|PEYZAJ|BITKI|AGAC|SULAMA|LANDSCAPE|(^|[^A-Z])YOL([^A-Z]|$)/, yazi: /VAZIYET PLANI|APLIKASYON|HALIHAZIR|PEYZAJ|BITKISEL|BITKI (MAHAL )?LISTESI|SULAMA (ALT ?YAPI )?PROJE|AGACLANDIRMA|CEVRE DUZENLEME|KADASTRO|IMAR DURUMU/ }
  };
  /**
   * Kapsama: plandaki oda yazılarının (alanı yazılı etiket ya da belirgin oda adı) kaçı ölçülen bir odaya düşüyor. Hiçbir metraj sayısını değiştirmez.
   * Döner: { n, olculen, yok: [{ ad, alan, plan, x, y }] } | null
   */
  function odaYazilari(rooms, plans, texts, adlar) {
    const alanOf = t => { const s = String(t.text || '').replace(/\s+/g, ' ').trim(); if (s.length > 34 || /EMSAL|TOPLAM|BR[UÜ]T|NET|INSAAT|PARSEL|KULLANIM|TABAN|TOTAL|GROSS/.test(norm(s))) return null; const m = s.match(/(\d{1,4}(?:[.,]\d{1,2})?) ?(?:m²|m2|M²|M2)/); return m ? +m[1].replace(',', '.') : null; };
    const kutu = plans.filter(q => q.bbox && (q.rooms || []).length), icinde = q => kutu.find(k => q.x > k.bbox.x0 - 0.3 && q.x < k.bbox.x1 + 0.3 && q.y > k.bbox.y0 - 0.3 && q.y < k.bbox.y1 + 0.3);
    const U = [], uz = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), pl = t => kutu.length ? icinde(t.p) : null, var_ = t => t.p && (!kutu.length || pl(t));
    const A = texts.filter(t => { const v = alanOf(t); return v >= 0.5 && v < 5000 && var_(t); }), N = adlar.filter(t => var_(t) && nameScore(t.text) >= 4 && !ODA_DEGIL.test(norm(t.text)) && !/FRANSIZ|['"]{2}|\S \S+ \S+ \S*(DIR|DUR|TIR)\b/.test(norm(t.text)));
    const K = new Map(); for (const t of A) { const k = Math.round(t.p.x) + ',' + Math.round(t.p.y); (K.get(k) || K.set(k, []).get(k)).push(t); }
    const kul = new Set(), yakin = (q, d) => { const L = [], r = Math.ceil(d); for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (const t of K.get((Math.round(q.x) + i) + ',' + (Math.round(q.y) + j)) || []) if (!kul.has(t) && uz(t.p, q) <= d) L.push(t); return L.sort((a, b) => uz(a.p, q) - uz(b.p, q))[0]; };
    for (const t of N) { const o = U.find(u => u.p && uz(u.p, t.p) < Math.max(0.5, 3 * (t.h || 0.15))); if (o) { o.L.push(t.p); continue; } const a = yakin(t.p, Math.max(1, Math.min(2, 6 * (t.h || 0.15)))); if (a) kul.add(a); U.push({ ad: String(t.text).replace(/\s+/g, ' ').trim(), alan: a ? alanOf(a) : null, p: t.p, L: a ? [t.p, a.p] : [t.p] }); }
    for (const t of A) if (!kul.has(t) && !U.some(u => u.alan === alanOf(t) && uz(u.p, t.p) < 2)) { kul.add(t); let ad = '', d = 1.6; for (const x of texts) if (x !== t && x.p && Math.abs(x.p.x - t.p.x) < d && Math.abs(x.p.y - t.p.y) < d && alanOf(x) === null && /[A-Za-zÇĞİÖŞÜçğıöşü]{3}/.test(x.text)) { const u = uz(x.p, t.p); if (u < d) { d = u; ad = String(x.text).replace(/\s+/g, ' ').trim(); } } U.push({ ad: ad.slice(0, 40), alan: alanOf(t), p: t.p, L: [t.p] }); }
    if (!U.length) return null;
    const B = rooms.filter(r => r.pts && r.pts.length > 2).map(r => ({ r, b: bbox(r.pts) }));
    const kenar = (q, P) => { let d = Infinity; for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length], dx = c.x - a.x, dy = c.y - a.y, t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1))); d = Math.min(d, Math.hypot(a.x + t * dx - q.x, a.y + t * dy - q.y)); } return d; };
    const yok = []; for (const u of U) { const ok = B.some(({ r, b }) => u.L.some(q => q.x > b.x0 - 0.4 && q.x < b.x1 + 0.4 && q.y > b.y0 - 0.4 && q.y < b.y1 + 0.4 && (inPoly(q, r.pts) || kenar(q, r.pts) < 0.35)) || (u.alan && r.drawnArea && Math.abs(r.drawnArea - u.alan) < 0.006 && u.p.x > b.x0 - 6 && u.p.x < b.x1 + 6 && u.p.y > b.y0 - 6 && u.p.y < b.y1 + 6)); if (!ok) { const k = kutu.length ? icinde(u.p) : null; yok.push({ ad: u.ad, alan: u.alan, plan: k ? k.name : '', x: u.p.x, y: u.p.y }); } }
    // adı çizimden gelen her oda ölçülmüş bir yazıdır; iki yazılı odalar (salon + mutfak) bir kez sayılır
    const olculen = Math.max(rooms.filter(r => r.named && !r.tahmin).length, U.length - yok.length); return { n: olculen + yok.length, olculen, yok };
  }
  function projeIpucuBul(prims, inserts, kalip, rooms) {
    const lc = new Map(); let toplam = 0;
    const metin = [];
    for (const p of prims) {
      lc.set(p.layer, (lc.get(p.layer) || 0) + 1); toplam++;
      if (p.t === 'text' && metin.length < 60000) metin.push(norm(String(p.text).split('\n')[0]).slice(0, 120));
    }
    const katman = {}, yazi = {}, nedenK = {};
    for (const [k, d] of Object.entries(DISIPLIN)) {
      let n = 0; const ad = [];
      for (const [L, c] of lc) if (d.katman.test(norm(L))) { n += c; if (ad.length < 4) ad.push(L); }
      katman[k] = toplam ? n / toplam : 0; nedenK[k] = ad;
      yazi[k] = metin.filter(t => t.length <= 80 && d.yazi.test(t)).length;
    }
    let blokAdi = 0;
    if (inserts) { const re = /PRIZ|LAMBA|ARMATUR|ANAHTAR|SPOT|DUY|SOCKET|LIGHT|SWITCH/; for (const ins of inserts) if (re.test(norm(ins.name || ''))) blokAdi++; }
    // blok harfi: "C BLOK", "BLOK B", "A-BLOK"
    const bf = {};
    metin.forEach(t => { const m = t.match(/(^|[^A-Z])([A-H])\s*-?\s*BLOK\b/) || t.match(/\bBLOK\s*-?\s*([A-H])\b/); if (m) { const h = m[2] || m[1]; bf[h] = (bf[h] || 0) + 1; } });
    const bloklar = Object.keys(bf).sort((a, c) => bf[c] - bf[a]);
    // ada / parsel
    let adaParsel = null;
    for (const t of metin) {
      const m = t.match(/(\d{2,6})\s*ADA\s*[,/-]?\s*(\d{1,4})\s*(NOLU\s*)?PARSEL/) || t.match(/ADA\s*(NO)?\s*[:=]?\s*(\d{2,6})\s*[,/ ]+\s*PARSEL\s*(NO)?\s*[:=]?\s*(\d{1,4})/);
      if (m) { adaParsel = m[4] ? m[2] + '/' + m[4] : m[1] + '/' + m[2]; break; }
    }
    const odaGuclu = rooms.filter(r => nameScore(r.name || r.autoName || '') >= 4).length;
    return { donTablo: metin.filter(t => DON_TABLO.test(t)).length, peyzaj: new Set(metin.filter(t => t.length <= 60 && /(PEYZAJ|BITKISEL|SULAMA|YAGMUR SUYU ALT ?YAPI)[A-Z ]*PROJE/.test(t))).size, tesisat: TES ? TES.ipuclari(prims, inserts) : null, katman, yazi, nedenK, blokAdi, bloklar, blokSay: bf, adaParsel, kalipN: (kalip && kalip.n) || 0, odaGuclu };
  }
  /**
   * Odaları ve metrajı çıkarmadan dosyanın ne olduğuna bakar (birden çok dosya birlikte yüklenince okuma sırası için): katmanlar, yazılar,
   * kalıp elemanları ve oda adları. prep: prepare() çıktısı. Döner: projeTuru() sonucu ve { kiris, kalipPlan, odaAdi }
   */
  function dosyaTani(prep, ad) {
    const prims = scalePrims(prep.fl, UNITS[prep.unitInfo && prep.unitInfo.unit] || 0.01).prims, texts = prims.filter(p => p.t === 'text'); let kalip = null; try { kalip = structuralModel(texts, prims); } catch (_) { /* kalıp yazısı okunamadı: tür öbür ipuçlarından */ }
    const G = new Set(); for (const t of texts) { const s = String(t.text || ''); if (s.length < 40 && nameScore(s) >= 4 && !ODA_DEGIL.test(norm(s))) G.add(norm(s.split('\n')[0]).replace(/[\d.\s-]+/g, ' ').trim()); }
    // aynı oda adı katlarda ve dairelerde yinelenir; ipucu, okunmuş modeldeki "adlı oda" sayısına yakın olsun diye yazılar sayılır
    const odaYazi = G.size >= 3 ? texts.filter(t => String(t.text || '').length < 40 && nameScore(String(t.text)) >= 4 && !ODA_DEGIL.test(norm(String(t.text)))).map(t => ({ name: String(t.text) })) : [];
    const T = projeTuru(ad, projeIpucuBul(prims, prep.fl.inserts, kalip, odaYazi)), KP = (kalip && kalip.plans || []).filter(p => p.title && !p.temel);
    return Object.assign(T, { kalipPlan: KP.length, kiris: KP.reduce((n, p) => n + (p.els || []).filter(e => e.k === 'beam' && !e.foot).length, 0), odaAdi: G.size });
  }
  /** Birlikte seçilen dosyaların okunma sırası: başka dosyanın hesabına yarayan önce gelir. Statiğin kolon ve kirişleri mimarinin duvarlarında kullanılır, bu yüzden statik önce, mimari sonda okunur. */
  const OKUMA_SIRASI = { statik: 0, mekanik: 1, elektrik: 1, vaziyet: 1, bilinmiyor: 2, mimari: 3 };
  /** Dosya adı + çizim ipuçlarından proje türü. Döner: { tur, ad, guven (0-1), blok, adaParsel, grup, nedenler[] } */
  function projeTuru(dosyaAdi, ip, elle) {
    if (elle && DISIPLIN[elle]) { const t = projeTuru(dosyaAdi, ip); return Object.assign(t, { oto: t.tur, tur: elle, ad: t.tur === elle ? t.ad : DISIPLIN[elle].ad, guven: 1, elle: true, nedenler: ['siz seçtiniz'] }); }
    ip = ip || { katman: {}, yazi: {}, nedenK: {}, bloklar: [] };
    const n = norm(String(dosyaAdi || '').replace(/\.[a-z0-9]+$/i, '').replace(/[_]+/g, ' '));
    const ADRX = { mimari: /MIMARI|MIMAR\b|ARCH|AVAN/, statik: /STATIK|BETONARME|KALIP|STRUCT|ST4|IDECAD/, elektrik: /ELEKTRIK|\bELK\b|AYDINLATMA|ELECTR/, mekanik: /MEKANIK|TESISAT|SIHHI|KALORIFER|DOGALGAZ|HVAC|SU TESISAT/, vaziyet: /VAZIYET|APLIKASYON|HARITA|HALIHAZIR|PEYZAJ|KADASTRO/ };
    const puan = {}, neden = {};
    for (const k of Object.keys(DISIPLIN)) {
      puan[k] = 0; neden[k] = [];
      if (ADRX[k].test(n)) { puan[k] += 5; neden[k].push('dosya adı'); }
      const kp = (ip.katman || {})[k] || 0;
      if (kp > 0.02) { puan[k] += Math.min(4, kp * 12); neden[k].push(`katmanlar (${(ip.nedenK[k] || []).filter(l => l !== '__PENCERE DOGRAMA').slice(0, 3).join(', ')}: öğelerin %${Math.round(kp * 100)})`); }
      const yz = (ip.yazi || {})[k] || 0;
      if (yz) { puan[k] += Math.min(3, 1 + Math.log2(yz)); neden[k].push(`başlık ve antet yazıları (${yz})`); }
    }
    // tesisat ve donatı kanıtları: tesisat projesinin altında bütün mimari plan altlık olarak durur, katman ve oda adı sayısı bu yüzden
    // mimariyi gösterir; çizimin türünü tesisatın kendi katmanları, başlığı ve etiketleri (çap, kanal ölçüsü, debi, ısı) belirler
    const alt = [];
    if (ip.tesisat && TES) {
      const ts = TES.turPuani(ip.tesisat);
      for (const t of ts) { puan[t.ana] += t.puan; neden[t.ana].push(...t.neden); if (t.kesin) alt.push(t); }
      const dn = ip.tesisat.etiket.donati;
      if (dn >= 60) { puan.statik += Math.min(6, 2 + Math.log2(dn / 50)); neden.statik.push(`${dn} donatı yazısı (adet, çap, boy)`); }
    }
    if (ip.donTablo >= 2) { puan.statik += 6; neden.statik.push(`${ip.donTablo} donatı özet tablosu`); }
    if (ip.peyzaj >= 2) { puan.vaziyet += Math.min(4, 1.5 * ip.peyzaj); neden.vaziyet.push(`${ip.peyzaj} peyzaj, sulama ve bitki paftası`); }
    if (ip.kalipN >= 20) { puan.statik += Math.min(4, ip.kalipN / 50); neden.statik.push(`${ip.kalipN} kalıp elemanı (kolon, kiriş, perde, döşeme)`); }
    if (ip.odaGuclu >= 5) { puan.mimari += Math.min(4, ip.odaGuclu / 10); neden.mimari.push(`${ip.odaGuclu} adlı oda`); }
    if (ip.blokAdi >= 20) { puan.elektrik += Math.min(3, ip.blokAdi / 40); neden.elektrik.push(`${ip.blokAdi} priz/lamba/anahtar bloğu`); }
    // altlık olarak duran mimari plan (ve statik antetindeki küçük vaziyet krokisi) asıl türün önüne geçemez
    const ana = alt.length ? alt[0].ana : (ip.tesisat && ip.tesisat.etiket.donati >= 100) || ip.donTablo >= 2 ? 'statik' : null;
    if (ana) for (const k of ['mimari', 'vaziyet']) puan[k] = Math.min(puan[k], puan[ana] * 0.5);
    const sira = Object.keys(puan).sort((a, c) => puan[c] - puan[a]);
    const tur = puan[sira[0]] >= 2 ? sira[0] : 'bilinmiyor';
    const guven = tur === 'bilinmiyor' ? 0 : Math.max(alt.length && alt[0].ana === tur && alt[0].b > 0 ? 0.85 : 0.3, Math.min(1, (puan[sira[0]] - (puan[sira[1]] || 0)) / Math.max(4, puan[sira[0]])));
    // blok: önce dosya adı, sonra çizimdeki en sık "X BLOK"
    let blok = null; const mb = n.match(/(^|[^A-Z])([A-H])\s*-?\s*BLOK\b/) || n.match(/\bBLOK\s*-?\s*([A-H])\b/);
    if (mb) blok = (mb[2] || mb[1]); else if (ip.bloklar && ip.bloklar.length === 1) blok = ip.bloklar[0];
    else if (ip.bloklar && ip.bloklar.length > 1 && ip.blokSay[ip.bloklar[0]] >= 3 * (ip.blokSay[ip.bloklar[1]] || 0)) blok = ip.bloklar[0];
    let adaParsel = ip.adaParsel || null;
    const ma = n.match(/(\d{3,6})\s*ADA\s*(\d{1,4})\s*PARSEL/) || n.match(/\b(\d{4,6})\s*-\s*(\d{1,4})\b/);
    if (ma) adaParsel = ma[1] + '/' + ma[2];
    // aynı projenin dosyaları: ada/parsel, yoksa dosya adından disiplin ve tarih sözcükleri atılmış kök
    const kok = n.replace(/\b(MIMARI|MIMAR|STATIK|BETONARME|KALIP|ELEKTRIK|MEKANIK|TESISAT|SIHHI|VAZIYET|PEYZAJ|PROJE(SI)?|UYGULAMA|AVAN|ADA|PARSEL|SON|REV\w*|[A-H]\s*-?\s*BLOK)\b/g, ' ').replace(/\d{1,2}[.]\d{1,2}[.]\d{2,4}|\(\d+\)/g, ' ').replace(/\s+/g, ' ').trim();
    const grup = adaParsel ? adaParsel + ' ada/parsel' : (kok || 'Proje');
    const altT = alt.filter(t => t.ana === tur);
    return { tur, alt: altT.map(t => t.k), altAd: altT.map(t => t.ad), ad: tur === 'bilinmiyor' ? 'Türü anlaşılamadı' : DISIPLIN[tur].ad + (altT.length ? ` (${altT.map(t => t.ad.toLocaleLowerCase('tr')).join(', ')})` : ''), guven: +guven.toFixed(2), blok, adaParsel, grup, nedenler: tur === 'bilinmiyor' ? [] : neden[tur], puan };
  }
  function ulkeBul(prims, unit) {
    const W = {
      tr: /(^|[^A-Z])(SALON|OTURMA|YATAK ODASI|MUTFAK|BANYO|ANTRE|HOL|KORIDOR|ODA|ODASI|MERDIVEN|DEPO|KILER|TUVALET|LAVABO|ISLAK HACIM|TERAS|ASANSOR|YEMEK|GIYINME|CAMASIR|SIGINAK|KAZAN DAIRESI|BEKLEME|TOPLANTI|MUDUR|ARSIV|SINIF|MESCIT|ABDESTHANE|NEZARETHANE|SAHANLIK)([^A-Z]|$)/,
      de: /(^|[^A-Z])(WOHNZIMMER|SCHLAFZIMMER|KINDERZIMMER|ARBEITSZIMMER|GASTEZIMMER|ZIMMER|KUCHE|BAD|DUSCHE|WC-RAUM|FLUR|DIELE|ABSTELLRAUM|TERRASSE|TREPPENHAUS|TREPPE|ESSEN|ESSZIMMER|HAUSWIRTSCHAFT|HWR|KELLER|TECHNIKRAUM|RAUM|ANKLEIDE|SPEISEKAMMER|WINDFANG|GARDEROBE|BURO|BESPRECHUNG)([^A-Z]|$)/,
      es: /(^|[^A-Z])(COCINA|DORMITORIO|BANO|ASEO|PASILLO|VESTIBULO|ESTAR|COMEDOR|TERRAZA|DESPACHO|LAVADERO|TRASTERO|HABITACION|RECIBIDOR|DISTRIBUIDOR|ESCALERA|GARAJE|ALMACEN|OFICINA|SALA|TENDEDERO|VESTIDOR)([^A-Z]|$)/,
      en: /(^|[^A-Z])(BEDROOM|KITCHEN|LIVING|LIVING ROOM|BATHROOM|ENSUITE|EN-SUITE|TOILET|HALL|HALLWAY|CORRIDOR|STORAGE|STORE|OFFICE|DINING|LAUNDRY|CLOSET|LOBBY|ENTRANCE|STAIR|STAIRS|UTILITY|LOUNGE|GARAGE|STUDY|PANTRY|BALCONY|LANDING|PLANT ROOM|MEETING ROOM|RECEPTION|WARDROBE|PORCH|FOYER)([^A-Z]|$)/
    };
    const say = { tr: 0, de: 0, es: 0, en: 0 }; let trHarf = 0, deHarf = 0, esHarf = 0, n = 0;
    for (const p of prims) {
      if (p.t !== 'text' || !p.text) continue;
      const ham = String(p.text).split('\n')[0].trim(); if (!ham || ham.length > 40) continue;
      if (/[ŞşĞğİı]/.test(ham)) trHarf++; if (/[ßÄä]/.test(ham)) deHarf++; if (/[ÑñÁáÉéÍíÓó]/.test(ham)) esHarf++;
      const t = norm(ham); let hit = false;
      for (const k in W) if (W[k].test(t)) { say[k]++; hit = true; }
      if (hit && ++n > 4000) break;
    }
    say.tr += trHarf * 0.5; say.de += deHarf * 0.5; say.es += esHarf * 0.5;
    const top = Object.entries(say).sort((a, b) => b[1] - a[1]);
    if (!(top[0][1] >= 3)) return { kod: 'tr', guven: 0, say, why: 'çizimde tanınan oda adı az; varsayılan Türkiye' };
    let kod = top[0][0]; if (kod === 'en') kod = (unit === 'inch' || unit === 'ft') ? 'us' : 'uk';
    const dil = { tr: 'Türkçe', de: 'Almanca', es: 'İspanyolca', en: 'İngilizce' }[top[0][0]];
    return { kod, guven: top[0][1] / (top[0][1] + top[1][1] || 1), say, why: `oda adları ${dil} (${Math.round(top[0][1])} ad${top[1][1] ? `, ${Math.round(top[1][1])} başka dilde` : ''})${kod === 'us' ? ', çizim birimi inç/fit' : ''}` };
  }

  /** Merdiven ve kolon metrajı (mimari plandan ön keşif). Merdiven: basamak adedi, basamak mtülü, kaplama (basamak üstü + rıht).
   *  Kolon: adet, kesit alanı, beton = kesit × kat yüksekliği, kalıp = çevre × (kat yüksekliği − döşeme). settings: { H, t, plans } */
  function merdivenKolon(model, settings) {
    const P = new Map((model.plans || []).map(p => [p.id, p])), t = settings.t >= 0 ? settings.t : 0.15, yuk = p => { const o = p && settings.plans && settings.plans[p.id]; return o && o.H > 0 ? o.H : p && p.H > 0 ? p.H : settings.H || 0; };
    const merdiven = [], kolon = []; const kop = id => (model.plans || []).filter(p => p.id === id || p.kopyaOf === id).length || 1;
    for (const m of model.merdivenler || []) { const p = P.get(m.plan); if (!p) continue;
      // alttan gelip bu katta biten kol, başladığı katın planında da çizilidir: iki kez sayılmaz. Bir bölümü kesilmiş merdivende basamak sayısı yazıdan alınır.
      if (m.inis || m.alttan && model.merdivenler.some(q => q !== m && q.plan !== m.plan && !q.alttan && q.yazili === m.yazili)) continue;
      if (/CATI/.test(norm((p.title || '') + ' ' + (p.name || ''))) && model.merdivenler.some(q => q.plan !== m.plan && !q.alttan && (q.yazili ? q.yazili === m.yazili : q.n === m.n))) continue; // çatı planında görünen, son kattan çıkan merdivendir
      const H = yuk(p), kat = m.katA && H > 0, eksik = m.yazili > m.n + 2 && m.n >= 0.5 * m.yazili, n = eksik ? m.yazili : m.n, c = n / m.n, r = eksik && m.riht > 0.1 ? m.riht : kat ? H / (m.rihtN || n) : m.riht > 0.1 && m.riht < 0.25 ? m.riht : 0.17, boy = c * m.cizgi.reduce((q, c) => q + Math.hypot(c.a.x - c.b.x, c.a.y - c.b.y), 0), ad = kop(m.plan);
      merdiven.push({ plan: p.id, kat: p.katAd || p.name, oda: m.odaAd || '', adet: ad, basamak: n, en: m.en, riht: r, kattanKata: kat, mtul: boy * ad, ust: m.alan * c * ad, on: boy * r * ad, kaplama: (m.alan * c + boy * r) * ad }); }
    const B = model.birlesik; if (B && B.tur === 'mimari') for (const k of B.kat) { if (!k.kolonKesin || k.kolon.length < 4) continue; const p = P.get(k.id), H = yuk(p), ad = kop(k.id), g = new Map(), ST = settings.statikKolon && settings.statikKolon.get(k.id), KL = ST || k.kolon; let A = 0, C2 = 0; for (const z of KL) { A += z.A; C2 += 2 * (z.w + z.h); const a = Math.round(Math.min(z.w, z.h) * 100), b = Math.round(Math.max(z.w, z.h) * 100), kk = a + '/' + b; g.set(kk, (g.get(kk) || 0) + 1); }
      kolon.push({ plan: k.id, kat: (p && (p.katAd || p.name)) || k.ad, adet: ad, statik: !!ST, n: KL.length * ad, alan: A * ad, H, beton: A * H * ad, kalip: C2 * Math.max(0, H - t) * ad, kesit: [...g.entries()].sort((x, y) => y[1] - x[1]).map(([x, v]) => ({ ad: x, n: v * ad })) }); }
    return { merdiven, kolon };
  }
  function compute(model, settings, roles) {
    const H = settings.H;
    const doorH = settings.doorH || 2.1, winH = settings.winH || 1.5;
    const roleOf = l => roles[l] || 'auto';
    const res = { rooms: [], outside: { key: null, name: 'Oda dışında kalanlar', rows: [] }, totals: [] };
    const byKey = {};

    const tSlab = settings.t >= 0 ? settings.t : 0.15;
    const yanak = settings.yanak >= 0 ? settings.yanak : 0.10, yanakDuvar = !!settings.yanakDuvar;
    // ölçme kuralı: elle seçilen ya da çizimdeki oda adlarından bulunan ülke
    const kOto = !settings.kural || settings.kural === 'oto';
    const K = KURALLAR[kOto ? (KURALLAR[settings.ulke] ? settings.ulke : (model.ulke && model.ulke.kod) || 'tr') : settings.kural] || KURALLAR.tr;
    res.kural = { kod: K.kod, ad: K.ad, not: K.not, esik: { siva: K.siva || 0, fayans: K.fayans || 0, duvar: K.duvar || 0, alcipan: K.alcipan || K.duvar || 0 }, oto: kOto, dogru: K.dogru || '', why: kOto ? (KURALLAR[settings.ulke] ? 'seçilen ülkenin kuralı' : model.ulke ? model.ulke.why : '') : 'elle seçildi' };
    settings = Object.assign({}, settings, { _K: K });
    const planOf = {};
    (model.plans || []).forEach(pl => { pl.rooms.forEach(k => { planOf[k] = pl; }); });
    const planH = pl => {
      if (!pl) return { H, src: 'girilen kat yüksekliği' };
      const o = settings.plans && settings.plans[pl.id];
      if (o && o.H > 0) return { H: o.H, src: 'elle girilen' };
      if (pl.H > 0) return { H: pl.H, src: pl.Hsrc };
      return { H, src: 'girilen kat yüksekliği' };
    };
    // mahal listesinde ıslak hacimlerle aynı duvar tipini taşıyan odalar da ıslak sayılır (ör. temizlik odası)
    const wetName = r => { const n = norm(r.autoName || ''); return RX.wet.test(n) || (/CAMASIR/.test(n) && !/CAMASIR MAK|CAMASIR (NIS|DOLAB)/.test(n)); };
    const ovOf = r => (settings.rooms && settings.rooms[r.key]) || {}, anaKey = k => String(k || '').replace(/#\d+$/, '');
    // balkon, teras: döşemesi su yalıtımı ister, bina duvarı iç sıva değil dış cephedir
    const balkonMu = r => { const o = ovOf(r); return /BALKON|TERAS|VERANDA|LOCA/.test(norm(o.name || r.autoName || '')) || (o.name === undefined && !!r.tahmin && r.tahmin.tur === 'balkon'); };
    const bosTurOf = r => { const o = ovOf(r); return o.bosluk !== undefined ? (o.bosluk ? (r.boslukTur || 'havabosluk') : null) : r.boslukTur || null; };
    // pencerenin denizliği bir tanedir: balkona ya da ışıklığa bakan pencerede yalnız iç odaya yazılır
    const odaK = new Map(model.rooms.map(r => [r.key, r])), denizlikYeri = w => { const R = w.rooms.map(k => odaK.get(k)).filter(r => r && !ovOf(r).off), e = R.find(r => !balkonMu(r) && !bosTurOf(r)) || R.find(r => !bosTurOf(r)) || R[0]; return e ? e.key : null; };
    // merdiven basamaklarının odada kapladığı yer döşeme değildir, basamak dibindeki duvar kenarı da düz süpürgelik değildir
    const basamakYeri = r => { if (r.merdivenBos) return { alan: r.area, boy: Infinity, bos: true }; const L = (model.merdivenler || []).filter(m => m.oda && anaKey(m.oda) === anaKey(r.key) && (m.st || m.no >= 3 || /MERDIVEN/.test(norm(r.autoName || '')))); const tasan = !(r.tahmin && /^(hol|merdiven)$/.test(r.tahmin.tur) && !(r.drawnArea > 0)) ? 0 : (model.merdivenler || []).reduce((t, m) => t + (m.plan !== r.plan || !m.basOda || m.altAlan || !(m.st || m.no >= 3) || !m.oda || anaKey(m.oda) === anaKey(r.key) ? 0 : m.basamak.reduce((q, g, i) => q + (m.basOda[i] === anaKey(r.key) ? Math.abs(polyArea(g)) : 0), 0)), 0);
      if (!(L.length || tasan > 0.005) || !r.pts) return null; const G = L.flatMap(m => m.basamak || []), P = r.pts, n = P.length, yon = polyArea(P) < 0 ? -1 : 1; const GA = L.flatMap(m => m.altBas || []); let boy = 0, altBoy = 0;
      if (G.length) for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], u = Math.hypot(b.x - a.x, b.y - a.y); if (u < 0.05) continue; const ux = (b.x - a.x) / u, uy = (b.y - a.y) / u, k = Math.max(1, Math.round(u / 0.05)); for (let j = 0; j < k; j++) { const t = (j + 0.5) / k * u, q = { x: a.x + ux * t - uy * yon * 0.12, y: a.y + uy * t + ux * yon * 0.12 }; if (G.some(g => inPoly(q, g))) { boy += u / k; if (GA.some(g => inPoly(q, g))) altBoy += u / k; } } }
      // yalnız bu odanın içindeki basamaklar; adı ve alanı yazılmamış hole taşan basamaklar da o holden düşülür
      const top = f => L.reduce((t, m) => t + (m.basOda ? f(m) : m.alan || 0), 0), alt = L.reduce((t, m) => t + (m.altAlan || 0), 0); return { alan: r.merdivenAlan ? 0 : Math.min(r.area, top(m => m.icAlan) + tasan), boy, alt, altBoy, dis: r.merdivenAlan ? -alt : Math.max(0, top(m => m.icAlan) + tasan - alt) }; };
    const wetTip = new Set();
    { const c = {};
      model.rooms.forEach(r => { const t = r.fin && r.fin.duvar; if (!t) return; const e = c[t] || (c[t] = { n: 0, w: 0 }); e.n++; if (wetName(r)) e.w++; });
      Object.entries(c).forEach(([t, e]) => { if (e.w >= 2 && e.w / e.n >= 0.6) wetTip.add(t); }); }
    for (const r of model.rooms) {
      const ov = (settings.rooms && settings.rooms[r.key]) || {};
      const pl = planOf[r.key];
      const ph = planH(pl);
      const Hk = ph.H > 0 ? ph.H : 0;
      // iki kat yüksek salon: üst kattaki parçanın döşemesi, alt kattakinin tavanı yoktur (öbür parça hesaptan çıkarılmışsa ikisi de burada kalır)
      const esVar = k => !!k && odaK.has(k) && !ovOf(odaK.get(k)).off && !bosTurOf(odaK.get(k)), altVar = esVar(r.altVar), ustVar = esVar(r.ustVar);
      const h = ov.h > 0 ? ov.h : Math.max(0, Hk - (ustVar ? 0 : tSlab));
      const wetT = !wetName(r) && !!(r.fin && r.fin.duvar && wetTip.has(r.fin.duvar));
      const wet = ov.wet !== undefined ? !!ov.wet : (wetName(r) || wetT);
      const bosTur = bosTurOf(r), balkon = !wet && !bosTur && balkonMu(r), giris = balkon && r.disTur === 'giris', girisDuvar = giris && !!pl && Number.isFinite(pl.kot) && pl.kot < -0.5 /* bu katın dış duvarı cephe toplamına girmez, duvar burada kalır */, bsm = bosTur ? null : basamakYeri(r), altZ = bsm && !balkon && bsm.alt > 0 ? bsm.alt : 0, zeminN = altVar ? 0 : !bsm ? r.area : bsm.bos ? 0 : balkon ? r.area - bsm.alan : Math.max(0, r.area - bsm.dis);
      const doors = model.doors.filter(d => d.rooms.includes(r.key));
      const wins = model.windows.filter(w => w.rooms.includes(r.key));
      const dh = d => Math.min(d.h || doorH, h), wh = w => Math.min(w.h || w.hVars || winH, h);
      // oda içi bölme kapısı (WC kabini gibi, iki yanı aynı oda): oda sınırı bu boşluktan geçtiği için boşluk çevrede zaten yok.
      // Yeniden düşülürse sıva iki kez eksilir (ör. WC kabin kapıları). Kapı üstündeki iki yüz eklenir.
      const icK = doors.filter(d => d.inner && d.rooms.length === 1);
      const disK = doors.filter(d => !icK.includes(d));
      const dWtum = disK.reduce((s2, d) => s2 + (d.kapak ? 0 : d.w), 0); // şaft kapağı yere inmez, süpürgeliği kesmez
      // süpürgelik: kurala göre kısa kesintiler (VOB/C 5.3.2: ≤ 1 m) düşülmez
      const camL = wins.filter(w => w.sill === 0 && (w.camYuz || w.giydirme)).reduce((s2, w) => s2 + w.w, 0); // yerden başlayan cam yüzün süpürgeliği yoktur
      const dW = disK.filter(d => d.w > K.supBosluk && !d.kapak).reduce((s2, d) => s2 + d.w, 0) + camL;
      // yanak derinliği: sabit (yanak, m) ya da çizimden (yanakDuvar): kapıda duvar kalınlığının yarısı (yanak iki odaya bölünür),
      // pencerede oda yüzünden pencere çizgisine kadar (çizgi yoksa duvarın yarısı); duvarı bulunamayan boşlukta sabit değer
      const wallT = o => (o.wall != null && model.walls && model.walls[o.wall] && model.walls[o.wall].t > 0.03 && model.walls[o.wall].t < 1) ? model.walls[o.wall].t : null;
      const depD = d => { const t = yanakDuvar ? wallT(d) : null; return t ? t / 2 : yanak; };
      const depW = w => {
        if (!yanakDuvar) return yanak;
        if (w.lines && w.lines.length && r.pts) { const dd = Math.min(...w.lines.map(q => distToBoundary(q, r.pts))); if (dd > 0.01 && dd < 0.6) return dd; }
        const t = wallT(w); return t ? t / 2 : yanak;
      };
      const dA = d => d.w * dh(d);
      const dus = a => a <= K.siva ? 0 : K.sivaFazla ? a - K.siva : a; // sıva/boya düşümü (İspanya: yalnız eşiği aşan kısım)
      // K.R: ülke kaydı; düşümü ve yanağı kalem kalem UL.dusum verir
      const dK = (kalem, liste, kapi) => liste.reduce((t, o) => { const q = UL.dusum(K.R, kalem, { w: o.w, h: kapi ? dh(o) : wh(o), kapi, H: h, t: wallT(o) || 0, der: yanak > 0 || yanakDuvar ? (kapi ? depD(o) : depW(o)) : 0 }); t.d += q.dus; t.y += q.yanak; if (!q.dus) t.n++; return t; }, { d: 0, y: 0, n: 0 });
      const kS = K.R ? [dK('siva', disK, true), dK('siva', wins, false)] : null, kB = K.R ? [dK('boya', disK, true), dK('boya', wins, false)] : null, kF = K.R ? [dK('fayans', disK, true), dK('fayans', wins, false)] : null;
      const doorA = kS ? kS[0].d : disK.reduce((s2, d) => s2 + dus(dA(d)), 0);
      const doorAF = kF ? kF[0].d : disK.filter(d => dA(d) > K.fayans).reduce((s2, d) => s2 + dA(d), 0);
      const icUst = icK.reduce((s2, d) => s2 + 2 * d.w * Math.max(0, h - dh(d)), 0);
      // iç kapı boşluğu çevrede yok; eşikten küçükse iki yüzde de duvar sayılır
      const icOv = th => icK.filter(d => dA(d) <= th).reduce((s2, d) => s2 + 2 * dA(d), 0);
      const wA = w => w.w * wh(w);
      const winA = kS ? kS[1].d : wins.reduce((s2, w) => s2 + dus(wA(w)), 0);
      const winAF = kF ? kF[1].d : wins.filter(w => wA(w) > K.fayans).reduce((s2, w) => s2 + wA(w), 0);
      const nUst = kS ? kS[0].n + kS[1].n : disK.filter(d => dA(d) <= K.siva).length + wins.filter(w => wA(w) <= K.siva).length;
      const yanD = disK.reduce((s2, d) => s2 + (2 * dh(d) + d.w) * depD(d), 0), yanW = wins.reduce((s2, w) => s2 + (2 * wh(w) + w.w) * depW(w), 0);
      const yan0 = yanak > 0 || yanakDuvar ? yanD + yanW : 0;
      // VOB/C ve NRM2'de yanaklar duvar alanına eklenmez, ayrı uzunluk kalemidir
      const yan = kS ? kS[0].y + kS[1].y : K.yanakAyri || K.yanakDahil ? 0 : yan0;
      const yanL = K.yanakAyri ? disK.reduce((s2, d) => s2 + 2 * dh(d) + d.w, 0) + wins.reduce((s2, w) => s2 + 2 * wh(w) + w.w, 0) : 0;
      const extra = ov.extraDeduct > 0 ? ov.extraDeduct : 0;
      const openL = r.openLen > 0 ? r.openLen : 0;
      // alçak tavanlı bölge: o bölgenin duvarı kısalır, iki tavan arasındaki düşey yüz eklenir
      const TB = (!(ov.h > 0) && !bosTur && r.tavanBolge || []).filter(z => h - z.fark >= 1.8), tbD = TB.reduce((t, z) => t + z.duvar * z.fark, 0), tbB = TB.reduce((t, z) => t + z.basamak * z.fark, 0);
      const wallG = Math.max(0, (r.perim - openL) * h - tbD + tbB);
      // oda çizgisinin içinde kalan bölmelerin (WC, duş kabini) ve serbest kolonların yüzü: çevrede yoktur, sıva, seramik ve boyaya eklenir
      // fabrika, atölye, depo gibi büyük salonun ortasındaki kolonlar çoğunlukla prefabriktir, sıvanmaz: ayrı satırda gösterilir, sıvaya katılmaz
      const icAyri = !!r.icYuz && r.area > 500 && /FABRIKA|ATOLYE|URETIM|IMALAT|HANGAR|DEPO|ANTREPO|AMBAR|FACTORY|WORKSHOP|WAREHOUSE/.test(norm(r.autoName || r.name || '')), icB = !balkon && !bosTur && r.icYuz && !icAyri ? r.icYuz.boy : 0, icA = icB * h;
      const wallN = Math.max(0, wallG - doorA - winA - extra + yan + icUst + icOv(K.siva) + icA);
      // boyanın kuralı sıvadan ayrıysa (ABD, İtalya, Brezilya) boya alanı ayrı hesaplanır
      const wallB = kB ? Math.max(0, wallG - kB[0].d - kB[1].d - extra + kB[0].y + kB[1].y + icUst + icOv(K.R.boya !== undefined ? K.R.boya : K.siva) + icA) : wallN;
      // seramik yüksekliği verilmişse (ör. 2,40 m) ıslak hacimde seramik bu banda kadar; üstü boya
      const fH = settings.fayansH > 0 && settings.fayansH < h - 0.01 ? settings.fayansH : 0;
      const winBand = w => { const sl = w.sill != null ? w.sill : Math.max(0, h - wh(w) - 0.3); return w.w * Math.max(0, Math.min(fH, sl + wh(w)) - Math.min(fH, sl)); };
      const wallF = fH
        ? Math.max(0, (r.perim - openL) * fH - disK.filter(d => dA(d) > K.fayans).reduce((s2, d) => s2 + d.w * Math.min(dh(d), fH), 0) - wins.filter(w => wA(w) > K.fayans).reduce((s2, w) => s2 + winBand(w), 0) - extra + icB * fH)
        : Math.max(0, wallG - doorAF - winAF - extra + yan + icUst + icOv(K.fayans) + icA);
      // üstü açık terasın tavanı yoktur; otoparkın duvarı ve tavanı çıplak betondur. Çizimdeki mahal listesi yazıyorsa o geçerlidir
      const finY = Object.assign({}, r.fin || {}, ov.fin || {}), adN = norm(ov.name || r.autoName || ''), otopark = !bosTur && /OTOPARK/.test(adN) && !/HOL|MERDIVEN|ASANSOR|GIRIS/.test(adN), ciplakD = otopark && !finY.duvar, ciplakT = otopark && !finY.tavan;
      const ortu = balkon && r.ortu && !finY.tavan ? r.ortu : null, tavanN = ciplakT || ustVar ? 0 : ortu ? r.area * ortu.pay : r.area + (r.tavanEk || 0), tzY = settings.tezgahArasi || 0.6,
        // tezgâhın önündeki pencere: seramik bandına düşen kısmı kaplanmaz (sec verilirse yalnız o parçalarda)
        tzCam = sec => { let v = 0; for (const e of r.tezgahYer || []) { if (sec && !sec(e)) continue; const L = Math.hypot(e[2] - e[0], e[3] - e[1]); if (L < 0.05) continue; const ux = (e[2] - e[0]) / L, uy = (e[3] - e[1]) / L; for (const w of wins) { if (!(wA(w) > K.fayans)) continue; const m = w.esik ? { x: (w.esik[0].x + w.esik[1].x + w.esik[2].x + w.esik[3].x) / 4, y: (w.esik[0].y + w.esik[1].y + w.esik[2].y + w.esik[3].y) / 4 } : w.mid; if (!m) continue; const q = w.wall >= 0 && model.walls ? model.walls[w.wall] : null, ql = q && q.a ? Math.hypot(q.b.x - q.a.x, q.b.y - q.a.y) : 0; if (ql && Math.abs((q.b.x - q.a.x) * uy - (q.b.y - q.a.y) * ux) / ql > 0.17) continue;
          if (Math.abs((m.y - e[1]) * ux - (m.x - e[0]) * uy) > 0.45) continue; const t = (m.x - e[0]) * ux + (m.y - e[1]) * uy, en = Math.min(L, t + w.w / 2) - Math.max(0, t - w.w / 2); if (en <= 0.03) continue; const sl = w.sill != null ? w.sill : Math.max(0, h - wh(w) - 0.3); v += en * Math.max(0, Math.min(0.9 + tzY, sl + wh(w)) - Math.max(0.9, sl)); } } return v; },
        tez = !wet && !balkon && !bosTur && r.tezgah > 0 && settings.tezgahArasi !== 0 ? Math.max(0, r.tezgah * tzY - tzCam()) : 0, tezCam = tez > 0 ? r.tezgah * tzY - tez : 0;
      let rows = [];
      const doubts = [];
      const gecK = doors.filter(d => d.gecis), asnK = doors.filter(d => d.asansor), kapK = doors.filter(d => !d.gecis && !d.asansor);
      const lst = arr => { const c = {}; arr.forEach(o => { const k = (o.code ? o.code + ' ' : '') + fmt(o.w) + (o.h ? '×' + fmt(o.h) : ''); c[k] = (c[k] || 0) + 1; }); return Object.entries(c).map(([k, n]) => (n > 1 ? n + ' adet ' : '') + k).join(', '); };
      rows.push({ kalem: 'Zemin alanı (döşeme kaplaması)', m2: zeminN, group: 'oda', not: [altVar ? `salon iki kat yüksek: döşemesi alt katta (${odaK.get(r.altVar).autoName}) bir kez sayıldı` : '', !altVar && bsm && bsm.alan > 0.005 ? `oda alanı ${fmt(r.area)} m² − merdiven basamakları ${fmt(bsm.alan)} m²; basamak kaplaması Merdiven bölümünde` : '', !altVar && altZ > 0.005 ? `merdiven kolunun altında kalan ${fmt(altZ)} m² döşeme eklendi` : ''].filter(Boolean).join('; ') || undefined });
      if (tavanN > 0.005) rows.push({ kalem: 'Tavan alanı (tavan sıvası, boyası)', m2: tavanN, group: 'oda', not: tavanN < r.area - 0.005 ? `terasın %${Math.round(100 * ortu.pay)} kadarının üstünde ${ortu.kaynak === 'ust' ? ortu.ad : 'çatı'} var; açık kısmın tavanı yoktur` : r.tavanEk && !ciplakT && !ortu ? `en üst katta merdivenin üstü (${fmt(r.tavanEk)} m²) de tavandır` : undefined });
      if (ustVar) doubts.push(`Salon iki kat yüksek: üstündeki ${odaK.get(r.ustVar).autoName} ile aynı mekân, arada döşeme yok. Tavanı üst katta bir kez sayıldı.`);
      if (ortu && !ortu.pay) doubts.push(ortu.kaynak === 'ust' ? `Terasın üstü açık: ${ortu.ad} buraya kadar gelmiyor. Tavan sıvası ve boyası yazılmadı.` : ortu.kaynak === 'cati' ? 'Terasın üstü açık: çatı buraya kadar gelmiyor. Tavan sıvası ve boyası yazılmadı.' : 'Terasın üstünü örten kat ya da çatı bulunamadı; tavan sıvası ve boyası yazılmadı. Üstü kapalıysa tavanı ekleyin.');
      rows.push({ kalem: 'Oda çevresi', mtul: r.perim, group: 'oda' });
      rows.push({ kalem: 'Duvar alanı, brüt', m2: wallG, group: 'oda', not: (openL ? `(çevre ${fmt(r.perim)} m − duvarsız açık sınır ${fmt(openL)} m) × duvar yüksekliği ${fmt(h)} m` : `çevre ${fmt(r.perim)} m × duvar yüksekliği ${fmt(h)} m`) + TB.map(z => `; tavanı ${fmt(h - z.fark)} m olan ${fmt(z.alan)} m² yerde duvardan ${fmt(z.duvar * z.fark)} m² düşüldü, iki tavan arasındaki düşey yüz ${fmt(z.basamak * z.fark)} m² eklendi`).join('') });
      if (icA > 0.005) rows.push({ kalem: 'Oda içindeki bölme ve kolon yüzü (+)', m2: icA, group: 'oda', not: `oda çizgisinin içinde kalan duvar ve kolon yüzleri ${fmt(icB)} m × duvar yüksekliği ${fmt(h)} m; çevrede yoktur, ayrıca eklendi` });
      if (icAyri && !balkon && !bosTur && r.icYuz.boy * h > 0.005) rows.push({ kalem: 'Salon ortasındaki kolon yüzü (sıvaya katılmadı)', m2: r.icYuz.boy * h, group: 'oda', not: `${fmt(r.icYuz.boy)} m × duvar yüksekliği ${fmt(h)} m; fabrika, atölye ve depo kolonu çoğunlukla prefabriktir, sıvanmaz. Sıvanacaksa duvar sıvasına ekleyin` });
      if (doors.length || wins.length || extra) {
        const parts = [];
        if (disK.length) parts.push('kapı: ' + lst(disK));
        if (nUst) parts.push(`${K.ad} kuralıyla ${fmt(K.siva)} m²ye kadar ${nUst} boşluk düşülmedi`);
        if (K.sivaFazla && disK.concat(wins).some(o => (o.inner ? 0 : o.w * (o.rooms ? dh(o) : wh(o))) > K.siva)) parts.push(`büyük boşluklarda yalnız ${fmt(K.siva)} m²yi aşan kısım düşüldü`);
        if (K.yanakDahil) parts.push(`${K.ad}: yanaklar birim fiyata dahil, ayrı eklenmedi`);
        if (icK.length) parts.push(`oda içi bölme kapısı ${icK.length} adet düşülmedi (oda sınırı boşluktan geçiyor, boşluk çevrede yok); kapı üstündeki iki yüz eklendi: +${fmt(icUst)} m²`);
        if (wins.length) parts.push('pencere: ' + lst(wins));
        if (extra) parts.push('elle girilen ' + fmt(extra) + ' m²');
        rows.push({ kalem: 'Boşluk düşümü (kapı, pencere)', m2: -(doorA + winA + extra) + icUst + icOv(K.siva), group: 'oda', not: parts.join('; ') });
      }
      if (yanL > 0) rows.push({ kalem: 'Boşluk yanakları (ayrı, mtül)', mtul: yanL, group: 'oda', not: `${K.ad}: yanaklar duvar alanına eklenmez, uzunluk olarak ayrı ölçülür (kapılarda 2 yan + üst, pencerelerde 2 yan + üst)` });
      if (yan > 0) rows.push({ kalem: 'Boşluk yanakları (+)', m2: yan, group: 'oda', not: yanakDuvar ? `kapılar ${fmt(yanD)} m², pencereler ${fmt(yanW)} m²; derinlik çizimden: kapıda duvar kalınlığının yarısı, pencerede oda yüzünden doğramaya kadar; 2 yan + üst` : `${fmt(yanak * 100, 0)} cm yanak derinliği; kapılarda 2 yan + üst, pencerelerde 2 yan + üst` });
      if (balkon) {
        rows.push({ kalem: 'Dış sıva (balkonun bina duvarı)', m2: wallN, group: 'oda', strong: true, not: 'balkonun bina duvarı iç sıva değildir; dış cephe toplamında da yoktur, cephe sıvasına eklenir' });
        rows.push({ kalem: 'Dış cephe boyası (balkonun bina duvarı)', m2: wallN, group: 'oda' });
      } else if (!ciplakD) rows.push({ kalem: 'Duvar sıvası (net)', m2: wallN, group: 'oda', strong: true });
      if (ciplakD || ciplakT) rows.push({ kalem: 'Çıplak beton yüzey (otopark duvarı ve tavanı)', m2: (ciplakD ? wallN : 0) + (ciplakT ? r.area : 0), group: 'oda', not: `sıva ve boya yazılmadı: ${[ciplakD ? `duvar ${fmt(wallN)} m²` : '', ciplakT ? `tavan ${fmt(r.area)} m²` : ''].filter(Boolean).join(', ')}. Sıvanacaksa ya da boyanacaksa ekleyin` });
      if (balkon) { const don = Math.max(0, r.perim - dWtum - openL) * 0.30;
        rows.push({ kalem: 'Su yalıtımı (balkon zemini + 30 cm dönüş)', m2: zeminN + don, group: 'oda', not: `zemin ${fmt(zeminN)} m² + (bina duvarı − kapı genişlikleri) × 0,30 m = ${fmt(don)} m² dönüş` });
      } else if (wet && fH) {
        rows.push({ kalem: 'Duvar seramiği (ıslak hacim)', m2: wallF, group: 'oda', not: `(çevre${openL ? ' − açık sınır' : ''}) × ${fmt(fH)} m seramik yüksekliği − kapı ve pencerenin bu banda düşen kısmı` });
        rows.push({ kalem: 'Duvar boyası (seramik üstü)', m2: Math.max(0, wallN - wallF), group: 'oda', not: `sıva alanı − seramik; ${fmt(fH)} m üstündeki bant` });
      } else if (wet) rows.push({ kalem: 'Duvar seramiği (ıslak hacim, tam yükseklik)', m2: wallF, group: 'oda', not: 'ıslak hacimde duvar boyası yerine seramik alındı' + (K.fayans !== K.siva ? `; ${K.ad}: fayansta ${fmt(K.fayans)} m² üstü boşluk düşüldü` : '') + (wetT && ov.wet === undefined ? `; mahal listesinde duvar tipi (${r.fin.duvar}) ıslak hacimlerle aynı olduğu için ıslak sayıldı` : '') });
      else if (!ciplakD) { const tz = Math.min(tez, wallB); if (tz > 0.005) rows.push({ kalem: 'Duvar seramiği (mutfak tezgâh arası)', m2: tz, group: 'oda', not: `tezgâh boyu ${fmt(r.tezgah)} m × ${fmt(settings.tezgahArasi || 0.6)} m (tezgâh ile üst dolap arası)${tezCam > 0.005 ? ` − pencere ${fmt(tezCam)} m²` : ''}` });
        rows.push({ kalem: 'Duvar boyası', m2: wallB - tz, group: 'oda', not: [Math.abs(wallB - wallN) > 0.005 ? `${K.ad}: boyanın boşluk kuralı sıvadan ayrıdır` : '', tz > 0.005 ? `tezgâh arası seramik ${fmt(tz)} m² düşüldü` : ''].filter(Boolean).join('; ') || undefined }); }
      if (wet) { const don = Math.max(0, r.perim - dWtum - openL) * 0.30;
        rows.push({ kalem: 'Su yalıtımı (ıslak hacim zemini + 30 cm dönüş)', m2: (altVar ? 0 : r.area) + don, group: 'oda', not: `zemin ${fmt(altVar ? 0 : r.area)} m² + (çevre − kapı genişlikleri) × 0,30 m = ${fmt(don)} m² dönüş; duş bölgesinde duvara daha yükseğe çıkılıyorsa ayrıca ekleyin` }); }
      // döşemesi tesviye betonu, şap ya da perdahlı beton olan yerde kaplama yoktur, süpürgelik de yapılmaz (çizimde süpürgelik yazıyorsa yapılır)
      const supYok = !finY.supurgelik && !!finY.doseme && /TESVIYE|(^|[^A-Z])SAP([^A-Z]|$)|(BRUT|PERDAHLI|HELIKOPTER\w*|MASTAR|SAHA|GRO|NATUREL|CIPLAK) ?BETON/.test(norm(finY.doseme)) && !/SERAMIK|GRANIT|MERMER|PARKE|KARO|PVC|EPOKSI|VINIL|HALI|MOZAIK/.test(norm(finY.doseme));
      if (!wet && !ciplakD && !supYok && !altVar) {
        const sLt = Math.max(0, r.perim - dW - openL + (r.icSup || 0)), mL = bsm ? Math.min(sLt, bsm.boy) : 0, altS = altZ ? Math.min(mL, bsm.altBoy) : 0, sL = (camL > 0 && sLt - mL < 0.05 ? 0 : sLt - mL) + altS, supH = settings.supH > 0 ? settings.supH : 0;
        const nt = [r.icSup ? `elle eklenen duvarın iki yüzü ${fmt(r.icSup)} m` : '', dW ? (camL ? `çevre − kapı ve yerden başlayan cam genişlikleri (${fmt(dW)} m)` : `çevre − kapı genişlikleri (${fmt(dW)} m)`) : '', openL ? `duvarsız açık sınır ${fmt(openL)} m düşüldü` : '', K.supBosluk && dW - camL < dWtum ? `${K.ad}: ${fmt(K.supBosluk)} m ye kadar kapı kesintisi düşülmedi` : '', mL > 0.005 ? (bsm.bos ? 'merdiven boşluğu, döşemesi yok' : `merdiven basamaklarının yanındaki ${fmt(mL)} m ayrı satırda`) : '', altS > 0.005 ? `merdiven kolunun altındaki ${fmt(altS)} m duvar dibi dahil` : '', supH ? `m² = mtül × ${fmt(supH)} m süpürgelik yüksekliği${K.kod === 'tr' ? '; Bayındırlık döşeme kaplaması tariflerinde süpürgelik kaplama alanına eklenir' : ''}` : ''].filter(Boolean).join(' · ');
        rows.push({ kalem: 'Süpürgelik', mtul: sL, m2: supH ? sL * supH : undefined, group: 'oda', not: nt });
        if (mL > 0.005 && !bsm.bos) rows.push({ kalem: 'Süpürgelik, merdiven basamağı yanı', mtul: mL, group: 'oda', not: 'planda ölçülen yatay boy; basamağın çıkıntısını izleyen merdiven süpürgeliği' });
      }
      // denizlik: parapeti (h) 0 yazan pencere-kapının (balkon kapısı) denizliği yoktur
      // iki yere birden bakan pencerenin (oda ile balkon) denizliği yalnız iç odada
      const swT = wins.filter(w => w.sill !== 0), sw = swT.filter(w => denizlikYeri(w) === r.key);
      if (sw.length) rows.push({ kalem: 'Denizlik', mtul: sw.reduce((s2, w) => s2 + w.w, 0), objs: sw, group: 'oda', not: [swT.length < wins.length ? 'parapeti 0 olan pencere-kapı denizliğe girmedi' : '', sw.length < swT.length ? `${swT.length - sw.length} pencerenin denizliği öbür yüzündeki odada yazıldı` : ''].filter(Boolean).join('; ') || undefined });
      if (kapK.length) { const th = kapK.filter(d => d.tahmin); rows.push({ kalem: 'Kapı', adet: kapK.length, objs: kapK, group: 'oda', not: lst(kapK) + (th.length ? `; ${th.length} kapının yayı çizilmemiş, ${[...new Set(th.map(d => d.not))].join(', ')} bulundu (tahmin)` : '') }); }
      if (gecK.length) rows.push({ kalem: 'Kapısız geçiş', adet: gecK.length, objs: gecK, group: 'oda', not: lst(gecK) + '; duvardaki kapı genişliğinde boşluk, kanat çizgisi yok; üstü duvar sayıldı' });
      if (asnK.length) rows.push({ kalem: 'Asansör kapısı', adet: asnK.length, objs: asnK, group: 'oda', not: lst(asnK) });
      if (wins.length) rows.push({ kalem: 'Pencere', adet: wins.length, objs: wins, group: 'oda', not: lst(wins) });
      rows.push({ kalem: 'Hacim (bilgi)', m3: r.area * h - TB.reduce((t, z) => t + z.alan * z.fark, 0), group: 'oda' });
      if (!(Hk > 0) && !(ov.h > 0)) doubts.push('Kat yüksekliği bilinmiyor; duvar kalemleri hesaplanamadı.');
      if (bosTur) { // hava boşluğu, şaft, asansör kuyusu: döşeme, tavan, süpürgelik, boya yapılmaz; iç yüzü ayrı bilgi satırıdır
        const ad = bosTur === 'asansor' ? 'Asansör kuyusu' : bosTur === 'saft' ? 'Şaft' : 'Hava boşluğu', bh = ov.h > 0 ? ov.h : Hk > 0 ? Hk : 0;
        rows = rows.filter(x => /^(Oda çevresi|Kapı|Pencere|Asansör kapısı)/.test(x.kalem));
        rows.push({ kalem: `${ad} alanı (döşemede boşluk)`, m2: r.area, group: 'oda', not: 'döşeme kaplaması, tavan, süpürgelik ve boya hesabına girmez' });
        if (bh > 0) rows.push({ kalem: `${ad} iç duvar yüzü`, m2: Math.max(0, r.perim * bh - doorA - winA), group: 'oda', not: `çevre ${fmt(r.perim)} m × kat yüksekliği ${fmt(bh)} m − kapı ve pencere boşlukları; sıva ya da kaplama istenirse kullanılır` });
      }
      if (giris) { // bina girişinin sahanlığı: duvarı cephe toplamındadır, süpürgeliği ve su yalıtımı yoktur
        rows = rows.filter(x => /^(Zemin alanı|Tavan alanı|Oda çevresi|Kapı|Pencere|Hacim)/.test(x.kalem) || (girisDuvar && /^(Duvar alanı|Boşluk|Dış)/.test(x.kalem))); if (!girisDuvar) rows[0].not = [rows[0].not, 'bina girişinin sahanlığı; önündeki duvar dış cephe toplamındadır'].filter(Boolean).join('; '); }
      // 3 boyutluda elle eklenen ya da çıkarılan yüzeyler (settings.yuzey): kural ve yanak odanın kendi hesabıyla aynıdır, yalnız tek duvar yüzü için çalışır
      const yuzV = bosTur || !r.pts ? null : (kalem, y) => {
        if (y.tum) return /^Tavan/.test(kalem) ? { m2: r.area } : /^Zemin/.test(kalem) ? { m2: zeminN } : null;
        const P = r.pts, n = P.length, es = (a, b) => (Math.hypot(a.x - y.a.x, a.y - y.a.y) < 0.03 && Math.hypot(b.x - y.b.x, b.y - y.b.y) < 0.03) || (Math.hypot(a.x - y.b.x, a.y - y.b.y) < 0.03 && Math.hypot(b.x - y.a.x, b.y - y.a.y) < 0.03), ix = P.findIndex((a, i) => es(a, P[(i + 1) % n])); if (ix < 0) return null;
        const A = P[ix], B = P[(ix + 1) % n], L = Math.hypot(B.x - A.x, B.y - A.y), dseg = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy; let t = l ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy); };
        const ort = o => (o.esik ? { x: (o.esik[0].x + o.esik[1].x + o.esik[2].x + o.esik[3].x) / 4, y: (o.esik[0].y + o.esik[1].y + o.esik[2].y + o.esik[3].y) / 4 } : o.mid), yon = o => { const w = o.wall >= 0 && model.walls ? model.walls[o.wall] : null; if (!w || !w.a) return null; const l = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1; return { x: (w.b.x - w.a.x) / l, y: (w.b.y - w.a.y) / l }; };
        const buYuz = o => { if (!o.mid) return false; const m = ort(o), u = yon(o); let e = -1, eu = Infinity; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], l = Math.hypot(b.x - a.x, b.y - a.y); if (l < 0.02) continue; const d = dseg(m, a, b) + (l < o.w * 0.5 ? 0.15 : 0) + (u && Math.abs((b.x - a.x) * u.y - (b.y - a.y) * u.x) / l > 0.1 ? 1 : 0); if (d < eu) { eu = d; e = i; } } return e === ix; };
        const kD = disK.filter(buYuz), kW = wins.filter(buYuz), acL = (r.openSegs || []).reduce((t, q) => { if (dseg(q.a, A, B) > 0.012 || dseg(q.b, A, B) > 0.012) return t; return t + Math.hypot(q.b.x - q.a.x, q.b.y - q.a.y); }, 0), Ln = Math.max(0, L - acL), sig = v => Math.max(0, v);
        const yanV = yanak > 0 || yanakDuvar, hes = (kalemK, th, fazla) => { let d = 0; for (const [l, kapi] of [[kD, true], [kW, false]]) for (const o of l) { const H2 = kapi ? dh(o) : wh(o), a = o.w * H2; if (K.R) { const q = UL.dusum(K.R, kalemK, { w: o.w, h: H2, kapi, H: h, t: wallT(o) || 0, der: yanV ? (kapi ? depD(o) : depW(o)) : 0 }); d += q.dus - q.yanak; } else { d += a <= th ? 0 : fazla ? a - th : a; if (yanV && !K.yanakAyri && !K.yanakDahil) d -= (2 * H2 + o.w) * (kapi ? depD(o) : depW(o)); } } return sig(Ln * h - d); };
        const siva = () => hes('siva', K.siva, K.sivaFazla), tzL = (r.tezgahYer || []).reduce((t, e) => { const a = { x: e[0], y: e[1] }, b = { x: e[2], y: e[3] }; return dseg(a, A, B) < 0.02 && dseg(b, A, B) < 0.02 ? t + Math.hypot(b.x - a.x, b.y - a.y) : t; }, 0), fay = () => fH ? sig(Ln * fH - kD.filter(d => dA(d) > K.fayans).reduce((t, d) => t + d.w * Math.min(dh(d), fH), 0) - kW.filter(w => wA(w) > K.fayans).reduce((t, w) => t + winBand(w), 0)) : hes('fayans', K.fayans, false);
        if (/^(Duvar sıvası|Dış sıva)/.test(kalem)) return { m2: siva() }; if (/^(Duvar boyası$|Dış cephe boyası)/.test(kalem)) return { m2: sig((K.R ? hes('boya', K.siva, false) : siva()) - (tez > 0 ? tzL * tzY - tzCam(e => dseg({ x: e[0], y: e[1] }, A, B) < 0.02 && dseg({ x: e[2], y: e[3] }, A, B) < 0.02) : 0)) }; if (/^Duvar boyası \(seramik üstü\)/.test(kalem)) return { m2: sig(siva() - fay()) }; if (/^Duvar seramiği \(ıslak/.test(kalem)) return { m2: fay() };
        if (/^Süpürgelik$/.test(kalem)) { const v = sig(Ln - kD.filter(d => d.w > K.supBosluk).reduce((t, d) => t + d.w, 0)); return { mtul: v, m2: settings.supH > 0 ? v * settings.supH : undefined }; } return null; };
      let wallNd = 0; { const Y = yuzV && settings.yuzey ? settings.yuzey.filter(y => y.oda === r.key) : [], G = new Map(); for (const y of Y) { const v = yuzV(y.kalem, y); if (!v) continue; const g = G.get(y.kalem) || { n: 0, m2: 0, mtul: 0, a: 0 }; g.n++; g.m2 += v.m2 || 0; g.mtul += v.mtul || 0; if (v.mtul !== undefined) g.a = 1; G.set(y.kalem, g); }
        for (const [kalem, g] of G) { const x = rows.find(q => q.kalem === kalem), al = g.a ? 'mtul' : 'm2', bir = g.a ? 'mtül' : 'm²'; if (x) { const v = Math.min(g[al], x[al] || 0); if (/^(Duvar sıvası|Dış sıva)/.test(kalem)) wallNd = -v; x[al] = (x[al] || 0) - v; if (g.a && x.m2 !== undefined) x.m2 = Math.max(0, x.m2 - g.m2); x.not = (x.not ? x.not + '; ' : '') + `3 boyutluda ${g.n} yüzeyden elle çıkarıldı: −${fmt(v)} ${bir}`; }
          else { if (/^(Duvar sıvası|Dış sıva)/.test(kalem)) wallNd = g.m2; rows.push(Object.assign({ kalem, group: 'oda', elleYuz: true, not: `3 boyutluda ${g.n} yüzeye elle eklendi` }, g.a ? { mtul: g.mtul, m2: settings.supH > 0 ? g.m2 : undefined } : { m2: g.m2 })); } } }
      if (r.tahmin && ov.name === undefined && !/^çizimdeki yazı: /.test(r.tahmin.kanit[0] || '')) doubts.push(`Bu mekânın adı çizimde yazmıyor. "${String(r.autoName).replace(/ \(tahmin\).*$/, '')}" olduğu şundan anlaşıldı: ${r.tahmin.kanit.join(', ')} (güven %${Math.round(r.tahmin.guven * 100)}).`);
      const noLbl = model.doors.some(d => d.h && !d.elle) ? kapK.filter(d => !d.h).length : 0;
      if (noLbl) doubts.push(`${noLbl} kapının ölçü etiketi bulunamadı; genişlik çizimden, yükseklik varsayılan ${fmt(doorH)} m alındı.`);
      const wDiff = doors.filter(d => d.wDrawn);
      if (wDiff.length) doubts.push(`Kapı etiketi ile çizilen kapı genişliği farklı: ${wDiff.map(d => `${d.code} etikette ${fmt(d.w)} m, çizimde ${fmt(d.wDrawn)} m`).join('; ')}. Etiketteki ölçü kullanıldı.`);
      if (!r.autoName || /^Oda \d+$/.test(r.autoName)) doubts.push('Oda adı çizimde bulunamadı.');
      if (r.multiName) doubts.push(`İçinde birden çok oda adı var (${r.multiName.join(', ')}). Kapı boşluğu kapanmamış ya da iki oda tek sınırla çizilmiş olabilir.`);
      if (r.drawnArea && r.areaVerdict !== 'eksen' && !(r.yaziNeden && r.yaziNeden.tur === 'pencere') && Math.abs(r.drawnArea - (r.area - (r.nisPay || 0))) / r.area > 0.03) doubts.push(`Çizimde ${fmt(r.drawnArea)} m² yazıyor, hesaplanan ${fmt(r.area)} m² (fark %${fmt(Math.abs(r.drawnArea - r.area) / r.area * 100, 1)}).`);
      if (r.birlikte) doubts.push(`Çizimde yazan ${fmt(r.birlikte.yazi)} m², bu alan ile ${r.birlikte.ad} alanını aradaki bölme duvarıyla birlikte veriyor; ${r.birlikte.say ? r.birlikte.say : 'iki'} göz ayrı ölçüldü.`);
      if (r.dimChk && r.dimChk.bad.length) doubts.push(`Ölçü çizgisi ile oda kenarı farklı: ${r.dimChk.bad.map(b => `ölçü ${fmt(b.dim)} m, kenar ${fmt(b.edge)} m`).join('; ')}.`);
      if (r.areaVerdict === 'yazı' && r.dimChk && r.dimChk.ok.length && !r.dimChk.bad.length) doubts.push('Odanın içindeki ölçü çizgileri hesaplanan kenarlarla tutuyor; alan yazısı hatalı olabilir.');
      if (r.copiedFrom) doubts.push(`Aynı alan yazısı ${r.copiedFrom} odasında da var ve orada hesapla tutuyor; bu odadaki yazı oradan kopyalanmış olabilir.`);
      if (r.openGap) doubts.push(`Oda sınırı çizgisi açık; uçları arasındaki ${fmt(r.openGap * 100, 0)} cm kapatılarak hesaplandı.`);
      if (r.area > 400) doubts.push('Çok büyük bir alan; kat sınırı ya da bina dış hattı olabilir. Oda değilse "hesaba katma" kutusunu kaldırın.');
      const out = { key: r.key, dar: r.dar || 0, fin: Object.assign({}, r.fin || {}, ov.fin || {}), wallN: (bosTur || ciplakD || (giris && !girisDuvar) ? 0 : wallN) + wallNd, altVar: altVar || undefined, ustVar: ustVar || undefined, zeminN: bosTur ? r.area : zeminN, tavanN: bosTur ? 0 : tavanN, balkon, bosluk: bosTur, tahmin: r.tahmin || null, name: ov.name || r.yerelAd || r.autoName, autoName: r.autoName, trAd: r.yerelAd && r.yerelAd !== r.autoName ? r.autoName : undefined, code: r.code, h, H: Hk, Hsrc: ov.h > 0 ? 'elle girilen duvar yüksekliği' : ph.src, plan: pl ? pl.id : null, planName: pl ? pl.name : '', wet, area: r.area, perim: r.perim, pts: r.pts, rows, doubts, off: !!ov.off, src: r.src, drawnArea: r.drawnArea, notes: r.note ? String(r.note).split('; ').filter(Boolean) : [], dimOk: r.dimChk ? r.dimChk.ok.length : 0, doors, wins };
      if (yuzV) Object.defineProperty(out, 'yuz', { value: yuzV, enumerable: false }); // tek duvar yüzünün miktarı (3 boyutlu görünüm sorar)
      res.rooms.push(out);
      byKey[r.key] = out;
    }

    // katman kalemleri
    const agg = new Map(); // roomKey|layer|doubt → row
    function addRow(roomKey, layer, q, doubt, why) {
      const unitK = q.m2 !== undefined && q.mtul !== undefined ? 'b' : q.m2 !== undefined ? 'a' : 'l';
      const k = (roomKey || '-') + '|' + layer + '|' + unitK;
      let row = agg.get(k);
      if (!row) { row = { roomKey, layer, kalem: layer, m2: 0, mtul: 0, adet: 0, doubt: false, why: '', not: why || '', group: 'katman', hasM2: false, hasMtul: false }; agg.set(k, row); }
      else if (why && row.not && !row.not.includes(why) && row.not.length < 200) row.not += ' · ' + why;
      else if (why && !row.not) row.not = why;
      if (q.m2 !== undefined) { row.m2 += q.m2; row.hasM2 = true; }
      if (q.mtul !== undefined) { row.mtul += q.mtul; row.hasMtul = true; }
      row.adet++;
    }
    for (const it of model.items) {
      const role = roleOf(it.layer);
      if (settings.onlyExplicit && role === 'auto') continue; // sade görünüm: yalnız m²/mtül seçilen katmanlar
      const nl = norm(it.layer);
      const roomKey = (settings.itemMove && settings.itemMove[it.room + '|' + it.layer] !== undefined) ? settings.itemMove[it.room + '|' + it.layer] : it.room;
      const rh = roomKey && byKey[roomKey] ? byKey[roomKey].h : H;
      // Birim kalemden gelir, her satır tek birimlidir (m² ya da mtül). Seçilen birimin gerekçesi satırın notunda yazar.
      if (it.kind === 'closed') {
        const thinL = longSide(it.area, it.perim);
        const width = thinL > 0 ? it.area / thinL : 0;
        const thin = it.area > 0 && width <= 0.40 && thinL / Math.max(width, 1e-9) >= 4;
        const thinNote = `ince uzun kapalı şekil (genişlik ≈ ${fmt(width * 100, 0)} cm); mtül = eşdeğer dikdörtgenin uzun kenarı`;
        if (role === 'm2') addRow(roomKey, it.layer, { m2: it.area });
        else if (role === 'mtul' || role === 'stair') addRow(roomKey, it.layer, { mtul: thin ? thinL : it.perim }, false, thin ? thinNote : 'mtül = çevre');
        else if (role === 'both') addRow(roomKey, it.layer, { m2: it.area, mtul: thin ? thinL : it.perim }, false, 'iki birim de istendi');
        else if (RX.linear.test(nl)) addRow(roomKey, it.layer, { mtul: thin ? thinL : it.perim }, false, thin ? thinNote : 'katman adı uzunluk kalemi; mtül = çevre');
        else if (RX.vertical.test(nl)) addRow(roomKey, it.layer, { m2: (thin ? thinL : it.perim) * rh }, false, `duvar yüzeyi kalemi; m² = ${thin ? 'uzunluk' : 'çevre'} × ${fmt(rh)} m`);
        else if (thin && !RX.areaLayer.test(nl)) addRow(roomKey, it.layer, { mtul: thinL }, false, thinNote);
        else addRow(roomKey, it.layer, { m2: it.area });
      } else {
        const nearlyClosed = it.closedArea > 0.05 && it.gap !== undefined && it.gap <= Math.max(0.05, it.len * 0.02);
        const ncNote = nearlyClosed ? `uçlar arası ${fmt(it.gap * 100, 0)} cm kapatılarak alan alındı` : '';
        if (role === 'mtul' || role === 'stair') addRow(roomKey, it.layer, { mtul: it.len });
        else if (role === 'm2') addRow(roomKey, it.layer, nearlyClosed ? { m2: it.closedArea } : { m2: it.len * rh }, false, nearlyClosed ? ncNote : `açık çizgi; m² = uzunluk × ${fmt(rh)} m`);
        else if (role === 'both') addRow(roomKey, it.layer, { mtul: it.len, m2: nearlyClosed ? it.closedArea : it.len * rh }, false, 'iki birim de istendi');
        else if (RX.vertical.test(nl)) addRow(roomKey, it.layer, { m2: it.len * rh }, false, `duvar yüzeyi kalemi; m² = uzunluk × ${fmt(rh)} m`);
        else if (nearlyClosed && !RX.linear.test(nl)) addRow(roomKey, it.layer, { m2: it.closedArea }, false, ncNote);
        else addRow(roomKey, it.layer, { mtul: it.len }, false, RX.areaLayer.test(nl) ? 'açık çizgi: uzunluğu sayıldı; alan için bu katmanda kapalı çizgi gerekir' : '');
      }
    }
    for (const row of agg.values()) {
      if (!row.hasM2) row.m2 = undefined;
      if (!row.hasMtul) row.mtul = undefined;
      const target = row.roomKey && byKey[row.roomKey] ? byKey[row.roomKey] : res.outside;
      target.rows.push(row);
    }
    res.mahal = computeMahal(res.rooms);
    res.walls = computeWalls(model, settings, planH, tSlab, doorH, winH);
    res.facade = computeFacade(model, settings, planH, doorH, winH);
    if (res.facade) res.facade.balkonDuvar = res.rooms.filter(r => !r.off && r.balkon).reduce((t, r) => t + (r.wallN || 0), 0);
    const ORDER = ['Zemin', 'Tavan', 'Çıplak beton', 'Oda çevresi', 'Duvar alanı, brüt', 'Oda içindeki bölme', 'Salon ortasındaki kolon', 'Boşluk düşümü', 'Boşluk yanakları', 'Duvar sıvası', 'Duvar boyası', 'Dış sıva', 'Dış cephe boyası', 'Duvar seramiği', 'Su yalıtımı', 'Süpürgelik', 'Denizlik', 'Kapı', 'Kapısız geçiş', 'Asansör kapısı', 'Pencere', 'Hacim'];
    const ord = k => { const i = ORDER.findIndex(o => String(k).startsWith(o)); return i < 0 ? 99 : i; };
    const sortRows = rows => rows.sort((a, b) => (a.group === b.group ? 0 : a.group === 'oda' ? -1 : 1) || (a.group === 'oda' ? ord(a.kalem) - ord(b.kalem) : 0) || String(a.kalem).localeCompare(String(b.kalem), 'tr'));
    res.rooms.forEach(r => sortRows(r.rows));
    sortRows(res.outside.rows);

    // genel toplam
    const tot = new Map();
    const addT = (row, fromOutside) => {
      if (row.group === 'oda' && /^(Boşluk düşümü|Boşluk yanakları \(\+\)|Duvar alanı, brüt)/.test(row.kalem)) return;
      let name = row.kalem;
      const key = name;
      let t = tot.get(key);
      if (!t) { t = { kalem: name, m2: undefined, mtul: undefined, m3: undefined, doubt: false, why: '', group: row.group, rooms: 0, strong: row.strong }; tot.set(key, t); }
      if (row.m2 !== undefined) t.m2 = (t.m2 || 0) + row.m2;
      if (row.mtul !== undefined) t.mtul = (t.mtul || 0) + row.mtul;
      if (row.m3 !== undefined) t.m3 = (t.m3 || 0) + row.m3;
      if (row.adet !== undefined && row.group === 'oda') {
        if (row.objs) { // iki odaya açılan kapı her iki odada görünür; toplamda bir kez sayılır
          t.set = t.set || new Set(); row.objs.forEach(o => t.set.add(o)); t.adet = t.set.size;
          t.sum = (t.sum || 0) + row.adet;
        } else t.adet = (t.adet || 0) + row.adet;
      }
      t.rooms++;
      if (fromOutside) t.outside = true;
    };
    res.rooms.filter(r => !r.off).forEach(r => r.rows.forEach(row => addT(row)));
    res.outside.rows.forEach(row => addT(row, true));
    // kapı ve pencere çizelgesi (doğrama): tip ve ölçüye göre, kat kat
    const roomPlan = new Map(res.rooms.filter(r => !r.off).map(r => [r.key, r.planName || '']));
    const pNames = (model.plans || []).map(p => p.name), pOrd = n => { const i = pNames.indexOf(n); return i < 0 ? 999 : i; };
    // doğramanın cinsi (fiyatı değiştirir): cam cephe, camlı giriş kapısı, yangın ya da teknik oda kapısı, daire ve ev giriş kapısı; boş = PVC pencere, laminat iç kapı
    const mR = new Map((model.rooms || []).map(r => [r.key, r])), adN = new Map(res.rooms.map(r => { const m = mR.get(r.key) || r; return [r.key, { n: norm(r.name || m.autoName || ''), giris: m.disTur === 'giris' }]; })), adT = [...adN.values()].map(q => q.n), konut = adT.some(n => /MUTFAK/.test(n)) && adT.some(n => /YATAK/.test(n)), katHol = adT.some(n => /(KAT|BINA|APARTMAN) HOL/.test(n));
    const ortak = q => (katHol ? /(KAT|BINA|APARTMAN) HOL/ : /MERDIVEN|SAHANLIK/).test(q.n) && !/GEMICI/.test(q.n), evHol = q => /ANTRE|HOL|GIRIS|VESTIYER|KORIDOR|SALON/.test(q.n) && !q.giris && !ortak(q);
    const cinsOf = (o, kind) => {
      if (kind !== 'kapi') return o.giydirme || o.camYuz || (o.h >= 2.8 && !(o.sill > 0.3)) ? 'camcephe' : o.icBolme ? 'cambolme' : ''; // döşemeden tavana cam da PVC pencere değildir
      const R = (o.rooms || []).map(k => adN.get(k)).filter(Boolean); if (o.camKapi) return 'camkapi'; if (o.kapak || o.garaj) return 'metal';
      if (R.some(q => /YANGIN|KAZAN|TRAFO|SIGINAK|JENERATOR|TELEKOM|ENERJI ODA|ELEKTRIK (ODA|PANO)|ISI MERKEZ/.test(q.n))) return 'metal';
      if (o.anaGiris && R.length === 2 && o.w >= 0.8 && o.w <= 1.6 && adT.some(n => /MUTFAK/.test(n)) && adT.some(n => /YATAK|EBEVEYN|(^|[^A-Z])Y\. ?OD/.test(n)) && R.some(evHol)) return 'celik'; // evin ana giriş kapısı; iş yerinin girişi camlı kalır
      if (R.some(q => /ASANSOR/.test(q.n) && !/HOL|MAK(?!INE ?DAIRESIZ)/.test(q.n))) return 'asansor'; // kat kapısı asansörle gelir
      const dis = R.some(q => q.giris), ev = R.some(evHol), dam = q => /TERAS|BALKON|VERANDA/.test(q.n), hava = R.some(dam);
      if (o.w >= 0.8 && konut && o.w <= 1.3 && ev && (R.some(ortak) || dis || (R.length === 2 && R.some(q => /TERAS/.test(q.n)) && !R.some(q => /SALON/.test(q.n))))) return 'celik';
      // antreden dışarı açılan kapı evin giriş kapısıdır; çift kanatlısı 1,60 m'ye kadar olur. Kat holü olan binada dairenin girişi holdendir
      if (o.w >= 0.9 && o.w <= 1.6 && konut && !katHol && R.length === 2 && (R.some(q => /TERAS/.test(q.n)) || adT.filter(n => /MUTFAK/.test(n)).length <= 2) && hava && R.some(q => !dam(q) && /ANTRE|VESTIYER|RUZGARLIK|^GIRIS/.test(q.n))) return 'celik';
      if (o.w >= 0.8 && dis) return 'camkapi';
      if (o.w >= 0.6 && hava || o.balkonKapisi) return 'balkon';
      return o.w > 1.35 && o.w <= 2.4 && R.length === 2 && !/^P/i.test(o.code || '') ? 'cift' : ''; // iki yanı da bina içi: çift kanatlı iç kapı
    };
    const dogramaOf = (t, kind) => {
      if (!t || !t.set) return [];
      const g = new Map();
      t.set.forEach(o => {
        const hh = o.h || (kind === 'kapi' ? doorH : o.hVars || winH);
        const k = (o.code || '') + '|' + o.w.toFixed(2) + '|' + hh.toFixed(2) + '|' + (o.h ? o.hKaynak ? 'g' : '' : 'v') + '|' + cinsOf(o, kind);
        let e = g.get(k);
        if (!e) { e = { code: o.code || '', yerel: o.yerelKod || '', w: o.w, h: hh, hDef: !o.h || !!o.hVarsayim, hGor: !!(o.h && o.hKaynak), hKaynak: o.hKaynak || '', sill: o.sill, cins: cinsOf(o, kind), adet: 0, plans: new Map() }; g.set(k, e); }
        e.adet++;
        const pn = (o.rooms || []).map(x => roomPlan.get(x)).find(x => x !== undefined) || '';
        e.plans.set(pn, (e.plans.get(pn) || 0) + 1);
      });
      return [...g.values()].map(e => Object.assign(e, { alan: e.w * e.h * e.adet, boy: e.w * e.adet, plans: [...e.plans.entries()].sort((x, y) => pOrd(x[0]) - pOrd(y[0])) }))
        .sort((a, b) => (a.code ? 0 : 1) - (b.code ? 0 : 1) || a.code.localeCompare(b.code, 'tr', { numeric: true }) || b.w - a.w);
    };
    res.dograma = { kapi: dogramaOf(tot.get('Kapı'), 'kapi'), pencere: dogramaOf(tot.get('Pencere'), 'pencere'), doorH, winH };
    if (!res.dograma.kapi.length && !res.dograma.pencere.length) res.dograma = null;
    for (const t of tot.values()) {
      if (!t.set) continue;
      const by = new Map();
      t.set.forEach(o => { const k = o.code || (fmt(o.w) + ' m'); by.set(k, (by.get(k) || 0) + 1); });
      const parts = [...by.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), 'tr', { numeric: true })).map(([k, c]) => `${k}: ${c}`);
      t.why = (t.sum > t.adet ? `iki odaya açılanlar bir kez sayıldı (oda oda toplam ${t.sum}) · ` : '') + parts.slice(0, 14).join(', ') + (parts.length > 14 ? ' …' : '');
      delete t.set;
    }
    res.totals = sortRows(Array.from(tot.values()));
    res.roomCount = res.rooms.filter(r => !r.off).length;
    if (model.kalip && model.kalip.n) {
      const hs = (model.plans || []).map(pl => planH(pl).H).filter(x => x > 0).sort((a, b) => a - b);
      const Hk = settings.kalipH > 0 ? settings.kalipH : (hs.length ? hs[Math.floor(hs.length / 2)] : H);
      res.kalip = computeKalip(model.kalip, Hk || 0, tSlab);
      res.kalip.H = Hk;
      res.kalip.Hset = (model.kalip.plans || []).every(p => p.H > 0 || p.temel);
    }
    res.cati = computeCati(model, settings);
    try { res.denetim = zincirDenetimi(model, res); } catch (e) {
      res.denetim = [{ plan: '', tur: 'denetim', text: 'Metrajın tutarlılık denetimi tamamlanamadı. Teklif öncesinde miktarları elle doğrulayın.' }];
      if (typeof console !== 'undefined' && console.warn) console.warn('Zincir denetimi tamamlanamadı', e);
    }
    if (model.tesisat && TES) res.tesisat = TES.hesapla(model.tesisat, settings.tesisat);
    return res;
  }

  const NF = {};
  let LOC = 'tr-TR';
  /** Sayı biçimi: İngilizcede 1,234.56; Türkçe ve İspanyolcada 1.234,56. */
  function setLocale(d) { const L = d === 'en' ? 'en-GB' : 'tr-TR'; if (L !== LOC) { LOC = L; for (const k in NF) delete NF[k]; } }
  function fmt(v, d = 2) {
    if (v === undefined || v === null || !Number.isFinite(v)) return '';
    const f = NF[d] || (NF[d] = new Intl.NumberFormat(LOC, { minimumFractionDigits: d, maximumFractionDigits: d }));
    return f.format(v);
  }

  /** Dosya baytlarından belge (DXF). */
  function loadDxfBytes(bytes, onProgress) {
    return DXF.parseBytes(bytes, onProgress);
  }


  // ---------------- donatı (demir) metrajı: çizimdeki etiket yazılarından ----------------
  // "10ƒ12/20 l=310", "2x7ƒ8/20 l= 388", "12ƒ14+8ƒ12 l=145", "4ƒ14 mon. l= 825" gibi: adet × çap × boy (cm).
  // ST4 çapı "ƒ" (Ø'nin kod sayfası karşılığı) yazar; AutoCAD %%c → Ø. Boyu ya da adedi olmayan etiketler sayılmaz, listelenir.
  const DONATI_SYM = '[ƒØøΦφ⌀]';
  const DONATI_RX = new RegExp('(?:(\\d+)\\s*[xX×]\\s*)?(\\d+)\\s*' + DONATI_SYM + '\\s*(\\d{1,2})(?:\\s*\\/\\s*(\\d+))?((?:\\s*\\+\\s*\\d+\\s*' + DONATI_SYM + '\\s*\\d{1,2})*)([^=]*?)\\b[lL]\\s*=\\s*(\\d+(?:[.,]\\d+)?)');
  const DONATI_ANY = new RegExp(DONATI_SYM + '\\s*\\d{1,2}');
  const kgM = d => 0.00617 * d * d; // kg/m (ρ=7850 kg/m³)
  /** Boyu ayrı yazılmış etiketler (ör. "19Φ10/40" ile hemen sağındaki ya da altındaki "L=234"): ikisi tek etikete birleştirilir. */
  function donatiEsle(texts) {
    const A = [], L = [], adet = new RegExp('^\\D{0,12}(?:\\d+\\s*[xX×*]\\s*)?\\d+\\s*' + DONATI_SYM + '\\s*\\d{1,2}'), boy = /^\(?\s*[lL]\s*=\s*(\d+(?:[.,]\d+)?)\s*(?:cm)?\s*(alt|üst|ust|ilave|pilye|düz|duz|mon\.?|montaj)?\s*\)?$/i;
    for (const t of texts || []) { const s = String(t.s || ''); if (boy.test(s.trim())) L.push(t); else if (adet.test(s) && !/[lL]\s*=\s*\d/.test(s)) A.push(t); }
    if (L.length < 5 || !A.length) return texts;
    const G = new Map(), H = [...L].map(t => t.h || 0).sort((a, b) => a - b)[L.length >> 1] || 1, C = H * 30, kk = (x, y) => Math.floor(x / C) + ',' + Math.floor(y / C); for (const a of A) { const k = kk(a.x, a.y); if (!G.has(k)) G.set(k, []); G.get(k).push(a); }
    const aday = []; for (const l of L) { const r = (l.r || 0) * Math.PI / 180, ux = Math.cos(r), uy = Math.sin(r), h = l.h || H, cx = Math.floor(l.x / C), cy = Math.floor(l.y / C); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const a of G.get((cx + i) + ',' + (cy + j)) || []) { let dr = Math.abs((a.r || 0) - (l.r || 0)) % 360; if (dr > 180) dr = 360 - dr; if (dr > 3) continue; const dx = a.x - l.x, dy = a.y - l.y, al = (dx * ux + dy * uy) / h, yn = (-dx * uy + dy * ux) / h; // al: yazı doğrultusunda, yn: dik (yazı yüksekliği cinsinden)
          const yan = Math.abs(yn) < 0.4 && al < -1.5 && al > -28, ust = yn > 1 && yn < 2.3 && Math.abs(al) < 9, altta = yn < -1 && yn > -2.3 && Math.abs(al) < 9; if (!yan && !ust && !altta) continue; aday.push({ l, a, d: yan ? Math.abs(al) * 0.5 : Math.abs(yn) * 2 + Math.abs(al) * 0.7 + (altta ? 3 : 0) }); } }
    aday.sort((p, q) => p.d - q.d); const eA = new Map(), eL = new Set(); for (const c of aday) if (!eA.has(c.a) && !eL.has(c.l)) { eA.set(c.a, c.l); eL.add(c.l); }
    if (eA.size < 5) return texts;
    return texts.filter(t => !eL.has(t)).map(t => { const l = eA.get(t); return l ? Object.assign({}, t, { s: String(t.s).trim() + ' ' + String(l.s).trim().replace(/^\(/, '') }) : t; });
  }
  /** Paftada çap çap özet tablosu varsa (Brezilya: "Resumo do aço") o geçerlidir: etiketlerde eleman tekrarı ayrı yazıldığı için etiket toplamı eksik kalır */
  function donatiTablo(texts, etk) {
    const M = root.MetrajDonatiOzet || DOZ; if (!M) return null;
    let o = null; try { o = M.oku((texts || []).map(t => ({ s: t.s, x: t.x, y: t.y, h: t.h, l: t.l }))); } catch (e) { return null; } if (!o || !(o.toplam > 0)) return null;
    const src = new Map(); for (const t of o.tablolar) { if (!t.cap.length) continue; const s = src.get(t.l) || { layer: t.l, etiket: 0, kg: 0, byD: {} }; s.etiket++; for (const c of t.cap) { s.kg += c.kg; s.byD[c.d] = (s.byD[c.d] || 0) + c.kg; } src.set(t.l, s); }
    const kaynak = [...src.values()].sort((a, b) => b.kg - a.kg), n = kaynak.reduce((a, s) => a + s.etiket, 0);
    return { rows: o.rows, toplam: o.toplam, kaynak, dup: [], etiket: n, labels: kaynak, sayilmayan: [], sayilmayanAdet: 0, tablo: { adet: n, beton: o.beton, kalip: o.kalip, supheli: o.supheli.length, etiketKg: etk } };
  }
  function donati(texts) {
    texts = donatiEsle(texts); const lbl = [], skip = new Map();
    for (const t of texts || []) {
      const s = String(t.s || '').replace(/[ÿ\u0000-\u001f]/g, ' ');
      if (!DONATI_ANY.test(s)) continue;
      const m = s.match(DONATI_RX);
      if (!m) { const k = s.replace(/\s+/g, ' ').trim(); skip.set(k, (skip.get(k) || 0) + 1); continue; }
      const mult = m[1] ? +m[1] : 1, L = parseFloat(m[7].replace(',', '.')) / 100;
      if (!(L > 0) || L > 40) { skip.set(s.trim(), (skip.get(s.trim()) || 0) + 1); continue; }
      const parts = [[+m[2], +m[3]]];
      if (m[5]) for (const q of m[5].matchAll(new RegExp('(\\d+)\\s*' + DONATI_SYM + '\\s*(\\d{1,2})', 'g'))) parts.push([+q[1], +q[2]]);
      for (const [n, d] of parts) {
        if (d < 6 || d > 50 || !n) continue;
        lbl.push({ n: mult * n, d, L, layer: t.l, x: t.x, y: t.y, s: s.trim(), sig: `${mult * n}x${d}@${m[7]}` });
      }
    }
    // aynı donatının iki katmanda tekrar yazılması (ör. perde donatısı hem planda hem açılımda):
    // küçük katmanın etiketlerinin %80'i büyük katmanda birebir varsa, ortak olanları bir kez say
    const byLayer = new Map();
    lbl.forEach(l => { if (!byLayer.has(l.layer)) byLayer.set(l.layer, []); byLayer.get(l.layer).push(l); });
    const sigMap = a => { const m = new Map(); a.forEach(l => m.set(l.sig, (m.get(l.sig) || 0) + 1)); return m; };
    const layers = [...byLayer.keys()].sort((a, b) => byLayer.get(b).length - byLayer.get(a).length);
    const dup = [];
    for (let i = 0; i < layers.length; i++) for (let j = i + 1; j < layers.length; j++) {
      const A = byLayer.get(layers[i]), B = byLayer.get(layers[j]);
      if (!A.length || !B.length) continue;
      const sa = sigMap(A.filter(l => !l.dup)), sb = sigMap(B.filter(l => !l.dup));
      let c = 0; sb.forEach((v, k) => { if (sa.has(k)) c += Math.min(v, sa.get(k)); });
      const nb = B.filter(l => !l.dup).length;
      if (nb >= 5 && c / nb >= 0.8) {
        const left = new Map(); sa.forEach((v, k) => left.set(k, v));
        let kg = 0;
        B.forEach(l => { const v = left.get(l.sig); if (!l.dup && v) { l.dup = layers[i]; left.set(l.sig, v - 1); kg += l.n * l.L * kgM(l.d); } });
        dup.push({ layer: layers[j], same: layers[i], n: c, kg });
      }
    }
    const byD = {}, src = {};
    lbl.forEach(l => {
      if (l.dup) return;
      const kg = l.n * l.L * kgM(l.d);
      const o = byD[l.d] || (byD[l.d] = { d: l.d, adet: 0, boy: 0, kg: 0 });
      o.adet += l.n; o.boy += l.n * l.L; o.kg += kg;
      const s = src[l.layer] || (src[l.layer] = { layer: l.layer, etiket: 0, kg: 0, byD: {} });
      s.etiket++; s.kg += kg; s.byD[l.d] = (s.byD[l.d] || 0) + kg;
    });
    const rows = Object.values(byD).sort((a, b) => a.d - b.d);
    const toplam = rows.reduce((s, r) => s + r.kg, 0);
    const sayilmayan = [...skip].sort((a, b) => b[1] - a[1]);
    const tb = donatiTablo(texts, toplam); if (tb) return tb;
    return { rows, toplam, kaynak: Object.values(src).sort((a, b) => b.kg - a.kg), dup, etiket: lbl.filter(l => !l.dup).length, labels: lbl, sayilmayan, sayilmayanAdet: sayilmayan.reduce((s, x) => s + x[1], 0) };
  }

  // Katman içeriğinin geometrik özeti (metre cinsinden): kolon kesitine benzeyen dikdörtgenler, kapı yayları, merdiven basamakları.
  function layerGeometry(prims, k) {
    const g = {};
    const get = l => g[l] || (g[l] = { n: 0, closed: 0, colRect: 0, rects: 0, doorArc: 0, arcs: 0, segs: [], small: 0 });
    for (const p of prims) {
      if (p.t === 'text' || p.t === 'dim') continue;
      const s = get(p.layer); s.n++;
      if (p.t === 'arc') {
        s.arcs++; const deg = p.sweep * 180 / Math.PI, r = p.r * k;
        if (r >= 0.45 && r <= 1.5 && deg >= 70 && deg <= 110) s.doorArc++;
      } else if (p.t === 'poly' && p.closed && p.pts.length >= 4 && p.pts.length <= 5) {
        s.closed++;
        const P = p.pts.slice(0, 4).map(q => ({ x: q.x * k, y: q.y * k }));
        const sides = [0, 1, 2, 3].map(i => Math.hypot(P[(i + 1) % 4].x - P[i].x, P[(i + 1) % 4].y - P[i].y));
        const dots = [0, 1, 2, 3].map(i => { const a = P[i], b = P[(i + 1) % 4], c = P[(i + 2) % 4]; const ux = b.x - a.x, uy = b.y - a.y, vx = c.x - b.x, vy = c.y - b.y; return Math.abs(ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1); });
        if (dots.every(d => d < 0.05)) {
          s.rects++;
          const a = Math.min(sides[0], sides[1]), b = Math.max(sides[0], sides[1]);
          if (a >= 0.15 && b <= 1.2 && b / a <= 6) s.colRect++;
        }
      } else if (p.t === 'poly' && p.closed) s.closed++;
      else if (p.t === 'seg' && s.segs.length < 3000) {
        const L = Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y) * k;
        if (L >= 0.7 && L <= 2.2) s.segs.push({ x: (p.a.x + p.b.x) / 2 * k, y: (p.a.y + p.b.y) / 2 * k, ang: Math.atan2(p.b.y - p.a.y, p.b.x - p.a.x), L });
      }
    }
    // merdiven: aynı yönde, 24–34 cm arayla dizilmiş 5+ basamak çizgisi
    for (const l in g) {
      const s = g[l]; let best = 0;
      if (s.segs.length >= 5) {
        const byAng = new Map();
        for (const q of s.segs) { let a = ((q.ang % Math.PI) + Math.PI) % Math.PI; const kk = Math.round(a * 36 / Math.PI); if (!byAng.has(kk)) byAng.set(kk, []); byAng.get(kk).push(q); }
        for (const [kk, list] of byAng) {
          if (list.length < 5) continue;
          const a = kk * Math.PI / 36, nx = -Math.sin(a), ny = Math.cos(a), ux = Math.cos(a), uy = Math.sin(a);
          const byLine = new Map();
          for (const q of list) { const kk2 = Math.round((q.x * ux + q.y * uy) / 1.5); if (!byLine.has(kk2)) byLine.set(kk2, []); byLine.get(kk2).push(q.x * nx + q.y * ny); }
          for (const [, ds] of byLine) {
            ds.sort((x, y) => x - y); let run = 1;
            for (let i = 1; i < ds.length; i++) { const d = ds[i] - ds[i - 1]; if (d >= 0.24 && d <= 0.34) { run++; best = Math.max(best, run); } else if (d > 0.01) run = 1; }
          }
        }
      }
      s.stairRun = best; delete s.segs;
    }
    return g;
  }
  function inferRoleFromGeometry(s) {
    if (s.n < 2) return null;
    if (s.closed >= 3 && s.colRect >= 3 && s.colRect >= s.closed * 0.6 && s.colRect >= s.n * 0.4)
      return { role: 'column', why: `çizimden: ${s.colRect} kolon boyutunda dikdörtgen` };
    if (s.doorArc >= 2 && s.doorArc >= s.n * 0.3)
      return { role: 'door', why: `çizimden: ${s.doorArc} kapı yayı` };
    if (s.stairRun >= 5)
      return { role: 'stair', why: `çizimden: ${s.stairRun} basamak çizgisi` };
    return null;
  }

  // Duvar katmanı adı tanınmadıysa: oda yazılarından 8 yöne ışın at; duvar katmanı, odayı her yandan
  // 8–40 cm aralı iki paralel çizgiyle (duvarın iki yüzü) çevreleyen katmandır. Sıva/kaplama çizgisi
  // duvar çiftini dıştan sarar; o katman duvar sayılmaz.
  function inferWallLayers(fl, k, roles) {
    const labels = [];
    for (const p of fl.prims) if (p.t === 'text' && p.p && nameScore(p.text) >= 4) labels.push({ x: p.p.x * k, y: p.p.y * k });
    let yazisiz = false;
    if (labels.length < 4) { // oda adı yazılmamış çizim: duvar katmanı da bilinmiyorsa ışınlar düzenli aralıklı noktalardan atılır
      let dL = 0; for (const p of fl.prims) { const r = roles[p.layer]; if (r === 'room') { dL = 99; break; } if (r !== 'wall') continue; const P = p.pts || (p.a ? [p.a, p.b] : []); for (let i = 0; i + 1 < P.length; i++) { const L = Math.hypot(P[i + 1].x - P[i].x, P[i + 1].y - P[i].y) * k; if (L > 1) dL += L; } }
      if (dL > 25) return { list: [], score: {} }; // duvar katmanı biliniyor (yalnız kolon katmanı duvar sayılmaz)
      const kt = []; for (const p of fl.prims) { if (p.t !== 'seg' && p.t !== 'poly') continue; if (roles[p.layer] !== 'auto') continue; const b = bbox(p.pts || [p.a, p.b]); const w = (b.x1 - b.x0) * k, h = (b.y1 - b.y0) * k; if (Math.max(w, h) < 0.5 || Math.max(w, h) > 80) continue; kt.push({ x0: b.x0 * k, y0: b.y0 * k, x1: b.x1 * k, y1: b.y1 * k }); }
      if (kt.length < 30) return { list: [], score: {} };
      const kum = clusterBoxes(kt, 1.5).filter(b => Math.min(b.x1 - b.x0, b.y1 - b.y0) > 4 && Math.max(b.x1 - b.x0, b.y1 - b.y0) < 200 && b.members.length >= 20).sort((a, b) => b.members.length - a.members.length).slice(0, 6);
      labels.length = 0; for (const b of kum) { const ad = Math.max(1.1, Math.sqrt((b.x1 - b.x0) * (b.y1 - b.y0) / 260)); for (let x = b.x0 + 0.53; x < b.x1; x += ad) for (let y = b.y0 + 0.47; y < b.y1; y += ad) labels.push({ x, y }); }
      if (labels.length < 4) return { list: [], score: {} }; yazisiz = true;
    }
    const step = Math.max(1, Math.ceil(labels.length / 400));
    // 1 m'lik gözler; milyonlarca çizgide de hızlı kalsın diye çizgiler nesne yerine sayı dizilerinde tutulur, göz başına yalnız sıra numaraları yazılır
    const GS = 1, KK = 4194304, want = new Map(); let nG = 0;
    for (let li = 0; li < labels.length; li += step) { const ci = Math.floor(labels[li].x / GS), cj = Math.floor(labels[li].y / GS); for (let i = ci - 8; i <= ci + 8; i++) for (let j = cj - 8; j <= cj + 8; j++) { const q = i * KK + j; if (!want.has(q)) want.set(q, nG++); } }
    const katNo = new Map(), katAd = [], her = f => { for (const p of fl.prims) { if (p.t !== 'seg' && (p.t !== 'poly' || !p.pts)) continue; let l = katNo.get(p.layer); if (l === undefined) { katNo.set(p.layer, l = katAd.length); katAd.push(p.layer); } if (p.t === 'seg') f(p.a, p.b, l); else { const n = p.pts.length; for (let i = 0; i < (p.closed ? n : n - 1); i++) f(p.pts[i], p.pts[(i + 1) % n], l); } } };
    const goz = (u, v, f) => { const ax = u.x * k, ay = u.y * k, bx = v.x * k, by = v.y * k, x0 = Math.floor(Math.min(ax, bx) / GS), x1 = Math.floor(Math.max(ax, bx) / GS), y0 = Math.floor(Math.min(ay, by) / GS), y1 = Math.floor(Math.max(ay, by) / GS); if ((x1 - x0 + 1) * (y1 - y0 + 1) > 120) return; for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) { const g = want.get(i * KK + j); if (g !== undefined) f(g); } };
    const bas = new Int32Array(nG + 1); let nS = 0; her((u, v) => { let n = 0; goz(u, v, g => { bas[g + 1]++; n++; }); if (n) nS++; }); for (let g = 0; g < nG; g++) bas[g + 1] += bas[g];
    const AX = new Float64Array(nS), AY = new Float64Array(nS), BX = new Float64Array(nS), BY = new Float64Array(nS), LN = new Int32Array(nS), damga = new Int32Array(nS), dizi = new Int32Array(bas[nG]), son = bas.slice(0, nG); let si0 = 0;
    her((u, v, l) => { let n = 0; goz(u, v, g => { dizi[son[g]++] = si0; n++; }); if (n) { AX[si0] = u.x * k; AY[si0] = u.y * k; BX[si0] = v.x * k; BY[si0] = v.y * k; LN[si0] = l; si0++; } });
    const R = 8, dirs = []; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.07; dirs.push([Math.cos(a), Math.sin(a)]); }
    const score = {}, wrap = {}; let nr = 0;
    for (let li = 0; li < labels.length; li += step) {
      const q = labels[li];
      for (const [dx, dy] of dirs) {
        nr++; const hits = {};
        const bak = (i, j) => { const g = want.get(i * KK + j); if (g === undefined) return; for (let z = bas[g]; z < bas[g + 1]; z++) { const s = dizi[z]; if (damga[s] === nr) continue; damga[s] = nr;
          const ex = BX[s] - AX[s], ey = BY[s] - AY[s], den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) continue;
          const wx = AX[s] - q.x, wy = AY[s] - q.y, t = (wx * ey - wy * ex) / den, u = (wx * dy - wy * dx) / den;
          if (t <= 0 || t > R || u < 0 || u > 1) continue; const l = katAd[LN[s]]; (hits[l] || (hits[l] = [])).push(t); } };
        // ışın boyunca geçtiği hücreleri sırayla gez (DDA); yalnız o hücrelerdeki çizgilere bak
        { let i = Math.floor(q.x / GS), j = Math.floor(q.y / GS); const si = dx > 0 ? 1 : -1, sj = dy > 0 ? 1 : -1, tdx = Math.abs(GS / dx), tdy = Math.abs(GS / dy); let tx = ((dx > 0 ? (i + 1) * GS - q.x : q.x - i * GS)) / Math.abs(dx), ty = ((dy > 0 ? (j + 1) * GS - q.y : q.y - j * GS)) / Math.abs(dy);
          bak(i, j); while (Math.min(tx, ty) <= R) { if (tx < ty) { i += si; tx += tdx; } else { j += sj; ty += tdy; } bak(i, j); } }
        const pairs = {};
        for (const l in hits) { const h = hits[l].sort((a, b) => a - b); if (h.length >= 2 && h[1] - h[0] >= 0.08 && h[1] - h[0] <= 0.40) { score[l] = (score[l] || 0) + 1; pairs[l] = h; } }
        const ls = Object.keys(pairs);
        for (const a of ls) for (const b of ls) if (a !== b && pairs[b][0] < pairs[a][0] - 0.003 && pairs[b][1] > pairs[a][1] + 0.003) wrap[b] = (wrap[b] || 0) + 1;
      }
    }
    const sc = {}; for (const l in score) sc[l] = score[l] / nr;
    let wallBest = 0; for (const l in sc) if (roles[l] === 'wall') wallBest = Math.max(wallBest, sc[l]);
    // Katmansız PDF'ten gelen "PDF çizgi 0,50 mm" gibi katmanlarda duvarı çizgi kalınlığı belirler (pdf2dxf rolOner);
    // burada ince çizgiler (mobilya, alan çizgisi) da odayı çift çizgiyle çevirdiği için duvar sanılıp bütün odalar kayboluyordu
    const cands = Object.keys(sc).filter(l => roles[l] === 'auto' && !/^PDF (CIZGI|DOLGU)/.test(norm(l)) && score[l] >= 20 && sc[l] >= 0.10 && (wrap[l] || 0) < score[l] * 0.3
      && !/TEFR|MOBILYA|ESYA|FURN|BITKI|PEYZAJ|YAZI|TEXT|OLCU|DIM|MALZEME|LEJANT|ANTET|PAFTA|CERCEVE|DETAY|DETAIL|ALAN|NOKTA|DOT|IZDUSUM|SIVA|KAPLAMA|AKS|AXIS|KESIT|GORUNUS/.test(norm(l)))
      .sort((a, b) => sc[b] - sc[a]);
    if (!cands.length) return { list: [], score: sc };
    const top = sc[cands[0]];
    if (wallBest >= top * 0.5) return { list: [], score: sc };
    return { list: cands.filter(l => sc[l] >= top * 0.45), score: sc };
  }

  function prepare(doc, po) {
    const fl = flatten(doc, po);
    const unit = guessUnit(doc, fl, po && po.birimSistem); const elle = po && UNITS[po.birim] ? po.birim : null; if (elle) { unit.unit = elle; unit.note = 'Birimi siz seçtiniz.'; unit.uyari = null; }
    let stats = layerStats(fl.prims, UNITS[unit.unit]);
    const layerNames = Array.from(new Set([...Object.keys(doc.layers), ...Object.keys(stats)])).filter(n => stats[n]);
    const roles = {}, why = {};
    layerNames.forEach(n => { roles[n] = defaultRole(n, stats[n]); });
    { const M = layerNames.filter(n => roles[n] === 'wall' && /(^|[^A-Z])(METRAJ|QUANTITY|TAKEOFF|TAKE-OFF|COMPUTO|MEDICION)/.test(norm(n))), D = layerNames.filter(n => roles[n] === 'wall' && !M.includes(n)); if (M.length && D.reduce((q, n) => q + stats[n].total, 0) > 2 * M.reduce((q, n) => q + stats[n].total, 0)) M.forEach(n => { roles[n] = 'ignore'; }); } // metrajı elle çıkaranın ölçü çizgileri duvar değildir, pencere boşluğunun önünden de geçer
    // tahmin edilen birim, odalarda yazan alanlarla sınanır: yazılar açıkça başka birimi gösteriyorsa ona geçilir
    try { const B = MEK && !elle ? alanBirimi(fl, roles, unit.unit, unit.sistem) : null; if (B && B.disarida) unit.uyari = { tur: 'alan', birim: B.birim, oda: B.oda, sistem: unit.sistem }; else if (B) { unit.note = `${unit.fromFile ? `Dosyada birim "${unit.fromFile}" yazıyor, ama o` : 'O'}dalarda yazan alanlar çizimle ancak ${B.birim} biriminde tutuyor (${B.oda} oda). ${B.birim} kullanıldı; yanlışsa değiştirin.`; unit.unit = unit.guess = B.birim; stats = layerStats(fl.prims, UNITS[unit.unit]); layerNames.forEach(n => { roles[n] = defaultRole(n, stats[n]); }); } } catch (e) { if (typeof process !== 'undefined' && process.env && process.env.MDEBUG) console.log('[dbg] alan birimi: ' + e.message); }
    // adı tanınmayan katmanlar: içeriğinden rol çıkar (mühendisler benzer işi gören çizgileri aynı katmanda toplar)
    const kU = UNITS[unit.unit] || 0.01;
    const iw = inferWallLayers(fl, kU, roles);
    for (const n of iw.list) { roles[n] = 'wall'; why[n] = `çizimden: odaları 8–40 cm aralı çift çizgiyle (duvarın iki yüzü) çeviriyor, ışın payı %${Math.round(iw.score[n] * 100)}`; }
    const geo = layerGeometry(fl.prims, kU);
    // kolon adayı dikdörtgenler duvar çizgisine değmeli (malzeme lejantı, pafta kutusu değil)
    const wallGrid = new Map(), WG = 1;
    for (const p of fl.prims) {
      if (roles[p.layer] !== 'wall') continue;
      const ss = p.t === 'seg' ? [[p.a, p.b]] : (p.t === 'poly' && p.pts) ? p.pts.map((q, i) => [q, p.pts[(i + 1) % p.pts.length]]).slice(0, p.closed ? p.pts.length : p.pts.length - 1) : [];
      for (const [a0, b0] of ss) {
        const a = { x: a0.x * kU, y: a0.y * kU }, b = { x: b0.x * kU, y: b0.y * kU };
        const x0 = Math.floor(Math.min(a.x, b.x) / WG), x1 = Math.floor(Math.max(a.x, b.x) / WG), y0 = Math.floor(Math.min(a.y, b.y) / WG), y1 = Math.floor(Math.max(a.y, b.y) / WG);
        if ((x1 - x0 + 1) * (y1 - y0 + 1) > 200) continue;
        for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) { const kk = i + ',' + j; let l = wallGrid.get(kk); if (!l) wallGrid.set(kk, l = []); l.push([a, b]); }
      }
    }
    const nearWall = q => { const l = wallGrid.get(Math.floor(q.x / WG) + ',' + Math.floor(q.y / WG)); if (!l) return false; for (const [a, b] of l) if (distSeg(q, a, b) <= 0.03) return true; return false; };
    const touchShare = n => {
      let rect = 0, touch = 0;
      for (const p of fl.prims) {
        if (p.layer !== n || p.t !== 'poly' || !p.closed || p.pts.length < 4 || p.pts.length > 5) continue;
        rect++; if (p.pts.slice(0, 4).filter(q => nearWall({ x: q.x * kU, y: q.y * kU })).length >= 2) touch++;
        if (rect >= 300) break;
      }
      return rect ? touch / rect : 0;
    };
    layerNames.forEach(n => {
      if (roles[n] !== 'auto') return;
      const g = geo[n]; if (!g) return;
      if (/TEFR|MOBILYA|ESYA|FURN|BITKI|PEYZAJ|YAZI|TEXT|OLCU|DIM|MALZEME|LEJANT|ANTET|PAFTA|CERCEVE|DETAY|DETAIL|ALAN|NOKTA|DOT|IZDUSUM/.test(norm(n))) return;
      const r = inferRoleFromGeometry(g);
      if (!r) return;
      if (r.role === 'column') { const ts = touchShare(n); if (ts < 0.5) return; r.why += `, %${Math.round(ts * 100)}'i duvara değiyor`; }
      roles[n] = r.role; why[n] = r.why;
    });
    const notlar = [];
    { const g = Object.entries(fl.gizli || {}).sort((a, b) => b[1] - a[1]); // kapalı ve donmuş katmanlar
      if (g.length) notlar.push(`${g.length} katman çizimde kapalı ya da donmuş (${g.slice(0, 5).map(([l, n]) => l + ': ' + n).join(', ')}${g.length > 5 ? ' …' : ''}); görünmedikleri için hesaba katılmadı.`);
      if (fl.xrefs && fl.xrefs.length) notlar.push(`Çizim ${fl.xrefs.length} dış dosyaya (XREF) bağlı ama bu dosyalar çizimin içinde değil: ${fl.xrefs.slice(0, 4).map(x => x.split(/[\\/]/).pop()).join(', ')}. AutoCAD'de XREF → Bind yapılıp kaydedilirse o çizgiler de okunur.`); }
    // başka ölçekte çizilmiş kat planı paftası büyütülür (ya da küçültülür), bütün dosya tek ölçekle okunur
    try { const O = MEK && !(po && po.olcekOlduguGibi) ? paftaOlcekDuzelt(fl, roles, kU) : []; if (O.length) { fl.tasinan = O; const g = new Map(); for (const o of O) { const q = titleCase(o.ad.replace(/\s*\(?(ÖLÇEK|OLCEK|ÖLÇ|Ö|O)?\s*[:.=]?\s*1\s*[/:\\]\s*\d{2,3}\)?\s*$/i, '')) + '|' + o.kat; g.set(q, (g.get(q) || 0) + 1); }
      for (const [q, n] of g) { const [ad, f] = q.split('|'); notlar.push(`"${ad}" paftası${n > 1 ? ` (${n} kopya)` : ''} öbür paftalardan ${+f > 1 ? `${String(f).replace('.', ',')} kat küçük` : `${String(+(1 / f).toFixed(1)).replace('.', ',')} kat büyük`} çizilmiş; odalardaki alan yazıları ancak bu ölçekle tuttuğu için pafta gerçek boyuna getirilip çizimde boş bir yere konarak okundu.`); } } } catch (e) { if (typeof process !== 'undefined' && process.env && process.env.MDEBUG) console.log('[dbg] pafta ölçeği: ' + e.stack.split('\n').slice(0, 2).join(' ')); }
    return { doc, fl, stats, layerNames, roles, why, unitInfo: unit, gizli: fl.gizli || {}, notlar };
  }

  if (TES) TES.kur({ norm, polyArea, polyLen, bbox, inPoly, distSeg, clusterBoxes, interiorPoint, facesFromSegments, nameScore, areaTextValue, titleCase, fmt, centroid });
  if (MEK) MEK.kur({ norm, polyArea, polyLen, bbox, inPoly, distSeg, clusterBoxes, interiorPoint, distToBoundary, facesFromSegments, nameScore, areaTextValue, labelParts, titleCase, fmt, fmtK, centroid, cleanPoly, isFurniture });
  const api = { _deneme: { oncaDar, tavanBolgeleri, acikSinifla, merdivenAyirHol, basamakOda, primSuz: (fl, kal) => primSuz(fl, kal), acikDoseme, blokBosluk, merdivenAlti, merdivenYon, girisSar, giydirme, ruzgarlikCam, anaGirisler, camKenari, kapaliKanat, duvarKolu, duvarSeridi, duvaraAc, boyundanBol, splitFaceByLabels }, alanBirimi, readFinish, dosyaTani, OKUMA_SIRASI, zincirDenetimi, kuyrukKes, catiBul, catiTahmin, computeCati, merdivenKolon, merdivenGirdi, merdivenBul, darGecit, katNumaralari, scalePrims, wallPieces, openingOnWall, wallMaterial, duvarSupheli, facadeOutline, donati, DONATI_RX, RX, OPEN_RX, structuralModel, kalipYazilari, uzakDuvarlar, computeKalip, CODE_RX, clusterBoxes, bbox, interiorPoint, distSeg, distToBoundary, isDoorArc, UNITS, ROLE_LABELS, norm, nameScore, areaTextValue, polyArea, polyLen, centroid, inPoly, longSide, flatten, prepare, buildModel, compute, facesFromSegments, loadDxfBytes, fmt, defaultRole, layerStats, guessUnit, layerGeometry, inferRoleFromGeometry, inferWallLayers, mobilVeri, labelParts, ulkeBul, projeTuru, projeIpucuBul, viewTypeOfTitle: t => null, KURALLAR, setLocale };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.MetrajCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
