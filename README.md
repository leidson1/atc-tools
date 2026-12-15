# ATC Tools

ATC Tools e um app web para consultas de radial, rota, FIR/TMA/CTR e aerodromos, com dados locais para uso online ou em bundle offline.

## Alvo principal

O produto principal deste repositorio e a versao web publicada pelo GitHub Pages:

- Online: https://leidson1.github.io/atc-tools/
- Download offline: https://leidson1.github.io/atc-tools/offline/
- Workflow principal: `.github/workflows/deploy-pages.yml`

A pasta `src-tauri/` esta preservada apenas como legado. Ela nao e o caminho principal de build ou release hoje.

## Radiais e plotagem no mesmo mapa

A consulta e a plotagem usam o mesmo mapa. Um clique livre consulta a radial da base. Clicar em uma aeronave seleciona a ficha. Para consultar a posição marcada sem editá-la, pressione **R** e clique no ponto ou na etiqueta.

Na aba **Aeronaves**, os botões **Nova aeronave** e **Nova posição** ficam acima da lista. Com aeronaves marcadas, voltar a essa aba recupera o centro e o zoom anteriores à consulta. O exemplo com três aeronaves fica no rodapé do painel.

Em telas estreitas, toque em **Consulta** ou **Aeronaves** na parte de baixo do mapa. Arraste a faixa das abas para cima ou para baixo para mudar a altura do painel. Um toque na alça alterna entre as duas alturas e o botão **−** recolhe o painel. No computador e no tablet com tela mais larga, o painel flutua sobre o mapa. Arraste a barra superior ou coloque o foco nela e use as setas do teclado. Use **−** ao lado das abas para recolher o painel e **Painel** na barra inferior para reabri-lo.

Em **Consulta**, **Histórico** e **Aeródromo** abrem os dados dentro do painel. **Voltar** retorna à busca. Para uma rota, **Parâmetros de voo** e **Linha do tempo** seguem a mesma navegação.

A barra inferior reúne **Radial**, **Régua**, **Traçado**, **Desfazer**, a leitura do cursor, o mapa de fundo e **Camadas**. A exibição inicial inclui anéis de distância, cidades, aeródromos, nomes, FIR, TMA e CTR. Rosa magnética, fixos e nome da TMA começam desligados. As preferências ficam salvas no navegador. **Camadas → Restaurar padrão** repõe as camadas iniciais sem alterar as etiquetas.

### Registrar e atualizar posições

| Ação | Como usar |
| --- | --- |
| Nova aeronave | **N** ou **Nova aeronave**. Marque a posição e a proa no mapa ou digite os valores. |
| Nova posição | **P** ou **Nova posição**. Sem uma aeronave selecionada, abre a criação da primeira marcação. |
| Alterar só a proa (HDG) | **H** ou dois cliques no ponto ou nos valores da etiqueta. Digite a proa ou clique no mapa. |
| Editar o indicativo | Dois cliques no nome da etiqueta ou da lista. Na ficha, clique no nome com o lápis. |
| Selecionar uma aeronave | Clique na lista, no ponto ou na etiqueta. As teclas **1** a **9** seguem a ordem da lista. |

Digite `080` **Enter** `50` **Enter** `270` **Enter**. Os campos aceitam também Tab, espaço ou barra para avançar. Aceita-se vírgula ou ponto decimal. Em uma atualização, use `077` **Enter** `37,5` **Enter** **Enter** para manter a proa. Se preencher uma nova proa, ela vale a partir da posição atualizada.

Em **Camadas → Etiquetas das aeronaves**, escolha **Compacta** (padrão), **Em linha** ou **Completa**. Os dois formatos curtos seguem a notação da consulta. Por exemplo, `070/39.2` representa radial 070° a 39,2 NM da base. A ficha da aeronave e o formato completo mostram as unidades. A preferência fica salva no navegador, separada da etiqueta do cursor.

O número pequeno junto de cada ponto é o minuto UTC do registro. Apenas a posição atual de cada aeronave tem vetor de proa e prolongamento opcional. A aeronave selecionada mostra até três posições anteriores, com os respectivos minutos UTC. **Histórico** oculta ou exibe esses pontos. A opção **Ligar pontos** acrescenta uma linha amarela discreta, desligada por padrão.

### Estimativa opcional para estudo

Na criação, o campo **GS (kt)** é opcional. Use **Ver perfis** para escolher uma velocidade fictícia. Na ficha da aeronave, abra **Estimativas** para visualizar os eventos da trajetória e ajustar a GS. **Voltar** exibe novamente os dados da posição.

Na atualização de uma aeronave que já tem proa, **Estimar pela proa anterior** permite informar só a radial ou só a distância. A opção começa desmarcada. O cálculo usa o arco de círculo máximo que parte da última posição com a proa anterior e a declinação da base, sem correção de vento. A projeção só é aceita com um único cruzamento à frente, de 0,01 a 1.000 NM da base. Se houver duas possibilidades, nenhuma ou coincidência de linhas, informe as duas medidas.

O sinal **≈** identifica uma posição estimada. Confira a prévia e confirme para registrar. Uma medida completa ou um clique no mapa registra a posição informada. Informar uma nova proa na mesma atualização não altera o cruzamento calculado.

### Medições e traçados

**E** mede entre dois pontos. **T** inicia um traçado. Clique nos vértices e use **Enter** ou **Concluir**. Durante o desenho, **Ctrl+Z** retira o último ponto e **Esc** cancela o gesto. Em **Gerenciar**, clique no nome para destacar um traçado. O lápis permite renomear. Salvar o campo vazio recupera o rótulo numerado. A lixeira apaga o traçado. **Desfazer** ou **Ctrl+Z** reverte a edição ou a exclusão.

As marcações e consultas ficam na memória da aba, separadas por aeródromo, até recarregar a página. O link `?modulo=plotagem` abre o painel de aeronaves. Para experimentar, escolha **Ver exemplo com 3 aeronaves**.

Ferramenta de estudo com posições fixas, sem vigilância ou alerta de conflito. Não usar para controle ou separação de tráfego.

## Acessos da versão 0.16

- [Radiais](https://leidson1.github.io/atc-tools/) mostra a radial e a distância junto ao cursor. Em Palmas, o mapa local entra por padrão se não houver preferência salva. A carta de fundo continua selecionável.
- [Plotagem Manual](https://leidson1.github.io/atc-tools/?modulo=plotagem) abre o mesmo mapa com a aba **Aeronaves** selecionada. O exemplo mostra três aeronaves fictícias para testar a seleção e o histórico.
- [Apoio Operacional](https://leidson1.github.io/atc-tools/?modulo=apoio) abre o catálogo. Na versão offline em arquivo único, as fichas e os três PDFs de origem funcionam sem internet.

Simulador APP e Treinar fraseologia estão pausados. Os módulos em `src/sim/` e `src/train/` permanecem no repositório, fora do pacote publicado.

## Desenvolvimento

```bash
npm ci
npm run dev
```

O Vite sobe em `http://localhost:1420` por padrao.

## Apoio Operacional

Ao iniciar uma ficha, o checklist aparece primeiro. Em **⋯ → Identificar operador** é possível informar ou editar nome e posição a qualquer momento. O botão **PDF** ao lado de cada nome permite consultar ou baixar a ficha sem iniciar uma ocorrência. **Original** abre o documento do grupo. Em **Checklist** e **Foco**, o atalho **Ficha PDF** preserva a sessão. A janela mostra as folhas físicas de origem. Se o navegador não exibir PDFs integrados, use **Abrir em outra aba** ou **Baixar PDF**.

Em **Checklist**, a ficha original fica ao lado da lista. O preenchimento e as anotações abrem dentro da etapa escolhida. Selecione um item para destacar o trecho correspondente. Em telas maiores, também é possível selecionar o trecho na página. **Ampliar** abre a ficha em tamanho maior. No celular, o checklist fica acima da ficha. **Registro** mostra os horários e permite exportar o TXT. **Pendentes** filtra a lista. Em **Foco**, use **Anterior** e **Próximo** para ler um item por vez. **Orientações** abre a introdução e as notas quando disponíveis.

- Em **Emergência Médica**, use **Preencher** no item A. **Só salvar** mantém a etapa pendente. **Salvar e concluir A** avança para o próximo item pendente. O resumo aparece abaixo da ficha depois de salvar. Para corrigir, use **Editar** na etapa ou **Editar dados** no resumo.
- **Confirmar TWR-PJ** registra o contato e conclui somente B. **Confirmar APOC** faz o mesmo para B.i. A escolha de qual item se aplica cabe ao operador. **Desfazer** reabre o item e remove apenas o contato criado por aquela confirmação. Contatos de versões anteriores conservam os horários originais. Ao recuperar sessões antigas, o sistema reabre B se a versão anterior o tiver concluído automaticamente pelo subitem.
- Em **Assistência às aeronaves em emergência**, use **Dados** no subitem para preencher só aquele trecho ou **Preencher dados** em A para ver o grupo. Os repasses B e B2.2 têm formulários próprios. **Usar dados já salvos** aproveita os campos correspondentes da mesma ficha apenas nos espaços vazios. No segundo repasse, o valor registrado em B tem prioridade sobre o de A. Itens N/A ficam de fora.
- Em **Acidente / Incidente Aeronáutico** e **Ameaça de Bomba a bordo**, **Preencher dados** reúne os campos dos itens 6 e 1.b, respectivamente. A ficha de **Combustível** oferece os mesmos formulários ao incorporar a Assistência.
- **Enter** avança entre campos. O destaque na página original acompanha o campo ativo. **Salvar dados** mantém os estados dos subitens e dos contatos. Ao abrir um subitem pendente, é possível salvar e concluir apenas aquele subitem. Para corrigir, clique no valor do resumo ou em **Editar dados**. Ao trocar de etapa, use **Retomar** ou **Rascunho** para continuar a edição. A revisão avisa sobre rascunhos. Eles ficam na memória da página e se perdem ao recarregar, fechar ou encerrar a sessão. **Cancelar** descarta a edição atual. Em **Foco**, a edição continua individual.
- Nas demais etapas, os botões de contato registram a hora UTC. Toque de novo para desfazer o registro. **Concluir** e **N/A** resolvem o item separadamente.
- Os sete campos médicos salvos ficam no armazenamento da aba durante a sessão, são removidos ao encerrar ou descartar e ficam fora do TXT. **Anotar** abre o campo na própria etapa. Use **Salvar** ou **Enter** para registrar. As anotações livres e os campos das demais fichas são guardados no navegador e entram no TXT.
- Em **Emergência por Combustível**, **Ver ficha PDF** no item 1 consulta a assistência. **Usar checklist nesta sessão** incorpora os itens da ficha 7.1.1 ao registro em andamento, com o mesmo cronômetro. **Retomar checklist** volta ao primeiro item pendente sem duplicar a ficha.
- Os PDFs individuais ficam em `public/pdfs/fichas/`. O índice `src/data/protocols/fichas.json` liga cada recorte ao arquivo e às folhas de origem. Para verificar a extração, use `python scripts/extract-fichas.py --check` com PyMuPDF. O build usa os PDFs já extraídos.
- As páginas de consulta em `public/pdfs/previas/` seguem a ordem dos recortes. Uma folha de origem pode gerar dois recortes. Para recriar apenas as imagens e o índice `previas.json` a partir dos PDFs locais, use `python scripts/extract-fichas.py --previews-only`. Ao mudar a fonte ou os recortes, revise também `trechos-app.json` e `trechos-avsec.json`. Cada destaque referencia o índice da página a partir de zero, a posição vertical e a altura em frações da página.
- Há uma divergência sinalizada no Anexo 6, item 4.APP. O PDF local inclui “Chefe do Órgão” e a transcrição do aplicativo omite esse destinatário. A revisão do conteúdo está pendente.

O Apoio Operacional reproduz os documentos do repositório. A revisão da interface e dos recortes não valida a vigência dos procedimentos.

## Build web

```bash
npm run build
```

Esse comando gera `dist/`, usado pelo GitHub Pages.

Para gerar a versao offline em arquivo unico:

```bash
npm run build:single
```

Esse comando gera `dist-single/index.html`.

## Dados

Os dados usados pelo frontend ficam em `src/data/` e nos arquivos GeoJSON em `src/`.

Fonte principal:

- GeoAISWEB/DECEA WFS para aerodromos, helipontos, fixos, FIR, TMA e CTR.
- ROTAER/AISWEB e consultado pelo `data:check` para acompanhar D-AMDT, vigencia e metadata do PDF oficial.

Scripts disponiveis:

```bash
npm run data:check
npm run data:sync
npm run sync-data
npm run sync-aerodromes
npm run sync-waypoints
npm run sync-airspace
```

Observacao: os dados duplicados em `src-tauri/data_*.json` pertencem ao legado Tauri e nao sao a fonte principal da versao web.

## Tauri legado

O projeto Tauri foi mantido em `src-tauri/` para reaproveitamento futuro, mas esta fora do fluxo normal. O workflow de release desktop tambem foi marcado como legado e roda apenas manualmente.

Antes de reativar o desktop, revisar:

- versoes em `package.json`, `src-tauri/tauri.conf.json` e `src-tauri/Cargo.toml`;
- sincronizacao dos dados entre `src/data/` e `src-tauri/data_*.json`;
- toolchain Rust/Tauri;
- assinatura e updater.

## Monitoramento

O workflow `.github/workflows/check-data.yml` roda diariamente e executa:

```bash
node scripts/check-data.mjs --fail-on-change
```

A checagem compara os nove campos importados de cada AD e heliponto por ICAO, mesmo sem alteração de contagem ou emenda. As demais camadas continuam com a verificação de resumos e a revalidação completa a cada sete dias. Uma resposta de ADs incompleta, duplicada ou inválida interrompe a sincronização.

O workflow `.github/workflows/update-data.yml` repete a checagem de forma independente. Quando necessário, executa `npm run data:sync`, confere a base, roda `npm test` e valida as versões web e offline. Publica os dados diretamente na branch padrão e aciona o GitHub Pages. Uma revalidação sem alteração dos dados atualiza a data de sincronização sem disparar aviso de novo download.

Em **Configurações → Dados aeronáuticos**, a emenda é a da camada de ADs. A sincronização é a última coleta completa confirmada, em horário de Brasília. O indicador compara o conteúdo carregado com o publicado pelo ATC Tools. Ele não atesta a vigência operacional dos dados. A cópia offline continua disponível sem conexão e requer novo download quando os dados ou o aplicativo mudam.

Os ADs do GeoAISWEB têm prioridade. Valores locais só completam campos ausentes de localidades que ainda constam na fonte. A camada de ADs não fornece declinação magnética. O Radiais usa a referência cadastrada quando disponível e identifica as estimativas na tela.
