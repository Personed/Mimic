<script setup>
import { computed, ref, inject } from 'vue'
import { ChevronDown, Ellipsis, Crown, Plus, UserPlus, LogOut, Check, Users, CircleAlert, Swords, UserRoundMinus, Shield, ShieldOff, ChevronRight, Send } from '@lucide/vue'
import Sheet from './Sheet.vue'
import Scene from './Scene.vue'
import { portraits } from './portraits'
import { roles, roleImage, mapName, clock } from './format'

const { icons, observe } = portraits('profile')
const { state, busy, request, run, warn } = inject('mimic')
const sheet = ref(''), name = ref(''), target = ref(null), friends = ref([])
const lobby = computed(() => state.value.lobby)
const me = computed(() => lobby.value?.members.find(m => m.me))
const mode = computed(() => state.value.queues?.find(q => q.id === lobby.value?.queueId))
const member = computed(() => lobby.value?.members.find(m => m.id === target.value))
const full = computed(() => lobby.value?.members.length >= lobby.value?.limit)
const close = () => { sheet.value = '' }
const invitesPending = ref(false)
async function invite() {
  sheet.value = 'Convidar para o lobby'
  friends.value = []
  invitesPending.value = true
  try { friends.value = await request('suggestions') }
  catch { warn('Não foi possível carregar as sugestões.') }
  finally { invitesPending.value = false }
}
function choose(role) {
  let { first, second } = me.value
  if (sheet.value === 'Posição principal') {
    if (second === role) second = first === 'FILL' ? 'UNSELECTED' : first
    first = role
    if (first === 'FILL') second = 'UNSELECTED'
  } else second = role
  run('roles', { first, second: second || 'UNSELECTED' }, close)
}
const disabledReason = computed(() => {
  if (state.value.penalty) return 'Fila bloqueada por ' + clock(state.value.penalty)
  if (!me.value?.leader) return 'Aguardando o líder do grupo'
  if (!lobby.value.canStart) return 'Confira os requisitos da fila no PC'
  return ''
})
</script>

<template>
  <section class="lobby content">
    <template v-if="lobby">
      <div class="hero" :class="'map-' + lobby.mapId">
        <Scene/>
        <div class="hero-top"><span><i class="dot"/>No lobby</span><button class="icon" aria-label="Sair do lobby" @click="sheet = 'Sair do lobby?'"><LogOut/></button></div>
        <div class="hero-copy"><h1>{{ mapName(lobby.mapId) }}</h1><p>{{ mode?.name || 'Fila ' + lobby.queueId }}</p></div>
      </div>
      <div v-if="lobby.positions && me" class="roles row">
        <button v-for="(key,i) in ['first','second']" :key="key" :disabled="i === 1 && me.first === 'FILL'" @click="sheet = i ? 'Posição secundária' : 'Posição principal'">
          <img :src="roleImage(me[key])" alt="">
          <span><small>{{ i ? 'Secundária' : 'Principal' }}</small>{{ roles[me[key]] || 'Escolher' }}</span><ChevronDown/>
        </button>
      </div>
      <div class="section-title"><h2>Seu grupo</h2><span><Users/>{{ lobby.members.length }} / {{ lobby.limit }}</span></div>
      <TransitionGroup name="list" tag="div" class="party">
        <div v-for="(m,i) in lobby.members" :key="m.id" class="person">
          <span class="avatar" :class="'avatar-' + i%3" :ref="el => observe(el, m.icon)">
            <img v-if="icons[m.icon]" :src="icons[m.icon]" alt=""><template v-else>{{ m.name.slice(0,1).toUpperCase() }}</template>
          </span>
          <div class="player"><strong>{{ m.name }} <small v-if="m.me">(você)</small></strong>
            <span v-if="m.leader" class="leader"><Crown/>Líder do grupo</span>
            <small v-else>{{ roles[m.first] || 'No lobby' }}</small>
          </div>
          <img v-if="m.first && lobby.positions" :src="roleImage(m.first)" alt="" class="position">
          <button v-if="me?.leader && !m.me" class="more" :aria-label="'Gerenciar ' + m.name" @click="target=m.id; sheet='Gerenciar jogador'"><Ellipsis/></button>
        </div>
        <button v-if="me?.invite && !full" key="add" class="invite" @click="invite"><UserPlus/>Convidar jogador</button>
      </TransitionGroup>
      <p v-if="lobby.sent.length" class="sent">Convites enviados a {{ lobby.sent.join(', ') }}</p>
      <div class="bottom">
        <p v-if="disabledReason"><CircleAlert/>{{ disabledReason }}</p>
        <button class="primary wide" :disabled="busy || !!disabledReason" @click="run('search')"><Swords/>Buscar partida</button>
      </div>
    </template>
    <template v-else>
      <div class="hero empty"><Scene/><div class="hero-copy"><span class="kicker">Olá, {{ state.name }}</span><h1>Vamos jogar?</h1></div></div>
      <div class="section-title"><h2>Criar lobby</h2></div>
      <p v-if="!state.queues?.length">Nenhuma fila disponível. Confira a região e o cliente no PC.</p>
      <div class="modes">
        <button v-for="q in state.queues" :key="q.id" :disabled="busy" @click="run('create', {id:q.id})">
          <span class="mode-art" :class="'map-' + q.mapId"><Swords/></span>
          <span>{{ q.name }}<small>{{ mapName(q.mapId) }}</small></span><ChevronRight/>
        </button>
      </div>
    </template>
    <Transition name="sheet">
      <Sheet v-if="sheet && lobby" :title="sheet" @close="close">
        <template v-if="sheet.startsWith('Posição')">
          <div class="role-options">
            <template v-for="(title,key) in roles" :key="key">
              <button v-if="key !== 'UNSELECTED' && (sheet === 'Posição principal' || (key !== 'FILL' && key !== me.first))" class="secondary"
                :class="{ selected: key === (sheet === 'Posição principal' ? me.first : me.second) }"
                :disabled="busy" @click="choose(key)"><img :src="roleImage(key)" alt="">{{ title }}</button>
            </template>
          </div>
        </template>
        <template v-else-if="sheet === 'Sair do lobby?'">
          <p>Para voltar a um grupo fechado, você precisará de outro convite.</p>
          <button class="danger" :disabled="busy" @click="run('leave', {}, close)"><LogOut/>Sair do lobby</button>
        </template>
        <template v-else-if="sheet === 'Convidar para o lobby'">
          <form class="row" @submit.prevent="run('inviteName', {name}, () => { name=''; close() })">
            <input v-model="name" maxlength="40" placeholder="Nome do jogador" aria-label="Nome do jogador" required>
            <button class="primary" aria-label="Enviar convite" :disabled="!name.trim() || busy"><Send/></button>
          </form>
          <h3>Sugestões</h3>
          <p v-if="!friends.length">{{ invitesPending ? 'Buscando amigos…' : 'Sem sugestões no momento.' }}</p>
          <button v-for="f in friends" :key="f.id" class="secondary spread" :disabled="busy" @click="run('invite', {id:f.id}, close)">{{ f.name }}<Plus/></button>
        </template>
        <template v-else-if="member">
          <h3>{{ member.name }}</h3>
          <template v-if="sheet === 'Gerenciar jogador'">
            <button class="secondary" @click="sheet='Transferir liderança?'"><Crown/>Tornar líder</button>
            <button class="secondary" :disabled="busy" @click="run(member.invite ? 'revoke-invite' : 'grant-invite', {id:target}, close)">
              <ShieldOff v-if="member.invite"/><Shield v-else/>{{ member.invite ? 'Bloquear convites' : 'Permitir convites' }}
            </button>
            <button class="danger" @click="sheet='Remover do grupo?'"><UserRoundMinus/>Remover jogador</button>
          </template>
          <button v-else class="danger" :disabled="busy" @click="run(sheet === 'Remover do grupo?' ? 'kick' : 'promote', {id:target}, close)"><Check/>Confirmar</button>
        </template>
      </Sheet>
    </Transition>
  </section>
</template>
