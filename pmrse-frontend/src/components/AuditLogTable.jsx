import { useState } from 'react'
import { motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react'

export default function AuditLogTable({ logs, total, page, pages, onPageChange, loading }) {
  const statusBadge = (s) => {
    if (s === 'success') return <span className="badge-success">✓ Success</span>
    if (s === 'failure') return <span className="badge-failure">✗ Failure</span>
    return <span className="badge-warning">⚠ Warning</span>
  }

  if (loading) {
    return (
      <div className="space-y-2">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="skeleton h-12 w-full" />
        ))}
      </div>
    )
  }

  return (
    <div>
      <div className="overflow-x-auto rounded-xl border border-border-subtle">
        <table className="data-table">
          <thead>
            <tr>
              <th>User</th>
              <th>Action</th>
              <th>Target</th>
              <th>IP</th>
              <th>Status</th>
              <th>Detail</th>
              <th>Time</th>
            </tr>
          </thead>
          <tbody>
            {logs?.length === 0 ? (
              <tr><td colSpan={7} className="text-center py-8 text-text-faint">No audit logs found</td></tr>
            ) : (
              logs?.map((log, i) => (
                <motion.tr key={log._id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.02 }}>
                  <td>
                    <span className="text-text-primary text-xs font-medium">
                      {log.user_id?.username || 'System'}
                    </span>
                  </td>
                  <td>
                    <code className="text-accent-indigo-light text-xs bg-accent-indigo/10 px-2 py-0.5 rounded">
                      {log.action}
                    </code>
                  </td>
                  <td>
                    <span className="text-text-muted text-xs truncate max-w-[120px] block" title={log.target}>
                      {log.target || '—'}
                    </span>
                  </td>
                  <td><span className="text-text-faint text-xs font-mono">{log.ip_address || '—'}</span></td>
                  <td>{statusBadge(log.status)}</td>
                  <td>
                    <span className="text-text-faint text-xs truncate max-w-[150px] block" title={log.detail}>
                      {log.detail || '—'}
                    </span>
                  </td>
                  <td>
                    <span className="text-text-faint text-xs whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString()}
                    </span>
                  </td>
                </motion.tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {pages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <p className="text-text-faint text-xs">{total} total entries</p>
          <div className="flex items-center gap-1">
            <button onClick={() => onPageChange(1)} disabled={page === 1}
              className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-white/5 disabled:opacity-30">
              <ChevronsLeft className="w-4 h-4" />
            </button>
            <button onClick={() => onPageChange(page - 1)} disabled={page === 1}
              className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-white/5 disabled:opacity-30">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs text-text-secondary px-2">Page {page} / {pages}</span>
            <button onClick={() => onPageChange(page + 1)} disabled={page === pages}
              className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-white/5 disabled:opacity-30">
              <ChevronRight className="w-4 h-4" />
            </button>
            <button onClick={() => onPageChange(pages)} disabled={page === pages}
              className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-white/5 disabled:opacity-30">
              <ChevronsRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
