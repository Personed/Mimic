const list = value => Array.isArray(value) ? value : []
const positive = value => Number.isSafeInteger(value) && value > 0
const currencies = ['IP','RP']
export const sections = {
  CHAMPION:'Campeões', CHAMPION_SKIN:'Skins', RECOLOR:'Cromas', HEXTECH_CRAFTING:'Espólios',
  EMOTE:'Emotes', WARD_SKIN:'Sentinelas', SUMMONER_ICON:'Ícones'
}
const inPeriod = (start, end, now) => (!start || Date.parse(start) <= now) && (!end || Date.parse(end) > now)
const encodeArray = values => encodeURIComponent(JSON.stringify(values))

export async function wallet(request) {
  const path = '/lol-inventory/v1/wallet'
  let data = await request(path + '?currencyTypes=' + encodeArray(currencies)).catch(() => null)
  if (!data || currencies.every(c => data[c] == null && data[c.toLowerCase()] == null)) {
    const parts = await Promise.all(currencies.map(c => request(path + '/' + c).catch(() => null)))
    data = Object.assign({}, ...parts)
    if (!Object.keys(data).length) data = await request('/lol-store/v1/wallet').catch(() => null)
  }
  const balance = currency => {
    const n = data?.[currency] ?? data?.[currency.toLowerCase()]
    return Number.isSafeInteger(n) && n >= 0 ? n : null
  }
  return { IP:balance('IP'), RP:balance('RP') }
}

function prices(item, now) {
  const options = new Map()
  const sale = item.sale
  const offers = sale && inPeriod(sale.startDate, sale.endDate, now) ? list(sale.prices) : []
  for (const { cost, currency, discount } of [...list(item.prices), ...offers]) {
    if (!currencies.includes(currency) || !positive(cost)) continue
    const original = options.get(currency)?.price
    options.set(currency, { currency, price:cost, original:original > cost ? original : undefined,
      deal:!!(discount > 0 || original > cost) })
  }
  return [...options.values()].sort((a,b) => currencies.indexOf(a.currency) - currencies.indexOf(b.currency))
}

export async function shop(request, section, art) {
  if (typeof section !== 'string' || !Object.hasOwn(sections, section)) throw Error('Seção inválida')
  const type = section === 'RECOLOR' ? 'CHAMPION_SKIN' : section
  const catalog = '/lol-store/v1/catalog'
  const [rows, owned, balances] = await Promise.all([
    request(catalog + '?inventoryType=' + encodeArray([type])).catch(() => request(catalog)),
    request('/lol-inventory/v2/inventory/' + type).catch(() => null), wallet(request)
  ])
  if (!Array.isArray(rows)) throw Error('Loja indisponível')
  const collection = new Set(list(owned).filter(i => i.owned || i.ownershipType === 'OWNED').map(i => i.itemId))
  const now = Date.now(), items = []
  for (const row of rows) {
    if (row?.inventoryType !== type || !row.active || !positive(row.itemId) || row.bundled ||
        !inPeriod(row.releaseDate, row.inactiveDate, now) || (row.subInventoryType === 'RECOLOR') !== (section === 'RECOLOR')) continue
    const options = prices(row, now)
    if (!options.length) continue
    const locales = row.localizations || {}
    const text = locales.pt_BR || Object.values(locales)[0]
    const key = type + '_' + row.itemId
    items.push({
      key, type, id:row.itemId, group:sections[section], name:text?.name || row.name || sections[section] + ' #' + row.itemId,
      options, owned:row.maxQuantity === 1 && collection.has(row.itemId),
      image:key, art:art(key, row.iconUrl)
    })
  }
  return { items, balances }
}

// The catalog is for browsing only. Require a single, explicit price for
// this exact item in the purchase widget. Do not buy dependencies or bundles.
export async function offer(request, { type, id }) {
  const [widget, balances] = await Promise.all([
    request('/lol-purchase-widget/v1/purchasable-item?inventoryType=' + type + '&itemId=' + id),
    wallet(request)
  ])
  const item = widget?.item
  const blocked = reason => ({ reason, balances, options:[] })
  if (item?.itemId !== id || item.inventoryType !== type || list(widget.bundledItems).length) {
    return blocked('Oferta indisponível. Confira a loja no PC.')
  }
  if (item.owned) return blocked('Você já tem este item.')
  const missing = list(widget.dependencies).filter(i => !i.owned)
  if (missing.length) return blocked('Requer ' + missing.map(i => i.name || 'outro item').join(', ') + '.')
  if (list(widget.validationErrors).length) return blocked('O League bloqueou esta oferta. Confira os requisitos no PC.')
  const options = []
  for (const choice of list(widget.purchaseOptions)) {
    if (choice.priceDetails?.length !== 1) continue
    const { itemKey, price } = choice.priceDetails[0]
    if (itemKey?.inventoryType !== type || itemKey.itemId !== id || price?.purchasable !== true ||
        !currencies.includes(price.currencyType) || !positive(price.price)) continue
    options.push({ currency:price.currencyType, price:price.price,
      original:positive(price.originalPrice) ? price.originalPrice : price.price })
  }
  if (new Set(options.map(o => o.currency)).size !== options.length) return blocked('Preços ambíguos. Confira a oferta no PC.')
  options.sort((a,b) => currencies.indexOf(a.currency) - currencies.indexOf(b.currency))
  if (!options.length) return blocked('Nenhum preço individual em EA ou RP disponível no momento.')
  return { options, balances, description:item.description, name:item.name, subType:item.subInventoryType || '' }
}

export async function purchase(request, plan, option) {
  const { type, id, subType } = plan
  const itemKey = { inventoryType:type, itemId:id, subInventoryType:subType }
  const purchaseCurrencyInfo = {
    currencyType:option.currency, price:option.price, originalPrice:option.original, purchasable:true
  }
  const result = await request('/lol-purchase-widget/v2/purchaseItems', 'POST', {
    items:[{ itemKey, purchaseCurrencyInfo, quantity:1, source:'store' }]
  })
  const receipt = list(result?.transactions).find(t => t?.itemKey?.itemId === id && t.itemKey.inventoryType === type)
  return { confirmed:!!receipt?.transactionId && !result.useRMSConfirmation }
}
