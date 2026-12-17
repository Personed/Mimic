import { checkCollection } from './collection-browser.mjs'
import { chromium } from 'playwright-core'
import { strict as assert } from 'node:assert'
import { pathToFileURL } from 'node:url'

const browser = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH })
try {
  const page = await browser.newPage({ viewport:{width:390,height:844}, offline:true, reducedMotion:'reduce' })
  const errors = []
  page.setDefaultTimeout(12000)
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('request', r => { if (/^https?:/.test(r.url())) errors.push(r.url()) })
  await page.goto(pathToFileURL('portable/Mimic-previa.html').href)
  const click = name => page.getByRole('button',{name,exact:true}).click()
  await click('Simular leitura')
  await checkCollection(page)
  await click('Buscar partida')
  await click('Aceitar partida')
  await page.locator('.champions button').first().waitFor()
  await page.locator('.loadout [data-kind="rune"]').waitFor()
  const kinds = await page.locator('.game-icon img').evaluateAll(async images => {
    await Promise.all(images.map(image => image.decode()))
    return [...new Set(images.filter(i => i.src.startsWith('data:image/webp')).map(i => i.parentElement.dataset.kind))].sort()
  })
  assert.deepEqual(kinds,['champion','rune','spell'])
  await click('Runas')
  await click('Editar página')
  await click('Ritmo Fatal')
  await click('Salvar página')
  await page.locator('.loadout [data-id="8008"]').waitFor()
  await click('Recomeçar')
  await page.getByText('Buscar partida',{exact:true}).waitFor()
  await click('Painel do PC')
  await page.getByText('Simular leitura',{exact:true}).waitFor()
  assert.deepEqual(errors,[])
  console.log('Offline preview decoded collection, champion, spell and rune art. No external requests.')
} finally { await browser.close() }
