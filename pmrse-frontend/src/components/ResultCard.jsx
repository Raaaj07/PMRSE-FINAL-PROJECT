import { motion } from 'framer-motion'
import { Download, FileText, Image, Film, File, Archive, Music, Hash, TrendingUp, Clock, ShieldCheck } from 'lucide-react'
import api from '../api/api'
import toast from 'react-hot-toast'
import { useAuth } from '../context/AuthContext'
import { useState } from 'react'
import RequestAccessModal from './RequestAccessModal'
import SecureDownloadModal from './SecureDownloadModal'

const getFileIcon = (type) => {
  if (type?.includes('image')) return <Image className="w-5 h-5 text-accent-cyan" />
  if (type?.includes('video')) return <Film className="w-5 h-5 text-accent-amber" />
  if (type?.includes('audio')) return <Music className="w-5 h-5 text-accent-indigo" />
  if (type?.includes('zip') || type?.includes('tar')) return <Archive className="w-5 h-5 text-text-muted" />
  if (type?.includes('pdf') || type?.includes('text') || type?.includes('doc')) return <FileText className="w-5 h-5 text-accent-indigo-light" />
  return <File className="w-5 h-5 text-text-muted" />
}

const ScoreBar = ({ label, value, color, max = 1 }) => {
  const pct = Math.min(100, (value / max) * 100)
  return (
    <div className="flex items-center gap-2">
      <span className="text-text-faint text-[10px] w-16 flex-shrink-0">{label}</span>
      <div className="flex-1 h-1.5 bg-bg-elevated rounded-full overflow-hidden">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.7, delay: 0.2 }}
          className="h-full rounded-full"
          style={{ background: color }}
        />
      </div>
      <span className="text-[10px] font-mono text-text-muted w-14 text-right">{value?.toFixed(4)}</span>
    </div>
  )
}

export default function ResultCard({ result, rank }) {
  const { user } = useAuth()
  const { file_id, original_name, file_type, original_size, uploaded_at, owner, scores } = result
  const [showRequestModal, setShowRequestModal] = useState(false)
  const [showSecureModal, setShowSecureModal] = useState(false)

  const fmt = (b) => {
    if (!b) return '0 B'
    if (b < 1024) return `${b} B`
    if (b < 1048576) return `${(b / 1024).toFixed(1)} KB`
    return `${(b / 1048576).toFixed(2)} MB`
  }

  const handleDownload = async () => {
    try {
      const response = await api.get(`/upload/download/${file_id}`, { responseType: 'blob' })
      const url = window.URL.createObjectURL(new Blob([response.data]))
      const a = document.createElement('a')
      a.href = url
      a.download = original_name
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
      toast.success('File decrypted and downloaded')
    } catch (err) {
      toast.error('Download failed')
    }
  }

  const rankColor = rank === 1 ? '#fbbf24' : rank === 2 ? '#94a3b8' : rank === 3 ? '#b45309' : '#6366f1'

  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: rank * 0.06, duration: 0.3 }}
      className="glass-card p-5"
    >
      <div className="flex items-start gap-4">
        {/* Rank badge */}
        <div
          className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold text-white flex-shrink-0"
          style={{ background: `${rankColor}30`, border: `2px solid ${rankColor}60`, color: rankColor }}
        >
          {rank}
        </div>

        <div className="flex-1 min-w-0">
          {/* File info */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {getFileIcon(file_type)}
              <div className="min-w-0">
                <p className="text-text-primary font-semibold text-sm truncate">{original_name}</p>
                <p className="text-text-faint text-xs">{fmt(original_size)} · {owner?.username}</p>
              </div>
            </div>
            {user && owner?._id === user._id ? (
              <button onClick={handleDownload} className="btn-primary py-1.5 px-3 text-xs flex-shrink-0">
                <Download className="w-3.5 h-3.5" /> Decrypt
              </button>
            ) : (
              <div className="flex gap-2">
                <button onClick={() => setShowSecureModal(true)} className="btn-secondary py-1.5 px-3 text-xs flex-shrink-0 border-border-normal bg-bg-elevated hover:bg-bg-card" title="Enter keys to download if you have them">
                  <Download className="w-3.5 h-3.5" /> Enter Keys
                </button>
                <button onClick={() => setShowRequestModal(true)} className="btn-primary py-1.5 px-3 text-xs flex-shrink-0 bg-accent-cyan hover:bg-accent-cyan-light text-bg-primary">
                  <ShieldCheck className="w-3.5 h-3.5" /> Request Access
                </button>
              </div>
            )}
          </div>

          {/* Primary score */}
          <div className="mt-3 flex items-center gap-3">
            <div className="flex items-center gap-1.5 bg-accent-indigo/15 border border-accent-indigo/25 rounded-lg px-3 py-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-accent-indigo-light" />
              <span className="text-accent-indigo-light text-xs font-semibold">ATEES: {scores.adaptiveScore?.toFixed(4)}</span>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-text-muted">
              <Clock className="w-3 h-3" />
              {new Date(uploaded_at).toLocaleDateString()}
            </div>
          </div>

          {/* Score breakdown */}
          <div className="mt-3 space-y-1.5 p-3 bg-bg-elevated rounded-xl">
            <p className="text-[10px] text-text-faint uppercase tracking-wider mb-2">Score Breakdown</p>
            <ScoreBar label="TF-IDF" value={scores.tfidf} color="#6366f1" max={2} />
            <ScoreBar label="Freshness" value={scores.freshnessBoost} color="#06b6d4" max={1} />
            <div className="border-t border-border-subtle pt-1.5 mt-1.5">
              <ScoreBar label="Adaptive" value={scores.adaptiveScore} color="linear-gradient(90deg,#6366f1,#06b6d4)" max={2} />
            </div>
          </div>

          {/* Additional stats */}
          <div className="flex gap-4 mt-3 text-[10px] text-text-faint">
            <span className="flex items-center gap-1"><Hash className="w-3 h-3" /> TF: {scores.tf?.toFixed(4)}</span>
            <span>IDF: {scores.idf?.toFixed(4)}</span>
          </div>
        </div>
      </div>
      
      {showRequestModal && (
        <RequestAccessModal 
          file={result} 
          onClose={() => setShowRequestModal(false)} 
        />
      )}

      {showSecureModal && (
        <SecureDownloadModal
          file={{ _id: file_id, original_name }} // Construct basic file object needed for modal
          onClose={() => setShowSecureModal(false)}
        />
      )}
    </motion.div>
  )
}
