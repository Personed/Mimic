<script setup>
import { computed, inject, onMounted, provide, ref, shallowRef, watch } from 'vue'
import { RefreshCw, Search, PackageOpen, LoaderCircle, BadgePercent, CircleCheck, ArrowDownAZ, ChevronDown, LockKeyhole } from '@lucide/vue'
import { sections } from '../server/store.mjs'
import { portraits } from './portraits'
import CollectionIcon from './CollectionIcon.vue'
import ItemDetails from './ItemDetails.vue'
import Price from './Price.vue'

const props = defineProps({ store:Boolean })
const { request, busy, demo, state } = inject('mimic')
provide('collectionArt', portraits('collection'))
const items = shallowRef([]), balances = ref({}), selected = ref(null)
const section = ref('CHAMPION'), group = ref('Tudo'), query = ref(''), order = ref('default')
const loading = ref(false), failed = ref(false), limit = ref(30)
const groups = computed(() => ['Tudo', ...new Set(items.value.map(i => i.group))])
const categories = computed(() => props.store ? sections : Object.fromEntries(groups.value.map(g => [g,g])))
const clean = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const deal = item => item.options?.find(p => p.deal)
const keys = computed(() => items.value.find(i => i.image === 'MATERIAL_key')?.count ?? 0)
const filtered = computed(() => {
  const text = clean(query.value.trim())
  const matches = items.value.filter(i => (group.value === 'Tudo' || i.group === group.value) &&
    clean(i.name).includes(text) && (order.value !== 'sale' || deal(i)) &&
    (order.value !== 'available' || !i.owned))
  const alphabetical = (a,b) => a.name.localeCompare(b.name, 'pt-BR')
  if (order.value === 'name') return matches.sort(alphabetical)
  if (order.value === 'count') return matches.sort((a,b) => b.count - a.count)
  if (props.store) return matches.sort((a,b) => Number(a.owned) - Number(b.owned) ||
    Number(!!deal(b)) - Number(!!deal(a)) || alphabetical(a,b))
  return matches.sort((a,b) => Number(b.openable) - Number(a.openable))
})
watch([section, group, order, query], () => { limit.value = 30 })
async function load() {
  if (loading.value) return
  failed.value = false
  loading.value = true
  try {
    const result = props.store ? await request('store', {section:section.value}) : await request('loot')
    items.value = result.items
    balances.value = result.balances || {}
    if (!groups.value.includes(group.value)) group.value = 'Tudo'
  } catch {
    failed.value = true
    items.value = []
    balances.value = {}
  } finally { loading.value = false }
}
function changeSection(key, event) {
  if (props.store && section.value !== key) {
    section.value = key
    query.value = ''
    order.value = 'default'
    load()
  } else if (!props.store) group.value = key
  event.currentTarget.scrollIntoView({block:'nearest', inline:'nearest'})
}
onMounted(load)
</script>

<template>
  <section class="collection content" :class="{shop:store}">
    <div class="spread heading">
      <h1>{{ store ? 'Loja' : 'Espólios' }}</h1>
      <div v-if="!loading && !failed" class="wallet">
        <template v-if="store">
          <Price v-for="currency in ['IP','RP']" :key="currency" :currency="currency" :amount="balances[currency]"/>
        </template>
        <span v-else><CollectionIcon image="MATERIAL_key"/>{{ keys }} {{ keys === 1 ? 'chave' : 'chaves' }}</span>
      </div>
      <button class="icon" aria-label="Atualizar" :disabled="loading || busy" @click="load"><RefreshCw :class="{spin:loading}"/></button>
    </div>
    <p v-if="!demo && !state.spending" class="readonly"><LockKeyhole/>Só consulta · libere gastos no PC</p>
    <div class="filters" aria-label="Categorias">
      <button v-for="(label,key) in categories" :key="key"
        :aria-pressed="(store ? section : group) === key" :disabled="loading || busy" @click="changeSection(key,$event)">{{ label }}</button>
    </div>
    <div class="row">
      <label class="search"><Search/><input type="search" v-model="query" :aria-label="store ? 'Buscar na loja' : 'Buscar espólio'"
        :placeholder="store ? 'Buscar em ' + sections[section].toLowerCase() : 'Buscar espólio'"></label>
      <label class="sort">
        <BadgePercent v-if="order === 'sale'"/><ArrowDownAZ v-else/><ChevronDown/>
        <select v-model="order" aria-label="Ordenar e filtrar">
          <option value="default">{{ store ? 'Destaques' : 'Baús primeiro' }}</option>
          <option value="name">Nome (A–Z)</option>
          <option v-if="store" value="sale">Só promoções</option>
          <option v-if="store" value="available">Ocultar adquiridos</option>
          <option v-else value="count">Maior quantidade</option>
        </select>
      </label>
    </div>
    <div v-if="loading || failed || !filtered.length" class="empty-collection" role="status">
      <LoaderCircle v-if="loading" class="spin"/><PackageOpen v-else/>
      <p v-if="loading">Consultando o League…</p>
      <template v-else-if="failed">
        <p>Não foi possível carregar {{ store ? 'a loja' : 'os espólios' }}. Confira o cliente no PC.</p>
        <button class="secondary" @click="load"><RefreshCw/>Tentar de novo</button>
      </template>
      <p v-else-if="!items.length">{{ store ? 'Nenhuma oferta nesta categoria.' : 'Você ainda não tem espólios.' }}</p>
      <template v-else>
        <p>Nenhum item encontrado.</p>
        <button class="secondary" @click="query=''; group='Tudo'; order='default'">Limpar filtros</button>
      </template>
    </div>
    <template v-else>
      <div class="spread result-count">
        <span>{{ filtered.length.toLocaleString('pt-BR') }} {{ filtered.length === 1 ? 'item' : 'itens' }}</span>
        <button v-if="order !== 'default'" @click="order='default'">{{ {name:'A–Z',count:'Quantidade',sale:'Promoções',available:'Não adquiridos'}[order] }} ×</button>
      </div>
      <div class="collection-grid">
        <button v-for="item in filtered.slice(0,limit)" :key="item.key" class="collect"
          :class="{'is-owned':store && item.owned}" :disabled="busy || (store && item.owned)" @click="selected=item">
          <span class="artboard" :class="item.rarity?.toLowerCase()"
            :data-type="item.type || (item.openable ? 'CHEST' : '')">
            <CollectionIcon :item="item"/>
            <span v-if="!store" class="quantity">×{{ item.count.toLocaleString('pt-BR') }}</span>
            <small v-if="item.fresh" class="new">Novo</small>
            <small v-if="deal(item) && !item.owned" class="deal">
              {{ deal(item).original ? '−' + Math.round(100 * (1 - deal(item).price / deal(item).original)) + '%' : 'Oferta' }}
            </small>
          </span>
          <strong>{{ item.name }}</strong>
          <div v-if="store" class="costs">
            <span v-if="item.owned"><CircleCheck/>Adquirido</span>
            <template v-else>
              <Price v-for="o in item.options" :key="o.currency" :currency="o.currency" :amount="o.price"
                :original="item.options.length === 1 ? o.original : undefined"/>
            </template>
          </div>
        </button>
      </div>
      <button v-if="filtered.length > limit" class="secondary more-items" @click="limit+=30">Mostrar mais<ChevronDown/></button>
    </template>
    <Transition name="sheet">
      <ItemDetails v-if="selected" :item="selected" :store="store" @refresh="load" @close="selected=null"/>
    </Transition>
  </section>
</template>
<style scoped>
.readonly { display:flex; align-items:center; gap:7px; font-size:.81rem; color:var(--violet) }
.readonly svg { width:16px }
.collection { gap:12px }
.heading { gap:8px }
.heading h1 { font-size:1.66rem }
.wallet, .wallet > span { display:flex; gap:7px; align-items:center; font-size:.85rem }
.wallet { margin-left:auto; font-variant-numeric:tabular-nums }
.heading .icon { width:42px; min-height:42px; color:var(--soft) }
.heading .icon svg { width:17px }
.filters { overflow-x:auto; display:flex; gap:20px; border-bottom:1px solid var(--edge); scrollbar-width:none }
@media(pointer:coarse) { .filters::-webkit-scrollbar { display:none } }
@media(pointer:fine) { .filters { scrollbar-width:thin; scrollbar-color:#60577d transparent } }
.filters button { flex:none; color:var(--soft); font-weight:600; font-size:.91rem; padding:0 1px; border-radius:0; border-bottom:2px solid transparent }
.filters button:focus-visible { outline-offset:-3px }
.filters button[aria-pressed=true] { color:#dbccff; border-color:var(--violet) }
.search { flex:1; min-width:0; margin:0 }
.search input { font-size:1rem }
.sort { position:relative; display:flex; align-items:center; justify-content:center; border:1px solid var(--edge); border-radius:14px; color:#d4c9ff; min-height:48px; width:60px }
.sort svg+svg { width:14px }
.sort select { position:absolute; inset:0; opacity:0; cursor:pointer }
.sort:focus-within { outline:2px solid var(--violet) }
.result-count { font-size:.8rem; line-height:1.2; color:var(--soft); min-height:20px }
.result-count button { min-height:36px; color:var(--violet) }
.collection-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:16px 10px }
.collect { flex-direction:column; justify-content:flex-start; gap:7px; min-width:0; font-size:.83rem; line-height:1.27 }
.collect strong { font-weight:600; overflow-wrap:anywhere; width:100% }
.artboard { position:relative; overflow:hidden; display:grid; place-items:center; width:100%; aspect-ratio:1; border:1px solid #c4b8ff25; border-radius:16px; background:radial-gradient(ellipse at 50% 63%,#41385d,#1f1d34 75%); --art:80% }
.artboard[data-type=CHEST] { background:radial-gradient(ellipse at 50% 62%,#3a5986,#1e233f 76%); border-color:#749ced55 }
.artboard.epic { background:radial-gradient(ellipse at 50% 65%,#61489a,#271d44 76%); border-color:#ad7df970 }
.artboard.legendary { background:radial-gradient(ellipse at 50% 62%,#7d5342,#322231 76%); border-color:#e0ae6970 }
.artboard .collect-icon { border-radius:13px; transition:transform .24s var(--ease) }
.collect:not(:disabled):hover .collect-icon { transform:scale(1.06) }
.quantity, .new, .deal { position:absolute; border-radius:7px; padding:3px 6px; font-weight:750; font-size:.73rem }
.quantity { bottom:5px; right:5px; color:#f6f3ff; background:#09091bd9; border:1px solid #e8deff21 }
.new, .deal { top:6px; left:6px; background:#a2f5d7; color:#112921; font-size:.67rem; box-shadow:0 2px 9px #09091b55 }
.shop .collection-grid { grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px }
.shop .collect { text-align:left; align-items:flex-start; font-size:.93rem; gap:7px }
.shop .artboard { aspect-ratio:1.36; --art:66%; background:radial-gradient(ellipse at 50% 70%,#53477d,#242039 78%) }
.shop .artboard:is([data-type=CHAMPION_SKIN],[data-type=SUMMONER_ICON]) { --art:100%; aspect-ratio:1 }
.shop .artboard[data-type=CHAMPION] { --art:51% }
.shop .artboard[data-type=CHAMPION] .collect-icon { box-shadow:0 0 0 3px #1b1730,0 0 0 4px #c6b5ff73,0 6px 20px #0005; border-radius:22% }
.costs, .costs > span { display:flex; align-items:center; gap:5px; flex-wrap:wrap; font-size:.8rem }
.costs { margin-top:auto; gap:6px }
.costs svg { width:15px }
.empty-collection { text-align:center; padding:55px 22px; display:grid; justify-items:center; gap:16px }
.empty-collection svg { width:32px; height:32px; color:var(--violet) }
.empty-collection button svg { width:18px; height:18px }
.more-items { margin-top:8px }
@media(max-width:365px) {
  .collection-grid { gap:15px 7px }
  .shop .collection-grid { gap:13px 10px }
  .costs > span { font-size:.74rem }
  .heading h1 { font-size:1.37rem }
  .wallet, .wallet > span { font-size:.76rem; gap:4px }
}
</style>
