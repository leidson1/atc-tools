# Apoio Operacional

[Início](../README.md) · [Abrir as fichas](https://leidson1.github.io/atc-tools/?modulo=apoio) · [Guia do mapa](guia-de-uso.md)

O catálogo reúne 13 fichas em cinco grupos. Cada grupo tem título e cor. A busca aceita nome, cor ou número do anexo. Você pode consultar um documento sem criar um registro.

![Catálogo do Apoio com busca, cinco grupos de fichas e acesso aos PDFs.](imagens/apoio.png)

> **Limite conhecido.** No Anexo 6, item 4.APP, a transcrição do aplicativo omite um destinatário presente no PDF local. A revisão do conteúdo está pendente. Os testes dos arquivos conferem a extração e a interface, sem validar a vigência ou a aplicabilidade de nenhum procedimento.

## Consultar ou iniciar

| Escolha | O que acontece |
| --- | --- |
| **Original** no grupo | Abre o documento que deu origem às fichas daquele grupo. |
| **PDF** na linha da ficha | Abre as páginas da ficha sem iniciar uma sessão. |
| Nome da ficha | Inicia uma sessão com o checklist como primeira tela. |
| **Ficha PDF** durante a sessão | Mostra as páginas de origem e preserva o progresso. Se o visor não abrir, use **Abrir em outra aba** ou **Baixar PDF**. |
| **Retomar** no catálogo | Reabre a sessão disponível no navegador. Confira o título e o horário antes de continuar. |

## Trabalhar por etapa

Em **Checklist**, a lista aparece ao lado da ficha no computador. Selecione a etapa para realçar a passagem correspondente. Em telas maiores, o trecho destacado também pode ser selecionado na página. Use **Ampliar** para ler a ficha em tamanho maior. No celular, a lista fica acima da página.

**Foco** mostra um item por vez com **Anterior** e **Próximo**. **Pendentes** filtra a lista. **Orientações** reúne a introdução e as notas quando disponíveis. Para identificar um operador fictício durante um exercício, abra **⋯ → Identificar operador**.

- **Concluir** marca a etapa e registra a hora UTC. **N/A** indica que o item foi considerado não aplicável no exercício. **Desfazer** reabre a etapa.
- **Anotar** abre a edição na própria etapa. **Salvar** ou **Enter** grava a anotação. **Cancelar** abandona a edição corrente.
- Nos formulários, **Enter** avança entre campos. O destaque acompanha o campo ativo. **Salvar dados** mantém a situação dos subitens e contatos. Quando disponível, a ação de salvar e concluir afeta apenas o item indicado.
- Para corrigir um valor, clique nele no resumo ou use **Editar dados**. **Retomar** e **Rascunho** recuperam uma edição ainda aberta na página.

## Exemplo sem dados reais

Em **Emergência Médica**, abra **Preencher** no item A. Use dados inventados. **Só salvar** mantém o item pendente. **Salvar e concluir A** registra os dados e avança ao próximo item pendente. Para testar uma correção, use **Editar** na etapa ou **Editar dados** no resumo.

Os botões de contato **registram ações no exercício**. Eles não enviam mensagens nem realizam chamadas. Na ficha médica, **Confirmar TWR-PJ** conclui somente B e **Confirmar APOC** conclui somente B.i. Desfazer remove apenas a confirmação vinculada àquela etapa. Nas demais etapas, um contato pode registrar a hora sem concluir o item. Confira o estado da etapa na lista.

### Formulários agrupados e fichas vinculadas

- Em **Assistência às aeronaves em emergência**, **Dados** edita um subitem e **Preencher dados** em A reúne o grupo. Os repasses B e B2.2 têm formulários próprios. **Usar dados já salvos** preenche apenas campos vazios da mesma ficha. No segundo repasse, B tem prioridade sobre A. Itens N/A ficam de fora.
- Nas fichas de acidente e de ameaça a bordo, **Preencher dados** reúne os campos de 6 e 1.b, respectivamente.
- Em **Emergência por Combustível**, **Ver ficha PDF** no item 1 abre a referência de Assistência. **Usar checklist nesta sessão** incorpora a ficha 7.1.1 ao registro e mantém o cronômetro. **Retomar checklist** volta ao primeiro item pendente sem duplicar a ficha.

## Privacidade e registro

Use informações fictícias para testar. Não envie registros reais, capturas identificáveis ou arquivos TXT em uma issue pública.

| Informação | Onde fica | Entra no TXT? |
| --- | --- | --- |
| Sete campos específicos do formulário médico | Armazenamento da aba durante a sessão. São removidos ao encerrar ou descartar. | Não |
| Identificação informada, anotações salvas, horários e demais formulários | Registro da sessão no navegador | Sim |
| Edição em rascunho | Memória da página. Pode se perder ao recarregar, fechar ou encerrar. | Salve antes de exportar. |
| TXT baixado | Arquivo independente no dispositivo | Continua no dispositivo depois de encerrar. |

**Atenção às anotações livres.** Se você copiar conteúdo médico para uma anotação, o texto passa a fazer parte do registro exportável. O que vale para os sete campos protegidos não se estende às anotações.

Em **Registro**, confira os horários e as ações. Em **Revisar e encerrar**, revise pendências e rascunhos. **Exportar sem finalizar** baixa uma cópia mantendo a sessão aberta. Sair para o catálogo permite retomar a sessão. Encerrar ou descartar remove a sessão salva pelo aplicativo.

Se o navegador bloquear o armazenamento local, o progresso pode se perder. Confira os avisos da própria tela. Para manter e verificar os documentos do catálogo, consulte [Manutenção das fichas](desenvolvimento.md#manutenção-das-fichas).
