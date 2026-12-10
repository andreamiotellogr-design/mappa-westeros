// Stemmi semplificati disegnati da codice: uno scudo con un simbolo geometrico.
// Non riproducono gli stemmi ufficiali, ne evocano solo colori e simbolo.

const SHIELD = 'M10 8 H90 V60 C90 92 66 108 50 116 C34 108 10 92 10 60 Z';

// Ogni simbolo riceve i colori (c = simbolo, f = sfondo) e restituisce SVG.
const GLYPHS = {
  wolf: (c, f) => `
    <path fill="${c}" d="M50 30 L60 18 L64 38 L76 52 L67 70 L56 78 L50 92 L44 78 L33 70 L24 52 L36 38 L40 18 Z"/>
    <circle cx="42" cy="52" r="3" fill="${f}"/><circle cx="58" cy="52" r="3" fill="${f}"/>`,
  lion: (c, f) => `
    <polygon fill="${c}" points="${star(50, 56, 30, 22, 14)}"/>
    <circle cx="50" cy="56" r="14" fill="${f}"/>
    <circle cx="50" cy="56" r="10" fill="${c}"/>`,
  stag: (c) => `
    <path fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round"
      d="M43 48 L33 28 M33 28 L22 26 M33 28 L31 15 M57 48 L67 28 M67 28 L78 26 M67 28 L69 15"/>
    <path fill="${c}" d="M40 44 L60 44 L55 80 L50 88 L45 80 Z"/>`,
  dragon: (c) => `
    <path fill="${c}" d="M50 50 L18 28 L28 58 Z M58 50 L86 26 L78 60 Z"/>
    <path fill="${c}" d="M32 92 C40 66 62 72 62 52 C62 40 54 34 48 38 L54 28 C70 30 74 46 70 58 C64 78 46 76 42 96 Z"/>`,
  fish: (c, f) => `
    <path fill="none" stroke="${c}" stroke-opacity=".5" stroke-width="3" d="M14 86 Q26 80 38 86 T62 86 T86 86"/>
    <ellipse cx="46" cy="56" rx="24" ry="11" fill="${c}"/>
    <path fill="${c}" d="M66 56 L82 44 L82 68 Z"/>
    <circle cx="32" cy="53" r="2.5" fill="${f}"/>`,
  'moon-falcon': (c, f) => `
    <circle cx="50" cy="48" r="24" fill="${c}"/>
    <circle cx="58" cy="44" r="21" fill="${f}"/>
    <path fill="${c}" d="M50 58 L34 50 L44 64 L50 86 L56 64 L66 50 Z"/>`,
  kraken: (c) => `
    <ellipse cx="50" cy="38" rx="14" ry="17" fill="${c}"/>
    <path fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round"
      d="M40 50 Q26 66 30 86 M45 54 Q38 74 44 94 M50 55 L50 96 M55 54 Q62 74 56 94 M60 50 Q74 66 70 86"/>`,
  rose: (c, f) => `
    <path stroke="${c}" stroke-width="4" d="M50 66 L50 98"/>
    ${[0, 72, 144, 216, 288].map((a) => {
      const r = (a * Math.PI) / 180;
      return `<circle cx="${50 + Math.sin(r) * 12}" cy="${50 - Math.cos(r) * 12}" r="11" fill="${c}"/>`;
    }).join('')}
    <circle cx="50" cy="50" r="7" fill="${f}"/><circle cx="50" cy="50" r="4" fill="${c}"/>`,
  'sun-spear': (c) => `
    <polygon fill="${c}" points="${star(50, 56, 30, 20, 12)}"/>
    <circle cx="50" cy="56" r="17" fill="${c}"/>
    <path stroke="#f1c84b" stroke-width="5" stroke-linecap="round" d="M24 92 L72 26"/>
    <path fill="#f1c84b" d="M72 18 L80 32 L68 30 Z"/>`,
  flayed: (c) => `
    <path fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round"
      d="M30 30 L70 82 M70 30 L30 82 M50 40 L50 72 M50 72 L38 96 M50 72 L62 96"/>
    <circle cx="50" cy="28" r="9" fill="${c}"/>`,
  towers: (c) => `
    <path fill="${c}" d="M18 96 V40 H22 V34 H27 V40 H31 V34 H36 V40 H40 V96 Z M60 96 V40 H64 V34 H69 V40 H73 V34 H78 V40 H82 V96 Z"/>
    <rect x="40" y="62" width="20" height="8" fill="${c}"/>`,
  bear: (c) => `
    <ellipse cx="50" cy="72" rx="20" ry="24" fill="${c}"/>
    <circle cx="50" cy="40" r="13" fill="${c}"/>
    <circle cx="40" cy="29" r="5" fill="${c}"/><circle cx="60" cy="29" r="5" fill="${c}"/>`,
  giant: (c) => `
    <circle cx="50" cy="28" r="9" fill="${c}"/>
    <path fill="${c}" d="M40 40 H60 L64 76 H36 Z"/>
    <path fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round" d="M40 44 L24 24 M60 44 L76 24 M44 76 L40 98 M56 76 L60 98"/>
    <path fill="none" stroke="${c}" stroke-width="2" stroke-dasharray="3 3" d="M18 18 L30 30 M82 18 L70 30"/>`,
  sunburst: (c) => `<polygon fill="${c}" points="${star(50, 56, 34, 12, 16)}"/><circle cx="50" cy="56" r="10" fill="${c}"/>`,
  hunter: (c) => `
    <circle cx="44" cy="30" r="8" fill="${c}"/>
    <path fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round" d="M44 40 L44 70 M44 70 L34 96 M44 70 L56 96 M44 48 L64 52"/>
    <path fill="none" stroke="${c}" stroke-width="3" d="M66 30 Q80 52 66 74 M66 30 L66 74"/>`,
  trident: (c) => `
    <path fill="none" stroke="${c}" stroke-width="5" stroke-linecap="round" d="M50 34 L50 100 M32 30 V46 Q32 56 50 56 Q68 56 68 46 V30"/>
    <path fill="${c}" d="M50 22 L56 36 H44 Z M32 22 L37 34 H27 Z M68 22 L73 34 H63 Z"/>`,
  quarterly: (c, f) => `
    <rect x="0" y="0" width="50" height="60" fill="${f}"/>
    <rect x="50" y="0" width="50" height="60" fill="${c}"/>
    <rect x="0" y="60" width="50" height="60" fill="${c}"/>
    <rect x="50" y="60" width="50" height="60" fill="${f}"/>
    <polygon fill="#f3d24a" points="${star(30, 34, 10, 5, 8)}"/>
    <circle cx="72" cy="84" r="9" fill="#f3f3f3"/><circle cx="76" cy="81" r="8" fill="${f}"/>`,
  plain: () => '',
};

function star(cx, cy, outer, inner, points) {
  const out = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    out.push(`${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`);
  }
  return out.join(' ');
}

// --- Stemmi originali (solo in locale) ------------------------------------
// La cartella è esclusa da git, quindi queste immagini non vengono mai pubblicate.

const LOCAL_EXTENSIONS = ['svg', 'png', 'webp'];
const localSigils = new Map();

export async function loadLocalSigils(houses) {
  await Promise.all(houses.map(async (house) => {
    for (const ext of LOCAL_EXTENSIONS) {
      const url = `reference/stemmi/${house.id}.${ext}`;
      if (await imageExists(url)) {
        localSigils.set(house.id, url);
        return;
      }
    }
  }));
  return localSigils.size;
}

function imageExists(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = url;
  });
}

// Le figure disegnate qui (lupo, drago…) sono troppo povere: le casate senza stemma illustrato
// mostrano solo lo scudo con il colore del campo.
const SHOW_DRAWN_GLYPHS = false;

let uid = 0;

/** Restituisce l'SVG dello stemma di una casata. */
export function sigilSvg(house, size = 48) {
  const local = localSigils.get(house.id);
  if (local) {
    return `<img class="sigil sigil--image" src="${local}" width="${size}" height="${Math.round(size * 1.2)}" alt="Stemma di ${house.name}">`;
  }
  const { glyph, field, charge, image, lift = 0 } = house.sigil;
  const draw = SHOW_DRAWN_GLYPHS ? (GLYPHS[glyph] ?? GLYPHS.plain) : GLYPHS.plain;
  // Stemma illustrato (data/stemmi/, 250 × 300 px), ritagliato dalla forma dello scudo.
  // `lift` (houses.json) lo alza perché la figura non finisca sulla punta: sotto resta il campo,
  // che ha lo stesso colore dello sfondo dell'immagine. Serve per le immagini con la figura al centro.
  const figure = image
    ? `<image href="${image}" x="5" y="${8 - lift}" width="90" height="108" preserveAspectRatio="xMidYMid slice"/>`
    : draw(charge, field);
  const clip = `sigil-clip-${uid++}`;
  return `<svg class="sigil" viewBox="0 0 100 120" width="${size}" height="${Math.round(size * 1.2)}" role="img" aria-label="Stemma di ${house.name}">
    <defs><clipPath id="${clip}"><path d="${SHIELD}"/></clipPath></defs>
    <g clip-path="url(#${clip})">
      <rect width="100" height="120" fill="${field}"/>
      ${figure}
    </g>
    <path d="${SHIELD}" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="3"/>
  </svg>`;
}
