import license from './geography/MUNICIPIOS-LICENSE.txt?raw';
const paths = {
  radar: 'M21.5 12a9.5 9.5 0 1 1-9.5-9.5 M17 12a5 5 0 1 1-5-5 M12 12l8.5-8.5 M11 12h2 M12 11v2',
  arrow: 'M19 12H5m7-7-7 7 7 7',
  draw: 'M7 16 17 7 M5 15a3 3 0 1 0 .01 0 M19 2a3 3 0 1 0 .01 0',
  target: 'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0 M12 1v5m0 12v5M1 12h5m12 0h5m-12 0h2',
  add: 'M5 12h14m-7-7v14',
  minus: 'M5 12h14',
  undo: 'M8 4 3 9l5 5M4 9h10a6 6 0 0 1 0 12h-3',
  edit: 'm15 5 4 4M4 20l5-1L21 7l-4-4L5 15Z',
  delete: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7',
  show: 'M2 12q10-16 20 0-10 16-20 0ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  select: 'm4 3 5 17 3-7 8-3Z',
  ruler: 'm2 16 14-14 6 6L8 22Zm4-4 3 3m1-7 2 2m2-6 3 3',
  orient: 'M4 20 20 4M9 4h11v11',
  layers: 'm2 7 10-5 10 5-10 5Zm0 5 10 5 10-5M2 17l10 5 10-5',
  close: 'M5 5l14 14M19 5 5 19',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2l-2 2v1m0 3v.1',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 16v-5M12 7.5v.1',
  pin: 'M20 10q0 5-8 12Q4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  panel: 'M3 4h18v16H3ZM10 4v16',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  check: 'm4 12 5 5L20 6',
  history: 'M3 5v5h5M3 10a9 9 0 1 1 1 7M12 7v6l4 2',
  full: 'M3 9V3h6M15 3h6v6m0 6v6h-6m-6 0H3v-6',
  map: 'M2 5l6-3 8 3 6-3v17l-6 3-8-3-6 3ZM8 2v17M16 5v17',
  plane: 'm12 2-2 2v6l-8 5v2l8-2v4l-2 2h8l-2-2v-4l8 2v-2l-8-5V4Z',
};

export const icon = (key) =>
  `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[key]}"/></svg>`;
const shortcuts = { new: 'N', radial: 'R', ruler: 'E', move: 'P', orient: 'D', select: 'S' };
export const button = (action, key, label, text = '', extra = '') =>
  `<button type="button" data-act="${action}" title="${label}${shortcuts[action] ? ' (' + shortcuts[action] + ')' : ''}" aria-label="${label}" ${shortcuts[action] ? `aria-keyshortcuts="${shortcuts[action]}"` : ``} ${extra}>${key ? icon(key) : ''}${text ? `<span>${text}</span>` : ''}${['radial', 'ruler', 'new', 'orient', 'move'].includes(action) ? `<kbd>${shortcuts[action]}</kbd>` : ''}</button>`;

const layers = {
  cities: 'Cidades',
  rose: 'Rosa magnética',
  rings: 'Anéis de distância',
  fx: 'Fixos',
  ad: 'Aeródromos',
  names: 'Nomes',
  fir: 'FIR',
  tma: 'Terminal (TMA)',
  ctr: 'CTR',
};

export function layout(base) {
  return `<div class="pl-head">
    <strong class="pl-brand">${icon('radar')}ATC Tools</strong>
    ${button('back', 'arrow', 'Voltar a Radiais', 'Radiais')}
    <div class="pl-active">${icon('draw')}Plotagem manual</div>
    <div class="pl-warning">${icon('info')}<span><span class="pl-study">Estudo · </span>Sem uso operacional</span></div>
    <div class="pl-clock"><time></time> UTC</div>
    ${button('help', 'help', 'Como usar a plotagem')}
    ${button('theme', 'sun', 'Alternar tema')}
    </div>
    <div class="pl-work">
      <aside class="pl-side">
        <div class="pl-upper">
          <div class="pl-row"><h2>Aeronaves</h2><span class="pl-base">${icon('pin')} Base <b>${base}</b></span></div>
          <div class="pl-create">${button('new', 'add', 'Nova aeronave', 'Nova aeronave')}${button('exact', null, 'Criar por radial e distância', 'Por valores')}</div>
          <div class="pl-session"><span></span>${button('example', null, 'Carregar exercício fictício', 'Exemplo')}${button('reset', null, 'Limpar marcações', 'Limpar')}</div>
        </div>
        <div class="pl-list"></div>
        <div class="pl-detail"></div>
        <div class="pl-footnote">${icon('info')}<span>Posições fixas. Recarregar apaga o desenho.</span></div>
      </aside>
      <section class="pl-area" aria-label="Mapa de plotagem">
        <div class="pl-bar">
          ${button('panel', 'panel', 'Abrir ou fechar painel')}
          ${button('select', 'select', 'Selecionar marcação', 'Selecionar')}
          ${button('radial', 'target', 'Consultar radial da base', 'Radial')}
          ${button('ruler', 'ruler', 'Medir entre dois pontos', 'Régua')}
          <i></i>${button('undo', 'undo', 'Desfazer última alteração', 'Desfazer')}
          <div class="pl-push"></div>
          <label class="pl-basestyle">${icon('map')}<select aria-label="Mapa de fundo" title="Mapa de fundo">
            <option value="local">Mapa local</option><option value="street">Ruas · online</option><option value="terrain">Relevo · online</option>
          </select></label>
          ${button('layers', 'layers', 'Mostrar camadas', 'Camadas')}
          ${button('expand', 'full', 'Ampliar ou restaurar mapa')}
        </div>
        <div class="pl-stage">
          <div class="pl-map"></div>
          <svg class="pl-vectors" aria-hidden="true"></svg>
          <div class="pl-labels"></div>
          <div class="pl-zoom">${button('in', 'add', 'Aproximar')}${button('out', 'minus', 'Afastar')}${button('home', 'target', 'Voltar à base')}</div>
          <div class="pl-tip" role="status"></div>
          <div class="pl-reading"></div>
          <div class="pl-map-attribution"><span>Natural Earth · </span><a target="_blank" rel="noopener" href="https://www.openstreetmap.org/copyright">© contribuidores do OpenStreetMap</a></div>
          <div class="pl-layers" hidden>${Object.entries(layers)
            .map(
              ([key, name]) =>
                `<label><input type="checkbox" data-layer="${key}" ${['ctr', 'ad', 'rings', 'fir'].includes(key) ? '' : 'checked'}>${name}</label>`,
            )
            .join('')}</div>
          ${button('mobile-new', 'add', 'Nova aeronave no mapa', 'Nova aeronave')}
        </div>
        <div class="pl-status"><div>${icon('target')}<span class="pl-current"></span></div><span class="pl-decl"></span><span class="pl-map-status" role="status">Mapa local</span></div>
      </section>
    </div>
    <dialog class="pl-popup"></dialog>`;
}

export const help = `<h2>Como usar o mapa</h2>
  <p><b>Atalhos</b> · <b>N</b> nova aeronave, <b>R</b> radial, <b>E</b> régua, <b>P</b> nova posição, <b>D</b> direção. Use <b>1 a 9</b> para escolher pela ordem na lista e <b>S</b> para selecionar.</p>
  <p><b>Mapa local</b> usa dados offline. As opções Ruas e Relevo consultam a Esri. Se a conexão falhar, o mapa local reaparece.</p>
  <p><b>Nova aeronave</b> cria um ponto no primeiro clique. Clique de novo para orientar a linha ou use “Só o ponto”. O número é automático.</p>
  <p><b>Por valores</b> aceita radial magnética e distância a partir do ponto de referência do aeródromo (ARP). Se você digitar uma direção, a linha contínua terá 20 NM como referência gráfica.</p>
  <p><b>Nova posição</b> guarda a marca anterior como um círculo pontilhado. A antiga direção sai do mapa até você traçar outra. Arrastar uma etiqueta move só o texto.</p>
  <p><b>Radial</b> mede da base até um clique. A <b>Régua</b> mede entre dois cliques. Clique no centro de uma marcação para medir exatamente até ela.</p>
  <p><b>Esc</b> cancela o gesto. <b>Desfazer</b> reverte alterações. A sessão fica em memória por base até recarregar a página.</p>
  <p>Ângulos magnéticos usam a declinação da base. Distâncias em milhas náuticas. As linhas são retas na tela, sem correção de vento. Cruzamentos são apenas geométricos.</p>
  <p>Exercício sem vigilância, previsão de posição ou alerta de conflito. Não usar para controle ou separação de tráfego.</p><details><summary>Fontes cartográficas</summary><p>Natural Earth · IBGE · OpenStreetMap (ODbL). Vias e margens detalhadas na região de Palmas. A escala de visualização limita os nomes e fixos exibidos.</p><p>Municípios brasileiros, Kelvin S. do Prado.</p><pre style="white-space:pre-wrap">${license}</pre></details>`;
