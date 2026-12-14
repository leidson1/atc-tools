import { formatAmendment, formatSyncDate, publicationStatus } from './lib/data-status.js';

const VERSION_URL = 'https://leidson1.github.io/atc-tools/version.json';
const APP_VERSION = (typeof __APP_VERSION__ !== 'undefined') ? __APP_VERSION__ : 'dev';
// Identidade dos dados oficiais embutidos neste build: hash do conteúdo e a
// emenda AIRAC de onde vieram (ex.: "2026-09-03").
const DATA_HASH = (typeof __DATA_HASH__ !== 'undefined') ? __DATA_HASH__ : null;
const DATA_AMENDMENT = (typeof __DATA_AMENDMENT__ !== 'undefined') ? __DATA_AMENDMENT__ : null;

const DATA_SYNCED_AT = typeof __DATA_SYNCED_AT__ !== 'undefined' ? __DATA_SYNCED_AT__ : null;
const AD_AMENDMENTS = typeof __AD_AMENDMENTS__ !== 'undefined' ? __AD_AMENDMENTS__ : [];
const adDates = AD_AMENDMENTS.map(formatAmendment).filter(Boolean).join(', ');

function isOfflineBuild() {
  return __SINGLE_FILE__ || location.protocol === 'file:';
}

function showUpdateBanner(texto) {
  if (document.getElementById('update-banner')) return;
  const banner = document.createElement('div');
  banner.id = 'update-banner';
  banner.className = 'update-banner';
  banner.innerHTML = `
    <div class="update-content">
      <span class="update-text">${texto}</span>
      <div class="update-actions">
        <a href="https://leidson1.github.io/atc-tools/offline/" target="_blank" rel="noopener" class="btn-update-install">Baixar</a>
        <button id="btn-update-dismiss" class="btn-update-dismiss">Depois</button>
      </div>
    </div>
  `;
  document.body.appendChild(banner);
  document.getElementById('btn-update-dismiss')?.addEventListener('click', () => banner.remove());
}

function injectVersionLabel() {
  const version = `v${APP_VERSION}${isOfflineBuild() ? ' · offline' : ''}`;
  document.querySelector('.welcome-version').textContent = adDates
    ? `${version} · ADs de ${adDates}` : version;
  document.getElementById('settings-version').textContent = version;
  document.getElementById('ad-amendment').textContent = adDates || 'Indisponível';
  document.getElementById('sync-date').textContent = formatSyncDate(DATA_SYNCED_AT);
}

let pendingVersion;
async function fetchVersion() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const url = isOfflineBuild() ? VERSION_URL : new URL('version.json', document.baseURI);
    const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function getPublishedVersion() {
  pendingVersion ??= fetchVersion().finally(() => { pendingVersion = null; });
  return pendingVersion;
}

export async function showDataStatus() {
  const el = document.getElementById('data-status');
  el.dataset.state = 'pending';
  el.textContent = 'Conferindo a publicação…';
  const published = await getPublishedVersion();
  const { state, syncedAt } = publicationStatus(DATA_HASH, DATA_SYNCED_AT, published);
  const remoteDates = Array.isArray(published?.ad_amendments)
    ? published.ad_amendments.map(formatAmendment).filter(Boolean).join(', ') : '';
  // A emenda pode mudar mesmo quando nenhum dos campos importados mudou.
  // Só aceite a referência mais recente se o conteúdo também coincidir.
  const reference = remoteDates && syncedAt && syncedAt === published.data_synced_at
    && state !== 'different' && state !== 'unknown' ? remoteDates : adDates;
  document.getElementById('ad-amendment').textContent = reference || 'Indisponível';
  const messages = {
    same: 'Dados iguais aos da versão publicada',
    unknown: 'Não foi possível conferir a publicação.',
    stale: 'Há 7 dias ou mais sem sincronização confirmada.',
    different: isOfflineBuild()
      ? 'Dados diferentes da publicação. Baixe a nova cópia.'
      : 'Dados diferentes da publicação. Recarregue a página.',
  };
  document.getElementById('sync-date').textContent = formatSyncDate(syncedAt);
  el.dataset.state = state;
  el.textContent = messages[state];
}

async function checkRemoteVersion() {
  if (!isOfflineBuild()) return;
  const data = await getPublishedVersion();
  if (!data) return;

  // Versao nova do app.
  if (typeof data.version === 'string' && /^\d+\.\d+\.\d+$/.test(data.version) && data.version !== APP_VERSION) {
    showUpdateBanner(
      `Nova versão disponível: <strong>v${data.version}</strong> (você está em v${APP_VERSION})`
    );
    return;
  }

  // Mesma versão do app, dados oficiais diferentes: o caso comum, já que o
  // DECEA publica emenda a cada ciclo AIRAC e a versão do app quase nunca
  // muda. Compara o conteúdo, não datas — a data de geração mudava a cada
  // checagem diária mesmo sem dado novo, e o aviso aparecia todo dia.
  if (data?.data_hash && DATA_HASH && data.data_hash !== DATA_HASH) {
    const remota = formatAmendment(data.data_amendment);
    const local = formatAmendment(DATA_AMENDMENT);
    showUpdateBanner(
      remota && remota !== local
        ? `Nova emenda dos dados oficiais: <strong>${remota}</strong>` +
            (local ? ` (esta cópia é da emenda ${local})` : '')
        : 'Os dados oficiais foram corrigidos depois que esta cópia foi baixada'
    );
  }
}

export function initVersionIndicator() {
  injectVersionLabel();
  // Defer the network check so it doesn't block startup
  setTimeout(checkRemoteVersion, 2000);
}
