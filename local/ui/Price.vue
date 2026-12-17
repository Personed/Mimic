<script setup>
import CollectionIcon from './CollectionIcon.vue'
defineProps({ currency:String, amount:Number, original:Number })
</script>

<template>
  <span class="price" :class="currency">
    <CollectionIcon :image="currency === 'IP' ? 'CURRENCY_champion' : 'CURRENCY_RP'"/>
    <s v-if="original > amount">{{ original.toLocaleString('pt-BR') }}</s>
    {{ amount?.toLocaleString('pt-BR') ?? '—' }} {{ currency === 'IP' ? 'EA' : 'RP' }}
  </span>
</template>

<style scoped>
.price { font-variant-numeric:tabular-nums; display:inline-flex; align-items:center; gap:4px; font-weight:700; white-space:nowrap; --art:1.25em }
.price .collect-icon { transform:scale(1.5) }
.IP { color:#8ddcfd }
.RP { color:#ffd69c }
s { color:var(--muted); font-size:.87em; font-weight:500 }
</style>
