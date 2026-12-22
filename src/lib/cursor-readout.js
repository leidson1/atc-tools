import '../styles/cursor-readout.css';
import { cursorMode } from './map-display.js';

// A floating readout is never a map target. Try each quadrant around the
// pointer, avoiding the controls, the labels and the line being drawn.
export function cursorReadout(container, avoidSelector) {
  const box = document.createElement('div');
  box.className = 'map-pointer-value';
  box.hidden = true;
  box.innerHTML = '<span></span><strong></strong><div class="map-route-distances" hidden><span>Percorrido</span><span>Restante</span><b></b><b></b></div>';
  box.setAttribute('aria-hidden', 'true');
  container.appendChild(box);
  const [caption, value, distances] = box.children;
  function display(p, title, number, origin, route) {
    const mode = cursorMode();
    if (mode === 'off') {
      box.hidden = true;
      return;
    }
    // Keep context for direction changes and snapped points, even in compact mode.
    box.classList.toggle('compact', mode === 'compact');
    caption.hidden = mode === 'compact' && /^Radial · [A-Z0-9]+$/.test(title);
    caption.textContent = title;
    value.textContent = number;
    distances.hidden = !route;
    if (route) {
      distances.children[2].textContent = route.elapsed;
      distances.children[3].textContent = route.remaining;
    }
    box.hidden = false;
    const { left, top, width, height } = container.getBoundingClientRect();
    const w = box.offsetWidth,
      h = box.offsetHeight,
      pad = 8;
    const avoid = [...container.querySelectorAll(avoidSelector)]
      .filter((el) => !el.hidden && el.offsetWidth)
      .map((el) => el.getBoundingClientRect());
    let min = Infinity,
      best;
    for (const [sx, sy] of [
      [1, -1],
      [1, 1],
      [-1, -1],
      [-1, 1],
    ]) {
      const x = sx > 0 ? p.x + 19 : p.x - 19 - w;
      const y = sy > 0 ? p.y + 17 : p.y - 17 - h;
      const tx = Math.max(pad, Math.min(x, width - w - pad)),
        ty = Math.max(pad, Math.min(y, height - h - pad));
      let penalty = Math.abs(tx - x) + Math.abs(ty - y);
      if (tx < p.x + 9 && tx + w > p.x - 9 && ty < p.y + 9 && ty + h > p.y - 9) penalty += 10000;
      if (origin && (origin.x - p.x) * sx > 0 && (origin.y - p.y) * sy > 0) penalty += 200;
      for (const r of avoid) {
        if (
          r.left < left + tx + w + 4 &&
          r.right > left + tx - 4 &&
          r.top < top + ty + h + 4 &&
          r.bottom > top + ty - 4
        )
          penalty += 500;
      }
      if (penalty < min) {
        best = [tx, ty];
        min = penalty;
      }
    }
    box.style.transform = `translate3d(${Math.round(best[0])}px,${Math.round(best[1])}px,0)`;
  }
  return {
    display,
    hide() {
      box.hidden = true;
    },
  };
}
