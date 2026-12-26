import { useState } from 'react'
import { KeyRound, ShieldCheck, Save, Trash2 } from 'lucide-react'
import { getKeys, setKeys } from '../api'

const FIELDS = [
  { id: 'groq_api_key', label: 'Groq API Key', hint: 'Wajib buat transkripsi + analisis. Gratis di console.groq.com', placeholder: 'gsk_...' },
  { id: 'google_api_key', label: 'Google Gemini API Key', hint: 'Opsional, cadangan analisis. Dari aistudio.google.com', placeholder: 'AIza...' },
  { id: 'deepseek_api_key', label: 'DeepSeek API Key', hint: 'Opsional, cadangan analisis.', placeholder: 'sk-...' },
]

export default function SettingsSection() {
  const [keys, setLocalKeys] = useState(getKeys())
  const [saved, setSaved] = useState(false)
  const save = () => { setKeys(keys); setSaved(true); setTimeout(() => setSaved(false), 2500) }
  const clear = () => {
    const empty = { groq_api_key: '', google_api_key: '', deepseek_api_key: '' }
    setLocalKeys(empty); setKeys(empty)
  }
  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-xl md:text-2xl font-bold text-slate-900 mb-1">Settings</h1>
        <p className="text-xs md:text-sm text-slate-400">API key kamu sendiri (BYOK)</p>
      </div>
      <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-[24px] p-4 flex gap-3">
        <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
        <p className="text-sm text-emerald-200">
          Key hanya disimpan di browser ini dan dikirim saat kamu memproses video.
          Server tidak menyimpan key kamu. Kuota gratis Groq/Gemini terpakai dari akunmu sendiri.
        </p>
      </div>
      <div className="bg-white border border-slate-200/70 rounded-[24px] p-4 md:p-6 space-y-5">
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
