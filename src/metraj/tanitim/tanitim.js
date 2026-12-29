// Tanıtım sayfası: Türkçe, İngilizce, İspanyolca. Türkçe metin sayfanın kendisindedir.
(function () {
  'use strict';
  const EN = {
    ad: 'Quantity Takeoff', m1: 'Features', m2: 'Countries', m3: 'Accuracy', m4: 'FAQ', ac: 'Open the tool',
    h1: 'Upload the drawing, get the quantities.',
    h2: 'It finds the rooms in your project file by itself. For every room it measures floor, ceiling, wall plaster, paint, tiles, skirting and window sills, deducts door and window openings, and gives you the grand total and an Excel file.',
    h3: 'Try it free', h4: 'How it works', h5: 'The tool is in a trial period and opens with a password. Uploaded drawings and the list of issues are saved to improve it.',
    v1: 'rooms found', v2: 'floor', v3: 'closure gap',
    s1: 'rooms found correctly in 300 test plans with known answers', s2: 'difference from the STA4-CAD estimate for concrete and formwork on a real concrete project', s3: 'national measurement rules: Türkiye, Germany, UK, Spain, US and 15 more', s4: 'languages: Türkçe, English, Español',
    n0: 'Quantities in three steps', n1: 'Drop the file', n2: 'AutoCAD DWG or DXF, layered or layerless PDF. Several floor plans, sections and structural sheets can be in the same file.',
    n3: 'Check what it found', n4: 'Rooms are coloured on the plan. Storey height is read from level marks; if missing it asks once. You can change a room name, its height or mark it as a wet room.',
    n5: 'Get the Excel', n6: 'Room by room, floor by floor and grand total. Every row says where its number comes from, so a checker can follow the same path.',
    o0: 'What it measures', o1: 'Finishes, room by room', o2: 'Floor, ceiling, net wall plaster and paint, wall tiles in wet rooms, skirting (lin. m and m²), sills, door and window counts.',
    o3: 'Openings and reveals', o4: 'Door and window openings are deducted and reveals added with the wall thickness from the drawing. Each row says which rule was used.',
    o5: 'Walls, facade, joinery', o6: 'Masonry area by wall type, external facade area, door and window joinery, room finish schedule.',
    o7: 'Structural drawings', o8: 'Concrete (m³) and formwork (m²) from STA4-CAD formwork and foundation plans, and rebar (kg) by diameter from the drawing labels.',
    o9: 'Manual measuring and counting', o10: 'Length, area and count on the plan with snapping to ends, midpoints and intersections. Block and text counting.',
    o11: 'Approximate cost', o12: 'For Türkiye, rates from the Ministry\'s monthly unit price list are filled in and you can change them. For other countries you enter the rates. A rough budget, profit, VAT and shares are calculated.',
    o13: 'It checks itself', o14: 'Walls, thresholds and shafts are subtracted from each floor\'s gross area and compared with the room total. Grid, room number and area label mismatches are listed.',
    o15: 'Also on your phone', o16: 'Save the result to your account and open it floor by floor on site; tap a room to see its quantities.',
    d0: 'Every room, with its drawing and its numbers', d1: 'Each room is drawn with dimensions, doors in red and windows in blue. Below it is an itemised takeoff: gross wall, opening deduction, reveals and net plaster are separate rows, and the note column shows the calculation itself.',
    d2: 'The room area written in the drawing is compared with the calculated area.', d3: 'Storey height comes from level marks; wall height is found by subtracting the slab thickness.', d4: 'Wet rooms are recognised from the room name and get wall tiles instead of paint.',
    g0: 'So you can trust the numbers', g1: 'On every floor the tool also computes the gross outer area. Walls, door thresholds, window openings, shafts and columns are subtracted; the rest must equal the sum of the rooms. If the gap exceeds 0.1% it shows where.',
    g2: 'In 300 generated plans with known answers, all 2,075 rooms were found correctly.', g3: 'On a real concrete project, concrete differs from the STA4-CAD estimate by 2.1% and formwork by 1.9%. Total rebar differs from the estimate by at most 8% on the five real projects tested.', g4: 'A second measurer, independent of the room-finding code, measures the same drawing again for comparison.',
    u0: 'With the country\'s measurement rules', u1: 'Quantities come from the same drawing everywhere, but when an opening is deducted changes from country to country. At the start you choose the country where the project will be built; the tool takes the measurement rule and the unit from it. You can also change the rule yourself.',
    ut0: 'Country', ut1: 'Plaster and paint', ut2: 'Tiles', ut3: 'Reveals',
    tr0: 'Türkiye', tr1: 'All openings deducted', tr2: 'All openings deducted', tr3: 'Added to the wall area',
    de0: 'Germany (VOB/C)', de1: 'Not deducted up to 2.5 m²', de2: 'Not deducted up to 0.1 m²', de3: 'Measured as a separate item',
    uk0: 'United Kingdom (RICS NRM2)', uk1: 'Not deducted up to 1 m²', uk2: 'Not deducted up to 1 m²', uk3: 'Measured separately as narrow widths',
    es0: 'Spain (CYPE criteria)', es1: 'Not deducted up to 4 m²; above that only the excess is deducted', es2: 'Deducted above 3 m²', es3: 'Included in the unit rate',
    us0: 'United States', us1: 'No national rule; by custom not deducted up to 2.97 m²', us2: 'All openings deducted', us3: 'Measured as a separate item',
    u2: 'The interface is available in Turkish, English and Spanish; the Excel file comes out in the chosen language.',
    k0: 'Who it is for', k1: 'Contractors and site managers', k2: 'Quick quantities before a bid, room quantities on site from the phone.',
    k3: 'Estimators and QS teams', k4: 'Replaces measuring room by room by hand; the annotated Excel makes checking easier.',
    k5: 'Architects and engineers', k6: 'Catch area label, grid and room number errors before issuing the drawings.',
    k7: 'Homeowners and students', k8: 'See the plaster, paint and tile quantities of a plan for a renovation or an assignment.',
    p0: 'Images to share', p1: 'Ready images for anyone who wants to share the tool. Tap an image to download it.',
    q0: 'Frequently asked questions', q1: 'Is my file uploaded anywhere?', q2: 'Yes. The drawing is read and calculated in your browser; during the trial period the drawing file and the list of issues found are also saved to improve the tool. Only the site owner and the AI used for development (Claude) see them. Do not upload a project you are not allowed to share.',
    q3: 'Which files can it read?', q4: 'AutoCAD DWG and DXF, and vector PDF. Scanned (image) PDFs are not read. Very large files are read in parts, so the browser does not freeze.',
    q5: 'Does it cost anything?', q6: 'Free during the trial period; it opens with a password.',
    q7: 'Does the tool provide unit rates?', q8: 'For Türkiye, yes: rates from the Ministry of Environment and Urbanisation\'s monthly unit price list are filled in with their item codes, and you can change any of them. For other countries you enter the rates.',
    q9: 'What if it finds a room wrongly?', q10: 'The closure check shows the gap and where it is. You can exclude a room, change its name or height, or measure the missing area by hand.',
    q11: 'Which country\'s rule does it use?', q12: 'The rule of the country you choose at the start. There are 20 countries in the list; if the language of the drawing does not match your choice, the tool says so. You can change the country and the rule in the settings.',
    z0: 'The quantities of your next project are a few minutes away.', z1: 'Open the tool and upload a drawing',
    f1: 'Made by', f2: 'civil engineer (MSc)', f3: 'Other tools'
  };
  const ES = {
    ad: 'Mediciones', m1: 'Funciones', m2: 'Países', m3: 'Precisión', m4: 'Preguntas', ac: 'Abrir la herramienta',
    h1: 'Sube el plano y obtén las mediciones.',
    h2: 'Encuentra por sí sola las estancias de tu proyecto. Para cada estancia mide suelo, techo, enlucido, pintura, alicatado, rodapié y vierteaguas, descuenta los huecos de puertas y ventanas y te da el total general y un archivo Excel.',
    h3: 'Pruébala gratis', h4: 'Cómo funciona', h5: 'La herramienta está en periodo de prueba y se abre con contraseña. Los planos subidos y la lista de errores se guardan para mejorarla.',
    v1: 'estancias encontradas', v2: 'de suelo', v3: 'diferencia de cierre',
    s1: 'estancias encontradas correctamente en 300 planos de prueba con resultado conocido', s2: 'de diferencia con el presupuesto de STA4-CAD en hormigón y encofrado en un proyecto real', s3: 'criterios de medición: Turquía, Alemania, Reino Unido, España, EE. UU. y 15 países más', s4: 'idiomas: Türkçe, English, Español',
    n0: 'Mediciones en tres pasos', n1: 'Suelta el archivo', n2: 'DWG o DXF de AutoCAD, PDF con o sin capas. Varias plantas, secciones y planos de estructura pueden estar en el mismo archivo.',
    n3: 'Revisa lo encontrado', n4: 'Las estancias se colorean en la planta. La altura de planta se lee de las cotas; si falta, la pregunta una vez. Puedes cambiar el nombre, la altura o marcar una zona húmeda.',
    n5: 'Descarga el Excel', n6: 'Por estancia, por planta y total general. Cada fila indica de dónde sale su cifra, para que quien revise siga el mismo camino.',
    o0: 'Qué mide', o1: 'Acabados por estancia', o2: 'Suelo, techo, enlucido y pintura netos, alicatado en zonas húmedas, rodapié (ml y m²), vierteaguas, número de puertas y ventanas.',
    o3: 'Huecos y mochetas', o4: 'Se descuentan los huecos de puertas y ventanas y se suman las mochetas con el espesor de muro del plano. Cada fila indica el criterio usado.',
    o5: 'Muros, fachada, carpintería', o6: 'Superficie de fábrica por tipo de muro, fachada exterior, carpintería de puertas y ventanas, cuadro de acabados.',
    o7: 'Planos de estructura', o8: 'Hormigón (m³) y encofrado (m²) de los planos de encofrado y cimentación de STA4-CAD, y acero (kg) por diámetro de las etiquetas del plano.',
    o9: 'Medición manual y recuento', o10: 'Longitud, superficie y unidades sobre la planta con referencia a extremos, puntos medios e intersecciones. Recuento de bloques y textos.',
    o11: 'Coste aproximado', o12: 'Para Turquía aparecen los precios de la lista mensual del Ministerio y puedes cambiarlos. En los demás países introduces tú los precios. Calcula un presupuesto orientativo, beneficio, IVA y porcentajes.',
    o13: 'Se comprueba a sí misma', o14: 'A la superficie construida de cada planta se le restan muros, umbrales y patinillos y se compara con la suma de estancias. Lista incoherencias de ejes, números de estancia y textos de superficie.',
    o15: 'También en el móvil', o16: 'Guarda el resultado en tu cuenta y ábrelo en obra planta por planta; toca una estancia para ver sus mediciones.',
    d0: 'Cada estancia, con su dibujo y sus cifras', d1: 'Cada estancia se dibuja acotada, puertas en rojo y ventanas en azul. Debajo está la medición por partidas: pared bruta, deducción de huecos, mochetas y enlucido neto en filas separadas; la columna de notas muestra el propio cálculo.',
    d2: 'Se compara la superficie escrita en el plano con la calculada.', d3: 'La altura de planta sale de las cotas; la de pared se obtiene restando el forjado.', d4: 'Las zonas húmedas se reconocen por el nombre y llevan alicatado en lugar de pintura.',
    g0: 'Para que puedas fiarte de las cifras', g1: 'En cada planta la herramienta calcula también la superficie exterior. Se restan muros, umbrales, huecos de ventana, patinillos y pilares; el resto debe igualar la suma de estancias. Si la diferencia supera el 0,1 % indica dónde está.',
    g2: 'En 300 planos generados con resultado conocido se encontraron correctamente las 2.075 estancias.', g3: 'En un proyecto real de hormigón, el hormigón difiere un 2,1 % y el encofrado un 1,9 % del presupuesto de STA4-CAD. El acero total difiere como máximo un 8 % en los cinco proyectos reales probados.', g4: 'Un segundo medidor, independiente del código que busca estancias, vuelve a medir el mismo plano para comparar.',
    u0: 'Con el criterio de medición del país', u1: 'Las mediciones salen del mismo plano en todas partes, pero cuándo se descuenta un hueco cambia de un país a otro. Al principio eliges el país donde se construirá el proyecto; la herramienta toma de él el criterio de medición y la unidad. También puedes cambiar el criterio tú.',
    ut0: 'País', ut1: 'Enlucido y pintura', ut2: 'Alicatado', ut3: 'Mochetas',
    tr0: 'Turquía', tr1: 'Se descuentan todos los huecos', tr2: 'Se descuentan todos los huecos', tr3: 'Se suman a la pared',
    de0: 'Alemania (VOB/C)', de1: 'No se descuentan hasta 2,5 m²', de2: 'No se descuentan hasta 0,1 m²', de3: 'Se miden como partida aparte',
    uk0: 'Reino Unido (RICS NRM2)', uk1: 'No se descuentan hasta 1 m²', uk2: 'No se descuentan hasta 1 m²', uk3: 'Se miden aparte como franjas',
    es0: 'España (criterio CYPE)', es1: 'No se descuentan hasta 4 m²; por encima solo el exceso', es2: 'Se descuentan los de más de 3 m²', es3: 'Incluidas en el precio unitario',
    us0: 'Estados Unidos', us1: 'Sin norma nacional; por costumbre no se descuentan hasta 2,97 m²', us2: 'Se descuentan todos los huecos', us3: 'Se miden como partida aparte',
    u2: 'La interfaz está en turco, inglés y español; el Excel sale en el idioma elegido.',
    k0: 'Para quién', k1: 'Constructores y jefes de obra', k2: 'Mediciones rápidas antes de ofertar, mediciones por estancia en obra desde el móvil.',
    k3: 'Equipos de mediciones y certificaciones', k4: 'Sustituye la medición manual estancia por estancia; el Excel anotado facilita la revisión.',
    k5: 'Arquitectos e ingenieros', k6: 'Detecta errores de textos de superficie, ejes y números de estancia antes de entregar.',
    k7: 'Propietarios y estudiantes', k8: 'Ver las cantidades de enlucido, pintura y alicatado de un plano para una reforma o un trabajo.',
    p0: 'Imágenes para compartir', p1: 'Imágenes listas para quien quiera dar a conocer la herramienta. Toca una imagen para descargarla.',
    q0: 'Preguntas frecuentes', q1: '¿Se sube mi archivo a algún sitio?', q2: 'Sí. El plano se lee y se calcula en tu navegador; durante el periodo de prueba también se guardan el archivo del plano y la lista de errores encontrados para mejorar la herramienta. Solo los ven el propietario del sitio y la IA usada en el desarrollo (Claude). No subas un proyecto que no tengas permiso para compartir.',
    q3: '¿Qué archivos lee?', q4: 'DWG y DXF de AutoCAD y PDF vectorial. Los PDF escaneados (imagen) no se leen. Los archivos muy grandes se leen por partes y el navegador no se bloquea.',
    q5: '¿Tiene coste?', q6: 'Gratis durante el periodo de prueba; se abre con contraseña.',
    q7: '¿La herramienta pone los precios?', q8: 'Para Turquía, sí: aparecen con su código los precios de la lista mensual del Ministerio de Medio Ambiente y Urbanismo, y puedes cambiarlos. En los demás países introduces tú los precios.',
    q9: '¿Y si encuentra mal una estancia?', q10: 'La comprobación de cierre muestra la diferencia y dónde está. Puedes excluir la estancia, cambiar su nombre o altura, o medir a mano la superficie que falta.',
    q11: '¿Qué criterio de país usa?', q12: 'El del país que eliges al principio. La lista tiene 20 países; si el idioma del plano no coincide con tu elección, la herramienta lo avisa. El país y el criterio se pueden cambiar en los ajustes.',
    z0: 'Las mediciones de tu próximo proyecto, a unos minutos.', z1: 'Abrir la herramienta y subir un plano',
    f1: 'Desarrollado por', f2: 'ingeniero civil (MSc)', f3: 'Otras herramientas'
  };
  const SOZ = { en: EN, es: ES };
  const TR = {};
  document.querySelectorAll('[data-k]').forEach(e => { TR[e.dataset.k] = e.textContent; });
  const BASLIK = { tr: document.title, en: 'Quantity Takeoff: room-by-room quantities from drawings', es: 'Mediciones: mediciones por estancia desde el plano' };
  function uygula(d) {
    const s = SOZ[d] || TR;
    document.documentElement.lang = d;
    document.querySelectorAll('[data-k]').forEach(e => { const v = s[e.dataset.k]; if (v != null) e.textContent = v; });
    document.querySelectorAll('img[data-img]').forEach(e => { e.src = 'gorsel/' + e.dataset.img + '-' + d + '.png'; });
    document.querySelectorAll('a[data-a]').forEach(e => { e.href = 'gorsel/' + e.dataset.a + '-' + d + '.png'; });
    document.title = /(^|\.)quantiroom\.com$/.test(location.hostname) ? 'Quantiroom' : BASLIK[d] || BASLIK.tr;
    // aracın kendisi de aynı dilde açılsın
    try { localStorage.setItem('metraj.dil', d); } catch (_) { /* yok */ }
    sec.value = d;
  }
  const sec = document.getElementById('dil');
  let dil = 'tr';
  try {
    const k = localStorage.getItem('metraj.dil');
    if (['tr', 'en', 'es'].includes(k)) dil = k;
    else {
      const n = (navigator.language || 'tr').slice(0, 2).toLowerCase();
      let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (_) { /* yok */ }
      dil = n === 'tr' || /Istanbul/.test(tz) ? 'tr' : n === 'es' ? 'es' : 'en';
    }
  } catch (_) { /* yok */ }
  const q = new URLSearchParams(location.search).get('dil'); if (['tr', 'en', 'es'].includes(q)) dil = q;
  sec.addEventListener('change', () => uygula(sec.value));
  if (dil !== 'tr') uygula(dil); else sec.value = 'tr';
})();
