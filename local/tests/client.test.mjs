import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { execFileSync, spawnSync } from 'node:child_process'
import { createServer } from 'node:https'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { WebSocketServer } from 'ws'
import { client } from '../server/client.mjs'

test('HTTPS and event adapter accepts a trusted desktop, rejects an untrusted one and ignores unrelated events',
  { timeout: 12000, skip: spawnSync('openssl',['version']).status !== 0 && 'OpenSSL required' }, async t => {
    const dir = await mkdtemp(join(tmpdir(), 'mimic-test-'))
    t.after(() => rm(dir, { recursive:true, force:true }))
    execFileSync('openssl', ['req','-x509','-newkey','rsa:2048','-nodes','-days','1',
      '-subj','/CN=localhost','-addext','subjectAltName=IP:127.0.0.1',
      '-out','cert.pem','-keyout','key.pem'], { cwd:dir, stdio:'ignore' })
    const cert = await readFile(join(dir,'cert.pem'))
    const auth = 'riot:fixture'
    const authorized = req => req.headers.authorization === 'Basic ' + Buffer.from(auth).toString('base64')
    const server = createServer({ key:await readFile(join(dir,'key.pem')),cert }, (req,res) => {
      if (!authorized(req)) return res.writeHead(401).end()
      if (req.url === '/empty') return res.writeHead(204).end()
      if (req.url === '/missing') return res.writeHead(404).end()
      if (req.url === '/redirect') return res.writeHead(302, {location:'/empty'}).end()
      if (req.url === '/asset') return res.end(Buffer.from([137,80,78,71]))
      const data = []
      req.on('data', c => data.push(c))
      req.on('end', () => res.end(JSON.stringify({ method:req.method, body:Buffer.concat(data).toString() })))
    })
    const events = new WebSocketServer({server})
    events.on('connection',(ws,req) => ws.on('message',raw => {
      if (!authorized(req) || ws.protocol !== 'wamp' || String(raw) !== '[5,"OnJsonApiEvent"]') return ws.close()
      ws.send('not JSON')
      for (const uri of ['/unrelated','/lol-lobby/v2/lobby']) ws.send(JSON.stringify([8,'OnJsonApiEvent',{uri}]))
    }))
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    const lock = {port:server.address().port,auth}
    const real = client(lock)
    const fake = client(lock,cert)
    t.after(() => {
      real.close()
      fake.close()
      events.close()
      server.close()
    })
    await assert.rejects(real.request('/empty'))
    assert.equal(await fake.request('/empty','POST'),null)
    assert.equal(await fake.request('/missing'),null)
    await assert.rejects(fake.request('/redirect'))
    const result = await fake.request('/test','PATCH',{text:'ação'})
    assert.deepEqual(result,{method:'PATCH',body:'{"text":"ação"}'})
    assert.equal(await fake.request('/asset','GET',undefined,true),'data:image/png;base64,iVBORw==')
    const uri = await new Promise(resolve => fake.observe(resolve))
    assert.equal(uri,'/lol-lobby/v2/lobby')
  })
