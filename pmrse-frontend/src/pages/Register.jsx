import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { User, Mail, Lock, Eye, EyeOff, Shield, ChevronDown } from 'lucide-react'
import api from '../api/api'
import toast from 'react-hot-toast'

const Field = ({ name, label, type = 'text', icon: Icon, placeholder, extra, form, setForm, errors, setErrors }) => (
  <div>
    <label className="block text-sm font-medium text-text-secondary mb-1.5">{label}</label>
    <div className="relative">
      <Icon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-faint" />
      <input
        type={type} className={`input-field pl-10 ${extra || ''}`}
        placeholder={placeholder}
        value={form[name]}
        onChange={ev => { setForm(f => ({ ...f, [name]: ev.target.value })); setErrors(er => ({ ...er, [name]: '' })) }}
      />
    </div>
    {errors[name] && (
      <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="text-xs text-rose-400 mt-1.5">{errors[name]}</motion.p>
    )}
  </div>
)

export default function Register() {
  const [form, setForm] = useState({ username: '', email: '', password: '', confirmPassword: '', role: 'searcher' })
  const [showPass, setShowPass] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState({})
  const navigate = useNavigate()

  const validate = () => {
    const e = {}
    if (!form.username || form.username.length < 3) e.username = 'Username must be at least 3 characters'
    if (!form.email || !/\S+@\S+\.\S+/.test(form.email)) e.email = 'Valid email required'
    if (!form.password || form.password.length < 6) e.password = 'Password must be at least 6 characters'
    if (form.password !== form.confirmPassword) e.confirmPassword = 'Passwords do not match'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!validate()) return
    setLoading(true)
    try {
      await api.post('/auth/register', { username: form.username, email: form.email, password: form.password, role: form.role })
      toast.success('Account created! You can now sign in.')
      navigate('/login')
    } catch (err) {
      toast.error(err.response?.data?.error || 'Registration failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-bg-primary flex items-center justify-center p-4"
      style={{ backgroundImage: 'radial-gradient(ellipse at 70% 20%, rgba(6,182,212,0.1) 0%, transparent 50%), radial-gradient(ellipse at 30% 80%, rgba(99,102,241,0.08) 0%, transparent 50%)' }}>
      <motion.div
        initial={{ opacity: 0, y: 30, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-md"
      >
        {/* Logo */}
        <div className="text-center mb-8">
          <motion.div
            initial={{ scale: 0 }} animate={{ scale: 1 }}
            transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
            className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-accent-cyan to-accent-indigo mb-4"
          >
            <Shield className="w-8 h-8 text-white" />
          </motion.div>
          <h1 className="text-3xl font-bold text-gradient-indigo">P-MRSE</h1>
          <p className="text-text-muted text-sm mt-1">Create your secure account</p>
        </div>

        <div className="glass-card p-8">
          <h2 className="text-xl font-semibold text-text-primary mb-6">Register</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Field name="username" label="Username" icon={User} placeholder="johndoe" form={form} setForm={setForm} errors={errors} setErrors={setErrors} />
            <Field name="email" label="Email" type="email" icon={Mail} placeholder="you@example.com" form={form} setForm={setForm} errors={errors} setErrors={setErrors} />

            <div>
              <label className="block text-sm font-medium text-text-secondary mb-1.5">Role</label>
              <div className="relative">
                <select
                  className="input-field appearance-none pr-10 cursor-pointer"
                  value={form.role}
                  onChange={e => setForm(f => ({ ...f, role: e.target.value }))}
                >
                  <option value="searcher">Searcher — search encrypted files</option>
                  <option value="owner">Owner — upload & manage files</option>
                </select>
                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-faint pointer-events-none" />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-text-secondary mb-1.5">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-faint" />
                <input type={showPass ? 'text' : 'password'} className="input-field pl-10 pr-10"
                  placeholder="••••••••" value={form.password}
                  onChange={e => { setForm(f => ({ ...f, password: e.target.value })); setErrors(er => ({ ...er, password: '' })) }} />
                <button type="button" onClick={() => setShowPass(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-text-faint hover:text-text-muted">
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {errors.password && <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="text-xs text-rose-400 mt-1.5">{errors.password}</motion.p>}
            </div>

            <div>
              <label className="block text-sm font-medium text-text-secondary mb-1.5">Confirm Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-faint" />
                <input type="password" className="input-field pl-10" placeholder="••••••••"
                  value={form.confirmPassword}
                  onChange={e => { setForm(f => ({ ...f, confirmPassword: e.target.value })); setErrors(er => ({ ...er, confirmPassword: '' })) }} />
              </div>
              {errors.confirmPassword && <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="text-xs text-rose-400 mt-1.5">{errors.confirmPassword}</motion.p>}
            </div>

            <div className="p-4 bg-bg-elevated rounded-xl border border-border-subtle">
              <p className="text-xs text-text-muted leading-relaxed">
                🔐 An RSA-2048 key pair will be automatically generated for your account. All files are encrypted with AES-256 before storage.
              </p>
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full py-3 mt-2">
              {loading ? (
                <span className="flex items-center gap-2">
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Generating RSA keys & registering...
                </span>
              ) : 'Create Account'}
            </button>
          </form>

          <p className="text-center text-sm text-text-muted mt-6">
            Already have an account?{' '}
            <Link to="/login" className="text-accent-indigo-light hover:text-accent-indigo font-medium">Sign in</Link>
          </p>
        </div>
      </motion.div>
    </div>
  )
}
