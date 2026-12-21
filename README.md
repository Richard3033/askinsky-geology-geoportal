# Геопортал «Геологическое строение Аскинского района»

**Выполнил: Гайнатуллин Руслан Айнурович**

Учебный проект: шаблоны 1–4, оформление шаблона 6 и общий геопортал на OpenLayers.

## Запуск в Visual Studio Code

1. Распакуйте архив в отдельную папку.
2. Откройте в VS Code корневую папку `Askinsky_Geoportal`.
3. Установите расширение **Live Server**.
4. Откройте корневой `index.html` → правой кнопкой → **Open with Live Server**.
5. Для учебных этапов используйте `stages/`.

Не открывайте страницы двойным щелчком через `file://`: браузеру нужен локальный HTTP-сервер для чтения GeoJSON.

## Публикация на GitHub Pages

Загрузите содержимое корневой папки в корень репозитория (не ZIP-файл). В GitHub откройте Settings → Pages → Deploy from a branch → `main` → `/ (root)` → Save.

## Исправления по замечаниям преподавателя

- Удалены соседние административные районы. Оставлена только граница Аскинского района.
- Восстановлены исходные цвета категоризированного слоя QGIS по полю `tip`: N `#FAEE93`; P1ar `#FA993B`; P1k `#F8C087`; P2u `#F7D2A6`; Q `#DECFA0`; NULL `#ECEC44`.
- Восстановлены исходная прозрачность заливки 35,5%, сплошная обводка `#232323`.
- Добавлен исходный геологический растр `img042_modified.tif`; его web extent рассчитан из действительного geotransform TIFF в EPSG:32640.
- Сохранены исходные геологические полигоны (16 объектов) и граница района.
- Линейный слой содержит только 28 общих границ геологических контуров; искусственные внешние отрезки границы района удалены.
- Точечный слой содержит 16 опорных точек, производных от геологических контуров. Это не полевые точки наблюдений. В исходном QGIS проекте отдельного точечного слоя не было.
- Добавлен реальный внешний слой беспилотной съёмки HOT/OpenAerialMap (Фритаун, Сьерра-Леоне, 2025). Он честно подписан как съёмка другой территории. Оригинальный COG не копируется в GitHub; используется официальный потоковый TiTiler endpoint HOT.
- Добавлены два слоя Landsat: историческая эпоха GLS около 2010 года и актуальный Landsat 8 ImageServer.
- Добавлен слой SRTM через глобальный WMS (3 arc seconds, около 90 m).
- Добавлена ссылка на Copernicus Browser с центром на Аскинском районе. Browser умеет искать, просматривать и экспортировать спутниковые изображения и DEM в GeoTIFF; требуется бесплатный аккаунт.

## Источники внешних растровых слоёв

### БПЛА
HOT. Community-Led Drone Mapping in Freetown City. 2025. Съёмка выполнена местной командой беспилотной съёмки; В опубликованном учебном примере HOT конкретный набор Freetown Urban указан как съёмка DJI Mini 4 Pro от 22.10.2025 с разрешением около 4 см/пиксель. Данные показываются в отдельном регионе и не относятся к Аскинскому району.
- Страница проекта HOT: https://www.hotosm.org/en/projects/kyc-africa-drone-mapping-in-freetown-city/
- Руководство OAM: https://docs.imagery.hotosm.org/usage/using-imagery/
- STAC item ID: `69075f1de47603686de24fe8` (Freetown Urban with Sensitive Areas Blurred; DJI Mini 4 Pro, 22 Oct 2025, about 4 cm/pixel; CC-BY-4.0 (HOT example project)).
- Tile URL: `https://tiles.imagery.hotosm.org/raster/collections/openaerialmap/items/69075f1de47603686de24fe8/tiles/WebMercatorQuad/{z}/{x}/{y}?assets=visual&nodata=0`

### Landsat
- Landsat GLS (около 2010): https://landsat2.arcgis.com/arcgis/rest/services/LandsatGLS/MS/ImageServer. Описание сервиса говорит о Landsat 4/5/7 GLS epochs, 30 м, диапазон до 2012 года.
- Landsat 8: https://landsat.arcgis.com/arcgis/rest/services/Landsat8_Views/ImageServer. Глобальный мультиспектральный сервис 30 м, обновляется ежедневно; Natural Color with DRA используется в отображении.

### SRTM
- WMS: https://geoserver.webservice-energy.org/geoserver/mapserv/ows ; layer `srtm`, WMS 1.3.0. Сервис описывает глобальное покрытие и разрешение 3 arc seconds (~90 м).
- USGS: https://www.usgs.gov/centers/eros/science/usgs-eros-archive-digital-elevation-shuttle-radar-topography-mission-srtm

### Copernicus
- Copernicus Browser в проекте открывается с центром на Аскинском районе; это дополнительный внешний инструмент для поиска и экспорта данных, а не локальный растр в GitHub.
- Browser: https://browser.dataspace.copernicus.eu/
- Документация: https://documentation.dataspace.copernicus.eu/Applications/Browser.html
- Copernicus DEM: https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM

## Структура проекта

- `index.html`, `app.js`, `style.css` — основной геопортал.
- `info.html`, `about.html` — страницы проекта и автора.
- `data/` — GeoJSON, исходный GeoTIFF, browser-растр, описание данных.
- `images/` — иллюстрация геологических контуров, цвета восстановлены по QGIS.
- `stages/` — учебные шаблоны 1, 2, 3, 4 и 6.
- `source_qgis/` — portable QGIS project, исходные векторные файлы, оригинальные растры и инструкции подключения внешних сервисов.

## Какие слои локальные, а какие потоковые

**Локально включены в архив:** геологические полигоны, линии границ полигонов, опорные точки, граница Аскинского района, геологический растр img042_modified.tif.

**Потоковые (требуют интернет):** БПЛА HOT/OpenAerialMap, Landsat GLS, Landsat 8, SRTM WMS, OSM, Google Satellite Hybrid и Esri Satellite. Веб-карта загружает их непосредственно с исходных серверов.

## Проверка

- Убедитесь, что в корне лежит `index.html`.
- Убедитесь, что папки `data`, `images`, `source_qgis`, `stages` не перемещены.
- Откройте F12 → Console/Network при ошибке загрузки. Локальные GeoJSON должны загружаться независимо от доступности внешних растровых серверов.


## Исправления версии 5

- Геологический WebP растр перепроецирован в EPSG:3857; исправлена ошибочная западная и северная рамка v4.
- В переносимый QGIS `.qgz` добавлены отдельные производные точки и линии из GeoPackage.
- В тот же QGIS-проект добавлены внешние растр-слои HOT UAV, Landsat GLS, Landsat 8 Views и SRTM WMS.
- UAV источник уточнён по открытой документации HOT: Freetown Urban with Sensitive Areas Blurred, DJI Mini 4 Pro, 22.10.2025, около 4 см/пиксель, CC-BY-4.0.
- Добавлены инструменты измерения длины и площади, рисования объектов, временного редактирования геометрий, таблица атрибутов и экспорт GeoJSON.
- Внешние слои в QGIS и веб-карте требуют подключения к интернету.


## Дополнительные исправления версии 5

- Перепроецированный геологический растр визуально проверен с наложением границы района и векторных геологических контуров.
- Исправлен extent слоя SRTM в QGIS-проекте на EPSG:4326.
- Растровые фильтры яркости/контраста распространяются на геологический растр, UAV, Landsat GLS, Landsat 8 и SRTM.
- Экспорт GeoJSON использует отложенное освобождение временного URL загрузки.
- В `VALIDATION_REPORT.md` указано, что QGIS GUI и онлайн-отрисовка сервисов не тестировались в данной среде.
