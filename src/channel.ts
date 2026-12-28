import { useEffect, useState } from 'react'
import type { Command, Scene } from './model'

export function useRoom<T extends Scene>(host: boolean) {
  const [data, setData] = useState<T>()
  const [connected, setConnected] = useState(true)
  const [attempt, retry] = useState(0)
  const [stopped, setStopped] = useState(false)
  useEffect(() => {
    let active = true,
      failures = 0,
      socket: WebSocket
    let timer: number, watchdog: number
    function connect() {
      socket = new WebSocket('ws://' + location.host + (host ? '/ws/host' : '/ws/overlay'))
      socket.onmessage = (event) => {
        if (!active) return
        window.clearTimeout(watchdog)
        watchdog = window.setTimeout(() => socket.close(), 24000)
        if (event.data === 'ping') return
        failures = 0
        setConnected(true)
        setData(JSON.parse(event.data))
      }
      socket.onclose = () => {
        if (!active) return
        window.clearTimeout(watchdog)
        setConnected(false)
        if (failures >= 8) return setStopped(true)
        timer = window.setTimeout(connect, Math.min(1000 * 2 ** failures++, 10000))
      }
    }
    setStopped(false)
    connect()
    return () => {
      active = false
      window.clearTimeout(timer)
      window.clearTimeout(watchdog)
      socket.close()
    }
  }, [host, attempt])
  return { data, connected, stopped, reconnect: () => retry((value) => value + 1) }
}

export type Send = (cmd: Command, success?: string) => Promise<boolean>
export async function request(cmd: Command): Promise<string | null> {
  try {
    const res = await fetch('/api/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cmd),
      signal: AbortSignal.timeout(4000),
    })
    return (await res.json()).error
  } catch {
    return 'Server tidak merespons. Periksa koneksi.'
  }
}
