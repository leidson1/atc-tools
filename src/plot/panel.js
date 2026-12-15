import { icon } from './view.js';
import { toolLayout } from './viewport.js';
import './panel.css';

// One panel and one map. Only their arrangement changes at the breakpoint.
export function bindPlotPanel(shell, onResize) {
  const narrow = window.matchMedia('(max-width: 760px)');
  const side = shell.querySelector('.pl-side');
  const tabs = side.querySelector('.pl-panes');
  const bar = shell.querySelector('.pl-bar');
  const work = shell.querySelector('.pl-work');
  const stage = shell.querySelector('.pl-stage');
  const tools = stage.querySelector('.pl-tools');
  const zoom = stage.querySelector('.pl-zoom');
  const toggle = tabs.querySelector('[data-act=panel]');
  const grip = tabs.querySelector('.pl-grip');
  const floatGrip = tabs.querySelector('.pl-float-grip');
  const panelEdge = 14;
  const mapControlsEdge = 78;
  const attributionEdge = 28;
  let level = 0; // bottom tabs, partial height, extended height
  let swipe, drag, position;

  // Keep the tools centered until the movable panel actually obstructs them.
  function placeTools() {
    const panel = !narrow.matches && side.offsetWidth
      ? { left: side.offsetLeft, right: side.offsetLeft + side.offsetWidth, top: side.offsetTop }
      : null;
    const { center, spacing, tipCenter, tipWidth } = toolLayout(stage.clientWidth, panel);
    tools.classList.toggle('pl-icons', spacing === 'icons');
    tools.classList.toggle('pl-compact', spacing === 'compact');
    stage.style.setProperty('--tool-center', `${center}px`);
    stage.style.setProperty('--tip-center', `${tipCenter}px`);
    stage.style.setProperty('--tip-space', `${tipWidth}px`);
  }

  function placePanel(x, y) {
    if (narrow.matches || !side.offsetWidth) return;
    const clamp = (value, limit) => Math.max(panelEdge, Math.min(value, limit));
    position = {
      x: clamp(x, stage.clientWidth - side.offsetWidth - mapControlsEdge),
      y: clamp(y, stage.clientHeight - side.offsetHeight - attributionEdge),
    };
    side.style.setProperty('--panel-x', `${position.x}px`);
    side.style.setProperty('--panel-y', `${position.y}px`);
    placeTools();
  }

  const panelResize = new ResizeObserver(() => {
    if (position && !narrow.matches && side.offsetWidth) placePanel(position.x, position.y);
    else placeTools();
    if (!narrow.matches) onResize(true);
  });
  panelResize.observe(side);
  panelResize.observe(stage);

  floatGrip.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    const panel = side.getBoundingClientRect();
    drag = { id: e.pointerId, x: e.clientX - panel.left, y: e.clientY - panel.top };
    floatGrip.setPointerCapture(e.pointerId);
    floatGrip.focus({ preventScroll: true });
    side.classList.add('pl-dragging');
  });
  floatGrip.addEventListener('pointermove', e => {
    if (e.pointerId !== drag?.id) return;
    const box = stage.getBoundingClientRect();
    placePanel(e.clientX - box.left - drag.x, e.clientY - box.top - drag.y);
  });
  function endDrag() {
    drag = null;
    side.classList.remove('pl-dragging');
  }
  floatGrip.addEventListener('lostpointercapture', () => {
    endDrag();
    onResize(true);
  });
  floatGrip.addEventListener('keydown', e => {
    const offsets = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const offset = offsets[e.key];
    if (!offset) return;
    e.preventDefault();
    e.stopPropagation();
    const { x, y } = position ?? { x: panelEdge, y: panelEdge };
    placePanel(x + offset[0] * 24, y + offset[1] * 24);
    onResize(true);
  });

  function revealSelection() {
    const row = side.querySelector('.pl-list [aria-pressed="true"]');
    if (!row?.offsetHeight) return;
    const list = row.parentElement;
    const item = row.getBoundingClientRect(), box = list.getBoundingClientRect();
    if (item.bottom > box.bottom) list.scrollTop += item.bottom - box.bottom;
    else if (item.top < box.top) list.scrollTop += item.top - box.top;
    // On short phones even the list itself can extend past the drawer.
    if (narrow.matches) row.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function sync() {
    const mobile = narrow.matches;
    const folded = !mobile && shell.classList.contains('pl-wide');
    const opened = mobile ? level > 0 : !folded;
    const focused = document.activeElement;
    // An open phone drawer leaves little map height. Give the tools their own
    // row instead of masking a plotted position underneath the buttons.
    if (mobile && opened && tools.parentElement === stage) stage.before(tools);
    if ((!mobile || !opened) && tools.parentElement !== stage) stage.insertBefore(tools, stage.querySelector('.pl-tip'));
    if (mobile && zoom.parentElement !== bar) bar.insertBefore(zoom, bar.querySelector('.pl-basestyle'));
    if (!mobile && zoom.parentElement !== stage) stage.insertBefore(zoom, stage.querySelector('.pl-tip'));
    if (mobile && side.parentElement !== work) work.prepend(side);
    else if (!mobile && side.parentElement !== stage) stage.insertBefore(side, stage.querySelector('.pl-zoom'));
    shell.classList.toggle('pl-open', mobile && opened);
    shell.classList.toggle('pl-tall', mobile && level === 2);
    const host = folded ? bar : tabs;
    if (toggle.parentElement !== host) {
      if (folded) bar.prepend(toggle);
      else tabs.append(toggle);
    }
    const label = opened ? 'Recolher painel' : 'Abrir painel';
    toggle.setAttribute('aria-expanded', String(opened));
    toggle.setAttribute('aria-label', label);
    toggle.title = label;
    toggle.innerHTML = folded ? `${icon('panel')}<span>Painel</span>` : icon(opened ? 'minus' : 'panel');
    const gripLabel = level === 2 ? 'Reduzir painel' : 'Ampliar painel';
    grip.setAttribute('aria-label', gripLabel);
    grip.title = gripLabel;
    if (!opened) side.scrollTop = 0;
    else revealSelection();
    if (focused === toggle || (opened && side.contains(focused))) focused.focus({ preventScroll: true });
    placeTools();
    if (mobile) onResize();
    else onResize(true);
  }

  function setLevel(next) {
    if (!narrow.matches || next === level) return;
    level = next;
    sync();
  }
  function reset() {
    level = 0;
    swipe = null;
    endDrag();
    shell.classList.remove('pl-wide');
    sync();
  }
  narrow.addEventListener('change', reset);
  grip.addEventListener('click', () => setLevel(level === 2 ? 1 : level + 1));

  // Swiping anywhere along the tab strip works. Leave the panel contents
  // free for normal scrolling, form input and selecting an aircraft.
  // Prevent a browser fling from consuming the next tap after a vertical swipe.
  tabs.addEventListener('touchmove', e => {
    if (narrow.matches && e.cancelable) e.preventDefault();
  }, { passive: false });
  tabs.addEventListener('pointerdown', e => {
    if (!narrow.matches || !e.isPrimary || e.button !== 0) return;
    swipe = { id: e.pointerId, y: e.clientY };
    (e.target.closest('button') || tabs).setPointerCapture(e.pointerId);
  });
  tabs.addEventListener('pointermove', e => {
    if (e.pointerId !== swipe?.id || Math.abs(e.clientY - swipe.y) < 8) return;
    tabs.setPointerCapture(e.pointerId);
  });
  tabs.addEventListener('pointercancel', () => { swipe = null; });
  tabs.addEventListener('pointerup', e => {
    if (e.pointerId !== swipe?.id) return;
    const distance = swipe.y - e.clientY;
    swipe = null;
    if (Math.abs(distance) < 24) return;
    setLevel(Math.max(0, Math.min(2, level + Math.sign(distance))));
  });
  sync();
  return {
    revealSelection,
    toggle() {
      if (narrow.matches) setLevel(level ? 0 : 1);
      else {
        shell.classList.toggle('pl-wide');
        sync();
      }
    },
    showTab() { if (!level) setLevel(1); },
    closeSheet() { setLevel(0); },
    revealSide() {
      if (shell.classList.contains('pl-wide')) {
        shell.classList.remove('pl-wide');
        sync();
      }
    },
    destroy() {
      narrow.removeEventListener('change', reset);
      panelResize.disconnect();
    },
  };
}
