# ATC Tools

ATC Tools e um app web para consultas de radial, rota, FIR/TMA/CTR e aerodromos, com dados locais para uso online ou em bundle offline.

## Alvo principal

O produto principal deste repositorio e a versao web publicada pelo GitHub Pages:

- Online: https://leidson1.github.io/atc-tools/
- Download offline: https://leidson1.github.io/atc-tools/offline/
- Workflow principal: `.github/workflows/deploy-pages.yml`

A pasta `src-tauri/` esta preservada apenas como legado. Ela nao e o caminho principal de build ou release hoje.

## Módulos da versão 0.14

- [Radiais](https://leidson1.github.io/atc-tools/) mostra a radial e a distância junto ao cursor. Em Palmas, o mapa local entra por padrão se não houver preferência salva. A carta de fundo continua selecionável.
- [Plotagem Manual](https://leidson1.github.io/atc-tools/?modulo=plotagem) abre com a base escolhida e sem marcações. O botão de exemplo cria três pontos fictícios. Use N para nova marcação, P para posição, D para direção, R para radial e E para régua. O desenho fica na memória da aba por base e se perde ao recarregar. Recurso de estudo, sem vigilância ou uso para separação de tráfego.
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
