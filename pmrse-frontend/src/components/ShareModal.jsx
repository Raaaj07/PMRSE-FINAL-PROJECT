import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Share2, Search, Calendar, AlertCircle } from 'lucide-react'
import api from '../api/api'
import toast from 'react-hot-toast'

export default function ShareModal({ file, onClose, onShared }) {
  const [username, setUsername] = useState('')
  const [canDownload, setCanDownload] = useState(true)
  const [expiresAt, setExpiresAt] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [sharedKeys, setSharedKeys] = useState(null)

  const handleShare = async (e) => {
    e.preventDefault()
    if (!username.trim()) { setError('Username is required'); return }
    setLoading(true)
    setError('')
    try {
      const { data } = await api.post('/share', {
        file_id: file.id,
        shared_with_username: username.trim(),
        can_download: canDownload,
        expires_at: expiresAt || null,
      })
      toast.success(`File shared with ${username}`)
      onShared?.()
      if (data.keys) {
        setSharedKeys(data.keys)
      } else {
        onClose()
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Share failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
        onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.9, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: 20 }}
          transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          className="glass-card w-full max-w-md p-6"
          onClick={e => e.stopPropagation()}
        >
          <div className="flex items-start justify-between mb-5">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-accent-indigo/20 rounded-lg">
                <Share2 className="w-5 h-5 text-accent-indigo-light" />
              </div>
              <div>
                <h3 className="text-text-primary font-semibold">Share File</h3>
                <p className="text-text-faint text-xs truncate max-w-[200px]">{file?.original_name}</p>
              </div>
            </div>
            <button onClick={onClose} className="text-text-faint hover:text-text-primary">
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleShare} className="space-y-4">
            {sharedKeys ? (
              <div className="space-y-4">
                <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl">
                  <h4 className="text-emerald-400 font-medium mb-3">Share Successful!</h4>
                  <p className="text-sm text-text-secondary mb-3">Please send these keys securely to <strong className="text-text-primary">@{username}</strong> so they can decrypt the file:</p>
                  <div className="space-y-2">
                    <div className="flex flex-col gap-1">
                      <span className="text-xs text-text-faint">Authorised Code:</span>
                      <span className="font-mono text-accent-cyan bg-bg-primary px-3 py-2 rounded border border-border-subtle select-all">{sharedKeys.authorised_code}</span>
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="text-xs text-text-faint">Private Key:</span>
                      <span className="font-mono text-rose-400 bg-bg-primary px-3 py-2 rounded border border-border-subtle select-all">{sharedKeys.private_key}</span>
                    </div>
                  </div>
                </div>
                <button type="button" onClick={onClose} className="btn-primary w-full py-2.5">Done</button>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-sm font-medium text-text-secondary mb-1.5">
                    Share with (username)
                  </label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-faint" />
                    <input
                      type="text" className="input-field pl-10"
                      placeholder="Enter username..."
                      value={username}
                      onChange={e => { setUsername(e.target.value); setError('') }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between py-3 px-4 bg-bg-elevated rounded-xl border border-border-subtle">
                  <div>
                    <p className="text-sm text-text-secondary font-medium">Allow Download</p>
                    <p className="text-xs text-text-faint">User can decrypt & download the file</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCanDownload(v => !v)}
                    className={`w-10 h-5 rounded-full transition-all relative ${canDownload ? 'bg-accent-indigo' : 'bg-bg-elevated border border-border-normal'}`}
                  >
                    <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full transition-all ${canDownload ? 'right-0.5' : 'left-0.5'}`} />
                  </button>
                </div>

                <div>
                  <label className="block text-sm font-medium text-text-secondary mb-1.5">
                    <Calendar className="w-3.5 h-3.5 inline mr-1" /> Expires at (optional)
                  </label>
                  <input
                    type="datetime-local" className="input-field"
                    value={expiresAt}
                    onChange={e => setExpiresAt(e.target.value)}
                    min={new Date().toISOString().slice(0, 16)}
                  />
                </div>

                {error && (
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                    className="flex items-center gap-2 p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400 text-sm">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" /> {error}
                  </motion.div>
                )}

                <div className="flex gap-3 pt-1">
                  <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
                  <button type="submit" disabled={loading} className="btn-primary flex-1">
                    {loading ? 'Sharing...' : <><Share2 className="w-4 h-4" /> Share File</>}
                  </button>
                </div>
              </>
            )}
          </form>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}
