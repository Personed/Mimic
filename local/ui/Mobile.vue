<script setup>
import { inject, computed, ref, watch, provide, onUnmounted } from 'vue'
import { PackageOpen, Swords, Store, Bell, Wifi, ScanLine, Unplug, RefreshCw, Monitor, Volume2, VolumeX, Gamepad2, LoaderCircle, Check, Settings2 } from '@lucide/vue'
import { useSession } from './session'
import Brand from './Brand.vue'
import Scene from './Scene.vue'
import Sheet from './Sheet.vue'
import Notice from './Notice.vue'
import Lobby from './Lobby.vue'
import Collection from './Collection.vue'
import Match from './Match.vue'
import Draft from './Draft.vue'
import sound from '../../web/src/static/queue-pop.mp3'
import './mobile.css'

const { status, state, demo, connect, request, unlink } = inject('offlineSession', useSession, true)
const tab = ref('lobby')
const tabs = [['lobby', 'Jogar', Swords], ['loot', 'Espólios', PackageOpen], ['store', 'Loja', Store]]
const settings = ref(false), invites = ref(false), busy = ref(false), error = ref('')
const audio = new Audio(sound), audible = ref(false)
let timer
const screen = computed(() => {
  if (status.value !== 'online') return status.value
  if (state.value.status !== 'online') return state.value.status
  if (state.value.draft) return 'draft'
  if (state.value.ready) return 'ready'
  if (state.value.queue) return 'queue'
  if (state.value.phase === 'ChampSelect') return 'loading'
  if (['ReadyCheck','Matchmaking'].includes(state.value.phase)) return 'updating'
  return 'lobby'
})
const notices = {
  connecting: [LoaderCircle, 'Conectando…', 'Verificando o QR code com o computador.'],
  invalid: [ScanLine, 'Escaneie um novo QR', 'Abra o painel do Mimic no PC e escaneie o código com a câmera. Cada QR funciona uma vez.'],
  retry: [Wifi, 'Reconectando…', 'Confira a rede Wi-Fi e mantenha o Mimic aberto no computador.'],
  offline: [Monitor, 'Abra o League no PC', 'O celular já está conectado. O lobby aparece aqui assim que você entrar no cliente.'],
  login: [Monitor, 'Entre na sua conta', 'Faça login no League pelo computador para continuar.'],
  unavailable: [RefreshCw, 'Cliente indisponível', 'O League ainda não respondeu. Vamos tentar de novo automaticamente.'],
  playing: [Gamepad2, 'Volte ao computador', 'O controle pelo celular volta a ficar disponível quando a partida terminar.'],
  updating: [LoaderCircle, 'Atualizando a fila', 'Confira o cliente no PC enquanto a fila é sincronizada.'],
  loading: [LoaderCircle, 'Preparando a seleção', 'Confira o cliente no PC se a seleção demorar para aparecer.']
}
const notice = computed(() => notices[screen.value])
function warn(message) {
  error.value = message
  clearTimeout(timer)
  timer = setTimeout(() => { error.value = '' }, 4300)
}
async function run(action, args, done) {
  if (busy.value) return
  busy.value = true
  try {
    await request(action, args)
    done?.()
  } catch (err) { warn(err.message) }
  finally { busy.value = false }
}
function soundToggle() {
  audible.value = !audible.value
  if (audible.value) ring()
  else audio.pause()
}
function ring() {
  audio.currentTime = 0
  audio.play().catch(() => { audible.value = false; warn('Som bloqueado pelo navegador.') })
}
watch(screen, next => {
  tab.value = 'lobby'
  settings.value = invites.value = false
  if (next === 'ready' && audible.value) ring()
  else audio.pause()
})
onUnmounted(() => { clearTimeout(timer); audio.pause() })
provide('mimic', { busy, run, state, request, warn, error, demo })
</script>

<template>
  <main class="mobile">
    <header class="mobile-bar">
      <Brand/>
      <div class="tools">
        <span v-if="demo" class="tag">Demo</span>
        <button v-if="screen === 'lobby'" class="icon" aria-label="Convites" @click="invites = true"><Bell/><i v-if="state.invites?.length"/></button>
        <button class="icon" aria-label="Conexão e som" @click="settings = true"><Settings2/></button>
      </div>
    </header>
    <nav v-if="screen === 'lobby'" class="mobile-tabs" aria-label="Seções">
      <button v-for="[key, label, icon] in tabs" :key="key" :aria-pressed="tab === key"
        :disabled="busy" @click="tab=key"><component :is="icon"/>{{ label }}</button>
    </nav>
    <Transition name="step" mode="out-in">
      <section v-if="notice" class="waiting" :key="screen">
        <div class="vista"><Scene/></div>
        <component :is="notice[0]" :class="{spin:notice[0]===LoaderCircle}"/>
        <h1>{{ notice[1] }}</h1>
        <p>{{ notice[2] }}</p>
        <button v-if="screen === 'retry'" class="secondary" @click="connect">Reconectar agora</button>
      </section>
      <Collection v-else-if="screen === 'lobby' && tab !== 'lobby'" :key="tab" :store="tab === 'store'"/>
      <Lobby v-else-if="screen === 'lobby'"/>
      <Match v-else-if="screen === 'queue' || screen === 'ready'" :key="screen" :mode="screen"/>
      <Draft v-else-if="screen === 'draft'"/>
    </Transition>
    <Transition name="sheet">
      <Sheet v-if="settings" title="Conexão e som" @close="settings = false">
        <h3><Wifi/>{{ status === 'online' ? 'Conectado ao PC' : 'Sem conexão' }}</h3>
        <p>{{ demo ? 'Demonstração com jogadores fictícios. As ações não afetam o League.' : 'Mantenha esta aba aberta na mesma rede do computador.' }}</p>
        <button class="secondary" :aria-pressed="audible" @click="soundToggle">
          <Volume2 v-if="audible"/><VolumeX v-else/>{{ audible ? 'Silenciar alerta' : 'Ativar e testar som da partida' }}
        </button>
        <button v-if="status === 'online'" class="danger" @click="unlink"><Unplug/>Desconectar celular</button>
        <Notice/>
      </Sheet>
      <Sheet v-else-if="invites" title="Convites" @close="invites = false">
        <p v-if="!state.invites?.length">Você não tem convites pendentes.</p>
        <div v-for="invite in state.invites" :key="invite.id" class="invitation">
          <h3>{{ invite.name }}</h3>
          <p>{{ state.queues?.find(q => q.id === invite.queueId)?.name || 'Convite para o lobby' }}</p>
          <div class="row">
            <button class="secondary" :disabled="busy" @click="run('reject', { id:invite.id })">Recusar</button>
            <button class="primary" :disabled="busy || !invite.allowed" @click="run('join', { id:invite.id }, () => invites=false)"><Check/>Entrar</button>
          </div>
        </div>
      </Sheet>
    </Transition>
    <Transition name="fade"><p v-if="error && !settings && !invites" role="alert" class="toast">{{ error }}</p></Transition>
  </main>
</template>
