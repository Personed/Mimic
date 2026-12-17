import nacl from 'tweetnacl'

export function parseKey(text) {
  if (!/^[\w-]{43}$/.test(text)) throw Error('Chave inválida')
  return Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/') + '='), ch => ch.charCodeAt(0))
}

// A fresh random nonce for each Secretbox. The authenticated envelope also
// binds each frame to one challenge, direction and position in the WebSocket.
export function channel(key, challenge, side) {
  const encoder = new TextEncoder()
  const decoder = new TextDecoder()
  let sent = 0
  let received = 0
  return {
    seal(data) {
      const nonce = nacl.randomBytes(nacl.secretbox.nonceLength)
      const plain = encoder.encode(JSON.stringify([challenge, side, sent++, data]))
      const box = nacl.secretbox(plain, nonce, key)
      const frame = new Uint8Array(nonce.length + box.length)
      frame.set(nonce)
      frame.set(box, nonce.length)
      return frame
    },
    open(bytes) {
      const frame = new Uint8Array(bytes)
      const size = nacl.secretbox.nonceLength
      const plain = nacl.secretbox.open(frame.subarray(size), frame.subarray(0, size), key)
      if (!plain) throw Error('Assinatura inválida')
      const [salt, sender, seq, data] = JSON.parse(decoder.decode(plain))
      if (salt !== challenge || sender !== 1 - side || seq !== received) throw Error('Ordem inválida')
      received++
      return data
    }
  }
}
