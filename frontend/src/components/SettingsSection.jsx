import { useEffect, useState } from 'react'
import { KeyRound, ShieldCheck, Save, Trash2, Cpu, RefreshCw } from 'lucide-react'
import { getKeys, setKeys, getGroqModel, setGroqModel, FALLBACK_MODELS, apiFetch } from '../api'

const FIELDS = [
  { id: 'groq_api_key', label: 'Groq API Key', hint: 'Wajib buat transkripsi + analisis. Gratis di console.groq.com', placeholder: 'gsk_...' },
  { id: 'google_api_key', label: 'Google Gemini API Key', hint: 'Opsional, cadangan analisis. Dari aistudio.google.com', placeholder: 'AIza...' },
  { id: 'deepseek_api_key', label: 'DeepSeek API Key', hint: 'Opsional, cadangan analisis.', placeholder: 'sk-...' },
]

export default function SettingsSection() {
  const [keys, setLocalKeys] = useState(getKeys())
  const [saved, setSaved] = useState(false)
  const [model, setModel] = useState(getGroqModel())
  const [models, setModels] = useState(FALLBACK_MODELS)
  const [modelNote, setModelNote] = useState('Pilihan bawaan gratis. Isi Groq key lalu muat daftar model yang tersedia untuk key kamu.')
  const [loadingModels, setLoadingModels] = useState(false)

  const loadModels = async (key) => {
    if (!key) return
    setLoadingModels(true)
    try {
      const resp = await apiFetch('/api/models', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ groq_api_key: key }),
      })
      const data = await resp.json()
      if (!resp.ok || !data.models?.length) throw new Error(data.error || 'Daftar model kosong')
      setModels(data.models)
      setModelNote('Model yang tersedia untuk key kamu. Yang bertanda Gratis adalah free-tier Groq.')
      setModel((cur) => {
        const next = data.models.some((m) => m.id === cur) ? cur : data.default
        setGroqModel(next)
        return next
      })
    } catch (e) {
      setModels(FALLBACK_MODELS)
      setModelNote(`Daftar model gagal diambil (${e.message}). Menampilkan pilihan bawaan gratis.`)
    } finally { setLoadingModels(false) }
  }

  useEffect(() => { loadModels(getKeys().groq_api_key) }, [])
  const save = () => { setKeys(keys); setSaved(true); setTimeout(() => setSaved(false), 2500) }
  const clear = () => {
    const empty = { groq_api_key: '', google_api_key: '', deepseek_api_key: '' }
    setLocalKeys(empty); setKeys(empty)
  }
  return (
    <div className="w-full space-y-4">
      <div>
        <h1 className="text-xl md:text-2xl font-bold text-slate-900 mb-1">Settings</h1>
        <p className="text-xs md:text-sm text-slate-400">API key kamu sendiri (BYOK)</p>
      </div>
      <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-[24px] p-4 flex gap-3">
        <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
        <p className="text-sm text-emerald-800">
          Key hanya disimpan di browser ini dan dikirim saat kamu memproses video.
          Server tidak menyimpan key kamu. Kuota gratis Groq/Gemini terpakai dari akunmu sendiri.
        </p>
      </div>
      <div className="bg-[#F7F9FD] border border-slate-200/70 rounded-[20px] p-4 md:p-5 space-y-5">
        {FIELDS.map((f) => (
          <div key={f.id}>
            <label className="flex items-center gap-2 text-sm font-medium text-slate-700 mb-1">
              <KeyRound className="w-4 h-4 text-[#5F7FE8]" /> {f.label}
            </label>
            <p className="text-xs text-slate-500 mb-2">{f.hint}</p>
            <input type="password" autoComplete="off" value={keys[f.id] || ''}
              onChange={(e) => setLocalKeys({ ...keys, [f.id]: e.target.value })}
              placeholder={f.placeholder}
              className="w-full bg-slate-100 border border-slate-200 rounded-xl py-3 px-4 text-slate-900 placeholder-slate-400 focus:ring-2 focus:ring-[#7E9BF3] focus:outline-none" />
          </div>
        ))}
        <div>
          <label className="flex items-center gap-2 text-sm font-medium text-slate-700 mb-1">
            <Cpu className="w-4 h-4 text-[#5F7FE8]" /> Model Analisis Groq (gratis)
          </label>
          <p className="text-xs text-slate-500 mb-2">{modelNote}</p>
          <div className="flex flex-col sm:flex-row gap-2">
            <select value={model} onChange={(e) => { setModel(e.target.value); setGroqModel(e.target.value) }}
              className="flex-1 min-w-0 bg-slate-100 border border-slate-200 rounded-xl py-3 px-4 text-slate-900 focus:ring-2 focus:ring-[#7E9BF3] focus:outline-none">
              {models.map((m) => (
                <option key={m.id} value={m.id}>{m.id}{m.free ? ' — Gratis' : ''}</option>
              ))}
              {!models.some((m) => m.id === model) && <option value={model}>{model}</option>}
            </select>
            <button type="button" disabled={loadingModels || !keys.groq_api_key}
              onClick={() => loadModels(keys.groq_api_key)}
              className="flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-600 font-medium px-4 py-3 rounded-xl transition-colors shrink-0">
              <RefreshCw className={`w-4 h-4 ${loadingModels ? 'animate-spin' : ''}`} />
              {loadingModels ? 'Memuat...' : 'Muat dari key saya'}
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 pt-1">
          <button onClick={save} className="flex items-center gap-2 bg-[#7E9BF3] hover:bg-[#5F7FE8] text-white font-medium px-5 py-2.5 rounded-xl transition-colors">
            <Save className="w-4 h-4" /> {saved ? 'Tersimpan' : 'Simpan di Browser'}
          </button>
          <button onClick={clear} className="flex items-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-600 font-medium px-5 py-2.5 rounded-xl transition-colors">
            <Trash2 className="w-4 h-4" /> Hapus Key
          </button>
        </div>
      </div>
    </div>
  )
}
