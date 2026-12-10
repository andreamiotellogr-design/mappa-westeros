// Etichette della mappa: compaiono e scompaiono in base allo zoom, come su Google Maps.

import { toLatLng } from './geometry.js';

const L = window.L;

// Intervallo di zoom predefinito per tipo di etichetta [min, max].
const ZOOM_RANGE = {
  continent: [-6, -3.25],
  ocean:     [-6, -1.25],
  region:    [-3, -0.75],
  sea:       [-2.75, 1],
  feature:   [-1.5, 1],
};

// Zoom a cui arrivare quando si sceglie l'etichetta dalla ricerca.
const FOCUS_ZOOM = { continent: -2.5, ocean: -2.5, region: -1.5, sea: -1, feature: -0.5 };

export const KIND_LABELS = {
  continent: 'Continente',
  ocean: 'Mare',
  region: 'Regione',
  sea: 'Mare o baia',
  feature: 'Luogo naturale',
};

export function addLabels(map, labels) {
  const entries = labels.map((label) => {
    const [defMin, defMax] = ZOOM_RANGE[label.kind] ?? [-6, 1];
    const html = `<span style="--rot:${label.rot ?? 0}deg">${escapeHtml(label.text)}</span>`;
    const marker = L.marker(toLatLng(label.at), {
      icon: L.divIcon({ className: `map-label map-label--${label.kind}`, html, iconSize: null }),
      interactive: false,
      keyboard: false,
      pane: 'labels',
    }).addTo(map);
    return { label, marker, min: label.min ?? defMin, max: label.max ?? defMax };
  });

  const update = () => {
    const z = map.getZoom();
    for (const e of entries) {
      const el = e.marker.getElement();
      if (el) el.classList.toggle('is-hidden', z < e.min || z > e.max);
    }
  };
  map.on('zoomend', update);
  update();

  const searchItems = labels.map((label) => ({
    name: label.text,
    kind: KIND_LABELS[label.kind] ?? '',
    latlng: toLatLng(label.at),
    zoom: FOCUS_ZOOM[label.kind] ?? -1,
  }));

  return { searchItems };
}

function escapeHtml(text) {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
