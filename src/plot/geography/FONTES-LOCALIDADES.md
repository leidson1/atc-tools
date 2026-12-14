# Localidades cartográficas

`cities.json` contém [nome, longitude, latitude], em graus decimais, capital primeiro. São pontos indicativos da sede, sem pretensão de delimitar a área urbana. Fontes consultadas em 14/12/2026:

- Palmas: sede municipal 10°11′04″ S, 48°20′01″ O, Prefeitura de Palmas, Decreto nº 1.669/2018, plano anexo: https://www.palmas.to.gov.br/wp-content/uploads/2024/01/Decreto_no_1669_2018.pdf
- Porto Nacional: sede municipal 10°42′28″ S, 48°25′01″ O, Prefeitura de Porto Nacional, Plano Municipal de Educação: https://esic.portonacional.to.gov.br/wp-content/uploads/2025/01/PME-VOLUME-I.pdf
- Miracema do Tocantins: latitude -9,57; longitude -48,39, IBGE, Mapa Municipal Estatístico 2022: https://geoftp.ibge.gov.br/cartas_e_mapas/mapas_para_fins_de_levantamentos_estatisticos/censo_demografico_2022/mapas_municipais_estatisticos/TO/miracema_do_tocantins_1713205/miracema_do_tocantins_1713205_mme_a0.pdf
- Tocantínia: latitude -9,57; longitude -48,38, IBGE, Mapa Municipal Estatístico 2022: https://geoftp.ibge.gov.br/cartas_e_mapas/mapas_para_fins_de_levantamentos_estatisticos/censo_demografico_2022/mapas_municipais_estatisticos/TO/tocantinia_1721109/tocantinia_1721109_mme_a0.pdf

As posições IBGE divulgadas nos mapas consultados estão arredondadas a duas casas decimais; não indicam precisão de rua. Graus/minutos/segundos das duas primeiras sedes foram convertidos para decimal e arredondados a seis casas.

Para as demais localidades, `municipios.json` contém nome, longitude, latitude e indicador de capital. Dados de https://github.com/kelvins/municipios-brasileiros (consulta em 14/12/2026), sob a licença reproduzida em `MUNICIPIOS-LICENSE.txt`. Excluíram-se os quatro códigos IBGE das localidades já descritas. Os nomes são filtrados de acordo com a escala e a disponibilidade de espaço.

O arquivo `FONTES-AGUA-PJ.md` documenta as margens, as ilhas e as vias do recorte de Palmas.
