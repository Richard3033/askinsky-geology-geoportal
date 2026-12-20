(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const state = { labels: true, colorMode: 'category', filter: 'all', manualFill: '#e5b98b', stroke: '#d5e0e8', fillOpacity: 0.62, strokeWidth: 1.5, activeLayer: 'polygons' };
  const colors = { P2u:'#c8a596', P1k:'#f3bf8a', P1ar:'#f4a45f', N:'#fff0b5', Q:'#d8e6d9' };
  const RASTER_EXTENT = [5831354.170386312, 6997999.181544777, 6754276.968465335, 7719934.403739339];
  const popup = $('popup');
  const popupOverlay = new ol.Overlay({element: popup, autoPan: {animation:{duration:220}}, positioning:'bottom-center', offset:[0,-12]});
  const osm = new ol.layer.Tile({source:new ol.source.OSM(), visible:true, title:'OpenStreetMap'});
  const satellite = new ol.layer.Tile({source:new ol.source.XYZ({url:'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', attributions:'Tiles © Esri', maxZoom:19}), visible:false, title:'Спутник Esri'});
  const raster = new ol.layer.Image({className:'raster-render-layer', source:new ol.source.ImageStatic({url:'data/geology_sheet.webp', imageExtent:RASTER_EXTENT, projection:'EPSG:3857'}), visible:false, opacity:1, title:'Геологический растр'});
  function polygonStyle(feature) {
    const code = feature.get('class') || feature.get('tip') || '';
    const isFiltered = state.filter === 'all' || state.filter === code;
    const fill = state.colorMode === 'category' ? (colors[code] || '#c7ccd1') : state.manualFill;
    const opacity = state.fillOpacity * (isFiltered ? 1 : 0.12);
    const style = new ol.style.Style({
      fill:new ol.style.Fill({color:rgba(fill,opacity)}),
      stroke:new ol.style.Stroke({color:state.stroke,width:state.strokeWidth,lineDash:[4,3]}),
    });
    if (state.labels && isFiltered) style.setText(new ol.style.Text({text:String(code),font:'bold 12px Roboto, Arial',fill:new ol.style.Fill({color:'#162433'}),stroke:new ol.style.Stroke({color:'rgba(255,255,255,.9)',width:3}),overflow:true}));
    return style;
  }
  function rgba(hex, alpha) {
    const h=hex.replace('#',''); const n=parseInt(h,16);
    return `rgba(${(n>>16)&255},${(n>>8)&255},${n&255},${Math.max(0,Math.min(1,alpha))})`;
  }
  function pointStyle(feature) {
    const code = feature.get('class') || feature.get('tip') || '';
    const styles=[new ol.style.Style({image:new ol.style.RegularShape({points:5,radius:10,radius2:4,angle:0,fill:new ol.style.Fill({color:'#25c3c7'}),stroke:new ol.style.Stroke({color:'#102638',width:1.6})})})];
    if (state.labels) styles.push(new ol.style.Style({text:new ol.style.Text({text:code,font:'bold 10px Roboto, Arial',offsetY:17,fill:new ol.style.Fill({color:'#102638'}),stroke:new ol.style.Stroke({color:'#fff',width:3})})}));
    return styles;
  }
  const lines = new ol.layer.Vector({source:new ol.source.Vector(), visible:true, title:'Геологические границы', style:f=>new ol.style.Style({stroke:new ol.style.Stroke({color:'#087f9a',width:2.4,lineDash:[8,5]})})});
  const polygons = new ol.layer.Vector({source:new ol.source.Vector(), visible:true, title:'Геологические полигоны', style:polygonStyle});
  const points = new ol.layer.Vector({source:new ol.source.Vector(), visible:true, title:'Опорные точки', style:pointStyle});
  const district = new ol.layer.Vector({source:new ol.source.Vector(), visible:true, title:'Аскинский район', style:new ol.style.Style({stroke:new ol.style.Stroke({color:'#f06c83',width:3}),fill:new ol.style.Fill({color:'rgba(0,0,0,0)'})})});
  const map = new ol.Map({target:'map',layers:[osm,satellite,raster,polygons,lines,points,district],overlays:[popupOverlay],view:new ol.View({center:ol.proj.fromLonLat([56.86,56.14]),zoom:8,minZoom:5,maxZoom:18})});
  map.addControl(new ol.control.ScaleLine({bar:true,text:true,minWidth:110}));
  map.addControl(new ol.control.FullScreen());
  map.addControl(new ol.control.MousePosition({projection:'EPSG:4326',coordinateFormat:c=>`${c[0].toFixed(4)}° E, ${c[1].toFixed(4)}° N`,target:$('mousePosition'),placeholder:'Координаты: —'}));
  map.on('pointermove', evt => {
    if (evt.dragging) return;
    const hasFeature = map.hasFeatureAtPixel(evt.pixel);
    map.getTargetElement().style.cursor = hasFeature ? 'pointer' : '';
  });
  function parseFeatures(data) { return new ol.format.GeoJSON().readFeatures(data,{dataProjection:'EPSG:4326',featureProjection:'EPSG:3857'}); }
  async function loadLayerFile(url, layer) {
    const response=await fetch(url);
    if(!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
    const data=await response.json();
    layer.getSource().addFeatures(parseFeatures(data));
  }
  function refreshStyles() { polygons.setStyle(polygonStyle); points.setStyle(pointStyle); }
  function updateStatus(text) { $('statusText').textContent=text; }
  function showFeature(feature, coordinate) {
    const props=feature.getProperties();
    const name=props.name || props.tip || props.line_type || props.point_type || 'Объект карты';
    const rows=Object.entries(props).filter(([k,v])=>k!=='geometry' && v!==null && v!==undefined && String(v).length<240).slice(0,8);
    $('popupContent').innerHTML=`<h4>${escapeHtml(name)}</h4><dl>${rows.map(([k,v])=>`<dt>${escapeHtml(k)}</dt><dd>${escapeHtml(String(v))}</dd>`).join('')}</dl>`;
    popup.classList.add('visible'); popupOverlay.setPosition(coordinate);
  }
  function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
  map.on('singleclick', evt => {
    let selected=null;
    map.forEachFeatureAtPixel(evt.pixel,(feature,layer)=>{selected=feature;return true;},{hitTolerance:6});
    if(selected) showFeature(selected,evt.coordinate); else {popup.classList.remove('visible');popupOverlay.setPosition(undefined);}
  });
  $('popupClose').addEventListener('click',()=>{popup.classList.remove('visible');popupOverlay.setPosition(undefined);});
  const layerByKey={polygons,lines,points,raster,district};
  const toggleMap={togglePolygons:polygons,toggleLines:lines,togglePoints:points,toggleDistrict:district};
  Object.entries(toggleMap).forEach(([id,layer])=>$(id).addEventListener('change',e=>{layer.setVisible(e.target.checked);updateStatus(`${layer.get('title')}: ${e.target.checked?'включён':'выключен'}`);}));
  $('toggleRaster').addEventListener('change',e=>{raster.setVisible(e.target.checked);updateStatus(`Геологический растр ${e.target.checked?'включён':'выключен'}`);});
  document.querySelectorAll('[data-base]').forEach(btn=>btn.addEventListener('click',()=>{
    const isSatellite=btn.dataset.base==='satellite'; osm.setVisible(!isSatellite); satellite.setVisible(isSatellite);
    document.querySelectorAll('[data-base]').forEach(b=>b.classList.toggle('active',b===btn));
    updateStatus(isSatellite?'Подложка: спутниковые снимки Esri':'Подложка: OpenStreetMap');
  }));
  $('showAllVectors').addEventListener('click',()=>{[polygons,lines,points,district].forEach(l=>l.setVisible(true));$('togglePolygons').checked=true;$('toggleLines').checked=true;$('togglePoints').checked=true;$('toggleDistrict').checked=true;updateStatus('Векторные слои включены');});
  $('showLabels').addEventListener('change',e=>{state.labels=e.target.checked;refreshStyles();});
  $('typeFilter').addEventListener('change',e=>{state.filter=e.target.value;refreshStyles();updateStatus(`Фильтр: ${state.filter==='all'?'все геологические индексы':state.filter}`);});
  $('colorMode').addEventListener('change',e=>{state.colorMode=e.target.value;refreshStyles();});
  $('fillColor').addEventListener('input',e=>{state.manualFill=e.target.value;state.colorMode='manual';$('colorMode').value='manual';refreshStyles();});
  $('strokeColor').addEventListener('input',e=>{state.stroke=e.target.value;refreshStyles();});
  $('fillOpacity').addEventListener('input',e=>{state.fillOpacity=Number(e.target.value)/100;$('fillOpacityVal').textContent=e.target.value+'%';refreshStyles();});
  $('strokeWidth').addEventListener('input',e=>{state.strokeWidth=Number(e.target.value);$('strokeWidthVal').textContent=e.target.value;refreshStyles();});
  $('brightness').addEventListener('input',e=>{const v=Number(e.target.value);document.documentElement.style.setProperty('--map-brightness',v/100);$('brightnessVal').textContent=v+'%';});
  $('contrast').addEventListener('input',e=>{const v=Number(e.target.value);document.documentElement.style.setProperty('--map-contrast',v/100);$('contrastVal').textContent=v+'%';});
  $('opacityLayer').addEventListener('change',e=>{state.activeLayer=e.target.value;$('layerOpacity').value=Math.round(layerByKey[state.activeLayer].getOpacity()*100);$('layerOpacityVal').textContent=$('layerOpacity').value+'%';});
  $('layerOpacity').addEventListener('input',e=>{const v=Number(e.target.value);layerByKey[state.activeLayer].setOpacity(v/100);$('layerOpacityVal').textContent=v+'%';});
  $('zoomDistrict').addEventListener('click',()=>fitDistrict());
  $('zoomAll').addEventListener('click',()=>{const ext=polygons.getSource().getExtent();if(ext.every(Number.isFinite))map.getView().fit(ext,{padding:[70,70,70,70],maxZoom:12,duration:500});});
  $('panelToggle').addEventListener('click',()=>{ $('controlPanel').classList.toggle('collapsed');setTimeout(()=>map.updateSize(),280); });
  function fitDistrict(){const ext=district.getSource().getExtent();if(ext.every(Number.isFinite)){const pad = window.innerWidth < 650 ? [55,20,55,20] : [60,60,65,360];map.getView().fit(ext,{padding:pad,maxZoom:12,duration:550});}}
  const urls=[
    ['data/geology_polygons.geojson',polygons],['data/geology_lines.geojson',lines],['data/geology_points.geojson',points],
    ['data/askinsky_district.geojson',district]
  ];
  Promise.all(urls.map(([url,layer])=>loadLayerFile(url,layer)))
    .then(()=>{ $('loading').classList.add('hidden'); fitDistrict(); updateStatus(`Загружено: ${polygons.getSource().getFeatures().length} полигонов, ${lines.getSource().getFeatures().length} линий, ${points.getSource().getFeatures().length} точек`); map.updateSize(); })
    .catch(err=>{ $('loading').innerHTML=`<strong>Ошибка загрузки данных</strong><br>${escapeHtml(err.message)}<br><small>Проверьте запуск через Live Server и папку data/.</small>`; console.error(err); updateStatus('Ошибка загрузки GeoJSON'); });
})();
