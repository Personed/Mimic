<script setup>
import { computed, inject, ref, watch, onUnmounted } from 'vue'
import { Check, Search, Dices, Gem, Shirt, Layers, RefreshCw, Zap, ChevronRight, Star } from '@lucide/vue'
import { roles, roleImage } from './format'
import Sheet from './Sheet.vue'
import Runes from './Runes.vue'
import GameIcon from './GameIcon.vue'
import catalog from '../icons/catalog.json' with { type:'json' }
import { portraits } from './portraits'

const { icons, observe } = portraits('champion')
const { state, busy, run, request, warn, demo } = inject('mimic')
const draft = computed(() => state.value.draft)
const player = computed(() => draft.value?.allies.find(p => p.me))
const turn = computed(() => draft.value?.action)
const sheet = ref(''), query = ref(''), champions = ref([]), loadout = ref({}), failed = ref(false)
const loading = ref(false), spellIndex = ref(0)
const champName = id => champions.value.find(c => c.id === id)?.name || catalog.champion[id]?.name || (id ? '#' + id : 'A definir')
const spellName = id => loadout.value.spells?.find(s => s.id === id)?.name || catalog.spell[id]?.name || 'Feitiço'
const keystone = computed(() => {
  const page = loadout.value.pages?.find(p => p.active)
  return page?.selectedPerkIds?.[0] || page?.primaryStyleId
})
const searchKey = text => text.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '')
const filter = computed(() => searchKey(query.value))
const favorites = ref(new Set())
const onlyFavorites = ref(false)
const preference = 'mimic-favorite-champions'
try {
  const saved = JSON.parse(localStorage.getItem(preference))
  if (Array.isArray(saved)) favorites.value = new Set(saved.filter(Number.isSafeInteger))
} catch { /* Storage is optional. */ }
function favorite(id) {
  if (favorites.value.has(id)) favorites.value.delete(id)
  else favorites.value.add(id)
  if (!favorites.value.size) onlyFavorites.value = false
  try { localStorage.setItem(preference, JSON.stringify([...favorites.value])) } catch { /* Keep in memory. */ }
}
const available = computed(() => champions.value.filter(c => c.available && !draft.value?.bans.includes(c.id)
  && (!onlyFavorites.value || favorites.value.has(c.id)) && searchKey(c.name).includes(filter.value))
  .sort((a,b) => Number(favorites.value.has(b.id)) - Number(favorites.value.has(a.id)) || a.name.localeCompare(b.name)))
const heading = computed(() => {
  if (draft.value?.phase === 'GAME_STARTING') return 'Partida começando'
  if (!turn.value) return 'Prepare-se'
  if (!turn.value.active) return 'Indique seu campeão'
  return turn.value.type === 'ban' ? 'Banir campeão' : 'Escolha seu campeão'
})
let end = 0, update = 0
const remaining = ref(0)
watch(draft, d => {
  remaining.value = Math.ceil(d?.seconds || 0)
  end = Date.now() + (d?.seconds || 0) * 1000
}, { immediate:true })
const interval = setInterval(() => { remaining.value = Math.max(0, Math.ceil((end - Date.now()) / 1000)) }, 250)
onUnmounted(() => clearInterval(interval))
async function loadChampions() {
  const current = ++update
  failed.value = false
  try {
    const grid = await request('champions')
    if (current === update) champions.value = grid
  } catch { failed.value = true }
}
async function equipment() {
  loading.value = true
  try { loadout.value = await request('loadout') }
  catch { warn('Não foi possível carregar as opções. Confira o PC.') }
  finally { loading.value = false }
}
function show(title) {
  sheet.value = title
  if (title !== 'Banco de campeões') equipment()
}
function close() {
  if (sheet.value === 'Runas') equipment()
  sheet.value = ''
}
function selectSpell(id) {
  const spells = [...player.value.spells], i = spellIndex.value
  if (spells[1-i] === id) spells[1-i] = spells[i]
  spells[i] = id
  run('spells', { first:spells[0], second:spells[1] }, close)
}
watch(() => turn.value?.id, () => {
  query.value = ''
  onlyFavorites.value = false
  close()
  if (draft.value) { loadChampions(); equipment() }
}, { immediate:true })
</script>

<template>
  <section class="draft content">
    <template v-if="draft && player">
      <div class="draft-head">
        <div><span class="kicker">Seleção</span><h1>{{ heading }}</h1></div>
        <b v-if="draft.seconds !== null" :class="{ urgent:remaining < 10 }">{{ remaining }}</b>
      </div>
      <div class="lineup">
        <div v-for="(side, idx) in [draft.allies, draft.rivals]" :key="idx">
          <h3>{{ idx ? 'Adversários' : 'Sua equipe' }}</h3>
          <span v-for="(p,i) in side" :key="i" class="line-player" :class="{ mine:p.me }">
            <img class="role-slot" :src="roleImage(p.role)" :alt="roles[p.role] || ''">
            <GameIcon kind="champion" :id="p.champion"/>
            <span>{{ champName(p.champion) }}{{ p.me ? ' · eu' : '' }}</span>
          </span>
        </div>
      </div>
      <div v-if="draft.bans.length" class="bans">
        Banidos
        <span v-for="(id,i) in draft.bans" :key="i" class="ban" :title="champName(id)">
          <GameIcon kind="champion" :id="id"><span>{{ champName(id) }}</span></GameIcon>
          <span v-if="catalog.champion[id]" class="visually-hidden">{{ champName(id) }}</span>
        </span>
      </div>
      <template v-if="turn">
        <div class="find-champ">
          <label class="search"><Search/><input type="search" v-model="query" aria-label="Buscar campeão" placeholder="Buscar campeão"></label>
          <button class="icon" aria-label="Só favoritos" :aria-pressed="onlyFavorites" :disabled="!favorites.size"
            @click="onlyFavorites=!onlyFavorites"><Star/></button>
          <button v-if="turn.selected" class="icon" :aria-label="(favorites.has(turn.selected) ? 'Remover dos favoritos ' : 'Favoritar ') + champName(turn.selected)"
            :aria-pressed="favorites.has(turn.selected)" @click="favorite(turn.selected)"><Star/><small>{{ favorites.has(turn.selected) ? '−' : '+' }}</small></button>
        </div>
        <div class="champions">
          <button v-for="c in available" :key="c.id" class="secondary" :class="{selected:c.id===turn.selected}" :disabled="busy"
            @click="run('hover', { turn:turn.id, id:c.id })">
            <GameIcon kind="champion" :id="c.id">
              <span v-if="!demo && icons[c.id] !== null" :ref="el => observe(el,c.id)" class="portrait">
                <img v-if="icons[c.id]" :src="icons[c.id]" alt="">
              </span>
            </GameIcon>
            {{ c.name }}
          </button>
        </div>
        <button v-if="!failed && !available.length && (query || onlyFavorites)" class="plain" @click="query=''; onlyFavorites=false">Nenhum resultado · Limpar filtros</button>
        <button v-else-if="failed || !available.length" class="plain" @click="loadChampions"><RefreshCw/>Atualizar campeões</button>
      </template>
      <div class="loadout">
        <button v-for="(spell, i) in player.spells" :key="i" class="secondary" @click="spellIndex=i; show('Feitiços')"><GameIcon kind="spell" :id="spell"><Zap/></GameIcon>{{ spellName(spell) }}</button>
        <button class="secondary" @click="show('Runas')"><GameIcon kind="rune" :id="keystone"><Gem/></GameIcon>Runas</button>
        <button class="secondary" :disabled="!player.champion" @click="show('Skins')"><Shirt/>Skins</button>
        <button v-if="draft.bench.length" class="secondary" @click="show('Banco de campeões')"><Layers/>Banco</button>
        <button v-if="draft.rerolls" class="secondary" :disabled="busy" @click="run('reroll')"><Dices/>Trocar ({{ draft.rerolls }})</button>
      </div>
      <div class="bottom" v-if="turn?.active">
        <button class="wide" :class="turn.type === 'ban' ? 'danger' : 'primary'" :disabled="!turn.selected || busy" @click="run('lock', { turn:turn.id, id:turn.selected })">
          <Check/>{{ turn.type === 'ban' ? 'Banir' : 'Confirmar' }} {{ turn.selected ? champName(turn.selected) : 'campeão' }}
        </button>
      </div>
      <Transition name="sheet"><Sheet v-if="sheet" :title="sheet" @close="close">
        <p v-if="loading">Carregando…</p>
        <template v-else-if="sheet === 'Feitiços'">
          <p v-if="!loadout.spells?.length">Sem feitiços disponíveis nesta fila.</p>
          <div class="spell-grid">
            <button v-for="s in loadout.spells" :key="s.id" class="secondary" :class="{selected:player.spells[spellIndex]===s.id}"
              :aria-pressed="player.spells[spellIndex]===s.id" :disabled="busy" @click="selectSpell(s.id)">
              <GameIcon kind="spell" :id="s.id"><Zap/></GameIcon>{{ s.name }}
            </button>
          </div>
        </template>
        <template v-else-if="sheet === 'Skins'">
          <p v-if="!loadout.skins?.length">Sem skins disponíveis. Confirme o campeão primeiro.</p>
          <button v-for="s in loadout.skins" :key="s.id" class="secondary" :class="{selected:player.skin===s.id}"
            :disabled="busy" @click="run('skin',{id:s.id}, close)">{{ s.name }}</button>
        </template>
        <template v-else-if="sheet === 'Banco de campeões'">
          <button v-for="id in draft.bench" :key="id" class="secondary spread" :disabled="busy" @click="run('swap',{id},close)"><span class="row"><GameIcon kind="champion" :id="id"/>{{ champName(id) }}</span><ChevronRight/></button>
        </template>
        <Runes v-else :pages="loadout.pages || []" @close="close"/>
      </Sheet></Transition>
    </template>
  </section>
</template>

<style scoped>
.find-champ { display:flex; gap:7px; align-items:center; margin:14px 0 11px }
.find-champ .search { margin:0; flex:1; min-width:0 }
.find-champ button { position:relative; color:var(--violet) }
.find-champ button[aria-pressed=true] svg { fill:currentColor; color:#ffcf77 }
.find-champ small { position:absolute; bottom:2px; right:4px; line-height:1; font-size:1rem }
</style>
