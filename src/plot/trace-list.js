import { distance, escapeText } from './drawing.js';
import { button, icon } from './view.js';
import './trace-list.css';

const escapeAttribute = value => escapeText(value).replaceAll('"', '&quot;');

export function createTraceList(root, measure, { remove, rename }) {
  const panel = root.querySelector('.pl-traces');
  const toggle = panel.querySelector('.pl-trace-toggle');
  const list = panel.querySelector('#trace-list');
  const svg = root.querySelector('.pl-vectors');
  let pinned = null;
  let highlighted = null;
  let rowMarkup = '';

  // The SVG is redrawn on pan, zoom and mouse movement. Keep the identifier,
  // not a reference to a path that can disappear on the next frame.
  function syncHighlight() {
    if (list.hidden) return;
    for (const trace of svg.querySelectorAll('[data-trace]')) {
      trace.classList.toggle('is-highlighted', trace.dataset.trace === highlighted);
    }
  }
  function highlight(id) {
    highlighted = id;
    syncHighlight();
  }
  function pin(id) {
    pinned = id;
    for (const row of list.querySelectorAll('[data-route]')) {
      row.querySelector('button').setAttribute('aria-pressed', String(row.dataset.route === id));
    }
    highlight(id);
  }
  function open(show) {
    if (!show) pin(null);
    list.hidden = !show;
    toggle.setAttribute('aria-expanded', String(show));
  }
  toggle.addEventListener('click', () => open(list.hidden));
  root.addEventListener('pointerdown', e => {
    if (!list.hidden && !panel.contains(e.target) && !e.target.closest('dialog[open]')) open(false);
  }, true);
  root.addEventListener('keydown', e => {
    if (list.hidden || e.key !== 'Escape' || e.target.closest('dialog[open]')) return;
    e.preventDefault();
    open(false);
    toggle.focus({ preventScroll: true });
  });
  for (const type of ['pointerover', 'focusin']) {
    list.addEventListener(type, e => {
      const row = e.target.closest('[data-route]');
      if (row) highlight(row.dataset.route);
    });
  }
  list.addEventListener('pointerleave', () => highlight(pinned || list.querySelector('[data-route]:focus-within')?.dataset.route));
  list.addEventListener('focusout', e => {
    if (!list.contains(e.relatedTarget)) highlight(pinned);
  });
  list.addEventListener('click', e => {
    const row = e.target.closest('[data-route]');
    if (!row) return;
    if (e.target.closest('[data-act=rename-trace]')) {
      rename(Number(row.dataset.route));
    } else if (e.target.closest('[data-act=erase-trace]')) {
      const next = row.nextElementSibling || row.previousElementSibling;
      const nextId = next?.dataset.route;
      remove(Number(row.dataset.route));
      const button = list.querySelector(`[data-route="${nextId}"] button`);
      (button || root.querySelector('[data-act=undo]')).focus({ preventScroll: true });
    } else {
      pin(row.dataset.route === pinned ? null : row.dataset.route);
    }
  });
  function render(traces) {
    panel.hidden = traces.length === 0;
    if (panel.hidden) {
      open(false);
      list.replaceChildren();
      rowMarkup = '';
      return;
    }
    const rows = traces.map(({ id, name, points }) => {
      const nm = points.slice(1).reduce((total, point, i) => total + measure(points[i], point).nm, 0);
      return { id, name, length: distance(nm), count: points.length };
    });
    toggle.innerHTML = icon('trace') + (rows.length === 1
      ? `Traçado ${rows[0].id} <b>${rows[0].length}</b>`
      : `Traçados <b>${rows.length}</b>`) + '<span>Gerenciar</span>';
    const html = rows.map(({ id, name, length, count }) => {
      const label = name || `Traçado ${id}`;
      const actionLabel = escapeAttribute(name || `traçado ${id}`);
      return `
      <div data-route="${id}">
        <button type="button" class="pl-trace-select" aria-pressed="${String(id) === pinned}" title="Destacar ${actionLabel} · ${count} pontos"><span>${escapeText(label)}</span><b>${length}</b></button>
        ${button('rename-trace', 'edit', 'Renomear ' + actionLabel)}
        ${button('erase-trace', 'delete', 'Excluir ' + actionLabel)}
      </div>`;
    }).join('');
    if (rowMarkup !== html) {
      list.innerHTML = html;
      rowMarkup = html;
    }
    if (pinned && !rows.some(row => String(row.id) === pinned)) pin(null);
    if (highlighted && !rows.some(row => String(row.id) === highlighted)) highlight(pinned);
  }
  return { render, syncHighlight, close: () => open(false) };
}
