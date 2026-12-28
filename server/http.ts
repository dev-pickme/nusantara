import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { timingSafeEqual } from 'node:crypto'
import { WebSocketServer, WebSocket } from 'ws'
import { Game } from './game.ts'
import type { Command } from '../src/model.ts'

const formats: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  css: 'text/css',
  js: 'text/javascript',
  png: 'image/png',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
}
async function serve(path: string, res: ServerResponse) {
  const file = path === '/' || path === '/overlay' ? 'index.html' : path.slice(1)
  const mime = formats[file.split('.').pop()!]
  if (!mime || !/^(?:(?:art|assets)\/)?[\w.-]+$/.test(file)) return res.writeHead(404).end()
  try {
    const data = await readFile(resolve('dist', file))
    res.writeHead(200, {
      'Content-Type': mime,
      'Cache-Control': file === 'index.html' ? 'no-cache' : 'public, max-age=3600',
    })
    res.end(data)
  } catch {
    res.writeHead(404).end('Jalankan npm run build terlebih dahulu.')
  }
}

function json(res: ServerResponse, status: number, error: string | null = null) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify({ error }))
}
async function parse(req: IncomingMessage) {
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > 8192) throw Error('Body too large')
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString()) as unknown
}

function authorized(req: IncomingMessage, token?: string) {
  if (!token) return false
  const supplied = Buffer.from(req.headers.authorization || '')
  const expected = Buffer.from('Bearer ' + token)
  return supplied.length === expected.length && timingSafeEqual(supplied, expected)
}

export async function createApp({
  token,
  narrator,
  dev = false,
  demo = true,
}: {
  token?: string
  narrator?: string
  dev?: boolean
  demo?: boolean
} = {}) {
  const game = new Game({ configured: !!token, narrator, demo })
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 256 })
  const audiences = new Map<WebSocket, boolean>()
  let previous = performance.now()
  const update = () => {
    const now = performance.now()
    game.tick(now - previous)
    previous = now
  }

  function local(req: IncomingMessage) {
    const host = req.headers.host
    return host === 'localhost:' + req.socket.localPort || host === '127.0.0.1:' + req.socket.localPort
  }
  function sameOrigin(req: IncomingMessage) {
    return local(req) && req.headers.origin === 'http://' + req.headers.host
  }

  const http = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    if (!local(req)) return json(res, 403, 'Host tidak valid.')
    const path = req.url?.split('?')[0] || '/'
    if (req.method === 'POST' && path.startsWith('/api/')) {
      const host = path === '/api/command'
      if (host ? !sameOrigin(req) : !authorized(req, token)) return json(res, 403, 'Akses ditolak.')
      if (path === '/api/heartbeat') {
        game.heartbeat()
        return json(res, 200)
      }
      if (!host && path !== '/api/events') return json(res, 404, 'Endpoint tidak ditemukan.')
      if (req.headers['content-type']?.split(';')[0] !== 'application/json')
        return json(res, 415, 'Gunakan JSON.')
      let data
      try {
        data = await parse(req)
      } catch {
        return json(res, 400, 'JSON tidak valid.')
      }
      update()
      if (!host && game.source !== 'live') return json(res, 409, 'Mode LIVE belum aktif.')
      const error = host ? game.command(data as Command) : game.receive(data)
      if (!host && !error) game.heartbeat()
      return json(res, error ? 422 : 200, error)
    }
    if (req.method !== 'GET') return json(res, 405, 'Metode tidak diizinkan.')
    if (vite) {
      vite.middlewares(req, res)
      return
    }
    await serve(path, res)
  })
  const vite = dev
    ? await (
        await import('vite')
      ).createServer({
        server: { middlewareMode: true, hmr: { server: http, path: '/__vite' } },
      })
    : null

  http.on('upgrade', (req, socket, head) => {
    if (vite && req.url?.startsWith('/__vite')) return
    if (!sameOrigin(req) || !['/ws/host', '/ws/overlay'].includes(req.url || '')) return socket.destroy()
    sockets.handleUpgrade(req, socket, head, (ws) => {
      const host = req.url === '/ws/host'
      audiences.set(ws, host)
      ws.on('close', () => audiences.delete(ws))
      ws.on('error', () => ws.terminate())
      ws.send(JSON.stringify(host ? game.panel() : game.scene()))
    })
  })

  // Coalesce bursts into at most ten snapshots per second per audience.
  const last = new Map<boolean, string>()
  const ticker = setInterval(() => {
    update()
    for (const host of new Set(audiences.values())) {
      const next = JSON.stringify(host ? game.panel() : game.scene())
      if (last.get(host) === next) continue
      last.set(host, next)
      for (const [ws, type] of audiences) {
        if (ws.readyState !== WebSocket.OPEN || host !== type) continue
        if (ws.bufferedAmount > 1024 * 1024) ws.terminate()
        else ws.send(next)
      }
    }
  }, 100)
  const ping = setInterval(() => {
    for (const ws of audiences.keys()) if (ws.readyState === WebSocket.OPEN) ws.send('ping')
  }, 10000)
  http.on('close', () => {
    clearInterval(ticker)
    clearInterval(ping)
    sockets.close()
    void vite?.close()
  })
  return http
}
