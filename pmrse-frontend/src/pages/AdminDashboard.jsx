import { useState, useEffect } from 'react'
import { Users, HardDrive, Search, ListFilter, Send, Activity, ShieldCheck, Mail } from 'lucide-react'
import Navbar from '../components/Navbar'
import AuditLogTable from '../components/AuditLogTable'
import { SearchFrequencyChart, UploadFrequencyChart, FileTypePieChart, StorageBarChart } from '../components/StatsChart'
import api from '../api/api'
import toast from 'react-hot-toast'

export default function AdminDashboard() {
  const [stats, setStats] = useState(null)
  const [chartData, setChartData] = useState(null)
  const [users, setUsers] = useState([])
  const [auditLogs, setAuditLogs] = useState({ logs: [], total: 0, page: 1, pages: 1 })
  const [broadcastMsg, setBroadcastMsg] = useState('')
  const [broadcasting, setBroadcasting] = useState(false)
  const [loading, setLoading] = useState(true)

  // Audit filter states
  const [auditFilter, setAuditFilter] = useState({ action: '', status: '' })

  const fetchDashboardData = async () => {
    try {
      const [statsRes, charsRes, usersRes] = await Promise.all([
        api.get('/admin/stats'),
        api.get('/admin/chart-data'),
        api.get('/admin/users'),
      ])
      setStats(statsRes.data)
      setChartData(charsRes.data)
      setUsers(usersRes.data)
    } catch {
      toast.error('Failed to load admin dashboard')
    } finally {
      setLoading(false)
    }
  }

  const fetchAuditLogs = async (page = 1) => {
    try {
      const { data } = await api.get('/admin/audit-logs', {
        params: { page, limit: 10, ...auditFilter }
      })
      setAuditLogs(data)
    } catch { /* ignore */ }
  }

  useEffect(() => {
    fetchDashboardData()
  }, [])

  useEffect(() => {
    fetchAuditLogs(1)
  }, [auditFilter])

  const handleBroadcast = async (e) => {
    e.preventDefault()
    if (!broadcastMsg.trim()) return
    setBroadcasting(true)
    try {
      const { data } = await api.post('/admin/broadcast', { message: broadcastMsg, type: 'broadcast' })
      toast.success(data.message)
      setBroadcastMsg('')
    } catch (err) {
      toast.error('Broadcast failed')
    } finally {
      setBroadcasting(false)
    }
  }

  const toggleUserStatus = async (userId, currentStatus) => {
    try {
      const { data } = await api.patch(`/auth/users/${userId}/status`, { is_active: !currentStatus })
      setUsers(us => us.map(u => u._id === userId ? { ...u, is_active: data.is_active } : u))
      toast.success(`User ${data.username} ${data.is_active ? 'activated' : 'deactivated'}`)
    } catch {
      toast.error('Status update failed')
    }
  }

  const resetUser2FA = async (userId) => {
    if (!window.confirm('Are you sure you want to revoke 2FA for this user? They will need to set it up again.')) return;
    try {
      const { data } = await api.patch(`/auth/users/${userId}/revoke-otp`)
      setUsers(us => us.map(u => u._id === userId ? { ...u, otp_enabled: false } : u))
      toast.success(data.message)
    } catch {
      toast.error('Failed to revoke 2FA for user')
    }
  }

  const fmt = (b) => {
    if (!b) return '0 B'
    if (b < 1048576) return `${(b / 1024).toFixed(1)} KB`
    return `${(b / 1048576).toFixed(2)} MB`
  }

  if (loading) return <div className="min-h-screen bg-bg-primary pl-0 lg:pl-60 pr-0 pt-[57px] lg:pt-0" />

  return (
    <div className="min-h-screen pl-0 lg:pl-60 pr-0 pt-[57px] lg:pt-0">
      <Navbar />

      <main className="p-4 lg:p-8 space-y-6 max-w-[1600px] mx-auto">
        <header className="mb-6">
          <h1 className="text-3xl font-bold text-text-primary">System Administration</h1>
          <p className="text-text-muted mt-1">Global oversight, user management, and audit logs.</p>
        </header>

        {/* Top Stats Row */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          <div className="stat-card backdrop-blur-md bg-accent-indigo/5">
            <Users className="w-5 h-5 text-accent-indigo mb-1" />
            <span className="stat-label">Total Users</span>
            <span className="stat-value text-accent-indigo-light">{stats?.totalUsers || 0}</span>
          </div>
          <div className="stat-card backdrop-blur-md bg-accent-cyan/5">
            <HardDrive className="w-5 h-5 text-accent-cyan mb-1" />
            <span className="stat-label">Total Files</span>
            <span className="stat-value text-accent-cyan-light">{stats?.totalFiles || 0}</span>
          </div>
          <div className="stat-card backdrop-blur-md bg-emerald-500/5">
            <Search className="w-5 h-5 text-emerald-400 mb-1" />
            <span className="stat-label">Searches</span>
            <span className="stat-value text-emerald-400">{stats?.totalSearches || 0}</span>
          </div>
          <div className="stat-card backdrop-blur-md bg-fuchsia-500/5">
            <ListFilter className="w-5 h-5 text-fuchsia-400 mb-1" />
            <span className="stat-label">Index Entries</span>
            <span className="stat-value text-fuchsia-400">{stats?.totalIndexEntries || 0}</span>
          </div>
          <div className="stat-card backdrop-blur-md bg-amber-500/5 col-span-2 md:col-span-1 lg:col-span-1">
            <Activity className="w-5 h-5 text-amber-400 mb-1" />
            <span className="stat-label">Storage Used</span>
            <span className="stat-value text-amber-400">{fmt(stats?.storageUsed)}</span>
          </div>
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="glass-card p-5">
            <h3 className="text-sm font-semibold text-text-primary mb-4">Search & Upload Activity (30 Days)</h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-text-muted mb-2 text-center">Search Frequency</p>
                <SearchFrequencyChart data={chartData?.searchFrequency} />
              </div>
              <div>
                <p className="text-xs text-text-muted mb-2 text-center">Upload Frequency</p>
                <UploadFrequencyChart data={chartData?.uploadFrequency} />
              </div>
            </div>
          </div>
          <div className="glass-card p-5">
            <div className="grid grid-cols-2 gap-4 h-full">
              <div className="flex flex-col h-full border-r border-border-subtle pr-4">
                <h3 className="text-sm font-semibold text-text-primary mb-2">File Types</h3>
                <div className="flex-1 flex items-center"><FileTypePieChart data={chartData?.fileTypes} /></div>
              </div>
              <div className="flex flex-col h-full pl-2">
                <h3 className="text-sm font-semibold text-text-primary mb-2">Top Storage Users</h3>
                <div className="flex-1 flex items-center"><StorageBarChart data={chartData?.perUserStorage} /></div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* User Management */}
          <div className="lg:col-span-2 glass-card p-6 overflow-hidden flex flex-col">
            <h2 className="text-xl font-semibold text-text-primary mb-4 flex items-center gap-2">
              <Users className="w-5 h-5 text-accent-indigo" /> User Management
            </h2>
            <div className="overflow-x-auto rounded-xl border border-border-subtle flex-1">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Role</th>
                    <th>2FA</th>
                    <th>Files</th>
                    <th>Searches</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map(u => (
                    <tr key={u._id}>
                      <td>
                        <p className="text-text-primary text-sm font-medium">{u.username}</p>
                        <p className="text-text-faint text-xs">{u.email}</p>
                      </td>
                      <td>
                        {u.role === 'admin' ? <span className="badge-admin">Admin</span> :
                         u.role === 'owner' ? <span className="badge-owner">Owner</span> :
                         <span className="badge-searcher">Searcher</span>}
                      </td>
                      <td>
                        {u.otp_enabled ? 
                          <ShieldCheck className="w-4 h-4 text-emerald-400" /> : 
                          <span className="text-text-faint text-xs">—</span>}
                      </td>
                      <td><span className="text-text-secondary font-mono">{u.fileCount}</span></td>
                      <td><span className="text-text-secondary font-mono">{u.searchCount}</span></td>
                      <td>
                        {u.is_active ? 
                          <span className="badge-success">Active</span> : 
                          <span className="badge-failure">Inactive</span>}
                      </td>
                      <td>
                        <div className="flex items-center gap-2">
                          {u.role !== 'admin' && (
                            <button 
                              onClick={() => toggleUserStatus(u._id, u.is_active)}
                              className={`text-xs px-2 py-1 rounded font-medium border ${u.is_active ? 'border-rose-500/30 text-rose-400 hover:bg-rose-500/10' : 'border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10'}`}
                            >
                              {u.is_active ? 'Deactivate' : 'Activate'}
                            </button>
                          )}
                          {u.otp_enabled && (
                            <button
                              onClick={() => resetUser2FA(u._id)}
                              className="text-xs px-2 py-1 rounded font-medium border border-amber-500/30 text-amber-500 hover:bg-amber-500/10"
                              title="Revoke 2FA"
                            >
                              Reset 2FA
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Broadcast Area */}
          <div className="space-y-6 flex flex-col">
            <div className="glass-card p-6 border-accent-indigo/20 shadow-glow-indigo flex-shrink-0">
              <h2 className="text-lg font-semibold text-text-primary mb-3 flex items-center gap-2">
                <Mail className="w-5 h-5 text-accent-indigo-light" /> System Broadcast
              </h2>
              <form onSubmit={handleBroadcast}>
                <textarea 
                  className="input-field min-h-[100px] mb-3 resize-none text-sm"
                  placeholder="Enter message to send to all active users..."
                  value={broadcastMsg}
                  onChange={e => setBroadcastMsg(e.target.value)}
                />
                <button type="submit" disabled={broadcasting || !broadcastMsg.trim()} className="btn-primary w-full">
                  {broadcasting ? 'Sending...' : <><Send className="w-4 h-4" /> Send Broadcast</>}
                </button>
              </form>
            </div>
            
            <div className="glass-card p-5 bg-amber-500/5 border-amber-500/10">
              <h3 className="text-sm font-semibold text-amber-500 mb-2 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4" /> Security Reminders
              </h3>
              <ul className="text-xs text-amber-500/80 space-y-2 list-disc pl-4">
                <li>Verify unexpected admin logins in the audit log.</li>
                <li>Monitor storage limits to prevent DB bloating.</li>
                <li>Ensure MongoDB process has appropriate disk space for indices.</li>
              </ul>
            </div>
          </div>
        </div>

        {/* Global Audit Log */}
        <div className="glass-card p-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
            <h2 className="text-xl font-semibold text-text-primary flex items-center gap-2">
              <ListFilter className="w-5 h-5 text-accent-indigo" /> Global Audit Logs
            </h2>
            <div className="flex gap-2">
              <select 
                className="input-field py-1.5 px-3 h-9 text-xs w-32"
                value={auditFilter.action}
                onChange={e => setAuditFilter(f => ({ ...f, action: e.target.value }))}
              >
                <option value="">All Actions</option>
                <option value="LOGIN">Logins</option>
                <option value="UPLOAD_FILE">Uploads</option>
                <option value="SEARCH">Searches</option>
                <option value="DOWNLOAD">Downloads</option>
              </select>
              <select 
                className="input-field py-1.5 px-3 h-9 text-xs w-32"
                value={auditFilter.status}
                onChange={e => setAuditFilter(f => ({ ...f, status: e.target.value }))}
              >
                <option value="">All Statuses</option>
                <option value="success">Success</option>
                <option value="failure">Failure</option>
                <option value="warning">Warning</option>
              </select>
            </div>
          </div>
          
          <AuditLogTable 
            logs={auditLogs.logs} 
            total={auditLogs.total} 
            page={auditLogs.page} 
            pages={auditLogs.pages}
            onPageChange={fetchAuditLogs}
            loading={false}
          />
        </div>

      </main>
    </div>
  )
}
