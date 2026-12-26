import { useState } from 'react'
import Sidebar from './components/Sidebar'
import InputSection from './components/InputSection'
import ResultSection from './components/ResultSection'
import HistorySection from './components/HistorySection'
import SettingsSection from './components/SettingsSection'
import LicenseSection from './components/LicenseSection'
import { Search, Bell, Scissors } from 'lucide-react'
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

  useEffect(() => {
    checkLicense()
    const onUnauthorized = () => setNeedsToken(true)
    window.addEventListener('idclipperon-unauthorized', onUnauthorized)
    return () => window.removeEventListener('idclipperon-unauthorized', onUnauthorized)
  }, [])

  const checkLicense = async () => {
    try {
      const health = await (await fetch('/api/health')).json()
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
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
        <form onSubmit={submitToken} className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <img src={appIcon} className="w-10 h-10 rounded-lg object-cover border border-yellow-500/20" alt="Logo" />
            <div>
              <h1 className="font-bold text-white">IDClipperOn</h1>
              <p className="text-xs text-slate-400">Masukkan token akses aplikasi</p>
            </div>
          </div>
          <input type="password" value={tokenInput} onChange={(e) => setTokenInput(e.target.value)}
            placeholder="Token akses" autoFocus
            className="w-full bg-slate-800 border border-slate-700 rounded-xl py-3 px-4 text-white placeholder-slate-500 focus:ring-2 focus:ring-blue-500 focus:outline-none" />
          {tokenError && <p className="text-sm text-red-400">{tokenError}</p>}
          <button className="w-full bg-blue-500 hover:bg-blue-600 text-white font-medium py-3 rounded-xl transition-colors">Masuk</button>
          <p className="text-xs text-slate-500">Token disimpan di browser ini saja.</p>
        </form>
      </div>
    )
  }

  if (checkingLicense) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-200">
      {!isLicensed ? (
        <LicenseSection onSuccess={() => setIsLicensed(true)} />
      ) : (
        <>
          <Sidebar activeView={activeView} setActiveView={setActiveView} />

          {/* Main Content Area */}
          <main className="flex-1 lg:ml-[260px] transition-all duration-300 w-full overflow-x-hidden">
            {/* Top Header Bar */}
            <header className="h-16 bg-slate-900/50 border-b border-slate-800 backdrop-blur-sm sticky top-0 z-30 w-full">
              <div className="h-full px-4 md:px-6 flex items-center justify-between gap-4">
                {/* Search Bar - Hidden on very small screens, responsive on others */}
                <div className="flex-1 max-w-md hidden sm:block">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input
                      type="text"
                      placeholder="Search..."
                      className="w-full bg-slate-800/50 border border-slate-700 rounded-lg py-2 pl-10 pr-4 text-sm text-slate-300 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500"
                      disabled
                    />
                  </div>
                </div>

                {/* Logo placeholder for mobile only (when sidebar is hidden) */}
                <div className="flex sm:hidden items-center gap-2">
                  <img src={appIcon} className="w-6 h-6 rounded object-cover border border-yellow-500/20" alt="Logo" />
                  <span className="font-bold text-white text-sm">IDClipperOn</span>
                </div>

                {/* Right Actions */}
                <div className="flex items-center gap-2 md:gap-3">
                  <button className="relative p-2 hover:bg-slate-800 rounded-lg transition-colors text-slate-400 hover:text-white">
                    <Bell className="w-5 h-5" />
                    <span className="absolute top-1 right-1 w-2 h-2 bg-blue-500 rounded-full"></span>
                  </button>
                  <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-lg flex items-center justify-center text-white text-xs font-bold shrink-0">
                    U
                  </div>
                </div>
              </div>
            </header>

            {/* Page Content */}
            <div className="p-4 md:p-6 lg:p-8 pt-2">
              {activeView === 'editor' ? (
                <div className="max-w-6xl mx-auto space-y-6">
                  {/* Page Title */}
                  <div className="mb-6">
                    <h1 className="text-xl md:text-2xl font-bold text-white mb-1">Video Clipper Dashboard</h1>
                    <p className="text-xs md:text-sm text-slate-400">Create viral clips from your videos using AI</p>
                  </div>

                  <InputSection setClips={setClips} setLoading={setLoading} setVideoData={setVideoData} />

                  {loading && (
                    <div className="text-center py-20 animate-pulse">
                      <div className="w-16 h-16 border-4 border-blue-500 border-t-transparent rounded-full mx-auto mb-4 animate-spin"></div>
                      <p className="text-slate-300 font-medium text-lg">
                        {typeof loading === 'string' ? loading : "Processing video... This may take a while."}
                      </p>
                      <p className="text-slate-500 text-sm mt-2">Please do not close this window.</p>
                    </div>
                  )}

                  {clips.length > 0 && !loading && (
                    <ResultSection clips={clips} videoData={videoData} />
                  )}
                </div>
              ) : activeView === 'history' ? (
                <div className="max-w-6xl mx-auto">
                  {/* Page Title */}
                  <div className="mb-6">
                    <h1 className="text-2xl font-bold text-white mb-1">File History</h1>
                    <p className="text-sm text-slate-400">View and manage your generated clips and downloads</p>
                  </div>

                  <HistorySection />
                </div>
              ) : activeView === 'settings' ? (
                <SettingsSection />
              ) : (
                <div className="max-w-6xl mx-auto">
                  <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-12 text-center">
                    <div className="w-16 h-16 bg-slate-800 rounded-full mx-auto mb-4 flex items-center justify-center">
                      <span className="text-3xl">⚙️</span>
                    </div>
                    <h2 className="text-xl font-bold text-white mb-2">Settings</h2>
                    <p className="text-slate-400">Coming soon...</p>
                  </div>
                </div>
              )}
            </div>
          </main>
        </>
      )}
    </div>
  )
}

export default App
