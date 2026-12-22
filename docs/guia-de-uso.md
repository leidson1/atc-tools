# Radiais e Plotagem

[Voltar ao início](../README.md) · [Abrir o mapa](https://leidson1.github.io/atc-tools/) · [Guia do Apoio](apoio-operacional.md)

Este guia usa Palmas (`SBPJ`) e posições fictícias para mostrar como o aplicativo funciona. Os valores das telas ilustram a base de dados usada nas capturas. Não os utilize para navegação ou separação de tráfego.

## Primeira consulta

Na primeira abertura, informe o código ICAO do aeródromo, confira o nome e escolha **Iniciar**. A base atual aparece no topo do mapa. Clique nela para abrir as configurações e escolher outro aeródromo.

| O que você procura | O que preencher | O que o painel mostra |
| --- | --- | --- |
| Posição em relação à base | Mantenha a origem em `SBPJ` e digite `ANDOG` no destino. | Radial magnética da base e distância em milhas náuticas (NM). |
| Trecho entre dois pontos | Digite `SWEJ` na origem, pressione **Enter**, digite `ANDOG` e pressione **Enter**. | Rumo magnético inicial do trecho e distância. |
| Ponto sem código | Clique livremente no mapa. | Radial e distância a partir da base, mesmo que a consulta anterior tivesse outra origem. |
| Posição de uma aeronave do exercício | Pressione **R** e clique no ponto ou na etiqueta. | A consulta usa a posição marcada e preserva a ficha da aeronave. |

Os campos aceitam aeródromos, fixos e coordenadas. Ao digitar coordenadas, confira os hemisférios. O painel **Detalhes** dá mais espaço para consultar valores extensos e mostra o histórico e os dados do aeródromo.

### Ler e limpar o resultado

- **Copiar** leva a identificação e a leitura da radial para a área de transferência. A etiqueta no mapa pode ser arrastada para deixar o ponto visível.
- **Inverter** troca os extremos. Refaça a consulta para ler o novo rumo. A casa restaura a base como origem.
- **Base**, junto aos botões de zoom **+** e **−**, centraliza o mapa no aeródromo configurado e recupera o zoom inicial. A origem, o destino, a leitura e as marcações permanecem como estavam.
- **×** limpa a consulta e mantém a origem. **Limpar** na lista de aeronaves remove as aeronaves. **Desfazer** recupera a última alteração da plotagem.
- Uma consulta rápida preserva o enquadramento quando há aeronaves, medições ou traçados. **Detalhes** enquadra o resultado. Com aeronaves marcadas, **Voltar ao painel** recupera a vista anterior.

## Rota

Abra **Rota** ou pressione **G** fora dos campos de texto. Em **Exemplo**, veja como a [base de aerovias](dados-de-aerovias.md) interpreta `SINOV Z84 LIBEC`. A lista mostra o rumo magnético inicial e a distância de cada trecho, além da distância total. Selecione um ponto na lista ou no mapa para consultar a radial e a distância dele até a base.

- **Pelo teclado**. Cole a sequência do campo de rota do plano. Use espaços entre aeródromos, fixos, auxílios, coordenadas compactas, aerovias e trechos `DCT`. Também é possível colar a sequência no campo **Destino** da consulta rápida. **Enter** enquadra o percurso. A origem e o destino podem estar na sequência ou nos dois campos separados.
- **Pelo mapa**. Clique para acrescentar um ponto. Se houver uma referência visível por perto, escolha o código ou a posição livre. **Shift + clique** usa o local exato. Com **Destino** preenchido, o novo ponto entra antes dele. O botão direito também oferece **Adicionar à rota**.
- **Por posição**. Em **+ Ponto**, informe uma radial magnética da base e uma distância em NM, ou escolha **Coordenadas** e use um valor como `1015S04830W` ou `-10.25, -48.50`. Cada ponto livre recebe um nome local como `P01`.
- **Para editar**. Arraste um ponto para movê-lo ou puxe um trecho para inserir um desvio. Se a edição atingir uma aerovia, confirme a conversão do trecho afetado em pontos ligados diretamente. **Desfazer** recupera a versão anterior. Com o cursor no texto, **Ctrl+Z** edita o texto normalmente.
- **Para sair**. **Concluir** ou **Esc** conserva o desenho e libera o mapa para consultas, medições e plotagem. **Copiar** inclui os extremos e troca os nomes locais por coordenadas arredondadas ao segundo. A aba mantém uma rota por base até ser recarregada.

O aplicativo preserva indicações reconhecidas de velocidade e nível no texto, como `N0450F350`, sem simular o voo. Quando não identifica um ponto, o sentido de uma aerovia ou sua continuidade, interrompe o desenho e indica o problema. A visualização não interpreta procedimentos SID ou STAR, nem valida níveis, restrições ou autorizações. Use apenas para estudo.

### Terminal e distância ao longo da rota

Com a base em `SBPJ`, abra o exemplo e escolha **Focar na terminal**. O mapa enquadra a TMA Palmas. A lista indica o ingresso, a saída e a distância percorrida dentro da área. Se a rota começa ou termina no interior, o painel sinaliza essa condição. Se houver várias passagens, cada uma tem seu número e sua distância. O total soma somente as partes internas.

Selecione uma linha para destacar a posição. A radial magnética e a distância em linha direta usam a base como referência. A distância da origem acompanha os trechos da rota. **Mais perto** mostra o ponto de menor distância à base ao longo de toda a rota, inclusive entre dois fixos. Em **Espaços cruzados**, selecione outra TMA, CTR ou FIR. Em uma FIR, o mapa enquadra a parte percorrida.

Passe o mouse sobre a linha nas duas vistas ou depois de concluir. A etiqueta mostra a distância percorrida desde o primeiro ponto e a que resta até o último. No celular, toque na linha em **Focar na terminal** para medir sem inserir pontos. **Rota completa** retoma a edição. A régua é geométrica e não acompanha aeronaves.

O cálculo cruza o traçado horizontal com os limites disponíveis no mapa. Pode haver diferenças de arredondamento junto às bordas. Não há análise de limites verticais, horários ou condições de ativação.

## Régua e Traçado

Pressione **E** e clique em A e B. O cursor mostra a leitura enquanto você escolhe o segundo ponto. A régua mantém uma medição por vez. No exemplo abaixo, a consulta e a régua usam os mesmos pontos, na mesma ordem.

![SWEJ até ANDOG. A consulta e a Régua indicam 081 graus e 7,0 milhas náuticas.](imagens/regua.png)

Para desenhar mais de um trecho, use **T** e clique nos vértices. O cursor mede o trecho a partir do último ponto. **Enter**, **Concluir** ou dois cliques finalizam o desenho. **Gerenciar** mostra o comprimento total e permite destacar, renomear ou excluir um traçado. Salvar o nome em branco recupera a numeração.

A régua e o traçado encaixam nos pontos da consulta mesmo quando a camada de fixos está desligada. Uma busca rápida durante o desenho conserva os pontos já marcados. **Ctrl+Z** retira o último vértice do rascunho. **Esc** cancela o gesto atual.

### Qual é a referência magnética?

A radial usa o ponto de referência do aeródromo (ARP) e a declinação da base. Na consulta entre outros pontos, na régua e no traçado, o aplicativo usa a declinação do início de cada trecho. Quando falta um valor cadastrado, ele estima a declinação a partir das coordenadas. Consulte a indicação de DM nos detalhes. O cálculo de distância usa as coordenadas dos pontos.

### Distância até um ingresso

Na consulta de um trecho, escolha **FIR/TMA**. Para uma radial, abra **Detalhes → Ingressos em FIR/TMA**. A lista mostra onde o segmento desenhado entra nas regiões de informação de voo (FIR) e áreas de controle terminal (TMA) identificadas na base.

![Janela do trecho SBBR a ANDOG com o ingresso estimado na TMA Palmas e duas distâncias de referência.](imagens/ingressos.png)

No exemplo, **297 NM** é a distância aproximada percorrida desde `SBBR` até o ingresso estimado na TMA Palmas. **39,7 NM** é a distância entre esse ponto e a base `SBPJ`. A segunda leitura aparece para ingressos em TMA com referência disponível quando a base difere da origem.

O aplicativo amostra o trecho e considera ingressos a partir de 3 NM da origem. A lista descreve cruzamentos geométricos. A ausência de um item não comprova que a trajetória esteja livre de determinada área. Em **Detalhes**, a rota oferece **Parâmetros de voo** e **Linha do tempo** para hipóteses de estudo.

## Plotagem manual

Comece com **Ver exemplo**. A demonstração carrega três aeronaves fictícias. Clique em uma delas para ver até três posições anteriores. Os números junto aos pontos indicam os minutos UTC dos registros. Só a posição atual conserva o vetor de proa. Use **Ligar pontos** para exibir o percurso em amarelo.

![Exercício de três aeronaves com histórico limitado à selecionada, no tema escuro.](imagens/plotagem.png)

| Ação | Mouse | Teclado |
| --- | --- | --- |
| Criar uma aeronave | **Nova aeronave**, depois posição e proa no mapa | **N** |
| Atualizar a selecionada | **Nova posição** e clique no mapa | **P** |
| Alterar a proa | **Proa** ou dois cliques no ponto ou nos valores da etiqueta | **H** |
| Selecionar uma aeronave | Clique no ponto, na etiqueta ou na lista | **1** a **9**, na ordem da lista |
| Renomear | Dois cliques no nome ou clique no lápis da ficha | **Enter** confirma e **Esc** cancela |

### Exercício de atualização

1. Pressione **N**. Digite `080`, **Enter**, `50`, **Enter**, `270`, **Enter**. A ficha registra a posição e a proa do exemplo.
2. Pressione **P**. Digite `077`, **Enter**, `37,5`, **Enter**. Deixe **Proa** em branco e pressione **Enter**. A nova posição mantém a proa anterior.
3. Use **H** para alterar só a proa. Se quiser mudar posição e proa juntas, informe a nova proa no último campo de **P**.

Os campos numéricos aceitam vírgula ou ponto decimal. **Tab**, espaço e barra também avançam entre campos. Sem aeronaves, **P** inicia a primeira marcação. Os atalhos do mapa ficam suspensos enquanto você digita em um campo.

### Usar um fixo ou aeródromo

Em **N** ou **P**, escolha **Fixo ou AD** ou digite o código no campo Radial. A busca usa o catálogo local mesmo quando a camada está oculta. Um clique próximo de um ponto visível da carta encaixa nele. Confira o código junto ao cursor.

Após uma consulta a `SJ11`, **Em SJ11** preenche a posição atual. **Para SJ11** preenche o destino. Para partir de outro ponto, informe a radial e a distância ou escolha **Fixo ou AD** e digite o código da posição.

Em **Proa ou destino**, o código de um fixo ou aeródromo leva a linha contínua até esse ponto, assinalado com um círculo. O rumo inicial usa a declinação da base, sem correção de vento. Um clique livre define o fim do segmento. Uma proa em graus gera uma projeção gráfica de 20 NM. O tracejado é o prolongamento opcional.

Ao mudar a posição com **P**, deixar a proa em branco conserva o ângulo anterior. Se o traço apontava para um destino identificado, ele passa à projeção de 20 NM. Para recalcular o rumo até o mesmo destino, informe o código novamente.

### Botão direito

Com as ferramentas em repouso, clique com o botão direito na aeronave, na etiqueta ou na linha da lista para escolher **Nova posição** ou **Nova proa**. A ação vale para a aeronave clicada. Também é possível consultar a radial e iniciar uma medição ou um traçado nesse ponto.

Em um ponto livre do mapa, escolha **Consultar radial**, **Régua daqui**, **Traçado daqui** ou **Nova aeronave aqui**. O primeiro ponto já fica marcado. **Esc** fecha o menu. Durante o uso de uma ferramenta, o botão direito no mapa cancela o gesto.

### Estimativas opcionais

- **Estimar pela proa anterior** começa desmarcado. Com apenas radial ou distância, o sistema procura um cruzamento único à frente, entre 0,01 e 1.000 NM da base. Se houver duas soluções, nenhuma ou linhas coincidentes, complete os dois campos. O símbolo **≈** identifica a posição estimada. Se houver uma nova proa, ela vale a partir desse ponto.
- **GS (kt)** é a velocidade no solo em nós. Você pode preencher uma hipótese ou escolher **Ver perfis**. Na ficha, abra **Estimativas** para revisar a velocidade e os eventos previstos. Os tempos partem da marcação e consideram até 200 NM com velocidade e altitude constantes. O relógio não desloca a posição.
- A ferramenta usa uma projeção sobre um arco de círculo máximo. A referência de través no exercício de Palmas é o VOR PMS. Nas demais bases, o cálculo usa o ARP.

## Personalizar o mapa

Em **Camadas**, escolha a transparência do fundo, o marcador (**Ponto**, **Anel** ou **Losango**) e os formatos das etiquetas. A etiqueta do cursor pode ficar oculta. Nas aeronaves, `R070/39.2 NM` indica radial 070° e distância de 39,2 milhas náuticas.

![Painel Camadas com transparência de 35%, marcador em anel, etiquetas e controles das referências do mapa.](imagens/camadas.png)

O padrão exibe anéis de distância, cidades, aeródromos, nomes, FIR, TMA e zonas de controle (CTR). Rosa magnética, fixos e nome da TMA começam desligados. **Restaurar padrão** repõe as camadas e preserva o formato das etiquetas. As preferências ficam no navegador.

No computador, arraste a faixa superior do painel ou use as setas do teclado com a alça em foco. O **−** recolhe o painel. **Painel** o reabre. [No celular](imagens/celular.png), abra **Consulta e aeronaves** na base da tela e arraste a alça para mudar a altura.

## O que fica salvo

As marcações, os traçados e as consultas do mapa pertencem à aba e ficam separados por aeródromo. **Recarregar apaga a sessão do mapa.** O navegador pode conservar a base e as preferências de exibição. O [registro das fichas](apoio-operacional.md#privacidade-e-registro) segue regras próprias.

O [arquivo offline](https://leidson1.github.io/atc-tools/offline/) traz o mapa local e os dados do momento da geração. Quando houver conexão, abra **Configurações → Dados aeronáuticos** para comparar a cópia com a publicação. Uma nova versão exige um novo download.

[Fontes cartográficas e licenças](fontes-e-licencas.md) · [Relatar uma dificuldade](../CONTRIBUTING.md)
