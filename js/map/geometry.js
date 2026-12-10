// Funzioni geometriche per generare la mappa da codice.
// Tutte deterministiche: lo stesso seme produce sempre la stessa forma.

/** Generatore pseudo-casuale con seme (mulberry32). Restituisce numeri in [0, 1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Hash di una stringa (FNV-1a), usato come seme a partire dagli id. */
export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Converte [x, y] in km nel formato [lat, lng] di Leaflet. */
export const toLatLng = ([x, y]) => [y, x];
export const toLatLngs = (points) => points.map(toLatLng);

/** Arrotonda gli spigoli di una linea o di un poligono (algoritmo di Chaikin). */
export function chaikin(points, iterations = 1, closed = true) {
  let pts = points;
  for (let it = 0; it < iterations; it++) {
    const out = [];
    const n = pts.length;
    const segments = closed ? n : n - 1;
    if (!closed) out.push(pts[0]);
    for (let i = 0; i < segments; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      out.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
      out.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    if (!closed) out.push(pts[n - 1]);
    pts = out;
  }
  return pts;
}

/**
 * Rende "naturale" una linea con lo spostamento del punto medio (frattale):
 * ogni segmento viene diviso a metà e il punto medio spostato di lato,
 * finché i segmenti sono più corti di `minSegment` km.
 */
export function roughen(points, { closed = true, roughness = 0.14, minSegment = 6, seed = 1 } = {}) {
  const rnd = mulberry32(seed);
  const out = [];
  const n = points.length;
  const segments = closed ? n : n - 1;
  for (let i = 0; i < segments; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    out.push(a);
    subdivide(a, b, roughness, minSegment, rnd, out);
  }
  if (!closed) out.push(points[n - 1]);
  return out;
}

// Le coste reali sono più frastagliate nei dettagli piccoli: la rugosità cresce
// man mano che i segmenti si accorciano (fino a un massimo).
const REF_LENGTH = 300;
const DETAIL_EXPONENT = 0.3;
const MAX_ROUGHNESS = 0.34;

function subdivide(a, b, roughness, minSegment, rnd, out) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len < minSegment) return;
  const r = Math.min(MAX_ROUGHNESS, roughness * Math.pow(REF_LENGTH / Math.max(len, 1), DETAIL_EXPONENT));
  const offset = (rnd() - 0.5) * 2 * r * len;
  const mid = [
    (a[0] + b[0]) / 2 - (dy / len) * offset,
    (a[1] + b[1]) / 2 + (dx / len) * offset,
  ];
  subdivide(a, mid, roughness, minSegment, rnd, out);
  out.push(mid);
  subdivide(mid, b, roughness, minSegment, rnd, out);
}

/** Isola o lago a forma di "macchia" irregolare attorno a un centro. */
export function blob({ center, rx, ry = rx, rot = 0, roughness = 0.12 }, seed) {
  const rnd = mulberry32(seed);
  const [cx, cy] = center;
  const n = 10;
  const angle = (rot * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 0.78 + rnd() * 0.44;
    const x = Math.cos(a) * rx * k;
    const y = Math.sin(a) * ry * k;
    pts.push([cx + x * cos - y * sin, cy + x * sin + y * cos]);
  }
  return roughen(chaikin(pts, 2), {
    roughness,
    minSegment: Math.max(2, Math.min(rx, ry) / 10),
    seed: seed + 1,
  });
}

/** Applica scala e traslazione a tutte le coordinate di geography.json. */
export function transformGeography(geo, { sx, sy, tx, ty }) {
  const p = ([x, y]) => [x * sx + tx, y * sy + ty];
  const pts = (list) => list.map(p);
  const out = structuredClone(geo);
  out.landmasses.forEach((l) => { l.points = pts(l.points); });
  [...out.islands, ...out.lakes].forEach((i) => {
    i.center = p(i.center);
    i.rx *= sx;
    if (i.ry) i.ry *= sy;
  });
  [...out.tints, ...out.forests, ...out.rivers].forEach((f) => { f.points = pts(f.points); });
  out.mountains.forEach((m) => { m.spine = pts(m.spine); });
  if (out.wall) out.wall.points = pts(out.wall.points);
  return out;
}

/** Poligono "a nastro" attorno a una linea (per l'ombra delle catene montuose). */
export function buffer(spine, width) {
  const left = [];
  const right = [];
  const n = spine.length;
  for (let i = 0; i < n; i++) {
    const prev = spine[Math.max(0, i - 1)];
    const next = spine[Math.min(n - 1, i + 1)];
    const dx = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    // Più stretto alle estremità.
    const t = n === 1 ? 1 : i / (n - 1);
    const half = (width / 2) * (0.45 + 0.55 * Math.sin(Math.PI * t));
    left.push([spine[i][0] + nx * half, spine[i][1] + ny * half]);
    right.push([spine[i][0] - nx * half, spine[i][1] - ny * half]);
  }
  return [...left, ...right.reverse()];
}
