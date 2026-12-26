import { LayoutGrid, History, Settings, CircleHelp } from 'lucide-react'
import appIcon from '../assets/app_icon.svg'

const ITEMS = [
    { id: 'editor', label: 'Dashboard', icon: LayoutGrid },
    { id: 'history', label: 'Riwayat', icon: History },
    { id: 'settings', label: 'Settings', icon: Settings },
]

export default function Sidebar({ activeView, setActiveView, onHelp }) {
    return (
        <>
            {/* Desktop: rail ikon tipis di dalam frame aplikasi */}
            <aside className="hidden lg:flex w-[68px] shrink-0 flex-col items-center py-4 gap-1.5">
                <button type="button" title="Dashboard" aria-label="Dashboard" onClick={() => setActiveView('editor')} className="mb-5">
                    <img src={appIcon} alt="IDClipperOn" className="w-10 h-10 rounded-[12px] shadow-md shadow-blue-300/40" />
                </button>
                {ITEMS.map(({ id, label, icon: Icon }) => (
                    <button key={id} title={label} aria-label={label} onClick={() => setActiveView(id)}
                        className={`w-10 h-10 rounded-full flex items-center justify-center transition-all ${activeView === id ? 'bg-slate-950 text-white shadow-lg shadow-slate-900/25' : 'text-slate-400 hover:text-slate-800 hover:bg-white'}`}>
                        <Icon className="w-[18px] h-[18px]" strokeWidth={1.8} />
                    </button>
                ))}
                <div className="flex-1" />
                <button type="button" title="Panduan cara pakai" aria-label="Panduan cara pakai" onClick={onHelp}
                    className="w-10 h-10 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-800 hover:bg-white transition-all">
                    <CircleHelp className="w-[18px] h-[18px]" strokeWidth={1.8} />
                </button>
                <button type="button" title="Settings" aria-label="Settings" onClick={() => setActiveView('settings')}>
                    <img src={appIcon} alt="" className="w-9 h-9 rounded-full ring-2 ring-white shadow" />
                </button>
            </aside>
            {/* Mobile: bar bawah pill */}
            <nav className="lg:hidden fixed bottom-3 left-1/2 -translate-x-1/2 z-50 flex items-center gap-1 bg-slate-950 rounded-full py-1.5 px-1.5 max-w-[calc(100vw-20px)] shadow-2xl shadow-slate-900/30">
                {ITEMS.map(({ id, label, icon: Icon }) => (
                    <button key={id} aria-label={label} onClick={() => setActiveView(id)}
                        className={`h-10 px-3.5 rounded-full flex items-center gap-1.5 text-xs font-semibold transition-all ${activeView === id ? 'bg-white text-slate-950' : 'text-slate-400'}`}>
                        <Icon className="w-[18px] h-[18px]" strokeWidth={1.8} />
                        {activeView === id && label}
                    </button>
                ))}
                <button aria-label="Panduan cara pakai" onClick={onHelp}
                    className="h-10 px-3.5 rounded-full flex items-center text-slate-400">
                    <CircleHelp className="w-[18px] h-[18px]" strokeWidth={1.8} />
                </button>
            </nav>
        </>
    )
}
