import { useState } from 'react'
import { apiFetch, getKeys } from '../api'
import { saveClipToHistory } from '../historyStore'
import { Video, Wand2, Settings2, Upload, FileVideo, Music, Image as ImageIcon, Type, Palette } from 'lucide-react'

export default function InputSection({ setClips, setLoading, setVideoData }) {
    const [file, setFile] = useState(null)
    const [mode, setMode] = useState('viral') // 'viral' or 'manual'
    const [manualCount, setManualCount] = useState(3)
    const [burnCaptions, setBurnCaptions] = useState(true)
    const [aspectRatio, setAspectRatio] = useState('16:9')
    const [useBorder, setUseBorder] = useState(false)
    const [watermarkText, setWatermarkText] = useState('')
    const [watermarkPos, setWatermarkPos] = useState('top_right')
    const [captionFont, setCaptionFont] = useState('Arial')
    const [captionSize, setCaptionSize] = useState(24)
    const [captionColor, setCaptionColor] = useState('#ffffff')
    const [captionOutline, setCaptionOutline] = useState('#000000')
    const [captionPosition, setCaptionPosition] = useState('bottom')

    const handleSubmit = async (e) => {
        e.preventDefault()
        if (!file) return
        const keys = getKeys()
        if ((mode === 'viral' || burnCaptions) && !keys.groq_api_key) {
            alert('Butuh Groq API Key buat transkripsi/caption. Isi dulu di menu Settings (gratis), atau matikan caption dan pakai Mode Manual.')
            return
        }
        const style = { enabled: burnCaptions, font: captionFont, size: Number(captionSize),
                        color: captionColor, outline: captionOutline, position: captionPosition }
        localStorage.setItem('idclipperon_caption_style', JSON.stringify(style))
        setClips([]); setVideoData(null)
        try {
            const media = await import('../mediaBrowser')
            setLoading('Membaca video...')
            const info = await media.getMediaInfo(file)
            if (info.duration > 60 * 60) throw new Error('Video lebih dari 60 menit. Potong dulu jadi lebih pendek.')
            setVideoData({ title: file.name, duration: info.duration })

            let fullText = '', allSegments = []
            if (keys.groq_api_key && (mode === 'viral' || burnCaptions)) {
                setLoading('Mengekstrak audio di browser...')
                const chunks = await media.extractAudioChunks(file, info.duration,
                    (pct) => setLoading(`Mengekstrak audio... ${pct}%`))
                for (let i = 0; i < chunks.length; i++) {
                    setLoading(`Transkripsi chunk ${i + 1}/${chunks.length} (Groq Whisper)...`)
                    const resp = await apiFetch('/api/transcribe', {
                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ audioBase64: await media.blobToBase64(chunks[i].blob),
                                               groq_api_key: keys.groq_api_key }),
                    })
                    const data = await resp.json()
                    if (!resp.ok) throw new Error(data.error || 'Transkripsi gagal')
                    fullText += (fullText ? ' ' : '') + data.text
                    allSegments.push(...data.segments.map((seg) => ({
                        start: seg.start + chunks[i].start, end: seg.end + chunks[i].start, text: seg.text })))
                }
            }

            let plan = []
            if (mode === 'viral') {
                setLoading('AI menganalisis momen viral...')
                const resp = await apiFetch('/api/analyze', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ mode: 'viral', transcript: fullText,
                                           duration: info.duration, ...keys }),
                })
                const data = await resp.json()
                if (!resp.ok) throw new Error(data.error || 'Analisis gagal')
                plan = Array.isArray(data.result) ? data.result : []
                if (!plan.length) throw new Error('AI tidak menemukan klip. Coba Mode Manual.')
            } else {
                const n = Math.max(1, Math.min(Number(manualCount) || 1, 20))
                const segDur = info.duration / n
                for (let i = 0; i < n; i++) {
                    const start = i * segDur, end = (i + 1) * segDur
                    const segText = allSegments.filter((sg) => sg.start < end && sg.end > start)
                                               .map((sg) => sg.text).join(' ').trim()
                    let meta = { title: `Bagian ${i + 1}`, description: 'Potongan manual', hashtags: [] }
                    if (segText && (keys.groq_api_key || keys.google_api_key)) {
                        try {
                            const resp = await apiFetch('/api/analyze', {
                                method: 'POST', headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ mode: 'metadata', transcript: segText, ...keys }),
                            })
                            const data = await resp.json()
                            if (resp.ok && data.result?.title) meta = data.result
                        } catch { /* metadata opsional */ }
                    }
                    plan.push({ start_time: start, end_time: end, ...meta, virality_score: 0 })
                }
            }

            const generated = []
            for (let i = 0; i < plan.length; i++) {
                const clip = plan[i]
                const start = Math.max(0, Number(clip.start_time) || 0)
                const end = Math.min(info.duration, Number(clip.end_time) || info.duration)
                if (end <= start) continue
                const relSegments = allSegments
                    .filter((sg) => sg.start < end && sg.end > start)
                    .map((sg) => ({ start: Math.max(0, sg.start - start), end: sg.end - start, text: sg.text }))
                setLoading(`Memotong klip ${i + 1}/${plan.length} di browser...`)
                const blob = await media.cutClipInBrowser({
                    file, start, end, segments: relSegments, style,
                    burnCaptions, aspectRatio, useBorder, watermarkText,
                    onProgress: (pct) => setLoading(`Klip ${i + 1}/${plan.length}: ${pct}%`),
                })
                const name = `clip_${Math.round(start)}-${Math.round(end)}.mp4`
                const entry = { ...clip, start_time: start, end_time: end,
                                transcript: relSegments.map((sg) => sg.text).join(' ').trim(),
                                segments: relSegments, file_path: name,
                                blob, blobUrl: URL.createObjectURL(blob),
                                burned: burnCaptions }
                generated.push(entry)
                saveClipToHistory(entry).catch(() => {})
            }
            if (!generated.length) throw new Error('Tidak ada klip yang berhasil dibuat.')
            setClips(generated)
            setLoading(false)
        } catch (err) {
            console.error(err)
            alert(err.message || 'Gagal memproses video.')
            setLoading(false)
        }
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            {/* Input Source Card */}
            <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-4 md:p-6 backdrop-blur-sm">
                <div className="flex items-center gap-2 mb-4">
                    <FileVideo className="w-5 h-5 text-blue-400" />
                    <h3 className="text-lg font-semibold text-white">Video Source</h3>
                </div>

                    <div>
                        <label className="block text-slate-300 text-sm font-medium mb-2">Select Video File</label>
                        <div className="border-2 border-dashed border-slate-700 rounded-xl p-8 text-center hover:border-blue-500/50 transition-colors bg-slate-800/30">
                            <input
                                type="file"
                                accept="video/*"
                                onChange={(e) => setFile(e.target.files[0])}
                                className="hidden"
                                id="fileInput"
                            />
                            <label htmlFor="fileInput" className="cursor-pointer flex flex-col items-center">
                                <Upload className="w-12 h-12 text-slate-500 mb-3" />
                                <span className="text-white font-medium mb-1">{file ? file.name : "Click to upload video"}</span>
                                <span className="text-slate-500 text-xs">MP4/MOV/WebM, maks 60 menit. Semua proses di perangkat kamu.</span>
                            </label>
                        </div>
                    </div>
                    <p className="text-xs text-slate-500 mt-3">Video diproses di browser kamu, tidak di-upload ke server. Tempel URL YouTube/TikTok belum tersedia di versi ini.</p>
            </div>

            {/* Mode Selection Card */}
            <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-4 md:p-6 backdrop-blur-sm">
                <div className="flex items-center gap-2 mb-4">
                    <Wand2 className="w-5 h-5 text-blue-400" />
                    <h3 className="text-lg font-semibold text-white">Clipping Mode</h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div
                        onClick={() => setMode('viral')}
                        className={`cursor-pointer p-5 rounded-xl border-2 transition-all ${mode === 'viral' ? 'bg-blue-500/10 border-blue-500 shadow-lg shadow-blue-500/20' : 'bg-slate-800/30 border-slate-700 hover:border-blue-500/50'}`}
                    >
                        <div className="flex items-center gap-3 mb-3">
                            <div className={`p-2.5 rounded-lg ${mode === 'viral' ? 'bg-blue-500 text-white' : 'bg-slate-700 text-slate-400'}`}>
                                <Wand2 className="w-5 h-5" />
                            </div>
                            <h4 className="font-semibold text-lg text-white">Auto Viral</h4>
                        </div>
                        <p className="text-slate-400 text-sm">AI automatically detects viral moments (30s - 3m).</p>
                    </div>

                    <div
                        onClick={() => setMode('manual')}
                        className={`cursor-pointer p-5 rounded-xl border-2 transition-all ${mode === 'manual' ? 'bg-blue-500/10 border-blue-500 shadow-lg shadow-blue-500/20' : 'bg-slate-800/30 border-slate-700 hover:border-blue-500/50'}`}
                    >
                        <div className="flex items-center gap-3 mb-3">
                            <div className={`p-2.5 rounded-lg ${mode === 'manual' ? 'bg-blue-500 text-white' : 'bg-slate-700 text-slate-400'}`}>
                                <Settings2 className="w-5 h-5" />
                            </div>
                            <h4 className="font-semibold text-lg text-white">Manual Split</h4>
                        </div>
                        <p className="text-slate-400 text-sm mb-3">Split video into equal parts manually.</p>

                        {mode === 'manual' && (
                            <div className="flex items-center gap-3 bg-slate-900/50 p-3 rounded-lg mt-3">
                                <span className="text-sm text-slate-300 pl-2">Number of Clips:</span>
                                <input
                                    type="number"
                                    min="1"
                                    max="20"
                                    value={manualCount}
                                    onChange={(e) => setManualCount(e.target.value)}
                                    className="w-20 bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-center focus:outline-none focus:border-blue-500 text-white"
                                />
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Video Settings Card */}
            <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-4 md:p-6 backdrop-blur-sm">
                <div className="flex items-center gap-2 mb-4">
                    <Settings2 className="w-5 h-5 text-blue-400" />
                    <h3 className="text-lg font-semibold text-white">Video Settings</h3>
                </div>

                <div className="space-y-4">
                    {/* Aspect Ratio */}
                    <div className="flex items-center justify-between bg-slate-800/30 p-4 rounded-xl">
                        <div>
                            <span className="text-white font-medium block">Aspect Ratio</span>
                            <p className="text-xs text-slate-400">Choose output format</p>
                        </div>
                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={() => setAspectRatio('16:9')}
                                className={`px-4 py-2 text-sm rounded-lg transition-all font-medium ${aspectRatio === '16:9' ? 'bg-blue-500 text-white shadow-lg shadow-blue-500/20' : 'bg-slate-700 text-slate-300 hover:bg-slate-600'}`}
                            >
                                16:9
                            </button>
                            <button
                                type="button"
                                onClick={() => setAspectRatio('9:16')}
                                className={`px-4 py-2 text-sm rounded-lg transition-all font-medium ${aspectRatio === '9:16' ? 'bg-blue-500 text-white shadow-lg shadow-blue-500/20' : 'bg-slate-700 text-slate-300 hover:bg-slate-600'}`}
                            >
                                9:16
                            </button>
                        </div>
                    </div>

                    {/* Active Border (only for 9:16) */}
                    {aspectRatio === '9:16' && (
                        <div className="flex items-center gap-3 bg-purple-500/10 p-4 rounded-xl border border-purple-500/30 animate-fade-in">
                            <input
                                type="checkbox"
                                id="useBorder"
                                checked={useBorder}
                                onChange={(e) => setUseBorder(e.target.checked)}
                                className="w-5 h-5 rounded border-purple-400 text-purple-600 focus:ring-purple-500 bg-slate-800"
                            />
                            <label htmlFor="useBorder" className="cursor-pointer flex-1">
                                <span className="text-white font-medium block">Active Border (No Crop)</span>
                                <p className="text-xs text-purple-200">Keep full video width & add blurred background + border frame.</p>
                            </label>
                        </div>
                    )}
                </div>
            </div>

            {/* Captions Card */}
            <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-4 md:p-6 backdrop-blur-sm">
                <div className="flex items-center gap-2 mb-4">
                    <Type className="w-5 h-5 text-blue-400" />
                    <h3 className="text-lg font-semibold text-white">Captions</h3>
                </div>

                <div className="space-y-4">
                    <div className="flex items-center gap-3 bg-slate-800/30 p-4 rounded-xl">
                        <input
                            type="checkbox"
                            id="burnCaptions"
                            checked={burnCaptions}
                            onChange={(e) => setBurnCaptions(e.target.checked)}
                            className="w-5 h-5 rounded border-slate-600 text-blue-500 focus:ring-blue-500 bg-slate-700"
                        />
                        <label htmlFor="burnCaptions" className="cursor-pointer flex-1">
                            <span className="text-white font-medium block">Auto Captions (Burn-in)</span>
                            <p className="text-xs text-slate-400">Caption dibakar di browser kamu (WebCodecs), server tidak ikut encode. Butuh transkripsi Groq.</p>
                        </label>
                    </div>

                    {burnCaptions && (
                        <div className="bg-blue-500/5 border border-blue-500/20 rounded-xl p-5 space-y-4 animate-fade-in">
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                                <div>
                                    <label className="block text-slate-400 text-[10px] uppercase font-bold mb-1.5">Font</label>
                                    <select
                                        value={captionFont}
                                        onChange={(e) => setCaptionFont(e.target.value)}
                                        className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-blue-500"
                                    >
                                        <option value="Arial">Arial</option>
                                        <option value="Montserrat">Montserrat</option>
                                        <option value="Bangers">Bangers</option>
                                        <option value="Roboto">Roboto</option>
                                        <option value="Impact">Impact</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-slate-400 text-[10px] uppercase font-bold mb-1.5">Size (pt)</label>
                                    <input
                                        type="number"
                                        value={captionSize}
                                        onChange={(e) => setCaptionSize(e.target.value)}
                                        className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-blue-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-slate-400 text-[10px] uppercase font-bold mb-1.5">Text Color</label>
                                    <input
                                        type="color"
                                        value={captionColor}
                                        onChange={(e) => setCaptionColor(e.target.value)}
                                        className="h-10 w-full bg-slate-800 border border-slate-700 rounded-lg cursor-pointer"
                                    />
                                </div>
                                <div>
                                    <label className="block text-slate-400 text-[10px] uppercase font-bold mb-1.5">Outline</label>
                                    <input
                                        type="color"
                                        value={captionOutline}
                                        onChange={(e) => setCaptionOutline(e.target.value)}
                                        className="h-10 w-full bg-slate-800 border border-slate-700 rounded-lg cursor-pointer"
                                    />
                                </div>
                            </div>

                            <div className="border-t border-blue-500/10 pt-4">
                                <label className="block text-slate-400 text-xs uppercase font-bold mb-3">Caption Position</label>
                                <div className="flex bg-slate-800/50 p-1 rounded-lg w-fit">
                                    {['top', 'middle', 'bottom'].map((pos) => (
                                        <button
                                            key={pos}
                                            type="button"
                                            onClick={() => setCaptionPosition(pos)}
                                            className={`px-5 py-2 rounded-lg text-xs font-bold uppercase transition-all ${captionPosition === pos ? 'bg-blue-500 text-white shadow-lg shadow-blue-500/20' : 'text-slate-400 hover:text-slate-200'}`}
                                        >
                                            {pos}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Enhancements Card */}
            <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-4 md:p-6 backdrop-blur-sm">
                <div className="flex items-center gap-2 mb-4">
                    <Palette className="w-5 h-5 text-blue-400" />
                    <h3 className="text-lg font-semibold text-white">Extra Enhancements</h3>
                </div>

                <div className="space-y-4">
                    {/* Watermark */}
                    <div>
                        <label className="block text-slate-300 text-sm font-medium mb-2">Watermark Text</label>
                        <div className="flex flex-col sm:flex-row gap-2">
                            <input
                                type="text"
                                value={watermarkText}
                                onChange={(e) => setWatermarkText(e.target.value)}
                                placeholder="e.g. @MyChannel"
                                className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-4 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500"
                            />
                            <select
                                value={watermarkPos}
                                onChange={(e) => setWatermarkPos(e.target.value)}
                                className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none"
                            >
                                <option value="top_right">Top Right</option>
                                <option value="top_left">Top Left</option>
                                <option value="center">Center</option>
                                <option value="bottom_right">Bot Right</option>
                                <option value="bottom_left">Bot Left</option>
                            </select>
                        </div>
                    </div>

                </div>
            </div>

            {/* Submit Button */}
            <button
                type="submit"
                disabled={!file}
                className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold py-4 rounded-xl shadow-lg shadow-blue-500/25 transition-all disabled:opacity-50 disabled:cursor-not-allowed hover:scale-[1.01] active:scale-[0.99]"
            >
                Generate Clips
            </button>
        </form>
    )
}
