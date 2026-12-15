# Sentinel Drop

**[Live demo → brunohlopez.github.io/sentinel-drop](https://brunohlopez.github.io/sentinel-drop/)**

![Ten Sentinel-2 passes over center-pivot farms in Wadi As-Sirhan, Saudi Arabia, from October to December 2026](docs/timelapse.gif)

*A GIF made in Sentinel Drop: ten passes over center-pivot farms in Wadi As-Sirhan, Saudi Arabia.*

Drop anywhere on Earth and explore **live Sentinel-2 L2A imagery** band by band, straight from the open archive. No server, no API keys, no build step: it is one static page.

Where [Sentinel Flyover](https://github.com/brunohlopez/sentinel-flyover) is a lean-back, nonstop flight, Sentinel Drop is the hands-on version: stop in one place, step through its recent passes, take the spectrum apart pixel by pixel, and turn the passes into a timelapse.

## Features

- **Drops**: ~90 curated places (volcanoes, deltas, glaciers, mines, solar parks, cities), each with a note on what to look for and the view that shows it best. There's also **Random land** for a random point, typed `lat, lon` coordinates, or a click on the locator map.
- **Passes**: up to ten recent clear passes over the spot from the last 18 months, newest first, with cloud cover for each. Step through them with `[` and `]`.
- **Views**: seven band composites, six spectral indices (NDVI, NDWI, NDMI, NBR, NDBI, NDSI) and the Sen2Cor scene classification. Click any of the 12 MSI bands to see it alone, or build your own RGB mix channel by channel.
- **Stretch**: automatic, fitted to what is on screen, or set by hand with black point, white point and gamma.
- **Pixel spectrum**: click the image to read one pixel across all twelve bands and plot reflectance against wavelength. Up to three samples stay pinned for comparison.
- **Pass GIFs**: animate every listed pass, oldest first, over the current view or the whole 110 km scene, with the date burned into each frame.
- **Scene details**: acquisition time (with local solar time), satellite, MGRS tile, sun angle, processing baseline, and the land-cover mix (vegetation, bare, water, snow, cloud).
- **Guess the next place**: the name stays hidden until a guess is set on the locator map, then the distance is shown.
- **Locator map**: follows the main view, can be enlarged, and lets you drop anywhere new.

## Running it

Serve the folder with any static web server:

```bash
python -m http.server 8000
# open http://localhost:8000
```

Start at a specific spot by adding coordinates to the URL hash, e.g. `index.html#36.1,-112.1`.

## Controls

| Key | Action |
|---|---|
| `Space` | New place |
| `1`–`7` | Band composites |
| `[` `]` | Older / newer pass |
| Click the image | Pin a spectral sample |
| Click the locator map | Fly there, or drop somewhere new |

## How it works

```
index.html   # panel and stage layout
styles.css   # theme (shared look with Sentinel Flyover and AVIRIS Flyover)
fonts/       # Jost, self-hosted (SIL Open Font License)
app.js       # everything else
```

1. **Finding passes**: a STAC search on [Element84 Earth Search](https://earth-search.aws.element84.com/v1) for the point, loosening the cloud limit step by step (12 → 35 → 75%) until something is found. It keeps the MGRS tile where the point is most central.
2. **Reading the rasters**: every band is a cloud-optimized GeoTIFF on AWS. For each map tile the matching window is read from each band at the best overview with [geotiff.js](https://geotiffjs.github.io/) and stacked, with decoding in a worker pool.
3. **Drawing**: composites and indices are computed on the GPU with [OpenLayers](https://openlayers.org/) WebGL tile-layer style expressions, in the scene's own UTM projection.
4. **GIFs**: frames are rendered on the CPU straight from the band files (not grabbed from the screen), so every pass gets exactly the same stretch, then encoded with [gifenc](https://github.com/mattdesl/gifenc).

## Data and credits

- Contains modified **Copernicus Sentinel** data, processed by ESA.
- Scene search: Element84 Earth Search; imagery hosted on the AWS Open Data registry.
- Locator map: Sentinel-2 cloudless by EOX IT Services GmbH ([s2maps.eu](https://s2maps.eu)), CC BY-NC-SA 4.0. Borders: Natural Earth via [world-atlas](https://github.com/topojson/world-atlas).
