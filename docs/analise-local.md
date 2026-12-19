# Mimic · análise técnica e validação do modo local

**16 de dezembro de 2026** · Base [Personed/Mimic em a6f7500](https://github.com/Personed/Mimic/tree/a6f7500470cf7e7e33b9d8068528a1a2b9541a87)

> Este documento registra a análise histórica da versão 3.0. O [guia da versão atual](../README.md) descreve o executável único, as permissões de gastos, os favoritos locais e as verificações em Windows.

## Conclusão

A versão original já gerava um QR. A leitura dele dependia de uma página externa, de um código cadastrado e de um túnel. A alteração decisiva foi hospedar a interface e a sessão no próprio computador. Assim, o celular entra direto pelo endereço privado do PC, sem digitar código, instalar aplicativo ou encaminhar portas no roteador.

O novo caminho está pronto para um **piloto em rede doméstica**. O pareamento é funcional e os fluxos de interface foram exercitados em navegador. A compatibilidade das ações com a versão instalada do League segue em aberto. A API local pode mudar entre patches.

## Escopo da análise

O inventário da base tem 156 arquivos rastreados. São 109 em `web`, 31 em `conduit`, 11 em `rift` e cinco na raiz ou em `assets`. A revisão cobriu os pontos de entrada, configuração, empacotamento, comunicação de ponta a ponta, persistência, telas e ações do pré-jogo. Os componentes antigos foram analisados por leitura de código. O Conduit WPF, o serviço hospedado e o cliente da Riot não foram executados.

### Principais achados

| Impacto | Evidência na base | Consequência e decisão |
| --- | --- | --- |
| Bloqueia o modo local | [AboutWindow.xaml.cs](../conduit/AboutWindow.xaml.cs) gera o QR com `remote.mimic.lol`. [Program.cs](../conduit/Program.cs) e [rift-socket.ts](../web/src/components/root/rift-socket.ts) fixam `rift.mimic.lol`. | Trocar apenas a imagem do QR manteria a dependência do túnel. O novo processo serve a página e o WebSocket no mesmo IP e porta. |
| Alta | [ConnectionManager.cs](../conduit/ConnectionManager.cs), [Persistence.cs](../conduit/Persistence.cs) e [HubConnectionHandler.cs](../conduit/HubConnectionHandler.cs) trabalham com identificadores persistentes e incluem o token do hub em logs ou URL. | O modo local não cria JWT do hub nem salva uma lista permanente de dispositivos. O convite usa o fragmento da URL e é retirado do histórico da página ao abrir. |
| Alta | [MobileConnectionHandler.cs](../conduit/MobileConnectionHandler.cs) repassa caminho, verbo, corpo e padrões definidos pelo cliente móvel. | A interface remota passou a emitir ações específicas. [model.mjs](../local/server/model.mjs) monta as rotas no PC e verifica permissões, turno e campos relevantes. O cliente da Riot continua responsável pela decisão final. |
| Alta | [LeagueUtils.cs](../conduit/LeagueUtils.cs) usa WMI e pode pedir elevação. [LeagueConnection.cs](../conduit/LeagueConnection.cs) aceita qualquer certificado. | A nova ponte lê o `lockfile` da instalação, usa apenas `127.0.0.1` e verifica a cadeia com a [AC pública da Riot](https://static.developer.riotgames.com/docs/lol/riotgames.pem). Sem desativar TLS globalmente. |
| Alta | [main.ts](../web/src/main.ts) e [rift-socket.ts](../web/src/components/root/rift-socket.ts) dependem de Web Crypto. [SubtleCrypto](https://developer.mozilla.org/en-US/docs/Web/API/Crypto/subtle) requer contexto seguro. | Um navegador em HTTP por IP privado pode não oferecer essa API. O canal usa Secretbox do TweetNaCl, com aleatoriedade de [getRandomValues](https://developer.mozilla.org/en-US/docs/Web/API/Crypto/getRandomValues), inclusive no teste sem `crypto.subtle`. |
| Alta | [web/public/index.html](../web/public/index.html) carrega analytics, tipografia e CSS remotos. [constants.ts](../web/src/constants.ts) e os componentes carregam catálogos e arte externos. | O novo pacote contém fontes, JS, estilos, símbolos e som. O catálogo local inclui campeões, feitiços e runas. O cliente local fornece ícones de perfil e pode fornecer retratos de campeões ausentes. Textos e iniciais permanecem se um ativo falhar. |
| Média | [root.ts](../web/src/components/root/root.ts) mantém observadores e promessas de requisições sem prazo. A versão original trata fechamento da conexão, mas não reconstrói automaticamente a sessão completa. | A nova aba pede um estado atualizado ao reconectar, cancela as requisições pendentes e não repete comandos. |
| Média | [web/public/index.html](../web/public/index.html) desativa zoom. [root.styl](../web/src/root.styl) fixa a página. Os componentes antigos usam medidas rígidas e animações sem preferência de movimento. | A interface usa viewport do dispositivo, zonas seguras, rolagem, botões nativos, foco, diálogos e redução de movimento. |
| Manutenção | [web/package.json](../web/package.json) usa Vue 2 e Vue CLI 3. [Conduit.csproj](../conduit/Conduit.csproj) aponta para .NET Framework 4.6.1. [Dockerfile](../rift/Dockerfile) parte de Node 10. [.travis.yml](../.travis.yml) compila somente a interface anterior. | O projeto da raiz usa Node, Vue 3 e Vite, com versões travadas e testes locais. O legado continua isolado e não recebe essas correções. Não havia uma suíte automatizada versionada na base examinada. |

## Como funciona

1. [main.mjs](../local/server/main.mjs) escolhe a interface com [network.mjs](../local/server/network.mjs). Abre o painel em loopback e um segundo endereço IPv4 privado. Não faz bind geral em todas as interfaces. Se faltar uma rede adequada, oferece teste somente no PC.
2. [host.mjs](../local/server/host.mjs) publica os arquivos compilados. Apenas o painel em loopback pode emitir ou revogar convites. Host e origem são verificados. Ações do painel exigem POST e um cabeçalho próprio.
3. O QR local carrega um segredo aleatório de 32 bytes depois de `#`. Ele vale por 120 segundos e é consumido na primeira autenticação. O servidor gera outra chave para retomar aquela sessão. A aba guarda a chave em `sessionStorage` quando disponível. A sessão encerra em oito horas, na revogação, na troca de conta detectada ou no encerramento do servidor.
4. [channel.mjs](../local/channel.mjs) autentica e cifra as mensagens com [Secretbox](https://github.com/dchest/tweetnacl-js#secret-key-authenticated-encryption-boxes). Cada mensagem leva um nonce aleatório. O conteúdo autenticado inclui o desafio da conexão, sentido e sequência. O servidor limita quadro de entrada, número de sockets, operações em paralelo e mensagens por intervalo.
5. [client.mjs](../local/server/client.mjs) acompanha o cliente por HTTPS e eventos WAMP locais. [league.mjs](../local/server/league.mjs) consolida mudanças e faz uma atualização periódica a cada 3,5 segundos. Apenas o estado necessário à interface é entregue. Credenciais do cliente, conteúdo dos canais de chat e identificadores pessoais dos adversários não fazem parte da seleção exibida.
6. [session.js](../local/ui/session.js) retoma a conexão após queda da rede. Requisições expiram em nove segundos. Se houver incerteza sobre uma ação, o usuário deve conferir o estado no cliente antes de tentar de novo.

**Limite de confiança.** O HTML e o JavaScript iniciais são entregues por HTTP. A cifra das mensagens não autentica a origem dessa página perante um atacante ativo na rede. Use uma rede privada confiável. Não publique a porta. O primeiro aparelho a comprovar a posse do QR válido recebe a sessão. Em um PC compartilhado, desconecte o celular ao terminar. Para uso em redes não confiáveis, a prioridade técnica é estabelecer HTTPS com uma identidade que o celular possa verificar.

## Interface e cobertura funcional

| Tela | Implementação | Evidência |
| --- | --- | --- |
| PC e conexão | QR renovável, copiar link, instruções, IP e porta, pausa e revogação | QR decodificado a partir dos pixels em 360, 820, 1024, 1280 e 1440 px. Renovação manual, expiração com relógio simulado, reutilização recusada e desconexão verificadas. |
| Celular | Estado de conexão, espera do cliente, login, reconexão, aviso de partida em curso | Página aberta pela URL decodificada, recarregada e retomada. Ausência de cliente testada. Login real pendente. |
| Sala e grupo | Criar e sair, posições, convites, promoção, permissão de convite, remoção e restrição de busca por líder | Fluxos principais testados com a demonstração. Pesquisa de nomes depende do suporte do cliente ao nome ou Riot ID. |
| Fila | Busca, cancelamento, estimativa, aceite e recusa manuais, alerta sonoro opcional | Busca, cancelamento e aceite verificados no navegador. A estimativa de 12 segundos do aceite acompanha a base antiga. A resposta oficial prevalece. |
| Seleção | Times, banimentos, busca, indicação e confirmação, banco, trocas aleatórias, feitiços, skins e páginas de runas | Escolha, confirmação, feitiço, skin e edição de página exercitados no navegador. Banco e reroll exercitados em teste da demonstração. Banimentos, exclusão de página e variações por fila requerem verificação adicional. |
| Apresentação | Composição vetorial com relevo, cristal flutuante, órbitas e estrelas. Transições entre fases, grupos e painéis. Indicador de busca, contagem e resposta ao toque. | Inspeção visual em Chromium, testes de largura e `prefers-reduced-motion`. Nenhuma medição de FPS em celular físico. |

O fluxo local cobre o pré-jogo. O componente não controla o personagem durante a partida, não aceita filas sozinho e não tenta identificar jogadores que o cliente oculta. O painel é aberto no navegador do PC. O ícone de bandeja, a inicialização automática e o cadastro persistente de aparelhos pertencem ao Conduit antigo.

## Evidência reproduzível

A partir da raiz, execute `npm ci`, `npm test` e `npm run test:e2e`. Consulte o [guia de instalação](../README.md) para as dependências do navegador. A prévia offline e o pacote Windows são destinos de compilação separados.

| Verificação | Resultado nesta revisão |
| --- | --- |
| Instalação limpa e compilação | Passaram no Linux com Node 24.24.0. |
| [Servidor](../local/tests/server.test.mjs), [modelo](../local/tests/league.test.mjs) e [transporte HTTPS/WAMP](../local/tests/client.test.mjs) | 16 testes passaram, incluindo recusa de certificado não confiável e troca de conta. Certificado de teste temporário e dados simulados. |
| [Ícones](../local/tests/icons.test.mjs) | Cinco testes verificam os 281 recortes em WebP, IDs das árvores e a correspondência com os dados do adaptador. A grade, as equipes, os banimentos e as alterações de feitiço e runa também entram no teste de navegador. |
| [Navegador](../local/tests/browser.mjs) | Chromium com dois endereços de loopback e contextos de PC e celular. O teste verifica também ausência de erros de página e de solicitações HTTP externas. |
| Dependências | `npm audit` na raiz retornou zero ocorrências conhecidas na execução. O resultado não se estende aos projetos legados. |
| Piloto necessário | PC com Windows x64, cliente do League atualizado e telefone físico na mesma rede. O teste de loopback não cobre roteador, firewall, leitura óptica pela câmera ou execução nativa do pacote no Windows. |

## Critérios para sair do piloto

1. Testar Windows com cliente fechado, login, troca de conta, reinicialização e instalação em disco secundário. Verificar a detecção do `lockfile` e a cadeia TLS do patch instalado.
2. Ler o QR com Android e iPhone, testar rede com o PC no cabo e o celular no Wi-Fi, suspender o navegador, renovar o QR e revogar a sessão. Confirmar que desligar o servidor encerra o acesso.
3. Verificar com um grupo de teste as filas disponíveis, o suporte a Riot ID, convites, bloqueios, posições, seleção, skins e runas. Avaliar modos que exigem configuração prévia no cliente. Nunca usar a demonstração como prova de compatibilidade com a Riot.
4. Antes de disponibilizar o produto a jogadores, verificar o registro e a revisão do uso dos endpoints no [portal da Riot](https://developer.riotgames.com/docs/lol#league-client-api) e consultar as [políticas gerais](https://developer.riotgames.com/policies/general). A Riot informa que a interface local não tem suporte oficial para integrações de terceiros.
5. Para distribuir o pacote amplamente, validar a assinatura do pacote final, automatizar os testes em CI e decidir a retirada do legado após comparar os fluxos em produção. A manutenção de dois caminhos tem custo e a versão antiga ainda usa serviços externos.
