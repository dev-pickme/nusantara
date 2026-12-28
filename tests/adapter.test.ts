import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { WebSocket } from 'ws'
import { createApp } from '../server/http.ts'
import type { Scene } from '../src/model.ts'

test('authenticated adapter, local commands, public stream and reconnect', { timeout: 8000 }, async (t) => {
  const token = 'test-only'
  const server = await createApp({ token, demo: false })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const origin = 'http://127.0.0.1:' + address.port
  const sockets: WebSocket[] = []
  t.after(() => {
    for (const socket of sockets) socket.terminate()
    server.close()
  })
  const send = async (path: string, data: unknown, auth = '', from = origin) => {
    const r = await fetch(origin + '/api/' + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + auth, Origin: from },
      body: JSON.stringify(data),
    })
    return r.status
  }
  function connect() {
    const ws = new WebSocket(origin.replace('http:', 'ws:') + '/ws/overlay', { origin })
    sockets.push(ws)
    return ws
  }
  const read = async (ws: WebSocket) => JSON.parse((await once(ws, 'message'))[0].toString()) as Scene
  const event = {
    eventId: 'one',
    userId: 'abc',
    displayName: 'test',
    type: 'comment_join',
    comment: '!join Mega',
    receivedAt: Date.now(),
  }
  assert.equal(await send('events', event), 403)
  assert.equal(await send('events', event, token), 409)
  assert.equal(await send('command', { action: 'source', source: 'live' }, '', 'https://example.org'), 403)
  assert.equal(await send('command', { action: 'source', source: 'live' }), 200)
  assert.equal(await send('heartbeat', {}, token), 200)
  const first = connect()
  const initial = await read(first)
  assert.equal(initial.status, 'online')
  assert.equal(initial.players.length, 0)
  const update = read(first)
  assert.equal(await send('events', event, token), 200)
  assert.equal((await update).players[0].name, 'Mega')
  assert.equal(await send('events', event, token), 422)
  assert.equal(
    await send('events', { ...event, eventId: 'two', userId: 'x', comment: '!join 087654321' }, token),
    422,
  )
  const gift = {
    type: 'gift',
    eventId: 'three',
    userId: 'abc',
    displayName: 'test',
    giftId: 'r',
    giftCount: 2,
    receivedAt: Date.now(),
  }
  assert.equal(await send('events', gift, token), 200)
  first.close()
  const fresh = await read(connect())
  assert.equal(fresh.highlight?.name, 'Mega')
  assert.equal(fresh.participants, 1)
  assert.equal(fresh.giftCount, 2)
  assert.equal(fresh.last?.gift, 'Gift')
  assert.doesNotMatch(JSON.stringify(fresh), /userId|087654321|members|token|abc/)
})
