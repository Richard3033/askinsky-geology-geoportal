# Словарь данных

| Файл | Геометрия | Количество | Значение |
|---|---|---:|---|
| geology_polygons.geojson | Polygon/MultiPolygon | 16 | Исходные геологические контуры; поле `tip` сохранено |
| geology_lines.geojson | LineString/MultiLineString | derived | Границы контуров из полигонального слоя |
| geology_points.geojson | Point | 16 | Опорные точки внутри каждого геологического контура |
| askinsky_district.geojson | Polygon | 1 | Граница Аскинского района |

GeoJSON записан в WGS 84 (EPSG:4326). Исходный GeoTIFF хранится в EPSG:32640.
