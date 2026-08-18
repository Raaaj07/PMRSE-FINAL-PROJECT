import React, { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Share2, Download, Trash2, ShieldAlert, ShieldBan, FileText, Calendar, Clock, UserIcon, Unlock } from 'lucide-react'
import Navbar from '../components/Navbar'
import api from '../api/api'
import toast from 'react-hot-toast'
import { useAuth } from '../context/AuthContext'
import SecureDownloadModal from '../components/SecureDownloadModal'

export default function SharedFiles() {
  const { isOwner, isAdmin } = useAuth()
  const [sharedWithMe, setSharedWithMe] = useState([])
  const [myShares, setMyShares] = useState([])
  const [incomingRequests, setIncomingRequests] = useState([])
  const [outgoingRequests, setOutgoingRequests] = useState([])
  const [loading, setLoading] = useState(true)
  const [secureDownloadFile, setSecureDownloadFile] = useState(null)
  const [blockedUsers, setBlockedUsers] = useState([])

  const fetchShares = async () => {
    try {
      if (isOwner || isAdmin) {
        const [meRes, myRes, inReqRes, outReqRes, blockedRes] = await Promise.all([
          api.get('/share/shared-with-me'),
          api.get('/share/my-shares'),
          api.get('/share/requests/incoming'),
          api.get('/share/requests/outgoing'),
          api.get('/auth/blocked-users')
        ])
        setSharedWithMe(meRes.data)
        setMyShares(myRes.data)
        setIncomingRequests(inReqRes.data)
        setOutgoingRequests(outReqRes.data)
        setBlockedUsers(blockedRes.data)
      } else {
        const [meRes, outReqRes] = await Promise.all([
          api.get('/share/shared-with-me'),
          api.get('/share/requests/outgoing')
        ])
        setSharedWithMe(meRes.data)
        setOutgoingRequests(outReqRes.data)
      }
    } catch {
      toast.error('Failed to load shared files')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchShares()
  }, [])

  const handleDownload = async (file) => {
    try {
      const response = await api.get(`/upload/download/${file._id}`, { responseType: 'blob' })
      const url = window.URL.createObjectURL(new Blob([response.data]))
      const a = document.createElement('a')
      a.href = url
      a.download = file.original_name
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
      toast.success('Decrypted and downloaded')
    } catch (err) {
      toast.error('Download failed. Ensure you have permission.')
    }
  }

  const handleRevoke = async (shareId) => {
    try {
      await api.delete(`/share/${shareId}`)
      toast.success('Access revoked')
      setMyShares(ms => ms.filter(m => m._id !== shareId))
    } catch {
      toast.error('Failed to revoke access')
    }
  }

  const handleRequestAction = async (reqId, action) => {
    try {
      const res = await api.post(`/share/requests/${reqId}/${action}`)
      if (action === 'accept' && res.data.keys) {
        toast.success(
          `Request accepted! Generated Code: ${res.data.keys.authorised_code}`,
          { duration: 5000 }
        )
      } else {
        toast.success(`Request ${action}ed`)
      }
      if (action === 'reject') {
        setIncomingRequests(ir => ir.filter(r => r._id !== reqId))
      } else {
        fetchShares() // Refresh to show keys and new share
      }
    } catch {
      toast.error(`Failed to ${action} request`)
    }
  }

  const handleUnblock = async (userId) => {
    if (!window.confirm('Are you sure you want to unblock this user?')) return
    try {
      const { data } = await api.patch(`/auth/users/${userId}/unblock`)
      toast.success(data.message)
      setBlockedUsers(bu => bu.filter(u => u._id !== userId))
    } catch {
      toast.error('Failed to unblock user')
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

      <main className="p-4 lg:p-8 flex flex-col items-center max-w-[1200px] mx-auto w-full gap-8">
        <header className="w-full">
          <h1 className="text-3xl font-bold text-text-primary">Shared Ecosystem</h1>
          <p className="text-text-muted mt-1">Files shared securely with you, and files you manage.</p>
        </header>

        <section className="w-full space-y-4">
          <h2 className="text-xl font-semibold text-text-primary flex items-center gap-2">
            <Share2 className="w-5 h-5 text-accent-cyan" /> Shared with Me
          </h2>
          
          {sharedWithMe.length === 0 ? (
            <div className="glass-card p-12 text-center border-dashed border-border-subtle flex flex-col items-center">
               <ShieldAlert className="w-12 h-12 text-text-faint mb-3" />
               <p className="text-text-secondary font-medium">No files shared with you</p>
               <p className="text-text-faint text-xs mt-1">When someone shares a file with you, it will appear here.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <AnimatePresence>
                {sharedWithMe.map(share => {
                  const file = share.file_id
                  if (!file) return null // If file was deleted but share remains somehow
                  return (
                    <motion.div 
                      key={share._id}
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      className="glass-card p-5 flex flex-col"
                    >
                      <div className="flex items-start gap-3">
                        <div className="p-2.5 bg-bg-elevated rounded-xl">
                          <FileText className="w-5 h-5 text-accent-cyan" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-text-primary font-medium text-sm truncate" title={file.original_name}>
                            {file.original_name}
                          </p>
                          <p className="text-text-faint text-xs">{fmt(file.original_size)}</p>
                        </div>
                      </div>
                      
                      <div className="bg-bg-elevated rounded-lg p-3 mt-4 space-y-2">
                        <div className="flex items-center gap-2 text-xs text-text-muted">
                          <UserIcon className="w-3.5 h-3.5" /> Shared by: <span className="text-text-secondary font-medium">{share.shared_by?.username}</span>
                        </div>
                        <div className="flex items-center gap-2 text-[10px] text-text-faint">
                          <Calendar className="w-3 h-3" /> {new Date(share.created_at).toLocaleDateString()}
                          {share.expires_at && (
                            <span className="flex items-center gap-1 ml-auto text-amber-400/80">
                              <Clock className="w-3 h-3" /> Expires: {new Date(share.expires_at).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 pt-4 border-t border-border-subtle flex">
                        {share.can_download ? (
                          <button onClick={() => setSecureDownloadFile(file)} className="btn-success flex-1 text-xs py-2">
                            <Download className="w-3.5 h-3.5" /> Secure Download
                          </button>
                        ) : (
                          <div className="text-center w-full text-xs text-text-faint py-2 bg-bg-elevated rounded-lg border border-border-subtle">
                            Download not permitted
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )
                })}
              </AnimatePresence>
            </div>
          )}
        </section>

        {(isOwner || isAdmin) && (
          <section className="w-full space-y-4">
            <h2 className="text-xl font-semibold text-text-primary flex items-center gap-2">
              <Share2 className="w-5 h-5 text-accent-indigo" /> Files I've Shared
            </h2>
            
            {myShares.length === 0 ? (
              <div className="glass-card p-12 text-center border-dashed border-border-subtle flex flex-col items-center">
                 <Share2 className="w-12 h-12 text-text-faint mb-3" />
                 <p className="text-text-secondary font-medium">You haven't shared any files</p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border-subtle bg-bg-card w-full">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>File Name</th>
                      <th>Shared With</th>
                      <th>Permissions</th>
                      <th>Expires At</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {myShares.map(share => (
                      <tr key={share._id}>
                        <td>
                          <p className="text-sm font-medium text-text-primary truncate max-w-[200px]" title={share.file_id?.original_name}>
                            {share.file_id?.original_name || 'Deleted File'}
                          </p>
                        </td>
                        <td>
                          <span className="text-xs bg-accent-indigo/10 text-accent-indigo-light px-2 py-1 rounded-md">
                            @{share.shared_with?.username}
                          </span>
                        </td>
                        <td>
                          <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${share.can_download ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
                            {share.can_download ? 'Download' : 'View Only (Restricted)'}
                          </span>
                        </td>
                        <td>
                          <span className="text-xs text-text-muted">
                            {share.expires_at ? new Date(share.expires_at).toLocaleString() : 'Never'}
                          </span>
                        </td>
                        <td>
                          <button 
                            onClick={() => handleRevoke(share._id)}
                            className="flex items-center gap-1 text-xs text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 px-2 py-1 rounded transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Revoke
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {(isOwner || isAdmin) && (
          <section className="w-full space-y-4">
            <h2 className="text-xl font-semibold text-text-primary flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-accent-amber" /> Incoming Access Requests
            </h2>
            
            {incomingRequests.length === 0 ? (
              <div className="glass-card p-8 text-center border-dashed border-border-subtle flex flex-col items-center">
                 <p className="text-text-secondary font-medium">No pending requests</p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border-subtle bg-bg-card w-full">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>File Name</th>
                      <th>Requester</th>
                      <th>Status / Auth Code</th>
                      <th>Actions / Keys</th>
                    </tr>
                  </thead>
                  <tbody>
                    {incomingRequests.filter(req => req.file_id).map(req => (
                      <tr key={req._id}>
                        <td>
                          <p className="text-sm font-medium text-text-primary truncate max-w-[200px]">
                            {req.file_id?.original_name}
                          </p>
                        </td>
                        <td>
                          <span className="text-xs bg-accent-indigo/10 text-accent-indigo-light px-2 py-1 rounded-md">
                            @{req.requester_id?.username}
                          </span>
                        </td>
                        <td>
                          {req.status === 'pending' ? (
                            <span className="text-xs font-mono text-text-faint bg-bg-elevated px-2 py-1 rounded border border-border-subtle">
                              Pending
                            </span>
                          ) : (
                            <span className="text-xs font-mono text-accent-cyan bg-bg-primary px-2 py-1 rounded border border-border-subtle">
                              {req.authorised_code}
                            </span>
                          )}
                        </td>
                        <td>
                          {req.status === 'pending' ? (
                            <div className="flex gap-2">
                              <button onClick={() => handleRequestAction(req._id, 'accept')} className="btn-success py-1 px-3 text-xs">Accept</button>
                              <button onClick={() => handleRequestAction(req._id, 'reject')} className="btn-danger py-1 px-3 text-xs bg-rose-500/10 text-rose-400 hover:bg-rose-500/20">Reject</button>
                            </div>
                          ) : (
                            <div className="flex flex-col gap-1">
                              <span className="text-[10px] text-text-faint">Private Key:</span>
                              <span className="text-xs font-mono text-rose-400 bg-bg-primary px-2 py-1 rounded border border-border-subtle">{req.generated_private_key}</span>
                              <span className="text-[10px] text-emerald-400">Share these securely!</span>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        <section className="w-full space-y-4">
          <h2 className="text-xl font-semibold text-text-primary flex items-center gap-2">
            <Clock className="w-5 h-5 text-accent-indigo-light" /> My Sent Requests
          </h2>
          
          {outgoingRequests.length === 0 ? (
            <div className="glass-card p-8 text-center border-dashed border-border-subtle flex flex-col items-center">
               <p className="text-text-secondary font-medium">You haven't requested any files</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border-subtle bg-bg-card w-full">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>File Name</th>
                    <th>Owner</th>
                    <th>Date Sent</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {outgoingRequests.filter(req => req.file_id).map(req => (
                    <React.Fragment key={req._id}>
                      <tr>
                        <td>
                          <p className="text-sm font-medium text-text-primary truncate max-w-[200px]">
                            {req.file_id?.original_name}
                          </p>
                        </td>
                        <td>
                          <span className="text-xs text-text-secondary">
                            @{req.owner_id?.username}
                          </span>
                        </td>
                        <td>
                          <span className="text-xs text-text-muted">
                            {new Date(req.created_at).toLocaleDateString()}
                          </span>
                        </td>
                        <td>
                          <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${
                            req.status === 'accepted' ? 'bg-emerald-500/20 text-emerald-400' : 
                            req.status === 'rejected' ? 'bg-rose-500/20 text-rose-400' : 
                            'bg-amber-500/20 text-amber-400'
                          }`}>
                            {req.status}
                          </span>
                        </td>
                      </tr>
                      {req.status === 'accepted' && (
                        <tr className="bg-bg-elevated/30">
                          <td colSpan="4" className="py-2">
                            <div className="flex items-center gap-4 text-xs">
                              <span className="text-emerald-400 font-medium">Access Granted!</span>
                              <span className="text-text-muted italic ml-auto">Please contact the owner to receive your private key and authorised code.</span>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {(isOwner || isAdmin) && (
          <section className="w-full space-y-4">
            <h2 className="text-xl font-semibold text-text-primary flex items-center gap-2">
              <ShieldBan className="w-5 h-5 text-rose-400" /> Blocked Users
            </h2>
            
            {blockedUsers.length === 0 ? (
              <div className="glass-card p-8 text-center border-dashed border-border-subtle flex flex-col items-center">
                 <p className="text-text-secondary font-medium">No blocked users</p>
                 <p className="text-text-faint text-xs mt-1">Users who attempt unauthorized access will be automatically blocked and appear here.</p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border-subtle bg-bg-card w-full">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>Email</th>
                      <th>Role</th>
                      <th>Joined</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {blockedUsers.map(u => (
                      <tr key={u._id}>
                        <td>
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-full bg-rose-500/20 flex items-center justify-center text-rose-400 text-xs font-bold flex-shrink-0">
                              {u.username?.[0]?.toUpperCase()}
                            </div>
                            <span className="text-sm font-medium text-text-primary">{u.username}</span>
                          </div>
                        </td>
                        <td><span className="text-xs text-text-muted">{u.email}</span></td>
                        <td>
                          <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${
                            u.role === 'owner' ? 'bg-accent-indigo/20 text-accent-indigo-light' :
                            u.role === 'admin' ? 'bg-amber-500/20 text-amber-400' :
                            'bg-accent-cyan/20 text-accent-cyan-light'
                          }`}>
                            {u.role}
                          </span>
                        </td>
                        <td><span className="text-xs text-text-muted">{new Date(u.createdAt).toLocaleDateString()}</span></td>
                        <td>
                          <button 
                            onClick={() => handleUnblock(u._id)}
                            className="flex items-center gap-1.5 text-xs text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10 px-3 py-1.5 rounded-lg transition-colors font-medium border border-emerald-500/30"
                          >
                            <Unlock className="w-3.5 h-3.5" /> Unblock
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </main>

      {secureDownloadFile && (
        <SecureDownloadModal
          file={secureDownloadFile}
          onClose={() => setSecureDownloadFile(null)}
        />
      )}
    </div>
  )
}
