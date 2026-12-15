# Como contribuir com o ATC Tools

[Voltar ao projeto](README.md) · [Abrir uma issue](https://github.com/leidson1/atc-tools/issues/new) · [Preparar o ambiente](docs/desenvolvimento.md)

Uma contribuição pode começar com uma consulta difícil de ler, um atalho que não respondeu ou um passo do guia que deixou dúvida. Informe se estava na versão web ou no arquivo offline e qual versão aparece em **Configurações**.

## Relatar um problema

Antes de abrir uma [issue](https://github.com/leidson1/atc-tools/issues), procure um relato semelhante. Para permitir que outra pessoa repita o teste, inclua apenas o que for pertinente.

- Navegador, tamanho aproximado da tela e versão do ATC Tools.
- Base, origem, destino, ferramenta e sequência de cliques ou teclas, com dados de exemplo.
- Resultado esperado, resultado observado e uma captura limpa se ajudar.
- Para diferenças nos dados, inclua a fonte pública e a data da referência. Para uma ficha, identifique o documento, a edição, a página e a chave da etapa.

**Proteja os dados de terceiros.** Não publique fichas preenchidas, nomes, contatos, dados médicos, credenciais ou registros reais. Para reproduzir a plotagem, prefira **Ver exemplo**. Para o Apoio, descreva a interação com uma sessão fictícia.

## Propor uma mudança

1. Faça um fork, clone a sua cópia e crie uma branch para a alteração.
2. Instale com `npm ci` e rode `npm run dev`. O [guia de desenvolvimento](docs/desenvolvimento.md) apresenta a estrutura do projeto.
3. Faça uma mudança focada. Se corrigir um cálculo ou uma regra de estado, acrescente um teste que reproduza o caso.
4. Execute `npm test`, `npm run build` e `npm run build:single`. Para mudanças visuais, confira computador e celular. Se a funcionalidade deve operar sem internet, abra `dist-single/index.html` com a rede desligada.
5. Abra um pull request explicando o problema, o que mudou, como reproduzir e quais verificações foram feitas. Identifique o que ainda não pôde testar.

Antes de habilitar automações em um fork, revise os destinos de publicação, os links de atualização e as permissões dos [workflows](.github/workflows). O fluxo de dados pode gravar alterações na branch padrão.

## Código, documentos e dados

As contribuições ao código seguem a [licença MIT](LICENSE) do projeto. Preserve os créditos existentes. Ao sugerir uma nova camada, ilustração, ficha ou conjunto de dados, informe a procedência e as condições de reutilização. Consulte [Fontes e licenças](docs/fontes-e-licencas.md).

Uma correção de conteúdo deve permitir comparar a fonte e a alteração. Separe a troca de uma edição documental de uma mudança apenas visual. Evite anexar o documento inteiro se uma referência pública e a página forem suficientes.
