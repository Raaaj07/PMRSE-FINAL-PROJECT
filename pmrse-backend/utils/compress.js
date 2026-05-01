const zlib = require('zlib');

// Common English stopwords to filter out during keyword extraction
const STOPWORDS = new Set([
  'a','an','the','and','or','but','in','on','at','to','for','of','with','by',
  'from','is','it','this','that','was','are','be','as','not','have','had',
  'has','he','she','they','we','you','i','my','your','his','her','its','our',
  'their','do','did','does','will','would','can','could','should','may',
  'might','must','shall','been','being','am','were','if','then','than','so',
  'no','yes','up','out','about','into','over','after','before','between',
  'through','during','very','just','also','more','such','what','when','who',
]);

/**
 * Compress a buffer using zlib deflate (sync)
 */
function compressBuffer(buf) {
  return zlib.deflateSync(buf);
}

/**
 * Decompress a zlib deflate buffer (sync)
 */
function decompressBuffer(buf) {
  return zlib.inflateSync(buf);
}

/**
 * Extract keywords from a text buffer/string.
 * Returns array of { keyword, frequency } objects (unique tokens, no stopwords).
 */
function extractKeywords(textOrBuffer) {
  const text = Buffer.isBuffer(textOrBuffer)
    ? textOrBuffer.toString('utf8', 0, Math.min(textOrBuffer.length, 500_000))
    : String(textOrBuffer);

  // Tokenize: keep only alphabetic words 3+ chars
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 3 && !STOPWORDS.has(w));

  // Count frequencies
  const freq = {};
  for (const token of tokens) {
    freq[token] = (freq[token] || 0) + 1;
  }

  const totalTerms = tokens.length || 1;

  // Return top 200 keywords by frequency
  return Object.entries(freq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 200)
    .map(([keyword, frequency]) => ({ keyword, frequency, totalTerms }));
}

module.exports = { compressBuffer, decompressBuffer, extractKeywords };
