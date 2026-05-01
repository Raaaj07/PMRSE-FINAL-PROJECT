import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import Login from './pages/Login'
import Register from './pages/Register'
import OwnerDashboard from './pages/OwnerDashboard'
import SearcherDashboard from './pages/SearcherDashboard'
import AdminDashboard from './pages/AdminDashboard'
import SharedFiles from './pages/SharedFiles'
import { AnimatePresence } from 'framer-motion'

const ProtectedRoute = ({ children, roles }) => {
  const { isAuthenticated, user, loading } = useAuth()
  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-bg-primary">
      <div className="flex flex-col items-center gap-4">
        <div className="w-12 h-12 border-2 border-accent-indigo border-t-transparent rounded-full animate-spin" />
        <p className="text-text-muted text-sm">Initializing P-MRSE...</p>
      </div>
    </div>
  )
  if (!isAuthenticated) return <Navigate to="/login" replace />
  if (roles && !roles.includes(user?.role)) return <Navigate to="/login" replace />
  return children
}

const RoleRouter = () => {
  const { user } = useAuth()
  if (user?.role === 'owner') return <Navigate to="/owner" replace />
  if (user?.role === 'admin') return <Navigate to="/admin" replace />
  return <Navigate to="/search" replace />
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AnimatePresence mode="wait">
          <Routes>
            <Route path="/login"    element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/" element={
              <ProtectedRoute><RoleRouter /></ProtectedRoute>
            } />
            <Route path="/owner" element={
              <ProtectedRoute roles={['owner','admin']}><OwnerDashboard /></ProtectedRoute>
            } />
            <Route path="/search" element={
              <ProtectedRoute roles={['searcher','owner','admin']}><SearcherDashboard /></ProtectedRoute>
            } />
            <Route path="/admin" element={
              <ProtectedRoute roles={['admin']}><AdminDashboard /></ProtectedRoute>
            } />
            <Route path="/shared" element={
              <ProtectedRoute><SharedFiles /></ProtectedRoute>
            } />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AnimatePresence>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
