import { get } from 'node:http'
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { startHost } from './host.mjs'
import { network } from './network.mjs'
import { League } from './league.mjs'
import { Demo } from './demo.mjs'
import pkg from '../../package.json' with { type:'json' }

function existingPanel(port) {
  // Identify our own running version without issuing or retrieving a QR.
  const url = 'http://127.0.0.1:' + port
  return new Promise(resolve => {
    const req = get(url + '/host/version', { agent:false, signal:AbortSignal.timeout(800) }, res => {
      res.resume()
      resolve(res.statusCode === 200 && res.headers['x-mimic-version'] === pkg.version ? url : null)
    })
    req.on('error', () => resolve(null))
  })
}

export async function launch({ demo = false, preferred = 3789, env = process.env } = {}) {
  const port = Number(env.MIMIC_PORT ?? preferred)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('MIMIC_PORT inválida.')
  const address = network(env.MIMIC_HOST)
  const makeLeague = simulate => simulate ? new Demo() : new League()
  const last = env.MIMIC_PORT != null ? port : Math.min(65535, port + 9)
  for (let current = port; current <= last; current++) {
    const open = ip => startHost({ port:current, address:ip, league:makeLeague(demo), makeLeague })
    try {
      return await open(address)
    } catch (error) {
      if (error.code === 'EADDRINUSE') {
        const url = await existingPanel(current)
        if (url) return { url, existing:true }
        if (current < last) continue
      }
      // A disappearing adapter or firewall rule must not prevent access
      // to the local control panel. The user can select a network there.
      if (!env.MIMIC_HOST && address && ['EADDRNOTAVAIL','EACCES'].includes(error.code)) return open()
      if (!env.MIMIC_PORT && current < last && error.code === 'EACCES') continue
      throw error
    }
  }
}

export function openBrowser(url) {
  const [cmd, ...args] = process.platform === 'win32'
    ? [join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'rundll32.exe'), 'url.dll,FileProtocolHandler']
    : [process.platform === 'darwin' ? 'open' : 'xdg-open']
  const child = spawn(cmd, [...args, url], { detached:true, stdio:'ignore', windowsHide:true })
  child.on('error', () => console.log('Abra o endereço do painel no navegador.'))
  child.unref()
}
