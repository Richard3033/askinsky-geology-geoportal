# Словарь данных и происхождение слоёв

| Файл / сервис | Геометрия / тип | Содержание | Источник и оговорки |
|---|---|---|---|
| `data/geology_polygons.geojson` | Polygon / MultiPolygon, 16 объектов | Исходные геологические контуры, поле `tip` сохранено | Исходный слой QGIS |
| `data/askinsky_district.geojson` | Polygon, 1 объект | Граница Аскинского района | Переданный GeoPackage |
| `data/geology_lines.geojson` | LineString, 28 объектов | Общие границы между исходными геологическими полигонами | Производный слой, не самостоятельный исходный линейный слой |
| `data/geology_points.geojson` | Point, 16 объектов | Опорные точки внутри полигонов | Производный слой, не полевые наблюдения |
| `data/img042_modified.tif` | GeoTIFF, 3 канала | Исходный скан геологической карты | Передан пользователем; EPSG:32640 |
| `data/geology_sheet.webp` | растровое web-изображение | Браузерная версия исходного GeoTIFF | Создана из `img042_modified.tif`, extent рассчитан из geotransform |
| БПЛА HOT / OpenAerialMap | внешний XYZ / TiTiler | Беспилотная съёмка Freetown Urban with Sensitive Areas Blurred, DJI Mini 4 Pro, 22.10.2025, около 4 см/пиксель | HOT / OAM; не относится к Аскинскому району; CC-BY-4.0 |
| Landsat GLS 2010 | внешний ArcGIS ImageServer | Исторические Landsat GLS около 2010 г., 30 м | Esri / USGS / NASA; временной фильтр слоя задан в приложении |
| Landsat 8 | внешний ArcGIS ImageServer | Актуальная глобальная мозаика Landsat 8, 30 м | Esri / USGS / NASA |
| SRTM | внешний WMS | Глобальная цифровая модель рельефа SRTM, ~90 м | SoDa WMS, 3 arc-second |

## Цветовая символика QGIS

Категории исходного поля `tip` и исходные цвета: `N=#FAEE93`, `P1ar=#FA993B`, `P1k=#F8C087`, `P2u=#F7D2A6`, `Q=#DECFA0`, `NULL=#ECEC44`. Исходная прозрачность символов — 0.355; цвет контура — `#232323`; обводка сплошная.

## Внешние источники

- HOT / OpenAerialMap: `https://tiles.imagery.hotosm.org/raster/collections/openaerialmap/items/69075f1de47603686de24fe8/tiles/WebMercatorQuad/{z}/{x}/{y}?assets=visual&expression=b1;b2;b3&rescale=0,255&nodata=0`
- Landsat GLS: `https://landsat2.arcgis.com/arcgis/rest/services/LandsatGLS/MS/ImageServer`
- Landsat 8: `https://landsat.arcgis.com/arcgis/rest/services/Landsat8_Views/ImageServer`
- SRTM WMS: `https://geoserver.webservice-energy.org/geoserver/mapserv/ows` (WMS 1.3.0, layer `srtm`)
- Copernicus Browser: `https://browser.dataspace.copernicus.eu/`

Внешние источники отображаются при наличии интернет-подключения. Сам GeoTIFF БПЛА не включён в ZIP: исходный COG не включён в архив; подключён потоковый сервис тайлов HOT/OpenAerialMap.
