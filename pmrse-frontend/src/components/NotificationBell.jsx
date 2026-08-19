import { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Bell, Check, CheckCheck, X, Inbox, Archive, MailOpen, AlertCircle, Info, CheckCircle2 } from 'lucide-react'
import api from '../api/api'
import { io } from 'socket.io-client'
import { useAuth } from '../context/AuthContext'
import toast from 'react-hot-toast'

export default function NotificationBell() {
  const { user } = useAuth()
  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [selectedNotification, setSelectedNotification] = useState(null)
  const ref = useRef(null)

  const fetchNotifications = async () => {
    try {
      const { data } = await api.get('/notify')
      setNotifications(data.notifications)
      setUnreadCount(data.unreadCount)
    } catch { /* ignore */ }
  }

  useEffect(() => {
    fetchNotifications()
    const interval = setInterval(fetchNotifications, 30000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    if (!user) return
    // Same reasoning as UploadZone.jsx: fall back to the current origin
    // instead of a hardcoded localhost URL, so this also works when the
    // frontend and backend are deployed together as a single service.
    const socket = io(import.meta.env.VITE_API_URL || window.location.origin, {
      query: { userId: (user._id || user.id) }
    })
    socket.on('new_notification', () => {
      fetchNotifications()
    })
    return () => socket.disconnect()
  }, [user])

  const markRead = async (id) => {
    try {
      await api.patch(`/notify/${id}/read`)
      setNotifications(n => n.map(x => x._id === id ? { ...x, is_read: true } : x))
      setUnreadCount(c => Math.max(0, c - 1))
    } catch { /* ignore */ }
  }

  const markAllRead = async () => {
    setLoading(true)
    try {
      await api.patch('/notify/read-all')
      setNotifications(n => n.map(x => ({ ...x, is_read: true })))
      setUnreadCount(0)
      toast.success('All notifications marked as read')
    } catch { /* ignore */ } finally { setLoading(false) }
  }

  const getIcon = (type) => {
    switch (type) {
      case 'success': return <CheckCircle2 className="w-4 h-4 text-emerald-400" />
      case 'error': return <AlertCircle className="w-4 h-4 text-rose-400" />
      case 'warning': return <AlertCircle className="w-4 h-4 text-amber-400" />
      default: return <Info className="w-4 h-4 text-accent-indigo-light" />
    }
  }

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="relative p-2 rounded-lg text-text-muted hover:text-text-primary hover:bg-white/5 transition-all group"
      >
        <Bell className="w-4 h-4 group-hover:scale-110 transition-transform" />
        <AnimatePresence>
          {unreadCount > 0 && (
            <motion.span
              key="badge"
              initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}
              className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-rose-500 rounded-full flex items-center justify-center text-white text-[9px] font-bold shadow-lg"
            >
              {unreadCount > 9 ? '9+' : unreadCount}
            </motion.span>
          )}
        </AnimatePresence>
      </button>

      <AnimatePresence>
        {open && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100]"
            />

            {/* Sidebar Panel */}
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed right-0 top-0 bottom-0 w-full sm:w-[450px] bg-bg-card border-l border-border-subtle z-[101] flex flex-col shadow-2xl"
            >
              {/* Header */}
              <div className="flex items-center justify-between px-6 py-5 border-b border-border-subtle bg-bg-elevated/30">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-accent-indigo/10 rounded-lg">
                    <Inbox className="w-5 h-5 text-accent-indigo" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-text-primary">Mailbox</h2>
                    <p className="text-xs text-text-faint">{unreadCount} unread messages</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {unreadCount > 0 && (
                    <button
                      onClick={markAllRead}
                      disabled={loading}
                      title="Mark all as read"
                      className="p-2 hover:bg-white/5 rounded-lg text-text-muted hover:text-emerald-400 transition-all"
                    >
                      <CheckCheck className="w-5 h-5" />
                    </button>
                  )}
                  <button
                    onClick={() => setOpen(false)}
                    className="p-2 hover:bg-white/5 rounded-lg text-text-muted hover:text-text-primary transition-all"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Body */}
              <div className="flex-1 overflow-y-auto no-scrollbar relative">
                <AnimatePresence mode="wait">
                  {!selectedNotification ? (
                    /* Inbox List */
                    <motion.div
                      key="list"
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -20 }}
                      className="divide-y divide-border-subtle/50"
                    >
                      {notifications.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-64 text-text-faint p-10 text-center">
                          <Archive className="w-12 h-12 mb-4 opacity-20" />
                          <p className="text-sm">Your mailbox is empty</p>
                          <p className="text-xs mt-1">New activity will appear here</p>
                        </div>
                      ) : (
                        notifications.map(n => (
                          <div
                            key={n._id}
                            onClick={() => {
                              setSelectedNotification(n)
                              if (!n.is_read) markRead(n._id)
                            }}
                            className={`group flex items-start gap-4 px-6 py-5 cursor-pointer transition-all hover:bg-white/[0.03] relative ${!n.is_read ? 'bg-accent-indigo/5' : ''}`}
                          >
                            {!n.is_read && (
                              <div className="absolute left-0 top-0 bottom-0 w-1 bg-accent-indigo" />
                            )}
                            <div className="mt-1 flex-shrink-0">
                              {getIcon(n.type)}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex justify-between items-start mb-1">
                                <span className={`text-[10px] font-bold uppercase tracking-wider ${!n.is_read ? 'text-accent-indigo-light' : 'text-text-faint'}`}>
                                  {n.type}
                                </span>
                                <span className="text-[10px] text-text-faint">
                                  {new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </div>
                              <p className={`text-sm truncate ${!n.is_read ? 'text-text-primary font-semibold' : 'text-text-secondary'}`}>
                                {n.message}
                              </p>
                              <p className="text-xs text-text-faint mt-1 line-clamp-1">
                                Click to read details...
                              </p>
                            </div>
                          </div>
                        ))
                      )}
                    </motion.div>
                  ) : (
                    /* Detail View */
                    <motion.div
                      key="detail"
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 20 }}
                      className="p-8 space-y-6"
                    >
                      <button
                        onClick={() => setSelectedNotification(null)}
                        className="flex items-center gap-2 text-xs text-accent-indigo-light hover:text-accent-indigo transition-colors mb-4"
                      >
                        <Archive className="w-3 h-3 rotate-180" /> Back to Inbox
                      </button>

                      <div className="space-y-4">
                        <div className="flex items-center gap-3">
                          {getIcon(selectedNotification.type)}
                          <span className="text-xs font-bold uppercase tracking-wider text-text-faint">
                            {selectedNotification.type} Notification
                          </span>
                        </div>
                        <h3 className="text-xl font-bold text-text-primary leading-tight">
                          {selectedNotification.message}
                        </h3>
                        <div className="flex items-center gap-2 py-3 border-y border-border-subtle/50 text-[11px] text-text-faint">
                          <MailOpen className="w-3.5 h-3.5" />
                          <span>Received on {new Date(selectedNotification.created_at).toLocaleString()}</span>
                        </div>
                        <div className="bg-bg-elevated/50 rounded-2xl p-6 border border-border-subtle/50">
                          <p className="text-sm text-text-secondary leading-relaxed whitespace-pre-wrap">
                            This is a secure system notification regarding your recent activity in the P-MRSE platform. 
                            {selectedNotification.type === 'success' ? ' Your action was processed successfully and verified against the encrypted index.' : ''}
                          </p>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Footer */}
              <div className="p-6 border-t border-border-subtle bg-bg-elevated/30 text-center">
                <p className="text-[10px] text-text-faint font-mono uppercase tracking-[0.2em]">
                  Encrypted System Notifications
                </p>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  )
}