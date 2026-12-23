(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const state = {
    labels: true,
    filter: 'all',
    activeLayer: 'uav'
  };

  // Exact final fill shades sampled from images/geology_preview.png.
  // Render at full opacity so every fill pixel keeps the same PNG colour on any basemap.
  const colors = {
    N: '#F6F3D3', P1ar: '#F6D4B4', P1k: '#F5E2CF',
    P2u: '#F5E9DA', Q: '#ECE8D7', NULL: '#F4F6F7'
  };
  const RASTER_EXTENT = [
    5831354.170386, 6997834.403739, 6754454.170386, 7719934.403739
  ];
  // Initial placement of the second independent teaching-vector set. This is NOT a UAV footprint;
  // the web map moves these vectors to the exact HOT STAC scene only after a real item is returned.
  const UAV_SAMPLE_REFERENCE_LONLAT = [53.18912, 56.44161];
  // The only UAV dataset retained in the project: Aksakshur, north field 01.
  // Its catalogue card confirms UAV, 2025-06-07, DJI Mini 3 Pro, 5 cm/px, CC BY 4.0.
  // Coordinates below are a navigation point only; they are NOT an exact image footprint.
  const UAV_FALLBACK_SITE = {
    title: 'Aksakshur, north field 01', lon: 53.18912, lat: 56.44161,
    date: '2025-06-07', sensor: 'DJI Mini 3 Pro', gsd: '5 см/пикс.', license: 'CC BY 4.0',
    metadataUrl: 'https://orionterrametrics.com/data/russian-federation/imagery-land-cover/aksakshur-north-field-01-97e0'
  };
  let usingUavFallbackSite = false;
  const ASKINSKY_CENTER_LONLAT = [56.7664440175, 56.1195919737];
  const ASKINSKY_CENTER = ol.proj.fromLonLat(ASKINSKY_CENTER_LONLAT);
  const ASKINSKY_BBOX = [56.1334402, 55.8790824, 57.584855, 56.4053723];
  // Copernicus Browser links follow the teacher's URL structure; coordinates are replaced with our study area
  // or with the interior point of the exact HOT UAV footprint when a STAC scene has been selected.
  const COPERNICUS_URL = 'https://browser.dataspace.copernicus.eu/?zoom=11&lat=56.119592&lng=56.766444&demSource3D=%22MAPZEN%22&cloudCoverage=30&dateMode=SINGLE&datasetId=S2_L2A_CDAS&layerId=1_TRUE_COLOR&panel=layers';
  const HOT_STAC_SEARCH_URL = 'https://api.imagery.hotosm.org/stac/search';
  const HOT_STAC_ROOT_URL = 'https://api.imagery.hotosm.org/stac';
  const HOT_TILER_URL = 'https://tiles.imagery.hotosm.org/raster';
  const HOT_SEARCH_PAGE_SIZE = 100;
  const HOT_SEARCH_MAX_PAGES = 60;
  // Only one UAV dataset is allowed in this project: Aksakshur, north field 01.
  const UAV_SEARCH_MARGIN_LON = 0.06;
  const UAV_SEARCH_MARGIN_LAT = 0.04;
  let selectedAksakshurUav = null;
  let hotUavSearchPromise = null;
  let uavSampleVectorsLoaded = false;
  let pendingUavSampleTarget = null;
  let currentUavSampleCenter = ol.proj.fromLonLat(UAV_SAMPLE_REFERENCE_LONLAT);

  const popup = $('popup');
  const popupOverlay = new ol.Overlay({
    element: popup,
    autoPan: { animation: { duration: 220 } },
    positioning: 'bottom-center',
    offset: [0, -12]
  });

  // Basemaps: the original QGIS project used Google Satellite Hybrid; OSM and Esri are alternatives.
  const osm = new ol.layer.Tile({
    source: new ol.source.OSM(), visible: false, title: 'OpenStreetMap'
  });
  const googleHybrid = new ol.layer.Tile({
    source: new ol.source.XYZ({
      url: 'https://mt1.google.com/vt/lyrs=y&x={x}&y={y}&z={z}',
      attributions: 'Map data © Google', maxZoom: 20
    }), visible: true, title: 'Google Satellite Hybrid'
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
    }), visible: false, opacity: 1, title: 'Геологический растр img042_modified'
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

  // HOT / OpenAerialMap raster. The app searches STAC for UAV items near the Askin district.
  // If an item with geometry is found, the layer switches to its per-item TiTiler endpoint.
  // HOT global XYZ is a coverage grid only at z0–13, then serves real OAM imagery at z14+.
  // maxZoom MUST remain >=14; the old maxZoom:13 was the direct reason the image did not open.
  // This fallback mosaic is not claimed to be one UAV image; an exact UAV item replaces it when STAC resolves.
  function makeHotGlobalSource() {
    return new ol.source.XYZ({
      url: 'https://global.imagery.hotosm.org/{z}/{x}/{y}.png',
      attributions: 'OpenAerialMap / HOT · z0–13: coverage grid; z14+: imagery mosaic. Exact UAV layer requires an individual STAC item.',
      minZoom: 0, maxZoom: 22, transition: 0, crossOrigin: 'anonymous'
    });
  }
  const uav = new ol.layer.Tile({
    className: 'raster-render-layer', source: makeHotGlobalSource(),
    visible: false, opacity: 1, title: 'HOT / OpenAerialMap — global mosaic (real imagery at z14+)'
  });

  function rgba(hex, alpha) {
    const h = hex.replace('#', '');
    const n = parseInt(h, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, alpha))})`;
  }

  // PNG-matched fill is opaque; keep the original QGIS outline colour and outline alpha.
  const QGIS_OUTLINE = '#232323';
  const QGIS_OUTLINE_ALPHA = 0.355; // original QGIS outline alpha
  const QGIS_OUTLINE_WIDTH_PX = 0.98; // 0.26 mm at 96 dpi
  function polygonStyle(feature) {
    const code = String(feature.get('tip') ?? feature.get('class') ?? 'NULL');
    if (state.filter !== 'all' && state.filter !== code) return null;
    const fill = colors[code] || colors.NULL;
    const style = new ol.style.Style({
      fill: new ol.style.Fill({ color: fill }),
      stroke: new ol.style.Stroke({ color: rgba(QGIS_OUTLINE, QGIS_OUTLINE_ALPHA), width: QGIS_OUTLINE_WIDTH_PX })
    });
    if (state.labels) {
      style.setText(new ol.style.Text({
        text: code, font: 'bold 12px Roboto, Arial',
        fill: new ol.style.Fill({ color: '#202a32' }),
        stroke: new ol.style.Stroke({ color: 'rgba(255,255,255,.92)', width: 3 }),
        overflow: true
      }));
    }
    return style;
  }

  function samplePointStyle(feature) {
    const code = String(feature.get('object_id') || '');
    const styles = [new ol.style.Style({
      image: new ol.style.Circle({
        radius: 6.5,
        fill: new ol.style.Fill({ color: '#F3B33D' }),
        stroke: new ol.style.Stroke({ color: '#172D3A', width: 1.6 })
      })
    })];
    if (state.labels && code) styles.push(new ol.style.Style({
      text: new ol.style.Text({ text: code, font: 'bold 10px Roboto, Arial', offsetY: 14,
        fill: new ol.style.Fill({ color: '#142532' }), stroke: new ol.style.Stroke({ color: '#fff', width: 3 }) })
    }));
    return styles;
  }
  function sampleLineStyle() {
    return new ol.style.Style({ stroke: new ol.style.Stroke({ color: '#13A6B4', width: 3, lineDash: [8, 4] }) });
  }
  function samplePolygonStyle() {
    return new ol.style.Style({
      fill: new ol.style.Fill({ color: 'rgba(242,169,59,0.28)' }),
      stroke: new ol.style.Stroke({ color: '#A85D12', width: 2.2 })
    });
  }

  // Original geological polygons remain a dedicated, independently styled geology layer.
  const geologyPolygons = new ol.layer.Vector({
    source: new ol.source.Vector(), visible: true, title: 'Геологические полигоны (исходный слой)', style: polygonStyle
  });
  // Independent educational/example layers. They are NOT derived from geological polygons.
  const samplePoints = new ol.layer.Vector({
    source: new ol.source.Vector(), visible: false, title: 'Точки — независимый учебный слой', style: samplePointStyle
  });
  const sampleLines = new ol.layer.Vector({
    source: new ol.source.Vector(), visible: false, title: 'Линии — независимый учебный слой', style: sampleLineStyle
  });
  const samplePolygons = new ol.layer.Vector({
    source: new ol.source.Vector(), visible: false, title: 'Полигоны — независимый учебный слой', style: samplePolygonStyle
  });
  const district = new ol.layer.Vector({
    source: new ol.source.Vector(), visible: true, title: 'Граница Аскинского района',
    style: new ol.style.Style({
      stroke: new ol.style.Stroke({ color: '#e65f79', width: 2.5 }),
      fill: new ol.style.Fill({ color: 'rgba(0,0,0,0)' })
    })
  });

  // The exact HOT footprint and centre are added only after a real STAC item with geometry is returned.
  const uavNavigationSource = new ol.source.Vector();
  const uavNavigationLayer = new ol.layer.Vector({
    source: uavNavigationSource, visible: false, title: 'Точный footprint подтверждённой HOT UAV-сцены (добавляется из STAC)',
    style: new ol.style.Style({
      fill: new ol.style.Fill({ color: 'rgba(231,72,72,0.045)' }),
      stroke: new ol.style.Stroke({ color: '#E74848', width: 2.2, lineDash: [9, 6] })
    })
  });

  const uavMarkerSource = new ol.source.Vector();
  const uavMarkerLayer = new ol.layer.Vector({
    source: uavMarkerSource, visible: false, title: 'Центр выбранной съёмки БПЛА из HOT / OpenAerialMap',
    style: feature => new ol.style.Style({
      image: new ol.style.Circle({ radius: 8, fill: new ol.style.Fill({ color: '#E74848' }), stroke: new ol.style.Stroke({ color: '#FFFFFF', width: 3 }) }),
      text: new ol.style.Text({ text: String(feature.get('label') || 'БПЛА').slice(0, 42), font: 'bold 12px Roboto, Arial', offsetY: -19, fill: new ol.style.Fill({ color: '#A91E1E' }), stroke: new ol.style.Stroke({ color: '#fff', width: 3 }) })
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
    layers: [osm, googleHybrid, satellite, geologyRaster, srtm, landsat2010, landsatCurrent, sentinel, uav, uavNavigationLayer, district, geologyPolygons, samplePolygons, sampleLines, samplePoints, uavMarkerLayer, measureLayer, drawingLayer],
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
  function refreshStyles() { geologyPolygons.setStyle(polygonStyle); samplePoints.setStyle(samplePointStyle); }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
  // The three independent demo vector layers keep their relative layout when the selected UAV area changes.
  // Their source features are separate from geology; the AKS-* set is moved only after a HOT STAC scene is verified.
  function relocateUavSampleVectors(lon, lat, sceneTitle) {
    if (!uavSampleVectorsLoaded) {
      pendingUavSampleTarget = { lon, lat, sceneTitle };
      return;
    }
    const targetCenter = ol.proj.fromLonLat([lon, lat]);
    const dx = targetCenter[0] - currentUavSampleCenter[0];
    const dy = targetCenter[1] - currentUavSampleCenter[1];
    [samplePoints, sampleLines, samplePolygons].forEach(layer => {
      layer.getSource().getFeatures().forEach(feature => {
        const region = String(feature.get('region') || '');
        const objectId = String(feature.get('object_id') || '');
        // AKS-* features are the second independent training set; move only these, never Askino features.
        if (!objectId.startsWith('AKS-') && !region.includes('выбранной съёмки БПЛА')) return;
        const geometry = feature.getGeometry();
        if (geometry) geometry.translate(dx, dy);
        feature.set('region', `Рабочая область выбранной съёмки БПЛА: ${sceneTitle}`);
        feature.set('data_status', 'Условный независимый учебный объект в рабочей области выбранной UAV-сцены; не является полевым наблюдением, геологическим объектом или частью самой БПЛА-съёмки.');
      });
      layer.getSource().changed();
    });
    currentUavSampleCenter = targetCenter;
    pendingUavSampleTarget = null;
  }
  // HOT / OpenAerialMap is queried directly instead of guessing an image ID or drawing a fake footprint.
  function itemBbox(item) {
    if (Array.isArray(item?.bbox) && item.bbox.length >= 4) return item.bbox.slice(0, 4).map(Number);
    if (!item?.geometry) return null;
    const coords = [];
    const visit = value => {
      if (Array.isArray(value) && value.length >= 2 && Number.isFinite(Number(value[0])) && Number.isFinite(Number(value[1]))) coords.push([Number(value[0]), Number(value[1])]);
      else if (Array.isArray(value)) value.forEach(visit);
    };
    visit(item.geometry.coordinates);
    if (!coords.length) return null;
    return [Math.min(...coords.map(p => p[0])), Math.min(...coords.map(p => p[1])), Math.max(...coords.map(p => p[0])), Math.max(...coords.map(p => p[1]))];
  }
  function bboxGapKm(a, b) {
    if (!a || !b) return Number.POSITIVE_INFINITY;
    const dx = a[2] < b[0] ? b[0] - a[2] : (a[0] > b[2] ? a[0] - b[2] : 0);
    const dy = a[3] < b[1] ? b[1] - a[3] : (a[1] > b[3] ? a[1] - b[3] : 0);
    const midLat = ((a[1] + a[3]) / 2 + (b[1] + b[3]) / 2) / 2;
    const xKm = dx * 111.32 * Math.cos(midLat * Math.PI / 180);
    const yKm = dy * 110.574;
    return Math.hypot(xKm, yKm);
  }
  function isSelectedAksakshurItem(item) {
    const props = item?.properties || {};
    const searchable = [
      item?.id, props.title, props.name, props.description,
      props['oam:name'], props['oam:description'], props.provider, props.publisher
    ].filter(Boolean).join(' ').toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
    // Strict metadata match: do not show any other UAV record, even if it is geographically closer.
    return searchable.includes('aksakshur') && /north\s+field\s*0?1/.test(searchable);
  }
  function isLocalUavFootprint(item) {
    const b = itemBbox(item);
    if (!b || b.some(v => !Number.isFinite(v))) return false;
    // Reject country-/continent-scale footprints mislabeled as UAV. A real drone orthomosaic is local.
    // Five degrees is deliberately generous (hundreds of kilometres) but excludes national boundary geometries.
    return Math.abs(b[2] - b[0]) <= 5 && Math.abs(b[3] - b[1]) <= 5;
  }
  async function fetchHotSearchPage(request) {
    const init = { method: request.method || 'GET', headers: { Accept: 'application/geo+json, application/json' } };
    if (init.method === 'POST') {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(request.body || {});
    }
    const response = await fetch(request.url, { ...init, mode: 'cors', cache: 'no-store' });
    if (!response.ok) {
      let detail = '';
      try { detail = (await response.text()).slice(0, 180); } catch (_) {}
      throw new Error(`HOT STAC API: HTTP ${response.status}${detail ? ` — ${detail}` : ''}`);
    }
    return response.json();
  }
  async function fetchHotUavForBbox(bbox) {
    // Use the documented STAC GET search first. Avoid the previous CQL2 POST payload:
    // it used a non-standard {literal:"uav"} node, could return an empty result without throwing,
    // and prevented the fallback query from ever being attempted.
    const params = new URLSearchParams({
      collections: 'openaerialmap', bbox: bbox.join(','), limit: String(HOT_SEARCH_PAGE_SIZE)
    });
    const collect = async firstRequest => {
      let page = await fetchHotSearchPage(firstRequest);
      const all = [];
      const seen = new Set();
      let pages = 0;
      let possiblyTruncated = false;
      while (page) {
        pages++;
        const features = page.features || page.items || [];
        for (const item of features) {
          if (!item?.id || !item.geometry || seen.has(item.id)) continue;
          seen.add(item.id);
          if (item.collection && item.collection !== 'openaerialmap') continue;
          const platform = String(item.properties?.['oam:platform_type'] || '').toLowerCase();
          if (platform === 'uav' && isLocalUavFootprint(item) && isSelectedAksakshurItem(item)) all.push(item);
        }
        const next = (page.links || []).find(link => link.rel === 'next' && link.href);
        if (!next) break;
        if (pages >= HOT_SEARCH_MAX_PAGES) { possiblyTruncated = true; break; }
        page = await fetchHotSearchPage({
          url: new URL(next.href, HOT_STAC_ROOT_URL).href,
          method: String(next.method || 'GET').toUpperCase(), body: next.body || {}
        });
      }
      return { items: all, pages, possiblyTruncated };
    };
    const getRequest = { url: `${HOT_STAC_SEARCH_URL}?${params.toString()}`, method: 'GET' };
    try {
      const all = await collect(getRequest);
      if (all.items.length || all.possiblyTruncated) return all;
    } catch (getError) {
      // Retry with the STAC query extension. This is optional; the unfiltered GET remains the fallback.
      try {
        const queryParams = new URLSearchParams(params);
        queryParams.set('query', JSON.stringify({ 'oam:platform_type': { eq: 'uav' } }));
        const queried = await collect({ url: `${HOT_STAC_SEARCH_URL}?${queryParams.toString()}`, method: 'GET' });
        if (queried.items.length || queried.possiblyTruncated) return queried;
      } catch (queryError) {
        throw new Error(`HOT STAC GET не удался: ${getError.message}; query fallback: ${queryError.message}`);
      }
    }
    return { items: [], pages: 0, possiblyTruncated: false };
  }
  async function searchSelectedAksakshurUav() {
    // Search only the small area around the one retained catalogue record.
    // No nearest-scene ranking around Askino and no substitution with other UAV scenes.
    const lon = UAV_FALLBACK_SITE.lon;
    const lat = UAV_FALLBACK_SITE.lat;
    const bbox = [
      lon - UAV_SEARCH_MARGIN_LON,
      lat - UAV_SEARCH_MARGIN_LAT,
      lon + UAV_SEARCH_MARGIN_LON,
      lat + UAV_SEARCH_MARGIN_LAT
    ];
    updateStatus(`HOT / OpenAerialMap: проверяется только «${UAV_FALLBACK_SITE.title}»…`);
    const result = await fetchHotUavForBbox(bbox);
    const exactItems = result.items.filter(isSelectedAksakshurItem);
    if (!exactItems.length) return null;
    const targetBbox = [lon - 0.001, lat - 0.001, lon + 0.001, lat + 0.001];
    exactItems.sort((a, b) => bboxGapKm(itemBbox(a), targetBbox) - bboxGapKm(itemBbox(b), targetBbox));
    const item = exactItems[0];
    return {
      item,
      distance: bboxGapKm(itemBbox(item), ASKINSKY_BBOX),
      searchRadiusDegrees: null,
      pageCount: result.pages,
      exhaustiveWithinSearch: !result.possiblyTruncated,
      selectedDatasetOnly: true
    };
  }
  function applyHotUavItem(result) {
    usingUavFallbackSite = false;
    if ($('uavLayerLabel')) $('uavLayerLabel').textContent = 'БПЛА — Aksakshur, north field 01';
    const item = result.item;
    if (!item?.id || !item.geometry) throw new Error('В записи HOT отсутствует ID или геометрия STAC.');
    const props = item.properties || {};
    const title = UAV_FALLBACK_SITE.title;
    const tileUrl = `${HOT_TILER_URL}/collections/openaerialmap/items/${encodeURIComponent(item.id)}/tiles/WebMercatorQuad/{z}/{x}/{y}?assets=visual&nodata=0`;
    const sceneSource = new ol.source.XYZ({
      url: tileUrl, minZoom: 0, maxZoom: 22, transition: 0, crossOrigin: 'anonymous',
      attributions: `OpenAerialMap / HOT · ${title} · STAC item ${item.id} · ${props.license || 'лицензия по карточке набора'}`
    });
    let sceneTileErrorHandled = false;
    sceneSource.on('tileloaderror', () => {
      if (sceneTileErrorHandled) return;
      sceneTileErrorHandled = true;
      applyHotUavFallbackSite(`индивидуальный TiTiler-тайл STAC item ${item.id} не загрузился`);
      updateStatus(`HOT STAC нашёл выбранный набор «${title}», но его индивидуальный тайл не загрузился; включена мозаика HOT в районе Аксакшура. Другие UAV-сцены не выбираются.`);
    });
    uav.setSource(sceneSource);
    uav.setVisible(true);
    sentinel.setVisible(true);
    uavNavigationLayer.setVisible(true);
    uavMarkerLayer.setVisible(true);
    uav.set('title', `БПЛА — ${title} (HOT / OpenAerialMap, STAC ${item.id})`);
    uavNavigationSource.clear();
    uavMarkerSource.clear();
    const geojsonFeature = { type: 'Feature', id: item.id, properties: { ...props, name: title, stac_id: item.id, catalog_source: 'HOT / OpenAerialMap STAC' }, geometry: item.geometry };
    const footprint = new ol.format.GeoJSON().readFeature(geojsonFeature, { dataProjection: 'EPSG:4326', featureProjection: 'EPSG:3857' });
    uavNavigationSource.addFeature(footprint);
    const extent = footprint.getGeometry().getExtent();
    const center = ol.extent.getCenter(extent);
    let targetInside = center;
    const geom = footprint.getGeometry();
    if (geom && typeof geom.getInteriorPoint === 'function') targetInside = geom.getInteriorPoint().getCoordinates();
    else if (geom && typeof geom.getInteriorPoints === 'function') {
      const interiorPoints = geom.getInteriorPoints().getCoordinates();
      if (interiorPoints.length) targetInside = interiorPoints[0];
    }
    const targetLonLat = ol.proj.toLonLat(targetInside);
    relocateUavSampleVectors(targetLonLat[0], targetLonLat[1], title);
    const label = `БПЛА · ${title}`;
    const marker = new ol.Feature({ geometry: new ol.geom.Point(targetInside), label, name: title, stac_id: item.id, ...props });
    uavMarkerSource.addFeature(marker);
    uavNavigationLayer.set('title', `Точный footprint съёмки HOT / OpenAerialMap: ${title}`);
    uavMarkerLayer.set('title', `Центр footprint съёмки HOT / OpenAerialMap: ${title}`);
    const date = props.datetime || props.start_datetime || UAV_FALLBACK_SITE.date;
    const gsd = Number.isFinite(Number(props.gsd)) ? `${(Number(props.gsd) * 100).toFixed(1)} см/пикс.` : UAV_FALLBACK_SITE.gsd;
    const platform = props['oam:platform_type'] || 'uav';
    const sensor = Array.isArray(props.instruments) ? props.instruments.join(', ') : (props.instruments || UAV_FALLBACK_SITE.sensor);
    const license = props.license || UAV_FALLBACK_SITE.license;
    const dist = result.distance.toFixed(1);
    const certainty = result.exhaustiveWithinSearch ? 'совпадение точного названия выбранного набора' : 'совпадение найдено в частичной выдаче каталога';
    $('uavContextTitle').textContent = title;
    $('uavContextDetails').textContent = `HOT / OpenAerialMap · ${date} · ${platform.toUpperCase()} · ${sensor} · ${gsd} · ${license}. Расстояние между bbox съёмки и bbox Аскинского района: ≈${dist} км (${certainty}). На карте показана геометрия footprint из STAC; независимые учебные точки, линии и полигоны перенесены к этой области.`;
    const itemLink = $('uavItemLink');
    if (itemLink) { itemLink.href = `https://api.imagery.hotosm.org/stac/collections/openaerialmap/items/${encodeURIComponent(item.id)}`; itemLink.textContent = `Открыть выбранную запись STAC (${item.id})`; itemLink.hidden = false; }
    $('uavContextBadge').hidden = false;
    if (uav.getVisible()) {
      const view = map.getView();
      view.fit(extent, { padding: window.innerWidth < 650 ? [70, 24, 80, 24] : [80, 80, 90, 400], maxZoom: 19, duration: 650 });
    }
    updateStatus(`HOT / OpenAerialMap: подключена единственная выбранная съёмка «${title}» (${dist} км от bbox района); индивидуальные тайлы и footprint STAC подключены.`);
  }
  function applyHotUavFallbackSite(reason) {
    // Fixed fallback for the only retained UAV dataset: Aksakshur, north field 01.
    // If the exact item is unavailable, show the HOT global mosaic at z14+ over this same site.
    // Do NOT invent a footprint or call the mixed mosaic a single UAV orthomosaic.
    usingUavFallbackSite = true;
    if ($('uavLayerLabel')) $('uavLayerLabel').textContent = 'БПЛА — Aksakshur, north field 01 (HOT)';
    uav.setSource(makeHotGlobalSource());
    uav.set('title', `HOT / OpenAerialMap — район записи UAV «${UAV_FALLBACK_SITE.title}» (глобальная мозаика)`);
    uavNavigationSource.clear();
    uavMarkerSource.clear();
    uavNavigationLayer.setVisible(false);
    uavMarkerLayer.setVisible(true);
    const point = ol.proj.fromLonLat([UAV_FALLBACK_SITE.lon, UAV_FALLBACK_SITE.lat]);
    uavMarkerSource.addFeature(new ol.Feature({
      geometry: new ol.geom.Point(point),
      label: 'БПЛА · Aksakshur, north field 01', name: UAV_FALLBACK_SITE.title,
      platform: 'UAV', capture_date: UAV_FALLBACK_SITE.date,
      sensor: UAV_FALLBACK_SITE.sensor, gsd: UAV_FALLBACK_SITE.gsd,
      note: 'Ориентировочная точка каталожной записи; не точный контур снимка.'
    }));
    relocateUavSampleVectors(UAV_FALLBACK_SITE.lon, UAV_FALLBACK_SITE.lat, UAV_FALLBACK_SITE.title);
    sentinel.setVisible(true);
    uav.setVisible(true);
    const view = map.getView();
    view.animate({ center: point, zoom: 17, duration: 650 });
    $('uavContextTitle').textContent = `БПЛА: ${UAV_FALLBACK_SITE.title}`;
    $('uavContextDetails').textContent = `Единственная выбранная запись OpenAerialMap: ${UAV_FALLBACK_SITE.title} · UAV · ${UAV_FALLBACK_SITE.date} · ${UAV_FALLBACK_SITE.sensor} · ${UAV_FALLBACK_SITE.gsd} · ${UAV_FALLBACK_SITE.license}. Навигация ведёт к ориентировочной точке Аксакшура (примерно 224 км от центра Аскинского района). Точный STAC item не получен (${reason}); поэтому включена общая мозаика HOT в этой же области, а красная точка обозначает ориентир, не точный footprint. Никакие другие UAV-сцены не используются.`;
    const itemLink = $('uavItemLink');
    if (itemLink) {
      itemLink.href = UAV_FALLBACK_SITE.metadataUrl;
      itemLink.textContent = 'Карточка каталожной UAV-съёмки Aksakshur';
      itemLink.hidden = false;
    }
    $('uavContextBadge').hidden = false;
    updateStatus('Открыта единственная выбранная UAV-область: Aksakshur, north field 01. При отсутствии exact STAC item показывается мозаика HOT в этом же месте; другие сцены не выбираются.');
  }
  async function resolveSelectedAksakshurUav() {
    if (selectedAksakshurUav) {
      if (uav.getVisible()) applyHotUavItem(selectedAksakshurUav);
      return;
    }
    if (hotUavSearchPromise) return hotUavSearchPromise;
    hotUavSearchPromise = (async () => {
      try {
        const result = await searchSelectedAksakshurUav();
        if (!result) throw new Error(`В STAC не найдено точное совпадение «${UAV_FALLBACK_SITE.title}»; другие UAV-записи намеренно исключены.`);
        selectedAksakshurUav = result;
        if (uav.getVisible()) applyHotUavItem(result);
        } catch (error) {
        // If the user already switched the layer off, do not reactivate it when the async request finishes.
        // Otherwise use the HOT mosaic at the one selected Aksakshur site; never substitute another UAV scene.
        if (uav.getVisible()) {
          applyHotUavFallbackSite(error.message);
          syncQuickRasterControls();
        } else {
          updateStatus(`HOT STAC поиск завершился без показа слоя: ${error.message}`);
        }
        hotUavSearchPromise = null;
      }
    })();
    return hotUavSearchPromise;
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
    sampleLines, samplePoints, samplePolygons,
    raster: geologyRaster, district, uav, landsat2010, landsatCurrent, sentinel, srtm,
    drawings: drawingLayer
  };
  const vectorToggleMap = {
    toggleGeologyPolygons: geologyPolygons,
    toggleSampleLines: sampleLines,
    toggleSamplePoints: samplePoints,
    toggleSamplePolygons: samplePolygons,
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
    // Sentinel-2 is the required satellite underlay for the UAV scene. Do not leave UAV displayed alone.
    if (key === 'sentinel' && !visible && uav.getVisible()) {
      uav.setVisible(false);
      sentinel.setVisible(false);
      uavNavigationLayer.setVisible(false);
      uavMarkerLayer.setVisible(false);
      syncQuickRasterControls();
      const contextBadge = $('uavContextBadge');
      if (contextBadge) contextBadge.hidden = true;
      if (moveToLayer) fitDistrict();
      updateStatus('Слой БПЛА и его обязательный спутниковый фон Sentinel-2 выключены вместе.');
      return;
    }
    if (visible) {
      Object.entries(rasterLayers).forEach(([otherKey, layer]) => layer.setVisible(false));
      if (key === 'uav') {
        // Sentinel-2 underlay plus HOT global mosaic; z14+ is real imagery, not the low-zoom grid.
        sentinel.setVisible(true);
        uav.setVisible(true);
        uavNavigationLayer.setVisible(false);
        uavMarkerLayer.setVisible(false);
      } else {
        rasterLayers[key].setVisible(true);
        uavMarkerLayer.setVisible(false);
        uavNavigationLayer.setVisible(false);
      }
    } else {
      rasterLayers[key].setVisible(false);
      if (key === 'uav') {
        sentinel.setVisible(false);
        uavMarkerLayer.setVisible(false);
        uavNavigationLayer.setVisible(false);
      }
    }
    syncQuickRasterControls();
    const badge = $('uavContextBadge');
    if (badge) badge.hidden = !(key === 'uav' && visible);
    if (moveToLayer && key === 'uav' && visible) {
      // Immediately navigate to the one selected Aksakshur area while its exact STAC item is resolved.
      applyHotUavFallbackSite('выполняется поиск точного STAC item');
      $('uavContextTitle').textContent = `Проверяется единственная запись: ${UAV_FALLBACK_SITE.title}`;
      updateStatus(`HOT / OpenAerialMap: проверяется только «${UAV_FALLBACK_SITE.title}». Другие UAV-записи исключены.`);
      void resolveSelectedAksakshurUav();
    } else if (moveToLayer && key === 'uav' && !visible) {
      if (district.getSource().getFeatures().length) fitDistrict();
    } else if (moveToLayer && visible && key !== 'uav') {
      uavMarkerLayer.setVisible(false);
      uavNavigationLayer.setVisible(false);
    }
    if (!(key === 'uav' && visible)) {
      updateStatus(visible ? `Растровый слой включён: ${rasterLayers[key].get('title')}` : `Растровый слой выключен: ${rasterLayers[key].get('title')}`);
    }
  }
  document.querySelectorAll('[data-raster-key]').forEach(button => button.addEventListener('click', () => {
    const key = button.dataset.rasterKey;
    setRasterLayer(key, !rasterLayers[key].getVisible());
  }));
  Object.entries(rasterCheckboxes).forEach(([key, id]) => {
    $(id).addEventListener('change', e => setRasterLayer(key, e.target.checked));
  });

  // Quick vector controls operate only the three independent sample layers, not the geology layer.
  const vectorLayers = { points: samplePoints, lines: sampleLines, polygons: samplePolygons };
  const vectorCheckboxes = { points: 'toggleSamplePoints', lines: 'toggleSampleLines', polygons: 'toggleSamplePolygons' };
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
    updateStatus(`${key === 'points' ? 'Точечный' : key === 'lines' ? 'Линейный' : 'Площадной'} независимый слой ${vectorLayers[key].getVisible() ? 'включён' : 'выключен'}`);
  }));
  $('clearQuickVectors').addEventListener('click', () => {
    Object.values(vectorLayers).forEach(layer => layer.setVisible(false));
    syncQuickVectorControls();
    updateStatus('Независимые точки, линии и полигоны скрыты. Геологические слои не затронуты.');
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
    [geologyPolygons, samplePoints, sampleLines, samplePolygons, district].forEach(layer => layer.setVisible(true));
    ['toggleGeologyPolygons','toggleSampleLines','toggleSamplePoints','toggleSamplePolygons','toggleDistrict'].forEach(id => $(id).checked = true);
    syncQuickVectorControls();
    updateStatus('Включены геологический полигональный слой, граница района и три независимых учебных векторных слоя');
  });
  $('showLabels').addEventListener('change', e => { state.labels = e.target.checked; refreshStyles(); });
  $('typeFilter').addEventListener('change', e => {
    state.filter = e.target.value; refreshStyles();
    updateStatus(`Фильтр геологических контуров: ${state.filter === 'all' ? 'все индексы' : state.filter}`);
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
  const tableLayers = { geologyPolygons, sampleLines, samplePoints, samplePolygons, district, drawings: drawingLayer };
  const tableLabels = {
    geologyPolygons: 'Геологические полигоны', sampleLines: 'Независимые учебные линии',
    samplePoints: 'Независимые учебные точки', samplePolygons: 'Независимые учебные полигоны',
    district: 'Граница Аскинского района', drawings: 'Пользовательские объекты'
  };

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
    selectInteraction = new ol.interaction.Select({ layers: [geologyPolygons, sampleLines, samplePoints, samplePolygons, district, drawingLayer], hitTolerance: 6 });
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
  $('zoomDistrict').addEventListener('click', () => {
    if (uav.getVisible()) setRasterLayer('uav', false, false);
    else { uavMarkerLayer.setVisible(false); uavNavigationLayer.setVisible(false); if ($('uavContextBadge')) $('uavContextBadge').hidden = true; }
    fitDistrict();
  });
  $('zoomUav').addEventListener('click', () => setRasterLayer('uav', true));
  if ($('zoomUavMap')) $('zoomUavMap').addEventListener('click', () => setRasterLayer('uav', true));
  $('openCopernicus').addEventListener('click', () => window.open(COPERNICUS_URL, '_blank', 'noopener'));
  $('openCopernicusUav').addEventListener('click', () => {
    const openForSelectedArea = () => {
      const b = selectedAksakshurUav ? itemBbox(selectedAksakshurUav.item) : null;
      let target = selectedAksakshurUav
        ? [ASKINSKY_CENTER_LONLAT[1], ASKINSKY_CENTER_LONLAT[0]]
        : [UAV_FALLBACK_SITE.lat, UAV_FALLBACK_SITE.lon];
      if (b) {
        const selectedGeom = new ol.format.GeoJSON().readGeometry(selectedAksakshurUav.item.geometry, { dataProjection: 'EPSG:4326', featureProjection: 'EPSG:4326' });
        let point = null;
        if (selectedGeom && typeof selectedGeom.getInteriorPoint === 'function') point = selectedGeom.getInteriorPoint().getCoordinates();
        else if (selectedGeom && typeof selectedGeom.getInteriorPoints === 'function') point = selectedGeom.getInteriorPoints().getCoordinates()[0] || null;
        target = point ? [point[1], point[0]] : [(b[1] + b[3]) / 2, (b[0] + b[2]) / 2];
      }
      const url = `https://browser.dataspace.copernicus.eu/?zoom=11&lat=${target[0]}&lng=${target[1]}&demSource3D=%22MAPZEN%22&cloudCoverage=30&dateMode=SINGLE&datasetId=S2_L2A_CDAS&layerId=1_TRUE_COLOR&panel=layers`;
      window.open(url, '_blank', 'noopener');
      if (!selectedAksakshurUav) updateStatus('Copernicus Browser открыт для выбранной области Aksakshur, north field 01: это Sentinel-2, не съёмка БПЛА.');
    };
    if (selectedAksakshurUav) openForSelectedArea();
    else {
      updateStatus('HOT / OpenAerialMap: проверяется только Aksakshur, north field 01 для перехода в Copernicus Browser…');
      void resolveSelectedAksakshurUav().then(openForSelectedArea);
    }
  });
  $('zoomAll').addEventListener('click', () => {
    const ext = geologyPolygons.getSource().getExtent();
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
    ['data/geology_polygons.geojson', geologyPolygons],
    ['data/sample_lines.geojson', sampleLines],
    ['data/sample_points.geojson', samplePoints],
    ['data/sample_polygons.geojson', samplePolygons],
    ['data/askinsky_district.geojson', district]
  ];
  Promise.all(localFiles.map(([url, layer]) => loadLayerFile(url, layer)))
    .then(() => {
      uavSampleVectorsLoaded = true;
      if (pendingUavSampleTarget) {
        const target = pendingUavSampleTarget;
        relocateUavSampleVectors(target.lon, target.lat, target.sceneTitle);
      }
      $('loading').classList.add('hidden');
      // Do not reset the view to Askino if the user has already opened the HOT UAV area while data loaded.
      if (!(uav.getVisible() && usingUavFallbackSite)) fitDistrict();
      updateStatus(`Локальные данные загружены: ${geologyPolygons.getSource().getFeatures().length} геологических полигонов; независимые объекты — ${samplePoints.getSource().getFeatures().length} точек, ${sampleLines.getSource().getFeatures().length} линий, ${samplePolygons.getSource().getFeatures().length} полигонов в двух территориях`);
      map.updateSize();
    })
    .catch(err => {
      $('loading').innerHTML = `<strong>Ошибка загрузки локальных данных</strong><br>${escapeHtml(err.message)}<br><small>Проверьте папку data/ и запуск через Live Server.</small>`;
      console.error(err); updateStatus('Ошибка загрузки GeoJSON');
    });
})();
