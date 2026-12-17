// The demo supplies local LCU-shaped fixtures to the same adapter as the
// desktop. Each preview owns its own wallet, collection and reward sequence.
import { Collection, canBrowse } from './collection.mjs'

const chest = 'CHEST_generic', key = 'MATERIAL_key'
const containers = {
  [chest]:'Baú Hextec', CHEST_734:'Orbe Arcane 2024',
  CHEST_315:'Cápsula de Campeão', CHEST_224:'Baú do Mestre-artesão'
}
const keyName = 'Chave Hextec'
const loot = (lootId, localizedName, count, extra={}) => ({
  lootId, localizedName, count, type:lootId.split('_')[0], ...extra
})
const skin = (id, name, rarity) => loot('SKIN_RENTAL_' + id, name, 1,
  { type:'SKIN_RENTAL', storeItemId:id, rarity, localizedDescription:'Fragmento de skin' })
const shard = (id, name) => loot('CHAMPION_RENTAL_' + id, name, 1,
  { type:'CHAMPION_RENTAL', storeItemId:id, localizedDescription:'Fragmento de campeão' })
const price = (currency, cost) => ({currency, cost})
function listing(inventoryType, itemId, name, rp, ip, sale, subInventoryType) {
  return {
    inventoryType, itemId, active:true, localizations:{ pt_BR:{ name } }, subInventoryType,
    maxQuantity:inventoryType === 'HEXTECH_CRAFTING' ? 0 : 1,
    prices:[price('RP', rp), ...(ip ? [price('IP', ip)] : [])],
    sale:sale && {prices:[{ ...price('RP', sale), discount:1 - sale / rp }]}
  }
}
const catalog = [
  listing('CHAMPION',103,'Ahri',790,3150,395), listing('CHAMPION',222,'Jinx',880,4800,440),
  listing('CHAMPION',245,'Ekko',880,4800), listing('CHAMPION',22,'Ashe',260,450),
  listing('CHAMPION',99,'Lux',260,450), listing('CHAMPION',157,'Yasuo',790,3150),
  listing('CHAMPION',64,'Lee Sin',790,3150), listing('CHAMPION',51,'Caitlyn',790,3150),
  listing('CHAMPION',86,'Garen',260,450), listing('CHAMPION',39,'Irelia',790,3150),
  listing('CHAMPION_SKIN',103027,'Ahri Florescer Espiritual',1820,null,1350),
  listing('CHAMPION_SKIN',99006,'Lux Guardiã Estelar',1350,null,675),
  listing('CHAMPION_SKIN',157009,'Yasuo Emissário da Escuridão',1820),
  listing('CHAMPION_SKIN',22006,'Ashe Cupido Mortal',975),
  listing('CHAMPION_SKIN',103015,'Ahri K/DA',1350),
  listing('CHAMPION_SKIN',99007,'Lux Elementalista',3250),
  listing('CHAMPION_SKIN',103029,'Ahri Florescer Espiritual • Água-marinha',290,null,null,'RECOLOR'),
  listing('HEXTECH_CRAFTING',1,containers[chest],125), listing('HEXTECH_CRAFTING',3,keyName,125),
  listing('EMOTE',1030,'Boa tentativa',350), listing('WARD_SKIN',6,'Sentinela Boneco de Neve',640),
  listing('SUMMONER_ICON',1107,'Kennen Lua Sangrenta',250)
]

export function demoCollection(state) {
  const balances = { IP:7650, RP:2080 }
  const owned = new Set(['CHAMPION_22','CHAMPION_99','CHAMPION_157'])
  const items = [
    loot(chest, containers[chest], 4, {isNew:true,localizedDescription:'Requer uma Chave Hextec para abrir.'}),
    loot('CHEST_734', containers.CHEST_734, 3, {rarity:'Epic',isNew:true}),
    loot('CHEST_315', containers.CHEST_315, 2), loot('CHEST_224', containers.CHEST_224, 1, {rarity:'Legendary'}),
    loot(key, keyName, 2), loot('MATERIAL_key_fragment','Fragmento de chave',2),
    skin(99006, 'Lux Guardiã Estelar', 'Epic'), shard(222,'Jinx'),
    loot('CURRENCY_cosmetic','Essência Laranja',825), loot('CURRENCY_mythic','Essência Mítica',35)
  ]
  const add = item => {
    const existing = items.find(i => i.lootId === item.lootId)
    if (existing) existing.count += item.count
    else items.push({...item, isNew:true})
    return { playerLoot:item, deltaCount:item.count }
  }
  const drops = [skin(103027,'Ahri Florescer Espiritual','Legendary'), skin(157009,'Yasuo Emissário da Escuridão','Legendary'),
    skin(22006,'Ashe Cupido Mortal','Epic'),skin(103015,'Ahri K/DA','Epic')]
  let next = 0
  function widget(type, id) {
    const row = catalog.find(i => i.inventoryType === type && i.itemId === id)
    const itemKey = { inventoryType:type, itemId:id }
    const name = row.localizations.pt_BR.name
    const dependencies = row.subInventoryType === 'RECOLOR' ?
      [{name:'Ahri Florescer Espiritual',owned:owned.has('CHAMPION_SKIN_103027')}] : []
    const purchaseOptions = row.prices.map(({currency, cost}) => ({
      priceDetails:[{ itemKey, price:{ currencyType:currency, purchasable:true, originalPrice:cost,
        price:row.sale?.prices.find(p => p.currency === currency)?.cost || cost } }]
    }))
    return { item:{...itemKey, name, subInventoryType:row.subInventoryType, owned:owned.has(type+'_'+id)}, purchaseOptions, dependencies }
  }
  async function request(url, method = 'GET', body) {
    const [path, query] = url.split('?')
    const params = new URLSearchParams(query)
    if (method === 'GET') {
      if (path === '/lol-loot/v1/player-loot') return items
      if (path.startsWith('/lol-loot/v1/recipes/initial-item/')) {
        const id = path.split('/').pop()
        const parts = [id]
        if ([chest,'CHEST_224'].includes(id)) parts.push(key)
        return [{ recipeName:id+'_OPEN', type:'OPEN', singleOpen:id === 'CHEST_224',
          slots:parts.map((part, slotNumber) => ({lootIds:[part], slotNumber, quantity:1})) }]
      }
      if (path === '/lol-store/v1/catalog') return catalog
      if (path.startsWith('/lol-inventory/v2/inventory/')) {
        return catalog.filter(i => i.inventoryType === path.split('/').pop() && owned.has(i.inventoryType+'_'+i.itemId))
          .map(i => ({owned:true, itemId:i.itemId}))
      }
      if (path === '/lol-inventory/v1/wallet') return balances
      if (path === '/lol-purchase-widget/v1/purchasable-item') return widget(params.get('inventoryType'), +params.get('itemId'))
    }
    if (method === 'POST' && path.endsWith('/craft')) {
      const count = +params.get('repeat')
      const removed = body.map(id => {
        const item = items.find(i => i.lootId === id)
        item.count -= count
        return {playerLoot:item, deltaCount:-count}
      })
      const added = Array.from({length:count}, () => add(body[0] === 'CHEST_315' ? shard(245,'Ekko') : drops[next++ % drops.length]))
      if (body[0] === chest) added.push(add(loot('CURRENCY_cosmetic','Essência Laranja',count*150)))
      return { added, removed, redeemed:[] }
    }
    if (method === 'POST' && path === '/lol-purchase-widget/v2/purchaseItems') {
      const {itemKey, purchaseCurrencyInfo:cost} = body.items[0]
      const {inventoryType:type, itemId:id} = itemKey
      balances[cost.currencyType] -= cost.price
      if (type === 'HEXTECH_CRAFTING') add(id === 1 ? loot(chest,containers[chest],1) : loot(key,keyName,1))
      else owned.add(type+'_'+id)
      return { transactions:[{itemKey,transactionId:'demo'}] }
    }
    throw Error('Dados indisponíveis')
  }
  return new Collection(request, () => canBrowse(state))
}
