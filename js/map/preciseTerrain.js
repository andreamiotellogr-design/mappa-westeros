// Stile vettoriale come Google Maps: resta nitida a ogni livello di zoom.

import { toLatLngs } from './geometry.js';

const L = window.L;
const SVG_NS = 'http://www.w3.org/2000/svg';

const PANES = [
  ['shelf', 210],
  ['land', 220],
  ['rivers', 242],
  ['water', 245],
  ['roads', 248],
  ['wall', 260],
  ['labels', 450],
];

const COLORS = {
  land: '#7d9c5c',
  snow: '#eef2f4',
  desert: '#c9955f',
  rugged: '#40522f',
  lake: '#2a5592',
  lakeEdge: '#5e8cc2',
};

export function drawPreciseTerrain(map, geo, { wall, rivers, wideRivers, roads } = {}) {
  const renderers = {};
  for (const [name, z] of PANES) {
    map.createPane(name).style.zIndex = String(z);
    if (name !== 'labels') renderers[name] = L.svg({ pane: name, padding: 0.5 });
  }
  const common = { interactive: false };
  const land = geo.land.map(toLatLngs);

  // Acqua bassa lungo le coste.
  L.polygon(land.map((r) => [r]), { ...common, renderer: renderers.shelf, fill: false, color: '#3a66a3', opacity: 0.3, weight: 16, lineJoin: 'round' }).addTo(map);
  L.polygon(land.map((r) => [r]), { ...common, renderer: renderers.shelf, fill: false, color: '#6593c6', opacity: 0.4, weight: 5, lineJoin: 'round' }).addTo(map);

  // Terra: un solo poligono multiplo, usato anche come "maschera" per le tinte.
  const landLayer = L.polygon(land.map((r) => [r]), {
    ...common, renderer: renderers.land, fillColor: COLORS.land, fillOpacity: 1,
    color: 'rgba(25, 45, 25, 0.45)', weight: 0.8,
  }).addTo(map);
  landLayer.getElement().id = 'land-shape';
  L.polygon(land.map((r) => [r]), { ...common, renderer: renderers.land, className: 'land-texture', stroke: false, fillOpacity: 1 }).addTo(map);

  // Le tinte (neve, deserto, zone aspre) sono sfumate e ritagliate sulla terra,
  // così la sfumatura non "esce" in mare.
  installClipAndBlur(renderers.land);
  const tint = (rings, color, opacity, blur) => {
    if (!rings?.length) return;
    const layer = L.polygon(rings.map((r) => [toLatLngs(r)]), {
      ...common, renderer: renderers.land, stroke: false, fillColor: color, fillOpacity: opacity,
    }).addTo(map);
    const el = layer.getElement();
    el.setAttribute('clip-path', 'url(#land-clip)');
    el.setAttribute('filter', `url(#${blur})`);
  };
  tint(geo.rugged, COLORS.rugged, 0.38, 'soft-blur');
  tint(geo.desert, COLORS.desert, 0.75, 'wide-blur');
  tint(geo.snow, COLORS.snow, 0.95, 'soft-blur');

  if (rivers?.length) drawRivers(map, rivers, wideRivers ?? [], renderers.rivers);

  // Laghi.
  if (geo.lakes?.length) {
    L.polygon(geo.lakes.map((r) => [toLatLngs(r)]), {
      ...common, renderer: renderers.water, fillColor: COLORS.lake, fillOpacity: 1, color: COLORS.lakeEdge, weight: 1.5,
    }).addTo(map);
  }

  if (roads?.length) drawRoads(map, roads, renderers.roads);

  // La Barriera.
  if (wall) {
    // come fiumi e strade, da vicino si allarga (circa 2,4 km "di mappa"), così resta più larga dei castelli
    const line = toLatLngs(wall);
    const edge = L.polyline(line, { ...common, renderer: renderers.wall, color: '#5d7f99', opacity: 0.9, lineCap: 'butt' }).addTo(map);
    const top = L.polyline(line, { ...common, renderer: renderers.wall, color: '#eef7fd', opacity: 1, lineCap: 'butt' }).addTo(map);
    const update = () => {
      const w = Math.max(7, 2.4 * linePxPerKm(map.getZoom()));
      edge.setStyle({ weight: w });
      top.setStyle({ weight: w / 2 });
    };
    map.on('zoomend', update);
    update();
  }
}

// Aggiunge allo strato "land" la maschera di ritaglio (che riusa la forma della terra
// con <use>, quindi segue automaticamente zoom e spostamenti) e i filtri di sfumatura.
function installClipAndBlur(renderer) {
  const svg = renderer._container;
  const defs = document.createElementNS(SVG_NS, 'defs');
  defs.innerHTML = `
    <clipPath id="land-clip"><use href="#land-shape"/></clipPath>
    <filter id="soft-blur" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="5"/></filter>
    <filter id="wide-blur" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="14"/></filter>`;
  svg.insertBefore(defs, svg.firstChild);
}

// Fiumi: linee con una larghezza in km, che quindi si ingrossano a ogni livello di zoom
// (sotto un minimo di pixel restano comunque visibili; vedi linePxPerKm).
// Pixel per km "di linea": fino a zoom 1 crescono come la mappa, oltre un po' più piano,
// così da vicino fiumi e strade non coprono le piante dei luoghi (settlements.js).
export function linePxPerKm(z) {
  return z <= 1 ? 2 ** z : 2 * 2 ** (0.45 * (z - 1));
}

const RIVER_CLASSES = [
  { max: 2.75, km: 2.2 },
  { max: 3.5, km: 3.2 },
  { max: Infinity, km: 4.4 },
];

// Linee e forme sono opache e la trasparenza sta sul pane, così dove si sovrappongono non si vede la giunta.
function drawRivers(map, rivers, wide, renderer) {
  map.getPane('rivers').style.opacity = '0.9';
  if (wide.length) {
    L.polygon(wide.map((r) => [toLatLngs(r)]), {
      interactive: false, renderer, stroke: false, fillColor: COLORS.lake, fillOpacity: 1, smoothFactor: 0.5,
    }).addTo(map);
  }
  const layers = RIVER_CLASSES.map((cls, k) => {
    const lines = rivers
      .filter((r) => r.w <= cls.max && (k === 0 || r.w > RIVER_CLASSES[k - 1].max))
      .map((r) => toLatLngs(r.points));
    return {
      cls,
      layer: L.polyline(lines, {
        interactive: false, renderer, color: COLORS.lake, opacity: 1,
        lineCap: 'round', lineJoin: 'round', smoothFactor: 0.5,
      }).addTo(map),
    };
  });
  const update = () => {
    const pxPerKm = linePxPerKm(map.getZoom());
    for (const { cls, layer } of layers) {
      layer.setStyle({ weight: Math.max(1.2, cls.km * pxPerKm) });
    }
  };
  map.on('zoomend', update);
  update();
}

// Strade: come su Google Maps, una linea chiara con un bordo sottile più scuro.
// Larghe circa 2,6 km "di mappa": crescono con lo zoom come i fiumi.
function drawRoads(map, roads, renderer) {
  const lines = roads.map(toLatLngs);
  const base = { interactive: false, renderer, lineCap: 'round', lineJoin: 'round', smoothFactor: 0.5 };
  const casing = L.polyline(lines, { ...base, color: '#8a7550', opacity: 0.55 }).addTo(map);
  const fill = L.polyline(lines, { ...base, color: '#f6ecd2', opacity: 1 }).addTo(map);
  const update = () => {
    const pxPerKm = linePxPerKm(map.getZoom());
    const w = Math.max(1.4, 2.6 * pxPerKm);
    fill.setStyle({ weight: w });
    casing.setStyle({ weight: w + Math.max(1.6, 0.5 * pxPerKm) });
  };
  map.on('zoomend', update);
  update();
}
