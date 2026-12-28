import { createServer } from 'node:http'
import { once } from 'node:events'
import { setImmediate } from 'node:timers/promises'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Game } from '../server/game.ts'

for (const [template, expected] of [
  ['Halo, {nama}!', 'ai'],
  ['<b>{nama}</b>', 'fallback'],
  ['Data tanpa nama', 'fallback'],
]) {
  test('MC uses no viewer data and validates ' + template, { timeout: 3000 }, async (t) => {
    let payload = ''
    const server = createServer(async (req, res) => {
      for await (const chunk of req) payload += chunk.toString()
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ template }))
    })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    t.after(() => server.close())
    const address = server.address()
    assert.ok(address && typeof address !== 'string')
    const room = new Game({ demo: false, configured: true, narrator: 'http://127.0.0.1:' + address.port })
    room.command({ action: 'source', source: 'live' })
    room.receive({
      eventId: 'evt',
      userId: 'private',
      displayName: 'Rizal',
      receivedAt: Date.now(),
      type: 'comment_join',
      comment: '!join Dewi',
    })
    const initial = room.scene().last?.message
    assert.match(initial!, /Dewi/)
    assert.equal(room.scene().players[0].name, 'Dewi')
    while (room.panel().narrator === 'local') {
      t.signal.throwIfAborted()
      await setImmediate()
    }
    assert.equal(room.panel().narrator, expected)
    assert.deepEqual(JSON.parse(payload), { kind: 'join', locale: 'id' })
    assert.equal(room.scene().last?.message, expected === 'ai' ? 'Halo, Dewi!' : initial)
  })
}
