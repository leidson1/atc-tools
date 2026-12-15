// Apoio Operacional — checklists interativos baseados nos documentos oficiais
// (CIRCEA 100-56 + MODELO APP PJ 2024/01). Texto fiel; UI guia o passo-a-passo.

import { commitGroup, copyGroupValues, dataGroup } from './lib/ops-forms.js';
import { itemTitle } from './lib/ops-titles.js';
import { mountSheets, revealSheet, sheetPages } from './ops-sheets.js';
import './styles/ops-split.css';
import { confirmRelay, relayContact, reopenStep, fieldEntries, fieldLabels, flattenProtocol, isPrivate, restoreSteps, serializeSession, toggleContact } from './lib/ops-items.js';
import { openOpsDocument } from './ops-documents.js';
import './styles/ops-records.css';
import { mountOpsCatalog } from './ops-catalog.js';
import catalog from './data/protocols/catalog.json';
import avsec2 from './data/protocols/avsec-anexo-2.json';
import avsec3 from './data/protocols/avsec-anexo-3.json';
import avsec5 from './data/protocols/avsec-anexo-5.json';
import avsec6 from './data/protocols/avsec-anexo-6.json';
import avsec7 from './data/protocols/avsec-anexo-7.json';
import avsec8 from './data/protocols/avsec-anexo-8.json';
import appEmergAssist from './data/protocols/app-emerg-assistencia.json';
import appEmergMedica from './data/protocols/app-emerg-medica.json';
import appEmergBomba from './data/protocols/app-emerg-bomba.json';
import appEmergDescida from './data/protocols/app-emerg-descida.json';
import appEmergCombust from './data/protocols/app-emerg-combustivel.json';
import appEal from './data/protocols/app-eal.json';
import appAcidente from './data/protocols/app-acidente.json';
import { showToast } from './results-panel.js';

const PROTOCOLS = {
  'avsec-anexo-2': avsec2,
  'avsec-anexo-3': avsec3,
  'avsec-anexo-5': avsec5,
  'avsec-anexo-6': avsec6,
  'avsec-anexo-7': avsec7,
  'avsec-anexo-8': avsec8,
  'app-emerg-assistencia': appEmergAssist,
  'app-emerg-medica': appEmergMedica,
  'app-emerg-bomba': appEmergBomba,
  'app-emerg-descida': appEmergDescida,
  'app-emerg-combustivel': appEmergCombust,
  'app-eal': appEal,
  'app-acidente': appAcidente,
};

const STORAGE_KEY = 'atc-ops-session';
const FS_ID = 'ops-fullscreen';

let session = null;
let tickTimer = null;
const MEDICAL_TAB_KEY = STORAGE_KEY + '-fields';
let sessionView = {};

function resetSessionView() {
  const first = selectInitialStep();
  sessionView = {
    mode: 'list',
    pane: 'checklist',
    current: first?.key,
    pendingOnly: false,
    eventDraft: '',
    drafts: new Map(),
    editor: null,
    noteKey: null,
    notes: new Map(),
    returnTo: null,
    scroll: new Map(),
  };
}

// ============================================================
// Ícones SVG (Lucide-like)
// ============================================================
const I = (inner, size = 20) =>
  `<svg aria-hidden="true" focusable="false" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

const ICONS = {
  expand:      I('<path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6"/>'),
  back:        I('<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>'),
  close:       I('<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>'),
  pdf:         I('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="13" x2="15" y2="13"/><line x1="9" y1="17" x2="13" y2="17"/>'),
  rotateCcw:   I('<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>'),
  trash:       I('<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>'),
  user:        I('<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>'),
  clipboard:   I('<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/>'),
  download:    I('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>'),
  // grupos do catálogo
  shieldAlert: I('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>'),
  alertTri:    I('<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>'),
  alertOct:    I('<polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>'),
  siren:       I('<path d="M7 12a5 5 0 0 1 10 0v6H7v-6Z"/><path d="M3 18h18"/><path d="M9 6V3"/><path d="M15 6V3"/><path d="M12 6V3"/>'),
  alertCircle: I('<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>'),
  // ações em passos
  phone:       I('<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.37 1.9.72 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.35 1.85.59 2.81.72A2 2 0 0 1 22 16.92z"/>'),
  pencil:      I('<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="m18.5 2.5 3 3L12 15l-4 1 1-4 9.5-9.5z"/>'),
  check:       I('<polyline points="20 6 9 17 4 12"/>'),
  flag:        I('<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/>'),
  clock:       I('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', 17),
  timer:       I('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6m3 4 2-2"/>', 17),
  list:        I('<path d="m3 5 2 2 3-3m-5 8 2 2 3-3m-5 8 2 2 3-3m5-11h8m-8 7h8m-8 7h8"/>', 18),
  focus:       I('<path d="M4 8V4h4m8 0h4v4m0 8v4h-4m-8 0H4v-4"/>', 18),
  history:     I('<path d="M3 10a9 9 0 1 1 1.7 8m-2-11v4h4m5-4v5l3 2"/>', 18),
  filter:      I('<path d="M3 5h18M6 12h12m-9 7h6"/>', 17),
  more:        I('<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'),
  moon:        I('<path d="M20.9 13.3A9 9 0 0 1 10.7 3.1 9 9 0 1 0 20.9 13.3Z"/>'),
  sun:         I('<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>'),
  left:        I('<path d="m14 17-5-5 5-5"/>', 16),
  right:       I('<path d="m10 17 5-5-5-5"/>', 16),
  minus:       I('<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>', 17),
  message:     I('<path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z"/>', 17),
  arrowUp:     I('<path d="M12 19V5m-6 6 6-6 6 6"/>', 20),
  heart:       I('<path d="M20.8 5.7a5.3 5.3 0 0 0-7.5 0L12 7l-1.3-1.3a5.3 5.3 0 1 0-7.5 7.5L12 22l8.8-8.8a5.3 5.3 0 0 0 0-7.5ZM4 12h4l2-3 2 6 2-3h6"/>', 29),
};

const GROUP_ICON = {
  'shield-alert':   ICONS.shieldAlert,
  'alert-triangle': ICONS.alertTri,
  'alert-octagon':  ICONS.alertOct,
  'siren':          ICONS.siren,
  'alert-circle':   ICONS.alertCircle,
};

// ============================================================
// Init + wire do botão do header
// ============================================================
export function initOpsSupport() {
  loadFromStorage();
  const btn = document.getElementById('btn-open-apoio');
  btn?.addEventListener('click', openApoio);

  // Se houve sessão em andamento, deixa um indicador discreto no botão
  if (session && !session.finishedAt) {
    btn?.classList.add('btn-apoio-active');
  }
}

function openApoio() {
  // Sempre vai pro catálogo. Se houver sessão em andamento, ela aparece
  // como banner no topo — assim quem entra vê todas as opções e decide.
  openCatalogScreen();
}

function getProtocol(id) { return PROTOCOLS[id] || null; }

// ============================================================
// Tela cheia (fullscreen) — catálogo
// ============================================================
function ensureFullscreen() {
  let el = document.getElementById(FS_ID);
  if (!el) {
    el = document.createElement('div');
    el.id = FS_ID;
    el.className = 'ops-fullscreen';
    document.body.appendChild(el);
  }
  return el;
}

function closeFullscreen() {
  const el = document.getElementById(FS_ID);
  if (el) el.remove();
  stopTicker();
  const btn = document.getElementById('btn-open-apoio');
  if (btn) btn.classList.toggle('btn-apoio-active', !!(session && !session.finishedAt));
}

function openCatalogScreen() {
  stopTicker();
  const el = ensureFullscreen();
  mountOpsCatalog(el, {
    groups: catalog.groups, getProtocol, groupIcons: GROUP_ICON, icons: ICONS,
    banner: renderActiveSessionBanner(), escapeHTML,
  });

  el.querySelector('#ops-fs-close')?.addEventListener('click', closeFullscreen);
  el.querySelector('#ops-banner-resume')?.addEventListener('click', () => openSessionScreen());
  el.querySelector('#ops-banner-discard')?.addEventListener('click', () => {
    if (!window.confirm('Descartar este procedimento em andamento? Tudo que foi marcado será perdido.')) return;
    session = null;
    clearStoredSession();
    const btn = document.getElementById('btn-open-apoio');
    if (btn) btn.classList.remove('btn-apoio-active');
    openCatalogScreen();
  });
  el.querySelectorAll('[data-start]').forEach((b) => {
    b.addEventListener('click', () => startSession(b.dataset.start));
  });
  el.querySelectorAll('[data-ficha], [data-manual]').forEach((button) => {
    button.addEventListener('click', () => openOpsDocument(
      getProtocol(button.dataset.ficha || button.dataset.manual), Boolean(button.dataset.manual),
    ));
  });
}

function renderActiveSessionBanner() {
  if (!session || session.finishedAt) return '';
  const p = session.protocol;
  const done = session.steps.filter((s) => s.status !== 'pending').length;
  const total = session.steps.length;
  return `
    <div class="ops-active-banner ops-color-${p.color}">
      <div class="ops-active-banner-stripe"></div>
      <div class="ops-active-banner-body">
        <div class="ops-active-banner-eyebrow">⚠ Procedimento em andamento</div>
        <div class="ops-active-banner-title">${escapeHTML(p.title)}</div>
        <div class="ops-active-banner-meta">${done} de ${total} ações · iniciado às ${fmtHHMMSS(session.startedAt)}${session.operator ? ' · ' + escapeHTML(session.operator) : ''}${session.position ? ' (' + escapeHTML(session.position) + ')' : ''}</div>
      </div>
      <div class="ops-active-banner-actions">
        <button type="button" id="ops-banner-resume" class="ops-active-banner-resume">Retomar</button>
        <button type="button" id="ops-banner-discard" class="ops-active-banner-discard">Descartar</button>
      </div>
    </div>`;
}

// The conditional action B.i does not certify a relay to the tower.
function isParentStep(s) {
  return Boolean(s?.hasChildren && !s.relay);
}

// Recomputa o status de todos os pais a partir dos filhos. Roda na carga
// e depois de qualquer mudança — assim sessões antigas em que o pai
// ficou "done" indevidamente são corrigidas na hora.
function recomputeAllParentStatuses() {
  if (!session) return;
  const parents = session.steps.filter((s) => isParentStep(s));
  // Ordena do mais profundo pra raiz pra propagar conclusão em cadeia.
  parents.sort((a, b) => b.depth - a.depth);
  for (const p of parents) {
    const children = session.steps.filter((x) => x.parent === p.key);
    if (children.length === 0) continue;
    const allDone = children.every((c) => c.status !== 'pending');
    if (allDone && p.status === 'pending') {
      p.status = 'done';
      const stamps = children.filter((c) => c.completedAt).map((c) => c.completedAt);
      p.completedAt = stamps.length ? Math.max(...stamps) : Date.now();
    } else if (!allDone && p.status === 'done') {
      p.status = 'pending';
      p.completedAt = null;
    }
  }
}

function startSession(protocolId) {
  const protocol = getProtocol(protocolId);
  if (!protocol) return;
  if (session && !session.finishedAt) {
    if (session.protocol.id === protocolId) {
      // Clicou no mesmo que já está em andamento — retoma
      openSessionScreen();
      return;
    }
    const cur = session.protocol.title;
    if (!window.confirm(`Já existe um procedimento em andamento:\n\n  ${cur}\n\nDescartar esse procedimento e iniciar "${protocol.title}"?`)) return;
    clearStoredSession();
  }
  session = {
    protocol,
    startedAt: Date.now(),
    recordId: Date.now(),
    finishedAt: null,
    operator: '',
    position: '',
    steps: flattenProtocol(protocol),
    recordVersion: 2,
    linkedId: '',
    events: [],
  };
  resetSessionView();
  saveToStorage();
  openSessionScreen();
}

function openSessionScreen() {
  if (!session) return;
  const el = ensureFullscreen();
  if (!sessionView.mode) resetSessionView();
  el.className = `ops-fullscreen ops-session-shell ops-color-${session.protocol.color}`;
  renderSessionScreen(el);
  revealCurrentStep();
  startTicker();
}

const POSITIONS = ['TWR', 'AFIS', 'APP', 'ACC', 'Chefe do Órgão', 'Outro'];

function showIdentifyModal() {
  if (!session) return;
  const old = document.getElementById('ops-identify-modal');
  if (old) old.remove();
  const modal = document.createElement('div');
  modal.id = 'ops-identify-modal';
  modal.className = 'ops-identify-modal';
  modal.innerHTML = `
    <div class="ops-identify-card ops-color-${session.protocol.color}">
      <div class="ops-identify-header">
        <div class="ops-identify-icon">${ICONS.user}</div>
        <div>
          <h3>Quem está conduzindo este procedimento?</h3>
          <p>Tudo opcional — entra no registro exportado quando você finalizar. Você pode editar estes dados durante a sessão.</p>
        </div>
      </div>
      <label class="ops-identify-field">
        <span>Nome ou iniciais</span>
        <input type="text" id="ops-id-name" value="${escapeAttr(session.operator || '')}" placeholder="Ex.: J. Silva" maxlength="60" autocomplete="off" />
      </label>
      <label class="ops-identify-field">
        <span>Posição operacional</span>
        <select id="ops-id-pos">
          <option value="">— selecione —</option>
          ${POSITIONS.map((p) => `<option value="${escapeAttr(p)}"${p === session.position ? ' selected' : ''}>${escapeHTML(p)}</option>`).join('')}
        </select>
      </label>
      <div class="ops-identify-actions">
        <button type="button" class="ops-identify-skip" id="ops-id-skip">Cancelar</button>
        <button type="button" class="ops-identify-confirm" id="ops-id-confirm">Confirmar</button>
      </div>
    </div>`;
  document.body.appendChild(modal);
  const finish = (save) => {
    if (save) {
      session.operator = modal.querySelector('#ops-id-name').value.trim();
      session.position = modal.querySelector('#ops-id-pos').value;
    }
    saveToStorage();
    modal.remove();
    refreshUI();
    document.querySelector('.ops-session-options summary')?.focus({ preventScroll: true });
  };
  modal.querySelector('#ops-id-confirm').addEventListener('click', () => finish(true));
  modal.querySelector('#ops-id-skip').addEventListener('click', () => finish(false));
  modal.addEventListener('click', (e) => { if (e.target === modal) finish(false); });
  setTimeout(() => modal.querySelector('#ops-id-name')?.focus(), 50);
}

function selectInitialStep() {
  return session.steps.find((step) => step.status === 'pending') || session.steps[0];
}

function renderSessionScreen(el) {
  const p = session.protocol;
  for (const region of el.querySelectorAll('[data-ops-scroll]')) {
    if (region.getClientRects().length) {
      sessionView.scroll.set(region.dataset.opsScroll, [region.scrollLeft, region.scrollTop]);
    }
  }
  const focused = el.contains(document.activeElement) ? document.activeElement : null;
  const focusKey = focused?.dataset.focusKey || (focused?.matches(':focus-visible') ? focused.id : '');
  const selection = focused?.matches('input[type="text"]')
    ? [focused.selectionStart, focused.selectionEnd]
    : null;
  const optionsOpen = el.querySelector('.ops-session-options')?.open;
  const group = catalog.groups.find((item) => item.protocols.includes(p.id));
  const pdf = p.pdf;
  const linked = getProtocol(session.linkedId);
  const visible = session.steps.filter(step => !sessionView.pendingOnly || step.status === 'pending');
  const chosen = visible.find(step => step.key === sessionView.current) || visible[0];
  if (chosen) sessionView.current = chosen.key;
  const protocol = getProtocol(chosen?.protocolId) || p;  // Orientações da ficha exibida.
  const dark = document.documentElement.dataset.theme === 'dark';

  el.dataset.mode = sessionView.mode;
  el.dataset.pane = sessionView.pane;
  el.innerHTML = `
    <header class="ops-session-bar">
      <div class="ops-session-inner ops-session-toolbar">
        <div class="ops-session-brandline">
          <button type="button" class="ops-session-back" id="ops-fs-back" aria-label="Voltar ao catálogo" title="Voltar ao catálogo (mantém sessão)">
            ${ICONS.back}<span>Catálogo</span>
          </button>
          <div class="ops-session-brand"><strong>ATC Tools</strong><span>Apoio Operacional</span></div>
        </div>
        <div class="ops-session-switch" role="group" aria-label="Modo de exibição">
          ${viewButton('mode', 'list', 'Checklist', ICONS.list, sessionView.mode)}
          ${viewButton('mode', 'focus', 'Foco', ICONS.focus, sessionView.mode)}
        </div>
        <div class="ops-session-tools">
          <button type="button" id="ops-theme-toggle" class="ops-session-icon" aria-label="${dark ? 'Usar tema claro' : 'Usar tema escuro'}" title="${dark ? 'Usar tema claro' : 'Usar tema escuro'}">
            ${dark ? ICONS.sun : ICONS.moon}
          </button>
          <details class="ops-session-options"${optionsOpen ? ' open' : ''}>
            <summary class="ops-session-icon" data-focus-key="options" aria-label="Opções da sessão" title="Opções da sessão">${ICONS.more}</summary>
            <div class="ops-session-menu">
              <button type="button" id="ops-operator-chip">${ICONS.user}<span>${escapeHTML([session.operator, session.position].filter(Boolean).join(' · ') || 'Identificar operador')}</span></button>
              <button type="button" id="ops-clock-reset">${ICONS.rotateCcw}<span>Reiniciar cronômetro</span></button>
              <button type="button" id="ops-cancel-btn">${ICONS.trash}<span>Cancelar procedimento</span></button>
            </div>
          </details>
        </div>
      </div>
    </header>
    <div class="ops-session-inner ops-session-workspace">
      <section class="ops-session-summary" aria-label="Ficha atual">
        <div class="ops-session-identity">
          <div class="ops-session-emblem">${p.id === 'app-emerg-medica' ? ICONS.heart : GROUP_ICON[group?.icon] || ICONS.clipboard}</div>
          <div>
            <h1>${escapeHTML(p.title)}</h1>
            <div class="ops-session-meta">
              ${protocol.intro || protocol.note ? `<button type="button" class="ops-session-source" data-ops-ui="context" aria-haspopup="dialog">${ICONS.clipboard}<span>Orientações</span></button>` : ''}
              ${pdf ? `<button type="button" class="ops-session-source" id="ops-source" title="${escapeAttr(p.source)}">${ICONS.pdf}<span>Ficha PDF</span></button>` : ''}
              ${linked ? `<button type="button" class="ops-session-source" data-ops-ui="linked-pdf">${ICONS.pdf} PDF 7.1.1</button>` : ''}
            </div>
          </div>
        </div>
        <div class="ops-session-summary-actions">
          ${sessionView.mode === 'list' ? `<button type="button" class="ops-session-review ops-show-log" data-ops-ui="pane"
            data-value="${sessionView.pane === 'record' ? 'checklist' : 'record'}">${sessionView.pane === 'record' ? ICONS.list + ' Checklist' : ICONS.history + ' Registro'}</button>` : ''}
          <div class="ops-session-time">
            <span>${ICONS.timer} Decorrido</span>
            <strong id="ops-clock-elapsed">00:00</strong>
          </div>
          <div class="ops-session-time">
            <span>${ICONS.clock} Hora UTC</span>
            <strong id="ops-clock-utc">${fmtHHMMSS(Date.now())}</strong>
          </div>
          <button type="button" class="ops-session-review" id="ops-finish-btn">${ICONS.flag}<span>Revisar e encerrar</span></button>
        </div>
      </section>
      <div class="ops-session-body">
        ${sessionView.mode === 'list' ? renderSplitBoard(chosen, visible) : renderFocusWorkspace(chosen, visible)}
      </div>
      <nav class="ops-session-dock" aria-label="Seções">
        ${renderPaneButtons()}
        <button type="button" data-ops-ui="review" data-focus-key="review-mobile">${ICONS.flag} Revisar</button>
      </nav>
    </div>`;

  mountSheets(el);
  bindForm(el.querySelector('.ops-data-form'));
  bindInlineNote(el.querySelector('[data-note-key]'));
  updateClock();
  const options = el.querySelector('.ops-session-options');
  el.addEventListener('pointerdown', closeSessionOptionsOutside);
  options.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && options.open) {
      options.open = false;
      options.querySelector('summary').focus();
    }
  });
  el.querySelectorAll('[data-ops-ui]').forEach((button) => {
    button.addEventListener('click', () => handleSessionView(button.dataset.opsUi, button.dataset.value, button.dataset.field, Boolean(button.closest('.ops-passenger, .ops-relay'))));
  });
  el.querySelector('#ops-fs-back').addEventListener('click', openCatalogScreen);
  el.querySelector('#ops-cancel-btn').addEventListener('click', () => { options.open = false; cancelSession(); });
  el.querySelector('#ops-clock-reset').addEventListener('click', () => { options.open = false; resetClock(); });
  el.querySelector('#ops-operator-chip').addEventListener('click', () => { options.open = false; showIdentifyModal(); });
  el.querySelector('#ops-theme-toggle').addEventListener('click', () => {
    const mapTheme = document.querySelector('.pl-unified [data-act=theme]');
    if (mapTheme) mapTheme.click();
    else {
      const next = dark ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem('atc-theme', next); } catch {}
    }
    refreshUI();
  });
  el.querySelector('#ops-source')?.addEventListener('click', () => openOpsDocument(p));
  el.querySelector('#ops-export-btn')?.addEventListener('click', exportSession);
  el.querySelector('#ops-finish-btn').addEventListener('click', finishSession);

  const eventInput = el.querySelector('#ops-event-input');
  eventInput?.addEventListener('input', () => {
    sessionView.eventDraft = eventInput.value;
    el.querySelector('.ops-ledger-send').disabled = !eventInput.value.trim();
  });
  el.querySelector('#ops-event-form')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = eventInput.value.trim();
    if (text) {
      sessionView.eventDraft = '';
      addEvent(text);
      el.querySelector('.ops-ledger-stream')?.scrollTo(0, 0);
      el.querySelector('#ops-event-input')?.focus({ preventScroll: true });
    }
  });
  el.querySelectorAll('.ops-step-contact').forEach(button => {
    button.addEventListener('click', () => recordContact(button.closest('[data-step-key]').dataset.stepKey, button.dataset.contact));
  });
  el.querySelectorAll('.ops-event-del').forEach((button) => {
    button.addEventListener('click', () => removeEvent(Number(button.dataset.idx)));
  });

  el.querySelectorAll('[data-ops-scroll]').forEach((region) => {
    const position = sessionView.scroll.get(region.dataset.opsScroll);
    if (position) region.scrollTo(...position);
  });

  if (focusKey) {
    const same = [...el.querySelectorAll('[data-focus-key], [id]')].find((element) =>
      (element.dataset.focusKey || element.id) === focusKey && element.getClientRects().length);
    const fallback = [...el.querySelectorAll('[data-ops-ui="pick"]')].find((element) =>
      element.dataset.value === chosen?.key && element.getClientRects().length);
    const target = same || fallback;
    target?.focus({ preventScroll: true });
    if (selection && target === same && same?.matches('input[type="text"]')) same.setSelectionRange(...selection);
  }
}

function closeSessionOptionsOutside(event) {
  const options = event.currentTarget.querySelector('.ops-session-options');
  if (options?.open && !options.contains(event.target)) options.open = false;
}

function viewButton(action, value, label, icon, active, key = value) {
  return `<button type="button" data-ops-ui="${action}" data-value="${value}" data-focus-key="${action}-${key}" aria-pressed="${value === active}">${icon}<span>${label}</span></button>`;
}

function renderPaneButtons(location = 'dock') {
  return viewButton('pane', 'checklist', 'Checklist', ICONS.list, sessionView.pane, `checklist-${location}`) +
    viewButton('pane', 'record', 'Registro', ICONS.history, sessionView.pane, `record-${location}`);
}

function currentSessionProgress() {
  const done = session.steps.filter((step) => step.status === 'done').length;
  const na = session.steps.filter((step) => step.status === 'na').length;
  return { done, na, pending: session.steps.length - done - na };
}

function renderSessionProgress() {
  const { done, na, pending } = currentSessionProgress();
  return `<div class="ops-session-progress" role="status" aria-label="${done} concluídos, ${na} não aplicáveis, ${pending} pendentes">
    <div class="ops-session-tracks" aria-hidden="true">${session.steps.map((step) => `<i class="ops-progress-${step.status}"></i>`).join('')}</div>
    <span><b>${done}</b> de ${session.steps.length}<span class="ops-progress-caption"> concluídos</span>${na ? ` · ${na} N/A` : ''}</span>
  </div>`;
}

function showProtocolContext(protocol) {
  const dialog = document.createElement('dialog');
  dialog.className = 'ops-context-reader';
  dialog.setAttribute('aria-labelledby', 'ops-context-title');
  dialog.innerHTML = `
    <header><h2 id="ops-context-title">Orientações</h2>
      <button type="button" autofocus>Fechar</button>
    </header>
    <div>
      <h3>${escapeHTML(protocol.title)}</h3>
      ${protocol.subtitle ? `<p>${escapeHTML(protocol.subtitle)}</p>` : ''}
      ${protocol.intro ? `<p>${fmtText(protocol.intro)}</p>` : ''}
      ${protocol.note ? `<p><strong>Nota</strong> ${fmtText(protocol.note)}</p>` : ''}
      <small>${escapeHTML(protocol.source)}</small>
    </div>`;
  dialog.querySelector('button').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.getElementById(FS_ID).append(dialog);
  dialog.showModal();
}

function renderStepTag(step) {
  return `<span class="ops-item-tag ops-progress-${step.status}" aria-hidden="true">${escapeHTML(step.key.toUpperCase())}</span>`;
}

function stepStatus(step) {
  return step.status === 'done' ? 'Concluído' : step.status === 'na' ? 'Não aplicável' : 'Pendente';
}

function renderIndexRow(step, chosen) {
  const title = itemTitle(step);
  const mark = step.status === 'done' ? ICONS.check : step.status === 'na' ? 'N/A' : '';
  const notes = step.notes?.length || fieldEntries(step).length || hasNoteDraft(step) || hasDataDraft(step);
  return `<article class="ops-item-row${step.parent ? ' ops-item-child' : ''}" data-status="${step.status}">
    <button type="button" class="ops-item-button" data-ops-ui="pick" data-value="${escapeAttr(step.key)}"
      data-focus-key="pick-${escapeAttr(step.key)}" ${step === chosen ? 'aria-current="step"' : ''}
      aria-label="Item ${escapeAttr(step.key.toUpperCase())}. ${escapeAttr(title)}. ${stepStatus(step)}">
      ${renderStepTag(step)}
      <span class="ops-item-label">${escapeHTML(title)}</span>
      ${notes ? `<span class="ops-item-annotation" title="Contém dados ou anotação">${ICONS.pencil}</span>` : ''}
      ${mark ? `<span class="ops-item-mark" aria-hidden="true">${mark}</span>` : ''}
    </button>
  </article>`;
}

function renderFocusWorkspace(chosen, visible) {
  const firstLinked = visible.find(item => item.protocolId === session.linkedId);
  const rows = visible.map(step => {
    const heading = step === firstLinked ? `<h3 class="ops-linked-heading">7.1.1 · ${escapeHTML(getProtocol(step.protocolId).title)}</h3>` : '';
    return heading + renderIndexRow(step, chosen);
  }).join('');
  return `<div class="ops-navigation">
    <div class="ops-index-tabs" role="group" aria-label="Painel lateral">${renderPaneButtons('index')}</div>
    <section class="ops-session-panel ops-checklist-panel" aria-label="Checklist">
      <header class="ops-session-panelhead">
        <h2>Checklist</h2>${renderSessionProgress()}
      </header>
      <div class="ops-checklist-rows" data-ops-scroll="checklist">
        ${rows || '<div class="ops-session-empty">Nenhum item pendente.<button type="button" data-ops-ui="filter">Ver todos os itens</button></div>'}
      </div>
    </section>
    ${renderSessionLedger()}
  </div>
  ${chosen ? renderActionPanel(chosen) : ''}`;
}

function renderActionPanel(step) {
  const index = session.steps.indexOf(step);
  const protocol = getProtocol(step.protocolId) || session.protocol;
  const note = step.key === '1' && protocol.note;
  return `<section class="ops-session-panel ops-action-panel ops-focus-panel" aria-label="Item selecionado">
    <nav class="ops-mobile-items" data-ops-scroll="mobile" aria-label="Ir para um item">
      ${session.steps.map((item) => `<button type="button" data-ops-ui="pick" data-value="${escapeAttr(item.key)}" aria-label="Item ${escapeAttr(item.key.toUpperCase())}"${item === step ? ' aria-current="step"' : ''}>${renderStepTag(item)}</button>`).join('')}
    </nav>
    <header class="ops-action-header">
      ${renderStepTag(step)}
      <h2 aria-live="polite">${escapeHTML(itemTitle(step))}</h2>
      <span class="ops-focus-state ops-progress-${step.status}">${stepStatus(step)}</span>
    </header>
    <div class="ops-action-scroll" data-ops-scroll="focus">
      <div class="ops-focus-step">
        ${step.protocolId === session.linkedId ? `<h3 class="ops-linked-heading">7.1.1 · ${escapeHTML(protocol.title)}</h3>` : ''}
        ${note ? `<p class="ops-action-note"><strong>Nota</strong> ${fmtText(note)}</p>` : ''}
        ${renderStepCard(step)}
      </div>
    </div>
    <nav class="ops-focus-nav" aria-label="Navegação entre itens">
      <button type="button" data-ops-ui="move" data-value="-1" data-focus-key="previous" ${index === 0 ? 'disabled' : ''}>${ICONS.left} Anterior</button>
      <span>${index + 1} de ${session.steps.length}</span>
      <button type="button" data-ops-ui="move" data-value="1" data-focus-key="next" ${index === session.steps.length - 1 ? 'disabled' : ''}>Próximo ${ICONS.right}</button>
    </nav>
  </section>`;
}

function renderSessionLedger() {
  // Exibe os carimbos ativos da sessão sem duplicar registros na persistência.
  const entries = [{ kind: 'start', ts: session.startedAt, icon: ICONS.timer, title: 'Início do cronômetro' }];
  session.events.forEach((event, idx) => entries.push({ ...event, idx, kind: 'event', icon: ICONS.message, title: 'Acontecimento' }));
  for (const step of session.steps) {
    const label = `Item ${step.key.toUpperCase()}`;
    if (step.completedAt && step.status !== 'pending') entries.push({
      kind: step.status,
      icon: step.status === 'done' ? ICONS.check : ICONS.minus,
      ts: step.completedAt,
      title: step.status === 'done' ? `${label} · Concluído` : `${label} · N/A`,
      text: step.status === 'na' ? step.naReason : '',
      stepKey: step.key,
    });
    for (const contact of step.contactedWith || []) entries.push({
      kind: 'contact', icon: ICONS.phone, ts: contact.when, title: `${label} · Contato`, text: contact.tag, stepKey: step.key,
    });
    if (!isPrivate(step) && step.valuesAt && fieldEntries(step).length) entries.push({
      kind: 'note', icon: ICONS.pencil, ts: step.valuesAt, title: `${label} · Dados`,
      text: fieldEntries(step).map(([name, value]) => `${name} · ${value}`).join(' · '), stepKey: step.key,
    });
    for (const note of step.notes || []) entries.push({
      kind: 'note', icon: ICONS.pencil, ts: note.ts, title: `${label} · Anotação`, text: note.text, stepKey: step.key,
    });
  }
  entries.sort((a, b) => b.ts - a.ts);
  return `<section class="ops-session-panel ops-ledger-panel" aria-label="Registro da sessão">
    <header class="ops-session-panelhead">
      <h2>Registro</h2>
      ${sessionView.mode === 'list' ? `<button class="ops-quick-btn ops-log-back" type="button" data-ops-ui="pane" data-value="checklist">${ICONS.left} Voltar</button>` : ''}
      <button type="button" class="ops-ledger-export" id="ops-export-btn" title="Exportar registro em TXT" aria-label="Exportar registro em TXT">${ICONS.download}</button>
    </header>
    <ol class="ops-ledger-stream" data-ops-scroll="ledger">
      ${entries.map(renderLedgerEntry).join('')}
    </ol>
    <form class="ops-ledger-form" id="ops-event-form">
      <label for="ops-event-input">Anotação rápida</label>
      <div class="ops-ledger-editor">
        <input type="text" id="ops-event-input" placeholder="Registrar acontecimento…" maxlength="240" autocomplete="off" value="${escapeAttr(sessionView.eventDraft)}" />
        <button type="submit" class="ops-ledger-send"${sessionView.eventDraft.trim() ? '' : ' disabled'} aria-label="Registrar acontecimento" title="Registrar acontecimento">${ICONS.arrowUp}</button>
      </div>
      <small>${ICONS.clock} Horário UTC registrado automaticamente</small>
    </form>
  </section>`;
}

function renderLedgerEntry(entry) {
  const { idx, icon, kind, title, ts, text, stepKey } = entry;
  const name = stepKey
    ? `<button type="button" class="ops-ledger-jump" data-ops-ui="open-item" data-value="${escapeAttr(stepKey)}">${escapeHTML(title)}</button>`
    : `<strong>${escapeHTML(title)}</strong>`;
  return `<li class="ops-ledger-entry" data-kind="${kind}">
    <span class="ops-ledger-dot" aria-hidden="true">${icon}</span>
    <div>
      <div class="ops-ledger-entrytop">${name}<time>${fmtHHMMSS(ts)}</time></div>
      ${text ? `<p>${escapeHTML(text)}</p>` : ''}
    </div>
    ${idx !== undefined ? `<button type="button" class="ops-event-del" data-idx="${idx}" data-focus-key="event-${idx}" aria-label="Remover acontecimento" title="Remover acontecimento">${ICONS.close}</button>` : ''}
  </li>`;
}

function handleSessionView(action, value, field, fromSummary = false) {
  const step = session.steps.find((item) => item.key === sessionView.current);

  const target = session.steps.find(item => item.key === value);
  if (action === 'enlarge') {
    const protocol = getProtocol(step?.protocolId) || session.protocol;
    const box = document.createElement('dialog');
    box.className = 'ops-document ops-zoom-sheet ops-color-' + protocol.color;
    box.setAttribute('aria-labelledby', 'ops-zoom-title');
    const highlighted = document.querySelector('.ops-paper .ops-sheet-hit[aria-current]')?.dataset.value;
    const active = session.steps.find(item => item.protocolId === protocol.id && item.key === highlighted);
    box.innerHTML = `<header><h2 id="ops-zoom-title">${escapeHTML(protocol.title)}</h2>
      <button type="button" autofocus>Fechar</button></header>
      <div class="ops-paper-pages" tabindex="0">${sheetPages(protocol, active || step)}</div>`;
    box.querySelector('header button').addEventListener('click', () => box.close());
    box.querySelectorAll('[data-ops-ui="locate"]').forEach(btn => btn.addEventListener('click', () => {
      box.close();
      handleSessionView('locate', btn.dataset.value);
    }));
    box.addEventListener('close', () => box.remove(), { once: true });
    document.getElementById(FS_ID).append(box);
    box.showModal();
    mountSheets(box);
    revealSheet(box);
    return;
  }
  if (target && action === 'notes') {
    const closing = sessionView.noteKey === value;
    if (sessionView.current !== value) {
      sessionView.editor = null;
      sessionView.returnTo = null;
    }
    sessionView.current = value;
    sessionView.noteKey = closing ? null : value;
    refreshUI();
    revealCurrentStep(closing, false);
    if (!closing) document.getElementById('ops-step-note-input')?.focus();
    return;
  }
  if (target && action === 'cancel-note') {
    sessionView.notes.delete(value);
    sessionView.noteKey = null;
    refreshUI();
    revealCurrentStep(true, false);
    return;
  }
  if (target && ['na', 'complete', 'reopen'].includes(action)) {
    if (action === 'na') promptNa(value);
    else toggleStep(value, action === 'complete' ? 'done' : 'pending');
    return;
  }
  if (target && action === 'fields') {
    if (target.status === 'na') return;
    if (sessionView.current !== value) sessionView.noteKey = null;
    sessionView.returnTo = fromSummary && step?.key !== value ? step?.key : null;
    sessionView.editor = value;
    sessionView.current = value;
    if (target.status !== 'pending') sessionView.pendingOnly = false;
    sessionView.pane = 'checklist';
    refreshUI();
    revealCurrentStep();
    const editor = document.querySelector('.ops-direct .ops-data-form');
    if (editor) {
      const row = editor.closest('.ops-quick-row');
      const pane = row.closest('.ops-checklist-rows');
      const fits = row.offsetHeight + 60 <= pane.clientHeight;
      row.scrollIntoView({ block: fits ? 'nearest' : 'start', inline: 'nearest' });
    }
    const fields = [...document.querySelectorAll('.ops-data-form input:enabled')];
    const focus = fields.find(el => el.dataset.owner === value && (!field || el.dataset.opsField === field)) || fields[0];
    focus?.focus({ preventScroll: true });
    if (focus) focus.scrollIntoView({ block: 'nearest' });
    return;
  }
  if (target && (action === 'cancel-fields' || action === 'back-list')) {
    if (action === 'cancel-fields') {
      const group = sessionView.mode === 'list' && isParentStep(target) && dataGroup(session.steps, target);
      for (const item of group?.items || [target]) sessionView.drafts.delete(item.key);
    }
    sessionView.editor = null;
    sessionView.current = sessionView.returnTo || target.key;
    if (sessionView.current !== target.key) sessionView.noteKey = null;
    sessionView.returnTo = null;
    refreshUI();
    revealCurrentStep(true);
    return;
  }
  if (action === 'locate') {
    if (sessionView.editor && sessionView.pane === 'checklist') {
      const field = [...document.querySelectorAll('.ops-group-form input:enabled')].find(el => el.dataset.owner === value);
      if (field) { field.focus(); return; }
    }
    action = 'open-item';
  }
  if (action === 'linked-pdf') {
    const linked = getProtocol(session.linkedId || step?.redirectTo);
    if (linked) openOpsDocument(linked);
    return;
  }
  if (action === 'use-linked') {
    const linked = getProtocol(session.steps.find(item => item.redirectTo)?.redirectTo);
    if (!linked) return;
    if (!session.linkedId) {
      session.linkedId = linked.id;
      session.steps.push(...flattenProtocol(linked));
      saveToStorage();
    }
    const items = session.steps.filter(item => item.protocolId === linked.id);
    sessionView.editor = null;
    handleSessionView('open-item', (items.find(item => item.status === 'pending') || items[0]).key);
    return;
  }
  if (action === 'context') {
    const visible = !sessionView.pendingOnly || step?.status === 'pending';
    showProtocolContext((visible && getProtocol(step?.protocolId)) || session.protocol);
    return;
  }
  if (action === 'review') {
    finishSession();
    return;
  }
  if (action === 'mode') {
    if (sessionView.mode === value) return;
    sessionView.editor = null;
    sessionView.returnTo = null;
    sessionView.mode = value;
    sessionView.pane = 'checklist';
    sessionView.pendingOnly = false;
  } else if (action === 'pane') {
    if (sessionView.pane === value) {
      if (value === 'checklist' && sessionView.mode === 'list' && sessionView.editor) {
        handleSessionView('back-list', sessionView.editor);
      }
      return;
    }
    sessionView.pane = value;
  } else if (action === 'filter') {
    sessionView.editor = null;
    sessionView.noteKey = null;
    sessionView.returnTo = null;
    sessionView.pendingOnly = !sessionView.pendingOnly;
  } else if (action === 'pick' || action === 'open-item') {
    if (action === 'pick' && step?.key === value) { revealSheet(document.getElementById(FS_ID)); return; }
    sessionView.editor = null;
    sessionView.noteKey = null;
    sessionView.returnTo = null;
    sessionView.current = value;
    if (action === 'open-item') {
      sessionView.pendingOnly = false;
      sessionView.pane = 'checklist';
    }
  } else if (action === 'move') {
    const adjacent = session.steps[session.steps.indexOf(step) + Number(value)];
    if (adjacent) {
      sessionView.noteKey = null;
      sessionView.returnTo = null;
      sessionView.current = adjacent.key;
    }
  }
  refreshUI();
  if (sessionView.current !== step?.key || action === 'mode' || action === 'open-item' || action === 'filter') {
    revealCurrentStep(action === 'open-item');
  } else if (action === 'pane' && value === 'checklist') {
    revealCurrentStep(false, false);
  }
}

function revealCurrentStep(moveFocus = false, resetDetail = true) {
  const root = document.getElementById(FS_ID);
  if (!root) return;
  revealSheet(root);
  if (resetDetail) root.querySelector('.ops-action-scroll')?.scrollTo(0, 0);
  const row = [...root.querySelectorAll('[data-ops-ui="pick"]')].find((item) =>
    item.dataset.value === sessionView.current && item.getClientRects().length);
  row?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  if (moveFocus) row?.focus({ preventScroll: true });
}


function renderInput(s, label, i, draft, span) {
  const medical = isPrivate(s);
  const inactive = Boolean(span && s.status === 'na');
  const value = draft[label] || '';
  if (medical && label === 'Sexo' && ['', 'Feminino', 'Masculino', 'F', 'M'].includes(value)) {
    return `<div class="ops-datum"><span>Sexo</span><div class="ops-sex" role="group" aria-label="Sexo">
      ${['Feminino', 'Masculino'].map(option => `<button type="button" data-sex="${option}" aria-label="${option}"
        aria-pressed="${value === option || value === option[0]}" data-focus-key="sex-${option}">
        <span>${option}</span><b>${option[0]}</b></button>`).join('')}
    </div></div>`;
  }
  const suffix = medical && label === 'Idade' ? 'anos' : label === 'Pouso estimado' ? 'UTC' : '';
  const hint = suffix === 'UTC' ? 'hh:mm' : medical && !i ? 'Nome informado' : '';
  return `<label class="ops-datum" ${span ? `style="--span:${span}"` : ''}><span>${escapeHTML(label)}${inactive ? ' · N/A' : ''}</span>
    <span class="ops-datum-box"><input type="text" data-owner="${escapeAttr(s.key)}" ${inactive ? 'disabled' : ''} data-ops-field="${escapeAttr(label)}"
      data-focus-key="field-${escapeAttr(s.key)}-${i}" maxlength="180" autocomplete="off" spellcheck="false"
      ${suffix === 'anos' ? 'inputmode="numeric"' : ''} placeholder="${hint}" value="${escapeAttr(value)}">
      ${suffix ? `<span>${suffix}</span>` : ''}</span>
  </label>`;
}


function renderGroupForm(group) {
  const target = group.parent;
  let i = 0;
  const inputs = group.items.map(item => {
    const draft = sessionView.drafts.get(item.key) || item.values;
    return fieldLabels(item).map((label, index) =>
      renderInput(item, label, index, draft, group.spans[i++])).join('');
  }).join('');
  const hasCopy = copyGroupValues(session.steps, group, new Map(sessionView.drafts)) > 0;
  const key = escapeHTML(target.key.toUpperCase());
  const hint = 'Salvar mantém as marcações do checklist.';
  return `<form class="ops-data-form ops-group-form" data-form-key="${escapeAttr(target.key)}" data-group-key="${escapeAttr(group.parent.key)}" aria-label="Dados do item ${key}">
    ${hasCopy ? `<button type="button" class="ops-quick-btn ops-quick-line ops-copy-data" data-copy-values>${ICONS.clipboard} Usar dados já salvos</button>` : ''}
    <div class="ops-data-grid ops-group-grid">${inputs}</div>
    <small class="ops-tab-hint" role="status">${hint}</small>
    <div class="ops-form-actions">
      <button type="submit" class="ops-quick-btn ops-step-btn-done" value="save">${ICONS.check} Salvar dados</button>
      ${actionButton('cancel-fields', target, 'Cancelar', 'ops-quick-line', 'Descartar as alterações do formulário')}
    </div>
  </form>`;
}

function bindGroupForm(form, target) {
  const group = dataGroup(session.steps, target);
  const drafts = sessionView.drafts;
  const inputs = [...form.querySelectorAll('input[data-ops-field]:enabled')];
  const members = new Map(group.items.map(item => [item.key, item]));
  const submit = form.querySelector('[type="submit"]');
  const status = form.querySelector('[role="status"]');
  const hint = status.textContent;
  const root = document.getElementById(FS_ID);
  const copy = form.querySelector('[data-copy-values]');
  function update() {
    const changed = inputs.some(input => {
      const item = members.get(input.dataset.owner);
      return input.value !== (item.values[input.dataset.opsField] || '');
    });
    for (const button of form.querySelectorAll('[value="save"]')) button.disabled = !changed;
  }
  function setDraft(input) {
    const item = members.get(input.dataset.owner);
    const draft = drafts.get(item.key) || { ...item.values };
    draft[input.dataset.opsField] = input.value;
    drafts.set(item.key, draft);
    status.textContent = hint;
    if (copy) copy.disabled = !copyGroupValues(session.steps, group, new Map(drafts));
    update();
  }
  inputs.forEach((input, index) => {
    input.addEventListener('input', () => setDraft(input));
    input.addEventListener('focus', () => {
      const item = members.get(input.dataset.owner);
      const detail = root.querySelector('.ops-paper-text');
      if (detail) detail.innerHTML = itemDetail(item);
      root.querySelectorAll('.ops-paper .ops-sheet-hit').forEach(mark => {
        if (mark.dataset.value === item.key) mark.setAttribute('aria-current', 'step');
        else mark.removeAttribute('aria-current');
      });
      revealSheet(root);
    });
    input.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || event.isComposing) return;
      event.preventDefault();
      (inputs[index + 1] || submit).focus();
    });
  });
  copy?.addEventListener('click', () => {
    const count = copyGroupValues(session.steps, group, drafts);
    for (const input of inputs) {
      const value = drafts.get(input.dataset.owner)?.[input.dataset.opsField];
      if (value !== undefined) input.value = value;
    }
    status.textContent = `${count === 1 ? '1 campo preenchido' : count + ' campos preenchidos'}. Confira antes de salvar.`;
    copy.disabled = true;
    update();
  });
  form.closest('.ops-quick-row').querySelector('[data-clear-fields]').addEventListener('click', () => {
    for (const input of inputs) {
      const item = members.get(input.dataset.owner);
      const draft = drafts.get(item.key) || { ...item.values };
      draft[input.dataset.opsField] = '';
      drafts.set(item.key, draft);
      input.value = '';
    }
    if (copy) copy.disabled = !copyGroupValues(session.steps, group, new Map(drafts));
    status.textContent = hint;
    update();
    inputs[0]?.focus();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!event.submitter || event.submitter.disabled) return;
    commitGroup(group, drafts, Date.now());
    sessionView.editor = null;
    saveToStorage();
    const previous = group.items.find(item => item.key === sessionView.returnTo);
    sessionView.current = previous?.key || target.key;
    sessionView.returnTo = null;
    refreshUI();
    revealCurrentStep(true);
    if (sessionView.current === group.parent.key) {
      document.querySelector('.ops-direct .is-selected')?.scrollIntoView({ block: 'start', inline: 'nearest' });
    }
  });
  update();
}


function renderDataForm(s) {
  const medical = isPrivate(s);
  const draft = sessionView.drafts.get(s.key) || { ...s.values };
  sessionView.drafts.set(s.key, draft);
  const labels = fieldLabels(s);
  const fields = labels.map((label, i) => renderInput(s, label, i, draft)).join('');
  const pending = s.status === 'pending';
  const list = sessionView.mode === 'list';
  const key = escapeAttr(s.key);
  return `<form class="ops-data-form" data-form-key="${key}" aria-label="Dados do item ${key.toUpperCase()}">
    ${list ? '' : `<header><h2>${ICONS.user} ${escapeHTML(itemTitle(s))}</h2>
      <button type="button" class="ops-quick-btn" data-clear-fields>Limpar</button>
    </header>`}
    <div class="ops-data-grid ${medical ? 'ops-person' : 'ops-single-fields'}">${fields}</div>
    ${medical ? '<small class="ops-tab-hint">Os dados do passageiro ficam só nesta aba e fora do TXT.</small>' : ''}
    <div class="ops-form-actions">
      <button type="submit" value="${pending ? 'complete' : 'save'}" class="ops-quick-btn ops-step-btn-done">${ICONS.check} ${pending ? 'Salvar e concluir ' + key.toUpperCase() : 'Salvar dados'}</button>
      ${pending ? '<button type="submit" value="save" class="ops-quick-btn ops-quick-line">Só salvar</button>' : ''}
      ${actionButton('cancel-fields', s, list ? 'Cancelar' : 'Reverter', 'ops-quick-line', 'Descartar as alterações deste item')}
    </div>
    ${list ? '' : `<footer>${noteButton(s)}
      ${pending ? actionButton('na', s, 'N/A', 'ops-step-btn-na', 'Marcar como não aplicável') :
        actionButton('reopen', s, ICONS.rotateCcw + ' Desfazer', 'ops-step-btn-undo', 'Reabrir o item')}
    </footer>`}
  </form>`;
}

function bindForm(form) {
  if (!form) return;
  const s = session.steps.find(item => item.key === form.dataset.formKey);
  if (form.dataset.groupKey) return bindGroupForm(form, s);
  const draft = sessionView.drafts.get(s.key);
  const inputs = [...form.querySelectorAll('[data-ops-field]')];
  const choices = form.querySelectorAll('[data-sex]');
  const submit = form.querySelector('[type="submit"]');
  function update() {
    choices.forEach(b => b.setAttribute('aria-pressed', String(draft.Sexo === b.dataset.sex || draft.Sexo === b.dataset.sex[0])));
    form.querySelector('[value="save"]').disabled = !hasDataDraft(s);
  }
  for (const button of choices) button.addEventListener('click', () => {
    draft.Sexo = button.getAttribute('aria-pressed') === 'true' ? '' : button.dataset.sex;
    update();
  });
  inputs.forEach((input, index) => {
    input.addEventListener('input', () => { draft[input.dataset.opsField] = input.value; update(); });
    input.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || event.isComposing) return;
      event.preventDefault();
      (inputs[index + 1] || submit).focus();
    });
  });
  (form.closest('.ops-quick-row') || form).querySelector('[data-clear-fields]').addEventListener('click', () => {
    for (const key of fieldLabels(s)) draft[key] = '';
    for (const input of inputs) input.value = '';
    update();
    inputs[0]?.focus();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!event.submitter || event.submitter.disabled) return;
    saveDraft(s);
    sessionView.editor = null;
    if (event.submitter.value === 'complete' && s.status === 'pending') toggleStep(s.key, 'done');
    else {
      saveToStorage();
      if (sessionView.returnTo) {
        sessionView.current = sessionView.returnTo;
        sessionView.noteKey = null;
      }
      refreshUI();
      revealCurrentStep();
    }
    sessionView.returnTo = null;
  });
  update();
}

function saveDraft(s) {
  const draft = sessionView.drafts.get(s.key);
  if (!draft) return;
  if (!hasDataDraft(s)) {
    sessionView.drafts.delete(s.key);
    return;
  }
  s.values = { ...draft };
  sessionView.drafts.delete(s.key);
  if (isPrivate(s)) saveMedicalTab(s);
  else s.valuesAt = Date.now();
}


function hasDataDraft(item) {
  const draft = sessionView.drafts.get(item.key);
  return !!draft && fieldLabels(item).some(label => (draft[label] || '') !== (item.values[label] || ''));
}

function hasNoteDraft(item) {
  return !!sessionView.notes.get(item.key)?.trim();
}

function renderInlineNote(step) {
  const draft = sessionView.notes.get(step.key) || '';
  return `<div class="ops-inline-note">
    ${step.notes.map((note, i) => `<div class="ops-step-note">
      <time>${fmtHHMMSS(note.ts)}</time><span class="ops-step-note-text">${escapeHTML(note.text)}</span>
      <button type="button" class="ops-quick-btn" data-note-idx="${i}" aria-label="Remover anotação">${ICONS.trash}</button>
    </div>`).join('')}
    <form class="ops-step-note-form" data-note-key="${escapeAttr(step.key)}">
      <input type="text" id="ops-step-note-input" data-focus-key="note-${escapeAttr(step.key)}"
        aria-label="Anotação do item ${escapeAttr(step.key)}" placeholder="Anotar no item ${escapeAttr(step.key.toUpperCase())}…"
        maxlength="240" autocomplete="off" value="${escapeAttr(draft)}">
      <button type="submit" class="ops-step-note-save ops-quick-btn" ${draft.trim() ? '' : 'disabled'}>${ICONS.check} Salvar</button>
      ${actionButton('cancel-note', step, 'Cancelar', 'ops-quick-line', 'Descartar o texto em edição')}
      <small>As anotações entram no registro e no TXT.</small>
    </form>
  </div>`;
}

function bindInlineNote(form) {
  if (!form) return;
  const step = session.steps.find(s => s.key === form.dataset.noteKey);
  const input = form.querySelector('input');
  const save = form.querySelector('[type="submit"]');
  input.addEventListener('input', () => {
    save.disabled = !input.value.trim();
    sessionView.notes.set(step.key, input.value);
  });
  input.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      handleSessionView('cancel-note', step.key);
    }
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    step.notes.push({ text, ts: Date.now() });
    sessionView.notes.delete(step.key);
    sessionView.noteKey = null;
    saveToStorage();
    refreshUI();
    revealCurrentStep(true, false);
  });
  form.parentElement.querySelectorAll('[data-note-idx]').forEach(button => {
    button.addEventListener('click', () => {
      if (!window.confirm('Remover esta anotação?')) return;
      step.notes.splice(Number(button.dataset.noteIdx), 1);
      saveToStorage();
      refreshUI();
      document.getElementById('ops-step-note-input')?.focus();
    });
  });
}

function renderStepEditor(s) {
  const group = isParentStep(s) && dataGroup(session.steps, s);
  return group ? renderGroupForm(group) : renderDataForm(s);
}

function renderRelay(step) {
  if (step.protocolId !== 'app-emerg-medica' || !['b', 'b.i'].includes(step.key)) return '';
  const data = fieldEntries(session.steps.find(item => item.key === 'a'));
  return `<div class="ops-relay">
    <div class="ops-relay-head">
      ${data.length ? '<strong>Dados do item A</strong>' : ''}
      <button type="button" data-ops-ui="fields" data-value="a">${ICONS.pencil} ${data.length ? 'Editar dados' : 'Preencher dados do item A'}</button>
    </div>
    ${data.length ? `<dl class="${data.length === 7 ? 'ops-relay-full' : ''}">${data.map(([k, v]) =>
      `<div><dt>${escapeHTML(k)}</dt><dd>${escapeHTML(passengerValue(k, v))}</dd></div>`).join('')}</dl>` : ''}
  </div>`;
}

function renderContactButtons(step) {
  if (!step.contacts.length || relayContact(step)) return '';
  const label = 'Registrar contato';
  return `<div class="ops-step-contacts">
    <span class="ops-contacts-label">${label}</span>
    ${step.contacts.map(tag => {
      const rec = step.contactedWith.find(entry => entry.tag === tag);
      return `<button type="button" class="ops-step-contact ${rec ? 'recorded' : ''}" data-contact="${escapeAttr(tag)}"
        data-focus-key="contact-${escapeAttr(step.key)}-${escapeAttr(tag)}" aria-pressed="${Boolean(rec)}"
        title="${rec ? 'Desfazer registro de contato' : 'Registrar contato com horário UTC'}" ${step.status === 'na' ? 'disabled' : ''}>
        ${rec ? ICONS.check : ICONS.phone} <span>${escapeHTML(tag)}</span>${rec ? `<small>${fmtHHMMSS(rec.when)}</small>` : ''}
      </button>`;
    }).join('')}
  </div>`;
}

function renderLinkedActions(step) {
  const linked = getProtocol(step.redirectTo);
  if (!linked) return '';
  return `<div class="ops-linked">
    <strong>7.1.1 · ${escapeHTML(linked.title)}</strong>
    <div><button type="button" data-ops-ui="use-linked">${ICONS.list} ${session.linkedId ? 'Retomar checklist' : 'Usar checklist nesta sessão'}</button>
    <button type="button" data-ops-ui="linked-pdf">${ICONS.pdf} Ver ficha PDF</button></div>
  </div>`;
}


function actionButton(action, step, label, cls, title) {
  const key = escapeAttr(step.key);
  return `<button type="button" class="ops-quick-btn ${cls}" data-ops-ui="${action}"
    data-focus-key="${action}-${key}" data-value="${key}" title="${escapeAttr(title)}">${label}</button>`;
}

function noteButton(s) {
  const count = s.notes.length;
  const label = sessionView.noteKey === s.key ? 'Fechar' : hasNoteDraft(s) ? 'Rascunho' : count ? `Notas (${count})` : 'Anotar';
  return actionButton('notes', s, ICONS.pencil + `<span>${label}</span>`,
    `ops-opt-note${count || hasNoteDraft(s) ? ' has-notes' : ''}`, `Anotações do item ${s.key.toUpperCase()}`);
}

function itemControls(s, focus = false) {
  const notes = noteButton(s);
  if (isParentStep(s)) {
    const children = getChildren(s.key);
    const next = children.find(c => c.status === 'pending');
    const hasForm = !focus && dataGroup(session.steps, s);
    const count = children.filter(c => c.status !== 'pending').length;
    return `${notes}<span class="ops-step-progress">${count} de ${children.length} subitens</span>
      ${next && !hasForm ? actionButton('open-item', next, `Ir a ${escapeHTML(next.key.toUpperCase())} ${ICONS.right}`, 'ops-quick-line', 'Ir ao próximo subitem') : ''}`;
  }
  if (s.status !== 'pending') {
    return notes + actionButton('reopen', s, ICONS.rotateCcw + ' Desfazer', 'ops-step-btn-undo', 'Desfazer a marcação deste item');
  }
  if (!focus && hasDataDraft(s)) return notes;
  const tag = relayContact(s);
  const label = tag ? `${ICONS.phone} Confirmar ${escapeHTML(tag)}` : `${ICONS.check} Concluir`;
  const main = actionButton('complete', s, label, 'ops-step-btn-done',
    tag ? `Registrar contato com ${tag} e concluir o item ${s.key.toUpperCase()}` : `Concluir o item ${s.key.toUpperCase()}`);
  const na = actionButton('na', s, 'N/A', 'ops-step-btn-na', 'Marcar como não aplicável');
  return focus ? main + notes + na : notes + na + main;
}

function renderQuickRow(s, selected, summary) {
  const current = selected === s;
  const key = escapeAttr(s.key);
  const title = escapeHTML(itemTitle(s));
  const editing = current && sessionView.editor === s.key;
  const showFields = fieldLabels(s).length > 0 && s.status !== 'na';
  const noting = current && sessionView.noteKey === s.key;
  const lastNote = s.notes.at(-1);
  const summarized = summary && (summary.parent === s || summary.items.includes(s));
  const group = isParentStep(s) && dataGroup(session.steps, s);
  const status = s.status === 'pending' ? '' : `<span class="ops-quick-stamp">${s.status === 'done' ? ICONS.check + ' Concluído' : 'N/A'} · ${fmtHHMMSS(s.completedAt)}</span>`;
  const values = !isPrivate(s) ? fieldEntries(s) : [];
  const label = hasDataDraft(s) ? 'Retomar' : fieldEntries(s).length ? 'Editar' : isPrivate(s) ? 'Preencher' : 'Dados';
  const info = s.contactedWith.find(entry => entry.tag === relayContact(s));
  return `<article class="ops-item-row ops-quick-row ${summarized ? 'has-summary' : ''} ${current ? 'is-selected' : ''} ${s.parent ? 'is-child' : ''}" data-step-key="${key}" data-status="${s.status}">
    <div class="ops-quick-top">
      <button type="button" class="ops-item-button" data-ops-ui="pick" data-value="${key}"
        data-focus-key="pick-${key}" ${current ? 'aria-current="step"' : ''}
        aria-label="Item ${key.toUpperCase()}. ${escapeAttr(s.text.replaceAll('**', ''))} ${stepStatus(s)}">
        ${renderStepTag(s)}<span class="ops-item-label">${title}${status}</span>
      </button>
      <div class="ops-quick-tools">
        ${editing ? '<button type="button" class="ops-quick-btn" data-clear-fields>Limpar</button>' : ''}
        ${group && !editing ? groupButton(group, 'ops-row-form') : ''}
        ${showFields && !editing ? actionButton('fields', s, ICONS.clipboard + ' ' + label, 'ops-quick-line ops-edit-inline', 'Editar dados de ' + s.key.toUpperCase()) : ''}
        ${editing && !group ? noteButton(s) : itemControls(s)}
      </div>
    </div>
    ${noting ? renderInlineNote(s) : lastNote ? `<p class="ops-row-note">${ICONS.pencil} ${escapeHTML(lastNote.text)}</p>` : ''}
    ${editing ? renderStepEditor(s) : ''}
    ${!editing && values.length && s.status !== 'na' ? `<div class="ops-field-preview">${values.map(([label, value]) => `<span>${values.length > 1 ? escapeHTML(label) + ' · ' : ''}<b>${escapeHTML(passengerValue(label, value))}</b></span>`).join('')}</div>` : ''}
    ${info && s.status === 'pending' ? `<p class="ops-old-contact">Contato registrado · ${escapeHTML(info.tag)} ${fmtHHMMSS(info.when)}</p>` : ''}
    ${s.status === 'na' && s.naReason ? `<p class="ops-step-na-reason">${escapeHTML(s.naReason)}</p>` : ''}
    ${sourceWarning(s)}${renderContactButtons(s)}${renderLinkedActions(s)}
  </article>`;
}

function passengerValue(label, raw) {
  const value = raw?.trim();
  if (!value) return '—';
  if (label === 'Idade' && /^\d{1,3}$/.test(value)) return value + (Number(value) === 1 ? ' ano' : ' anos');
  if (label === 'Pouso estimado' && /^\d{1,2}:?\d{2}$/.test(value)) return value + ' UTC';
  return value;
}

function renderPassengerSummary(s) {
  return `<section class="ops-passenger ops-session-panel">
    <header><h2>${ICONS.user} Dados do passageiro</h2>
      ${actionButton('fields', s, ICONS.pencil + ' Editar dados', 'ops-edit-data', 'Editar dados do passageiro')}</header>
    <dl>${fieldLabels(s).map(label => `<div><dt>${escapeHTML(label)}</dt><dd>${escapeHTML(passengerValue(label, s.values[label]))}</dd></div>`).join('')}</dl>
  </section>`;
}


function itemDetail(s) {
  const protocol = getProtocol(s.protocolId);
  return `<h3>${escapeHTML(s.key.toUpperCase())} · ${escapeHTML(itemTitle(s))}</h3>
    <p>${fmtText(s.text)}</p>
    ${s.key === '1' && protocol.note ? `<p><strong>Nota</strong> ${fmtText(protocol.note)}</p>` : ''}`;
}

function groupButton(group, location) {
  if (!group) return '';
  const saved = group.items.some(s => fieldEntries(s).length);
  const draft = group.items.some(hasDataDraft);
  const title = draft ? 'Retomar edição' : saved ? 'Editar dados' : 'Preencher dados';
  return actionButton('fields', group.parent, ICONS.pencil + ' ' + title,
    'ops-edit-data ops-group-open ' + location, title + ' · ' + group.title);
}

function renderGroupSummary(group) {
  const values = group.items.filter(s => s.status !== 'na')
    .flatMap(item => fieldEntries(item).map(([label, value]) => ({ item, label, value })));
  if (!values.length) return '';
  return `<section class="ops-passenger ops-session-panel ops-saved-data">
    <header><h2>${ICONS.clipboard} ${escapeHTML(group.title)}</h2>
      ${groupButton(group, 'ops-summary-link')}</header>
    <dl>${values.map(({item, label, value}) => `<div><dt>${escapeHTML(label)}</dt>
      <dd><button type="button" data-ops-ui="fields" data-value="${escapeAttr(item.key)}"
        data-field="${escapeAttr(label)}" aria-label="Editar ${escapeAttr(label)} · ${escapeAttr(value)}">${escapeHTML(passengerValue(label, value))}</button></dd></div>`).join('')}</dl>
  </section>`;
}

function renderReferenceDetails(selected, group, editing) {
  if (!selected) return '';
  if (group && !editing) {
    const summary = renderGroupSummary(group);
    if (summary) return summary;
  }
  return `<section class="ops-paper-text ops-session-panel">${itemDetail(selected)}</section>`;
}

function renderSplitBoard(selected, visible) {
  const protocol = getProtocol(selected?.protocolId) || session.protocol;
  const medical = session.steps.find(isPrivate);
  const editing = selected && sessionView.editor === selected.key;
  const activeGroup = dataGroup(session.steps, selected);
  const summary = activeGroup?.items.some(item => item.status !== 'na' && fieldEntries(item).length) && activeGroup;
  const start = visible.find(s => s.protocolId === session.linkedId);
  const linked = protocol.id === session.linkedId;
  const record = sessionView.pane === 'record';
  let right;
  if (record) right = renderSessionLedger();
  else {
    const rows = visible.map(s => {
      const heading = s === start ? `<h3 class="ops-linked-heading">7.1.1 · ${escapeHTML(getProtocol(s.protocolId).title)}</h3>` : '';
      return heading + renderQuickRow(s, selected, summary);
    }).join('');
    right = `<section class="ops-session-panel ops-checklist-panel ops-direct ${medical ? 'ops-direct-medical' : ''}">
      <header class="ops-session-panelhead">
        <h2>${ICONS.list} Checklist</h2>${renderSessionProgress()}
        <button type="button" class="ops-session-filter" data-ops-ui="filter" data-focus-key="filter" aria-pressed="${sessionView.pendingOnly}" title="Mostrar apenas itens pendentes">${ICONS.filter} Pendentes</button>
      </header>
      <div class="ops-checklist-rows" data-ops-scroll="checklist">${rows || '<div class="ops-session-empty">Nenhum item pendente.<button type="button" data-ops-ui="filter">Ver todos os itens</button></div>'}</div>
      ${medical ? `<footer>${ICONS.phone} Confirmar o contato também conclui o item.</footer>` : ''}
    </section>`;
  }
  return `<div class="ops-reference-col">
    <section class="ops-session-panel ops-paper">
      <header class="ops-session-panelhead"><h2>${ICONS.pdf} ${linked ? 'Ficha 7.1.1' : 'Ficha original'}</h2>
        <button type="button" data-ops-ui="enlarge" class="ops-quick-btn ops-quick-line">${ICONS.expand} Ampliar</button>
      </header>
      <div class="ops-paper-pages" data-ops-scroll="paper-${protocol.id}" role="region" aria-label="Páginas da ficha" tabindex="0">
        ${sheetPages(protocol, selected)}
      </div>
      <div class="ops-paper-source">${escapeHTML(protocol.source)}</div>
    </section>
    ${medical && !editing && fieldEntries(medical).length
      ? renderPassengerSummary(medical)
      : renderReferenceDetails(selected, activeGroup, editing)}
  </div>${right}`;
}

// The local Annex 6 extract and the existing transcription differ here.
function sourceWarning(s) {
  return s.protocolId === 'avsec-anexo-6' && s.key === '4.APP'
    ? '<p class="ops-source-alert">A lista de contatos difere da ficha original neste item. Confira o PDF.</p>' : '';
}

function renderStepCard(s) {
  const stamp = s.completedAt ? `<span class="ops-step-stamp">${fmtHHMMSS(s.completedAt)}</span>` : '';
  return `<div class="ops-step-detail" data-step-key="${escapeAttr(s.key)}">
    ${sourceWarning(s)}<p class="ops-focus-instruction">${fmtText(s.text)}</p>
    ${renderLinkedActions(s)}
    ${s.status !== 'na' && fieldLabels(s).length ? renderDataForm(s) : ''}
    ${sessionView.noteKey === s.key ? renderInlineNote(s) : ''}
    ${renderRelay(s)}
    ${renderContactButtons(s)}
    ${s.status === 'na' && s.naReason ? `<div class="ops-step-na-reason">N/A · ${escapeHTML(s.naReason)}</div>` : ''}
    ${s.status !== 'na' && fieldLabels(s).length ? '' : `<div class="ops-step-actions">${stamp}${itemControls(s, true)}</div>`}
  </div>`;
}

function refreshAfterMark(step) {
  if (sessionView.current === step.key) {
    sessionView.editor = null;
    sessionView.noteKey = null;
    sessionView.returnTo = null;
  }
  const shouldAdvance = step.status !== 'pending' && sessionView.current === step.key;
  const index = session.steps.indexOf(step);
  const next = shouldAdvance && (session.steps.slice(index + 1).find((item) => item.status === 'pending') ||
    session.steps.find((item) => item.status === 'pending'));
  if (next) {
    sessionView.current = next.key;
  }
  refreshUI();
  if (next || step.key === sessionView.current) revealCurrentStep();
}

function toggleStep(key, newStatus) {
  const s = session.steps.find((x) => x.key === key);
  if (!s) return;
  if (newStatus === 'pending') {
    reopenStep(s);
  } else {
    // Closing an item never silently commits hidden edits.
    if (hasDataDraft(s)) return handleSessionView('fields', s.key);
    if (relayContact(s)) {
      if (!confirmRelay(s, Date.now())) return;
    } else {
      s.status = newStatus;
      s.completedAt = Date.now();
      s.naReason = '';
    }
  }
  updateParentStatus(s.parent);
  saveToStorage();
  refreshAfterMark(s);
}

function promptNa(key) {
  const reason = window.prompt('Motivo para marcar como Não Aplicável (opcional):', '');
  if (reason === null) return;
  const s = session.steps.find((x) => x.key === key);
  if (!s) return;
  sessionView.drafts.delete(s.key);
  s.status = 'na';
  s.naReason = reason || '';
  s.completedAt = Date.now();
  updateParentStatus(s.parent);
  saveToStorage();
  refreshAfterMark(s);
}

function recordContact(stepKey, tag) {
  const step = session.steps.find(item => item.key === stepKey);
  if (!step) return;
  toggleContact(step, tag, Date.now());
  saveToStorage();
  refreshUI();
}

function getChildren(parentKey) {
  return session.steps.filter((x) => x.parent === parentKey);
}

function updateParentStatus(parentKey) {
  if (!parentKey) return;
  const parent = session.steps.find((s) => s.key === parentKey);
  if (!parent || !isParentStep(parent)) return;
  const children = getChildren(parentKey);
  if (children.length === 0) return;
  const allDone = children.every((c) => c.status !== 'pending');
  if (allDone && parent.status === 'pending') {
    parent.status = 'done';
    parent.completedAt = Date.now();
  } else if (!allDone && parent.status === 'done') {
    parent.status = 'pending';
    parent.completedAt = null;
  }
  updateParentStatus(parent.parent);
}

function addEvent(text) {
  session.events.push({ ts: Date.now(), text });
  saveToStorage();
  refreshUI();
}

// === Anotações por passo ===
function removeEvent(idx) {
  if (!session.events[idx]) return;
  if (!confirm('Remover este acontecimento?')) return;
  session.events.splice(idx, 1);
  saveToStorage();
  refreshUI();
}

function refreshUI() {
  const el = document.getElementById(FS_ID);
  if (el && session) renderSessionScreen(el);
}

// ============================================================
// Cronômetro
// ============================================================
function startTicker() {
  stopTicker();
  tickTimer = setInterval(updateClock, 1000);
  updateClock();
}
function stopTicker() { if (tickTimer) { clearInterval(tickTimer); tickTimer = null; } }
function updateClock() {
  const el = document.getElementById('ops-clock-elapsed');
  if (!el || !session) return;
  const now = Date.now();
  const sec = Math.floor((now - session.startedAt) / 1000);
  el.textContent = fmtDuration(sec);
  const utc = document.getElementById('ops-clock-utc');
  if (utc) utc.textContent = fmtHHMMSS(now);
}

// ============================================================
// Finalizar e exportar
// ============================================================
function finishSession() {
  if (!session) return;
  const pending = session.steps.filter((s) => s.status === 'pending');
  showFinishModal(pending);
}

function showFinishModal(pending) {
  const old = document.getElementById('ops-finish-modal');
  if (old) old.remove();
  const modal = document.createElement('div');
  modal.id = 'ops-finish-modal';
  modal.className = 'ops-identify-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'ops-finish-title');
  const drafts = session.steps.filter(item => hasDataDraft(item) || hasNoteDraft(item));
  const list = pending.length === 0
    ? '<p class="ops-finish-allgood">✓ Todas as ações foram concluídas ou marcadas como Não Aplicáveis.</p>'
    : `<div class="ops-finish-pending">
         <div class="ops-finish-warn"><strong>${pending.length}</strong> ${pending.length === 1 ? 'ação pendente' : 'ações pendentes'}</div>
         <ul class="ops-finish-pending-list">
           ${pending.map((step) => `<li><button type="button" class="ops-finish-item" data-review-key="${escapeAttr(step.key)}"><span class="ops-finish-num">${escapeHTML(step.key.toUpperCase())}</span><span>${fmtText(step.text)}</span>${ICONS.right}</button></li>`).join('')}
         </ul>
       </div>`;
  modal.innerHTML = `
    <div class="ops-identify-card ops-color-${session.protocol.color}">
      <div class="ops-identify-header">
        <div class="ops-identify-icon">${ICONS.check}</div>
        <div>
          <h3 id="ops-finish-title">Revisar e encerrar</h3>
          <p>O registro vai ser exportado em <strong>.txt</strong> e a sessão será encerrada para começar uma nova.</p>
        </div>
      </div>
      ${drafts.length ? `<div class="ops-finish-drafts">Há rascunhos sem salvar. Se encerrar, eles serão descartados.
        ${drafts.map(item => `<button type="button" data-draft-key="${escapeAttr(item.key)}">Retomar ${escapeHTML(item.key.toUpperCase())}</button>`).join('')}
      </div>` : ''}
      ${list}
      <div class="ops-identify-actions">
        <button type="button" class="ops-identify-skip" id="ops-finish-cancel">Voltar</button>
        <button type="button" class="ops-finish-export-now" id="ops-finish-export">Exportar sem finalizar</button>
        <button type="button" class="ops-identify-confirm" id="ops-finish-confirm">${pending.length ? 'Finalizar mesmo assim' : 'Finalizar e exportar'}</button>
      </div>
    </div>`;
  document.body.appendChild(modal);
  const trigger = document.activeElement;
  const close = () => {
    modal.remove();
    trigger?.focus({ preventScroll: true });
  };
  modal.querySelector('#ops-finish-cancel').focus({ preventScroll: true });
  modal.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });
  modal.querySelectorAll('[data-draft-key]').forEach(button => {
    button.addEventListener('click', () => {
      close();
      const key = button.dataset.draftKey;
      const item = drafts.find(s => s.key === key);
      handleSessionView('open-item', key);
      handleSessionView(hasDataDraft(item) ? 'fields' : 'notes', key);
    });
  });
  modal.querySelectorAll('[data-review-key]').forEach((button) => {
    button.addEventListener('click', () => {
      close();
      handleSessionView('open-item', button.dataset.reviewKey);
    });
  });
  modal.querySelector('#ops-finish-cancel').addEventListener('click', close);
  modal.querySelector('#ops-finish-export').addEventListener('click', () => {
    exportSession();
    close();
  });
  modal.querySelector('#ops-finish-confirm').addEventListener('click', () => {
    session.finishedAt = Date.now();
    saveToStorage();
    exportSession();
    session = null;
    clearStoredSession();
    stopTicker();
    const btn = document.getElementById('btn-open-apoio');
    if (btn) btn.classList.remove('btn-apoio-active');
    close();
    openCatalogScreen();
  });
  modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
}

function cancelSession() {
  if (!session) return;
  if (!window.confirm('Cancelar este procedimento? Tudo que foi marcado será descartado e não dá pra desfazer.')) return;
  session = null;
  clearStoredSession();
  stopTicker();
  const btn = document.getElementById('btn-open-apoio');
  if (btn) btn.classList.remove('btn-apoio-active');
  openCatalogScreen();
}

function resetClock() {
  if (!session) return;
  if (!window.confirm('Reiniciar o cronômetro a partir de agora?\n\nOs horários já carimbados nas ações e nos acontecimentos serão mantidos (são horários reais UTC). Só o tempo "decorrido" zera.')) return;
  session.startedAt = Date.now();
  saveToStorage();
  updateClock();
  refreshUI();
}

function exportSession() {
  if (!session) return;
  const p = session.protocol;
  const lines = [];
  lines.push('═══════════════════════════════════════════════════════════');
  lines.push('  ATC TOOLS — APOIO OPERACIONAL — REGISTRO DE EVENTO');
  lines.push('═══════════════════════════════════════════════════════════');
  lines.push('');
  lines.push(`Protocolo:  ${p.title}`);
  if (p.subtitle) lines.push(`Subtítulo:  ${p.subtitle}`);
  lines.push(`Fonte:      ${p.source}`);
  if (p.version) lines.push(`Versão:     ${p.version}`);
  lines.push('');
  if (session.operator) lines.push(`Operador:   ${session.operator}`);
  if (session.position) lines.push(`Posição:    ${session.position}`);
  if (session.operator || session.position) lines.push('');
  lines.push(`Início:     ${fmtFullDate(session.startedAt)}`);
  if (session.finishedAt) {
    lines.push(`Fim:        ${fmtFullDate(session.finishedAt)}`);
    lines.push(`Duração:    ${fmtDuration(Math.floor((session.finishedAt - session.startedAt) / 1000))}`);
  }
  lines.push('');
  lines.push('─── AÇÕES ──────────────────────────────────────────────────');
  lines.push('');
  let source = p.id;
  for (const s of session.steps) {
    if (source !== s.protocolId) {
      source = s.protocolId;
      lines.push('', getProtocol(source).source, '');
    }
    const ind = '  '.repeat(s.depth);
    const mark = s.status === 'done' ? '[✓]' : s.status === 'na' ? '[⊘]' : '[ ]';
    const stamp = s.completedAt ? `  → ${fmtHHMMSS(s.completedAt)}` : '';
    lines.push(`${ind}${mark} ${s.n}. ${s.text}${stamp}`);
    if (s.contactedWith.length) {
      lines.push(`${ind}    Contatos: ${s.contactedWith.map((c) => `${c.tag} (${fmtHHMM(c.when)})`).join(', ')}`);
    }
    if (!isPrivate(s)) {
      for (const [label, value] of fieldEntries(s)) lines.push(`${ind}    ${label}: ${value}`);
    }
    if (s.naReason) lines.push(`${ind}    N/A: ${s.naReason}`);
    if (Array.isArray(s.notes) && s.notes.length) {
      for (const n of s.notes) {
        lines.push(`${ind}    Nota ${fmtHHMM(n.ts)} — ${n.text}`);
      }
    }
  }
  lines.push('');
  if (session.events.length) {
    lines.push('─── ACONTECIMENTOS REGISTRADOS ─────────────────────────────');
    lines.push('');
    for (const ev of session.events) {
      lines.push(`  ${fmtHHMMSS(ev.ts)}  ${ev.text}`);
    }
    lines.push('');
  }
  const done = session.steps.filter((s) => s.status === 'done').length;
  const na = session.steps.filter((s) => s.status === 'na').length;
  const pending = session.steps.filter((s) => s.status === 'pending').length;
  lines.push('─── RESUMO ─────────────────────────────────────────────────');
  lines.push(`Concluídas:    ${done}`);
  lines.push(`Não aplicáveis: ${na}`);
  lines.push(`Pendentes:     ${pending}`);
  lines.push(`Anotações:     ${session.events.length + session.steps.reduce((sum, s) => sum + s.notes.length, 0)}`);
  lines.push('');
  lines.push('Registro gerado pelo ATC Tools.');
  lines.push('═══════════════════════════════════════════════════════════');

  const txt = lines.join('\n');
  const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `apoio-${p.id}-${fmtFileDate(session.startedAt)}.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ============================================================
// Persistência
// ============================================================
function clearStoredSession() {
  sessionView = {};
  try { localStorage.removeItem(STORAGE_KEY); } catch {}
  try { sessionStorage.removeItem(MEDICAL_TAB_KEY); } catch {}
}

function saveMedicalTab(step) {
  try {
    sessionStorage.setItem(MEDICAL_TAB_KEY, JSON.stringify({ id: session.recordId, values: step.values }));
  } catch {
    const hint = document.querySelector('.ops-tab-hint');
    if (hint) hint.textContent = 'Os campos médicos serão apagados ao recarregar. Não entram no TXT.';
  }
}

function saveToStorage() {
  try { localStorage.setItem(STORAGE_KEY, serializeSession(session)); }
  catch { showToast('Não foi possível guardar esta sessão no navegador.', 'warning'); }
}

function loadFromStorage() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
    const fresh = getProtocol(parsed?.protocol?.id);
    if (!fresh || !Array.isArray(parsed.steps)) return;
    const steps = restoreSteps(fresh, parsed.steps, parsed.recordVersion !== 2);
    const linked = parsed.linkedId && steps.some(s => s.redirectTo === parsed.linkedId)
      ? getProtocol(parsed.linkedId) : null;
    if (linked) steps.push(...restoreSteps(linked, parsed.steps));
    session = {
      ...parsed, protocol: fresh, steps, recordVersion: 2, linkedId: linked?.id || '',
      recordId: parsed.recordId || parsed.startedAt, events: parsed.events || [],
    };
    const privateStep = steps.find(isPrivate);
    if (privateStep) {
      try {
        const tab = JSON.parse(sessionStorage.getItem(MEDICAL_TAB_KEY));
        if (tab?.id === session.recordId) {
          for (const key of fieldLabels(privateStep)) {
            if (typeof tab.values?.[key] === 'string') privateStep.values[key] = tab.values[key];
          }
        }
      } catch { /* Tab storage unavailable. Never fall back to persistent storage. */ }
    }
    recomputeAllParentStatuses();
    saveToStorage();
  } catch { /* Ignore corrupt sessions without replacing their contents. */ }
}

// ============================================================
// Helpers
// ============================================================
function pad2(n) { return String(n).padStart(2, '0'); }
function fmtHHMM(ts) { const d = new Date(ts); return `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}Z`; }
function fmtHHMMSS(ts) { const d = new Date(ts); return `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())}Z`; }
function fmtFullDate(ts) { const d = new Date(ts); return `${pad2(d.getUTCDate())}/${pad2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${fmtHHMMSS(ts)}`; }
function fmtFileDate(ts) { const d = new Date(ts); return `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}-${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}`; }
function fmtDuration(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return h > 0 ? `${pad2(h)}:${pad2(m)}:${pad2(s)}` : `${pad2(m)}:${pad2(s)}`;
}
function escapeHTML(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function escapeAttr(s) { return escapeHTML(s); }
// Formata texto do passo: escapa HTML e aplica **negrito** estilo Markdown.
// Mantém o texto integral do documento — só destaca visualmente.
function fmtText(s) {
  return escapeHTML(s).replace(/\*\*([^*]+?)\*\*/g, '<strong>$1</strong>');
}
