import { command } from './model.mjs'

// No client or network access. All demo mutations disappear at shutdown.
const queues = [
  { id: 420, name: 'Ranqueada Solo/Duo', mapId: 11 },
  { id: 400, name: 'Normal alternada', mapId: 11 },
  { id: 450, name: 'ARAM', mapId: 12 },
  { id: 440, name: 'Ranqueada Flex', mapId: 11 },
  { id: 1090, name: 'Teamfight Tactics', mapId: 22 }
]
const options = names => names.map((name, i) => ({ id: i + 1, name, available: true }))
const champions = options(['Ahri', 'Akali', 'Ashe', 'Braum', 'Caitlyn', 'Diana', 'Ekko', 'Ezreal', 'Fiora', 'Garen', 'Jinx', 'Karma', 'Lux', 'Nami', 'Orianna', 'Riven', 'Senna', 'Sona', 'Talon', 'Vex', 'Zed'])
const friends = options(['Nox', 'Luma', 'Aster', 'Echo']).map(f => ({ ...f, id: f.id + 20 }))
const spells = options(['Flash', 'Incendiar', 'Curar', 'Teleporte', 'Golpear', 'Barreira'])
const roles = ['MIDDLE', 'TOP', 'JUNGLE', 'BOTTOM', 'UTILITY']
const styles = options(['Precisão', 'Dominação', 'Feitiçaria']).map(style => ({
  ...style, rows: Array.from({ length: 7 }, (_, i) => [1, 2, 3].map(n => style.id * 100 + 10 * i + n))
}))
const perks = Object.fromEntries(styles.flatMap(style => style.rows.flat().map(id =>
  [id, ['Ímpeto', 'Foco', 'Pulso'][id % 10 - 1] + ' ' + Math.floor(id % 100 / 10)])))

export class Demo {
  demo = true
  status = 'online'
  state = { status: 'online', name: 'Atlas', queues, invites: [], lobby: null }
  pages = [{ id: 1, name: 'Página principal', editable: true, deletable: true, active: true,
    primaryStyleId: 1, subStyleId: 2, selectedPerkIds: [101, 111, 121, 131, 211, 221, 141, 151, 161] }]
  snapshot() { return this.state }
  start(publish) {
    this.publish = publish
    this.create(400)
    this.state.lobby.members.push({ id: 21, name: 'Nox', first: 'JUNGLE', second: 'TOP' })
    this.state.invites = [{ id: 'demo', name: 'Luma', queueId: 450, allowed: true }]
    this.clock = setInterval(() => this.tick(), 1000)
  }
  stop() { clearInterval(this.clock) }
  create(id) {
    const { mapId } = queues.find(q => q.id === id)
    this.state.lobby = { queueId: id, mapId, positions: mapId === 11, limit: id === 420 ? 2 : 5,
      canStart: true, sent: [], members: [{ id: 1, name: 'Atlas', me: true, leader: true, invite: true, first: 'MIDDLE', second: 'UTILITY' }] }
  }
  tick() {
    const s = this.state
    if (s.draft) {
      if (--s.draft.seconds <= 0) s.draft = null
    } else if (s.ready) {
      if (s.ready.response === 'Accepted') {
        s.ready = s.queue = null
        const aram = s.lobby.mapId === 12
        s.draft = {
          phase: aram ? 'FINALIZATION' : 'BAN_PICK', seconds: 60, bench: aram ? [6, 7, 8] : [], rerolls: aram ? 2 : 0,
          allies: roles.map((role, i) => ({ me: !i, role, champion: i || (aram ? 5 : 0), spells: [1, 2] })),
          rivals: roles.map((role, i) => ({ role, champion: i < 3 ? i + 9 : 0 })),
          action: aram ? null : { id: 1, type: 'pick', active: true }, bans: [12, 13, 16]
        }
      } else if (++s.ready.timer >= 12) s.ready = s.queue = null
    } else if (s.queue) {
      if (++s.queue.time >= 6) s.ready = { timer: 0 }
    } else return
    this.publish(s)
  }
  async run(action, a) {
    const s = this.state, members = s.lobby?.members, d = s.draft
    const player = d?.allies[0]
    if (action === 'suggestions') return friends.filter(f => !members.some(m => m.id === f.id))
    if (action === 'champions') return champions
    if (action === 'runes') return { styles, perks }
    if (action === 'loadout') return { spells, pages: this.pages, skins: ['Clássica', 'Celeste'].map((name, i) => ({ id: player.champion * 1000 + i, name })) }
    if (action === 'inviteName') {
      if (!a.name?.trim()) throw Error()
      a = { id: Date.now(), name: a.name.trim() }
      action = 'invite'
    }
    command(s, action, a)
    switch (action) {
      case 'leave': s.lobby = null; break
      case 'create': this.create(a.id); break
      case 'join': this.create(450); s.invites = []; break
      case 'reject': s.invites = []; break
      case 'invite':
        if (members.length >= s.lobby.limit || members.some(m => m.id === a.id)) throw Error()
        members.push({ id: a.id, name: a.name || friends.find(f => f.id === a.id).name, first: 'TOP', second: 'BOTTOM' })
        break
      case 'roles': Object.assign(members[0], a); break
      case 'promote': members.forEach(m => { m.leader = a.id === m.id }); break
      case 'kick': s.lobby.members = members.filter(m => m.id !== a.id); break
      case 'grant-invite': case 'revoke-invite': members.find(m => m.id === a.id).invite = action === 'grant-invite'; break
      case 'search': s.queue = { time: 0, estimate: 6 }; break
      case 'cancel': case 'decline': s.ready = s.queue = null; break
      case 'accept': s.ready.response = 'Accepted'; break
      case 'hover': d.action.selected = a.id; player.champion = a.id; break
      case 'lock': d.action = null; d.phase = 'FINALIZATION'; break
      case 'spells': player.spells = [a.first, a.second]; break
      case 'skin': player.skin = a.id; break
      case 'swap': d.bench[d.bench.indexOf(a.id)] = player.champion; player.champion = a.id; break
      case 'reroll': d.rerolls--; player.champion = 15 + d.rerolls; break
      case 'page': this.pages.forEach(p => { p.active = p.id === a.id }); break
      case 'deletePage': this.pages = this.pages.filter(p => p.id !== a.id); break
      case 'savePage':
        if (a.id) Object.assign(this.pages.find(p => p.id === a.id), a)
        else {
          this.pages.forEach(p => { p.active = false })
          this.pages.push({ ...a, id: Date.now(), active: true, editable: true, deletable: true })
        }
    }
    this.publish(s)
  }
}
