/**
 * ATEES Algorithm — Adaptive TF-IDF + Exponential Freshness Scoring
 *
 * matches: Array of { term_frequency, total_terms, file metadata with uploaded_at }
 * totalDocs: total number of documents in the collection
 * topK: number of top results to return
 */
function atees(matches, totalDocs, topK = 10) {
  if (!matches || matches.length === 0) return [];

  const docsWithTerm = matches.length;
  const idf = Math.log((totalDocs + 1) / (docsWithTerm + 1)) + 1;

  const now = Date.now();

  const scored = matches.map(match => {
    const tf = match.term_frequency / (match.total_terms || 1);
    const tfidf = tf * idf;

    const uploadedAt = match.uploaded_at
      ? new Date(match.uploaded_at).getTime()
      : now;
    const ageDays = (now - uploadedAt) / 86400000;
    const freshnessBoost = Math.exp(-ageDays / 30);

    const adaptiveScore = tfidf * 0.85 + freshnessBoost * 0.15;

    return {
      ...match,
      idf,
      tf,
      tfidf,
      freshnessBoost,
      adaptiveScore,
    };
  });

  // Sort descending by adaptiveScore
  scored.sort((a, b) => b.adaptiveScore - a.adaptiveScore);

  // Deduplicate by file_id (keep highest score per file across multi-keyword matches)
  const seen = new Set();
  const deduped = [];
  for (const item of scored) {
    const key = String(item.file_id || item._id);
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(item);
    }
    if (deduped.length >= topK) break;
  }

  return deduped;
}

module.exports = { atees };
