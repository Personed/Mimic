<script setup>
import { onMounted, ref, inject } from 'vue'
import { X } from '@lucide/vue'

const props = defineProps({ title: String, locked: Boolean })
const emit = defineEmits(['close'])
const close = () => { if (!props.locked) emit('close') }
const dialog = ref()
const { error } = inject('mimic', {})
onMounted(() => dialog.value.showModal())
</script>

<template>
  <dialog ref="dialog" :aria-label="title" @cancel.prevent="close" @click.self="close">
    <div class="sheet">
      <header><h2>{{ title }}</h2><button class="icon" aria-label="Fechar" :disabled="locked" @click="close"><X/></button></header>
      <p v-if="error" role="alert" class="sheet-error">{{ error }}</p>
      <slot/>
    </div>
  </dialog>
</template>
