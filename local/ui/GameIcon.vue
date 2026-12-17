<script>
import catalog from '../icons/catalog.json' with { type:'json' }
import champion from '../icons/champion.webp'
import spell from '../icons/spell.webp'
import rune from '../icons/rune.webp'

const images = { champion, spell, rune }
const cols = catalog.columns
const heights = Object.fromEntries(Object.keys(images).map(k => [k, Math.ceil(Object.keys(catalog[k]).length / cols)]))
</script>

<script setup>
import { computed } from 'vue'
const props = defineProps({ kind:{ type:String, required:true }, id:Number })
const crop = computed(() => {
  const entry = catalog[props.kind]?.[props.id]
  if (!entry) return null
  return {
    width:cols * 100 + '%', height:heights[props.kind] * 100 + '%',
    left:-(entry.index % cols) * 100 + '%', top:-Math.floor(entry.index / cols) * 100 + '%'
  }
})
</script>

<template>
  <i v-if="crop" class="game-icon" :data-kind="kind" :data-id="id" aria-hidden="true">
    <img :src="images[kind]" :style="crop" alt="" draggable="false">
  </i>
  <slot v-else/>
</template>

<style>
.game-icon { display:inline-block; flex:none; position:relative; overflow:hidden; width:var(--icon-size,32px); height:var(--icon-size,32px); border-radius:28%; transition:filter .22s, transform .24s var(--ease) }
.game-icon img { position:absolute; max-width:none; pointer-events:none }
.game-icon[data-kind=rune] { border-radius:50% }
.selected .game-icon { transform:scale(1.06); filter:drop-shadow(0 1px 6px #b79bff4d) }
</style>
