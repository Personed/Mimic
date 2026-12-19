<script setup>
import { computed, inject, ref, watch } from 'vue'
import { ArrowRight, BadgeCheck, CircleAlert, LoaderCircle, Minus, PackageOpen, Plus, ShoppingBag, Sparkles, Check, CheckCircle2 } from '@lucide/vue'
import Sheet from './Sheet.vue'
import CollectionIcon from './CollectionIcon.vue'
import Price from './Price.vue'

const props = defineProps({ item:Object, store:Boolean })
const emit = defineEmits(['close','refresh'])
const { demo, state, request } = inject('mimic')
const info = ref({}), result = ref(null), count = ref(1), currency = ref(''), stage = ref('loading')
const price = computed(() => info.value.options?.find(o => o.currency === currency.value))
const balance = computed(() => info.value.balances?.[currency.value])
const enough = computed(() => price.value && balance.value >= price.value.price)
const rarity = computed(() => ({
  EPIC:'Épico', LEGENDARY:'Lendário', MYTHIC:'Mítico', ULTIMATE:'Ultimate'
})[props.item.rarity?.toUpperCase()])
const title = computed(() => {
  if (stage.value === 'sending') return props.store ? 'Comprando…' : 'Abrindo…'
  if (stage.value === 'review') return 'Confirmar compra'
  if (stage.value === 'done') {
    if (result.value.reason) return 'Ação cancelada'
    if (!result.value.confirmed) return 'Confira o League no PC'
    return props.store ? 'Compra confirmada' : 'Recompensas'
  }
  return props.store ? 'Detalhes da oferta' : 'Detalhes do espólio'
})
const reason = computed(() => result.value?.reason || info.value.reason)
const name = computed(() => info.value.name || props.item.name)
const description = computed(() => (info.value.description || props.item.description || '').replace(/<[^>]+>/g, ' ').trim())
const total = computed(() => props.item.count?.toLocaleString('pt-BR'))
const actions = computed(() => props.store || props.item.openable)
const locked = computed(() => !demo.value && !state.value.spending && actions.value)
let revision = 0
watch(locked, async blocked => {
  const version = ++revision
  if (['sending','done'].includes(stage.value)) return
  info.value = {}
  count.value = 1
  stage.value = blocked ? 'details' : 'loading'
  if (blocked) return
  if (actions.value) {
    try {
      const data = await request(props.store ? 'inspectItem' : 'inspectLoot', {key:props.item.key})
      if (version !== revision) return
      info.value = data
      const options = info.value.options || []
      currency.value = (options.find(o => o.currency === 'IP') || options[0])?.currency
    } catch {
      if (version !== revision) return
      info.value = { reason:'Não foi possível consultar os requisitos. Feche e atualize a lista.' }
    }
  }
  stage.value = 'details'
}, { immediate:true })

async function submit() {
  if (locked.value || !info.value.token || (props.store ? stage.value !== 'review' || !enough.value :
    stage.value !== 'details' || !info.value.max || count.value > info.value.max)) return
  stage.value = 'sending'
  const token = info.value.token
  try {
    result.value = props.store
      ? await request('buyItem', { token, currency:currency.value, price:price.value.price })
      : await request('openLoot', { token, count:count.value })
  } catch { result.value = { confirmed:false } }
  stage.value = 'done'
  emit('refresh')
}
</script>

<template>
  <Sheet :title="title" :locked="stage === 'sending'" @close="emit('close')">
    <div v-if="stage === 'done' && result.confirmed && !store" class="rewards" role="status">
      <h3><Sparkles/>{{ name }} ×{{ count }}</h3>
      <div v-for="(reward,index) in result.rewards" :key="reward.key" class="reward"
        :style="{'--delay':Math.min(index,6)*65+'ms'}">
        <CollectionIcon :item="reward"/>
        <div><strong>{{ reward.name }}</strong><p>{{ reward.detail || reward.group }}</p></div>
        <b>×{{ reward.count.toLocaleString('pt-BR') }}</b>
      </div>
      <p v-if="!result.rewards.length">Abertura registrada. Confira os itens recebidos no cliente.</p>
    </div>
    <div v-else class="detail" :class="{sending:stage==='sending'}">
      <CollectionIcon :item="item"/>
      <div>
        <span>{{ item.detail || item.group }}{{ rarity ? ' · ' + rarity : '' }}</span>
        <h3>{{ name }}</h3>
        <p v-if="!store">{{ total }} no inventário{{ item.owned ? ' · Já adquirido' : '' }}</p>
      </div>
    </div>
    <p v-if="['loading','sending'].includes(stage)" class="progress" role="status">
      <LoaderCircle class="spin"/>{{ stage === 'loading' ? 'Consultando o League…' : 'Aguardando a confirmação do cliente…' }}
    </p>
    <template v-else-if="stage === 'done'">
      <p v-if="reason" class="warning" role="alert"><CircleAlert/>{{ reason }}</p>
      <p v-else-if="!result.confirmed" class="warning" role="alert"><CircleAlert/>Sem confirmação final. Verifique o inventário e o saldo no PC antes de tentar de novo.</p>
      <p v-else-if="store" class="receipt" role="status"><BadgeCheck/>{{ demo ? 'Compra simulada' : 'Compra concluída' }}<Price :currency="currency" :amount="price.price"/></p>
      <button class="primary wide" @click="emit('close')"><Check/>Concluir</button>
    </template>
    <template v-else>
      <p v-if="description && description !== item.detail && stage !== 'review'" class="description">{{ description }}</p>
      <p v-if="reason" class="warning" role="alert"><CircleAlert/>{{ reason }}</p>
      <p v-else-if="locked" class="warning" role="status"><CircleAlert/>Para gastar EA, RP ou espólios, selecione “Liberar gastos” no painel do PC.</p>
      <template v-else-if="store">
        <template v-if="stage === 'details'">
          <h3>Moeda da compra</h3>
          <div class="options">
            <button v-for="o in info.options" :key="o.currency" class="secondary"
              :class="{selected:currency===o.currency}" :aria-pressed="currency===o.currency"
              @click="currency=o.currency">
              <Price :currency="o.currency" :amount="o.price" :original="o.original"/>
              <CheckCircle2 v-if="currency===o.currency"/>
            </button>
          </div>
        </template>
        <template v-else>
          <div class="spread"><p>Conta</p><strong>{{ state.name }}</strong></div>
          <div class="spread"><p>Total · 1 item</p><Price :currency="currency" :amount="price.price"/></div>
        </template>
        <div class="balance" aria-live="polite">
          <div><p>Saldo atual</p><Price :currency="currency" :amount="balance"/></div>
          <template v-if="enough"><ArrowRight/><div><p>Após a compra</p><Price :currency="currency" :amount="balance-price.price"/></div></template>
          <p v-else class="warning">{{ balance == null ? 'Saldo indisponível' : 'Saldo insuficiente' }}</p>
        </div>
        <button v-if="stage === 'details'" class="primary wide" :disabled="!enough" @click="stage='review'">
          <ShoppingBag/>Revisar compra
        </button>
        <template v-else>
          <p class="disclaimer">{{ demo ? 'Simulação. Nenhum saldo real será usado.' :
            'O League descontará o valor desta conta. O item pode não ter reembolso.' }}</p>
          <button class="primary wide" @click="submit"><ShoppingBag/>Confirmar por {{ price.price.toLocaleString('pt-BR') }} {{ currency === 'IP' ? 'EA' : 'RP' }}</button>
          <button class="secondary" @click="stage='details'">Voltar</button>
        </template>
      </template>
      <template v-else-if="item.openable && info.max">
        <div class="spread">
          <h3>Quantidade</h3>
          <div class="stepper">
            <button aria-label="Diminuir quantidade" :disabled="count<=1" @click="count--"><Minus/></button>
            <strong aria-live="polite">{{ count }}</strong>
            <button aria-label="Aumentar quantidade" :disabled="count>=info.max" @click="count++"><Plus/></button>
          </div>
        </div>
        <div class="ingredients">
          <p>Você vai usar</p>
          <div class="ingredient" v-for="i in info.inputs" :key="i.key">
            <CollectionIcon :item="i"/><strong>{{ i.quantity*count }} × {{ i.name }}</strong><span>{{ i.count }} disp.</span>
          </div>
        </div>
        <p class="disclaimer">{{ demo ? 'Simulação. Os espólios da sua conta serão preservados.' : 'A abertura consome esses itens e não pode ser desfeita.' }}</p>
        <button class="primary wide" @click="submit"><PackageOpen/>Abrir {{ count }} agora</button>
      </template>
      <p v-else>Consulte as opções de criação deste item no League pelo PC.</p>
    </template>
  </Sheet>
</template>

<style scoped>
.detail, .reward, .progress, .warning, .receipt, .ingredient, .balance { display:flex; align-items:center; gap:12px; overflow-wrap:anywhere }
.detail { padding:15px; gap:17px; background:radial-gradient(ellipse at 10% 60%,#594579,#292442 65%); border-radius:18px; border:1px solid #d4b3ff29; --art:clamp(66px,21vw,98px) }
.detail .collect-icon, .reward .collect-icon { border-radius:14px }
.detail span, .ingredient span { color:#cabbf2; font-size:.8rem }
.detail h3 { font-size:1.2rem; line-height:1.2; margin:3px 0; display:block }
.detail p, .reward p, .balance p, .ingredients p, .description, .disclaimer { font-size:.87rem; margin:0 }
.description { overflow-wrap:anywhere }
.progress, .receipt { padding:12px 0; justify-content:center }
.receipt { color:var(--green); flex-wrap:wrap }
.warning { color:var(--red); font-size:.89rem }
.stepper { display:flex; align-items:center; gap:8px; background:var(--tint); border-radius:14px; border:1px solid var(--edge) }
.stepper button { width:44px }
.stepper strong { min-width:1.2em; text-align:center }
.ingredients, .balance { padding:13px; border-radius:15px; background:#11102290 }
.ingredient { margin-top:8px; gap:7px; --art:31px; font-size:.86rem }
.ingredient span { margin-left:auto; white-space:nowrap }
.options { display:flex; flex-wrap:wrap; gap:9px }
.options button { flex:1; min-height:53px; padding-inline:10px; font-size:.95rem }
.options button svg { width:16px }
.balance { justify-content:space-between; font-size:.95rem }
.balance p { font-size:.8rem; margin-bottom:4px }
.balance > svg { color:var(--soft) }
.rewards { display:grid; gap:10px }
.rewards h3 { color:#e0ceff; margin-bottom:5px; overflow-wrap:anywhere }
.reward { --art:60px; padding:10px; border:1px solid #dac9ff25; background:linear-gradient(110deg,#493877,#25233f 65%); border-radius:15px; animation:reveal .38s var(--ease) var(--delay) backwards }
.reward b { color:var(--green); margin-left:auto; font-size:1.1rem }
.sending .collect-icon { animation:glow .8s ease infinite alternate }
@keyframes glow { to { filter:brightness(1.3) drop-shadow(0 0 8px #d4b9ff70); transform:scale(1.06) } }
@keyframes reveal { from { opacity:0; transform:translateY(10px) scale(.97) } }
</style>
