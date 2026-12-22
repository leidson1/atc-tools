import appLicense from '../../LICENSE?raw';
import leafletLicense from 'leaflet/LICENSE?raw';
import citiesLicense from './geography/MUNICIPIOS-LICENSE.txt?raw';
const paths = {
  route: 'M6 17a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5ZM18 2a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5ZM8.5 19.5h8a3.75 3.75 0 0 0 0-7.5h-9a3.75 3.75 0 0 1 0-7.5h8',
  frame: 'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5M8 12h8M12 8v8',
  copy: 'M8 8h12v13H8zM4 16V4h12',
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
  recenter: 'M2 7V3h4m12 0h4v4m0 10v4h-4M6 21H2v-4M17.5 10c0 4-5.5 9-5.5 9s-5.5-5-5.5-9a5.5 5.5 0 1 1 11 0ZM13.5 10a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z',
  panel: 'M3 4h18v16H3ZM10 4v16',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  check: 'm4 12 5 5L20 6',
  history: 'M3 5v5h5M3 10a9 9 0 1 1 1 7M12 7v6l4 2',
  map: 'M2 5l6-3 8 3 6-3v17l-6 3-8-3-6 3ZM8 2v17M16 5v17',
  plane: 'm12 2-2 2v6l-8 5v2l8-2v4l-2 2h8l-2-2v-4l8 2v-2l-8-5V4Z',
};

export const icon = (key) =>
  `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[key]}"/></svg>`;
const shortcuts = { new: 'N', select: 'R', ruler: 'E', trace: 'T', move: 'P', orient: 'H' };
export const button = (action, key, label, text = '', extra = '') =>
  `<button type="button" data-act="${action}" title="${label}${shortcuts[action] ? ' (' + shortcuts[action] + ')' : ''}" aria-label="${label}" ${shortcuts[action] ? `aria-keyshortcuts="${shortcuts[action]}"` : ``} ${extra}>${key ? icon(key) : ''}${text ? `<span>${text}</span>` : ''}${['select', 'ruler', 'new', 'orient', 'move', 'trace'].includes(action) ? `<kbd>${shortcuts[action]}</kbd>` : ''}</button>`;

export function layout(base) {
  return `<div class="pl-head">
    <strong class="pl-brand">${icon('radar')}ATC Tools</strong>
    <div class="pl-active">Radiais e Plotagem</div>
    <button class="pl-base" type="button" data-act="base" title="Alterar aeródromo base">${icon('pin')}<span>Base</span><b>${base}</b></button>
    <div class="pl-warning">${icon('info')}<span><span class="pl-study">Estudo · </span>Sem uso operacional</span></div>
    <div class="pl-clock"><time></time> UTC</div>
    <div class="pl-actions"></div>
    ${button('help', 'help', 'Como usar o mapa e os atalhos')}
    ${button('theme', 'sun', 'Alternar tema')}
    </div>
    <div class="pl-work">
      <aside class="pl-side" id="plot-panel" aria-label="Consulta, rota e aeronaves">
        <div class="pl-panes" role="group" aria-label="Conteúdo do painel">
          <div class="pl-float-grip" role="group" tabindex="0" aria-label="Mover painel com as setas" aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight" title="Arraste para mover o painel">
            <span>${icon('target')}Consulta</span><span>${icon('plane')}Aeronaves</span>
          </div>
          <button type="button" class="pl-grip" aria-label="Ampliar painel"></button>
          <button type="button" data-act="open-joined">Consulta e aeronaves</button>
          <button type="button" class="rp-open" aria-expanded="false" aria-controls="route-editor" aria-keyshortcuts="G" title="Montar rota (G)">${icon('route')}<span>Rota</span></button>
          <button type="button" class="pl-more">${icon('map')}<span>Detalhes</span></button>
          ${button('panel', 'minus', 'Recolher painel', '', 'aria-controls="plot-panel" aria-expanded="true"')}
        </div>
        <div class="pl-lookup"></div>
        <section id="route-editor" aria-label="Editar rota" hidden></section>
        <div class="rp-summary" hidden></div>
        <div class="pl-upper">
          <div class="pl-create">
            ${button('new', 'add', 'Nova aeronave', 'Nova aeronave')}
            ${button('move', 'pin', 'Nova posição', 'Nova posição')}
            ${button('example', null, 'Ver exemplo com 3 aeronaves', 'Ver exemplo')}
          </div>
          <div class="pl-session"><span></span>${button('reset', null, 'Limpar todas as aeronaves', 'Limpar')}</div>
        </div>
        <form class="pl-entry" autocomplete="off" novalidate hidden></form>
        <div class="pl-list"></div>
        <div class="pl-detail"></div>
        <div class="pl-footnote">
          <div>${icon('info')}<span>Recarregar apaga as marcações.</span></div>
        </div>
        <div class="pl-version"></div>
      </aside>
      <section class="pl-area" aria-label="Mapa de Radiais e Plotagem">
        <div class="pl-stage">
          <div class="pl-map"></div>
          <svg class="pl-vectors" aria-hidden="true"></svg>
          <div class="pl-labels"></div>
          <div class="pl-tools" role="group" aria-label="Ferramentas do mapa">
            ${button('select', 'target', 'Consultar radial de um ponto ou aeronave', 'Radial')}
            ${button('ruler', 'ruler', 'Medir entre dois pontos', 'Régua')}
            ${button('trace', 'trace', 'Traçar uma linha por pontos', 'Traçado')}
          </div>
          <div class="pl-zoom">
            ${button('in', 'add', 'Aproximar')}
            ${button('out', 'minus', 'Afastar')}
            ${button('home', 'recenter', `Voltar à base ${base} e restaurar o zoom`, 'Base')}
          </div>
          <div class="pl-tip" role="status"></div>
          <div class="pl-measures">
            <div class="pl-reading" hidden></div>
            <div class="pl-traces" hidden>
              <button type="button" class="pl-trace-toggle" data-act="traces" aria-expanded="false" aria-controls="trace-list"></button>
              <div id="trace-list" role="group" aria-label="Gerenciar traçados" hidden></div>
            </div>
          </div>
          <div class="pl-map-status" role="status" hidden></div>
          <div class="pl-map-attribution"><span>Natural Earth · </span><a target="_blank" rel="noopener" href="https://www.openstreetmap.org/copyright">© contribuidores do OpenStreetMap</a></div>
          <div class="pl-layers" id="pl-layers" hidden><div class="map-display" id="pl-display"></div></div>
        </div>
        <div class="pl-bar">
          ${button('undo', 'undo', 'Desfazer última alteração', 'Desfazer')}
          <div class="pl-status"><div>${icon('target')}<span class="pl-current"></span></div><span class="pl-decl"></span></div>
          <div class="pl-basestyle"></div>
          ${button('layers', 'layers', 'Camadas e exibição do mapa', 'Camadas', 'aria-expanded="false" aria-controls="pl-layers"')}
        </div>
      </section>
    </div>
    <dialog class="pl-popup"></dialog>`;
}

export const licenses = [
  ['ATC Tools · MIT', appLicense],
  ['Leaflet · BSD 2-Clause', leafletLicense],
  ['Municípios Brasileiros · MIT', citiesLicense],
];

export const help = `<h2 tabindex="-1">Como usar o mapa
    ${button('licenses', null, 'Licenças', 'Licenças')}
  </h2>
  <p>Use <b>Radial</b>, <b>Régua</b> e <b>Traçado</b> na barra flutuante no alto do mapa.</p>
  <p>Para centralizar o mapa no aeródromo e recuperar o zoom inicial, clique em <b>Base</b> junto a <b>+</b> e <b>−</b>. A consulta e as marcações permanecem.</p>
  <p>Clique no mapa para consultar a radial da base. Clique em uma aeronave para abrir sua ficha ou use <b>1 a 9</b> para selecioná-la pela ordem da lista. Para consultar a radial da posição marcada, pressione <b>R</b> e clique na aeronave.</p>
  <p>Use <b>Origem</b> e <b>Destino</b> para consultar um trecho. Pressione <b>Enter</b> para passar da origem ao destino e novamente para consultar. As setas invertem os dois pontos. A casa repõe a base como origem.</p>
  <p>Da base até o destino, a consulta mostra a radial magnética e a distância. Entre outros pontos, mostra o rumo magnético inicial e a distância. Em <b>FIR/TMA</b>, a distância até cada ingresso é medida ao longo do trecho desde a origem escolhida.</p>
  <p>Em <b>Detalhes</b>, abra <b>Histórico</b> para rever consultas ou <b>Aeródromo</b> para conferir os dados da base. Use <b>Voltar</b> para retornar à busca.</p>
  <p>Arraste a barra superior do painel para movê-lo. Com a barra em foco, use as setas do teclado. O botão <b>−</b> no alto do painel recolhe o painel. Use <b>Painel</b> na barra inferior para reabrir.</p>
  <p>No celular, toque no nome do painel no rodapé. Arraste a barra do painel para cima ou para baixo para ajustar a altura. Use <b>−</b> para recolher o painel.</p>
  <h3>Aeronaves</h3>
  <p>Para criar e atualizar aeronaves, use os botões do painel ou os atalhos. Ao voltar de uma consulta, o mapa recupera o enquadramento das aeronaves.</p>
  <p><b>N · Nova aeronave</b> permite marcar a posição e depois a proa com o mouse. Pelo teclado, digite <b>080 ↵ 50 ↵ 270 ↵</b>. Enter avança da radial para a distância e depois para a proa. Na proa, Enter confirma. Você também pode avançar com espaço, barra ou Tab e usar vírgula ou ponto decimal.</p>
  <p>Em <b>N</b> ou <b>P</b>, escolha <b>Fixo ou AD</b> ou comece a digitar o código na radial. O clique perto de um fixo ou aeródromo visível encaixa na posição da carta. Confira o código junto ao cursor.</p>
  <p>Em <b>Proa ou destino</b>, digite graus ou o código de um ponto. Por exemplo, <b>ANDOG ↵ SBBR ↵</b> marca a posição em ANDOG e traça o rumo inicial para SBBR. A seta usa a declinação da base, sem correção de vento. Em <b>P</b>, o campo vazio mantém o ângulo anterior. Para recalcular, informe o destino de novo.</p>
  <p>Após consultar SJ11, por exemplo, <b>Em SJ11</b> coloca a aeronave nesse ponto. <b>Para SJ11</b> usa o ponto como destino e preserva a posição informada. Confira os campos antes de confirmar.</p>
  <p>Com o <b>botão direito</b> na aeronave, etiqueta ou linha da lista, escolha <b>Nova posição</b> ou <b>Nova proa</b>. No mapa, consulte a radial, inicie a régua ou o traçado no ponto clicado ou crie ali uma aeronave. Esc fecha o menu.</p>
  <p><b>P · Nova posição</b> atualiza a aeronave selecionada. Clique no mapa ou digite a radial e a distância. Pressione Enter na proa em branco para manter a anterior. Se informar outra proa, ela passa a valer no novo ponto. Sem aeronaves, P abre a primeira marcação.</p>
  <p><b>H · Proa (HDG)</b> altera só a proa. Você também pode clicar duas vezes no ponto ou nos valores da etiqueta. Para alterar o indicativo, clique duas vezes no nome da etiqueta ou da lista, ou use o lápis na ficha. Edite ali mesmo. Enter ou um clique fora salva um nome válido. Esc cancela. Arrastar a etiqueta move só o texto.</p>
  <p>Na barra inferior, <b>Camadas</b> permite ligar e desligar cada referência do mapa. As escolhas ficam neste navegador. <b>Restaurar padrão</b> repõe as camadas iniciais e mantém os formatos das etiquetas.</p>
  <p>Em <b>Configurações</b>, experimente a transparência do mapa e os marcadores <b>Ponto</b>, <b>Anel</b> e <b>Losango</b>. Salve para manter ou feche para voltar à escolha anterior. Em <b>Camadas</b>, esses ajustes são imediatos. Os traços, as aeronaves e as referências aeronáuticas continuam visíveis mesmo em 100%.</p>
  <p>Em <b>Camadas</b>, escolha o formato das etiquetas das aeronaves. <b>R070/39.2 NM</b> indica radial 070° e distância de 39,2 milhas náuticas.</p>
  <p><b>Histórico</b> mostra até três posições anteriores da aeronave selecionada. Só a posição atual tem vetor de proa e prolongamento. Os números pequenos são os minutos UTC dos registros. Ative <b>Ligar pontos</b> para unir as posições com uma linha amarela.</p>
  <p>Em <b>Nova aeronave</b>, a velocidade no solo (GS) é opcional. Use <b>Ver perfis</b> para escolher um exemplo. Na ficha da aeronave, <b>Estimativas</b> mostra os cálculos e permite alterar a GS.</p>
  <h3>Posição estimada</h3>
  <p>Ao atualizar, marque <b>Estimar pela proa anterior</b> se tiver só a radial ou só a distância. Confira a prévia marcada com <b>≈</b>. Se não houver um único cruzamento à frente, informe as duas medidas. A estimativa usa a proa anterior mesmo que você digite uma nova.</p>
  <h3>Rota</h3>
  <p>Pressione <b>G</b> e cole o campo de rota. Experimente <b>SINOV Z84 LIBEC</b>. Informe origem e destino à parte se necessário. <b>Enter</b> enquadra o percurso. Se um ponto ou uma ligação ficar pendente, corrija o texto para ver o desenho.</p>
  <p>Em <b>Focar na terminal</b>, veja as passagens pela TMA e o ponto da rota mais próximo da base. Clique numa linha para localizá-la ou escolha outra TMA, CTR ou FIR em <b>Espaços cruzados</b>. O cálculo é horizontal e não considera altitude. <b>Rota completa</b> volta à edição.</p>
  <p>Passe o mouse sobre a linha para ver a radial e a distância da base, quanto do trajeto já percorreu até aquele ponto e quanto resta. No celular, toque na linha em <b>Focar na terminal</b>. Essa régua mede o percurso desenhado.</p>
  <p>Clique no mapa para acrescentar pontos. Use <b>Shift + clique</b> para marcar exatamente onde clicou, ou <b>+ Ponto</b> para gerar uma posição por radial e distância da base ou por coordenadas. Arraste a linha para inserir uma posição ou o ponto para movê-lo. Editar uma aerovia pede confirmação e transforma a parte afetada em trechos diretos.</p>
  <p>Selecione um ponto para consultar a radial da base ou removê-lo. <b>Concluir</b> ou <b>Esc</b> mantém a rota no mapa. Copiar substitui os pontos livres por coordenadas. A representação é para estudo e não valida o plano de voo, procedimentos ou níveis.</p>
  <h3>Régua e traçados</h3>
  <p><b>E</b> mede entre dois pontos. <b>T</b> inicia um traçado por cliques. O rumo usa a declinação do início de cada trecho. A régua e o traçado encaixam nos pontos da consulta mesmo com a camada de fixos desligada. Use <b>Enter</b> ou <b>Concluir</b> para terminar. Durante o desenho, <b>Ctrl+Z</b> retira o último ponto. <b>Esc</b> cancela o gesto e <b>S</b> volta à seleção.</p>
  <p>Em <b>Gerenciar</b>, clique no traçado para destacá-lo. Use o lápis para dar um nome ou salve em branco para voltar ao número. A lixeira apaga a linha. <b>Desfazer</b> ou <b>Ctrl+Z</b> reverte a alteração.</p>
  <p>As marcações ficam na memória da aba, separadas por base. Recarregar apaga a sessão.</p>
  <h3>Referências e cálculos</h3>
  <p>A radial e a distância partem do ARP da base. A projeção usa um arco de círculo máximo, sem correção de vento. O mapa representa os trechos por linhas retas. A linha contínua vai até o destino escolhido ou o ponto clicado. Uma proa em graus gera uma projeção de 20 NM. O tracejado prolonga a linha para referência.</p>
  <p>As estimativas de tempo usam o traçado e a velocidade no solo (GS) informada. Consideram os próximos 200 NM sem mudanças de velocidade ou altitude. Os tempos contam a partir da marcação e não acompanham o relógio.</p>
  <p>O través corresponde à aproximação lateral a 90° da trajetória. Em SBPJ, a referência para o través é o VOR PMS. Nas demais bases, o ARP.</p>
  <h3>Fontes cartográficas</h3><p>O mapa local funciona sem internet. Ruas, Cinza claro e Relevo consultam a Esri. O OpenStreetMap também usa a internet. Se a conexão falhar, o mapa local reaparece.</p><p>Natural Earth · IBGE · OpenStreetMap (ODbL). Vias e margens detalhadas na região de Palmas. A escala de visualização limita os nomes e fixos exibidos.</p><p>Municípios Brasileiros, de Kelvin S. do Prado. Consulte os avisos de uso no botão <b>Licenças</b>.</p>
  <p>Ferramenta de estudo, sem vigilância ou alerta de conflito. Não usar para controle ou separação de tráfego.</p>`;
