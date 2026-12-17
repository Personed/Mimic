<script setup>
import { computed, inject } from 'vue'
import { Package, Gem, Smile, Shield, UserRound, Drama, KeyRound, Box } from '@lucide/vue'
import GameIcon from './GameIcon.vue'
import atlas from '../icons/collection.webp'
import images from '../icons/collection.json'
import champions from '../icons/catalog.json' with { type:'json' }

const props = defineProps({ item:Object, image:String })
const { icons, observe } = inject('collectionArt')
const alias = {HEXTECH_CRAFTING_1:'CHEST_generic', HEXTECH_CRAFTING_3:'MATERIAL_key', HEXTECH_CRAFTING_224:'CHEST_224'}
const key = computed(() => props.image || alias[props.item?.image] || props.item?.image || '')
const entries = Object.keys(images)
const columns = 5, rows = Math.ceil(entries.length / columns)
const index = computed(() => entries.indexOf(key.value))
const champion = computed(() => Number(/^CHAMPION_(\d+)$/.exec(key.value)?.[1]))
const fallback = computed(() => ({
  CHAMPION:UserRound, CHAMPION_SKIN:Drama, EMOTE:Smile, SUMMONER_ICON:UserRound, WARD_SKIN:Shield,
  CURRENCY:Gem, MATERIAL:KeyRound, CHEST:Box
})[props.item?.type || key.value.split('_')[0]] || Package)
</script>

<template>
  <i class="collect-icon" :ref="el => index < 0 && observe(el, item?.art)" :data-art="key" aria-hidden="true">
    <img v-if="index >= 0" :src="atlas" class="atlas" alt="" draggable="false"
      :style="{width:100 * columns + '%', height:100 * rows + '%', left:-100 * (index % columns) + '%', top:-100 * Math.floor(index / columns) + '%'}">
    <img v-else-if="icons[item?.art]" :src="icons[item.art]" alt="" draggable="false">
    <GameIcon v-else-if="champions.champion[champion]" kind="champion" :id="champion"/>
    <span v-else><component :is="fallback"/></span>
  </i>
</template>

<style scoped>
.collect-icon { display:inline-grid; place-items:center; position:relative; flex:none; width:var(--art,24px); aspect-ratio:1; overflow:hidden; --icon-size:100%; clip-path:inset(1px round 7%) }
.collect-icon .atlas { position:absolute; max-width:none; }
.collect-icon > img:not(.atlas) { width:100%; height:100%; position:absolute; object-fit:contain }
.collect-icon > span { width:100%; height:100%; display:grid; place-items:center; color:var(--violet) }
.collect-icon > span svg { width:53%; height:53%; stroke-width:1.3 }
</style>
