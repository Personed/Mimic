import test from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import catalog from '../icons/catalog.json' with { type:'json' }
import { League } from '../server/league.mjs'

for (const [kind, total] of Object.entries({ champion:173, spell:34, rune:74 })) {
  test(kind + ' atlas contains a nonempty tile for every ID', async () => {
    const file = fileURLToPath(new URL('../icons/' + kind + '.webp', import.meta.url))
    const { info, data } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject:true })
    const cols = catalog.columns, cell = 48
    assert.equal(info.width, cols * cell)
    assert.equal(info.height, Math.ceil(total / cols) * cell)
    const items = Object.values(catalog[kind]).sort((a,b) => a.index-b.index)
    assert.equal(items.length, total)
    for (const [i, item] of items.entries()) {
      assert.equal(item.index,i)
      assert.ok(item.name)
      const left = (i % cols) * cell, top = Math.floor(i / cols) * cell
      let visible = 0
      for (let y=top; y<top+cell; y++) {
        for (let x=left; x<left+cell; x++) {
          const p = 4 * (y * info.width + x)
          if (data[p+3] > 32 && Math.max(data[p],data[p+1],data[p+2]) > 32) visible++
        }
      }
      assert.ok(visible > 50, item.name + ' is empty')
    }
  })
}

test('official IDs link to the expected options in all five rune trees', () => {
  assert.equal(catalog.champion[22].name,'Ashe')
  assert.equal(catalog.champion[103].name,'Ahri')
  assert.equal(catalog.spell[4].name,'Flash')
  assert.equal(catalog.spell[14].name,'Incendiar')
  assert.equal(catalog.rune[8008].name,'Ritmo Fatal')
  assert.equal(catalog.styles.length,5)
  for (const tree of catalog.styles) {
    assert.equal(catalog.rune[tree.id].name,tree.name)
    assert.equal(tree.rows.length,7)
    for (const id of tree.rows.flat()) assert.ok(catalog.rune[id]?.name)
  }
})

test('client spell filtering and numeric or nested perk IDs retain the icon IDs', async () => {
  const api = new League()
  api.state = {status:'online',draft:{},queues:[]}
  api.api = { async request(path) {
    if (path.endsWith('/styles')) return [{id:8000,name:'Precisão',slots:[{perks:[8005,{id:8008}]}]}]
    if (path.endsWith('/perks')) return [{id:8005,name:'Pressione o Ataque'}]
    if (path.endsWith('/summoner-spells.json')) return [
      {id:4,name:'Flash',gameModes:['CLASSIC']},{id:32,name:'Marca',gameModes:['ARAM']}
    ]
    return null
  } }
  assert.deepEqual((await api.run('runes',{})).styles[0].rows,[[8005,8008]])
  assert.deepEqual((await api.run('loadout',{})).spells,[{id:4,name:'Flash'}])
})
