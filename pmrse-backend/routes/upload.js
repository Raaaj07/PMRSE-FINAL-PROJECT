const router = require('express').Router();
const multer = require('multer');
const File = require('../models/File');
const EncryptedIndex = require('../models/EncryptedIndex');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { authenticate, requireRole } = require('../middleware/auth');
const { encryptAES, decryptAES, generateTrapdoor, signRSA, verifyRSA, md5, decryptPrivateKey } = require('../utils/crypto');
const { compressBuffer, decompressBuffer, extractKeywords } = require('../utils/compress');
const { logAction } = require('../middleware/audit');
const fs = require('fs');

// Helper: send security alert to all admins and optionally a file owner
async function alertSecurityBreach(io, message, ownerId = null) {
  try {
    const admins = await User.find({ role: 'admin', is_active: true }).select('_id');
    const targetIds = admins.map(a => a._id);
    // Also notify the file owner if provided and not already an admin
    if (ownerId && !targetIds.some(id => id.toString() === ownerId.toString())) {
      targetIds.push(ownerId);
    }
    if (targetIds.length === 0) return;
    const notifications = targetIds.map(uid => ({
      user_id: uid,
      type: 'security',
      message,
    }));
    await Notification.insertMany(notifications, { ordered: false });
    if (io) {
      targetIds.forEach(uid => io.to(uid.toString()).emit('new_notification'));
    }
  } catch (err) {
    console.error('Failed to send security alert:', err.message);
  }
}

const uploadDir = 'temp/uploads';
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
      }
      cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
      const sanitized = file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_');
      cb(null, `${Date.now()}-${sanitized}`);
    }
  }),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50 MB max
});

// POST /api/upload — owner only
router.post('/', authenticate, requireRole('owner', 'admin'), upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    const originalName = req.file.originalname;
    const fileType = req.file.mimetype;
    const filePath = req.file.path;
    const userId = req.user._id;
    const manualKeywords = req.body.manual_keywords || '';

    if (!manualKeywords.trim()) {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      return res.status(400).json({ error: 'Manual keywords are required' });
    }

    // Ensure manual keywords are unique for this user
    const manualArray = manualKeywords.split(',').map(k => k.trim().toLowerCase()).filter(k => k);
    const userFiles = await File.find({ owner_id: userId }).select('_id');
    const userFileIds = userFiles.map(f => f._id);
    const existingIndex = await EncryptedIndex.findOne({
      file_id: { $in: userFileIds },
      keyword_shadow: { $in: manualArray }
    });

    if (existingIndex) {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      return res.status(400).json({ error: `Keyword '${existingIndex.keyword_shadow}' has already been used. Keywords must be unique.` });
    }

    // Start asynchronous local processing
    processUpload(userId, filePath, originalName, fileType, manualKeywords, req.io);

    res.status(202).json({
      message: 'File upload started. Processing asynchronously.',
    });
  } catch (err) {
    console.error('Upload error:', err);
    await logAction({ userId: req.user?._id, action: 'UPLOAD_FILE', status: 'failure', detail: err.message });
    res.status(500).json({ error: 'Upload failed: ' + err.message });
  }
});

async function processUpload(userId, filePath, originalName, fileType, manualKeywordsStr, io) {
  const emitProgress = (step, pct, error) => {
    if (io) {
      io.to(userId.toString()).emit(`progress_${userId.toString()}`, { progress: { step, pct, error } });
    }
  };

  try {
    emitProgress('reading', 10);
    const originalBuffer = fs.readFileSync(filePath);
    
    emitProgress('extracting', 20);
    const keywords = extractKeywords(originalBuffer);

    // Add manual keywords with high frequency weight
    if (manualKeywordsStr) {
      const manualArray = manualKeywordsStr.split(',').map(k => k.trim().toLowerCase()).filter(k => k);
      manualArray.forEach(mk => {
        const existing = keywords.find(k => k.keyword === mk);
        if (existing) {
          existing.frequency += 10; // Boost weight
        } else {
          keywords.push({ keyword: mk, frequency: 10 });
        }
      });
    }
    
    emitProgress('compressing', 30);
    const compressedBuffer = compressBuffer(originalBuffer);
    
    emitProgress('encrypting', 50);
    const { encrypted, iv } = encryptAES(compressedBuffer);
    const checksum = md5(originalBuffer);
    
    emitProgress('signing', 70);
    const ownerUser = await User.findById(userId);
    const privateKeyPem = decryptPrivateKey(ownerUser.private_key);
    const rsa_signature = signRSA(checksum, privateKeyPem);
    
    let supabasePath = null;
    let dbEncryptedData = encrypted;

    const { supabase, storageBucket } = require('../utils/supabaseConfig');

    if (supabase) {
      supabasePath = `${userId}/${Date.now()}_${originalName.replace(/[^a-zA-Z0-9.-]/g, '_')}`;

      emitProgress('uploading', 80);
      const { data, error: uploadErr } = await supabase.storage
        .from(storageBucket)
        .upload(supabasePath, encrypted, {
          contentType: 'application/octet-stream',
          duplex: 'half'
        });

      if (uploadErr) {
        throw uploadErr;
      }
      dbEncryptedData = Buffer.from([]);
    } else {
      emitProgress('uploading', 80);
    }
    
    emitProgress('indexing', 90);
    const fileDoc = await File.create({
      owner_id: userId,
      original_name: originalName,
      file_type: fileType,
      original_size: originalBuffer.length,
      compressed_size: compressedBuffer.length,
      encrypted_data: dbEncryptedData,
      supabase_path: supabasePath,
      iv,
      checksum,
      rsa_signature,
    });

    const totalTerms = keywords.reduce((s, k) => s + k.frequency, 0) || 1;
    const indexDocs = keywords.map(({ keyword, frequency }) => ({
      file_id: fileDoc._id,
      trapdoor: generateTrapdoor(keyword),
      keyword_shadow: keyword,
      relevance_score: frequency / totalTerms,
      term_frequency: frequency,
      total_terms: totalTerms,
    }));

    if (indexDocs.length > 0) {
      await EncryptedIndex.insertMany(indexDocs, { ordered: false });
    }

    await Notification.create({
      user_id: userId,
      type: 'success',
      message: `File "${originalName}" uploaded securely!`,
    });

    await logAction({
      userId: userId,
      action: 'UPLOAD_FILE',
      target: originalName,
      status: 'success',
      detail: `${keywords.length} keywords indexed async`,
    });

    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath); // clean up local temp file
    }

    emitProgress('complete', 100);
    if (io) {
      io.to(userId.toString()).emit('new_notification');
    }
  } catch (err) {
    console.error('Local upload processing failed:', err);
    emitProgress('failed', 0, err.message);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }
};

// Subscribe to progress polling endpoint (No longer using BullMQ, frontend uses socket io)
router.get('/progress/:jobId', authenticate, async (req, res) => {
  res.json({ progress: { step: 'complete', pct: 100 }, status: 'completed' });
});

// GET /api/upload/files — list files
router.get('/files', authenticate, async (req, res) => {
  try {
    let query = {};
    if (req.user.role === 'admin') {
      query = {};
    } else {
      query = { owner_id: req.user._id };
    }

    const files = await File.find(query, { encrypted_data: 0 })
      .populate('owner_id', 'username email')
      .sort({ uploaded_at: -1 });

    const result = files.map(f => ({
      id: f._id,
      original_name: f.original_name,
      file_type: f.file_type,
      original_size: f.original_size,
      compressed_size: f.compressed_size,
      compression_ratio: ((1 - f.compressed_size / f.original_size) * 100).toFixed(2),
      is_shared: f.is_shared,
      uploaded_at: f.uploaded_at,
      owner: f.owner_id,
    }));

    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to list files' });
  }
});

// GET /api/upload/download/:fileId
// IMPORTANT: This is the *plain* download route and is intentionally restricted
// to the file owner (or an admin). Anyone the file has been shared with must go
// through POST /api/upload/download-secure/:fileId and provide the
// authorised_code + private_key that the owner issued them. Previously this
// route also allowed any user with a FileShare(can_download:true) record to
// download the decrypted file with zero keys, which completely bypassed the
// app's secure key-exchange flow. That bypass has been removed below.
router.get('/download/:fileId', authenticate, async (req, res) => {
  try {
    const fileDoc = await File.findById(req.params.fileId).populate('owner_id', 'username public_key');
    if (!fileDoc) return res.status(404).json({ error: 'File not found' });

    const isOwner = fileDoc.owner_id._id.toString() === req.user._id.toString();
    const isAdmin = req.user.role === 'admin';

    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        error: 'Access denied. This file was shared with you securely — use "Secure Download" and enter the Authorised Code and Private Key the owner sent you.',
      });
    }

    let encryptedData = fileDoc.encrypted_data;
    if (fileDoc.supabase_path) {
      const { supabase, storageBucket } = require('../utils/supabaseConfig');
      if (!supabase) {
        return res.status(500).json({ error: 'Supabase client is not configured' });
      }
      const { data, error: downloadErr } = await supabase.storage
        .from(storageBucket)
        .download(fileDoc.supabase_path);
      if (downloadErr) {
        throw downloadErr;
      }
      encryptedData = Buffer.from(await data.arrayBuffer());
    }

    // Decrypt: AES-CBC → zlib inflate
    const decrypted = decryptAES(encryptedData, fileDoc.iv);
    const decompressed = decompressBuffer(decrypted);

    // Verify MD5 checksum
    const computedChecksum = md5(decompressed);
    if (computedChecksum !== fileDoc.checksum) {
      await logAction({
        userId: req.user._id, action: 'DOWNLOAD_FILE',
        target: fileDoc.original_name, status: 'failure', detail: 'Checksum mismatch',
      });
      await alertSecurityBreach(
        req.io,
        `🛑 Integrity Alert: Checksum mismatch detected for file "${fileDoc.original_name}" during download by user "${req.user.username}". Possible data tampering!`,
        fileDoc.owner_id._id
      );
      return res.status(500).json({ error: 'File integrity check failed (checksum mismatch)' });
    }

    // Verify RSA signature
    const sigValid = verifyRSA(fileDoc.checksum, fileDoc.rsa_signature, fileDoc.owner_id.public_key);
    if (!sigValid) {
      await logAction({
        userId: req.user._id, action: 'DOWNLOAD_FILE',
        target: fileDoc.original_name, status: 'warning', detail: 'RSA signature invalid',
      });
      await alertSecurityBreach(
        req.io,
        `🛑 Integrity Alert: RSA signature verification failed for file "${fileDoc.original_name}" during download by user "${req.user.username}". Possible unauthorized modification!`,
        fileDoc.owner_id._id
      );
    }

    await logAction({
      userId: req.user._id, action: 'DOWNLOAD_FILE',
      target: fileDoc.original_name, status: 'success',
    });

    res.setHeader('Content-Disposition', `attachment; filename="${fileDoc.original_name}"`);
    res.setHeader('Content-Type', fileDoc.file_type || 'application/octet-stream');
    res.send(decompressed);
  } catch (err) {
    console.error('Download error:', err);
    res.status(500).json({ error: 'Download failed: ' + err.message });
  }
});

// DELETE /api/upload/:fileId
router.delete('/:fileId', authenticate, async (req, res) => {
  try {
    const fileDoc = await File.findById(req.params.fileId);
    if (!fileDoc) return res.status(404).json({ error: 'File not found' });

    const isOwner = fileDoc.owner_id.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Cascade: delete index entries
    await EncryptedIndex.deleteMany({ file_id: fileDoc._id });
    const FileShare = require('../models/FileShare');
    await FileShare.deleteMany({ file_id: fileDoc._id });
    const FileAccessRequest = require('../models/FileAccessRequest');
    await FileAccessRequest.deleteMany({ file_id: fileDoc._id });

    if (fileDoc.supabase_path) {
      const { supabase, storageBucket } = require('../utils/supabaseConfig');
      if (supabase) {
        await supabase.storage.from(storageBucket).remove([fileDoc.supabase_path]);
      }
    }

    await File.findByIdAndDelete(fileDoc._id);

    await logAction({
      userId: req.user._id, action: 'DELETE_FILE',
      target: fileDoc.original_name, status: 'success',
    });
    res.json({ message: 'File deleted successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Delete failed' });
  }
});

// GET /api/upload/stats — storage stats for owner
router.get('/stats', authenticate, async (req, res) => {
  try {
    const query = req.user.role === 'admin' ? {} : { owner_id: req.user._id };
    const files = await File.find(query, { original_size: 1, compressed_size: 1, file_type: 1 });

    const totalFiles = files.length;
    const totalOriginalSize = files.reduce((s, f) => s + f.original_size, 0);
    const totalCompressedSize = files.reduce((s, f) => s + f.compressed_size, 0);
    const spaceSavedPct = totalOriginalSize
      ? ((1 - totalCompressedSize / totalOriginalSize) * 100).toFixed(2)
      : 0;

    const typeMap = {};
    files.forEach(f => {
      const type = f.file_type || 'unknown';
      typeMap[type] = (typeMap[type] || 0) + 1;
    });

    res.json({
      totalFiles,
      totalOriginalSize,
      totalCompressedSize,
      spaceSavedPct,
      avgCompressionRatio: totalFiles
        ? (files.reduce((s, f) => s + (1 - f.compressed_size / f.original_size), 0) / totalFiles * 100).toFixed(2)
        : 0,
      typeDistribution: typeMap,
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to get stats' });
  }
});

// POST /api/upload/download-secure/:fileId
router.post('/download-secure/:fileId', authenticate, async (req, res) => {
  try {
    const { authorised_code, private_key } = req.body;
    if (!authorised_code || !private_key) {
      return res.status(400).json({ error: 'Authorised code and private key are required' });
    }

    const fileDoc = await File.findById(req.params.fileId).populate('owner_id', 'username public_key');
    if (!fileDoc) return res.status(404).json({ error: 'File not found' });

    // Validate against FileAccessRequest
    const FileAccessRequest = require('../models/FileAccessRequest');
    const accessReq = await FileAccessRequest.findOne({
      file_id: fileDoc._id,
      requester_id: req.user._id,
      status: 'accepted',
      authorised_code: authorised_code,
      generated_private_key: private_key
    });

    if (!accessReq) {
      // Auto-block the unauthorized user
      await User.findByIdAndUpdate(req.user._id, { is_active: false });

      await logAction({
        userId: req.user._id, action: 'SECURE_DOWNLOAD_FILE',
        target: fileDoc.original_name, status: 'failure',
        detail: 'Invalid authorised code or private key — user auto-blocked',
      });
      await alertSecurityBreach(
        req.io,
        `🔴 Unauthorized Access Attempt: User "${req.user.username}" entered invalid keys for file "${fileDoc.original_name}". The user has been automatically BLOCKED. Only an admin or the file owner can unblock them.`,
        fileDoc.owner_id._id
      );
      return res.status(403).json({
        error: 'Invalid authorised code or private key. Your account has been blocked due to unauthorized access attempt.',
        account_deactivated: true,
      });
    }

    // Proceed with decryption if valid
    let encryptedData = fileDoc.encrypted_data;
    if (fileDoc.supabase_path) {
      const { supabase, storageBucket } = require('../utils/supabaseConfig');
      if (!supabase) {
        return res.status(500).json({ error: 'Supabase client is not configured' });
      }
      const { data, error: downloadErr } = await supabase.storage
        .from(storageBucket)
        .download(fileDoc.supabase_path);
      if (downloadErr) {
        throw downloadErr;
      }
      encryptedData = Buffer.from(await data.arrayBuffer());
    }
    const decrypted = decryptAES(encryptedData, fileDoc.iv);
    const decompressed = decompressBuffer(decrypted);

    await logAction({
      userId: req.user._id, action: 'SECURE_DOWNLOAD_FILE',
      target: fileDoc.original_name, status: 'success',
    });

    res.setHeader('Content-Disposition', `attachment; filename="${fileDoc.original_name}"`);
    res.setHeader('Content-Type', fileDoc.file_type || 'application/octet-stream');
    res.send(decompressed);
  } catch (err) {
    console.error('Secure download error:', err);
    res.status(500).json({ error: 'Secure download failed: ' + err.message });
  }
});

module.exports = router;