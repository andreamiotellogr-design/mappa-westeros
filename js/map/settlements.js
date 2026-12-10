// Pianta dei luoghi: quando si ingrandisce, città e castelli non sono più solo un'etichetta
// ma una piccola pianta disegnata da codice (mura, torri, mastio, isolati), che cresce con lo zoom.
// Tutto è in km, come il resto della mappa. A zoom 4 un km vale 16 pixel, a zoom 6 (il massimo) 64.
//
// sulla mappa sono ingrandite come i fiumi, con due fattori fissi così i rapporti restano giusti:
//   - città ×4 (Approdo del Re, "diverse miglia" di lato, diventa larga circa 20 km);
//   - castelli ×12, altrimenti sarebbero un puntino; ×16 quelli con una pianta propria in PLANS.
// Così da vicino un castello è sempre più largo del fiume che gli passa accanto.
// Castel Granito è una montagna di 9,6 × 3,2 km (Martin): si disegna ×1,5.
//
// I luoghi principali hanno una pianta propria con i dettagli che li fanno riconoscere
// (PLANS: il parco degli dèi di Grande Inverno, i due castelli e il ponte delle Torri Gemelle, …);
// gli altri hanno una pianta generica, casuale ma stabile (il seme è l'id del luogo).
//
// Piante disegnate a parte (data/plans/<id>.svg, elencate in data/plans/index.json): SVG a scala vera,
// 1 px = 1 m, nord in alto, con il centro del luogo nel centro della tavola. Prendono il posto della
// pianta generata e si ingrandiscono di SVG_PLAN_SCALE. Sono inserite inline: ogni livello è un
// <g id="…">, così in futuro si può ricolorare per vista o stagione (vedi planSvg()).

import { toLatLngs } from './geometry.js';

const L = window.L;

// Da questo zoom in su le piante compaiono; dal secondo l'etichetta lascia il posto alla pianta.
export const SETTLEMENT_MIN_ZOOM = 0;
export const SETTLEMENT_CLOSE_ZOOM = 1.5;

const CITY_SCALE = 4;
const CASTLE_SCALE = 12;
const SVG_PLAN_SCALE = 16;  // piante SVG: 16 = come le piante dei castelli; 1 = scala vera
const PLAN_CASTLE_SCALE = 16; // i castelli con una pianta propria: un po' più grandi, perché i dettagli si leggano

const SIZES = {
  // città: ×4
  'approdo-del-re': { real: 2.5, kind: 'city' },     // "roughly square, sprawling across several miles"
  'vecchia-citta': { real: 2.4, kind: 'city' },      // la più grande città di Westeros, poco meno popolosa di Approdo del Re
  'lannisport': { real: 1.6, kind: 'city' },         // la più grande delle Terre dell'Ovest, più piccola di Approdo del Re
  'citta-del-gabbiano': { real: 1.2, kind: 'city' }, // "much smaller than King's Landing, Lannisport, and Oldtown"
  'porto-bianco': { real: 1.2, kind: 'city' },       // "the smallest among the five major cities of Westeros"
  'braavos': { real: 3, kind: 'city' },              // cento isole in una laguna
  'volantis': { real: 4, kind: 'city' },             // "the hundred isles of Braavos can be dropped and drowned in their own harbor"
  'pentos': { real: 2.4, kind: 'city' },             // grande porto, più popoloso di Astapor
  'meereen': { real: 3, kind: 'city' },              // "as large as Astapor and Yunkai combined"
  'astapor': { real: 2.1, kind: 'city' },
  'yunkai': { real: 2.1, kind: 'city' },
  'qarth': { real: 3.4, kind: 'city' },              // "the center of the world", tre cerchia di mura
  // castelli: ×12 (×16 se hanno una pianta in PLANS)
  'grande-inverno': { real: 0.3, kind: 'castle' },   // "a huge castle complex spanning several acres"
  'harrenhal': { real: 0.52, kind: 'castle' },       // "covers three times as much ground as Winterfell"
  'delta-delle-acque': { real: 0.17, kind: 'castle' }, // "a tenth the size of Harrenhal"
  'nido-dell-aquila': { real: 0.15, kind: 'castle' },  // "no larger than Maegor's Holdfast" (qui con la montagna)
  'capo-tempesta': { real: 0.2, kind: 'castle' },    // una sola torre enorme dentro una cinta di 100 piedi
  'torri-gemelle': { real: 0.3, kind: 'castle' },    // due castelli uguali, uno per sponda, e un ponte
  'alto-giardino': { real: 0.4, kind: 'castle' },    // tre cerchia di mura e un labirinto di rovi
  'roccia-del-drago': { real: 0.25, kind: 'castle' },
  'pyke': { real: 0.25, kind: 'castle' },            // "a curtain wall encloses the headland of fifty acres"
  'lancia-del-sole': { real: 0.3, kind: 'castle' },
  'castello-nero': { real: 0.3, kind: 'castle' },
  'moat-cailin': { real: 0.3, kind: 'castle' },
  'castel-granito': { real: 1.6, kind: 'rock' },     // la Rocca: 2 leghe × 2 miglia (Martin); qui il raggio corto
};

// Raggio (km) generico per tipo e importanza, per i luoghi senza misura.
// (in proporzione con quelli misurati: un castello minore resta più piccolo di Grande Inverno)
const RADIUS = {
  city: { 1: 8, 2: 6, 3: 3.5 },
  castle: { 1: 3.6, 2: 2.6, 3: 2 },
  fortress: { 1: 3, 2: 2.4, 3: 2 },
  ruin: { 1: 3.4, 2: 3, 3: 2.4 },
  landmark: { 1: 1.6, 2: 1.4, 3: 1.2 },
};

export function settlementRadiusKm(place) {
  const s = SIZES[place.id];
  if (s) {
    const castle = PLANS[place.id] ? PLAN_CASTLE_SCALE : CASTLE_SCALE;
    return Math.max(1.2, s.real * (s.kind === 'city' ? CITY_SCALE : s.kind === 'rock' ? 1.5 : castle));
  }
  return RADIUS[place.type]?.[place.rank] ?? 1;
}

// Stili: riempimento e bordo; lo spessore dei bordi è in km e segue lo zoom.
// L'ordine conta: ogni stile è uno strato, disegnato sopra quelli prima di lui.
const STYLES = {
  rock:      { fillColor: '#8d7d67', color: '#4d4335', wallKm: 0.12 }, // montagne e scogli
  lagoon:    { fillColor: '#2a5592', color: '#5e8cc2', wallKm: 0.08 }, // acqua sotto la città (Braavos)
  town:      { fillColor: '#ddd0b3', color: '#6f5d43', wallKm: 0.32 }, // area urbana dentro le mura
  redTown:   { fillColor: '#c98a6b', color: '#6d3826', wallKm: 0.32 }, // Astapor, mattoni rossi
  yellowTown:{ fillColor: '#e2c77e', color: '#7d6420', wallKm: 0.32 }, // Yunkai, mattoni gialli
  whiteTown: { fillColor: '#eeeae0', color: '#7d7a70', wallKm: 0.32 }, // Porto Bianco, mura imbiancate
  moat:      { fillColor: '#2a5592', color: '#5e8cc2', wallKm: 0.05 }, // fossati
  court:     { fillColor: '#cdbf9f', color: '#4f4434', wallKm: 0.22 }, // cortile del castello
  curtain:   { fillColor: '#cdbf9f', color: '#4f4434', wallKm: 0.45 }, // cinta muraria molto spessa
  white:     { fillColor: '#efede6', color: '#7d7a70', wallKm: 0.16 }, // pietra bianca
  redstone:  { fillColor: '#b8694b', color: '#6d3826', wallKm: 0.2 },  // arenaria rossa
  blackstone:{ fillColor: '#3a3636', color: '#141212', wallKm: 0.2 },  // pietra nera (Roccia del Drago)
  blackRing: { fillColor: '#000', color: '#141212', wallKm: 0.25, fillOpacity: 0 }, // cinte interne di pietra nera
  inner:     { fillColor: '#d8ccae', color: '#4f4434', wallKm: 0.22 }, // cinta interna
  grass:     { fillColor: '#5b7a40', color: '#3a502a', wallKm: 0.05 }, // parco degli dèi, giardini
  whiteInner:{ fillColor: '#efede6', color: '#7d7a70', wallKm: 0.16 },
  maze:      { fillColor: '#5b7a40', color: '#2f4421', wallKm: 0.1, fillOpacity: 0, dashKm: [0.5, 0.25] },
  block:     { fillColor: '#b49b76', color: '#8a7454', wallKm: 0.06 }, // isolati
  roof:      { fillColor: '#a35f45', color: '#7c4533', wallKm: 0.06 }, // tetti rossi (templi, palazzi)
  timber:    { fillColor: '#8a6a45', color: '#4e3a23', wallKm: 0.06 }, // edifici di legno
  glass:     { fillColor: '#b9dce6', color: '#5b8796', wallKm: 0.05 }, // serre di vetro
  river:     { fillColor: '#2a5592', color: '#2a5592', wallKm: 0.02 }, // fiume dentro la pianta
  bridge:    { fillColor: '#c4b9a6', color: '#5a5040', wallKm: 0.07 }, // ponti
  pyr1:      { fillColor: '#b8704a', color: '#6d3826', wallKm: 0.06 }, // piramidi a gradoni
  pyr2:      { fillColor: '#d99a5b', color: '#7a4b25', wallKm: 0.06 },
  pyr3:      { fillColor: '#8f4c36', color: '#4d2618', wallKm: 0.06 },
  tower:     { fillColor: '#857257', color: '#3f362a', wallKm: 0.08 }, // torri e mastio
  whiteTower:{ fillColor: '#f8f6f0', color: '#6f6c63', wallKm: 0.06 },
  blackTower:{ fillColor: '#262323', color: '#0c0b0b', wallKm: 0.06 },
  blackWall: { fillColor: '#1d1b1b', color: '#1d1b1b', wallKm: 0.6, fillOpacity: 0 }, // Mura Nere di Volantis
  wallRing:  { fillColor: '#000', color: '#6f5d43', wallKm: 0.3, fillOpacity: 0 },    // cerchia di mura senza riempimento
  gold:      { fillColor: '#d8b04a', color: '#7d6420', wallKm: 0.06 }, // cupole dorate
  lava:      { fillColor: '#e0662a', color: '#8c2f10', wallKm: 0.05 },
  heart:     { fillColor: '#c0281c', color: '#6e1410', wallKm: 0.04 }, // albero-diga (foglie rosse)
  watch:     { fillColor: '#c9ccd0', color: '#3b4148', wallKm: 0.2 },  // forti dei Guardiani della Notte
  ruinWall:  { fillColor: '#8c877c', color: '#5a564e', wallKm: 0.18, fillOpacity: 0, dashKm: [0.9, 0.6] },
  rubble:    { fillColor: '#9b958a', color: '#6c675e', wallKm: 0.05 },
};

// Piante dei luoghi principali. Ogni funzione riceve:
//   add(stile, anello)  aggiunge un poligono (coordinate in km, rispetto al centro del luogo)
//   R                   raggio della pianta (km)
//   ctx                 { rnd, river: direzione del fiume più vicino, sea: direzione del mare }
const PLANS = {
  // Grande Inverno: due cerchia di granito con il fossato in mezzo, il parco degli dèi
  // con l'albero-diga rosso, il Primo Mastio, la torre spezzata e le serre di vetro.
  'grande-inverno'(add, R, { rnd }) {
    for (let k = 0; k < 7; k++) { // il villaggio d'inverno, fuori dalle mura
      const a = -1.2 + k * 0.32 + (rnd() - 0.5) * 0.15;
      add('block', rect(Math.cos(a) * R * 1.12, Math.sin(a) * R * 1.12, R * 0.14, R * 0.09, a));
    }
    add('court', poly(R * 0.95, 12, 0.03, rnd));
    add('moat', poly(R * 0.83, 12, 0.02, rnd));
    add('inner', poly(R * 0.74, 12, 0.02, rnd));
    add('grass', blobAt(-R * 0.28, R * 0.2, R * 0.3, 10, 0.25, rnd)); // parco degli dèi (a ovest)
    add('heart', circle(-R * 0.3, R * 0.22, R * 0.08, 10));           // l'albero-diga
    add('glass', rect(R * 0.25, -R * 0.42, R * 0.38, R * 0.1, 0));      // giardini di vetro
    add('roof', rect(R * 0.2, R * 0.08, R * 0.34, R * 0.2, 0.1));       // Grande Sala
    add('tower', circle(R * 0.05, -R * 0.12, R * 0.1, 10));             // Primo Mastio
    add('rubble', circle(R * 0.45, R * 0.42, R * 0.07, 8));             // la torre spezzata
    for (const [x, y] of [[0.3, 0.5], [0.36, 0.55], [0.42, 0.58]]) add('gold', circle(R * x, R * y, R * 0.02, 6)); // i bersagli del tiro con l'arco
    add('roof', rect(-R * 0.05, R * 0.38, R * 0.14, R * 0.1, 0));       // l'armeria
    add('bridge', segment([R * 0.12, R * 0.16], [-R * 0.03, R * 0.34], R * 0.03)); // il ponte coperto
    for (const [x, y] of [[-0.45, -0.2], [0.5, -0.12], [-0.05, -0.45]]) add('glass', rect(R * x, R * y, R * 0.07, R * 0.06, 0.3)); // pozze calde nei cortili
    ringTowers(add, R * 0.95, 12, R * 0.06);
    ringTowers(add, R * 0.74, 8, R * 0.06);
  },

  // Le Torri Gemelle: due castelli identici, uno per sponda del Forca Verde, ognuno con il suo fossato,
  // collegati da un unico ponte di pietra con la Torre dell'Acqua nel mezzo;
  // vicino al castello orientale un frutteto di meli e un campo di grano.
  'torri-gemelle'(add, R, { river, rnd }) {
    const a = river?.angle ?? 0; // il fiume vero passa già in mezzo: qui solo castelli e ponte
    for (const s of [-1, 1]) {
      const [cx, cy] = rotate([0, s * R * 0.62], a);
      add('moat', rect(cx, cy, R * 0.7, R * 0.62, a));
      add('court', rect(cx, cy, R * 0.52, R * 0.46, a));
      for (const [ex, ey] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const [tx, ty] = rotate([ex * R * 0.26, ey * R * 0.23], a);
        add('tower', circle(cx + tx, cy + ty, R * 0.06, 8));
      }
      const [kx, ky] = rotate([0, -s * R * 0.08], a);
      add('tower', rect(cx + kx, cy + ky, R * 0.2, R * 0.2, a));
    }
    add('bridge', rect(0, 0, R * 0.14, R * 0.9, a));
    add('tower', rect(0, 0, R * 0.2, R * 0.2, a)); // Torre dell'Acqua
    const east = rotate([0, R * 0.62], a)[0] > 0 ? 1 : -1;
    const [ox, oy] = rotate([R * 0.1, east * R * 1.25], a);
    add('grass', rect(ox, oy, R * 0.5, R * 0.32, a));                     // frutteto
    for (let k = 0; k < 8; k++) add('heart', circle(ox + (rnd() - 0.5) * R * 0.4, oy + (rnd() - 0.5) * R * 0.24, R * 0.02, 6));
    const [fx, fy] = rotate([-R * 0.45, east * R * 1.2], a);
    add('gold', rect(fx, fy, R * 0.32, R * 0.28, a));                     // campo di grano
  },

  // delle Rapide Nere; mura con le sette porte; la Fortezza Rossa di pietra rossa chiara con sette
  // torri a tamburo sul promontorio a sud-est, sopra la foce; il Tempio di Baelor (cupola e sette
  // torri di cristallo) sul Colle di Visenya a ovest; la Fossa del Drago, cupola crollata, a nord-est.
  'approdo-del-re'(add, R, { rnd }) {
    const outline = [[-1.2, -0.52], [-0.45, -0.6], [0.45, -0.56], [0.95, -0.42], [1.2, 0.02], [1.1, 0.45],
      [0.25, 0.6], [-0.85, 0.55], [-1.25, 0.18]].map(([x, y]) => [x * R * (0.97 + rnd() * 0.06), y * R * (0.97 + rnd() * 0.06)]);
    const keep = [R * 0.88, -R * 0.42];
    const sept = [-R * 0.42, 0];
    const pit = [R * 0.72, R * 0.3];
    cityBlocks(add, R, rnd, outline, 'town', 6.5, 0.1, [[...keep, R * 0.34], [...sept, R * 0.22], [...pit, R * 0.2]]);
    add('bridge', segment(sept, pit, R * 0.035));                                   // Via delle Sorelle
    add('rock', blobAt(keep[0] + R * 0.05, keep[1] - R * 0.05, R * 0.32, 10, 0.2, rnd)); // il Colle Alto di Aegon
    add('redstone', rect(keep[0], keep[1], R * 0.4, R * 0.28, -0.15));
    for (let k = 0; k < 7; k++) {                                                    // sette torri a tamburo
      const b = (k / 7) * Math.PI * 2;
      add('tower', circle(keep[0] + Math.cos(b) * R * 0.19, keep[1] + Math.sin(b) * R * 0.13, R * 0.035, 8));
    }
    add('roof', rect(keep[0] + R * 0.05, keep[1], R * 0.1, R * 0.1, -0.15));        // Fortezza di Maegor
    add('court', rect(...sept, R * 0.34, R * 0.3, 0));                              // la piazza di marmo
    add('white', circle(...sept, R * 0.11, 16));                                     // la cupola
    for (let k = 0; k < 7; k++) {
      const b = (k / 7) * Math.PI * 2;
      add('whiteTower', circle(sept[0] + Math.cos(b) * R * 0.12, sept[1] + Math.sin(b) * R * 0.12, R * 0.028, 8));
    }
    add('blackstone', circle(...pit, R * 0.13, 18));                                 // Fossa del Drago
    add('rubble', circle(pit[0] + R * 0.03, pit[1] + R * 0.02, R * 0.06, 9));
    outline.forEach(([x, y], k) => add('tower', rect(x, y, R * 0.06, R * 0.06, 0.2 * k))); // porte e torri d'angolo
  },

  // Castel Granito: una montagna lunga e stretta (est-ovest) sul Mare del Tramonto,
  // con il forte ad anello in cima e la Bocca del Leone sul lato sud.
  'castel-granito'(add, R, { rnd }) {
    add('rock', ellipse(R * 3, R, 22, 0.12, rnd));
    add('rock', ellipse(R * 1.6, R * 0.6, 14, 0.15, rnd).map(([x, y]) => [x - R * 0.3, y + R * 0.1]));
    add('court', circle(-R * 0.3, R * 0.15, R * 0.32, 10));
    ringTowers(add, R * 0.32, 6, R * 0.06, [-R * 0.3, R * 0.15]);
    add('blackstone', rect(R * 0.2, -R * 0.82, R * 0.3, R * 0.16, 0)); // Bocca del Leone
  },

  // Capo Tempesta: una sola torre enorme e rotonda ("un pugno chiodato") in una cinta altissima;
  // il lato verso il mare sta sulla scogliera bianca di Durran's Point; nel parco degli dèi un albero-diga.
  'capo-tempesta'(add, R, { rnd, sea }) {
    const b = sea ?? -Math.PI / 2;
    add('white', blobAt(Math.cos(b) * R * 0.55, Math.sin(b) * R * 0.55, R * 0.62, 12, 0.2, rnd)); // la scogliera
    add('curtain', poly(R * 0.95, 20, 0.02, rnd));
    add('block', rect(-Math.cos(b) * R * 0.62, -Math.sin(b) * R * 0.62, R * 0.4, R * 0.12, b + Math.PI / 2));
    const g = b + 2.2;
    add('grass', circle(Math.cos(g) * R * 0.68, Math.sin(g) * R * 0.68, R * 0.16, 10));
    add('heart', circle(Math.cos(g) * R * 0.68, Math.sin(g) * R * 0.68, R * 0.05, 8));
    add('tower', spiked(R * 0.5, 18, 0.12));
  },

  // Delta delle Acque: castello a tre lati tra il Tumblestone e la Forca Rossa, mura di arenaria
  // rossa che salgono dall'acqua; anche il mastio è triangolare; la Torre della Ruota con la grande
  // ruota ad acqua e la Porta dell'Acqua, mezza sommersa.
  'delta-delle-acque'(add, R, { river }) {
    const a = river?.angle ?? 0;
    const tri = [[R * 0.95, 0], [-R * 0.6, R * 0.8], [-R * 0.6, -R * 0.8]].map((p) => rotate(p, a));
    add('moat', tri.map(([x, y]) => [x * 1.3, y * 1.3]));
    add('redstone', tri);
    for (const [x, y] of tri) add('tower', circle(x, y, R * 0.1, 8));
    add('roof', tri.map(([x, y]) => [x * 0.35 - R * 0.05, y * 0.35]));        // il mastio triangolare
    const [wx, wy] = rotate([R * 0.15, R * 0.42], a);
    add('tower', circle(wx, wy, R * 0.09, 10));                                // Torre della Ruota
    const [rx, ry] = rotate([R * 0.18, R * 0.62], a);
    add('bridge', circle(rx, ry, R * 0.1, 12));                                 // la ruota ad acqua
    add('blackstone', rect(...rotate([-R * 0.2, R * 0.38], a), R * 0.16, R * 0.06, a)); // Porta dell'Acqua
  },

  // Harrenhal: il castello più grande dei Sette Regni, cinque torri smisurate fuse dal fuoco
  // del drago, mura mostruose; dentro, un parco degli dèi di venti acri (con il ruscello e l'albero-diga
  // dal volto pieno d'odio) e la fossa degli orsi.
  'harrenhal'(add, R, { rnd }) {
    const wall = poly(R * 0.92, 5, 0.12, rnd);
    add('curtain', wall);
    add('grass', blobAt(-R * 0.3, -R * 0.25, R * 0.3, 10, 0.25, rnd));       // parco degli dèi
    add('river', segment([-R * 0.55, -R * 0.2], [-R * 0.08, -R * 0.38], R * 0.03));
    add('heart', circle(-R * 0.3, -R * 0.2, R * 0.06, 9));
    add('roof', rect(R * 0.1, R * 0.2, R * 0.5, R * 0.22, 0.2));               // Sala dei Cento Focolari
    add('wallRing', ellipse(R * 0.08, R * 0.05, 12, 0, null).map(([x, y]) => [x + R * 0.3, y - R * 0.25])); // fossa degli orsi
    wall.forEach(([x, y]) => add('tower', blobAt(x, y, R * 0.17, 9, 0.45, rnd)));
  },

  // Nido dell'Aquila: sette torri bianche strette una all'altra sulla spalla della Lancia del Gigante.
  'nido-dell-aquila'(add, R, { rnd }) {
    add('rock', poly(R * 1.5, 11, 0.4, rnd));
    add('white', circle(0, 0, R * 0.42, 14));
    for (let k = 0; k < 7; k++) {
      const b = (k / 7) * Math.PI * 2;
      add('whiteTower', circle(Math.cos(b) * R * 0.27, Math.sin(b) * R * 0.27, R * 0.1, 10));
    }
  },

  // Alto Giardino: su una collina verde sopra il Mander; tre cerchia di pietra bianca, il labirinto
  // di rovi tra la prima e la seconda, il parco degli dèi con i tre alberi-diga (le Tre Cantatrici),
  // e attorno campi di rose d'oro "a perdita d'occhio".
  'alto-giardino'(add, R, { rnd }) {
    for (let k = 0; k < 40; k++) {
      const a = rnd() * Math.PI * 2;
      const d = R * (1.05 + rnd() * 0.4);
      add('gold', circle(Math.cos(a) * d, Math.sin(a) * d, R * 0.03, 6));
    }
    add('white', circle(0, 0, R * 0.95, 32));
    add('grass', circle(0, 0, R * 0.86, 32));
    for (const k of [0.82, 0.77, 0.72]) add('maze', circle(0, 0, R * k, 32));
    add('whiteInner', circle(0, 0, R * 0.64, 28));
    add('white', circle(0, 0, R * 0.4, 24));
    add('grass', circle(-R * 0.33, R * 0.33, R * 0.14, 12));
    for (const [x, y] of [[-0.37, 0.36], [-0.29, 0.37], [-0.33, 0.28]]) add('heart', circle(R * x, R * y, R * 0.035, 8));
    add('roof', rect(0, 0, R * 0.32, R * 0.22, 0));
    add('glass', rect(R * 0.3, -R * 0.3, R * 0.14, R * 0.08, 0.6));            // il tempio dalle vetrate
    ringTowers(add, R * 0.4, 6, R * 0.05);
  },

  // Vecchia Città: città di pietra alla foce del Fiume del Miele. L'Alta Torre sull'Isola della Battaglia,
  // verso il mare; la Cittadella sulle due rive del fiume, a monte, unita da ponti di pietra;
  // il Tempio Stellato a valle.
  'vecchia-citta'(add, R, { rnd, sea, seaKm }) {
    const outline = blob(R, 16, 0.2, rnd);
    const b = sea ?? Math.PI;
    const up = [-Math.cos(b) * R * 0.35, -Math.sin(b) * R * 0.35];
    const down = [Math.cos(b) * R * 0.3, Math.sin(b) * R * 0.3];
    cityBlocks(add, R, rnd, outline, 'town', 5, 0.12, [[...up, R * 0.3], [...down, R * 0.12]]);
    outline.forEach((p, k) => { if (k % 2 === 0) add('tower', circle(p[0], p[1], R * 0.04, 8)); });
    const n = b + Math.PI / 2;
    add('river', segment([-Math.cos(b) * R * 0.9, -Math.sin(b) * R * 0.9], [Math.cos(b) * R * 0.8, Math.sin(b) * R * 0.8], R * 0.06));
    for (const s of [-1, 1]) {                                                    // la Cittadella
      for (let k = 0; k < 4; k++) {
        const t = (k - 1.5) * R * 0.12;
        const x = up[0] + Math.cos(b) * t + Math.cos(n) * s * R * 0.14;
        const y = up[1] + Math.sin(b) * t + Math.sin(n) * s * R * 0.14;
        add('roof', rect(x, y, R * 0.1, R * 0.08, b));
      }
    }
    for (const t of [-0.12, 0.12]) {
      const c = [up[0] + Math.cos(b) * R * t, up[1] + Math.sin(b) * R * t];
      add('bridge', rect(c[0], c[1], R * 0.035, R * 0.22, b));
    }
    add('white', star(down[0], down[1], R * 0.1, R * 0.05, 7));                  // il Tempio Stellato
    const d = Math.min(R * 0.75, seaKm);
    const [ix, iy] = [Math.cos(b) * d, Math.sin(b) * d];
    add('moat', circle(ix, iy, R * 0.22, 16));
    add('rock', circle(ix, iy, R * 0.15, 14));
    add('whiteTower', circle(ix, iy, R * 0.09, 14));                 // l'Alta Torre, vista dall'alto:
    add('white', circle(ix, iy, R * 0.06, 12));                      // gradoni sempre più stretti
    add('gold', circle(ix, iy, R * 0.025, 8));                       // il faro in cima
  },

  // Roccia del Drago: castello di pietra nera dalle forme di drago, con tre cinte di mura
  // (doccioni al posto dei merli), il Tamburo di Pietra al centro, sotto il vulcano Montedrago;
  // sotto le mura il villaggio di pescatori con il porto.
  'roccia-del-drago'(add, R, { rnd, sea }) {
    const s = sea ?? 0;
    const b = s + Math.PI; // il vulcano sta dalla parte opposta al mare
    add('rock', blobAt(Math.cos(b) * R * 0.95, Math.sin(b) * R * 0.95, R * 0.8, 11, 0.25, rnd));
    add('lava', circle(Math.cos(b) * R * 1.05, Math.sin(b) * R * 1.05, R * 0.18, 10));
    for (let k = 0; k < 6; k++) {                                     // il villaggio e il molo
      const t = (k - 2.5) * 0.28;
      add('block', rect(Math.cos(s + t) * R * 0.95, Math.sin(s + t) * R * 0.95, R * 0.12, R * 0.08, s + t));
    }
    add('bridge', segment([Math.cos(s) * R * 0.95, Math.sin(s) * R * 0.95], [Math.cos(s) * R * 1.35, Math.sin(s) * R * 1.35], R * 0.05));
    const wall = poly(R * 0.75, 8, 0.1, rnd);
    add('blackstone', wall);
    add('blackRing', wall.map(([x, y]) => [x * 0.75, y * 0.75]));
    add('blackRing', wall.map(([x, y]) => [x * 0.52, y * 0.52]));
    wall.forEach(([x, y]) => add('blackTower', circle(x, y, R * 0.1, 8)));
    add('blackTower', circle(0, 0, R * 0.2, 14)); // il Tamburo di Pietra
    add('lava', circle(0, 0, R * 0.05, 8));
  },

  // Pyke: il castello è su tre isolotti e vari scogli staccati dal promontorio: il Grande Mastio,
  // unito alla terra da un grande ponte di pietra; più in là il Mastio Insanguinato e il Mastio delle
  // Cucine, legati da passerelle di legno e corda che ondeggiano; in fondo la Torre del Mare.
  'pyke'(add, R, { rnd, sea }) {
    const b = sea ?? 0;
    const step = (d, side) => rotate([d, side], b);
    add('rock', blobAt(...step(-R * 0.55, 0), R * 0.6, 10, 0.2, rnd)); // il promontorio
    add('court', blobAt(...step(-R * 0.55, 0), R * 0.42, 8, 0.1, rnd));
    const isles = [[R * 0.2, -R * 0.15, 0.2, 0.1], [R * 0.55, R * 0.25, 0.16, 0.025], [R * 0.62, -R * 0.38, 0.14, 0.025], [R * 0.98, R * 0.02, 0.11, 0.025]];
    let prev = step(-R * 0.2, 0);
    isles.forEach(([d, s, r, w], k) => {
      const p = step(d, s);
      add('bridge', segment(k === 2 ? step(R * 0.2, -R * 0.15) : prev, p, R * w));
      add('moat', blobAt(p[0], p[1], R * (r + 0.09), 9, 0.2, rnd)); // il mare attorno a ogni isolotto
      add('rock', blobAt(p[0], p[1], R * r, 8, 0.25, rnd));
      add('tower', circle(p[0], p[1], R * r * 0.6, 10));
      if (k !== 2) prev = p;
    });
  },

  // Castello Nero: niente mura, solo torri di pietra (del Lord Comandante, del Re, di Hardin)
  // e costruzioni di legno sotto la Barriera; sulla parete di ghiaccio la scala a zig-zag e la gabbia dell'argano.
  'castello-nero'(add, R, { rnd }) {
    add('block', rect(0, R * 0.55, R * 1.6, R * 0.1, 0)); // il cortile lungo la Barriera
    for (let k = 0; k < 7; k++) {
      const x = -R * 0.7 + k * R * 0.23 + (rnd() - 0.5) * R * 0.05;
      const y = R * 0.15 - rnd() * R * 0.5;
      add('timber', rect(x, y, R * 0.16, R * 0.1, (rnd() - 0.5) * 0.3));
    }
    for (const [x, y] of [[-0.45, 0.25], [0.1, 0.3], [0.5, 0.05], [-0.1, -0.35]]) add('tower', circle(R * x, R * y, R * 0.08, 10));
    let p = [-R * 0.55, R * 0.6];                                     // la scala sulla parete
    for (let k = 0; k < 6; k++) {
      const q = [p[0] + R * 0.12, p[1] + (k % 2 ? -1 : 1) * R * 0.08];
      add('timber', segment(p, q, R * 0.025));
      p = q;
    }
    add('bridge', rect(R * 0.3, R * 0.62, R * 0.1, R * 0.1, 0)); // la gabbia dell'argano
  },

  // Lancia del Sole: il Vecchio Palazzo sulla punta, con il mare su tre lati; attorno tre Mura
  // Serpeggianti una dentro l'altra, attraversate dritte dalla Porta Triplice; la Torre del Sole con la
  // grande cupola d'oro e la Torre della Lancia, alta e sottile con la lancia d'oro in cima;
  // fuori dalle mura, verso ovest, la Città delle Ombre.
  'lancia-del-sole'(add, R, { rnd, sea }) {
    const b = sea ?? 0;
    const at = (d, t = 0) => [Math.cos(b + t) * d, Math.sin(b + t) * d];
    for (let k = 0; k < 26; k++) {                                    // la Città delle Ombre
      const [x, y] = at(R * (0.6 + rnd() * 0.45), Math.PI + (rnd() - 0.5) * 2.2);
      add('block', rect(x, y, R * 0.1, R * 0.07, rnd() * 3));
    }
    const c = at(R * 0.15);
    add('town', blobAt(c[0], c[1], R * 0.62, 14, 0.25, rnd));
    for (const k of [0.5, 0.38]) add('wallRing', blobAt(c[0], c[1], R * k, 12, 0.3, rnd));
    add('bridge', segment(at(-R * 0.5), at(R * 0.45), R * 0.04));     // la Porta Triplice: una via dritta
    const p = at(R * 0.45);
    add('court', circle(p[0], p[1], R * 0.2, 12));
    add('gold', circle(p[0], p[1], R * 0.12, 16));                    // Torre del Sole
    const sp = at(R * 0.5, 0.55);
    add('tower', circle(sp[0], sp[1], R * 0.045, 8));                 // Torre della Lancia
    add('gold', circle(sp[0], sp[1], R * 0.018, 6));
  },

  // Moat Cailin: le rovine della fortezza nella palude, con le tre torri rimaste.
  'moat-cailin'(add, R, { rnd }) {
    add('ruinWall', poly(R * 0.85, 9, 0.2, rnd));
    for (let k = 0; k < 10; k++) {
      const a = rnd() * Math.PI * 2;
      add('rubble', rect(Math.cos(a) * R * 0.7, Math.sin(a) * R * 0.7, R * 0.12, R * 0.07, a));
    }
    for (const [x, y, r] of [[-0.35, 0.3, 0.12], [0.35, 0.28, 0.1], [0, -0.4, 0.16]]) add('tower', circle(R * x, R * y, R * r, 10));
  },

  // nella Grande Laguna; verso il mare un arco di isole alte e verdi la ripara, e nel varco c'è il
  // Titano, una fortezza a forma di guerriero; subito dentro l'Arsenale; dalla terraferma arriva l'acquedotto.
  'braavos'(add, R, { rnd, sea }) {
    const b = sea ?? 0;
    const at = (d, t = 0) => [Math.cos(b + t) * d, Math.sin(b + t) * d];
    add('lagoon', blob(R, 18, 0.12, rnd));
    for (let k = 0; k < 4; k++) {                                     // l'arco di isole verso il mare
      const t = 0.3 + k * 0.3;
      for (const s of [-1, 1]) {
        const [x, y] = at(R * 0.9, s * t);
        add('grass', rect(x, y, R * 0.3, R * 0.09, b + s * t + Math.PI / 2));
      }
    }
    const isles = [[0.1, 0.15, 0.32], [-0.25, -0.15, 0.3], [0.22, -0.32, 0.22], [-0.3, 0.3, 0.22], [0.42, 0.18, 0.15]];
    for (const [x, y, r] of isles) {
      const outline = blobAt(R * x, R * y, R * r, 10, 0.3, rnd);
      add('town', outline);
      for (let k = 0; k < 14; k++) {
        const a = rnd() * Math.PI * 2;
        const d = rnd() * R * r * 0.75;
        add(rnd() < 0.1 ? 'roof' : 'block', rect(R * x + Math.cos(a) * d, R * y + Math.sin(a) * d, R * 0.05, R * 0.035, a));
      }
    }
    add('river', segment([-R * 0.55, R * 0.02], [R * 0.55, -R * 0.02], R * 0.035));   // canali
    add('river', segment([R * 0.02, -R * 0.55], [-R * 0.02, R * 0.55], R * 0.03));
    add('bridge', segment(at(-R * 0.2), at(-R * 1.05), R * 0.025));                  // l'acquedotto
    const ar = at(R * 0.68);
    add('court', blobAt(ar[0], ar[1], R * 0.09, 8, 0.2, rnd));                       // l'Arsenale
    add('roof', rect(ar[0], ar[1], R * 0.08, R * 0.05, b));
    const [tx, ty] = at(R * 0.9);
    const n = b + Math.PI / 2;
    for (const s of [-1, 1]) add('rock', circle(tx + Math.cos(n) * s * R * 0.05, ty + Math.sin(n) * s * R * 0.05, R * 0.035, 8));
    add('tower', rect(tx, ty, R * 0.05, R * 0.16, n));                                // il Titano
  },

  // Volantis: la città su una delle foci della Rhoyne, il Lungo Ponte da una riva all'altra
  // e le Mura Nere (un grande ovale di pietra di drago) nella città vecchia, a est del fiume.
  'volantis'(add, R, { rnd, river }) {
    const a = river?.angle ?? Math.PI / 2;
    const outline = blob(R, 18, 0.18, rnd);
    cityBlocks(add, R, rnd, outline, 'town', 6, 0.1);
    add('river', rect(0, 0, R * 2.1, R * 0.16, a));
    add('bridge', rect(0, 0, R * 0.12, R * 0.34, a));
    const side = Math.sin(a) > 0 ? 1 : -1; // lato est del fiume
    const [ox, oy] = rotate([0, -side * R * 0.42], a);
    add('blackWall', ellipse(R * 0.26, R * 0.2, 20, 0, null).map(([x, y]) => [ox + x, oy + y]));
    add('roof', rect(ox, oy, R * 0.12, R * 0.08, 0));
    const [tx, ty] = rotate([R * 0.1, -side * R * 0.78], a);
    add('redstone', circle(tx, ty, R * 0.1, 14));                   // il Tempio del Signore della Luce
    add('lava', circle(tx, ty, R * 0.035, 8));
    for (let k = -2; k <= 2; k++) {                                 // case e botteghe sul Lungo Ponte
      const [bx, by] = rotate([0, k * R * 0.055], a);
      for (const s of [-1, 1]) {
        const [sx, sy] = rotate([s * R * 0.04, 0], a);
        add('block', rect(bx + sx, by + sy, R * 0.025, R * 0.035, a));
      }
    }
  },

  // Meereen: mattoni di tanti colori; la Grande Piramide (240 m) al centro, a ovest il Tempio delle
  // Grazie con le cupole d'oro e la Fossa di Daznak, la più grande arena.
  'meereen'(add, R, { rnd }) {
    const outline = blob(R, 16, 0.18, rnd);
    cityBlocks(add, R, rnd, outline, 'town', 5, 0.1, [[-R * 0.35, 0, R * 0.12]]);
    pyramid(add, 0, 0, R * 0.32, ['pyr1', 'pyr2', 'pyr3', 'pyr1', 'pyr2']);
    for (const [x, y] of [[0.5, 0.3], [-0.45, 0.45], [0.35, -0.5], [-0.55, -0.3]]) pyramid(add, R * x, R * y, R * 0.11, ['pyr3', 'pyr2']);
    for (const [x, y] of [[-0.35, 0.03], [-0.32, -0.04], [-0.39, -0.03]]) add('gold', circle(R * x, R * y, R * 0.035, 10)); // Tempio delle Grazie
    add('wallRing', ellipse(R * 0.12, R * 0.08, 14, 0, null).map(([x, y]) => [x - R * 0.62, y + R * 0.1])); // Fossa di Daznak
  },

  'astapor'(add, R, { rnd }) {
    const outline = blob(R, 16, 0.2, rnd);
    cityBlocks(add, R, rnd, outline, 'redTown', 5, 0.15);
    for (const [x, y, s] of [[0, 0, 0.22], [-0.4, 0.3, 0.13], [0.4, -0.3, 0.13], [0.3, 0.4, 0.1]]) pyramid(add, R * x, R * y, R * s, ['pyr3', 'pyr1', 'pyr3']);
  },

  'yunkai'(add, R, { rnd }) {
    const outline = blob(R, 16, 0.2, rnd);
    cityBlocks(add, R, rnd, outline, 'yellowTown', 5, 0.15);
    for (const [x, y, s] of [[0, 0, 0.2], [-0.35, -0.35, 0.12], [0.4, 0.25, 0.12]]) pyramid(add, R * x, R * y, R * s, ['gold', 'pyr2', 'gold']);
  },

  // Qarth: tre cerchia di mura una dentro l'altra.
  'qarth'(add, R, { rnd }) {
    const outline = blob(R, 18, 0.12, rnd);
    cityBlocks(add, R, rnd, outline, 'town', 5.5, 0.1);
    add('wallRing', outline.map(([x, y]) => [x * 0.78, y * 0.78]));
    add('wallRing', outline.map(([x, y]) => [x * 0.55, y * 0.55]));
    add('roof', rect(0, 0, R * 0.2, R * 0.14, 0)); // Sala dei Mille Troni
  },

  // Porto Bianco: mura imbiancate e strade dritte, sulla riva est della foce del Coltello Bianco;
  // il Castello Nuovo sulla collina, la Tana del Lupo (il castello vecchio) sul porto interno,
  // il molo del porto esterno e la Roccia della Foca, grigioverde, all'ingresso.
  'porto-bianco'(add, R, { rnd, sea }) {
    const b = sea ?? 0;
    const at = (d, t = 0) => [Math.cos(b + t) * d, Math.sin(b + t) * d];
    const den = at(R * 0.62, 0.6);
    const nc = at(R * 0.4, Math.PI);
    const outline = blob(R, 14, 0.2, rnd);
    cityBlocks(add, R, rnd, outline, 'whiteTown', 4.5, 0.12, [[...nc, R * 0.3], [...den, R * 0.22]]);
    add('white', circle(nc[0], nc[1], R * 0.2, 12));                  // Castello Nuovo
    ringTowers(add, R * 0.2, 5, R * 0.05, nc);
    add('court', rect(den[0], den[1], R * 0.24, R * 0.2, b));          // la Tana del Lupo
    ringTowers(add, R * 0.13, 4, R * 0.04, den);
    add('bridge', segment(at(R * 0.9, -0.4), at(R * 1.35, -0.15), R * 0.05)); // il molo
    const sr = at(R * 1.5, 0.15);
    add('rock', circle(sr[0], sr[1], R * 0.14, 10));                  // Roccia della Foca
  },

  // Forte Terrore: mura spesse con i merli a punta, "come denti di pietra", e torri massicce.
  'forte-terrore'(add, R, { rnd }) {
    add('court', spiked(R * 0.85, 22, 0.1));
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + 0.3;
      add('tower', circle(Math.cos(a) * R * 0.8, Math.sin(a) * R * 0.8, R * 0.13, 10));
    }
    add('tower', rect(0, 0, R * 0.36, R * 0.3, rnd()));
  },

  // Pentos: mura alte e massicce con tante torri quadrate di mattoni, tetti di tegole,
  // un grande tempio rosso.
  'pentos'(add, R, { rnd }) {
    const outline = blob(R, 16, 0.18, rnd);
    cityBlocks(add, R, rnd, outline, 'town', 5.5, 0.1, [[R * 0.15, R * 0.1, R * 0.15]]);
    outline.forEach(([x, y], k) => add('tower', rect(x, y, R * 0.06, R * 0.06, k * 0.4)));
    add('redstone', circle(R * 0.15, R * 0.1, R * 0.1, 14));          // il tempio rosso
    add('lava', circle(R * 0.15, R * 0.1, R * 0.035, 8));             // i fuochi notturni
  },
};

const ON_RIVER = new Set(['torri-gemelle', 'volantis']);
const IN_WATER = new Set(['braavos']); // Braavos sta proprio nella laguna

// Carica le piante SVG elencate in data/plans/index.json: { id del luogo: testo SVG }.
// Se il file manca o una pianta non si carica, quel luogo usa la pianta generata.
export async function loadSvgPlans() {
  const plans = {};
  try {
    const res = await fetch('data/plans/index.json');
    if (!res.ok) return plans;
    const { plans: ids = [] } = await res.json();
    await Promise.all(ids.map(async (id) => {
      const r = await fetch(`data/plans/${id}.svg`);
      if (r.ok) plans[id] = await r.text();
    }));
  } catch (err) {
    console.warn('Piante SVG non caricate:', err);
  }
  return plans;
}

const svgPlanElements = new Map();
// L'elemento <svg> della pianta di un luogo (per ricolorare un livello: planSvg(id).querySelector('#mura')).
export const planSvg = (id) => svgPlanElements.get(id);

// Le piante SVG hanno fuori dalle mura la piazza e il villaggio (a sud, verso la strada):
// lì il nome li coprirebbe, quindi va sopra la pianta, appena oltre le mura (#mura).
// Restituisce la distanza in km dal punto del luogo al bordo nord delle mura, o null se non c'è pianta SVG.
const svgLabelKm = new Map();
export function svgPlanLabelKm(id) {
  const svg = svgPlanElements.get(id);
  if (!svg) return null;
  if (!svgLabelKm.has(id)) {
    const walls = svg.querySelector('#mura') ?? svg;
    const box = walls.getBBox?.();
    if (!box?.height) return null; // non ancora disegnata
    const [, , , h] = (svg.getAttribute('viewBox') ?? '0 0 900 900').split(/[\s,]+/).map(Number);
    svgLabelKm.set(id, ((h / 2 - box.y) / 1000) * SVG_PLAN_SCALE);
  }
  return svgLabelKm.get(id);
}

function addSvgPlan(map, place, text) {
  const svg = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
  if (svg.nodeName !== 'svg') {
    console.warn(`Pianta di ${place.id}: SVG non valido`);
    return false;
  }
  svg.querySelectorAll('metadata, title, desc').forEach((e) => e.remove()); // es. il manifesto C2PA
  svg.querySelector('#centro')?.setAttribute('display', 'none');            // serve solo ad allineare
  const [, , w, h] = (svg.getAttribute('viewBox') ?? '0 0 900 900').split(/[\s,]+/).map(Number);
  svg.setAttribute('preserveAspectRatio', 'none');
  // il centro della tavola va sul punto del luogo; 1 px = 1 m, ingrandito di SVG_PLAN_SCALE
  const hx = (w / 2 / 1000) * SVG_PLAN_SCALE;
  const hy = (h / 2 / 1000) * SVG_PLAN_SCALE;
  const [x, y] = place.at;
  L.svgOverlay(svg, [[y - hy, x - hx], [y + hy, x + hx]], { pane: 'settlements', interactive: false }).addTo(map);
  svgPlanElements.set(place.id, svg);
  return true;
}

export function drawSettlements(map, places, { rivers = [], land = [], svgPlans = {} } = {}) {
  map.createPane('settlements').style.zIndex = '300';
  const renderer = L.svg({ pane: 'settlements', padding: 0.5 });
  const rings = Object.fromEntries(Object.keys(STYLES).map((k) => [k, []]));

  for (const place of places) {
    if (svgPlans[place.id] && addSvgPlan(map, place, svgPlans[place.id])) continue;
    const rnd = seeded(place.id);
    const R = settlementRadiusKm(place);
    let center = place.at;
    const plan = PLANS[place.id];
    const ctx = { rnd };
    if (plan || place.port) {
      ctx.river = nearestRiver(place.at, rivers);
      const sea = seaDirection(place.at, land);
      ctx.sea = sea?.angle ?? null;
      ctx.seaKm = sea?.km ?? Infinity;
    }
    // le piante che stanno a cavallo di un fiume si centrano sul fiume
    if (ctx.river && ON_RIVER.has(place.id)) center = ctx.river.at;
    // le città di porto stanno sulla costa: la pianta si sposta verso l'entroterra,
    // così il mare bagna le mura invece di coprire mezza città
    else if (place.type === 'city' && place.port && ctx.sea != null && !IN_WATER.has(place.id)) {
      const shift = Math.max(0, R * 0.85 - ctx.seaKm);
      center = [center[0] - Math.cos(ctx.sea) * shift, center[1] - Math.sin(ctx.sea) * shift];
      ctx.seaKm += shift;
    }
    const add = (style, ring) => rings[style].push(ring.map(([dx, dy]) => [center[0] + dx, center[1] + dy]));
    if (plan) plan(add, R, ctx);
    else if (place.type === 'city') drawCity(add, R, rnd, place.rank);
    else if (place.type === 'castle') drawCastle(add, R, rnd, place.rank, 'court');
    else if (place.type === 'fortress') drawCastle(add, R, rnd, 3, 'watch');
    else if (place.type === 'ruin') drawRuin(add, R, rnd);
    else drawHamlet(add, R, rnd);
  }

  const layers = Object.entries(STYLES)
    .filter(([name]) => rings[name].length)
    .map(([name, s]) => ({
      s,
      layer: L.polygon(rings[name].map((r) => [toLatLngs(r)]), {
        renderer, interactive: false, fillColor: s.fillColor, fillOpacity: s.fillOpacity ?? 1,
        color: s.color, opacity: 1, lineJoin: 'round', lineCap: 'round',
      }).addTo(map),
    }));

  const pane = map.getPane('settlements');
  const update = () => {
    const z = map.getZoom();
    pane.style.display = z < SETTLEMENT_MIN_ZOOM ? 'none' : '';
    const pxPerKm = 2 ** z;
    for (const { s, layer } of layers) {
      layer.setStyle({
        weight: Math.max(0.5, s.wallKm * pxPerKm),
        dashArray: s.dashKm ? s.dashKm.map((d) => (d * pxPerKm).toFixed(1)).join(' ') : null,
      });
    }
  };
  map.on('zoomend', update);
  update();
}

// --- piante generiche ---

// Città: mura irregolari con torri, isolati a griglia leggermente ruotata, qualche tetto rosso
// e, per le capitali, una rocca su un lato.
function drawCity(add, R, rnd, rank) {
  const outline = blob(R, 16, 0.22, rnd);
  const a = rnd() * Math.PI * 2;
  const angle = rnd() * Math.PI;
  const [kx, ky] = [Math.cos(a) * R * 0.55, Math.sin(a) * R * 0.55];
  const k = R * (rank === 1 ? 0.2 : 0.16);
  cityBlocks(add, R, rnd, outline, 'town', rank === 1 ? 5.5 : 4.2, 0.12, rank <= 2 ? [[kx, ky, k * 1.6]] : []);
  outline.forEach((p, k2) => { if (k2 % 2 === 0) add('tower', circle(p[0], p[1], R * 0.05, 8)); });
  if (rank <= 2) {
    add('court', rect(kx, ky, k * 2, k * 1.6, angle));
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const [tx, ty] = rotate([sx * k, sy * k * 0.8], angle);
      add('tower', circle(kx + tx, ky + ty, k * 0.28, 8));
    }
    add('roof', rect(kx, ky, k * 0.8, k * 0.8, angle));
  }
}

// Area urbana dentro un contorno, con isolati a griglia leggermente ruotata.
// `holes` ([x, y, raggio]) lascia liberi i punti dove va un monumento.
function cityBlocks(add, R, rnd, outline, style, density, gaps, holes = []) {
  add(style, outline);
  const angle = rnd() * Math.PI;
  const step = R / density;
  const inner = outline.map(([x, y]) => [x * 0.86, y * 0.86]);
  const n = Math.ceil(density * 1.6);
  for (let i = -n; i <= n; i++) {
    for (let j = -n; j <= n; j++) {
      const [cx, cy] = rotate([i * step, j * step], angle);
      if (!inside([cx, cy], inner) || rnd() < gaps) continue;
      if (holes.some(([hx, hy, hr]) => Math.hypot(cx - hx, cy - hy) < hr)) continue;
      const w = step * (0.55 + rnd() * 0.25);
      const h = step * (0.55 + rnd() * 0.25);
      add(rnd() < 0.08 ? 'roof' : 'block', rect(cx, cy, w, h, angle));
    }
  }
}

// Castello: cinta muraria poligonale, torri agli angoli, mastio al centro;
// i castelli più importanti hanno un piccolo borgo fuori dalle mura.
function drawCastle(add, R, rnd, rank, courtStyle) {
  const n = 4 + Math.floor(rnd() * 3);
  const rot = rnd() * Math.PI;
  const wall = [];
  for (let k = 0; k < n; k++) {
    const a = rot + (k / n) * Math.PI * 2;
    const r = R * 0.85 * (0.85 + rnd() * 0.3);
    wall.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  if (rank <= 2) {
    const a = rnd() * Math.PI * 2;
    for (let k = 0, m = rank === 1 ? 8 : 5; k < m; k++) {
      const b = a + (rnd() - 0.5) * 1.6;
      const d = R * (1.1 + rnd() * 0.35);
      const s = R * 0.12;
      add('block', rect(Math.cos(b) * d, Math.sin(b) * d, s * (1 + rnd()), s, b));
    }
  }
  add(courtStyle, wall);
  for (const [x, y] of wall) add('tower', circle(x, y, R * 0.1, 8));
  const k = R * (0.2 + rnd() * 0.06);
  add('tower', rect(0, 0, k * 2, k * 2, rot));
}

// Rovine: mura spezzate (tratteggiate, senza riempimento) e macerie sparse.
function drawRuin(add, R, rnd) {
  add('ruinWall', blob(R * 0.8, 7, 0.25, rnd));
  for (let k = 0; k < 9; k++) {
    const a = rnd() * Math.PI * 2;
    const d = rnd() * R * 0.7;
    const s = R * (0.05 + rnd() * 0.07);
    add('rubble', rect(Math.cos(a) * d, Math.sin(a) * d, s * 1.6, s, a));
  }
}

// Luoghi minori (locande, guadi, villaggi): un gruppetto di case.
function drawHamlet(add, R, rnd) {
  for (let k = 0; k < 4; k++) {
    const a = rnd() * Math.PI * 2;
    const d = rnd() * R * 0.6;
    const s = R * (0.18 + rnd() * 0.1);
    add(k === 0 ? 'roof' : 'block', rect(Math.cos(a) * d, Math.sin(a) * d, s * 1.5, s, a));
  }
}

// --- contesto: fiume e mare vicini ---

// Il tratto di fiume più vicino (entro 25 km): punto sul fiume e direzione della corrente.
function nearestRiver(p, rivers) {
  let best = null;
  for (const r of rivers) {
    const pts = r.points;
    for (let k = 0; k < pts.length - 1; k++) {
      const [ax, ay] = pts[k];
      const [bx, by] = pts[k + 1];
      const dx = bx - ax;
      const dy = by - ay;
      const len2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / len2));
      const q = [ax + dx * t, ay + dy * t];
      const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (d < 25 && (!best || d < best.d)) best = { d, at: q, angle: Math.atan2(dy, dx) };
    }
  }
  return best;
}

// Direzione (angolo) e distanza (km) del mare più vicino, cercato entro 40 km; null se non c'è.
function seaDirection(p, land) {
  if (!land.length) return null;
  const isSea = (q) => !land.some((ring) => inside(q, ring));
  for (const d of [3, 6, 10, 15, 22, 30, 40]) {
    let sx = 0;
    let sy = 0;
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      if (isSea([p[0] + Math.cos(a) * d, p[1] + Math.sin(a) * d])) { sx += Math.cos(a); sy += Math.sin(a); }
    }
    if (sx || sy) return { angle: Math.atan2(sy, sx), km: d };
  }
  return null;
}

// --- geometria ---

function blob(R, n, jitter, rnd) {
  const pts = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const r = R * (1 - jitter / 2 + rnd() * jitter);
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return pts;
}

const blobAt = (x, y, R, n, jitter, rnd) => blob(R, n, jitter, rnd).map(([px, py]) => [x + px, y + py]);
const poly = (R, n, jitter, rnd) => blob(R, n, jitter, rnd);

function ellipse(rx, ry, n, jitter, rnd) {
  return Array.from({ length: n }, (_, k) => {
    const a = (k / n) * Math.PI * 2;
    const f = rnd ? 1 - jitter / 2 + rnd() * jitter : 1;
    return [Math.cos(a) * rx * f, Math.sin(a) * ry * f];
  });
}

// Contorno quasi quadrato con i lati un po' mossi (Approdo del Re).
function squareish(R, rnd) {
  const pts = [];
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2 + Math.PI / 4;
    const r = R / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) * 0.78 * (0.94 + rnd() * 0.1);
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return pts;
}

// Torre rotonda con la merlatura sporgente (Capo Tempesta).
function spiked(R, n, depth) {
  return Array.from({ length: n * 2 }, (_, k) => {
    const a = (k / (n * 2)) * Math.PI * 2;
    const r = k % 2 ? R * (1 - depth) : R;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
}

// Stella a n punte (il Tempio Stellato).
function star(cx, cy, r1, r2, n) {
  return Array.from({ length: n * 2 }, (_, k) => {
    const a = (k / (n * 2)) * Math.PI * 2;
    const r = k % 2 ? r2 : r1;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });
}

// Piramide a gradoni vista dall'alto: quadrati uno dentro l'altro.
function pyramid(add, x, y, s, styles) {
  styles.forEach((style, k) => {
    const w = s * 2 * (1 - k / styles.length);
    add(style, rect(x, y, w, w, 0));
  });
}

// Torri lungo una cerchia di raggio r (centrata in c).
function ringTowers(add, r, n, size, c = [0, 0]) {
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    add('tower', circle(c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, size, 8));
  }
}

// Rettangolo sottile tra due punti (ponti).
function segment([ax, ay], [bx, by], w) {
  const len = Math.hypot(bx - ax, by - ay);
  return rect((ax + bx) / 2, (ay + by) / 2, len, w, Math.atan2(by - ay, bx - ax));
}

function rect(cx, cy, w, h, angle) {
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]
    .map((p) => rotate(p, angle))
    .map(([x, y]) => [cx + x, cy + y]);
}

function circle(cx, cy, r, n) {
  return Array.from({ length: n }, (_, k) => {
    const a = (k / n) * Math.PI * 2;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });
}

function rotate([x, y], a) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [x * c - y * s, x * s + y * c];
}

function inside([x, y], poly) {
  let ok = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ok = !ok;
  }
  return ok;
}

// Generatore casuale con seme (mulberry32), dal nome del luogo.
function seeded(text) {
  let h = 1779033703;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 3432918353);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
