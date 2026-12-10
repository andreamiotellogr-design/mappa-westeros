// Crea la mappa Leaflet con un sistema di coordinate piano (CRS.Simple):
// 1 unità = 1 km, a zoom 0 un pixel vale 1 km, a zoom -3 un pixel vale 8 km.

import { WORLD_BOUNDS, INITIAL_VIEW, MAX_ZOOM } from '../config.js';

const L = window.L;

export function createMap(elementId) {
  const b = WORLD_BOUNDS;
  const worldBounds = L.latLngBounds([b.minY, b.minX], [b.maxY, b.maxX]);

  const map = L.map(elementId, {
    crs: L.CRS.Simple,
    minZoom: -6,
    maxZoom: MAX_ZOOM,
    zoomSnap: 0.25,
    zoomDelta: 1,                 // pulsanti + e −: un livello intero (raddoppia o dimezza)
    wheelPxPerZoomLevel: 40,      // rotella: meno pixel per livello = zoom più rapido
    wheelDebounceTime: 20,
    maxBounds: worldBounds,
    maxBoundsViscosity: 1,
    zoomControl: false,
    attributionControl: true,
  });

  L.control.zoom({ position: 'bottomright', zoomInTitle: 'Aumenta zoom', zoomOutTitle: 'Riduci zoom' }).addTo(map);

  map.attributionControl
    .setPrefix(false)
    .addAttribution('Mappa fan-made non ufficiale, non affiliata con HBO o G.R.R. Martin · <a href="https://leafletjs.com">Leaflet</a>');

  const v = INITIAL_VIEW;
  // Lascia spazio in alto per la barra di ricerca e le stagioni.
  map.fitBounds([[v.minY, v.minX], [v.maxY, v.maxX]], { paddingTopLeft: [0, 110] });

  const updateMinZoom = () => {
    const z = Math.ceil(map.getBoundsZoom(worldBounds, true) * 4) / 4;
    map.setMinZoom(z);
    if (map.getZoom() < z) map.setZoom(z, { animate: false });
  };
  updateMinZoom();
  map.on('resize', updateMinZoom);

  return map;
}
