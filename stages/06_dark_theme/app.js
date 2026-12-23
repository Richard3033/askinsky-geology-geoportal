const make=(file,style)=>new ol.layer.Vector({source:new ol.source.Vector({url:'../../data/'+file,format:new ol.format.GeoJSON({dataProjection:'EPSG:4326',featureProjection:'EPSG:3857'})}),style});
const palette={N:'#F6F3D3',P1ar:'#F6D4B4',P1k:'#F5E2CF',P2u:'#F5E9DA',Q:'#ECE8D7',NULL:'#F4F6F7'};
const rgba=(hex,a)=>{const n=parseInt(hex.slice(1),16);return `rgba(${n>>16&255},${n>>8&255},${n&255},${a})`;};
const base=new ol.layer.Tile({source:new ol.source.OSM()});
const sentinel=new ol.layer.Image({source:new ol.source.ImageArcGISRest({url:'https://sentinel.arcgis.com/arcgis/rest/services/Sentinel2/ImageServer',params:{renderingRule:JSON.stringify({rasterFunction:'Natural Color with DRA'})},ratio:1,crossOrigin:'anonymous'}),visible:false});
const uav=new ol.layer.Tile({source:new ol.source.XYZ({url:'https://global.imagery.hotosm.org/{z}/{x}/{y}.png',attributions:'OpenAerialMap / HOT · z0–13: coverage grid; z14+: imagery mosaic',minZoom:0,maxZoom:22}),visible:false});
const p=make('geology_polygons.geojson',f=>new ol.style.Style({fill:new ol.style.Fill({color:palette[f.get('tip')]||palette.NULL}),stroke:new ol.style.Stroke({color:'rgba(35,35,35,0.355)',width:.98})}));
const l=make('sample_lines.geojson',new ol.style.Style({stroke:new ol.style.Stroke({color:'#13A6B4',width:3,lineDash:[8,4]})}));
const pt=make('sample_points.geojson',new ol.style.Style({image:new ol.style.Circle({radius:6.5,fill:new ol.style.Fill({color:'#F3B33D'}),stroke:new ol.style.Stroke({color:'#172D3A',width:1.6})})}));
const a=make('sample_polygons.geojson',new ol.style.Style({fill:new ol.style.Fill({color:'rgba(242,169,59,0.28)'}),stroke:new ol.style.Stroke({color:'#A85D12',width:2.2})}));
const d=make('askinsky_district.geojson',new ol.style.Style({stroke:new ol.style.Stroke({color:'#E65F79',width:2.5}),fill:new ol.style.Fill({color:'rgba(0,0,0,0)'})}));
const fp=make('uav_area_locator.geojson',new ol.style.Style({fill:new ol.style.Fill({color:'rgba(231,72,72,.045)'}),stroke:new ol.style.Stroke({color:'#E74848',width:2.2,lineDash:[9,6]})}));
const scene=make('uav_scene_center.geojson',new ol.style.Style({image:new ol.style.Circle({radius:8,fill:new ol.style.Fill({color:'#E74848'}),stroke:new ol.style.Stroke({color:'#fff',width:3})})}));
const map=new ol.Map({target:'map',layers:[base,sentinel,uav,fp,p,a,l,pt,d,scene],view:new ol.View({center:ol.proj.fromLonLat([56.86,56.14]),zoom:8})});
const askino=ol.proj.transformExtent([56.1334402,55.8790824,57.584855,56.4053723],'EPSG:4326','EPSG:3857');

function fit(ext,isUav=false){const view=map.getView();view.fit(ext,{padding:[80,80,80,280],maxZoom:15,duration:500});if(isUav)map.once('moveend',()=>{if(uav.getVisible()&&view.getZoom()<14.2)view.setZoom(14.2);});}
Promise.all([p,l,pt,a,d,fp,scene].map(x=>new Promise(r=>x.getSource().once('featuresloadend',r)))).then(()=>fit(askino));
[['polys',p],['lines',l],['points',pt],['areas',a],['district',d]].forEach(([id,x])=>document.getElementById(id).onchange=e=>x.setVisible(e.target.checked));
document.getElementById('fit').onclick=()=>{uav.setVisible(false);fp.setVisible(false);scene.setVisible(false);sentinel.setVisible(false);document.getElementById('sentinel').checked=false;fit(askino);};
document.getElementById('sentinel').onchange=e=>{sentinel.setVisible(e.target.checked);if(!e.target.checked&&uav.getVisible()){uav.setVisible(false);fp.setVisible(false);scene.setVisible(false);fit(askino);}};
document.getElementById('showUav').onclick=()=>{window.open('https://orionterrametrics.com/data/russian-federation/imagery-land-cover/aksakshur-north-field-01-97e0','_blank','noopener');sentinel.setVisible(true);document.getElementById('sentinel').checked=true;uav.setVisible(true);fp.setVisible(false);scene.setVisible(false);map.getView().animate({center:ol.proj.fromLonLat([53.18912,56.44161]),zoom:17,duration:600});};
map.addControl(new ol.control.ScaleLine());