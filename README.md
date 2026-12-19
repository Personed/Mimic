# Mimic

Controle o pré-jogo do League of Legends pelo navegador do celular. O PC hospeda o painel, o QR code e a conexão com o League.

**[Baixar Mimic.exe para Windows x64](https://github.com/Personed/Mimic/releases/download/v3.1.0/Mimic.exe)** · [Notas da versão 3.1.0](https://github.com/Personed/Mimic/releases/tag/v3.1.0)

O executável já inclui o servidor, a interface em português, o Node.js, as fontes, os ícones e o som. Não requer instalação, extração de arquivos ou privilégios de administrador. O binário é distribuído sem assinatura digital. Confira a soma SHA-256 nas notas da versão.

## Comece em três passos

1. Abra o **League of Legends** no PC e entre na sua conta. Para experimentar com jogadores e saldo fictícios, você pode pular esta etapa.
2. Abra **Mimic.exe** e mantenha a janela aberta. O painel aparece no navegador padrão. Para simular o pré-jogo, clique em **Testar sem o League** antes de parear.
3. Conecte o celular ao Wi-Fi da mesma rede privada do PC e leia o QR com a câmera. O PC pode estar no cabo. Para ver a tela do celular em outra aba, escolha **Abrir neste PC**.

Se o firewall pedir acesso, permita apenas a rede privada. O QR vale por dois minutos e funciona uma vez. Trate o link e o código como uma senha. O primeiro aparelho que usar o convite ganha controle do pré-jogo.

Para trocar de aparelho, rede ou modo, clique em **Desconectar**. Para desligar o servidor, use o botão de energia no painel e confirme **Encerrar o Mimic**. Fechar a aba do PC mantém o servidor ativo. Abrir o executável novamente reabre o painel da mesma versão.

## O que dá para fazer

- **Jogar** permite criar um lobby, ajustar posições, enviar e responder a convites, administrar o grupo e iniciar ou cancelar a busca. A confirmação de partida é manual. Ative o alerta sonoro nas configurações do celular e mantenha a aba aberta.
- **Seleção de campeões** permite buscar por nome, indicar e confirmar o campeão do seu turno. Digite `kaisa` para encontrar Kai’Sa. Selecione um campeão e use o botão de estrela com “+” para adicioná-lo aos favoritos nesse navegador. A estrela ao lado da busca filtra os favoritos disponíveis. Há também feitiços, skins, páginas de runas e opções do ARAM conforme a fila.
- **Espólios** mostra o inventário, os materiais necessários e as recompensas. A abertura respeita as restrições da receita, as chaves e o estoque, com até dez itens por operação.
- **Loja** reúne campeões, skins, cromas, espólios, emotes, sentinelas e ícones. Filtre promoções e itens adquiridos, escolha a moeda e confira a conta, o preço e o saldo antes de confirmar.

As funções disponíveis variam com a conta e o patch do League. Ao começar a partida, volte ao computador. O Mimic não controla o personagem.

### Compras e abertura de espólios

**O aparelho começa com acesso de consulta à loja e aos espólios.** Para permitir operações reais, use **Liberar gastos** no PC com o League conectado e confirme o aparelho. Isso permite consumir itens e gastar Essência Azul (EA) e RP da conta. A permissão pode ser bloqueada no mesmo painel e termina ao perder a conexão ou recarregar a aba do celular.

Cada confirmação é individual e vence em 60 segundos. Se houver queda ou demora depois do envio, confira o inventário e o saldo no League antes de tentar de novo. Desconectar não cancela uma operação que já chegou ao cliente. [Detalhes das validações](docs/espolios-loja.md).

Na demonstração, abra dois Baús Hextec, compre uma chave com saldo fictício e volte aos espólios. Para reiniciar a simulação, desconecte o aparelho, volte ao League e abra a demonstração de novo.

## Rede, privacidade e diagnóstico

A página inicial usa HTTP e as mensagens da sessão são autenticadas e cifradas. Use apenas uma rede doméstica confiável e não encaminhe portas para a internet. A credencial local do League fica no PC. A sessão fica na aba e dura até oito horas. É revogada ao desconectar, encerrar o servidor ou detectar uma troca de conta. Somente os IDs dos campeões favoritos ficam salvos entre sessões no navegador.

| Situação | Como resolver |
| --- | --- |
| O painel não abriu | Abra o endereço exibido na janela do Mimic. A porta inicial é 3789. Se estiver ocupada, o programa testa até 3798. |
| O QR não funciona | Confira o Wi-Fi, o firewall da rede privada e se há isolamento de dispositivos, rede de convidados ou VPN. Clique no endereço no rodapé para escolher outra placa e gerar um novo QR. |
| O PC está sem rede privada | Use **Abrir neste PC** ou conecte a rede e clique em **Escolher rede**. |
| O cliente não foi encontrado | Confira o login no League e a versão do cliente. Para instalações personalizadas, indique o caminho completo do arquivo `lockfile` em `MIMIC_LOCKFILE` antes de abrir o executável. Nunca compartilhe o conteúdo desse arquivo. |
| A aba do celular ficou em pausa | Reabra a mesma aba. Se ela foi fechada, use **Desconectar** no PC e leia o novo QR. |

Os testes automatizados usam clientes simulados, inclusive no Windows. A integração com o League instalado e a leitura em um telefone físico ainda precisam de validação. A [API local do League](https://developer.riotgames.com/docs/lol#league-client-api) não tem suporte oficial para terceiros. Consulte os [limites técnicos](docs/analise-local.md) e as [regras de registro e revisão da Riot](https://developer.riotgames.com/policies/general).

## Desenvolvimento

O modo local está em [local](local). Os projetos anteriores [conduit](conduit), [rift](rift) e [web](web) foram preservados. O executável usa a ponte local e reaproveita ícones de posição e o alerta de fila de `web`.

Use Node.js 22.14 ou mais recente para desenvolver. Na raiz, execute `npm ci` e `npm start`. A variável opcional `MIMIC_HOST` fixa um IPv4 privado do PC na inicialização. `MIMIC_PORT` define uma porta específica sem tentar outras.

| Comando | Resultado |
| --- | --- |
| `npm run demo` | Inicia com jogadores fictícios. |
| `npm test` | Exercita o servidor, o pareamento, as regras, a loja e o transporte HTTPS. O teste de TLS requer OpenSSL. |
| `npm run test:e2e` | Compila e testa as telas em Chromium. Instale o navegador com `npx playwright-core install chromium` ou informe `CHROMIUM_PATH`. |
| `npm run build` | Compila a interface em `local/dist`. |
| `npm run pack:win` | Gera `portable/Mimic.exe`. Use Node.js 26.15.1 e indique em `MIMIC_NODE_DIR` a pasta oficial win-x64 da mesma versão com `node.exe` e `LICENSE`. |
| `bash local/release.sh` | Em Linux com Node.js 26.15.1, verifica o runtime oficial, testa e gera o executável. Aceita o caminho do ZIP oficial em `MIMIC_NODE_ZIP`. |
| `node local/tests/executable.mjs` | No Windows, testa uma cópia isolada do executável em pasta vazia e percorre a demonstração no navegador. |
| `npm run preview:offline` | Gera uma prévia HTML apenas para desenvolvimento. |
| `npm run icons -- 16.24.1` | Atualiza o catálogo de campeões, feitiços e runas com o Data Dragon. |
| `node local/icons/collection.mjs` | Regenera os ícones de espólios e da loja usando a versão 16.24 do CommunityDragon. |

O [fluxo de publicação](.github/workflows/release-local.yml) confere o SHA-256 antes e depois dos testes em Windows e inclui somente o executável na release. Os links de código-fonte são gerados automaticamente pelo GitHub.

## Créditos

Fork de [molenzwiebel/Mimic](https://github.com/molenzwiebel/Mimic) sob a [licença MIT](LICENSE). As licenças incluídas no executável estão em **Ajuda → Licenças**. Os recursos gráficos do League pertencem à Riot Games e ficam fora da licença MIT do código.

Mimic não tem o endosso da Riot Games e não representa a opinião dela nem das pessoas envolvidas na criação ou gestão de seus produtos. Riot Games e suas propriedades são marcas comerciais ou marcas registradas da Riot Games, Inc.
