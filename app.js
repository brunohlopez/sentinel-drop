(() => {
'use strict';

/* ================= configuration ================= */
const CFG = {
  stac: 'https://earth-search.aws.element84.com/v1/search',
  collection: 'sentinel-2-l2a',
  lookbackDays: 540,
  cloudSteps: [12, 35, 75],            // tighten first, relax if nothing is found
  miniTiles: 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/{z}/{y}/{x}.jpg',
  countries: 'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json',
  gifLib: 'https://cdn.jsdelivr.net/npm/gifenc@1.0.3/dist/gifenc.esm.js',
  gifMaxSide: 800,                     // longest side of a current-view GIF, in pixels
  gifFrameMs: 700,
};

/* The twelve MSI bands delivered in L2A (B10, the cirrus band, is dropped by Sen2Cor). */
const BANDS = [
  { id: 'B01', key: 'coastal',  nm: 443,  w: 20,  res: 60, name: 'Coastal aerosol', c: '#7a5cff' },
  { id: 'B02', key: 'blue',     nm: 492,  w: 65,  res: 10, name: 'Blue',            c: '#3f7dff' },
  { id: 'B03', key: 'green',    nm: 560,  w: 35,  res: 10, name: 'Green',           c: '#3fcf74' },
  { id: 'B04', key: 'red',      nm: 665,  w: 30,  res: 10, name: 'Red',             c: '#ff5148' },
  { id: 'B05', key: 'rededge1', nm: 704,  w: 15,  res: 20, name: 'Red edge 1',      c: '#e23f58' },
  { id: 'B06', key: 'rededge2', nm: 740,  w: 15,  res: 20, name: 'Red edge 2',      c: '#c43a69' },
  { id: 'B07', key: 'rededge3', nm: 783,  w: 20,  res: 20, name: 'Red edge 3',      c: '#a53a78' },
  { id: 'B08', key: 'nir',      nm: 833,  w: 115, res: 10, name: 'Near infrared',   c: '#8a4288' },
  { id: 'B8A', key: 'nir08',    nm: 865,  w: 20,  res: 20, name: 'Narrow NIR',      c: '#774993' },
  { id: 'B09', key: 'nir09',    nm: 945,  w: 20,  res: 60, name: 'Water vapor',     c: '#66519b' },
  { id: 'B11', key: 'swir16',   nm: 1614, w: 90,  res: 20, name: 'Shortwave IR 1',  c: '#9a9183' },
  { id: 'B12', key: 'swir22',   nm: 2202, w: 180, res: 20, name: 'Shortwave IR 2',  c: '#b8ad9a' },
];
const BAND = Object.fromEntries(BANDS.map(b => [b.id, b]));

const MODES = [
  { id: 'true',  kind: 'rgb', name: 'True color',     bands: ['B04', 'B03', 'B02'], note: 'Red, green and blue, close to what the eye would see from orbit.' },
  { id: 'cir',   kind: 'rgb', name: 'Color infrared', bands: ['B08', 'B04', 'B03'], note: 'Healthy plants reflect near infrared strongly, so vegetation shows red. Water goes almost black.' },
  { id: 'swir',  kind: 'rgb', name: 'Shortwave IR',   bands: ['B12', 'B8A', 'B04'], note: 'Sees through haze and thin smoke. Burn scars and hot lava show bright, snow and ice turn blue.' },
  { id: 'agri',  kind: 'rgb', name: 'Agriculture',    bands: ['B11', 'B08', 'B02'], note: 'Growing crops in bright green, bare or harvested fields in magenta and brown.' },
  { id: 'geo',   kind: 'rgb', name: 'Geology',        bands: ['B12', 'B11', 'B02'], note: 'Rock and soil types separate by how they reflect shortwave infrared.' },
  { id: 'urban', kind: 'rgb', name: 'Urban',          bands: ['B12', 'B11', 'B04'], note: 'Built surfaces in white, gray and purple against green vegetation.' },
  { id: 'lw',    kind: 'rgb', name: 'Land and water',   bands: ['B8A', 'B11', 'B04'], note: 'Water absorbs infrared and drops to deep blue and black, land stays orange and green.' },
  { id: 'ndvi', kind: 'index', name: 'NDVI', a: 'B08', b: 'B04', note: 'Vegetation greenness. Dense healthy canopy sits above 0.6, bare ground near 0.1, water below 0.',
    ramp: [[-0.3, '#1b3a5c'], [0, '#c9b891'], [0.15, '#e8dba0'], [0.3, '#b7d168'], [0.5, '#5dab3a'], [0.7, '#237a2c'], [0.9, '#0b4a1e']] },
  { id: 'ndwi', kind: 'index', name: 'NDWI', a: 'B03', b: 'B08', note: 'Open water. Values above 0 are water surfaces, land is negative.',
    ramp: [[-0.6, '#3b2a14'], [-0.3, '#a08a5c'], [0, '#efe9d6'], [0.2, '#7cc7e8'], [0.5, '#1f78c8'], [0.8, '#0a2f7a']] },
  { id: 'ndmi', kind: 'index', name: 'NDMI', a: 'B8A', b: 'B11', note: 'Moisture held in vegetation and soil. Dry ground is negative, wet canopy is positive.',
    ramp: [[-0.5, '#8a3b12'], [-0.2, '#d99a4e'], [0, '#f3e9c6'], [0.2, '#8fd0c4'], [0.4, '#2a8fa8'], [0.7, '#0b3d73']] },
  { id: 'nbr',  kind: 'index', name: 'NBR',  a: 'B8A', b: 'B12', note: 'Normalized burn ratio. Recently burned ground falls well below 0, unburned forest sits high.',
    ramp: [[-0.5, '#6e0f5e'], [-0.25, '#d1495b'], [-0.1, '#f2a65a'], [0.1, '#f6e8b1'], [0.3, '#9bcf8a'], [0.6, '#2e8b57'], [0.8, '#0b4a2e']] },
  { id: 'ndbi', kind: 'index', name: 'NDBI', a: 'B11', b: 'B08', note: 'Built-up and bare surfaces are positive, vegetation and water are negative.',
    ramp: [[-0.5, '#0e4d3a'], [-0.2, '#6aa58c'], [0, '#eee8d8'], [0.15, '#e39a5b'], [0.3, '#c2452d'], [0.5, '#6b0f1a']] },
  { id: 'ndsi', kind: 'index', name: 'NDSI', a: 'B03', b: 'B11', note: 'Snow and ice. Snow is above 0.4, which separates it from cloud that looks the same in true color.',
    ramp: [[-0.4, '#3a2d1e'], [0, '#8d8d86'], [0.2, '#c3ced4'], [0.4, '#6fb6ff'], [0.7, '#cfe9ff'], [1, '#ffffff']] },
  { id: 'scl',  kind: 'scl', name: 'Scene classes', note: 'The Sen2Cor classification shipped with every L2A scene at 20 m. It is what the cloud percentage is computed from.' },
];
const MODE = Object.fromEntries(MODES.map(m => [m.id, m]));

/* Sen2Cor scene classification values and the colors ESA uses for them. */
const SCL = [
  ['No data', 'rgba(0,0,0,0)'], ['Saturated or defective', '#ff0000'], ['Dark area', '#2f2f2f'], ['Cloud shadow', '#643200'],
  ['Vegetation', '#00a000'], ['Not vegetated', '#ffe65a'], ['Water', '#0000ff'], ['Unclassified', '#808080'],
  ['Cloud, medium probability', '#c0c0c0'], ['Cloud, high probability', '#ffffff'], ['Thin cirrus', '#64c8ff'], ['Snow or ice', '#ff96ff'],
];

/* name, region, lat, lon, opening resolution (m per pixel), suggested view, what to look for */
const PLACES = [
  ['Richat Structure', 'Mauritania', 21.124, -11.402, 45, 'geo', 'A 40 km eroded dome in the Sahara. The geology view separates its concentric rings of rock.'],
  ['Okavango Delta', 'Botswana', -19.35, 22.9, 40, 'cir', 'A river that ends inland, in the Kalahari. Color infrared shows how far the flood reaches.'],
  ['Sundarbans', 'Bangladesh and India', 21.95, 89.2, 30, 'cir', 'The largest mangrove forest on Earth, cut into islands by tidal channels.'],
  ['Palm Jumeirah', 'Dubai, United Arab Emirates', 25.118, 55.134, 12, 'true', 'An artificial archipelago built from dredged sand, with the breakwater crescent around it.'],
  ['Venice Lagoon', 'Italy', 45.43, 12.33, 15, 'true', 'The city sits mid-lagoon. Look for dredged shipping channels and the barrier islands.'],
  ['Salar de Uyuni', 'Bolivia', -20.2, -67.6, 60, 'swir', 'The largest salt flat on Earth. In shortwave infrared, wet salt turns dark.'],
  ['Salar de Atacama', 'Chile', -23.52, -68.35, 20, 'true', 'Lithium brine evaporation ponds in turquoise and yellow, laid out on the salt crust.'],
  ['Grand Canyon', 'Arizona, United States', 36.1, -112.1, 25, 'geo', 'Layered rock cut by the Colorado River, about 1.6 km deep. The geology view separates the strata.'],
  ['Garden City pivots', 'Kansas, United States', 37.87, -100.95, 20, 'agri', 'Each circle is one field watered by a rotating center-pivot arm.'],
  ['Wadi As-Sirhan', 'Saudi Arabia', 30.09, 38.27, 30, 'cir', 'Desert farms running on fossil groundwater. Crops glow red in color infrared.'],
  ['Almería greenhouses', 'Spain', 36.76, -2.76, 20, 'true', 'Tens of thousands of hectares of plastic greenhouses, white from orbit.'],
  ['Mount Etna', 'Sicily, Italy', 37.751, 14.994, 20, 'swir', 'Europe’s most active volcano. Shortwave infrared picks out fresh lava flows and any hot vents.'],
  ['Kīlauea', 'Hawai‘i, United States', 19.41, -155.28, 20, 'swir', 'A shield volcano with a summit caldera. Young lava is dark and bare, older flows are greening.'],
  ['Cairo and the Nile Delta', 'Egypt', 30.05, 31.23, 30, 'ndvi', 'Irrigated fields end in a sharp line at the desert edge, clearest in NDVI.'],
  ['Rondônia', 'Brazil', -10.0, -63.0, 30, 'cir', 'Fishbone clearings spread from roads into the Amazon forest.'],
  ['Meeting of Waters', 'Manaus, Brazil', -3.14, -59.9, 20, 'true', 'The dark Rio Negro and the sandy Solimões run side by side before they mix.'],
  ['Betsiboka Estuary', 'Madagascar', -15.85, 46.33, 25, 'true', 'Red sediment from eroded hillsides pours into Bombetoka Bay.'],
  ['Hardy Reef', 'Great Barrier Reef, Australia', -19.76, 149.22, 20, 'true', 'Coral platforms and the channels between them, seen through clear shallow water.'],
  ['Exuma Cays', 'Bahamas', 24.2, -76.47, 25, 'true', 'White sand banks shaped by tidal currents, under clear shallow water.'],
  ['Aral Sea', 'Kazakhstan and Uzbekistan', 45.0, 58.6, 60, 'ndwi', 'The remains of what was the fourth-largest lake. NDWI outlines the water that is left.'],
  ['Dead Sea salt works', 'Israel and Jordan', 31.15, 35.45, 30, 'true', 'The southern basin is divided into evaporation pans for potash.'],
  ['Sossusvlei', 'Namibia', -24.73, 15.3, 25, 'true', 'Red star dunes more than 300 m tall around a white clay pan.'],
  ['Liwa and the Empty Quarter', 'United Arab Emirates', 22.95, 53.9, 30, 'geo', 'Giant dunes separated by flat salt pans at the edge of the Rub’ al Khali.'],
  ['Lut Desert yardangs', 'Iran', 30.75, 58.0, 30, 'geo', 'Wind has carved the desert floor into long parallel ridges.'],
  ['Zagros fold belt', 'Iran', 27.9, 53.7, 40, 'geo', 'Rock layers folded into long whaleback ridges by the collision of two plates.'],
  ['Emi Koussi', 'Chad', 19.79, 18.55, 40, 'geo', 'A shield volcano in the Tibesti with nested calderas at its summit.'],
  ['Ngorongoro Crater', 'Tanzania', -3.17, 35.58, 25, 'cir', 'A collapsed volcano 19 km wide with a soda lake on its floor.'],
  ['Mount Fuji', 'Japan', 35.36, 138.73, 25, 'true', 'A near-symmetric cone ringed by forest, lakes and towns.'],
  ['Tokyo Bay', 'Japan', 35.55, 139.85, 30, 'urban', 'One of the densest urban areas anywhere, with reclaimed land along the shore.'],
  ['South Bay salt ponds', 'California, United States', 37.5, -122.07, 20, 'true', 'Salt ponds colored by the microbes that live at each salinity.'],
  ['Manhattan', 'New York, United States', 40.76, -73.98, 12, 'true', 'The street grid, Central Park and the piers along both rivers.'],
  ['Paris', 'France', 48.86, 2.34, 15, 'urban', 'Boulevards radiating from the Seine, with two large woods at the east and west edges.'],
  ['Brasília', 'Brazil', -15.79, -47.88, 20, 'true', 'A planned capital whose core is shaped like an aircraft, beside an artificial lake.'],
  ['Flevoland', 'Netherlands', 52.55, 5.6, 20, 'agri', 'Farmland on reclaimed seabed, divided into ruler-straight plots.'],
  ['Mekong Delta', 'Vietnam', 9.9, 105.9, 30, 'ndwi', 'Rice paddies, canals and aquaculture ponds on one of the flattest places on Earth.'],
  ['Selenga Delta', 'Lake Baikal, Russia', 52.27, 106.5, 30, 'cir', 'A river delta pushing into the deepest lake in the world.'],
  ['Bird’s Foot Delta', 'Louisiana, United States', 29.15, -89.25, 30, 'true', 'The Mississippi carries its sediment far out into the Gulf between thin levees.'],
  ['Lena Delta', 'Siberia, Russia', 72.8, 126.5, 60, 'cir', 'One of the largest Arctic deltas, a maze of channels across the tundra.'],
  ['Vatnajökull outlets', 'Iceland', 64.1, -16.4, 40, 'swir', 'Glacier tongues flow from the ice cap to the coast. Ice turns blue in shortwave infrared, cloud stays white.'],
  ['Perito Moreno Glacier', 'Argentina', -50.49, -73.1, 25, 'true', 'A glacier that ends in a lake and regularly dams one of its arms.'],
  ['Khumbu and Everest', 'Nepal', 27.98, 86.9, 25, 'swir', 'Debris-covered glaciers drain the highest peaks on Earth.'],
  ['Malaspina Glacier', 'Alaska, United States', 59.92, -140.5, 50, 'true', 'A glacier that spreads onto the coastal plain, with folded bands of moraine on its surface.'],
  ['Greenland ice margin', 'Kangerlussuaq, Greenland', 67.1, -50.0, 40, 'true', 'The edge of the ice sheet, with meltwater lakes and rivers in summer.'],
  ['Kati Thanda–Lake Eyre', 'South Australia', -28.6, 137.3, 60, 'true', 'A salt lake that fills only a few times a century.'],
  ['Uluru', 'Northern Territory, Australia', -25.345, 131.036, 15, 'geo', 'A single sandstone monolith in a plain of red sand and spinifex.'],
  ['Shark Bay', 'Western Australia', -25.95, 113.75, 50, 'true', 'Seagrass banks and shallow sills separate very salty lagoons.'],
  ['Mount Whaleback', 'Pilbara, Western Australia', -23.36, 119.67, 20, 'geo', 'One of the largest open-pit iron ore mines on Earth.'],
  ['Chuquicamata', 'Chile', -22.29, -68.9, 20, 'geo', 'A copper pit more than 4 km long, with waste dumps around it.'],
  ['Bingham Canyon Mine', 'Utah, United States', 40.523, -112.151, 15, 'true', 'A copper mine that has removed most of a mountain.'],
  ['Great Salt Lake causeway', 'Utah, United States', 41.22, -112.6, 40, 'true', 'A rail causeway splits the lake. The saltier north arm turns pink.'],
  ['Colorado River Delta', 'Mexico', 31.8, -114.8, 40, 'true', 'Branching tidal channels at the mouth of a river that now rarely reaches the sea.'],
  ['Three Gorges Dam', 'Hubei, China', 30.823, 111.003, 20, 'true', 'The largest hydroelectric dam by capacity, with its ship locks beside it.'],
  ['Malé Atoll', 'Maldives', 4.25, 73.5, 30, 'true', 'Ring reefs and lagoons a meter or two above sea level.'],
  ['Bora Bora', 'French Polynesia', -16.5, -151.74, 15, 'true', 'An eroded volcano inside a lagoon and barrier reef.'],
  ['Sierra Negra', 'Galápagos, Ecuador', -0.83, -91.13, 30, 'swir', 'A broad shield volcano with one of the largest calderas in the islands.'],
  ['Dallol and the Danakil', 'Ethiopia', 14.24, 40.3, 25, 'geo', 'Salt flats and acid springs in one of the lowest, hottest places on land.'],
  ['Toshka Lakes', 'Egypt', 23.1, 30.9, 60, 'ndwi', 'Overflow from Lake Nasser pooled in desert basins. Their size changes year to year.'],
  ['Inner Niger Delta', 'Mali', 15.1, -4.2, 60, 'cir', 'A seasonal wetland in the Sahel that swells after the rains.'],
  ['Pantanal', 'Brazil', -17.6, -57.4, 40, 'cir', 'The largest tropical wetland, a mosaic of lakes, forest and flooded grassland.'],
  ['Iguazú Falls', 'Argentina and Brazil', -25.695, -54.437, 12, 'true', 'The river drops over a basalt edge almost 3 km wide.'],
  ['Mount Taranaki', 'New Zealand', -39.296, 174.064, 30, 'ndvi', 'A near-perfect circle. Protected forest inside the park boundary, dairy pasture outside.'],
  ['Klyuchevskaya', 'Kamchatka, Russia', 56.06, 160.64, 40, 'swir', 'The tallest active volcano in Eurasia, surrounded by a cluster of others.'],
  ['Lake Urmia', 'Iran', 37.6, 45.5, 80, 'true', 'A shrinking salt lake crossed by a causeway. Its color shifts with salinity.'],
  ['Manicouagan Crater', 'Quebec, Canada', 51.4, -68.7, 90, 'true', 'An impact crater more than 200 million years old, now a ring-shaped reservoir.'],
  ['Miami and the Everglades', 'Florida, United States', 25.77, -80.4, 30, 'cir', 'The city grid ends at a levee, with the Everglades on the other side.'],
  ['Lake Mead', 'Nevada, United States', 36.1, -114.6, 40, 'true', 'The reservoir behind Hoover Dam. A pale band on the shore marks how far it has dropped.'],
  ['Imperial Valley border', 'United States and Mexico', 32.66, -115.45, 30, 'ndvi', 'The border shows as a change in field size and pattern between Calexico and Mexicali.'],
  ['Rann of Kutch', 'Gujarat, India', 23.9, 70.0, 60, 'true', 'A seasonal salt marsh that floods in the monsoon and dries white.'],
  ['Sognefjord', 'Norway', 61.15, 6.6, 40, 'true', 'The longest fjord in Norway, with glaciers on the plateau above it.'],
  ['Camargue', 'France', 43.5, 4.55, 30, 'true', 'The Rhône delta: rice fields, lagoons and pink salt pans.'],
  ['San Joaquin Valley orchards', 'California, United States', 36.3, -119.7, 20, 'agri', 'A patchwork of orchards, vineyards and row crops on a one-mile grid.'],
  ['Port of Rotterdam', 'Netherlands', 51.95, 4.05, 20, 'urban', 'Europe’s largest port, extended into the North Sea on reclaimed land.'],
  ['Suez Canal', 'Egypt', 30.55, 32.31, 25, 'true', 'The canal and its newer parallel channel, with ships waiting in the lakes.'],
  ['Mount Bromo', 'Java, Indonesia', -7.94, 112.95, 20, 'true', 'Young cones inside a much older caldera filled with a sea of sand.'],
  ['Lake Titicaca', 'Peru and Bolivia', -15.8, -69.5, 60, 'true', 'The highest large lake in the world, at 3,800 m.'],
  ['Torres del Paine', 'Chile', -51.0, -73.1, 30, 'true', 'Granite towers, glaciers and lakes in different shades of meltwater blue.'],
  ['Cape Town', 'South Africa', -33.95, 18.45, 25, 'true', 'The city around Table Mountain, on the Atlantic coast.'],
  ['Etosha Pan', 'Namibia', -18.8, 16.3, 80, 'true', 'A white salt pan 120 km long that briefly holds water after heavy rain.'],
  ['Victoria Falls', 'Zambia and Zimbabwe', -17.925, 25.857, 12, 'true', 'The Zambezi drops into a narrow gorge and zigzags away through older ones.'],
  ['Kilimanjaro', 'Tanzania', -3.07, 37.35, 30, 'cir', 'Rings of farmland, forest, moorland and bare rock climb to a shrinking ice cap.'],
  ['Volga Delta', 'Russia', 45.8, 47.9, 50, 'cir', 'Hundreds of channels fan into the Caspian Sea.'],
  ['Tengger Desert solar park', 'Ningxia, China', 37.55, 105.05, 20, 'true', 'Dark blocks of solar panels laid out across pale desert.'],
  ['Bhadla Solar Park', 'Rajasthan, India', 27.54, 71.92, 20, 'true', 'One of the largest solar parks on Earth, in the Thar Desert.'],
  ['Carrizo Plain solar farms', 'California, United States', 35.38, -120.07, 20, 'true', 'Utility-scale solar arrays on a dry plain beside the San Andreas Fault.'],
  ['Ivanpah', 'California, United States', 35.557, -115.47, 12, 'true', 'Three fields of mirrors, each focused on a central tower.'],
  ['Las Vegas', 'Nevada, United States', 36.12, -115.17, 20, 'urban', 'A city surrounded by desert, with an abrupt edge on every side.'],
  ['Bosphorus', 'Istanbul, Türkiye', 41.05, 29.03, 20, 'true', 'The strait between Europe and Asia, crossed by three bridges.'],
  ['Lake Natron', 'Tanzania', -2.42, 36.0, 40, 'true', 'A soda lake stained red by salt-loving microbes.'],
  ['Laguna Colorada', 'Bolivia', -22.2, -67.78, 20, 'true', 'A shallow red lake with white borax islands, high in the Andes.'],
  ['Mount St. Helens', 'Washington, United States', 46.2, -122.18, 25, 'cir', 'The 1980 blast zone still shows north of the crater as thinner vegetation.'],
  ['Athabasca oil sands', 'Alberta, Canada', 57.0, -111.5, 40, 'geo', 'Open-pit mines and tailings ponds cut into boreal forest.'],
  ['Tokachi Plain', 'Hokkaido, Japan', 42.9, 143.2, 20, 'agri', 'Neat field blocks divided by windbreak forest strips.'],
];

/* ================= small helpers ================= */
const $ = (s, r = document) => r.querySelector(s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k === 'style') e.style.cssText = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(k));
  return e;
}
const hexRgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const fmtLat = v => Math.abs(v).toFixed(4) + '° ' + (v >= 0 ? 'N' : 'S');
const fmtLon = v => Math.abs(v).toFixed(4) + '° ' + (v >= 0 ? 'E' : 'W');
const fmtLL = ll => fmtLat(ll[1]) + ' ' + fmtLon(ll[0]);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const fmtDate = d => d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
const fmtTime = d => String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0') + ' UTC';
function toast(msg, ok) {
  const t = h('div', { class: 'toast glass' + (ok ? ' ok' : ''), role: 'status' }, msg);
  $('#toasts').append(t);
  setTimeout(() => t.remove(), ok ? 3800 : 7000);
}
function setStatus(msg) { const s = $('#status'); s.hidden = !msg; s.textContent = msg || ''; }

if (!window.ol || !window.GeoTIFF) {
  document.getElementById('place-name').textContent = 'Map library did not load';
  document.getElementById('place-blurb').textContent = 'The map library and the imagery both load from the internet. Check the connection and reload.';
  return;
}

/* ================= state ================= */
const S = {
  place: null, lonlat: null, items: [], item: null,
  proj: null, extent: null, scale: 0.0001, offset: 0,
  modeId: 'true', custom: ['B12', 'B8A', 'B04'], single: 'B08', armed: null,
  stretch: { lo: 0, hi: 0.3, ga: 1.5 }, auto: true,
  layer: null, info: null, old: [], gen: 0, dropToken: 0,
  pins: [], pinSeq: 0, files: new Map(), opened: [],
  guess: { on: false, active: false, ll: null }, bag: [], follow: true,
  countries: null,
};
const PIN_COLORS = ['#ffd23f', '#8cc4ff', '#ff8fc7'];
/* The panel covers the left of the picture on wide screens, so views are centred on the part that stays open. */
const openPadding = () => [0, 0, 0, matchMedia('(max-width: 860px)').matches ? 0 : Math.round($('#panel').getBoundingClientRect().right)];

/* ================= maps ================= */
const pinSource = new ol.source.Vector();
const pinLayer = new ol.layer.Vector({
  source: pinSource, zIndex: 10,
  style: {
    'circle-radius': 9, 'circle-fill-color': ['get', 'color'], 'circle-stroke-color': '#050817', 'circle-stroke-width': 2,
    'text-value': ['get', 'label'], 'text-font': '600 12px Jost, sans-serif', 'text-fill-color': '#050817', 'text-offset-y': 1,
  },
});
const map = new ol.Map({
  target: 'map', layers: [pinLayer],
  controls: [new ol.control.Zoom(), new ol.control.ScaleLine({ units: 'metric', minWidth: 90 })],
  view: new ol.View({ center: [0, 0], zoom: 2 }),
});

const landSource = new ol.source.Vector();
const markSource = new ol.source.Vector();
const mini = new ol.Map({
  target: 'mini-map', controls: [],
  layers: [
    new ol.layer.Vector({ source: landSource, style: { 'fill-color': '#1b2650' } }),
    new ol.layer.Tile({ source: new ol.source.XYZ({ url: CFG.miniTiles, maxZoom: 12, wrapX: true, transition: 150 }) }),
    new ol.layer.Vector({ source: landSource, style: { 'stroke-color': 'rgba(243,246,255,.42)', 'stroke-width': 0.7 } }),
    new ol.layer.Vector({
      source: markSource,
      style: [
        { filter: ['==', ['get', 'kind'], 'footprint'], style: { 'stroke-color': 'rgba(140,196,255,.9)', 'stroke-width': 1.3, 'fill-color': 'rgba(140,196,255,.08)' } },
        { filter: ['==', ['get', 'kind'], 'viewbox'], style: { 'stroke-color': '#ffffff', 'stroke-width': 1.5, 'fill-color': 'rgba(255,255,255,.12)' } },
        { filter: ['==', ['get', 'kind'], 'line'], style: { 'stroke-color': '#ffffff', 'stroke-width': 1.5, 'stroke-line-dash': [5, 4] } },
        { filter: ['==', ['get', 'kind'], 'here'], style: { 'circle-radius': 5, 'circle-fill-color': '#4c9dff', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 } },
        { filter: ['==', ['get', 'kind'], 'guess'], style: { 'circle-radius': 5, 'circle-fill-color': '#ffd23f', 'circle-stroke-color': '#050817', 'circle-stroke-width': 2 } },
      ],
    }),
  ],
  view: new ol.View({ center: [0, 2500000], zoom: 0.4, minZoom: 0, maxZoom: 13, enableRotation: false }),
});
const dropHere = h('button', { class: 'drop-here', type: 'button' }, 'Drop here');
const dropOverlay = new ol.Overlay({ element: dropHere, stopEvent: true });
mini.addOverlay(dropOverlay);

fetch(CFG.countries).then(r => r.json()).then(topo => {
  const feats = new ol.format.TopoJSON({ layers: ['countries'] }).readFeatures(topo);
  S.countries = feats.map(f => ({ name: f.get('name'), geom: f.getGeometry().clone() }));     // kept in lon/lat for lookups
  feats.forEach(f => f.getGeometry().transform('EPSG:4326', 'EPSG:3857'));
  landSource.addFeatures(feats);
  if (S.lonlat && !S.guess.active) renderPlace();
}).catch(() => {});

function countryAt(ll) {
  if (!S.countries) return null;
  for (const c of S.countries) if (c.geom.intersectsCoordinate(ll)) return c.name;
  return null;
}

/* ================= reading the rasters =================
   Each band is its own cloud-optimized GeoTIFF with internal overviews. The archive is not consistent about
   block sizes or overview counts between bands (B11 differs from the other 20 m bands, for one), so tiles are
   cut here: for every map tile, read the matching window from each band at the best overview and stack them. */
let pool = null, poolProven = false;
try { pool = new GeoTIFF.Pool(Math.max(2, Math.min(4, navigator.hardwareConcurrency || 2))); } catch (e) { pool = null; }

function openBand(href) {
  if (!S.files.has(href)) {
    S.files.set(href, (async () => {
      const tiff = await GeoTIFF.fromUrl(href);
      const n = await tiff.getImageCount(), first = await tiff.getImage(0);
      const o = first.getOrigin(), res = first.getResolution()[0], width = first.getWidth();
      const levels = [];
      for (let i = 0; i < n; i++) {
        const img = i ? await tiff.getImage(i) : first;
        if ((img.fileDirectory.NewSubfileType || 0) & 4) continue;                     // skip mask images
        img.tiles = {};                                                                // let geotiff.js keep decoded blocks; trimmed below
        levels.push({ img, res: res * width / img.getWidth() });
      }
      const file = { href, ox: o[0], oy: o[1], res, width, height: first.getHeight(), levels };
      S.opened.push(file);
      return file;
    })());
    S.files.get(href).catch(() => S.files.delete(href));
  }
  return S.files.get(href);
}
/* Neighbouring map tiles often share one stored block, so decoded blocks are kept. Drop them all once there are many. */
function trimDecoded(keep) {
  let px = 0;
  for (const f of S.opened) for (const l of f.levels) {
    if (keep && !keep.has(f.href)) l.img.tiles = {};                                   // bands the current view no longer uses
    px += Object.keys(l.img.tiles || {}).length * l.img.getTileWidth() * l.img.getTileHeight();
  }
  if (px > 64e6) for (const f of S.opened) for (const l of f.levels) l.img.tiles = {};  // about 130 MB of 16-bit blocks
}
/* Decode in web workers when they work; fall back to the main thread if they never answer. */
async function readWindow(img, opts) {
  if (!pool || poolProven) return img.readRasters(pool ? { ...opts, pool } : opts);
  let timer;
  const guard = new Promise(res => { timer = setTimeout(() => res(null), 15000); });
  const got = await Promise.race([img.readRasters({ ...opts, pool }).then(v => { poolProven = true; return v; }), guard]);
  clearTimeout(timer);
  if (got) return got;
  if (!poolProven) pool = null;
  return img.readRasters(opts);
}
/* A tile source over one or more band files. Output is float DN per band plus a 0/255 valid-data band. */
function bandSource(hrefs, finest, extent, onError, smooth = true) {
  const mult = finest === 10 ? [16, 8, 4, 2, 1] : finest === 20 ? [8, 4, 2, 1] : [4, 2, 1];
  const resolutions = mult.map(m => m * finest);
  const tileSizes = resolutions.map(() => finest === 60 ? 256 : 512);
  const ox = extent[0], oy = extent[3], n = hrefs.length;
  trimDecoded(new Set(hrefs));
  return new ol.source.DataTile({
    projection: S.proj, wrapX: false, interpolate: smooth, bandCount: n + 1, transition: 200,
    tileGrid: new ol.tilegrid.TileGrid({ extent, origin: [ox, oy], resolutions, tileSizes }),
    loader: async (z, x, y, options) => {
      const R = resolutions[z], T = tileSizes[z], left = x * T * R, top = y * T * R, signal = options && options.signal;
      try {
        const rasters = await Promise.all(hrefs.map(async href => {
          const f = await openBand(href);
          let lv = f.levels[0];
          for (const l of f.levels) if (l.res <= R * 1.03) lv = l;                        // coarsest overview that still has the detail
          const k = 1 / lv.res;
          const win = [Math.round(left * k), Math.round(top * k), Math.round((left + T * R) * k), Math.round((top + T * R) * k)];
          const out = await readWindow(lv.img, { window: win, width: T, height: T, samples: [0], fillValue: 0, signal });
          return out[0];
        }));
        const px = T * T, step = n + 1, data = new Float32Array(px * step);
        for (let i = 0, j = 0; i < px; i++, j += step) {
          let any = 0;
          for (let b = 0; b < n; b++) { const v = rasters[b][i]; data[j + b] = v; any |= v; }
          data[j + n] = any ? 255 : 0;                                                   // 0 in every band is the no-data value
        }
        trimDecoded();
        return data;
      } catch (err) {
        if (!(signal && signal.aborted) && onError) onError(err);
        throw err;
      }
    },
  });
}

/* ================= finding scenes ================= */
async function stacSearch(lon, lat, cloud) {
  const end = new Date(), start = new Date(end.getTime() - CFG.lookbackDays * 864e5);
  const body = {
    collections: [CFG.collection],
    intersects: { type: 'Point', coordinates: [lon, lat] },
    datetime: start.toISOString() + '/' + end.toISOString(),
    query: { 'eo:cloud_cover': { lt: cloud } },
    sortby: [{ field: 'properties.datetime', direction: 'desc' }],
    limit: 36,
  };
  const r = await fetch(CFG.stac, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error('Earth Search answered ' + r.status);
  const j = await r.json();
  return (j.features || []).filter(f => f.assets && f.assets.red && f.assets.red.href && f.properties && f.properties.datetime);
}
/* A point can sit in the overlap of several MGRS tiles. Keep the tile where the point is most central, newest pass first. */
function pickTile(feats, lon, lat) {
  const tiles = new Map();
  for (const f of feats) {
    const code = f.properties['grid:code'] || f.id.split('_')[1];
    if (!tiles.has(code)) tiles.set(code, []);
    tiles.get(code).push(f);
  }
  let best = null, bestD = Infinity;
  for (const list of tiles.values()) {
    const c = list[0].properties['proj:centroid'], b = list[0].bbox;
    const cl = c ? [c.lon, c.lat] : [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    const d = ol.sphere.getDistance([lon, lat], cl);
    if (d < bestD) { bestD = d; best = list; }
  }
  const seen = new Set(), out = [];
  for (const f of best) {
    const day = f.properties.datetime.slice(0, 10);
    if (seen.has(day)) continue;
    seen.add(day); out.push(f);
    if (out.length === 10) break;
  }
  return out;
}
async function findScenes(lon, lat) {
  for (const cloud of CFG.cloudSteps) {
    const feats = await stacSearch(lon, lat, cloud);
    if (feats.length) return pickTile(feats, lon, lat);
  }
  return [];
}

/* ================= dropping ================= */
function nextPlace() {
  if (!S.bag.length) S.bag = PLACES.map((_, i) => i).sort(() => Math.random() - 0.5);
  const p = PLACES[S.bag.pop()];
  return { name: p[0], region: p[1], lat: p[2], lon: p[3], res: p[4], mode: p[5], blurb: p[6] };
}
function randomLandPoint() {
  for (let i = 0; i < 400; i++) {
    const lon = Math.random() * 360 - 180;
    const lat = Math.asin(Math.random() * 1.75 - 0.82) * 180 / Math.PI;       // equal-area sampling, roughly 55S to 68N
    if (!S.countries || countryAt([lon, lat])) return [lon, lat];
  }
  return [Math.random() * 360 - 180, Math.random() * 100 - 40];
}

/* Resolves to 'ok', 'none' (no usable pass there), 'error' (catalog unreachable) or 'stale' (a newer drop took over). */
async function dropAt(lon, lat, place) {
  const token = ++S.dropToken;
  dropOverlay.setPosition(undefined);
  setStatus('Searching the Sentinel-2 archive');
    const giveUp = outcome => { if (token === S.dropToken) { setStatus(''); if (S.place) renderPlace(); } return token === S.dropToken ? outcome : 'stale'; };
  let items;
  try { items = await findScenes(lon, lat); }
  catch (e) {
    if (token === S.dropToken) toast('Could not reach the Sentinel-2 catalog (' + e.message + '). Check your connection and try again.');
    return giveUp('error');
  }
  if (token !== S.dropToken) return 'stale';
  if (!items.length) return giveUp('none');
  S.place = place || { name: null, region: null, lat, lon, res: 20, mode: null, blurb: null };
  S.lonlat = [lon, lat];
  S.items = items;
  S.guess.active = S.guess.on; S.guess.ll = null;
  clearPins();
  showScene(items[0], true);
  try { history.replaceState(null, '', S.guess.active ? '#' : '#' + lat.toFixed(4) + ',' + lon.toFixed(4)); } catch (e) { /* file pages may refuse */ }
  return 'ok';
}
async function dropCurated() {
  for (let i = 0; i < 3; i++) {
    const p = nextPlace(), out = await dropAt(p.lon, p.lat, p);
    if (out !== 'none') return;
  }
  toast('The last three places tried had no clear pass. Try another.');
}
async function dropWild() {
  for (let i = 0; i < 6; i++) {
    const [lon, lat] = randomLandPoint(), out = await dropAt(lon, lat, null);
    if (out !== 'none') return;
  }
  toast('Six random points in a row had no clear pass. Try again.');
}
async function dropUser(lon, lat) {
  if (await dropAt(lon, lat, null) === 'none') toast('No clear Sentinel-2 pass found there in the last 18 months. Open ocean is not imaged.');
}

/* ================= showing a scene ================= */
function sceneExtent(item) {
  const a = item.assets.red, t = a['proj:transform'], sh = a['proj:shape'];
  if (t && sh) return [t[2], t[5] + t[4] * sh[0], t[2] + t[0] * sh[1], t[5]];
  return null;
}
/* DN to reflectance. In this collection the 1000 DN offset of processing baseline 04.00+ is already removed from the
   pixel values when earthsearch:boa_offset_applied is true, whatever raster:bands says. Checked against the data. */
function calibration(item) {
  const rb = (item.assets.red['raster:bands'] || [{}])[0];
  return { scale: rb.scale || 0.0001, offset: item.properties['earthsearch:boa_offset_applied'] === true ? 0 : (rb.offset || 0) };
}
function showScene(item, fly) {
  const p = item.properties;
  const code = p['proj:code'] || ('EPSG:' + p['proj:epsg']);
  const proj = ol.proj.get(code);
  if (!proj) { toast('This scene uses a projection the viewer does not know (' + code + ').'); return; }
  const sameGrid = S.proj === code && !fly;
  S.item = item; S.proj = code;
  const cal = calibration(item);
  S.scale = cal.scale; S.offset = cal.offset;
  S.files.clear(); S.opened = [];

  const target = ol.proj.transform(S.lonlat, 'EPSG:4326', code);
  const ext = sceneExtent(item) || [target[0] - 54900, target[1] - 54900, target[0] + 54900, target[1] + 54900];
  S.extent = ext;
  if (!sameGrid) {
    clearImagery();
    const res = S.place.res || 20, pad = 15000;
    const view = new ol.View({
      projection: proj, center: target, resolution: fly ? Math.min(res * 5, 150) : res,
      extent: [ext[0] - pad, ext[1] - pad, ext[2] + pad, ext[3] + pad], constrainOnlyCenter: true,
      minResolution: 1.25, maxResolution: 260, enableRotation: false, padding: openPadding(),
    });
    map.setView(view);
    view.on(['change:center', 'change:resolution'], scheduleViewbox);
    if (fly) view.animate({ resolution: res, duration: 2600, easing: ol.easing.easeOut });
  }
  applyMode();
  renderPlace(); renderDates(); renderScene(); renderMini(true);
}

function clearImagery() {
  for (const l of [...S.old, S.layer]) if (l) { map.removeLayer(l); const s = l.getSource(); l.dispose(); if (s) s.dispose(); }
  S.old = []; S.layer = null;
}

/* What the current mode needs: which bands, and how to color them. */
function currentSpec() {
  if (S.modeId === 'custom') return { kind: 'rgb', bands: S.custom, name: 'Custom composite' };
  if (S.modeId === 'single') return { kind: 'gray', bands: [S.single], name: S.single };
  return MODE[S.modeId];
}
function specBands(spec) { return spec.kind === 'index' ? [spec.a, spec.b] : (spec.bands || []); }

function applyMode() {
  const item = S.item; if (!item) return;
  const spec = currentSpec(), gen = ++S.gen;
  let source, style, info, failed = false;
  const onTileError = err => {
    if (failed || gen !== S.gen) return;
    failed = true;
    toast('Some of this view could not be read from the archive (' + ((err && err.message) || 'network error') + '). Pan or switch views to retry.');
  };
  if (spec.kind === 'scl') {
    if (!item.assets.scl) { toast('This scene has no classification layer.'); return; }
    source = bandSource([item.assets.scl.href], 20, S.extent, onTileError, false);
    style = { color: ['palette', ['band', 1], SCL.map(c => c[1])] };
    info = { kind: 'scl', order: [], spec };
  } else {
    const order = [...new Set(specBands(spec))];
    const missing = order.find(id => !item.assets[BAND[id].key]);
    if (missing) { toast('This scene is missing band ' + missing + '.'); return; }
    source = bandSource(order.map(id => item.assets[BAND[id].key].href), Math.min(...order.map(id => BAND[id].res)), S.extent, onTileError);
    const pos = id => order.indexOf(id) + 1;
    const refl = id => ['+', ['*', ['band', pos(id)], S.scale], S.offset];
    const alpha = ['/', ['band', order.length + 1], 255];
    const st = x => ['^', ['clamp', ['/', ['-', x, ['var', 'lo']], ['-', ['var', 'hi'], ['var', 'lo']]], 0, 1], ['var', 'ig']];
    if (spec.kind === 'rgb') {
      style = { color: ['array', st(refl(spec.bands[0])), st(refl(spec.bands[1])), st(refl(spec.bands[2])), alpha] };
    } else if (spec.kind === 'gray') {
      const v = st(refl(spec.bands[0]));
      style = { color: ['array', v, v, v, alpha] };
    } else {
      const a = refl(spec.a), b = refl(spec.b);
      const ramp = ['interpolate', ['linear'], ['/', ['-', a, b], ['+', a, b]]];
      for (const [v, c] of spec.ramp) ramp.push(v, [...hexRgb(c), 1]);
      style = { color: ['case', ['>', ['band', order.length + 1], 0], ramp, [0, 0, 0, 0]] };
    }
    style.variables = stretchVars();
    info = { kind: spec.kind, order, spec };
  }
  const layer = new ol.layer.WebGLTile({ source, style, cacheSize: 32 });
  if (S.layer) S.old.push(S.layer);
  S.layer = layer; S.info = info;
  map.getLayers().insertAt(map.getLayers().getLength() - 1, layer);          // under the pins, over the previous view
  setStatus('Reading ' + (spec.kind === 'scl' ? 'the classification layer' : info.order.join(' + ')) + ' from the archive');
  // keep the previous picture underneath until the new one has drawn
  const settle = () => {
    if (gen !== S.gen) return;
    for (const l of S.old) { map.removeLayer(l); const s = l.getSource(); l.dispose(); if (s) s.dispose(); }
    S.old = [];
    setStatus('');
    if (S.auto) autoStretch();
  };
  const afterDraw = () => {
    map.once('rendercomplete', () => {
      const v = map.getView();
      if (!v.getAnimating()) return settle();
      const wait = () => { if (v.getAnimating()) return setTimeout(wait, 200); map.once('rendercomplete', settle); map.render(); };
      wait();
    });
    map.render();
  };
  afterDraw();
  setTimeout(() => { if (gen === S.gen) setStatus(''); }, 25000);          // never leave the banner up if the network stalls
  renderModes(); renderStretch();
}

function stretchVars() { return { lo: S.stretch.lo, hi: Math.max(S.stretch.hi, S.stretch.lo + 0.01), ig: 1 / S.stretch.ga }; }
function pushStretch() { if (S.layer && S.info && S.info.kind !== 'scl') S.layer.updateStyleVariables(stretchVars()); }

/* Fit the stretch to the pixels currently on screen. RGB keeps a zero black point so hues stay honest. */
function autoStretch() {
  const info = S.info;
  if (!info || !S.layer || info.kind === 'index' || info.kind === 'scl') return;
  const size = map.getSize(); if (!size) return;
  const n = info.order.length, vals = [], x0 = openPadding()[3];
  for (let gy = 0; gy < 26; gy++) for (let gx = 0; gx < 38; gx++) {
    const d = S.layer.getData([x0 + (gx + 0.5) / 38 * (size[0] - x0), (gy + 0.5) / 26 * size[1]]);
    if (!d || !d[n]) continue;
    for (let i = 0; i < n; i++) vals.push(d[i] * S.scale + S.offset);
  }
  if (vals.length < 90) return;
  vals.sort((a, b) => a - b);
  const q = p => vals[Math.floor(p * (vals.length - 1))];
  // a few very bright pixels (salt, cloud, snow) should clip rather than darken everything else
  const hi = clamp(Math.min(q(0.99) * 1.05, q(0.9) * 1.8), 0.08, 1.3);
  S.stretch.hi = Math.round(hi * 200) / 200;
  S.stretch.lo = info.kind === 'gray' ? Math.round(clamp(q(0.01), 0, hi * 0.6) * 200) / 200 : 0;
  pushStretch(); renderStretch();
}

/* ================= panel rendering ================= */
function renderPlace() {
  if (!S.item) return;
  const g = S.guess.active, p = S.place, ll = S.lonlat;
  const country = countryAt(ll), q = S.item.properties, when = new Date(q.datetime);
  $('#place-kicker').textContent = fmtDate(when) + ', ' + fmtTime(when);
  $('#place-ll').textContent = g ? '' : fmtLL(ll);
  $('#place-name').textContent = g ? 'Location hidden' : (p.name || country || fmtLL(ll));
  const meta = $('#meta'); meta.textContent = '';
  for (const [k, v] of [['Region', !g && p.name ? p.region : null], ['Cloud', q['eo:cloud_cover'] != null ? q['eo:cloud_cover'].toFixed(1) + '%' : null], ['View', currentSpec().name]]) if (v) meta.append(h('span', { 'data-k': k }, h('b', {}, k), v));
  $('#place-blurb').textContent = g ? 'Switch views for clues, then click the locator map to set a guess.' : (p.blurb || '');
  $('#place-blurb').hidden = !g && !p.blurb;
  const tm = $('#try-mode');
  tm.hidden = g || !p.mode || p.mode === S.modeId || p.mode === 'true';
  if (!tm.hidden) tm.textContent = 'Suggested view: ' + MODE[p.mode].name;
  $('#guess-box').hidden = !g;
  if (g) {
    $('#guess-text').textContent = S.guess.ll ? 'Guess set at ' + fmtLL(S.guess.ll) + '. Click the locator map again to move it.' : 'No guess yet. Click the locator map to set one.';
    $('#btn-reveal').textContent = S.guess.ll ? 'Show the distance' : 'Show the location';
  }
  $('#scene').hidden = g;
  $('#mini-label').textContent = g ? 'Set a guess' : (country || 'Open water');
}

function renderDates() {
  const box = $('#dates'); box.textContent = '';
  for (const it of S.items) {
    const d = new Date(it.properties.datetime), cc = it.properties['eo:cloud_cover'];
    box.append(h('button', { class: 'date', 'aria-pressed': String(it === S.item), title: it.id, onclick: () => { if (it !== S.item) { clearPins(); showScene(it, false); } } },
      fmtDate(d), h('span', {}, (cc == null ? '?' : cc.toFixed(cc < 10 ? 1 : 0)) + '% cloud')));
  }
  $('#pass-note').textContent = S.items.length + (S.items.length === 1 ? ' clear pass' : ' clear passes');
  $('#gif-row').hidden = $('#gif-note').hidden = S.items.length < 2;
}

function renderScene() {
  const p = S.item.properties, d = new Date(p.datetime);
  const solar = new Date(d.getTime() + S.lonlat[0] / 15 * 3600e3);
  const hhmm = x => String(x.getUTCHours()).padStart(2, '0') + ':' + String(x.getUTCMinutes()).padStart(2, '0');
  const rows = [
    ['Acquired', fmtDate(d) + ', ' + hhmm(d) + ' UTC, about ' + hhmm(solar) + ' local solar time'],
    ['Satellite', (p.platform || '').replace('sentinel-', 'Sentinel-').replace(/[abc]$/, s => s.toUpperCase()) + ', MSI'],
    ['MGRS tile', (p['grid:code'] || '').replace('MGRS-', '') + ', ' + S.proj],
    ['Cloud cover', p['eo:cloud_cover'] != null ? p['eo:cloud_cover'].toFixed(1) + '%' : 'not reported'],
    ['Sun', p['view:sun_elevation'] != null ? p['view:sun_elevation'].toFixed(1) + '° above the horizon, azimuth ' + p['view:sun_azimuth'].toFixed(0) + '°' : 'not reported'],
    ['Processing', 'L2A surface reflectance, baseline ' + (p['s2:processing_baseline'] || '?')],
    ['Scene ID', S.item.id],
  ];
  const dl = $('#scene-dl'); dl.textContent = '';
  for (const [k, v] of rows) dl.append(h('dt', {}, k), h('dd', {}, v));
  const parts = [
    ['Vegetation', p['s2:vegetation_percentage'], '#3a9d4a'], ['Bare', p['s2:not_vegetated_percentage'], '#c9a45c'],
    ['Water', p['s2:water_percentage'], '#2f6fd0'], ['Snow', p['s2:snow_ice_percentage'], '#d9e9f5'],
    ['Cloud', p['eo:cloud_cover'], '#9aa3ab'],
  ].filter(x => x[1] != null && x[1] >= 0.5);
  const sum = parts.reduce((s, x) => s + x[1], 0);
  if (sum < 99.5 && parts.length) parts.push(['Other', 100 - sum, '#4a5687']);
  const bar = $('#cover'), key = $('#cover-key'); bar.textContent = ''; key.textContent = '';
  bar.hidden = key.hidden = !parts.length;
  for (const [name, v, c] of parts) {
    bar.append(h('span', { style: 'width:' + v + '%;background:' + c, title: name + ' ' + v.toFixed(0) + '%' }));
    key.append(h('span', { style: '--c:' + c }, name + ' ' + v.toFixed(0) + '%'));
  }
}

function renderModes() {
  const rgb = $('#chips-rgb'), idx = $('#chips-idx'); rgb.textContent = ''; idx.textContent = '';
  let n = 0;
  for (const m of MODES) {
    const key = m.kind === 'rgb' ? ++n : null;
    const b = h('button', { class: 'chip', 'aria-pressed': String(S.modeId === m.id), onclick: () => setMode(m.id) }, m.name, key ? h('kbd', {}, String(key)) : null);
    (m.kind === 'rgb' ? rgb : idx).append(b);
  }
  const spec = currentSpec();
  const vm = $('#meta [data-k=View]'); if (vm) vm.lastChild.textContent = spec.name;
  $('#mode-note').textContent = spec.note || (spec.kind === 'gray'
    ? BAND[S.single].name + ', centered at ' + BAND[S.single].nm + ' nm, ' + BAND[S.single].res + ' m pixels.'
    : 'A custom composite. Choose a channel below, then a band.');
  // band grid, tagged with the role each band plays in the current view
  const role = {};
  if (spec.kind === 'rgb') ['r', 'g', 'b'].forEach((c, i) => { (role[spec.bands[i]] = role[spec.bands[i]] || []).push(c); });
  if (spec.kind === 'gray') role[spec.bands[0]] = ['k'];
  if (spec.kind === 'index') { role[spec.a] = ['k+']; role[spec.b] = ['k−']; }
  const grid = $('#bands'); grid.textContent = '';
  for (const b of BANDS) {
    const btn = h('button', { class: 'band', style: '--c:' + b.c, title: b.id + '  ' + b.name + ', ' + b.nm + ' nm, ' + b.res + ' m', onclick: () => pickBand(b.id) }, b.id, h('i', {}, String(b.nm)), h('i', {}, b.res + ' m'));
    for (const r of role[b.id] || []) btn.append(h('span', { class: 'tag ' + r[0] }, r[0] === 'k' ? (r[1] || '•') : r.toUpperCase()));
    grid.append(btn);
  }
  const rec = $('#recipe'); rec.textContent = '';
  if (spec.kind === 'rgb') {
    ['r', 'g', 'b'].forEach((c, i) => rec.append(h('button', { class: 'slot ' + c, 'aria-pressed': String(S.armed === i), title: 'Change the band on this channel', onclick: () => armSlot(i) }, h('b', {}, c.toUpperCase()), spec.bands[i])));
    rec.append(S.armed != null ? 'Now choose a band' : 'Click a channel to change its band');
  } else if (spec.kind === 'index') {
    rec.append('(' + spec.a + ' − ' + spec.b + ') / (' + spec.a + ' + ' + spec.b + ')');
  } else if (spec.kind === 'gray') {
    rec.append(h('button', { class: 'btn small', onclick: () => { S.armed = 0; S.modeId = 'custom'; applyMode(); } }, 'Build a composite'));
  } else {
    rec.append('Classified by Sen2Cor at 20 m');
  }
  const tm = $('#try-mode');
  if (S.place && !tm.hidden && S.place.mode === S.modeId) tm.hidden = true;
}

function setMode(id) { S.armed = null; S.modeId = id; applyMode(); }
function armSlot(i) {
  const spec = currentSpec();
  if (S.modeId !== 'custom') S.custom = [...spec.bands];
  S.armed = S.armed === i ? null : i;
  if (S.modeId !== 'custom') { S.modeId = 'custom'; applyMode(); } else renderModes();
}
function pickBand(id) {
  if (S.armed == null) { S.single = id; S.modeId = 'single'; applyMode(); return; }
  S.custom[S.armed] = id;
  S.armed = S.armed < 2 ? S.armed + 1 : null;
  S.modeId = 'custom'; applyMode();
}

function renderStretch() {
  const kind = S.info ? S.info.kind : 'rgb', spec = currentSpec();
  const usesStretch = kind === 'rgb' || kind === 'gray';
  $('#sliders').hidden = !usesStretch; $('#btn-auto').hidden = !usesStretch;
  $('#btn-auto').setAttribute('aria-pressed', String(S.auto));
  $('#s-lo').value = S.stretch.lo; $('#s-hi').value = S.stretch.hi; $('#s-ga').value = S.stretch.ga;
  $('#o-lo').textContent = S.stretch.lo.toFixed(3); $('#o-hi').textContent = S.stretch.hi.toFixed(3); $('#o-ga').textContent = S.stretch.ga.toFixed(2);
  const lg = $('#legend'); lg.textContent = ''; lg.hidden = usesStretch;
  if (kind === 'index') {
    const r = spec.ramp, lo = r[0][0], hi = r[r.length - 1][0];
    const stops = r.map(([v, c]) => c + ' ' + ((v - lo) / (hi - lo) * 100).toFixed(1) + '%').join(', ');
    lg.append(h('div', { class: 'bar', style: 'background:linear-gradient(90deg,' + stops + ')' }),
      h('div', { class: 'ticks' }, h('span', {}, lo.toFixed(1)), h('span', {}, ((lo + hi) / 2).toFixed(2)), h('span', {}, hi.toFixed(1))));
  } else if (kind === 'scl') {
    lg.append(h('ul', {}, SCL.slice(1).map(([name, c]) => h('li', { style: '--c:' + c }, name))));
  }
}
for (const [id, key] of [['s-lo', 'lo'], ['s-hi', 'hi'], ['s-ga', 'ga']]) {
  $('#' + id).addEventListener('input', e => { S.stretch[key] = +e.target.value; S.auto = false; pushStretch(); renderStretch(); });
}
$('#btn-auto').addEventListener('click', () => { S.auto = true; autoStretch(); renderStretch(); });

/* ================= corner locator ================= */
function setMark(kind, geom) {
  const old = markSource.getFeatures().find(f => f.get('kind') === kind);
  if (old) markSource.removeFeature(old);
  if (geom) markSource.addFeature(new ol.Feature({ geometry: geom, kind }));
}
let boxQueued = false;
function scheduleViewbox() { if (!boxQueued) { boxQueued = true; requestAnimationFrame(() => { boxQueued = false; renderViewbox(); }); } }
function renderViewbox(hold) {
  if (!S.proj || S.guess.active) return setMark('viewbox', null);
  const size = map.getSize(); if (!size) return;
  const g = ol.geom.Polygon.fromExtent(map.getView().calculateExtent()).transform(S.proj, 'EPSG:3857');
  setMark('viewbox', g);
  if (S.follow && !hold) followMain(g.getExtent());
}
/* Keep the locator centred on the main view and zoomed so that view fills about a third of it. */
function followMain(e) {
  const ms = mini.getSize(), mv = mini.getView();
  if (!ms || !ms[0]) return;
  const res = Math.max((e[2] - e[0]) / ms[0], (e[3] - e[1]) / ms[1]) * 3.2;
  mv.cancelAnimations();
  mv.setCenter([(e[0] + e[2]) / 2, (e[1] + e[3]) / 2]);
  mv.setResolution(clamp(res, mv.getMinResolution(), mv.getResolutionForZoom(2.6)));
}
const flyMiniHome = () => { const mv = mini.getView(); mv.cancelAnimations(); mv.animate({ center: ol.proj.fromLonLat(S.lonlat), zoom: 4.7, duration: 900 }); };
function setFollow(on) {
  S.follow = on;
  $('#mini-follow').setAttribute('aria-pressed', String(on));
  if (!S.lonlat || S.guess.active) return;
  if (on) renderViewbox(); else flyMiniHome();
}
function renderMini(recenter) {
  const g = S.guess.active;
  setMark('line', null);
  if (g) {
    setMark('footprint', null); setMark('here', null); setMark('viewbox', null);
    setMark('guess', S.guess.ll ? new ol.geom.Point(ol.proj.fromLonLat(S.guess.ll)) : null);
    if (recenter) { mini.getView().cancelAnimations(); mini.getView().animate({ center: [0, 2500000], zoom: 0.4, duration: 600 }); }
    return;
  }
  const geom = S.item && S.item.geometry;
  setMark('footprint', geom ? new ol.format.GeoJSON().readGeometry(geom, { dataProjection: 'EPSG:4326', featureProjection: 'EPSG:3857' }) : null);
  setMark('here', new ol.geom.Point(ol.proj.fromLonLat(S.lonlat)));
  renderViewbox();
  if (recenter && !S.follow) flyMiniHome();
}
// moving the locator by hand hands control back to you
const releaseFollow = () => { if (S.follow && !S.guess.active) { S.follow = false; $('#mini-follow').setAttribute('aria-pressed', 'false'); } };
mini.on('pointerdrag', releaseFollow);
mini.on('dblclick', releaseFollow);
mini.getViewport().addEventListener('wheel', releaseFollow, { passive: true });
$('#mini-follow').addEventListener('click', () => setFollow(!S.follow));
mini.on('singleclick', e => {
  const ll = ol.proj.toLonLat(e.coordinate);
  ll[0] = ((ll[0] + 540) % 360) - 180;
  if (S.guess.active) { S.guess.ll = ll; renderMini(false); renderPlace(); return; }
  const fp = markSource.getFeatures().find(f => f.get('kind') === 'footprint');
  if (fp && fp.getGeometry().intersectsCoordinate(e.coordinate) && S.proj) {
    dropOverlay.setPosition(undefined);
    map.getView().animate({ center: ol.proj.transform(ll, 'EPSG:4326', S.proj), duration: 500 });
  } else {
    dropHere.onclick = () => dropUser(ll[0], ll[1]);
    dropOverlay.setPosition(e.coordinate);
  }
});
$('#mini-size').addEventListener('click', () => {
  const big = $('#mini').classList.toggle('big');
  $('#mini-size').textContent = big ? 'Shrink' : 'Enlarge';
  setTimeout(() => { mini.updateSize(); renderViewbox(); }, 260);
});
function reveal() {
  const guess = S.guess.ll;
  S.guess.active = false;
  renderPlace(); renderMini(!guess);
  if (guess) {
    renderViewbox(true);                                                             // show the result first; following resumes on the next move
    const km = ol.sphere.getDistance(guess, S.lonlat) / 1000;
    setMark('guess', new ol.geom.Point(ol.proj.fromLonLat(guess)));
    const line = new ol.geom.LineString([guess, S.lonlat]); line.transform('EPSG:4326', 'EPSG:3857');
    setMark('line', line);
    mini.getView().fit(line.getExtent(), { padding: [34, 24, 24, 24], maxZoom: 6, duration: 900 });
    toast('The guess was ' + (km < 10 ? km.toFixed(1) : Math.round(km).toLocaleString('en-US')) + ' km from the place.', true);
  }
}
$('#btn-reveal').addEventListener('click', reveal);
$('#guess-toggle').addEventListener('change', e => { S.guess.on = e.target.checked; });

/* ================= pixel readout and spectral probe ================= */
let moveQueued = null;
map.on('pointermove', e => { if (e.dragging) return; moveQueued = e; requestAnimationFrame(() => { if (moveQueued) { readout(moveQueued); moveQueued = null; } }); });
map.getViewport().addEventListener('pointerleave', () => { $('#readout').hidden = true; });
function readout(e) {
  const box = $('#readout'), info = S.info;
  if (!info || !S.layer) return;
  const parts = [];
  if (!S.guess.active) parts.push(h('span', {}, fmtLL(ol.proj.transform(e.coordinate, S.proj, 'EPSG:4326'))));
  const d = S.layer.getData(e.pixel);
  if (d && info.kind === 'scl') {
    parts.push(h('span', {}, h('b', {}, 'SCL'), (SCL[Math.round(d[0])] || ['?'])[0]));
  } else if (d && d[info.order.length]) {
    const r = {};
    info.order.forEach((id, i) => { r[id] = d[i] * S.scale + S.offset; });
    for (const id of specBands(info.spec)) parts.push(h('span', {}, h('b', {}, id), r[id].toFixed(3)));
    if (info.kind === 'index') {
      const a = r[info.spec.a], b = r[info.spec.b];
      parts.push(h('span', { class: 'idx' }, h('b', {}, info.spec.name), (a + b ? (a - b) / (a + b) : 0).toFixed(3)));
    }
  } else if (d) parts.push(h('span', {}, 'no data'));
  box.textContent = ''; box.append(...parts); box.hidden = !parts.length;
}

async function readPixel(href, xy) {
  const f = await openBand(href), img = f.levels[0].img;
  const px = Math.floor((xy[0] - f.ox) / f.res), py = Math.floor((f.oy - xy[1]) / f.res);
  if (px < 0 || py < 0 || px >= f.width || py >= f.height) return null;
  const ras = await readWindow(img, { window: [px, py, px + 1, py + 1], samples: [0] });
  return ras[0][0];
}
map.on('singleclick', async e => {
  if (!S.item) return;
  const item = S.item, xy = e.coordinate;
  const ll = ol.proj.transform(xy, S.proj, 'EPSG:4326');
  if (S.pins.length === 3) removePin(S.pins[0].id);
  const used = new Set(S.pins.map(p => p.slot));
  const slot = [0, 1, 2].find(i => !used.has(i));
  const pin = { id: ++S.pinSeq, slot, ll, xy, values: null, scl: null, error: null };
  S.pins.push(pin);
  pinSource.addFeature(Object.assign(new ol.Feature({ geometry: new ol.geom.Point(xy), label: 'ABC'[slot], color: PIN_COLORS[slot] }), { pinId: pin.id }));
  renderProbe();
  try {
    const dn = await Promise.all(BANDS.map(b => item.assets[b.key] ? readPixel(item.assets[b.key].href, xy) : null));
    pin.values = dn.map(v => (v == null || v === 0) ? null : v * S.scale + S.offset);
    if (item.assets.scl) pin.scl = await readPixel(item.assets.scl.href, xy).catch(() => null);
    if (pin.values.every(v => v == null)) pin.error = 'No data at this pixel';
  } catch (err) { pin.error = 'The bands could not be read'; }
  renderProbe();
});
function removePin(id) {
  S.pins = S.pins.filter(p => p.id !== id);
  const f = pinSource.getFeatures().find(f => f.pinId === id);
  if (f) pinSource.removeFeature(f);
  renderProbe();
}
function clearPins() { S.pins = []; pinSource.clear(); renderProbe(); }

function renderProbe() {
  const W = 312, H = 184, m = { l: 30, r: 8, t: 16, b: 24 };
  const lx = v => Math.log(v), x0 = lx(410), x1 = lx(2400);
  const X = nm => m.l + (lx(nm) - x0) / (x1 - x0) * (W - m.l - m.r);
  let top = 0.4;
  for (const p of S.pins) if (p.values) for (const v of p.values) if (v != null) top = Math.max(top, v);
  top = Math.ceil(top * 10) / 10;
  const Y = v => H - m.b - clamp(v / top, 0, 1) * (H - m.t - m.b);
  const svg = [];
  for (const b of BANDS) {
    const a = X(b.nm - b.w / 2), z = X(b.nm + b.w / 2);
    svg.push('<rect x="' + a.toFixed(1) + '" y="' + m.t + '" width="' + Math.max(1.5, z - a).toFixed(1) + '" height="' + (H - m.t - m.b) + '" fill="' + b.c + '" opacity="0.2"/>');
  }
  for (const t of [0, top / 2, top]) {
    svg.push('<line x1="' + m.l + '" x2="' + (W - m.r) + '" y1="' + Y(t) + '" y2="' + Y(t) + '" stroke="rgba(255,255,255,.1)" stroke-width="1"/>');
    svg.push('<text x="' + (m.l - 5) + '" y="' + (Y(t) + 3) + '" text-anchor="end">' + t.toFixed(t === top / 2 && (top * 5) % 1 ? 2 : 1) + '</text>');
  }
  for (const t of [500, 700, 1000, 1600, 2200]) {
    svg.push('<line x1="' + X(t) + '" x2="' + X(t) + '" y1="' + (H - m.b) + '" y2="' + (H - m.b + 4) + '" stroke="#6f7aa3" stroke-width="1"/>');
    svg.push('<text x="' + X(t) + '" y="' + (H - 8) + '" text-anchor="middle">' + t + '</text>');
  }
  for (const [id, dx] of [['B02', 0], ['B04', 0], ['B08', 0], ['B11', 0], ['B12', 0]]) svg.push('<text x="' + (X(BAND[id].nm) + dx) + '" y="11" text-anchor="middle">' + id + '</text>');
  if (!S.pins.length) svg.push('<text x="' + (m.l + (W - m.l - m.r) / 2) + '" y="' + (H / 2 + 4) + '" text-anchor="middle" style="font-size:12.5px">No pixel chosen yet</text>');
  for (const p of S.pins) {
    if (!p.values) continue;
    const c = PIN_COLORS[p.slot];
    const pts = BANDS.map((b, i) => p.values[i] == null ? null : [X(b.nm), Y(p.values[i]), b, p.values[i]]).filter(Boolean);
    svg.push('<polyline fill="none" stroke="' + c + '" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" points="' + pts.map(q => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' ') + '"/>');
    for (const q of pts) svg.push('<circle cx="' + q[0].toFixed(1) + '" cy="' + q[1].toFixed(1) + '" r="2.6" fill="' + c + '" stroke="#050817" stroke-width="1"><title>' + q[2].id + ' (' + q[2].nm + ' nm): ' + q[3].toFixed(4) + '</title></circle>');
  }
  $('#chart').innerHTML = svg.join('');
  const list = $('#pins'); list.textContent = '';
  for (const p of S.pins) {
    const what = p.error ? p.error : !p.values ? 'Reading 12 bands' : [S.guess.active ? null : fmtLL(p.ll), p.scl != null && SCL[p.scl] ? SCL[p.scl][0].toLowerCase() : null].filter(Boolean).join(', ');
    list.append(h('li', {}, h('span', { class: 'dot', style: '--c:' + PIN_COLORS[p.slot] }, 'ABC'[p.slot]), h('span', { class: 'what', title: what }, what),
      h('button', { title: 'Remove this sample', 'aria-label': 'Remove sample ' + 'ABC'[p.slot], onclick: () => removePin(p.id) }, 'Remove')));
  }
  $('#probe-hint').hidden = S.pins.length > 0;
}

/* ================= animated passes =================
   Frames are rendered on the CPU straight from the band files (not grabbed from the screen), so the full scene
   can be animated without moving the map and every frame gets exactly the same stretch. */
async function readFrame(item, spec, ext, W, H) {
  const ids = spec.kind === 'scl' ? ['SCL'] : [...new Set(specBands(spec))], out = {};
  await Promise.all(ids.map(async id => {
    const asset = id === 'SCL' ? item.assets.scl : item.assets[BAND[id].key];
    if (!asset) throw new Error('pass ' + item.id + ' has no ' + id);
    const f = await openBand(asset.href), outRes = (ext[2] - ext[0]) / W;
    let lv = f.levels[0];
    for (const l of f.levels) if (l.res <= outRes * 1.03) lv = l;
    const k = 1 / lv.res, iw = lv.img.getWidth(), ih = lv.img.getHeight();
    const win = [clamp(Math.round((ext[0] - f.ox) * k), 0, iw), clamp(Math.round((f.oy - ext[3]) * k), 0, ih),
                 clamp(Math.round((ext[2] - f.ox) * k), 0, iw), clamp(Math.round((f.oy - ext[1]) * k), 0, ih)];
    if (win[2] <= win[0] || win[3] <= win[1]) throw new Error('the view is outside the scene');
    const ras = await readWindow(lv.img, { window: win, width: W, height: H, samples: [0], fillValue: 0, resampleMethod: id === 'SCL' ? 'nearest' : 'bilinear' });
    out[id] = ras[0];
  }));
  return out;
}
/* Same colour rules as the on-screen style, in plain JS. No-data comes out black. */
function paintFrame(spec, ras, cal, st, rgba) {
  const n = rgba.length / 4;
  for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255;
  if (spec.kind === 'scl') {
    const pal = SCL.map(c => c[1][0] === '#' ? hexRgb(c[1]) : [0, 0, 0]), a = ras.SCL;
    for (let i = 0, j = 0; i < n; i++, j += 4) { const c = pal[a[i]] || pal[0]; rgba[j] = c[0]; rgba[j + 1] = c[1]; rgba[j + 2] = c[2]; }
  } else if (spec.kind === 'index') {
    const A = ras[spec.a], B = ras[spec.b], r = spec.ramp, lut = new Uint8Array(2048 * 3);
    for (let k = 0; k < 2048; k++) {
      const v = k / 1023.5 - 1;
      let s = 0; while (s < r.length - 2 && v > r[s + 1][0]) s++;
      const t = clamp((v - r[s][0]) / (r[s + 1][0] - r[s][0]), 0, 1), c0 = hexRgb(r[s][1]), c1 = hexRgb(r[s + 1][1]);
      for (let c = 0; c < 3; c++) lut[k * 3 + c] = Math.round(c0[c] + (c1[c] - c0[c]) * t);
    }
    for (let i = 0, j = 0; i < n; i++, j += 4) {
      if (!(A[i] | B[i])) continue;
      const a = A[i] * cal.scale + cal.offset, b = B[i] * cal.scale + cal.offset;
      const k = clamp(Math.round(((a + b ? (a - b) / (a + b) : 0) + 1) * 1023.5), 0, 2047) * 3;
      rgba[j] = lut[k]; rgba[j + 1] = lut[k + 1]; rgba[j + 2] = lut[k + 2];
    }
  } else {
    const lut = new Uint8Array(65536), span = Math.max(st.hi, st.lo + 0.01) - st.lo, ig = 1 / st.ga;
    for (let dn = 0; dn < 65536; dn++) lut[dn] = Math.round(255 * Math.pow(clamp((dn * cal.scale + cal.offset - st.lo) / span, 0, 1), ig));
    const b = spec.kind === 'gray' ? [spec.bands[0], spec.bands[0], spec.bands[0]] : spec.bands;
    const R = ras[b[0]], G = ras[b[1]], Bl = ras[b[2]];
    for (let i = 0, j = 0; i < n; i++, j += 4) {
      if (!(R[i] | G[i] | Bl[i])) continue;
      rgba[j] = lut[R[i]]; rgba[j + 1] = lut[G[i]]; rgba[j + 2] = lut[Bl[i]];
    }
  }
}
let gifBusy = false, gifUrl = null;
async function makeGif(full) {
  if (gifBusy || !S.item || S.items.length < 2) return;
  const token = S.dropToken, spec = currentSpec(), st = { ...S.stretch }, hidden = S.guess.active;
  let ext = S.extent.slice(), W, H;
  if (full) { W = H = 687; }                                                        // the size of the coarsest stored overview
  else {
    const v = map.getView().calculateExtent();                                    // the open part of the picture, without what the panel covers
    ext = [Math.max(v[0], ext[0]), Math.max(v[1], ext[1]), Math.min(v[2], ext[2]), Math.min(v[3], ext[3])];
    if (ext[2] - ext[0] < 100 || ext[3] - ext[1] < 100) { toast('The view is outside the scene. Pan back over the image first.'); return; }
    const finest = spec.kind === 'scl' ? 20 : Math.min(...specBands(spec).map(id => BAND[id].res));
    const w = ext[2] - ext[0], hgt = ext[3] - ext[1], long = clamp(Math.round(Math.max(w, hgt) / finest), 360, CFG.gifMaxSide);
    W = Math.max(2, Math.round(long * w / Math.max(w, hgt))); H = Math.max(2, Math.round(long * hgt / Math.max(w, hgt)));
  }
  gifBusy = true; $('#gif-view').disabled = $('#gif-full').disabled = true;
  try {
    setStatus('Loading the GIF encoder');
    const { GIFEncoder, quantize, applyPalette } = await import(CFG.gifLib);
    const passes = [...S.items].reverse();                                           // oldest first
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d', { willReadFrequently: true }), image = ctx.createImageData(W, H);
    const plate = (x, y, w, hgt) => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, hgt, Math.round(W / 90)); else ctx.rect(x, y, w, hgt); ctx.fill(); };
    await Promise.all(['400 20px Jost', '500 20px Jost'].map(f => document.fonts.load(f))).catch(() => {});     // canvas text needs the font loaded first
    const gif = GIFEncoder(), fs = Math.max(13, Math.round(W / 36));
    const caption = (hidden || !S.place.name ? '' : S.place.name + ', ') + spec.name;
    const credit = 'Contains modified Copernicus Sentinel data ' + [...new Set(passes.map(p => p.properties.datetime.slice(0, 4)))].join(', ');
    for (let i = 0; i < passes.length; i++) {
      if (token !== S.dropToken) return;                                             // a new drop started; abandon quietly
      setStatus('Building GIF: pass ' + (i + 1) + ' of ' + passes.length);
      const it = passes[i];
      image.data.fill(0);
      paintFrame(spec, await readFrame(it, spec, ext, W, H), calibration(it), st, image.data);
      ctx.putImageData(image, 0, 0);
      // burn in the date so the animation explains itself
      const date = fmtDate(new Date(it.properties.datetime));
      ctx.font = '500 ' + fs + 'px Jost, sans-serif';
      const tw = Math.max(ctx.measureText(date).width, 0), pad = Math.round(fs * 0.45);
      ctx.font = '400 ' + Math.round(fs * 0.66) + 'px Jost, sans-serif';
      const cw = ctx.measureText(caption).width, bw = Math.max(tw, cw) + pad * 2, bh = fs * 1.85 + pad;
      ctx.fillStyle = 'rgba(14,22,51,.8)'; plate(pad, H - pad - bh, bw, bh);
      ctx.fillStyle = '#a8b2d6'; ctx.textBaseline = 'alphabetic';
      ctx.fillText(caption, pad * 2, H - pad * 1.9);
      ctx.font = '500 ' + fs + 'px Jost, sans-serif';
      ctx.fillStyle = '#f3f6ff'; ctx.fillText(date, pad * 2, H - pad * 1.9 - fs * 0.78);
      ctx.font = '400 ' + Math.max(9, Math.round(fs * 0.5)) + 'px Jost, sans-serif'; ctx.textAlign = 'right';
      const kw = ctx.measureText(credit).width + pad, kh = fs * 0.85;
      const ky = bw + kw + pad * 3 > W ? pad : H - pad - kh;                           // beside the date where it fits, otherwise top right
      ctx.fillStyle = 'rgba(14,22,51,.72)'; plate(W - pad - kw, ky, kw, kh);
      ctx.fillStyle = '#f3f6ff'; ctx.fillText(credit, W - pad * 1.5, ky + kh - fs * 0.22); ctx.textAlign = 'left';
      const px = ctx.getImageData(0, 0, W, H).data, palette = quantize(px, 256);
      gif.writeFrame(applyPalette(px, palette), W, H, { palette, delay: i === passes.length - 1 ? CFG.gifFrameMs * 2.5 : CFG.gifFrameMs });
      await new Promise(r => setTimeout(r, 0));                                      // keep the page responsive
    }
    gif.finish();
    const bytes = gif.bytes(), blob = new Blob([bytes], { type: 'image/gif' });
    if (gifUrl) URL.revokeObjectURL(gifUrl);
    gifUrl = URL.createObjectURL(blob);
    const slug = t => t.normalize('NFD').replace(/[^\w\s.-]/g, '').trim().replace(/\s+/g, '-').toLowerCase();
    const where = hidden ? 'mystery' : S.place.name ? slug(S.place.name) : S.lonlat[1].toFixed(3) + '_' + S.lonlat[0].toFixed(3);
    const d0 = passes[0].properties.datetime.slice(0, 10), d1 = passes[passes.length - 1].properties.datetime.slice(0, 10);
    $('#gif-img').src = gifUrl;
    $('#gif-save').href = gifUrl;
    $('#gif-save').download = 'sentinel-' + where + '-' + slug(spec.name) + '-' + d0 + '_' + d1 + (full ? '-full' : '') + '.gif';
    $('#gif-info').textContent = passes.length + ' passes, ' + d0 + ' to ' + d1 + ', ' + W + ' \u00d7 ' + H + ' px at about ' + Math.round((ext[2] - ext[0]) / W) + ' m per pixel, ' + (bytes.length / 1048576).toFixed(1) + ' MB';
    $('#gif-modal').hidden = false;
    window.sentinelDrop.lastGif = blob;
  } catch (err) {
    toast('Could not build the GIF (' + ((err && err.message) || err) + ').');
  } finally {
    gifBusy = false; $('#gif-view').disabled = $('#gif-full').disabled = false;
    if (token === S.dropToken) setStatus('');
  }
}
$('#gif-view').addEventListener('click', () => makeGif(false));
$('#gif-full').addEventListener('click', () => makeGif(true));
$('#gif-close').addEventListener('click', () => { $('#gif-modal').hidden = true; });
$('#gif-modal').addEventListener('click', e => { if (e.target.id === 'gif-modal') $('#gif-modal').hidden = true; });

/* ================= wiring ================= */
map.on('moveend', scheduleViewbox);
map.on('change:size', () => { if (S.proj) map.getView().padding = openPadding(); scheduleViewbox(); });
map.on('loadstart', () => $('#load').classList.add('on'));
map.on('loadend', () => $('#load').classList.remove('on'));
$('#btn-drop').addEventListener('click', dropCurated);
$('#btn-wild').addEventListener('click', dropWild);
$('#try-mode').addEventListener('click', () => { if (S.place && S.place.mode) setMode(S.place.mode); });
$('#goto').addEventListener('submit', e => {
  e.preventDefault();
  const m = $('#goto-input').value.match(/-?\d+(?:\.\d+)?/g);
  const lat = m && +m[0], lon = m && +m[1];
  if (!m || m.length < 2 || Math.abs(lat) > 84 || Math.abs(lon) > 180) { toast('Enter a latitude and a longitude in decimal degrees, for example 37.77, -122.42.'); return; }
  dropUser(lon, lat);
});
function stepPass(dir) {
  const i = S.items.indexOf(S.item) + dir;
  if (i >= 0 && i < S.items.length) { clearPins(); showScene(S.items[i], false); }
}
document.addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (!$('#gif-modal').hidden) { if (e.key === 'Escape') $('#gif-modal').hidden = true; return; }
  if (e.target.matches('input:not([type=range]):not([type=checkbox]), textarea')) return;
  if (e.code === 'Space') { if (e.target.closest('button, input')) return; e.preventDefault(); dropCurated(); }
  else if (e.key === '[') stepPass(1);
  else if (e.key === ']') stepPass(-1);
  else if (/^[1-7]$/.test(e.key)) setMode(MODES.filter(m => m.kind === 'rgb')[+e.key - 1].id);
});

if (/Chrome\//.test(navigator.userAgent) && !/[?&]flat\b/.test(location.search)) document.body.classList.add('refract');   // glass that bends what is behind it; add ?flat to turn it off
renderModes(); renderStretch(); renderProbe();
window.sentinelDrop = { S, map, mini, dropAt };            // handy from the console
const start = (location.hash.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
if (start.length >= 2 && Math.abs(start[0]) <= 84 && Math.abs(start[1]) <= 180) dropUser(start[1], start[0]); else dropCurated();
})();
