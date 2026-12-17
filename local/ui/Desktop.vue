<script setup>
import { inject, ref, computed, onMounted, onUnmounted } from 'vue'
import QRCode from 'qrcode'
import { Wifi, ScanLine, CircleHelp, RefreshCw, Timer, Smartphone, Monitor, ShieldCheck, WifiOff, Unplug, Check, Copy, ArrowUpRight } from '@lucide/vue'
import Brand from './Brand.vue'
import Scene from './Scene.vue'
import Sheet from './Sheet.vue'
import Notice from './Notice.vue'

const preview = inject('preview', null)
const info = ref({}), help = ref(false), failed = ref(false)
const image = ref(''), seconds = ref(0), copied = ref(false), busy = ref(false)
let deadline, timer, poll, copyTimer, revision = 0
const link = computed(() => info.value.url + '#' + info.value.token)
const clientStatus = computed(() => ({
  offline: 'Aguardando o League', online: 'League conectado', playing: 'Partida em andamento',
  login: 'Entre na sua conta no PC', unavailable: 'Cliente indisponível'
})[info.value.league] || 'Verificando o League')
async function update(action = 'status') {
  if (busy.value && action === 'status') return
  const version = ++revision
  busy.value = true
  try {
    const result = await fetch('/host/' + action, { method: 'POST', headers: { 'X-Mimic': 'panel' } })
    if (!result.ok) throw Error()
    const data = await result.json()
    if (version !== revision) return
    if (data.token !== info.value.token) {
      copied.value = false
      image.value = data.lan && data.token ? await QRCode.toDataURL(data.url + '#' + data.token, {
        width: 620, margin: 4, color: { dark: '#0e0e1eff' }, errorCorrectionLevel: 'M'
      }) : ''
    }
    info.value = data
    failed.value = false
    deadline = Date.now() + data.remaining
    tick()
  } catch { if (version === revision) failed.value = true }
  finally { if (version === revision) busy.value = false }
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
  } catch { help.value = true }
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
onUnmounted(() => { clearTimeout(copyTimer); clearInterval(timer); clearInterval(poll) })
</script>

<template>
  <main class="desktop">
    <Scene/>
    <header class="bar">
      <Brand/>
      <div class="bar-actions">
        <span class="server-status"><i class="dot" :class="{ off:failed }"/>{{ preview ? 'Prévia offline' : failed ? 'Servidor offline' : 'Servidor local' }}</span>
        <button class="help" @click="help = true"><CircleHelp/>Ajuda</button>
      </div>
    </header>
    <section class="pair">
      <div class="intro">
        <div class="kicker"><span></span>{{ info.demo ? 'Demonstração' : 'League of Legends' }}</div>
        <template v-if="info.paired && !failed">
          <h1>Celular<br><em>{{ info.connected ? 'conectado.' : 'em pausa.' }}</em></h1>
          <p>{{ info.connected ? 'Use Jogar, Espólios e Loja no celular. Mantenha o League e o Mimic abertos no PC.' : 'Volte à aba do Mimic no celular para retomar a sessão.' }}</p>
        </template>
        <template v-else-if="failed || info.lan === false">
          <h1>Conexão<br><em>em pausa.</em></h1>
          <p>{{ failed ? 'O painel perdeu a conexão com o servidor local.' : 'Para usar o celular, o Mimic precisa de uma rede privada com IPv4.' }}</p>
        </template>
        <template v-else>
          <h1>Conecte seu<br><em>celular.</em></h1>
          <ol>
            <li><span><Wifi/></span><div>Use a <b>mesma rede</b> no computador e no celular.</div></li>
            <li><span><ScanLine/></span><div>Use a câmera para ler o <b>QR code</b> e abra o link.</div></li>
            <li v-if="info.lan && !info.demo"><span><ShieldCheck/></span><div>O aparelho poderá abrir espólios e <b>gastar EA e RP</b>. Use apenas o seu celular.</div></li>
          </ol>
        </template>
      </div>
      <div class="pairbox">
        <Transition name="fade" mode="out-in">
          <div v-if="failed" class="statusbox">
            <WifiOff/><h2>Servidor offline</h2><p>Inicie o Mimic no computador para voltar a conectar.</p>
            <button class="secondary" @click="update()">Tentar de novo</button>
          </div>
          <div v-else-if="info.paired" class="statusbox">
            <div class="phone"><Smartphone/><Check v-if="info.connected"/></div>
            <h2>{{ info.connected ? 'Tudo pronto' : 'Aguardando celular' }}</h2>
            <p>Para conectar outro aparelho, encerre esta sessão.</p>
            <button class="secondary" @click="update('revoke')"><Unplug/>Desconectar</button>
          </div>
          <div v-else-if="info.lan === false" class="statusbox">
            <WifiOff/><h2>Sem rede local</h2><p>Conecte o computador ao Wi-Fi ou ao cabo de rede e reinicie o Mimic para gerar o QR.</p>
            <a :href="link" class="secondary" target="_blank" rel="noreferrer">Abrir neste PC<ArrowUpRight/></a>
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
              <button class="secondary" @click="copy"><Check v-if="copied"/><Copy v-else/>{{ copied ? 'Copiado' : 'Copiar link' }}</button>
            </div>
            </template>
          </div>
        </Transition>
      </div>
    </section>
    <footer class="host-foot">
      <span><Monitor/>{{ info.demo ? 'Modo de demonstração' : clientStatus }}</span>
      <span v-if="info.lan && !failed && !preview" class="ip"><Wifi/>{{ info.url?.split('/')[2] }}</span>
    </footer>
    <Transition name="sheet"><Sheet v-if="help" title="Conexão local" @close="help = false">
      <h3>O QR não abriu?</h3>
      <p>Use a câmera do celular e deixe o PC na mesma rede. Tente sem VPN ou rede de convidados. No Windows, permita o Mimic apenas na rede privada.</p>
      <h3>O League não apareceu?</h3>
      <p>Abra o cliente e faça login. Se a instalação estiver em outro disco, indique o arquivo <code>lockfile</code> na variável <code>MIMIC_LOCKFILE</code> e reinicie o Mimic.</p>
      <h3><ShieldCheck/>Use uma rede confiável</h3>
      <p>A página local usa HTTP. O QR e o link permitem controlar o lobby, abrir espólios e gastar EA e RP da conta conectada. Não os compartilhe. Para desligar o servidor, pressione Ctrl+C no terminal.</p>
      <Notice/>
    </Sheet></Transition>
  </main>
</template>
