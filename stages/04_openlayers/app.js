(() => {
  const $=id=>document.getElementById(id);
  const palette={N:'#F6F3D3',P1ar:'#F6D4B4',P1k:'#F5E2CF',P2u:'#F5E9DA',Q:'#ECE8D7',NULL:'#F4F6F7'};
const rgba=(hex,a)=>{const n=parseInt(hex.slice(1),16);return `rgba(${n>>16&255},${n>>8&255},${n&255},${a})`;};
  const base=new ol.layer.Tile({source:new ol.source.OSM()});
  const raster=new ol.layer.Image({source:new ol.source.ImageStatic({url:'../../data/geology_sheet.webp',imageExtent:[5831354.170386,6997834.403739,6754454.170386,7719934.403739],projection:'EPSG:3857'}),visible:false});
  const sentinel=new ol.layer.Image({source:new ol.source.ImageArcGISRest({url:'https://sentinel.arcgis.com/arcgis/rest/services/Sentinel2/ImageServer',params:{renderingRule:JSON.stringify({rasterFunction:'Natural Color with DRA'})},ratio:1,crossOrigin:'anonymous'}),visible:false,opacity:1});
  const uav=new ol.layer.Tile({source:new ol.source.XYZ({url:'https://global.imagery.hotosm.org/{z}/{x}/{y}.png',attributions:'OpenAerialMap / HOT · z0–13: coverage grid; z14+: imagery mosaic',minZoom:0,maxZoom:22}),visible:false});
  const make=(file,style)=>new ol.layer.Vector({source:new ol.source.Vector({url:'../../data/'+file,format:new ol.format.GeoJSON({dataProjection:'EPSG:4326',featureProjection:'EPSG:3857'})}),style});
  const geology=make('geology_polygons.geojson',f=>new ol.style.Style({fill:new ol.style.Fill({color:palette[f.get('tip')||'NULL']}),stroke:new ol.style.Stroke({color:'rgba(35,35,35,0.355)',width:.98})}));
  const points=make('sample_points.geojson',new ol.style.Style({image:new ol.style.Circle({radius:6.5,fill:new ol.style.Fill({color:'#F3B33D'}),stroke:new ol.style.Stroke({color:'#172D3A',width:1.6})})}));
  const lines=make('sample_lines.geojson',new ol.style.Style({stroke:new ol.style.Stroke({color:'#13A6B4',width:3,lineDash:[8,4]})}));
  const areas=make('sample_polygons.geojson',new ol.style.Style({fill:new ol.style.Fill({color:'rgba(242,169,59,0.28)'}),stroke:new ol.style.Stroke({color:'#A85D12',width:2.2})}));
  const district=make('askinsky_district.geojson',new ol.style.Style({stroke:new ol.style.Stroke({color:'#E65F79',width:2.5}),fill:new ol.style.Fill({color:'rgba(0,0,0,0)'})}));
  const map=new ol.Map({target:'map',layers:[base,raster,sentinel,uav,district,geology,areas,lines,points],view:new ol.View({center:ol.proj.fromLonLat([56.86,56.14]),zoom:8})});
  const askinoExtent=ol.proj.transformExtent([56.1334402,55.8790824,57.584855,56.4053723],'EPSG:4326','EPSG:3857');
  function fit(ext,isUav=false){const view=map.getView();view.fit(ext,{padding:[80,80,80,280],maxZoom:15,duration:500});if(isUav)map.once('moveend',()=>{if(uav.getVisible()&&view.getZoom()<14.2)view.setZoom(14.2);});}
  Promise.all([geology,points,lines,areas,district].map(l=>new Promise((resolve,reject)=>{const s=l.getSource();s.once('featuresloadend',resolve);s.once('featuresloaderror',reject);setTimeout(()=>{if(s.getState()==='ready'&&s.getFeatures().length)resolve();},4000);}))).then(()=>{$('msg').textContent='Локальные данные загружены: геология и отдельные точки, линии, полигоны для двух территорий.';fit(askinoExtent);}).catch(e=>{$('msg').textContent='Проверьте доступность локальных GeoJSON в data/.';console.error(e)});
  $('rasterToggle').onclick=()=>raster.setVisible(!raster.getVisible());
  $('sentinel').onchange=e=>{sentinel.setVisible(e.target.checked);if(!e.target.checked&&uav.getVisible()){uav.setVisible(false);fit(askinoExtent);}};
  $('uavBtn').onclick=()=>{window.open('https://orionterrametrics.com/data/russian-federation/imagery-land-cover/aksakshur-north-field-01-97e0','_blank','noopener');sentinel.setVisible(true);$('sentinel').checked=true;uav.setVisible(true);map.getView().animate({center:ol.proj.fromLonLat([53.18912,56.44161]),zoom:17,duration:600});$('msg').textContent='HOT / OpenAerialMap: район единственной выбранной UAV-записи Aksakshur, north field 01 (07.06.2025; DJI Mini 3 Pro; 5 см/пикс.). Реальная мозаика HOT открывается с z14+; это не точный item-specific footprint.';};
  $('askinoBtn').onclick=()=>{uav.setVisible(false);sentinel.setVisible(false);$('sentinel').checked=false;fit(askinoExtent);$('msg').textContent='Аскинский район, Республика Башкортостан.';};
  [['p',geology],['a',areas],['l',lines],['pt',points],['d',district]].forEach(([id,l])=>$(id).onchange=e=>l.setVisible(e.target.checked));
  map.addControl(new ol.control.ScaleLine());map.addControl(new ol.control.FullScreen());
})();