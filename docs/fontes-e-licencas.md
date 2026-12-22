# Fontes e licenças

[Início](../README.md) · [Texto da licença MIT](../LICENSE) · [Contribuir](../CONTRIBUTING.md)

## Reutilizar o código

O código próprio do ATC Tools e a documentação original que o acompanha estão sob a [licença MIT](../LICENSE). É permitido usar, adaptar, combinar, publicar, distribuir, sublicenciar e comercializar cópias do software. Mantenha os avisos de autoria e de permissão nas cópias ou partes substanciais. A licença inclui uma exclusão de garantias. Consulte o [texto de referência da Open Source Initiative](https://opensource.org/license/mit).

Para adaptar o projeto a outra localidade, comece pelo [guia de desenvolvimento](desenvolvimento.md#adaptar-uma-cópia). Se distribuir o aplicativo compilado, conserve também os avisos das dependências e dos dados incluídos. No mapa, **Ajuda (?) → Licenças** permite ler os textos do projeto, do Leaflet e da base de municípios, inclusive sem internet.

O campo `private: true` em [package.json](../package.json) evita que o aplicativo seja publicado por engano como pacote npm. O repositório GitHub é público.

## O que acompanha o aplicativo

A licença do projeto não concede, por si só, direitos sobre materiais de outros autores. As referências abaixo ajudam a separar código, dados, documentos e serviços. Verifique as condições de cada fonte antes de redistribuir esses materiais.

| Material | Origem e condições |
| --- | --- |
| Aerovias | Segmentos de alta e baixa e coordenadas de seus pontos, extraídos do GeoAISWEB do DECEA. Consulte as [camadas, a emenda e os limites de uso](dados-de-aerovias.md). |
| Mapa interativo | [Leaflet 1.9.4](https://github.com/Leaflet/Leaflet/blob/v1.9.4/LICENSE), BSD 2-Clause. Conserve o copyright, as condições e a exclusão de responsabilidade da biblioteca. |
| Municípios brasileiros | [Kelvin S. do Prado](https://github.com/kelvins/municipios-brasileiros), sob [licença MIT própria](../src/plot/geography/MUNICIPIOS-LICENSE.txt). A seleção e as adaptações estão nas [notas de localidades](../src/plot/geography/FONTES-LOCALIDADES.md). |
| Hidrografia e vias de Palmas | Dados © [contribuidores do OpenStreetMap](https://www.openstreetmap.org/copyright), sob [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Mantenha a atribuição no mapa. Consulte os [detalhes da extração](../src/plot/geography/FONTES-AGUA-PJ.md) e as condições aplicáveis à distribuição de uma base derivada. |
| Cartografia de referência | [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) disponibiliza seus dados em domínio público. Para Palmas, Porto Nacional, Miracema do Tocantins e Tocantínia, veja as [fontes municipais e do IBGE](../src/plot/geography/FONTES-LOCALIDADES.md). |
| Fundos online | As camadas de ruas, cinza e relevo usam serviços da Esri. A opção OpenStreetMap utiliza os servidores de mapas desse projeto. Veja os [provedores e créditos configurados](../src/basemap.js), os [termos da Esri](https://www.esri.com/en-us/legal/terms/full-master-agreement) e a [política de uso dos mapas do OSM](https://operations.osmfoundation.org/policies/tiles/). A cópia offline usa o mapa vetorial local. |
| Dados aeronáuticos | O [GeoAISWEB](https://geoaisweb.decea.mil.br/) fornece camadas importadas. O [ROTAER no AISWEB](https://aisweb.decea.mil.br/?i=aerodromos&tab=rotaer) é acompanhado na checagem. Os [metadados locais](../src/data/metadata.json) registram fontes e datas. |
| Fichas, PDFs e imagens de páginas | O [catálogo](../src/data/protocols/catalog.json) e o [índice de recortes](../src/data/protocols/fichas.json) identificam os documentos de referência. As transcrições, os recortes e as imagens derivam desses materiais. |
| Ferramentas de desenvolvimento | Consulte o [manifesto](../package.json), as [versões instaladas pelo npm](../package-lock.json) e os avisos de cada dependência. O projeto [Tauri](../src-tauri/README.md) usa um conjunto separado de dependências. |

A documentação deste repositório não comprova uma autorização geral de redistribuição dos dados aeronáuticos, das fichas ou de seus derivados sob MIT. Se quiser compartilhar apenas o código, verifique também o conteúdo que a compilação incorpora ao HTML. O arquivo offline contém dados, imagens e PDFs.

## Capturas e atribuição

As [capturas do guia](imagens/) foram feitas com o mapa local e posições fictícias. Preserve os créditos cartográficos ao reutilizá-las. A tela de Apoio mostra o catálogo sem nenhuma ocorrência preenchida. O projeto é uma ferramenta de estudo. A menção a órgãos, documentos ou provedores identifica as fontes e não implica endosso.

Encontrou um crédito impreciso ou uma condição que precisa de revisão? Abra uma [issue](https://github.com/leidson1/atc-tools/issues/new) com o caminho do arquivo e a fonte pública correspondente, sem dados pessoais.
