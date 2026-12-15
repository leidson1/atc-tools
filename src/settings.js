import { bindAppearanceSettings } from './lib/map-display.js';
import { getApiConfig, saveApiConfig, getCacheStats, getAerodromeInfo } from './api.js';
import { showDataStatus } from './version-indicator.js';
import { showToast } from './results-panel.js';

export function initSettings(onSave) {
  const modal = document.getElementById('settings-modal');
  const btnOpen = document.getElementById('btn-settings');
  const btnClose = document.getElementById('btn-close-settings');
  const btnSave = document.getElementById('btn-save-settings');

  const appearance = bindAppearanceSettings(document.getElementById('settings-appearance'));
  const baseInput = document.getElementById('settings-default-aero');
  let initialBase;
  btnOpen.addEventListener('click', async () => {
    await loadCurrentConfig();
    await loadCacheStats();
    initialBase = baseInput.value;
    appearance.open();
    modal.classList.remove('hidden');
    modal.querySelector('.modal-content').scrollTop = 0;
    btnClose.focus({ preventScroll: true });
    const shell = document.querySelector('.plot-shell');
    if (shell) shell.inert = true;
    showDataStatus();
  });

  function close(saved = false) {
    if (!saved) appearance.cancel();
    modal.classList.add('hidden');
    const shell = document.querySelector('.plot-shell');
    if (shell) shell.inert = false;
    btnOpen.focus({ preventScroll: true });
  }
  btnClose.addEventListener('click', () => close());
  modal.addEventListener('click', e => { if (e.target === modal) close(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !modal.classList.contains('hidden')) close();
  });

  btnSave.addEventListener('click', async () => {
    const defaultAerodrome = baseInput.value.trim().toUpperCase() || 'SBPJ';
    const changeBase = defaultAerodrome !== initialBase || !document.querySelector('.plot-shell');
    try {
      if (changeBase) {
        await getAerodromeInfo(defaultAerodrome);
        await saveApiConfig(null, null, defaultAerodrome);
      }
      appearance.commit();
      close(true);
      if (changeBase) await onSave?.({ defaultAerodrome });
      else showToast('Configurações salvas!', 'success');
    } catch (err) {
      showToast('Erro ao salvar: ' + err.message, 'error');
    }
  });
}

async function loadCacheStats() {
  try {
    const stats = await getCacheStats();
    document.getElementById('stats-ads').textContent = stats.total_ads.toLocaleString('pt-BR');
    document.getElementById('stats-fixes').textContent = stats.waypoints.toLocaleString('pt-BR');
  } catch (err) {
    console.error('Failed to load cache stats:', err);
  }
}

async function loadCurrentConfig() {
  try {
    const config = await getApiConfig();
    document.getElementById('settings-default-aero').value = config.default_aerodrome || 'SBPJ';
  } catch (err) {
    console.error('Failed to load config:', err);
  }
}

export async function getDefaultAerodrome() {
  try {
    const config = await getApiConfig();
    return config.default_aerodrome || 'SBPJ';
  } catch {
    return 'SBPJ';
  }
}
