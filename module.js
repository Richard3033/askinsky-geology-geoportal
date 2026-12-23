(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  // Exact final fill shades sampled from images/geology_preview.png; keep them opaque over any basemap.
  const pngColors = { N: '#F6F3D3', P1ar: '#F6D4B4', P1k: '#F5E2CF', P2u: '#F5E9DA', Q: '#ECE8D7', NULL: '#F4F6F7' };
  const morphColors = {
    'Долина / тальвег': '#5B9EC6',
    'Водораздел / гребень': '#9B8BBF',
    'Бровка уступа': '#C68D55',
    'Речная терраса': '#5B9EC6',
    'Склоновая поверхность': '#C68D55',
    'Карстовая воронка': '#62A99B',
    'Обнажение / выход породы': '#D49A52',
    'Антропогенная форма': '#A5A9AD'
  };

  // Reading progress and section navigation.
  const sections = [...document.querySelectorAll('.module-section')];
  const navLinks = [...document.querySelectorAll('.contents-link')];
  const progressBar = $('progressBar');
  const readingProgress = $('readingProgress');
  function updateProgress() {
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;
    const value = scrollable > 0 ? Math.min(100, Math.round((window.scrollY / scrollable) * 100)) : 100;
    if (progressBar) progressBar.style.width = `${value}%`;
    if (readingProgress) readingProgress.textContent = `${value}%`;
  }
  window.addEventListener('scroll', updateProgress, { passive: true });
  updateProgress();
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          navLinks.forEach((link) => link.classList.toggle('active', link.getAttribute('href') === `#${entry.target.id}`));
        }
      });
    }, { rootMargin: '-20% 0px -65% 0px' });
    sections.forEach((section) => observer.observe(section));
  }

  // Switch between the reference PNG geological palette (also applied in QGIS) and an explicitly educational geomorphology scheme.
  document.querySelectorAll('.legend-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const selected = tab.dataset.legend;
      document.querySelectorAll('.legend-tab').forEach((item) => {
        const active = item === tab;
        item.classList.toggle('active', active);
        item.setAttribute('aria-selected', String(active));
      });
      $('geoLegendPanel').hidden = selected !== 'geo';
      $('morphLegendPanel').hidden = selected !== 'morph';
      $('geoLegendPanel').classList.toggle('active', selected === 'geo');
      $('morphLegendPanel').classList.toggle('active', selected === 'morph');
    });
  });

  // Quiz with feedback and score.
  $('quizForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const fields = [...$('quizForm').querySelectorAll('fieldset')];
    let score = 0;
    let answered = 0;
    fields.forEach((field) => {
      const checked = field.querySelector('input:checked');
      const correct = Number(field.dataset.answer);
      field.classList.add('answered');
      field.classList.toggle('correct', !!checked && Number(checked.value) === correct);
      field.classList.toggle('incorrect', !checked || Number(checked.value) !== correct);
      if (checked) answered++;
      if (checked && Number(checked.value) === correct) score++;
    });
    $('quizResult').textContent = `Результат: ${score} из ${fields.length}. Отвечено: ${answered} из ${fields.length}.`;
  });
  $('quizForm').addEventListener('reset', () => {
    setTimeout(() => {
      $('quizForm').querySelectorAll('fieldset').forEach((field) => field.classList.remove('answered', 'correct', 'incorrect'));
      $('quizResult').textContent = 'Ответь на 6 вопросов';
    }, 0);
  });

  // Map initialization.
  if (!window.ol) {
    $('mapStatus').textContent = 'Не удалось загрузить библиотеку OpenLayers. Проверь подключение к интернету.';
    return;
  }

  const mapPopup = $('mapPopup');
  const mapPopupContent = $('mapPopupContent');
  const popupOverlay = new ol.Overlay({ element: mapPopup, autoPan: { animation: { duration: 180 } }, positioning: 'bottom-center', offset: [0, -13] });
  const fromLonLat = ol.proj.fromLonLat;

  const topoBase = new ol.layer.Tile({
    source: new ol.source.XYZ({
      url: 'https://{a-c}.tile.opentopomap.org/{z}/{x}/{y}.png',
      attributions: '© OpenStreetMap contributors, SRTM | OpenTopoMap', maxZoom: 17
    }), visible: true, title: 'OpenTopoMap'
  });
  const osmBase = new ol.layer.Tile({ source: new ol.source.OSM(), visible: false, title: 'OpenStreetMap' });
  const satelliteBase = new ol.layer.Tile({
    source: new ol.source.XYZ({
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      attributions: 'Tiles © Esri', maxZoom: 19
    }), visible: false, title: 'Esri World Imagery'
  });

  const geologyRasterExtent = [5831354.170386312, 6997834.403739339, 6754454.170386312, 7719934.403739339];
  const geologyRaster = new ol.layer.Image({
    source: new ol.source.ImageStatic({ url: 'data/geology_sheet.webp', imageExtent: geologyRasterExtent, projection: 'EPSG:3857' }),
    visible: false, opacity: 0.88, title: 'Геологический скан img042_modified'
  });

  const districtSource = new ol.source.Vector();
  const geologySource = new ol.source.Vector();
  const lineSource = new ol.source.Vector();
  const pointSource = new ol.source.Vector();
  const morphSource = new ol.source.Vector();

  const districtLayer = new ol.layer.Vector({
    source: districtSource, visible: true,
    style: new ol.style.Style({ stroke: new ol.style.Stroke({ color: '#cf6077', width: 2.2 }), fill: new ol.style.Fill({ color: 'rgba(0,0,0,0)' }) })
  });
  const geologyLayer = new ol.layer.Vector({
    source: geologySource, visible: true,
    style: (feature) => {
      const code = String(feature.get('tip') || feature.get('class') || 'NULL');
      const fill = pngColors[code] || pngColors.NULL;
      return new ol.style.Style({ fill: new ol.style.Fill({ color: fill }), stroke: new ol.style.Stroke({ color: 'rgba(35,35,35,0.355)', width: 0.98 }) });
    }
  });
  const lineLayer = new ol.layer.Vector({
    source: lineSource, visible: false,
    style: new ol.style.Style({ stroke: new ol.style.Stroke({ color: '#13A6B4', width: 3, lineDash: [8, 4] }) })
  });
  const pointLayer = new ol.layer.Vector({
    source: pointSource, visible: false,
    style: new ol.style.Style({ image: new ol.style.Circle({ radius: 6.5, fill: new ol.style.Fill({ color: '#F3B33D' }), stroke: new ol.style.Stroke({ color: '#172D3A', width: 1.6 }) }) })
  });
  const morphLayer = new ol.layer.Vector({
    source: morphSource, visible: true,
    style: (feature) => {
      const type = feature.get('form_type') || '';
      const color = morphColors[type] || '#4caa8e';
      const geometryType = feature.getGeometry().getType();
      if (geometryType === 'Point' || geometryType === 'MultiPoint') {
        return new ol.style.Style({ image: new ol.style.Circle({ radius: 7, fill: new ol.style.Fill({ color }), stroke: new ol.style.Stroke({ color: '#193b3c', width: 1.5 }) }) });
      }
      if (geometryType.includes('Line')) {
        return new ol.style.Style({ stroke: new ol.style.Stroke({ color, width: 3, lineDash: [7, 4] }) });
      }
      return new ol.style.Style({ fill: new ol.style.Fill({ color: hexRgba(color, 0.35) }), stroke: new ol.style.Stroke({ color, width: 2 }) });
    }
  });

  const map = new ol.Map({
    target: 'studyMap',
    layers: [topoBase, osmBase, satelliteBase, geologyRaster, geologyLayer, lineLayer, pointLayer, districtLayer, morphLayer],
    overlays: [popupOverlay],
    view: new ol.View({ center: fromLonLat([56.86, 56.14]), zoom: 8, minZoom: 4, maxZoom: 20 })
  });
  map.addControl(new ol.control.ScaleLine({ bar: true, text: true, minWidth: 90 }));
  map.addControl(new ol.control.FullScreen());
  map.addControl(new ol.control.MousePosition({
    projection: 'EPSG:4326', coordinateFormat: (coordinate) => `${coordinate[0].toFixed(4)}° E, ${coordinate[1].toFixed(4)}° N`,
    target: $('mapCoordinates'), placeholder: 'Координаты: —'
  }));

  function hexRgba(hex, alpha) {
    const v = hex.replace('#', '');
    const n = parseInt(v, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
  }

  const format = new ol.format.GeoJSON();
  async function loadGeoJSON(path, source) {
    const response = await fetch(path);
    if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
    const data = await response.json();
    const features = format.readFeatures(data, { dataProjection: 'EPSG:4326', featureProjection: 'EPSG:3857' });
    source.addFeatures(features);
    return features;
  }

  Promise.all([
    loadGeoJSON('data/askinsky_district.geojson', districtSource),
    loadGeoJSON('data/geology_polygons.geojson', geologySource),
    loadGeoJSON('data/sample_lines.geojson', lineSource),
    loadGeoJSON('data/sample_points.geojson', pointSource)
  ]).then(() => {
    const extent = districtSource.getExtent();
    if (ol.extent.isEmpty(extent)) throw new Error('Пустая геометрия границы района');
    map.getView().fit(extent, { padding: [40, 35, 40, 35], maxZoom: 10, duration: 450 });
    $('mapStatus').textContent = `Загружено: ${geologySource.getFeatures().length} полигонов · ${lineSource.getFeatures().length} линий · ${pointSource.getFeatures().length} точек`;
  }).catch((error) => {
    console.error(error);
    $('mapStatus').textContent = `Ошибка загрузки исходных данных: ${error.message}`;
  });

  $('zoomStudyArea').addEventListener('click', () => {
    if (districtSource.getFeatures().length) map.getView().fit(districtSource.getExtent(), { padding: [40, 35, 40, 35], maxZoom: 10, duration: 450 });
  });
  document.querySelectorAll('.base-choice').forEach((button) => {
    button.addEventListener('click', () => {
      const selected = button.dataset.base;
      topoBase.setVisible(selected === 'topo');
      osmBase.setVisible(selected === 'osm');
      satelliteBase.setVisible(selected === 'sat');
      document.querySelectorAll('.base-choice').forEach((item) => item.classList.toggle('active', item === button));
    });
  });
  const layerBindings = [
    ['showGeology', geologyLayer], ['showBoundaries', lineLayer], ['showControlPoints', pointLayer], ['showDistrict', districtLayer], ['showGeologyRaster', geologyRaster]
  ];
  layerBindings.forEach(([id, layer]) => $(id).addEventListener('change', (event) => layer.setVisible(event.target.checked)));

  // Digitize geomorphological forms. Features are educational user-created sketches and carry explicit metadata.
  let drawInteraction = null;
  let drawFeatureType = null;
  function updateDrawHint(text) { $('drawHint').textContent = text; }
  function stopDrawing() {
    if (drawInteraction) map.removeInteraction(drawInteraction);
    drawInteraction = null;
    drawFeatureType = null;
    $('startDigitize').disabled = false;
    $('cancelDigitize').disabled = true;
  }
  $('startDigitize').addEventListener('click', () => {
    stopDrawing();
    const select = $('landformType');
    const option = select.selectedOptions[0];
    const kind = option.dataset.kind;
    const geometryType = kind === 'line' ? 'LineString' : kind === 'polygon' ? 'Polygon' : 'Point';
    const properties = {
      form_type: option.value,
      geometry_kind: kind,
      genesis: $('landformGenesis').value,
      note: $('landformNote').value.trim(),
      author: 'Гайнатуллин Руслан Айнурович',
      created_at: new Date().toISOString(),
      data_status: 'Учебная оцифровка пользователя; не полевая съёмка'
    };
    drawFeatureType = option.value;
    drawInteraction = new ol.interaction.Draw({ source: morphSource, type: geometryType });
    drawInteraction.on('drawend', (event) => {
      event.feature.setProperties(properties);
      event.feature.set('name', properties.form_type);
      morphLayer.changed();
      stopDrawing();
      updateDrawHint(`Добавлен объект «${properties.form_type}». Всего учебных объектов: ${morphSource.getFeatures().length}. Можно экспортировать слой GeoJSON.`);
    });
    map.addInteraction(drawInteraction);
    $('startDigitize').disabled = true;
    $('cancelDigitize').disabled = false;
    updateDrawHint(geometryType === 'Point' ? 'Щёлкни по карте в месте расположения точечного объекта.' : geometryType === 'LineString' ? 'Последовательно ставь вершины линии; двойной щелчок завершает оцифровку.' : 'Обведи площадную форму; двойной щелчок завершает полигон.');
  });
  $('cancelDigitize').addEventListener('click', () => {
    stopDrawing();
    updateDrawHint('Оцифровка отменена. Можно выбрать другой тип формы.');
  });
  $('clearGeomorph').addEventListener('click', () => {
    stopDrawing();
    morphSource.clear();
    updateDrawHint('Учебные эскизы удалены из текущего сеанса. Исходные геологические данные не затронуты.');
  });
  $('exportGeomorph').addEventListener('click', () => {
    const features = morphSource.getFeatures();
    if (!features.length) {
      updateDrawHint('Сначала оцифруй хотя бы одну форму рельефа.');
      return;
    }
    const output = format.writeFeaturesObject(features, { featureProjection: 'EPSG:3857', dataProjection: 'EPSG:4326' });
    output.name = 'Учебные геоморфологические объекты Аскинского района';
    output.metadata = { author: 'Гайнатуллин Руслан Айнурович', note: 'Учебная пользовательская оцифровка; требует проверки по ЦМР, снимкам и/или полевым данным.' };
    const blob = new Blob([JSON.stringify(output, null, 2)], { type: 'application/geo+json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'askinsky_geomorphology_practice.geojson';
    link.click();
    URL.revokeObjectURL(url);
    updateDrawHint(`Экспортировано объектов: ${features.length}. Файл можно открыть в QGIS.`);
  });

  // Identify geological or student-created features by clicking the map.
  map.on('singleclick', (event) => {
    const feature = map.forEachFeatureAtPixel(event.pixel, (item) => item, { hitTolerance: 4 });
    if (!feature) {
      mapPopup.classList.remove('open');
      return;
    }
    const properties = feature.getProperties();
    const geometry = feature.getGeometry();
    const geometryName = geometry ? geometry.getType() : '—';
    const title = properties.form_type || properties.name || (properties.tip ? `Геологический контур ${properties.tip}` : 'Картографический объект');
    const rows = Object.entries(properties).filter(([key, value]) => key !== 'geometry' && value !== null && value !== undefined && String(value).length < 250).slice(0, 7);
    mapPopupContent.innerHTML = `<b>${escapeHTML(title)}</b><p>Геометрия: ${escapeHTML(geometryName)}</p>${rows.map(([key, value]) => `<p><span>${escapeHTML(key)}:</span> ${escapeHTML(String(value))}</p>`).join('')}`;
    mapPopup.classList.add('open');
    popupOverlay.setPosition(event.coordinate);
  });
  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  }
  $('closeMapPopup').addEventListener('click', () => mapPopup.classList.remove('open'));

  // Hide popup if map is moved or resized substantially.
  map.on('movestart', () => mapPopup.classList.remove('open'));
})();
