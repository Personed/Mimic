// Maintainer command only. The three checked-in atlases keep the app offline.
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'

const patch = process.argv[2] ?? '16.24.1'
if (!/^\d+\.\d+\.\d+$/.test(patch)) throw Error('Use a numeric Data Dragon version')
const cache = process.env.MIMIC_DRAGON_CACHE
async function get(path, name) {
  if (cache) return readFile(join(cache, name.endsWith('.png') ? 'assets' : '', name))
  const url = new URL(path, 'https://ddragon.leagueoflegends.com/cdn/')
  if (url.origin !== 'https://ddragon.leagueoflegends.com' || !url.pathname.startsWith('/cdn/')) throw Error('Invalid resource')
  const response = await fetch(url, { redirect:'error', signal:AbortSignal.timeout(30000) })
  if (!response.ok) throw Error(`HTTP ${response.status} · ${path}`)
  return Buffer.from(await response.arrayBuffer())
}
async function data(file) {
  return JSON.parse(await get(patch + '/data/pt_BR/' + file, file))
}

const catalog = { patch, columns:10, champion:{}, spell:{}, rune:{}, styles:[] }
const cell = 48
const sheets = new Map()
async function build(kind, items) {
  const tiles = []
  for (const [index, item] of items.entries()) {
    const id = Number(kind === 'rune' ? item.id : item.key)
    if (!Number.isSafeInteger(id) || !id || catalog[kind][id]) throw Error('Invalid ID ' + id)
    let tile
    if (item.image) {
      const { sprite, x, y, w, h } = item.image
      if (!sheets.has(sprite)) sheets.set(sprite, await get(patch + '/img/sprite/' + sprite, sprite))
      tile = sharp(sheets.get(sprite)).extract({ left:x, top:y, width:w, height:h })
    } else {
      tile = sharp(await get('img/' + item.icon, id + '.png'))
    }
    tiles.push({
      input:await tile.resize(cell,cell,{fit:'contain',background:'#00000000'}).png().toBuffer(),
      left:(index % catalog.columns) * cell, top:Math.floor(index / catalog.columns) * cell
    })
    catalog[kind][id] = { name:item.name, index }
  }
  const create = { width:cell * catalog.columns, height:cell * Math.ceil(items.length / catalog.columns), channels:4, background:'#00000000' }
  const bytes = await sharp({create}).composite(tiles).webp({ quality:92, smartSubsample:true }).toBuffer()
  await writeFile(new URL(kind + '.webp', import.meta.url), bytes)
  console.log(kind, items.length, bytes.length)
}

// Data Dragon's runesReforged.json omits the stat rows.
const stats = [
  [5008,'Força adaptativa','AdaptiveForce'], [5005,'Velocidade de ataque','AttackSpeed'],
  [5007,'Aceleração de habilidade','CDRScaling'], [5010,'Velocidade de movimento','MovementSpeed'],
  [5001,'Vida progressiva','HealthPlus'], [5011,'Vida','HealthScaling'], [5013,'Tenacidade','Tenacity']
]
const shards = [[5008,5005,5007],[5008,5010,5001],[5011,5013,5001]]
const runes = []
for (const tree of await data('runesReforged.json')) {
  runes.push(tree, ...tree.slots.flatMap(s => s.runes))
  catalog.styles.push({ id:tree.id, name:tree.name, rows:[...tree.slots.map(s => s.runes.map(r => r.id)), ...shards] })
}
for (const [id,name,file] of stats) runes.push({ id, name, icon:`perk-images/StatMods/StatMods${file}Icon.png` })
await build('champion', Object.values((await data('champion.json')).data))
await build('spell', Object.values((await data('summoner.json')).data))
await build('rune', runes)
await writeFile(new URL('catalog.json', import.meta.url), JSON.stringify(catalog,null,2) + '\n')
