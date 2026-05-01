import { useState, useRef, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Search, Zap, X } from 'lucide-react'

export default function SearchBar({ onSearch, loading }) {
  const [query, setQuery] = useState('')
  const debounceRef = useRef(null)

  // Debounced search (400ms)
  useEffect(() => {
    if (!query.trim()) return
    clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      const keywords = query.split(',').map(k => k.trim()).filter(Boolean)
      if (keywords.length > 0) onSearch(keywords, 'multi')
    }, 400)
    return () => clearTimeout(debounceRef.current)
  }, [query])

  const handleSubmit = (e) => {
    e.preventDefault()
    const keywords = query.split(',').map(k => k.trim()).filter(Boolean)
    if (keywords.length === 0) return
    clearTimeout(debounceRef.current)
    onSearch(keywords, 'multi')
  }

  return (
    <div className="glass-card p-5">

      {/* Search input */}
      <form onSubmit={handleSubmit}>
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-text-faint" />
          {loading && (
            <div className="absolute right-14 top-1/2 -translate-y-1/2">
              <div className="w-4 h-4 border-2 border-accent-indigo/30 border-t-accent-indigo rounded-full animate-spin" />
            </div>
          )}
          {query && (
            <button type="button" onClick={() => setQuery('')}
              className="absolute right-[52px] top-1/2 -translate-y-1/2 text-text-faint hover:text-text-muted">
              <X className="w-4 h-4" />
            </button>
          )}
          <input
            type="text"
            className="input-field pl-12 pr-24 h-12 text-base"
            placeholder="Search using keywords (comma separated)..."
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
          <button type="submit" disabled={!query.trim() || loading}
            className="absolute right-2 top-1/2 -translate-y-1/2 btn-primary py-1.5 px-3 text-sm disabled:opacity-40">
            <Zap className="w-3.5 h-3.5" />
          </button>
        </div>
      </form>
    </div>
  )
}
