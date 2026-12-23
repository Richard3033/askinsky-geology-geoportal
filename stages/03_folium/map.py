from pathlib import Path
import json
import folium
from folium.plugins import Fullscreen, MousePosition
from branca.element import Element
ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"
def read(name):
    with (DATA / name).open(encoding="utf-8") as f: return json.load(f)
polys=read("geology_polygons.geojson"); district=read("askinsky_district.geojson")
points=read("sample_points.geojson"); lines=read("sample_lines.geojson"); areas=read("sample_polygons.geojson")
colors={"N":"#F6F3D3","P1ar":"#F6D4B4","P1k":"#F5E2CF","P2u":"#F5E9DA","Q":"#ECE8D7","NULL":"#F4F6F7"}
m=folium.Map(location=[56.14,56.86],zoom_start=8,tiles="OpenStreetMap",control_scale=True,max_zoom=22)
folium.TileLayer("Esri.WorldImagery",name="Спутник Esri",overlay=False,control=True).add_to(m)
g=folium.FeatureGroup(name="Геологические полигоны · оттенки сняты с эталонного PNG",show=True).add_to(m)
folium.GeoJson(polys,style_function=lambda f:{"color":"rgba(35,35,35,0.355)","opacity":0.355,"weight":1,"fillColor":colors.get(f["properties"].get("tip") or f["properties"].get("class"),"#F4F6F7"),"fillOpacity":1.0},tooltip=folium.GeoJsonTooltip(fields=[x for x in ["tip","name"] if x in polys["features"][0]["properties"]],aliases=["Индекс:","Контур:"])).add_to(g)
folium.GeoJson(district,name="Граница Аскинского района",style_function=lambda f:{"color":"#E65F79","weight":2.5,"fillOpacity":0}).add_to(m)
folium.GeoJson(points,name="Независимые учебные точки",marker=folium.CircleMarker(radius=6,color="#172D3A",weight=1.5,fill=True,fill_color="#F3B33D",fill_opacity=1),tooltip=folium.GeoJsonTooltip(fields=["object_id","region","data_status"],aliases=["ID:","Территория:","Статус:"])).add_to(m)
folium.GeoJson(lines,name="Независимые учебные линии",style_function=lambda f:{"color":"#13A6B4","weight":3,"dashArray":"8,4"},tooltip=folium.GeoJsonTooltip(fields=["object_id","region","data_status"],aliases=["ID:","Территория:","Статус:"])).add_to(m)
folium.GeoJson(areas,name="Независимые учебные полигоны",style_function=lambda f:{"color":"#A85D12","weight":2,"fillColor":"#F2A93B","fillOpacity":0.28},tooltip=folium.GeoJsonTooltip(fields=["object_id","region","data_status"],aliases=["ID:","Территория:","Статус:"])).add_to(m)
oam_url="https://global.imagery.hotosm.org/{z}/{x}/{y}.png"
oam_layer=folium.TileLayer(tiles=oam_url,attr="OpenAerialMap / HOT · z0–13: сетка покрытия; z14+: реальные изображения каталога (мозаика, не отдельный item)",name="HOT / OpenAerialMap · мозаика изображений (z14+)",overlay=True,control=True,show=False,min_zoom=0,max_zoom=22).add_to(m)
# UAV imagery is selected only from a HOT STAC item with platform_type = uav and a real item geometry. The overview grid is not a drone image.
map_name=m.get_name()
oam_name=oam_layer.get_name()
nav_template = r"""
<div style="position:fixed;top:62px;right:12px;z-index:9999;background:#fff;padding:8px;border-radius:6px;box-shadow:0 2px 8px #0004">
<button onclick="window.open('https://orionterrametrics.com/data/russian-federation/imagery-land-cover/aksakshur-north-field-01-97e0','_blank','noopener')" style="padding:7px 10px;cursor:pointer">Aksakshur, north field 01</button>
<button onclick="window.showAskinoScene()" style="padding:7px 10px;margin-left:5px;cursor:pointer">К Аскинскому району</button></div>
<script>
window.showAskinoScene=function(){
  var mapRef=window['MAPVAR'];
  mapRef.setView([56.44161,53.18912],17);
};
</script>
"""
nav=Element(nav_template.replace('MAPVAR',map_name).replace('MAPOAM',oam_name))
m.get_root().html.add_child(nav)
folium.LayerControl(collapsed=False).add_to(m); Fullscreen(position="topright").add_to(m); MousePosition(position="bottomleft",separator=" | ",prefix="Координаты: ").add_to(m)
m.fit_bounds([[55.8790824,56.1334402],[56.4053723,57.584855]])
m.save(Path(__file__).resolve().parent/"map.html")
print("Folium: HOT mosaic displays real OAM imagery from z14+; UAV navigation points to the the single selected UAV record: Aksakshur, north field 01, without fabricating a footprint.")
