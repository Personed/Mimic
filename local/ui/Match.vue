<script setup>
import { inject, computed, watch, onUnmounted, ref } from 'vue'
import { Swords, Check, X, Users, Timer } from '@lucide/vue'
import { clock, mapName } from './format'
import Scene from './Scene.vue'

defineProps({ mode: String })
const { state, busy, run } = inject('mimic')
const passed = ref(0)
let synced = Date.now()
const interval = setInterval(() => { passed.value = (Date.now() - synced) / 1000 }, 200)
watch(state, () => { passed.value = 0; synced = Date.now() })
onUnmounted(() => clearInterval(interval))
const queue = computed(() => state.value.queue)
const ready = computed(() => state.value.ready)
const remaining = computed(() => Math.max(0, 12 - (ready.value?.timer || 0) - passed.value))
const responded = computed(() => ['Accepted', 'Declined'].includes(ready.value?.response))
const title = computed(() => state.value.queues?.find(q => q.id === state.value.lobby?.queueId)?.name)
</script>

<template>
  <section class="match content" :class="mode">
    <div class="arena"><Scene/></div>
    <div class="match-title">
      <span class="kicker">{{ title || 'League of Legends' }}</span>
      <h1>{{ mode === 'queue' ? 'Buscando partida' : 'Partida encontrada!' }}</h1>
    </div>
    <div class="dial">
      <svg viewBox="0 0 220 220" aria-hidden="true">
        <circle cx="110" cy="110" r="105" fill="none" stroke="#cbbdff36" stroke-width="2"/>
        <circle cx="110" cy="110" r="105" fill="none" stroke="currentColor" stroke-width="4" pathLength="100" stroke-linecap="round"
          :stroke-dasharray="mode === 'queue' ? '25 75' : (remaining / 12 * 100) + ' 100'"/>
      </svg>
      <Swords v-if="!responded"/><Check v-else/>
      <b v-if="mode === 'queue'">{{ clock(Math.floor((queue?.time || 0) + passed)) }}</b>
      <b v-else-if="!responded">{{ Math.ceil(remaining) }}</b>
      <span v-else>{{ ready?.response === 'Accepted' ? 'Aceita' : 'Recusada' }}</span>
    </div>
    <div v-if="mode === 'queue'" class="match-info">
      <span><Timer/>Estimativa {{ queue?.estimate ? clock(queue.estimate) : 'indisponível' }}</span>
      <span><Users/>{{ mapName(state.lobby?.mapId) }}</span>
    </div>
    <p v-else-if="responded">Aguardando o cliente…</p>
    <p v-else>Confirme sua participação antes do fim do tempo.</p>
    <div class="bottom">
      <button v-if="mode === 'queue'" class="secondary wide" :disabled="busy" @click="run('cancel')"><X/>Cancelar busca</button>
      <template v-else-if="!responded">
        <button class="primary wide" :disabled="busy" @click="run('accept')"><Check/>Aceitar partida</button>
        <button class="plain wide" :disabled="busy" @click="run('decline')">Recusar</button>
      </template>
    </div>
  </section>
</template>
