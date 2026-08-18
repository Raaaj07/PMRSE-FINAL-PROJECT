import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Shield, Upload, Search, Share2, LayoutDashboard,
  LogOut, Menu, X, ChevronRight, Settings
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import NotificationBell from './NotificationBell'
import toast from 'react-hot-toast'

const navLinks = {
  owner: [
    { to: '/owner',  icon: Upload,        label: 'My Files' },
    { to: '/search', icon: Search,        label: 'Search' },
    { to: '/shared', icon: Share2,        label: 'Shared Files' },
  ],
  searcher: [
    { to: '/search', icon: Search,        label: 'Search' },
    { to: '/shared', icon: Share2,        label: 'Shared with Me' },
  ],
  admin: [
    { to: '/admin',  icon: LayoutDashboard, label: 'Admin Panel' },
    { to: '/owner',  icon: Upload,          label: 'File Manager' },
    { to: '/search', icon: Search,          label: 'Search' },
    { to: '/shared', icon: Share2,          label: 'Shared Files' },
  ],
}

export default function Navbar() {
  const { user, logout, isAdmin } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)

  const links = navLinks[user?.role] || []

  const handleLogout = () => {
    logout()
    toast('Signed out securely', { icon: '🔒' })
    navigate('/login')
  }

  const roleBadge = {
    owner:    <span className="badge-owner">Owner</span>,
    searcher: <span className="badge-searcher">Searcher</span>,
    admin:    <span className="badge-admin">Admin</span>,
  }[user?.role]

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col w-60 min-h-screen bg-bg-card border-r border-border-subtle fixed left-0 top-0 bottom-0 z-40">
        {/* Logo */}
        <div className="flex items-center gap-3 px-5 py-5 border-b border-border-subtle">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-accent-indigo to-accent-cyan flex items-center justify-center flex-shrink-0">
            <Shield className="w-4 h-4 text-white" />
          </div>
          <div>
            <span className="font-bold text-text-primary text-sm">P-MRSE</span>
            <p className="text-xs text-text-faint">Secure Search</p>
          </div>
        </div>

        {/* Nav links */}
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto no-scrollbar">
          {links.map(({ to, icon: Icon, label }) => (
            <Link
              key={to} to={to}
              className={`sidebar-link ${location.pathname === to ? 'active' : ''}`}
            >
              <Icon className="w-4 h-4 flex-shrink-0" />
              <span>{label}</span>
              {location.pathname === to && <ChevronRight className="w-3 h-3 ml-auto" />}
            </Link>
          ))}
        </nav>

        {/* User info */}
        <div className="border-t border-border-subtle p-3">
          <div className="flex items-center gap-3 px-3 py-2 rounded-xl bg-bg-elevated">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-accent-indigo to-accent-cyan flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
              {user?.username?.[0]?.toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-text-primary text-xs font-medium truncate">{user?.username}</p>
              <div className="mt-0.5">{roleBadge}</div>
            </div>
          </div>
          <div className="flex gap-2 mt-2 px-1">
            <NotificationBell />
            <button onClick={handleLogout}
              className="flex items-center gap-1.5 text-xs text-text-muted hover:text-rose-400 transition-colors ml-auto py-1.5 px-2 rounded-lg hover:bg-rose-500/10">
              <LogOut className="w-3.5 h-3.5" /> Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-50 bg-bg-card/90 backdrop-blur-glass border-b border-border-subtle px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-accent-indigo to-accent-cyan flex items-center justify-center">
            <Shield className="w-4 h-4 text-white" />
          </div>
          <span className="font-bold text-text-primary text-sm">P-MRSE</span>
        </div>
        <div className="flex items-center gap-2">
          <NotificationBell />
          <button onClick={() => setMobileOpen(v => !v)} className="p-2 text-text-muted hover:text-text-primary">
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, x: -300 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -300 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className="lg:hidden fixed top-[57px] left-0 bottom-0 w-72 z-40 bg-bg-card border-r border-border-subtle p-4 flex flex-col"
          >
            <nav className="space-y-1 flex-1">
              {links.map(({ to, icon: Icon, label }) => (
                <Link key={to} to={to}
                  onClick={() => setMobileOpen(false)}
                  className={`sidebar-link ${location.pathname === to ? 'active' : ''}`}>
                  <Icon className="w-4 h-4" />
                  <span>{label}</span>
                </Link>
              ))}
            </nav>
            <div className="border-t border-border-subtle pt-4">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-accent-indigo to-accent-cyan flex items-center justify-center text-white text-xs font-bold">
                  {user?.username?.[0]?.toUpperCase()}
                </div>
                <div>
                  <p className="text-text-primary text-xs font-medium">{user?.username}</p>
                  {roleBadge}
                </div>
              </div>
              <button onClick={handleLogout} className="btn-danger w-full text-sm py-2">
                <LogOut className="w-4 h-4" /> Sign out
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Overlay for mobile */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="lg:hidden fixed inset-0 z-30 bg-black/50"
            onClick={() => setMobileOpen(false)}
          />
        )}
      </AnimatePresence>
    </>
  )
}
