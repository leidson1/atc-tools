// The name appears inside a button in all three views. Place a real text input
// over that name so it can receive focus, selection and native editing without
// nesting interactive controls or letting the tag's drag capture the pointer.
export function editAircraftName(shell, anchor, mark, duplicate, close) {
  const tag = anchor.closest('.pl-tag');
  const input = document.createElement('input');
  input.className = 'pl-name-editor' + (tag ? ' on-map' : '');
  input.dataset.tone = mark.tone;
  input.type = 'text';
  input.maxLength = 10;
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.autocapitalize = 'characters';
  input.setAttribute('aria-label', 'Nome da aeronave');
  input.title = 'Enter salva · Esc cancela';
  input.value = mark.name;
  // Remember the left edge before widening the name to fit ten characters.
  anchor.dataset.editingName = tag ? String(tag.offsetLeft - tag.offsetWidth / 2) : '';
  shell.append(input);

  function align() {
    const rect = anchor.getBoundingClientRect();
    const parent = shell.getBoundingClientRect();
    const width = Math.min(160, Math.max(98, rect.width + 10));
    const left = Math.min(parent.width - width - 3, Math.max(3, rect.left - parent.left - 5));
    input.style.left = left + 'px';
    input.style.top = rect.top - parent.top + rect.height / 2 + 'px';
    input.style.width = width + 'px';
  }

  function finish(save, keyboard = false) {
    const name = input.value.trim().toUpperCase();
    if (save && (!name || name.length > 10 || duplicate(name))) {
      if (keyboard) {
        input.setCustomValidity(!name ? 'Digite um nome.' : name.length > 10
          ? 'Use até 10 caracteres.' : 'Esse nome já está em uso.');
        input.reportValidity();
        input.select();
        return;
      }
      save = false;
    }
    shell.removeEventListener('pointerdown', outside, true);
    input.onblur = null;
    input.remove();
    delete anchor.dataset.editingName;
    close(save ? name : mark.name);
    if (keyboard) anchor.closest('button')?.focus({ preventScroll: true });
  }

  // Leaflet and draggable labels can prevent a normal focus change on click.
  const outside = e => { if (e.target !== input) finish(true); };
  shell.addEventListener('pointerdown', outside, true);
  input.onblur = () => finish(true);
  input.oninput = () => input.setCustomValidity('');
  input.onkeydown = e => {
    e.stopPropagation();
    if (e.isComposing || !['Enter', 'Escape'].includes(e.key)) return;
    e.preventDefault();
    finish(e.key === 'Enter', true);
  };
  align();
  input.focus({ preventScroll: true });
  input.select();
  function onScroll(container) {
    if (!container.contains(anchor)) return;
    const bounds = container.getBoundingClientRect();
    const name = anchor.getBoundingClientRect();
    const top = container.classList.contains('pl-side')
      ? container.querySelector('.pl-panes').getBoundingClientRect().bottom : bounds.top;
    if (name.bottom <= top || name.top >= bounds.bottom) finish(true);
    else align();
  }
  return { align, finish, onScroll };
}
