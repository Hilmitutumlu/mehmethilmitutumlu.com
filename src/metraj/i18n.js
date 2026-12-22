/* Metraj aracı: arayüz dili (Türkçe, English, Español).
 * Sayfadaki ve sonradan eklenen yazıları sözlükten çevirir; kaynak dil Türkçe. Çevirisi olmayan yazı Türkçe kalır.
 * MetrajDil.t(metin) Excel ve CSV çıktısı için de kullanılır. */
(function (root) {
  'use strict';
  // [Türkçe, English, Español]
  const SOZ = [
    // başlık ve giriş
    ['Metraj Aracı', 'Quantity Takeoff Tool', 'Herramienta de mediciones'],
    ['AutoCAD çizimini yükleyin. Araç odaları bulur, her odanın taban, tavan, duvar alanını (m²) ve çevre, süpürgelik, çizgi kalemlerini (mtül) ayrı ayrı çıkarır, en altta genel toplamı verir. Emin olamadığı kalemleri hem m² hem mtül olarak gösterir. Plan üzerinde elle uzunluk, alan ve adet ölçebilir, blok ve yazı sayabilir, poz no ve birim fiyat yazarak yaklaşık maliyeti çıkarabilirsiniz.',
      'Upload an AutoCAD drawing. The tool finds the rooms and works out each room\'s floor, ceiling and wall area (m²) and its perimeter, skirting and line items (linear m) separately, with a grand total at the bottom. Items it is unsure of are shown both in m² and in linear m. You can also measure lengths, areas and counts by hand on the plan, count blocks and texts, and enter item codes and unit rates for an approximate cost.',
      'Suba un plano de AutoCAD. La herramienta encuentra las estancias y calcula por separado el suelo, el techo y la superficie de paredes (m²) de cada una, además del perímetro, el rodapié y las partidas lineales (ml), con el total general al final. Las partidas dudosas se muestran en m² y en ml. También puede medir a mano longitudes, superficies y unidades sobre el plano, contar bloques y textos, e introducir códigos y precios unitarios para un coste aproximado.'],
    ['Çizim dosyası', 'Drawing file', 'Archivo del plano'],
    ['DWG, DXF ya da PDF dosyasını buraya bırakın veya seçmek için tıklayın', 'Drop a DWG, DXF or PDF file here, or click to choose one', 'Arrastre aquí un archivo DWG, DXF o PDF, o haga clic para elegirlo'],
    ['Dosya bilgisayarınızdan hiçbir yere gönderilmez, tarayıcıda okunur.', 'The file never leaves your computer; it is read in the browser.', 'El archivo no sale de su ordenador; se lee en el navegador.'],
    ['Denemek için:', 'To try it:', 'Para probar:'],
    ['oda sınırları çizilmiş örnek', 'sample with room boundaries', 'ejemplo con contornos de estancias'],
    ['yalnız duvar çizgili örnek', 'sample with walls only', 'ejemplo solo con muros'],
    ['kalıp planı örneği', 'formwork plan sample', 'ejemplo de plano de encofrado'],
    ['İptal', 'Cancel', 'Cancelar'],
    // 3 boyutlu gezinti
    ['3 boyutlu gez', 'Walk in 3D', 'Recorrer en 3D'], ['3 boyutlu gezinti', '3D walkthrough', 'Recorrido en 3D'], ['okunan katların içinde yürüyün', 'walk through the floors that were read', 'camine por las plantas leídas'],
    ['Bina, aracın ölçtüğü odalardan kurulur; her odanın duvarı ayrı renktir. Bir renk yanlış yere taşıyorsa o oda yanlış okunmuştur. Kırmızı yerlerde duvar çizgisi kapanmıyor ya da alan hiçbir odaya girmiyor; turuncu yerlerde iki oda arasında duvar yok.', 'The building is made from the rooms the tool measured; each room has walls of its own colour. If a colour spills into the wrong place, that room was read wrongly. Red marks a wall line that does not close or an area that belongs to no room; orange marks two rooms with no wall between them.', 'El edificio se construye con las estancias medidas; cada una tiene paredes de un color propio. Si un color invade otro lugar, esa estancia se leyó mal. El rojo marca un muro que no cierra o una superficie sin estancia; el naranja, dos estancias sin muro entre ellas.'],
    ['İçinde gez', 'Walk inside', 'Recorrer por dentro'], ['Binanın içinde gez', 'Walk inside the building', 'Recorrer el edificio'], ['Bu çizimde gezilecek oda bulunamadı.', 'No room to walk through was found in this drawing.', 'No se encontró ninguna estancia que recorrer en este plano.'],
    ['Kapat', 'Close', 'Cerrar'], ['Bu tarayıcı 3 boyutlu görünümü çizemiyor.', 'This browser cannot draw the 3D view.', 'Este navegador no puede dibujar la vista 3D.'],
    ['Üst kata çık', 'Go upstairs', 'Subir'], ['Alt kata in', 'Go downstairs', 'Bajar'], ['Merdiven yok', 'No stair', 'Sin escalera'], ['Kolonun altı boş', 'No column below', 'Sin pilar debajo'],
    ['Merdivenler ve kolonlar', 'Stairs and columns', 'Escaleras y pilares'], ['Yeri', 'Location', 'Ubicación'], ['Basamak', 'Steps', 'Peldaños'], ['Genişlik (m)', 'Width (m)', 'Ancho (m)'], ['Rıht (cm)', 'Riser (cm)', 'Contrahuella (cm)'], ['Basamak (mtül)', 'Steps (lin. m)', 'Peldaños (ml)'], ['Kaplama (m²)', 'Finish (m²)', 'Revestimiento (m²)'], ['dışarıda', 'outside', 'exterior'],
    ['Kaplama = basamakların üstü (ara sahanlık dahil) + rıhtlar. Bu alan holün döşemesinden ayrıdır.', 'Finish = treads (landings included) + risers. This area is separate from the hall floor.', 'Revestimiento = huellas (rellanos incluidos) + contrahuellas. Esta superficie va aparte del suelo del vestíbulo.'],
    ['Kolon ve perde', 'Columns and shear walls', 'Pilares y pantallas'], ['Kesit alanı (m²)', 'Section area (m²)', 'Área de sección (m²)'], ['Beton (m³)', 'Concrete (m³)', 'Hormigón (m³)'], ['En çok görülen kesitler', 'Most common sections', 'Secciones más frecuentes'], ['Kesitler (cm)', 'Sections (cm)', 'Secciones (cm)'], ['Merdiven ve kolon', 'Stairs and columns', 'Escaleras y pilares'],
    ['Kolonlar mimari plandaki kesitlerden okundu; beton = kesit × kat yüksekliği, kalıp = çevre × (kat yüksekliği − döşeme). Ön keşif içindir, kesin beton ve demir metrajı statik projeden çıkar.', 'Columns were read from the sections on the architectural plan; concrete = section × storey height, formwork = perimeter × (storey height − slab). For a first estimate; exact concrete and rebar quantities come from the structural drawings.', 'Los pilares se leyeron de las secciones del plano de arquitectura; hormigón = sección × altura de planta, encofrado = perímetro × (altura − forjado). Es una estimación previa; el hormigón y el acero exactos salen del proyecto estructural.'],
    ['Merdiven kaplaması = basamakların üstü (ara sahanlık dahil) + rıhtlar. Kolon betonu = kesit × kat yüksekliği, kalıbı = çevre × (kat yüksekliği − döşeme). Kolonlar mimari plandan okundu; kesin beton ve demir metrajı statik projeden çıkar.', 'Stair finish = treads (landings included) + risers. Column concrete = section × storey height, formwork = perimeter × (storey height − slab). Columns were read from the architectural plan; exact concrete and rebar quantities come from the structural drawings.', 'Revestimiento de escalera = huellas (rellanos incluidos) + contrahuellas. Hormigón de pilares = sección × altura de planta, encofrado = perímetro × (altura − forjado). Los pilares se leyeron del plano de arquitectura; el hormigón y el acero exactos salen del proyecto estructural.'],
    ['Kuş bakışı', 'Bird\'s-eye view', 'Vista aérea'], ['İçinde yürü', 'Walk inside', 'Caminar dentro'], ['Hatalı yere git', 'Go to a problem', 'Ir a un error'], ['Duvardan geç', 'Walk through walls', 'Atravesar muros'], ['Tam ekran', 'Full screen', 'Pantalla completa'], ['Tam ekrandan çık', 'Exit full screen', 'Salir de pantalla completa'],
    ['Sürükleyerek etrafa bakın, yere dokunarak oraya yürüyün. Merdivene doğru yürüyünce basamaklardan üst kata çıkar, alt kata inersiniz. Klavyede ok tuşları ya da W A S D ile yürünür. Yerdeki ince çizgiler çizimin kendi çizgileridir.', 'Drag to look around and tap the floor to walk there. Walk onto a stair to go up or down a floor. On a keyboard use the arrow keys or W A S D. The thin lines on the floor are the drawing\'s own lines.', 'Arrastre para mirar y toque el suelo para caminar hasta allí. Camine hacia una escalera para subir o bajar de planta. Con teclado, use las flechas o W A S D. Las líneas finas del suelo son las del propio plano.'],
    ['Bir odaya dokunun, içine girin', 'Tap a room to go inside', 'Toque una estancia para entrar'], ['Odaların dışındasınız', 'You are outside the rooms', 'Está fuera de las estancias'], ['Duvarın içi ya da binanın dışı', 'Inside a wall or outside the building', 'Dentro de un muro o fuera del edificio'],
    ['Duvarı kapanmayan, odaya girmeyen ya da merdiveni, kolonu eksik yer bulunmadı.', 'No open wall, unassigned area, missing stair or missing column was found.', 'No se encontraron muros abiertos, superficies sin estancia ni escaleras o pilares que falten.'], ['Oda renkleri', 'Room colours', 'Colores de las estancias'],
    ['Küçük plan: dokunduğunuz yere gidersiniz', 'Small plan: tap to go there', 'Plano pequeño: toque para ir allí'], ['Yürüme düğmeleri', 'Walking buttons', 'Botones para caminar'], ['Sola dön', 'Turn left', 'Girar a la izquierda'], ['Sağa dön', 'Turn right', 'Girar a la derecha'], ['İleri yürü', 'Walk forward', 'Avanzar'], ['Geri yürü', 'Walk back', 'Retroceder'],
    ['1 dakikalık tur (örnek çizimle)', '1-minute tour (with a sample drawing)', 'Recorrido de 1 minuto (con un plano de ejemplo)'],
    ['Nasıl kullanılır?', 'How to use it', '¿Cómo se usa?'],
    ['Dosyayı yükleyin.', 'Upload the file.', 'Suba el archivo.'],
    ['DWG ya da DXF\'i yukarıdaki kutuya bırakın. Dosya bilgisayarınızdan çıkmaz.', 'Drop the DWG or DXF into the box above. The file stays on your computer.', 'Arrastre el DWG o DXF a la casilla de arriba. El archivo no sale de su ordenador.'],
    ['Kat yüksekliği.', 'Storey height.', 'Altura de planta.'],
    ['Çizimde kat kotları varsa oradan okunur; yoksa araç bir kez sorar. Kat kat ya da oda oda sonra değiştirebilirsiniz.', 'If the drawing has floor levels they are read from it; otherwise the tool asks once. You can change it later per floor or per room.', 'Si el plano tiene cotas de planta se leen de él; si no, la herramienta pregunta una vez. Después puede cambiarla por planta o por estancia.'],
    ['Ayarları ve katmanları kontrol edin.', 'Check the settings and layers.', 'Revise los ajustes y las capas.'],
    ['Döşeme kalınlığı, kapı ve pencere yüksekliği, birim. Bir katman yanlış rolde görünüyorsa "Katmanlar ve rolleri" tablosundan düzeltin.', 'Slab thickness, door and window height, units. If a layer has the wrong role, fix it in the "Layers and roles" table.', 'Espesor de forjado, altura de puertas y ventanas, unidades. Si una capa tiene un papel equivocado, corríjalo en la tabla "Capas y funciones".'],
    ['Planda eksik kalanları elle ölçün.', 'Measure anything missing on the plan by hand.', 'Mida a mano lo que falte en el plano.'],
    ['Uzunluk, Alan ya da Adet aracını seçip planda tıklayın; çift tıklama ya da Enter ile biter. Blok ve yazı sayımı da burada.', 'Choose the Length, Area or Count tool and click on the plan; double-click or Enter finishes. Block and text counting is here too.', 'Elija la herramienta Longitud, Superficie o Unidades y haga clic en el plano; doble clic o Intro termina. El recuento de bloques y textos también está aquí.'],
    ['Oda oda metrajı gözden geçirin.', 'Review the quantities room by room.', 'Revise las mediciones estancia por estancia.'],
    ['Her oda ölçülü çizimiyle gelir. Ad, duvar yüksekliği, ek düşüm ve ıslak hacim odanın üstünden değişir. Emin olunamayan kalemler hem m² hem mtül yazılır.', 'Each room comes with a dimensioned sketch. Name, wall height, extra deduction and wet room can be changed on the room itself. Uncertain items are given both in m² and in linear m.', 'Cada estancia viene con su croquis acotado. El nombre, la altura de pared, la deducción adicional y el cuarto húmedo se cambian en la propia estancia. Las partidas dudosas se dan en m² y en ml.'],
    ['Excel\'e aktarın.', 'Export to Excel.', 'Exporte a Excel.'],
    ['Oda oda, genel toplam, kalıp, donatı, duvar ve maliyet sayfaları formüllü gelir. Poz no ve birim fiyatı siz yazarsanız yaklaşık maliyet de çıkar.', 'Room-by-room, grand total, formwork, reinforcement, wall and cost sheets come with formulas. If you enter item codes and unit rates you also get an approximate cost.', 'Las hojas por estancia, total general, encofrado, armado, muros y coste incluyen fórmulas. Si introduce códigos y precios unitarios obtendrá también un coste aproximado.'],
    ['Hangi dosyalar okunur, çizim nasıl hazırlanmalı?', 'Which files are read, and how should the drawing be prepared?', '¿Qué archivos se leen y cómo preparar el plano?'],
    ['doğrudan okunur (AutoCAD 2000 ile 2018 ve sonrası biçimleri), en çok 150 MB. İlk açılışta okuyucu (yaklaşık 8 MB) bir kez indirilir.', 'is read directly (AutoCAD 2000 to 2018 and later formats), up to 150 MB. The reader (about 8 MB) is downloaded once on first use.', 'se lee directamente (formatos de AutoCAD 2000 a 2018 y posteriores), hasta 150 MB. El lector (unos 8 MB) se descarga una vez al primer uso.'],
    ['Büyük dosyalar:', 'Large files:', 'Archivos grandes:'],
    ['DXF 1 GB\'a kadar açılır. Dosya parça parça, arka planda okunur; sayfa donmaz, ilerleme çubuğu görünür, isterseniz iptal edebilirsiniz. Çok büyük çizimlerde DWG yerine DXF daha az bellek ister.', 'DXF opens up to 1 GB. The file is read in parts in the background; the page does not freeze, a progress bar shows and you can cancel. For very large drawings DXF needs less memory than DWG.', 'El DXF se abre hasta 1 GB. El archivo se lee por partes en segundo plano; la página no se bloquea, se ve una barra de progreso y puede cancelar. En planos muy grandes el DXF necesita menos memoria que el DWG.'],
    ['Çalışma dosyası (.json):', 'Work file (.json):', 'Archivo de trabajo (.json):'],
    ['elle ölçümleriniz, oda/katman düzeltmeleriniz ve birim fiyatlarınız tarayıcıda saklanır; başka bilgisayara taşımak için en alttaki "Çalışmayı kaydet" ile indirip çizimi yükledikten sonra buraya bırakın.', 'your manual measurements, room/layer corrections and unit rates are kept in the browser; to move them to another computer, download them with "Save work" at the bottom and drop the file here after loading the drawing.', 'sus mediciones manuales, correcciones de estancias y capas y precios unitarios se guardan en el navegador; para llevarlos a otro ordenador, descárguelos con "Guardar trabajo" al final y arrastre el archivo aquí tras cargar el plano.'],
    ['en hızlı ve en güvenli yoldur: AutoCAD\'de', 'is the fastest and safest route: in AutoCAD use', 'es la vía más rápida y segura: en AutoCAD use'],
    ['Farklı Kaydet (SAVEAS)', 'Save As (SAVEAS)', 'Guardar como (SAVEAS)'],
    ['→ dosya türü', '→ file type', '→ tipo de archivo'],
    ['. İkili (binary) değil, normal DXF seçin.', '. Choose normal (ASCII) DXF, not binary.', '. Elija DXF normal (ASCII), no binario.'],
    ['PDF de okunur', 'PDF is read too', 'También se lee PDF'],
    [', ama yalnız AutoCAD\'den "PDF olarak çiz" ile alınmış (vektörel) PDF. Taranmış resim PDF\'ten metraj çıkmaz. Ölçek pafta yazısından (ÖLÇEK 1/50) okunur, bulunamazsa siz seçersiniz. Katman bilgisi olmayan PDF\'te duvarlar çizgi kalınlığından tahmin edilir. En doğru sonuç için DWG ya da DXF kullanın.',
      ', but only vector PDF plotted from AutoCAD. A scanned image PDF gives no quantities. The scale is read from the sheet text (SCALE 1/50); if it is not found you choose it. In a PDF without layers, walls are guessed from line weight. For the most accurate result use DWG or DXF.',
      ', pero solo PDF vectorial trazado desde AutoCAD. Un PDF escaneado (imagen) no da mediciones. La escala se lee del texto del plano (ESCALA 1/50); si no se encuentra, la elige usted. En un PDF sin capas los muros se deducen del grosor de línea. Para el resultado más exacto use DWG o DXF.'],
    ['Yalnız', 'Only the', 'Solo se lee el'],
    ['model alanı', 'model space', 'espacio modelo'],
    ['okunur; antet ve kağıt alanı hesaba girmez. Bloklar (kapı, pencere) açılarak okunur.', 'is read; title blocks and paper space are left out. Blocks (doors, windows) are exploded and read.', '; el cajetín y el espacio papel no cuentan. Los bloques (puertas, ventanas) se descomponen y se leen.'],
    ['En doğru sonuç:', 'Most accurate result:', 'Resultado más exacto:'],
    ['her odanın iç sınırını', 'make the inner boundary of each room a closed polyline with the', 'convierta el contorno interior de cada estancia en una polilínea cerrada con el comando'],
    ['komutuyla kapalı çoklu çizgi yapıp', 'command, put it on a layer named', ', colóquela en una capa llamada'],
    ['adlı bir katmana koyun, oda adını odanın içine yazın. Oda sınırı yoksa araç odaları duvar çizgilerinden ve oda adı yazılarından bulmaya çalışır.', 'and write the room name inside the room. Without room boundaries the tool tries to find rooms from wall lines and room name texts.', 'y escriba el nombre dentro de la estancia. Sin contornos, la herramienta intenta encontrar las estancias a partir de los muros y los textos de nombre.'],
    ['Kapılar: 90°lik kapı yayı (kanat açılışı) kapı sayılır, genişliği yayın yarıçapıdır. Pencereler: adı ya da katmanı PENCERE/WINDOW olan bloklar.', 'Doors: a 90° door swing arc counts as a door; its width is the arc radius. Windows: blocks whose name or layer is WINDOW/PENCERE.', 'Puertas: un arco de apertura de 90° cuenta como puerta; su ancho es el radio del arco. Ventanas: bloques cuyo nombre o capa es VENTANA/WINDOW.'],
    ['Metraj kalemleri katman katman çıkar: kapalı şekil ve taramalar m², açık çizgiler mtül. Katman rollerini aşağıdaki tablodan değiştirebilirsiniz.', 'Line items come layer by layer: closed shapes and hatches in m², open lines in linear m. You can change layer roles in the table below.', 'Las partidas salen capa por capa: formas cerradas y sombreados en m², líneas abiertas en ml. Puede cambiar las funciones de las capas en la tabla de abajo.'],
    // ayarlar
    ['Ayarlar', 'Settings', 'Ajustes'],
    ['Kat yüksekliği (m)', 'Storey height (m)', 'Altura de planta (m)'],
    ['projede bulunamazsa', 'if not found in the drawing', 'si no está en el plano'],
    ['Döşeme kalınlığı (m)', 'Slab thickness (m)', 'Espesor del forjado (m)'],
    ['Boşluk yanağı derinliği', 'Reveal depth', 'Profundidad de mochetas'],
    ['çizimden: duvar kalınlığı', 'from drawing: wall thickness', 'del plano: espesor del muro'],
    ['sabit (aşağıdaki cm)', 'fixed (cm below)', 'fija (cm abajo)'],
    ['Boşluk yanağı (cm)', 'Reveal (cm)', 'Mocheta (cm)'],
    ['sabitte, ya da duvarı bulunamayınca', 'when fixed, or when the wall is not found', 'si es fija, o si no se encuentra el muro'],
    ['Süpürgelik yüksekliği (cm)', 'Skirting height (cm)', 'Altura del rodapié (cm)'],
    ['0 = yalnız mtül', '0 = linear m only', '0 = solo ml'],
    ['Seramik yüksekliği (cm)', 'Wall tile height (cm)', 'Altura del alicatado (cm)'], ['ıslak hacim; 0 = tavana kadar', 'wet rooms; 0 = up to ceiling', 'cuartos húmedos; 0 = hasta el techo'],
    ['Çizim birimi', 'Drawing unit', 'Unidad del plano'],
    ['milimetre (mm)', 'millimetre (mm)', 'milímetro (mm)'],
    ['santimetre (cm)', 'centimetre (cm)', 'centímetro (cm)'],
    ['metre (m)', 'metre (m)', 'metro (m)'],
    ['inç', 'inch', 'pulgada'],
    ['fit', 'foot', 'pie'],
    ['PDF pafta ölçeği', 'PDF sheet scale', 'Escala de la hoja PDF'],
    ['Kapı yüksekliği (m)', 'Door height (m)', 'Altura de puerta (m)'],
    ['Pencere yüksekliği (m)', 'Window height (m)', 'Altura de ventana (m)'],
    ['Odaları bulma', 'Finding rooms', 'Detección de estancias'],
    ['Otomatik', 'Automatic', 'Automático'],
    ['Oda sınırı katmanındaki kapalı çizgiler', 'Closed lines on the room boundary layer', 'Líneas cerradas en la capa de contornos'],
    ['Duvar çizgileri ve oda adlarından', 'From wall lines and room names', 'A partir de muros y nombres de estancias'],
    ['Sade görünüm: odalarda yalnız oda pozları (zemin, tavan, sıva, boya, seramik, süpürgelik, denizlik). Katman tablosunda m² ya da mtül seçtiğiniz katmanlar yine eklenir.', 'Simple view: only room items (floor, ceiling, plaster, paint, tiles, skirting, sill). Layers you set to m² or linear m in the layer table are still added.', 'Vista sencilla: solo partidas de estancia (suelo, techo, enlucido, pintura, alicatado, rodapié, vierteaguas). Las capas que marque en m² o ml en la tabla de capas se siguen añadiendo.'],
    ['Ölçme kuralı', 'Measurement rules', 'Criterio de medición'],
    ['Otomatik (çizimdeki oda adlarından)', 'Automatic (from room names in the drawing)', 'Automático (por los nombres de estancias del plano)'],
    ['Türkiye: bütün boşluklar düşülür', 'Türkiye: all openings deducted', 'Turquía: se deducen todos los huecos'],
    ['Almanya (VOB/C): 2,5 m²ye kadar düşülmez', 'Germany (VOB/C): openings up to 2.5 m² not deducted', 'Alemania (VOB/C): huecos hasta 2,5 m² no se deducen'],
    ['İngiltere (RICS NRM2): 1 m²ye kadar düşülmez', 'United Kingdom (RICS NRM2): voids up to 1 m² not deducted', 'Reino Unido (RICS NRM2): huecos hasta 1 m² no se deducen'],
    ['İspanya (CYPE ölçütü): 4 m²ye kadar düşülmez', 'Spain (CYPE criteria): openings up to 4 m² not deducted', 'España (criterio CYPE): huecos hasta 4 m² no se deducen'],
    ['ABD: ulusal kural yok, bütün boşluklar düşülür', 'USA: no national rule, all openings deducted', 'EE. UU.: sin norma nacional, se deducen todos los huecos'],
    ['Dil', 'Language', 'Idioma'],
    // katmanlar
    ['Katmanlar ve rolleri', 'Layers and roles', 'Capas y funciones'],
    ['Oda sınırı: odaların kapalı sınır çizgileri. Duvar: oda sınırı yoksa odaları bulmak için kullanılır. Metraj kalemi: içindeki şekiller oda oda ölçülür (otomatikte kapalı = m², açık = mtül, emin olunamayan = ikisi).',
      'Room boundary: closed outlines of rooms. Wall: used to find rooms when there are no room boundaries. Line item: shapes on it are measured room by room (in automatic mode closed = m², open = linear m, uncertain = both).',
      'Contorno de estancia: líneas cerradas de las estancias. Muro: se usa para encontrar estancias si no hay contornos. Partida: sus formas se miden por estancia (en automático cerrada = m², abierta = ml, dudosa = ambas).'],
    ['Katman', 'Layer', 'Capa'], ['İçerik', 'Content', 'Contenido'], ['Rol', 'Role', 'Función'],
    // plan
    ['Plan ve elle ölçüm', 'Plan and manual measurement', 'Plano y medición manual'],
    ['tekerlek ile yakınlaş, sürükle', 'scroll to zoom, drag to pan', 'rueda para ampliar, arrastre para mover'],
    ['Ölçüm aracı', 'Measuring tool', 'Herramienta de medición'],
    ['Kaydır / seç', 'Pan / select', 'Mover / seleccionar'],
    ['Uzunluk (mtül)', 'Length (linear m)', 'Longitud (ml)'],
    ['Alan (m²)', 'Area (m²)', 'Superficie (m²)'],
    ['Adet', 'Count', 'Unidades'],
    ['Uç, orta nokta ve kesişime yakala', 'Snap to end, mid and intersection points', 'Forzar a extremo, punto medio e intersección'],
    ['Sığdır', 'Fit', 'Ajustar'], ['Tüm çizgileri göster', 'Show all lines', 'Mostrar todas las líneas'],
    ['Yazı ve ölçüleri göster', 'Show texts and dimensions', 'Mostrar textos y cotas'],
    ['Son noktayı geri al', 'Undo last point', 'Deshacer último punto'], ['Bitir', 'Finish', 'Terminar'], ['Vazgeç', 'Discard', 'Descartar'],
    ['Elle ölçümler', 'Manual measurements', 'Mediciones manuales'], ['Elle ölçüm', 'Manual measurement', 'Medición manual'],
    ['Blok ve yazı sayımı', 'Block and text count', 'Recuento de bloques y textos'],
    ['Yazı ara ve say (ör. P1, S101, LAVABO)', 'Search and count text (e.g. P1, S101, SINK)', 'Buscar y contar texto (p. ej. P1, S101, LAVABO)'],
    ['Tam eşleşme', 'Exact match', 'Coincidencia exacta'], ['Planda göster', 'Show on plan', 'Mostrar en el plano'],
    ['Adet ölçümü olarak ekle', 'Add as a count measurement', 'Añadir como medición por unidades'],
    ['Bloklar (kapı, pencere, vitrifiye, armatür …)', 'Blocks (doors, windows, sanitary ware, fittings …)', 'Bloques (puertas, ventanas, aparatos sanitarios, griferías …)'],
    ['adet, katman ve katlara göre', 'count, by layer and floor', 'unidades, por capa y planta'],
    ['Bir ölçümü düzeltmek için noktasını tutup sürükleyin.', 'To correct a measurement, drag its point.', 'Para corregir una medición, arrastre su punto.'],
    // oda oda
    ['Oda oda metraj', 'Room-by-room quantities', 'Mediciones por estancia'],
    ['Oda adlarını ve oda yüksekliğini değiştirebilirsiniz. Her kalemin tek birimi var (m² ya da mtül); birimin nereden geldiği satırın notunda yazar.', 'You can change room names and room heights. Each item has one unit (m² or linear m); the note on the row says where the unit comes from.', 'Puede cambiar nombres y alturas de las estancias. Cada partida tiene una unidad (m² o ml); la nota de la fila dice de dónde sale.'],
    ['Kapanış kontrolü: dıştan dışa alan', 'Closure check: gross floor area', 'Comprobación de cierre: superficie construida'],
    ['Kalıp planı: beton ve kalıp', 'Formwork plan: concrete and formwork', 'Plano de encofrado: hormigón y encofrado'],
    ['Donatı (demir) metrajı', 'Reinforcement (rebar) quantities', 'Medición de armaduras'],
    ['Katman katman kaynak ve sayılamayan etiketler', 'Sources by layer and labels that could not be counted', 'Origen por capa y etiquetas no contables'],
    ['Duvar örgüsü', 'Masonry walls', 'Fábrica de muros'],
    ['Dış cephe (yaklaşık)', 'External façade (approximate)', 'Fachada exterior (aproximada)'],
    ['Kapı ve pencere çizelgesi', 'Door and window schedule', 'Cuadro de puertas y ventanas'],
    ['Mahal listesi (kaplama tipleri)', 'Room finish schedule', 'Cuadro de acabados'],
    ['Genel toplam', 'Grand total', 'Total general'],
    ['Excel\'e aktar (.xlsx)', 'Export to Excel (.xlsx)', 'Exportar a Excel (.xlsx)'],
    ['CSV indir', 'Download CSV', 'Descargar CSV'], ['Yazdır', 'Print', 'Imprimir'],
    ['Çalışmayı kaydet (.json)', 'Save work (.json)', 'Guardar trabajo (.json)'],
    ['Metraj mobil uygulamasında açılacak dosya: kat, oda, duvar ve iş kalemleri', 'File for the mobile app: floors, rooms, walls and items', 'Archivo para la app móvil: plantas, estancias, muros y partidas'],
    ['Mobil için kaydet', 'Save for mobile', 'Guardar para móvil'],
    ['Projeyi hesabına kaydeder; mobil uygulamada aynı hesapla açılır', 'Saves the project to your account; it opens in the mobile app with the same account', 'Guarda el proyecto en su cuenta; se abre en la app móvil con la misma cuenta'],
    ['Hesabıma kaydet', 'Save to my account', 'Guardar en mi cuenta'],
    ['Birden çok dosyayı (mimari, statik, farklı bloklar) birlikte seçebilirsiniz; hangisinin hangi proje olduğu bulunur.', 'You can choose several files at once (architectural, structural, different blocks); the tool works out which project each one is.', 'Puede elegir varios archivos a la vez (arquitectura, estructura, distintos bloques); la herramienta identifica qué proyecto es cada uno.'],
    ['Yüklenen dosyalar', 'Uploaded files', 'Archivos cargados'],
    ['Açtığım her projeyi hesabıma kendiliğinden kaydet', 'Save every project I open to my account automatically', 'Guardar automáticamente en mi cuenta cada proyecto que abra'],
    ['Proje türü anlaşılamadı.', 'The project type could not be determined.', 'No se pudo determinar el tipo de proyecto.'],
    ['Yaklaşık maliyet', 'Approximate cost', 'Coste aproximado'],
    ['poz no ve birim fiyatı siz yazın', 'you enter item codes and unit rates', 'usted introduce códigos y precios unitarios'],
    ['Miktarlar yukarıdaki metrajdan gelir. Poz numarasını ve birim fiyatı Çevre, Şehircilik ve İklim Değişikliği Bakanlığı birim fiyat listesinden ya da kendi analizinizden yazın; araç fiyat uydurmaz. Yazdığınız fiyatlar bu tarayıcıda kalem adına göre saklanır. Tutar = miktar × birim fiyat, pursantaj = kalem tutarı / toplam. Yüklenici kârı ve genel gider oranı:',
      'Quantities come from the takeoff above. Enter item codes and unit rates from your local price book or your own analysis; the tool never makes up prices. Your rates are kept in this browser by item name. Amount = quantity × unit rate, share = item amount / total. Contractor profit and overheads:',
      'Las cantidades salen de la medición de arriba. Introduzca códigos y precios unitarios de su base de precios o de su propio análisis; la herramienta no inventa precios. Los precios se guardan en este navegador por partida. Importe = cantidad × precio unitario, porcentaje = importe / total. Beneficio y gastos generales:'],
    ['%. Blok adetlerini eklemek için blok tablosunda "Maliyete ekle"yi işaretleyin.', '%. To add block counts, tick "Add to cost" in the block table.', '%. Para añadir unidades de bloques, marque "Añadir al coste" en la tabla de bloques.'],
    ['Hesabına giriş', 'Sign in to your account', 'Acceder a su cuenta'],
    ['Projelerin hesabına kaydedilir ve Metraj mobil uygulamasında aynı hesapla açılır.', 'Projects are saved to your account and open in the mobile app with the same account.', 'Los proyectos se guardan en su cuenta y se abren en la app móvil con la misma cuenta.'],
    ['E-posta', 'Email', 'Correo electrónico'], ['Şifre (en az 8 karakter)', 'Password (at least 8 characters)', 'Contraseña (mínimo 8 caracteres)'],
    ['Giriş yap', 'Sign in', 'Entrar'], ['Hesap aç', 'Create account', 'Crear cuenta'],
    ['Kat yüksekliği kaç metre?', 'What is the storey height in metres?', '¿Cuál es la altura de planta en metros?'],
    ['Çizimde kat kotları bulunamadı. Döşeme üstünden bir üst döşemenin üstüne kat yüksekliğini yazın; duvar yüksekliği bundan döşeme kalınlığı düşülerek bulunur. Farklı yükseklikteki kat ya da odaları sonra tek tek değiştirebilirsiniz.',
      'No floor levels were found in the drawing. Enter the storey height from top of slab to top of the slab above; wall height is this minus the slab thickness. You can change floors or rooms with other heights later.',
      'No se encontraron cotas de planta en el plano. Escriba la altura de planta de cara superior de forjado a cara superior del forjado siguiente; la altura de pared es esta menos el espesor del forjado. Después puede cambiar plantas o estancias con otra altura.'],
    ['Tur: örnek çizim için 2,80 yazıldı. "Hesapla"ya basın, tur oradan devam eder.', 'Tour: 2.80 was entered for the sample. Press "Calculate" and the tour continues.', 'Recorrido: se ha escrito 2,80 para el ejemplo. Pulse "Calcular" y el recorrido sigue.'],
    ['ör. 2,80', 'e.g. 2.80', 'p. ej. 2,80'], ['Hesapla', 'Calculate', 'Calcular'],
    ['← Yardımcı Programlar', '← Tools', '← Herramientas'],
    ['Hesaplar yaklaşıktır ve çizimin doğruluğuna bağlıdır; ihale ve hakediş öncesi kontrol edin. DWG okuma', 'Results are approximate and depend on the accuracy of the drawing; check them before tenders and payment certificates. DWG reading uses', 'Los resultados son aproximados y dependen de la exactitud del plano; revíselos antes de licitar o certificar. La lectura de DWG usa'],
    ['(LibreDWG, GPL-3.0) ile yapılır.', '(LibreDWG, GPL-3.0).', '(LibreDWG, GPL-3.0).'],
    ['Turu kapat', 'Close tour', 'Cerrar recorrido'], ['Geri', 'Back', 'Atrás'], ['İleri', 'Next', 'Siguiente'],
    // tablolar ve sık yazılar
    ['Kalem', 'Item', 'Partida'], ['Miktar', 'Quantity', 'Cantidad'], ['Birim', 'Unit', 'Unidad'], ['Not', 'Note', 'Nota'],
    ['Toplam', 'Total', 'Total'], ['Oda', 'Room', 'Estancia'], ['Oda adı', 'Room name', 'Nombre de estancia'], ['Kat', 'Floor', 'Planta'],
    ['Sıra', 'No.', 'N.º'], ['Tür', 'Type', 'Tipo'], ['Sil', 'Delete', 'Eliminar'], ['Göster', 'Show', 'Mostrar'], ['Düş', 'Deduct', 'Deducir'],
    ['Açıklamalar', 'Notes', 'Notas'], ['Blok adı', 'Block name', 'Nombre de bloque'], ['Blok sayımı', 'Block count', 'Recuento de bloques'],
    ['Katlara göre', 'By floor', 'Por planta'], ['Kalınlığa göre', 'By thickness', 'Por espesor'], ['Kalınlığa göre toplam', 'Total by thickness', 'Total por espesor'],
    ['Kat kat özet', 'Summary by floor', 'Resumen por planta'], ['Kat planı', 'Floor plan', 'Plano de planta'], ['Kat planı dışında', 'Outside floor plans', 'Fuera de los planos de planta'],
    ['Oda listesi', 'Room list', 'Lista de estancias'], ['Oda oda', 'Room by room', 'Por estancia'], ['Oda kalemleri', 'Room items', 'Partidas de estancia'],
    ['Oda kalemleri toplamı', 'Room items total', 'Total de partidas de estancia'], ['Çizim kalemleri', 'Drawing items', 'Partidas del plano'], ['Çizim kalemleri toplamı', 'Drawing items total', 'Total de partidas del plano'],
    ['Oda dışı', 'Outside rooms', 'Fuera de estancias'], ['Oda dışında kalanlar', 'Outside rooms', 'Fuera de estancias'], ['Hiçbir odanın içinde olmayan kalemler', 'Items not inside any room', 'Partidas fuera de cualquier estancia'],
    ['Proje kontrolü', 'Drawing check', 'Revisión del plano'], ['Kapanış kontrolü', 'Closure check', 'Comprobación de cierre'], ['Mahal numaraları', 'Room numbers', 'Números de estancia'],
    ['Toplam taban alanı', 'Total floor area', 'Superficie útil total'], ['Cephe toplamı', 'Façade total', 'Total de fachada'], ['Duvar toplamı', 'Walls total', 'Total de muros'],
    ['Donatı', 'Reinforcement', 'Armadura'], ['Donatı toplamı', 'Reinforcement total', 'Total de armadura'], ['Doğrama', 'Doors and windows', 'Carpintería'],
    ['Kalıp', 'Formwork', 'Encofrado'], ['Kalıp m²', 'Formwork m²', 'Encofrado m²'], ['Kalıp planı', 'Formwork plan', 'Plano de encofrado'],
    ['Dış cephe', 'Façade', 'Fachada'], ['Toprak altı dış duvar', 'Below-ground external wall', 'Muro exterior bajo rasante'], ['Döşeme', 'Slab', 'Forjado'], ['Döşeme kotu', 'Slab level', 'Cota de forjado'],
    ['Çap', 'Diameter', 'Diámetro'], ['Çaplara göre', 'By diameter', 'Por diámetro'], ['Ø14 ve üstü', 'Ø14 and above', 'Ø14 y mayores'],
    ['Kapılar', 'Doors', 'Puertas'], ['Kapı', 'Door', 'Puerta'], ['Pencere', 'Window', 'Ventana'], ['Duvar', 'Wall', 'Muro'], ['kapı yok', 'no door', 'sin puerta'],
    ['mtül', 'lin. m', 'ml'], ['Yazılı alan ile hesaplanan alan farklı', 'Written area differs from calculated area', 'La superficie escrita difiere de la calculada'],
    ['Ölçü çizgisi ile oda kenarı farklı', 'Dimension line differs from room edge', 'La cota difiere del lado de la estancia'],
    ['Hesap için kat yüksekliği gerekli.', 'A storey height is needed for the calculation.', 'Se necesita la altura de planta para calcular.'],
    ['Lütfen 0,5 ile 20 m arasında bir yükseklik yazın.', 'Please enter a height between 0.5 and 20 m.', 'Escriba una altura entre 0,5 y 20 m.'],
    ['Yalnızca .dwg, .dxf ve .pdf dosyaları okunur.', 'Only .dwg, .dxf and .pdf files are read.', 'Solo se leen archivos .dwg, .dxf y .pdf.'],
    ['Bu PDF parola korumalı. Parolasız kaydedip tekrar yükleyin.', 'This PDF is password protected. Save it without a password and upload it again.', 'Este PDF está protegido con contraseña. Guárdelo sin contraseña y vuelva a subirlo.'],
    ['Bu dosya bir metraj çalışma dosyası değil.', 'This file is not a takeoff work file.', 'Este archivo no es un archivo de trabajo de mediciones.'],
    ['Dosya okunuyor', 'Reading file', 'Leyendo archivo'], ['Çizim çözümleniyor', 'Parsing drawing', 'Analizando plano'], ['Katmanlar hazırlanıyor', 'Preparing layers', 'Preparando capas'],
    ['Plan çizimi hazırlanıyor', 'Preparing plan view', 'Preparando vista del plano'], ['DWG çözülüyor', 'Decoding DWG', 'Decodificando DWG'], ['DWG ikinci okuyucuyla çözülüyor', 'Decoding DWG with the second reader', 'Decodificando DWG con el segundo lector'],
    ['PDF çizgileri ölçeğe göre çevriliyor', 'Converting PDF lines to scale', 'Convirtiendo líneas del PDF a escala'], ['Odalar ve kalemler çıkarılıyor', 'Finding rooms and items', 'Obteniendo estancias y partidas'],
    ['Hesaplanıyor', 'Calculating', 'Calculando'], ['İptal edildi.', 'Cancelled.', 'Cancelado.'], ['İşlem iptal edildi.', 'Operation cancelled.', 'Operación cancelada.'],
    ['Örnek çizim açılıyor…', 'Opening sample drawing…', 'Abriendo plano de ejemplo…'], ['Tur: örnek çizim açılıyor…', 'Tour: opening sample drawing…', 'Recorrido: abriendo plano de ejemplo…'], ['Sıra sizde', 'Your turn', 'Su turno'],
    ['duvar çizgileri ve oda adları', 'wall lines and room names', 'muros y nombres de estancias'], ['oda sınırı çizgileri', 'room boundary lines', 'contornos de estancias'],
    ['· sorun bulunmadı', '· no problems found', '· sin problemas'],
    // kalemler (çekirdek)
    ['Zemin alanı (döşeme kaplaması)', 'Floor area (floor finish)', 'Superficie de suelo (pavimento)'],
    ['Tavan alanı (tavan sıvası, boyası)', 'Ceiling area (ceiling plaster, paint)', 'Superficie de techo (enlucido, pintura)'],
    ['Oda çevresi', 'Room perimeter', 'Perímetro de la estancia'], ['Duvar alanı, brüt', 'Wall area, gross', 'Superficie de paredes, bruta'],
    ['Boşluk düşümü (kapı, pencere)', 'Opening deduction (doors, windows)', 'Deducción de huecos (puertas, ventanas)'],
    ['Boşluk yanakları (+)', 'Reveals (+)', 'Mochetas (+)'], ['Boşluk yanakları (ayrı, mtül)', 'Reveals (separate, linear m)', 'Mochetas (aparte, ml)'],
    ['Duvar sıvası (net)', 'Wall plaster (net)', 'Enlucido de paredes (neto)'], ['Duvar boyası', 'Wall paint', 'Pintura de paredes'], ['Duvar sıvası', 'Wall plaster', 'Enlucido de paredes'],
    ['Duvar seramiği (ıslak hacim, tam yükseklik)', 'Wall tiles (wet room, full height)', 'Alicatado (cuarto húmedo, altura completa)'], ['Duvar seramiği (ıslak hacim)', 'Wall tiles (wet room)', 'Alicatado (cuarto húmedo)'], ['Duvar boyası (seramik üstü)', 'Wall paint (above tiles)', 'Pintura de paredes (sobre el alicatado)'], ['Duvar seramiği', 'Wall tiles', 'Alicatado'],
    ['Su yalıtımı (ıslak hacim zemini + 30 cm dönüş)', 'Waterproofing (wet room floor + 30 cm upstand)', 'Impermeabilización (suelo de cuarto húmedo + 30 cm de remonte)'],
    ['Süpürgelik', 'Skirting', 'Rodapié'], ['Denizlik', 'Window sill', 'Vierteaguas'], ['Hacim (bilgi)', 'Volume (info)', 'Volumen (información)'],
    ['Betonarme demiri Ø14 ve üstü', 'Reinforcing steel Ø14 and above', 'Acero corrugado Ø14 y mayores'],
    ['Yüklenici kârı ve genel gider', 'Contractor profit and overheads', 'Beneficio y gastos generales'], ['Yaklaşık maliyet (KDV hariç)', 'Approximate cost (excl. VAT)', 'Coste aproximado (sin IVA)'],
    ['Poz no', 'Item code', 'Código'], ['Birim fiyat', 'Unit rate', 'Precio unitario'], ['Tutar', 'Amount', 'Importe'], ['Pursantaj', 'Share', 'Porcentaje'],
    ['Maliyete ekle', 'Add to cost', 'Añadir al coste'], ['Islak hacim', 'Wet room', 'Cuarto húmedo'], ['Duvar yüksekliği', 'Wall height', 'Altura de pared'], ['Ek düşüm (m²)', 'Extra deduction (m²)', 'Deducción adicional (m²)'],
    ['hesaba katma', 'exclude from totals', 'excluir del total'], ['Adı okunamayan alan', 'Unnamed area', 'Espacio sin nombre']
  ];
  // değişen yazılar: [düzenli ifade, English, Español] (İngilizce ve İspanyolcada $1, $2 … yakalananlar)
  const KAL = [
    [/^kat yük\. (.+?) m \(girilen kat yüksekliği\)$/, 'storey ht. $1 m (entered storey height)', 'alt. planta $1 m (altura introducida)'],
    [/^kapı: (\d+) adet (.+)$/, 'doors: $1 × $2', 'puertas: $1 × $2'], [/^pencere: (\d+) adet (.+)$/, 'windows: $1 × $2', 'ventanas: $1 × $2'], [/^kapı: ([\d.,]+)$/, 'doors: $1', 'puertas: $1'], [/^pencere: ([\d.,]+)$/, 'windows: $1', 'ventanas: $1'], [/^(\d+) adet (\d.*)$/, '$1 × $2', '$1 × $2'], [/^(\d+) adet$/, '$1 pcs', '$1 uds.'],
    [/^Pafta (\d+)$/, 'Sheet $1', 'Hoja $1'],
    [/^(\d+) oda$/, '$1 rooms', '$1 estancias'], [/^(\d+) kat planı$/, '$1 floor plans', '$1 plantas'],
    [/^(.+) parçası( \d+)?$/, 'part of $1$2', 'parte de $1$2'],
    [/^(.+) okundu: (\d+) katman, ([\d.,]+) çizim öğesi, (\d+) oda\.$/, '$1 read: $2 layers, $3 drawing entities, $4 rooms.', '$1 leído: $2 capas, $3 entidades, $4 estancias.'],
    [/^, (\d+) kat planı$/, ', $1 floor plans', ', $1 plantas'],
    [/^Ölçme kuralı: (.+)$/, 'Measurement rules: $1', 'Criterio de medición: $1'],
    [/^Çizimde (.+) m² yazıyor, hesaplanan (.+) m² \(fark %(.+)\)\.$/, 'The drawing says $1 m², calculated $2 m² (difference $3%).', 'El plano indica $1 m², calculado $2 m² (diferencia $3 %).'],
    [/^(.+) okundu: (\d+) katman, ([\d.,]+) çizim öğesi, (\d+) oda, (\d+) kat planı\.$/, '$1 read: $2 layers, $3 drawing entities, $4 rooms, $5 floor plans.', '$1 leído: $2 capas, $3 entidades, $4 estancias, $5 plantas.'],
    [/^İçinde birden çok oda adı var \((.+)\)\.$/, 'It contains more than one room name ($1).', 'Contiene más de un nombre de estancia ($1).'],
    [/^Aynı yazı \((.+) m²\) (.+) odasında da var ve orada hesapla tutuyor$/, 'The same label ($1 m²) is also in room $2 and matches the calculation there', 'El mismo texto ($1 m²) está también en la estancia $2 y allí coincide con el cálculo'],
    [/^Aynı alan yazısı (.+) odasında da var ve orada hesapla tutuyor$/, 'The same area label is also in room $1 and matches the calculation there', 'El mismo texto de superficie está también en la estancia $1 y allí coincide con el cálculo'],
    [/^Düzeltme: ince bölme\/şaft çizgileri \((.+)\)$/, 'Correction: thin partition/shaft lines ($1)', 'Corrección: líneas finas de tabique/patinillo ($1)'],
    [/^Kaba kontrol: (.+)$/, 'Rough check: $1', 'Comprobación aproximada: $1'],
    [/^(.+) okundu: (\d+) katman, ([\d.,]+) çizim öğesi\.$/, '$1 read: $2 layers, $3 drawing entities.', '$1 leído: $2 capas, $3 entidades.'],
    [/^Adedi ya da boyu yazmayan etiketler \(ör\. (.+)\) sayılamaz$/, 'Labels without a count or length (e.g. $1) cannot be counted', 'Las etiquetas sin número o longitud (p. ej. $1) no se pueden contar'],
    [/^Adı okunamayan alan( \d+)?$/, 'Unnamed area$1', 'Espacio sin nombre$1']
  ];
  const ULKE = { 'Türkiye': ['Türkiye', 'Turquía'], 'Almanya (VOB/C)': ['Germany (VOB/C)', 'Alemania (VOB/C)'], 'İngiltere (RICS NRM2)': ['United Kingdom (RICS NRM2)', 'Reino Unido (RICS NRM2)'], 'İspanya (CYPE ölçütü)': ['Spain (CYPE criteria)', 'España (criterio CYPE)'], 'ABD (ulusal kural yok)': ['USA (no national rule)', 'EE. UU. (sin norma nacional)'] };
  for (const [k, [e, s]] of Object.entries(ULKE)) SOZ.push([k, e, s]);

  // katlar üst üste denetimi, tesisat metrajı ve otomatik tanıma yazıları
  SOZ.push(
    ['Mekanik ve elektrik metrajı', 'Mechanical and electrical takeoff', 'Medición mecánica y eléctrica'], ['Mekanik ve elektrik', 'Mechanical and electrical', 'Mecánica y electricidad'],
    ['Yangın algılama metrajı', 'Fire detection takeoff', 'Medición de detección de incendios'], ['Yangın söndürme tesisatı metrajı', 'Fire suppression takeoff', 'Medición de extinción de incendios'],
    ['Cihazlar', 'Devices', 'Aparatos'], ['Borular', 'Pipes', 'Tuberías'], ['Kanallar', 'Ducts', 'Conductos'], ['Kablolar', 'Cables', 'Cables'], ['Boy / alan', 'Length / area', 'Longitud / superficie'], ['Kaç kat için', 'For how many storeys', 'Para cuántas plantas'], ['Say', 'Count', 'Contar'], ['Yok say', 'Ignore', 'Ignorar'],
    ['Nereden', 'Source', 'Origen'], ['Tip', 'Type', 'Tipo'], ['Pafta', 'Sheet', 'Hoja'], ['Paftalar ve kat sayısı', 'Sheets and number of storeys', 'Hojas y número de plantas'], ['Eleman', 'Element', 'Elemento'], ['Fark', 'Difference', 'Diferencia'], ['Kesit', 'Section', 'Sección'], ['Hepsi', 'All', 'Todo'], ['Odalar', 'Rooms', 'Estancias'], ['Tavan', 'Ceiling', 'Techo'],
    ['Uzunluk (m)', 'Length (m)', 'Longitud (m)'], ['Net (m²)', 'Net (m²)', 'Neto (m²)'], ['Kalan (m²)', 'Remaining (m²)', 'Restante (m²)'], ['Beton m³', 'Concrete m³', 'Hormigón m³'], ['Tutar (TL)', 'Amount (TL)', 'Importe (TL)'], ['Birim fiyat (TL)', 'Unit rate (TL)', 'Precio unitario (TL)'], ['Açıklama (siz yazın)', 'Description (yours)', 'Descripción (la suya)'],
    ['Duvar (−)', 'Wall (−)', 'Muro (−)'], ['Kolon (−)', 'Column (−)', 'Pilar (−)'], ['Duvar / kolon çizgisi', 'Wall / column line', 'Línea de muro / pilar'], ['Kolon / perde (oda sınırı, duvar metrajına girmez)', 'Column / shear wall (room boundary, not in the wall takeoff)', 'Pilar / muro estructural (límite de estancia, fuera de la medición de muros)'],
    ['Merdiven çizgisi (oda ayırmada yardımcı)', 'Stair line (helps separate rooms)', 'Línea de escalera (ayuda a separar estancias)'], ['Oda sınırı (kapalı çizgi)', 'Room boundary (closed line)', 'Límite de estancia (línea cerrada)'], ['Metraj kalemi (otomatik)', 'Takeoff item (automatic)', 'Partida (automática)'], ['Metraj kalemi: ikisi de', 'Takeoff item: both', 'Partida: ambas'], ['Metraj kalemi: m²', 'Takeoff item: m²', 'Partida: m²'], ['Metraj kalemi: mtül', 'Takeoff item: linear m', 'Partida: ml'],
    ['Mahal listesi', 'Finish schedule', 'Cuadro de acabados'], ["Mahal listesi (kaplama tiplerine göre, ayrıntı 5g'de)", 'Finish schedule (by finish type, details in 5g)', 'Cuadro de acabados (por tipo, detalle en 5g)'], ["Mekanik ve elektrik (ayrıntı 4t'de)", 'Mechanical and electrical (details in 4t)', 'Mecánica y electricidad (detalle en 4t)'],
    ['Döşeme toplamı', 'Floor total', 'Total de suelos'], ['Tavan toplamı', 'Ceiling total', 'Total de techos'], ['Süpürgelik toplamı', 'Skirting total', 'Total de rodapié'],
    ['Asansör kuyusu alanı (döşemede boşluk)', 'Lift shaft area (opening in slab)', 'Superficie del hueco de ascensor (hueco en forjado)'], ['Asansör kuyusu iç duvar yüzü', 'Lift shaft inner wall face', 'Cara interior del hueco de ascensor'], ['Hava boşluğu alanı (döşemede boşluk)', 'Light well area (opening in slab)', 'Superficie del patio de luces (hueco en forjado)'], ['Hava boşluğu iç duvar yüzü', 'Light well inner wall face', 'Cara interior del patio de luces'], ['Şaft alanı (döşemede boşluk)', 'Shaft area (opening in slab)', 'Superficie del patinillo (hueco en forjado)'], ['Şaft iç duvar yüzü', 'Shaft inner wall face', 'Cara interior del patinillo'],
    ['Katlar üst üste', 'Storeys overlaid', 'Plantas superpuestas'], ['Kat arası', 'Storey gap', 'Separación'], ['Çevir', 'Rotate', 'Girar'], ['Mimari ile statik karşılaştırması', 'Architectural vs structural check', 'Comparación arquitectura y estructura'], ['Mimari ile statikte kolon yerleri ve kesitleri aynı.', 'Column positions and sections match in the architectural and structural drawings.', 'Las posiciones y secciones de los pilares coinciden en arquitectura y estructura.'],
    ['Statik projeyi de yüklerseniz ikisinin kolonları karşılaştırılır.', 'If you also load the structural drawing, the columns of the two are compared.', 'Si carga también el plano de estructura, se comparan los pilares de ambos.'], ['Mimari projeyi de yüklerseniz ikisinin kolonları karşılaştırılır.', 'If you also load the architectural drawing, the columns of the two are compared.', 'Si carga también el plano de arquitectura, se comparan los pilares de ambos.'], ['uyumsuzluk bulunmadı', 'no mismatch found', 'sin discrepancias'], ['(mekân adı tahmin)', '(room name is a guess)', '(nombre de estancia estimado)'], ['göster', 'show', 'mostrar'],
    ['Altlıktaki mimari planın odalarını da ölç', 'Also measure the rooms of the background architectural plan', 'Medir también las estancias del plano de fondo'], ['Bu dosya bir tesisat projesi; metrajı yukarıda. Altındaki mimari planın odaları hesaplanmadı.', 'This is a services drawing; its takeoff is above. The rooms of the background plan were not calculated.', 'Es un plano de instalaciones; su medición está arriba. No se calcularon las estancias del plano de fondo.'],
    ['Cihazlar sembolünden sayılır; adı lejanttan, yoksa yanındaki yazıdan ya da blok adından gelir. Borular, kanallar ve kablolar çizgilerinden ölçülür, çap ve kanal ölçüsü yanındaki yazıdan alınır. Planda görünmeyen düşey kolonlar ve cihaz inişleri bu boylara dahil değildir.', 'Devices are counted from their symbols; the name comes from the legend, otherwise from the text beside it or the block name. Pipes, ducts and cables are measured along their lines; diameter and duct size come from the text beside them. Vertical risers and drops that do not show on plan are not included.', 'Los aparatos se cuentan por su símbolo; el nombre viene de la leyenda o, si no, del texto contiguo o del nombre del bloque. Tuberías, conductos y cables se miden por sus líneas; el diámetro y la sección se toman del texto contiguo. No se incluyen montantes ni bajadas verticales que no se ven en planta.'],
    ['Bir pafta birkaç katı temsil ediyorsa (ör. 2-5. kat planı) o kadar kez sayılır. Sayılmasını istemediğiniz paftanın işaretini kaldırın.', 'A sheet that stands for several storeys (e.g. 2nd–5th floor plan) is counted that many times. Untick any sheet you do not want counted.', 'Una hoja que representa varias plantas (p. ej. plantas 2–5) se cuenta ese número de veces. Desmarque las hojas que no quiera contar.'],
    ['Ana hat (SDM)', 'Main line (SDM)', 'Línea principal (SDM)'], ['Branşman hattı (SDM)', 'Branch line (SDM)', 'Ramal (SDM)'], ['Yangın dolabı hattı', 'Fire cabinet line', 'Línea de BIE'], ['Yangın ana hattı', 'Fire main', 'Red principal contra incendios'], ['Drenaj hattı', 'Drain line', 'Línea de drenaje'], ['Yangın dolabı', 'Fire hose cabinet', 'BIE (armario)'], ['Sprinkler', 'Sprinkler', 'Rociador'], ['Sprinkler, duvar tipi', 'Sprinkler, sidewall', 'Rociador de pared'],
    ['Kelebek vana', 'Butterfly valve', 'Válvula de mariposa'], ['Küresel vana', 'Ball valve', 'Válvula de bola'], ['Test ve drenaj vanası', 'Test and drain valve', 'Válvula de prueba y drenaje'], ['Islak alarm vanası', 'Wet alarm valve', 'Válvula de alarma húmeda'], ['Akış anahtarı (flow switch)', 'Flow switch', 'Interruptor de flujo'], ['Manometre', 'Pressure gauge', 'Manómetro'],
    ['Duman dedektörü', 'Smoke detector', 'Detector de humo'], ['Isı dedektörü', 'Heat detector', 'Detector térmico'], ['Kombine dedektör', 'Combined detector', 'Detector combinado'], ['Gaz dedektörü', 'Gas detector', 'Detector de gas'], ['Yangın butonu', 'Fire call point', 'Pulsador de alarma'], ['Yangın sireni', 'Fire sounder', 'Sirena de incendios'], ['Acil yönlendirme (EXIT)', 'Exit sign', 'Señal de salida (EXIT)'], ['EXIT kablosu', 'Exit sign cable', 'Cable de señal EXIT'], ['Siren kablosu', 'Sounder cable', 'Cable de sirena'], ['Yangın algılama kablosu', 'Fire detection cable', 'Cable de detección'],
    ['Panel radyatör', 'Panel radiator', 'Radiador de panel'], ['Kollektör', 'Manifold', 'Colector'], ['Fan coil', 'Fan coil', 'Fan coil'], ['İç ünite', 'Indoor unit', 'Unidad interior'], ['Dış ünite', 'Outdoor unit', 'Unidad exterior'],
    ['oda yazısı yok', 'no room label', 'sin rótulo de estancia'], ['Balkon (tahmin)', 'Balcony (guess)', 'Balcón (estimado)'], ['Hol (tahmin)', 'Hall (guess)', 'Vestíbulo (estimado)'], ['Koridor (tahmin)', 'Corridor (guess)', 'Pasillo (estimado)'], ['Merdiven (tahmin)', 'Stairs (guess)', 'Escalera (estimada)'], ['Hava boşluğu (tahmin)', 'Light well (guess)', 'Patio de luces (estimado)'], ['Şaft (tahmin)', 'Shaft (guess)', 'Patinillo (estimado)'], ['Asansör (tahmin)', 'Lift (guess)', 'Ascensor (estimado)'], ['Mutfak (tahmin)', 'Kitchen (guess)', 'Cocina (estimada)'], ['Banyo (tahmin)', 'Bathroom (guess)', 'Baño (estimado)'], ['WC (tahmin)', 'WC (guess)', 'Aseo (estimado)'], ['Yatak odası (tahmin)', 'Bedroom (guess)', 'Dormitorio (estimado)'], ['Salon (tahmin)', 'Living room (guess)', 'Salón (estimado)'], ['Oda (tahmin)', 'Room (guess)', 'Habitación (estimada)'], ['Depo (tahmin)', 'Store (guess)', 'Trastero (estimado)'],
    ['Adedi ya da boyu yazmadığı için sayılamayan', 'Not counted because the number or length is missing', 'No contado porque falta el número o la longitud']
  );
  SOZ.push(['(görünüşten)', '(from elevation)', '(del alzado)'], ['cephe görünüşü', 'elevation', 'alzado'], ['(varsayılan)', '(default)', '(por defecto)'], ['Kapı ve pencere yükseklikleri önce çizimdeki etiketlerden (ör. 90/210) okunur; etiketi yoksa cephe görünüşünde aynı yerdeki açıklıktan alınır; o da yoksa yukarıdaki varsayılan yükseklikler kullanılır.', 'Door and window heights are read first from the labels on the drawing (e.g. 90/210); if there is no label, from the opening at the same place in the elevation; otherwise the default heights above are used.', 'Las alturas de puertas y ventanas se leen primero de las etiquetas del plano (p. ej. 90/210); si no hay, del hueco en el mismo lugar del alzado; si tampoco, se usan las alturas por defecto indicadas arriba.'],
    ['Hol', 'Hall', 'Vestíbulo'], ['Koridor', 'Corridor', 'Pasillo'], ['Balkon', 'Balcony', 'Balcón'], ['Merdiven', 'Stairs', 'Escalera'], ['Hava boşluğu', 'Light well', 'Patio de luces'], ['Şaft', 'Shaft', 'Patinillo'], ['Asansör', 'Lift', 'Ascensor'], ['Asansör kuyusu', 'Lift shaft', 'Hueco de ascensor'], ['Mutfak', 'Kitchen', 'Cocina'], ['Banyo', 'Bathroom', 'Baño'], ['Yatak odası', 'Bedroom', 'Dormitorio'], ['Salon', 'Living room', 'Salón'], ['Depo', 'Store', 'Trastero']);
  // virgülle dizilmiş kısa ifadeler tek tek çevrilir: "2 kapı, penceresiz", "kesit (93), çatı planı (4)"
  const GOR_AD = { 'çatı planı': ['roof plan', 'planta de cubierta'], 'vaziyet planı': ['site plan', 'plano de situación'], kesit: ['section', 'sección'], 'görünüş': ['elevation', 'alzado'], 'yangın tahliye planı': ['fire escape plan', 'plano de evacuación'], detay: ['detail', 'detalle'], 'tesisat planı': ['services plan', 'plano de instalaciones'], 'alan krokisi': ['area sketch', 'croquis de superficies'], tablo: ['table', 'tabla'], 'küçük ölçekli kopya': ['small-scale copy', 'copia a menor escala'] };
  const liste = (x, d) => x.split(/, /).map(q => { const g = /^(.+?) \((\d+)\)$/.exec(q); if (g && GOR_AD[g[1]]) return GOR_AD[g[1]][d === 'es' ? 1 : 0] + ' (' + g[2] + ')'; const r = metin(q, d); return r == null ? q : r; }).join(', ');
  KAL.push(
    [/^(Balkon|Hol|Koridor|Merdiven|Hava boşluğu|Şaft|Asansör|Mutfak|Banyo|WC|Yatak odası|Salon|Oda|Depo) \(tahmin\) (\d+)$/, (m, d) => MAP[d].get(m[1] + ' (tahmin)') + ' ' + m[2]],
    [/^Bu mekânın adı çizimde yazmıyor\. "(.+)" olduğu şundan anlaşıldı: (.+) \(güven %(\d+)\)\.$/, (m, d) => d === 'es' ? `El plano no da nombre a este espacio. Se tomó como "${t(m[1], d)}" porque: ${liste(m[2], d)} (confianza ${m[3]} %).` : `The drawing gives no name for this space. It was taken as "${t(m[1], d)}" because: ${liste(m[2], d)} (confidence ${m[3]}%).`],
    [/^Düzeltme: tür çizimden tahmin edildi: (.+) \(güven %(\d+)\)$/, (m, d) => d === 'es' ? `Corrección: tipo estimado a partir del plano: ${liste(m[1], d)} (confianza ${m[2]} %)` : `Correction: type guessed from the drawing: ${liste(m[1], d)} (confidence ${m[2]}%)`],
    [/^Düzeltme: (.+) ile üst üste binen (.+) m² bu odadan çıkarıldı$/, 'Correction: $2 m² overlapping $1 was removed from this room', 'Corrección: se quitaron de esta estancia $2 m² solapados con $1'],
    [/^Düzeltme: oda yazısı yok$/, 'Correction: no room label', 'Corrección: sin rótulo de estancia'],
    [/^Adından değil, içeriğinden anlaşıldı: (.+)$/, (m, d) => (d === 'es' ? 'Reconocido por su contenido, no por su nombre: ' : 'Recognised from its content, not its name: ') + liste(m[1], d)],
    [/^(\d+) kat, ortak (kolonlarından|duvarlarından) üst üste oturtuldu(?: \((\d+) kolonun (\d+) tanesi tam üst üste\))?\.?(.*)$/, (m, d) => d === 'es' ? `${m[1]} plantas superpuestas por sus ${m[2] === 'kolonlarından' ? 'pilares' : 'muros'} comunes${m[3] ? ` (${m[4]} de ${m[3]} pilares exactamente alineados)` : ''}.${m[5] ? ' Las líneas verdes unen el pilar inferior con el superior; los puntos rojos y naranjas marcan lo que no coincide.' : ''}` : `${m[1]} storeys overlaid on their common ${m[2] === 'kolonlarından' ? 'columns' : 'walls'}${m[3] ? ` (${m[4]} of ${m[3]} columns line up exactly)` : ''}.${m[5] ? ' Green lines join the column below to the one above; red and orange dots mark what does not match.' : ''}`],
    [/^Katlar üst üste · (\d+) nokta kontrol edilmeli$/, 'Storeys overlaid · $1 points to check', 'Plantas superpuestas · $1 puntos por revisar'], [/^Katlar arasındaki farklar \((\d+)\)$/, 'Differences between storeys ($1)', 'Diferencias entre plantas ($1)'],
    [/^(.+): mimaride olup statikte \((.+)\) aynı yerde olmayan (\d+) kolon ya da perde: (.+)\.$/, '$1: $3 columns or shear walls in the architectural drawing are not at the same place in the structural one ($2): $4.', '$1: $3 pilares o muros de arquitectura no están en el mismo lugar en estructura ($2): $4.'],
    [/^(.+): statikte \((.+)\) olup mimaride aynı yerde olmayan (\d+) kolon ya da perde: (.+)\.$/, '$1: $3 columns or shear walls in the structural drawing ($2) are not at the same place in the architectural one: $4.', '$1: $3 pilares o muros de estructura ($2) no están en el mismo lugar en arquitectura: $4.'],
    [/^(.+): mimaride (\S+) çizilen eleman statikte (?:(\d+) ayrı )?kolon \((.+)\)\.$/, (m, d) => { const l = m[4].replace(/ ve /g, d === 'es' ? ' y ' : ' and '); return d === 'es' ? `${m[1]}: el elemento ${m[2]} de arquitectura es en estructura ${m[3] ? m[3] + ' pilares' : 'un pilar'} (${l}).` : `${m[1]}: the element drawn ${m[2]} in the architectural plan is ${m[3] ? m[3] + ' columns' : 'a column'} in the structural one (${l}).`; }],
    [/^(.+): (\d+) kolonun kesiti mimari ile statikte farklı \(ör\. mimaride (\S+), statikte (\S+)\)\.$/, '$1: $2 columns have different sections (e.g. architectural $3, structural $4).', '$1: $2 pilares con sección distinta (p. ej. arquitectura $3, estructura $4).'],
    [/^(.+) ile (.+) neredeyse aynı \(%(\d+)\)\. Farklı olan yerler: (.+)\. Bilerek yapılmadıysa projeye bakın\.$/, '$1 and $2 are almost identical ($3%). They differ at: $4. Check the drawing if this is not intended.', '$1 y $2 son casi idénticas ($3 %). Difieren en: $4. Revise el plano si no es intencionado.'],
    [/^(.+): planda (.+) kotu yazıyor, kesitte bu katın kotu (.+)\.$/, '$1: the plan says level $2, the section gives $3 for this storey.', '$1: la planta indica la cota $2, la sección da $3 para esta planta.'],
    [/^(.+) kotu (.+) \+ kat yüksekliği (.+) ≠ (.+) kotu (.+) \((\d+) cm\)\.$/, 'Level of $1 $2 + storey height $3 ≠ level of $4 $5 ($6 cm).', 'Cota de $1 $2 + altura $3 ≠ cota de $4 $5 ($6 cm).'],
    [/^(.+): planda olup cephe görünüşünde karşılığı bulunamayan (\d+) pencere ya da kapı\.$/, '$1: $2 windows or doors on the plan have no match in the elevations.', '$1: $2 ventanas o puertas de la planta no aparecen en los alzados.'],
    [/^(.+): planlarda (\d+), kolon şemasında (\d+) adet çizilmiş\.$/, '$1: $2 drawn on the plans, $3 in the riser diagram.', '$1: $2 dibujados en planta, $3 en el esquema vertical.'],
    [/^Boru çizgilerinin %(\d+) kadarında çap yazısı bulunamadı; bunlar "çapı yazılmamış" satırındadır\.$/, 'No diameter text was found on $1% of the pipe lines; they are in the "diameter not given" row.', 'En el $1 % de las tuberías no se encontró texto de diámetro; están en la fila "diámetro no indicado".'],
    [/^%(\d+) kadarının çapı komşu parçadaki yazıdan$/, 'diameter of $1% taken from the adjoining run', 'diámetro del $1 % tomado del tramo contiguo'],
    [/^Kat planı olmayan görünüşlerdeki alanlar oda sayılmadı: (.+)\. Yanlışsa katman tablosundan ya da çizimden kontrol edin\.$/, (m, d) => d === 'es' ? `Las superficies de vistas que no son plantas no se contaron como estancias: ${liste(m[1], d)}. Si es un error, revise la tabla de capas o el plano.` : `Areas in views that are not floor plans were not counted as rooms: ${liste(m[1], d)}. If this is wrong, check the layer table or the drawing.`],
    [/^Mimari proje · (\d+) oda, (\d+) kat planı$/, 'Architectural drawing · $1 rooms, $2 floor plans', 'Plano de arquitectura · $1 estancias, $2 plantas'], [/^Statik \(betonarme\) proje · (\d+) kalıp\/temel planı$/, 'Structural (RC) drawing · $1 formwork/foundation plans', 'Plano de estructura · $1 plantas de encofrado/cimentación']
  );

  const norm = s => String(s).replace(/\s+/g, ' ').trim();
  const MAP = { en: new Map(), es: new Map() };
  for (const [tr, en, es] of SOZ) { MAP.en.set(norm(tr), en); MAP.es.set(norm(tr), es); }

  // sayı içeren yazılar: sayılar # ile şablon olur, çeviride aynı sırayla geri konur
  const SAB = [
    ['duvar sıvası # m²', 'wall plaster # m²', 'enlucido # m²'],
    ['kat yük. # m (kotlardan (# → #, kesit/çatı kotu))', 'storey ht. # m (from levels (# → #, section/roof level))', 'alt. planta # m (de cotas (# → #, sección/cubierta))'],
    ['kotlardan (# → #, kesit/çatı kotu)', 'from levels (# → #, section/roof level)', 'de cotas (# → #, sección/cubierta)'],
    ['merdivenden: # rıht × # cm', 'from the stair: # risers × # cm', 'de la escalera: # contrahuellas × # cm'],
    ['kat yük. # m (merdivenden: # rıht × # cm)', 'storey ht. # m (from the stair: # risers × # cm)', 'alt. planta # m (de la escalera: # contrahuellas × # cm)'],
    ['merdivenden: # rıht × # cm; başka bir merdiven # m gösteriyor', 'from the stair: # risers × # cm; another stair gives # m', 'de la escalera: # contrahuellas × # cm; otra escalera indica # m'],
    ['kat yük. # m (merdivenden: # rıht × # cm; başka bir merdiven # m gösteriyor)', 'storey ht. # m (from the stair: # risers × # cm; another stair gives # m)', 'alt. planta # m (de la escalera: # contrahuellas × # cm; otra escalera indica # m)'],
    ['duvar çizgilerinden', 'from wall lines', 'por muros'], ['çizimde yazan # m²', 'drawing says # m²', 'el plano indica # m²'],
    ['dış ölçüler # × # m', 'overall # × # m', 'dimensiones # × # m'], ['çevre # m', 'perimeter # m', 'perímetro # m'], ['duvar yüksekliği # m', 'wall height # m', 'altura de pared # m'],
    ['kapı', 'door', 'puerta'], ['pencere', 'window', 'ventana'], ['Islak hacim (duvar seramik)', 'Wet room (wall tiles)', 'Zona húmeda (alicatado)'], ['Hesaba kat', 'Include', 'Incluir'], ['çevre # m × duvar yüksekliği # m', 'perimeter # m × wall height # m', 'perímetro # m × altura de pared # m'],
    ['kapılar # m², pencereler # m²', 'doors # m², windows # m²', 'puertas # m², ventanas # m²'],
    ['derinlik çizimden: kapıda duvar kalınlığının yarısı, pencerede oda yüzünden doğramaya kadar', 'depth from drawing: half the wall thickness at doors, room face to frame at windows', 'profundidad del plano: medio espesor de muro en puertas, de la cara de la estancia a la carpintería en ventanas'],
    ['# yan + üst', '# sides + head', '# laterales + dintel'], ['taban alanı ve çevre', 'floor area and perimeter', 'superficie y perímetro'], ['duvar yük. # m', 'wall ht. # m', 'alt. pared # m'],
    ['# kapı', '# doors', '# puertas'], ['# pencere', '# windows', '# ventanas'], ['pencere yok', 'no windows', 'sin ventanas'], ['# oda', '# rooms', '# estancias'],
    ['m² = mtül × # m süpürgelik yüksekliği', 'm² = linear m × # m skirting height', 'm² = ml × # m de altura de rodapié'],
    ['Bayındırlık döşeme kaplaması tariflerinde süpürgelik kaplama alanına eklenir', 'Turkish unit price specifications add skirting to the floor finish area', 'las especificaciones turcas suman el rodapié a la superficie del pavimento'],
    ['çevre − kapı genişlikleri (# m)', 'perimeter − door widths (# m)', 'perímetro − anchos de puerta (# m)'],
    ['kapı: K #×#', 'doors: K #×#', 'puertas: K #×#'], ['pencere: P #×#', 'windows: P #×#', 'ventanas: P #×#'],
    ['kapı: # adet K #×#, K #×#', 'doors: # × K #×#, K #×#', 'puertas: # × K #×#, K #×#'], ['kapı: K #×#, K #×#', 'doors: K #×#, K #×#', 'puertas: K #×#, K #×#'], ['pencere: P #×#, P #×#', 'windows: P #×#, P #×#', 'ventanas: P #×#, P #×#'], ['kapı: # adet K #×#', 'doors: # × K #×#', 'puertas: # × K #×#'],
    ['Duvar örgüsü # cm', 'Masonry wall # cm', 'Fábrica # cm'],
    ['ıslak hacimde duvar boyası yerine seramik alındı', 'tiles taken instead of wall paint in the wet room', 'alicatado en lugar de pintura en el cuarto húmedo'],
    ['zemin # m² + (çevre − kapı genişlikleri) × # m = # m² dönüş', 'floor # m² + (perimeter − door widths) × # m = # m² upstand', 'suelo # m² + (perímetro − anchos de puerta) × # m = # m² de remonte'],
    ['duş bölgesinde duvara daha yükseğe çıkılıyorsa ayrıca ekleyin', 'add extra if the shower area goes higher up the wall', 'añada aparte si en la ducha sube más por la pared'],
    ['ölçü # m, oda kenarı # m', 'dimension # m, room edge # m', 'cota # m, lado # m'], ['ölçü # m, oda kenarı # m.', 'dimension # m, room edge # m.', 'cota # m, lado # m.'],
    ['ölçü # m, kenar # m', 'dimension # m, edge # m', 'cota # m, lado # m'], ['ölçü # m, kenar # m.', 'dimension # m, edge # m.', 'cota # m, lado # m.'],
    ['Ölçü çizgisi ile oda kenarı farklı: ölçü # m, kenar # m', 'Dimension line differs from room edge: dimension # m, edge # m', 'La cota difiere del lado: cota # m, lado # m'],
    ['Ölçü çizgisi ile oda kenarı farklı: ölçü # m, kenar # m.', 'Dimension line differs from room edge: dimension # m, edge # m.', 'La cota difiere del lado: cota # m, lado # m.'],
    ['mtül = duvar ekseni uzunluğu', 'linear m = wall axis length', 'ml = longitud del eje del muro'],
    ['Düzeltme: # m ölçüsüne göre kenar # cm kaydırıldı (# m²)', 'Correction: edge moved # cm to match the # m dimension (# m²)', 'Corrección: lado movido # cm según la cota de # m (# m²)'],
    ['çizimde # m², hesaplanan # m².', 'drawing # m², calculated # m².', 'plano # m², calculado # m².'],
    ['Odanın içindeki # ölçü çizgisi hesaplanan kenarlarla tutuyor', '# dimension lines inside the room match the calculated edges', '# cotas dentro de la estancia coinciden con los lados calculados'],
    ['alan yazısı hatalı olabilir.', 'the area label may be wrong.', 'el texto de superficie puede estar mal.'],
    ['Ölçü çizgisi de oda kenarından farklı', 'The dimension line also differs from the room edge', 'La cota también difiere del lado'],
    ['oda sınırı yanlış çizilmiş ya da yanlış okunmuş olabilir.', 'the room boundary may be drawn or read wrongly.', 'el contorno puede estar mal dibujado o mal leído.'],
    ['yazı o odadan kopyalanmış olabilir.', 'the label may have been copied from that room.', 'el texto puede estar copiado de esa estancia.'],
    ['kat yüksekliği # m', 'storey height # m', 'altura de planta # m'],
    ['Düzeltme: kapıyla bağlı # bölüm katıldı, aradaki kapı eşikleri (# m²) alana katılmadı', 'Correction: # parts joined through doors; the thresholds between them (# m²) are not in the area', 'Corrección: # partes unidas por puertas; los umbrales (# m²) no se suman'],
    ['oda içi bölme kapısı # adet düşülmedi (oda sınırı boşluktan geçiyor, boşluk çevrede yok)', '# internal cubicle doors not deducted (the boundary passes through the opening, so it is not in the perimeter)', '# puertas interiores de cabina no deducidas (el contorno pasa por el hueco, no está en el perímetro)'],
    ['kapı üstündeki iki yüz eklendi: # m²', 'both faces above the doors added: # m²', 'añadidas las dos caras sobre las puertas: # m²'],
    ['kapı yok', 'no door', 'sin puerta'], ['Odanın içindeki ölçü çizgileri hesaplanan kenarlarla tutuyor', 'The dimension lines inside the room match the calculated edges', 'Las cotas de la estancia coinciden con los lados calculados'],
    ['bu odadaki yazı oradan kopyalanmış olabilir.', 'the label in this room may have been copied from there.', 'el texto de esta estancia puede estar copiado de allí.'],
    ['Düzeltme: hava boşluğu/şaft ayrıldı', 'Correction: void/shaft separated', 'Corrección: patinillo separado'],
    ['Brüt (m²)', 'Gross (m²)', 'Bruto (m²)'], ['duvar yüksekliği # m (kat # m − döşeme # m)', 'wall height # m (storey # m − slab # m)', 'altura de pared # m (planta # m − forjado # m)'],
    ['duvar toplamına girmez.', 'not in the wall total.', 'no entra en el total de muros.'], ['süpürgelik mtül', 'skirting linear m', 'rodapié ml'],
    ['Dış cephe (sıva, boya ya da mantolama)', 'Façade (render, paint or insulation)', 'Fachada (revoco, pintura o aislamiento)'],
    ['yanlışsa değiştirin.', 'change it if wrong.', 'cámbiela si es incorrecta.'],
    ['Kesit ve görünüşlerdeki # oda yazısı oda sayılmadı (aynı odalar planlardan hesaplanır).', '# room labels in sections and elevations were not counted (the same rooms come from the plans).', '# textos de estancia en secciones y alzados no se contaron (las estancias salen de las plantas).'],
    ['İçinde oda adı ya da alan yazısı olmayan # kapalı alan oda sayılmadı (kat sınırı, emsal alanı gibi).', '# closed areas with no room name or area label were not counted as rooms (floor outline, zoning area and so on).', '# áreas cerradas sin nombre ni superficie no se contaron como estancias (contorno de planta, etc.).'],
    ['Oda alanları: # odada alan yazısı var, # tanesi hesapla %# içinde tutuyor.', 'Room areas: # rooms have an area label, # of them match the calculation within #%.', 'Superficies: # estancias tienen texto de superficie, # coinciden con el cálculo dentro del # %.'],
    ['Yazılı alan ile hesaplanan alan farklı (%# üstü)', 'Written area differs from calculated area (over #%)', 'Superficie escrita distinta de la calculada (más del # %)'],
    ['Sürükleyerek kaydırın, tekerlekle ya da telefonda iki parmakla yakınlaşın. Odaya tıklayınca metrajına gider.', 'Drag to pan, zoom with the wheel or two fingers on a phone. Click a room to jump to its quantities.', 'Arrastre para mover, amplíe con la rueda o con dos dedos en el móvil. Haga clic en una estancia para ir a su medición.'],
    ['Henüz elle ölçüm yok. Planın üstündeki Uzunluk, Alan ya da Adet aracını seçip çizime tıklayın.', 'No manual measurements yet. Choose Length, Area or Count above the plan and click on the drawing.', 'Aún no hay mediciones manuales. Elija Longitud, Superficie o Unidades sobre el plano y haga clic en el dibujo.'],
    ['# kat planı.', '# floor plans.', '# plantas.'], ['sıva # m²', 'plaster # m²', 'enlucido # m²'], ['zemin m²', 'floor m²', 'suelo m²'], ['boya # m²', 'paint # m²', 'pintura # m²'], ['seramik # m²', 'tiles # m²', 'alicatado # m²'],
    ['Uzunluk #', 'Length #', 'Longitud #'], ['Alan #', 'Area #', 'Superficie #'], ['Adet #', 'Count #', 'Unidades #'], ['# toplam', '# total', '# total'],
    ['tutuyor, en büyük fark %#', 'matches, largest difference #%', 'coincide, diferencia máxima # %'],
    ['Dıştan dışa (m²)', 'Gross outline (m²)', 'Contorno exterior (m²)'], ['Kapı eşiği (−)', 'Door thresholds (−)', 'Umbrales (−)'], ['Pencere boşluğu (−)', 'Window openings (−)', 'Huecos de ventana (−)'], ['Şaft (−)', 'Shafts (−)', 'Patinillos (−)'], ['Odalar toplamı (m²)', 'Rooms total (m²)', 'Total estancias (m²)'],
    ['Kat / kalınlık', 'Floor / thickness', 'Planta / espesor'], ['Boşluk üstü, parapet (+m²)', 'Above openings, parapet (+m²)', 'Sobre huecos, antepecho (+m²)'], ['Boşluk düşümü (−m²)', 'Opening deduction (−m²)', 'Deducción de huecos (−m²)'], ['Net örgü (m²)', 'Net masonry (m²)', 'Fábrica neta (m²)'],
    ['Dosyada birim "mm" yazıyor, ama ölçüler cm ile çizilmiş görünüyor (yazı boyuna göre). cm kullanıldı', 'The file says "mm", but the drawing looks drawn in cm (judging by text height). cm was used', 'El archivo indica "mm", pero parece dibujado en cm (por la altura del texto). Se usó cm'],
    ['çift yazılan kotlarda (kaba/bitmiş) küçük olan alınır.', 'where two levels are written (structural/finished) the smaller one is taken.', 'si hay dos cotas (bruta/acabada) se toma la menor.'],
    ['Duvar yüksekliği = kat yüksekliği − döşeme kalınlığı (# m). Kotlar planlardaki kot yazılarından okunur', 'Wall height = storey height − slab thickness (# m). Levels are read from level texts on the plans', 'Altura de pared = altura de planta − espesor de forjado (# m). Las cotas se leen de los textos de cota de las plantas'],
    ['yerleri tablonun altında yazar.', 'their locations are listed under the table.', 'sus ubicaciones figuran bajo la tabla.'],
    ['dıştan dışa alana eklendi.', 'added to the gross outline area.', 'añadido al contorno exterior.'],
    ['# adet düşülmedi', '# not deducted', '# no deducidos'],
    ['Duvar yüksekliği (m)', 'Wall height (m)', 'Altura de pared (m)'],
    ['Ölçü çizgisi ile oda kenarı farklı:', 'Dimension line differs from room edge:', 'La cota difiere del lado:'],
    ['Balkon ve teraslarda alan yazısı çoğu zaman korkuluk ya da parapet çizgisinin altındaki bandı da içerir', 'On balconies and terraces the area label often includes the strip under the railing or parapet line', 'En balcones y terrazas el texto de superficie suele incluir la franja bajo la barandilla o el peto'],
    ['fark, odanın yarı çevresi boyunca yaklaşık # cm\'lik banda denk geliyor.', 'the difference equals a strip of about # cm along half the perimeter.', 'la diferencia equivale a una franja de unos # cm a lo largo de medio perímetro.'],
    ['Hesap korkuluğun iç yüzüne kadardır (döşeme kaplaması için bu alan kullanılır).', 'The calculation goes to the inner face of the railing (use this area for the floor finish).', 'El cálculo llega a la cara interior de la barandilla (use esta superficie para el pavimento).'],
    ['Aynı yazı (# m²) # odasında da var ve orada hesapla tutuyor', 'The same label (# m²) is also in room # and matches the calculation there', 'El mismo texto (# m²) está también en la estancia # y allí coincide con el cálculo'],
    ['Kapı boşluğu kapanmamış ya da iki oda tek sınırla çizilmiş olabilir.', 'A door opening may not be closed, or two rooms may share one boundary.', 'Puede que un hueco de puerta no esté cerrado o que dos estancias compartan un contorno.'],
    ['Duvar sayılmayan parçalar (# kalınlık)', 'Pieces not counted as walls (# thicknesses)', 'Piezas no contadas como muro (# espesores)'],
    ['Kalınlığı #–# cm dışında ya da çok kısa: kolon, kasa, parapet ya da tarama kenarı', 'Thickness outside #–# cm or too short: column, frame, parapet or hatch edge', 'Espesor fuera de #–# cm o demasiado corto: pilar, marco, peto o borde de sombreado'],
    ['Duvar yüksekliği = kat yüksekliği − döşeme kalınlığı (# m).', 'Wall height = storey height − slab thickness (# m).', 'Altura de pared = altura de planta − espesor de forjado (# m).'],
    ['Kotlar planlardaki kot yazılarından okunur', 'Levels are read from level texts on the plans', 'Las cotas se leen de los textos de cota de las plantas'],
    ['# oda, döşeme kotu #, kat yüksekliği # m', '# rooms, slab level #, storey height # m', '# estancias, cota de forjado #, altura de planta # m'],
    ['Düzeltme: # m ölçüsüne göre kapı boşluğundaki kenar # cm kaydırıldı (# m²)', 'Correction: edge at the door opening moved # cm to match the # m dimension (# m²)', 'Corrección: lado en el hueco de puerta movido # cm según la cota de # m (# m²)'],
    ['Her katta duvar çizgilerinin kapladığı dıştan dışa alan ayrıca hesaplanır.', 'For each floor the gross area covered by the wall lines is also calculated.', 'Para cada planta se calcula también la superficie exterior que cubren los muros.'],
    ['Duvar, kapı eşiği, pencere boşluğu, şaft ve kolon alanları da ayrı ayrı bulunup bu alandan çıkarılır.', 'Wall, door threshold, window opening, shaft and column areas are found separately and subtracted from it.', 'Las superficies de muros, umbrales, huecos de ventana, patinillos y pilares se calculan aparte y se restan.'],
    ['Kalan, oda alanları toplamına eşit olmalıdır.', 'The remainder should equal the sum of room areas.', 'El resto debe ser igual a la suma de superficies de estancias.'],
    ['odaların # m²\'si dış duvar çizgisinin dışında (balkon, teras gibi)', '# m² of the rooms lies outside the external wall line (balconies, terraces)', '# m² de las estancias quedan fuera del muro exterior (balcones, terrazas)'],
    ['çizimdeki # alan yazısının toplamı # m², aynı odaların hesaplanan toplamı # m² (fark %#).', 'the # area labels in the drawing add up to # m², the same rooms calculate to # m² (difference #%).', 'los # textos de superficie suman # m², las mismas estancias calculadas suman # m² (diferencia # %).'],
    ['Hesap dıştan dışa kontrolle tutuyorsa fark yazılardadır (aynı alanın iki odaya yazılması, sıva payı gibi).', 'If the calculation matches the gross check, the difference is in the labels (the same area written in two rooms, plaster allowance and so on).', 'Si el cálculo cuadra con el contorno exterior, la diferencia está en los textos (misma superficie en dos estancias, margen de enlucido, etc.).'],
    ['Yükseklik = kat yüksekliği − döşeme kalınlığı.', 'Height = storey height − slab thickness.', 'Altura = altura de planta − espesor de forjado.'],
    ['çizgi boşluktan geçiyorsa boşluk düşülür.', 'if the line runs across the opening, the opening is deducted.', 'si la línea cruza el hueco, el hueco se deduce.'],
    ['Sıva ve boya oda oda hesaplanır (bölüm #).', 'Plaster and paint are calculated room by room (section #).', 'Enlucido y pintura se calculan por estancia (apartado #).'],
    ['Kat planı kutularının dışında kalan # m duvar çizgisi (kesit, görünüş, detay ya da lejant) hesaba katılmadı.', '# m of wall lines outside the floor plan frames (sections, elevations, details or legend) were left out.', 'Se excluyeron # m de muros fuera de los marcos de planta (secciones, alzados, detalles o leyenda).'],
    ['çift çizgiden # m, oda çevrelerinin yarısı # m', '# m from double lines, half the room perimeters # m', '# m por líneas dobles, mitad de perímetros # m'],
    ['çift çizgiden # m, oda çevrelerinin yarısı # m.', '# m from double lines, half the room perimeters # m.', '# m por líneas dobles, mitad de perímetros # m.'],
    ['Oda çevresine kolon ve beton perde yüzleri de girer, dış duvar ise yarım sayılır', 'Room perimeters include column and concrete wall faces, while external walls count half', 'El perímetro incluye caras de pilares y muros de hormigón, y el muro exterior cuenta la mitad'],
    ['iki sayı arasında büyük fark varsa o katta beton perde ya da tek çizgiyle çizilmiş duvar vardır.', 'a large gap between the two numbers means that floor has concrete walls or walls drawn with a single line.', 'una gran diferencia indica muros de hormigón o muros dibujados con una sola línea en esa planta.'],
    ['Binanın dış çevresi oda sınırlarından bulunur: odalar ve aralarındaki duvarlar birleştirilir, dış duvar # cm kabul edilir.', 'The building outline is found from the room boundaries: rooms and the walls between them are merged, external walls are taken as # cm.', 'El contorno del edificio se obtiene de las estancias: se unen las estancias y los muros entre ellas; el muro exterior se toma de # cm.'],
    ['Brüt = dış çevre × kat yüksekliği (döşeme dahil, kattan kata).', 'Gross = outline × storey height (slab included, floor to floor).', 'Bruto = contorno × altura de planta (forjado incluido, de planta a planta).'],
    ['Dış duvara yakın pencereler ve tek odaya açılan dış kapılar düşülür.', 'Windows near the external wall and external doors opening into one room are deducted.', 'Se deducen las ventanas junto al muro exterior y las puertas exteriores que dan a una estancia.'],
    ['Sıva, boya ya da mantolama için kullanılır.', 'Use it for render, paint or external insulation.', 'Sirve para revoco, pintura o aislamiento exterior.'],
    ['Parapet, saçak, balkon alnı ve pencere yanakları dahil değildir.', 'Parapets, eaves, balcony edges and window reveals are not included.', 'No incluye petos, aleros, frentes de balcón ni mochetas.'],
    ['Dış çevre (mtül)', 'Outline (lin. m)', 'Contorno (ml)'], ['Kat yük. (m)', 'Storey ht. (m)', 'Alt. planta (m)'], ['Dış kapı (−m²)', 'External doors (−m²)', 'Puertas exteriores (−m²)'], ['Pencere (−m²)', 'Windows (−m²)', 'Ventanas (−m²)'], ['Net (m²)', 'Net (m²)', 'Neto (m²)'],
    ['Yaklaşık değerdir: dış çevre oda çizgilerinden çıkarıldığı için girinti, çıkıntı ve köşeler # cm hassasiyetle yuvarlanır.', 'Approximate: since the outline comes from room lines, recesses, projections and corners are rounded to # cm.', 'Aproximado: como el contorno sale de las estancias, entrantes, salientes y esquinas se redondean a # cm.'],
    ['Kesin metraj için görünüş çiziminden kontrol edin.', 'Check against the elevations for exact quantities.', 'Para una medición exacta, compruebe con los alzados.'],
    ['Oda listesi (# oda)', 'Room list (# rooms)', 'Lista de estancias (# estancias)'], ['çevre toplamı mtül sütununda', 'perimeter total in the linear m column', 'total de perímetro en la columna de ml'],
    ['iki odaya açılanlar bir kez sayıldı (oda oda toplam #)', 'doors between two rooms counted once (room-by-room total #)', 'las puertas entre dos estancias se cuentan una vez (total por estancia #)'],
    ['Duvar örgüsü (çift çizgiden, boşluklar düzeltilmiş, ayrıntı #d\'de)', 'Masonry walls (from double lines, openings adjusted, details in #d)', 'Fábrica (por líneas dobles, huecos ajustados, detalle en #d)'],
    ['Duvar sayılmayan parçalar (kolon, kasa, parapet)', 'Pieces not counted as walls (columns, frames, parapets)', 'Piezas no contadas como muro (pilares, marcos, petos)'],
    ['kalınlığı #–# cm dışında ya da çok kısa', 'thickness outside #–# cm or too short', 'espesor fuera de #–# cm o demasiado corto'], ['duvar toplamına girmez', 'not in the wall total', 'no entra en el total de muros'],
    ['Dış cephe (yaklaşık, ayrıntı #e\'de)', 'Façade (approximate, details in #e)', 'Fachada (aproximada, detalle en #e)'], ['pencere ve dış kapı düşülmüş', 'windows and external doors deducted', 'ventanas y puertas exteriores deducidas'],
    ['mtül = kat dış çevreleri toplamı', 'linear m = sum of floor outlines', 'ml = suma de contornos de planta'], ['Yüklenici kârı ve genel gider (%#)', 'Contractor profit and overheads (#%)', 'Beneficio y gastos generales (# %)'],
    ['# cm yanak derinliği', '# cm reveal depth', '# cm de profundidad de mocheta'], ['kapılarda # yan + üst, pencerelerde # yan + üst', 'doors # sides + head, windows # sides + head', 'puertas # laterales + dintel, ventanas # laterales + dintel'],
    ['İçinde birden çok oda adı var (#).', 'It contains more than one room name (#).', 'Contiene más de un nombre de estancia (#).'],
    ['Fark %#\'i geçerse bir oda sınırı yanlıştır ya da üst üste binen veya hiçbir odaya girmeyen bir alan vardır', 'If the difference exceeds #%, a room boundary is wrong or some area overlaps or belongs to no room', 'Si la diferencia supera el # %, un contorno es incorrecto o hay un área solapada o sin estancia'],
    ['tutuyor, en büyük fark %#', 'matches, largest difference #%', 'coincide, diferencia máxima # %'],
    ['Duvar katmanındaki (kolon, perde, beton katmanları hariç) paralel çizgi çiftlerinden okunur: çizgiler arası mesafe kalınlık, çakışan boy uzunluktur.', 'Read from pairs of parallel lines on wall layers (column, shear wall and concrete layers excluded): the spacing is the thickness, the overlap is the length.', 'Se lee de pares de líneas paralelas en capas de muro (sin pilares, pantallas ni hormigón): la separación es el espesor y el solape la longitud.'],
    ['Kapı ve pencere yerinde duvar çizgisi kesikse boşluğun üstündeki (pencerede altındaki de) duvar eklenir', 'Where the wall line is broken at a door or window, the wall above the opening (and below a window) is added', 'Si la línea de muro se interrumpe en una puerta o ventana, se suma el muro sobre el hueco (y bajo la ventana)'],
    ['Kaba kontrol:', 'Rough check:', 'Comprobación aproximada:'],
    ['Düzeltme: ince bölme/şaft çizgileri (#)', 'Correction: thin partition/shaft lines (#)', 'Corrección: líneas finas de tabique/patinillo (#)'],
    ['# cm: # m ve diğerleri.', '# cm: # m and others.', '# cm: # m y otros.'],
    ['Kiriş', 'Beam', 'Viga'], ['Kolon', 'Column', 'Pilar'], ['Perde', 'Shear wall', 'Pantalla'], ['Temel', 'Foundation', 'Cimentación'],
    ['Kiriş toplam', 'Beams total', 'Total vigas'], ['Döşeme toplam', 'Slabs total', 'Total forjados'], ['Kolon toplam', 'Columns total', 'Total pilares'], ['Perde toplam', 'Shear walls total', 'Total pantallas'], ['Temel toplam', 'Foundations total', 'Total cimentación'],
    ['net boy kiriş kenar çizgilerinden', 'net length from beam edge lines', 'longitud neta por bordes de viga'], ['kalıp: çevre × # m', 'formwork: perimeter × # m', 'encofrado: perímetro × # m'],
    ['beton: kesit × # m', 'concrete: section × # m', 'hormigón: sección × # m'], ['net alan, kirişler arası', 'net area between beams', 'superficie neta entre vigas'],
    ['aralarında ayırıcı çizgi olmayan # döşeme tek bölge olarak ölçüldü (alan bir kez sayıldı), beton # cm ile', '# slabs with no dividing line were measured as one zone (area counted once), concrete at # cm', '# forjados sin línea divisoria se midieron como una zona (superficie contada una vez), hormigón con # cm'],
    ['bulunamadı, üstteki kat yüksekliği kullanılıyor', 'not found, using the storey height above', 'no encontrada, se usa la altura de planta superior'],
    ['kat yüksekliği # m (kot farkı # → #)', 'storey height # m (level difference # → #)', 'altura de planta # m (diferencia de cotas # → #)'],
    ['döşeme # cm', 'slab # cm', 'forjado # cm'], ['#/# cm (çizimden)', '#/# cm (from drawing)', '#/# cm (del plano)'],
    ['yazı döşeme sınırının dışında', 'label outside the slab boundary', 'texto fuera del contorno del forjado'], ['en yakın bölge alındı', 'nearest zone taken', 'se tomó la zona más cercana'],
    ['sorun bulunmadı', 'no problems found', 'sin problemas'], ['Bu çizimde oda bulunmadı', 'No rooms were found in this drawing', 'No se encontraron estancias en este plano'],
    ['kalıp planı olarak okundu.', 'read as a formwork plan.', 'leído como plano de encofrado.'], ['Kolon, kiriş ve döşeme metrajı aşağıda.', 'Column, beam and slab quantities are below.', 'Las mediciones de pilares, vigas y forjados están abajo.'],
    ['Statik proje: # plan (kalıp ve temel) okundu.', 'Structural drawing: # plans (formwork and foundation) read.', 'Proyecto de estructura: # planos (encofrado y cimentación) leídos.'],
    ['Kalıp planındaki etiketlerden okunur: kolon/perde S# #/# ya da iki satır S# / (#/#), kiriş K# #/#, döşeme D# h=# ya da D# / d=#cm, temel T# (#/#) (ölçüler cm).', 'Read from the labels on the formwork plan: column/shear wall S# #/# or two lines S# / (#/#), beam K# #/#, slab D# h=# or D# / d=#cm, foundation T# (#/#) (sizes in cm).', 'Se lee de las etiquetas del plano de encofrado: pilar/pantalla S# #/# o dos líneas S# / (#/#), viga K# #/#, forjado D# h=# o D# / d=#cm, cimentación T# (#/#) (medidas en cm).'],
    ['Her plan pafta başlığından ayrılır, kat yüksekliği kot farkından bulunur.', 'Each plan is separated by its sheet title; storey height comes from the level difference.', 'Cada plano se separa por su título; la altura de planta sale de la diferencia de cotas.'],
    ['Kolon/perde betonu kesit × H, kalıbı çevre × (H − döşeme).', 'Column/shear wall concrete = section × H, formwork = perimeter × (H − slab).', 'Hormigón de pilar/pantalla = sección × H, encofrado = perímetro × (H − forjado).'],
    ['Kiriş betonu b × h × net boy, kalıbı (b + #(h − döşeme)) × net boy.', 'Beam concrete = b × h × net length, formwork = (b + #(h − slab)) × net length.', 'Hormigón de viga = b × h × longitud neta, encofrado = (b + #(h − forjado)) × longitud neta.'],
    ['Döşeme kalıbı kirişler arası net alan, betonu alan × kalınlık.', 'Slab formwork = net area between beams, concrete = area × thickness.', 'Encofrado de forjado = superficie neta entre vigas, hormigón = superficie × espesor.'],
    ['Temel betonu alan × yükseklik, kalıbı çevre × yükseklik.', 'Foundation concrete = area × depth, formwork = perimeter × depth.', 'Hormigón de cimentación = superficie × canto, encofrado = perímetro × canto.'],
    ['temel alanı # m² = çizgi boyu # m / 2 × genişlik # cm (dış çizgi kapanmıyor, kontrol edin)', 'foundation area # m² = line length # m / 2 × width # cm (outer line is not closed, please check)', 'superficie de cimentación # m² = longitud de líneas # m / 2 × ancho # cm (la línea exterior no está cerrada, compruébelo)'],
    ['net alan; sınırın bir kısmı kiriş/perde katmanında değil, genel katmandaki çizgiden (perde, saçak ya da konsol kenarı), kontrol edin', 'net area; part of the boundary is not on the beam/wall layer but comes from a line on a general layer (wall, eave or cantilever edge), please check', 'área neta; parte del contorno no está en la capa de vigas/muros sino en una línea de una capa general (muro, alero o borde de voladizo), compruébelo'],
    ['temel alanı # m² (# iç boşluk düşüldü), çevre # m', 'foundation area # m² (# inner voids deducted), perimeter # m', 'superficie de cimentación # m² (# huecos interiores deducidos), perímetro # m'],
    ['Kolon, Perde, Döşeme', 'Column, Shear wall, Slab', 'Pilar, Pantalla, Forjado'], ['Kolon, Perde, Kiriş, Döşeme', 'Column, Shear wall, Beam, Slab', 'Pilar, Pantalla, Viga, Forjado'], ['Kolon, Kiriş, Döşeme', 'Column, Beam, Slab', 'Pilar, Viga, Forjado'],
    ['# kopya plan (donatı paftası, kolon aplikasyonu vb.) sayılmadı', '# duplicate plans (reinforcement sheet, column setting-out and so on) not counted', '# planos duplicados (armado, replanteo de pilares, etc.) no contados'],
    ['Çizimdeki donatı etiketlerinden okunur: adet × çap × boy, ör.', 'Read from the reinforcement labels in the drawing: number × diameter × length, e.g.', 'Se lee de las etiquetas de armado del plano: número × diámetro × longitud, p. ej.'],
    ['Ağırlık # × Ø² kg/m.', 'Weight # × Ø² kg/m.', 'Peso # × Ø² kg/m.'], ['aşağıda listelenir.', 'they are listed below.', 'se listan abajo.'],
    ['Aynı donatı iki katmanda birebir tekrar yazılmışsa bir kez sayılır.', 'Identical bars written on two layers are counted once.', 'Las barras idénticas escritas en dos capas se cuentan una vez.'],
    ['Bir katmanı hesaptan çıkarmak için kutusunu kaldırın.', 'Untick a layer to leave it out.', 'Desmarque una capa para excluirla.'],
    ['Neler yapar? Tanıtım sayfası', 'What does it do? Product page', '¿Qué hace? Página de presentación'],
    ['Toplam boy (m)', 'Total length (m)', 'Longitud total (m)'], ['Elle ölçümler (aynı adlılar toplandı)', 'Manual measurements (same names added up)', 'Mediciones manuales (mismos nombres sumados)'],
    ['beton', 'concrete', 'hormigón'], ['Beton', 'Concrete', 'Hormigón'],
    ['Ağırlık (kg)', 'Weight (kg)', 'Peso (kg)'], ['Oda metrajı yok', 'No room quantities', 'Sin mediciones de estancias'],
    ['beton ve kalıp (ayrıntı #b\'de)', 'concrete and formwork (details in #b)', 'hormigón y encofrado (detalle en #b)'], ['Donatı (çizimdeki etiketlerden, ayrıntı #c\'de)', 'Reinforcement (from drawing labels, details in #c)', 'Armadura (por etiquetas del plano, detalle en #c)'],
    ['Temel kalıbı', 'Foundation formwork', 'Encofrado de cimentación'], ['Kolon kalıbı', 'Column formwork', 'Encofrado de pilares'], ['Perde kalıbı', 'Shear wall formwork', 'Encofrado de pantallas'], ['Kiriş betonu', 'Beam concrete', 'Hormigón de vigas'], ['Kiriş kalıbı', 'Beam formwork', 'Encofrado de vigas'], ['Döşeme betonu', 'Slab concrete', 'Hormigón de forjados'], ['Döşeme kalıbı', 'Slab formwork', 'Encofrado de forjados'], ['Temel betonu', 'Foundation concrete', 'Hormigón de cimentación'], ['Kolon betonu', 'Column concrete', 'Hormigón de pilares'], ['Perde betonu', 'Shear wall concrete', 'Hormigón de pantallas'],
    ['Beton (m³)', 'Concrete (m³)', 'Hormigón (m³)'], ['Kalıp (m²)', 'Formwork (m²)', 'Encofrado (m²)'], ['Boy (m)', 'Length (m)', 'Longitud (m)'], ['Etiket', 'Label', 'Etiqueta'],
    ['# oda', '# rooms', '# estancias'], ['# kontrol notu', '# check notes', '# notas de revisión'], ['# m² taban', '# m² floor', '# m² de suelo'],
    ['çift çizgiden # m, oda çevrelerinin yarısı # m', '# m from double lines, half the room perimeters # m', '# m por líneas dobles, mitad de perímetros # m'],
    ['Türkiye kuralıyla # m²ye kadar # boşluk düşülmedi', 'Türkiye rule: # openings up to # m² not deducted', 'Norma de Turquía: # huecos hasta # m² no deducidos'],
    ['Almanya (VOB/C) kuralıyla # m²ye kadar # boşluk düşülmedi', 'Germany (VOB/C): # openings up to # m² not deducted', 'Alemania (VOB/C): # huecos hasta # m² no deducidos'],
    ['İngiltere (RICS NRM2) kuralıyla # m²ye kadar # boşluk düşülmedi', 'UK (RICS NRM2): # voids up to # m² not deducted', 'Reino Unido (RICS NRM2): # huecos hasta # m² no deducidos'],
    ['İspanya (CYPE ölçütü) kuralıyla # m²ye kadar # boşluk düşülmedi', 'Spain (CYPE criteria): # openings up to # m² not deducted', 'España (criterio CYPE): # huecos hasta # m² no deducidos'],
    ['büyük boşluklarda yalnız # m²yi aşan kısım düşüldü', 'for large openings only the part above # m² was deducted', 'en huecos grandes solo se dedujo el exceso sobre # m²'],
    ['Almanya (VOB/C): yanaklar duvar alanına eklenmez, uzunluk olarak ayrı ölçülür (kapılarda # yan + üst, pencerelerde # yan + üst)', 'Germany (VOB/C): reveals are not added to the wall area; they are measured separately by length (doors # sides + head, windows # sides + head)', 'Alemania (VOB/C): las mochetas no se suman a la pared; se miden aparte por longitud (puertas # laterales + dintel, ventanas # laterales + dintel)'],
    ['İngiltere (RICS NRM2): yanaklar duvar alanına eklenmez, uzunluk olarak ayrı ölçülür (kapılarda # yan + üst, pencerelerde # yan + üst)', 'UK (RICS NRM2): reveals are not added to the wall area; they are measured separately as narrow widths (doors # sides + head, windows # sides + head)', 'Reino Unido (RICS NRM2): las mochetas no se suman a la pared; se miden aparte (puertas # laterales + dintel, ventanas # laterales + dintel)'],
    ['İspanya (CYPE ölçütü): yanaklar birim fiyata dahil, ayrı eklenmedi', 'Spain (CYPE criteria): reveals are included in the unit rate, not added', 'España (criterio CYPE): mochetas incluidas en el precio, no se suman'],
    ['Almanya (VOB/C): # m ye kadar kapı kesintisi düşülmedi', 'Germany (VOB/C): door gaps up to # m not deducted', 'Alemania (VOB/C): interrupciones de puerta hasta # m no deducidas'],
    ['Almanya (VOB/C): fayansta # m² üstü boşluk düşüldü', 'Germany (VOB/C): openings over # m² deducted from tiling', 'Alemania (VOB/C): en alicatado se deducen huecos de más de # m²'],
    ['İspanya (CYPE ölçütü): fayansta # m² üstü boşluk düşüldü', 'Spain (CYPE criteria): openings over # m² deducted from tiling', 'España (criterio CYPE): en alicatado se deducen huecos de más de # m²']
  ];
  SAB.push(
    ['# oda geniş geçişten bölünmüş görünüyordu; projede yazan alanı tuttuğu için parçaları birleştirildi.', '# rooms looked split at a wide opening; their parts were joined because the total matches the area written on the drawing.', '# estancias aparecían divididas en un paso ancho; se unieron porque el total coincide con la superficie escrita en el plano.'],
    ['# odanın sınırı bu katta kapanmıyordu; aynı çizilmiş öbür kattan tamamlandı.', 'The boundary of # rooms did not close on this storey; it was completed from the identical storey.', 'El contorno de # estancias no cerraba en esta planta; se completó con la planta idéntica.'],
    ['# pafta sayılıyor', '# sheets counted', '# hojas contadas'], ['# kapalı', '# closed', '# cerradas'], ['# açık çizgi', '# open lines', '# líneas abiertas'], ['# yazı', '# texts', '# textos'], ['# kapalı, # açık çizgi', '# closed, # open lines', '# cerradas, # líneas abiertas'], ['# kapalı, # yazı', '# closed, # texts', '# cerradas, # textos'], ['# açık çizgi, # yazı', '# open lines, # texts', '# líneas abiertas, # textos'], ['# kapalı, # açık çizgi, # yazı', '# closed, # open lines, # texts', '# cerradas, # líneas abiertas, # textos'],
    ['# odada duvar tipi yazılı değil', 'wall type not given in # rooms', 'tipo de pared no indicado en # estancias'], ['# odada döşeme tipi yazılı değil', 'floor type not given in # rooms', 'tipo de suelo no indicado en # estancias'], ['# odada tavan tipi yazılı değil', 'ceiling type not given in # rooms', 'tipo de techo no indicado en # estancias'],
    ['dışa açık', 'open to the outside', 'abierto al exterior'], ['parapet/korkuluk çizgisiyle çevrili', 'enclosed by a parapet/railing line', 'rodeado por línea de peto/barandilla'], ['# kapı, penceresiz', '# doors, no window', '# puertas, sin ventana'], ['alanı (# m²) en büyük kolondan (# m²) büyük', 'its area (# m²) is larger than the largest column (# m²)', 'su superficie (# m²) es mayor que el pilar más grande (# m²)'], ['çok küçük kapalı alan (# m²)', 'very small closed area (# m²)', 'espacio cerrado muy pequeño (# m²)'], ['dar ve uzun (# m geniş)', 'long and narrow (# m wide)', 'largo y estrecho (# m de ancho)'], ['tek kapılı', 'one door', 'una puerta'], ['içi boş', 'empty inside', 'vacío por dentro'], ['yatak çizimi', 'bed drawn', 'cama dibujada'], ['ocak çizimi', 'hob drawn', 'placa de cocina dibujada'], ['evye çizimi', 'sink drawn', 'fregadero dibujado'], ['klozet çizimi', 'WC drawn', 'inodoro dibujado'], ['lavabo çizimi', 'washbasin drawn', 'lavabo dibujado'], ['duş ya da küvet çizimi', 'shower or bath drawn', 'ducha o bañera dibujada'], ['koltuk çizimi', 'sofa drawn', 'sofá dibujado'], ['asansör çizimi', 'lift drawn', 'ascensor dibujado'], ['merdiven bloğu', 'stair block', 'bloque de escalera'], ['merdiven katmanındaki çizgiler', 'lines on the stair layer', 'líneas en la capa de escalera'], ['vitrifiye katmanında çizim', 'drawing on the sanitary layer', 'dibujo en la capa de sanitarios'], ['# paralel basamak çizgisi', '# parallel tread lines', '# líneas de peldaño paralelas'], ['# iç pencere bu boşluğa açılıyor', '# internal windows open onto it', '# ventanas interiores dan a él'], ['# kanepe ya da koltuk biçiminde çizim', '# sofa-like shapes', '# formas de sofá'],
    ['# ada/parsel', 'plot #', 'parcela #'], ['# kapı açılıyor', '# doors open onto it', 'dan a él # puertas'], ['kapısı yok', 'no door', 'sin puerta'], ['penceresiz', 'no window', 'sin ventana'], ['küçük kapalı alan (# m²)', 'small closed area (# m²)', 'espacio cerrado pequeño (# m²)'],
    ['Süpürgelik dahil değil', 'Skirting not included', 'Rodapié no incluido'], ['(çevre # m − duvarsız açık sınır # m) × duvar yüksekliği # m', '(perimeter # m − open boundary without wall # m) × wall height # m', '(perímetro # m − límite abierto sin muro # m) × altura de pared # m'],
    ['Adedi ya da boyu yazmadığı için sayılamayan # etiket. En sık görülenler:', '# labels not counted because the number or length is missing. Most frequent:', '# etiquetas no contadas por falta de número o longitud. Las más frecuentes:']
  );
  // ---- kesitten kat yüksekliği, kaplama satırı, kapı pencere özeti, kapanış notları ----
  const YER = { 'zemin kat': ['ground floor', 'planta baja'], 'çatı katı': ['attic', 'ático'], 'saçak ya da teras kotu': ['eaves or roof slab level', 'nivel de alero o azotea'], 'saçak kotu': ['eaves level', 'nivel de alero'], 'üst kot': ['upper level', 'nivel superior'] };
  const yer = (x, d) => { const i = d === 'es' ? 1 : 0; if (YER[x]) return YER[x][i]; const m = /^(\d+)\.\s*(kat|bodrum)$/.exec(x); return m ? (m[2] === 'kat' ? (i ? `planta ${m[1]}` : `storey ${m[1]}`) : (i ? `sótano ${m[1]}` : `basement ${m[1]}`)) : x; };
  const olcu = (x, d) => x.replace(/(\d+) adet /g, d === 'es' ? '$1 ud. de ' : '$1 pcs ').replace(/etiketsiz/g, d === 'es' ? 'sin etiqueta' : 'no label').replace(/; pencere: /g, d === 'es' ? '; ventanas: ' : '; windows: ');
  const OK = '((?:[+−±-]?\\d[\\d.,]*) → (?:[+−±-]?\\d[\\d.,]*))';
  KAL.push(
    [new RegExp('^(?:kat yük\\. ([\\d.,]+) m \\()?kesitteki kotlardan \\(' + OK + ', ([^()]+)\\)\\)?$'), (m, d) => { const k = d === 'es' ? `de cotas de la sección (${m[2]}, ${yer(m[3], d)})` : `from section levels (${m[2]}, ${yer(m[3], d)})`; return m[1] ? (d === 'es' ? `alt. planta ${m[1]} m (${k})` : `storey ht. ${m[1]} m (${k})`) : k; }],
    [/^döşeme (.+?)(?:, duvar (.+?))?(?:, tavan (.+))?$/, (m, d) => /kaplaması/.test(m[1]) ? null : [[d === 'es' ? 'suelo' : 'floor', m[1]], [d === 'es' ? 'pared' : 'wall', m[2]], [d === 'es' ? 'techo' : 'ceiling', m[3]]].filter(q => q[1]).map(q => q.join(' ')).join(', ')],
    [/^(kapı|pencere|kapılar|pencereler): (.*\d+[×x]\d+.*)$/, (m, d) => ({ 'kapı': ['doors', 'puertas'], 'kapılar': ['doors', 'puertas'], pencere: ['windows', 'ventanas'], pencereler: ['windows', 'ventanas'] })[m[1]][d === 'es' ? 1 : 0] + ': ' + olcu(m[2], d)],
    [/^(Kapı|Pencere) etiketsiz (.+)$/, (m, d) => (m[1] === 'Kapı' ? ['Door', 'Puerta'] : ['Window', 'Ventana'])[d === 'es' ? 1 : 0] + (d === 'es' ? ' sin etiqueta ' : ', no label ') + m[2]],
    [/^(Kapı|Pencere) (\S+) (\d+[×x]\d+)$/, (m, d) => (m[1] === 'Kapı' ? ['Door', 'Puerta'] : ['Window', 'Ventana'])[d === 'es' ? 1 : 0] + ' ' + m[2] + ' ' + m[3]],
    [/^(.+): ölçü yazısı "(.+)" ama çizgi (.+) m ölçüyor\.$/, '$1: the dimension text says "$2" but the line measures $3 m.', '$1: la cota dice "$2" pero la línea mide $3 m.'],
    [/^(.+) paftalarında aynı alanla \(([\d.,]+) m²\) yazılı\. İki kat yüksekliğinde tek hacimse döşemesi iki kez sayılıyor; üst kattakinin "Hesaba kat" işaretini kaldırın\.$/, (m, d) => d === 'es' ? `${m[1].replace(/ ve /, ' y ')}: aparece en ambas plantas con la misma superficie (${m[2]} m²). Si es un único espacio de doble altura, su suelo se cuenta dos veces; quite la marca "Incluir" en la de la planta superior.` : `${m[1].replace(/ ve /, ' and ')}: written on both storeys with the same area (${m[2]} m²). If it is one double-height space its floor is counted twice; untick "Include" for the upper one.`],
    [/^(.+) tek paftada (\d+) kat için çizilmiş; odaları, kapıları ve duvarları \d+ kat olarak sayıldı\. Sayı yanlışsa kat tablosundaki "Kaç kat" kutusundan değiştirin\.$/, '$1 is one sheet drawn for $2 storeys; its rooms, doors and walls were counted $2 times. If the number is wrong, change it in the "Storeys" box of the floor table.', '$1 es una hoja para $2 plantas; sus estancias, puertas y muros se contaron $2 veces. Si el número no es correcto, cámbielo en la casilla "Plantas" de la tabla.'],
    [/^(.+): (.+) ([\d.,]+) m² üst üste biniyor\.$/, '$1: $2 overlap by $3 m².', '$1: $2 se solapan $3 m².'],
    [/^(.+): ([\d.,]+) m² çatı yüzeyi oda değildir; karşılaştırmanın dışında tutuldu\.$/, '$1: $2 m² of roof surface is not a room; it was left out of the comparison.', '$1: $2 m² de cubierta no son estancia; quedaron fuera de la comparación.'],
    [/^(.+): dış duvardan kontrolde hiçbir odaya girmeyen ([\d.,]+) m² yer kaldı; en büyüğü ([\d.,]+) m²(?:, (.+) yanında)?\. Planda kırmızı çerçeveyle işaretli\.$/, (m, d) => d === 'es' ? `${m[1]}: al recorrer el edificio por fuera quedan ${m[2]} m² sin estancia; la mayor zona mide ${m[3]} m²${m[4] ? `, junto a ${m[4]}` : ''}. Está marcada con un marco rojo en el plano.` : `${m[1]}: walking the building from the outside leaves ${m[2]} m² that belong to no room; the largest is ${m[3]} m²${m[4] ? `, next to ${m[4]}` : ''}. It is marked with a red frame on the plan.`],
    [/^(.+): dış duvar çizgileri kapanmadığı için dışarıdan çevreleyerek kontrol yapılamadı$/, (m, d) => d === 'es' ? `${m[1]}: las líneas del muro exterior no cierran, por lo que no se pudo hacer la comprobación desde fuera` : `${m[1]}: the outer wall lines do not close, so the check from the outside could not be done`],
    [/^(.+): bina dışarıdan çevrilince hiçbir odaya girmeyen ([\d.,]+) m² yer kaldı: (.+)$/, (m, d) => d === 'es' ? `${m[1]}: al recorrer el edificio por fuera quedan ${m[2]} m² sin estancia: ${m[3].replace(/ yanında/g, '')}` : `${m[1]}: walking the building from the outside leaves ${m[2]} m² that belong to no room: ${m[3].replace(/ yanında/g, '')}`],
    [/^(.+): bina dışarıdan çevrilip odalar ve duvarlar düşülünce açıkta yer kalmadı$/, (m, d) => d === 'es' ? `${m[1]}: al recorrer el edificio por fuera y restar estancias y muros no queda ninguna zona suelta` : `${m[1]}: walking the building from the outside and subtracting rooms and walls leaves no uncovered area`],
    [/^· odaya girmeyen ([\d.,]+) m² yer var$/, (m, d) => d === 'es' ? `· hay ${m[1]} m² sin estancia` : `· ${m[1]} m² belong to no room`],
    [/^Eksik\? ([\d.,]+) m²$/, (m, d) => d === 'es' ? `¿Falta? ${m[1]} m²` : `Missing? ${m[1]} m²`],
    [/^(.+): hiçbir odaya girmeyen ([\d.,]+) m² alan var(?: \((.+) yanında\))?$/, (m, d) => d === 'es' ? `${m[1]}: hay ${m[2]} m² que no pertenecen a ninguna estancia${m[3] ? ` (junto a ${m[3]})` : ''}` : `${m[1]}: ${m[2]} m² belong to no room${m[3] ? ` (next to ${m[3]})` : ''}`],
    [/^Sonraki hatalı yer \((\d+)\/(\d+)\)$/, 'Next problem ($1/$2)', 'Siguiente error ($1/$2)'], [/^Kontrol edilecek yerler \((\d+)\)$/, 'Places to check ($1)', 'Lugares por revisar ($1)'], [/^(.+) katına çıkan merdiven bulunamadı$/, 'No stair found up to $1', 'No se encontró escalera hacia $1'], [/^Kolon (\d+)\/(\d+): altındaki katta devamı yok \((.+)\)$/, 'Column $1/$2 does not continue on the floor below ($3)', 'El pilar $1/$2 no continúa en la planta inferior ($3)'], [/^Kolon (\d+)\/(\d+) alttaki kolonun üstüne oturmuyor \((.+)\)$/, 'Column $1/$2 does not sit on the column below ($3)', 'El pilar $1/$2 no apoya sobre el pilar inferior ($3)'], [/^(\d+)\. basamak \/ (\d+)$/, 'step $1 of $2', 'peldaño $1 de $2'],
    [/^(\d+) kapı bu katta bulunamadı, aynı çizilmiş öteki kattan alındı\.$/, '$1 doors were not found on this floor and were taken from the identical floor.', '$1 puertas no se encontraron en esta planta y se tomaron de la planta idéntica.'],
    [/^(.*)içindeki merdiven basamakları \(([\d.,]+) m²\) ayrı ölçüldü$/, '$1the stair treads inside ($2 m²) were measured separately', '$1los peldaños interiores ($2 m²) se midieron aparte'], [/^(.*)([\d.,]+) m² niş \(vestiyer, dolap\) odaya katıldı$/, '$1$2 m² niche (cloakroom, cupboard) was added to the room', '$1se añadió a la estancia un nicho de $2 m² (vestidor, armario)'], [/^Kapısı bulunamayan odalar \((\d+)\)$/, 'Rooms with no door found ($1)', 'Estancias sin puerta encontrada ($1)'],
    [/^Hiçbir odaya girmeyen ([\d.,]+) m²(?: \((.+) yanında\))?$/, '$1 m² that belongs to no room (near $2)', '$1 m² sin estancia (junto a $2)'], [/^(.+): kapısı bulunamadı$/, '$1: no door found', '$1: no se encontró puerta'], [/^(.+) ile (.+) arasında ([\d.,]+) m boyunca duvar çizgisi yok$/, 'No wall line for $3 m between $1 and $2', 'Sin línea de muro en $3 m entre $1 y $2'], [/^(.+): ([\d.,]+) m boyunca duvar çizgisi yok$/, '$1: no wall line for $2 m', '$1: sin línea de muro en $2 m'],
    [/^Duvar yok ([\d.,]+) m$/, 'No wall $1 m', 'Sin muro $1 m'], [/^([\d.,]+) m², projede yazan ([\d.,]+) m²$/, '$1 m², drawing says $2 m²', '$1 m², el plano dice $2 m²'],
    [/^Çizimde yazan ([\d.,]+) m², bu alan ile (.+) alanını aradaki bölme duvarıyla birlikte veriyor; iki göz ayrı ölçüldü\.?$/, 'The written $1 m² covers this space and $2 together with the partition between them; the two were measured separately', 'Los $1 m² escritos abarcan este espacio y $2 junto con el tabique entre ambos; se midieron por separado'],
    [/^(?:Düzeltme: )?sınırı (.+) odasını da içine alıyordu, ([\d.,]+) m² düşüldü$/, 'its drawn boundary also enclosed $1; $2 m² deducted', 'su contorno incluía también $1; se dedujeron $2 m²'],
    [/^(?:Düzeltme: )?içindeki (asansör|şaft) \(([\d.,]+) m²\) bu alandan düşüldü$/, (m, d) => d === 'es' ? `${m[1] === 'şaft' ? 'patinillo' : 'ascensor'} interior (${m[2]} m²) deducido de esta superficie` : `${m[1] === 'şaft' ? 'shaft' : 'lift'} inside (${m[2]} m²) deducted from this area`],
    [/^Bu dosya: (.+?) \(((?:katmanlar|başlık ve|\d+ |[A-ZÇĞİÖŞÜ][^()]* (?:başlığı|katmanları)|içerik|çizim).*)\)\.$/, (m, d) => { const ad = m[1].split(' · ').map(q => { const r = parca(q, d, false), b = /^(.+) ada (.+) parsel$/.exec(q), l = /^(.+) Blok$/.exec(q); return r != null ? r : b ? (d === 'es' ? `manzana ${b[1]}, parcela ${b[2]}` : `block ${b[1]}, plot ${b[2]}`) : l ? (d === 'es' ? 'Bloque ' : 'Block ') + l[1] : q; }).join(' · ');
      const n = m[2].replace(/katmanlar \(/g, d === 'es' ? 'capas (' : 'layers (').replace(/ katmanları \(/g, d === 'es' ? ': capas (' : ' layers (').replace(/öğelerin %(\d+)/g, d === 'es' ? '$1 % de los elementos' : '$1% of the entities').replace(/başlık ve antet yazıları/g, d === 'es' ? 'títulos y cajetín' : 'titles and title block').replace(/(\d+) adlı oda/g, d === 'es' ? '$1 estancias con nombre' : '$1 named rooms').replace(/(\d+) donatı yazısı \(adet, çap, boy\)/g, d === 'es' ? '$1 textos de armado (número, diámetro, longitud)' : '$1 reinforcement texts (count, diameter, length)').replace(/ başlığı \(/g, d === 'es' ? ': título (' : ' title (');
      return (d === 'es' ? 'Este archivo: ' : 'This file: ') + ad + ' (' + n + ').'; }]
  );
  for (const [tr, en, es] of [['Kaç kat', 'Storeys', 'Plantas'], ['aynı pafta', 'same sheet', 'misma hoja'], ['Aynı çizilmiş katlar tek paftadaysa (2.,3. kat, normal kat) kaç kat sayılacağı', 'How many storeys to count when identical storeys share one sheet (2nd–3rd floor, typical floor)', 'Cuántas plantas contar cuando plantas iguales comparten una hoja (2.ª–3.ª, planta tipo)'], ['Mimari proje', 'Architectural drawing', 'Plano de arquitectura'], ['Statik (betonarme) proje', 'Structural (RC) drawing', 'Plano de estructura (hormigón)'], ['Mekanik tesisat projesi', 'Mechanical drawing', 'Plano de instalaciones mecánicas'], ['Mekanik tesisat projesi (yangın söndürme tesisatı)', 'Mechanical drawing (fire-fighting installation)', 'Plano de instalaciones (extinción de incendios)'], ['Mekanik tesisat projesi (sıhhi tesisat)', 'Mechanical drawing (plumbing)', 'Plano de instalaciones (fontanería)'], ['Mekanik tesisat projesi (ısıtma tesisatı)', 'Mechanical drawing (heating)', 'Plano de instalaciones (calefacción)'], ['Mekanik tesisat projesi (havalandırma tesisatı)', 'Mechanical drawing (ventilation)', 'Plano de instalaciones (ventilación)'], ['Mekanik tesisat projesi (klima tesisatı)', 'Mechanical drawing (air conditioning)', 'Plano de instalaciones (climatización)'], ['Elektrik tesisat projesi', 'Electrical drawing', 'Plano de electricidad'], ['Peyzaj projesi', 'Landscape drawing', 'Plano de paisajismo'], ['Elektrik projesi', 'Electrical drawing', 'Plano de electricidad'], ['Vaziyet / harita / peyzaj', 'Site plan / survey / landscape', 'Plano de situación / topografía / paisajismo'], ['Vaziyet planı', 'Site plan', 'Plano de situación'], ['kapalı çoklu çizgi', 'closed polyline', 'polilínea cerrada'], ['planda göster', 'show on plan', 'ver en planta'], ['yazı', 'texts', 'textos'], ['ya da iki satır', 'or two lines', 'o dos líneas'], ['döşeme kaplaması, tavan, süpürgelik ve boya hesabına girmez', 'not included in floor finish, ceiling, skirting or paint', 'no entra en solado, techo, rodapié ni pintura'], ['mtül = eşik uzunluğu', 'linear m = threshold length', 'ml = longitud del umbral'], ['mtül = denizlik uzunluğu (yanlara taşma payı hariç)', 'linear m = sill length (without side overhang)', 'ml = longitud del alféizar (sin vuelo lateral)'], ['Zemin Kat Planı', 'Ground floor plan', 'Planta baja'], ['Bodrum Kat Planı', 'Basement plan', 'Planta de sótano'], ['Çatı Kat Planı', 'Attic floor plan', 'Planta de ático'], ['Çatı Arası Planı', 'Loft plan', 'Planta bajo cubierta'], ['adet', 'pcs', 'ud.'],
    ['fark var', 'there is a difference', 'hay diferencia'], ['Çizimdeki alan yazısı bu yüzden tutmayabilir.', 'The area written on the drawing may not match for this reason.', 'Por eso la superficie escrita puede no coincidir.'], ['Adsız bir mahal ya da açık kalmış bir oda sınırı olabilir.', 'It may be an unnamed space or a room boundary left open.', 'Puede ser un espacio sin nombre o un contorno abierto.']]) { MAP.en.set(norm(tr), en); MAP.es.set(norm(tr), es); }
  SAB.push(['# kapı, # pencere', '# doors, # windows', '# puertas, # ventanas'], ['# kapı, # pencere', '# doors, # windows', '# puertas, # ventanas'], ['duvarsız açık sınır # m düşüldü', '# m of open boundary without wall deducted', 'deducidos # m de límite abierto sin muro'], ['çevre # m × kat yüksekliği # m − kapı ve pencere boşlukları', 'perimeter # m × storey height # m − door and window openings', 'perímetro # m × altura de planta # m − huecos de puertas y ventanas'], ['sıva ya da kaplama istenirse kullanılır', 'use it if plaster or cladding is wanted', 'úselo si se quiere enlucido o revestimiento'],
    ['plan dışı: #', 'outside plans: #', 'fuera de plantas: #'], ['#. Kat Planı', 'Storey # plan', 'Planta #'], ['#. Kat Planları', 'Storey # plans', 'Planta #'], ['#.kat Planı', 'Storey # plan', 'Planta #'], ['#.,#. Kat Planı', 'Storeys #, # plan', 'Plantas #, #'], ['# kapının ölçü etiketi bulunamadı', '# doors have no size label', '# puertas sin etiqueta de medida'], ['# pencerenin ölçü etiketi bulunamadı', '# windows have no size label', '# ventanas sin etiqueta de medida'], ['genişlik çizimden, yükseklik varsayılan # m alındı.', 'width taken from the drawing, default height # m.', 'ancho tomado del plano, altura por defecto # m.'],
    ['fark var: %#', 'largest difference #%', 'mayor diferencia # %'], ['# odanın çizilmiş sınırı yanındaki odayı da içine alıyordu', 'The drawn boundary of # rooms also enclosed the next room', 'El contorno de # estancias incluía también la contigua'], ['ortak alan iki kez sayılmasın diye dıştaki odadan düşüldü.', 'the shared area was deducted from the outer room so it is not counted twice.', 'la superficie común se dedujo de la exterior para no contarla dos veces.']);
  const SABMAP = { en: new Map(), es: new Map() };
  const sablon = s => s.replace(/[+−-]?\d+(?:[.,]\d+)*/g, '#');
  for (const [tr, en, es] of SAB) { SABMAP.en.set(sablon(norm(tr)), en); SABMAP.es.set(sablon(norm(tr)), es); }
  function parca(k, d, ad) {
    const v = MAP[d].get(k); if (v !== undefined) return v;
    const nums = k.match(/[+−-]?\d+(?:[.,]\d+)*/g) || [];
    const sv = SABMAP[d].get(sablon(k));
    if (sv !== undefined) { let i = 0; return sv.replace(/#/g, () => nums[i++] ?? ''); }
    const ix = d === 'en' ? 1 : 2;
    for (const r of KAL) if (typeof r[1] === 'function') { const m = r[0].exec(k); if (m) return r[1](m, d); } else if (r[0].test(k)) return k.replace(r[0], r[ix]).replace(/\$\d/g, '');
    // "AD: açıklama" ise yalnız açıklama çevrilir (oda ve plan adları çizimin yazısıdır)
    const m = ad && /^([^:;·]{1,60}): (.+)$/.exec(k);
    if (m) { const r = metin(m[2], d); if (r != null) return m[1] + ': ' + r; }
    return null;
  }
  // önce bütün, olmazsa " · ", "; " ve cümle sonlarından bölünmüş parçalar
  function metin(k, d) {
    const u = /^(·\s*)(.*)$/.exec(k); // baştaki ayırıcı ayrı metin düğümünde kalmış olabilir
    if (u && u[2]) { const r = metin(u[2], d); return r == null ? null : u[1] + r; }
    if (/\s·$/.test(k)) { const r = metin(k.replace(/\s·$/, ''), d); return r == null ? null : r + ' ·'; }
    const w = parca(k, d, false); if (w != null) return w;
    const bol = k.split(/( · |; |(?<=\.) (?=[A-ZÇĞİÖŞÜ]))/);
    if (bol.length > 1) { let deg = false; const out = bol.map((p, i) => { if (i % 2) return p; const r = parca(p, d, true); if (r != null) { deg = true; return r; } return p; }); if (deg) return out.join(''); }
    return parca(k, d, true);
  }
  const DILLER = ['tr', 'en', 'es'];
  let dil = 'tr';
  try { const d = localStorage.getItem('metraj.dil'); if (DILLER.includes(d)) dil = d; else { const n = (navigator.language || 'tr').slice(0, 2).toLowerCase(); let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (_) { /* yok */ } const turk = /^(Europe\/Istanbul|Asia\/Istanbul)$/.test(tz) || (navigator.languages || []).some(x => /^tr/i.test(x)); dil = n === 'tr' || turk ? 'tr' : n === 'es' ? 'es' : 'en'; } } catch (_) { /* yerel depolama yok */ }

  function t(s, d) {
    d = d || dil; if (d === 'tr' || s == null) return s;
    const k = norm(s); if (!k || !/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(k)) return s;
    const w = metin(k, d); return w != null ? keep(s, w) : s;
  }
  const keep = (orig, v) => { const a = /^\s*/.exec(orig)[0], b = /\s*$/.exec(orig)[0]; return a + v + b; };

  // sayfa çevirisi: metin düğümleri ve placeholder/title/aria-label; özgün Türkçe saklanır, dil geri alınınca döner
  const ORIG = new WeakMap(), ATTR = ['placeholder', 'title', 'aria-label'];
  const SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, CANVAS: 1, SVG: 1 };
  function cevirDugum(n) {
    if (n.nodeType === 3) {
      const p = n.parentNode; if (!p || SKIP[p.nodeName] || (p.closest && p.closest('[data-cevirme]'))) return;
      let o = ORIG.get(n); if (o === undefined || (n.nodeValue !== o && n.nodeValue !== t(o))) { o = n.nodeValue; ORIG.set(n, o); }
      const v = t(o); if (n.nodeValue !== v) n.nodeValue = v;
      return;
    }
    if (n.nodeType !== 1 || SKIP[n.nodeName] || n.hasAttribute('data-cevirme')) return;
    for (const a of ATTR) if (n.hasAttribute(a)) {
      const key = 'data-tr-' + a; if (!n.hasAttribute(key)) n.setAttribute(key, n.getAttribute(a));
      const v = t(n.getAttribute(key)); if (n.getAttribute(a) !== v) n.setAttribute(a, v);
    }
    if (n.nodeName === 'INPUT' && (n.type === 'button' || n.type === 'submit')) { const key = 'data-tr-value'; if (!n.hasAttribute(key)) n.setAttribute(key, n.value); n.value = t(n.getAttribute(key)); }
    for (let c = n.firstChild; c; c = c.nextSibling) cevirDugum(c);
  }
  let gozcu = null, mesgul = false;
  function uygula() {
    if (typeof document === 'undefined' || !document.body) return;
    document.documentElement.lang = dil;
    mesgul = true; try { cevirDugum(document.body); if (document.title) { if (!ORIG.has(document)) ORIG.set(document, document.title); document.title = t(ORIG.get(document)); } } finally { mesgul = false; }
    if (!gozcu && typeof MutationObserver !== 'undefined') {
      gozcu = new MutationObserver(list => {
        if (mesgul || dil === 'tr') return; mesgul = true;
        try { for (const m of list) { if (m.type === 'characterData') cevirDugum(m.target); else m.addedNodes.forEach(cevirDugum); } } finally { mesgul = false; }
      });
      gozcu.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
  }
  function sec(d) {
    if (!DILLER.includes(d)) return; dil = d;
    try { localStorage.setItem('metraj.dil', d); } catch (_) { /* yok */ }
    uygula();
    if (root.MetrajCore && root.MetrajCore.setLocale) root.MetrajCore.setLocale(d);
    if (typeof root.dispatchEvent === 'function' && typeof CustomEvent !== 'undefined') root.dispatchEvent(new CustomEvent('metraj-dil', { detail: d }));
  }
  const api = { t, sec, uygula, get dil() { return dil; }, DILLER, _sozluk: SOZ, _kal: KAL };
  root.MetrajDil = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document !== 'undefined') {
    const bas = () => { if (root.MetrajCore && root.MetrajCore.setLocale) root.MetrajCore.setLocale(dil); const s = document.getElementById('dilSec'); if (s) { s.value = dil; s.addEventListener('change', e => sec(e.target.value)); } if (dil !== 'tr') uygula(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bas); else bas();
  }
})(typeof window !== 'undefined' ? window : globalThis);
