// Pannello "Indicazioni" in stile Google Maps: partenza, arrivo, mezzo di trasporto
// e l'elenco delle tappe (strada, fuori strada, nave, volo).

import { createSearch } from './searchBar.js';
import { legDays, length, BOARDING_DAYS } from '../routing/router.js';
import { SPEEDS } from '../config.js';

const MODES = [
  { id: 'walk', label: 'A piedi', icon: 'M13.5 5.5c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zM9.8 8.9 7 23h2.1l1.8-8 2.1 2v6h2v-7.5l-2.1-2 .6-3C14.8 12 16.8 13 19 13v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5.1-.8.1L6 8.3V13h2V9.6l1.8-.7' },
  { id: 'horse', label: 'A cavallo', icon: 'M20 8.5c0-.6-.4-1.1-1-1.3L15 6l-1.6-2.6c-.3-.5-.9-.6-1.4-.3L11 4l1 2-6 2c-1.7.6-3 2.3-3 4.2V15h2v-2.5c0-.6.3-1.2.8-1.5l.2 1.5L4 22h2l2.2-7h5.6l1.2 7h2l-1-8.3 2-2.7h1c.6 0 1-.4 1-1z' },
  { id: 'dragon', label: 'In drago', icon: 'M2 12c3-1 5-3.5 6-7 1 2.5 2.6 4 5 4.6L16 4l1.2 5.4L22 8l-3.4 4.4c1 1.8 1.4 4 1.4 6.6-2-1.8-4-2.6-6.4-2.6L10 20l-.6-4.3C6.6 15 4 13.8 2 12z' },
];

const KIND = {
  road: { icon: 'M18.1 4.8c-.1-.5-.6-.8-1.1-.8h-4l.2 3h-2.4l.2-3H7c-.5 0-1 .3-1.1.8L3.1 18.6c-.2.7.3 1.4 1 1.4H10l.3-4h3.4l.3 4h5.9c.7 0 1.2-.7 1-1.4L18.1 4.8zM10.4 13l.2-3h2.8l.2 3h-3.2z', verb: 'Segui la strada' },
  offroad: { icon: MODES.find((m) => m.id === 'walk').icon, verb: 'Prosegui fuori strada' },
  ship: { icon: 'M11 13.5V2L3 13.5h8zm2 0h8C21 7 16 2 13 1c.8 2.2 1 4.6 1 7s-.4 4.2-1 5.5zM2 15c.6 2.3 2.4 4 4.7 4.6.8-.6 1.8-.9 2.8-.9s2 .3 2.5.9c.6-.6 1.5-.9 2.5-.9s2 .3 2.8.9c2.3-.6 4.1-2.3 4.7-4.6H2zm2.6 6.2c.9.5 1.9.8 2.9.8s2-.3 2.5-.8c.6.5 1.5.8 2.5.8s1.9-.3 2.5-.8c.6.5 1.6.8 2.5.8s2-.3 2.9-.8l-.8-1.5c-.6.3-1.3.5-2.1.5s-1.6-.3-2.5-.8c-.8.5-1.6.8-2.5.8s-1.7-.3-2.5-.8c-.8.5-1.6.8-2.5.8s-1.5-.2-2.1-.5l-.8 1.5z', verb: 'In nave' },
  dragon: { icon: MODES.find((m) => m.id === 'dragon').icon, verb: 'In volo' },
};

export function createDirections({ el, places, router, routeLayer, onOpen, onClose }) {
  const placeById = new Map(places.map((p) => [p.id, p]));
  const ports = places.filter((p) => p.port);
  let from = null;
  let to = null;
  let mode = 'horse';
  let results = {};   // per ogni mezzo, la lista dei percorsi (il più veloce per primo)
  let chosen = 0;     // indice del percorso scelto tra le alternative

  el.innerHTML = `
    <div class="dir__head">
      <div class="dir__modes" role="tablist" aria-label="Mezzo di trasporto">
        ${MODES.map((m) => `
          <button class="dir__mode" role="tab" data-mode="${m.id}" aria-selected="false" title="${m.label}">
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="${m.icon}"/></svg>
            <span class="dir__mode-time" data-time="${m.id}"></span>
          </button>`).join('')}
        <button class="dir__close" data-action="close" aria-label="Chiudi indicazioni">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>
        </button>
      </div>
      <div class="dir__fields">
        <div class="dir__dots" aria-hidden="true"><span class="dot dot--from"></span><span class="dot-line"></span><span class="dot dot--to"></span></div>
        <div class="dir__inputs">
          <div class="dir__field">
            <input id="dir-from" type="text" placeholder="Scegli il punto di partenza" autocomplete="off" spellcheck="false"
              role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="dir-from-list" aria-label="Partenza">
            <ul id="dir-from-list" class="suggestions" role="listbox" hidden></ul>
          </div>
          <div class="dir__field">
            <input id="dir-to" type="text" placeholder="Scegli la destinazione" autocomplete="off" spellcheck="false"
              role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="dir-to-list" aria-label="Destinazione">
            <ul id="dir-to-list" class="suggestions" role="listbox" hidden></ul>
          </div>
        </div>
        <button class="dir__swap" data-action="swap" aria-label="Inverti partenza e destinazione">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M16 17.01V10h-2v7.01h-3L15 21l4-3.99h-3zM9 3 5 6.99h3V14h2V6.99h3L9 3z"/></svg>
        </button>
      </div>
    </div>
    <div class="dir__body" aria-live="polite"></div>`;

  const inputFrom = el.querySelector('#dir-from');
  const inputTo = el.querySelector('#dir-to');
  const body = el.querySelector('.dir__body');
  const items = places.map((p) => ({ name: p.name, kind: p.region, id: p.id }));

  createSearch({
    input: inputFrom, list: el.querySelector('#dir-from-list'), items, idPrefix: 'dir-from-opt',
    onSelect: (item) => { from = placeById.get(item.id); update(); },
  });
  createSearch({
    input: inputTo, list: el.querySelector('#dir-to-list'), items, idPrefix: 'dir-to-opt',
    onSelect: (item) => { to = placeById.get(item.id); update(); },
  });
  inputFrom.addEventListener('input', () => { if (from && inputFrom.value !== from.name) { from = null; update(); } });
  inputTo.addEventListener('input', () => { if (to && inputTo.value !== to.name) { to = null; update(); } });

  el.addEventListener('click', (e) => {
    const target = e.target.closest('[data-action], [data-mode]');
    if (!target) return;
    if (target.dataset.mode) {
      mode = target.dataset.mode;
      chosen = 0;
      render();
    } else if (target.dataset.action === 'alt') {
      chosen = Number(target.dataset.index);
      render();
    } else if (target.dataset.action === 'close') {
      close();
    } else if (target.dataset.action === 'swap') {
      [from, to] = [to, from];
      update();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !el.hidden && !e.target.closest?.('.dir__field')) close();
  });

  function open({ from: f = null, to: t = null } = {}) {
    if (f) from = f;
    if (t) to = t;
    el.hidden = false;
    document.body.classList.add('directions-open');
    onOpen?.();
    update();
    (from ? inputTo : inputFrom).focus();
  }

  function close() {
    el.hidden = true;
    document.body.classList.remove('directions-open');
    from = null;
    to = null;
    results = {};
    routeLayer.clear();
    onClose?.();
  }

  /** Un luogo cliccato sulla mappa mentre il pannello è aperto riempie un campo. */
  function pick(place) {
    if (!from) from = place;
    else to = place;
    update();
  }

  function update() {
    inputFrom.value = from?.name ?? (document.activeElement === inputFrom ? inputFrom.value : '');
    inputTo.value = to?.name ?? (document.activeElement === inputTo ? inputTo.value : '');
    results = {};
    chosen = 0;
    if (from && to && from !== to) {
      for (const m of MODES) results[m.id] = compute(m.id);
    }
    render();
  }

  function compute(m) {
    if (m === 'dragon') {
      // due versioni: "realistica" e "come nella serie" (stagione 7)
      return ['dragon', 'dragonShow'].map((speed) => {
        const leg = { kind: 'dragon', speed, points: [from.at, to.at] };
        leg.km = length(leg.points);
        return { ...finish([leg], m), speed };
      });
    }
    const routes = [];
    const best = router.routeGround(from, to, m);
    if (best) routes.push(finish(best, m));
    // se il più veloce usa la nave, si propone anche il percorso solo via terra
    if (best?.some((l) => l.kind === 'ship')) {
      const land = router.routeGround(from, to, m, { ship: false });
      if (land) routes.push(finish(land, m));
    }
    return routes;
  }

  function finish(legs, m) {
    let days = 0;
    for (const leg of legs) {
      leg.days = legDays(leg, m);
      if (leg.kind === 'ship') leg.days += 2 * BOARDING_DAYS;
      days += leg.days;
    }
    return { legs, days, km: legs.reduce((s, l) => s + l.km, 0) };
  }

  function render() {
    for (const btn of el.querySelectorAll('.dir__mode')) {
      const selected = btn.dataset.mode === mode;
      btn.setAttribute('aria-selected', String(selected));
      const r = results[btn.dataset.mode]?.[0];
      btn.querySelector('.dir__mode-time').textContent = r ? shortTime(r, btn.dataset.mode) : '';
    }
    const routes = results[mode] ?? [];
    const r = routes[chosen] ?? routes[0];
    if (!from || !to) {
      body.innerHTML = `<p class="dir__hint">Scegli partenza e destinazione: puoi scriverle qui sopra o cliccare un luogo sulla mappa.</p>`;
      routeLayer.clear();
      return;
    }
    if (from === to) {
      body.innerHTML = '<p class="dir__hint">Partenza e destinazione coincidono.</p>';
      routeLayer.clear();
      return;
    }
    if (!r) {
      body.innerHTML = '<p class="dir__hint">Nessun percorso trovato con questo mezzo.</p>';
      routeLayer.clear();
      return;
    }
    routeLayer.show(r.legs, mode);
    const label = MODES.find((m) => m.id === mode).label.toLowerCase();
    body.innerHTML = `
      <div class="dir__summary">
        <div class="dir__total">${longTime(r, mode)} <span class="dir__km">(${fmtKm(r.km)})</span></div>
        <div class="dir__via">${esc(via(r))}</div>
        <p class="dir__note">${noteFor(mode)}</p>
      </div>
      ${routes.length > 1 ? `
        <div class="dir__alts" role="radiogroup" aria-label="Percorsi alternativi">
          ${routes.map((alt, k) => `
            <button class="dir__alt" role="radio" aria-checked="${alt === r}" data-action="alt" data-index="${k}">
              <span class="dir__alt-time">${longTime(alt, mode)}</span>
              <span class="dir__alt-via">${esc(via(alt))} · ${fmtKm(alt.km)}</span>
            </button>`).join('')}
        </div>` : ''}
      <ol class="dir__steps">
        <li class="dir__place"><span class="dot dot--from"></span>${esc(from.name)}</li>
        ${r.legs.map((leg, k) => stepHtml(leg, k, r.legs, label)).join('')}
        <li class="dir__place"><span class="dot dot--to"></span>${esc(to.name)}</li>
      </ol>`;
  }

  function stepHtml(leg, k, legs) {
    const kind = KIND[leg.kind];
    let title;
    if (leg.kind === 'ship') {
      const a = nearestPort(leg.points[0]);
      const b = nearestPort(leg.points[leg.points.length - 1]);
      title = `Imbarcati a ${a?.name ?? 'un porto'} e naviga fino a ${b?.name ?? 'un porto'}`;
    } else if (leg.kind === 'dragon') {
      title = `Vola in linea retta fino a ${to.name}`;
    } else if (k === legs.length - 1) {
      title = `${kind.verb} fino a ${to.name}`;
    } else if (leg.kind === 'offroad' && legs[k + 1].kind === 'road') {
      title = 'Raggiungi la strada';
    } else if (leg.kind === 'offroad' && legs[k + 1].kind === 'ship') {
      const port = nearestPort(leg.points[leg.points.length - 1]);
      title = port ? `Raggiungi il porto di ${port.name}` : 'Raggiungi il porto';
    } else {
      const end = nearestPlace(leg.points[leg.points.length - 1]);
      title = end && end !== from ? `${kind.verb} fino nei pressi di ${end.name}` : kind.verb;
    }
    return `
      <li class="dir__step dir__step--${leg.kind}">
        <svg class="dir__step-icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${kind.icon}"/></svg>
        <div>
          <div class="dir__step-title">${esc(title)}</div>
          <div class="dir__step-meta">${fmtKm(leg.km)} · ${fmtDays(leg.days, leg.kind)}</div>
        </div>
      </li>`;
  }

  function nearestPort(pt) {
    return nearestOf(ports, pt, 120);
  }

  function nearestPlace(pt) {
    return nearestOf(places, pt, 90);
  }

  function via(r) {
    const kinds = new Set(r.legs.map((l) => l.kind));
    if (kinds.has('dragon')) return r.speed === 'dragonShow' ? 'Come nella serie (stagione 7)' : 'In linea d’aria, ritmo realistico';
    const parts = [];
    if (kinds.has('road')) parts.push('strade');
    if (kinds.has('offroad')) parts.push('fuori strada');
    if (kinds.has('ship')) parts.push('nave');
    return `Via ${parts.join(', ')}`;
  }

  return { open, close, pick, isOpen: () => !el.hidden };
}

function nearestOf(list, [x, y], maxKm) {
  let best = null;
  let bestD = maxKm;
  for (const p of list) {
    const d = Math.hypot(p.at[0] - x, p.at[1] - y);
    if (d < bestD) {
      best = p;
      bestD = d;
    }
  }
  return best;
}

function noteFor(mode) {
  if (mode === 'walk') return `A piedi circa ${SPEEDS.walk.kmPerDay} km al giorno su strada, meno fuori strada.`;
  if (mode === 'horse') return `A cavallo circa ${SPEEDS.horse.kmPerDay} km al giorno su strada, meno fuori strada.`;
  return `Un drago vola a circa ${SPEEDS.dragon.kmPerHour} km/h, ${SPEEDS.dragon.hoursPerDay} ore al giorno; `
    + `nella serie (stagione 7) sembra arrivare a ${SPEEDS.dragonShow.kmPerHour} km/h.`;
}

function shortTime(r, mode) {
  if (mode === 'dragon') {
    const h = r.km / SPEEDS[r.speed].kmPerHour;
    return h < 24 ? `${Math.max(1, Math.round(h))} h` : `${Math.round(r.days)} g`;
  }
  return r.days < 1 ? '< 1 g' : `${Math.round(r.days)} g`;
}

function longTime(r, mode) {
  if (mode === 'dragon') {
    const h = r.km / SPEEDS[r.speed].kmPerHour;
    if (h <= SPEEDS[r.speed].hoursPerDay) return `${fmtHours(h)} di volo`;
    return `${fmtDays(r.days)} (${fmtHours(h)} di volo)`;
  }
  return fmtDays(r.days);
}

function fmtHours(h) {
  const rounded = Math.max(1, Math.round(h));
  return rounded === 1 ? '1 ora' : `${rounded} ore`;
}

function fmtDays(d, kind) {
  if (kind === 'dragon') return fmtHours(d * SPEEDS.dragon.hoursPerDay);
  const half = Math.round(d * 2) / 2;
  if (half < 1) return 'meno di un giorno';
  const whole = Math.floor(half);
  const word = whole === 1 ? 'giorno' : 'giorni';
  return half % 1 ? `${whole} ${word} e mezzo` : `${whole} ${word}`;
}

function fmtKm(km) {
  return `${Math.round(km / 10) * 10} km`;
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
