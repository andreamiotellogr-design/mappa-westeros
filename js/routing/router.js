// Calcolo dei percorsi su una griglia di celle quadrate (CELL km di lato).
//
// Ogni cella è mare, terra o strada. Il percorso più veloce si trova con A*,
// dove il "costo" di un passo è il tempo in giorni:
//   - su strada e fuori strada a piedi o a cavallo (fuori strada si va più piano);
//   - in nave sul mare, ma ci si imbarca e si sbarca solo vicino a un porto
//     (con una sosta fissa per l'imbarco).
// In drago si vola in linea retta.

import { WORLD_BOUNDS, SPEEDS, SWAMPS } from '../config.js';

const CELL = 10;               // km per cella
const PORT_RADIUS_KM = 35;     // da quanto lontano dal porto ci si può imbarcare
const BOARDING_DAYS = 0.5;     // tempo perso a ogni imbarco o sbarco
const OFFROAD_FACTOR = 1 / 1.5; // fuori strada il tempo aumenta di ×1,5
const SWAMP_FACTOR = 0.1;      // nelle paludi dell'Incollatura, fuori dalla sopraelevata
const ROAD_WIDTH_CELLS = 1.6;

const SEA = 0;
const LAND = 1;
const ROAD = 2;
const SWAMP = 3; // terra paludosa: si passa solo sulla strada

export function createRouter({ land, lakes = [], roads = [], ports = [] }) {
  const cols = Math.ceil((WORLD_BOUNDS.maxX - WORLD_BOUNDS.minX) / CELL);
  const rows = Math.ceil((WORLD_BOUNDS.maxY - WORLD_BOUNDS.minY) / CELL);
  const terrain = rasterize({ land, lakes, roads, swamps: SWAMPS, cols, rows });

  // celle di terra da cui ci si può imbarcare
  const portCell = new Uint8Array(cols * rows);
  const r = Math.ceil(PORT_RADIUS_KM / CELL);
  for (const port of ports) {
    const [cx, cy] = toCell(port.at);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        if (x < 0 || y < 0 || x >= cols || y >= rows || dx * dx + dy * dy > r * r) continue;
        portCell[y * cols + x] = 1;
      }
    }
  }

  function toCell([x, y]) {
    return [
      Math.min(cols - 1, Math.max(0, Math.floor((x - WORLD_BOUNDS.minX) / CELL))),
      Math.min(rows - 1, Math.max(0, Math.floor((y - WORLD_BOUNDS.minY) / CELL))),
    ];
  }
  const cellCenter = (i) => [
    WORLD_BOUNDS.minX + ((i % cols) + 0.5) * CELL,
    WORLD_BOUNDS.minY + (Math.floor(i / cols) + 0.5) * CELL,
  ];

  // Se un luogo cade in mare (costa), si parte dalla cella di terra più vicina.
  function snapToLand(at) {
    const [cx, cy] = toCell(at);
    for (let rad = 0; rad < 8; rad++) {
      let best = -1;
      let bestD = Infinity;
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          const x = cx + dx;
          const y = cy + dy;
          if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
          const i = y * cols + x;
          if (terrain[i] !== SEA && dx * dx + dy * dy < bestD) {
            best = i;
            bestD = dx * dx + dy * dy;
          }
        }
      }
      if (best >= 0) return best;
    }
    return cy * cols + cx;
  }

  /** Percorso via terra e mare (a piedi o a cavallo). Con `ship: false` solo via terra.
   *  Restituisce i tratti o null. */
  function routeGround(from, to, mode, { ship = true } = {}) {
    const speed = SPEEDS[mode].kmPerDay;
    const cost = {
      [ROAD]: 1 / speed,
      [LAND]: 1 / (speed * OFFROAD_FACTOR),
      [SWAMP]: 1 / (speed * SWAMP_FACTOR),
      [SEA]: 1 / SPEEDS.ship.kmPerDay,
    };
    const minCost = Math.min(...Object.values(cost));
    const start = snapToLand(from.at);
    const goal = snapToLand(to.at);
    const [gx, gy] = [goal % cols, Math.floor(goal / cols)];

    const n = cols * rows;
    const g = new Float64Array(n).fill(Infinity);
    const prev = new Int32Array(n).fill(-1);
    const closed = new Uint8Array(n);
    const heap = new MinHeap();
    g[start] = 0;
    heap.push(start, 0);

    const STEPS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];

    while (heap.size) {
      const i = heap.pop();
      if (closed[i]) continue;
      if (i === goal) break;
      closed[i] = 1;
      const x = i % cols;
      const y = (i - x) / cols;
      const ti = terrain[i];
      for (const [dx, dy, len] of STEPS) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const j = ny * cols + nx;
        if (closed[j]) continue;
        const tj = terrain[j];
        let step;
        if (ti === SEA && tj === SEA) step = cost[SEA];
        else if (ti !== SEA && tj !== SEA) {
          step = ti === ROAD && tj === ROAD ? cost[ROAD] : ti === SWAMP || tj === SWAMP ? cost[SWAMP] : cost[LAND];
        }
        else {
          // passaggio terra ↔ mare: solo vicino a un porto
          const landCell = ti === SEA ? j : i;
          if (!ship || !portCell[landCell]) continue;
          step = cost[SEA];
        }
        let ng = g[i] + step * len * CELL;
        if ((ti === SEA) !== (tj === SEA)) ng += BOARDING_DAYS;
        if (ng < g[j]) {
          g[j] = ng;
          prev[j] = i;
          const h = Math.hypot(nx - gx, ny - gy) * CELL * minCost;
          heap.push(j, ng + h);
        }
      }
    }
    if (prev[goal] < 0 && goal !== start) return null;

    const cells = [];
    for (let i = goal; i >= 0; i = prev[i]) cells.push(i);
    cells.reverse();
    return toLegs(cells, from, to, g[goal]);
  }

  // Raggruppa le celle in tratti dello stesso tipo (strada, fuori strada, nave).
  function toLegs(cells, from, to) {
    const kindOf = (i) => (terrain[i] === SEA ? 'ship' : terrain[i] === ROAD ? 'road' : 'offroad');
    const legs = [];
    for (let k = 0; k < cells.length; k++) {
      const kind = kindOf(cells[k]);
      const pt = cellCenter(cells[k]);
      const last = legs[legs.length - 1];
      let leg = last;
      if (last && last.kind === kind) last.points.push(pt);
      else legs.push(leg = { kind, swampKm: 0, points: last ? [last.points[last.points.length - 1], pt] : [pt] });
      // i km percorsi nella palude, fuori strada, contano molto di più
      if (k > 0 && kind === 'offroad' && (terrain[cells[k]] === SWAMP || terrain[cells[k - 1]] === SWAMP)) {
        leg.swampKm += length(leg.points.slice(-2));
      }
    }
    // i tratti brevissimi a piedi tra due tratti simili vengono assorbiti
    const merged = [];
    for (const leg of legs) {
      const prevLeg = merged[merged.length - 1];
      if (prevLeg && leg.kind !== 'ship' && prevLeg.kind !== 'ship' && length(leg.points) < 25) {
        prevLeg.points.push(...leg.points.slice(1));
        prevLeg.swampKm += leg.swampKm;
      } else if (prevLeg && prevLeg.kind !== 'ship' && leg.kind !== 'ship' && length(prevLeg.points) < 25) {
        leg.points = [...prevLeg.points, ...leg.points.slice(1)];
        leg.swampKm += prevLeg.swampKm;
        merged[merged.length - 1] = leg;
      } else {
        merged.push(leg);
      }
    }
    // gli estremi esatti dei luoghi
    merged[0].points[0] = from.at;
    merged[merged.length - 1].points.push(to.at);
    for (const leg of merged) leg.km = length(leg.points);
    return merged;
  }

  return { routeGround, terrain, cols, rows, cell: CELL };
}

export function length(points) {
  let d = 0;
  for (let k = 1; k < points.length; k++) {
    d += Math.hypot(points[k][0] - points[k - 1][0], points[k][1] - points[k - 1][1]);
  }
  return d;
}

/** Tempo di un tratto in giorni, secondo il mezzo scelto. */
export function legDays(leg, mode) {
  if (leg.kind === 'ship') return leg.km / SPEEDS.ship.kmPerDay;
  if (leg.kind === 'dragon') {
    const dragon = SPEEDS[leg.speed ?? 'dragon'];
    return leg.km / (dragon.kmPerHour * dragon.hoursPerDay);
  }
  const speed = SPEEDS[mode].kmPerDay;
  if (leg.kind === 'road') return leg.km / speed;
  const swamp = Math.min(leg.swampKm ?? 0, leg.km);
  return (leg.km - swamp) / (speed * OFFROAD_FACTOR) + swamp / (speed * SWAMP_FACTOR);
}

export { BOARDING_DAYS };

// --- Rasterizzazione ------------------------------------------------------

function rasterize({ land, lakes, roads, swamps = [], cols, rows }) {
  const canvas = document.createElement('canvas');
  canvas.width = cols;
  canvas.height = rows;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const px = ([x, y]) => [(x - WORLD_BOUNDS.minX) / CELL, rows - (y - WORLD_BOUNDS.minY) / CELL];
  const fillRings = (rings, color) => {
    ctx.fillStyle = color;
    for (const ring of rings) {
      ctx.beginPath();
      ring.forEach((p, k) => (k ? ctx.lineTo(...px(p)) : ctx.moveTo(...px(p))));
      ctx.closePath();
      ctx.fill();
    }
  };
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, cols, rows);
  fillRings(land, '#f00');
  fillRings(lakes, '#000');
  // le paludi colorano solo la terra (blu sopra il rosso: viola)
  ctx.globalCompositeOperation = 'source-atop';
  fillRings(swamps, '#f0f');
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = '#0f0';
  ctx.lineWidth = ROAD_WIDTH_CELLS;
  ctx.lineCap = 'round';
  for (const road of roads) {
    ctx.beginPath();
    road.forEach((p, k) => (k ? ctx.lineTo(...px(p)) : ctx.moveTo(...px(p))));
    ctx.stroke();
  }
  const data = ctx.getImageData(0, 0, cols, rows).data;
  const terrain = new Uint8Array(cols * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const k = ((rows - 1 - y) * cols + x) * 4; // riga 0 del canvas = nord
      terrain[y * cols + x] = data[k + 1] > 100 ? ROAD : data[k] > 100 ? (data[k + 2] > 100 ? SWAMP : LAND) : SEA;
    }
  }
  return terrain;
}

// --- Coda con priorità (heap binario) --------------------------------------

class MinHeap {
  constructor() {
    this.items = [];
    this.keys = [];
  }

  get size() { return this.items.length; }

  push(item, key) {
    const { items, keys } = this;
    let i = items.length;
    items.push(item);
    keys.push(key);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (keys[p] <= key) break;
      items[i] = items[p];
      keys[i] = keys[p];
      i = p;
    }
    items[i] = item;
    keys[i] = key;
  }

  pop() {
    const { items, keys } = this;
    const top = items[0];
    const lastItem = items.pop();
    const lastKey = keys.pop();
    if (items.length) {
      let i = 0;
      const n = items.length;
      for (;;) {
        const l = 2 * i + 1;
        if (l >= n) break;
        const c = l + 1 < n && keys[l + 1] < keys[l] ? l + 1 : l;
        if (keys[c] >= lastKey) break;
        items[i] = items[c];
        keys[i] = keys[c];
        i = c;
      }
      items[i] = lastItem;
      keys[i] = lastKey;
    }
    return top;
  }
}
