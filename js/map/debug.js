// Modalità autore: aggiungi ?debug=1 all'indirizzo.
// Mostra le coordinate sotto il mouse, una griglia ogni 500 km e,
// al clic, copia negli appunti le coordinate [x, y] da incollare nei file dati.

import { WORLD_BOUNDS as B } from '../config.js';

const L = window.L;

export function enableDebug(map) {
  window.__map = map;

  const readout = L.control({ position: 'bottomleft' });
  readout.onAdd = () => {
    const div = L.DomUtil.create('div', 'debug-readout');
    div.textContent = 'x: –  y: –';
    map.on('mousemove', (e) => {
      div.textContent = `x: ${Math.round(e.latlng.lng)}  y: ${Math.round(e.latlng.lat)}  zoom: ${map.getZoom()}`;
    });
    return div;
  };
  readout.addTo(map);

  const grid = L.layerGroup().addTo(map);
  const style = { color: '#ffffff', weight: 1, opacity: 0.25, interactive: false, dashArray: '4 4' };
  for (let x = 0; x <= B.maxX; x += 500) {
    L.polyline([[B.minY, x], [B.maxY, x]], style).addTo(grid);
  }
  for (let y = 0; y <= B.maxY; y += 500) {
    L.polyline([[y, B.minX], [y, B.maxX]], style).addTo(grid);
    if (y % 1000 !== 0) continue;
    for (let x = 0; x <= B.maxX; x += 1000) {
      L.marker([y, x], {
        icon: L.divIcon({ className: 'debug-grid-label', html: `<span>${x}, ${y}</span>`, iconSize: null }),
        interactive: false,
        keyboard: false,
      }).addTo(grid);
    }
  }

  map.on('click', (e) => {
    const text = `[${Math.round(e.latlng.lng)}, ${Math.round(e.latlng.lat)}]`;
    navigator.clipboard?.writeText(text).catch(() => {});
    L.popup()
      .setLatLng(e.latlng)
      .setContent(`<code>${text}</code><br><small>Copiato negli appunti</small>`)
      .openOn(map);
  });
}
