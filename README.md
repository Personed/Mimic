# Mimic local

Controle o lobby, abra espólios e compre itens do League of Legends pelo navegador do celular. O computador hospeda a interface, mostra um QR code e mantém a conexão com o cliente do League. O celular precisa estar na mesma rede privada.

**Prévia 3.1.0-beta.1.** O pareamento e os fluxos de demonstração foram exercitados em Chromium. A integração com uma instalação real do League ainda precisa ser validada. Consulte a [análise técnica e os limites desta versão](docs/analise-local.md).

## Usar no Windows

O pacote **Mimic-v3.1.0-beta.1-Windows-x64.zip** inclui o servidor e o Node.js. A prévia **Mimic-v3.1.0-beta.1-previa.html** é uma demonstração offline. O QR que conecta o celular é gerado pelo servidor no PC.

1. No pacote portátil para Windows x64, extraia a pasta inteira e abra **Iniciar-Mimic.cmd**. Se estiver usando o código-fonte, instale o [Node.js](https://nodejs.org/) 22.14 ou superior e abra o mesmo arquivo. A primeira execução a partir do código-fonte baixa as dependências.
2. Abra o League e entre na sua conta. Mantenha o terminal do Mimic aberto.
3. O painel abre no navegador do PC. Se precisar, acesse [127.0.0.1:3789](http://127.0.0.1:3789) no computador.
4. Leia o QR com a câmera do celular e abra o link. A confirmação de partida e a escolha do campeão continuam manuais.
5. Use **Desconectar** no painel para revogar a sessão. Para desligar o servidor, pressione **Ctrl+C** no terminal.

Para testar sem o League, abra **Demonstracao.cmd** no pacote portátil ou execute `npm run demo` no código-fonte. A fila e os jogadores são simulados. A demonstração usa a mesma conexão local do modo normal.

## Espólios e loja

Depois de parear, use as abas **Jogar**, **Espólios** e **Loja**. Elas aparecem com ou sem lobby e dão lugar à fila, ao aceite e à seleção quando o jogo avança. Para testar com saldo fictício, abra a prévia e toque em **Simular leitura**.

- Em **Espólios**, pesquise pelo nome ou escolha a categoria. Toque em um baú, orbe ou cápsula para ver os materiais consumidos. A quantidade respeita o estoque, as chaves e as restrições da receita, até dez por abertura. Confira as recompensas e toque em **Concluir**. Fragmentos, materiais e essências também aparecem no inventário.
- Em **Loja**, deslize as categorias para consultar campeões, skins, cromas, espólios, emotes, sentinelas e ícones. O filtro ao lado da busca permite ver promoções e ocultar itens adquiridos. Toque em uma oferta, escolha a moeda disponível e selecione **Revisar compra**. Confira a conta, o item e o saldo previsto antes da confirmação final.
- A demonstração começa com quatro Baús Hextec e duas chaves. Abra dois, compre uma chave na categoria **Espólios** da loja e volte ao inventário para usá-la. **Recomeçar** restaura o saldo da prévia. Os valores e as recompensas são ilustrativos.

**No modo conectado, o aparelho pareado pode consumir itens e gastar Essência Azul (EA) e RP da conta.** Não compartilhe o QR. A validação vence em 60 segundos. Se a conexão cair ou o resultado ficar pendente, confira o cliente no PC antes de tentar outra vez. O Mimic atualiza a lista depois da operação. Use **Atualizar** para buscar alterações feitas no PC.

A prévia oferece compras individuais com o saldo existente. Recarga de RP, presentes, pacotes, ofertas especiais com outras moedas, reembolso e criação de itens além da abertura continuam no PC. A disponibilidade depende das operações que o cliente expõe. Consulte os [detalhes de integração e testes](docs/espolios-loja.md).

## Campeões, runas e feitiços

A seleção usa os IDs do League para mostrar os retratos na grade, equipes, banimentos e banco do ARAM. Toque em um feitiço para trocá-lo. Em **Runas**, o lápis abre o editor com as cinco árvores, runas e fragmentos de atributos. A página salva atualiza o ícone da runa principal.

Os três arquivos WebP de [local/icons](local/icons) incluem 173 campeões, 34 feitiços e variantes e 74 ícones de árvores, runas e atributos do [Data Dragon](https://developer.riotgames.com/docs/lol#data-dragon) 16.24.1. As opções disponíveis dependem da fila e da conta. O cliente local ainda pode fornecer retratos novos. Um ID desconhecido mantém o nome disponível.

Para ver os ícones sem conta na demonstração, selecione **Buscar partida** e depois **Aceitar partida**. Na prévia HTML, comece por **Simular leitura**.

## Rede e privacidade

- O QR dá acesso ao lobby, à loja e aos espólios. É individual, de uso único e válido por dois minutos. Trate o link como uma senha. **Novo QR** invalida o convite anterior. O painel mostra quando há um aparelho pareado.
- A interface chega ao celular por HTTP. Os dados da sessão usam mensagens autenticadas e cifradas. Use uma rede doméstica confiável, sem redirecionar portas para a internet. Se o firewall perguntar, permita acesso somente em redes privadas.
- O celular guarda a chave de retomada na aba. A sessão dura no máximo oito horas. É encerrada ao desconectar, reiniciar o servidor ou detectar a troca de conta. Fechar apenas o painel do PC mantém o servidor ligado.
- A ponte usa o arquivo `lockfile` e a API local do League. A senha do cliente fica no PC. O modo local dispensa o antigo serviço Rift, o Conduit, banco de dados e cadastro no Mimic. O League continua precisando de conexão com a Riot.

## Configuração e diagnóstico

| Sintoma | O que verificar |
| --- | --- |
| O QR não abre no celular | Confira se o celular está no Wi-Fi da mesma rede do PC. O PC pode estar no cabo. Rede de convidados, isolamento de dispositivos, VPN e firewall podem bloquear a conexão. |
| IP incorreto ou várias placas | Defina `MIMIC_HOST` com o IPv4 privado da placa conectada ao roteador e reinicie o Mimic. A seleção automática dá preferência ao Wi-Fi. |
| Sem rede local | O painel oferece teste no próprio PC. Conecte o PC a uma rede com IPv4 privado e reinicie para obter um QR utilizável no celular. |
| Porta ocupada | Feche outra instância ou defina `MIMIC_PORT`, por exemplo `3790`. O endereço efetivo aparece no terminal. |
| Aguardando o League | Verifique o login e o local de instalação. Para outro disco ou instalação personalizada, defina `MIMIC_LOCKFILE` com o caminho completo do arquivo `lockfile`, sem copiar seu conteúdo. |
| Cliente indisponível | O cliente pode estar iniciando ou ter mudado o contrato da API ou do certificado. Confira no PC. As ações não são reenviadas automaticamente. |
| Celular em pausa | Reabra a mesma aba. Se ela foi fechada, desconecte no painel e escaneie o novo QR. |

Exemplo de inicialização opcional no PowerShell, a partir da pasta do Mimic. Ajuste os dois valores à sua instalação.

```powershell
$env:MIMIC_HOST = "192.168.1.25"
$env:MIMIC_LOCKFILE = "D:\Riot Games\League of Legends\lockfile"
.\Iniciar-Mimic.cmd
```

## Desenvolver

Use a raiz do repositório. Os projetos originais em [conduit](conduit), [rift](rift) e [web](web) foram preservados. O modo local está em [local](local) e reaproveita ícones de posições e o alerta sonoro da interface anterior.

```sh
npm ci
npm start
```

| Comando | Resultado |
| --- | --- |
| `npm run demo` | Abre o servidor com dados simulados. |
| `npm run icons -- 16.24.1` | Regenera catálogo e imagens a partir da Riot. Só é necessário ao atualizar os recursos. Revise os IDs e as contagens nos testes ao trocar de patch. |
| `node local/icons/collection.mjs` | Regenera os 30 recortes de espólios, moedas e produtos do cliente 16.24 via CommunityDragon. |
| `npm run build` | Gera a interface em `local/dist`. |
| `node local/server/main.mjs --no-open` | Inicia o servidor já compilado sem abrir o navegador. Aceita também `--demo`. |
| `npm test` | Testa pareamento, regras e adaptador do cliente. O teste de TLS requer OpenSSL. |
| `npx playwright-core install chromium` | Instala Chromium para os testes de navegador. Pode-se indicar um executável existente em `CHROMIUM_PATH`. |
| `npm run test:e2e` | Compila, decodifica o QR renderizado e testa os fluxos com dois endereços de loopback. |
| `npm run preview:offline` | Cria `portable/Mimic-previa.html` para explorar a interface sem servidor. Seu QR é ilustrativo. |
| `npm run pack:win` | Gera `portable/Mimic`. Aponte `MIMIC_NODE_DIR` para uma distribuição oficial Windows x64 do Node extraída, com `node.exe` e `LICENSE`. |

Para montar a distribuição no Linux, execute `bash local/release.sh` depois de instalar as dependências e o Chromium. O script testa o projeto, valida o SHA-256 do Node para Windows e gera o ZIP, o HTML e as somas de verificação em `portable`. É possível indicar um ZIP oficial já baixado em `MIMIC_NODE_ZIP`.

## Créditos

Fork de [molenzwiebel/Mimic](https://github.com/molenzwiebel/Mimic), distribuído sob a [licença MIT](LICENSE). A versão original foi marcada como descontinuada pelo autor.

Os ícones do jogo pertencem à Riot Games e ficam fora da licença MIT do código. Mimic não tem o endosso da Riot Games e não representa a opinião dela nem das pessoas envolvidas na criação ou gestão de seus produtos. Riot Games e suas propriedades são marcas comerciais ou marcas registradas da Riot Games, Inc.
