import license from './geography/MUNICIPIOS-LICENSE.txt?raw';
const paths = {
  radar: 'M21.5 12a9.5 9.5 0 1 1-9.5-9.5 M17 12a5 5 0 1 1-5-5 M12 12l8.5-8.5 M11 12h2 M12 11v2',
  trace: 'M5 18 10 8l5 7 4-9 M7 19a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M12 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M21 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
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
const shortcuts = { new: 'N', select: 'R', ruler: 'E', trace: 'T', move: 'P', orient: 'H' };
export const button = (action, key, label, text = '', extra = '') =>
  `<button type="button" data-act="${action}" title="${label}${shortcuts[action] ? ' (' + shortcuts[action] + ')' : ''}" aria-label="${label}" ${shortcuts[action] ? `aria-keyshortcuts="${shortcuts[action]}"` : ``} ${extra}>${key ? icon(key) : ''}${text ? `<span>${text}</span>` : ''}${['select', 'ruler', 'new', 'orient', 'move', 'trace'].includes(action) ? `<kbd>${shortcuts[action]}</kbd>` : ''}</button>`;

const layers = {
  cities: 'Cidades',
  rose: 'Rosa magnética',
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
    <div class="pl-active">Radiais e plotagem</div>
    <button class="pl-base" type="button" data-act="base" title="Alterar aeródromo base">${icon('pin')}<span>Base</span><b>${base}</b></button>
    <div class="pl-warning">${icon('info')}<span><span class="pl-study">Estudo · </span>Sem uso operacional</span></div>
    <div class="pl-clock"><time></time> UTC</div>
    <div class="pl-actions"></div>
    ${button('help', 'help', 'Como usar o mapa e os atalhos')}
    ${button('theme', 'sun', 'Alternar tema')}
    </div>
    <div class="pl-work">
      <aside class="pl-side" aria-label="Consulta e aeronaves">
        <div class="pl-panes" role="group" aria-label="Conteúdo do painel">
          <button type="button" data-pane="consult">${icon('target')}Consulta</button>
          <button type="button" data-pane="aircraft">${icon('plane')}Aeronaves <b class="pl-count"></b></button>
        </div>
        <div class="pl-lookup"></div>
        <div class="pl-upper">
          <div class="pl-session"><span></span>${button('example', null, 'Carregar exercício fictício', 'Exemplo')}${button('reset', null, 'Limpar todas as aeronaves', 'Limpar')}</div>
        </div>
        <form class="pl-entry" autocomplete="off" novalidate hidden></form>
        <div class="pl-list"></div>
        <div class="pl-detail"></div>
        <div class="pl-footnote">${icon('info')}<span>Posições manuais. Recarregar apaga as marcações.</span></div>
        <div class="pl-version"></div>
      </aside>
      <section class="pl-area" aria-label="Mapa de radiais e plotagem">
        <div class="pl-bar">
          ${button('panel', 'panel', 'Abrir ou fechar painel')}
          ${button('select', 'target', 'Consultar radial de um ponto ou aeronave', 'Radial')}
          ${button('new', 'add', 'Nova aeronave', 'Nova<span class="pl-long-label"> aeronave</span>')}
          ${button('move', 'pin', 'Nova posição da aeronave selecionada', '<span class="pl-long-label">Nova </span>posição')}
          ${button('ruler', 'ruler', 'Medir entre dois pontos', 'Régua')}
          ${button('trace', 'trace', 'Traçar uma linha por pontos', 'Traçado')}
          <i></i>${button('undo', 'undo', 'Desfazer última alteração', 'Desfazer')}
          <div class="pl-push"></div>
          <div class="pl-basestyle"></div>
          ${button('layers', 'layers', 'Camadas e exibição do mapa', 'Camadas')}
          ${button('expand', 'full', 'Ampliar ou restaurar mapa')}
        </div>
        <div class="pl-stage">
          <div class="pl-map"></div>
          <svg class="pl-vectors" aria-hidden="true"></svg>
          <div class="pl-labels"></div>
          <div class="pl-zoom">${button('in', 'add', 'Aproximar')}${button('out', 'minus', 'Afastar')}${button('home', 'target', 'Voltar à base')}</div>
          <div class="pl-tip" role="status"></div>
          <div class="pl-measures">
            <div class="pl-reading" hidden></div>
            <div class="pl-traces" hidden>
              <button type="button" class="pl-trace-toggle" data-act="traces" aria-expanded="false" aria-controls="trace-list"></button>
              <div id="trace-list" role="group" aria-label="Gerenciar traçados" hidden></div>
            </div>
          </div>
          <div class="pl-map-attribution"><span>Natural Earth · </span><a target="_blank" rel="noopener" href="https://www.openstreetmap.org/copyright">© contribuidores do OpenStreetMap</a></div>
          <div class="pl-layers" hidden><div class="map-display" id="pl-display"></div>${Object.entries(layers)
            .map(
              ([key, name]) =>
                `<label><input type="checkbox" data-layer="${key}" ${['ctr', 'ad', 'fir'].includes(key) ? '' : 'checked'}>${name}</label>`,
            )
            .join('')}</div>
        </div>
        <div class="pl-status"><div>${icon('target')}<span class="pl-current"></span></div><span class="pl-decl"></span><span class="pl-map-status" role="status">Mapa local</span></div>
      </section>
    </div>
    <dialog class="pl-popup"></dialog>`;
}

export const help = `<h2>Como usar o mapa</h2>
  <p>Clique no mapa para consultar a radial da base. Clique em uma aeronave para abrir sua ficha ou use <b>1 a 9</b> para selecioná-la pela ordem da lista. Para consultar a radial da posição marcada, pressione <b>R</b> e clique na aeronave.</p>
  <h3>Aeronaves</h3>
  <p><b>N · Nova aeronave</b> permite marcar a posição e depois a proa com o mouse. Pelo teclado, digite <b>080 ↵ 50 ↵ 270 ↵</b>. Enter avança da radial para a distância e depois para a proa. Na proa, Enter confirma. Você também pode avançar com espaço, barra ou Tab e usar vírgula ou ponto decimal.</p>
  <p><b>P · Nova posição</b> atualiza a aeronave selecionada. Clique no mapa ou digite a radial e a distância. Pressione Enter na proa em branco para manter a anterior. Se informar outra proa, ela passa a valer no novo ponto. Sem aeronaves, P abre a primeira marcação.</p>
  <p><b>H · Proa (HDG)</b> altera só a proa. Você também pode clicar duas vezes no ponto ou nos valores da etiqueta. Para alterar o indicativo, clique duas vezes no nome da etiqueta ou da lista. Arrastar a etiqueta move só o texto.</p>
  <p><b>Histórico</b> mostra até três posições anteriores e as proas tracejadas da aeronave selecionada. Os números pequenos são os minutos UTC dos registros. Ative <b>Ligar pontos</b> para unir as posições com uma linha amarela.</p>
  <h3>Posição estimada</h3>
  <p>Ao atualizar, marque <b>Estimar pela proa anterior</b> se tiver só a radial ou só a distância. Confira a prévia marcada com <b>≈</b>. Se não houver um único cruzamento à frente, informe as duas medidas. A estimativa usa a proa anterior mesmo que você digite uma nova.</p>
  <h3>Régua e traçados</h3>
  <p><b>E</b> mede entre dois pontos. <b>T</b> inicia um traçado por cliques. Use <b>Enter</b> ou <b>Concluir</b> para terminar. Durante o desenho, <b>Ctrl+Z</b> retira o último ponto. <b>Esc</b> cancela o gesto e <b>S</b> volta à seleção.</p>
  <p>Em <b>Gerenciar</b>, passe o mouse sobre o número para destacar a linha ou clique para manter o destaque. Use a lixeira do traçado desejado. <b>Desfazer</b> ou <b>Ctrl+Z</b> recupera a linha excluída.</p>
  <p>As marcações ficam na memória da aba, separadas por base. Recarregar apaga a sessão.</p>
  <details><summary>Referências e cálculos</summary>
  <p>A radial e a distância partem do ARP da base. A proa magnética orienta o traço. A projeção parte da posição anterior e usa um arco de círculo máximo, sem correção de vento. O mapa representa os trechos por linhas retas. Uma proa digitada gera um segmento gráfico de 20 NM.</p>
  <p>As estimativas de tempo usam o traçado e a velocidade no solo (GS) informada. Consideram os próximos 200 NM sem mudanças de velocidade ou altitude. Os tempos contam a partir da marcação e não acompanham o relógio.</p>
  <p>O través corresponde à aproximação lateral a 90° da trajetória. Em SBPJ, a referência para o través é o VOR PMS. Nas demais bases, o ARP.</p></details>
  <details><summary>Fontes cartográficas</summary><p>O mapa local funciona sem internet. Ruas, Cinza claro e Relevo consultam a Esri. O OpenStreetMap também usa a internet. Se a conexão falhar, o mapa local reaparece.</p><p>Natural Earth · IBGE · OpenStreetMap (ODbL). Vias e margens detalhadas na região de Palmas. A escala de visualização limita os nomes e fixos exibidos.</p><p>Municípios brasileiros, Kelvin S. do Prado.</p><pre style="white-space:pre-wrap">${license}</pre></details>
  <p>Ferramenta de estudo, sem vigilância ou alerta de conflito. Não usar para controle ou separação de tráfego.</p>`;
