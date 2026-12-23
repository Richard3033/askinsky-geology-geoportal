(() => {
  const map = L.map('map').setView([56.14, 56.86], 8);
  const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom:19, attribution:'© OpenStreetMap'}).addTo(map);
  const palette = {N:'#F6F3D3', P1ar:'#F6D4B4', P1k:'#F5E2CF', P2u:'#F5E9DA', Q:'#ECE8D7', NULL:'#F4F6F7'};
  const alpha = 1; // final fill shades sampled from the reference PNG; keep opaque
  const outline = '#232323';
  const layers = {};
  const status = document.getElementById('status');
  const askinoBounds = [[55.8790824,56.1334402],[56.4053723,57.584855]];
  const sentinel = L.esri.imageMapLayer({
    url:'https://sentinel.arcgis.com/arcgis/rest/services/Sentinel2/ImageServer',
    renderingRule:{rasterFunction:'Natural Color with DRA'}, opacity:1,
    attribution:'Sentinel-2: Esri, European Commission, ESA, AWS'
  });
  const uav = L.tileLayer('https://global.imagery.hotosm.org/{z}/{x}/{y}.png', {
    minZoom:0,maxZoom:22,opacity:1,
    attribution:'OpenAerialMap / HOT · z0–13: coverage grid; z14+: real imagery mosaic. The mosaic is not a single UAV item.'
  });
  const geology = L.geoJSON(null,{style:f=>({color:outline,opacity:0.355,weight:1,fillColor:palette[f.properties.tip||f.properties.class]||palette.NULL,fillOpacity:alpha}),onEachFeature:(f,l)=>l.bindPopup(`<b>Геологический индекс: ${f.properties.tip||f.properties.class||'—'}</b><br>${f.properties.name||''}`)}).addTo(map);
  const district = L.geoJSON(null,{style:{color:'#E65F79',weight:2.5,fillOpacity:0}}).addTo(map);
  const samplePoints=L.geoJSON(null,{pointToLayer:(f,ll)=>L.circleMarker(ll,{radius:6,color:'#172D3A',weight:1.5,fillColor:'#F3B33D',fillOpacity:1}),onEachFeature:(f,l)=>l.bindPopup(`<b>${f.properties.name}</b><br>${f.properties.region}<br>${f.properties.data_status}`)});
  const sampleLines=L.geoJSON(null,{style:{color:'#13A6B4',weight:3,dashArray:'8 4'},onEachFeature:(f,l)=>l.bindPopup(`<b>${f.properties.name}</b><br>${f.properties.region}<br>${f.properties.data_status}`)});
  const samplePolygons=L.geoJSON(null,{style:{color:'#A85D12',weight:2,fillColor:'#F2A93B',fillOpacity:.28},onEachFeature:(f,l)=>l.bindPopup(`<b>${f.properties.name}</b><br>${f.properties.region}<br>${f.properties.data_status}`)});
  const load=(file,layer)=>fetch('../../data/'+file).then(r=>{if(!r.ok)throw Error(file+' '+r.status);return r.json()}).then(j=>layer.addData(j));
  Promise.all([
    load('geology_polygons.geojson',geology),load('askinsky_district.geojson',district),
    load('sample_points.geojson',samplePoints),load('sample_lines.geojson',sampleLines),load('sample_polygons.geojson',samplePolygons)
  ]).then(()=>{map.fitBounds(askinoBounds);status.textContent='Данные загружены: геология и независимые точки, линии, полигоны двух территорий.';}).catch(e=>{status.textContent='Ошибка данных: '+e.message;console.error(e)});
  L.control.layers({'OpenStreetMap':osm},{'Геологические полигоны':geology,'Граница Аскинского района':district,'Независимые точки':samplePoints,'Независимые линии':sampleLines,'Независимые полигоны':samplePolygons,'Sentinel-2':sentinel,'HOT / OpenAerialMap mosaic (z14+; mixed imagery)':uav},{collapsed:false}).addTo(map);
  document.getElementById('uavBtn').addEventListener('click',()=>{
    window.open('https://orionterrametrics.com/data/russian-federation/imagery-land-cover/aksakshur-north-field-01-97e0','_blank','noopener');
    map.addLayer(sentinel);map.addLayer(uav);map.setView([56.44161,53.18912],17);
    status.textContent='Открыт HOT / OpenAerialMap в районе единственной выбранной UAV-записи Aksakshur, north field 01 (07.06.2025; DJI Mini 3 Pro; 5 см/пикс.). z14+ отображает изображения каталога; глобальная мозаика не является точным индивидуальным footprint. Выбранная запись: Aksakshur, north field 01.';
  });
  document.getElementById('askinoBtn').addEventListener('click',()=>{map.removeLayer(uav);map.removeLayer(sentinel);map.fitBounds(askinoBounds);status.textContent='Аскинский район, Республика Башкортостан.';});
})();