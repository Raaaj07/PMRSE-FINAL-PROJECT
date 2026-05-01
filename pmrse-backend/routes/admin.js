const router = require('express').Router();
const User = require('../models/User');
const File = require('../models/File');
const EncryptedIndex = require('../models/EncryptedIndex');
const SearchLog = require('../models/SearchLog');
const AuditLog = require('../models/AuditLog');
const Notification = require('../models/Notification');
const { authenticate, requireRole } = require('../middleware/auth');

// GET /api/admin/stats
router.get('/stats', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const [totalUsers, totalFiles, totalSearches, totalIndexEntries] = await Promise.all([
      User.countDocuments(),
      File.countDocuments(),
      SearchLog.countDocuments(),
      EncryptedIndex.countDocuments(),
    ]);

    const storagePipeline = await File.aggregate([
      { $group: { _id: null, used: { $sum: '$compressed_size' }, original: { $sum: '$original_size' } } },
    ]);
    const storageUsed = storagePipeline[0]?.used || 0;
    const storageOriginal = storagePipeline[0]?.original || 0;

    res.json({ totalUsers, totalFiles, totalSearches, totalIndexEntries, storageUsed, storageOriginal });
  } catch (err) {
    res.status(500).json({ error: 'Failed to get admin stats' });
  }
});

// GET /api/admin/audit-logs — paginated + filtered
router.get('/audit-logs', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const { page = 1, limit = 20, action, status, userId } = req.query;
    const filter = {};
    if (action) filter.action = { $regex: action, $options: 'i' };
    if (status) filter.status = status;
    if (userId) filter.user_id = userId;

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [logs, total] = await Promise.all([
      AuditLog.find(filter)
        .populate('user_id', 'username email')
        .sort({ created_at: -1 })
        .skip(skip)
        .limit(parseInt(limit)),
      AuditLog.countDocuments(filter),
    ]);

    res.json({ logs, total, page: parseInt(page), pages: Math.ceil(total / parseInt(limit)) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to get audit logs' });
  }
});

// GET /api/admin/users — all users with activity info
router.get('/users', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const users = await User.find().select('-password_hash -otp_secret -private_key').lean();

    const enriched = await Promise.all(users.map(async (u) => {
      const [fileCount, searchCount] = await Promise.all([
        File.countDocuments({ owner_id: u._id }),
        SearchLog.countDocuments({ searcher_id: u._id }),
      ]);
      return { ...u, fileCount, searchCount };
    }));

    res.json(enriched);
  } catch (err) {
    res.status(500).json({ error: 'Failed to get users' });
  }
});

// POST /api/admin/broadcast — send notification to all users
router.post('/broadcast', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const { message, type } = req.body;
    if (!message) return res.status(400).json({ error: 'message is required' });

    const users = await User.find({ is_active: true }, { _id: 1 });
    const notifications = users.map(u => ({
      user_id: u._id,
      type: type || 'info',
      message,
    }));

    await Notification.insertMany(notifications, { ordered: false });
    if (req.io) {
      notifications.forEach(n => {
        req.io.to(n.user_id.toString()).emit('new_notification');
      });
    }
    res.json({ message: `Broadcast sent to ${users.length} users` });
  } catch (err) {
    res.status(500).json({ error: 'Broadcast failed' });
  }
});

// GET /api/admin/chart-data — charts for admin dashboard
router.get('/chart-data', authenticate, requireRole('admin'), async (req, res) => {
  try {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [uploadFreq, searchFreq, fileTypes, perUserStorage] = await Promise.all([
      File.aggregate([
        { $match: { uploaded_at: { $gte: thirtyDaysAgo } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$uploaded_at' } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      SearchLog.aggregate([
        { $match: { searched_at: { $gte: thirtyDaysAgo } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$searched_at' } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      File.aggregate([
        { $group: { _id: '$file_type', count: { $sum: 1 } } },
      ]),
      File.aggregate([
        { $group: { _id: '$owner_id', totalSize: { $sum: '$compressed_size' } } },
        {
          $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'owner' },
        },
        { $unwind: '$owner' },
        { $project: { username: '$owner.username', totalSize: 1, _id: 0 } },
        { $sort: { totalSize: -1 } },
        { $limit: 10 },
      ]),
    ]);

    res.json({
      uploadFrequency: uploadFreq.map(d => ({ date: d._id, count: d.count })),
      searchFrequency: searchFreq.map(d => ({ date: d._id, count: d.count })),
      fileTypes: fileTypes.map(t => ({ type: t._id || 'unknown', count: t.count })),
      perUserStorage,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to get chart data' });
  }
});

module.exports = router;
