// Segnaposti dei luoghi, in stile Google Maps: un tondino colorato per tipo e il nome accanto.
// Sono interfaccia, non mappa: usano lo stile della scheda (variabili --ui-* in css/style.css).
// Compaiono in base all'importanza (rank) e allo zoom.

import { toLatLng } from './geometry.js';
import { SETTLEMENT_CLOSE_ZOOM, settlementRadiusKm, svgPlanLabelKm } from './settlements.js';

const L = window.L;

// Zoom minimo a cui compare un luogo, per rank.
const MIN_ZOOM_BY_RANK = { 1: -3.25, 2: -2.25, 3: -1.25 };

const ICONS = {
  castle: '<path d="M3 14V6.5l2 1V4h2v2h2V4h2v3.5l2-1V14H9.5v-3h-3v3z"/>',
  fortress: '<path d="M3 14V6.5l2 1V4h2v2h2V4h2v3.5l2-1V14H9.5v-3h-3v3z"/>',
  city: '<path d="M2 14V7l4-2v2l3-2v3l3-2v8z"/>',
  ruin: '<path d="M3 14V8h2v2h1V6l2 1v3h1V7l2-1v4l2 1v3z"/>',
  landmark: '<path d="M8 3l5.5 11h-11z"/>',
};

export const TYPE_LABELS = {
  castle: 'Castello',
  fortress: 'Fortezza dei Guardiani',
  city: 'Città',
  ruin: 'Rovine',
  landmark: 'Luogo',
  unmapped: 'Fuori dalla mappa',
};

export function addPlaceMarkers(map, places, { onSelect }) {
  map.createPane('places').style.zIndex = '600';

  const entries = places.map((place) => {
    const side = place.labelSide === 'left' ? ' poi--label-left' : '';
    const html = `
      <div class="poi poi--${place.type} poi--rank-${place.rank}${side}">
        <span class="poi__dot"><svg viewBox="0 0 16 16" aria-hidden="true">${ICONS[place.type] ?? ICONS.landmark}</svg></span>
        <span class="poi__name">${escapeHtml(place.name)}</span>
      </div>`;
    const marker = L.marker(toLatLng(place.at), {
      icon: L.divIcon({ className: 'poi-icon', html, iconSize: null }),
      pane: 'places',
      title: place.name,
      alt: place.name,
      riseOnHover: true,
    }).addTo(map);
    marker.on('click', () => onSelect(place));
    return { place, marker, minZoom: MIN_ZOOM_BY_RANK[place.rank] ?? -1 };
  });

  let selectedId = null;

  const update = () => {
    const z = map.getZoom();
    // Da vicino si vede la pianta del luogo (settlements.js): il segnaposto sparisce
    // e il nome si sposta sotto la pianta.
    const close = z >= SETTLEMENT_CLOSE_ZOOM;
    for (const e of entries) {
      const el = e.marker.getElement();
      if (!el) continue;
      const selected = e.place.id === selectedId;
      el.classList.toggle('is-hidden', z < e.minZoom && !selected);
      el.classList.toggle('is-selected', selected);
      el.classList.toggle('is-close', close);
      const aboveKm = close ? svgPlanLabelKm(e.place.id) : null;
      el.classList.toggle('is-label-above', aboveKm != null);
      if (close) el.style.setProperty('--plan-r', `${Math.round((aboveKm ?? settlementRadiusKm(e.place)) * 2 ** z)}px`);
      e.marker.setZIndexOffset(selected ? 1000 : 0);
    }
  };
  map.on('zoomend', update);
  update();

  return {
    setSelected(id) {
      selectedId = id;
      update();
    },
  };
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
