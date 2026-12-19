import { ref, shallowRef, onMounted, onUnmounted } from 'vue'
import { channel, parseKey } from '../channel.mjs'

export function useSession() {
  const status = ref('connecting'), state = shallowRef({}), demo = ref(false)
  const pending = new Map()
  let key, socket, reconnect, handshake, tries = 0, serial = 0, stopped = false
  const cache = 'mimic-session'
  function remember(value) {
    key = value
    try {
      if (value) sessionStorage.setItem(cache, value)
      else sessionStorage.removeItem(cache)
    } catch { /* memory-only in restricted browsing modes */ }
  }
  function stop() {
    stopped = true
    clearTimeout(reconnect)
    clearTimeout(handshake)
    socket?.close()
    pending.forEach(p => p.reject(Error('Conexão fechada')))
    pending.clear()
  }
  function invalid() {
    stop()
    remember(null)
    state.value = {}
    status.value = 'invalid'
  }
  function connect() {
    clearTimeout(reconnect)
    if (stopped || (socket && socket.readyState < WebSocket.CLOSING)) return
    if (!key) return invalid()
    let codec
    const ws = new WebSocket('ws://' + location.host + '/socket')
    socket = ws
    ws.binaryType = 'arraybuffer'
    handshake = setTimeout(() => ws.close(), 9000)
    ws.onmessage = event => {
      if (ws !== socket || stopped) return
      try {
        if (!codec) {
          if (!/^[\w-]{43}$/.test(event.data)) return invalid()
          codec = channel(parseKey(key), event.data, 0)
          ws.send(codec.seal({ type: 'hello' }))
          return
        }
        const msg = codec.open(event.data)
        if (msg.type === 'paired') {
          remember(msg.key)
          demo.value = msg.demo
          tries = 0
          ws.encode = codec.seal
          clearTimeout(handshake)
        } else if (msg.type === 'state') {
          state.value = msg.state
          status.value = 'online'
        } else if (msg.type === 'reply') {
          const item = pending.get(msg.id)
          if (msg.error) item?.reject(Error(msg.error))
          else item?.resolve(msg.value)
          pending.delete(msg.id)
        }
      } catch { invalid() }
    }
    ws.onclose = event => {
      if (ws !== socket || stopped) return
      if (event.code === 4001) return invalid()
      clearTimeout(handshake)
      pending.forEach(p => p.reject(Error('Conexão interrompida. Confira a ação no PC.')))
      pending.clear()
      status.value = 'retry'
      reconnect = setTimeout(connect, Math.min(1000 * 2 ** tries++, 10000))
    }
  }
  function request(action, args = {}, deadline = 9000) {
    return new Promise((resolve, reject) => {
      if (status.value !== 'online' || socket.readyState !== WebSocket.OPEN) return reject(Error('Sem conexão'))
      const id = serial++
      socket.send(socket.encode({ id, action, args }))
      const timeout = setTimeout(() => {
        pending.delete(id)
        reject(Error('Sem resposta. Verifique o cliente no PC.'))
      }, deadline)
      pending.set(id, {
        resolve(value) { clearTimeout(timeout); resolve(value) },
        reject(error) { clearTimeout(timeout); reject(error) }
      })
    })
  }
  // After sleep, the browser can still report OPEN for a dead connection.
  // Ask for a fresh snapshot only. Never retry a player command.
  let syncing = false
  async function resume() {
    if (document.hidden || stopped || syncing) return
    if (status.value !== 'online' || socket?.readyState !== WebSocket.OPEN) return connect()
    const current = socket
    syncing = true
    try { await request('sync', {}, 3500) }
    catch {
      if (!stopped && socket === current && current.readyState === WebSocket.OPEN) {
        status.value = 'retry'
        current.close()
        connect()
      }
    } finally { syncing = false }
  }
  function unlink() {
    if (socket?.readyState === WebSocket.OPEN && socket.encode) {
      socket.send(socket.encode({ id: serial++, action: 'unlink' }))
    }
    invalid()
  }
  onMounted(() => {
    key = location.hash.slice(1)
    if (key) history.replaceState(null, '', '/play')
    else {
      try { key = sessionStorage.getItem(cache) } catch { /* no saved session */ }
    }
    connect()
    window.addEventListener('online', resume)
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('pageshow', connect)
  })
  onUnmounted(() => {
    stop()
    window.removeEventListener('online', resume)
    document.removeEventListener('visibilitychange', resume)
    window.removeEventListener('pageshow', connect)
  })
  return { status, state, demo, connect, request, unlink }
}
