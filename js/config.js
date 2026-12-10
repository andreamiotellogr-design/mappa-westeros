// Configurazione generale della mappa.
//
// Sistema di coordinate: ogni unità della mappa è 1 km.
//   x = km verso est, y = km verso nord.
//   La Barriera è a y ≈ 6326, la costa sud di Dorne a y ≈ 1370.
// Leaflet usa [lat, lng], quindi un punto [x, y] diventa [y, x] (vedi geometry.js).

export const WORLD_BOUNDS = { minX: 0, maxX: 10387, minY: 0, maxY: 6767 };

// Vista iniziale: Westeros e il Mare Stretto.
export const INITIAL_VIEW = { minX: 900, maxX: 4300, minY: 1200, maxY: 6800 };

// La geografia disegnata (data/geography.json) usa ancora le vecchie coordinate:
// Verrà eliminata quando ridisegneremo le coste sulle posizioni corrette.
export const GEOGRAPHY_TRANSFORM = { sx: 1.294, sy: 1.264, tx: 1154, ty: 512 };

// A zoom 6 un km vale 64 pixel: abbastanza per leggere le piante disegnate (data/plans/, 1 px ≈ 1 m vero).
export const MAX_ZOOM = 6;

export const SEASONS = 8;

// (1 miglio = 1,609 km). Fuori strada il tempo aumenta di ×1,5 (vedi js/routing/router.js).
export const SPEEDS = {
  walk:   { label: 'A piedi',  kmPerDay: 32 },   // 20 miglia al giorno
  horse:  { label: 'A cavallo', kmPerDay: 56 },  // 35 miglia al giorno, andatura sostenibile
  ship:   { label: 'In nave',  kmPerDay: 193 },  // 120 miglia al giorno, nave a vela
  dragon: { label: 'In drago', kmPerHour: 97, hoursPerDay: 12 },       // "realistico": 60 mi/h
  dragonShow: { label: 'Come nella serie', kmPerHour: 225, hoursPerDay: 12 }, // ≈ 140 mi/h (stagione 7)
};

// L'Incollatura (The Neck): palude che si attraversa solo sulla sopraelevata della Strada del Re.
// Fuori strada, qui dentro si va lentissimi (in pratica il percorso resta sulla strada).
export const SWAMPS = [
  [[1850, 4690], [2560, 4690], [2560, 4250], [1850, 4250]],
];

export const WALL = [[2358, 6326], [2841, 6320]];

// Indirizzo di contatto mostrato nella finestra "Informazioni" (vuoto = la riga non compare).
// Scritto al contrario e a pezzi (nome, dominio) perché i programmi che raccolgono mail dai siti non lo trovino:
// js/ui/about.js lo ricompone solo quando la finestra si apre.
export const CONTACT_EMAIL = ['6041olletoimaerdna', 'moc.liamg'];
