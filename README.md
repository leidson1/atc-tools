# ATC Tools

**[Abrir o mapa](https://leidson1.github.io/atc-tools/) · [Apoio Operacional](https://leidson1.github.io/atc-tools/?modulo=apoio) · [Baixar para usar offline](https://leidson1.github.io/atc-tools/offline/) · [Licença MIT](LICENSE)**

**Em que radial e a quantas milhas da base fica este ponto?** O ATC Tools foi pensado para esse tipo de consulta na torre de Palmas e permite escolher outros aeródromos. Digite um destino ou clique no mapa. No mesmo painel, você pode medir um trecho, desenhar trajetórias e estudar posições informadas manualmente.

![Consulta de SBPJ a ANDOG. O painel mostra a radial magnética e a distância, com o ponto marcado no mapa de Palmas.](docs/imagens/consulta.png)

> **Ferramenta de estudo.** O mapa não recebe vigilância radar nem emite alertas de conflito. Não use o aplicativo para controlar ou separar tráfego. Confira a vigência de cartas, dados e procedimentos nas fontes oficiais.

## Experimente em três passos

1. Abra o mapa e escolha `SBPJ`, o aeródromo de Palmas, como base. Você pode trocar a base depois.
2. Digite `ANDOG` em **Destino** e pressione **Enter**. Na imagem acima, `355/11.2` significa radial magnética de 355° e distância de 11,2 milhas náuticas.
3. Troque **Origem** para `SWEJ` e mantenha `ANDOG` no destino. A consulta passa a mostrar o rumo magnético inicial e a distância entre esses dois pontos. Use a casa para voltar à base ou as setas para inverter o trecho.

O **×** limpa o destino e o resultado. A origem, os desenhos e as aeronaves permanecem no mapa.

## O que você quer fazer?

| Tarefa | Como começar |
| --- | --- |
| Consultar a radial da base | Clique no mapa. Para consultar uma aeronave marcada, pressione **R** antes do clique. |
| Medir de A até B | Pressione **E** e clique nos dois pontos. A [Régua](docs/imagens/regua.png) encaixa nos pontos da consulta. |
| Desenhar vários trechos | Pressione **T**, clique nos vértices e finalize com **Enter**. Em **Gerenciar**, dê um nome ao traçado ou apague uma linha. |
| Montar uma rota | Abra [Rota](docs/guia-de-uso.md#rota) com **G**, cole `SINOV Z84 LIBEC` e pressione **Enter**. Clique para acrescentar pontos livres, arraste a linha para inserir um ponto ou use **+ Ponto** para informar radial e distância. |
| Estudar um cruzamento | Escolha **Focar na terminal** para ver cada passagem e a menor distância à base. Passe o mouse sobre a linha para [medir o percurso](docs/guia-de-uso.md#terminal-e-distância-ao-longo-da-rota). |
| Examinar ingressos em FIR e TMA | Abra **FIR/TMA** na rota. A [janela de ingressos](docs/imagens/ingressos.png) distingue a distância desde a origem da distância até a base. |
| Experimentar a plotagem | Clique em **Ver exemplo** para carregar três aeronaves fictícias. Use **N** para criar, **P** para atualizar a posição e **H** para alterar a proa. |
| Explorar as fichas | Abra **Apoio** e procure por nome, cor ou anexo. **PDF** abre a ficha sem iniciar uma sessão. |

| [Plotagem manual](docs/guia-de-uso.md#plotagem-manual) | [Apoio Operacional](docs/apoio-operacional.md) |
| --- | --- |
| [![Mapa escuro com três aeronaves fictícias e o histórico da selecionada](docs/imagens/plotagem.png)](docs/imagens/plotagem.png) | [![Catálogo com 13 fichas em cinco grupos identificados por título e cor](docs/imagens/apoio.png)](docs/imagens/apoio.png) |
| Acompanhe o histórico da posição selecionada e ajuste as [camadas do mapa](docs/imagens/camadas.png). | Consulte a página original ao lado do checklist, anote na própria etapa e revise o registro da sessão. |

## Para usar sem internet

Na [página de download](https://leidson1.github.io/atc-tools/offline/), salve `atc-tools-offline.html` e abra o arquivo no navegador. O mapa local, as consultas, as fichas e seus PDFs estão incluídos. Os mapas online e a verificação de atualizações precisam de conexão.

O arquivo baixado é uma cópia. Para receber uma nova versão, baixe-o novamente. **Recarregar a página apaga as marcações do mapa.** O Apoio tem [regras próprias de armazenamento e exportação](docs/apoio-operacional.md#privacidade-e-registro).

## Para desenvolver

Estes comandos usam Git e Node.js 24.

```sh
git clone https://github.com/leidson1/atc-tools.git
cd atc-tools
npm ci
npm run dev
```

Abra [localhost:1420/atc-tools/](http://localhost:1420/atc-tools/) ou o endereço informado pelo Vite. A aplicação web usa JavaScript e Leaflet. Os dados necessários para começar já estão no repositório.

- [Guia de uso](docs/guia-de-uso.md) reúne exemplos, atalhos, camadas, estimativas e limites dos cálculos.
- [Apoio Operacional](docs/apoio-operacional.md) explica sessões, formulários, PDFs, privacidade e uma divergência de transcrição conhecida.
- [Desenvolvimento e atualização dos dados](docs/desenvolvimento.md) descreve testes, geração do arquivo offline, fontes e publicação.
- [Como contribuir](CONTRIBUTING.md) orienta o envio de sugestões, relatos de erro e mudanças no código.

## Licença e reutilização

Você pode usar, estudar, modificar, combinar e redistribuir o código do ATC Tools, inclusive em produtos comerciais, sob a [licença MIT](LICENSE). Mantenha os avisos de autoria e de permissão nas cópias ou partes substanciais. O software é fornecido sem garantia.

Dados aeronáuticos, cartografia, documentos, imagens derivadas e bibliotecas têm origens e condições próprias. Antes de redistribuir uma cópia com esses materiais, veja [Fontes e licenças](docs/fontes-e-licencas.md).

Mapas das capturas com dados de Natural Earth, IBGE, Municípios Brasileiros e © [contribuidores do OpenStreetMap](https://www.openstreetmap.org/copyright).
