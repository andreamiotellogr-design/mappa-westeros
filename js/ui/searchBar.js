// Barra di ricerca con suggerimenti mentre si scrive.
// Usata sia per la ricerca principale sia per i campi Da/A delle indicazioni.

const MAX_RESULTS = 6;

const normalize = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

export function createSearch({ input, list, button, items, onSelect, idPrefix = 'search-opt' }) {
  const index = items.map((item) => ({ ...item, key: normalize(item.name) }));
  let results = [];
  let active = -1;

  const close = () => {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    active = -1;
  };

  const render = () => {
    list.innerHTML = '';
    if (!results.length) {
      const li = document.createElement('li');
      li.className = 'empty';
      li.textContent = 'Nessun risultato';
      list.append(li);
    }
    results.forEach((item, i) => {
      const li = document.createElement('li');
      li.id = `${idPrefix}-${i}`;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(i === active));
      li.innerHTML = '<span class="name"></span><span class="kind"></span>';
      li.querySelector('.name').textContent = item.name;
      li.querySelector('.kind').textContent = item.kind;
      li.addEventListener('mousedown', (e) => {
        e.preventDefault();
        choose(i);
      });
      list.append(li);
    });
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    if (active >= 0) input.setAttribute('aria-activedescendant', `${idPrefix}-${active}`);
  };

  const search = () => {
    const q = normalize(input.value);
    if (!q) {
      results = [];
      close();
      return;
    }
    // Prima i nomi che iniziano con il testo cercato, poi quelli che lo contengono.
    const starts = index.filter((it) => it.key.startsWith(q) || it.key.split(/[\s']/).some((w) => w.startsWith(q)));
    const contains = index.filter((it) => !starts.includes(it) && it.key.includes(q));
    results = [...starts, ...contains].slice(0, MAX_RESULTS);
    active = results.length ? 0 : -1;
    render();
  };

  const choose = (i) => {
    const item = results[i];
    if (!item) return;
    input.value = item.name;
    close();
    input.blur();
    onSelect(item);
  };

  input.addEventListener('input', search);
  input.addEventListener('focus', () => { if (input.value) search(); });
  input.addEventListener('blur', close);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' && results.length) {
      e.preventDefault();
      active = (active + 1) % results.length;
      render();
    } else if (e.key === 'ArrowUp' && results.length) {
      e.preventDefault();
      active = (active - 1 + results.length) % results.length;
      render();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(active >= 0 ? active : 0);
    } else if (e.key === 'Escape') {
      close();
    }
  });
  button?.addEventListener('click', () => {
    if (results.length) choose(Math.max(active, 0));
    else input.focus();
  });
}
