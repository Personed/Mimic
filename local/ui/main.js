import { createApp } from 'vue'
import Desktop from './Desktop.vue'
import Mobile from './Mobile.vue'
import './theme.css'

const isHost = location.hostname === '127.0.0.1' && location.pathname === '/'
createApp(isHost ? Desktop : Mobile).mount('#app')
