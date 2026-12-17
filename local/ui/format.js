const images = import.meta.glob('../../web/src/static/roles/*.png', { eager: true, import: 'default' })
const positions = { TOP: 'top', JUNGLE: 'jungle', MIDDLE: 'mid', BOTTOM: 'bot', UTILITY: 'support', FILL: 'fill' }
export const roles = { TOP: 'Topo', JUNGLE: 'Selva', MIDDLE: 'Meio', BOTTOM: 'Inferior', UTILITY: 'Suporte', FILL: 'Preencher' }
export const roleImage = key => images['../../web/src/static/roles/role-' + (positions[key] || 'unselected') + '.png']
export const mapName = id => ({ 11: 'Summoner’s Rift', 12: 'Howling Abyss', 22: 'Teamfight Tactics' })[id] || 'Modo rotativo'
export function clock(seconds) {
  const s = Math.max(0, Math.round(seconds || 0))
  return [Math.floor(s / 60), s % 60].map(n => String(n).padStart(2,'0')).join(':')
}
