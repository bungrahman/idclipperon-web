import { useEffect, useState } from 'react'
import { KeyRound, ShieldCheck, Save, Trash2, Cpu, RefreshCw, Repeat, Plus, X } from 'lucide-react'
import { getKeys, setKeys, getGroqModel, setGroqModel, FALLBACK_MODELS, apiFetch, getRotation, setRotation } from '../api'

const PROVIDERS = [
  { id: 'groq', label: 'Groq API Key', hint: 'Transkrip Whisper (timestamp presisi) + analisis. Gratis di console.groq.com. Batas gratis transkrip 30 menit audio/jam.', placeholder: 'gsk_...' },
  { id: 'gemini', label: 'Google Gemini API Key', hint: 'Cadangan transkrip (timestamp perkiraan) + analisis. Gratis dari aistudio.google.com, kuota per project.', placeholder: 'AIza...' },
  { id: 'deepseek', label: 'DeepSeek API Key', hint: 'Cadangan analisis saja. DeepSeek tidak punya transkrip audio.', placeholder: 'sk-...' },
]
const LABEL = { groq: 'Groq', gemini: 'Gemini', deepseek: 'DeepSeek' }

export default function SettingsSection() {
  // Draft repeater: tiap provider daftar key (boleh kosong di tengah saat edit,
  // dibersihkan saat simpan). Urutan daftar = urutan rotasi.
  const [draft, setDraft] = useState(() => {
    const k = getKeys()
    return { groq: k.groq.length ? k.groq : [''],
             gemini: k.gemini.length ? k.gemini : [''],
             deepseek: k.deepseek.length ? k.deepseek : [''] }
  })
  const [saved, setSaved] = useState(false)
  const [model, setModel] = useState(getGroqModel())
  const [models, setModels] = useState(FALLBACK_MODELS)
  const [modelNote, setModelNote] = useState('Pilihan bawaan gratis. Isi Groq key lalu muat daftar model yang tersedia untuk key kamu.')
  const [loadingModels, setLoadingModels] = useState(false)
  const [rotation, setRotationState] = useState(getRotation())

  const filled = (id) => draft[id].map((k) => k.trim()).filter(Boolean)
  const firstGroq = filled('groq')[0] || ''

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
      setModelNote('Model yang tersedia untuk Groq Key 1 kamu. Yang bertanda Gratis adalah free-tier Groq.')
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

  useEffect(() => { loadModels(getKeys().groq[0] || '') }, [])
  const save = () => {
    setKeys({ groq: filled('groq'), gemini: filled('gemini'), deepseek: filled('deepseek') })
    setSaved(true); setTimeout(() => setSaved(false), 2500)
  }
  const clear = () => {
    setDraft({ groq: [''], gemini: [''], deepseek: [''] })
    setKeys({ groq: [], gemini: [], deepseek: [] })
  }
  const setKeyAt = (id, i, value) =>
    setDraft((d) => ({ ...d, [id]: d[id].map((k, j) => (j === i ? value : k)) }))
  const addKey = (id) => setDraft((d) => ({ ...d, [id]: [...d[id], ''] }))
  const removeKey = (id, i) =>
    setDraft((d) => ({ ...d, [id]: d[id].length > 1 ? d[id].filter((_, j) => j !== i) : [''] }))

  const orderText = (ids) => ids.flatMap((id) =>
    filled(id).map((_, i) => `${LABEL[id]} Key ${i + 1}${id === 'gemini' && ids[0] === 'groq' && ids.length === 2 ? ' (timestamp perkiraan)' : ''}`))
    .join(' → ')

  return (
    <div className="w-full space-y-4">
      <div>
        <h1 className="text-xl md:text-2xl font-bold text-slate-900 mb-1">Settings</h1>
        <p className="text-xs md:text-sm text-slate-400">API key kamu sendiri (BYOK), boleh banyak key per provider</p>
      </div>
      <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-[24px] p-4 flex gap-3">
        <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
        <p className="text-sm text-emerald-800">
          Key hanya disimpan di browser ini dan dikirim saat kamu memproses video.
          Server tidak menyimpan key kamu. Kuota gratis Groq/Gemini terpakai dari akunmu sendiri.
        </p>
      </div>
      <div className="bg-[#F7F9FD] border border-slate-200/70 rounded-[20px] p-4 md:p-5 space-y-5">
        {PROVIDERS.map((f) => (
          <div key={f.id}>
            <label className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-700 mb-1">
              <KeyRound className="w-4 h-4 text-[#5F7FE8]" /> {f.label}
              <span className="text-[10px] font-bold bg-[#E4EBFD] text-[#3556B8] rounded-full px-2 py-0.5">
                {filled(f.id).length} key terisi
              </span>
            </label>
            <p className="text-xs text-slate-500 mb-2">{f.hint}</p>
            <div className="space-y-2">
              {draft[f.id].map((value, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-400 w-12 shrink-0">Key {i + 1}</span>
                  <input type="password" autoComplete="off" value={value}
                    onChange={(e) => setKeyAt(f.id, i, e.target.value)}
                    placeholder={f.placeholder} aria-label={`${f.label} ${i + 1}`}
                    className="flex-1 min-w-0 bg-slate-100 border border-slate-200 rounded-xl py-3 px-4 text-slate-900 placeholder-slate-400 focus:ring-2 focus:ring-[#7E9BF3] focus:outline-none" />
                  <button type="button" aria-label={`Hapus ${LABEL[f.id]} Key ${i + 1}`}
                    title={`Hapus Key ${i + 1}`} onClick={() => removeKey(f.id, i)}
                    className="w-10 h-10 shrink-0 rounded-xl bg-slate-100 hover:bg-red-50 hover:text-red-600 text-slate-500 flex items-center justify-center">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
            <button type="button" onClick={() => addKey(f.id)}
              className="mt-2 flex items-center gap-1.5 text-xs font-bold text-[#3556B8] bg-[#E4EBFD] hover:bg-[#D3E0FC] rounded-full px-3.5 py-2">
              <Plus className="w-3.5 h-3.5" /> Tambah key {LABEL[f.id]}
            </button>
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
            <button type="button" disabled={loadingModels || !firstGroq}
              onClick={() => loadModels(firstGroq)}
              className="flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-600 font-medium px-4 py-3 rounded-xl transition-colors shrink-0">
              <RefreshCw className={`w-4 h-4 ${loadingModels ? 'animate-spin' : ''}`} />
              {loadingModels ? 'Memuat...' : 'Muat dari Groq Key 1'}
            </button>
          </div>
        </div>
        <div className="bg-[#F2F5FE] border border-blue-100 rounded-xl p-4">
          <label className="flex items-start gap-3 cursor-pointer">
            <input type="checkbox" checked={rotation}
              onChange={(e) => { setRotationState(e.target.checked); setRotation(e.target.checked) }}
              className="w-5 h-5 mt-0.5 rounded border-slate-300 text-blue-500 focus:ring-[#7E9BF3]" />
            <span className="min-w-0">
              <span className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Repeat className="w-4 h-4 text-[#5F7FE8]" /> Rotasi key dan provider otomatis
              </span>
              <span className="block text-xs text-slate-500 leading-relaxed mt-1">
                Kalau satu key kena rate limit, aplikasi lanjut ke key berikutnya, lalu provider berikutnya,
                tanpa mengulang chunk transkrip yang sudah selesai (tersimpan di cache browser).
                Catatan jujur: beberapa key dari akun Groq yang sama kemungkinan berbagi kuota organisasi
                yang sama, jadi rotasi paling efektif bila key berasal dari akun berbeda.
                Matikan kalau mau satu key saja.
              </span>
            </span>
          </label>
          <div className="mt-3 space-y-1.5 text-xs">
            <p className="text-slate-600"><strong className="text-slate-800">Urutan transkrip:</strong>{' '}
              {orderText(['groq', 'gemini']) || 'belum ada key Groq/Gemini'}
              {filled('deepseek').length ? ' · DeepSeek tidak bisa transkrip audio' : ''}</p>
            <p className="text-slate-600"><strong className="text-slate-800">Urutan analisis momen:</strong>{' '}
              {orderText(['groq', 'gemini', 'deepseek']) || 'belum ada key'}
              {!rotation && ' (rotasi mati: hanya key pertama)'}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 pt-1">
          <button onClick={save} className="flex items-center gap-2 bg-[#7E9BF3] hover:bg-[#5F7FE8] text-white font-medium px-5 py-2.5 rounded-xl transition-colors">
            <Save className="w-4 h-4" /> {saved ? 'Tersimpan' : 'Simpan di Browser'}
          </button>
          <button onClick={clear} className="flex items-center gap-2 bg-slate-100 hover:bg-slate-200 text-slate-600 font-medium px-5 py-2.5 rounded-xl transition-colors">
            <Trash2 className="w-4 h-4" /> Hapus Semua Key
          </button>
        </div>
      </div>
    </div>
  )
}
