import { Copy, Download, Check, Play, Hash, FileText, RefreshCw, Captions } from 'lucide-react'
import { apiFetch, fileUrl, getKeys } from '../api'
import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'

export default function ResultSection({ clips, videoData }) {
    if (!clips) return null

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
        >
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-slate-200/70">
                <div>
                    <h2 className="text-xl md:text-2xl font-bold text-slate-900">Generated Clips</h2>
                    <p className="text-xs md:text-sm text-slate-400 mt-1">{clips.length} clips ready to download</p>
                </div>
                {videoData?.title && (
                    <div className="hidden md:block max-w-md text-right">
                        <p className="text-[10px] text-slate-500 uppercase font-bold mb-1">Source Video</p>
                        <p className="text-sm text-slate-600 truncate">{videoData.title}</p>
                    </div>
                )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {clips.map((clip, idx) => (
                    <ClipCard key={idx} clip={clip} index={idx} />
                ))}
            </div>
        </motion.div>
    )
}

function ClipCard({ clip, index }) {
    const [title, setTitle] = useState(clip.title)
    const [description, setDescription] = useState(clip.description)
    const [hashtags, setHashtags] = useState(clip.hashtags || [])
    const [copied, setCopied] = useState(false)
    const [copiedTrans, setCopiedTrans] = useState(false)
    const [copiedTags, setCopiedTags] = useState(false)
    const [showTranscript, setShowTranscript] = useState(false)
    const [isRefreshing, setIsRefreshing] = useState(false)
    const [burnState, setBurnState] = useState(null) // null | {pct} | 'done'
    const [browserBurn, setBrowserBurn] = useState(null)
    useEffect(() => { import('../captionBurn').then(m => m.supportsBrowserCaptionBurn()).then(setBrowserBurn).catch(() => setBrowserBurn(false)) }, [])
    const captionStyle = (() => { try { return JSON.parse(localStorage.getItem('idclipperon_caption_style') || '{}') } catch { return {} } })()

    const downloadBlob = (blob, name) => {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob); a.download = name; a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 5000)
    }
    const handleBurnBrowser = async () => {
        if (!clip.segments?.length) { alert('Klip ini tidak punya data caption. Proses ulang dengan Groq API Key.'); return }
        setBurnState({ pct: 0 })
        try {
            const blob = clip.blob
            const { burnCaptionsInBrowser } = await import('../captionBurn')
            const out = await burnCaptionsInBrowser({
                blob, segments: clip.segments, style: captionStyle,
                onProgress: (pct) => setBurnState({ pct }),
            })
            downloadBlob(out, clip.file_path.replace(/\.mp4$/i, '') + '_captioned.mp4')
            setBurnState('done')
        } catch (err) {
            console.error(err)
            alert(`Bakar caption di browser gagal: ${err.message}. Coba fallback server.`)
            setBurnState(null)
        }
    }

    const handleRegenerate = async () => {
        if (!clip.transcript) {
            alert("No transcript available for this clip.")
            return
        }
        setIsRefreshing(true)
        try {
            const resp = await apiFetch('/api/analyze', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ mode: 'metadata', transcript: clip.transcript, ...getKeys() })
            })
            if (resp.ok) {
                const data = (await resp.json()).result
                setTitle(data.title)
                setDescription(data.description)
                setHashtags((data.hashtags || []).map((t) => t.lstrip ? t : String(t).replace(/^#/, '')))
            } else {
                alert("Failed to regenerate metadata using AI")
            }
        } catch (err) {
            console.error("Regeneration error:", err)
            alert("Error connecting to server")
        } finally {
            setIsRefreshing(false)
        }
    }

    const copyMetadata = () => {
        const tags = hashtags.length > 0 ? `\n\n${hashtags.map(t => `#${t}`).join(' ')}` : ''
        const text = `${title}\n\n${description}${tags}`
        navigator.clipboard.writeText(text)
        setCopied(true)
        setTimeout(() => setCopied(false), 2000)
    }

    const copyTranscript = () => {
        navigator.clipboard.writeText(clip.transcript)
        setCopiedTrans(true)
        setTimeout(() => setCopiedTrans(false), 2000)
    }

    const copyHashtags = () => {
        const tags = hashtags.map(t => `#${t}`).join(' ')
        navigator.clipboard.writeText(tags)
        setCopiedTags(true)
        setTimeout(() => setCopiedTags(false), 2000)
    }

    return (
        <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: index * 0.1 }}
            className="bg-white border border-slate-200/70 rounded-[24px] overflow-hidden hover:border-slate-200 transition-all group"
        >
            {/* Video Preview */}
            <div className="relative aspect-video bg-[#EDF1FA] group">
                <video
                    src={clip.blobUrl}
                    controls
                    className="w-full h-full object-cover"
                />
                <div className="absolute top-3 right-3 flex gap-2">
                    <span className="px-3 py-1.5 bg-black/70 backdrop-blur-sm rounded-lg text-xs font-bold text-white">
                        {Math.round(clip.end_time - clip.start_time)}s
                    </span>
                    {clip.virality_score && (
                        <span className="px-3 py-1.5 bg-green-500/90 backdrop-blur-sm rounded-lg text-xs font-bold text-slate-900 flex items-center gap-1">
                            ⚡ {clip.virality_score}
                        </span>
                    )}
                </div>
            </div>

            {/* Content */}
            <div className="p-5 space-y-4">
                {/* Title & Description with AI Regenerate Button */}
                <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                        <h3 className="font-bold text-lg text-slate-900 mb-1 line-clamp-2">{title}</h3>
                        <p className="text-slate-400 text-sm line-clamp-2">{description}</p>
                    </div>
                    <button
                        onClick={handleRegenerate}
                        disabled={isRefreshing}
                        className="p-2.5 bg-[#E4EBFD] hover:bg-[#4E6FE0]/20 text-[#5F7FE8] disabled:text-slate-500 disabled:bg-slate-100 border border-blue-100 disabled:border-slate-200/70 rounded-xl transition-all flex-shrink-0"
                        title="Auto Regenerate Metadata (Title, Desc & Tags) via AI"
                    >
                        <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                    </button>
                </div>

                {/* Hashtags */}
                {hashtags && hashtags.length > 0 && (
                    <div className="bg-[#F2F5FE] border border-blue-100 rounded-xl p-3">
                        <div className="flex justify-between items-center mb-2">
                            <div className="flex items-center gap-2">
                                <Hash className="w-3.5 h-3.5 text-[#5F7FE8]" />
                                <span className="text-xs font-bold text-[#5F7FE8] uppercase">Hashtags</span>
                            </div>
                            <button
                                onClick={copyHashtags}
                                className="text-xs text-[#5F7FE8] hover:text-blue-300 flex items-center gap-1 transition-colors"
                            >
                                {copiedTags ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                                {copiedTags ? 'Copied' : 'Copy'}
                            </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {hashtags.map((tag, i) => (
                                <span key={i} className="text-xs text-blue-300 bg-[#E4EBFD] px-2 py-1 rounded-md">
                                    #{tag}
                                </span>
                            ))}
                        </div>
                    </div>
                )}

                {/* Transcript (Collapsible) */}
                {clip.transcript && (
                    <div className="bg-slate-50 border border-slate-200/50 rounded-xl overflow-hidden">
                        <button
                            onClick={() => setShowTranscript(!showTranscript)}
                            className="w-full flex items-center justify-between p-3 hover:bg-slate-100 transition-colors"
                        >
                            <div className="flex items-center gap-2">
                                <FileText className="w-3.5 h-3.5 text-slate-400" />
                                <span className="text-xs font-bold text-slate-400 uppercase">Transcript</span>
                            </div>
                            <div className="flex items-center gap-2">
                                {showTranscript && (
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation()
                                            copyTranscript()
                                        }}
                                        className="text-xs text-[#5F7FE8] hover:text-blue-300 flex items-center gap-1"
                                    >
                                        {copiedTrans ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                                    </button>
                                )}
                                <span className="text-slate-500 text-xs">
                                    {showTranscript ? '▼' : '▶'}
                                </span>
                            </div>
                        </button>
                        {showTranscript && (
                            <div className="px-3 pb-3">
                                <p className="text-slate-600 text-xs italic leading-relaxed">
                                    "{clip.transcript}"
                                </p>
                            </div>
                        )}
                    </div>
                )}

                {/* Actions */}
                <div className="flex flex-col sm:flex-row gap-2 pt-2">
                    <button
                        onClick={copyMetadata}
                        className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-slate-100 hover:bg-slate-200 rounded-xl text-sm font-medium transition-colors text-slate-900"
                    >
                        {copied ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4" />}
                        {copied ? 'Copied' : 'Copy Meta'}
                    </button>
                    {clip.segments?.length > 0 && !clip.burned && captionStyle.enabled !== false && (
                        browserBurn ? (
                            <button onClick={handleBurnBrowser} disabled={burnState && burnState !== 'done'}
                                className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-200 rounded-xl text-sm font-medium transition-colors text-slate-900">
                                <Captions className="w-4 h-4" />
                                {burnState === 'done' ? 'Caption Selesai' : burnState ? `Membakar ${burnState.pct}%` : 'Bakar Caption (Browser)'}
                            </button>
                        ) : browserBurn === false ? (
                            <button onClick={handleBurnServer} disabled={burnState && burnState !== 'done'}
                                title="Browser ini tidak mendukung WebCodecs. Fallback server: antre 1 job, lebih lambat."
                                className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-amber-600 hover:bg-amber-500 disabled:bg-slate-200 rounded-xl text-sm font-medium transition-colors text-slate-900">
                                <Captions className="w-4 h-4" />
                                {burnState === 'done' ? 'Caption Selesai' : burnState ? 'Server memproses...' : 'Bakar Caption (Server, antre)'}
                            </button>
                        ) : null
                    )}
                    <a
                        href={clip.blobUrl} download={clip.file_path}
                        download
                        target="_blank"
                        className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-gradient-to-r from-[#7E9BF3] to-[#5F7FE8] hover:from-[#6B8AF0] hover:to-[#4E6FE0] rounded-xl text-sm font-medium transition-all text-white shadow-lg shadow-blue-200/60"
                    >
                        <Download className="w-4 h-4" />
                        Download
                    </a>
                </div>
            </div>
        </motion.div>
    )
}
