import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowRight,
  Check,
  ChevronDown,
  CircleHelp,
  Gamepad2,
  History as HistoryIcon,
  Link2,
  MapPin,
  MonitorUp,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Square,
  Users,
  WifiOff,
  X,
} from 'lucide-react'
import '@fontsource-variable/plus-jakarta-sans'
import '@fontsource-variable/outfit'
import { Stage } from './Stage'
import { ActivityFeed, Configure, History, Members, Modal, Moderate, OBS, Simulator, Stats } from './Panel'
import { request, useRoom } from './channel'
import type { Send } from './channel'
import type { Panel, Scene } from './model'
import type { TabFilter } from './Panel'
import { islands } from './model'
import './style.css'
import './stage.css'

type Popup = 'reset' | 'settings' | 'obs' | 'source' | 'end' | 'help'
const labels = {
  reset: 'Reset ronde?',
  settings: 'Pengaturan ronde',
  obs: 'Overlay OBS',
  source: 'Sumber event',
  end: 'Akhiri ronde?',
  help: 'Cara bermain',
}
const nav = [
  { title: 'Arena', Icon: Gamepad2 },
  { title: 'Peserta', Icon: Users },
  { title: 'Riwayat', Icon: HistoryIcon },
]
const modes = {
  preview: 'Mode Simulasi',
  waiting: 'Menunggu LIVE',
  online: 'LIVE terhubung',
  offline: 'LIVE terputus',
}
const phases = { ready: 'Mulai Ronde', running: 'Jeda Ronde', paused: 'Lanjutkan', ended: 'Ronde Baru' }

function Connection({ stopped, reconnect }: { stopped: boolean; reconnect: () => void }) {
  return (
    <div className="connection">
      <WifiOff />
      {stopped ? 'Koneksi terputus' : 'Menghubungkan kembali…'}
      {stopped && (
        <button className="btn" onClick={reconnect}>
          Coba lagi
        </button>
      )}
    </div>
  )
}

function Overlay() {
  const { data, connected, stopped, reconnect } = useRoom<Scene>(false)
  useEffect(() => {
    document.title = 'Nusantara Live · Overlay OBS'
  }, [])
  return (
    <main className="overlay">
      {data && <Stage room={data} portrait connected={connected} />}
      {!connected && stopped && <Connection stopped reconnect={reconnect} />}
    </main>
  )
}

function Help() {
  return (
    <div className="form guide">
      <h3>Kumpulkan 1.000 energi sebelum waktu habis.</h3>
      <p>
        <b>Gabung gratis.</b> Ketik <strong>!join nama</strong> di chat atau gunakan format yang dipilih host.
        Satu akun mendapat satu karakter. Setiap peserta baru menambah 40 energi.
      </p>
      <p>
        <b>Kumpulkan energi.</b> Tiap karakter aktif memberi 1 energi setiap 5 detik. Jika arena penuh,
        peserta bergiliran setiap 6 detik.
      </p>
      <p>
        <b>Gift.</b> Pengirim mendapat prioritas tampil dan sorotan selama 8 detik. Gift tidak menambah nilai
        energi dan tidak memberikan hadiah uang.
      </p>
      <p>
        <b>Simulasi.</b> Gunakan nama yang sama untuk mengirim gift dari peserta yang sudah ada. Kosongkan
        nama untuk memilih peserta baru secara acak. Reset untuk memulai dari arena kosong.
      </p>
      <p>
        <b>Moderasi.</b> Klik karakter atau buka tab Peserta untuk menahan, memblokir, atau menghapus peserta
        dari ronde.
      </p>
    </div>
  )
}

function Host() {
  const { data: room, connected, stopped, reconnect } = useRoom<Panel>(true)
  const [page, setPage] = useState(0)
  const [popup, setPopup] = useState<Popup>()
  const [person, choose] = useState<number>()
  const [filter, setFilter] = useState<TabFilter>('all')
  const [toast, setToast] = useState<{ error: boolean; message: string }>()
  const timer = useRef<number>(0)
  const [sending, setSending] = useState(false)
  const close = () => {
    setPopup(undefined)
    choose(undefined)
    setToast(undefined)
  }
  const show = (message: string, error = false) => {
    setToast({ error, message })
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(undefined), 3500)
  }
  const send: Send = async (cmd, success) => {
    if (sending) return false
    setSending(true)
    const error = connected ? await request(cmd) : 'Koneksi terputus.'
    setSending(false)
    if (error) show(error, true)
    else if (success) show(success)
    return !error
  }
  function go(n: number, tab: TabFilter = 'all') {
    setFilter(tab)
    setPage(n)
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    document.title = 'Nusantara Live · ' + nav[page].title
  }, [page])
  if (!room)
    return (
      <main className="loading">
        <img src="/mark.svg" alt="Nusantara Live" />
        {!connected && <Connection stopped={stopped} reconnect={reconnect} />}
      </main>
    )
  const member = room.members.find((m) => m.key === person)
  const { phase, settings, source } = room
  const active = phase === 'running' || phase === 'paused'
  const MainIcon = phase === 'running' ? Pause : phase === 'ended' ? ArrowRight : Play
  const note = toast && (
    <div className={'notice ' + (toast.error ? 'error' : '')} role="status">
      {toast.error ? <X /> : <Check />}
      {toast.message}
    </div>
  )
  const held = room.members.filter((m) => m.state === 'held').length
  return (
    <>
      <header className="top">
        <div className="wrap top-inner">
          <button className="brand" onClick={() => go(0)}>
            <img src="/mark.svg" alt="" />
            <span>
              Nusantara <b>Live</b>
            </span>
          </button>
          <nav>
            {nav.map(({ title, Icon }, i) => (
              <button
                key={title}
                className={page === i ? 'active' : ''}
                aria-current={page === i ? 'page' : undefined}
                onClick={() => go(i)}
              >
                <Icon />
                {title}
                {i === 1 && held > 0 && <small>{held}</small>}
              </button>
            ))}
          </nav>
          <div className="top-tools">
            <button className="source" onClick={() => setPopup('source')}>
              <i className={'dot ' + (connected ? room.status : 'offline')} />
              {connected ? modes[room.status] : 'Terputus'}
              <ChevronDown />
            </button>
            <span className="separator" />
            <button className="btn obs-btn" aria-label="Overlay OBS" onClick={() => setPopup('obs')}>
              <MonitorUp />
              <span>Overlay OBS</span>
            </button>
            <button
              className="icon help"
              title="Cara bermain"
              aria-label="Cara bermain"
              onClick={() => setPopup('help')}
            >
              <CircleHelp />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap content">
        {!connected && <Connection stopped={stopped} reconnect={reconnect} />}
        {page === 0 && (
          <>
            <div className="heading">
              <div className="title">
                <h1>Festival Nusantara</h1>
                <button
                  className="location"
                  onClick={() => setPopup('settings')}
                  disabled={phase !== 'ready'}
                >
                  <MapPin />
                  {islands[settings.island]}
                  {phase === 'ready' && <ChevronDown />}
                </button>
              </div>
              <div className="controls">
                <button
                  className="btn square"
                  aria-label="Reset ronde"
                  title="Reset ronde"
                  onClick={() => setPopup('reset')}
                >
                  <RotateCcw />
                </button>
                {active ? (
                  <button className="btn stop" onClick={() => setPopup('end')}>
                    <Square fill="currentColor" />
                    Akhiri
                  </button>
                ) : (
                  phase === 'ready' && (
                    <button className="btn" onClick={() => setPopup('settings')}>
                      <SlidersHorizontal />
                      Atur Ronde
                    </button>
                  )
                )}
                <button
                  className="btn primary"
                  disabled={!connected || sending}
                  onClick={() =>
                    send({ action: phase === 'running' ? 'pause' : phase === 'ended' ? 'next' : 'start' })
                  }
                >
                  <MainIcon fill={phase === 'ended' ? 'none' : 'currentColor'} />
                  {phases[phase]}
                </button>
              </div>
            </div>
            <div className="dashboard">
              <div className="arena">
                <Stage
                  room={room}
                  onPerson={choose}
                  onResume={() => send({ action: 'start' })}
                  onNext={() => send({ action: 'next' })}
                />
                <Stats room={room} navigate={(tab) => go(1, tab)} />
              </div>
              <aside>
                <ActivityFeed room={room} choose={choose} />
                <Simulator room={room} send={send} error={toast?.error ? toast.message : undefined} />
              </aside>
            </div>
          </>
        )}
        {page === 1 && <Members room={room} choose={choose} initial={filter} />}
        {page === 2 && <History room={room} />}
      </main>
      {member && (
        <Modal title="Kelola peserta" close={close}>
          <Moderate person={member} send={send} close={close} />
          {note}
        </Modal>
      )}
      {popup && (
        <Modal title={labels[popup]} close={close} wide={popup === 'obs'}>
          {popup === 'obs' && <OBS room={room} />}
          {popup === 'settings' && <Configure room={room} send={send} close={close} />}
          {popup === 'help' && <Help />}
          {(popup === 'end' || popup === 'reset') && (
            <div className="form">
              <p>
                {popup === 'end'
                  ? 'Ronde akan dihentikan dan ringkasan disimpan di Riwayat selama sesi ini.'
                  : 'Semua peserta, gift, dan energi ronde ini akan dihapus. Pengaturan ronde tetap sama.'}
              </p>
              <div className="actions">
                <button className="btn" onClick={close}>
                  Batal
                </button>
                <button
                  className="btn danger"
                  onClick={async () => {
                    if (await send({ action: popup })) close()
                  }}
                >
                  {popup === 'end' ? 'Akhiri ronde' : 'Reset ronde'}
                </button>
              </div>
            </div>
          )}
          {popup === 'source' && (
            <div className="form source-box">
              <div className="line">
                <Link2 />
                <strong>{modes[room.status]}</strong>
              </div>
              <p>
                {room.configured
                  ? 'Adapter LIVE siap menerima komentar dan gift dari penyedia yang terhubung.'
                  : 'TikTok LIVE belum terhubung. Siapkan penyedia resmi dan LIVE_EVENT_TOKEN di server untuk mengaktifkan mode LIVE.'}
              </p>
              <div className="line">
                <span className="dot online" />
                Narator{' '}
                {room.narrator === 'ai'
                  ? 'AI aktif'
                  : room.narrator === 'fallback'
                    ? 'lokal · AI tidak tersedia'
                    : 'lokal'}
              </div>
              <p>
                {active
                  ? 'Akhiri ronde sebelum berpindah mode.'
                  : 'Beralih mode akan mengosongkan arena saat ini.'}
              </p>
              <button
                className="btn primary"
                disabled={active || (source === 'demo' && !room.configured)}
                onClick={async () => {
                  if (await send({ action: 'source', source: source === 'demo' ? 'live' : 'demo' })) close()
                }}
              >
                {source === 'demo' ? 'Gunakan TikTok LIVE' : 'Gunakan simulasi'}
              </button>
            </div>
          )}
          {note}
        </Modal>
      )}
      {!member && !popup && note}
    </>
  )
}

createRoot(document.getElementById('root')!).render(location.pathname === '/overlay' ? <Overlay /> : <Host />)
