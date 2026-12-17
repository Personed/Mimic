<script setup>
import { ref, shallowRef, provide, onUnmounted } from 'vue'
import { ArrowLeft, RotateCcw } from '@lucide/vue'
import Desktop from './Desktop.vue'
import Mobile from './Mobile.vue'
import { Demo } from '../server/demo.mjs'

const phone = ref(false), state = shallowRef({}), version = ref(0)
let demo
function open() {
  demo?.stop()
  demo = new Demo()
  const publish = next => { state.value = JSON.parse(JSON.stringify(next)) }
  demo.start(publish)
  publish(demo.snapshot())
  version.value++
  phone.value = true
  window.scrollTo(0, 0)
}
function back() {
  demo.stop()
  phone.value = false
  window.scrollTo(0, 0)
}
provide('preview', open)
provide('offlineSession', {
  state, status:ref('online'), demo:ref(true), unlink:back,
  request:(action, args = {}) => demo.run(action, args)
})
onUnmounted(() => demo?.stop())
</script>

<template>
  <Desktop v-if="!phone"/>
  <div v-else class="preview">
    <aside>
      <button @click="back"><ArrowLeft/>Painel do PC</button>
      <button @click="open"><RotateCcw/>Recomeçar</button>
    </aside>
    <Mobile :key="version"/>
  </div>
</template>

<style>
.preview { display:grid; grid-template-columns:minmax(0,1fr); min-height:100vh; background:radial-gradient(ellipse at 50% 36%,#3b2a6b,#0a0915 70%) }
.preview aside { display:flex; justify-content:space-between; position:fixed; top:15px; left:2%; right:2%; color:#dcd5fc; z-index:4; pointer-events:none }
.preview aside button { padding-inline:13px; font-size:.88rem; pointer-events:auto }
.preview .mobile { width:100%; max-width:418px; border-inline:1px solid #ffffff12 }
.preview dialog { max-width:406px }
@media(max-width:820px) {
  .preview aside { position:static; max-width:418px; width:100%; margin:auto; padding-inline:7px; background:#110f24 }
  .preview aside button { font-size:.8rem }
  .preview .mobile { min-height:calc(100dvh - 44px) }
}
</style>
