import test from 'node:test'
import { strict as assert } from 'node:assert'
import { parseLock, windowsInstalls } from '../server/client.mjs'
import { draftModel, lobbyModel, command, lobbyPath, draftPath, readyPath } from '../server/model.mjs'
import { League } from '../server/league.mjs'
import { Demo } from '../server/demo.mjs'

const lobby = {
  members:[{summonerId:2,summonerName:'B'},{summonerId:1,isLeader:true,allowedInviteOthers:true}],
  localMember:{ summonerId:1 }, canStartActivity:true, gameConfig:{ mapId:11, queueId:420, showPositionSelector:true },
  chatRoomKey:'private', partyId:'private', chatRoomId:'private'
}
const draft = {
  localPlayerCellId:0, myTeam:[{ cellId:0, summonerId:1, championId:7, spell1Id:4, spell2Id:3 }],
  theirTeam:[{cellId:3, summonerId:2, puuid:'private', summonerName:'private'}],
  actions:[[{actorCellId:0, id:0, type:'pick', championId:7, completed:false}]],
  timer:{phase:'BAN_PICK',adjustedTimeLeftInPhase:14000}, chatDetails:'private'
}

test('only accepts a local HTTPS League lockfile with valid port', () => {
  assert.deepEqual(parseLock('LeagueClient:25:54871:example:https\n'), {port:54871, auth:'riot:example'})
  for (const text of ['invalid','LeagueClient:1:65536:x:https','LeagueClient:1:90:x:http','Other:3:1234:x:https']) {
    assert.equal(parseLock(text),null)
  }
})

test('the projection omits chat, identity and account data from champion select', () => {
  assert(!JSON.stringify(draftModel(draft)).includes('private'))
  assert(!JSON.stringify(lobbyModel(lobby)).includes('private'))
  assert.equal(lobbyModel(lobby).members[0].me,true)
  assert.equal(draftModel(draft).seconds,14)
  assert.equal(draftModel(draft).rivals[0].me,false)
})

test('lobby commands enforce permissions and select the exact path, verb and fields', () => {
  const s = { lobby:lobbyModel(lobby), invites:[{id:'a',allowed:true}] }
  assert.deepEqual(command(s,'roles',{first:'TOP',second:'MIDDLE',x:1}), [
    lobbyPath + '/members/localMember/position-preferences','PUT',{firstPreference:'TOP',secondPreference:'MIDDLE'}
  ])
  assert.deepEqual(command(s,'search',{}),[lobbyPath + '/matchmaking/search','POST'])
  assert.throws(() => command(s,'roles',{first:'TOP',second:'TOP'}))
  assert.throws(() => command(s,'kick',{id:1}))
  assert.throws(() => command(s,'join',{id:'a/b'}))
  assert.throws(() => command(s,'request',{path:'/'}))
  assert.throws(() => command({...s,penalty:25},'search',{}))
  s.lobby.members[0].leader = false
  assert.throws(() => command(s,'search',{}))
  assert.throws(() => command(s,'kick',{id:2}))
})

test('ready check stays manual and answers once per reported response', () => {
  const s = {ready:{response:'None'}}
  assert.deepEqual(command(s,'accept',{}),[readyPath + '/accept','POST'])
  assert.deepEqual(command(s,'decline',{}),[readyPath + '/decline','POST'])
  s.ready.response = 'Accepted'
  assert.throws(() => command(s,'accept',{}))
  assert.throws(() => command({},'accept',{}))
})

test('lock-in requires an active local action, including action number zero', () => {
  const s = { draft:draftModel(draft) }
  assert.deepEqual(command(s,'lock',{turn:0,id:7}),[draftPath+'/actions/0','PATCH',{ championId:7, completed:true }])
  for (const args of [{turn:1,id:7},{turn:0,id:42},{turn:0,id:0}]) assert.throws(() => command(s,'lock',args))
  s.draft.action.active = false
  assert.throws(() => command(s,'lock',{turn:0,id:7}))
  assert.deepEqual(command(s,'hover',{turn:0,id:12})[2],{championId:12})
  assert.throws(() => command(s,'spells',{first:1,second:1}))
  assert.throws(() => command(s,'savePage',{name:'A',primaryStyleId:1,subStyleId:2,selectedPerkIds:[0]}))
})

test('LCU adapter projects simulated desktop events and stops using the old account on client restart', async t => {
  let lock = null, phase = 'Lobby', closes = 0
  const calls = []
  const fake = () => ({
    observe() {}, close() { closes++ },
    async request(path, method='GET', body) {
      calls.push([path,method,body])
      if (method !== 'GET') return {ignored:'private'}
      return ({
        '/lol-summoner/v1/current-summoner':{summonerId:1,gameName:'Atlas',puuid:'private'},
        '/lol-gameflow/v1/gameflow-phase':phase, [draftPath]:draft, [lobbyPath]:lobby,
        '/lol-game-queues/v1/queues':[{id:420,category:'PvP',queueAvailability:'Available'},{id:2,category:'PvP',queueAvailability:'Disabled'}]
      })[path] || null
    }
  })
  const api = new League(async () => lock, fake)
  api.publish = () => {}
  t.after(() => api.stop())
  await api.refresh()
  assert.equal(api.status,'offline')
  lock = {port:4321,auth:'private'}
  await api.refresh()
  assert.equal(api.snapshot().queues.length,1)
  assert.equal(api.snapshot().name, 'Atlas')
  assert(!JSON.stringify(api.snapshot()).includes('private'))
  await api.run('search',{})
  assert.equal(calls.at(-1)[1],'POST')
  phase = 'ChampSelect'
  await api.refresh()
  assert.equal(api.snapshot().draft.action.selected,7)
  phase = 'InProgress'
  await api.refresh()
  assert.equal(api.status,'playing')
  await assert.rejects(api.run('search',{}))
  lock = null
  await api.refresh()
  assert.equal(closes,1)
  assert.deepEqual(api.snapshot(),{status:'offline'})
})

test('demo supports the complete ARAM branch without contacting the LCU', async t => {
  const demo = new Demo()
  t.after(() => demo.stop())
  demo.start(() => {})
  await demo.run('leave',{})
  await demo.run('create',{id:450})
  await demo.run('search',{})
  for (let i=0;i<6;i++) demo.tick()
  assert.equal(demo.snapshot().ready.timer,0)
  await demo.run('accept',{})
  demo.tick()
  await demo.run('swap',{id:6})
  assert.equal(demo.snapshot().draft.allies[0].champion,6)
  await demo.run('reroll',{})
  assert.equal(demo.snapshot().draft.rerolls,1)
})

test('portraits are restricted to the roster and current champion grid', async () => {
  const api = new League()
  const paths = []
  api.api = { async request(path) {
    paths.push(path)
    if (path.endsWith('all-grid-champions')) return [{id:7,name:'Champ'}]
    if (path.endsWith('champion-ids')) return [7]
    return 'image'
  } }
  api.state = { status:'online',lobby:{members:[{icon:11}]} }
  assert.deepEqual(await api.run('portraits',{kind:'profile',ids:[11,43,'no']}),{11:'image'})
  api.state = {status:'online',draft:draftModel(draft)}
  await api.run('champions',{})
  assert.deepEqual(await api.run('portraits',{kind:'champion',ids:[7,99]}),{7:'image'})
  assert.deepEqual(paths.filter(p => p.includes('icons')), [
    '/lol-game-data/assets/v1/profile-icons/11.jpg','/lol-game-data/assets/v1/champion-icons/7.png'
  ])
})

test('Windows installations accept BOM, secondary disks and drive-root installs, excluding network locations', () => {
  const config = JSON.stringify({associated_client:{
    'D:/League of Legends/':'', 'E:\\Jogos\\Riot Games\\League of Legends':'',
    '//server/share/League of Legends':'', 'C:/Games/League of Legends PBE':'',
    'E:/Jogos/Riot Games/League of Legends/':'', 'relative/League of Legends':''
  }})
  assert.deepEqual(windowsInstalls('\uFEFF'+config),[
    'D:\\League of Legends\\lockfile','E:\\Jogos\\Riot Games\\League of Legends\\lockfile'
  ])
})

test('ready check tolerates missing secondary APIs and accepts at most one answer before transition', async t => {
  let phase = 'ReadyCheck'
  const posts = []
  const api = new League(async () => ({port:3456,auth:'sample'}), () => ({
    observe() {}, close() {}, async request(path,method) {
      if (method === 'POST') return posts.push(path)
      if (path.endsWith('current-summoner')) return {summonerId:19}
      if (path.endsWith('gameflow-phase')) return phase
      if (path.endsWith('/search')) return {readyCheck:{state:phase === 'ReadyCheck' ? 'InProgress' : 'Invalid',timer:3}}
      if (path === readyPath) return {state:'Invalid'}
      if (phase === 'Lobby' && path === lobbyPath) return lobby
      throw Error('Optional endpoint unavailable')
    }
  }))
  api.publish = () => {}
  t.after(() => api.stop())
  await api.refresh()
  assert.equal(api.snapshot().ready.timer,3)
  await api.run('accept',{})
  await assert.rejects(api.run('decline',{}))
  await api.refresh()
  await assert.rejects(api.run('accept',{}))
  phase = 'Lobby'
  await api.refresh()
  assert.equal(api.snapshot().lobby.queueId,420)
  phase = 'ReadyCheck'
  await api.refresh()
  await api.run('decline',{})
  assert.deepEqual(posts,[readyPath+'/accept',readyPath+'/decline'])
})

test('revocation during a name lookup cancels the follow-up invite', async () => {
  let active = true
  const api = new League()
  api.state = {status:'online',lobby:lobbyModel(lobby)}
  api.api = {async request(path) {
    if (!path.startsWith('/lol-summoner/')) assert.fail('unexpected send')
    active = false
    return {summonerId:123}
  }}
  await assert.rejects(api.run('inviteName',{name:'Aster'},()=>active),/Sessão encerrada/)
})
