import { Collection, collectionActions, canBrowse } from './collection.mjs'
import { locate, client } from './client.mjs'
import { command, lobbyModel, draftModel, lobbyPath, draftPath, invitePath, readyPath, perksPath } from './model.mjs'

const list = data => Array.isArray(data) ? data : []
const named = ({ id, name }) => ({ id, name })
const draftBase = '/lol-champ-select/v1/'
const account = '/lol-summoner/v1/current-summoner'

export class League {
  constructor(find = locate, open = client) {
    this.find = find
    this.open = open
  }
  demo = false
  state = { status: 'offline' }
  get status() { return this.state.status }
  snapshot() { return this.state }
  start(publish) {
    this.publish = publish
    this.refresh()
    this.interval = setInterval(() => this.refresh(), 3500)
  }
  stop() {
    this.stopped = true
    clearInterval(this.interval)
    clearTimeout(this.timer)
    this.disconnect()
  }
  disconnect() {
    this.api?.close()
    this.answering = false
    this.collection = this.api = this.lock = this.queues = this.champions = this.identity = null
  }
  update(state) {
    if (this.stopped) return
    if (!canBrowse(state)) this.collection = null
    if (!state.ready) this.answering = false
    this.state = state
    this.publish(state)
  }
  schedule(uri = '') {
    if (uri.startsWith('/lol-game-queues/')) this.queues = null
    if (!this.timer && !this.stopped) {
      this.timer = setTimeout(() => { this.timer = null; this.refresh() }, 170)
    }
  }
  async refresh() {
    if (this.stopped) return
    if (this.reading) return this.schedule()
    this.reading = true
    try {
      const lock = await this.find()
      if (this.stopped) return
      if (!lock) {
        this.disconnect()
        return this.update({ status: 'offline' })
      }
      if (lock.port !== this.lock?.port || lock.auth !== this.lock?.auth) {
        this.disconnect()
        // Do not expose the previous account's controls while reattaching.
        if (this.status === 'online') this.update({ status:'login' })
        this.api = this.open(lock)
        this.lock = lock
      }
      this.api.observe(uri => this.schedule(uri))
      const { request } = this.api
      const [me, phase] = await Promise.all([request(account), request('/lol-gameflow/v1/gameflow-phase')])
      if (this.stopped) return
      if (this.identity !== me?.summonerId) {
        this.collection = this.queues = this.champions = null
        if (this.identity) this.update({ status:'login' })
      }
      this.identity = me?.summonerId
      if (!me?.summonerId) return this.update({ status: 'login' })
      const name = me.gameName || me.displayName || 'Você'
      if (['InProgress', 'Reconnect', 'GameStart', 'WaitingForStats', 'PreEndOfGame', 'EndOfGame'].includes(phase)) {
        return this.update({ status: 'playing', name })
      }
      const draft = phase === 'ChampSelect'
      const inLobby = phase === 'None' || phase === 'Lobby'
      const optional = path => request(path).catch(() => null)
      // Invite, queue and catalog services can be temporarily unavailable.
      // Never wait for a catalog refresh before showing a pending check.
      const catalogDue = inLobby && (!this.queues || Date.now() > this.queueExpiry)
      const [lobby, invites, search, ready, selection, queues] = await Promise.all([
        draft ? null : inLobby ? request(lobbyPath) : optional(lobbyPath),
        inLobby ? optional(invitePath) : [],
        draft ? null : optional('/lol-matchmaking/v1/search'),
        draft ? null : optional(readyPath), draft ? request(draftPath) : null,
        catalogDue ? optional('/lol-game-queues/v1/queues') : null
      ])
      if (this.stopped) return
      if (catalogDue) {
        if (Array.isArray(queues)) {
          this.queues = queues.filter(q => q.category === 'PvP' && q.queueAvailability === 'Available')
            .map(q => ({ id:q.id, name:q.description || q.name, mapId:q.mapId, mode:q.gameMode }))
            .sort((a,b) => Number(b.mapId === 11) - Number(a.mapId === 11))
        }
        this.queues ??= []
        this.queueExpiry = Date.now() + (queues && this.queues.length ? 60000 : 5000)
      }
      const model = lobbyModel(lobby)
      const self = model?.members.find(m => m.me)
      if (self) { self.name = name; self.icon ??= me.profileIconId }
      const check = ready?.state === 'InProgress' ? ready : search?.readyCheck
      this.update({
        status: 'online', name, phase, queues: this.queues || [], lobby: model,
        invites: list(invites).filter(i => i.state === 'Pending').map(i => ({
          id: i.invitationId, name: i.fromSummonerName || 'Jogador', allowed: !!i.canAcceptInvitation,
          queueId: i.gameConfig?.queueId
        })),
        penalty: Math.max(0, ...list(search?.errors).map(e => e.penaltyTimeRemaining || 0)),
        queue: search?.isCurrentlyInQueue ? { time: search.timeInQueue, estimate: search.estimatedQueueTime } : null,
        ready: check?.state === 'InProgress' ? { timer: check.timer, response: check.playerResponse } : null,
        draft: draftModel(selection)
      })
    } catch {
      if (!this.stopped) this.update({ status: 'unavailable' })
    } finally { this.reading = false }
  }
  async run(action, a, active = () => true) {
    if (!this.api || this.status !== 'online') throw Error('Offline')
    const { request } = this.api
    const accountId = this.identity, api = this.api
    const current = () => this.api === api && this.identity === accountId && this.status === 'online' && active()
    if (!current()) throw Error('Sessão encerrada')
    const { draft, lobby, queues } = this.state
    if (collectionActions.has(action)) {
      if (!canBrowse(this.state) || !this.identity) throw Error('Aguarde o lobby')
      const identity = this.identity
      const instance = this.collection ??= new Collection(request, async () => {
        const [me, phase] = await Promise.all([request(account), request('/lol-gameflow/v1/gameflow-phase')])
        return this.collection === instance && identity === this.identity && me?.summonerId === identity &&
          canBrowse(this.state) && ['None','Lobby'].includes(phase)
      })
      const result = await instance.run(action, a, active)
      if (instance !== this.collection) throw Error('Sessão alterada')
      return result
    }
    if (action === 'suggestions') {
      return list(await request('/lol-suggested-players/v1/suggested-players'))
        .map(p => ({ id: p.summonerId, name: p.summonerName })).filter(p => p.id && p.name)
    }
    if (action === 'inviteName' && typeof a.name === 'string' && a.name.trim() && a.name.length <= 40) {
      const found = await request('/lol-summoner/v1/summoners?name=' + encodeURIComponent(a.name.trim()))
      if (!current()) throw Error('Sessão encerrada')
      return this.run('invite', { id:found?.summonerId }, active)
    }
    if (draft && action === 'champions') {
      const [grid, ids] = await Promise.all([request(draftBase + 'all-grid-champions'),
        request(draftBase + (draft.action?.type === 'ban' ? 'bannable' : 'pickable') + '-champion-ids')])
      const available = new Set(list(ids))
      const valid = list(grid).filter(c => Number.isSafeInteger(c?.id) && c.id > 0)
      if (current()) this.champions = new Set(valid.map(c => c.id))
      return valid.map(c => ({ id:c.id, name:c.name || '#' + c.id, available:!c.disabled && available.has(c.id) }))
    }
    if (action === 'portraits' && Array.isArray(a.ids) && a.ids.length <= 8) {
      const profile = a.kind === 'profile'
      const allowed = profile ? new Set(lobby?.members.map(m => m.icon)) : draft && this.champions
      const ids = [...new Set(a.ids)].filter(id => Number.isSafeInteger(id) && id >= 0 && allowed?.has(id))
      const prefix = '/lol-game-data/assets/v1/' + (profile ? 'profile-icons/' : 'champion-icons/')
      const icons = await Promise.all(ids.map(async id => {
        const icon = await request(prefix + id + (profile ? '.jpg' : '.png'), 'GET', undefined, true).catch(() => null)
        return [id, icon]
      }))
      return Object.fromEntries(icons)
    }
    if (draft && action === 'loadout') {
      // A queue may expose spells and runes without a skin carousel.
      const optional = path => request(path).catch(() => null)
      const [spells, skins, flow, pages] = await Promise.all([
        optional('/lol-game-data/assets/v1/summoner-spells.json'), optional(draftBase + 'skin-carousel-skins'),
        optional('/lol-gameflow/v1/session'), optional(perksPath + '/pages')
      ])
      const mode = flow?.gameData?.queue?.gameMode || queues.find(q => q.id === lobby?.queueId)?.mode || 'CLASSIC'
      return {
        spells: list(spells).filter(s => s.gameModes?.includes(mode)).map(named),
        skins: list(skins).filter(s => !s.disabled && (s.unlocked || s.ownership?.owned || s.isBase)).map(named),
        pages: list(pages).map(p => ({ ...named(p), active: p.current || p.isActive,
          editable: p.isEditable, deletable: p.isDeletable, primaryStyleId: p.primaryStyleId,
          subStyleId: p.subStyleId, selectedPerkIds: p.selectedPerkIds }))
      }
    }
    if (draft && action === 'runes') {
      const [styles, perks] = await Promise.all([request(perksPath + '/styles'), request(perksPath + '/perks')])
      return {
        styles: list(styles).map(s => ({ ...named(s), rows: list(s.slots).map(slot => list(slot.perks).map(p => p?.id ?? p)) })),
        perks: Object.fromEntries(list(perks).map(p => [p.id, p.name]))
      }
    }
    const [path, method, body] = command(this.state, action, a)
    const answering = action === 'accept' || action === 'decline'
    if (answering && this.answering) throw Error('Resposta já enviada')
    if (answering) this.answering = true
    try {
      const result = await request(path, method, body)
      if (action === 'savePage' && !a.id && Number.isSafeInteger(result?.id) && current() && this.state.draft) {
        await request(perksPath + '/currentpage', 'PUT', result.id)
      }
    } catch (error) {
      if (answering && this.api === api) this.answering = false
      throw error
    } finally { this.schedule() }
  }
}
