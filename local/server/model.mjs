export const lobbyPath = '/lol-lobby/v2/lobby'
export const draftPath = '/lol-champ-select/v1/session'
export const invitePath = '/lol-lobby/v2/received-invitations'
export const readyPath = '/lol-matchmaking/v1/ready-check'
export const perksPath = '/lol-perks/v1'

const roles = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY', 'FILL', 'UNSELECTED']
const integer = value => Number.isSafeInteger(value) && value > 0
function ensure(ok) { if (!ok) throw Error('Indisponível') }

export function lobbyModel(lobby) {
  if (!lobby?.localMember || !lobby.gameConfig) return null
  const config = lobby.gameConfig
  const members = lobby.members.map(m => ({
    id: m.summonerId, me: m.summonerId === lobby.localMember.summonerId,
    icon: m.summonerIconId, name: m.gameName || m.summonerName || (m.isBot ? 'Bot' : 'Jogador'), leader: !!m.isLeader,
    invite: !!m.allowedInviteOthers, first: m.firstPositionPreference, second: m.secondPositionPreference
  })).sort((a, b) => Number(b.me) - Number(a.me))
  return {
    queueId: config.queueId, mapId: config.mapId, limit: config.maxLobbySize || 5,
    positions: !!config.showPositionSelector, canStart: !!lobby.canStartActivity,
    members, sent: (lobby.invitations || []).filter(i => i.state === 'Pending').map(i => i.toSummonerName || 'Jogador')
  }
}

export function draftModel(session) {
  if (!session?.myTeam) return null
  const me = session.localPlayerCellId
  const turns = session.actions || []
  const all = turns.flat()
  const turn = turns.find(t => t.some(a => !a.completed)) || []
  const active = all.find(a => a.actorCellId === me && !a.completed &&
    ['ban', 'pick'].includes(a.type) && (a.isInProgress ?? (turn.includes(a) && session.timer?.phase === 'BAN_PICK')))
  const act = active || all.find(a => a.actorCellId === me && a.type === 'pick' && !a.completed)
  const team = list => (list || []).map(p => ({
    me: p.cellId === me, role: p.assignedPosition?.toUpperCase(),
    champion: p.championId || p.championPickIntent, skin: p.selectedSkinId,
    spells: [p.spell1Id, p.spell2Id]
  }))
  return {
    phase: session.timer?.phase, seconds: session.timer?.isInfinite ? null : (session.timer?.adjustedTimeLeftInPhase ?? 0) / 1000,
    action: act && { id: act.id, type: act.type, selected: act.championId, active: !!active },
    allies: team(session.myTeam), rivals: team(session.theirTeam),
    bans: all.filter(a => a.type === 'ban' && a.completed && a.championId > 0).map(a => a.championId),
    bench: session.benchEnabled ? session.benchChampionIds || [] : [],
    rerolls: session.allowRerolling ? session.rerollsRemaining || 0 : 0
  }
}

// Commands are closed over the supported operations; never relay arbitrary
// browser-supplied paths, patterns or complete LCU payloads.
export function command(state, action, a) {
  const { lobby, draft, ready, queue } = state
  const member = lobby?.members.find(m => m.me)
  const target = lobby?.members.find(m => m.id === a.id && !m.me)
  const free = !queue && !draft && !ready && (!state.phase || ['None', 'Lobby'].includes(state.phase))
  const match = lobbyPath + '/matchmaking/search'
  switch (action) {
    case 'create':
      ensure(free && !lobby && state.queues.some(q => q.id === a.id))
      return [lobbyPath, 'POST', { queueId: a.id }]
    case 'leave':
      ensure(free && lobby)
      return [lobbyPath, 'DELETE']
    case 'search':
      ensure(free && member?.leader && lobby.canStart && !state.penalty)
      return [match, 'POST']
    case 'cancel':
      ensure(queue && !ready && !draft)
      return [match, 'DELETE']
    case 'accept': case 'decline':
      ensure(ready && !['Accepted', 'Declined'].includes(ready.response))
      return [readyPath + '/' + action, 'POST']
    case 'roles':
      ensure(free && lobby?.positions && roles.includes(a.first) && roles.includes(a.second))
      ensure(a.first !== a.second && a.first !== 'UNSELECTED' && a.second !== 'FILL')
      ensure(a.first !== 'FILL' || a.second === 'UNSELECTED')
      return [lobbyPath + '/members/localMember/position-preferences', 'PUT', { firstPreference: a.first, secondPreference: a.second }]
    case 'promote': case 'kick': case 'grant-invite': case 'revoke-invite':
      ensure(free && member?.leader && target && integer(a.id))
      return [lobbyPath + '/members/' + a.id + '/' + action, 'POST']
    case 'invite':
      ensure(free && member?.invite && integer(a.id))
      return [lobbyPath + '/invitations', 'POST', [{ toSummonerId: a.id }]]
    case 'join': case 'reject':
      ensure(free && typeof a.id === 'string' && /^[\w:-]{1,160}$/.test(a.id))
      ensure(state.invites.some(i => i.id === a.id && (action === 'reject' || i.allowed)))
      return [invitePath + '/' + a.id + (action === 'join' ? '/accept' : '/decline'), 'POST']
  }
  ensure(draft)
  const player = draft.allies.find(p => p.me)
  ensure(player)
  switch (action) {
    case 'hover': case 'lock':
      ensure(draft.action && a.turn === draft.action.id && Number.isSafeInteger(a.turn) && integer(a.id))
      if (action === 'lock') ensure(draft.action.active && draft.action.selected === a.id)
      return [draftPath + '/actions/' + a.turn, 'PATCH', action === 'lock' ? { championId: a.id, completed: true } : { championId: a.id }]
    case 'swap':
      ensure(integer(a.id) && draft.bench.includes(a.id))
      return [draftPath + '/bench/swap/' + a.id, 'POST']
    case 'reroll':
      ensure(draft.rerolls > 0)
      return [draftPath + '/my-selection/reroll', 'POST']
    case 'spells':
      ensure(integer(a.first) && integer(a.second) && a.first !== a.second)
      return [draftPath + '/my-selection', 'PATCH', { spell1Id: a.first, spell2Id: a.second }]
    case 'skin':
      ensure(integer(a.id) && Math.floor(a.id / 1000) === player.champion)
      return [draftPath + '/my-selection', 'PATCH', { selectedSkinId: a.id }]
    case 'page':
      ensure(integer(a.id))
      return [perksPath + '/currentpage', 'PUT', a.id]
    case 'deletePage':
      ensure(integer(a.id))
      return [perksPath + '/pages/' + a.id, 'DELETE']
    case 'savePage': {
      const { id, name, primaryStyleId, subStyleId, selectedPerkIds } = a
      ensure(!id || integer(id))
      ensure(typeof name === 'string' && name.trim() && name.length <= 40)
      ensure(integer(primaryStyleId) && integer(subStyleId) && primaryStyleId !== subStyleId)
      ensure(Array.isArray(selectedPerkIds) && selectedPerkIds.length === 9 && selectedPerkIds.every(integer))
      return [perksPath + '/pages' + (id ? '/' + id : ''), id ? 'PUT' : 'POST',
        { name: name.trim(), primaryStyleId, subStyleId, selectedPerkIds, ...(id ? { id } : {}) }]
    }
    default: throw Error('Ação desconhecida')
  }
}
