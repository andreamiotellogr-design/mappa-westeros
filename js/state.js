// Stato condiviso dell'app: stagione selezionata e luogo/casata aperti nella scheda.
// Tutto finisce nell'URL (es. #s=3&luogo=grande-inverno) per i link condivisibili;
// la stagione viene ricordata anche nel browser.

import { SEASONS } from './config.js';

const STORAGE_KEY = 'mappa-westeros:season';
const listeners = new Set();

const initial = new URLSearchParams(location.hash.slice(1));

const state = {
  season: readInitialSeason(initial),
  selection: readSelection(initial),
};

export function getState() {
  return state;
}

export function setSeason(season) {
  const n = clampSeason(season);
  if (n === state.season) return;
  state.season = n;
  try { localStorage.setItem(STORAGE_KEY, String(n)); } catch { /* storage non disponibile */ }
  commit();
}

/** selection: { type: 'place' | 'house', id } oppure null per chiudere la scheda. */
export function select(selection) {
  state.selection = selection;
  commit();
}

// Se l'URL cambia a mano (o con avanti/indietro), lo stato lo segue.
window.addEventListener('hashchange', () => {
  const params = new URLSearchParams(location.hash.slice(1));
  if (params.get('s')) state.season = clampSeason(params.get('s'));
  state.selection = readSelection(params);
  listeners.forEach((fn) => fn(state));
});

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function commit() {
  writeHash();
  listeners.forEach((fn) => fn(state));
}

function clampSeason(value) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return 1;
  return Math.min(SEASONS, Math.max(1, n));
}

function readInitialSeason(params) {
  const fromHash = params.get('s');
  if (fromHash) return clampSeason(fromHash);
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return clampSeason(saved);
  } catch { /* storage non disponibile */ }
  return 1;
}

function readSelection(params) {
  if (params.get('luogo')) return { type: 'place', id: params.get('luogo') };
  if (params.get('casata')) return { type: 'house', id: params.get('casata') };
  return null;
}

function writeHash() {
  const params = new URLSearchParams();
  params.set('s', String(state.season));
  if (state.selection?.type === 'place') params.set('luogo', state.selection.id);
  if (state.selection?.type === 'house') params.set('casata', state.selection.id);
  history.replaceState(null, '', `${location.pathname}${location.search}#${params}`);
}
