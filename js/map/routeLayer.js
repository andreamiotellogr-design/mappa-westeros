// Disegna sulla mappa il percorso calcolato: è interfaccia, quindi segue i colori della scheda.
// Rosso su terra (con un bordo chiaro), tratteggio chiaro in nave, arancio in volo; partenza e arrivo.
// Gli stessi colori sono nei passi del pannello (.dir__step in css/style.css).

import { toLatLng, toLatLngs } from './geometry.js';

const L = window.L;
const RED = '#b23a2a';
const CASING = '#f7f2e7';
const STYLE = {
  road: { color: RED, weight: 5 },
  offroad: { color: RED, weight: 5, dashArray: '1 9', lineCap: 'round' },
  ship: { color: CASING, weight: 4, dashArray: '10 8' },
  dragon: { color: '#e5732e', weight: 4, dashArray: '12 10' },
};

export function createRouteLayer(map) {
  map.createPane('route').style.zIndex = '455';
  const renderer = L.svg({ pane: 'route', padding: 0.5 });
  const group = L.layerGroup().addTo(map);

  function clear() {
    group.clearLayers();
  }

  function show(legs) {
    clear();
    const common = { renderer, interactive: false, lineJoin: 'round', lineCap: 'round' };
    for (const leg of legs) {
      const line = toLatLngs(leg.points);
      if (leg.kind !== 'ship' && leg.kind !== 'dragon' && leg.kind !== 'offroad') {
        L.polyline(line, { ...common, color: CASING, weight: 9, opacity: 0.95 }).addTo(group);
      }
      if (leg.kind === 'offroad') {
        L.polyline(line, { ...common, color: CASING, weight: 9, opacity: 0.6 }).addTo(group);
      }
      L.polyline(line, { ...common, ...STYLE[leg.kind] }).addTo(group);
    }
    const first = legs[0].points[0];
    const last = legs[legs.length - 1].points.at(-1);
    L.circleMarker(toLatLng(first), {
      renderer, interactive: false, radius: 7, color: '#2a241c', weight: 3, fillColor: '#fff', fillOpacity: 1,
    }).addTo(group);
    L.circleMarker(toLatLng(last), {
      renderer, interactive: false, radius: 8, color: '#fff', weight: 3, fillColor: RED, fillOpacity: 1,
    }).addTo(group);

    // inquadra il percorso lasciando spazio al pannello a sinistra
    const bounds = L.latLngBounds(legs.flatMap((l) => toLatLngs(l.points)));
    const isMobile = window.innerWidth <= 600;
    map.flyToBounds(bounds, {
      paddingTopLeft: isMobile ? [30, window.innerHeight * 0.55 + 20] : [16 + 380 + 40, 60],
      paddingBottomRight: isMobile ? [30, 30] : [60, 60],
      duration: 0.8,
    });
  }

  return { show, clear };
}
