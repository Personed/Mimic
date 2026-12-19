<script setup>
import { inject, ref, computed, onMounted, onUnmounted } from 'vue'
import QRCode from 'qrcode'
import { Wifi, ScanLine, CircleHelp, RefreshCw, Timer, Smartphone, Monitor, ShieldCheck, WifiOff,
  Unplug, Check, Copy, ArrowUpRight, Power, Gamepad2, LockKeyhole, LockKeyholeOpen, ChevronDown } from '@lucide/vue'
import Brand from './Brand.vue'
import Scene from './Scene.vue'
import Sheet from './Sheet.vue'
import Notice from './Notice.vue'

const preview = inject('preview', null)
const info = ref({}), sheet = ref(''), failed = ref(false), closed = ref(false), error = ref('')
const image = ref(''), seconds = ref(0), copied = ref(false), busy = ref(false)
let deadline, timer, poll, copyTimer, errorTimer, revision = 0, approving
const link = computed(() => info.value.url + '#' + info.value.token)
const pcLink = computed(() => location.origin + '/play#' + info.value.token)
const sessionTime = computed(() => {
  const minutes = Math.ceil(info.value.sessionRemaining / 60000)
  const parts = []
  if (minutes >= 60) parts.push(Math.floor(minutes / 60) + ' h')
  if (minutes % 60) parts.push(minutes % 60 + ' min')
  return parts.join(' ')
})
const clientStatus = computed(() => ({
  offline:'Aguardando o League', online:'League conectado', playing:'Partida em andamento',
  login:'Entre na sua conta no PC', unavailable:'Cliente indisponível'
})[info.value.league] || 'Verificando o League')
function warn(message) {
  clearTimeout(errorTimer)
  error.value = message
  errorTimer = setTimeout(() => { error.value = '' }, 5000)
}
async function update(action = 'status', extra = {}) {
  if (closed.value || (busy.value && action === 'status')) return
  const version = ++revision
  busy.value = true
  try {
    const result = await fetch('/host/' + action, {
      method:'POST', headers:{ 'X-Mimic':'panel', ...extra }, signal:AbortSignal.timeout(5000)
    })
    const data = await result.json()
    if (version !== revision) return
    if (!result.ok) return warn(data.error || 'A ação não foi concluída.')
    if (action !== 'status') { sheet.value = ''; error.value = '' }
    if (data.closed) {
      clearInterval(poll)
      clearInterval(timer)
      closed.value = true
      image.value = ''
      info.value = {}
      return
    }
    if (data.token !== info.value.token) {
      copied.value = false
      const code = data.lan && data.token ? await QRCode.toDataURL(data.url + '#' + data.token, {
        width:620, margin:4, color:{ dark:'#0e0e1eff' }, errorCorrectionLevel:'M'
      }) : ''
      if (version !== revision) return
      image.value = code
    }
    if (sheet.value === 'allow' && approving !== data.connection) sheet.value = ''
    info.value = data
    failed.value = false
    deadline = Date.now() + data.remaining
    tick()
  } catch {
    if (version === revision) { failed.value = true; sheet.value = '' }
  } finally { if (version === revision) busy.value = false }
}
function tick() {
  seconds.value = Math.max(0, Math.ceil((deadline - Date.now()) / 1000) || 0)
}
async function copy() {
  try {
    await navigator.clipboard.writeText(link.value)
    copied.value = true
    clearTimeout(copyTimer)
    copyTimer = setTimeout(() => { copied.value = false }, 2400)
  } catch { warn('O navegador bloqueou a cópia. Leia o QR com a câmera do celular.') }
}
function permission() {
  if (info.value.spending) return update('block', { 'X-Mimic-Connection':info.value.connection })
  approving = info.value.connection
  sheet.value = 'allow'
}
onMounted(async () => {
  if (preview) {
    info.value = { demo:true, lan:true, url:'', token:'' }
    image.value = await QRCode.toDataURL('Mimic | Previa interativa. Use o aplicativo no PC para gerar um QR de acesso.', {width:620,margin:4,color:{dark:'#0e0e1eff'}})
    seconds.value = 120
    return
  }
  update()
  poll = setInterval(() => update(), 1600)
  timer = setInterval(tick, 500)
})
onUnmounted(() => { clearTimeout(copyTimer); clearTimeout(errorTimer); clearInterval(timer); clearInterval(poll) })
</script>

<template>
  <main class="desktop">
    <Scene/>
    <header class="bar">
      <Brand/>
      <div class="bar-actions">
        <span class="server-status"><i class="dot" :class="{ off:failed || closed }"/>{{ preview ? 'Prévia offline' : closed ? 'Servidor encerrado' : failed ? 'Servidor offline' : 'Servidor local' }}</span>
        <button v-if="!closed" class="help" @click="sheet='help'"><CircleHelp/>Ajuda</button>
        <button v-if="!preview && !closed && !failed" class="icon exit" aria-label="Encerrar" title="Encerrar o Mimic" @click="sheet='exit'"><Power/></button>
      </div>
    </header>
    <section class="pair">
      <div class="intro">
        <div class="kicker"><span></span>{{ info.demo ? 'Demonstração' : 'League of Legends' }}</div>
        <template v-if="closed">
          <h1>Mimic<br><em>encerrado.</em></h1>
          <p>Pode fechar esta aba. Para voltar, abra o Mimic.exe.</p>
        </template>
        <template v-else-if="info.paired && !failed">
          <h1>{{ info.local ? 'Painel' : 'Celular' }}<br><em>{{ info.connected ? 'conectado.' : 'em pausa.' }}</em></h1>
          <p v-if="info.local">Use a outra aba do navegador para jogar. Para conectar um celular, desconecte esta sessão.</p>
          <p v-else>{{ info.connected ? 'Use Jogar, Espólios e Loja no celular. Mantenha o Mimic aberto no PC.' : 'Volte à aba do Mimic no celular para retomar a sessão.' }}</p>
          <p v-if="info.demo" class="hint">A demonstração usa um saldo fictício.</p>
          <div v-else-if="info.connected" class="permission">
            <h3><LockKeyholeOpen v-if="info.spending"/><LockKeyhole v-else/>{{ info.spending ? 'Gastos liberados' : 'Gastos bloqueados' }}</h3>
            <p>{{ info.spending ? 'Este aparelho pode abrir espólios e gastar EA e RP.' : 'Você pode consultar a loja e os espólios sem gastar itens, EA ou RP.' }}</p>
            <button v-if="info.spending || info.league === 'online'" class="secondary" @click="permission">{{ info.spending ? 'Bloquear gastos' : 'Liberar gastos' }}</button>
          </div>
        </template>
        <template v-else-if="failed || info.lan === false">
          <h1>{{ failed ? 'Conexão' : 'Use neste' }}<br><em>{{ failed ? 'em pausa.' : 'computador.' }}</em></h1>
          <p>{{ failed ? 'O painel perdeu a conexão com o servidor local.' : 'Para conectar o celular, escolha a rede privada que o PC e o celular compartilham.' }}</p>
        </template>
        <template v-else>
          <h1>Conecte seu<br><em>celular.</em></h1>
          <ol>
            <li><span><Wifi/></span><div>Use a <b>mesma rede</b> no computador e no celular.</div></li>
            <li><span><ScanLine/></span><div>Use a câmera para ler o <b>QR code</b> e abra o link.</div></li>
            <li v-if="info.lan && !info.demo"><span><ShieldCheck/></span><div>Compras e abertura de espólios começam <b>bloqueadas</b>.</div></li>
          </ol>
        </template>
        <div v-if="!failed && !info.paired && info.switchable" class="mode">
          <button class="secondary" @click="update(info.demo ? 'live' : 'demo')"><Gamepad2/>{{ info.demo ? 'Voltar ao League' : 'Testar sem o League' }}</button>
          <a v-if="info.lan && seconds" :href="pcLink" target="_blank" rel="noreferrer">Abrir neste PC<ArrowUpRight/></a>
        </div>
      </div>
      <div v-if="!closed" class="pairbox">
        <Transition name="fade" mode="out-in">
          <div v-if="failed" class="statusbox">
            <WifiOff/><h2>Servidor offline</h2><p>Abra o Mimic.exe no computador para voltar a conectar.</p>
            <button class="secondary" @click="update()">Tentar de novo</button>
          </div>
          <div v-else-if="info.paired" class="statusbox">
            <div class="phone"><Monitor v-if="info.local"/><Smartphone v-else/><Check v-if="info.connected"/></div>
            <h2>{{ info.connected ? 'Tudo pronto' : 'Aguardando celular' }}</h2>
            <span class="session-time"><Timer/>Sessão por mais {{ sessionTime }}</span>
            <p v-if="!info.local">Desconecte para trocar de aparelho, rede ou modo.</p>
            <button class="secondary" @click="update('revoke')"><Unplug/>Desconectar</button>
          </div>
          <div v-else-if="info.lan === false" class="statusbox">
            <Monitor/><h2>Somente neste PC</h2>
            <a v-if="seconds" :href="pcLink" class="primary wide" target="_blank" rel="noreferrer">Abrir neste PC<ArrowUpRight/></a>
            <button class="secondary" @click="sheet='network'"><Wifi/>Escolher rede</button>
          </div>
          <div v-else class="qr" key="qr">
            <div class="paper">
              <img v-if="image && seconds" :key="image" :src="image" :alt="preview ? 'QR ilustrativo' : 'QR code de acesso único ao Mimic'">
              <RefreshCw v-else class="spin"/>
            </div>
            <template v-if="preview">
              <div class="countdown">QR ilustrativo · sem conexão</div>
              <button class="primary wide" @click="preview"><Smartphone/>Simular leitura</button>
            </template>
            <template v-else>
              <div class="countdown"><Timer/>Expira em <b>{{ Math.floor(seconds / 60) }}:{{ String(seconds % 60).padStart(2,'0') }}</b></div>
              <div class="pair-actions">
                <button class="secondary" @click="update('renew')"><RefreshCw/>Novo QR</button>
                <button class="secondary" :disabled="!seconds" @click="copy"><Check v-if="copied"/><Copy v-else/>{{ copied ? 'Copiado' : 'Copiar link' }}</button>
              </div>
            </template>
          </div>
        </Transition>
      </div>
    </section>
    <footer v-if="!closed" class="host-foot">
      <span aria-live="polite"><Monitor/>{{ info.demo ? 'Modo de demonstração' : clientStatus }}</span>
      <button v-if="!failed && !preview" class="ip" :disabled="info.paired" @click="sheet='network'"><Wifi/>{{ info.lan ? info.url?.split('/')[2] : 'Somente neste PC' }}<ChevronDown v-if="!info.paired"/></button>
    </footer>
    <p v-if="error && !sheet" role="alert" class="toast">{{ error }}</p>
    <Transition name="sheet">
      <Sheet v-if="sheet === 'help'" title="Conexão local" @close="sheet=''">
        <h3>O QR não abriu?</h3>
        <p>Use a câmera do celular e deixe o PC na mesma rede. Tente sem VPN ou rede de convidados. No Windows, permita o Mimic apenas na rede privada.</p>
        <button v-if="!preview && !failed && !info.paired" class="secondary" @click="sheet='network'"><Wifi/>Escolher rede</button>
        <h3>O League não apareceu?</h3>
        <p>Abra o cliente e faça login. Se estiver no modo de demonstração, desconecte e use “Voltar ao League”. Uma instalação personalizada pode exigir a variável <code>MIMIC_LOCKFILE</code>.</p>
        <h3><ShieldCheck/>Use uma rede confiável</h3>
        <p>A página local usa HTTP. Não compartilhe o QR nem o link. Para desligar o servidor, use o botão de energia no painel ou pressione Ctrl+C no terminal.</p>
        <a v-if="!preview && info.version" href="/licenses" target="_blank" rel="noreferrer">Mimic {{ info.version }} · Licenças<ArrowUpRight/></a>
        <Notice/>
      </Sheet>
      <Sheet v-else-if="sheet === 'network'" title="Escolher rede" @close="sheet=''">
        <p>Selecione a conexão do PC com o roteador. Trocar a rede invalida o QR anterior.</p>
        <p v-if="!info.networks?.length">Nenhuma rede privada detectada. Conecte o PC ao Wi-Fi ou ao cabo. A lista será atualizada automaticamente.</p>
        <button v-for="item in info.networks" :key="item.address" class="secondary adapter" :disabled="busy"
          @click="update('network', { 'X-Mimic-Address':item.address })">
          <Wifi/><span>{{ item.name }}<small>{{ item.address }}</small></span><Check v-if="info.address === item.address"/>
        </button>
        <button class="secondary adapter" :disabled="busy" @click="update('network', { 'X-Mimic-Address':'pc' })"><Monitor/><span>Somente neste PC</span><Check v-if="!info.lan"/></button>
        <p v-if="error" role="alert">{{ error }}</p>
      </Sheet>
      <Sheet v-else-if="sheet === 'allow'" title="Liberar gastos?" @close="sheet=''">
        <p>O aparelho conectado poderá consumir espólios e gastar EA e RP da conta. Confira cada operação no celular antes de confirmar.</p>
        <p>A permissão termina se o aparelho perder a conexão. Você pode bloquear os gastos aqui a qualquer momento.</p>
        <button class="primary" @click="update('allow', { 'X-Mimic-Connection':approving })"><LockKeyholeOpen/>Liberar neste aparelho</button>
        <button class="secondary" @click="sheet=''">Cancelar</button>
        <p v-if="error" role="alert">{{ error }}</p>
      </Sheet>
      <Sheet v-else-if="sheet === 'exit'" title="Encerrar o Mimic?" @close="sheet=''">
        <p>O celular será desconectado e o servidor local será desligado. O League continuará aberto.</p>
        <button class="danger" @click="update('exit')"><Power/>Encerrar o Mimic</button>
        <button class="secondary" @click="sheet=''">Cancelar</button>
      </Sheet>
    </Transition>
  </main>
</template>

<style scoped>
.exit { color:#ffb9c9 }
.mode { display:flex; gap:8px 17px; align-items:center; flex-wrap:wrap; margin-top:27px }
.mode a, .ip, .session-time { font-size:.86rem; color:#d8d3f0 }
.mode svg, .ip svg, .session-time svg { width:17px }
.session-time { display:flex; align-items:center; gap:7px }
.permission { margin-top:24px; border-left:2px solid var(--violet); padding:3px 0 3px 16px }
.intro .permission p, .intro .hint { font-size:.93rem; margin:7px 0 13px }
.permission h3 { color:#d7caff }
.permission button { min-height:44px }
.adapter { min-height:58px; text-align:left; gap:15px }
.adapter span { flex:1; overflow-wrap:anywhere }
.adapter small { display:block; color:var(--soft); margin-top:4px }
.host-foot { padding-block:14px 19px }
.host-foot .ip:disabled { opacity:.85 }
@media (max-width:540px) {
  .bar-actions { gap:10px }
  .mode { margin-top:17px }
  .mode a { padding-inline:4px }
  .host-foot { gap:6px }
}
</style>
