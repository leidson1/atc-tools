// Apoio Operacional — checklists interativos baseados nos documentos oficiais
// (CIRCEA 100-56 + MODELO APP PJ 2024/01). Texto fiel; UI guia o passo-a-passo.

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
// Step que está com input de anotação aberto (UI state, não persiste).
let editingNoteStepKey = null;
let sessionView = {};

function resetSessionView() {
  editingNoteStepKey = null;
  sessionView = {
    mode: 'list',
    pane: 'checklist',
    current: selectInitialStep()?.key,
    expanded: true,
    pendingOnly: false,
    contextOpen: Boolean(session.protocol.intro || session.protocol.note),
    eventDraft: '',
    noteDraft: '',
  };
}

// ============================================================
// Ícones SVG (Lucide-like)
// ============================================================
const I = (inner, size = 20) =>
  `<svg aria-hidden="true" focusable="false" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

const ICONS = {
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
  down:        I('<path d="m7 10 5 5 5-5"/>', 16),
  up:          I('<path d="m7 14 5-5 5 5"/>', 16),
  branch:      I('<path d="M5 3v8a3 3 0 0 0 3 3h11m-4-4 4 4-4 4"/>', 16),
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
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
    const btn = document.getElementById('btn-open-apoio');
    if (btn) btn.classList.remove('btn-apoio-active');
    openCatalogScreen();
  });
  el.querySelectorAll('[data-start]').forEach((b) => {
    b.addEventListener('click', () => startSession(b.dataset.start));
  });
  el.querySelectorAll('[data-pdf]').forEach((a) => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      openPdfRef(a.dataset.pdf, parseInt(a.dataset.page || '1', 10));
    });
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

// ============================================================
// PDF
// ============================================================
const PDF_BASE_ONLINE = 'https://leidson1.github.io/atc-tools/pdfs/';

function openPdfRef(file, page) {
  // Em produção, pdfs/<arquivo>#page=N abre na página específica nos navegadores que suportam.
  // O pacote offline é um HTML avulso: não existe pasta pdfs/ ao lado dele, e o caminho
  // relativo dava 404 numa aba em branco, sem explicação, no meio de um fluxo de emergência.
  // Aqui ele aponta para a cópia publicada e avisa que esse item depende de internet.
  const offline = window.location.protocol === 'file:';
  const url = `${offline ? PDF_BASE_ONLINE : 'pdfs/'}${file}#page=${page || 1}`;

  const win = window.open(url, '_blank');
  if (!win) {
    showToast('Permita pop-ups para abrir o PDF original.', 'warning');
    return;
  }
  if (offline) {
    showToast('O PDF original abre pela internet; os checklists funcionam offline.', 'info');
  }
}

// ============================================================
// Sessão ativa
// ============================================================
function flattenSteps(steps) {
  const out = [];
  const walk = (arr, depth, parent) => {
    for (const s of arr || []) {
      const key = parent ? `${parent}.${s.n}` : String(s.n);
      // CRÍTICO: preservar parent e hasChildren — usados pra distinguir
      // pais (sem botão Concluir, auto-conclui via filhos) de passos comuns.
      out.push({
        key,
        n: s.n,
        text: s.text,
        contacts: s.contacts || [],
        depth,
        parent: parent || '',
        hasChildren: !!(s.children && s.children.length),
      });
      if (s.children) walk(s.children, depth + 1, key);
    }
  };
  walk(steps, 0, '');
  return out.map((s) => ({
    ...s,
    status: 'pending',
    completedAt: null,
    contactedWith: [],
    note: '',
    naReason: '',
  }));
}

// Detecção defensiva de pai: vê dinamicamente se há filho no array atual,
// sem confiar apenas em hasChildren (que pode estar errado em sessões
// salvas em versões antigas). Sempre verdade quando há child.
function isParentStep(s) {
  if (!s || !session) return false;
  if (s.hasChildren) return true;
  return session.steps.some((x) => x.parent === s.key);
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
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
  }
  session = {
    protocol,
    startedAt: Date.now(),
    finishedAt: null,
    operator: '',
    position: '',
    identified: false,
    steps: flattenSteps(protocol.steps),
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
  startTicker();
  if (!session.identified) showIdentifyModal();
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
          <p>Tudo opcional — entra no registro exportado quando você finalizar. Pode <strong>Pular</strong> e preencher depois.</p>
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
        <button type="button" class="ops-identify-skip" id="ops-id-skip">Pular</button>
        <button type="button" class="ops-identify-confirm" id="ops-id-confirm">Confirmar</button>
      </div>
    </div>`;
  document.body.appendChild(modal);
  const finish = (save) => {
    if (save) {
      session.operator = modal.querySelector('#ops-id-name').value.trim();
      session.position = modal.querySelector('#ops-id-pos').value;
    }
    session.identified = true;
    saveToStorage();
    modal.remove();
    refreshUI();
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
  const oldScroll = Object.fromEntries([...el.querySelectorAll('[data-ops-scroll]')].map((region) =>
    [region.dataset.opsScroll, region.scrollTop]));
  const focused = el.contains(document.activeElement) ? document.activeElement : null;
  const focusKey = focused?.dataset.focusKey || (focused?.matches(':focus-visible') ? focused.id : '');
  const selection = focused?.matches('input[type="text"]')
    ? [focused.selectionStart, focused.selectionEnd]
    : null;
  const optionsOpen = el.querySelector('.ops-session-options')?.open;
  const group = catalog.groups.find((item) => item.protocols.includes(p.id));
  const pdf = p.pdf;
  const chosen = session.steps.find((step) => step.key === sessionView.current) || selectInitialStep();
  sessionView.current = chosen?.key;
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
          ${viewButton('mode', 'list', 'Lista', ICONS.list, sessionView.mode)}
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
              ${p.subtitle ? `<span>${escapeHTML(p.subtitle)}</span>` : ''}
              ${pdf ? `<button type="button" class="ops-session-source" id="ops-source" title="Abrir PDF original">${ICONS.pdf}<span>${escapeHTML(p.source || 'Ver PDF original')}</span></button>` : escapeHTML(p.source)}
            </div>
          </div>
        </div>
        <div class="ops-session-summary-actions">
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
        ${sessionView.mode === 'focus' && chosen ? renderFocusWorkspace(chosen) : renderListWorkspace(chosen)}
      </div>
      <nav class="ops-session-dock" aria-label="Seções">
        ${renderPaneButtons()}
        <button type="button" data-ops-ui="review" data-focus-key="review-mobile">${ICONS.flag} Revisar</button>
      </nav>
    </div>`;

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
    button.addEventListener('click', () => handleSessionView(button.dataset.opsUi, button.dataset.value));
  });
  el.querySelector('#ops-fs-back').addEventListener('click', openCatalogScreen);
  el.querySelector('#ops-cancel-btn').addEventListener('click', () => { options.open = false; cancelSession(); });
  el.querySelector('#ops-clock-reset').addEventListener('click', () => { options.open = false; resetClock(); });
  el.querySelector('#ops-operator-chip').addEventListener('click', () => { options.open = false; showIdentifyModal(); });
  el.querySelector('#ops-theme-toggle').addEventListener('click', () => {
    document.getElementById('btn-theme')?.click();
    refreshUI();
  });
  el.querySelector('#ops-source')?.addEventListener('click', () => openPdfRef(pdf.file, pdf.page));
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
  el.querySelectorAll('[data-step-key]').forEach((card) => {
    const key = card.dataset.stepKey;
    card.querySelector('.ops-step-btn-done')?.addEventListener('click', () => toggleStep(key, 'done'));
    card.querySelector('.ops-step-btn-undo')?.addEventListener('click', () => toggleStep(key, 'pending'));
    card.querySelector('.ops-step-btn-na')?.addEventListener('click', () => promptNa(key));
    card.querySelectorAll('.ops-step-contact').forEach((button) => {
      button.addEventListener('click', () => recordContact(key, button.dataset.contact));
    });
    card.querySelector('.ops-step-note-add')?.addEventListener('click', () => startNoteEdit(key));
    card.querySelector('.ops-step-note-save')?.addEventListener('click', () => saveNoteEdit(key));
    card.querySelector('.ops-step-note-cancel')?.addEventListener('click', cancelNoteEdit);
    const noteInput = card.querySelector('#ops-step-note-input');
    noteInput?.addEventListener('input', () => { sessionView.noteDraft = noteInput.value; });
    noteInput?.addEventListener('keydown', (event) => {
      if (event.isComposing) return;
      if (event.key === 'Enter') { event.preventDefault(); saveNoteEdit(key); }
      else if (event.key === 'Escape') { event.preventDefault(); cancelNoteEdit(); }
    });
    card.querySelectorAll('.ops-step-note-del').forEach((button) => {
      button.addEventListener('click', () => removeStepNote(key, Number(button.dataset.noteIdx)));
    });
  });
  el.querySelectorAll('.ops-event-del').forEach((button) => {
    button.addEventListener('click', () => removeEvent(Number(button.dataset.idx)));
  });

  el.querySelectorAll('[data-ops-scroll]').forEach((region) => {
    region.scrollTop = oldScroll[region.dataset.opsScroll] || 0;
  });

  if (focusKey) {
    const same = [...el.querySelectorAll('[data-focus-key], [id]')].find((element) =>
      (element.dataset.focusKey || element.id) === focusKey && element.getClientRects().length);
    const fallback = [...el.querySelectorAll('[data-ops-ui="pick"]')].find((element) =>
      element.dataset.value === chosen?.key && element.getClientRects().length);
    const target = same || fallback;
    target?.focus({ preventScroll: true });
    if (selection && target?.id === focused.id) target.setSelectionRange(...selection);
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
    <span><b>${done}</b> de ${session.steps.length}${na ? ` · ${na} N/A` : ''}</span>
  </div>`;
}

function renderProtocolContext() {
  const { intro, note } = session.protocol;
  if (!intro && !note) return '';
  return `<details class="ops-protocol-context"${sessionView.contextOpen ? ' open' : ''}>
    <summary data-ops-ui="context" data-focus-key="context">${ICONS.clipboard}<span>Orientações da ficha</span></summary>
    <div>${intro ? `<p>${fmtText(intro)}</p>` : ''}${note ? `<p><strong>Nota</strong> ${fmtText(note)}</p>` : ''}</div>
  </details>`;
}

function renderStepTag(step) {
  const label = step.key.toUpperCase();
  const mark = step.status === 'done' ? ICONS.check : step.status === 'na' ? ICONS.minus : escapeHTML(label);
  return `<span class="ops-item-tag ops-progress-${step.status}" aria-hidden="true">${mark}</span>`;
}

function renderItemButton(step, chosen, inList) {
  const active = step.key === chosen?.key;
  const label = step.key.toUpperCase();
  const stamp = step.completedAt ? fmtHHMMSS(step.completedAt) : '';
  const status = step.status === 'na' ? 'N/A' : step.status === 'done' ? 'Concluído' : 'Pendente';
  const notes = step.notes?.length ? ICONS.pencil : '';
  return `<button type="button" class="ops-item-button" data-ops-ui="pick" data-value="${escapeAttr(step.key)}"
      data-focus-key="pick-${escapeAttr(step.key)}" aria-label="Item ${escapeAttr(label)}. ${escapeAttr(step.text.replaceAll('**', ''))}. ${status}"
      ${inList ? `aria-expanded="${active && sessionView.expanded}"` : active ? 'aria-current="step"' : ''}>
    ${step.parent ? `<span class="ops-item-hook" aria-hidden="true">${ICONS.branch}</span>` : ''}
    ${renderStepTag(step)}
    <span class="ops-item-label">${fmtText(step.text)}</span>
    ${notes ? `<span class="ops-item-annotation" title="Contém anotação">${notes}</span>` : ''}
    ${stamp && inList ? `<span class="ops-item-time ops-progress-${step.status}">${step.status === 'na' ? 'N/A · ' : ''}${stamp}</span>` : ''}
    <span class="ops-item-chevron" aria-hidden="true">${inList ? (active && sessionView.expanded ? ICONS.up : ICONS.down) : ICONS.right}</span>
  </button>`;
}

function renderListWorkspace(chosen) {
  const visible = session.steps.filter((step) => !sessionView.pendingOnly || step.status === 'pending');
  const rows = visible.map((step) => {
    const active = step.key === chosen?.key && sessionView.expanded;
    return `<article class="ops-item-row ${active ? 'ops-item-active' : ''}${step.parent ? ' ops-item-child' : ''}" data-status="${step.status}">
      ${renderItemButton(step, chosen, true)}
      ${active ? renderStepCard(step) : ''}
    </article>`;
  }).join('');
  return `<section class="ops-session-panel ops-checklist-panel" aria-label="Checklist">
    <header class="ops-session-panelhead">
      <h2>Checklist</h2>${renderSessionProgress()}
      <button type="button" class="ops-session-filter" data-ops-ui="filter" data-focus-key="filter" aria-pressed="${sessionView.pendingOnly}" title="Mostrar apenas itens pendentes">${ICONS.filter}<span>Pendentes</span></button>
    </header>
    <div class="ops-checklist-rows" data-ops-scroll="checklist">
      ${renderProtocolContext()}
      ${rows || '<div class="ops-session-empty">Nenhum item pendente.<button type="button" data-ops-ui="filter">Ver todos os itens</button></div>'}
    </div>
  </section>${renderSessionLedger()}`;
}

function renderFocusWorkspace(step) {
  const index = session.steps.indexOf(step);
  const status = step.status === 'done' ? 'Concluído' : step.status === 'na' ? 'Não aplicável' : 'Pendente';
  return `<aside class="ops-session-panel ops-index-panel" aria-label="Navegação da ficha">
    <div class="ops-index-tabs" role="group" aria-label="Painel lateral">${renderPaneButtons('index')}</div>
    ${sessionView.pane === 'record' ? renderSessionLedger() : `
      <div class="ops-index-meta">${renderSessionProgress()}</div>
      <div class="ops-index-list" data-ops-scroll="index">
        ${session.steps.map((item) => `<div class="ops-index-row${item.parent ? ' ops-item-child' : ''}">${renderItemButton(item, step, false)}</div>`).join('')}
      </div>`}
  </aside>
  <section class="ops-session-panel ops-focus-panel" aria-label="Item em foco">
    <nav class="ops-mobile-items" aria-label="Ir para um item">
      ${session.steps.map((item) => `<button type="button" data-ops-ui="pick" data-value="${escapeAttr(item.key)}" aria-label="Item ${escapeAttr(item.key.toUpperCase())}"${item === step ? ' aria-current="step"' : ''}>${renderStepTag(item)}</button>`).join('')}
    </nav>
    <div class="ops-focus-context">${renderProtocolContext()}</div>
    <div class="ops-focus-content" data-ops-scroll="focus">
      <div class="ops-focus-step">
        <div class="ops-focus-label"><h2>Item ${escapeHTML(step.key.toUpperCase())}</h2><span class="ops-focus-state ops-progress-${step.status}">${status}</span></div>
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
    for (const note of step.notes || []) entries.push({
      kind: 'note', icon: ICONS.pencil, ts: note.ts, title: `${label} · Anotação`, text: note.text, stepKey: step.key,
    });
  }
  entries.sort((a, b) => b.ts - a.ts);
  return `<section class="ops-session-panel ops-ledger-panel" aria-label="Registro da sessão">
    <header class="ops-session-panelhead">
      <h2>Registro</h2>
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

function handleSessionView(action, value) {
  const step = session.steps.find((item) => item.key === sessionView.current);
  if (action === 'context') {
    sessionView.contextOpen = !sessionView.contextOpen;
    return;
  }
  if (action === 'review') {
    finishSession();
    return;
  }
  if (action === 'mode') {
    if (sessionView.mode === value) return;
    sessionView.mode = value;
    sessionView.pane = 'checklist';
    sessionView.pendingOnly = false;
    sessionView.expanded = true;
  } else if (action === 'pane') {
    if (sessionView.pane === value) return;
    sessionView.pane = value;
  } else if (action === 'filter') {
    sessionView.pendingOnly = !sessionView.pendingOnly;
    if (sessionView.pendingOnly && step?.status !== 'pending') {
      sessionView.current = session.steps.find((item) => item.status === 'pending')?.key;
      sessionView.expanded = true;
    }
  } else if (action === 'pick' || action === 'open-item') {
    sessionView.expanded = action === 'open-item' || step?.key !== value || !sessionView.expanded;
    sessionView.current = value;
    if (action === 'open-item') {
      sessionView.pendingOnly = false;
      sessionView.pane = 'checklist';
    }
  } else if (action === 'move') {
    const adjacent = session.steps[session.steps.indexOf(step) + Number(value)];
    if (adjacent) sessionView.current = adjacent.key;
  }
  refreshUI();
  if (sessionView.current !== step?.key || action === 'mode' || action === 'open-item') revealCurrentStep(action === 'open-item');
}

function revealCurrentStep(moveFocus = false) {
  const root = document.getElementById(FS_ID);
  root?.querySelector('.ops-focus-content')?.scrollTo(0, 0);
  const row = [...root.querySelectorAll('[data-ops-ui="pick"]')].find((item) =>
    item.dataset.value === sessionView.current && item.getClientRects().length);
  row?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  if (moveFocus) row?.focus({ preventScroll: true });
}

function renderStepCard(s) {
  const stamp = s.completedAt ? fmtHHMMSS(s.completedAt) : '';
  const isParent = isParentStep(s);
  const withContacts = hasContacts(s) && !isParent;

  const contactsRow = hasContacts(s) ? `
    <div class="ops-step-contacts"><span class="ops-contacts-label">Contatos</span>
      ${s.contacts.map((c) => {
        if (isParent) return `<span class="ops-contact-reference">${ICONS.phone}<span>${escapeHTML(c)}</span></span>`;
        const rec = s.contactedWith.find((x) => x.tag === c);
        return `<button type="button" class="ops-step-contact ${rec ? 'recorded' : ''}" data-contact="${escapeAttr(c)}" data-focus-key="contact-${escapeAttr(s.key)}-${escapeAttr(c)}" aria-pressed="${Boolean(rec)}">
          ${rec ? ICONS.check : ICONS.phone}<span>${escapeHTML(c)}</span>${rec ? `<small>${fmtHHMM(rec.when)}</small>` : ''}
        </button>`;
      }).join('')}
    </div>` : '';
  const naLine = s.status === 'na' && s.naReason ? `<div class="ops-step-na-reason">N/A: ${escapeHTML(s.naReason)}</div>` : '';

  // Anotações salvas neste passo
  const notesBlock = (Array.isArray(s.notes) && s.notes.length) ? `
    <div class="ops-step-notes">
      ${s.notes.map((n, i) => `
        <div class="ops-step-note">
          <span class="ops-step-note-time">${fmtHHMM(n.ts)}</span>
          <span class="ops-step-note-text">${escapeHTML(n.text)}</span>
          <button type="button" class="ops-step-note-del" data-note-idx="${i}" aria-label="Remover anotação" title="Remover anotação">×</button>
        </div>
      `).join('')}
    </div>` : '';

  // Form inline pra adicionar nova anotação (quando este passo é o ativo)
  const noteForm = editingNoteStepKey === s.key ? `
    <div class="ops-step-note-form">
      <input type="text" id="ops-step-note-input" aria-label="Anotação sobre este item" placeholder="Anotação rápida sobre esta ação…" maxlength="240" autocomplete="off" value="${escapeAttr(sessionView.noteDraft)}" />
      <button type="button" class="ops-step-note-save">Salvar</button>
      <button type="button" class="ops-step-note-cancel">Cancelar</button>
    </div>` : '';

  let actions;
  if (isParent) {
    // Item pai: nunca tem botão Concluir manual; auto-conclui via filhos.
    const children = getChildren(s.key);
    const doneN = children.filter((c) => c.status !== 'pending').length;
    if (s.status === 'done') {
      actions = `<span class="ops-step-stamp ops-step-stamp-done">${ICONS.check}<span>${stamp}</span></span>
                 <small class="ops-step-progress">${doneN}/${children.length} subitens concluídos</small>`;
    } else {
      actions = `<small class="ops-step-progress">▾ ${doneN} de ${children.length} subitens · conclui-se automaticamente</small>`;
    }
  } else if (withContacts) {
    // Tem contatos: clicar nos chips já conclui — sem botão manual.
    if (s.status === 'done') {
      actions = `<span class="ops-step-stamp ops-step-stamp-done">${ICONS.check}<span>${stamp}</span></span>
                 <button type="button" class="ops-step-btn-undo" data-focus-key="undo-${escapeAttr(s.key)}">${ICONS.rotateCcw} Desfazer</button>`;
    } else if (s.status === 'na') {
      actions = `<span class="ops-step-stamp ops-step-stamp-na">⊘ N/A${stamp ? ` · ${stamp}` : ''}</span>
                 <button type="button" class="ops-step-btn-undo" data-focus-key="undo-${escapeAttr(s.key)}">${ICONS.rotateCcw} Desfazer</button>`;
    } else {
      const remaining = s.contacts.length - s.contactedWith.length;
      const msg = remaining === s.contacts.length
        ? `Clique nos contatos acima conforme acioná-los — conclui automaticamente`
        : `Faltam ${remaining} de ${s.contacts.length} contatos`;
      actions = `<small class="ops-step-progress">${msg}</small>
                 <button type="button" class="ops-step-btn-na" data-focus-key="na-${escapeAttr(s.key)}" aria-label="Marcar como não aplicável">N/A</button>`;
    }
  } else {
    // Comum (sem filhos, sem contatos): botão Concluir manual
    if (s.status === 'done') {
      actions = `<span class="ops-step-stamp ops-step-stamp-done">${ICONS.check}<span>${stamp}</span></span>
                 <button type="button" class="ops-step-btn-undo" data-focus-key="undo-${escapeAttr(s.key)}">${ICONS.rotateCcw} Desfazer</button>`;
    } else if (s.status === 'na') {
      actions = `<span class="ops-step-stamp ops-step-stamp-na">⊘ N/A${stamp ? ` · ${stamp}` : ''}</span>
                 <button type="button" class="ops-step-btn-undo" data-focus-key="undo-${escapeAttr(s.key)}">${ICONS.rotateCcw} Desfazer</button>`;
    } else {
      actions = `<button type="button" class="ops-step-btn-done" data-focus-key="done-${escapeAttr(s.key)}">${ICONS.check}<span>Concluir</span></button>
                 <button type="button" class="ops-step-btn-na" data-focus-key="na-${escapeAttr(s.key)}" aria-label="Marcar como não aplicável">N/A</button>`;
    }
  }

  // Botão discreto "Anotar" disponível em qualquer passo (não em modo edição)
  const noteBtn = editingNoteStepKey === s.key
    ? ''
    : `<button type="button" class="ops-step-note-add" data-focus-key="annotate-${escapeAttr(s.key)}" title="Adicionar anotação para este passo">${ICONS.pencil}<span>Anotar</span></button>`;
  actions = actions + noteBtn;

  return `
    <div class="ops-step-detail" data-step-key="${escapeAttr(s.key)}">
      ${sessionView.mode === 'focus' ? `<p class="ops-focus-instruction">${fmtText(s.text)}</p>` : ''}
      ${contactsRow}
      ${naLine}
      ${notesBlock}
      ${noteForm}
      <div class="ops-step-actions">${actions}</div>
    </div>`;
}

function refreshAfterMark(step) {
  const shouldAdvance = step.status !== 'pending' && sessionView.current === step.key && editingNoteStepKey !== step.key;
  const index = session.steps.indexOf(step);
  const next = shouldAdvance && (session.steps.slice(index + 1).find((item) => item.status === 'pending') ||
    session.steps.find((item) => item.status === 'pending'));
  if (next) {
    sessionView.current = next.key;
    sessionView.expanded = true;
  }
  refreshUI();
  if (next) revealCurrentStep();
}

function toggleStep(key, newStatus) {
  const s = session.steps.find((x) => x.key === key);
  if (!s) return;
  s.status = newStatus;
  s.completedAt = newStatus === 'pending' ? null : Date.now();
  if (newStatus !== 'na') s.naReason = '';
  // Desfazer (pending) em passo com contatos: também limpa os chips,
  // pra evitar "todos chips clicados + status pendente" (estado inconsistente
  // que reapareceria como done na próxima auto-conclusão).
  if (newStatus === 'pending' && hasContacts(s)) {
    s.contactedWith = [];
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
  s.status = 'na';
  s.naReason = reason || '';
  s.completedAt = Date.now();
  updateParentStatus(s.parent);
  saveToStorage();
  refreshAfterMark(s);
}

function recordContact(stepKey, tag) {
  const s = session.steps.find((x) => x.key === stepKey);
  if (!s) return;
  const previousStatus = s.status;
  const existing = s.contactedWith.find((x) => x.tag === tag);
  if (existing) {
    s.contactedWith = s.contactedWith.filter((x) => x.tag !== tag);
  } else {
    s.contactedWith.push({ tag, when: Date.now() });
  }
  // Se todos os contatos foram clicados, auto-conclui
  if (s.status === 'pending' && allContactsDone(s)) {
    s.status = 'done';
    s.completedAt = Date.now();
  } else if (s.status === 'done' && hasContacts(s) && !allContactsDone(s)) {
    s.status = 'pending';
    s.completedAt = null;
  }
  updateParentStatus(s.parent);
  saveToStorage();
  if (s.status !== previousStatus) refreshAfterMark(s);
  else refreshUI();
}

function hasContacts(s) { return s.contacts && s.contacts.length > 0; }
function allContactsDone(s) {
  if (!hasContacts(s)) return false;
  return s.contacts.every((c) => s.contactedWith.find((x) => x.tag === c));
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
function addStepNote(stepKey, rawText) {
  const text = (rawText || '').trim();
  if (!text) return;
  const s = session.steps.find((x) => x.key === stepKey);
  if (!s) return;
  if (!Array.isArray(s.notes)) s.notes = [];
  s.notes.push({ ts: Date.now(), text });
  saveToStorage();
  refreshUI();
}

function removeStepNote(stepKey, idx) {
  const s = session.steps.find((x) => x.key === stepKey);
  if (!s || !Array.isArray(s.notes) || !s.notes[idx]) return;
  if (!window.confirm('Remover esta anotação?')) return;
  s.notes.splice(idx, 1);
  saveToStorage();
  refreshUI();
}

function startNoteEdit(stepKey) {
  sessionView.noteDraft = '';
  editingNoteStepKey = stepKey;
  refreshUI();
  setTimeout(() => {
    const input = document.getElementById('ops-step-note-input');
    if (input) { input.focus(); input.select(); }
  }, 30);
}

function cancelNoteEdit() {
  editingNoteStepKey = null;
  sessionView.noteDraft = '';
  refreshUI();
  document.querySelector('.ops-step-note-add')?.focus({ preventScroll: true });
}

function saveNoteEdit(stepKey) {
  const input = document.getElementById('ops-step-note-input');
  const text = input?.value || '';
  editingNoteStepKey = null;
  sessionView.noteDraft = '';
  if (text.trim()) {
    addStepNote(stepKey, text);
  } else {
    refreshUI();
  }
}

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
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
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
  try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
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
  for (const s of session.steps) {
    const ind = '  '.repeat(s.depth);
    const mark = s.status === 'done' ? '[✓]' : s.status === 'na' ? '[⊘]' : '[ ]';
    const stamp = s.completedAt ? `  → ${fmtHHMMSS(s.completedAt)}` : '';
    lines.push(`${ind}${mark} ${s.n}. ${s.text}${stamp}`);
    if (s.contactedWith.length) {
      lines.push(`${ind}    Contatos: ${s.contactedWith.map((c) => `${c.tag} (${fmtHHMM(c.when)})`).join(', ')}`);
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
  lines.push(`Anotações:     ${session.events.length}`);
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
function saveToStorage() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(session)); } catch (e) {}
}
function loadFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.protocol && parsed.steps) {
      const fresh = getProtocol(parsed.protocol.id);
      if (fresh) {
        parsed.protocol = fresh;
        // Re-hidrata a estrutura dos passos com base no protocolo atual
        // (preserva status / horários / contatos por chave). Garante que
        // hasChildren e demais flags estruturais venham sempre da fonte.
        const stateByKey = {};
        for (const s of parsed.steps) stateByKey[s.key] = s;
        const freshSteps = flattenSteps(fresh.steps);
        for (const s of freshSteps) {
          const old = stateByKey[s.key];
          if (old) {
            s.status = old.status || 'pending';
            s.completedAt = old.completedAt || null;
            s.contactedWith = Array.isArray(old.contactedWith) ? old.contactedWith : [];
            s.naReason = old.naReason || '';
            s.notes = Array.isArray(old.notes) ? old.notes : [];
          }
        }
        parsed.steps = freshSteps;
      }
      if (!parsed.events) parsed.events = [];
      session = parsed;
      // Recalcula status dos pais — corrige sessões salvas em versões
      // antigas onde o pai podia ter ficado "done" indevidamente, e
      // garante consistência se os filhos foram alterados nesse meio tempo.
      recomputeAllParentStatuses();
      saveToStorage();
    }
  } catch (e) {}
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
