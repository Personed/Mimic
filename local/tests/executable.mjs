// Run the exact release file from a clean directory. No adjacent runtime,
// project files, node_modules, PATH tools, real League account or open browser.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { copyFile, mkdtemp, readdir, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { chromium } from 'playwright-core'
import pkg from '../../package.json' with { type:'json' }

const windows = process.platform === 'win32'
const source = resolve(process.argv[2] ?? (windows ? 'portable/Mimic.exe' : 'portable/mimic-test'))
const dir = await mkdtemp(join(tmpdir(), 'Mimic sem instalação '))
const name = windows ? 'Mimic.exe' : 'mimic-test'
const path = join(dir, name)
const probe = createServer()
probe.listen(0,'127.0.0.1')
await once(probe,'listening')
const port = probe.address().port
await new Promise(resolve => probe.close(resolve))
const url = 'http://127.0.0.1:' + port
const errors = []
const children = new Set()
function run() {
  const env = { ...process.env, MIMIC_PORT:String(port), MIMIC_LOCKFILE:join(dir,'absent'), PATH:'' }
  for (const key of ['MIMIC_HOST','NODE_OPTIONS','NODE_PATH','MIMIC_NODE_DIR']) delete env[key]
  const child = spawn(path, ['--no-open'], { cwd:dir, env, windowsHide:true, stdio:'inherit' })
  children.add(child)
  child.done = once(child,'exit').then(([code]) => { children.delete(child); return code })
  return child
}
async function finish(child) {
  let timer
  try {
    const timeout = new Promise((_,reject) => { timer = setTimeout(() => reject(Error('Mimic did not exit')),12000) })
    assert.equal(await Promise.race([child.done,timeout]),0)
  } finally { clearTimeout(timer) }
}
const post = async (action, headers = {}) => {
  const response = await fetch(url + '/host/' + action, {
    method:'POST',headers:{origin:url, 'X-Mimic':'panel', ...headers}, signal:AbortSignal.timeout(3000)
  })
  assert.equal(response.status,200)
  return response.json()
}

let browser
try {
  await copyFile(source, path)
  const host = run()
  let status
  for (let i=0; i<60; i++) {
    assert.equal(host.exitCode,null,'Mimic failed to start')
    try { status = await post('status'); break } catch { await wait(250) }
  }
  assert.equal(status?.version,pkg.version)
  assert(!status.demo && status.token && !status.spending && !status.paired)
  await finish(run())
  assert.equal((await post('status')).token,status.token,'second launch rotated the QR')
  const legal = await (await fetch(url + '/licenses')).text()
  for (const marker of ['MIT License','Riot Games','Node.js v26.15.1','tweetnacl']) assert(legal.includes(marker),marker)
  const pc = await post('network',{'X-Mimic-Address':'pc'})
  assert.equal(pc.lan,false)

  browser = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH })
  const desktop = await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'})
  function observe(page) {
    page.setDefaultTimeout(14000)
    page.on('pageerror',e => errors.push(e.message))
    page.on('response',r => { if (r.status() >= 400) errors.push(r.status() + ' ' + new URL(r.url()).pathname) })
    page.on('request',r => {
      const target = new URL(r.url())
      if (target.protocol !== 'data:' && target.origin !== url) errors.push(target.hostname)
    })
  }
  observe(desktop)
  const click = (p,name) => p.getByRole('button',{name,exact:true}).click()
  const visible = (p,text) => p.getByText(text,{exact:true}).first().waitFor()
  await desktop.goto(url)
  await visible(desktop,'Aguardando o League')
  await click(desktop,'Testar sem o League')
  await visible(desktop,'Voltar ao League')
  const phoneReady = desktop.waitForEvent('popup')
  await desktop.getByRole('link',{name:'Abrir neste PC'}).click()
  const phone = await phoneReady
  observe(phone)
  await phone.setViewportSize({width:390,height:844})
  await visible(phone,'Buscar partida')
  await click(phone,'Espólios')
  await visible(phone,'2 chaves')
  await click(phone,'Loja')
  await visible(phone,'7.650 EA')
  await click(phone,'Jogar')
  await click(phone,'Buscar partida')
  await click(phone,'Aceitar partida')
  await visible(phone,'Escolha seu campeão')
  await phone.locator('.champions button').first().waitFor()
  await phone.locator('.loadout [data-kind="rune"]').waitFor()
  const images = await phone.locator('.game-icon img').evaluateAll(async items => {
    await Promise.all(items.map(item => item.decode()))
    return [...new Set(items.map(item => item.parentElement.dataset.kind))].sort()
  })
  assert.deepEqual(images,['champion','rune','spell'])
  assert.equal(await phone.evaluate(async () => { await document.fonts.ready; return document.fonts.check('16px DM') }),true)
  await click(desktop,'Desconectar')
  await visible(phone,'Escaneie um novo QR')
  await click(desktop,'Voltar ao League')
  await visible(desktop,'Aguardando o League')
  await click(desktop,'Encerrar')
  await click(desktop,'Encerrar o Mimic')
  await visible(desktop,'encerrado.')
  await finish(host)
  assert.deepEqual(errors,[])
  assert.deepEqual(await readdir(dir),[name])
  console.log('Standalone ' + name + ' passed: offline start, second launch, UI, demo, store, loot, matchmaking, draft, revocation and exit.')
} finally {
  for (const child of children) child.kill()
  await Promise.allSettled([...children].map(child => child.done))
  await browser?.close()
  await rm(dir,{recursive:true,force:true,maxRetries:5,retryDelay:250})
}
