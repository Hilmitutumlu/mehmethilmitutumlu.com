/* Quantiroom: site hangi ülkeden açıldıysa o dilde açılır. Sıra: ziyaretçinin kendi seçtiği dil, adresteki ?dil=, ülke, tarayıcı dili.
   Ülke iki yerden anlaşılır, ikisi de dışarı istek göndermez: cihazın saat dilimi (hemen) ve sitenin kendi adresindeki /cdn-cgi/trace (Cloudflare'de barındırılınca vardır).
   Türkiye ve Kıbrıs'ın kuzeyi Türkçe, İspanyolca konuşulan ülkeler İspanyolca; öbür ülkelerde tarayıcı Türkçe ya da İspanyolca ise o, değilse İngilizce. */
(function (r) {
  'use strict';
  const ISP = 'ES MX AR CO PE CL VE EC BO PY UY CR PA GT HN SV NI CU DO PR GQ'.split(' '), DILLER = ['tr', 'en', 'es'];
  const SAAT = { TR: 'Europe/Istanbul Asia/Istanbul Turkey', KK: 'Asia/Famagusta', ES: 'Europe/Madrid Atlantic/Canary Africa/Ceuta', MX: 'America/Mexico_City America/Cancun America/Merida America/Monterrey America/Matamoros America/Chihuahua America/Ciudad_Juarez America/Ojinaga America/Mazatlan America/Bahia_Banderas America/Hermosillo America/Tijuana',
    CO: 'America/Bogota', PE: 'America/Lima', CL: 'America/Santiago America/Punta_Arenas Pacific/Easter', VE: 'America/Caracas', EC: 'America/Guayaquil Pacific/Galapagos', BO: 'America/La_Paz', PY: 'America/Asuncion', UY: 'America/Montevideo', CR: 'America/Costa_Rica', PA: 'America/Panama', GT: 'America/Guatemala', HN: 'America/Tegucigalpa', SV: 'America/El_Salvador', NI: 'America/Managua', CU: 'America/Havana', DO: 'America/Santo_Domingo', PR: 'America/Puerto_Rico', AR: 'America/Buenos_Aires',
    DE: 'Europe/Berlin Europe/Busingen', GB: 'Europe/London', FR: 'Europe/Paris', IT: 'Europe/Rome', NL: 'Europe/Amsterdam', PL: 'Europe/Warsaw', JP: 'Asia/Tokyo', KR: 'Asia/Seoul', CN: 'Asia/Shanghai Asia/Urumqi', ID: 'Asia/Jakarta Asia/Makassar Asia/Jayapura', SA: 'Asia/Riyadh', AE: 'Asia/Dubai', IN: 'Asia/Kolkata Asia/Calcutta', BR: 'America/Sao_Paulo America/Bahia America/Fortaleza America/Recife America/Manaus America/Belem America/Cuiaba',
    AU: 'Australia/Sydney Australia/Melbourne Australia/Brisbane Australia/Perth Australia/Adelaide Australia/Hobart Australia/Darwin', CA: 'America/Toronto America/Vancouver America/Edmonton America/Winnipeg America/Halifax', US: 'America/New_York America/Chicago America/Denver America/Los_Angeles America/Phoenix America/Detroit America/Anchorage Pacific/Honolulu' };
  const saat = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (_) { return ''; } };
  function saattenUlke(z) { if (/^America\/Argentina\//.test(z)) return 'AR'; for (const k in SAAT) if (SAAT[k].split(' ').includes(z)) return k; return ''; }
  function dilBul(ulke, tarayici) {
    if (ulke === 'TR' || ulke === 'KK') return 'tr'; if (ISP.includes(ulke)) return 'es';
    for (const l of tarayici || []) { const d = String(l).slice(0, 2).toLowerCase(); if (DILLER.includes(d)) return d; } return 'en';
  }
  const tarayici = () => typeof navigator === 'undefined' ? [] : navigator.languages && navigator.languages.length ? [...navigator.languages] : [navigator.language || ''];
  const oku = (d, k) => { try { return r[d].getItem(k); } catch (_) { return null; } }, yaz = (d, k, v) => { try { r[d].setItem(k, v); } catch (_) { /* saklama kapalı */ } };
  const secilen = () => { const q = (/[?&]dil=(tr|en|es)\b/.exec((r.location && r.location.search) || '') || [])[1]; if (q) { yaz('localStorage', 'metraj.dil', q); return q; } const s = oku('localStorage', 'metraj.dil'); return DILLER.includes(s) ? s : ''; };
  const api = { ulke: oku('sessionStorage', 'qr.ulke') || saattenUlke(saat()), dil: '', secilen, dilBul, saattenUlke, sec(d) { if (DILLER.includes(d)) { yaz('localStorage', 'metraj.dil', d); api.dil = d; } } };
  api.dil = secilen() || dilBul(api.ulke, tarayici());
  /** Barındırma ülkeyi bildirirse saat diliminin yerine o geçer. f(dil): ziyaretçi dil seçmemişse ve dil değiştiyse çağrılır. */
  api.kesin = async f => {
    if (oku('sessionStorage', 'qr.ulke') || !/(^|\.)quantiroom\.com$/.test((r.location && r.location.hostname) || '')) return;
    try { const m = /(?:^|\n)loc=([A-Z]{2})/.exec(await (await fetch('/cdn-cgi/trace', { cache: 'no-store' })).text()); if (!m || m[1] === 'XX' || m[1] === 'T1') return; api.ulke = m[1]; yaz('sessionStorage', 'qr.ulke', m[1]); if (!secilen()) { const d = dilBul(m[1], tarayici()); if (d !== api.dil) { api.dil = d; f && f(d); } } } catch (_) { /* yoksa saat dilimi geçerli */ }
  };
  r.QR_ULKE = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
