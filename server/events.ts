import { Buffer } from 'node:buffer'

export type Event = {
  eventId: string
  userId: string
  displayName: string
  receivedAt: number
} & (
  | { type: 'comment_join'; comment: string }
  | { type: 'gift'; giftId: string; giftName?: string; giftCount: number }
)

export function isObject(data: unknown): data is Record<string, unknown> {
  return typeof data === 'object' && data !== null && !Array.isArray(data)
}
function validId(id: unknown) {
  return typeof id === 'string' && /^[\w.:@-]{1,128}$/.test(id)
}
function validText(text: unknown, max: number) {
  return typeof text === 'string' && text.trim().length > 0 && Buffer.byteLength(text) <= max
}
export function validEvent(event: unknown, now: number): event is Event {
  if (
    !isObject(event) ||
    !validId(event.eventId) ||
    !validId(event.userId) ||
    !validText(event.displayName, 256) ||
    typeof event.receivedAt !== 'number' ||
    !Number.isSafeInteger(event.receivedAt) ||
    Math.abs(now - event.receivedAt) > 300_000
  )
    return false
  if (event.type === 'comment_join') return validText(event.comment, 1024)
  return (
    event.type === 'gift' &&
    validId(event.giftId) &&
    (event.giftName === undefined || validText(event.giftName, 128)) &&
    typeof event.giftCount === 'number' &&
    Number.isInteger(event.giftCount) &&
    event.giftCount > 0 &&
    event.giftCount <= 9999
  )
}

const blocked =
  /anjing|bangsat|babi\b|kontol|memek|ngentot|goblok|tolol|porn[o]?|bokep|telanjang|bunuh|perkosa|janc[ou]k|perek|pelacur|fuck|shit|bitch|nigg[ae]|kafir|bajingan|idiot|judi|slot88|seks|asu\b|mati\s*lu/i
export function unsafe(text: string) {
  const s = text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\p{Cf}\p{Cc}]/gu, '')
  const folded = s
    .normalize('NFD')
    .replace(/\p{M}|[\s_.-]/gu, '')
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
  return (
    /[<>@\/\\]|https?:|www\.|\.(?:com|id|org|net)\b|(?:\d[\s.+()-]*){6}|(.)\1{6}/iu.test(s) ||
    blocked.test(s) ||
    blocked.test(folded)
  )
}

const segments = new Intl.Segmenter('id', { granularity: 'grapheme' })
export function cleanName(input: string) {
  const text = input
    .normalize('NFKC')
    .replace(/[\p{Cf}\p{Cc}]/gu, '')
    .replace(/[^\p{L}\p{M}\p{N} ._’'-]/gu, '')
    .trim()
    .replace(/\s+/g, ' ')
  if (!/[\p{L}\p{N}]/u.test(text)) return ''
  return Array.from(segments.segment(text), (s) => s.segment)
    .slice(0, 18)
    .join('')
    .trim()
}

export function extractName(event: Event, command: boolean) {
  if (event.type === 'gift') return event.displayName
  const text = event.comment.trim()
  const match = /^!join\s+(.+)$/iu.exec(text)
  return match ? match[1] : command || text.startsWith('!') ? '' : text
}

export function narration(gift: boolean, serial: number) {
  const lines = gift
    ? ['Kilau spesial untuk {nama}!', 'Terima kasih, {nama}!', 'Panggung bersinar untuk {nama}!']
    : ['Selamat datang, {nama}!', 'Ayo kumpulkan energi, {nama}!', '{nama} ikut meramaikan festival!']
  return lines[serial % lines.length]
}

// The optional provider only receives an event category. It cannot change game state.
export async function aiTemplate(url: string, gift: boolean) {
  const result = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: gift ? 'gift' : 'join', locale: 'id' }),
    signal: AbortSignal.timeout(1600),
    redirect: 'error',
  })
  if (!result.ok || Number(result.headers.get('content-length')) > 2048) throw Error('MC tidak tersedia')
  const { template } = (await result.json()) as { template?: unknown }
  if (
    typeof template !== 'string' ||
    template.length > 58 ||
    template.split('{nama}').length !== 2 ||
    !/^[\p{L} ,!.?-]*\{nama\}[\p{L} ,!.?-]*$/u.test(template) ||
    unsafe(template)
  )
    throw Error('Teks MC ditolak')
  return template
}
