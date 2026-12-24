# Base local de aerovias

A ferramenta Rota usa os segmentos de aerovias inferiores e superiores do GeoAISWEB, do DECEA, e as coordenadas dos respectivos extremos. A base é incorporada à versão offline para exercícios de interpretação de rotas.

## Fontes

Camadas oficiais do serviço WFS 2.0.0 (EPSG:4326), consultadas em 21/12/2026. A extração foi obtida na emenda de 26/11/2026, com a emenda seguinte indicada pelo serviço para 24/12/2026.

| Camada | Trechos recebidos | Fonte |
| --- | ---: | --- |
| Aerovias inferiores | 936 | [ICA:vw_aerovia_baixa_v2](https://geoaisweb.decea.mil.br/geoserver/ICA/wfs?service=WFS&version=2.0.0&request=GetFeature&outputFormat=application%2Fjson&srsName=EPSG%3A4326&typeNames=ICA%3Avw_aerovia_baixa_v2&count=5000) |
| Aerovias superiores | 3043 | [ICA:vw_aerovia_alta_v2](https://geoaisweb.decea.mil.br/geoserver/ICA/wfs?service=WFS&version=2.0.0&request=GetFeature&outputFormat=application%2Fjson&srsName=EPSG%3A4326&typeNames=ICA%3Avw_aerovia_alta_v2&count=5000) |

O resultado contém 264 designadores de aerovias, 3979 trechos e 2289 extremos únicos (2225 waypoints, 46 VOR, 12 DVOR e 6 NDB). As ocorrências repetidas de cada identificador apresentam a mesma coordenada e o mesmo tipo na emenda consultada. As sequências oficiais podem conter saltos numéricos. Os trechos recebem a ordem da fonte e conservam os extremos e o sentido de circulação (`BOTH`, `FORWARD` ou `REVERSE`, este último convertido de `BACKWARD` no GeoAISWEB).

## Atualização e uso

- Uma aerovia pode ter trechos distribuídos pelas duas camadas. Na emenda de 24/12/2026 isso ocorreu em UZ44, UN741 e UM654. O importador confere a camada de cada trecho e só reúne segmentos com o mesmo designador, a mesma chave oficial (`airway_pk`) e a mesma emenda. A sequência precisa ser contínua pelos extremos publicados. A visualização é horizontal e não verifica limites verticais.
- `npm run sync-airways` atualiza `src/data/airways.json`. A sincronização valida as duas coleções juntas, verifica contagem de trechos, emenda vigente, extremos, orientação e sequência, e só então substitui o arquivo local. `npm run sync-airways -- --check` compara sem gravar.
- A checagem geral de fontes compara o conteúdo da base de aerovias. `npm run data:sync` incorpora a atualização de aerovias ao fluxo das demais fontes oficiais.
- A base compacta conserva somente identificadores, coordenadas dos extremos, tipo dos pontos, designadores, ordem e sentido dos segmentos. A fonte também fornece campos como limites verticais, observações, rumos e geometria intermediária. Esses campos não integram o recorte usado na interpretação de rotas.

O recorte serve a exercícios. A rota resultante deve ser conferida com as cartas e publicações vigentes do [AISWEB](https://aisweb.decea.mil.br/) e suas condições operacionais. Consulte também [Fontes e licenças](fontes-e-licencas.md) para os créditos dos dados e as condições de reutilização.
