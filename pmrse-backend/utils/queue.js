const { Queue, Worker, QueueEvents } = require('bullmq');
const Redis = require('ioredis');
const fs = require('fs');
const { PutObjectCommand } = require('@aws-sdk/client-s3');
const { s3Client, uploadBucket } = require('./s3Config');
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
  const s3Key = `${userId}/${Date.now()}_${originalName.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
  
  await s3Client.send(new PutObjectCommand({
    Bucket: uploadBucket,
    Key: s3Key,
    Body: encrypted,
    ContentType: 'application/octet-stream'
  }));

  await job.updateProgress({ step: 'indexing', pct: 90 });
  const fileDoc = await File.create({
    owner_id: userId,
    original_name: originalName,
    file_type: fileType,
    original_size: originalBuffer.length,
    compressed_size: compressedBuffer.length,
    encrypted_data: Buffer.from([]), // Offloaded to MinIO, keep empty. For compatibility, we'll keep the field or remove it. We'll store s3Key in iv. Wait we need iv.
    s3_key: s3Key, // Need to ensure File schema has s3_key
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
    message: `File "${originalName}" uploaded securely via MinIO!`,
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
  return { fileId: fileDoc._id, s3Key };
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
