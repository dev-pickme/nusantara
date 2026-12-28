import test from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../server/game.ts'
import { cleanName, unsafe } from '../server/events.ts'
import { goal, joinValue } from '../src/model.ts'

function game(limit = 7) {
  const g = new Game({ demo: false })
  assert.equal(g.command({ action: 'configure', settings: { ...g.settings, limit } }), null)
  return g
}
let sequence = 0
function join(userId: string, displayName = userId) {
  return {
    eventId: String(++sequence),
    userId,
    displayName,
    receivedAt: Date.now(),
    type: 'comment_join',
    comment: '!join ' + displayName,
  }
}
function gift(userId: string, giftCount = 1) {
  return {
    eventId: String(++sequence),
    userId,
    displayName: userId,
    receivedAt: Date.now(),
    type: 'gift',
    giftId: '23',
    giftName: 'Hati',
    giftCount,
  }
}

test('seeded scene is explicitly simulated, reset starts an empty game', () => {
  const g = new Game()
  assert.equal(g.scene().status, 'preview')
  assert.equal(g.scene().highlight?.name, 'Ayu')
  assert.equal(g.scene().players.length, 7)
  assert.equal(g.scene().waiting, 9)
  assert.equal(g.scene().energy, 16 * joinValue)
  g.command({ action: 'reset' })
  assert.equal(g.scene().players.length, 0)
  assert.equal(g.scene().energy, 0)
  assert.equal(g.scene().highlight, null)
  assert.equal(g.scene().last, null)
})

test('command format, stable identity, idempotency and safe names', () => {
  const g = game()
  assert.ok(g.receive({ ...join('u'), comment: 'Halo' }))
  const a = join('id1', 'Ayu')
  assert.equal(g.receive(a), null)
  assert.ok(g.receive(a))
  assert.ok(g.receive(join('id1', 'Berubah')))
  assert.equal(g.receive(join('id2', 'Ayu')), null)
  assert.equal(g.scene().participants, 2)
  assert.equal(g.scene().energy, 2 * joinValue)
  assert.equal(cleanName('  Dèwi   Mega  '), 'Dèwi Mega')
  assert.equal(Array.from(cleanName('ڤ'.repeat(45))).length, 18)
  assert.equal(cleanName('Fa\u200bjar'), 'Fajar')
  assert.ok(unsafe('nama@contoh.id'))
  assert.ok(unsafe('08 12 9886 4521'))
  g.command({ action: 'configure', settings: { ...g.settings, command: false } })
  assert.equal(g.receive({ ...join('id3'), comment: 'Andi' }), null)
})

test('gift moves a queued account ahead of joins, preserving its identity and score', () => {
  const g = game(1)
  g.command({ action: 'start' })
  g.receive(join('first'))
  g.receive(join('second'))
  g.receive(join('third', 'Tari'))
  const e = gift('third', 5)
  assert.equal(g.receive(e), null)
  assert.equal(g.scene().players[0].name, 'Tari')
  assert.equal(g.scene().highlight?.name, 'Tari')
  assert.equal(g.scene().energy, 3 * joinValue)
  assert.ok(g.receive(e))
  assert.equal(g.scene().giftCount, 5)
  assert.equal(g.scene().participants, 3)
  g.tick(6000)
  assert.equal(g.scene().players[0].name, 'Tari')
  g.tick(6000)
  assert.equal(g.scene().players[0].name, 'second')
})

test('new gifts are served in receipt order, repeated gifts coalesce without extra characters', () => {
  const g = game(2)
  g.command({ action: 'start' })
  g.receive(gift('Tari'))
  g.receive(gift('Ayu', 2))
  g.receive(gift('Maya', 10))
  g.receive(gift('Ayu', 3))
  assert.equal(g.panel().pending, 2)
  assert.equal(g.scene().highlight?.name, 'Tari')
  g.tick(8000)
  assert.equal(g.scene().highlight?.name, 'Ayu')
  assert.equal(g.scene().highlight?.count, 5)
  g.tick(8000)
  assert.equal(g.scene().highlight?.name, 'Maya')
  assert.equal(g.scene().participants, 3)
  assert.equal(g.scene().giftCount, 16)
  assert.equal(g.scene().players.length, 2)
})

test('blocked, held and removed names never leak through the overlay or pending gifts', () => {
  const g = game()
  assert.ok(g.receive(join('id', '<script>alert(1)</script>')))
  assert.ok(g.receive(join('id2', 'B4ngsat')))
  assert.ok(g.receive(gift('08123456789')))
  assert.equal(g.panel().members.length, 3)
  assert.equal(g.scene().players.length, 0)
  assert.equal(g.scene().last, null)
  assert.equal(g.panel().feed.length, 0)
  g.receive(gift('Tari'))
  g.receive(gift('Rose'))
  const key = g.scene().highlight!.key
  g.command({ action: 'moderate', key, task: 'hold' })
  assert.doesNotMatch(JSON.stringify(g.scene()), /Tari|members|feed|userId|script|081234/)
  assert.equal(g.scene().highlight?.name, 'Rose')
  g.command({ action: 'moderate', key, task: 'allow' })
  assert.equal(g.scene().participants, 2)
  assert.equal(g.energy, 2 * joinValue)
  g.command({ action: 'moderate', key, task: 'block' })
  assert.ok(g.receive(gift('Tari')))
  g.command({ action: 'moderate', key, task: 'remove' })
  assert.ok(!g.panel().members.find((m) => m.key === key))
  g.receive(join('Tari'))
  assert.equal(g.energy, 2 * joinValue)
})

test('pause freezes energy, spotlight, roster and timer, resume processes gifts first', () => {
  const g = game(1)
  g.command({ action: 'start' })
  g.receive(join('Ria'))
  g.tick(5000)
  g.command({ action: 'pause' })
  const before = g.scene()
  g.receive(join('Kiki'))
  g.receive(gift('Rian'))
  g.tick(90000)
  assert.equal(g.scene().remaining, before.remaining)
  assert.equal(g.scene().energy, before.energy)
  assert.deepEqual(g.scene().players, before.players)
  g.command({ action: 'start' })
  assert.equal(g.scene().highlight?.name, 'Rian')
  assert.equal(g.scene().energy, 3 * joinValue + 1)
  g.tick(2000)
  g.command({ action: 'end' })
  assert.equal(g.history[0].participants, 3)
  assert.ok(g.receive(join('Udin')))
  g.command({ action: 'next' })
  assert.equal(g.round, 2)
  assert.equal(g.scene().participants, 0)
  assert.equal(g.history.length, 1)
})

test('clock and energy target each finish once, settings are enforced', () => {
  const g = game()
  assert.ok(g.command({ action: 'configure', settings: { ...g.settings, limit: 0 } }))
  assert.equal(
    g.command({ action: 'configure', settings: { ...g.settings, duration: 30, island: 'bali' } }),
    null,
  )
  g.command({ action: 'start' })
  assert.ok(g.command({ action: 'configure', settings: { ...g.settings, limit: 4 } }))
  g.tick(30000)
  g.tick(30000)
  assert.equal(g.history.length, 1)
  assert.equal(g.phase, 'ended')
  assert.equal(g.remaining, 0)
  g.command({ action: 'next' })
  g.command({ action: 'start' })
  for (let i = 0; i < goal / joinValue; i++) g.receive(join('p' + i))
  assert.equal(g.energy, goal)
  assert.equal(g.history.length, 2)
  assert.equal(g.history[0].island, 'bali')
})

test('invalid and stale events rejected, retained IDs survive reset and bursts are limited', () => {
  const g = game()
  for (const event of [
    null,
    {},
    [],
    gift('id', 0),
    gift('id', -1),
    gift('id', 1.5),
    gift('id', 10000),
    { ...gift('id'), receivedAt: 1 },
    { ...join(''), userId: null },
    { ...join('id'), type: 'other' },
  ])
    assert.ok(g.receive(event))
  const e = join('Udin')
  assert.equal(g.receive(e), null)
  g.command({ action: 'reset' })
  assert.ok(g.receive(e))
  for (let i = 0; i < 10; i++) assert.equal(g.receive(gift('Tari')), null)
  assert.ok(g.receive(gift('Tari')))
  assert.equal(g.scene().giftCount, 10)
})

test('provider heartbeat can expire and recover without changing the round', () => {
  const g = new Game({ configured: true })
  assert.equal(g.command({ action: 'source', source: 'live' }), null)
  assert.equal(g.scene().participants, 0)
  assert.equal(g.scene().status, 'waiting')
  assert.ok(g.command({ action: 'simulate', name: 'Tamu' }))
  g.heartbeat(1000)
  g.receive(join('Ayu'))
  assert.equal(g.scene(1500).status, 'online')
  assert.equal(g.scene(32000).status, 'offline')
  g.heartbeat(34000)
  assert.equal(g.scene(35000).status, 'online')
  assert.equal(g.scene().players[0].name, 'Ayu')
})
