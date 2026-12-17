import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { once } from 'node:events'
import { WebSocket, WebSocketServer } from 'ws'
import { channel, parseKey } from '../channel.mjs'
import { privateIP } from './network.mjs'

const pc = '127.0.0.1'
const secret = () => randomBytes(32).toString('base64url')
const types = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2',
  webp: 'image/webp', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', mp3: 'audio/mpeg' }

async function asset(path, res) {
  const file = path === '/' || path === '/play' ? 'index.html' : path.slice(1)
  const type = types[file.split('.').at(-1)]
  if (type && (file === 'index.html' || /^assets\/[\w.-]+\.\w+$/.test(file))) {
    try {
      const bytes = await readFile(new URL('../dist/' + file, import.meta.url))
      res.writeHead(200, { 'Content-Type': type }).end(bytes)
      return
    } catch { /* missing build or retired bundle */ }
  }
  res.writeHead(404).end()
}

// Both listeners use the same port. Only the loopback listener can issue
// invitations. No account data, tokens or phone sessions go to disk.
export async function startHost({ league, address, port = 3789, now = Date.now }) {
  let ticket, session, peer
  const listeners = []
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 8192, perMessageDeflate: false })

  function reset() {
    ticket = null
    session = null
    peer?.close(4001, 'Encerrado no computador')
    peer = null
  }

  function expire() {
    if (session && session.until <= now()) reset()
    // A phone paired before login can bind to the first account only.
    if (session && league.identity) {
      session.account ??= league.identity
      if (session.account !== league.identity) reset()
    }
    if (ticket && ticket.until <= now()) ticket = null
  }

  function panel(action, res) {
    expire()
    if (action === 'revoke') reset()
    if (!session && (!ticket || action === 'renew')) ticket = { token: secret(), until: now() + 120000 }
    const url = `http://${address || pc}:${port}/play`
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({
      url, lan: Boolean(address), demo: league.demo, league: league.status, paired: !!session,
      connected: !!peer, token: ticket?.token, remaining: (ticket?.until ?? now()) - now()
    }))
  }

  async function listen(ip, admin) {
    const permitted = req => req.headers.host === ip + ':' + port &&
      (!req.headers.origin || req.headers.origin === 'http://' + req.headers.host) &&
      (req.socket.remoteAddress === pc || (!admin && (privateIP(req.socket.remoteAddress) || req.socket.remoteAddress === ip)))
    const server = createServer((req, res) => {
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.setHeader('Referrer-Policy', 'no-referrer')
      res.setHeader('Content-Security-Policy', `default-src 'self'; connect-src 'self' ws://${ip}:${port}; img-src 'self' data:; media-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`)
      if (!permitted(req)) return res.writeHead(403).end()
      if (admin && req.method === 'POST' && req.headers.origin && req.headers['x-mimic'] === 'panel'
          && /^\/host\/(status|renew|revoke)$/.test(req.url)) return panel(req.url.slice(6), res)
      if (req.method !== 'GET') return res.writeHead(404).end()
      void asset(req.url, res)
    })
    server.on('upgrade', (req, socket, head) => {
      if (req.url !== '/socket' || !permitted(req) || !req.headers.origin || sockets.clients.size >= 12) {
        return socket.destroy()
      }
      sockets.handleUpgrade(req, socket, head, ws => sockets.emit('connection', ws))
    })
    server.maxConnections = 48
    server.listen(port, ip)
    await once(server, 'listening')
    listeners.push(server)
    port = server.address().port
  }

  sockets.on('connection', ws => {
    const challenge = secret()
    let codec, lastPong = now(), busy = 0, budget = 60
    const handshake = setTimeout(() => ws.terminate(), 6000)
    const heartbeat = setInterval(() => {
      expire()
      if (now() - lastPong > 30000) return ws.terminate()
      budget = 60
      ws.ping()
    }, 10000)
    ws.on('pong', () => { lastPong = now() })
    ws.on('error', () => ws.terminate())
    ws.on('close', () => {
      clearInterval(heartbeat)
      clearTimeout(handshake)
      if (peer === ws) peer = null
    })
    ws.send(challenge)
    const send = data => {
      if (ws.readyState !== WebSocket.OPEN || peer !== ws) return
      if (ws.bufferedAmount > 2 ** 20) return ws.terminate()
      ws.send(codec.seal(data))
    }
    ws.on('message', async (frame, binary) => {
      expire()
      try {
        if (!binary || --budget < 0) return ws.close(4003)
        if (!codec) {
          const key = session?.key ?? ticket?.token
          if (!key) return ws.close(4001)
          const candidate = channel(parseKey(key), challenge, 1)
          if (candidate.open(frame)?.type !== 'hello') return ws.close(4001)
          clearTimeout(handshake)
          codec = candidate
          session ??= { key: secret(), account: league.identity, until: now() + 8 * 3600000 }
          ticket = null
          peer?.close(4001)
          peer = ws
          ws.publish = state => send({ type: 'state', state })
          send({ type: 'paired', key: session.key, demo: league.demo })
          ws.publish(league.snapshot())
          return
        }
        if (ws !== peer) return ws.close(4001)
        const { id, action, args } = codec.open(frame)
        if (!Number.isSafeInteger(id) || typeof action !== 'string' || busy >= 4) return ws.close(4003)
        if (action === 'unlink') return reset()
        busy++
        try {
          const value = await league.run(action, args ?? {}, () => {
            expire()
            return peer === ws && ws.readyState === WebSocket.OPEN
          })
          send({ type: 'reply', id, value })
        } catch {
          send({ type: 'reply', id, error: 'O cliente não confirmou a ação. Confira o League no PC.' })
        } finally { busy-- }
      } catch { ws.close(4001) }
    })
  })

  async function close() {
    league.stop()
    for (const socket of sockets.clients) socket.terminate()
    sockets.close()
    await Promise.all(listeners.map(s => new Promise(resolve => {
      s.close(resolve)
      s.closeAllConnections()
    })))
  }
  try {
    await listen(pc, true)
    if (address) await listen(address, false)
    league.start(state => { expire(); peer?.publish(state) })
    return { port, close, url: `http://${pc}:${port}` }
  } catch (error) {
    await close()
    throw error
  }
}
