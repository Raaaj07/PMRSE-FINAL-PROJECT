import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Lock, Mail, Eye, EyeOff, Shield, KeyRound } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import api from '../api/api'
import toast from 'react-hot-toast'

export default function Login() {
  const [form, setForm] = useState({ email: '', password: '' })
  const [otpMode, setOtpMode] = useState(false)
  const [otpCode, setOtpCode] = useState('')
  const [tempToken, setTempToken] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState({})
  const { login } = useAuth()
  const navigate = useNavigate()

  const validate = () => {
    const e = {}
    if (!form.email) e.email = 'Email is required'
    else if (!/\S+@\S+\.\S+/.test(form.email)) e.email = 'Invalid email'
    if (!form.password) e.password = 'Password is required'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const handleLogin = async (e) => {
    e.preventDefault()
    if (!validate()) return
    setLoading(true)
    try {
      const { data } = await api.post('/auth/login', form)
      if (data.otp_required) {
        setTempToken(data.temp_token)
        setOtpMode(true)
        toast('Two-factor authentication required', { icon: '🔐' })
      } else {
        login(data.token, data.user)
        toast.success(`Welcome back, ${data.user.username}!`)
        navigate('/')
      }
    } catch (err) {
      toast.error(err.response?.data?.error || 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  const handleOTP = async (e) => {
    e.preventDefault()
    if (!otpCode || otpCode.length !== 6) {
      toast.error('Enter a 6-digit OTP code')
      return
    }
    setLoading(true)
    try {
      const { data } = await api.post('/auth/verify-otp', { temp_token: tempToken, code: otpCode })
      login(data.token, data.user)
      toast.success('OTP verified! Welcome back.')
      navigate('/')
    } catch (err) {
      toast.error(err.response?.data?.error || 'Invalid OTP')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-bg-primary flex items-center justify-center p-4"
      style={{
        backgroundImage: 'radial-gradient(ellipse at 30% 20%, rgba(99,102,241,0.12) 0%, transparent 50%), radial-gradient(ellipse at 70% 80%, rgba(6,182,212,0.08) 0%, transparent 50%)'
      }}>
      <motion.div
        initial={{ opacity: 0, y: 30, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: 'easeOut' }}
        className="w-full max-w-md"
      >
        {/* Logo */}
        <div className="text-center mb-8">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
            className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-accent-indigo to-accent-cyan mb-4 shadow-glow-indigo"
          >
            <Shield className="w-8 h-8 text-white" />
          </motion.div>
          <h1 className="text-3xl font-bold text-gradient-indigo">P-MRSE</h1>
          <p className="text-text-muted text-sm mt-1">Privacy-Preserving Secure Search</p>
        </div>

        <div className="glass-card p-8">
          <h2 className="text-xl font-semibold text-text-primary mb-6">
            {otpMode ? 'Two-Factor Authentication' : 'Sign in to your account'}
          </h2>

          {!otpMode ? (
            <form onSubmit={handleLogin} className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-1.5">Email</label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-faint" />
                  <input
                    type="email" className="input-field pl-10"
                    placeholder="you@example.com"
                    value={form.email}
                    onChange={e => { setForm(f => ({ ...f, email: e.target.value })); setErrors(e2 => ({ ...e2, email: '' })) }}
                  />
                </div>
                {errors.email && (
                  <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="text-xs text-rose-400 mt-1.5">{errors.email}</motion.p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-text-secondary mb-1.5">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-faint" />
                  <input
                    type={showPass ? 'text' : 'password'} className="input-field pl-10 pr-10"
                    placeholder="••••••••"
                    value={form.password}
                    onChange={e => { setForm(f => ({ ...f, password: e.target.value })); setErrors(e2 => ({ ...e2, password: '' })) }}
                  />
                  <button type="button" onClick={() => setShowPass(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-text-faint hover:text-text-muted">
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {errors.password && (
                  <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="text-xs text-rose-400 mt-1.5">{errors.password}</motion.p>
                )}
              </div>

              <button type="submit" disabled={loading} className="btn-primary w-full py-3">
                {loading ? (
                  <span className="flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Signing in...
                  </span>
                ) : 'Sign In'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleOTP} className="space-y-5">
              <div className="flex items-center gap-3 p-4 bg-accent-indigo/10 border border-accent-indigo/20 rounded-xl">
                <KeyRound className="w-5 h-5 text-accent-indigo-light flex-shrink-0" />
                <p className="text-sm text-text-secondary">Open your authenticator app and enter the 6-digit code.</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-text-secondary mb-1.5">OTP Code</label>
                <input
                  type="text" className="input-field text-center text-xl tracking-[0.5em] font-mono"
                  placeholder="000000" maxLength={6}
                  value={otpCode}
                  onChange={e => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                />
              </div>
              <button type="submit" disabled={loading} className="btn-primary w-full py-3">
                {loading ? 'Verifying...' : 'Verify Code'}
              </button>
              <button type="button" onClick={() => setOtpMode(false)} className="btn-secondary w-full">
                ← Back to login
              </button>
            </form>
          )}

          <p className="text-center text-sm text-text-muted mt-6">
            Don't have an account?{' '}
            <Link to="/register" className="text-accent-indigo-light hover:text-accent-indigo font-medium transition-colors">
              Create account
            </Link>
          </p>
        </div>

        <p className="text-center text-xs text-text-faint mt-6">
          🔒 End-to-end encrypted · Zero plaintext leakage
        </p>
      </motion.div>
    </div>
  )
}
