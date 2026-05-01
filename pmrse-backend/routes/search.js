const router = require('express').Router();
const File = require('../models/File');
const EncryptedIndex = require('../models/EncryptedIndex');
const FileShare = require('../models/FileShare');
const SearchLog = require('../models/SearchLog');
const { authenticate } = require('../middleware/auth');
const { generateTrapdoor, sha256 } = require('../utils/crypto');
const { fuzzyMatch } = require('../utils/fuzzy');
const { atees } = require('../utils/atees');

const TOP_K = parseInt(process.env.TOP_K || '10');

// POST /api/search
router.post('/', authenticate, async (req, res) => {
  try {
    let { keywords, mode } = req.body;
    if (!keywords || !Array.isArray(keywords) || keywords.length === 0) {
      return res.status(400).json({ error: 'keywords array is required' });
    }
    mode = ['single', 'multi', 'fuzzy'].includes(mode) ? mode : 'single';

    // Generate trapdoors for all keywords
    const trapdoorMap = {};
    for (const kw of keywords) {
      const td = generateTrapdoor(kw);
      trapdoorMap[td] = kw;
    }
    let trapdoorsToSearch = Object.keys(trapdoorMap);

    if (mode === 'fuzzy') {
      // Fetch all unique keyword shadows for fuzzy matching
      const allShadows = await EncryptedIndex.find({}, { keyword_shadow: 1, trapdoor: 1 }).lean();
      const extraTrapdoors = [];
      for (const kw of keywords) {
        const matches = fuzzyMatch(kw, allShadows);
        for (const m of matches) {
          if (!trapdoorMap[m.trapdoor]) {
            trapdoorMap[m.trapdoor] = m.keyword_shadow;
            extraTrapdoors.push(m.trapdoor);
          }
        }
      }
      trapdoorsToSearch = [...new Set([...trapdoorsToSearch, ...extraTrapdoors])];
    }

    // Total document count for IDF
    const totalDocs = await File.countDocuments();

    // Match trapdoors in encrypted_index across ALL files so users can request access
    let indexMatches = await EncryptedIndex.find({
      trapdoor: { $in: trapdoorsToSearch }
    })
      .populate({
        path: 'file_id',
        select: '-encrypted_data',
        populate: { path: 'owner_id', select: 'username email' },
      })
      .lean();

    // Flatten to ATEES format, excluding files owned by the searcher
    const ateesInput = indexMatches
      .filter(m => m.file_id && m.file_id.owner_id._id.toString() !== req.user._id.toString())
      .map(m => ({
        file_id: m.file_id._id,
        original_name: m.file_id.original_name,
        file_type: m.file_id.file_type,
        original_size: m.file_id.original_size,
        compressed_size: m.file_id.compressed_size,
        uploaded_at: m.file_id.uploaded_at,
        owner: m.file_id.owner_id,
        term_frequency: m.term_frequency,
        total_terms: m.total_terms,
        trapdoor: m.trapdoor,
      }));

    const ranked = atees(ateesInput, totalDocs, TOP_K);

    // Log search — only store trapdoor hash, never keyword
    const combinedTrapdoor = sha256(trapdoorsToSearch.join(','));
    await SearchLog.create({
      searcher_id: req.user._id,
      trapdoor_hash: combinedTrapdoor,
      results_count: ranked.length,
      search_type: mode,
    });

    const results = ranked.map((r, idx) => ({
      rank: idx + 1,
      file_id: r.file_id,
      original_name: r.original_name,
      file_type: r.file_type,
      original_size: r.original_size,
      compressed_size: r.compressed_size,
      uploaded_at: r.uploaded_at,
      owner: r.owner,
      scores: {
        adaptiveScore: parseFloat(r.adaptiveScore?.toFixed(6) || 0),
        tfidf: parseFloat(r.tfidf?.toFixed(6) || 0),
        freshnessBoost: parseFloat(r.freshnessBoost?.toFixed(6) || 0),
        tf: parseFloat(r.tf?.toFixed(6) || 0),
        idf: parseFloat(r.idf?.toFixed(6) || 0),
      },
    }));

    res.json({ mode, keywords_count: keywords.length, results_count: results.length, results });
  } catch (err) {
    console.error('Search error:', err);
    res.status(500).json({ error: 'Search failed: ' + err.message });
  }
});

// GET /api/search/logs — last 20 search logs (trapdoors only)
router.get('/logs', authenticate, async (req, res) => {
  try {
    const query = req.user.role === 'admin' ? {} : { searcher_id: req.user._id };
    const logs = await SearchLog.find(query)
      .populate('searcher_id', 'username')
      .sort({ searched_at: -1 })
      .limit(20)
      .lean();

    const masked = logs.map(l => ({
      ...l,
      trapdoor_hash: '****' + l.trapdoor_hash.slice(-4),
    }));
    res.json(masked);
  } catch (err) {
    res.status(500).json({ error: 'Failed to get logs' });
  }
});

// GET /api/search/stats — admin
router.get('/stats', authenticate, async (req, res) => {
  try {
    const totalSearches = await SearchLog.countDocuments();
    const avgResults = await SearchLog.aggregate([
      { $group: { _id: null, avg: { $avg: '$results_count' } } },
    ]);

    // Last 30 days frequency
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const frequency = await SearchLog.aggregate([
      { $match: { searched_at: { $gte: thirtyDaysAgo } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$searched_at' } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    const modeStats = await SearchLog.aggregate([
      { $group: { _id: '$search_type', count: { $sum: 1 } } },
    ]);

    res.json({
      totalSearches,
      avgResultsPerSearch: avgResults[0]?.avg?.toFixed(2) || 0,
      searchFrequency: frequency.map(f => ({ date: f._id, count: f.count })),
      modeStats,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to get search stats' });
  }
});

module.exports = router;
