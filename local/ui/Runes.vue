<script setup>
import { ref, computed, inject, onMounted } from 'vue'
import { Pencil, Plus, Trash2, Check } from '@lucide/vue'
import GameIcon from './GameIcon.vue'
import catalog from '../icons/catalog.json' with { type:'json' }

const { busy, run, request } = inject('mimic')
defineProps({ pages:Array })
const emit = defineEmits(['close'])
const data = ref({}), form = ref(null), removing = ref(null), failed = ref(false)
const tree = id => data.value.styles?.find(s => s.id === id)
const perkName = id => data.value.perks?.[id] || catalog.rune[id]?.name || '#' + id
const primary = computed(() => {
  const rows = tree(form.value.primaryStyleId)?.rows || []
  return rows.length === 4 ? [...rows, ...catalog.styles[0].rows.slice(4)] : rows
})
const secondary = computed(() => tree(form.value.subStyleId)?.rows.slice(1,4) || [])
const selected = computed(() => form.value.selectedPerkIds)
const canSave = computed(() => form.value.name.trim() && selected.value.length === 9 && selected.value.every(id => id > 0))
const close = () => emit('close')
onMounted(async () => {
  try { data.value = await request('runes') } catch { failed.value = true }
})
function edit(page) {
  form.value = {
    id: page?.id, name: page?.name || 'Nova página',
    primaryStyleId: page?.primaryStyleId || data.value.styles[0].id,
    subStyleId: page?.subStyleId || data.value.styles[1].id,
    selectedPerkIds: Array.from({length:9}, (_,i) => page?.selectedPerkIds?.[i] || 0)
  }
}
function change(key, id) {
  if (form.value[key] === id) return
  form.value[key] = id
  if (key === 'primaryStyleId') {
    selected.value.fill(0, 0, 4)
    if (id !== form.value.subStyleId) return
    form.value.subStyleId = data.value.styles.find(s => s.id !== id).id
  }
  selected.value.fill(0, 4, 6)
}
function selectSecondary(row, id) {
  const [first, second] = selected.value.slice(4,6)
  if (row.includes(first)) selected.value[4] = id
  else if (row.includes(second)) selected.value[5] = id
  else selected.value.splice(4, 2, second, id)
}
</script>

<template>
  <template v-if="removing">
    <p>Excluir a página “{{ removing.name }}” do League?</p>
    <button class="danger" :disabled="busy" @click="run('deletePage', {id:removing.id}, close)">Excluir página</button>
    <button class="secondary" @click="removing=null">Voltar</button>
  </template>
  <template v-else-if="!form">
    <div v-for="page in pages" :key="page.id" class="row rune-page">
      <button class="secondary" :class="{selected:page.active}" :disabled="busy" @click="run('page', {id:page.id}, close)">
        <span class="page-icons">
          <GameIcon kind="rune" :id="page.selectedPerkIds?.[0] || page.primaryStyleId"/>
          <GameIcon kind="rune" :id="page.subStyleId"/>
        </span>
        <span>{{ page.name }}</span><Check v-if="page.active"/>
      </button>
      <button v-if="page.editable && data.styles?.length" class="icon" aria-label="Editar página" @click="edit(page)"><Pencil/></button>
      <button v-if="page.deletable" class="icon" aria-label="Excluir página" @click="removing=page"><Trash2/></button>
    </div>
    <button v-if="data.styles?.length>=2" class="secondary" @click="edit()"><Plus/>Nova página</button>
    <p v-else>{{ failed || data.styles ? 'Editor indisponível nesta sessão.' : 'Carregando runas…' }}</p>
  </template>
  <template v-else>
    <input aria-label="Nome da página" v-model="form.name" maxlength="40">
    <h3>Principal <em>{{ tree(form.primaryStyleId)?.name }}</em></h3>
    <div class="rune-row paths" role="group" aria-label="Árvore principal">
      <button v-for="s in data.styles" :key="s.id" :title="s.name" :aria-label="s.name" :aria-pressed="form.primaryStyleId===s.id"
        :class="{selected:form.primaryStyleId===s.id}" @click="change('primaryStyleId',s.id)">
        <GameIcon kind="rune" :id="s.id">{{ s.name }}</GameIcon>
      </button>
    </div>
    <div v-for="(row,i) in primary.slice(0,4)" :key="i" class="rune-row">
      <button v-for="id in row" :key="id" :class="{selected:selected[i]===id}" :aria-pressed="selected[i]===id" @click="selected[i]=id">
        <GameIcon kind="rune" :id="id"/>{{ perkName(id) }}
      </button>
    </div>
    <h3>Secundária <em>{{ tree(form.subStyleId)?.name }}</em></h3>
    <p class="rune-hint">Escolha duas runas de linhas diferentes.</p>
    <div class="rune-row paths" role="group" aria-label="Árvore secundária">
      <button v-for="s in data.styles" :key="s.id" :title="s.name" :aria-label="s.name" :aria-pressed="form.subStyleId===s.id"
        :class="{selected:form.subStyleId===s.id}" :disabled="form.primaryStyleId===s.id" @click="change('subStyleId',s.id)">
        <GameIcon kind="rune" :id="s.id">{{ s.name }}</GameIcon>
      </button>
    </div>
    <div v-for="(row,i) in secondary" :key="i" class="rune-row">
      <button v-for="id in row" :key="id" :class="{selected:selected.slice(4,6).includes(id)}" :aria-pressed="selected.slice(4,6).includes(id)" @click="selectSecondary(row,id)">
        <GameIcon kind="rune" :id="id"/>{{ perkName(id) }}
      </button>
    </div>
    <h3>Atributos</h3>
    <div v-for="(row,i) in primary.slice(4,7)" :key="i" class="rune-row">
      <button v-for="id in row" :key="id" :class="{selected:selected[i+6]===id}" :aria-pressed="selected[i+6]===id" @click="selected[i+6]=id">
        <GameIcon kind="rune" :id="id"/>{{ perkName(id) }}
      </button>
    </div>
    <button class="primary" :disabled="busy || !canSave" @click="run('savePage', form, close)">Salvar página</button>
  </template>
</template>
