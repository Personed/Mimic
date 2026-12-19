import { checkCollection } from './collection-browser.mjs'
import { chromium } from 'playwright-core'
import { PNG } from 'pngjs'
import jsQR from 'jsqr'
import { strict as assert } from 'node:assert'
import { startHost } from '../server/host.mjs'
import { Demo } from '../server/demo.mjs'
import { League } from '../server/league.mjs'

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
const failures = []
const opened = []
async function start(league) {
  const server = await startHost({ league, port:0, address:'127.0.0.2' })
  opened.push(server)
  return server.url
}
async function device(width, height, reduce = false) {
  const context = await browser.newContext({
    viewport:{width,height}, isMobile:width < 600, hasTouch:width < 600, reducedMotion:reduce ? 'reduce' : 'no-preference'
  })
  context.setDefaultTimeout(7500)
  if (width < 600) {
    // Emulate WebCrypto availability on an HTTP private IP.
    await context.addInitScript(() => Object.defineProperty(crypto, 'subtle', { value:undefined }))
  }
  const p = await context.newPage()
  p.on('pageerror', e => failures.push(e.message))
  p.on('console', m => { if (m.type() === 'error') failures.push(m.text()) })
  p.on('request', r => {
    const u = new URL(r.url())
    if (!['127.0.0.1','127.0.0.2'].includes(u.hostname) && u.protocol !== 'data:') failures.push(u.hostname)
  })
  return p
}
const button = (p, name) => p.getByRole('button',{name,exact:true})
const visible = (p,text) => p.getByText(text,{exact:true}).first().waitFor({state:'visible'})
async function fit(p) {
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'horizontal overflow')
}
async function checkIcons(root, scope, kind, expected) {
  const icons = root.locator(scope + ' .game-icon[data-kind="' + kind + '"]')
  await icons.first().waitFor()
  const seen = await icons.evaluateAll(async nodes => Promise.all(nodes.map(async el => {
    const image = el.querySelector('img')
    await image.decode()
    if (!image.naturalWidth || !el.offsetWidth || !el.offsetHeight) throw Error('Broken icon ' + el.dataset.id)
    return Number(el.dataset.id)
  })))
  if (typeof expected === 'number') assert.equal(seen.length,expected)
  else assert.deepEqual(seen,expected)
}
async function readQR(p) {
  const img = p.getByAltText('QR code de acesso único ao Mimic')
  await img.waitFor()
  const {data, width, height} = PNG.sync.read(await img.screenshot({ animations:'disabled' }))
  const found = jsQR(new Uint8ClampedArray(data),width,height)
  assert(found?.data.startsWith('http://127.0.0.2:') && found.data.includes('/play#'), 'QR not decodable')
  return found.data
}
try {
  const demo = new Demo()
  const desktop = await device(1440,900)
  await desktop.goto(await start(demo))
  const old = await readQR(desktop)
  const previousImage = await desktop.locator('.paper img').getAttribute('src')
  await button(desktop,'Novo QR').click()
  await desktop.waitForFunction(src => {
    const image = document.querySelector('.paper img')
    return image?.complete && image.src !== src
  }, previousImage)
  const url = await readQR(desktop)
  assert.notEqual(old,url)
  for (const [width,height] of [[1280,720],[1024,768],[820,1100],[360,740]]) {
    await desktop.setViewportSize({width,height})
    await fit(desktop)
    assert.equal(await readQR(desktop), url)
  }
  await desktop.setViewportSize({width:1366,height:768})
  console.log('QR decoded at five widths. Manual renewal changed the invitation.')

  const mobile = await device(390,844)
  await mobile.goto(url)
  await visible(mobile,'Buscar partida')
  assert.equal(new URL(mobile.url()).hash,'')
  await visible(desktop,'Desconectar')
  const other = await device(320,568,true)
  await other.goto(url)
  await visible(other,'Escaneie um novo QR')
  await fit(other)
  assert(await other.evaluate(() => document.getAnimations().every(a => a.effect.getTiming().duration <= 1)))
  await mobile.reload()
  await visible(mobile,'Buscar partida')
  console.log('Pairing, URL cleanup, refused replay, reduced motion and session resume passed.')

  for (const [width,height] of [[320,568],[360,740],[430,932],[844,390],[390,844]]) {
    await mobile.setViewportSize({width,height})
    await fit(mobile)
  }
  await mobile.setViewportSize({width:320,height:568})
  await checkCollection(mobile)
  await mobile.setViewportSize({width:390,height:844})
  await button(mobile,'Convites').click()
  await button(mobile,'Recusar').click()
  await visible(mobile,'Você não tem convites pendentes.')
  await button(mobile,'Fechar').click()
  await mobile.getByText('Principal',{exact:true}).click()
  await button(mobile,'Topo').click()
  await button(mobile,'Principal Topo').waitFor()
  await button(mobile,'Convidar jogador').click()
  await button(mobile,'Aster').click()
  await visible(mobile,'Aster')
  await button(mobile,'Gerenciar Aster').click()
  await button(mobile,'Remover jogador').click()
  await button(mobile,'Confirmar').click()
  await button(mobile,'Gerenciar Aster').waitFor({state:'hidden'})
  await button(mobile,'Sair do lobby').click()
  await mobile.getByRole('dialog').getByText('Sair do lobby',{exact:true}).click()
  await visible(mobile,'Criar lobby')
  await mobile.getByRole('button',{name:/Ranqueada Solo/}).click()
  await button(mobile,'Buscar partida').click()
  await button(mobile,'Cancelar busca').click()
  await button(mobile,'Buscar partida').click()
  await visible(mobile,'Buscando partida')
  console.log('Lobby, invitations, party, roles, mode and queue controls passed.')

  await button(mobile,'Aceitar partida').click({timeout:12000})
  await visible(mobile,'Escolha seu campeão')
  await checkIcons(mobile,'.champions','champion',163)
  await checkIcons(mobile,'.bans','champion',[43,99,92])
  await checkIcons(mobile,'.lineup','champion',[86,245,222,201,114,131,103])
  await checkIcons(mobile,'.loadout','spell',[4,14])
  await checkIcons(mobile,'.loadout','rune',[8005])
  const search = mobile.getByRole('searchbox',{name:'Buscar campeão'})
  await search.fill('kaisa')
  await button(mobile,"Kai'Sa").waitFor()
  await search.fill('Ashe')
  await checkIcons(mobile,'.champions','champion',[22])
  await button(mobile,'Ashe').click()
  await button(mobile,'Favoritar Ashe').click()
  await search.fill('')
  await button(mobile,'Só favoritos').click()
  await checkIcons(mobile,'.champions','champion',[22])
  await mobile.reload()
  await button(mobile,'Só favoritos').click()
  await checkIcons(mobile,'.champions','champion',[22])
  await button(mobile,'Remover dos favoritos Ashe').click()
  await checkIcons(mobile,'.champions','champion',163)
  await button(mobile,'Confirmar Ashe').click()
  await visible(mobile,'Prepare-se')
  await checkIcons(mobile,'.mine','champion',[22])
  await button(mobile,'Flash').click()
  await checkIcons(mobile,'.spell-grid','spell',[4,14,7,21,3,1,6,12,11])
  await button(mobile,'Curar').click()
  await mobile.getByRole('dialog').waitFor({state:'hidden'})
  await button(mobile.locator('.loadout'),'Curar').waitFor()
  await checkIcons(mobile,'.loadout','spell',[7,14])
  await button(mobile,'Skins').click()
  await button(mobile,'Celeste').click()
  await button(mobile,'Runas').click()
  await checkIcons(mobile,'.rune-page','rune',[8005,8100])
  await button(mobile,'Editar página').click()
  await checkIcons(mobile,'.rune-row.paths','rune',10)
  await checkIcons(mobile,'.rune-row:not(.paths)','rune',31)
  await mobile.setViewportSize({width:320,height:568})
  await fit(mobile)
  assert(await mobile.locator('dialog').evaluate(d => d.scrollWidth <= d.clientWidth + 1))
  await button(mobile,'Ritmo Fatal').click()
  await mobile.getByLabel('Nome da página').fill('Alternativa')
  await button(mobile,'Salvar página').click()
  await mobile.getByRole('dialog').waitFor({state:'hidden'})
  assert.equal(demo.pages[0].name,'Alternativa')
  assert.equal(demo.state.draft.allies[0].skin,22001)
  assert.equal(demo.pages[0].selectedPerkIds[0],8008)
  await mobile.locator('.loadout [data-id="8008"]').waitFor()
  await checkIcons(mobile,'.loadout','rune',[8008])
  console.log('Local portraits, bans, spell choices, rune trees, shards and saved icons passed.')
  await button(desktop,'Desconectar').click()
  await visible(mobile,'Escaneie um novo QR')
  console.log('Manual confirmation, champion select, spells, skin, rune edit and revocation passed.')

  await desktop.goto(await start(new League(async () => null)))
  const loginLink = await readQR(desktop)
  await mobile.goto(loginLink)
  await visible(mobile,'Abra o League no PC')
  // The panel polls independently. Observe the paired state before the
  // phone unlinks so the next screenshot cannot capture the retiring QR.
  await visible(desktop,'Desconectar')
  await button(mobile,'Conexão e som').click()
  await button(mobile,'Desconectar celular').click()
  await visible(mobile,'Escaneie um novo QR')
  assert.notEqual(await readQR(desktop),loginLink)
  // Exercise live permissions with a simulated account and wallet only.
  const guarded = new Demo()
  guarded.demo = false
  guarded.identity = 17
  await desktop.goto(await start(guarded))
  await mobile.goto(await readQR(desktop))
  await button(mobile,'Loja').click()
  await mobile.getByRole('button',{name:/Ahri /}).first().click()
  await visible(mobile,'Para gastar EA, RP ou espólios, selecione “Liberar gastos” no painel do PC.')
  assert.equal(await button(mobile,'Revisar compra').count(),0)
  await button(desktop,'Liberar gastos').click()
  await button(desktop,'Liberar neste aparelho').click()
  await button(mobile,'Revisar compra').click()
  await button(desktop,'Bloquear gastos').click()
  await visible(mobile,'Para gastar EA, RP ou espólios, selecione “Liberar gastos” no painel do PC.')
  assert.equal(await button(mobile,'Confirmar por 3.150 EA').count(),0)
  await button(desktop,'Desconectar').click()
  await visible(mobile,'Escaneie um novo QR')
  console.log('Favorites, search, desktop spending controls and revocation during checkout passed.')
  assert.deepEqual(failures,[])
  console.log('Missing-client recovery and mobile unlink passed. No browser errors or external requests.')
} finally {
  await browser.close()
  await Promise.all(opened.map(host => host.close()))
}
