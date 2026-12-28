import { randomUUID } from 'node:crypto'
import { gifts, goal, joinValue, islands } from '../src/model.ts'
import type {
  Activity,
  Command,
  Member,
  Panel,
  Phase,
  Person,
  Scene,
  Settings,
  Source,
  Summary,
} from '../src/model.ts'
import { aiTemplate, cleanName, extractName, isObject, narration, unsafe, validEvent } from './events.ts'

type Entry = {
  userId: string
  person: Person
  held: boolean
  blocked: boolean
}
type Boost = { key: number; gift: string; count: number; serial: number }
type Options = { demo?: boolean; configured?: boolean; narrator?: string }
const defaults: Settings = { island: 'jawa', duration: 300, limit: 7, command: true, effects: true }
const maxEntries = 1000
const visible = (e: Entry) => !e.held && !e.blocked

function validSettings(s: Settings) {
  return (
    isObject(s) &&
    typeof s.island === 'string' &&
    Object.hasOwn(islands, s.island) &&
    Number.isInteger(s.duration) &&
    s.duration >= 30 &&
    s.duration <= 3600 &&
    Number.isInteger(s.limit) &&
    s.limit >= 1 &&
    s.limit <= 8 &&
    typeof s.command === 'boolean' &&
    typeof s.effects === 'boolean'
  )
}

export class Game {
  settings = { ...defaults }
  phase: Phase = 'ready'
  source: Source = 'demo'
  round = 1
  energy = 0
  remaining = defaults.duration * 1000
  history: Summary[] = []
  private opts: Options
  private feed: Activity[] = []
  private entries = new Map<number, Entry>()
  private accounts = new Map<string, Entry>()
  private active: number[] = []
  private queue: number[] = []
  private boosts: Boost[] = []
  private spotlight: Boost | null = null
  private shineMs = 0
  private rotationMs = 0
  private gatherMs = 0
  private seen = new Map<string, number>()
  private rates = new Map<string, number[]>()
  private creditedAccounts = new Set<string>()
  private serial = 0
  private comments = 0
  private rejected = 0
  private giftCount = 0
  private lastBeat = 0
  private narrator: Panel['narrator'] = 'local'
  private aiBusy = false
  private nextAI = 0

  constructor(options: Options = {}) {
    this.opts = options
    if (options.demo !== false) this.seed()
  }

  private seed() {
    const names = [
      'Dimas',
      'Nisa',
      'Bima',
      'Ayu',
      'Raka',
      'Putri',
      'Sari',
      'Indra',
      'Dewi',
      'Rizky',
      'Laras',
      'Fajar',
      'Maya',
      'Bayu',
      'Citra',
      'Andi',
    ]
    const now = Date.now()
    const avatars = [0, 3, 4, 1, 2, 7, 5, 6, 7, 2, 3, 4, 5, 6, 1, 0]
    names.forEach((name, i) => {
      const at = now - (names.length - i) * 6500
      this.simulate(name, undefined, 1, at)
      this.accounts.get(this.demoId(name))!.person.avatar = avatars[i]
      if (i === 9) this.simulate('Dimas', 'bintang', 1, at + 1800)
      if (i === 13) this.simulate('Putri', 'hati', 2, at + 1600)
      if (i === 9 || i === 13) this.clearSpotlight()
    })
    this.simulate('Ayu', 'mawar', 5, now - 1800)
    // Keep the preview still until the host starts the clock or tests a gift.
    this.shineMs = Infinity
  }

  heartbeat(now = Date.now()) {
    this.lastBeat = now
  }

  private demoId(name: string) {
    return (
      'sim:' + Buffer.from(name.trim().normalize('NFKC').toLowerCase()).toString('base64url').slice(0, 116)
    )
  }

  private simulate(name: string, gift?: keyof typeof gifts, count = 1, now = Date.now()) {
    if (typeof name !== 'string' || !name.trim() || name.length > 64) return 'Masukkan nama peserta.'
    if (gift !== undefined && (typeof gift !== 'string' || !Object.hasOwn(gifts, gift)))
      return 'Gift tidak dikenal.'
    name = name.trim().replace(/^!join(?:\s+|$)/i, '')
    if (!name) return 'Masukkan nama peserta.'
    const common = { eventId: randomUUID(), userId: this.demoId(name), displayName: name, receivedAt: now }
    return this.receive(
      gift
        ? { ...common, type: 'gift', giftId: gift, giftName: gifts[gift], giftCount: count }
        : { ...common, type: 'comment_join', comment: (this.settings.command ? '!join ' : '') + name },
      now,
    )
  }

  private reject(text: string) {
    this.rejected++
    return text
  }

  receive(data: unknown, now = Date.now()): string | null {
    if (this.phase === 'ended') return 'Ronde telah selesai.'
    if (!validEvent(data, now)) return this.reject('Format atau waktu event tidak valid.')
    if (this.seen.has(data.eventId)) return this.reject('Event duplikat.')
    if (this.seen.size >= 50000) return this.reject('Terlalu banyak event.')
    this.seen.set(data.eventId, now)
    const isGift = data.type === 'gift'
    if (!isGift) this.comments++
    const name = extractName(data, this.settings.command)
    if (!name) return this.reject('Format komentar tidak sesuai.')
    let entry = this.accounts.get(data.userId)
    if (entry?.blocked) return this.reject('Akun diblokir.')
    if (entry?.held) return this.reject('Nama ditahan untuk moderasi.')
    if (!isGift && entry) return this.reject('Peserta sudah bergabung.')
    if (!entry && this.entries.size >= maxEntries) return this.reject('Kapasitas ronde penuh.')
    const times = (this.rates.get(data.userId) ?? []).filter((t) => t > now - 5000)
    if (times.length >= 10) return this.reject('Terlalu banyak event dari akun ini.')
    this.rates.set(data.userId, [...times, now])

    const cleaned = cleanName(name)
    const held = !cleaned || unsafe(name) || (isGift && !!data.giftName && unsafe(data.giftName))
    if (held && entry) return this.reject('Event ditahan untuk moderasi.')
    if (!entry) {
      const key = ++this.serial
      const person = { key, avatar: this.entries.size % 8, name: cleaned || 'Tanpa nama', gifts: 0 }
      entry = { person, userId: data.userId, held, blocked: false }
      this.entries.set(key, entry)
      this.accounts.set(entry.userId, entry)
      if (held) return this.reject('Nama ditahan untuk moderasi.')
      this.queue.push(key)
    }
    const { person } = entry
    const id = ++this.serial
    let gift: string | undefined
    if (isGift) {
      gift = cleanName(data.giftName || '') || 'Gift'
      person.gifts += data.giftCount
      this.giftCount += data.giftCount
      const queued = this.boosts.find((b) => b.key === person.key)
      if (queued) {
        if (queued.gift === gift) queued.count += data.giftCount
        else Object.assign(queued, { gift, count: data.giftCount })
      } else {
        this.boosts.push({ key: person.key, gift, count: data.giftCount, serial: id })
      }
      if (this.shineMs === Infinity) this.clearSpotlight()
    }
    const item = {
      id,
      person,
      gift,
      count: isGift ? data.giftCount : 0,
      time: now,
      message: narration(isGift, id).replace('{nama}', person.name),
    }
    this.feed.unshift(item)
    if (this.feed.length > 100) this.feed.pop()
    void this.narrate(item, now)
    if (this.phase !== 'paused') this.processQueue()
    return null
  }

  private async narrate(item: Activity, now: number) {
    if (this.source === 'demo' || !this.opts.narrator || this.aiBusy || now < this.nextAI) return
    this.aiBusy = true
    this.nextAI = now + 2500
    try {
      const line = await aiTemplate(this.opts.narrator, !!item.gift)
      item.message = line.replace('{nama}', item.person.name)
      this.narrator = 'ai'
    } catch {
      this.narrator = 'fallback'
    } finally {
      this.aiBusy = false
    }
  }

  private credit(entry: Entry) {
    if (this.creditedAccounts.has(entry.userId)) return
    this.creditedAccounts.add(entry.userId)
    this.energy = Math.min(goal, this.energy + joinValue)
  }

  private processQueue() {
    // Gifts retain server arrival order. The current spotlight gets its full time.
    if (!this.spotlight && this.boosts.length) {
      const boost = this.boosts.shift()!
      if (!this.active.includes(boost.key)) {
        this.queue = this.queue.filter((key) => key !== boost.key)
        if (this.active.length >= this.settings.limit) this.queue.push(this.active.shift()!)
        this.active.push(boost.key)
      }
      this.spotlight = boost
      this.shineMs = 8000
    }
    while (this.active.length < this.settings.limit && this.queue.length) {
      this.active.push(this.queue.shift()!)
    }
    for (const entry of this.entries.values()) if (visible(entry)) this.credit(entry)
    if (this.energy >= goal && this.phase === 'running') this.finish()
  }

  private clearSpotlight() {
    this.spotlight = null
    this.shineMs = 0
  }

  tick(ms: number, now = Date.now()) {
    for (const [id, at] of this.seen) {
      if (at >= now - 600_000) break
      this.seen.delete(id)
    }
    if (this.phase === 'paused' || this.phase === 'ended') return
    if (this.spotlight && (this.shineMs -= ms) <= 0) {
      this.clearSpotlight()
      this.processQueue()
    }
    if (this.phase !== 'running') return
    const elapsed = Math.min(ms, this.remaining)
    this.remaining -= elapsed
    this.gatherMs += elapsed
    this.rotationMs += elapsed
    if (this.gatherMs >= 5000) {
      this.energy = Math.min(goal, this.energy + this.active.length * Math.floor(this.gatherMs / 5000))
      this.gatherMs %= 5000
    }
    if (this.rotationMs >= 6000) {
      this.rotationMs %= 6000
      const index = this.active.findIndex((key) => key !== this.spotlight?.key)
      if (index >= 0 && this.queue.length) {
        this.queue.push(this.active.splice(index, 1)[0])
        this.active.push(this.queue.shift()!)
      }
    }
    if (this.remaining === 0 || this.energy >= goal) this.finish()
  }

  private finish() {
    this.phase = 'ended'
    this.history.unshift({
      round: this.round,
      island: this.settings.island,
      source: this.source,
      time: Date.now(),
      participants: this.active.length + this.queue.length,
      energy: this.energy,
      gifts: this.giftCount,
      comments: this.comments,
      rejected: this.rejected,
    })
    if (this.history.length > 50) this.history.pop()
  }

  private reset() {
    this.phase = 'ready'
    this.entries.clear()
    this.accounts.clear()
    this.active = []
    this.queue = []
    this.boosts = []
    this.feed = []
    this.rates.clear()
    this.creditedAccounts.clear()
    this.clearSpotlight()
    this.remaining = this.settings.duration * 1000
    this.energy = this.rotationMs = this.gatherMs = this.comments = this.giftCount = this.rejected = 0
  }

  private moderate(key: number, task: string) {
    const entry = this.entries.get(key)
    if (!entry || !['hold', 'allow', 'block', 'remove'].includes(task)) return 'Peserta tidak ditemukan.'
    if (task === 'allow') {
      if (visible(entry)) return 'Peserta sudah bergabung.'
      entry.held = entry.blocked = false
      this.queue.push(key)
    } else {
      this.active = this.active.filter((k) => k !== key)
      this.queue = this.queue.filter((k) => k !== key)
      this.boosts = this.boosts.filter((b) => b.key !== key)
      if (this.spotlight?.key === key) this.clearSpotlight()
      this.feed = this.feed.filter((item) => item.person.key !== key)
      entry.held = task === 'hold'
      entry.blocked = task === 'block'
      if (task === 'remove') {
        this.entries.delete(key)
        this.accounts.delete(entry.userId)
      }
    }
    if (this.phase !== 'paused') this.processQueue()
    return null
  }

  command(command: Command): string | null {
    if (!isObject(command)) return 'Perintah tidak valid.'
    switch (command.action) {
      case 'start':
        if (this.phase !== 'ready' && this.phase !== 'paused') break
        this.phase = 'running'
        if (this.shineMs === Infinity) this.shineMs = 8000
        this.processQueue()
        return null
      case 'pause':
        if (this.phase !== 'running') break
        this.phase = 'paused'
        return null
      case 'end':
        if (this.phase !== 'running' && this.phase !== 'paused') break
        this.finish()
        return null
      case 'next':
        if (this.phase !== 'ended') break
        this.round++
        this.reset()
        return null
      case 'reset':
        this.reset()
        return null
      case 'moderate':
        return this.moderate(command.key, command.task)
      case 'configure': {
        const next = command.settings
        if (!validSettings(next)) return 'Pengaturan tidak valid.'
        if (this.phase !== 'ready') return 'Atur ronde sebelum dimulai.'
        const { island, duration, limit, effects, command: useCommand } = next
        this.settings = { island, duration, limit, command: useCommand, effects }
        this.remaining = duration * 1000
        while (this.active.length > limit) {
          const index = this.active.findLastIndex((key) => key !== this.spotlight?.key)
          this.queue.unshift(this.active.splice(index, 1)[0])
        }
        this.processQueue()
        return null
      }
      case 'simulate':
        if (this.source !== 'demo') return 'Simulasi hanya tersedia dalam mode simulasi.'
        return this.simulate(command.name, command.gift, command.count)
      case 'source':
        if (!['demo', 'live'].includes(command.source) || this.source === command.source) break
        if (command.source === 'live' && !this.opts.configured) return 'Penyedia LIVE belum dikonfigurasi.'
        if (this.phase === 'running' || this.phase === 'paused') return 'Akhiri ronde sebelum beralih.'
        if (this.phase === 'ended') this.round++
        this.source = command.source
        this.reset()
        this.narrator = 'local'
        return null
    }
    return 'Perintah tidak tersedia saat ini.'
  }

  scene(now = Date.now()): Scene {
    const players = this.active.map((key) => this.entries.get(key)!.person)
    const boost = this.spotlight
    const highlight = boost ? { ...this.entries.get(boost.key)!.person, ...boost } : null
    return {
      source: this.source,
      phase: this.phase,
      settings: this.settings,
      round: this.round,
      players,
      status:
        this.source === 'demo'
          ? 'preview'
          : !this.lastBeat
            ? 'waiting'
            : now - this.lastBeat < 30000
              ? 'online'
              : 'offline',
      remaining: Math.ceil(this.remaining / 1000),
      highlight,
      energy: this.energy,
      last: this.feed[0] ?? null,
      participants: players.length + this.queue.length,
      giftCount: this.giftCount,
      waiting: this.queue.length,
    }
  }

  panel(): Panel {
    const members = [...this.entries.values()].map(({ person, blocked, held }): Member => ({
      ...person,
      state: blocked ? 'blocked' : held ? 'held' : this.active.includes(person.key) ? 'active' : 'waiting',
    }))
    return {
      ...this.scene(),
      members,
      history: this.history,
      feed: this.feed,
      configured: !!this.opts.configured,
      narrator: this.narrator,
      rejected: this.rejected,
      pending: this.boosts.length,
    }
  }
}
