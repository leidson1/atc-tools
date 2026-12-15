import { angle, escapeText, readout } from './drawing.js';
import { button, icon } from './view.js';
import { projectReport } from '../lib/plot-intersection.js';
import { headingOf } from '../lib/plot-position.js';
import './position-entry.css';

const labels = { new: 'Nova aeronave', move: 'Nova posição', orient: 'Proa · HDG' };

function numberAt(field) {
  const raw = field.value.trim();
  if (!/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(raw)) return null;
  const value = Number(raw.replace(',', '.'));
  if (field.name === 'nm') return value >= 0.01 && value <= 1000 ? value : null;
  return value <= 360 ? value : null;
}

function field(key, text, unit, placeholder) {
  return `<label>${text}<span class="pe-number">
    <input name="${key}" type="text" inputmode="decimal" placeholder="${placeholder}" autocomplete="off" spellcheck="false">
    <span>${unit}</span>
  </span></label>`;
}

export function createPositionEntry(form, { base, decl, measureFromBase, duplicate, submit, preview }) {
  let currentMark, allowEstimate = false;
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
  function projection({ mag, nm }) {
    if (!input('project')?.checked || (mag == null) === (nm == null)) return null;
    return projectReport(base, currentMark, decl, { mag, nm });
  }
  function read(fromMap = false) {
    resetError();
    const result = {};
    for (const key of ['mag', 'nm', 'dir']) {
      const el = input(key);
      if (!el || (fromMap && key !== 'dir')) continue;
      const raw = el.value.trim();
      if (!raw && input('mag') && (key === 'dir' || input('project')?.checked)) continue;
      const value = numberAt(el);
      if (value == null) {
        return error(key === 'nm' ? 'Informe de 0,01 a 1.000 NM.'
          : (key === 'dir' ? 'Proa' : 'Radial') + ' de 000° a 360°.', el);
      }
      result[key] = value;
    }
    if (!fromMap && input('project')?.checked) {
      if (result.mag == null && result.nm == null) return error('Informe a radial ou a distância.', input('mag'));
      try {
        const hit = projection(result);
        if (hit) Object.assign(result, hit, { estimated: true });
      } catch (err) {
        if (!(err instanceof RangeError)) throw err;
        return error(err.message + ' Informe a outra medida.', input(result.mag == null ? 'mag' : 'nm'));
      }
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
  function show(mode, mark, defaultName) {
    currentMark = mark;
    form.hidden = !labels[mode];
    form.classList.remove('pe-folded');
    form.replaceChildren();
    if (form.hidden) return;
    const creating = mode === 'new', headingOnly = mode === 'orient';
    const heading = creating ? null : headingOf(mark, decl);
    const h = heading == null ? '' : angle(heading);
    const action = headingOnly ? 'Aplicar proa' : creating ? 'Criar' : 'Atualizar';
    const context = creating ? '' : `
      <div class="pe-current" data-tone="${mark.tone}">
        <b>${escapeText(mark.name)}</b><span>${mark.estimated ? '≈ ' : ''}${readout(measureFromBase(mark.pos))}</span>
      </div>`;
    const hint = headingOnly
      ? h ? 'Atual ' + h + '. Digite ou clique no mapa.' : 'Digite a proa ou clique no mapa.'
      : 'Digite os valores ou clique no mapa.';
    const keep = !creating && !headingOnly && h;
    form.innerHTML = `
      <div class="pe-header"><h3>${labels[mode]}</h3><kbd>${mode === 'move' ? 'P' : creating ? 'N' : 'H'}</kbd>
        <button type="button" class="pe-fold" aria-expanded="true">Ver mapa</button>
      </div>
      ${context}
      <p>${hint}</p>
      <div class="pe-grid${headingOnly ? ' pe-heading' : ''}">
        ${headingOnly ? '' : field('mag', 'Radial', '°', '000') + field('nm', 'Distância', 'NM', '0,0')}
        ${field('dir', headingOnly ? 'Nova proa' : 'Proa · HDG', '°', h ? h.slice(0, -1) : '—')}
      </div>
      ${headingOnly ? '' : `<p class="pe-help">${keep ? 'Em branco, mantém a proa de <b>' + h + '</b>.' : 'Proa opcional.'}</p>`}
      ${keep ? `<label class="pe-project"><input name="project" type="checkbox" ${allowEstimate ? 'checked' : ''}>Estimar pela proa anterior</label>
        <p class="pe-estimate" role="status"></p>` : ''}
      ${creating ? `<div class="pe-identification">
        <label class="pe-name">Nome da aeronave
          <input type="text" name="name" placeholder="${defaultName}" maxlength="10" spellcheck="false" autocomplete="off" autocapitalize="characters">
        </label>
        <label class="pe-name" title="Velocidade no solo opcional, em nós">GS (kt)
          <input name="gs" type="number" step="1" min="1" max="1200" inputmode="numeric" placeholder="—">
        </label>
      </div>
      <div class="pe-profiles"><span>Velocidade opcional</span>${button('profiles', null, 'Perfis de velocidade', 'Ver perfis')}</div>` : ''}
      <div role="alert"></div>
      <div class="pe-submit">
        ${button('cancel', null, 'Cancelar (Esc)', headingOnly && !h ? 'Só o ponto' : 'Cancelar')}
        <button type="submit" class="pl-primary">${icon('check')}${action}<kbd>↵</kbd></button>
      </div>`;
    if (input('project')?.checked) updateDraft();
    // Keep the map usable on touch screens until the user taps an input.
    if (window.matchMedia('(min-width: 761px)').matches) {
      (input('mag') || input('dir')).focus({ preventScroll: true });
    }
  }
  form.addEventListener('click', e => {
    const toggle = e.target.closest('.pe-fold');
    if (!toggle) return;
    const folded = form.classList.toggle('pe-folded');
    toggle.setAttribute('aria-expanded', String(!folded));
    toggle.textContent = folded ? 'Digitar' : 'Ver mapa';
    form.scrollTop = 0;
  });
  function updateDraft() {
    resetError();
    const dir = numberAt(input('dir'));
    if (!input('mag')) return preview({ dir });
    const mag = numberAt(input('mag')), nm = numberAt(input('nm'));
    const note = form.querySelector('.pe-estimate');
    if (note) note.textContent = '';
    if (input('project')?.checked) {
      const blankMag = !input('mag').value.trim(), blankNm = !input('nm').value.trim();
      if (blankMag && blankNm) note.textContent = 'Você pode informar só a radial ou só a distância.';
      if ((blankMag && nm != null) || (blankNm && mag != null)) {
        try {
          const hit = projection({ mag, nm });
          note.textContent = '≈ Estimativa · ' + readout(hit);
          return preview({ ...hit, estimated: true });
        } catch (err) {
          if (!(err instanceof RangeError)) throw err;
          note.textContent = err.message + ' Informe a outra medida.';
        }
      }
    }
    preview({ mag, nm });
  }
  form.addEventListener('input', e => {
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
    if (!['mag', 'nm', 'dir'].includes(el.name)) return;
    if ([' ', '/'].includes(e.key) || (e.key === 'Enter' && el.name !== 'dir')) {
      e.preventDefault();
      const next = el.name === 'mag' ? input('nm') : el.name === 'nm' ? input('dir') : null;
      if (next) { next.focus(); next.select(); }
    }
  });
  form.addEventListener('paste', e => {
    if (e.target.name !== 'mag') return;
    const parts = e.clipboardData.getData('text').trim().split(/[\s/]+/);
    if (parts.length !== 2 && parts.length !== 3) return;
    e.preventDefault();
    resetError();
    input('mag').value = parts[0];
    input('nm').value = parts[1];
    input('dir').value = parts[2] || '';
    updateDraft();
    input('dir').focus();
  });
  return { show, read, error };
}
