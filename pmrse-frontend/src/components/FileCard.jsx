import { motion } from 'framer-motion'
import { FileText, Image, Film, Music, Archive, File, Download, Share2, Trash2, ShieldCheck, Calendar, HardDrive, ArrowDown } from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../api/api'

const getFileIcon = (type) => {
  if (type?.includes('image')) return <Image className="w-5 h-5 text-accent-cyan" />
  if (type?.includes('video')) return <Film className="w-5 h-5 text-accent-amber" />
  if (type?.includes('audio')) return <Music className="w-5 h-5 text-accent-indigo" />
  if (type?.includes('zip') || type?.includes('tar')) return <Archive className="w-5 h-5 text-text-muted" />
  if (type?.includes('pdf') || type?.includes('text') || type?.includes('doc')) return <FileText className="w-5 h-5 text-accent-indigo-light" />
  return <File className="w-5 h-5 text-text-muted" />
}

const fmt = (bytes) => {
  if (!bytes) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1048576).toFixed(2)} MB`
}

export default function FileCard({ file, onDelete, onShare }) {
  const compression = parseFloat(file.compression_ratio || 0)

  const handleDownload = async () => {
    try {
      const response = await api.get(`/upload/download/${file.id}`, { responseType: 'blob' })
      const url = window.URL.createObjectURL(new Blob([response.data]))
      const a = document.createElement('a')
      a.href = url
      a.download = file.original_name
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
      toast.success('File downloaded & decrypted')
    } catch (err) {
      toast.error('Download failed: ' + (err.response?.data?.error || err.message))
    }
  }

  const handleDelete = async () => {
    if (!confirm(`Delete "${file.original_name}"?`)) return
    try {
      await api.delete(`/upload/${file.id}`)
      toast.success('File deleted')
      onDelete?.(file.id)
    } catch (err) {
      toast.error(err.response?.data?.error || 'Delete failed')
    }
  }

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.2 }}
      className="glass-card p-5 group"
    >
      {/* Header */}
      <div className="flex items-start gap-3">
        <div className="p-2.5 bg-bg-elevated rounded-xl border border-border-subtle flex-shrink-0">
          {getFileIcon(file.file_type)}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-text-primary font-medium text-sm truncate" title={file.original_name}>
            {file.original_name}
          </p>
          <p className="text-text-faint text-xs mt-0.5">{file.file_type || 'Unknown type'}</p>
        </div>
        <div className="flex items-center gap-1">
          <ShieldCheck className="w-4 h-4 text-emerald-400" title="AES-256 + RSA-signed" />
          {file.is_shared && <Share2 className="w-3.5 h-3.5 text-accent-cyan" title="Shared" />}
        </div>
      </div>

      {/* Size + compression */}
      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="bg-bg-elevated rounded-lg p-3">
          <p className="text-text-faint text-xs">Original</p>
          <p className="text-text-secondary text-sm font-medium mt-0.5">{fmt(file.original_size)}</p>
        </div>
        <div className="bg-bg-elevated rounded-lg p-3">
          <p className="text-text-faint text-xs">Encrypted</p>
          <p className="text-text-secondary text-sm font-medium mt-0.5">{fmt(file.compressed_size)}</p>
        </div>
      </div>

      {/* Compression badge */}
      {compression > 0 && (
        <div className="flex items-center gap-2 mt-3">
          <ArrowDown className="w-3.5 h-3.5 text-emerald-400" />
          <span className="text-emerald-400 text-xs font-semibold">{compression}% space saved</span>
          <div className="flex-1 h-1 bg-bg-elevated rounded-full overflow-hidden">
            <div className="h-full bg-emerald-500/60 rounded-full" style={{ width: `${compression}%` }} />
          </div>
        </div>
      )}

      {/* Meta */}
      <div className="flex items-center gap-3 mt-3 text-xs text-text-faint">
        <div className="flex items-center gap-1">
          <Calendar className="w-3 h-3" />
          {new Date(file.uploaded_at).toLocaleDateString()}
        </div>
        {file.owner && (
          <div className="flex items-center gap-1 ml-auto">
            <HardDrive className="w-3 h-3" />
            {file.owner.username}
          </div>
        )}
      </div>

      {/* Encryption badge */}
      <div className="flex items-center gap-1.5 mt-3 py-1.5 px-3 bg-emerald-500/10 border border-emerald-500/20 rounded-lg">
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
        <span className="text-emerald-400 text-xs font-medium">AES-256-CBC · RSA-2048 signed</span>
      </div>

      {/* Actions */}
      <div className="flex gap-2 mt-4">
        <button onClick={handleDownload} className="btn-success flex-1 text-xs py-2">
          <Download className="w-3.5 h-3.5" /> Download
        </button>
        {onShare && (
          <button onClick={() => onShare(file)} className="btn-secondary text-xs py-2 px-3">
            <Share2 className="w-3.5 h-3.5" />
          </button>
        )}
        {onDelete && (
          <button onClick={handleDelete} className="btn-danger text-xs py-2 px-3">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </motion.div>
  )
}
