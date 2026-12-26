import { useState } from 'react'
import Sidebar from './components/Sidebar'
import InputSection from './components/InputSection'
import ResultSection from './components/ResultSection'
import HistorySection from './components/HistorySection'
import SettingsSection from './components/SettingsSection'
import LicenseSection from './components/LicenseSection'
import { Search, Bell, KeyRound, History as HistoryIcon, BookOpen, ChevronRight, ShieldCheck, Server, Clapperboard, Timer, Film } from 'lucide-react'
import { listHistory } from './historyStore'
import { getKeys } from './api'
import { useEffect } from 'react'
import appIcon from './assets/app_icon.svg'
import { apiFetch, getToken, setToken } from './api'

function App() {
  const [clips, setClips] = useState([])
  const [loading, setLoading] = useState(false)
  const [videoData, setVideoData] = useState(null)
  const [activeView, setActiveView] = useState('editor')
  const [isLicensed, setIsLicensed] = useState(false)
  const [checkingLicense, setCheckingLicense] = useState(true)
  const [needsToken, setNeedsToken] = useState(false)
  const [tokenInput, setTokenInput] = useState('')
  const [tokenError, setTokenError] = useState('')
  const [health, setHealth] = useState(null)
  const [dlOnline, setDlOnline] = useState(null)
  const [historyItems, setHistoryItems] = useState([])
  const [showGuide, setShowGuide] = useState(false)

  useEffect(() => {
    checkLicense()
    const onUnauthorized = () => setNeedsToken(true)
    window.addEventListener('idclipperon-unauthorized', onUnauthorized)
    return () => window.removeEventListener('idclipperon-unauthorized', onUnauthorized)
  }, [])

  const checkLicense = async () => {
    try {
      const health = await (await fetch('/api/health')).json()
      setHealth(health)
      if (health.auth_required && !getToken()) { setNeedsToken(true); return }
      if (health.license_required) {
        setIsLicensed(localStorage.getItem('idclipperon_licensed') === '1')
      } else {
        setIsLicensed(true)
      }
    } catch (err) {
      console.error("License check failed:", err)
    } finally {
      setCheckingLicense(false)
    }
  }

  useEffect(() => {
    listHistory().then(setHistoryItems).catch(() => setHistoryItems([]))
  }, [activeView, clips])
  useEffect(() => {
    fetch('https://dl.appku.qzz.io/health', { signal: AbortSignal.timeout(8000) })
      .then(r => setDlOnline(r.ok)).catch(() => setDlOnline(false))
  }, [])
  const totalClipSec = Math.round(historyItems.reduce((a, i) => a + Math.max(0, (i.end_time || 0) - (i.start_time || 0)), 0))
  const videosProcessed = Number(localStorage.getItem('idclipperon_videos_processed') || 0)
  const hasGroq = Boolean(getKeys().groq_api_key)

  const submitToken = async (e) => {
    e.preventDefault()
    setToken(tokenInput.trim())
    const resp = await apiFetch('/api/license', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: '' }) })
    if (resp.status !== 401) {
      setNeedsToken(false); setTokenError(''); setCheckingLicense(true); checkLicense()
    } else {
      setToken(''); setTokenError('Token salah. Cek lagi token dari admin server.')
    }
  }

  if (needsToken) {
    return (
      <div className="min-h-screen bg-[#EDF1FA] flex items-center justify-center p-4">
        <form onSubmit={submitToken} className="w-full max-w-sm bg-white border border-slate-200/70 rounded-[24px] p-6 space-y-4">
          <div className="flex items-center gap-3">
            <img src={appIcon} className="w-10 h-10 rounded-lg object-cover border border-yellow-500/20" alt="Logo" />
            <div>
              <h1 className="font-bold text-slate-900">IDClipperOn</h1>
              <p className="text-xs text-slate-400">Masukkan token akses aplikasi</p>
            </div>
          </div>
          <input type="password" value={tokenInput} onChange={(e) => setTokenInput(e.target.value)}
            placeholder="Token akses" autoFocus
            className="w-full bg-slate-100 border border-slate-200 rounded-xl py-3 px-4 text-slate-900 placeholder-slate-400 focus:ring-2 focus:ring-[#7E9BF3] focus:outline-none" />
          {tokenError && <p className="text-sm text-red-500">{tokenError}</p>}
          <button className="w-full bg-[#7E9BF3] hover:bg-[#5F7FE8] text-white font-medium py-3 rounded-xl transition-colors">Masuk</button>
          <p className="text-xs text-slate-500">Token disimpan di browser ini saja.</p>
        </form>
      </div>
    )
  }

  if (checkingLicense) {
    return (
      <div className="min-h-screen bg-[#EDF1FA] flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-[#7E9BF3] border-t-transparent rounded-full animate-spin"></div>
      </div>
    )
  }

  const statBlock = (icon, value, label) => (
    <div className="flex items-center gap-2.5">
      <span className="w-9 h-9 rounded-full border border-slate-200 flex items-center justify-center text-slate-500 shrink-0">{icon}</span>
      <div className="leading-none">
        <p className="text-[10px] text-slate-400 mb-1">{label}</p>
        <p className="text-[26px] font-extrabold tracking-tight text-slate-950 leading-none">{value}</p>
      </div>
    </div>
  )
  const statusRow = (label, ok, okText, badText) => (
    <div className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
      <span className="text-xs text-slate-500">{label}</span>
      <span className={`flex items-center gap-1.5 text-xs font-semibold ${ok ? 'text-emerald-600' : 'text-slate-400'}`}>
        <span className={`w-2 h-2 rounded-full ${ok ? 'bg-emerald-500' : 'bg-slate-300'}`} />
        {ok ? okText : badText}
      </span>
    </div>
  )
  const historyCard = (
    <div className="bg-[#F7F9FD] border border-slate-200/70 rounded-[20px] p-4 min-w-0">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-bold text-slate-900">Riwayat terakhir</h3>
        <button type="button" onClick={() => setActiveView('history')} className="text-[11px] font-semibold text-[#5F7FE8] flex items-center gap-0.5">Lihat semua <ChevronRight className="w-3 h-3" /></button>
      </div>
      {historyItems.length === 0 ? (
        <p className="text-xs text-slate-400 leading-relaxed">Belum ada klip di browser ini. Klip pertamamu akan muncul di sini.</p>
      ) : (
        <ul className="space-y-2.5">
          {historyItems.slice(0, 4).map((i) => (
            <li key={i.id} className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-full bg-[#E4EBFD] text-[#5F7FE8] flex items-center justify-center shrink-0"><Film className="w-4 h-4" /></span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-800 truncate">{i.title}</p>
                <p className="text-[10px] text-slate-400">{Math.round((i.end_time || 0) - (i.start_time || 0))} detik · {new Date(i.created).toLocaleDateString('id-ID')}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
  const statusCard = (
    <div className="bg-[#F7F9FD] border border-slate-200/70 rounded-[20px] p-4 min-w-0">
      <h3 className="text-sm font-bold text-slate-900 mb-1.5">Status layanan</h3>
      {statusRow('API aplikasi', health?.status === 'ok', 'Online', 'Memeriksa')}
      {statusRow('Server download YouTube', dlOnline === true, 'Online', dlOnline === null ? 'Memeriksa' : 'Tidak terjangkau')}
      {statusRow('Groq API key', hasGroq, 'Terisi', 'Belum diisi')}
      {statusRow('Lisensi', isLicensed, health?.license_required ? 'Aktif' : 'Beta publik', 'Belum aktif')}
      {!hasGroq && (
        <button type="button" onClick={() => setActiveView('settings')} className="mt-3 w-full text-xs font-semibold bg-slate-950 text-white rounded-full py-2 hover:bg-slate-800 transition-colors">
          Isi API key di Settings
        </button>
      )}
    </div>
  )
  const rightRail = (
    <aside className="w-full xl:w-[292px] shrink-0 space-y-3">
      <div className="bg-white border border-slate-200/80 rounded-[22px] p-4">
        <div className="flex items-center gap-3">
          <img src={appIcon} alt="IDClipperOn" className="w-12 h-12 rounded-[14px] shadow-md shadow-blue-300/40" />
          <div className="min-w-0">
            <p className="font-extrabold text-slate-950 leading-tight">IDClipperOn</p>
            <p className="text-[11px] text-slate-400">AI Video Clipper · v{health?.version || '1.0.0'}</p>
          </div>
          <span className="ml-auto text-[10px] font-bold bg-[#DDF0E6] text-emerald-700 rounded-full px-2 py-1">BETA</span>
        </div>
        <p className="text-xs text-slate-500 leading-relaxed mt-3">Video diproses di browser kamu. Dari YouTube diteruskan tanpa disimpan di server.</p>
        <div className="grid grid-cols-3 gap-2 mt-3 text-center">
          <div className="bg-[#F7F9FD] rounded-xl py-2"><p className="text-sm font-extrabold text-slate-950">{historyItems.length}</p><p className="text-[9px] text-slate-400">Klip</p></div>
          <div className="bg-[#F7F9FD] rounded-xl py-2"><p className="text-sm font-extrabold text-slate-950">{totalClipSec}s</p><p className="text-[9px] text-slate-400">Durasi klip</p></div>
          <div className="bg-[#F7F9FD] rounded-xl py-2"><p className="text-sm font-extrabold text-slate-950">{videosProcessed}</p><p className="text-[9px] text-slate-400">Video</p></div>
        </div>
      </div>
      <div className="bg-white border border-slate-200/80 rounded-[22px] p-4">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">Pintasan</p>
        {[
          { icon: KeyRound, label: 'Settings API key', sub: hasGroq ? 'Groq terisi' : 'Belum diisi', fn: () => setActiveView('settings') },
          { icon: HistoryIcon, label: 'Riwayat klip', sub: `${historyItems.length} klip tersimpan lokal`, fn: () => setActiveView('history') },
          { icon: BookOpen, label: 'Panduan singkat', sub: '3 langkah bikin klip', fn: () => setShowGuide(!showGuide) },
        ].map(({ icon: Icon, label, sub, fn }) => (
          <button key={label} type="button" onClick={fn} className="w-full flex items-center gap-3 py-2.5 border-b border-slate-100 last:border-0 text-left group">
            <span className="w-8 h-8 rounded-full bg-[#EEF2FE] text-[#5F7FE8] flex items-center justify-center shrink-0"><Icon className="w-4 h-4" /></span>
            <span className="flex-1 min-w-0"><span className="block text-xs font-bold text-slate-800">{label}</span><span className="block text-[10px] text-slate-400">{sub}</span></span>
            <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-slate-500" />
          </button>
        ))}
        {showGuide && (
          <ol className="text-xs text-slate-500 leading-relaxed list-decimal ml-4 mt-2 space-y-1">
            <li>Tempel URL YouTube atau upload file video.</li>
            <li>Pilih Auto Viral atau Manual Split, atur caption.</li>
            <li>Klik Generate Clips, lalu download hasilnya.</li>
          </ol>
        )}
      </div>
      <div className="bg-slate-950 rounded-[22px] p-4 text-white overflow-hidden relative">
        <div className="absolute -right-8 -top-8 w-28 h-28 rounded-full bg-[#5F7FE8]/40 blur-2xl" />
        <div className="relative">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Akses saat ini</p>
          <p className="text-xl font-extrabold mt-1">{health?.license_required ? 'Lisensi aktif' : 'Beta publik'}</p>
          <p className="text-xs text-slate-400 leading-relaxed mt-1.5">Semua fitur klip terbuka selama beta. API key AI memakai kuota akunmu sendiri.</p>
          <button type="button" onClick={() => setActiveView('editor')} className="mt-3 bg-white text-slate-950 text-xs font-bold rounded-full px-4 py-2 hover:bg-slate-200 transition-colors">Bikin klip sekarang</button>
        </div>
      </div>
    </aside>
  )

  return (
    <div className="min-h-screen bg-[linear-gradient(135deg,#DCE4F2,#E9EDF5_45%,#D8E2F0)] text-slate-700 p-2 sm:p-3 lg:p-4">
      {!isLicensed ? (
        <LicenseSection onSuccess={() => setIsLicensed(true)} />
      ) : (
        <div className="mx-auto max-w-[1560px] min-h-[calc(100vh-16px)] lg:min-h-[calc(100vh-32px)] bg-[#F3F5FA] border border-white/80 rounded-[26px] lg:rounded-[30px] shadow-[0_24px_70px_rgba(80,105,170,0.22)] flex overflow-hidden">
          <Sidebar activeView={activeView} setActiveView={setActiveView} />
          <div className="flex-1 min-w-0 flex flex-col">
            {/* Top bar menyatu dengan frame */}
            <header className="h-[58px] shrink-0 flex items-center gap-3 px-3 sm:px-5">
              <div className="flex lg:hidden items-center gap-2 shrink-0">
                <img src={appIcon} className="w-8 h-8 rounded-[9px]" alt="IDClipperOn" />
                <span className="font-extrabold text-slate-950 text-sm hidden sm:block">IDClipperOn</span>
              </div>
              <span className="hidden lg:block text-xs font-semibold text-slate-400">IDClipperOn</span>
              <div className="flex-1 flex justify-center min-w-0">
                <div className="relative w-full max-w-[420px]">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input type="text" placeholder="Cari klip di riwayat..." disabled
                    className="w-full bg-white border border-slate-200/80 rounded-full py-2 pl-10 pr-4 text-xs text-slate-600 placeholder-slate-400 focus:outline-none" />
                </div>
              </div>
              <span className={`hidden md:flex items-center gap-1.5 text-[11px] font-bold rounded-full px-3 py-1.5 shrink-0 ${dlOnline ? 'bg-[#DDF0E6] text-emerald-700' : 'bg-slate-200/70 text-slate-500'}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${dlOnline ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                {dlOnline ? 'Downloader online' : 'Downloader memeriksa'}
              </span>
              <button type="button" aria-label="Notifikasi" className="relative w-9 h-9 rounded-full bg-white border border-slate-200/80 flex items-center justify-center text-slate-500 shrink-0">
                <Bell className="w-4 h-4" strokeWidth={1.8} />
                <span className="absolute top-1.5 right-2 w-1.5 h-1.5 bg-[#5F7FE8] rounded-full" />
              </button>
              <div className="hidden sm:flex items-center gap-2 shrink-0">
                <img src={appIcon} alt="" className="w-9 h-9 rounded-full ring-2 ring-white shadow" />
                <div className="leading-none hidden xl:block">
                  <p className="text-xs font-bold text-slate-900">Kreator</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">Beta publik</p>
                </div>
              </div>
            </header>

            {/* Isi: panel utama inset + rail kanan */}
            <div className="flex-1 min-h-0 px-2.5 sm:px-4 pb-24 lg:pb-4 flex flex-col xl:flex-row gap-3 items-start">
              <main className="flex-1 min-w-0 w-full bg-white border border-slate-200/70 rounded-[24px] shadow-[0_8px_30px_rgba(100,125,200,0.07)] p-4 sm:p-5 lg:p-6">
                {activeView === 'editor' ? (
                  <>
                    <div className="flex flex-wrap items-end gap-x-8 gap-y-4 mb-4">
                      <div className="min-w-[220px]">
                        <h1 className="text-[30px] lg:text-[36px] font-extrabold tracking-tight text-slate-950 leading-none">Halo, siap bikin klip?</h1>
                        <p className="text-xs text-slate-400 mt-2">Ambil dari YouTube atau upload, AI pilihkan momen terbaiknya.</p>
                      </div>
                      <div className="flex flex-wrap gap-x-7 gap-y-3 ml-auto">
                        {statBlock(<Clapperboard className="w-4 h-4" strokeWidth={1.8} />, historyItems.length, 'Klip dibuat')}
                        {statBlock(<Timer className="w-4 h-4" strokeWidth={1.8} />, `${totalClipSec}s`, 'Total durasi klip')}
                        {statBlock(<Film className="w-4 h-4" strokeWidth={1.8} />, videosProcessed, 'Video diproses')}
                      </div>
                    </div>
                    <InputSection setClips={setClips} setLoading={setLoading} setVideoData={setVideoData} extraCards={<>{historyCard}{statusCard}</>} />
                    {loading && (
                      <div className="text-center py-14 animate-pulse">
                        <div className="w-14 h-14 border-4 border-[#7E9BF3] border-t-transparent rounded-full mx-auto mb-4 animate-spin" />
                        <p className="text-slate-600 font-medium">{typeof loading === 'string' ? loading : 'Processing video...'}</p>
                        <p className="text-slate-400 text-xs mt-1.5">Jangan tutup jendela ini.</p>
                      </div>
                    )}
                    {clips.length > 0 && !loading && <ResultSection clips={clips} videoData={videoData} />}
                  </>
                ) : activeView === 'history' ? (
                  <>
                    <h1 className="text-[28px] font-extrabold tracking-tight text-slate-950">Riwayat Klip</h1>
                    <p className="text-xs text-slate-400 mt-1.5 mb-5">Klip yang pernah kamu buat di perangkat ini.</p>
                    <HistorySection />
                  </>
                ) : (
                  <SettingsSection />
                )}
              </main>
              {rightRail}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
