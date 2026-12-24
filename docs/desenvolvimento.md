# Desenvolvimento e dados

[Início](../README.md) · [Contribuir](../CONTRIBUTING.md) · [Fontes e licenças](fontes-e-licencas.md)

O produto principal é uma aplicação web estática em JavaScript, com Vite e Leaflet. A versão web e o HTML offline usam o mesmo código. O mapa local lê os dados distribuídos com o aplicativo. Para começar, não é necessário sincronizar as fontes, instalar Rust nem configurar um servidor de dados.

## Executar localmente

Use Git e Node.js 24 com npm, como nos fluxos de integração do projeto.

```sh
git clone https://github.com/leidson1/atc-tools.git
cd atc-tools
npm ci
npm run dev
```

Abra [http://localhost:1420/atc-tools/](http://localhost:1420/atc-tools/). Se a porta estiver em uso, siga o endereço mostrado pelo Vite. Para entrar diretamente no Apoio, acrescente `?modulo=apoio`. O endereço `?modulo=plotagem` abre o mapa unificado.

| Comando | Resultado |
| --- | --- |
| `npm test` | Executa os testes com o executor nativo do Node.js. |
| `npm run build` | Compila o site em `dist/`, incluindo `version.json`. |
| `npm run preview` | Serve a última compilação web localmente. Abra a URL informada no terminal. |
| `npm run build:single` | Gera `dist-single/index.html`. Abra esse arquivo diretamente no navegador para conferir a cópia offline. |

A [configuração do Vite](../vite.config.js) usa `/atc-tools/` como caminho da versão web e caminhos relativos no arquivo único. O [script de compilação offline](../scripts/build-single.mjs) ativa esse modo. As fichas, os documentos de origem e as imagens de consulta entram no HTML. Evite incluir `dist/`, `dist-single/` e `node_modules/` no controle de versão.

## Onde alterar

| Área | Arquivos de entrada |
| --- | --- |
| Inicialização e troca de base | [main.js](../src/main.js), [welcome.js](../src/welcome.js) e [settings.js](../src/settings.js) |
| Consulta e representação no mapa | [api.js](../src/api.js), [trajectory.js](../src/trajectory.js), [map.js](../src/map.js) e [results-panel.js](../src/results-panel.js) |
| Painel, atalhos e desenhos | [plot.js](../src/plot/plot.js), [view.js](../src/plot/view.js), [drawing.js](../src/plot/drawing.js) e [consultation.css](../src/plot/consultation.css) |
| Rota, régua e cruzamentos | [route-editor.js](../src/plot/route-editor.js), [route-parser.js](../src/lib/route-parser.js), [route-station.js](../src/lib/route-station.js) e [route-airspace.js](../src/lib/route-airspace.js) |
| Referência magnética e geometria | [magnetic.js](../src/lib/magnetic.js), [plot-reference.js](../src/lib/plot-reference.js), [plot-geometry.js](../src/lib/plot-geometry.js) e [geo-trajectory.js](../src/lib/geo-trajectory.js) |
| Cartografia e preferências | [Mapa local](../src/plot/basemap.js), [fundos online](../src/basemap.js), [camadas](../src/lib/map-display.js) e [geografia](../src/plot/geography/) |
| Catálogo e fichas | [ops-catalog.js](../src/ops-catalog.js), [ops-support.js](../src/ops-support.js), [ops-documents.js](../src/ops-documents.js) e [protocolos](../src/data/protocols/) |
| Verificação de versão | [version-indicator.js](../src/version-indicator.js), [data-status.js](../src/lib/data-status.js) e [metadados](../src/data/metadata.json) |

## Verificar uma alteração

1. Execute os testes e as duas compilações. Para conferir uma regra isolada, por exemplo, execute `node --test tests/plot-reference.test.mjs`.
2. Com `SBPJ` como base, consulte `ANDOG`. Troque a origem para `SWEJ`. Meça os mesmos pontos na mesma ordem com a régua. Compare rumo e distância. Teste inverter e limpar.
3. Carregue as três aeronaves fictícias. Faça uma busca distante, abra **Detalhes** e volte. Confira a seleção e o enquadramento. Teste **N**, **P** e **H** e uma atualização com proa vazia.
4. Confira o painel flutuante no computador e a abertura por baixo no celular. No Apoio, teste o catálogo e uma sessão fictícia. Não use dados pessoais.
5. Desligue a rede antes de abrir o arquivo único. Confira a consulta, o mapa local, os avisos de licença, uma ficha e o PDF correspondente. Use uma nova aba para não confundir dados em memória com persistência.

## Atualização das bases

A versão web lê [aeródromos e helipontos](../src/data/aerodromes.json), [fixos](../src/data/waypoints.json), [aerovias](../src/data/airways.json) e os limites de [FIR](../src/fir-boundaries.json), [TMA](../src/tma-boundaries.json) e [CTR](../src/ctr-boundaries.json). A referência de declinação usa valores disponíveis no cadastro ou uma estimativa com a [base magnética local](../src/data/magvar.json).

| Comando | Efeito |
| --- | --- |
| `npm run data:check` | Consulta as fontes externas e compara com a cópia local. |
| `node scripts/check-data.mjs --fail-on-change` | Retorna código 2 quando há diferença ou necessidade de revalidação. Os fluxos automatizados distinguem esse resultado de falhas de acesso. |
| `npm run data:sync` | Atualiza os arquivos locais. É um atalho para `npm run sync-data`. Revise as diferenças antes de publicar. |
| `npm run sync-aerodromes`, `npm run sync-waypoints`, `npm run sync-airspace` e `npm run sync-airways` | Executam uma etapa de importação. Para conferir a consistência do conjunto, use a checagem completa. |

O [verificador](../scripts/check-data.mjs) acompanha a emenda e a vigência informadas pelo ROTAER e as camadas do GeoAISWEB. Compara os nove campos importados dos aeródromos e helipontos por código, mesmo quando a contagem não muda. Também compara o conteúdo integrado das duas [camadas de aerovias](dados-de-aerovias.md). As demais camadas passam por conferência de resumos e revalidação completa com limite de sete dias. Uma resposta de aeródromos ou aerovias parcial, duplicada ou inválida interrompe a atualização.

O cadastro do GeoAISWEB tem prioridade. Os complementos locais só preenchem lacunas de localidades que ainda constam na fonte. O aplicativo exibe a emenda da camada de aeródromos e a última coleta completa confirmada em horário de Brasília. O indicador compara a cópia com a publicação do ATC Tools. Ele não certifica a vigência dos dados.

### Automações do GitHub

- [Check Official Data](../.github/workflows/check-data.yml) está agendado para 11h UTC. Verifica os dados sem publicar.
- [Update Official Data](../.github/workflows/update-data.yml) está agendado para 11h30 UTC. Repete a checagem e, quando há mudanças, sincroniza em uma pasta temporária, confere a base, executa os testes e gera os dois formatos. Se houver diferenças, grava na branch padrão e aciona a publicação. Falhas de acesso à fonte podem impedir a atualização.
- [Deploy to GitHub Pages](../.github/workflows/deploy-pages.yml) é acionado por envio a `master` ou `main` e também permite execução manual. Gera o site, a página de download e `offline/atc-tools-offline.html`. O procedimento diário dispara esse fluxo explicitamente após gravar com o token da automação.

Quando uma camada do GeoAISWEB já traz em `emenda` a data do dia seguinte em UTC, a checagem retorna o código 6. Os dois fluxos registram um aviso de espera e a atualização preserva os arquivos publicados. Na próxima execução, a fonte é consultada novamente. O campo informativo `emenda_futura` não dispara essa espera. Datas antecipadas em mais de um dia, respostas incompletas e conflitos entre trechos continuam gerando erro.

O identificador de conteúdo depende dos seis arquivos de dados listados em [vite.config.js](../vite.config.js). Uma mudança apenas na data de coleta pode atualizar os metadados sem pedir um novo download. A cópia offline tenta ler o `version.json` publicado quando há conexão. Ela nunca substitui o arquivo no computador.

## Manutenção das fichas

Os [PDFs individuais](../public/pdfs/fichas/) são recortes dos documentos em [public/pdfs](../public/pdfs/). O [índice](../src/data/protocols/fichas.json) relaciona cada ficha às folhas da fonte. O projeto usa os arquivos já gerados. O comando a seguir confere a extração e requer Python com PyMuPDF.

```sh
python scripts/extract-fichas.py --check
```

Para recriar apenas as imagens e o [índice das prévias](../src/data/protocols/previas.json) a partir dos PDFs locais, use `python scripts/extract-fichas.py --previews-only`. Uma folha pode gerar dois recortes. Se mudar o documento ou o recorte, revise os [destaques APP](../src/data/protocols/trechos-app.json) e [AVSEC](../src/data/protocols/trechos-avsec.json). Cada trecho indica uma página a partir de zero, posição vertical e altura em frações da página.

Confira também a [divergência conhecida no Anexo 6](apoio-operacional.md). A conferência dos arquivos não substitui a revisão da transcrição.

## Adaptar uma cópia

Se publicar em outro endereço, revise a base em [vite.config.js](../vite.config.js), o endereço de verificação e download em [version-indicator.js](../src/version-indicator.js), os links no aplicativo e no README e os destinos dos fluxos em [.github/workflows](../.github/workflows/). Verifique o armazenamento do navegador se hospedar cópias na mesma origem. Revise os [créditos e condições de reutilização](fontes-e-licencas.md).

Mudar a base pelo mapa altera a referência da consulta. As fichas, as referências locais da cartografia e os critérios de estimativa têm fontes próprias. Confira cada parte antes de adaptá-la a outra localidade.

## Componentes preservados

O [desktop Tauri](../src-tauri/README.md) é legado. O [fluxo desktop](../.github/workflows/build-release.yml) só roda manualmente. Antes de reativá-lo, confira versões, dados duplicados em `src-tauri/`, ambiente Rust, assinatura e atualização do instalador. Simulador APP e Treinar fraseologia permanecem pausados em [src/sim](../src/sim/) e [src/train](../src/train/), fora do fluxo principal.
