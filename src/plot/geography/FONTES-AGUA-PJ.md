# Geografia offline de Palmas: fontes e representação

## Água

`water-pj.json` deriva de dados © colaboradores do OpenStreetMap, disponíveis sob a Open Database License (ODbL) 1.0: https://www.openstreetmap.org/copyright e https://opendatacommons.org/licenses/odbl/1-0/.

Extração via Overpass API em 14/12/2026; base OSM indicada pela resposta: 2026-12-14T07:09:35Z. Foram usadas as relações completas [Reservatório UHE Luís Eduardo Magalhães (Lajeado), 2758861](https://www.openstreetmap.org/relation/2758861) e [Rio Tocantins, 4287103](https://www.openstreetmap.org/relation/4287103). Os segmentos de cada relação foram ligados por extremos coincidentes; coordenadas WGS84 foram arredondadas a seis casas decimais. Não houve desenho manual nem simplificação.

Formato: `[[papel, [[longitude, latitude], ...]], ...]`. Papel `0` indica anel externo; `1` indica ilha/furo. Os anéis estão fechados. Os primeiros 73 pertencem ao reservatório e os restantes ao rio. Preencher cada grupo com regra `evenodd`, preservando os furos; não preencher cada anel individualmente. Os vetores representam o mapeamento colaborativo no momento da extração e não uma medição atual da lâmina de água. A atribuição visível deve conter “© contribuidores do OpenStreetMap” com link para https://www.openstreetmap.org/copyright.

## Vias

`roads-pj.json` foi obtido do OpenStreetMap pela Overpass API em 14/12/2026 (base 2026-12-14T07:12:33Z), com a mesma atribuição e licença acima. Consulta de vias `highway=trunk|primary|secondary` que intersectam a caixa sul -10.31, oeste -48.43, norte -10.12, leste -48.27. Como são linhas OSM completas, algumas extrapolam essa caixa. Foram mantidos todos os pontos, arredondados a seis casas decimais. Formato `[[classe, [[longitude, latitude], ...]], ...]`: 0 = trunk, 1 = primary, 2 = secondary. Não há garantia de completude e classificação pode mudar; mostrar apenas em zoom compatível.
