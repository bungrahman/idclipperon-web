import { useState } from 'react'
import { apiFetch, getKeys, getGroqModel } from '../api'
import { saveClipToHistory } from '../historyStore'
import { Video, Wand2, Settings2, Upload, FileVideo, Music, Image as ImageIcon, Type, Palette, Link2, Download } from 'lucide-react'

export default function InputSection({ setClips, setLoading, setVideoData, extraCards, onNeedKey }) {
    const [file, setFile] = useState(null)
    const [sourceTab, setSourceTab] = useState('youtube') // 'youtube' | 'upload'
    const [ytUrl, setYtUrl] = useState('')
    const [fetching, setFetching] = useState(false)
    const [fetchPct, setFetchPct] = useState(null)
    const [fetchMsg, setFetchMsg] = useState('')

    const handleFetchYoutube = async () => {
        if (!ytUrl.trim() || fetching) return
        setFetching(true); setFetchPct(null); setFetchMsg('Meminta tiket download...')
        try {
            const resp = await apiFetch('/api/video-source', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ url: ytUrl.trim() }),
            })
            const data = await resp.json().catch(() => ({}))
            if (!resp.ok) throw new Error(data.error || 'Gagal mengambil video.')
            setFetchMsg(`Mengunduh "${data.title || 'video'}"${data.height ? ` (${data.height}p)` : ''}...`)
            const dl = await fetch(data.streamUrl)
            if (!dl.ok || !dl.body) {
                const e = await dl.json().catch(() => ({}))
                throw new Error(e.error || 'Download gagal, coba lagi.')
            }
            const total = Number(dl.headers.get('Content-Length')) || data.size || 0
            const reader = dl.body.getReader(); const parts = []; let got = 0
            for (;;) {
                const { done, value } = await reader.read()
                if (done) break
                parts.push(value); got += value.length
                setFetchPct(total ? Math.min(99, Math.round(got / total * 100)) : null)
                setFetchMsg(`Mengunduh... ${(got / 1048576).toFixed(1)} MB${total ? ` / ${(total / 1048576).toFixed(1)} MB` : ''}`)
            }
            const blob = new Blob(parts, { type: 'video/mp4' })
            if (!blob.size) throw new Error('File hasil download kosong.')
            const name = `${(data.title || 'youtube-video').replace(/[\\/:*?"<>|]/g, '').slice(0, 80) || 'youtube-video'}.mp4`
            setFile(new File([blob], name, { type: 'video/mp4' }))
            setFetchPct(100); setFetchMsg('Video siap. Atur mode di bawah lalu Generate Clips.')
        } catch (err) {
            setFetchMsg('')
            alert(err.message || 'Gagal mengambil video dari YouTube.')
        } finally { setFetching(false) }
    }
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
            if (onNeedKey) onNeedKey()
            else alert('Butuh Groq API Key buat transkripsi/caption. Isi dulu di menu Settings (gratis), atau matikan caption dan pakai Mode Manual.')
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
                                           duration: info.duration, groq_model: getGroqModel(), ...keys }),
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
                                body: JSON.stringify({ mode: 'metadata', transcript: segText, groq_model: getGroqModel(), ...keys }),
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
                    burnCaptions, aspectRatio, useBorder, watermarkText, watermarkPos,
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
            localStorage.setItem('idclipperon_videos_processed', String(Number(localStorage.getItem('idclipperon_videos_processed') || 0) + 1))
            setClips(generated)
            setLoading(false)
        } catch (err) {
            console.error(err)
            alert(err.message || 'Gagal memproses video.')
            setLoading(false)
        }
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-3.5">
            {/* Tab pill + panel sumber besar berwarna lembut */}
            <div>
                <div className="flex flex-wrap items-center gap-2 mb-3">
                    {[['youtube','Dari YouTube'],['upload','Upload File']].map(([id,label]) => (
                        <button key={id} type="button" onClick={() => setSourceTab(id)}
                            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${sourceTab === id ? 'bg-slate-950 text-white' : 'bg-slate-100 text-slate-500 hover:text-slate-800'}`}>
                            {label}
                        </button>
                    ))}
                    <span className="ml-auto hidden sm:flex items-center gap-1.5 text-[11px] text-slate-400"><FileVideo className="w-3.5 h-3.5" /> Maks 720p · pipeline maks 60 menit</span>
                </div>
                <div className="relative overflow-hidden rounded-[22px] border border-emerald-900/5 bg-[linear-gradient(120deg,#DDEEE7,#E3ECFA_70%)] p-4 sm:p-5">
                    <div aria-hidden="true" className="pointer-events-none absolute right-5 bottom-0 hidden md:flex items-end gap-1.5 opacity-35">
                        {[34,52,40,68,48,84,58,96,64,44,72,54].map((h,i) => (
                            <span key={i} style={{height:h}} className={`w-4 rounded-t-md ${i===7?'bg-slate-900':'bg-slate-400/70'}`} />
                        ))}
                    </div>
                    <div className="relative max-w-[760px]">
                    <h3 className="text-base font-extrabold text-slate-950 mb-0.5">Video Source</h3>
                    <p className="text-[11px] text-slate-500 mb-4">Tempel URL YouTube atau upload file. Video diteruskan ke browser kamu, tidak disimpan di server.</p>

                    {sourceTab === 'youtube' ? (
                    <div>
                        <label className="block text-slate-600 text-sm font-medium mb-2">URL YouTube</label>
                        <div className="flex flex-col sm:flex-row gap-2">
                            <div className="relative flex-1">
                                <Link2 className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                                <input id="yt-url" type="url" value={ytUrl} onChange={(e) => setYtUrl(e.target.value)}
                                    placeholder="https://www.youtube.com/watch?v=..."
                                    className="w-full bg-white/90 border border-white rounded-full pl-9 pr-4 py-3 text-sm text-slate-900 shadow-sm focus:outline-none focus:ring-2 focus:ring-[#7E9BF3]/60" />
                            </div>
                            <button type="button" onClick={handleFetchYoutube} disabled={fetching || !ytUrl.trim()}
                                className="bg-slate-950 hover:bg-slate-800 disabled:opacity-40 text-white font-bold px-5 py-3 rounded-full text-sm flex items-center justify-center gap-2 shrink-0">
                                <Download className="w-4 h-4" /> {fetching ? 'Mengambil...' : 'Ambil Video'}
                            </button>
                        </div>
                        {fetchMsg && <p className="text-xs text-[#3556B8] font-medium mt-3">{fetchMsg}</p>}
                        {fetchPct !== null && (
                            <div className="h-2 bg-slate-100 rounded-full mt-2 overflow-hidden">
                                <div className="h-full bg-[#7E9BF3] transition-all" style={{ width: `${fetchPct}%` }} />
                            </div>
                        )}
                        {file && !fetching && <p className="text-xs text-emerald-600 mt-3">Siap diproses: {file.name}</p>}
                        <p className="text-xs text-slate-500 mt-3">Maks 720p, video diteruskan langsung ke browser kamu dan tidak disimpan di server. Pipeline klip maks 60 menit.</p>
                    </div>
                    ) : (
                    <div>
                        <label className="block text-slate-600 text-sm font-medium mb-2">Select Video File</label>
                        <div className="border-2 border-dashed border-slate-300/70 rounded-[18px] p-7 text-center hover:border-[#7E9BF3]/60 transition-colors bg-white/60">
                            <input
                                type="file"
                                accept="video/*"
                                onChange={(e) => setFile(e.target.files[0])}
                                className="hidden"
                                id="fileInput"
                            />
                            <label htmlFor="fileInput" className="cursor-pointer flex flex-col items-center">
                                <Upload className="w-12 h-12 text-slate-500 mb-3" />
                                <span className="text-slate-900 font-medium mb-1">{file ? file.name : "Click to upload video"}</span>
                                <span className="text-slate-500 text-xs">MP4/MOV/WebM, maks 60 menit. Semua proses di perangkat kamu.</span>
                            </label>
                        </div>
                    </div>
                    )}
                    </div>
                </div>
            </div>

            {/* Baris kartu padat: mode + riwayat + status */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 items-stretch">
            <div className="bg-[#F7F9FD] border border-slate-200/70 rounded-[20px] p-4">
                <div className="flex items-center gap-2 mb-3">
                    <Wand2 className="w-4 h-4 text-[#5F7FE8]" />
                    <h3 className="text-sm font-bold text-slate-900">Clipping Mode</h3>
                </div>
                <div className="grid grid-cols-1 gap-2.5">
                    <div
                        onClick={() => setMode('viral')}
                        className={`cursor-pointer p-3.5 rounded-[16px] border transition-all ${mode === 'viral' ? 'bg-[#E4EBFD] border-[#7E9BF3] shadow-lg shadow-blue-200/60' : 'bg-slate-50 border-slate-200 hover:border-[#7E9BF3]/50'}`}
                    >
                        <div className="flex items-center gap-3 mb-3">
                            <div className={`p-2.5 rounded-lg ${mode === 'viral' ? 'bg-[#7E9BF3] text-white' : 'bg-slate-200 text-slate-400'}`}>
                                <Wand2 className="w-5 h-5" />
                            </div>
                            <h4 className="font-bold text-sm text-slate-900">Auto Viral</h4>
                        </div>
                        <p className="text-slate-400 text-xs">AI automatically detects viral moments (30s - 3m).</p>
                    </div>

                    <div
                        onClick={() => setMode('manual')}
                        className={`cursor-pointer p-3.5 rounded-[16px] border transition-all ${mode === 'manual' ? 'bg-[#E4EBFD] border-[#7E9BF3] shadow-lg shadow-blue-200/60' : 'bg-slate-50 border-slate-200 hover:border-[#7E9BF3]/50'}`}
                    >
                        <div className="flex items-center gap-3 mb-3">
                            <div className={`p-2.5 rounded-lg ${mode === 'manual' ? 'bg-[#7E9BF3] text-white' : 'bg-slate-200 text-slate-400'}`}>
                                <Settings2 className="w-5 h-5" />
                            </div>
                            <h4 className="font-bold text-sm text-slate-900">Manual Split</h4>
                        </div>
                        <p className="text-slate-400 text-xs mb-2">Split video into equal parts manually.</p>

                        {mode === 'manual' && (
                            <div className="flex items-center gap-3 bg-white p-3 rounded-lg mt-3">
                                <span className="text-sm text-slate-600 pl-2">Number of Clips:</span>
                                <input
                                    type="number"
                                    min="1"
                                    max="20"
                                    value={manualCount}
                                    onChange={(e) => setManualCount(e.target.value)}
                                    className="w-20 bg-slate-100 border border-slate-200 rounded-lg px-3 py-2 text-center focus:outline-none focus:border-[#7E9BF3] text-slate-900"
                                />
                            </div>
                        )}
                    </div>
                </div>
            </div>
            {extraCards}
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5 items-start">
            {/* Video Settings Card */}
            <div className="bg-[#F7F9FD] border border-slate-200/70 rounded-[20px] p-4">
                <div className="flex items-center gap-2 mb-4">
                    <Settings2 className="w-5 h-5 text-[#5F7FE8]" />
                    <h3 className="text-sm font-bold text-slate-900">Video Settings</h3>
                </div>

                <div className="space-y-4">
                    {/* Aspect Ratio */}
                    <div className="flex items-center justify-between bg-slate-50 p-4 rounded-xl">
                        <div>
                            <span className="text-slate-900 font-medium block">Aspect Ratio</span>
                            <p className="text-xs text-slate-400">Choose output format</p>
                        </div>
                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={() => setAspectRatio('16:9')}
                                className={`px-4 py-2 text-sm rounded-lg transition-all font-medium ${aspectRatio === '16:9' ? 'bg-[#7E9BF3] text-white shadow-lg shadow-blue-200/60' : 'bg-slate-200 text-slate-600 hover:bg-slate-600'}`}
                            >
                                16:9
                            </button>
                            <button
                                type="button"
                                onClick={() => setAspectRatio('9:16')}
                                className={`px-4 py-2 text-sm rounded-lg transition-all font-medium ${aspectRatio === '9:16' ? 'bg-[#7E9BF3] text-white shadow-lg shadow-blue-200/60' : 'bg-slate-200 text-slate-600 hover:bg-slate-600'}`}
                            >
                                9:16
                            </button>
                        </div>
                    </div>

                    {/* Active Border (only for 9:16) */}
                    {aspectRatio === '9:16' && (
                        <div className="flex items-center gap-3 bg-[#FFF6DC] p-4 rounded-xl border border-[#F3E2A7] animate-fade-in">
                            <input
                                type="checkbox"
                                id="useBorder"
                                checked={useBorder}
                                onChange={(e) => setUseBorder(e.target.checked)}
                                className="w-5 h-5 rounded border-amber-300 text-amber-600 focus:ring-purple-500 bg-slate-100"
                            />
                            <label htmlFor="useBorder" className="cursor-pointer flex-1">
                                <span className="text-slate-900 font-medium block">Active Border (No Crop)</span>
                                <p className="text-xs text-amber-700">Keep full video width & add blurred background + border frame.</p>
                            </label>
                        </div>
                    )}
                </div>
            </div>

            {/* Captions Card */}
            <div className="bg-[#F7F9FD] border border-slate-200/70 rounded-[20px] p-4">
                <div className="flex items-center gap-2 mb-4">
                    <Type className="w-5 h-5 text-[#5F7FE8]" />
                    <h3 className="text-sm font-bold text-slate-900">Captions</h3>
                </div>

                <div className="space-y-4">
                    <div className="flex items-center gap-3 bg-slate-50 p-4 rounded-xl">
                        <input
                            type="checkbox"
                            id="burnCaptions"
                            checked={burnCaptions}
                            onChange={(e) => setBurnCaptions(e.target.checked)}
                            className="w-5 h-5 rounded border-slate-300 text-blue-500 focus:ring-[#7E9BF3] bg-slate-200"
                        />
                        <label htmlFor="burnCaptions" className="cursor-pointer flex-1">
                            <span className="text-slate-900 font-medium block">Auto Captions (Burn-in)</span>
                            <p className="text-xs text-slate-400">Caption dibakar di browser kamu (WebCodecs), server tidak ikut encode. Butuh transkripsi Groq.</p>
                        </label>
                    </div>

                    {burnCaptions && (
                        <div className="bg-[#F2F5FE] border border-blue-100 rounded-xl p-5 space-y-4 animate-fade-in">
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                                <div>
                                    <label className="block text-slate-400 text-[10px] uppercase font-bold mb-1.5">Font</label>
                                    <select
                                        value={captionFont}
                                        onChange={(e) => setCaptionFont(e.target.value)}
                                        className="w-full bg-slate-100 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7E9BF3]"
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
                                        className="w-full bg-slate-100 border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#7E9BF3]"
                                    />
                                </div>
                                <div>
                                    <label className="block text-slate-400 text-[10px] uppercase font-bold mb-1.5">Text Color</label>
                                    <input
                                        type="color"
                                        value={captionColor}
                                        onChange={(e) => setCaptionColor(e.target.value)}
                                        className="h-10 w-full bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
                                    />
                                </div>
                                <div>
                                    <label className="block text-slate-400 text-[10px] uppercase font-bold mb-1.5">Outline</label>
                                    <input
                                        type="color"
                                        value={captionOutline}
                                        onChange={(e) => setCaptionOutline(e.target.value)}
                                        className="h-10 w-full bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
                                    />
                                </div>
                            </div>

                            <div className="border-t border-[#7E9BF3]/10 pt-4">
                                <label className="block text-slate-400 text-xs uppercase font-bold mb-3">Caption Position</label>
                                <div className="flex bg-slate-100 p-1 rounded-lg w-fit">
                                    {['top', 'middle', 'bottom'].map((pos) => (
                                        <button
                                            key={pos}
                                            type="button"
                                            onClick={() => setCaptionPosition(pos)}
                                            className={`px-5 py-2 rounded-lg text-xs font-bold uppercase transition-all ${captionPosition === pos ? 'bg-[#7E9BF3] text-white shadow-lg shadow-blue-200/60' : 'text-slate-400 hover:text-slate-700'}`}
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
            <div className="bg-[#F7F9FD] border border-slate-200/70 rounded-[20px] p-4 xl:col-span-2">
                <div className="flex items-center gap-2 mb-4">
                    <Palette className="w-5 h-5 text-[#5F7FE8]" />
                    <h3 className="text-sm font-bold text-slate-900">Extra Enhancements</h3>
                </div>

                <div className="space-y-4">
                    {/* Watermark */}
                    <div>
                        <label className="block text-slate-600 text-sm font-medium mb-2">Watermark Text</label>
                        <div className="flex flex-col sm:flex-row gap-2">
                            <input
                                type="text"
                                value={watermarkText}
                                onChange={(e) => setWatermarkText(e.target.value)}
                                placeholder="e.g. @MyChannel"
                                className="flex-1 bg-slate-100 border border-slate-200 rounded-lg px-4 py-2.5 text-sm text-slate-900 focus:outline-none focus:border-[#7E9BF3]"
                            />
                            <select
                                value={watermarkPos}
                                onChange={(e) => setWatermarkPos(e.target.value)}
                                className="bg-slate-100 border border-slate-200 rounded-lg px-3 py-2.5 text-sm text-slate-900 focus:outline-none"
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

            </div>
            {/* Submit Button */}
            <button
                type="submit"
                disabled={!file}
                className="w-full bg-slate-950 hover:bg-slate-800 text-white font-bold py-3.5 rounded-full shadow-lg shadow-slate-900/20 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
                Generate Clips
            </button>
        </form>
    )
}
