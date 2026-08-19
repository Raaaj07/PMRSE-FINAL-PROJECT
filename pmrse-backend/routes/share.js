const router = require('express').Router();
const File = require('../models/File');
const FileShare = require('../models/FileShare');
const FileAccessRequest = require('../models/FileAccessRequest');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { authenticate } = require('../middleware/auth');
const { logAction } = require('../middleware/audit');
const { sendShareNotification } = require('../utils/email');

// POST /api/share — share a file with another user
router.post('/', authenticate, async (req, res) => {
  try {
    const { file_id, shared_with_username, can_download, expires_at } = req.body;
    if (!file_id || !shared_with_username) {
      return res.status(400).json({ error: 'file_id and shared_with_username are required' });
    }

    const file = await File.findById(file_id);
    if (!file) return res.status(404).json({ error: 'File not found' });

    const isOwner = file.owner_id.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only the file owner can share it' });
    }

    const targetUser = await User.findOne({ username: shared_with_username });
    if (!targetUser) return res.status(404).json({ error: 'Target user not found' });
    if (targetUser._id.toString() === req.user._id.toString()) {
      return res.status(400).json({ error: 'Cannot share with yourself' });
    }

    // Check for existing share
    const existing = await FileShare.findOne({ file_id, shared_with: targetUser._id });
    if (existing) {
      await FileShare.findByIdAndUpdate(existing._id, {
        can_download: can_download !== false,
        expires_at: expires_at || null,
      });
    } else {
      await FileShare.create({
        file_id,
        shared_by: req.user._id,
        shared_with: targetUser._id,
        can_download: can_download !== false,
        expires_at: expires_at || null,
      });
    }

    // Generate keys
    const crypto = require('crypto');
    const generatedAuthCode = 'AUTH-' + crypto.randomBytes(3).toString('hex').toUpperCase();
    const generatedPrivateKey = 'PK-' + crypto.randomBytes(8).toString('hex');

    // Create an accepted FileAccessRequest so the receiver can download it securely and see it in their outgoing requests
    await FileAccessRequest.findOneAndUpdate(
      { file_id, requester_id: targetUser._id },
      { 
        owner_id: req.user._id,
        status: 'accepted',
        authorised_code: generatedAuthCode,
        generated_private_key: generatedPrivateKey
      },
      { upsert: true, new: true }
    );

    // Mark file as shared
    await File.findByIdAndUpdate(file_id, { is_shared: true });

    // Notify recipient
    await Notification.create({
      user_id: targetUser._id,
      type: 'success',
      message: `${req.user.username} shared "${file.original_name}" with you. The owner will send you the keys privately.`,
    });

    // Send share notification email asynchronously without blocking the response
    sendShareNotification(targetUser.email, req.user.username, file.original_name).catch((err) => {
      console.error('Failed to send share notification email:', err.message);
    });

    await logAction({
      userId: req.user._id, action: 'SHARE_FILE',
      target: `${file.original_name} → ${shared_with_username}`, status: 'success',
    });

    res.status(201).json({ 
      message: `File shared with ${shared_with_username}`,
      keys: {
        authorised_code: generatedAuthCode,
        private_key: generatedPrivateKey
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Share failed: ' + err.message });
  }
});

// GET /api/share/my-shares — files I have shared
router.get('/my-shares', authenticate, async (req, res) => {
  try {
    const shares = await FileShare.find({ shared_by: req.user._id })
      .populate('file_id', 'original_name file_type original_size uploaded_at')
      .populate('shared_with', 'username email')
      .sort({ created_at: -1 });
    res.json(shares);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch shares' });
  }
});

// GET /api/share/shared-with-me — files shared with me
router.get('/shared-with-me', authenticate, async (req, res) => {
  try {
    const shares = await FileShare.find({
      shared_with: req.user._id,
      $or: [{ expires_at: null }, { expires_at: { $gt: new Date() } }],
    })
      .populate({ path: 'file_id', select: '-encrypted_data', populate: { path: 'owner_id', select: 'username email' } })
      .populate('shared_by', 'username email')
      .sort({ created_at: -1 });
    res.json(shares);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch shares' });
  }
});

// DELETE /api/share/:shareId — revoke share
router.delete('/:shareId', authenticate, async (req, res) => {
  try {
    const share = await FileShare.findById(req.params.shareId).populate('file_id', 'owner_id original_name');
    if (!share) return res.status(404).json({ error: 'Share not found' });

    const isOwner = share.file_id?.owner_id?.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied' });
    }

    await FileShare.findByIdAndDelete(req.params.shareId);

    // Check if still shared with anyone
    const remainingShares = await FileShare.countDocuments({ file_id: share.file_id._id });
    if (remainingShares === 0) {
      await File.findByIdAndUpdate(share.file_id._id, { is_shared: false });
    }

    await logAction({
      userId: req.user._id, action: 'REVOKE_SHARE',
      target: share.file_id?.original_name, status: 'success',
    });

    res.json({ message: 'Share revoked' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to revoke share' });
  }
});

// POST /api/share/request-access
router.post('/request-access', authenticate, async (req, res) => {
  try {
    const { file_id } = req.body;
    if (!file_id) {
      return res.status(400).json({ error: 'file_id is required' });
    }

    const file = await File.findById(file_id);
    if (!file) return res.status(404).json({ error: 'File not found' });

    if (file.owner_id.toString() === req.user._id.toString()) {
      return res.status(400).json({ error: 'You already own this file' });
    }

    // Check if already requested
    const existingReq = await FileAccessRequest.findOne({ file_id, requester_id: req.user._id, status: 'pending' });
    if (existingReq) {
      return res.status(400).json({ error: 'Access request already pending' });
    }

    await FileAccessRequest.create({
      file_id,
      requester_id: req.user._id,
      owner_id: file.owner_id,
      status: 'pending'
    });

    // Notify owner
    await Notification.create({
      user_id: file.owner_id,
      type: 'warning',
      message: `${req.user.username} has requested access to "${file.original_name}".`
    });

    res.status(201).json({ message: 'Access request submitted successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to submit access request' });
  }
});

// GET /api/share/requests/incoming
router.get('/requests/incoming', authenticate, async (req, res) => {
  try {
    const requests = await FileAccessRequest.find({ owner_id: req.user._id, status: { $in: ['pending', 'accepted'] } })
      .populate('file_id', 'original_name file_type')
      .populate('requester_id', 'username email')
      .sort({ created_at: -1 });
    res.json(requests);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch incoming requests' });
  }
});

// GET /api/share/requests/outgoing
router.get('/requests/outgoing', authenticate, async (req, res) => {
  try {
    const requests = await FileAccessRequest.find({ requester_id: req.user._id })
      .populate('file_id', 'original_name file_type')
      .populate('owner_id', 'username')
      .select('-authorised_code -generated_private_key') // HIDE KEYS FROM RECEIVER
      .sort({ created_at: -1 });
    res.json(requests);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch outgoing requests' });
  }
});

// POST /api/share/requests/:id/accept
router.post('/requests/:id/accept', authenticate, async (req, res) => {
  try {
    const accessReq = await FileAccessRequest.findById(req.params.id).populate('file_id');
    if (!accessReq) return res.status(404).json({ error: 'Request not found' });
    
    if (accessReq.owner_id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'Access denied' });
    }

    if (accessReq.status !== 'pending') {
      return res.status(400).json({ error: 'Request is already ' + accessReq.status });
    }

    const crypto = require('crypto');
    const generatedAuthCode = 'AUTH-' + crypto.randomBytes(3).toString('hex').toUpperCase();
    const generatedPrivateKey = 'PK-' + crypto.randomBytes(8).toString('hex');

    accessReq.status = 'accepted';
    accessReq.authorised_code = generatedAuthCode;
    accessReq.generated_private_key = generatedPrivateKey;
    await accessReq.save();

    // Create FileShare
    // NOTE: shared_by must be set explicitly here — findOneAndUpdate does not
    // apply schema defaults/required fields on upsert, so without this the
    // resulting FileShare document has no shared_by, and it silently
    // disappears from GET /share/my-shares (FileShare.find({ shared_by })),
    // even though the recipient's access is fully active.
    await FileShare.findOneAndUpdate(
      { file_id: accessReq.file_id._id, shared_with: accessReq.requester_id },
      {
        shared_by: req.user._id,
        can_download: true,
        expires_at: null,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true }
    );

    await File.findByIdAndUpdate(accessReq.file_id._id, { is_shared: true });

    await Notification.create({
      user_id: accessReq.requester_id,
      type: 'success',
      message: `Your request to access "${accessReq.file_id.original_name}" was accepted. The owner will send you the keys privately.`
    });

    res.json({ 
      message: 'Request accepted',
      keys: {
        authorised_code: generatedAuthCode,
        private_key: generatedPrivateKey
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to accept request' });
  }
});

// POST /api/share/requests/:id/reject
router.post('/requests/:id/reject', authenticate, async (req, res) => {
  try {
    const accessReq = await FileAccessRequest.findById(req.params.id).populate('file_id');
    if (!accessReq) return res.status(404).json({ error: 'Request not found' });
    
    if (accessReq.owner_id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ error: 'Access denied' });
    }

    if (accessReq.status !== 'pending') {
      return res.status(400).json({ error: 'Request is already ' + accessReq.status });
    }

    accessReq.status = 'rejected';
    await accessReq.save();

    await Notification.create({
      user_id: accessReq.requester_id,
      type: 'warning',
      message: `Your request to access "${accessReq.file_id.original_name}" was rejected.`
    });

    res.json({ message: 'Request rejected' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to reject request' });
  }
});

module.exports = router;