import { spawn } from 'node:child_process'
import { startHost } from './host.mjs'
import { network } from './network.mjs'
import { League } from './league.mjs'
import { Demo } from './demo.mjs'

try {
  const port = Number(process.env.MIMIC_PORT ?? 3789)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('MIMIC_PORT inválida.')
  const address = network(process.env.MIMIC_HOST)
  const demo = process.argv.includes('--demo')
  const host = await startHost({ address, port, league: demo ? new Demo() : new League() })
  console.log(`\n  Mimic${demo ? ' · demonstração' : ''}\n  Painel e QR no PC  ${host.url}\n  Ctrl+C para encerrar.\n`)
  if (!address) console.log('Sem IPv4 privado detectado. Conecte-se ao Wi-Fi e reinicie o Mimic.')
  if (!process.argv.includes('--no-open')) {
    const [cmd, ...args] = process.platform === 'win32' ? ['rundll32.exe', 'url.dll,FileProtocolHandler']
      : [process.platform === 'darwin' ? 'open' : 'xdg-open']
    const child = spawn(cmd, [...args, host.url], { detached: true, stdio: 'ignore' })
    child.on('error', () => console.log('Abra o endereço do painel no navegador.'))
    child.unref()
  }
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => host.close())
} catch (error) {
  console.error(error.code === 'EADDRINUSE' ? 'Porta ocupada. Feche o outro Mimic ou defina MIMIC_PORT.'
    : error.code === 'EADDRNOTAVAIL' ? 'MIMIC_HOST precisa ser um endereço deste PC.' : error.message)
  process.exitCode = 1
}
