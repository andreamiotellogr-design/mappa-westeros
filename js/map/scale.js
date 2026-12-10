// Barra della scala in km. Quella di Leaflet non funziona con le coordinate piane:
// qui a zoom z un pixel vale 1 / 2^z km.

const L = window.L;
const TARGET_PX = 90;

export function addScale(map) {
  const control = L.control({ position: 'bottomright' });

  control.onAdd = () => {
    const div = L.DomUtil.create('div', 'km-scale');
    div.innerHTML = '<span class="km-scale__label"></span><span class="km-scale__bar"></span>';
    const label = div.querySelector('.km-scale__label');
    const bar = div.querySelector('.km-scale__bar');

    const update = () => {
      const kmPerPx = 1 / Math.pow(2, map.getZoom());
      const km = niceNumber(TARGET_PX * kmPerPx);
      label.textContent = `${km.toLocaleString('it-IT')} km`;
      bar.style.width = `${Math.round(km / kmPerPx)}px`;
    };
    map.on('zoomend', update);
    update();
    return div;
  };

  control.addTo(map);
}

function niceNumber(value) {
  const exp = Math.pow(10, Math.floor(Math.log10(value)));
  const f = value / exp;
  const nice = f >= 5 ? 5 : f >= 2 ? 2 : 1;
  return nice * exp;
}
