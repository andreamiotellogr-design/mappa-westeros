// Gradienti e motivi SVG condivisi da tutti i livelli della mappa.
// Sono in un <svg> nascosto nella pagina e richiamati dal CSS con url(#id).

import { mulberry32 } from './geometry.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

export function installDefs() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';

  svg.innerHTML = `
    <defs>
      <!-- Westeros: neve a nord, verde al centro (Dorne ha una tinta a parte). -->
      <linearGradient id="grad-westeros" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0"    stop-color="#f2f5f7"/>
        <stop offset="0.14" stop-color="#e9eef1"/>
        <stop offset="0.21" stop-color="#cfd8d4"/>
        <stop offset="0.28" stop-color="#9fae90"/>
        <stop offset="0.37" stop-color="#7b955e"/>
        <stop offset="0.60" stop-color="#6f9152"/>
        <stop offset="1"    stop-color="#7a9455"/>
      </linearGradient>

      <!-- Essos: verde a ovest, sempre più arido verso est. -->
      <linearGradient id="grad-essos" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0"    stop-color="#6c8f50"/>
        <stop offset="0.30" stop-color="#78935a"/>
        <stop offset="0.52" stop-color="#999a62"/>
        <stop offset="0.75" stop-color="#a69a68"/>
        <stop offset="1"    stop-color="#8b9160"/>
      </linearGradient>

      <pattern id="tex-noise" patternUnits="userSpaceOnUse" width="256" height="256">
        <image href="${noiseDataUrl(256)}" width="256" height="256"/>
      </pattern>

      <pattern id="tex-trees" patternUnits="userSpaceOnUse" width="14" height="14">
        <circle cx="3.5" cy="4"   r="2.6" fill="#1d3a1b" fill-opacity=".55"/>
        <circle cx="10"  cy="9.5" r="2.4" fill="#22421f" fill-opacity=".55"/>
        <circle cx="4"   cy="11.5" r="1.6" fill="#2b4e26" fill-opacity=".45"/>
        <circle cx="11"  cy="2.5" r="1.5" fill="#2b4e26" fill-opacity=".45"/>
      </pattern>
    </defs>`;

  document.body.prepend(svg);
}

/**
 * Texture di "rumore" ripetibile senza cuciture (value noise a più ottave),
 * generata su un canvas. Dà alla terra un aspetto irregolare, da vista satellitare.
 */
function noiseDataUrl(size) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const rnd = mulberry32(20240601);

  const octaves = [
    { grid: 4, weight: 0.38 },
    { grid: 16, weight: 0.32 },
    { grid: 64, weight: 0.2 },
    { grid: 256, weight: 0.1 },
  ].map((o) => ({ ...o, values: Float32Array.from({ length: o.grid * o.grid }, rnd) }));

  const smooth = (t) => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let v = 0;
      for (const { grid, weight, values } of octaves) {
        const fx = (x / size) * grid;
        const fy = (y / size) * grid;
        const x0 = Math.floor(fx);
        const y0 = Math.floor(fy);
        const tx = smooth(fx - x0);
        const ty = smooth(fy - y0);
        const at = (i, j) => values[(j % grid) * grid + (i % grid)];
        v += weight * lerp(
          lerp(at(x0, y0), at(x0 + 1, y0), tx),
          lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), tx),
          ty,
        );
      }
      const c = Math.round(v * 255);
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = c;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/png');
}
