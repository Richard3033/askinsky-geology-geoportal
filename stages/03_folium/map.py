from pathlib import Path
import json
import folium
from folium.plugins import Fullscreen, MousePosition

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"
with (DATA / "geology_polygons.geojson").open(encoding="utf-8") as f: polygons = json.load(f)
with (DATA / "geology_lines.geojson").open(encoding="utf-8") as f: lines = json.load(f)
with (DATA / "geology_points.geojson").open(encoding="utf-8") as f: points = json.load(f)
with (DATA / "askinsky_district.geojson").open(encoding="utf-8") as f: district = json.load(f)
colors = {"P2u":"#c8a596", "P1k":"#f3bf8a", "P1ar":"#f4a45f", "N":"#fff0b5", "Q":"#d8e6d9"}
m = folium.Map(location=[56.14,56.86], zoom_start=8, tiles="OpenStreetMap", control_scale=True)
folium.GeoJson(polygons, name="Геологические полигоны", style_function=lambda f:{"color":"#53636e","weight":1.2,"dashArray":"4,4","fillColor":colors.get(f["properties"].get("tip"),"#ccc"),"fillOpacity":0.65}, tooltip=folium.GeoJsonTooltip(fields=["tip","name"], aliases=["Индекс:","Контур:"])).add_to(m)
folium.GeoJson(lines, name="Геологические границы", style_function=lambda f:{"color":"#087f9a","weight":2.2,"dashArray":"6,5"}, tooltip=folium.GeoJsonTooltip(fields=["name","length_km"], aliases=["Тип:","Длина, км:"])).add_to(m)
folium.GeoJson(points, name="Опорные точки контуров", marker=folium.Marker(icon=folium.Icon(color="blue", icon="star")), tooltip=folium.GeoJsonTooltip(fields=["name","tip"], aliases=["Точка:","Индекс:"])).add_to(m)
folium.GeoJson(district, name="Граница Аскинского района", style_function=lambda f:{"color":"#12c7c7","weight":3,"fillOpacity":0}).add_to(m)
folium.LayerControl(collapsed=False).add_to(m)
Fullscreen(position="topright").add_to(m)
MousePosition(position="bottomleft", separator=" | ", prefix="Координаты: ").add_to(m)
m.fit_bounds([[55.8790824,56.1334402],[56.4053723,57.584855]])
m.save(Path(__file__).resolve().parent / "map.html")
print("Создан stages/03_folium/map.html")
