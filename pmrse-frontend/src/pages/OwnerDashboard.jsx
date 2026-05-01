import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { HardDrive, FileText, PieChart as PieChartIcon, Key, Copy, Check, Upload, Trash2, Search } from 'lucide-react'
import Navbar from '../components/Navbar'
import UploadZone from '../components/UploadZone'
import FileCard from '../components/FileCard'
import ShareModal from '../components/ShareModal'
import OTPSetup from '../components/OTPSetup'
import { CompressionLineChart, FileTypePieChart } from '../components/StatsChart'
import api from '../api/api'
import { useAuth } from '../context/AuthContext'
import toast from 'react-hot-toast'

export default function OwnerDashboard() {
  const { user, refreshProfile } = useAuth()
  const [files, setFiles] = useState([])
  const [stats, setStats] = useState(null)
  const [loadingFiles, setLoadingFiles] = useState(true)
  const [shareFile, setShareFile] = useState(null)
  const [copiedPub, setCopiedPub] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [otpEnabled, setOtpEnabled] = useState(user?.otp_enabled || false)

  const fetchData = async () => {
    try {
      const [filesRes, statsRes] = await Promise.all([
        api.get('/upload/files'),
        api.get('/upload/stats'),
      ])
      setFiles(filesRes.data)
      setStats(statsRes.data)
    } catch {
      toast.error('Failed to load dashboard data')
    } finally {
      setLoadingFiles(false)
    }
  }

  useEffect(() => {
    fetchData()
    refreshProfile()
  }, [])

  useEffect(() => {
    if (user) setOtpEnabled(user.otp_enabled || false)
  }, [user?.otp_enabled])

  const handleCopyPublic = () => {
    if (!user?.public_key) return
    navigator.clipboard.writeText(user.public_key)
    setCopiedPub(true)
    setTimeout(() => setCopiedPub(false), 2000)
  }

  // Derived state
  const fmt = (bytes) => {
    if (!bytes) return '0 B'
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / 1048576).toFixed(2)} MB`
  }

  const filteredFiles = files.filter(f =>
    f.original_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    f.file_type?.toLowerCase().includes(searchQuery.toLowerCase())
  )

  const compressionData = files.slice(0, 10).map((f, i) => ({
    name: f.original_name.substring(0, 8) + '...',
    ratio: parseFloat(f.compression_ratio || 0)
  })).reverse() // show oldest first in chart left-to-right

  return (
    <div className="min-h-screen pl-0 lg:pl-60 pr-0 pt-[57px] lg:pt-0">
      <Navbar />

      <main className="p-4 lg:p-8 space-y-6 max-w-[1600px] mx-auto">
        <header className="mb-8">
          <h1 className="text-3xl font-bold text-text-primary">Owner Dashboard</h1>
          <p className="text-text-muted mt-1">Manage your encrypted files and monitor storage.</p>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Content (Left - 2cols) */}
          <div className="lg:col-span-2 space-y-6">
            <UploadZone onUploaded={fetchData} />

            <div className="glass-card p-6">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                <h2 className="text-xl font-semibold text-text-primary flex items-center gap-2">
                  <FileText className="w-5 h-5 text-accent-indigo" /> My Files
                </h2>
                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-faint" />
                  <input
                    type="text"
                    placeholder="Filter files..."
                    className="input-field pl-9 py-2 text-sm h-10"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
              </div>

              {loadingFiles ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {[...Array(4)].map((_, i) => <div key={i} className="skeleton h-48 w-full" />)}
                </div>
              ) : filteredFiles.length === 0 ? (
                <div className="text-center py-12 bg-bg-elevated/50 rounded-xl border border-border-subtle border-dashed">
                  <FileText className="w-12 h-12 text-text-faint mx-auto mb-3" />
                  <p className="text-text-muted font-medium">No files found</p>
                  <p className="text-text-faint text-xs mt-1">Upload a file to securely store it.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <AnimatePresence>
                    {filteredFiles.map((file, i) => (
                      <FileCard
                        key={file.id}
                        file={file}
                        onDelete={() => setFiles(fs => fs.filter(f => f.id !== file.id))}
                        onShare={setShareFile}
                      />
                    ))}
                  </AnimatePresence>
                </div>
              )}
            </div>
          </div>

          {/* Sidebar (Right - 1col) */}
          <div className="space-y-6">
            {/* Stats Overview */}
            <div className="grid grid-cols-2 gap-4">
              <div className="stat-card backdrop-blur-md bg-accent-cyan/10 border-accent-cyan/20">
                <HardDrive className="w-5 h-5 text-accent-cyan mb-1" />
                <span className="stat-label">Total Files</span>
                <span className="stat-value text-accent-cyan-light">{stats?.totalFiles || 0}</span>
              </div>
              <div className="stat-card backdrop-blur-md bg-emerald-500/10 border-emerald-500/20">
                <PieChartIcon className="w-5 h-5 text-emerald-400 mb-1" />
                <span className="stat-label">Space Saved</span>
                <span className="stat-value text-emerald-400">{stats?.spaceSavedPct || 0}%</span>
              </div>
              <div className="col-span-2 stat-card">
                <span className="stat-label">Original Content</span>
                <span className="text-lg font-semibold text-text-secondary">{fmt(stats?.totalOriginalSize)}</span>
                <div className="w-full bg-border-normal h-px my-1" />
                <span className="stat-label">Encrypted Size</span>
                <span className="text-lg font-semibold text-text-primary">{fmt(stats?.totalCompressedSize)}</span>
              </div>
            </div>

            {/* Charts */}
            {stats?.totalFiles > 0 && (
              <div className="glass-card p-5">
                <h3 className="text-sm font-semibold text-text-primary mb-4">Compression Performance</h3>
                <CompressionLineChart data={compressionData} />
              </div>
            )}



            {/* 2FA Setup / Revoke */}
            <div className={`glass-card p-5 relative overflow-hidden ${!otpEnabled ? 'border-amber-500/30 shadow-[0_0_20px_rgba(245,158,11,0.05)]' : 'border-emerald-500/30 shadow-[0_0_20px_rgba(16,185,129,0.05)]'}`}>
              {!otpEnabled && <div className="absolute top-0 left-0 w-1 h-full bg-amber-500" />}
              {otpEnabled && <div className="absolute top-0 left-0 w-1 h-full bg-emerald-500" />}
              <OTPSetup 
                isOtpEnabled={otpEnabled}
                onEnabled={() => {
                  setOtpEnabled(true)
                  fetchData()
                }} 
                onRevoked={() => {
                  setOtpEnabled(false)
                  fetchData()
                }}
              />
            </div>
          </div>
        </div>
      </main>

      {/* Share Modal */}
      {shareFile && (
        <ShareModal
          file={shareFile}
          onClose={() => setShareFile(null)}
          onShared={fetchData}
        />
      )}
    </div>
  )
}
