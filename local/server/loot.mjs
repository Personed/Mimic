const list = value => Array.isArray(value) ? value : []
const positive = value => Number.isSafeInteger(value) && value > 0
const valid = id => typeof id === 'string' && /^[a-z0-9_:-]{1,180}$/i.test(id)
const names = {
  MATERIAL_key: 'Chave Hextec', MATERIAL_key_fragment: 'Fragmento de chave',
  CURRENCY_champion: 'Essência Azul', CURRENCY_cosmetic: 'Essência Laranja', CURRENCY_mythic: 'Essência Mítica'
}
const category = type => {
  if (type === 'CHEST') return 'Baús e cápsulas'
  if (type.startsWith('SKIN') || type === 'CHAMPION_SKIN') return 'Skins'
  if (type.startsWith('CHAMPION')) return 'Campeões'
  if (type === 'CURRENCY') return 'Essências'
  if (type === 'MATERIAL') return 'Materiais'
  return 'Outros'
}

// Only expose fields needed by the inventory, the confirmation and the reveal.
function display(item, count, art) {
  const key = item.lootId || item.lootName
  const type = String(item.type || key.split('_')[0]).toUpperCase()
  const id = item.storeItemId
  const group = category(type)
  const kind = group === 'Skins' ? 'CHAMPION_SKIN' : group === 'Campeões' ? 'CHAMPION' : type
  const detail = { SKIN_RENTAL:'Fragmento de skin', CHAMPION_RENTAL:'Fragmento de campeão',
    SKIN:'Skin permanente', CHAMPION:'Campeão permanente' }[type]
  const image = positive(id) && ['CHAMPION','CHAMPION_SKIN','EMOTE','WARD_SKIN','SUMMONER_ICON'].includes(kind)
    ? kind + '_' + id : item.lootName || key
  return {
    key, name:item.localizedName || item.itemDesc || names[image] || key.replaceAll('_',' '),
    count, group, detail, rarity:item.rarity, fresh:!!item.isNew, owned:item.itemStatus === 'OWNED',
    description:item.localizedDescription, openable:type === 'CHEST', image,
    art:art(image, item.tilePath || item.asset)
  }
}

export async function inventory(request, art) {
  const all = await request('/lol-loot/v1/player-loot')
  if (!Array.isArray(all)) throw Error('Espólios indisponíveis')
  return all.filter(i => valid(i?.lootId) && positive(i.count)).map(i => display(i, i.count, art))
}

// An opening recipe must explicitly consume the selected container. Never
// substitute a different material, disenchant, reroll or guess a recipe name.
export async function opening(request, key, art) {
  if (!valid(key)) throw Error('Espólio inválido')
  const [items, recipes] = await Promise.all([
    inventory(request, art), request('/lol-loot/v1/recipes/initial-item/' + encodeURIComponent(key))
  ])
  const selected = items.find(i => i.key === key && i.openable)
  if (!selected) return { reason:'Este espólio já não está no inventário.' }
  for (const recipe of list(recipes)) {
    if (!valid(recipe?.recipeName) || !/_OPEN$/i.test(recipe.recipeName) ||
        (recipe.type && recipe.type.toUpperCase() !== 'OPEN')) continue
    const slots = list(recipe.slots).slice().sort((a,b) => a.slotNumber - b.slotNumber)
    if (!slots.length || slots.length > 8) continue
    const ids = [], costs = new Map()
    for (const slot of slots) {
      const allowed = list(slot.lootIds)
      const id = allowed.includes(key) ? key : allowed.length === 1 ? allowed[0] : null
      if (!valid(id) || !positive(slot.quantity)) break
      ids.push(id)
      costs.set(id, (costs.get(id) || 0) + slot.quantity)
    }
    if (ids.length !== slots.length || !costs.has(key)) continue
    const inputs = [...costs].map(([id, quantity]) => ({
      ...(items.find(i => i.key === id) || display({lootId:id}, 0, art)), quantity
    }))
    const max = Math.min(recipe.singleOpen ? 1 : 10, ...inputs.map(i => Math.floor(i.count / i.quantity)))
    return {
      recipe:recipe.recipeName, ids, inputs, max,
      reason:max ? '' : 'Falta ' + inputs.filter(i => i.count < i.quantity).map(i => i.name).join(', ') + '.'
    }
  }
  return { reason:'O League não disponibilizou uma receita de abertura compatível. Confira o item no PC.' }
}

export async function craft(request, plan, count, art) {
  const path = '/lol-loot/v1/recipes/' + encodeURIComponent(plan.recipe) + '/craft?repeat=' + count
  const result = await request(path, 'POST', plan.ids)
  const rewards = []
  for (const entry of [...list(result?.added), ...list(result?.redeemed)]) {
    const item = entry?.playerLoot
    if (!valid(item?.lootId || item?.lootName) || !positive(entry.deltaCount)) continue
    const existing = rewards.find(r => r.key === (item.lootId || item.lootName))
    if (existing) existing.count += entry.deltaCount
    else rewards.push(display(item, entry.deltaCount, art))
  }
  const consumed = list(result?.removed).some(d => d?.playerLoot?.lootId === plan.key && Math.abs(d.deltaCount) >= count)
  return { confirmed:consumed || rewards.length > 0, rewards }
}
