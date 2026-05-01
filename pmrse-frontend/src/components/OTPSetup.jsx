import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { QrCode, Copy, CheckCircle, Shield, RefreshCw, ChevronRight, ShieldOff } from 'lucide-react'
import api from '../api/api'
import toast from 'react-hot-toast'

export default function OTPSetup({ isOtpEnabled, onEnabled, onRevoked }) {
  const [step, setStep] = useState(0) // 0=idle, 1=qr, 2=confirm, 3=done
  const [otpData, setOtpData] = useState(null)
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState(false)

  const setup = async () => {
    setLoading(true)
    try {
      const { data } = await api.post('/auth/setup-otp')
      setOtpData(data)
      setStep(1)
    } catch (err) {
      toast.error(err.response?.data?.error || 'Setup failed')
    } finally {
      setLoading(false)
    }
  }

  const enable = async (e) => {
    e.preventDefault()
    if (!code || code.length !== 6) { toast.error('Enter a 6-digit code'); return }
    setLoading(true)
    try {
      await api.post('/auth/enable-otp', { code })
      setStep(3)
      toast.success('Two-factor authentication enabled!')
      onEnabled?.()
    } catch (err) {
      toast.error(err.response?.data?.error || 'Invalid code')
    } finally {
      setLoading(false)
    }
  }

  const copySecret = () => {
    navigator.clipboard.writeText(otpData?.secret || '')
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const revoke = async () => {
    if (!window.confirm('Are you sure you want to revoke 2FA? This will decrease your account security.')) return
    setLoading(true)
    try {
      await api.post('/auth/revoke-otp')
      toast.success('Two-factor authentication revoked')
      setStep(0)
      setCode('')
      onRevoked?.()
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to revoke 2FA')
    } finally {
      setLoading(false)
    }
  }

  if (isOtpEnabled) {
    return (
      <div className="flex flex-col items-center gap-4 py-4 text-center">
        <div className="w-12 h-12 rounded-full bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center">
          <CheckCircle className="w-6 h-6 text-emerald-400" />
        </div>
        <div>
          <p className="text-text-primary font-semibold">2FA is Enabled</p>
          <p className="text-text-muted text-sm mt-1">Your account is secured with two-factor authentication.</p>
        </div>
        <button onClick={revoke} disabled={loading} className="btn-secondary px-6 text-rose-400 hover:text-rose-300 hover:border-rose-400/50">
          {loading ? 'Revoking...' : <><ShieldOff className="w-4 h-4" /> Revoke 2FA</>}
        </button>
      </div>
    )
  }

  if (step === 3) {
    return (
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <div className="w-12 h-12 rounded-full bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center">
          <CheckCircle className="w-6 h-6 text-emerald-400" />
        </div>
        <p className="text-text-primary font-semibold">2FA Enabled!</p>
        <p className="text-text-muted text-sm">Your account is now protected with two-factor authentication.</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {step === 0 && (
        <div className="flex flex-col items-center gap-4 py-4 text-center">
          <div className="w-12 h-12 rounded-xl bg-accent-indigo/20 border border-accent-indigo/30 flex items-center justify-center">
            <Shield className="w-6 h-6 text-accent-indigo-light" />
          </div>
          <div>
            <p className="text-text-primary font-medium">Add Two-Factor Authentication</p>
            <p className="text-text-muted text-sm mt-1">Use Google Authenticator or Authy for extra security.</p>
          </div>
          <button onClick={setup} disabled={loading} className="btn-primary px-6">
            {loading ? 'Setting up...' : <><QrCode className="w-4 h-4" /> Setup 2FA</>}
          </button>
        </div>
      )}

      {step === 1 && otpData && (
        <div className="space-y-4">
          <p className="text-text-secondary text-sm font-medium text-center">Scan this QR code with your authenticator app</p>
          <div className="flex justify-center">
            <div className="p-3 bg-white rounded-xl">
              <img src={otpData.qrCode} alt="OTP QR Code" className="w-44 h-44" />
            </div>
          </div>
          <div className="bg-bg-elevated rounded-xl p-4 border border-border-subtle">
            <p className="text-xs text-text-faint mb-2">Or enter manually:</p>
            <div className="flex items-center gap-2">
              <code className="text-xs font-mono text-accent-indigo-light flex-1 break-all">{otpData.secret}</code>
              <button onClick={copySecret} className="text-text-faint hover:text-text-primary ml-2 flex-shrink-0">
                {copied ? <CheckCircle className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <button onClick={() => setStep(2)} className="btn-primary w-full">
            I've scanned it <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {step === 2 && (
        <form onSubmit={enable} className="space-y-4">
          <p className="text-text-secondary text-sm font-medium text-center">
            Enter the 6-digit code from your authenticator app to confirm
          </p>
          <input
            type="text" className="input-field text-center text-2xl tracking-[0.5em] font-mono"
            placeholder="000000" maxLength={6}
            value={code}
            onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          />
          <div className="flex gap-3">
            <button type="button" onClick={() => setStep(1)} className="btn-secondary flex-1">
              <RefreshCw className="w-3.5 h-3.5" /> Back
            </button>
            <button type="submit" disabled={loading} className="btn-primary flex-1">
              {loading ? 'Verifying...' : <><CheckCircle className="w-4 h-4" /> Enable 2FA</>}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
