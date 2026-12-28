import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  Ban,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Dices,
  ExternalLink,
  FlaskConical,
  Gift,
  Hand,
  ListFilter,
  ListOrdered,
  Radio,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Trophy,
  UserPlus,
  UserRound,
  Users,
  X,
} from 'lucide-react'
import { gifts, goal, islands, roundLabel } from './model'
import type { Settings, Panel, Member } from './model'
import type { Send as SendAction } from './channel'
import { Avatar, Stage } from './Stage'

type Props = { room: Panel; send: SendAction }
const time = new Intl.DateTimeFormat('id-ID', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
})
const states = { active: 'Di arena', waiting: 'Antrean', held: 'Ditahan', blocked: 'Diblokir' }
const filterNames = { all: 'Semua aktivitas', join: 'Peserta bergabung', gift: 'Gift saja' }

export function Modal({
  title,
  children,
  close,
  wide = false,
}: {
  title: string
  children: ReactNode
  close: () => void
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="dialog-body">
        <div className="card-head">
          <h2>{title}</h2>
          <button className="icon" aria-label="Tutup" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function ActivityFeed({ room, choose }: { room: Panel; choose: (n: number) => void }) {
  const [filter, setFilter] = useState<keyof typeof filterNames>('all')
  const [open, toggle] = useState(false)
  const entries = room.feed.filter((a) => filter === 'all' || (filter === 'gift') === !!a.gift)
  return (
    <section className="card activity">
      <div className="card-head">
        <h2>
          <Radio className="salmon" />
          Aktivitas Live
        </h2>
        <button
          className={'icon filter ' + (filter !== 'all' ? 'selected' : '')}
          title={filterNames[filter]}
          onClick={() => toggle(!open)}
          aria-expanded={open}
          aria-label="Filter aktivitas"
        >
          {filter !== 'all' && (filter === 'gift' ? 'Gift' : 'Gabung')}
          <ListFilter />
        </button>
        {open && (
          <>
            <button className="outside" aria-label="Tutup filter" onClick={() => toggle(false)} />
            <div className="menu">
              {(Object.keys(filterNames) as (keyof typeof filterNames)[]).map((k) => (
                <button
                  key={k}
                  onClick={() => {
                    setFilter(k)
                    toggle(false)
                  }}
                >
                  {filterNames[k]}
                  {filter === k && <Check />}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      <div className="entries" key={filter}>
        {!entries.length && (
          <div className="empty">
            <Radio />
            Belum ada aktivitas
          </div>
        )}
        {entries.map((a) => (
          <button
            key={a.id}
            className={'entry' + (a.gift ? ' gifted' : '')}
            onClick={() => choose(a.person.key)}
          >
            <Avatar person={a.person} />
            <span className="info">
              <strong>{a.person.name}</strong>
              {a.gift ? (
                <span>
                  Mengirim{' '}
                  <b>
                    {a.gift} ×{a.count}
                  </b>
                </span>
              ) : (
                <span>Bergabung di festival</span>
              )}
            </span>
            <span className="when">{time.format(a.time).replaceAll('.', ':')}</span>
            {a.gift && <Gift className="present" />}
          </button>
        ))}
      </div>
    </section>
  )
}

export function Stats({
  room,
  navigate,
}: {
  room: Panel
  navigate: (button: 'all' | 'waiting' | 'gift') => void
}) {
  return (
    <div className="card stats">
      <button onClick={() => navigate('all')}>
        <span className="stat-icon purple">
          <Users />
        </span>
        <span>
          Total Peserta<strong>{room.participants}</strong>
        </span>
      </button>
      <button onClick={() => navigate('waiting')}>
        <span className="stat-icon mint">
          <ListOrdered />
        </span>
        <span>
          Dalam Antrean<strong>{room.waiting}</strong>
        </span>
      </button>
      <button onClick={() => navigate('gift')}>
        <span className="stat-icon rose">
          <Gift />
        </span>
        <span>
          Total Gift<strong>{room.giftCount}</strong>
        </span>
      </button>
    </div>
  )
}

export function Simulator({ room, send, error }: Props & { error?: string }) {
  const [name, setName] = useState('')
  const [gift, setGift] = useState<keyof typeof gifts>('mawar')
  const [count, setCount] = useState(1)
  const [show, setShow] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const active = room.phase !== 'ended'
  const roll = () => {
    const pool = [
      'Anisa',
      'Surya',
      'Gita',
      'Lintang',
      'Aldi',
      'Angga',
      'Ratih',
      'Eka',
      'Pandu',
      'Alia',
      'Eko',
      'Salma',
      'Bagus',
      'Wulan',
      'Mega',
      'Joko',
      'Indah',
      'Beni',
      'Rani',
      'Tari',
      'Rudi',
      'Bunga',
      'Hana',
      'Gilang',
    ]
    const unique = pool.filter((n) => n !== name && !room.members.some((m) => m.name === n))
    const pick = unique[Math.floor(Math.random() * unique.length)] || 'Tamu ' + (room.members.length + 1)
    setName(pick)
    return pick
  }
  const join = async () => {
    const who = name.trim() || roll()
    if (await send({ action: 'simulate', name: who }, who + ' bergabung')) setName('')
    else input.current?.select()
  }
  if (room.source === 'live')
    return (
      <section className="card simulator">
        <h2>
          <Radio className="salmon" />
          TikTok LIVE
        </h2>
        <p>
          {room.status === 'online'
            ? 'Penyedia terhubung. Komentar dan gift masuk secara otomatis.'
            : 'Menunggu sinyal penyedia. Ronde tetap tersimpan saat koneksi terputus.'}
        </p>
      </section>
    )
  return (
    <section className="card simulator">
      <div className="card-head">
        <h2>
          <FlaskConical className="violet" />
          Simulasi Event
        </h2>
        <button className="icon dice" onClick={roll} title="Nama acak" disabled={!active}>
          <Dices />
          Acak
        </button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void join()
        }}
      >
        <label className="input">
          <UserRound />
          <input
            ref={input}
            disabled={!active}
            aria-label="Nama peserta"
            placeholder="Nama peserta"
            maxLength={40}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <div className="sim-buttons">
          <button className="btn" disabled={!active}>
            <UserPlus />
            Gabung
          </button>
          <button
            type="button"
            className="btn gift-btn"
            disabled={!active}
            onClick={() => {
              if (!name.trim()) roll()
              setShow(true)
            }}
          >
            <Gift />
            Kirim Gift
          </button>
        </div>
      </form>
      {show && (
        <Modal title="Simulasi gift" close={() => setShow(false)}>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault()
              if (await send({ action: 'simulate', name, gift, count }, 'Gift dikirim ke arena')) {
                setShow(false)
                setName('')
              }
            }}
          >
            <label>
              Nama pengirim
              <input
                aria-label="Nama pengirim"
                list="names"
                value={name}
                maxLength={40}
                required
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <datalist id="names">
              {room.members
                .filter((m) => m.state === 'active' || m.state === 'waiting')
                .map((m) => (
                  <option key={m.key}>{m.name}</option>
                ))}
            </datalist>
            <div className="split">
              <label>
                Jenis gift
                <select value={gift} onChange={(e) => setGift(e.target.value as typeof gift)}>
                  {Object.entries(gifts).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Jumlah
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={count || ''}
                  required
                  onChange={(e) => setCount(Number(e.target.value))}
                />
              </label>
            </div>
            <p>Gift memberi prioritas dan sorotan. Nilai energi setiap peserta tetap sama.</p>
            {error && (
              <div role="alert" className="notice error">
                {error}
              </div>
            )}
            <button className="btn primary" disabled={!name.trim()}>
              <Send />
              Kirim ke arena
            </button>
          </form>
        </Modal>
      )}
    </section>
  )
}

export function Configure({ room, send, close }: Props & { close: () => void }) {
  const [s, edit] = useState<Settings>(room.settings)
  return (
    <form
      className="form"
      onSubmit={async (e) => {
        e.preventDefault()
        if (await send({ action: 'configure', settings: s }, 'Pengaturan disimpan')) close()
      }}
    >
      <fieldset>
        <legend>Tema pulau</legend>
        <div className="split">
          {(['jawa', 'bali'] as const).map((key) => (
            <button
              type="button"
              key={key}
              className={'island-option ' + (s.island === key ? 'chosen' : '')}
              style={{ backgroundImage: 'url(/art/' + key + '.png)' }}
              onClick={() => edit({ ...s, island: key })}
            >
              <span>
                {islands[key]}
                {s.island === key && <Check />}
              </span>
            </button>
          ))}
        </div>
      </fieldset>
      <div className="split">
        <label>
          Durasi ronde
          <select value={s.duration} onChange={(e) => edit({ ...s, duration: Number(e.target.value) })}>
            {[30, 60, 120, 180, 300, 600, 900, 1800, 3600].map((t) => (
              <option value={t} key={t}>
                {t < 60 ? '30 detik' : t / 60 + ' menit'}
              </option>
            ))}
          </select>
        </label>
        <label>
          Peserta aktif
          <select value={s.limit} onChange={(e) => edit({ ...s, limit: Number(e.target.value) })}>
            {Array.from({ length: 8 }, (_, i) => (
              <option key={i} value={i + 1}>
                {i + 1} peserta
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Format komentar
        <select
          value={s.command ? 'command' : 'name'}
          onChange={(e) => edit({ ...s, command: e.target.value === 'command' })}
        >
          <option value="command">!join nama</option>
          <option value="name">Nama saja</option>
        </select>
      </label>
      <label className="line">
        <Sparkles /> Efek visual gift
        <input
          type="checkbox"
          checked={s.effects}
          onChange={(e) => edit({ ...s, effects: e.target.checked })}
        />
      </label>
      <button className="btn primary">Simpan pengaturan</button>
    </form>
  )
}

export function Moderate({ person, send, close }: { person: Member; send: SendAction; close: () => void }) {
  const restricted = person.state === 'blocked' || person.state === 'held'
  return (
    <div className="form">
      <div className="line member-info">
        <Avatar person={person} />
        <div className="info">
          <strong>{person.name}</strong>
          <span>
            {states[person.state]} · {person.gifts} gift
          </span>
        </div>
      </div>
      {restricted && (
        <p>Nama ini tidak ditampilkan di arena. Periksa namanya sebelum mengizinkan peserta kembali.</p>
      )}
      <div className="actions">
        {(restricted ? (['allow', 'remove'] as const) : (['hold', 'block', 'remove'] as const)).map(
          (task) => (
            <button
              className={'btn ' + (task === 'remove' ? 'danger' : '')}
              key={task}
              onClick={async () => {
                if (await send({ action: 'moderate', key: person.key, task }, 'Peserta diperbarui')) close()
              }}
            >
              {task === 'hold' ? (
                <>
                  <Hand />
                  Tahan
                </>
              ) : task === 'block' ? (
                <>
                  <Ban />
                  Blokir
                </>
              ) : task === 'allow' ? (
                <>
                  <Check />
                  Izinkan
                </>
              ) : (
                <>
                  <Trash2 />
                  Hapus
                </>
              )}
            </button>
          ),
        )}
      </div>
    </div>
  )
}

export function OBS({ room }: { room: Panel }) {
  const [copied, setCopied] = useState(false)
  const url = location.origin + '/overlay'
  const field = useRef<HTMLInputElement>(null)
  return (
    <div className="obs">
      <Stage room={room} portrait />
      <div className="form">
        <h3>Overlay vertikal 9:16</h3>
        <p>
          Di OBS Studio, tambahkan <b>Browser Source</b>. Tempel URL ini dan atur ukuran ke <b>1080 × 1920</b>{' '}
          piksel.
        </p>
        <label>
          URL overlay
          <input value={url} ref={field} readOnly onClick={(e) => e.currentTarget.select()} />
        </label>
        <button
          className="btn primary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url)
              setCopied(true)
            } catch {
              field.current?.select()
            }
          }}
        >
          {copied ? <Check /> : <Copy />}
          {copied ? 'Tersalin' : 'Salin URL'}
        </button>
        <a className="btn" href="/overlay" target="_blank" rel="noreferrer">
          <ExternalLink />
          Buka overlay
        </a>
      </div>
    </div>
  )
}

export type TabFilter = 'all' | Member['state'] | 'gift'
export function Members({
  room,
  choose,
  initial,
}: {
  room: Panel
  choose: (key: number) => void
  initial: TabFilter
}) {
  const [filter, setFilter] = useState<TabFilter>(initial)
  const [search, setSearch] = useState('')
  const members = room.members.filter(
    (m) =>
      (filter === 'all' || m.state === filter || (filter === 'gift' && m.gifts)) &&
      m.name.toLowerCase().includes(search.trim().toLowerCase()),
  )
  return (
    <section>
      <div className="heading">
        <h1>
          Peserta <span>{room.participants}</span>
        </h1>
        <label className="input">
          <Search />
          <input
            type="search"
            placeholder="Cari peserta"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>
      <div className="tabs">
        {Object.entries({ all: 'Semua', ...states, gift: 'Pengirim gift' }).map(([id, name]) => (
          <button
            className={'btn ' + (filter === id ? 'active' : '')}
            key={id}
            onClick={() => setFilter(id as TabFilter)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="card member-list">
        {!members.length && (
          <div className="empty">
            <Users />
            Tidak ada peserta
          </div>
        )}
        {members.map((m) => (
          <button key={m.key} onClick={() => choose(m.key)}>
            <Avatar person={m} />
            <strong>{m.name}</strong>
            <span className="line">
              {m.gifts > 0 && (
                <>
                  <Gift />
                  {m.gifts}
                </>
              )}
            </span>
            <span className={'state ' + m.state}>
              {m.state === 'held' && <ShieldAlert />}
              {states[m.state]}
            </span>
            <ChevronRight />
          </button>
        ))}
      </div>
    </section>
  )
}

export function History({ room }: { room: Panel }) {
  return (
    <section>
      <div className="heading">
        <h1>Riwayat Ronde</h1>
      </div>
      <div className="card history">
        {!room.history.length && (
          <div className="empty">
            <Trophy />
            Ronde yang selesai akan muncul di sini.
          </div>
        )}
        {room.history.map((h, i) => (
          <details key={h.time + i}>
            <summary>
              <img src={'/art/' + h.island + '.png'} alt="" />
              <div className="info">
                <strong>
                  {roundLabel(h.round)} · {islands[h.island]}
                </strong>
                <span>
                  {h.source === 'demo' ? 'Simulasi' : 'LIVE'} · {new Date(h.time).toLocaleString('id-ID')}
                </span>
              </div>
              <b>
                {h.energy >= goal && '🏆 '}
                {h.energy} / 1.000
              </b>
              <ChevronDown />
            </summary>
            <div className="details">
              {h.participants} peserta · {h.comments} komentar · {h.gifts} gift · {h.rejected} event ditolak
            </div>
          </details>
        ))}
      </div>
    </section>
  )
}
