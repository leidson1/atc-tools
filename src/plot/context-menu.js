import { icon } from './view.js';
import './context-menu.css';

const EDGE_GAP = 8;
const ANCHOR_GAP = 4;

function positionAxis(anchor, size, start, end) {
  const after = anchor + ANCHOR_GAP;
  const before = anchor - size - ANCHOR_GAP;
  const position = after + size <= end ? after : before;
  return Math.max(start, Math.min(position, end - size));
}

export function createContextMenu(shell) {
  const document = shell.ownerDocument;
  const window = document.defaultView;
  const viewport = window.visualViewport;
  const listeners = new window.AbortController();
  const options = { signal: listeners.signal };
  const capture = { ...options, capture: true };
  const menu = document.createElement('div');
  menu.className = 'pl-context-menu';
  menu.setAttribute('role', 'menu');
  menu.hidden = true;
  shell.append(menu);

  let trigger = null;
  let buttons = [];

  function close() {
    menu.hidden = true;
    trigger = null;
  }

  function dismiss() {
    const returnTo = trigger;
    close();
    if (returnTo?.isConnected) returnTo.focus?.({ preventScroll: true });
    if (document.activeElement !== returnTo) shell.focus({ preventScroll: true });
  }

  function place(x, y) {
    const left = (viewport?.offsetLeft ?? 0) + EDGE_GAP;
    const top = (viewport?.offsetTop ?? 0) + EDGE_GAP;
    const right = left + (viewport?.width ?? document.documentElement.clientWidth) - 2 * EDGE_GAP;
    const bottom = top + (viewport?.height ?? document.documentElement.clientHeight) - 2 * EDGE_GAP;
    menu.style.setProperty('--pl-context-width', Math.max(0, right - left) + 'px');
    menu.style.maxHeight = Math.max(0, bottom - top) + 'px';
    const { width, height } = menu.getBoundingClientRect();
    menu.style.left = positionAxis(x, width, left, right) + 'px';
    menu.style.top = positionAxis(y, height, top, bottom) + 'px';
  }

  function open({ x, y, title, items, trigger: opener }) {
    if (!items.length) {
      close();
      return;
    }

    trigger = opener ?? document.activeElement;
    menu.setAttribute('aria-label', title);
    const heading = document.createElement('div');
    heading.className = 'pl-context-title';
    heading.setAttribute('aria-hidden', 'true');
    heading.textContent = title;
    buttons = items.map(item => {
      const button = document.createElement('button');
      button.type = 'button';
      button.tabIndex = -1;
      button.className = 'pl-context-item';
      button.setAttribute('role', 'menuitem');
      button.innerHTML = icon(item.icon);
      const label = document.createElement('span');
      label.textContent = item.label;
      button.append(label);
      if (item.shortcut) {
        const key = document.createElement('kbd');
        key.textContent = item.shortcut;
        key.setAttribute('aria-hidden', 'true');
        button.setAttribute('aria-keyshortcuts', item.shortcut);
        button.append(key);
      }
      button.addEventListener('click', event => {
        event.stopPropagation();
        dismiss();
        item.action();
      });
      return button;
    });

    menu.replaceChildren(heading, ...buttons);
    menu.hidden = false;
    place(x, y);
    menu.scrollTop = 0;
    buttons[0].tabIndex = 0;
    buttons[0].focus({ preventScroll: true });
  }

  menu.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Tab') {
      dismiss();
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      dismiss();
      return;
    }

    const current = buttons.indexOf(document.activeElement);
    const last = buttons.length - 1;
    const direction = {
      ArrowDown: current === last ? 0 : current + 1,
      ArrowUp: current <= 0 ? last : current - 1,
      Home: 0,
      End: last,
    };
    if (Object.hasOwn(direction, event.key)) {
      event.preventDefault();
      const next = buttons[direction[event.key]];
      menu.querySelector('[tabindex="0"]').tabIndex = -1;
      next.tabIndex = 0;
      next.focus();
      return;
    }

    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    const activateFocused = event.key === 'Enter' || event.key === ' ';
    const key = event.key.toLowerCase();
    const button = activateFocused ? buttons[current] : buttons.find(candidate =>
      candidate.getAttribute('aria-keyshortcuts')?.toLowerCase() === key);
    if (!button) return;
    event.preventDefault();
    if (!event.repeat) button.click();
  }, options);

  menu.addEventListener('keyup', event => event.stopPropagation(), options);
  menu.addEventListener('contextmenu', event => {
    event.preventDefault();
    event.stopPropagation();
  }, options);

  function isOutside(event) {
    return !menu.hidden && !event.composedPath().includes(menu);
  }

  // Keep the menu open until click so the whole dismissal gesture stays off the map.
  window.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !isOutside(event)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, capture);
  window.addEventListener('click', event => {
    if (!isOutside(event)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    close();
  }, capture);
  function closeOutside(event) {
    if (isOutside(event)) close();
  }
  window.addEventListener('focusin', closeOutside, capture);
  window.addEventListener('scroll', closeOutside, capture);
  window.addEventListener('wheel', closeOutside, { ...capture, passive: true });
  window.addEventListener('resize', close, options);
  viewport?.addEventListener('resize', close, options);
  viewport?.addEventListener('scroll', close, options);

  function destroy() {
    close();
    listeners.abort();
    menu.remove();
  }

  return { open, close, destroy };
}
