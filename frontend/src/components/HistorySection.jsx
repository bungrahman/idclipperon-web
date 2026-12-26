import { useEffect, useState } from 'react'
import { Download, Trash2, History } from 'lucide-react'
import { listHistory, deleteHistory } from '../historyStore'

export default function HistorySection({ query = '' }) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const refresh = () => listHistory().then(setItems).catch(() => setItems([])).finally(() => setLoading(false))
  useEffect(() => { refresh() }, [])

  const download = (item) => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(item.blob)
    a.download = item.name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }

  if (loading) return <p className="text-slate-400 text-sm">Memuat riwayat...</p>
  const shown = query.trim() ? items.filter((i) => (i.title || '').toLowerCase().includes(query.trim().toLowerCase())) : items
  if (items.length && !shown.length) return (
    <div className="bg-[#F7F9FD] border border-slate-200/70 rounded-[20px] p-8 text-center">
      <History className="w-10 h-10 text-slate-600 mx-auto mb-3" />
      <p className="text-slate-600 font-medium">Tidak ada klip yang cocok dengan "{query}"</p>
      <p className="text-slate-500 text-sm mt-1">Hapus kata pencarian di header untuk melihat semua riwayat.</p>
    </div>
  )
  if (!items.length) return (
    <div className="bg-[#F7F9FD] border border-slate-200/70 rounded-[20px] p-8 text-center">
      <History className="w-10 h-10 text-slate-600 mx-auto mb-3" />
      <p className="text-slate-600 font-medium">Belum ada klip</p>
      <p className="text-slate-500 text-sm mt-1">Klip hasil proses tersimpan di browser ini (maks 30 terakhir).</p>
    </div>
  )
  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-500">Riwayat tersimpan lokal di browser ini, bukan di server. Hapus data browser = riwayat hilang.</p>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {shown.map((item) => (
          <div key={item.id} className="bg-[#F7F9FD] border border-slate-200/70 rounded-[20px] overflow-hidden">
            <video src={URL.createObjectURL(item.blob)} controls className="w-full aspect-video bg-[#EDF1FA] object-cover" />
            <div className="p-4 space-y-2">
              <h3 className="font-bold text-slate-900 line-clamp-2">{item.title}</h3>
              <p className="text-xs text-slate-500">{new Date(item.created).toLocaleString('id-ID')} · {Math.round(item.end_time - item.start_time)} detik · {(item.blob.size / 1048576).toFixed(1)} MB</p>
              <div className="flex gap-2 pt-1">
                <button onClick={() => download(item)} className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-[#5F7FE8] hover:bg-[#4E6FE0] rounded-xl text-sm font-medium text-white">
                  <Download className="w-4 h-4" /> Download
                </button>
                <button aria-label="Hapus klip" title="Hapus klip" onClick={() => deleteHistory(item.id).then(refresh)} className="px-4 py-2.5 bg-slate-100 hover:bg-red-500/20 text-slate-600 hover:text-red-500 rounded-xl">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
