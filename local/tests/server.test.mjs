import test from 'node:test'
import { strict as assert } from 'node:assert'
import { once } from 'node:events'
import { request } from 'node:http'
import { randomBytes } from 'node:crypto'
import WebSocket from 'ws'
import { channel, parseKey } from '../channel.mjs'
import { privateIP, candidates, network } from '../server/network.mjs'
import { startHost } from '../server/host.mjs'
import { Demo } from '../server/demo.mjs'

test('prefers physical Wi-Fi, skips virtual, public, link-local and loopback IPs', () => {
  const entries = address => [{address}]
  const result = candidates({
    Ethernet: entries('10.12.0.1'), 'Wi-Fi': entries('192.168.8.2'),
    'vEthernet (WSL)': entries('172.19.0.1'), en0:entries('169.254.1.1'),
    docker0: entries('172.17.0.1'), lo:entries('127.0.0.1'), eno:entries('8.8.8.8')
  })
  assert.deepEqual(result.map(r => r.address), ['192.168.8.2','10.12.0.1'])
  assert.equal(network('172.31.255.1'), '172.31.255.1')
  for (const address of ['0.0.0.0','10.999.0.1','172.32.0.1','::1','bad']) {
    assert.equal(privateIP(address), false)
    assert.throws(() => network(address))
  }
})

test('authenticates content, sequence, direction and connection', () => {
  const key = randomBytes(32)
  const phone = channel(key, 'a', 0), server = channel(key, 'a', 1)
  const frame = phone.seal({ text: 'ação e conexão' })
  const bad = frame.slice()
  bad[40] ^= 1
  assert.throws(() => server.open(bad))
  assert.throws(() => phone.open(frame))
  assert.throws(() => channel(key, 'b', 1).open(frame))
  assert.deepEqual(server.open(frame), { text:'ação e conexão' })
  assert.throws(() => server.open(frame))
  assert.throws(() => parseKey('123'))
})

async function fixture(t, lan = true) {
  let now = 1234567
  const league = new Demo()
  const host = await startHost({ league, port:0, address:lan ? '127.0.0.2' : undefined, now:() => now })
  t.after(() => host.close())
  const remote = host.url.replace('127.0.0.1', '127.0.0.2')
  const panel = (action = 'status', origin = host.url, headers = {}) => new Promise((resolve, reject) => {
    const req = request(origin + '/host/' + action, {
      method:'POST', agent:false, headers: { origin, 'x-mimic':'panel', ...headers }
    }, res => {
      let body = ''
      res.on('data', d => { body += d })
      res.on('end', () => resolve({ status:res.statusCode, data:body && JSON.parse(body) }))
    })
    req.on('error', reject)
    req.end()
  })
  async function connect(key, rejected = false) {
    const ws = new WebSocket(remote.replace('http:', 'ws:') + '/socket', {origin:remote})
    const [salt] = await once(ws,'message')
    const protocol = channel(parseKey(key), salt.toString(), 0)
    ws.send(protocol.seal({type:'hello'}))
    if (rejected) return assert.equal((await once(ws,'close'))[0], 4001)
    const [frame, binary] = await once(ws,'message')
    assert(binary)
    const hello = protocol.open(frame)
    assert.equal(hello.type,'paired')
    return { ws, key:hello.key }
  }
  return { connect, panel, remote, host, league, advance(ms) { now += ms } }
}

test('administration is loopback only and requires host, origin and a custom header', async t => {
  const { panel, remote, host } = await fixture(t)
  assert.equal((await panel()).status, 200)
  assert.equal((await panel('status',remote)).status, 404)
  for (const headers of [{origin:'http://outside.invalid'},{host:'elsewhere'},{'x-mimic':'wrong'}]) {
    assert.notEqual((await panel('renew',host.url,headers)).status, 200)
  }
  const ws = new WebSocket(remote.replace('http:', 'ws:') + '/socket', {origin:'http://outside.invalid'})
  await once(ws,'error')
})

test('no network produces an explicit desktop-only option', async t => {
  const { panel, host } = await fixture(t, false)
  const { data } = await panel()
  assert.equal(data.lan,false)
  assert.equal(data.url,host.url + '/play')
})

test('expired, regenerated and already used QR codes cannot reconnect', async t => {
  const { connect, panel, advance } = await fixture(t)
  const first = (await panel()).data
  assert.equal(first.remaining,120000)
  advance(120001)
  await connect(first.token,true)
  const old = (await panel()).data
  const fresh = (await panel('renew')).data
  await connect(old.token,true)
  const phone = await connect(fresh.token)
  assert.notEqual(phone.key, fresh.token)
  const paired = (await panel()).data
  assert(paired.paired && paired.connected)
  assert(!paired.token)
  await connect(fresh.token,true)
  assert.equal((await panel()).data.connected,true)
})

test('resume after a disconnect, revoke from desktop and enforce absolute expiry', async t => {
  const { connect, panel, advance } = await fixture(t)
  const first = await connect((await panel()).data.token)
  first.ws.close()
  await once(first.ws,'close')
  const resumed = await connect(first.key)
  const closed = once(resumed.ws,'close')
  const result = (await panel('revoke')).data
  assert.equal((await closed)[0],4001)
  await connect(first.key,true)
  const next = await connect(result.token)
  const expired = once(next.ws,'close')
  advance(8 * 3600000 + 1)
  assert.equal((await panel()).data.paired,false)
  assert.equal((await expired)[0],4001)
  await connect(next.key,true)
})

test('pairing before login can bind to only one account', async t => {
  const { connect, panel, league } = await fixture(t)
  const phone = await connect((await panel()).data.token)
  league.identity = 123
  assert.equal((await panel()).data.connected,true)
  const closed = once(phone.ws,'close')
  league.identity = 234
  league.publish(league.snapshot())
  assert.equal((await closed)[0],4001)
  assert.equal((await panel()).data.paired,false)
  await connect(phone.key,true)
})
