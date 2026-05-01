import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import api from '../api/api'

const AuthContext = createContext(null)

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null)
  const [token, setToken] = useState(null)
  const [loading, setLoading] = useState(true)

  // Load persisted session on mount
  useEffect(() => {
    const savedToken = localStorage.getItem('pmrse_token')
    const savedUser = localStorage.getItem('pmrse_user')
    if (savedToken && savedUser) {
      try {
        setToken(savedToken)
        setUser(JSON.parse(savedUser))
      } catch {
        localStorage.removeItem('pmrse_token')
        localStorage.removeItem('pmrse_user')
      }
    }
    setLoading(false)
  }, [])

  const login = useCallback((tokenVal, userData) => {
    localStorage.setItem('pmrse_token', tokenVal)
    localStorage.setItem('pmrse_user', JSON.stringify(userData))
    setToken(tokenVal)
    setUser(userData)
  }, [])

  const logout = useCallback(() => {
    localStorage.removeItem('pmrse_token')
    localStorage.removeItem('pmrse_user')
    setToken(null)
    setUser(null)
  }, [])

  const refreshProfile = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/profile')
      setUser(data)
      localStorage.setItem('pmrse_user', JSON.stringify(data))
    } catch { /* ignore */ }
  }, [])

  const isAuthenticated = !!token && !!user
  const isOwner    = user?.role === 'owner'
  const isSearcher = user?.role === 'searcher'
  const isAdmin    = user?.role === 'admin'

  return (
    <AuthContext.Provider value={{
      user, token, loading,
      login, logout, refreshProfile,
      isAuthenticated, isOwner, isSearcher, isAdmin,
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
