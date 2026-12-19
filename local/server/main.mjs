import pkg from '../../package.json' with { type:'json' }
import { launch, openBrowser } from './launcher.mjs'

const interactive = !process.argv.includes('--no-open')
try {
  const host = await launch({ demo:process.argv.includes('--demo') })
  process.title = 'Mimic ' + pkg.version
  console.log('\n  Mimic ' + pkg.version + '  ·  ' + (host.existing ? 'Já está aberto' : 'Servidor local'))
  console.log('  Painel do computador    ' + host.url + '\n')
  if (!host.existing) {
    console.log('  Mantenha esta janela aberta enquanto usa o Mimic.')
    console.log('  Para sair, use Encerrar no painel ou pressione Ctrl+C.\n')
    for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, host.close)
  }
  if (interactive) openBrowser(host.url)
} catch (error) {
  console.error(error.code === 'EADDRINUSE' ? 'Porta ocupada. Feche o outro programa ou defina MIMIC_PORT.'
    : error.code === 'EADDRNOTAVAIL' ? 'MIMIC_HOST precisa ser um endereço deste PC.' : error.message)
  process.exitCode = 1
  if (interactive && process.platform === 'win32' && process.stdin.isTTY) {
    console.log('Pressione Enter para sair.')
    process.stdin.once('data', () => process.stdin.pause())
  }
}
