import { LayoutDashboard, History, Settings, Menu, X, Scissors } from 'lucide-react'
import { useState } from 'react'
import appIcon from '../assets/app_icon.svg'

export default function Sidebar({ activeView, setActiveView }) {
    const [isCollapsed, setIsCollapsed] = useState(window.innerWidth < 1024)

    const menuItems = [
        { id: 'editor', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'history', label: 'History', icon: History },
        { id: 'settings', label: 'Settings', icon: Settings }
    ]

    return (
        <>
            {/* Mobile Overlay */}
            {!isCollapsed && (
                <div
                    className="fixed inset-0 bg-black/50 z-40 lg:hidden"
                    onClick={() => setIsCollapsed(true)}
                />
            )}

            {/* Sidebar */}
            <aside
                className={`
                    fixed top-0 left-0 h-screen bg-slate-900 border-r border-slate-800 z-50
                    transition-all duration-300 ease-in-out
                    ${isCollapsed ? '-translate-x-full lg:translate-x-0 lg:w-[70px]' : 'w-[260px]'}
                `}
            >
                {/* Header */}
                <div className="h-16 flex items-center justify-between px-4 border-b border-slate-800">
                    {!isCollapsed && (
                        <div className="flex items-center gap-3">
                            <img src={appIcon} className="w-8 h-8 rounded-lg shadow-lg shadow-yellow-500/10 object-cover border border-yellow-500/20" alt="IDClipperOn Logo" />
                            <div>
                                <h1 className="text-sm font-bold text-white">IDClipperOn</h1>
                                <p className="text-[10px] text-slate-400">AI Video Clipper</p>
                            </div>
                        </div>
                    )}
                    <button
                        onClick={() => setIsCollapsed(!isCollapsed)}
                        className="p-2 hover:bg-slate-800 rounded-lg transition-colors text-slate-400 hover:text-white"
                    >
                        {isCollapsed ? <Menu className="w-5 h-5" /> : <X className="w-5 h-5 lg:hidden" />}
                    </button>
                </div>

                {/* Navigation */}
                <nav className="p-3 space-y-1">
                    {menuItems.map((item) => {
                        const Icon = item.icon
                        const isActive = activeView === item.id
                        const isDisabled = false

                        return (
                            <button
                                key={item.id}
                                onClick={() => {
                                    if (!isDisabled) {
                                        setActiveView(item.id)
                                        // Auto-collapse on mobile after selection
                                        if (window.innerWidth < 1024) {
                                            setIsCollapsed(true)
                                        }
                                    }
                                }}
                                disabled={isDisabled}
                                className={`
                                    w-full flex items-center gap-3 px-3 py-3 rounded-xl
                                    transition-all duration-200 group relative
                                    ${isActive
                                        ? 'bg-gradient-to-r from-blue-500 to-indigo-600 text-white shadow-lg shadow-blue-500/20'
                                        : isDisabled
                                            ? 'text-slate-600 cursor-not-allowed'
                                            : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                                    }
                                `}
                            >
                                <Icon className={`w-5 h-5 flex-shrink-0 ${isActive ? 'text-white' : ''}`} />
                                {!isCollapsed && (
                                    <span className="text-sm font-medium truncate">{item.label}</span>
                                )}
                                {isDisabled && !isCollapsed && (
                                    <span className="ml-auto text-[10px] bg-slate-800 px-2 py-0.5 rounded-full">Soon</span>
                                )}

                                {/* Tooltip for collapsed state */}
                                {isCollapsed && (
                                    <div className="absolute left-full ml-2 px-2 py-1 bg-slate-800 text-white text-xs rounded-lg opacity-0 group-hover:opacity-100 pointer-events-none whitespace-nowrap z-50 shadow-lg">
                                        {item.label}
                                    </div>
                                )}
                            </button>
                        )
                    })}
                </nav>

                {/* Footer Info */}
                {!isCollapsed && (
                    <div className="absolute bottom-0 left-0 right-0 p-3 border-t border-slate-800">
                        <div className="bg-slate-800/50 rounded-lg p-2.5">
                            <p className="text-[9px] text-slate-500 uppercase font-bold mb-0.5">Version</p>
                            <p className="text-[10px] text-slate-300">v1.0.0</p>
                        </div>
                    </div>
                )}
            </aside>

            {/* Mobile Menu Button (when collapsed) */}
            {isCollapsed && (
                <button
                    onClick={() => setIsCollapsed(false)}
                    className="fixed top-4 left-4 z-30 lg:hidden p-2 bg-slate-900 border border-slate-800 rounded-lg shadow-lg text-slate-400 hover:text-white"
                >
                    <Menu className="w-5 h-5" />
                </button>
            )}
        </>
    )
}
