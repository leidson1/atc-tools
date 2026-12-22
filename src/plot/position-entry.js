import { angle, escapeText, readout } from './drawing.js';
import { button, icon } from './view.js';
import { destination } from '../lib/plot-geometry.js';
import { courseToPoint, namedPosition } from '../lib/plot-reference.js';
import { projectReport } from '../lib/plot-intersection.js';
import { headingEnd, headingOf, TYPED_HEADING_LENGTH_NM } from '../lib/plot-position.js';
import './position-entry.css';

const labels = { new: 'Nova aeronave', move: 'Nova posição', orient: 'Proa · HDG' };

export function numberAt(field) {
  const raw = field.value.trim();
  if (!/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(raw)) return null;
  const value = Number(raw.replace(',', '.'));
  if (field.name === 'nm') return value >= 0.01 && value <= 1000 ? value : null;
  return value <= 360 ? value : null;
}

function field(key, text, unit, placeholder) {
  const mode = key === 'nm' || key === 'mag' ? 'decimal' : 'text';
  return `<label data-field="${key}">${text}<span class="pe-number">
    <input name="${key}" type="text" inputmode="${mode}" placeholder="${placeholder}" autocomplete="off" spellcheck="false" autocapitalize="characters">
    ${unit ? '<span>' + unit + '</span>' : ''}
  </span></label>`;
}

export function createPositionEntry(form, { base, decl, measureFromBase, duplicate, submit, preview }) {
  let currentMark, allowEstimate = false, byCode = false, consulted;
  const input = name => form.elements.namedItem(name);
  const error = (message, el) => {
    if (form.classList.contains('pe-folded')) form.querySelector('.pe-fold').click();
    form.querySelector('[role=alert]').textContent = message;
    if (el) {
      el.setAttribute('aria-invalid', 'true');
      el.focus({ preventScroll: true });
      el.select();
    }
  };
  function resetError() {
    form.querySelector('[role=alert]').textContent = '';
    form.querySelector('[aria-invalid]')?.removeAttribute('aria-invalid');
  }
  // A new heading applies after the report and never changes its intersection.
  function position() {
    if (byCode) return namedPosition(base, input('fix').value, decl);
    const mag = numberAt(input('mag')), nm = numberAt(input('nm'));
    const partial = input('project')?.checked;
    if (mag == null && (!partial || input('mag').value.trim())) {
      throw new RangeError('Radial de 000° a 360°.');
    }
    if (nm == null && (!partial || input('nm').value.trim())) {
      throw new RangeError('Informe de 0,01 a 1.000 NM.');
    }
    if (mag == null && nm == null) throw new RangeError('Informe a radial ou a distância.');
    if (mag == null || nm == null) {
      try {
        return { ...projectReport(base, currentMark, decl, { mag, nm }), estimated: true };
      } catch (err) {
        if (!(err instanceof RangeError)) throw err;
        throw new RangeError(err.message + ' Informe a outra medida.');
      }
    }
    return { mag, nm, pos: destination(base, mag, nm, decl) };
  }
  function direction(pos) {
    const el = input('dir'), raw = el.value.trim();
    if (!raw && input('mag')) return {};
    if (/[a-z]/i.test(raw)) return courseToPoint(pos, raw, decl);
    const dir = numberAt(el);
    if (dir == null) throw new RangeError('Informe uma proa de 000° a 360° ou um código.');
    return { dir };
  }
  function read(clickedPosition) {
    resetError();
    let result;
    try {
      result = clickedPosition ? { pos: clickedPosition } : input('mag') ? position() : { pos: currentMark.pos };
    } catch (err) {
      if (!(err instanceof RangeError)) throw err;
      const missing = numberAt(input('mag')) == null ? 'mag' : 'nm';
      return error(err.message, input(byCode ? 'fix' : missing));
    }
    try {
      Object.assign(result, direction(result.pos));
    } catch (err) {
      if (!(err instanceof RangeError)) throw err;
      return error(err.message, input('dir'));
    }
    if (input('name')) {
      const name = input('name').value.trim().toUpperCase();
      if (name && duplicate(name)) return error('Esse nome já está em uso.', input('name'));
      if (name) result.name = name;
    }
    if (input('gs')?.validity.badInput || input('gs')?.value) {
      if (!input('gs').validity.valid) {
        return error('Informe uma GS inteira de 1 a 1.200 kt.', input('gs'));
      }
      result.gs = Number(input('gs').value);
    }
    return result;
  }
  function show(mode, mark, defaultName, reference) {
    currentMark = mark;
    consulted = reference;
    byCode = false;
    form.hidden = !labels[mode];
    form.classList.remove('pe-folded');
    form.replaceChildren();
    if (form.hidden) return;
    const creating = mode === 'new', headingOnly = mode === 'orient';
    const heading = creating ? null : headingOf(mark, decl);
    const h = heading == null ? '' : angle(heading);
    const action = headingOnly ? 'Aplicar' : creating ? 'Criar' : 'Atualizar';
    const context = creating ? '' : `
      <div class="pe-current" data-tone="${mark.tone}">
        <b>${escapeText(mark.name)}</b><span>${mark.estimated ? '≈ ' : ''}R${readout(measureFromBase(mark.pos))}</span>
      </div>`;
    const keep = !creating && !headingOnly && h;
    const canStartHere = consulted && consulted !== base.id;
    const reuse = (role, glyph, label) => `<button type="button" data-use="${role}" aria-pressed="false">
      ${icon(glyph)}${label} ${escapeText(consulted)}</button>`;
    form.innerHTML = `
      <div class="pe-header"><h3>${labels[mode]}</h3><kbd>${mode === 'move' ? 'P' : creating ? 'N' : 'H'}</kbd>
        <button type="button" class="pe-fold" aria-expanded="true">Ver mapa</button>
      </div>
      ${context}
      ${headingOnly ? '' : `<div class="pe-location">
        <div class="pe-reuse"><strong>Posição atual</strong>
          ${canStartHere ? reuse('position', 'pin', 'Em') : '<span>ou clique no mapa</span>'}
        </div>
        <div class="pe-source" role="group" aria-label="Posição atual">
          <button type="button" data-source="radial" aria-pressed="true">Radial e NM</button>
          <button type="button" data-source="fix" aria-pressed="false">Fixo ou AD</button>
        </div>
        <div class="pe-grid">
          ${field('mag', 'Radial', '°', '000') + field('nm', 'Distância', 'NM', '0,0')
            + field('fix', 'Fixo ou aeródromo', '', 'Código da posição')}
        </div>
        <p class="pe-position" role="status"></p>
      </div>`}
      ${keep ? `<label class="pe-project"><input name="project" type="checkbox" ${allowEstimate ? 'checked' : ''}>Estimar pela proa anterior</label>
        <p class="pe-estimate" role="status"></p>` : ''}
      <div class="pe-direction">
        <div class="pe-reuse">
          <label for="pe-dir">Proa ou destino</label>
          ${consulted ? reuse('destination', 'orient', 'Para') : ''}
        </div>
        <input id="pe-dir" name="dir" type="text" placeholder="Graus ou código" autocomplete="off" spellcheck="false" autocapitalize="characters">
        <p class="pe-help">${keep ? 'Em branco, mantém <b>' + h + '</b>.' : headingOnly ? (h ? 'Atual ' + h + '. ' : '') + 'Digite ou clique no mapa.' : 'Opcional · Ex. 270 ou ANDOG'}</p>
        <p class="pe-reference" role="status"></p>
      </div>
      ${creating ? `<div class="pe-identification">
        <label class="pe-name">Nome da aeronave
          <input type="text" name="name" placeholder="${defaultName}" maxlength="10" spellcheck="false" autocomplete="off" autocapitalize="characters">
        </label>
        <div class="pe-name">
          <div class="pe-profiles"><label for="pe-gs" title="Velocidade no solo opcional, em nós">GS (kt)</label>
            ${button('profiles', null, 'Perfis de velocidade', 'Ver perfis')}</div>
          <input id="pe-gs" name="gs" type="number" step="1" min="1" max="1200" inputmode="numeric" placeholder="Opcional">
        </div>
      </div>` : ''}
      <div role="alert"></div>
      <div class="pe-submit">
        ${button('cancel', null, 'Cancelar (Esc)', headingOnly && !h ? 'Só o ponto' : 'Cancelar')}
        <button type="submit" class="pl-primary">${icon('check')}${action}<kbd>↵</kbd></button>
      </div>`;
    if (!headingOnly) changeSource(false, false);
    if (input('project')?.checked) updateDraft();
    // Keep the map usable on touch screens until the user taps an input.
    if (window.matchMedia('(min-width: 761px)').matches) {
      (input('mag') || input('dir')).focus({ preventScroll: true });
    }
  }
  function changeSource(useCode, focus = true) {
    byCode = useCode;
    for (const btn of form.querySelectorAll('[data-source]')) {
      btn.setAttribute('aria-pressed', String((btn.dataset.source === 'fix') === byCode));
    }
    for (const key of ['mag', 'nm', 'fix']) {
      const field = input(key);
      field.disabled = field.closest('label').hidden = (key === 'fix') !== byCode;
    }
    if (input('project')) input('project').closest('label').hidden = byCode;
    if (focus) {
      input(byCode ? 'fix' : 'mag').focus({ preventScroll: true });
      updateDraft();
    }
  }
  form.addEventListener('click', e => {
    const use = e.target.closest('[data-use]')?.dataset.use;
    if (use && consulted) {
      if (use === 'position') {
        if (matchesConsultation('dir')) input('dir').value = '';
        changeSource(true, false);
        input('fix').value = consulted;
      } else {
        if (byCode && matchesConsultation('fix')) {
          input('fix').value = '';
          changeSource(false, false);
        }
        input('dir').value = consulted;
      }
      updateDraft();
      let next = 'dir';
      if (use === 'destination' && input('mag')) {
        if (byCode && !input('fix').value) next = 'fix';
        if (!byCode && !input('nm').value) next = 'nm';
        if (!byCode && !input('mag').value) next = 'mag';
      }
      input(next).focus({ preventScroll: true });
      input(next).select();
      return;
    }
    const source = e.target.closest('[data-source]');
    if (source) return changeSource(source.dataset.source === 'fix');
    const toggle = e.target.closest('.pe-fold');
    if (!toggle) return;
    const folded = form.classList.toggle('pe-folded');
    toggle.setAttribute('aria-expanded', String(!folded));
    toggle.textContent = folded ? 'Digitar' : 'Ver mapa';
    form.scrollTop = 0;
  });
  function matchesConsultation(key) {
    return Boolean(consulted && input(key)?.value.trim().toUpperCase() === consulted);
  }
  function updateDraft() {
    resetError();
    form.querySelector('[data-use=position]')?.setAttribute('aria-pressed', String(byCode && matchesConsultation('fix')));
    form.querySelector('[data-use=destination]')?.setAttribute('aria-pressed', String(matchesConsultation('dir')));
    const location = form.querySelector('.pe-position');
    if (location) location.textContent = '';
    const help = form.querySelector('.pe-help');
    if (help) help.hidden = Boolean(input('dir').value.trim());
    const note = form.querySelector('.pe-estimate');
    const reference = form.querySelector('.pe-reference');
    reference.textContent = '';
    if (note) note.textContent = '';
    let report;
    try {
      report = input('mag') ? position() : { pos: currentMark.pos };
    } catch (err) {
      if (!(err instanceof RangeError)) throw err;
      if (!byCode && input('project')?.checked) {
        const blank = !input('mag').value.trim() && !input('nm').value.trim();
        note.textContent = blank ? 'Você pode informar só a radial ou só a distância.' : err.message;
      }
      if (input('dir').value.trim() && !note?.textContent) reference.textContent = 'Informe a posição ou clique no mapa.';
      return preview({});
    }
    if (report.estimated) note.textContent = '≈ Estimativa · ' + readout(report);
    if (byCode) location.textContent = report.pos.id + ' · R' + readout(report);
    try {
      Object.assign(report, direction(report.pos));
      if (report.courseTo) reference.textContent = 'Rumo a ' + report.courseTo + ' · ' + angle(report.dir);
      else if (report.dir != null) reference.textContent = 'Proa ' + angle(report.dir) + ' · projeção de ' + TYPED_HEADING_LENGTH_NM + ' NM';
    } catch (err) {
      // An incomplete code should not erase a valid position preview.
      if (!(err instanceof RangeError)) throw err;
    }
    preview(report);
  }
  form.addEventListener('input', e => {
    if (e.target.name === 'mag' && /[a-z]/i.test(e.target.value)) {
      input('fix').value = e.target.value;
      e.target.value = '';
      return changeSource(true);
    }
    if (e.target.name === 'project') allowEstimate = e.target.checked;
    updateDraft();
  });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const values = read();
    if (values) submit(values);
  });
  form.addEventListener('keydown', e => {
    const el = e.target;
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!['mag', 'nm', 'fix', 'dir'].includes(el.name)) return;
    if ([' ', '/'].includes(e.key) || (e.key === 'Enter' && el.name !== 'dir')) {
      e.preventDefault();
      const next = el.name === 'mag' ? input('nm') : el.name !== 'dir' ? input('dir') : null;
      if (next) { next.focus(); next.select(); }
    }
  });
  form.addEventListener('paste', e => {
    if (!['mag', 'fix'].includes(e.target.name)) return;
    const parts = e.clipboardData.getData('text').trim().split(/[\s/]+/);
    const named = /[a-z]/i.test(parts[0]);
    if (parts.length !== 2 && (named || parts.length !== 3)) return;
    e.preventDefault();
    changeSource(named, false);
    if (named) input('fix').value = parts[0];
    else {
      input('mag').value = parts[0];
      input('nm').value = parts[1];
    }
    input('dir').value = parts[named ? 1 : 2] || '';
    updateDraft();
    input('dir').focus();
  });
  function previewAt(pos) {
    if (!input('dir')?.value.trim()) return pos;
    try {
      const { dir, target } = direction(pos);
      return { ...pos, draftEnd: headingEnd(pos, dir, decl, target) };
    } catch (err) {
      if (!(err instanceof RangeError)) throw err;
      return pos;
    }
  }
  return { show, read, error, previewAt };
}
