// Disegna il terreno a partire da data/geography.json.
// Ogni elemento è un livello vettoriale Leaflet in un proprio "pane" (strato),
// così l'ordine di sovrapposizione è sempre lo stesso.

import { roughen, chaikin, blob, buffer, mulberry32, hashString, toLatLngs } from './geometry.js';

const L = window.L;

// Strati dal basso verso l'alto.
const PANES = [
  ['shelf', 210],     // acqua bassa attorno alle coste
  ['land', 220],      // terre emerse
  ['tints', 230],     // tinte di regione (deserti, pianure)
  ['relief', 235],    // ombre delle catene montuose
  ['forest', 240],
  ['water', 245],     // laghi e fiumi
  ['mountains', 250],
  ['wall', 260],      // la Barriera
  ['labels', 450],
];

const ISLAND_COLORS = {
  green:    '#6f9152',
  north:    '#cdd6d2',
  rocky:    '#7b806b',
  ash:      '#4d4844',
  tropical: '#5a8f46',
};

const LANDMASS_COLORS = {
  westeros:  '#6f9152',
  essos:     '#859659',
  sothoryos: '#4c793c',
};

const MOUNTAIN_COLORS = {
  default:  { lit: '#a69878', shadow: '#5d5343', snow: '#f3f5f7' },
  snowy:    { lit: '#c9ced0', shadow: '#6f7479', snow: '#ffffff' },
  volcanic: { lit: '#6e625a', shadow: '#2f2a27', snow: '#c4503a' },
};

export function drawTerrain(map, geo) {
  const renderers = {};
  for (const [name, z] of PANES) {
    map.createPane(name).style.zIndex = String(z);
    if (name !== 'labels') renderers[name] = L.svg({ pane: name, padding: 0.5 });
  }

  const common = { interactive: false };

  // --- Coste: continenti e isole ------------------------------------------
  const coasts = [];

  for (const land of geo.landmasses) {
    const ring = roughen(chaikin(land.points, 1), {
      roughness: land.roughness ?? 0.12,
      minSegment: 4,
      seed: hashString(land.id),
    });
    coasts.push({ ring: toLatLngs(ring), className: `land land--${land.id}`, color: LANDMASS_COLORS[land.id] ?? '#6f9152' });
  }

  for (const island of geo.islands) {
    const ring = blob(island, hashString(island.id));
    const style = island.style ?? 'green';
    coasts.push({ ring: toLatLngs(ring), className: `land land--island-${style}`, color: ISLAND_COLORS[style] });
  }

  for (const c of coasts) {
    // Acqua bassa: due aloni chiari sotto la costa (spessore in pixel, costante).
    L.polygon(c.ring, { ...common, renderer: renderers.shelf, fill: false, color: '#3a66a3', opacity: 0.3, weight: 16, lineJoin: 'round' }).addTo(map);
    L.polygon(c.ring, { ...common, renderer: renderers.shelf, fill: false, color: '#6593c6', opacity: 0.4, weight: 5, lineJoin: 'round' }).addTo(map);

    // Terra: noClip serve perché i gradienti si basano sull'ingombro dell'intero poligono.
    L.polygon(c.ring, {
      ...common, renderer: renderers.land, noClip: true, className: c.className,
      fillColor: c.color, fillOpacity: 1, color: 'rgba(25, 45, 25, 0.45)', weight: 0.8,
    }).addTo(map);
    L.polygon(c.ring, { ...common, renderer: renderers.land, className: 'land-texture', stroke: false, fillOpacity: 1 }).addTo(map);
  }

  // --- Tinte di regione (sfumate) -----------------------------------------
  for (const tint of geo.tints) {
    const ring = roughen(chaikin(tint.points, 2), { roughness: 0.1, minSegment: 20, seed: hashString(tint.id) });
    L.polygon(toLatLngs(ring), { ...common, renderer: renderers.tints, stroke: false, fillColor: tint.color, fillOpacity: tint.opacity ?? 0.6 }).addTo(map);
  }

  // --- Foreste ------------------------------------------------------------
  for (const forest of geo.forests) {
    const ring = toLatLngs(roughen(chaikin(forest.points, 2), { roughness: 0.16, minSegment: 5, seed: hashString(forest.id) }));
    L.polygon(ring, { ...common, renderer: renderers.forest, stroke: false, fillColor: '#2c5428', fillOpacity: 0.55 }).addTo(map);
    L.polygon(ring, { ...common, renderer: renderers.forest, stroke: false, className: 'forest-texture', fillOpacity: 1 }).addTo(map);
  }

  // --- Laghi --------------------------------------------------------------
  for (const lake of geo.lakes) {
    const ring = toLatLngs(blob(lake, hashString(lake.id)));
    L.polygon(ring, { ...common, renderer: renderers.water, fillColor: '#2a5592', fillOpacity: 1, color: '#5e8cc2', weight: 2 }).addTo(map);
  }

  // --- Fiumi (lo spessore cresce con lo zoom) -----------------------------
  const rivers = geo.rivers.map((river) => {
    const line = roughen(chaikin(river.points, 2, false), { closed: false, roughness: 0.12, minSegment: 3, seed: hashString(river.id) });
    const layer = L.polyline(toLatLngs(line), { ...common, renderer: renderers.water, color: '#3d6ca6', opacity: 0.95, lineCap: 'round', lineJoin: 'round' }).addTo(map);
    return { layer, width: river.width ?? 1.5 };
  });
  const updateRivers = () => {
    const k = Math.min(3.5, Math.max(0.6, Math.pow(2, (map.getZoom() + 3) * 0.55)));
    rivers.forEach(({ layer, width }) => layer.setStyle({ weight: width * k }));
  };
  map.on('zoomend', updateRivers);
  updateRivers();

  // --- Montagne -----------------------------------------------------------
  for (const range of geo.mountains) {
    drawMountainRange(map, range, renderers, common);
  }

  // --- La Barriera --------------------------------------------------------
  if (geo.wall) {
    const line = toLatLngs(roughen(geo.wall.points, { closed: false, roughness: 0.015, minSegment: 10, seed: 7 }));
    L.polyline(line, { ...common, renderer: renderers.wall, color: '#5d7f99', weight: 7, opacity: 0.9, lineCap: 'butt' }).addTo(map);
    L.polyline(line, { ...common, renderer: renderers.wall, color: '#eef7fd', weight: 3.5, opacity: 1, lineCap: 'butt' }).addTo(map);
  }
}

/**
 * Una catena montuosa: un'ombra sfumata lungo la dorsale più tanti piccoli picchi,
 * ognuno con un lato illuminato (ovest) e uno in ombra (est).
 */
function drawMountainRange(map, range, renderers, common) {
  const colors = MOUNTAIN_COLORS[range.style ?? 'default'];
  const spine = chaikin(range.spine, 2, false);
  const rnd = mulberry32(hashString(range.id));

  L.polygon(toLatLngs(buffer(spine, range.width * 1.15)), {
    ...common, renderer: renderers.relief, stroke: false, fillColor: '#3b3326', fillOpacity: 0.45,
  }).addTo(map);

  const step = range.step ?? 30;
  const density = range.density ?? 2;
  const peaks = [];
  for (let i = 0; i < spine.length - 1; i++) {
    const a = spine[i];
    const b = spine[i + 1];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (!len) continue;
    const nx = -dy / len;
    const ny = dx / len;
    const count = Math.max(1, Math.round(len / step));
    for (let k = 0; k < count; k++) {
      const t = (k + rnd()) / count;
      const px = a[0] + dx * t;
      const py = a[1] + dy * t;
      for (let j = 0; j < density; j++) {
        const off = (rnd() - 0.5) * range.width;
        const edge = Math.abs(off) / (range.width / 2);
        const size = range.size * (0.65 + rnd() * 0.55) * (1 - edge * 0.45);
        peaks.push({ x: px + nx * off, y: py + ny * off, s: size, skew: (rnd() - 0.5) * 0.25 });
      }
    }
  }

  // I picchi più a nord vanno disegnati prima, così quelli a sud stanno "davanti".
  peaks.sort((p, q) => q.y - p.y);

  for (const p of peaks) {
    const w = p.s * 0.55;
    const baseY = p.y - p.s * 0.35;
    const apex = [p.x + p.skew * p.s, p.y + p.s * 0.55];
    const left = [p.x - w, baseY];
    const right = [p.x + w, baseY];
    const mid = [p.x + p.s * 0.12, baseY];

    L.polygon(toLatLngs([left, apex, mid]), { ...common, renderer: renderers.mountains, stroke: false, fillColor: colors.lit, fillOpacity: 1 }).addTo(map);
    L.polygon(toLatLngs([mid, apex, right]), { ...common, renderer: renderers.mountains, stroke: false, fillColor: colors.shadow, fillOpacity: 1 }).addTo(map);

    if (range.snow || p.y > 3900) {
      const f = 0.36;
      const capL = [apex[0] + (left[0] - apex[0]) * f, apex[1] + (left[1] - apex[1]) * f];
      const capR = [apex[0] + (right[0] - apex[0]) * f, apex[1] + (right[1] - apex[1]) * f];
      const notch = [apex[0] + (mid[0] - apex[0]) * f * 0.7, apex[1] + (mid[1] - apex[1]) * f * 0.7];
      L.polygon(toLatLngs([capL, apex, capR, notch]), { ...common, renderer: renderers.mountains, stroke: false, fillColor: colors.snow, fillOpacity: 0.95 }).addTo(map);
    }
  }
}
