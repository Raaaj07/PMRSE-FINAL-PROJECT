import axios from 'axios'
import toast from 'react-hot-toast'

const baseURL = import.meta.env.VITE_API_URL 
  ? `${import.meta.env.VITE_API_URL.replace(/\/$/, '')}/api`
  : '/api';

const api = axios.create({
  baseURL,
  timeout: 60000,
  headers: { 'Content-Type': 'application/json' },
})

// ─── Request interceptor: attach JWT ─────────────────────────────────────────
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('pmrse_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
}, (err) => Promise.reject(err))

// Prevents spamming multiple toasts/redirects if several requests
// (e.g. the Promise.all calls on the Shared Files page) all fail at once.
let sessionInvalidHandled = false

// ─── Response interceptor: handle 401 / 403 ──────────────────────────────────
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status
    const data = error.response?.data

    const isOtpRequired = data?.error === 'OTP verification required'
    const isDeactivated = status === 403 && (
      data?.account_deactivated === true ||
      data?.error === 'Account is deactivated'
    )

    // 401: expired/invalid token. 403 + account_deactivated: user was
    // auto-blocked (e.g. after an invalid Secure Download attempt). Both
    // cases mean the current session is no longer usable, so we clear it
    // and send the user back to login with a clear explanation instead of
    // letting every subsequent screen fail silently with generic
    // "failed to load" toasts.
    if ((status === 401 && !isOtpRequired) || isDeactivated) {
      if (!sessionInvalidHandled) {
        sessionInvalidHandled = true
        localStorage.removeItem('pmrse_token')
        localStorage.removeItem('pmrse_user')

        if (isDeactivated) {
          toast.error(
            data?.error || 'Your account has been deactivated. Contact an admin or file owner to be unblocked.',
            { duration: 8000 }
          )
        } else if (status === 401) {
          toast.error('Your session has expired. Please log in again.')
        }

        if (!window.location.pathname.includes('/login')) {
          window.location.href = '/login'
        }
      }
    }

    return Promise.reject(error)
  }
)

export default api