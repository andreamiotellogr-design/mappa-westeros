// Scheda informativa a sinistra, sotto la ricerca (su smartphone sale dal basso), come su Google Maps.
// Mostra un luogo o una casata. La stagione si sceglie qui dentro ("Ho visto fino alla stagione N"):
// le stagioni dopo N restano coperte, così la scheda non fa spoiler.

import { atSeason, notesUntil, houseAt } from '../data/seasonal.js';
import { SEASONS } from '../config.js';
import { sigilSvg } from './sigils.js';
import { TYPE_LABELS } from '../map/markers.js';

const NEARBY_COUNT = 4;

const ICONS = {
  directions: 'M21.71 11.29l-9-9a1 1 0 0 0-1.42 0l-9 9a1 1 0 0 0 0 1.42l9 9a1 1 0 0 0 1.42 0l9-9a1 1 0 0 0 0-1.42zM14 14.5V12h-4v3H8v-4a1 1 0 0 1 1-1h5V7.5l3.5 3.5-3.5 3.5z',
  center: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm9 3h-2.06A7 7 0 0 0 13 5.06V3h-2v2.06A7 7 0 0 0 5.06 11H3v2h2.06A7 7 0 0 0 11 18.94V21h2v-2.06A7 7 0 0 0 18.94 13H21v-2zm-9 6a5 5 0 1 1 0-10 5 5 0 0 1 0 10z',
  house: 'M5 3v18h2v-7h10l-2-4 2-4H7V3z',
  castle: 'M4 21V9l2-1V4h2v2h2V4h4v2h2V4h2v4l2 1v12h-6v-5h-4v5z',
  close: 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
};
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${ICONS[name]}"/></svg>`;

// Segnaposto per le frasi di "Dove si trova" (stesso stile a linea delle altre icone).
const PIN_ICON = '<svg class="setting__icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6-5.3-6-10.5a6 6 0 0 1 12 0C18 15.7 12 21 12 21z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="12" cy="10.5" r="2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';

export function createInfoPanel({ el, places, houses, onSelect, onClose, onDirections, onCenter, onSeason }) {
  const placeById = new Map(places.map((p) => [p.id, p]));
  const houseById = new Map(houses.map((h) => [h.id, h]));
  // "Mostra anche le stagioni successive" vale solo per la scheda aperta.
  let revealed = null;
  let last = null;

  el.addEventListener('click', (e) => {
    const target = e.target.closest('[data-action]');
    if (!target || target.disabled) return;
    const { action, id } = target.dataset;
    if (action === 'close') onClose();
    if (action === 'place') onSelect({ type: 'place', id });
    if (action === 'house') onSelect({ type: 'house', id });
    if (action === 'directions') onDirections?.(id);
    if (action === 'center') onCenter?.(id);
    if (action === 'reveal') { revealed = key(last.selection); render(last); }
    if (action === 'season-pick') onSeason?.(Number(target.dataset.season));
    // "Nascondi" torna alla stagione 1: dalla 2 in poi tutto coperto.
    if (action === 'hide') {
      revealed = null;
      if (last.season === 1) render(last);
      else onSeason?.(1);
    }
  });
  el.addEventListener('change', (e) => {
    if (e.target.matches('[data-action="season"]')) onSeason?.(Number(e.target.value));
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !el.hidden) onClose();
  });

  const key = (sel) => sel && `${sel.type}:${sel.id}`;

  function render(state) {
    const { season, selection } = state;
    last = state;
    const item = selection?.type === 'place' ? placeById.get(selection.id)
      : selection?.type === 'house' ? houseById.get(selection.id)
      : null;

    if (!item) {
      el.hidden = true;
      document.body.classList.remove('panel-open');
      el.innerHTML = '';
      revealed = null;
      return;
    }
    if (revealed !== key(selection)) revealed = null;

    const scroll = el.scrollTop;
    const sameItem = el.dataset.item === key(selection);
    el.innerHTML = selection.type === 'place' ? placeHtml(item, season) : houseHtml(item, season);
    el.dataset.item = key(selection);
    el.hidden = false;
    document.body.classList.add('panel-open');
    // Cambiando stagione la scheda resta dov'era; aprendo un altro luogo riparte dall'alto.
    el.scrollTop = sameItem ? scroll : 0;
  }

  // --- Luogo --------------------------------------------------------------

  function placeHtml(place, season) {
    if (place.type === 'unmapped') return unmappedHtml(place);
    const house = houseById.get(houseAt(place, season));
    const ruler = atSeason(place.ruler, season)?.text;
    const notes = notesUntil(place.notes, season);
    const rulerLabel = place.type === 'city' ? 'Governo' : 'Signore';

    const nearby = places
      .filter((p) => p.id !== place.id && p.type !== 'unmapped')
      .map((p) => ({ p, d: Math.hypot(p.at[0] - place.at[0], p.at[1] - place.at[1]) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, NEARBY_COUNT);

    const timeline = place.ruler?.length ? seasonsHtml(season, 'Chi lo governa', (s) => {
      const h = houseById.get(houseAt(place, s));
      return { who: atSeason(place.ruler, s)?.text ?? '—', note: h?.name ?? '', house: h };
    }) : '';

    return `
      ${head(place.name, `${TYPE_LABELS[place.type] ?? ''} · ${place.region}`, house)}
      ${actions([
        { action: 'directions', id: place.id, label: 'Indicazioni', icon: 'directions', primary: true },
        { action: 'center', id: place.id, label: 'Centra', icon: 'center' },
        { action: 'house', id: house?.id, label: 'Casata', icon: 'house' },
      ])}
      ${house || ruler ? `
        <section class="card__section">
          <dl class="facts">
            ${house ? fact('Casata', `<button class="link" data-action="house" data-id="${house.id}">${esc(house.name)}</button>`) : ''}
            ${ruler ? fact(rulerLabel, esc(ruler)) : ''}
          </dl>
        </section>` : ''}
      <section class="card__section">
        ${place.setting?.length ? `
          <!-- Dove si trova: frasi controllate da tools/check_map.py sulla mappa vettoriale. -->
          <ul class="setting">${place.setting.map((st) => `<li>${PIN_ICON}<span>${esc(st.text)}</span></li>`).join('')}</ul>` : ''}
        <p class="card__text">${esc(place.description)}</p>
      </section>
      ${timeline}
      ${notes.length ? `
        <section class="card__section">
          <h2 class="card__label">Cosa è successo finora</h2>
          <!-- "from" è la stagione da cui l'evento si può raccontare: è accaduto nella stagione prima. -->
          <ul class="notes">${notes.map((n) => `<li><span class="notes__season" title="Nella stagione ${n.from - 1}">S${n.from - 1}</span>${esc(n.text)}</li>`).join('')}</ul>
        </section>` : ''}
      <section class="card__section">
        <h2 class="card__label">Nelle vicinanze</h2>
        <ul class="list">
          ${nearby.map(({ p, d }) => `
            <li><button class="list__item" data-action="place" data-id="${p.id}">
              <span>${esc(p.name)}</span><span class="list__meta">${formatKm(d)}</span>
            </button></li>`).join('')}
        </ul>
      </section>`;
  }

  function unmappedHtml(place) {
    return `
      ${head(place.name, `${TYPE_LABELS[place.type]} · ${place.region}`, null)}
      <section class="card__section"><p class="card__text">${esc(place.description)}</p></section>`;
  }

  // --- Casata -------------------------------------------------------------

  function houseHtml(house, season) {
    const head_ = atSeason(house.head, season)?.text;
    const seat = placeById.get(house.seat);
    const held = places.filter((p) => houseAt(p, season) === house.id);
    const headLabel = house.kind === 'order' ? 'Al comando' : 'Capo';

    const timeline = house.head?.length ? seasonsHtml(season, house.kind === 'order' ? 'Chi la comanda' : 'Chi la guida', (s) => ({
      who: atSeason(house.head, s)?.text ?? '—', note: '', house,
    })) : '';

    return `
      ${head(house.name, `${house.kind === 'order' ? 'Ordine' : 'Casata'} · ${house.region}`, house)}
      ${actions([
        { action: 'directions', id: seat?.id, label: 'Indicazioni', icon: 'directions', primary: true },
        { action: 'center', id: seat?.id, label: 'Centra', icon: 'center' },
        { action: 'place', id: seat?.id, label: 'Sede', icon: 'castle' },
      ])}
      <section class="card__section">
        ${house.motto ? `<p class="card__motto">«${esc(house.motto)}»</p>` : ''}
        <dl class="facts">
          ${seat ? fact('Sede', `<button class="link" data-action="place" data-id="${seat.id}">${esc(seat.name)}</button>`) : ''}
          ${head_ ? fact(headLabel, esc(head_)) : ''}
        </dl>
      </section>
      ${timeline}
      ${held.length ? `
        <section class="card__section">
          <h2 class="card__label">Luoghi controllati</h2>
          <ul class="list">
            ${held.map((p) => `
              <li><button class="list__item" data-action="place" data-id="${p.id}">
                <span>${esc(p.name)}</span><span class="list__meta">${esc(TYPE_LABELS[p.type] ?? '')}</span>
              </button></li>`).join('')}
          </ul>
        </section>` : ''}`;
  }

  // --- Parti comuni -------------------------------------------------------

  function head(title, subtitle, house) {
    return `
      <header class="card__head">
        ${house ? `<span class="card__sigil">${sigilSvg(house, 44)}</span>` : ''}
        <div class="card__titles">
          <h1 class="card__title">${esc(title)}</h1>
          <p class="card__subtitle">${esc(subtitle)}</p>
        </div>
        <button class="card__close" data-action="close" aria-label="Chiudi scheda">${icon('close')}</button>
      </header>`;
  }

  function actions(list) {
    return `
      <div class="card__actions">
        ${list.map((a) => {
          const off = !a.id;
          return `
            <button class="round-action${a.primary ? ' round-action--primary' : ''}" data-action="${a.action}"
                    ${a.id ? `data-id="${a.id}"` : ''} ${off ? 'disabled' : ''}>
              <span class="round-action__icon">${icon(a.icon)}</span>
              <span class="round-action__label">${a.label}</span>
            </button>`;
        }).join('')}
      </div>`;
  }

  // Tutte le stagioni, una per riga: anche quando non cambia nulla, così non sembra che manchi qualcuno.
  // Quelle dopo la stagione scelta restano coperte finché non si chiede di vederle.
  function seasonsHtml(season, title, at) {
    const open = revealed === key(last.selection);
    const rows = [];
    let prev = null;
    for (let s = 1; s <= SEASONS; s++) {
      const { who, note, house } = at(s);
      const locked = s > season && !open;
      const same = prev === who;
      prev = who;
      const cls = [locked && 'is-locked', s === season && 'is-now', same && !locked && 'is-same'].filter(Boolean).join(' ');
      const color = house ? `style="--field:${house.sigil.field};--charge:${house.sigil.charge}"` : '';
      // Una stagione coperta si scopre toccandola: diventa la stagione a cui sei arrivato.
      rows.push(locked ? `
        <li class="${cls}">
          <button class="timeline__pick" data-action="season-pick" data-season="${s}" aria-label="Ho visto fino alla stagione ${s}">
            <span class="timeline__season">S${s}</span>
            <span class="timeline__who">Non ancora visto</span>
          </button>
        </li>` : `
        <li class="${cls}">
          <span class="timeline__season" ${color}>S${s}</span>
          <span class="timeline__who">${esc(who)}${note && !same ? `<small>${esc(note)}</small>` : ''}</span>
        </li>`);
    }
    return `
      <section class="card__section">
        <div class="timeline__top">
          <h2 class="card__label">${title}</h2>
          <label class="season-select">Ho visto fino alla
            <select data-action="season" aria-label="Stagione a cui sei arrivato">
              ${Array.from({ length: SEASONS }, (_, i) => `<option value="${i + 1}" ${i + 1 === season ? 'selected' : ''}>stagione ${i + 1}</option>`).join('')}
            </select>
          </label>
        </div>
        <ol class="timeline">${rows.join('')}</ol>
        ${season < SEASONS && !open
          ? '<button class="timeline__reveal" data-action="reveal">Mostra anche le stagioni successive</button>'
          : '<button class="timeline__reveal" data-action="hide">Nascondi tutte le stagioni</button>'}
      </section>`;
  }

  return { render };
}

function fact(label, valueHtml) {
  return `<div class="facts__row"><dt>${label}</dt><dd>${valueHtml}</dd></div>`;
}

function formatKm(km) {
  const rounded = km < 100 ? Math.round(km / 5) * 5 : Math.round(km / 10) * 10;
  return `${rounded.toLocaleString('it-IT')} km`;
}

function esc(text) {
  return String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
