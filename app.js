(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const state = {
    labels: true,
    colorMode: 'category',
    filter: 'all',
    manualFill: '#F7D2A6',
    stroke: '#232323',
    fillOpacity: 0.355,
    strokeWidth: 1.0,
    activeLayer: 'polygons'
  };

  // Exact categorized symbol colors taken from the categorized renderer in the supplied QGIS project.
  const colors = {
    N: '#FAEE93', P1ar: '#FA993B', P1k: '#F8C087',
    P2u: '#F7D2A6', Q: '#DECFA0', NULL: '#ECEC44'
  };
  const RASTER_EXTENT = [
    5831354.170386, 6997834.403739, 6754454.170386, 7719934.403739
  ];
  const FREENETOWN_CENTER = ol.proj.fromLonLat([-13.228, 8.484]);
  const ASKINSKY_CENTER = ol.proj.fromLonLat([56.86, 56.14]);
  const COPERNICUS_URL = 'https://browser.dataspace.copernicus.eu/?zoom=10&lat=56.14&lng=56.86&demSource3D=%22MAPZEN%22&cloudCoverage=30&dateMode=SINGLE&panel=layers';

  const popup = $('popup');
  const popupOverlay = new ol.Overlay({
    element: popup,
    autoPan: { animation: { duration: 220 } },
    positioning: 'bottom-center',
    offset: [0, -12]
  });

  // Basemaps: the original QGIS project used Google Satellite Hybrid; OSM and Esri are alternatives.
  const osm = new ol.layer.Tile({
    source: new ol.source.OSM(), visible: true, title: 'OpenStreetMap'
  });
  const googleHybrid = new ol.layer.Tile({
    source: new ol.source.XYZ({
      url: 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}',
      attributions: 'Map data © Google', maxZoom: 20
    }), visible: false, title: 'Google Satellite Hybrid'
  });
  const satellite = new ol.layer.Tile({
    source: new ol.source.XYZ({
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      attributions: 'Tiles © Esri', maxZoom: 19
    }), visible: false, title: 'Спутник Esri'
  });

  // Georeferenced scan from the user's QGIS project. Its extent is calculated from the actual GeoTIFF transform.
  const geologyRaster = new ol.layer.Image({
    className: 'raster-render-layer',
    source: new ol.source.ImageStatic({
      url: 'data/geology_sheet.webp', imageExtent: RASTER_EXTENT, projection: 'EPSG:3857'
    }), visible: true, opacity: 1, title: 'Геологический растр img042_modified'
  });

  // Historical Landsat GLS epoch ~2010, 30 m; rendered by Esri ImageServer.
  const landsat2010 = new ol.layer.Image({
    className: 'raster-render-layer',
    source: new ol.source.ImageArcGISRest({
      url: 'https://landsat2.arcgis.com/arcgis/rest/services/LandsatGLS/MS/ImageServer',
      params: {
        time: '1262304000000,1293839999999',
        renderingRule: JSON.stringify({ rasterFunction: 'Natural Color with DRA' })
      }, ratio: 1, crossOrigin: 'anonymous'
    }), visible: false, opacity: 1, title: 'Landsat GLS — эпоха 2010'
  });

  // Current Landsat 8 best-scene mosaic, updated daily by the service provider.
  const landsatCurrent = new ol.layer.Image({
    className: 'raster-render-layer',
    source: new ol.source.ImageArcGISRest({
      url: 'https://landsat.arcgis.com/arcgis/rest/services/Landsat8_Views/ImageServer',
      params: { renderingRule: JSON.stringify({ rasterFunction: 'Natural Color with DRA' }) },
      ratio: 1, crossOrigin: 'anonymous'
    }), visible: false, opacity: 1, title: 'Landsat 8 — актуальная мозаика'
  });

  // Sentinel-2 multispectral imagery service (10/20/60 m), sourced from Copernicus / ESA and updated daily.
  // Public ArcGIS ImageServer; natural-colour RGB uses bands 4, 3, 2 with DRA.
  const sentinel = new ol.layer.Image({
    className: 'raster-render-layer',
    source: new ol.source.ImageArcGISRest({
      url: 'https://sentinel.arcgis.com/arcgis/rest/services/Sentinel2/ImageServer',
      params: { renderingRule: JSON.stringify({ rasterFunction: 'Natural Color with DRA' }) },
      ratio: 1, crossOrigin: 'anonymous',
      attributions: 'Source: Esri, European Commission, European Space Agency, Amazon Web Services'
    }), visible: false, opacity: 1, title: 'Sentinel-2 — глобальный сервис (10 м)'
  });

  // SRTM global DEM WMS. The documented service supplies 3 arc-second data (~90 m) worldwide.
  const srtm = new ol.layer.Image({
    className: 'raster-render-layer',
    source: new ol.source.ImageWMS({
      url: 'https://geoserver.webservice-energy.org/geoserver/mapserv/ows',
      params: {
        SERVICE: 'WMS', VERSION: '1.3.0', LAYERS: 'srtm', STYLES: '',
        FORMAT: 'image/png', TRANSPARENT: true
      }, projection: 'EPSG:4326', ratio: 1
    }), visible: false, opacity: 0.85, title: 'SRTM — глобальная ЦМР (~90 м)'
  });

  // Verified UAV imagery: Freetown Urban with Sensitive Areas Blurred; DJI Mini 4 Pro, 22 Oct 2025, ~4 cm/pixel, CC-BY-4.0.
  // HOT/OpenAerialMap source item 69075f1de47603686de24fe8; this is Freetown, not Askinsky District.
  const uav = new ol.layer.Tile({
    className: 'raster-render-layer',
    source: new ol.source.XYZ({
      url: 'https://tiles.imagery.hotosm.org/raster/collections/openaerialmap/items/69075f1de47603686de24fe8/tiles/WebMercatorQuad/{z}/{x}/{y}?assets=visual&expression=b1;b2;b3&rescale=0,255&nodata=0',
      attributions: 'UAV imagery © HOT / OpenAerialMap — Freetown, Sierra Leone, 2025',
      maxZoom: 22, transition: 0
    }), visible: false, opacity: 1, title: 'БПЛА — Фритаун, Сьерра-Леоне (HOT, 2025)'
  });

  function rgba(hex, alpha) {
    const h = hex.replace('#', '');
    const n = parseInt(h, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, alpha))})`;
  }

  function polygonStyle(feature) {
    const code = String(feature.get('tip') ?? feature.get('class') ?? 'NULL');
    const isFiltered = state.filter === 'all' || state.filter === code;
    const fill = state.colorMode === 'category' ? (colors[code] || colors.NULL) : state.manualFill;
    const opacity = state.fillOpacity * (isFiltered ? 1 : 0.12);
    const style = new ol.style.Style({
      fill: new ol.style.Fill({ color: rgba(fill, opacity) }),
      stroke: new ol.style.Stroke({ color: state.stroke, width: state.strokeWidth })
    });
    if (state.labels && isFiltered) {
      style.setText(new ol.style.Text({
        text: code, font: 'bold 12px Roboto, Arial',
        fill: new ol.style.Fill({ color: '#202a32' }),
        stroke: new ol.style.Stroke({ color: 'rgba(255,255,255,.92)', width: 3 }),
        overflow: true
      }));
    }
    return style;
  }

  function pointStyle(feature) {
    const code = String(feature.get('tip') ?? feature.get('class') ?? '');
    const styles = [new ol.style.Style({
      image: new ol.style.RegularShape({
        points: 5, radius: 9, radius2: 4, angle: 0,
        fill: new ol.style.Fill({ color: '#28c6cb' }),
        stroke: new ol.style.Stroke({ color: '#173443', width: 1.4 })
      })
    })];
    if (state.labels && code) styles.push(new ol.style.Style({
      text: new ol.style.Text({ text: code, font: 'bold 10px Roboto, Arial', offsetY: 15,
        fill: new ol.style.Fill({ color: '#142532' }), stroke: new ol.style.Stroke({ color: '#fff', width: 3 }) })
    }));
    return styles;
  }

  const lines = new ol.layer.Vector({
    source: new ol.source.Vector(), visible: true, title: 'Линии геологических границ',
    style: () => new ol.style.Style({ stroke: new ol.style.Stroke({ color: '#087f9a', width: 2.2, lineDash: [8, 5] }) })
  });
  const polygons = new ol.layer.Vector({
    source: new ol.source.Vector(), visible: true, title: 'Геологические полигоны', style: polygonStyle
  });
  const points = new ol.layer.Vector({
    source: new ol.source.Vector(), visible: true, title: 'Опорные точки геологических контуров', style: pointStyle
  });
  const district = new ol.layer.Vector({
    source: new ol.source.Vector(), visible: true, title: 'Граница Аскинского района',
    style: new ol.style.Style({
      stroke: new ol.style.Stroke({ color: '#e65f79', width: 2.5 }),
      fill: new ol.style.Fill({ color: 'rgba(0,0,0,0)' })
    })
  });

  // User-created sketches and measurements are separate from the source geological layers.
  const drawingSource = new ol.source.Vector();
  const drawingLayer = new ol.layer.Vector({
    source: drawingSource, title: 'Пользовательские объекты (эскиз)',
    style: new ol.style.Style({
      fill: new ol.style.Fill({ color: 'rgba(255,190,70,0.22)' }),
      stroke: new ol.style.Stroke({ color: '#f0a332', width: 2.4 }),
      image: new ol.style.Circle({ radius: 6, fill: new ol.style.Fill({ color: '#f0a332' }), stroke: new ol.style.Stroke({ color: '#172d3a', width: 1.5 }) })
    })
  });
  const measureSource = new ol.source.Vector();
  const measureLayer = new ol.layer.Vector({
    source: measureSource, title: 'Измерения',
    style: new ol.style.Style({
      fill: new ol.style.Fill({ color: 'rgba(246,203,75,0.18)' }),
      stroke: new ol.style.Stroke({ color: '#f6c64b', width: 2.5, lineDash: [8, 5] }),
      image: new ol.style.Circle({ radius: 5, fill: new ol.style.Fill({ color: '#f6c64b' }) })
    })
  });

  const map = new ol.Map({
    target: 'map',
    layers: [osm, googleHybrid, satellite, geologyRaster, srtm, landsat2010, landsatCurrent, sentinel, uav, polygons, lines, points, district, measureLayer, drawingLayer],
    overlays: [popupOverlay],
    view: new ol.View({ center: ASKINSKY_CENTER, zoom: 8, minZoom: 3, maxZoom: 20 })
  });
  map.addControl(new ol.control.ScaleLine({ bar: true, text: true, minWidth: 110 }));
  map.addControl(new ol.control.FullScreen());
  map.addControl(new ol.control.MousePosition({
    projection: 'EPSG:4326',
    coordinateFormat: c => `${c[0].toFixed(4)}° E, ${c[1].toFixed(4)}° N`,
    target: $('mousePosition'), placeholder: 'Координаты: —'
  }));
  map.on('pointermove', evt => {
    if (!evt.dragging) map.getTargetElement().style.cursor = map.hasFeatureAtPixel(evt.pixel) ? 'pointer' : '';
  });

  function parseFeatures(data) {
    return new ol.format.GeoJSON().readFeatures(data, { dataProjection: 'EPSG:4326', featureProjection: 'EPSG:3857' });
  }
  async function loadLayerFile(url, layer) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
    layer.getSource().addFeatures(parseFeatures(await response.json()));
  }
  function updateStatus(text) { $('statusText').textContent = text; }
  function refreshStyles() { polygons.setStyle(polygonStyle); points.setStyle(pointStyle); }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
  function showFeature(feature, coordinate) {
    const props = feature.getProperties();
    const name = props.name || props.tip || props.line_type || props.point_type || 'Объект карты';
    const rows = Object.entries(props)
      .filter(([k, v]) => k !== 'geometry' && v !== null && v !== undefined && String(v).length < 240)
      .slice(0, 9);
    $('popupContent').innerHTML = `<h4>${escapeHtml(name)}</h4><dl>${rows.map(([k,v]) => `<dt>${escapeHtml(k)}</dt><dd>${escapeHtml(String(v))}</dd>`).join('')}</dl>`;
    popup.classList.add('visible'); popupOverlay.setPosition(coordinate);
  }
  map.on('singleclick', evt => {
    let selected = null;
    map.forEachFeatureAtPixel(evt.pixel, (feature) => { selected = feature; return true; }, { hitTolerance: 6 });
    if (selected) showFeature(selected, evt.coordinate);
    else { popup.classList.remove('visible'); popupOverlay.setPosition(undefined); }
  });
  $('popupClose').addEventListener('click', () => { popup.classList.remove('visible'); popupOverlay.setPosition(undefined); });

  const layerByKey = {
    polygons, lines, points, raster: geologyRaster, district,
    uav, landsat2010, landsatCurrent, sentinel, srtm, drawings: drawingLayer
  };
  const vectorToggleMap = {
    togglePolygons: polygons, toggleLines: lines, togglePoints: points,
    toggleDistrict: district
  };
  Object.entries(vectorToggleMap).forEach(([id, layer]) => $(id).addEventListener('change', e => {
    layer.setVisible(e.target.checked);
    syncQuickVectorControls();
    updateStatus(`${layer.get('title')}: ${e.target.checked ? 'включён' : 'выключен'}`);
  }));

  const rasterLayers = {
    geology: geologyRaster, uav, landsat2010, landsatCurrent, sentinel, srtm
  };
  const rasterCheckboxes = {
    geology: 'toggleRaster', uav: 'toggleUav', landsat2010: 'toggleLandsat2010',
    landsatCurrent: 'toggleLandsatCurrent', sentinel: 'toggleSentinel', srtm: 'toggleSrtm'
  };
  function syncQuickRasterControls() {
    document.querySelectorAll('[data-raster-key]').forEach(button => {
      const active = !!rasterLayers[button.dataset.rasterKey]?.getVisible();
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    Object.entries(rasterCheckboxes).forEach(([key, id]) => {
      const box = $(id);
      if (box) box.checked = !!rasterLayers[key].getVisible();
    });
  }
  function setRasterLayer(key, visible, moveToLayer = true) {
    if (!rasterLayers[key]) return;
    if (visible) {
      // Raster controls are mutually exclusive, as in the teacher's reference panel.
      Object.entries(rasterLayers).forEach(([otherKey, layer]) => layer.setVisible(otherKey === key));
    } else {
      rasterLayers[key].setVisible(false);
    }
    syncQuickRasterControls();
    if (moveToLayer && ((visible && key !== 'uav') || (!visible && key === 'uav'))) {
      if (visible && key === 'uav') {
        map.getView().animate({ center: FREENETOWN_CENTER, zoom: 14, duration: 650 });
      } else if (district.getSource().getFeatures().length) {
        fitDistrict();
      }
    }
    updateStatus(visible ? `Растровый слой включён: ${rasterLayers[key].get('title')}` : `Растровый слой выключен: ${rasterLayers[key].get('title')}`);
  }
  document.querySelectorAll('[data-raster-key]').forEach(button => button.addEventListener('click', () => {
    const key = button.dataset.rasterKey;
    setRasterLayer(key, !rasterLayers[key].getVisible());
  }));
  Object.entries(rasterCheckboxes).forEach(([key, id]) => {
    $(id).addEventListener('change', e => setRasterLayer(key, e.target.checked));
  });

  const vectorLayers = { points, lines, polygons };
  const vectorCheckboxes = { points: 'togglePoints', lines: 'toggleLines', polygons: 'togglePolygons' };
  function syncQuickVectorControls() {
    document.querySelectorAll('[data-vector-key]').forEach(button => {
      const active = !!vectorLayers[button.dataset.vectorKey]?.getVisible();
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    Object.entries(vectorCheckboxes).forEach(([key, id]) => { $(id).checked = vectorLayers[key].getVisible(); });
  }
  document.querySelectorAll('[data-vector-key]').forEach(button => button.addEventListener('click', () => {
    const key = button.dataset.vectorKey;
    vectorLayers[key].setVisible(!vectorLayers[key].getVisible());
    syncQuickVectorControls();
    updateStatus(`${key === 'points' ? 'Точечный' : key === 'lines' ? 'Линейный' : 'Полигональный'} слой ${vectorLayers[key].getVisible() ? 'включён' : 'выключен'}`);
  }));
  $('clearQuickVectors').addEventListener('click', () => {
    Object.values(vectorLayers).forEach(layer => layer.setVisible(false));
    district.setVisible(false);
    $('toggleDistrict').checked = false;
    syncQuickVectorControls();
    updateStatus('Все векторные слои скрыты. Исходные объекты и данные сохранены.');
  });
  syncQuickRasterControls();
  syncQuickVectorControls();

  document.querySelectorAll('[data-base]').forEach(btn => btn.addEventListener('click', () => {
    const base = btn.dataset.base;
    osm.setVisible(base === 'osm');
    googleHybrid.setVisible(base === 'google');
    satellite.setVisible(base === 'satellite');
    document.querySelectorAll('[data-base]').forEach(b => b.classList.toggle('active', b === btn));
    updateStatus(`Подложка: ${btn.textContent.trim()}`);
  }));

  $('showAllVectors').addEventListener('click', () => {
    [polygons, lines, points, district].forEach(layer => layer.setVisible(true));
    ['togglePolygons','toggleLines','togglePoints','toggleDistrict'].forEach(id => $(id).checked = true);
    syncQuickVectorControls();
    updateStatus('Векторные слои включены');
  });
  $('showLabels').addEventListener('change', e => { state.labels = e.target.checked; refreshStyles(); });
  $('typeFilter').addEventListener('change', e => {
    state.filter = e.target.value; refreshStyles();
    updateStatus(`Фильтр геологических контуров: ${state.filter === 'all' ? 'все индексы' : state.filter}`);
  });
  $('colorMode').addEventListener('change', e => { state.colorMode = e.target.value; refreshStyles(); });
  $('fillColor').addEventListener('input', e => {
    state.manualFill = e.target.value; state.colorMode = 'manual'; $('colorMode').value = 'manual'; refreshStyles();
  });
  $('strokeColor').addEventListener('input', e => { state.stroke = e.target.value; refreshStyles(); });
  $('fillOpacity').addEventListener('input', e => {
    state.fillOpacity = Number(e.target.value) / 100; $('fillOpacityVal').textContent = `${e.target.value}%`; refreshStyles();
  });
  $('strokeWidth').addEventListener('input', e => {
    state.strokeWidth = Number(e.target.value); $('strokeWidthVal').textContent = e.target.value; refreshStyles();
  });
  $('brightness').addEventListener('input', e => {
    const v = Number(e.target.value); document.documentElement.style.setProperty('--map-brightness', v / 100); $('brightnessVal').textContent = `${v}%`;
  });
  $('contrast').addEventListener('input', e => {
    const v = Number(e.target.value); document.documentElement.style.setProperty('--map-contrast', v / 100); $('contrastVal').textContent = `${v}%`;
  });
  $('opacityLayer').addEventListener('change', e => {
    state.activeLayer = e.target.value;
    $('layerOpacity').value = Math.round(layerByKey[state.activeLayer].getOpacity() * 100);
    $('layerOpacityVal').textContent = `${$('layerOpacity').value}%`;
  });
  $('layerOpacity').addEventListener('input', e => {
    const v = Number(e.target.value); layerByKey[state.activeLayer].setOpacity(v / 100); $('layerOpacityVal').textContent = `${v}%`;
  });
  // GIS tools: measure length/area, digitize new features, modify selected geometries,
  // view attribute tables, and export edited data as GeoJSON.
  let activeDraw = null;
  let selectInteraction = null;
  let modifyInteraction = null;
  let editMode = false;
  const tableLayers = { polygons, lines, points, district, drawings: drawingLayer };
  const tableLabels = { polygons: 'Геологические полигоны', lines: 'Линии геологических границ', points: 'Опорные точки', district: 'Граница Аскинского района', drawings: 'Пользовательские объекты' };

  function stopActiveTool() {
    if (activeDraw) { map.removeInteraction(activeDraw); activeDraw = null; }
    if (selectInteraction) { map.removeInteraction(selectInteraction); selectInteraction = null; }
    if (modifyInteraction) { map.removeInteraction(modifyInteraction); modifyInteraction = null; }
    editMode = false;
    $('editGeometry').classList.remove('active');
  }
  function startDraw(type, mode) {
    stopActiveTool();
    const source = mode === 'measure' ? measureSource : drawingSource;
    if (mode === 'measure') measureSource.clear();
    activeDraw = new ol.interaction.Draw({ source, type });
    map.addInteraction(activeDraw);
    const instruction = mode === 'measure'
      ? (type === 'LineString' ? 'Поставьте точки линии; двойной щелчок завершает измерение.' : 'Обведите площадь; двойной щелчок завершает измерение.')
      : 'Нажимайте на карте для добавления вершин; двойной щелчок завершает объект.';
    updateStatus(instruction);
    activeDraw.on('drawend', evt => {
      const geometry = evt.feature.getGeometry();
      if (mode === 'measure') {
        let result;
        if (type === 'LineString') {
          const metres = ol.sphere.getLength(geometry, { projection: 'EPSG:3857' });
          result = metres >= 1000 ? `${(metres / 1000).toFixed(3)} км` : `${metres.toFixed(1)} м`;
          updateStatus(`Измеренная длина: ${result}`);
        } else {
          const area = ol.sphere.getArea(geometry, { projection: 'EPSG:3857' });
          result = area >= 1000000 ? `${(area / 1000000).toFixed(3)} км²` : `${area.toFixed(1)} м²`;
          updateStatus(`Измеренная площадь: ${result}`);
        }
      } else {
        evt.feature.set('тип_объекта', type === 'Point' ? 'Точка' : type === 'LineString' ? 'Линия' : 'Полигон');
        evt.feature.set('источник', 'Создано пользователем в веб-геопортале');
        updateStatus('Новый объект добавлен в пользовательский слой. Для сохранения скачайте GeoJSON.');
      }
      window.setTimeout(() => { if (activeDraw) { map.removeInteraction(activeDraw); activeDraw = null; } }, 0);
    });
  }
  $('measureLength').addEventListener('click', () => startDraw('LineString', 'measure'));
  $('measureArea').addEventListener('click', () => startDraw('Polygon', 'measure'));
  $('drawPoint').addEventListener('click', () => startDraw('Point', 'draw'));
  $('drawLine').addEventListener('click', () => startDraw('LineString', 'draw'));
  $('drawPolygon').addEventListener('click', () => startDraw('Polygon', 'draw'));
  $('finishTool').addEventListener('click', () => { stopActiveTool(); updateStatus('Инструмент завершён.'); });
  $('clearSketches').addEventListener('click', () => { drawingSource.clear(); measureSource.clear(); stopActiveTool(); updateStatus('Пользовательские объекты и измерения очищены.'); });
  $('editGeometry').addEventListener('click', () => {
    if (editMode) { stopActiveTool(); updateStatus('Режим редактирования выключен.'); return; }
    stopActiveTool();
    selectInteraction = new ol.interaction.Select({ layers: [polygons, lines, points, district, drawingLayer], hitTolerance: 6 });
    modifyInteraction = new ol.interaction.Modify({ features: selectInteraction.getFeatures() });
    map.addInteraction(selectInteraction); map.addInteraction(modifyInteraction);
    editMode = true; $('editGeometry').classList.add('active');
    updateStatus('Режим редактирования: щёлкните объект, затем перетаскивайте его вершины. Изменения хранятся в текущем сеансе; сохраните GeoJSON.');
  });

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob); const a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
  }
  function exportLayer(key) {
    const layer = tableLayers[key]; if (!layer) return;
    const format = new ol.format.GeoJSON();
    const json = format.writeFeatures(layer.getSource().getFeatures(), { featureProjection: 'EPSG:3857', dataProjection: 'EPSG:4326', decimals: 7 });
    downloadBlob(new Blob([json], { type: 'application/geo+json;charset=utf-8' }), `askinsky_${key}_edited.geojson`);
    updateStatus(`GeoJSON экспортирован: ${tableLabels[key]}`);
  }
  $('downloadGeoJSON').addEventListener('click', () => exportLayer($('exportLayer').value));

  function openAttributeTable(key) {
    const layer = tableLayers[key]; const features = layer.getSource().getFeatures();
    const body = $('attributeTableBody'); const head = $('attributeTableHead');
    body.innerHTML = ''; head.innerHTML = '';
    const keys = [...new Set(features.flatMap(f => Object.keys(f.getProperties()).filter(k => k !== 'geometry')))];
    const visibleKeys = keys.slice(0, 8);
    const trh = document.createElement('tr');
    ['№', ...visibleKeys].forEach(k => { const th = document.createElement('th'); th.textContent = k; trh.appendChild(th); });
    head.appendChild(trh);
    features.slice(0, 250).forEach((feature, i) => {
      const tr = document.createElement('tr');
      const number = document.createElement('td'); number.textContent = String(i + 1); tr.appendChild(number);
      visibleKeys.forEach(k => { const td = document.createElement('td'); const value = feature.get(k); td.textContent = value === null || value === undefined ? '' : String(value); tr.appendChild(td); });
      tr.addEventListener('click', () => {
        const extent = feature.getGeometry().getExtent();
        map.getView().fit(extent, { padding: [100, 100, 100, 100], maxZoom: 16, duration: 350 });
      });
      body.appendChild(tr);
    });
    $('attributeModalTitle').textContent = `${tableLabels[key]} — таблица атрибутов`;
    $('attributeTableCount').textContent = `Объектов: ${features.length}. Показано: ${Math.min(features.length, 250)}. Щёлкните строку, чтобы приблизить объект.`;
    $('attributeModal').classList.add('visible');
  }
  $('showAttributeTable').addEventListener('click', () => openAttributeTable($('tableLayer').value));
  $('attributeModalClose').addEventListener('click', () => $('attributeModal').classList.remove('visible'));
  $('attributeModal').addEventListener('click', e => { if (e.target === $('attributeModal')) $('attributeModal').classList.remove('visible'); });
  $('zoomDistrict').addEventListener('click', () => fitDistrict());
  $('zoomUav').addEventListener('click', () => setRasterLayer('uav', true));
  $('openCopernicus').addEventListener('click', () => window.open(COPERNICUS_URL, '_blank', 'noopener'));
  $('zoomAll').addEventListener('click', () => {
    const ext = polygons.getSource().getExtent();
    if (ext.every(Number.isFinite)) map.getView().fit(ext, { padding: [70,70,70,70], maxZoom: 12, duration: 500 });
  });
  $('panelToggle').addEventListener('click', () => {
    $('controlPanel').classList.toggle('collapsed'); setTimeout(() => map.updateSize(), 280);
  });
  function fitDistrict() {
    const ext = district.getSource().getExtent();
    if (ext.every(Number.isFinite)) {
      const padding = window.innerWidth < 650 ? [55,20,55,20] : [60,60,65,360];
      map.getView().fit(ext, { padding, maxZoom: 12, duration: 550 });
    }
  }

  // Report errors from external services without blocking the local vector data.
  [uav, landsat2010, landsatCurrent, sentinel, srtm, googleHybrid, satellite].forEach(layer => {
    const source = layer.getSource();
    if (source && source.on) {
      source.on('tileloaderror', () => updateStatus(`Внешний источник временно не отвечает: ${layer.get('title')}`));
      source.on('imageloaderror', () => updateStatus(`Внешний источник временно не отвечает: ${layer.get('title')}`));
    }
  });

  const localFiles = [
    ['data/geology_polygons.geojson', polygons],
    ['data/geology_lines.geojson', lines],
    ['data/geology_points.geojson', points],
    ['data/askinsky_district.geojson', district]
  ];
  Promise.all(localFiles.map(([url, layer]) => loadLayerFile(url, layer)))
    .then(() => {
      $('loading').classList.add('hidden');
      fitDistrict();
      updateStatus(`Локальные данные загружены: ${polygons.getSource().getFeatures().length} полигонов, ${lines.getSource().getFeatures().length} линий, ${points.getSource().getFeatures().length} опорных точек`);
      map.updateSize();
    })
    .catch(err => {
      $('loading').innerHTML = `<strong>Ошибка загрузки локальных данных</strong><br>${escapeHtml(err.message)}<br><small>Проверьте папку data/ и запуск через Live Server.</small>`;
      console.error(err); updateStatus('Ошибка загрузки GeoJSON');
    });
})();
