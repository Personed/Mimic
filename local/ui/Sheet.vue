<script setup>
import { onMounted, ref, inject } from 'vue'
import { X } from '@lucide/vue'

defineProps({ title: String })
defineEmits(['close'])
const dialog = ref()
const { error } = inject('mimic', {})
onMounted(() => dialog.value.showModal())
</script>

<template>
  <dialog ref="dialog" :aria-label="title" @cancel.prevent="$emit('close')" @click.self="$emit('close')">
    <div class="sheet">
      <header><h2>{{ title }}</h2><button class="icon" aria-label="Fechar" @click="$emit('close')"><X/></button></header>
      <p v-if="error" role="alert" class="sheet-error">{{ error }}</p>
      <slot/>
    </div>
  </dialog>
</template>
