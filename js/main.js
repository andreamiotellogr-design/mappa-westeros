// Punto di ingresso: carica i dati e costruisce mappa e interfaccia.

import { createMap } from './map/setup.js';
import { installDefs } from './map/defs.js';
import { drawTerrain } from './map/terrain.js';
import { drawPreciseTerrain } from './map/preciseTerrain.js';
import { addLabels } from './map/labels.js';
import { addScale } from './map/scale.js';
import { enableDebug } from './map/debug.js';
import { addPlaceMarkers, TYPE_LABELS } from './map/markers.js';
import { drawSettlements, loadSvgPlans } from './map/settlements.js';
import { addReferenceLayer } from './map/reference.js';
import { createRouteLayer } from './map/routeLayer.js';
import { createRouter } from './routing/router.js';
import { createDirections } from './ui/directions.js';
import { toLatLng, toLatLngs, transformGeography } from './map/geometry.js';
import { GEOGRAPHY_TRANSFORM, WALL } from './config.js';
import { createSearch } from './ui/searchBar.js';
import { createInfoPanel } from './ui/infoPanel.js';
import { loadLocalSigils } from './ui/sigils.js';
import { createAbout } from './ui/about.js';
import { getState, select, setSeason, subscribe } from './state.js';

const L = window.L;

async function loadJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

async function init() {
  createAbout({ dialog: document.getElementById('about'), button: document.getElementById('about-btn') });
  let geo, labels, places, houses;
  try {
    [geo, { labels }, { places }, { houses }] = await Promise.all([
      loadJson('data/geography.json'),
      loadJson('data/labels.json'),
      loadJson('data/places.json'),
      loadJson('data/houses.json'),
    ]);
  } catch (err) {
    console.error(err);
    document.getElementById('load-error').hidden = false;
    return;
  }

  const placeById = new Map(places.map((p) => [p.id, p]));
  // la scheda porta al bordo della mappa, ma non hanno segnaposto, pianta né percorsi.
  const mapped = places.filter((p) => p.type !== 'unmapped');
  const houseById = new Map(houses.map((h) => [h.id, h]));

  installDefs();
  const map = createMap('map');
  // altrimenti (sito pubblicato) si usa quella disegnata a mano.
  const optionalJson = (path) => fetch(path).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const [precise, riverData, roadData] = await Promise.all([
    optionalJson('data/mappa/geografia-precisa.json'),
    optionalJson('data/mappa/fiumi.json'),
    optionalJson('data/mappa/strade.json'),
  ]);
  let routingLand;
  if (precise) {
    drawPreciseTerrain(map, precise, {
      wall: WALL, rivers: riverData?.rivers, wideRivers: riverData?.wide, roads: roadData?.roads,
    });
    routingLand = { land: precise.land, lakes: precise.lakes, roads: roadData?.roads ?? [] };
  } else {
    const drawn = transformGeography(geo, GEOGRAPHY_TRANSFORM);
    drawTerrain(map, drawn);
    routingLand = { land: drawn.landmasses.map((l) => l.points) };
  }
  const svgPlans = await loadSvgPlans();
  drawSettlements(map, mapped, { rivers: riverData?.rivers ?? [], land: routingLand.land, svgPlans });
  const { searchItems: labelItems } = addLabels(map, labels);
  addScale(map);
  const drawVectorPreview = (mini) => {
    const renderer = L.canvas({ padding: 0.2 });
    const rings = routingLand.land.map((r) => [toLatLngs(r)]);
    L.polygon(rings, { renderer, interactive: false, stroke: false, fillColor: '#7d9c5c', fillOpacity: 1 }).addTo(mini);
    if (routingLand.lakes?.length) {
      L.polygon(routingLand.lakes.map((r) => [toLatLngs(r)]), {
        renderer, interactive: false, stroke: false, fillColor: '#2a5592', fillOpacity: 1,
      }).addTo(mini);
    }
    if (roadData?.roads) {
      L.polyline(roadData.roads.map(toLatLngs), { renderer, interactive: false, color: '#f6ecd2', weight: 1 }).addTo(mini);
    }
  };
  addReferenceLayer(map, { drawVectorPreview }).then((overlay) => {
    if (overlay) loadLocalSigils(houses).then((n) => { if (n) sync(getState()); });
  });
  if (new URLSearchParams(location.search).has('debug')) enableDebug(map);

  // Porta il luogo in vista, tenendo conto della scheda aperta a sinistra.
  // close: avvicina fino a vedere la pianta del luogo (pulsante "Centra").
  // step: clic su un luogo della mappa, avvicina di un livello e mezzo (fino a zoom 3), senza arrivare alla pianta.
  const focusPlace = (place, { close = false, step = false } = {}) => {
    const base = place.rank === 1 ? -1.5 : place.rank === 2 ? -1 : -0.5;
    const now = map.getZoom();
    const zoom = close ? Math.max(now, 4)
      : step ? Math.max(now, base, Math.min(now + 1.5, 3))
      : Math.max(now, base);
    // Desktop: la scheda occupa i primi 396 px a sinistra. Smartphone: sale dal basso per circa il 62% dello schermo.
    const isMobile = window.innerWidth <= 600;
    const offset = isMobile ? [0, window.innerHeight * 0.3] : [396 / 2, 0];
    const target = map.project(toLatLng(place.at), zoom).subtract(offset);
    map.flyTo(map.unproject(target, zoom), zoom, { duration: 1 });
  };

  const router = createRouter({ ...routingLand, ports: mapped.filter((p) => p.port) });
  const directions = createDirections({
    el: document.getElementById('directions'),
    places: mapped,
    router,
    routeLayer: createRouteLayer(map),
    onOpen: () => select(null),
  });
  const routeBtn = document.getElementById('route-btn');
  routeBtn.addEventListener('click', () => {
    const sel = getState().selection;
    const to = sel?.type === 'place' ? placeById.get(sel.id) : null;
    directions.open({ to: to?.type === 'unmapped' ? null : to });
  });

  const markers = addPlaceMarkers(map, mapped, {
    onSelect: (place) => {
      if (directions.isOpen()) directions.pick(place);
      else {
        select({ type: 'place', id: place.id });
        focusPlace(place, { step: true });
      }
    },
  });

  const panel = createInfoPanel({
    el: document.getElementById('panel'),
    places,
    houses,
    onSelect: (selection) => {
      select(selection);
      const place = selection.type === 'place' ? placeById.get(selection.id) : placeById.get(houseById.get(selection.id)?.seat);
      if (place) focusPlace(place);
    },
    onClose: () => select(null),
    onDirections: (id) => directions.open({ to: placeById.get(id) }),
    onCenter: (id) => { const place = placeById.get(id); if (place) focusPlace(place, { close: true }); },
    onSeason: setSeason,
  });

  const placeItems = places.map((p) => ({
    name: p.name,
    kind: `${TYPE_LABELS[p.type] ?? ''} · ${p.region}`,
    selection: { type: 'place', id: p.id },
  }));
  const houseItems = houses.map((h) => ({
    name: h.name,
    kind: h.kind === 'order' ? 'Ordine' : 'Casata',
    selection: { type: 'house', id: h.id },
  }));

  createSearch({
    input: document.getElementById('search-input'),
    list: document.getElementById('search-suggestions'),
    button: document.getElementById('search-btn'),
    items: [...placeItems, ...houseItems, ...labelItems],
    onSelect: (item) => {
      if (item.selection) {
        select(item.selection);
        const place = item.selection.type === 'place'
          ? placeById.get(item.selection.id)
          : placeById.get(houseById.get(item.selection.id)?.seat);
        if (place) focusPlace(place);
      } else {
        map.flyTo(item.latlng, Math.max(item.zoom, map.getMinZoom()), { duration: 1.2 });
      }
    },
  });

  function sync(state) {
    // Un id sconosciuto nell'URL chiude semplicemente la scheda.
    const sel = state.selection;
    const valid = sel && (sel.type === 'place' ? placeById.has(sel.id) : houseById.has(sel.id));
    panel.render({ ...state, selection: valid ? sel : null });
    markers.setSelected(valid && sel.type === 'place' ? sel.id : null);
  }
  subscribe(sync);
  sync(getState());

  // Link condiviso con un luogo o una casata già aperti: centra la mappa lì.
  const start = getState().selection;
  const startPlace = start?.type === 'place' ? placeById.get(start.id)
    : start?.type === 'house' ? placeById.get(houseById.get(start.id)?.seat)
    : null;
  if (startPlace) focusPlace(startPlace);
}

init();
