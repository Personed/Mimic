import { build } from 'esbuild'
import { notices } from './notices.mjs'
import { dirname, join } from 'node:path'
import { copyFile, cp, mkdir, readFile, writeFile } from 'node:fs/promises'

// Use the official extracted Windows x64 Node distribution (node.exe + LICENSE).
const runtime = process.env.MIMIC_NODE_DIR || dirname(process.execPath)
const output = process.env.MIMIC_PACKAGE_DIR || 'portable/Mimic'
await mkdir(output + '/runtime', {recursive:true})
await mkdir(output + '/local/server', {recursive:true})
await copyFile(join(runtime, 'node.exe'), output + '/runtime/node.exe')
await copyFile(join(runtime, 'LICENSE'), output + '/runtime/LICENSE')
await cp('local/dist', output + '/local/dist', {recursive:true})
await copyFile('local/server/riotgames.pem', output + '/local/server/riotgames.pem')
await copyFile('LICENSE', output + '/LICENSE')
await build({
  entryPoints:['local/server/main.mjs'], outfile:output + '/local/server/main.mjs',
  bundle:true, platform:'node', target:'node22', format:'esm', minify:true,
  external:['bufferutil','utf-8-validate'],
  banner:{ js:`import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);` }
})
const crlf = text => text.replace(/\r?\n/g, '\r\n')
await writeFile(output + '/Iniciar-Mimic.cmd', crlf(await readFile('Iniciar-Mimic.cmd', 'utf8')))
await writeFile(output + '/Demonstracao.cmd', crlf('@echo off\ncall "%~dp0Iniciar-Mimic.cmd" --demo\n'))
await writeFile(output + '/Licencas.txt', notices)
await writeFile(output + '/Leia-me.txt', crlf(`Mimic 3.0.0 para Windows x64 · versão para teste em rede local

Extraia a pasta inteira antes de abrir Iniciar-Mimic.cmd.
Mantenha o terminal aberto e o League conectado. No celular, use o Wi-Fi da mesma rede e leia o QR.
Se o navegador não abrir, use no PC o endereço exibido no terminal.
Para experimentar sem o League, feche o servidor e abra Demonstracao.cmd.
Para visualizar os ícones, busque e aceite uma partida simulada.
Os retratos, as árvores de runas e os feitiços já estão no pacote.

Use só em rede privada confiável. A página inicial é entregue por HTTP.
Não compartilhe o QR nem o link. Desconecte o celular no painel ou encerre com Ctrl+C.
Em caso de alerta do firewall, permita a conexão somente na rede privada.

Instalações personalizadas podem exigir MIMIC_LOCKFILE apontando para o lockfile do League.
Para escolher o adaptador, defina MIMIC_HOST com o IPv4 privado do PC antes de iniciar.
O pacote inclui Node.js para Windows x64. Não requer instalar o Node nem executar como administrador.

Documentação e limites de compatibilidade em https://github.com/Personed/Mimic/tree/v3.0.0
`))
console.log(output)
