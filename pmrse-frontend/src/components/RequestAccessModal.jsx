import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Key, Send, ShieldCheck, ShieldAlert } from 'lucide-react'
import api from '../api/api'
import toast from 'react-hot-toast'

export default function RequestAccessModal({ file, onClose }) {
  const [loading, setLoading] = useState(false)
  const handleSubmit = async (e) => {
    e.preventDefault()

    setLoading(true)
    try {
      await api.post('/share/request-access', {
        file_id: file.file_id
      })
      toast.success('Access request sent successfully! Waiting for owner approval.')
      onClose()
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to request access')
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
              <ShieldCheck className="w-4 h-4 text-accent-cyan" /> Request File Access
            </h3>
            <button onClick={onClose} className="p-1 hover:bg-bg-elevated rounded-md text-text-faint hover:text-text-primary transition-colors">
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            <div className="p-3 bg-bg-elevated border border-border-subtle rounded-xl flex items-start gap-3 mb-2">
              <ShieldAlert className="w-5 h-5 text-accent-amber shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="text-text-primary font-medium">Restricted File</p>
                <p className="text-text-muted text-xs leading-relaxed mt-0.5">
                  You are requesting access to <strong>{file.original_name}</strong>. If the owner accepts your request, they will provide you with an authorised code and a private decryption key.
                </p>
              </div>
            </div>

            <div className="pt-2">
              <button type="submit" disabled={loading} className="btn-primary w-full flex items-center justify-center gap-2">
                {loading ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Send className="w-4 h-4" />}
                {loading ? 'Sending Request...' : 'Send Request to Owner'}
              </button>
            </div>
          </form>
        </motion.div>
      </div>
    </AnimatePresence>
  )
}
