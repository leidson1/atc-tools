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

### Registrar e atualizar posições

| Ação | Como usar |
| --- | --- |
| Nova aeronave | **N** ou **Nova aeronave**. Marque a posição e a proa no mapa ou digite os valores. |
| Nova posição | **P** ou **Nova posição**. Sem uma aeronave selecionada, abre a criação da primeira marcação. |
| Alterar só a proa (HDG) | **H** ou dois cliques no ponto ou nos valores da etiqueta. Digite a proa ou clique no mapa. |
| Editar o indicativo | Dois cliques no nome da etiqueta ou da lista. Na ficha, clique no nome com o lápis. |
| Selecionar uma aeronave | Clique na lista, no ponto ou na etiqueta. As teclas **1** a **9** seguem a ordem da lista. |

Digite `080` **Enter** `50` **Enter** `270` **Enter**. Os campos aceitam também Tab, espaço ou barra para avançar. Aceita-se vírgula ou ponto decimal. Em uma atualização, use `077` **Enter** `37,5` **Enter** **Enter** para manter a proa. Se preencher uma nova proa, ela vale a partir da posição atualizada.

O número pequeno junto de cada ponto é o minuto UTC do registro. Só a aeronave selecionada mostra até três posições anteriores e suas proas tracejadas. **Histórico** oculta ou exibe esses pontos. A opção **Ligar pontos** acrescenta uma linha amarela discreta, desligada por padrão.

### Estimativa opcional para estudo

Na atualização de uma aeronave que já tem proa, **Estimar pela proa anterior** permite informar só a radial ou só a distância. A opção começa desmarcada. O cálculo usa o arco de círculo máximo que parte da última posição com a proa anterior e a declinação da base, sem correção de vento. A projeção só é aceita com um único cruzamento à frente, de 0,01 a 1.000 NM da base. Se houver duas possibilidades, nenhuma ou coincidência de linhas, informe as duas medidas.

O sinal **≈** identifica uma posição estimada. Confira a prévia e confirme para registrar. Uma medida completa ou um clique no mapa registra a posição informada. Informar uma nova proa na mesma atualização não altera o cruzamento calculado.

### Medições e traçados

**E** mede entre dois pontos. **T** inicia um traçado. Clique nos vértices e use **Enter** ou **Concluir**. Durante o desenho, **Ctrl+Z** retira o último ponto e **Esc** cancela o gesto. Abra **Gerenciar** no rodapé do mapa para destacar um traçado pelo número e excluir o desejado pela lixeira. **Desfazer** ou **Ctrl+Z** recupera o traçado com seu número original.

As marcações e consultas ficam na memória da aba, separadas por aeródromo, até recarregar a página. O link `?modulo=plotagem` abre o painel de aeronaves. Para experimentar, escolha **Ver exemplo com 3 aeronaves**.

Ferramenta de estudo com posições fixas, sem vigilância ou alerta de conflito. Não usar para controle ou separação de tráfego.

## Acessos da versão 0.15

- [Radiais](https://leidson1.github.io/atc-tools/) mostra a radial e a distância junto ao cursor. Em Palmas, o mapa local entra por padrão se não houver preferência salva. A carta de fundo continua selecionável.
- [Plotagem Manual](https://leidson1.github.io/atc-tools/?modulo=plotagem) abre o mesmo mapa com a aba **Aeronaves** selecionada. O exemplo mostra três aeronaves fictícias para testar a seleção e o histórico.
- [Apoio Operacional](https://leidson1.github.io/atc-tools/?modulo=apoio) abre o catálogo. Na versão em arquivo único, os checklists funcionam sem internet. O PDF original é consultado online.

Simulador APP e Treinar fraseologia estão pausados. Os módulos em `src/sim/` e `src/train/` permanecem no repositório, fora do pacote publicado.

## Desenvolvimento

```bash
npm ci
npm run dev
```

O Vite sobe em `http://localhost:1420` por padrao.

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
