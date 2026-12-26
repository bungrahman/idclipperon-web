import { useState } from 'react'
import { apiFetch } from '../api'
import { Key, ShieldCheck, Lock, ArrowRight, Loader2, Globe, HelpCircle } from 'lucide-react'
import { motion } from 'framer-motion'
import appIcon from '../assets/app_icon.svg'

export default function LicenseSection({ onSuccess }) {
    const [key, setKey] = useState('')
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')

    const handleActivate = async (e) => {
        e.preventDefault()
        if (!key.trim()) return

        setLoading(true)
        setError('')

        try {
            const resp = await apiFetch('/api/license', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ key: key.trim() })
            })

            const data = await resp.json()

            if (resp.ok && data.valid) {
                localStorage.setItem('idclipperon_licensed', '1')
                onSuccess()
            } else {
                setError(data.error || 'Aktivasi gagal. Cek license key kamu.')
            }
        } catch (err) {
            setError('Could not connect to activation server.')
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="min-h-screen w-full flex items-center justify-center p-4 bg-[#EDF1FA] relative overflow-hidden">
            {/* Animated Background Elements */}
            <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-[#5F7FE8]/10 blur-[120px] rounded-full animate-pulse"></div>
            <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-indigo-600/10 blur-[120px] rounded-full animate-pulse" style={{ animationDelay: '1s' }}></div>

            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="w-full max-w-md relative z-10"
            >
                {/* Logo / Icon Area */}
                <div className="text-center mb-8">
                    <motion.img
                        initial={{ scale: 0.5, rotate: -5 }}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={{ type: 'spring', stiffness: 200, damping: 15 }}
                        src={appIcon}
                        className="w-20 h-20 rounded-[24px] mx-auto mb-6 shadow-2xl shadow-yellow-500/20 object-cover border border-yellow-500/20"
                        alt="IDClipperOn Logo"
                    />
                    <h1 className="text-3xl font-bold text-slate-900 mb-2">IDClipperOn</h1>
                    <p className="text-slate-400">Unlock your AI Video Content Suite</p>
                </div>

                {/* Activation Card */}
                <div className="bg-white border border-slate-200/70 backdrop-blur-xl rounded-3xl p-8 shadow-2xl">
                    <div className="flex items-center gap-3 mb-6 text-[#5F7FE8]">
                        <ShieldCheck className="w-5 h-5" />
                        <span className="text-sm font-bold uppercase tracking-wider">License Activation</span>
                    </div>

                    <form onSubmit={handleActivate} className="space-y-6">
                        <div>
                            <label className="block text-xs font-bold text-slate-500 uppercase mb-2 ml-1">
                                License Key
                            </label>
                            <div className="relative">
                                <Key className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500" />
                                <input
                                    type="text"
                                    value={key}
                                    onChange={(e) => setKey(e.target.value)}
                                    placeholder="XXXX-XXXX-XXXX-XXXX"
                                    className="w-full bg-slate-100 border border-slate-200 rounded-[24px] py-4 pl-12 pr-4 text-slate-900 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-[#7E9BF3]/50 focus:border-[#7E9BF3] transition-all font-mono"
                                    required
                                />
                            </div>
                            {error && (
                                <motion.p
                                    initial={{ opacity: 0, height: 0 }}
                                    animate={{ opacity: 1, height: 'auto' }}
                                    className="text-red-500 text-xs mt-3 ml-1 flex items-center gap-1"
                                >
                                    <span>⚠️</span> {error}
                                </motion.p>
                            )}
                        </div>

                        <button
                            type="submit"
                            disabled={loading || !key.trim()}
                            className="w-full bg-gradient-to-r from-[#7E9BF3] to-[#5F7FE8] hover:from-[#6B8AF0] hover:to-[#4E6FE0] disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 text-white font-bold py-4 rounded-[24px] transition-all shadow-lg shadow-blue-500/10 flex items-center justify-center gap-2 group"
                        >
                            {loading ? (
                                <Loader2 className="w-5 h-5 animate-spin" />
                            ) : (
                                <>
                                    Activate IDClipperOn
                                    <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                                </>
                            )}
                        </button>
                    </form>

                    <div className="mt-8 pt-6 border-t border-slate-200/70 flex flex-col gap-4">
                        <a
                            href="https://appku.qzz.io/"
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-3 text-slate-400 hover:text-slate-900 transition-colors text-sm"
                        >
                            <div className="p-2 bg-slate-100 rounded-lg">
                                <Globe className="w-4 h-4" />
                            </div>
                            <span>Don't have a license? Buy at appku.qzz.io</span>
                        </a>
                        <div className="flex items-center gap-3 text-slate-500 text-sm">
                            <div className="p-2 bg-slate-100 rounded-lg font-mono text-[10px]">
                                <HelpCircle className="w-4 h-4" />
                            </div>
                            <span>Support: help@appku.qzz.io</span>
                        </div>
                    </div>
                </div>

                {/* Footer Info */}
                <p className="text-center text-slate-600 text-xs mt-8">
                    &copy; 2025 IDClipperOn. All rights reserved. <br />
                    Machine ID: {window.machine_id || 'System-Linked'}
                </p>
            </motion.div>
        </div>
    )
}
