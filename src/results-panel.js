import { formatDeclination } from './lib/magnetic.js';

const MAX_HISTORY = 50;
const histories = new Map();
let currentHistoryBase = null;
let currentResult = null;
let selectHistoryResult = null;

export function displayResult(result, options = {}) {
  const { saveHistory = true } = options;
  currentResult = result;

  const resultSection = document.getElementById('rdl-result');
  resultSection.classList.remove('hidden');
  // Share only catalogue references. A free click or an aircraft report is not a fix.
  if (['WPT', 'AD', 'HP', 'VOR', 'DVOR', 'NDB'].includes(result.target_type)) resultSection.dataset.namedPoint = result.target_icao;
  else delete resultSection.dataset.namedPoint;

  document.getElementById('rdl-base-icao').textContent = result.aerodrome_icao;
  document.getElementById('rdl-value').textContent = (result.estimated ? '≈ ' : '') + result.formatted;
  const [bearing, distance] = result.formatted.split('/');
  document.getElementById('quick-bearing').textContent = `${result.estimated ? '≈ ' : ''}${bearing}°`;
  document.getElementById('quick-nm').textContent = distance;
  document.getElementById('rdl-mag').textContent = `${result.radial_magnetic.toFixed(1)}°`;
  document.getElementById('rdl-true').textContent = `${result.radial_true.toFixed(1)}°`;
  document.getElementById('rdl-dist').textContent = `${result.distance_nm.toFixed(1)} NM`;
  document.getElementById('rdl-decl').textContent = formatDeclination(result.magnetic_declination, result.declination_estimated);

  if (saveHistory) addToHistory(result);
}

function addToHistory(result) {
  const base = result.aerodrome_icao;
  const history = histories.get(base) || [];
  histories.set(base, history);
  history.unshift(result);
  if (history.length > MAX_HISTORY) {
    history.pop();
  }
  renderHistory();
}

function renderHistory() {
  const container = document.getElementById('history-list');
  const history = getHistory();

  if (history.length === 0) {
    container.innerHTML = '<div class="history-empty">As radiais calculadas aparecem aqui.</div>';
    return;
  }

  container.replaceChildren(...history.map((result) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'history-item';

    const label = document.createElement('span');
    label.className = 'history-rdl';
    const target = result.target_icao === 'MAP' ? result.target_name : result.target_icao || '?';
    label.textContent = `${target} · ${result.formatted}`;

    const time = document.createElement('span');
    time.className = 'history-meta';
    time.textContent = `${result.aerodrome_icao} · ${formatTimestamp(result.timestamp)}`;

    button.append(label, time);
    button.addEventListener('click', () => selectHistoryResult?.(result));
    return button;
  }));
}

function formatTimestamp(ts) {
  const date = new Date(Number.parseInt(ts, 10) * 1000);
  if (Number.isNaN(date.getTime())) return '--:--';
  return `${date.toISOString().slice(11, 16)}Z`;
}

export function clearHistory() {
  histories.delete(currentHistoryBase);
  renderHistory();
}

export function getHistory() {
  return histories.get(currentHistoryBase) || [];
}

export function setHistoryBase(icao) {
  currentHistoryBase = icao;
  renderHistory();
}

export function initHistory(onSelect) {
  selectHistoryResult = onSelect;
  renderHistory();
}

export function initCopyButton() {
  const btn = document.getElementById('btn-copy-rdl');
  btn.addEventListener('click', async () => {
    if (!currentResult) return;
    const { target_icao: code, target_type: type, target_name: name, aerodrome_icao: base, formatted } = currentResult;
    const target = type === 'AIRCRAFT' ? name : code;
    const text = `${target} RDL ${base} ${formatted}`;

    try {
      await navigator.clipboard.writeText(text);
      showToast('Copiado: ' + text, 'success');
    } catch {
      showToast('Erro ao copiar', 'error');
    }
  });
}

export function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(20px)';
    toast.style.transition = 'all 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}
