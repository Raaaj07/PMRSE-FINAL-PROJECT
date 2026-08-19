const { Queue, Worker, QueueEvents } = require('bullmq');
const Redis = require('ioredis');
const fs = require('fs');
const { supabase, storageBucket } = require('./supabaseConfig');
const File = require('../models/File');
const EncryptedIndex = require('../models/EncryptedIndex');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { encryptAES, generateTrapdoor, signRSA, decryptPrivateKey, md5 } = require('./crypto');
const { compressBuffer, extractKeywords } = require('./compress');
const { logAction } = require('../middleware/audit');

const redisConnection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', { maxRetriesPerRequest: null });

const fileQueue = new Queue('file-processing', { connection: redisConnection });
const queueEvents = new QueueEvents('file-processing', { connection: redisConnection });

const worker = new Worker('file-processing', async (job) => {
  const { userId, filePath, originalName, fileType } = job.data;
  
  await job.updateProgress({ step: 'reading', pct: 10 });
  const originalBuffer = fs.readFileSync(filePath);
  
  await job.updateProgress({ step: 'extracting', pct: 20 });
  const keywords = extractKeywords(originalBuffer);
  
  await job.updateProgress({ step: 'compressing', pct: 30 });
  const compressedBuffer = compressBuffer(originalBuffer);
  
  await job.updateProgress({ step: 'encrypting', pct: 50 });
  const { encrypted, iv } = encryptAES(compressedBuffer);
  const checksum = md5(originalBuffer);
  
  await job.updateProgress({ step: 'signing', pct: 70 });
  const ownerUser = await User.findById(userId);
  const privateKeyPem = decryptPrivateKey(ownerUser.private_key);
  const rsa_signature = signRSA(checksum, privateKeyPem);
  
  await job.updateProgress({ step: 'uploading', pct: 80 });
  
  let supabasePath = null;
  if (supabase) {
    supabasePath = `${userId}/${Date.now()}_${originalName.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
    const { data, error: uploadErr } = await supabase.storage
      .from(storageBucket)
      .upload(supabasePath, encrypted, {
        contentType: 'application/octet-stream',
        duplex: 'half'
      });
    if (uploadErr) throw uploadErr;
  }

  await job.updateProgress({ step: 'indexing', pct: 90 });
  const fileDoc = await File.create({
    owner_id: userId,
    original_name: originalName,
    file_type: fileType,
    original_size: originalBuffer.length,
    compressed_size: compressedBuffer.length,
    encrypted_data: supabasePath ? Buffer.from([]) : encrypted,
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
    message: `File "${originalName}" uploaded securely via Supabase!`,
  });

  await logAction({
    userId: userId,
    action: 'UPLOAD_FILE',
    target: originalName,
    status: 'success',
    detail: `${keywords.length} keywords indexed async`,
  });

  fs.unlinkSync(filePath); // clean up local temp file

  await job.updateProgress({ step: 'complete', pct: 100 });
  return { fileId: fileDoc._id, supabasePath };
}, { connection: redisConnection });

worker.on('failed', async (job, err) => {
  console.error(`❌ Job ${job?.id} failed:`, err.message);
  // Clean up temp file if it still exists
  try {
    if (job?.data?.filePath && fs.existsSync(job.data.filePath)) {
      fs.unlinkSync(job.data.filePath);
    }
  } catch (_) {}
  // Emit failure progress so the frontend can unblock
  await job?.updateProgress({ step: 'failed', pct: 0, error: err.message }).catch(() => {});
});

worker.on('error', (err) => {
  console.error('BullMQ worker error:', err.message);
});

module.exports = { fileQueue, queueEvents, redisConnection };
