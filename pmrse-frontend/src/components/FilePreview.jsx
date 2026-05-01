import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Download, Share2, FileText, Image, Film, File, Archive, Music, Calendar, Clock, AlertCircle } from 'lucide-react'
import api from '../api/api'
import toast from 'react-hot-toast'

const getFileIcon = (type) => {
  if (type?.includes('image')) return <Image className="w-5 h-5 text-accent-cyan" />
  if (type?.includes('video')) return <Film className="w-5 h-5 text-accent-amber" />
  if (type?.includes('audio')) return <Music className="w-5 h-5 text-accent-indigo" />
  if (type?.includes('zip') || type?.includes('tar')) return <Archive className="w-5 h-5 text-text-muted" />
  if (type?.includes('pdf') || type?.includes('text') || type?.includes('doc')) return <FileText className="w-5 h-5 text-accent-indigo-light" />
  return <File className="w-5 h-5 text-text-muted" />
}

const fmt = (b) => {
  if (!b) return '0 B'
  if (b < 1024) return `${b} B`
  if (b < 1048576) return `${(b / 1024).toFixed(1)} KB`
  return `${(b / 1048576).toFixed(2)} MB`
}

export default function FilePreview({ fileId, onClose }) {
  const [loading, setLoading] = useState(true)
  const [fileInfo, setFileInfo] = useState(null)

  useEffect(() => {
    // We can get file info from the files list rather than a separate API call
    // This component is used as a detail view
    setLoading(false)
  }, [])

  const handleDownload = async () => {
    try {
      const response = await api.get(`/upload/download/${fileId}`, { responseType: 'blob' })
      const url = window.URL.createObjectURL(new Blob([response.data]))
      const a = document.createElement('a')
      a.href = url
      a.download = 'download'
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
      toast.success('File decrypted and downloaded')
    } catch {
      toast.error('Download failed')
    }
  }

  return (
    <div className="flex flex-col items-center gap-3 py-4 text-center">
      <div className="w-16 h-16 rounded-2xl bg-bg-elevated border border-border-subtle flex items-center justify-center">
        <File className="w-8 h-8 text-accent-indigo-light" />
      </div>
      <p className="text-text-muted text-sm">File ID: <code className="font-mono text-accent-indigo-light text-xs">{fileId}</code></p>
      <div className="flex items-center gap-2 p-3 bg-accent-indigo/10 border border-accent-indigo/20 rounded-xl text-sm text-text-secondary">
        <AlertCircle className="w-4 h-4 text-accent-indigo-light flex-shrink-0" />
        File is AES-256 encrypted. Download to decrypt locally.
      </div>
      <button onClick={handleDownload} className="btn-primary w-full mt-2">
        <Download className="w-4 h-4" /> Download & Decrypt
      </button>
    </div>
  )
}
