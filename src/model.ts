export type Island = 'jawa' | 'bali'
export const islands = { jawa: 'Pulau Jawa', bali: 'Pulau Bali' }
export const gifts = { mawar: 'Mawar', hati: 'Hati', bintang: 'Bintang' }
export type Settings = {
  island: Island
  duration: number
  limit: number
  command: boolean
  effects: boolean
}
export type Phase = 'ready' | 'running' | 'paused' | 'ended'
export type Source = 'demo' | 'live'
export type Person = {
  key: number
  name: string
  avatar: number
  gifts: number
}
export type Member = Person & { state: 'active' | 'held' | 'waiting' | 'blocked' }
export type Activity = {
  id: number
  time: number
  person: Person
  gift?: string
  count: number
  message: string
}
export type Summary = {
  round: number
  island: Island
  source: Source
  time: number
  participants: number
  energy: number
  gifts: number
  comments: number
  rejected: number
}
export type Scene = {
  source: Source
  status: 'preview' | 'online' | 'waiting' | 'offline'
  phase: Phase
  settings: Settings
  round: number
  remaining: number
  energy: number
  players: Person[]
  highlight: (Person & { gift: string; count: number; serial: number }) | null
  last: Activity | null
  participants: number
  giftCount: number
  waiting: number
}
export type Panel = Scene & {
  members: Member[]
  history: Summary[]
  feed: Activity[]
  configured: boolean
  narrator: 'local' | 'ai' | 'fallback'
  pending: number
  rejected: number
}
export type Command =
  | { action: 'start' | 'pause' | 'end' | 'reset' | 'next' }
  | { action: 'configure'; settings: Settings }
  | { action: 'moderate'; key: number; task: 'remove' | 'hold' | 'allow' | 'block' }
  | { action: 'source'; source: Source }
  | { action: 'simulate'; name: string; gift?: keyof typeof gifts; count?: number }
export const goal = 1000
export const joinValue = 40
export function formatTime(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, '0')).join(':')
}
export const roundLabel = (n: number) => 'Ronde ' + String(n).padStart(2, '0')
