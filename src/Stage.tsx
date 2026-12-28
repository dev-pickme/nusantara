import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import {
  Crown,
  Gift,
  Maximize,
  MessageCircle,
  Minimize,
  Pause,
  Play,
  Timer,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { formatTime, goal, islands, roundLabel } from './model'
import type { Person, Scene } from './model'

type Style = CSSProperties & { [key: `--${string}`]: string | number }

export function Sprite({ avatar }: { avatar: number }) {
  return (
    <span
      className="sprite"
      style={{ backgroundPosition: ((avatar % 4) * 100) / 3 + '% ' + Math.floor(avatar / 4) * 100 + '%' }}
    />
  )
}
export function Avatar({ person }: { person: Person }) {
  return (
    <span className={'avatar tint-' + person.avatar}>
      <Sprite avatar={person.avatar} />
    </span>
  )
}
export function Bolt() {
  return (
    <svg viewBox="0 0 24 28" className="bolt" aria-hidden="true">
      <path fill="#ff841e" d="M11 1h11l-7 10h8L6 28l3-12H1z" />
      <path fill="#ffcf40" d="M10 0h11l-8 10h8L6 25l4-11H1z" />
      <path fill="#fff8ac" d="M10 0h11l-2 2h-8L4 14H1z" />
    </svg>
  )
}

function Actor({
  player,
  index,
  n,
  highlight,
  fx,
  onPerson,
  pulse,
}: {
  player: Person
  index: number
  n: number
  highlight: Scene['highlight']
  fx: boolean
  onPerson?: (key: number) => void
  pulse?: number
}) {
  const mid = Math.floor(n / 2)
  const pos = n <= 3 ? 50 + (index - (n - 1) / 2) * 22 : ((index + 0.5) * 94) / n + 3
  const lower = Math.abs(index - mid) % 2 === 0
  const style: Style = {
    '--x': pos + '%',
    '--y': (lower ? 15 : 25) + '%',
    '--delay': ((-0.43 * player.key) % 2.7) + 's',
    '--z': lower ? 3 : 2,
  }
  return (
    <button
      className={'actor' + (highlight ? ' special' : '') + (fx && highlight ? ' radiant' : '')}
      style={style}
      title={player.name + (highlight ? ' · ' + highlight.gift + ' ×' + highlight.count : '')}
      disabled={!onPerson}
      onClick={() => onPerson?.(player.key)}
    >
      {highlight && fx && (
        <span className="aura">
          {Array.from({ length: 9 }, (_, i) => (
            <i key={i} style={{ '--i': i, left: ((i * 37 + 11) % 100) + '%' } as Style} />
          ))}
        </span>
      )}
      {!!pulse && (
        <span className="collection" aria-hidden="true" key={pulse}>
          <Bolt />
          +1
        </span>
      )}
      <span className="actor-body">
        <span className="nametag">
          {highlight && <Crown fill="currentColor" />}
          <b>{player.name}</b>
        </span>
        <Sprite avatar={player.avatar} />
      </span>
    </button>
  )
}

let audio: AudioContext | undefined
function strike(gift: boolean) {
  if (!audio) return
  const ctx = audio
  // A single short metallic strike. Inharmonic partials give it a bronze timbre.
  for (const [ratio, gain, length] of [
    [1, 0.11, 0.75],
    [2.73, 0.032, 0.4],
    [4.1, 0.011, 0.14],
  ]) {
    const osc = ctx.createOscillator(),
      env = ctx.createGain()
    osc.frequency.value = (gift ? 610 : 415) * ratio
    env.gain.setValueAtTime(gain, ctx.currentTime)
    env.gain.exponentialRampToValueAtTime(0.00001, ctx.currentTime + length)
    osc.connect(env).connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + length)
  }
}

export function Stage({
  room,
  portrait = false,
  connected = true,
  onPerson,
  onResume,
  onNext,
}: {
  room: Scene
  portrait?: boolean
  connected?: boolean
  onPerson?: (key: number) => void
  onResume?: () => void
  onNext?: () => void
}) {
  const { settings, players, energy, phase, highlight, last } = room
  const ref = useRef<HTMLElement>(null)
  const [full, setFull] = useState(false)
  const [sound, setSound] = useState(false)
  const [note, setNote] = useState<number>()
  const prevEnergy = useRef(energy)
  const [pulse, setPulse] = useState<number>()
  useEffect(() => {
    if (energy > prevEnergy.current && energy - prevEnergy.current === players.length && phase === 'running')
      setPulse(energy)
    else setPulse(undefined)
    prevEnergy.current = energy
  }, [energy, phase, players.length])
  const seen = useRef(last?.id)
  const isGift = !!last?.gift
  useEffect(() => {
    if (!last || phase === 'paused' || last.id <= (seen.current ?? 0)) return
    seen.current = last.id
    if (sound) strike(isGift)
    setNote(last.id)
  }, [last?.id, phase, sound, isGift])
  useEffect(() => {
    if (!note) return
    const timer = window.setTimeout(() => setNote(undefined), 3500)
    return () => window.clearTimeout(timer)
  }, [note])
  useEffect(() => {
    const sync = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])
  const ordered = [...players]
  const priority = ordered.findIndex((p) => p.key === highlight?.key)
  if (priority >= 0) ordered.splice(Math.floor(players.length / 2), 0, ordered.splice(priority, 1)[0])
  const won = energy >= goal
  const status = !connected
    ? 'Terputus'
    : { preview: 'Simulasi', waiting: 'Menunggu LIVE', online: 'LIVE', offline: 'LIVE terputus' }[room.status]
  const instruction = (
    <>
      Ketik <strong>{settings.command ? '!join nama' : 'nama'}</strong> untuk bergabung
    </>
  )
  return (
    <section
      ref={ref}
      aria-label="Arena festival"
      className={
        'stage ' +
        (portrait ? 'portrait' : 'land') +
        ' ' +
        settings.island +
        ' ' +
        phase +
        ' count-' +
        ordered.length
      }
    >
      <div className="landscape" />
      <div className="fireflies" aria-hidden="true">
        {Array.from({ length: 25 }, (_, i) => (
          <i
            key={i}
            style={{
              left: ((i * 37 + 12) % 99) + '%',
              top: 25 + ((i * 17) % 69) + '%',
              animationDelay: -i * 1.3 + 's',
              animationDuration: 4 + (i % 4) + 's',
            }}
          />
        ))}
      </div>
      {portrait && (
        <div className="overlay-heading">
          <span>
            <img src="/mark.svg" alt="" />
            Nusantara <b>Live</b>
          </span>
          <h1>Festival Nusantara</h1>
          <div>
            {islands[settings.island]} · {roundLabel(room.round)}
          </div>
        </div>
      )}
      <div className="hud">
        <div className="energy glass">
          <Bolt />
          <div className="meter-body">
            <div>
              <strong>Energi Pulau</strong>
              <span>
                <b>{energy.toLocaleString('id-ID')}</b> / 1.000
              </span>
            </div>
            <div
              className="track"
              role="progressbar"
              aria-label="Energi Pulau"
              aria-valuenow={energy}
              aria-valuemin={0}
              aria-valuemax={goal}
            >
              <i style={{ width: (energy / goal) * 100 + '%' }} />
            </div>
          </div>
        </div>
        <div className="clock glass">
          {!portrait && <span>{roundLabel(room.round)}</span>}
          <Timer />
          <strong>{formatTime(room.remaining)}</strong>
        </div>
      </div>
      <div className="actors">
        {ordered.map((player, i) => (
          <Actor
            key={player.key}
            player={player}
            n={ordered.length}
            index={i}
            highlight={player.key === highlight?.key ? highlight : null}
            fx={settings.effects}
            onPerson={onPerson}
            pulse={pulse}
          />
        ))}
      </div>
      {last && note === last.id && phase !== 'paused' && phase !== 'ended' && (
        <div className="mc glass" key={last.id}>
          {isGift && <Gift />} {last.message}
          {isGift && (
            <b>
              {last.gift} ×{last.count}
            </b>
          )}
        </div>
      )}
      {portrait && (
        <div className="on-air">
          {highlight && (
            <span>
              <Crown fill="currentColor" /> {highlight.name} · {highlight.gift} ×{highlight.count}
            </span>
          )}
          <div className="join glass">
            <MessageCircle /> <span>{instruction}</span>
          </div>
          <p>Ikut gratis · Gift memberi sorotan khusus</p>
          <small>
            <i className={'dot ' + (connected ? room.status : 'offline')} />
            {status} · {room.participants} peserta
          </small>
        </div>
      )}
      {phase === 'ended' && won && (
        <div className="confetti">
          {Array.from({ length: 50 }, (_, i) => (
            <i
              key={i}
              style={{
                left: ((i * 37) % 100) + '%',
                animationDelay: -i * 0.37 + 's',
                background: ['#ffd435', '#fb7461', '#5de6ca', '#fff'][i % 4],
              }}
            />
          ))}
        </div>
      )}
      {(phase === 'paused' || phase === 'ended') && (
        <div className="end-state">
          <div className="glass">
            {phase === 'paused' ? <Pause fill="currentColor" /> : <Trophy />}
            <strong>
              {phase === 'paused' ? 'Ronde dijeda' : won ? 'Festival berhasil!' : 'Ronde selesai'}
            </strong>
            <span>
              {room.participants} peserta · {energy} energi · {room.giftCount} gift
            </span>
            {onResume && phase === 'paused' && (
              <button className="btn primary" onClick={onResume}>
                <Play fill="currentColor" />
                Lanjutkan
              </button>
            )}
            {onNext && phase === 'ended' && (
              <button className="btn primary" onClick={onNext}>
                Ronde berikutnya
              </button>
            )}
          </div>
        </div>
      )}
      {!portrait && (
        <div className="stage-footer">
          <button
            className="glass"
            aria-label={sound ? 'Matikan suara' : 'Aktifkan suara'}
            title={sound ? 'Matikan suara' : 'Aktifkan suara'}
            onClick={() => {
              if (!sound) {
                audio ??= new AudioContext()
                void audio.resume()
                strike(false)
              }
              setSound(!sound)
            }}
          >
            {sound ? <Volume2 /> : <VolumeX />}
          </button>
          <div className="join glass">
            <MessageCircle />
            <span>{instruction}</span>
          </div>
          <button
            className="glass"
            aria-label={full ? 'Keluar layar penuh' : 'Layar penuh'}
            title="Layar penuh"
            onClick={() => (full ? document.exitFullscreen() : ref.current?.requestFullscreen())}
          >
            {full ? <Minimize /> : <Maximize />}
          </button>
        </div>
      )}
    </section>
  )
}
