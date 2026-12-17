import { inventory, opening, craft } from './loot.mjs'
import { shop, offer, purchase } from './store.mjs'

export const collectionActions = new Set(['loot','store','collectionArt','inspectLoot','inspectItem','openLoot','buyItem'])
export function canBrowse(state) {
  return state.status === 'online' && !state.queue && !state.ready && !state.draft &&
    (!state.phase || ['None','Lobby'].includes(state.phase))
}

const base = '/lol-game-data/assets/'
function safeImage(path) {
  return typeof path === 'string' && path.startsWith(base) && path.length <= 400 &&
    !path.includes('..') && /^\/[\w./-]+\.(?:jpe?g|png)$/i.test(path) ? path : null
}

// Resolve only IDs projected by this server. Never turn a phone-supplied
// URL into a client request. Keep the large game-data indexes on the PC.
class Art {
  entries = new Map()
  indexes = new Map()
  constructor(request) { this.request = request }
  register = (key, path) => {
    const known = this.entries.get(key)
    if (!known || (!known.path && safeImage(path))) {
      this.entries.set(key, { path:safeImage(path), id:known?.id ?? this.entries.size + 1 })
    }
    return this.entries.get(key).id
  }
  async index(file) {
    const data = await this.request(base + 'v1/' + file + '.json')
    const paths = new Map()
    for (const item of Object.values(data?.LootItems || data || {})) {
      if (file === 'loot') {
        paths.set(item.id, item.image)
        if (item.mappedStoreId && ['Chest','Material'].includes(item.type)) paths.set(item.mappedStoreId, item.image)
      } else {
        paths.set(item.id, item.tilePath || item.inventoryIcon || item.wardImagePath)
        for (const c of item.chromas || []) paths.set(c.id, c.chromaPath || c.tilePath)
      }
    }
    return paths
  }
  async path(key) {
    const [, type, number] = /^(.*)_(\d+)$/.exec(key) || []
    const id = Number(number)
    if (type === 'SUMMONER_ICON') return base + 'v1/profile-icons/' + id + '.jpg'
    if (type === 'CHAMPION') return base + 'v1/champion-icons/' + id + '.png'
    const file = ({CHAMPION_SKIN:'skins', EMOTE:'summoner-emotes', WARD_SKIN:'ward-skins'})[type] || 'loot'
    if (!this.indexes.has(file)) this.indexes.set(file, this.index(file).catch(() => new Map()))
    const paths = await this.indexes.get(file)
    return safeImage(paths.get(file === 'loot' && type !== 'HEXTECH_CRAFTING' ? key : id))
  }
  async get(ids) {
    if (!Array.isArray(ids) || ids.length > 2) throw Error('Limite de imagens')
    const result = {}
    const requested = [...this.entries].filter(([,e]) => ids.includes(e.id))
    await Promise.all(requested.map(async ([key, entry]) => {
      const path = entry.path || await this.path(key)
      if (path) result[entry.id] = await this.request(path, 'GET', undefined, 'collection').catch(() => null)
    }))
    return result
  }
}

// One short-lived quote per account. A confirmation consumes the quote before
// any await, including when validation, transport, or the final request fails.
export class Collection {
  items = new Map()
  constructor(request, check) {
    this.request = request
    this.check = check
    this.art = new Art(request)
  }
  async run(action, a, active = () => true) {
    if (action === 'collectionArt') return this.art.get(a.ids)
    if (this.busy) throw Error('Operação pendente')
    this.busy = true
    try {
      const previous = this.plan
      this.plan = null
      if (action === 'loot' || action === 'store') {
        const result = action === 'loot' ? { items:await inventory(this.request, this.art.register) }
          : await shop(this.request, a.section, this.art.register)
        this.items = new Map(result.items.map(item => [item.key, item]))
        return result
      }
      if (action === 'inspectLoot' || action === 'inspectItem') {
        const item = this.items.get(a.key)
        const loot = action === 'inspectLoot'
        if (!item || (loot ? !item.openable : !item.options || item.owned)) throw Error('Item inválido')
        const info = loot ? await opening(this.request, item.key, this.art.register) : await offer(this.request, item)
        if (info.reason) return { reason:info.reason }
        const token = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
        this.plan = { ...info, key:item.key, type:item.type, id:item.id, token, active,
          until:Date.now() + 60000, action:loot ? 'openLoot' : 'buyItem' }
        const { inputs, max, options, balances, description, name } = info
        return { inputs, max, options, balances, description, name, token }
      }
      if (!previous || previous.token !== a.token || previous.action !== action || !previous.active() ||
          Date.now() > previous.until) return { reason:'Confirmação expirada. Selecione o item de novo.' }
      return await this.commit(previous, a, active)
    } finally { this.busy = false }
  }
  async commit(plan, a, active) {
    const loot = plan.action === 'openLoot'
    const fresh = loot ? await opening(this.request, plan.key, this.art.register) : await offer(this.request, plan)
    if (fresh.reason) return { reason:fresh.reason }
    let option
    if (loot) {
      const costs = p => JSON.stringify(p.inputs.map(i => [i.key, i.quantity]))
      if (!Number.isSafeInteger(a.count) || a.count < 1 || a.count > Math.min(plan.max, fresh.max) ||
          fresh.recipe !== plan.recipe || costs(plan) !== costs(fresh) || JSON.stringify(plan.ids) !== JSON.stringify(fresh.ids)) {
        return { reason:'Os requisitos mudaram. Confira os espólios de novo.' }
      }
    } else {
      const matches = o => o.currency === a.currency && o.price === a.price
      option = fresh.options.find(matches)
      if (!option || !plan.options.some(matches) || fresh.subType !== plan.subType ||
          fresh.name !== plan.name || fresh.balances[a.currency] !== plan.balances[a.currency] ||
          !(fresh.balances[a.currency] >= a.price)) {
        return { reason:'O preço ou o saldo mudou. Revise a oferta de novo.' }
      }
    }
    if (!await this.check() || !active() || !plan.active() || Date.now() > plan.until) {
      return { reason:'A sessão mudou ou expirou. Confira o League no PC.' }
    }
    this.items.clear()
    return loot ? craft(this.request, plan, a.count, this.art.register) : purchase(this.request, plan, option)
  }
}
