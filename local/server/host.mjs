import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { resource } from './resources.mjs'
import { once } from 'node:events'
import { WebSocket, WebSocketServer } from 'ws'
import { channel, parseKey } from '../channel.mjs'
import { adapters, privateIP } from './network.mjs'
import pkg from '../../package.json' with { type:'json' }

const pc = '127.0.0.1'
const secret = () => randomBytes(32).toString('base64url')
const types = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2',
  webp: 'image/webp', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', mp3: 'audio/mpeg' }

async function asset(path, res) {
  const file = path === '/' || path === '/play' ? 'index.html' : path.slice(1)
  const type = types[file.split('.').at(-1)]
  if (type && (file === 'index.html' || /^assets\/[\w.-]+\.\w+$/.test(file))) {
    try {
      const bytes = await resource('../dist/' + file)
      res.writeHead(200, { 'Content-Type': type }).end(bytes)
      return
    } catch { /* missing build or retired bundle */ }
  }
  res.writeHead(404).end()
}

// Both listeners use the same port. Only the loopback listener can issue
// invitations. No account data, tokens or phone sessions go to disk.
export async function startHost({ league, address, port = 3789, now = Date.now, networks = adapters, makeLeague }) {
  let ticket, session, peer
  let panelServer, lanServer, changing = false, closing = false
  const stop = server => new Promise(resolve => {
    if (!server) return resolve()
    server.close(resolve)
    server.closeAllConnections()
  })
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
    if (peer && !league.identity && !league.demo) peer.permit = null
    if (ticket && ticket.until <= now()) ticket = null
  }

  function start() {
    const current = league
    current.start(state => {
      if (current !== league || closing) return
      expire()
      peer?.publish(state)
    })
  }

  async function panel(action, req, res) {
    expire()
    const json = (status, value) => res.writeHead(status, { 'Content-Type':'application/json' }).end(JSON.stringify(value))
    if (changing || closing) return json(409, { error:'Aguarde a troca de rede.' })
    if (action === 'exit') {
      reset()
      res.once('finish', close)
      return json(200, { closed:true })
    }
    if (action === 'revoke') reset()
    if (action === 'allow' || action === 'block') {
      // Bind this local decision to this exact connection. A stale browser
      // tab cannot enable purchases on another phone or after a reconnect.
      if (!peer || league.demo || req.headers['x-mimic-connection'] !== peer.connection ||
          (action === 'allow' && (!league.identity || league.status !== 'online'))) {
        return json(409, { error:'A conexão mudou. Confira o celular e o League.' })
      }
      peer.permit = action === 'allow' ? Symbol() : null
      peer.publish(league.snapshot())
    }
    if (action === 'demo' || action === 'live' || action === 'network') {
      if (session) return json(409, { error:'Desconecte o celular antes de mudar o modo ou a rede.' })
      if (action === 'network') {
        const next = req.headers['x-mimic-address']
        if (next !== 'pc' && !networks().some(item => item.address === next)) {
          return json(400, { error:'Esta rede não está mais disponível.' })
        }
        if (next !== address) {
          changing = true
          try {
            const previous = lanServer
            lanServer = next === 'pc' ? undefined : await listen(next, false)
            address = next === 'pc' ? undefined : next
            reset()
            // WebSocket upgrades are not covered by closeAllConnections.
            for (const socket of sockets.clients) socket.terminate()
            await stop(previous)
          } catch {
            return json(409, { error:'Não foi possível abrir essa rede. Confira o adaptador e o firewall.' })
          } finally { changing = false }
        }
      } else {
        if (!makeLeague) return json(400, { error:'Troca de modo indisponível.' })
        reset()
        league.stop()
        league = makeLeague(action === 'demo')
        start()
      }
    }
    if (!session && (!ticket || action === 'renew')) ticket = { token:secret(), until:now() + 120000 }
    const url = 'http://' + (address || pc) + ':' + port + '/play'
    json(200, {
      version:pkg.version, url, address, networks:networks(), lan:Boolean(address),
      demo:league.demo, switchable:!!makeLeague, league:league.status, paired:!!session,
      connected:!!peer, local:session?.local, connection:peer?.connection, spending:!!peer?.permit,
      token:ticket?.token, remaining:(ticket?.until ?? now()) - now(),
      sessionRemaining:session ? session.until - now() : 0
    })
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
      if (admin && req.method === 'GET' && req.url === '/host/version') {
        return res.writeHead(200, { 'X-Mimic-Version':pkg.version }).end()
      }
      if (admin && req.method === 'GET' && req.url === '/licenses') {
        return void resource('../../LICENSE').then(bytes => res.writeHead(200, {
          'Content-Type':'text/plain; charset=utf-8'
        }).end(bytes), () => res.writeHead(404).end())
      }
      if (admin && req.method === 'POST' && req.headers.origin && req.headers['x-mimic'] === 'panel'
          && /^\/host\/(status|renew|revoke|network|demo|live|allow|block|exit)$/.test(req.url)) {
        return void panel(req.url.slice(6), req, res).catch(() => res.destroy())
      }
      if (req.method !== 'GET') return res.writeHead(404).end()
      void asset(req.url, res)
    })
    server.on('upgrade', (req, socket, head) => {
      if (closing || changing || req.url !== '/socket' || !permitted(req) || !req.headers.origin || sockets.clients.size >= 12) {
        return socket.destroy()
      }
      sockets.handleUpgrade(req, socket, head, ws => sockets.emit('connection', ws, admin))
    })
    server.maxConnections = 48
    server.listen(port, ip)
    await once(server, 'listening')
    port = server.address().port
    return server
  }

  sockets.on('connection', (ws, local) => {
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
        if (closing || changing || !binary || --budget < 0) return ws.close(4003)
        if (!codec) {
          const key = session?.key ?? ticket?.token
          if (!key) return ws.close(4001)
          const candidate = channel(parseKey(key), challenge, 1)
          if (candidate.open(frame)?.type !== 'hello') return ws.close(4001)
          clearTimeout(handshake)
          codec = candidate
          session ??= { key: secret(), account: league.identity, until: now() + 8 * 3600000 }
          session.local = local
          ticket = null
          peer?.close(4001)
          peer = ws
          ws.connection = secret()
          ws.publish = state => send({ type:'state', state:{ ...state, spending:league.demo || !!ws.permit } })
          send({ type: 'paired', key: session.key, demo: league.demo })
          ws.publish(league.snapshot())
          return
        }
        if (ws !== peer) return ws.close(4001)
        const { id, action, args } = codec.open(frame)
        if (!Number.isSafeInteger(id) || typeof action !== 'string' || busy >= 4) return ws.close(4003)
        if (action === 'unlink') return reset()
        if (action === 'sync') {
          ws.publish(league.snapshot())
          return send({ type:'reply', id })
        }
        const permit = ws.permit
        const guarded = !league.demo && ['inspectItem','inspectLoot','buyItem','openLoot'].includes(action)
        if (guarded && !permit) {
          return send({ type:'reply', id, value:{ reason:'Libere os gastos no painel do PC para usar esta opção.' } })
        }
        busy++
        try {
          const value = await league.run(action, args ?? {}, () => {
            expire()
            return peer === ws && ws.readyState === WebSocket.OPEN && (!guarded || (permit && ws.permit === permit))
          })
          send({ type: 'reply', id, value })
        } catch {
          send({ type: 'reply', id, error: 'O cliente não confirmou a ação. Confira o League no PC.' })
        } finally { busy-- }
      } catch { ws.close(4001) }
    })
  })

  async function close() {
    if (closing) return
    closing = true
    reset()
    league.stop()
    for (const socket of sockets.clients) socket.terminate()
    sockets.close()
    await Promise.all([stop(panelServer), stop(lanServer)])
  }
  try {
    panelServer = await listen(pc, true)
    if (address) lanServer = await listen(address, false)
    start()
    return { port, close, url: `http://${pc}:${port}` }
  } catch (error) {
    await close()
    throw error
  }
}
