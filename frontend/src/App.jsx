import { useState } from 'react'
import Sidebar from './components/Sidebar'
import InputSection from './components/InputSection'
import ResultSection from './components/ResultSection'
import HistorySection from './components/HistorySection'
import SettingsSection from './components/SettingsSection'
import LicenseSection from './components/LicenseSection'
import { Search, Bell, KeyRound, History as HistoryIcon, BookOpen, ChevronRight, Clapperboard, Timer, Film, X, CircleHelp, Settings as SettingsIcon, LayoutGrid, CheckCircle2, AlertCircle } from 'lucide-react'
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
  const [panel, setPanel] = useState(null) // 'bell' | 'avatar' | 'status' | null
  const [query, setQuery] = useState('')
  const [searchFocus, setSearchFocus] = useState(false)
  const goEditorFocus = () => { setActiveView('editor'); setPanel(null); setTimeout(() => document.getElementById('yt-url')?.focus(), 60) }
  const refreshStatus = () => {
    fetch('/api/health').then((r) => r.json()).then(setHealth).catch(() => {})
    setDlOnline(null)
    fetch('https://dl.appku.qzz.io/health', { signal: AbortSignal.timeout(8000) })
      .then((r) => setDlOnline(r.ok)).catch(() => setDlOnline(false))
  }
  const getNotifications = () => [
    dlOnline === true
      ? { ok: true, text: 'Server download YouTube online, siap ambil video.' }
      : dlOnline === false
        ? { ok: false, text: 'Server download YouTube tidak terjangkau. Upload File tetap bisa dipakai.' }
        : { ok: null, text: 'Memeriksa server download YouTube...' },
    hasGroq
      ? { ok: true, text: 'API key AI sudah terisi, Auto Viral siap jalan.' }
      : { ok: false, text: 'API key AI belum diisi. Auto Viral dan caption butuh key gratis Groq (console.groq.com) atau Gemini (aistudio.google.com).' },
    { ok: true, text: health?.license_required ? 'Lisensi aktif.' : 'Mode beta publik, semua fitur klip terbuka.' },
    { ok: historyItems.length > 0, text: historyItems.length ? `${historyItems.length} klip tersimpan di riwayat browser ini.` : 'Belum ada klip. Bikin klip pertamamu dari tab Dari YouTube.' },
  ]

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
  const _keys = getKeys()
  const hasGroq = Boolean(_keys.groq.length || _keys.gemini.length || _keys.deepseek.length)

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
            <li key={i.id}><button type="button" onClick={() => setActiveView('history')} className="w-full flex items-center gap-2.5 min-w-0 text-left hover:opacity-80">
              <span className="w-8 h-8 rounded-full bg-[#E4EBFD] text-[#5F7FE8] flex items-center justify-center shrink-0"><Film className="w-4 h-4" /></span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-800 truncate">{i.title}</p>
                <p className="text-[10px] text-slate-400">{Math.round((i.end_time || 0) - (i.start_time || 0))} detik · {new Date(i.created).toLocaleDateString('id-ID')}</p>
              </div>
            </button></li>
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
      {statusRow('API key AI', hasGroq, 'Terisi', 'Belum diisi')}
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
          { icon: KeyRound, label: 'Settings API key', sub: hasGroq ? 'Key terisi' : 'Belum diisi', fn: () => setActiveView('settings') },
          { icon: HistoryIcon, label: 'Riwayat klip', sub: `${historyItems.length} klip tersimpan lokal`, fn: () => setActiveView('history') },
          { icon: BookOpen, label: 'Panduan cara pakai', sub: 'Langkah lengkap bikin klip', fn: () => setShowGuide(true) },
        ].map(({ icon: Icon, label, sub, fn }) => (
          <button key={label} type="button" onClick={fn} className="w-full flex items-center gap-3 py-2.5 border-b border-slate-100 last:border-0 text-left group">
            <span className="w-8 h-8 rounded-full bg-[#EEF2FE] text-[#5F7FE8] flex items-center justify-center shrink-0"><Icon className="w-4 h-4" /></span>
            <span className="flex-1 min-w-0"><span className="block text-xs font-bold text-slate-800">{label}</span><span className="block text-[10px] text-slate-400">{sub}</span></span>
            <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-slate-500" />
          </button>
        ))}
      </div>
      <div className="bg-slate-950 rounded-[22px] p-4 text-white overflow-hidden relative">
        <div className="absolute -right-8 -top-8 w-28 h-28 rounded-full bg-[#5F7FE8]/40 blur-2xl" />
        <div className="relative">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Akses saat ini</p>
          <p className="text-xl font-extrabold mt-1">{health?.license_required ? 'Lisensi aktif' : 'Beta publik'}</p>
          <p className="text-xs text-slate-400 leading-relaxed mt-1.5">Semua fitur klip terbuka selama beta. API key AI memakai kuota akunmu sendiri.</p>
          <button type="button" onClick={goEditorFocus} className="mt-3 bg-white text-slate-950 text-xs font-bold rounded-full px-4 py-2 hover:bg-slate-200 transition-colors">Bikin klip sekarang</button>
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
          <Sidebar activeView={activeView} setActiveView={(v) => { setActiveView(v); setPanel(null) }} onHelp={() => setShowGuide(true)} />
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
                  <input type="text" placeholder="Cari klip di riwayat..." value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onFocus={() => setSearchFocus(true)}
                    onBlur={() => setTimeout(() => setSearchFocus(false), 150)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); setActiveView('history') } }}
                    className="w-full bg-white border border-slate-200/80 rounded-full py-2 pl-10 pr-4 text-xs text-slate-600 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#7E9BF3]/50" />
                  {searchFocus && query.trim() && (
                    <div className="absolute left-0 right-0 top-[calc(100%+6px)] bg-white border border-slate-200 rounded-2xl shadow-xl shadow-slate-900/10 p-1.5 z-50 text-left">
                      {historyItems.filter((i) => (i.title || '').toLowerCase().includes(query.trim().toLowerCase())).slice(0, 5).map((i) => (
                        <button key={i.id} type="button" onMouseDown={() => setActiveView('history')}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-[#F2F5FE] text-left">
                          <Film className="w-4 h-4 text-[#5F7FE8] shrink-0" />
                          <span className="min-w-0"><span className="block text-xs font-semibold text-slate-800 truncate">{i.title}</span>
                          <span className="block text-[10px] text-slate-400">{Math.round((i.end_time || 0) - (i.start_time || 0))} detik</span></span>
                        </button>
                      ))}
                      {historyItems.filter((i) => (i.title || '').toLowerCase().includes(query.trim().toLowerCase())).length === 0 && (
                        <p className="text-xs text-slate-400 px-2.5 py-2">Tidak ada klip yang cocok. Enter untuk buka riwayat.</p>
                      )}
                    </div>
                  )}
                </div>
              </div>
              <button type="button" title="Lihat detail status layanan" onClick={() => { setPanel(panel === 'status' ? null : 'status'); refreshStatus() }}
                className={`hidden md:flex items-center gap-1.5 text-[11px] font-bold rounded-full px-3 py-1.5 shrink-0 hover:opacity-80 ${dlOnline ? 'bg-[#DDF0E6] text-emerald-700' : 'bg-slate-200/70 text-slate-500'}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${dlOnline ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                {dlOnline ? 'Downloader online' : dlOnline === false ? 'Downloader offline' : 'Downloader memeriksa'}
              </button>
              <div className="relative shrink-0">
                <button type="button" aria-label="Notifikasi dan status" title="Notifikasi dan status"
                  onClick={() => { setPanel(panel === 'bell' ? null : 'bell'); refreshStatus() }}
                  className="relative w-9 h-9 rounded-full bg-white border border-slate-200/80 flex items-center justify-center text-slate-500 hover:text-slate-800">
                  <Bell className="w-4 h-4" strokeWidth={1.8} />
                  {(!hasGroq || dlOnline === false) && <span className="absolute top-1.5 right-2 w-1.5 h-1.5 bg-red-500 rounded-full" />}
                </button>
                {(panel === 'bell' || panel === 'status') && (
                  <div className="absolute right-0 top-[calc(100%+8px)] w-[320px] max-w-[calc(100vw-24px)] bg-white border border-slate-200 rounded-[20px] shadow-xl shadow-slate-900/10 p-4 z-50">
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-sm font-extrabold text-slate-950">{panel === 'status' ? 'Status layanan' : 'Notifikasi'}</p>
                      <button type="button" aria-label="Tutup" onClick={() => setPanel(null)} className="text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>
                    </div>
                    {panel === 'status' ? (
                      <div>
                        {statusRow('API aplikasi', health?.status === 'ok', 'Online', 'Memeriksa')}
                        {statusRow('Server download YouTube', dlOnline === true, 'Online', dlOnline === null ? 'Memeriksa' : 'Tidak terjangkau')}
                        {statusRow('API key AI', hasGroq, 'Terisi', 'Belum diisi')}
                        {statusRow('Lisensi', isLicensed, health?.license_required ? 'Aktif' : 'Beta publik', 'Belum aktif')}
                        <button type="button" onClick={refreshStatus} className="mt-3 w-full text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-full py-2">Cek ulang status</button>
                      </div>
                    ) : (
                      <ul className="space-y-2.5">
                        {getNotifications().map((n, i) => (
                          <li key={i} className="flex gap-2.5 text-xs leading-relaxed text-slate-600">
                            {n.ok ? <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-px" /> : <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-px" />}
                            <span>{n.text}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {!hasGroq && (
                      <button type="button" onClick={() => { setActiveView('settings'); setPanel(null) }}
                        className="mt-3 w-full text-xs font-semibold bg-slate-950 text-white rounded-full py-2 hover:bg-slate-800">Isi API key di Settings</button>
                    )}
                  </div>
                )}
              </div>
              <div className="relative shrink-0">
                <button type="button" aria-label="Menu profil" title="Menu profil"
                  onClick={() => setPanel(panel === 'avatar' ? null : 'avatar')}
                  className="flex items-center gap-2 hover:opacity-80">
                  <img src={appIcon} alt="" className="w-9 h-9 rounded-full ring-2 ring-white shadow" />
                  <span className="leading-none hidden xl:block text-left">
                    <span className="block text-xs font-bold text-slate-900">Kreator</span>
                    <span className="block text-[10px] text-slate-400 mt-0.5">Beta publik</span>
                  </span>
                </button>
                {panel === 'avatar' && (
                  <div className="absolute right-0 top-[calc(100%+8px)] w-[240px] bg-white border border-slate-200 rounded-[20px] shadow-xl shadow-slate-900/10 p-2 z-50">
                    {[
                      { icon: LayoutGrid, label: 'Dashboard', fn: goEditorFocus },
                      { icon: SettingsIcon, label: 'Settings API key', fn: () => { setActiveView('settings'); setPanel(null) } },
                      { icon: HistoryIcon, label: 'Riwayat klip', fn: () => { setActiveView('history'); setPanel(null) } },
                      { icon: CircleHelp, label: 'Panduan cara pakai', fn: () => { setShowGuide(true); setPanel(null) } },
                    ].map(({ icon: Icon, label, fn }) => (
                      <button key={label} type="button" onClick={fn}
                        className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-[#F2F5FE] text-left text-xs font-semibold text-slate-700">
                        <Icon className="w-4 h-4 text-[#5F7FE8]" /> {label}
                      </button>
                    ))}
                  </div>
                )}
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
                    <InputSection setClips={setClips} setLoading={setLoading} setVideoData={setVideoData} extraCards={<>{historyCard}{statusCard}</>} onNeedKey={() => setActiveView('settings')} />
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
                    <HistorySection query={query} />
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
      {showGuide && (
        <div className="fixed inset-0 z-[60] bg-slate-950/40 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3" onClick={() => setShowGuide(false)}>
          <div className="w-full max-w-[620px] max-h-[88vh] overflow-y-auto bg-white rounded-[24px] p-5 sm:p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-4 mb-1">
              <div>
                <h2 className="text-xl font-extrabold tracking-tight text-slate-950">Panduan cara pakai</h2>
                <p className="text-xs text-slate-400 mt-1">Dari link YouTube sampai klip siap download, semua proses di browser kamu.</p>
              </div>
              <button type="button" aria-label="Tutup panduan" onClick={() => setShowGuide(false)} className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-800 shrink-0"><X className="w-4 h-4" /></button>
            </div>
            <ol className="mt-4 space-y-3.5 text-sm leading-relaxed text-slate-600 list-none">
              {[
                ['Isi API key AI (sekali saja, gratis)', 'Buka console.groq.com, buat API key, lalu tempel di menu Settings dan klik Simpan di Browser. Key hanya tersimpan di browser ini. Kamu bisa menambah banyak key per provider (tombol Tambah key) untuk rotasi otomatis saat satu key kena rate limit; paling efektif bila key dari akun berbeda, karena key dari akun Groq yang sama kemungkinan berbagi kuota organisasi yang sama. Di Settings kamu juga bisa memilih model analisis gratis, default openai/gpt-oss-120b.'],
                ['Ambil video', 'Di tab Dari YouTube, tempel URL video lalu klik Ambil Video dan tunggu unduhan selesai. Atau pakai tab Upload File untuk video dari perangkatmu. Video tidak disimpan di server.'],
                ['Pilih mode klip', 'Auto Viral: AI memilih momen terbaik 30 detik sampai 3 menit. Manual Split: video dipotong rata sebanyak jumlah yang kamu tentukan, bisa tanpa API key bila caption dimatikan.'],
                ['Atur format dan caption', 'Pilih rasio 16:9 atau 9:16 untuk Shorts/Reels/TikTok, nyalakan Auto Captions bila mau teks terbakar di video, atur font, ukuran, warna, posisi, dan watermark bila perlu.'],
                ['Generate dan download', 'Klik Generate Clips dan tunggu proses di browser selesai. Tiap klip bisa diputar, judul dan hashtag-nya bisa disalin, lalu klik Download. Hasil juga tersimpan di menu Riwayat.'],
              ].map(([title, body], i) => (
                <li key={title} className="flex gap-3">
                  <span className="w-7 h-7 rounded-full bg-[#E4EBFD] text-[#3556B8] text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">{i + 1}</span>
                  <span><strong className="text-slate-900">{title}.</strong> {body}</span>
                </li>
              ))}
            </ol>
            <div className="flex flex-col sm:flex-row gap-2 mt-5">
              <button type="button" onClick={() => { setShowGuide(false); goEditorFocus() }} className="flex-1 bg-slate-950 hover:bg-slate-800 text-white text-sm font-bold rounded-full py-3">Mulai bikin klip</button>
              <button type="button" onClick={() => { setShowGuide(false); setActiveView('settings') }} className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold rounded-full py-3">Buka Settings API key</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
