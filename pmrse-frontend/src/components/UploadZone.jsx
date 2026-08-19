import { useCallback, useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Upload, FileText, Image, Film, Music, Archive, File, CheckCircle2, Loader2 } from 'lucide-react'
import api from '../api/api'
import toast from 'react-hot-toast'
import { io } from 'socket.io-client'
import { useAuth } from '../context/AuthContext'

const getFileIcon = (type) => {
  if (type?.includes('image')) return <Image className="w-8 h-8 text-accent-cyan" />
  if (type?.includes('video')) return <Film className="w-8 h-8 text-accent-amber" />
  if (type?.includes('audio')) return <Music className="w-8 h-8 text-accent-indigo" />
  if (type?.includes('zip') || type?.includes('tar') || type?.includes('gz')) return <Archive className="w-8 h-8 text-text-muted" />
  if (type?.includes('pdf') || type?.includes('doc') || type?.includes('text')) return <FileText className="w-8 h-8 text-accent-indigo-light" />
  return <File className="w-8 h-8 text-text-muted" />
}

const STEPS = ['Uploading to server', 'Reading', 'Extracting features', 'Compressing', 'Encrypting (AES)', 'Uploading to MinIO', 'Indexing keywords', 'Done']

export default function UploadZone({ onUploaded }) {
  const { user } = useAuth()
  const [dragging, setDragging] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [step, setStep] = useState(0)
  const [preview, setPreview] = useState(null)
  const [manualKeywords, setManualKeywords] = useState('')
  const [uploadComplete, setUploadComplete] = useState(false)

  useEffect(() => {
    if (!user) return
    // If VITE_API_URL is set (e.g. frontend and backend deployed as two
    // separate services), connect to that. Otherwise assume the backend is
    // served from the same origin as the frontend (single combined
    // deployment) and let socket.io connect relative to the current page.
    const socket = io(import.meta.env.VITE_API_URL || window.location.origin, {
      query: { userId: (user._id || user.id) }
    })

    const resetUpload = () => { setUploading(false); setPreview(null); setStep(0); setUploadComplete(false); }

    socket.on(`progress_${user._id || user.id}`, ({ progress }) => {
      if (progress.step === 'reading') setStep(1)
      if (progress.step === 'extracting') setStep(2)
      if (progress.step === 'compressing') setStep(3)
      if (progress.step === 'encrypting') setStep(4)
      if (progress.step === 'uploading') setStep(5)
      if (progress.step === 'indexing') setStep(6)
      if (progress.step === 'complete') {
        setStep(STEPS.length - 1)
        toast.success('File secured and indexed!')
        onUploaded?.()
        setUploadComplete(true)
      }
      if (progress.step === 'failed') {
        toast.error(progress.error || 'Upload processing failed. Please try again.')
        resetUpload()
      }
    })
    return () => socket.disconnect()
  }, [user, onUploaded])

  const handleFile = useCallback(async (file) => {
    if (!file) return
    if (!manualKeywords.trim()) {
      return toast.error('Please enter at least one manual keyword before selecting a file.')
    }

    setPreview({ name: file.name, size: file.size, type: file.type })
    setStep(0)
    setUploading(true)
    setUploadComplete(false)

    const formData = new FormData()
    formData.append('file', file)
    if (manualKeywords.trim()) {
      formData.append('manual_keywords', manualKeywords)
    }
    try {
      const { data } = await api.post('/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      toast.success(data.message || 'Processing asynchronously...')
      // Safety: if no socket progress received within 3 min, reset
      setTimeout(() => {
        setUploading(prev => {
          if (prev) toast.error('Upload timed out. Please check server and try again.')
          return false
        })
        setPreview(null)
        setStep(0)
      }, 3 * 60 * 1000)
    } catch (err) {
      toast.error(err.response?.data?.error || 'Upload failed')
      setUploading(false)
      setPreview(null)
      setStep(0)
    }
  }, [onUploaded, manualKeywords])

  const onDrop = useCallback((e) => {
    e.preventDefault()
    setDragging(false)
    const file = e.dataTransfer.files[0]
    if (file) handleFile(file)
  }, [handleFile])

  const onInputChange = (e) => {
    const file = e.target.files[0]
    if (file) handleFile(file)
    e.target.value = ''
  }

  const fmt = (bytes) => {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / 1024 / 1024).toFixed(2)} MB`
  }

  return (
    <div className="glass-card p-6">
      <h3 className="text-base font-semibold text-text-primary mb-4 flex items-center gap-2">
        <Upload className="w-4 h-4 text-accent-indigo" /> Upload Encrypted File
      </h3>

      {uploadComplete ? (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-6 space-y-4 text-center">
          <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
          <div>
            <h4 className="text-text-primary font-medium text-lg">Upload Successful</h4>
            <p className="text-text-secondary text-sm">Your file <span className="text-accent-indigo-light">{preview?.name}</span> has been securely encrypted and indexed.</p>
          </div>
          <button 
            onClick={() => {
              setUploading(false);
              setPreview(null);
              setStep(0);
              setUploadComplete(false);
              setManualKeywords('');
            }}
            className="mt-4 px-6 py-2 bg-bg-elevated border border-border-normal hover:border-accent-indigo text-text-primary rounded-lg text-sm font-medium transition-colors"
          >
            Upload another file
          </button>
        </div>
      ) : !uploading ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-text-secondary">Manual Keywords <span className="text-rose-400">*</span></label>
            <input 
              type="text" 
              placeholder="e.g. confidential, financial, report (comma separated)"
              className="input-field text-sm"
              value={manualKeywords}
              onChange={e => setManualKeywords(e.target.value)}
            />
            <p className="text-[10px] text-text-faint">These will be combined with auto-extracted keywords.</p>
          </div>

          <label
          onDragEnter={() => setDragging(true)}
          onDragLeave={() => setDragging(false)}
          onDragOver={e => e.preventDefault()}
          onDrop={onDrop}
          className={`flex flex-col items-center justify-center gap-4 rounded-xl border-2 border-dashed p-10 cursor-pointer transition-all duration-300 ${dragging ? 'dropzone-active border-accent-indigo' : 'border-border-normal hover:border-accent-indigo/50 hover:bg-accent-indigo/5'}`}
        >
          <motion.div animate={{ y: dragging ? -6 : 0 }} transition={{ type: 'spring' }}>
            <Upload className="w-12 h-12 text-text-faint" />
          </motion.div>
          <div className="text-center">
            <p className="text-text-secondary font-medium">Drop file here or <span className="text-accent-indigo-light">browse</span></p>
            <p className="text-text-faint text-xs mt-1">Any file type · Max 50 MB · Encrypted before storage</p>
          </div>
          <input type="file" className="hidden" onChange={onInputChange} />
        </label>
        </div>
      ) : (
        <div className="rounded-xl border border-border-normal p-6 space-y-5">
          {preview && (
            <div className="flex items-center gap-4">
              {getFileIcon(preview.type)}
              <div>
                <p className="text-text-primary text-sm font-medium truncate max-w-xs">{preview.name}</p>
                <p className="text-text-faint text-xs">{fmt(preview.size)}</p>
              </div>
            </div>
          )}

          {/* Step progress */}
          <div className="space-y-2">
            {STEPS.map((label, i) => (
              <div key={label} className="flex items-center gap-3">
                <div className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 transition-all duration-300 ${
                  i < step ? 'bg-emerald-500' : i === step ? 'bg-accent-indigo' : 'bg-bg-elevated border border-border-normal'
                }`}>
                  {i < step ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                  ) : i === step ? (
                    <Loader2 className="w-3 h-3 text-white animate-spin" />
                  ) : null}
                </div>
                <span className={`text-sm transition-colors ${
                  i < step ? 'text-emerald-400' : i === step ? 'text-text-primary font-medium' : 'text-text-faint'
                }`}>{label}</span>
              </div>
            ))}
          </div>

          {/* Progress bar */}
          <div className="h-1.5 bg-bg-elevated rounded-full overflow-hidden">
            <motion.div
              className="h-full bg-gradient-to-r from-accent-indigo to-accent-cyan rounded-full"
              animate={{ width: `${(step / (STEPS.length - 1)) * 100}%` }}
              transition={{ duration: 0.5 }}
            />
          </div>
        </div>
      )}
    </div>
  )
}