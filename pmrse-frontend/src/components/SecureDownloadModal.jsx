import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Key, Download, ShieldCheck } from 'lucide-react'
import api from '../api/api'
import toast from 'react-hot-toast'

export default function SecureDownloadModal({ file, onClose }) {
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({
    authorised_code: '',
    private_key: ''
  })

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!formData.authorised_code || !formData.private_key) {
      return toast.error('Authorised Code and Private Key are required.')
    }

    setLoading(true)
    try {
      const response = await api.post(`/upload/download-secure/${file._id}`, formData, { responseType: 'blob' })
      const url = window.URL.createObjectURL(new Blob([response.data]))
      const a = document.createElement('a')
      a.href = url
      a.download = file.original_name
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
      toast.success('File decrypted and downloaded')
      onClose()
    } catch (err) {
      toast.error('Download failed. Incorrect code or key.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-bg-primary/80 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          className="glass-card w-full max-w-md overflow-hidden"
        >
          <div className="p-4 border-b border-border-subtle flex justify-between items-center bg-bg-elevated/50">
            <h3 className="font-semibold text-text-primary flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-accent-cyan" /> Secure Download
            </h3>
            <button onClick={onClose} className="p-1 hover:bg-bg-elevated rounded-md text-text-faint hover:text-text-primary transition-colors">
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-text-secondary pl-1">Authorised Code</label>
              <input
                type="text"
                className="input-field text-sm font-mono"
                placeholder="e.g. AUTH-XYZ"
                value={formData.authorised_code}
                onChange={e => setFormData({ ...formData, authorised_code: e.target.value })}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-text-secondary pl-1 flex items-center gap-1">
                <Key className="w-3 h-3 text-rose-400" /> Private Key
              </label>
              <input
                type="text"
                className="input-field text-sm font-mono border-rose-500/30 focus:border-rose-500"
                placeholder="e.g. PK-123456"
                value={formData.private_key}
                onChange={e => setFormData({ ...formData, private_key: e.target.value })}
              />
            </div>

            <div className="pt-2">
              <button type="submit" disabled={loading} className="btn-primary w-full flex items-center justify-center gap-2">
                {loading ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Download className="w-4 h-4" />}
                {loading ? 'Decrypting...' : 'Decrypt & Download'}
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  )
}
