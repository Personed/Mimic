import { resource } from './resources.mjs'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, win32 } from 'node:path'
import https from 'node:https'
import WebSocket from 'ws'

// Riot's public CA, https://static.developer.riotgames.com/docs/lol/riotgames.pem
const ca = await resource('./riotgames.pem')

export function parseLock(text) {
  const match = /^LeagueClient:\d+:(\d{1,5}):([^:\s]{1,256}):https$/.exec(text.trim())
  if (!match || +match[1] < 1024 || +match[1] > 65535) return null
  return { port: Number(match[1]), auth: 'riot:' + match[2] }
}

// Match both drive-root and nested installations. Do not follow UNC paths
// from the shared launcher configuration or directories belonging to PBE.
export function windowsInstalls(text) {
  const config = JSON.parse(text.replace(/^\uFEFF/, ''))
  const directories = Object.keys(config.associated_client || {})
  return [...new Set(directories.filter(dir => /^[a-z]:[\\/](?:[^<>:"|?*]+[\\/])?League of Legends[\\/]?$/i.test(dir))
    .map(dir => win32.join(dir, 'lockfile')))]
}

export async function locate() {
  const files = []
  if (process.env.MIMIC_LOCKFILE) files.push(process.env.MIMIC_LOCKFILE)
  else if (process.platform === 'win32') {
    const root = process.env.PROGRAMDATA || 'C:\\ProgramData'
    try {
      files.push(...windowsInstalls(await readFile(join(root, 'Riot Games/RiotClientInstalls.json'), 'utf8')))
    } catch { /* non-standard installation */ }
    files.push('C:\\Riot Games\\League of Legends\\lockfile')
  } else if (process.platform === 'darwin') {
    for (const dir of ['/Applications', join(homedir(), 'Applications')]) {
      files.push(join(dir, 'League of Legends.app/Contents/LoL/lockfile'))
    }
  }
  for (const file of files) {
    try {
      const lock = parseLock(await readFile(file, 'utf8'))
      if (lock) return lock
    } catch { /* client closed */ }
  }
  return null
}

// No URL, header, port or method supplied by a browser reaches this layer.
// Each request authenticates only to the local HTTPS listener; no redirects.
export function client({ port, auth }, trust = ca) {
  const tls = { ca:trust, rejectUnauthorized: true, auth, minVersion: 'TLSv1.2' }
  const agent = new https.Agent({ keepAlive: true, maxSockets: 10 })
  function request(path, method = 'GET', body, image = false) {
    // The skin index and store catalog exceed the general JSON limit.
    const large = path.startsWith('/lol-store/v1/catalog') || /^\/lol-game-data\/assets\/v1\/(skins|loot)\.json$/.test(path)
    const limit = image ? (image === 'collection' ? 512 : 96) * 1024 : (large ? 32 : 4) * 1024 * 1024
    const data = body === undefined ? undefined : JSON.stringify(body)
    return new Promise((resolve, reject) => {
      const req = https.request({
        ...tls, agent, hostname: '127.0.0.1', port, path, method,
        signal: AbortSignal.timeout(3500),
        headers: data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}
      }, res => {
        const chunks = []
        let length = 0
        res.on('data', chunk => {
          length += chunk.length
          if (length > limit) return res.destroy(Error('Resposta grande'))
          chunks.push(chunk)
        })
        res.on('error', reject)
        res.on('end', () => {
          if (res.statusCode === 404 && method === 'GET') return resolve(null)
          if (res.statusCode < 200 || res.statusCode >= 300) return reject(Error('Ação indisponível'))
          if (image) {
            const bytes = Buffer.concat(chunks)
            const type = bytes[0] === 137 && bytes[1] === 80 ? 'png' : bytes[0] === 255 && bytes[1] === 216 ? 'jpeg' : ''
            return resolve(type ? 'data:image/' + type + ';base64,' + bytes.toString('base64') : null)
          }
          try { resolve(length ? JSON.parse(Buffer.concat(chunks).toString()) : null) }
          catch { reject(Error('Formato desconhecido')) }
        })
      })
      req.on('error', reject)
      req.end(data)
    })
  }
  let socket
  function observe(refresh) {
    if (socket && socket.readyState < WebSocket.CLOSING) return
    socket = new WebSocket(`wss://127.0.0.1:${port}/`, 'wamp', {
      ...tls, handshakeTimeout: 3500, headers: { Authorization: 'Basic ' + Buffer.from(auth).toString('base64') }
    })
    socket.on('error', () => {})
    socket.on('open', () => socket.send('[5,"OnJsonApiEvent"]'))
    socket.on('message', data => {
      try {
        const [id, event, change] = JSON.parse(data)
        if (id === 8 && event === 'OnJsonApiEvent' &&
          /^\/lol-(gameflow|game-queues|lobby|matchmaking|champ-select|perks)\//.test(change.uri)) refresh(change.uri)
      } catch { /* ignore malformed local updates */ }
    })
  }
  return { request, observe, close() { socket?.terminate(); agent.destroy() } }
}
