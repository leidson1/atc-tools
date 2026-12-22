import './styles/main.css';
import './styles/panel.css';
import './styles/map.css';
import './styles/components.css';
import './styles/ops-support.css';
import './styles/unified-consult.css';

import { getAerodromeInfo } from './api.js';
import { attachConsultationMap, focusConsultation, nearestConsultationPoint } from './map.js';
import { declinationForBase, formatDeclination } from './lib/magnetic.js';
import { getFirForPoint, getFirInfo } from './fir-data.js';
import { clearHistory, initCopyButton, initHistory, setHistoryBase, showToast } from './results-panel.js';
import { initSettings } from './settings.js';
import { showWelcomeIfNeeded } from './welcome.js';
import { initVersionIndicator } from './version-indicator.js';
import {
  clearOperationResults, consultMapPoint, initTrajectory, restoreConsultation, runOperation, setOperationBase,
} from './trajectory.js';
import { initOpsSupport } from './ops-support.js';
import { openPlot } from './plot/plot.js';

let workspace = null;
let baseAerodrome = null;
let latestBaseRequest = 0;

async function init() {
  initVersionIndicator();

  initOpsSupport();
  initSettings(onSettingsSave);
  initCopyButton();
  initTrajectory();
  document.getElementById('btn-clear-history').addEventListener('click', clearHistory);
  initHistory(restoreConsultation);

  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || !event.ctrlKey || event.key !== 'Enter' || !workspace) return;
    if (document.querySelector('dialog[open], .ops-fullscreen, .modal:not(.hidden)')) return;
    const shell = document.querySelector('.pl-unified');
    if (shell?.classList.contains('rp-editing')) return;
    if (shell?.dataset.pane === 'consult' || shell?.querySelector('.pl-quick .pl-entry[hidden]')) runOperation();
  });

  const entry = new URLSearchParams(location.search).get('modulo');
  const selectedBase = await showWelcomeIfNeeded();
  try {
    const info = await initialBase(selectedBase);
    mountWorkspace(info);
  } catch (error) {
    showStartupActions(error);
  }
  if (entry === 'apoio') document.getElementById('btn-open-apoio').click();
}

async function initialBase(icao) {
  try {
    return await getAerodromeInfo(icao);
  } catch (error) {
    if (icao === 'SBPJ') throw error;
    const fallback = await getAerodromeInfo('SBPJ');
    showToast('Aeródromo escolhido indisponível. SBPJ é a referência desta sessão.', 'warning');
    return fallback;
  }
}

function mountWorkspace(info, initialPane = 'aircraft') {
  const consultation = document.getElementById('consultation-panel');
  const settings = document.getElementById('btn-settings');
  const support = document.getElementById('btn-open-apoio');
  const startup = document.getElementById('startup-actions');
  const staging = document.getElementById('consultation-staging');

  clearOperationResults();
  attachConsultationMap(null);
  if (workspace) {
    staging.append(consultation);
    startup.append(support, settings);
    workspace.destroy();
    workspace = null;
  }

  workspace = openPlot(info, {
    initialPane,
    onConsult: consultMapPoint,
    onFocusConsultation: focusConsultation,
    nearestConsultationPoint,
    onClear: clearOperationResults,
  });
  const shell = document.querySelector('.pl-unified');
  shell.querySelector('.pl-lookup').append(consultation);
  shell.querySelector('.pl-actions').append(support, settings);
  shell.querySelector('.pl-version').textContent = document.getElementById('settings-version').textContent;

  startup.hidden = true;
  attachConsultationMap(workspace);
  setOperationBase(info);
  setHistoryBase(info.icao_code);
  updateBaseDetails(info);
  baseAerodrome = info;
}

function updateBaseDetails(info) {
  const fir = getFirForPoint(info.arp_lat, info.arp_lon);
  const firInfo = getFirInfo(fir);
  document.getElementById('base-name').textContent = info.name;
  document.getElementById('base-city').textContent = `${info.city}/${info.state}`;
  document.getElementById('base-arp').textContent = `${info.arp_lat.toFixed(4)}, ${info.arp_lon.toFixed(4)}`;
  document.getElementById('base-elev').textContent = info.elevation_ft == null ? '—' : `${info.elevation_ft} ft`;
  document.getElementById('base-fir').textContent = `${fir} (${firInfo.label})`;
  document.getElementById('base-var').textContent = formatDeclination(
    declinationForBase(info), info.magnetic_variation == null,
  );
}

function showStartupActions(error) {
  console.error('Mapa de consulta', error);
  document.getElementById('startup-actions').hidden = false;
  showToast('Não foi possível abrir o mapa. Confira o aeródromo nas configurações.', 'error');
}

async function onSettingsSave(config) {
  const request = ++latestBaseRequest;
  try {
    const info = await getAerodromeInfo(config.defaultAerodrome);
    if (request !== latestBaseRequest) return;
    if (workspace && info.icao_code === baseAerodrome?.icao_code) return;
    const pane = document.querySelector('.pl-unified')?.dataset.pane === 'aircraft' ? 'aircraft' : 'consult';
    mountWorkspace(info, pane);
    showToast(`Base atualizada: ${info.icao_code}`, 'success');
  } catch (error) {
    if (request !== latestBaseRequest) return;
    if (!workspace) showStartupActions(error);
    else showToast(`Erro ao carregar ${config.defaultAerodrome}: ${error.message || error}`, 'error');
  }
}

document.addEventListener('DOMContentLoaded', init);
