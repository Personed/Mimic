# Espólios e loja no Mimic 3.1

A interface usa a sessão local do Mimic. O navegador pede uma operação e informa o item escolhido. O PC monta as chamadas ao League e verifica a conta, a sessão do aparelho e a fase do jogo antes de enviar uma abertura ou compra. Sair do lobby para a fila interrompe a navegação. Uma operação que já chegou ao League pode terminar mesmo que o celular perca a conexão.

## Fluxos e limites

| Etapa | Como funciona |
| --- | --- |
| Inventário | O PC lê `/lol-loot/v1/player-loot` e projeta itens com quantidade positiva. Consulta `recipes/initial-item` quando o usuário seleciona um recipiente. |
| Abertura | A receita de abertura deve identificar o recipiente e os componentes sem ambiguidade. A quantidade é limitada pelo componente mais escasso, pela indicação de abertura unitária e pelo máximo de dez na interface. O PC envia uma chamada de criação com a lista ordenada e a quantidade. A tela agrega as variações positivas de itens recebidos e resgatados. |
| Catálogo | A consulta a `/lol-store/v1/catalog` considera a disponibilidade, preços, prazos e promoções em cada moeda. Os cromas aparecem separados das skins. A marca de adquirido usa o inventário do cliente, quando disponível. |
| Compra | A carteira usa IP para EA e RP para Riot Points. O PC consulta `/lol-purchase-widget/v1/purchasable-item` e exige uma opção individual para o ID e a moeda escolhidos. A confirmação usa `/lol-purchase-widget/v2/purchaseItems`. O pedido contém uma unidade. O cliente pode rejeitar a compra mesmo depois da revisão. |
| Retorno | Uma compra exige a transação do item escolhido e ausência de confirmação adicional pendente. Sem confirmação final, a tela orienta conferir o PC. O Mimic jamais repete o envio automaticamente. |
| Imagens | A prévia e o pacote incluem 30 recortes de [recursos do League 16.24](https://raw.communitydragon.org/16.24/plugins/rcp-be-lol-game-data/global/default/). O PC carrega arte adicional sob demanda no cliente local, em lotes de até duas imagens. Se faltar uma imagem, há um retrato local ou símbolo de categoria e o nome do item. |

Cada detalhe gera uma confirmação de uso único, válida por um minuto e vinculada à conexão. Uma segunda consulta invalida a anterior. O servidor verifica novamente a receita e o estoque ou a oferta e o saldo. O usuário precisa rever a compra se o preço ou o saldo mudar. A consulta da loja e dos espólios ocorre sob demanda, fora da atualização periódica do lobby.

O pareamento permite consultar o inventário e a loja. No modo conectado, o PC bloqueia a abertura de espólios e o gasto de EA e RP por padrão. Use **Liberar gastos** no painel e confirme o aparelho para permitir essas operações. **Bloquear gastos** invalida as confirmações pendentes. Uma nova conexão exige nova autorização, mesmo se o celular retomar a sessão. A página inicial usa HTTP. Use uma rede privada confiável, mantenha o QR e o link em segredo e revogue a sessão ao terminar. Consulte também os [limites de segurança da sessão local](analise-local.md).

## Validação

- `npm test` verifica os formatos aceitos, os dados descartados e os bloqueios por saldo, preço, conta, sessão, quantidade, ingredientes e confirmação vencida ou repetida.
- `npm run test:e2e` verifica o pareamento, as duas moedas, as sete categorias, os ícones, as recompensas e o retorno ao lobby em Chromium. O mesmo percurso é executado com `npm run preview:offline` e `node local/tests/offline.mjs`.
- Para testar o pacote sem uma conta, abra **Mimic.exe** e escolha **Testar sem o League**. A demonstração imita as respostas do League em memória e usa os mesmos validadores do modo conectado.
- No piloto com o League instalado, compare o inventário, os ícones, os requisitos e os preços nas duas telas. Feche a revisão para validar o cancelamento. Só confirme um gasto se quiser adquirir o item. Verifique no PC o saldo e o inventário antes de repetir qualquer operação pendente.

A [API local do League](https://developer.riotgames.com/docs/lol#league-client-api) pode mudar entre atualizações. A implementação usa o [esquema comunitário do cliente 26.20](https://lcu.kebs.dev/) como referência. A compatibilidade com uma conta real ainda precisa de validação. A demonstração não comprova a aceitação das operações pela Riot.
