<script setup>
import { ref, computed, inject, onMounted } from 'vue'
import { Pencil, Plus, Trash2, Check } from '@lucide/vue'
const { busy, run, request } = inject('mimic')
defineProps({ pages:Array })
const emit = defineEmits(['close'])
const data = ref({}), form = ref(null), removing = ref(null), failed = ref(false)
const tree = id => data.value.styles?.find(s => s.id === id)
const primary = computed(() => tree(form.value.primaryStyleId)?.rows || [])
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
function change(main) {
  if (main && form.value.primaryStyleId === form.value.subStyleId) {
    form.value.subStyleId = data.value.styles.find(s => s.id !== form.value.primaryStyleId).id
  }
  selected.value.fill(0, main ? 0 : 4, 6)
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
        <Check v-if="page.active"/>{{ page.name }}</button>
      <button v-if="page.editable && data.styles?.length" class="icon" aria-label="Editar página" @click="edit(page)"><Pencil/></button>
      <button v-if="page.deletable" class="icon" aria-label="Excluir página" @click="removing=page"><Trash2/></button>
    </div>
    <button v-if="data.styles?.length>=2" class="secondary" @click="edit()"><Plus/>Nova página</button>
    <p v-else>{{ failed || data.styles ? 'Editor indisponível nesta sessão.' : 'Carregando runas…' }}</p>
  </template>
  <template v-else>
    <input aria-label="Nome da página" v-model="form.name" maxlength="40">
    <h3>Árvore principal</h3>
    <select aria-label="Árvore principal" v-model="form.primaryStyleId" @change="change(true)">
      <option v-for="s in data.styles" :key="s.id" :value="s.id">{{ s.name }}</option>
    </select>
    <div v-for="(row,i) in primary.slice(0,4)" :key="i" class="rune-row">
      <button v-for="id in row" :key="id" :class="{selected:selected[i]===id}" @click="selected[i]=id">{{ data.perks[id] || id }}</button>
    </div>
    <h3>Secundária · duas linhas diferentes</h3>
    <select aria-label="Árvore secundária" v-model="form.subStyleId" @change="change(false)">
      <option v-for="s in data.styles" :key="s.id" :value="s.id" :disabled="form.primaryStyleId===s.id">{{ s.name }}</option>
    </select>
    <div v-for="(row,i) in secondary" :key="i" class="rune-row">
      <button v-for="id in row" :key="id" :class="{selected:selected.slice(4,6).includes(id)}" @click="selectSecondary(row,id)">{{ data.perks[id] || id }}</button>
    </div>
    <h3>Atributos</h3>
    <div v-for="(row,i) in primary.slice(4,7)" :key="i" class="rune-row">
      <button v-for="id in row" :key="id" :class="{selected:selected[i+6]===id}" @click="selected[i+6]=id">{{ data.perks[id] || id }}</button>
    </div>
    <button class="primary" :disabled="busy || !canSave" @click="run('savePage', form, close)">Salvar página</button>
  </template>
</template>
