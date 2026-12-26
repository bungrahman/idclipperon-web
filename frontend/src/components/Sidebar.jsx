import { LayoutDashboard, History, Settings, Clapperboard } from 'lucide-react'
import appIcon from '../assets/app_icon.svg'

const ITEMS = [
    { id: 'editor', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'history', label: 'Riwayat', icon: History },
    { id: 'settings', label: 'Settings', icon: Settings },
]

export default function Sidebar({ activeView, setActiveView }) {
    return (
        <>
            {/* Desktop: pill hitam vertikal ikon-saja */}
            <aside className="hidden lg:flex fixed left-5 top-1/2 -translate-y-1/2 z-50 flex-col items-center gap-2 bg-slate-950 rounded-full py-4 px-2.5 shadow-2xl shadow-slate-900/25">
                <img src={appIcon} alt="IDClipperOn" className="w-11 h-11 rounded-full mb-2" />
                {ITEMS.map(({ id, label, icon: Icon }) => (
                    <button key={id} title={label} aria-label={label} onClick={() => setActiveView(id)}
                        className={`w-11 h-11 rounded-full flex items-center justify-center transition-all ${activeView === id ? 'bg-[#7E9BF3] text-white shadow-lg shadow-blue-500/40' : 'text-slate-400 hover:text-white hover:bg-white/10'}`}>
                        <Icon className="w-5 h-5" />
                    </button>
                ))}
                <div className="w-8 border-t border-white/10 my-2" />
                <span className="text-slate-500" title="IDClipperOn v1.0.0"><Clapperboard className="w-5 h-5" /></span>
            </aside>
            {/* Mobile: bar bawah pill ringkas */}
            <nav className="lg:hidden fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-1 bg-slate-950 rounded-full py-2 px-2 max-w-[calc(100vw-24px)] shadow-2xl shadow-slate-900/30">
                {ITEMS.map(({ id, label, icon: Icon }) => (
                    <button key={id} aria-label={label} onClick={() => setActiveView(id)}
                        className={`h-10 px-3 rounded-full flex items-center gap-1.5 text-xs font-semibold transition-all ${activeView === id ? 'bg-[#7E9BF3] text-white' : 'text-slate-400'}`}>
                        <Icon className="w-4.5 h-4.5 w-[18px] h-[18px]" />
                        {activeView === id && label}
                    </button>
                ))}
            </nav>
        </>
    )
}
