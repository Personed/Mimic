import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { launch } from '../server/launcher.mjs'

test('automatic port fallback, second launch, panel discovery and explicit port handling', async t => {
  const occupied = createServer((_req,res) => res.writeHead(200).end('not Mimic'))
  occupied.listen(0,'127.0.0.1')
  await once(occupied,'listening')
  t.after(() => occupied.close())
  const preferred = occupied.address().port
  const args = { demo:true, preferred, env:{} }
  const host = await launch(args)
  t.after(host.close)
  assert(host.port > preferred)
  const again = await launch(args)
  assert.equal(again.existing,true)
  assert.equal(again.url,host.url)
  await assert.rejects(launch({demo:true,env:{MIMIC_PORT:preferred}}),{code:'EADDRINUSE'})
  await assert.rejects(launch({env:{MIMIC_PORT:'0'}}),/inválida/)
  const response = await fetch(host.url + '/host/version')
  assert.match(response.headers.get('X-Mimic-Version'),/^\d+\.\d+\.\d+$/)
  assert.equal(await response.text(),'')
})
