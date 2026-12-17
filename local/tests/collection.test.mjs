import test from 'node:test'
import assert from 'node:assert/strict'
import { League } from '../server/league.mjs'
import { Demo } from '../server/demo.mjs'
import { shop } from '../server/store.mjs'
import { Collection } from '../server/collection.mjs'

const chest = 'CHEST_generic', key = 'MATERIAL_key'
const champion = { inventoryType:'CHAMPION', itemId:103 }
const item = { ...champion, active:true, maxQuantity:1, prices:[{currency:'IP', cost:3150},{currency:'RP', cost:790}],
  localizations:{en_US:{name:'The Fox'}, pt_BR:{name:'Ahri'}}, offerId:'private', itemInstanceId:'private' }
const art = '/lol-game-data/assets/ASSETS/Loot/chest_generic.png'
const cost = (currencyType, price, itemKey = champion) => ({
  itemKey, price:{currencyType, price, originalPrice:price, purchasable:true}
})
const loot = (lootId,count) => ({ lootId, count, type:lootId.split('_')[0], refId:'private' })
const rp = { currency:'RP', price:790 }
const store = { section:'CHAMPION' }
const query = { key:'CHAMPION_103' }

function setup() {
  const d = {
    account:1, phase:'Lobby', live:true, posts:[], calls:[], balances:{IP:3150,RP:1200}, owned:[],
    inventory:[{...loot(chest,5),tilePath:art},loot(key,2),loot('CHEST_expired',0)],
    recipe:{ recipeName:chest + '_OPEN', type:'OPEN', slots:[
      {slotNumber:2, quantity:1, lootIds:[key]}, {slotNumber:1, quantity:1, lootIds:[chest]}
    ] },
    catalog:[item],
    widget:{ item:{...champion, name:'Ahri', owned:false}, validationErrors:[], dependencies:[],
      purchaseOptions:[{priceDetails:[cost('IP',3150)]},{priceDetails:[cost('RP',790)]}] },
    receipt:{transactions:[{transactionId:'private',itemKey:champion}]},
    drops:{ added:[{deltaCount:1, playerLoot:loot('CURRENCY_cosmetic',751)}],
      redeemed:[{deltaCount:2, playerLoot:loot('CURRENCY_cosmetic',752)}],
      removed:[{deltaCount:-2, playerLoot:loot(chest,3)}] }
  }
  d.request = async (url,method='GET',body) => {
    d.calls.push(url)
    const path = url.split('?')[0]
    if (method === 'POST') {
      d.posts.push({url,body})
      if (d.fail) throw Error('Sem conexão')
      if (path.endsWith('/craft')) return d.drops
      if (path.endsWith('/purchaseItems')) return d.receipt
      throw Error(path)
    }
    if (path === '/lol-summoner/v1/current-summoner') return {summonerId:d.account}
    if (path === '/lol-gameflow/v1/gameflow-phase') return d.phase
    if (path === '/lol-loot/v1/player-loot') return d.inventory
    if (path === '/lol-loot/v1/recipes/initial-item/' + chest) return [d.recipe]
    if (path === '/lol-store/v1/catalog') return d.catalog
    if (path === '/lol-inventory/v1/wallet') return d.balances
    if (path.startsWith('/lol-inventory/v2/inventory/')) return d.owned
    if (url === '/lol-purchase-widget/v1/purchasable-item?inventoryType=CHAMPION&itemId=103') return d.widget
    if (path === art) return 'tile'
    return null
  }
  const c = new Collection(d.request, () => d.live)
  d.run = (action, args={}) => c.run(action,args)
  d.preview = async () => {
    await d.run('store',store)
    return d.run('inspectItem',query)
  }
  d.inspect = async () => {
    await d.run('loot')
    return d.run('inspectLoot',{key:chest})
  }
  return d
}

test('opens a batch using the live recipe order and renders only reward deltas', async () => {
  const d = setup()
  const {max, inputs, token} = await d.inspect()
  assert.equal(max,2)
  assert.deepEqual(inputs.map(x => x.key),[chest,key])
  assert.ok(!JSON.stringify(inputs).includes('private'))
  const result = await d.run('openLoot',{token, count:2, ids:['ignore'], recipe:'other'})
  assert.deepEqual(d.posts,[{url:'/lol-loot/v1/recipes/CHEST_generic_OPEN/craft?repeat=2',body:[chest,key]}])
  assert.equal(result.confirmed,true)
  assert.deepEqual(result.rewards.map(r => [r.key,r.count]),[['CURRENCY_cosmetic',3]])
  assert.ok(!JSON.stringify(result).includes('private'))
  assert.ok((await d.run('openLoot',{token,count:1})).reason)
  assert.equal(d.posts.length,1)
})

test('missing keys, ambiguous materials, invalid recipes, quantities and inventory changes fail closed', async () => {
  for (const mutate of [
    d => d.inventory.splice(1,1), d => d.inventory[1].count = 1, d => d.recipe.singleOpen = true,
    d => d.recipe.slots[0].quantity = 2, d => d.recipe.slots[0].lootIds.push('MATERIAL_other'),
    d => d.recipe.recipeName = '../other_OPEN', d => d.recipe.type = 'DISENCHANT',
    d => d.recipe.slots = [], d => d.recipe.slots.pop()
  ]) {
    const d = setup()
    const {token} = await d.inspect()
    mutate(d)
    assert.ok((await d.run('openLoot',{token,count:2})).reason)
    assert.deepEqual(d.posts,[])
  }
  for (const count of [0,1.5,3,'1',-1,Infinity,undefined]) {
    const d = setup()
    const {token} = await d.inspect()
    assert.ok((await d.run('openLoot',{token,count})).reason)
    assert.deepEqual(d.posts,[])
  }
  const d = setup()
  d.inventory.splice(1,1)
  assert.match((await d.inspect()).reason,/Chave Hextec/)
})

test('catalog separates chromas and active sales, combines currencies and removes private fields', async () => {
  const d = setup()
  d.owned = [{itemId:103,ownershipType:'OWNED'}]
  d.catalog = [
    {...item,sale:{prices:[{currency:'RP',cost:395}]}},
    {...item,itemId:30,sale:{endDate:'2001-10-10',prices:[{currency:'IP',cost:20}]}},
    {...item,itemId:31,active:false}, {...item,itemId:32,prices:[{currency:'IP',cost:0}]},
    {...item,itemId:33,releaseDate:'2999-01-01'}, {...item,itemId:34,bundled:{}},
    {...item,inventoryType:'CHAMPION_SKIN',subInventoryType:'RECOLOR'},
    {...item,inventoryType:'CHAMPION_SKIN',itemId:1000}
  ]
  const result = await d.run('store',store)
  assert.equal(result.items.length,2)
  assert.equal(result.items[0].name,'Ahri')
  assert.equal(result.items[0].owned,true)
  assert.deepEqual(result.items[0].options.map(o=>o.price),[3150,395])
  assert.equal(result.items[0].options[1].original,790)
  assert.equal(result.items[1].options[0].price,3150)
  assert.ok(!JSON.stringify(result).includes('private'))
  await assert.rejects(d.run('inspectItem',query))
  assert.deepEqual((await d.run('store',{section:'RECOLOR'})).items.map(i=>i.id),[103])
  assert.deepEqual((await d.run('store',{section:'CHAMPION_SKIN'})).items.map(i=>i.id),[1000])
  await assert.rejects(shop(d.request,'../../other',()=>0))
})

test('the widget sets item, price and currency. Duplicate submissions issue one order', async () => {
  const d = setup()
  const info = await d.preview()
  assert.deepEqual(info.balances, d.balances)
  assert.equal(d.posts.length,0)
  const args = {token:info.token,...rp,quantity:9,itemId:999,path:'/foo'}
  const first = d.run('buyItem',args)
  await assert.rejects(d.run('buyItem',args))
  assert.deepEqual(await first,{confirmed:true})
  assert.ok((await d.run('buyItem',args)).reason)
  assert.deepEqual(d.posts,[{url:'/lol-purchase-widget/v2/purchaseItems',body:{items:[{
    itemKey:{...champion,subInventoryType:''}, purchaseCurrencyInfo:cost('RP',790).price, quantity:1, source:'store'
  }]}}])
})

test('repricing, insufficient currency, ownership, multi-item offers, invalid tokens and stale sessions cannot spend', async () => {
  for (const mutate of [
    d => d.widget.purchaseOptions[1].priceDetails[0].price.price = 999,
    d => d.balances.RP = 100, d => d.balances.RP = 1100, d => d.balances = null, d => d.widget.item.owned = true,
    d => d.widget.item.itemId = 201, d => d.widget.dependencies.push({owned:false}),
    d => d.widget.purchaseOptions[1].priceDetails.push(cost('IP',1)),
    d => d.widget.validationErrors.push({id:'private'}), d => d.widget.bundledItems = [{}],
    d => d.widget.purchaseOptions[1].priceDetails[0].price.purchasable = false,
    d => d.live = false
  ]) {
    const d = setup()
    const {token} = await d.preview()
    mutate(d)
    assert.ok((await d.run('buyItem',{token,...rp})).reason)
    assert.deepEqual(d.posts,[])
  }
  for (const args of [{currency:'x'}, {price:0}, {price:'790'}, {token:'bad'}]) {
    const d = setup()
    const {token} = await d.preview()
    assert.ok((await d.run('buyItem',{token,...rp,...args})).reason)
    assert.deepEqual(d.posts,[])
  }
})

test('unconfirmed orders and transport failures never imply success or trigger another POST', async () => {
  for (const receipt of [null, {}, {useRMSConfirmation:true,transactions:[{itemKey:champion,transactionId:'123'}]},
    {transactions:[{itemKey:{...champion,itemId:999},transactionId:'123'}]}]) {
    const d = setup()
    d.receipt = receipt
    const {token} = await d.preview()
    assert.equal((await d.run('buyItem',{token,...rp})).confirmed,false)
    assert.equal(d.posts.length,1)
  }
  const d = setup()
  const {token} = await d.inspect()
  d.fail = true
  await assert.rejects(d.run('openLoot',{token,count:1}))
  assert.ok((await d.run('openLoot',{token,count:1})).reason)
  assert.equal(d.posts.length,1)
})

test('art is restricted to known IDs and safe game data paths', async () => {
  const d = setup()
  d.inventory.push({ ...loot('MATERIAL_other',1), tilePath:'/lol-game-data/assets/../../secret.png' })
  const {items} = await d.run('loot')
  assert.equal(items.length,3)
  await assert.rejects(d.run('inspectLoot',{key:'../other'}))
  assert.deepEqual(await d.run('collectionArt',{ids:[items[0].art,items[2].art]}),{1:'tile'})
  assert.deepEqual(await d.run('collectionArt',{ids:[123456,'https://fake.com']}),{})
  await assert.rejects(d.run('collectionArt',{ids:[1,2,3]}))
  assert(!d.calls.some(url => url.includes('secret') || url.startsWith('http')))
})

test('the League adapter checks current account, phase and live peer immediately before spending', async () => {
  for (const event of ['account','phase','unlink','queue']) {
    const d = setup()
    const api = new League()
    api.api = {request:d.request}
    api.identity = d.account
    api.state = {status:'online',phase:'Lobby'}
    await api.run('store',store)
    const {token} = await api.run('inspectItem',query,()=>d.live)
    if (event === 'account') d.account++
    if (event === 'phase') d.phase = 'ReadyCheck'
    if (event === 'unlink') d.live = false
    if (event === 'queue') {
      api.state.queue = {}
      await assert.rejects(api.run('buyItem',{token,...rp}))
    } else assert.ok((await api.run('buyItem',{token,...rp})).reason)
    assert.equal(d.posts.length,0)
  }
})

test('demo wallet and loot share state and restart independently', async () => {
  const demo = new Demo()
  await demo.run('store',{section:'HEXTECH_CRAFTING'})
  const {token} = await demo.run('inspectItem',{key:'HEXTECH_CRAFTING_3'})
  assert.ok((await demo.run('buyItem',{token,price:125,currency:'RP'})).confirmed)
  assert.deepEqual((await demo.run('store',store)).balances,{IP:7650,RP:1955})
  await demo.run('loot')
  assert.equal((await demo.run('inspectLoot',{key:chest})).max,3)
  const other = new Demo()
  assert.equal((await other.run('store',store)).balances.RP,2080)
})

test('expired quotes and refreshes invalidate the previous confirmation', async t => {
  t.mock.timers.enable({apis:['Date'], now:1800000000000})
  const d = setup()
  const first = await d.preview()
  t.mock.timers.tick(61000)
  assert.match((await d.run('buyItem',{token:first.token,...rp})).reason,/expirada/)
  const second = await d.inspect()
  await d.run('loot')
  assert.ok((await d.run('openLoot',{token:second.token,count:1})).reason)
  assert.equal(d.posts.length,0)
})

test('client skin and chroma indexes are fetched once, without forwarding URLs or account fields', async () => {
  const paths = []
  const skin = '/lol-game-data/assets/ASSETS/Characters/Fox/Skin01.jpg'
  const chroma = '/lol-game-data/assets/ASSETS/Characters/Fox/Skin02.png'
  const rows = [1,2].map(id => ({...item,inventoryType:'CHAMPION_SKIN', itemId:id,iconUrl:'//tracking.invalid/skin'}))
  const c = new Collection(async path => {
    paths.push(path)
    if (path.startsWith('/lol-store/v1/catalog')) return rows
    if (path.endsWith('/skins.json')) return { 1:{id:1,tilePath:skin,chromas:[{id:2,chromaPath:chroma}]} }
    if ([skin,chroma].includes(path)) return path === skin ? 'tile' : 'color'
    return null
  }, () => true)
  const catalog = await c.run('store',{section:'CHAMPION_SKIN'})
  assert(!JSON.stringify(catalog).includes('tracking'))
  for (const entry of catalog.items) {
    const images = await c.run('collectionArt',{ids:[entry.art]})
    assert.equal(images[entry.art],entry.id === 1 ? 'tile' : 'color')
  }
  assert.equal(paths.filter(p=>p.endsWith('/skins.json')).length,1)
  assert.ok(!paths.some(p=>p.includes('tracking')))
})
