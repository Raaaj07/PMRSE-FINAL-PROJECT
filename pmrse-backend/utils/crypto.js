const crypto = require('crypto');
const { promisify } = require('util');

const AES_KEY = Buffer.from(process.env.AES_KEY || 'pmrse_aes_256_key_exactly_32chars!', 'utf8').slice(0, 32);
const HMAC_SECRET = process.env.HMAC_SECRET || 'pmrse_hmac_secret_key_32chars_here!';

// ─── RSA ──────────────────────────────────────────────────────────────────────

// IMPORTANT: use the async crypto.generateKeyPair, not generateKeyPairSync.
// Generating a 2048-bit RSA key pair is CPU-heavy, and Node.js runs
// JavaScript on a single thread — the *Sync version therefore blocks the
// entire event loop (every request, every user, every socket) for however
// long generation takes. On a resource-constrained host (e.g. Render's free
// tier) this can make the whole app appear frozen during registration. The
// async version offloads the work to libuv's threadpool instead, so the
// server stays responsive to everyone else while a key pair is generated.
const generateKeyPairAsync = promisify(crypto.generateKeyPair);

async function generateRSAKeyPair() {
  const { publicKey, privateKey } = await generateKeyPairAsync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding:  { type: 'spki',  format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  return { publicKey, privateKey };
}

function encryptPrivateKey(privateKeyPem) {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-cbc', AES_KEY, iv);
  const enc = Buffer.concat([cipher.update(privateKeyPem, 'utf8'), cipher.final()]);
  return iv.toString('hex') + ':' + enc.toString('base64');
}

function decryptPrivateKey(encryptedPem) {
  const [ivHex, encBase64] = encryptedPem.split(':');
  const iv = Buffer.from(ivHex, 'hex');
  const enc = Buffer.from(encBase64, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-cbc', AES_KEY, iv);
  return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
}

function signRSA(data, privateKeyPem) {
  const sign = crypto.createSign('SHA256');
  sign.update(data);
  sign.end();
  return sign.sign(privateKeyPem, 'base64');
}

function verifyRSA(data, signatureBase64, publicKeyPem) {
  try {
    const verify = crypto.createVerify('SHA256');
    verify.update(data);
    verify.end();
    return verify.verify(publicKeyPem, signatureBase64, 'base64');
  } catch {
    return false;
  }
}

// ─── AES-256-CBC ─────────────────────────────────────────────────────────────

function encryptAES(buffer) {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-cbc', AES_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(buffer), cipher.final()]);
  return { encrypted, iv: iv.toString('hex') };
}

function decryptAES(encryptedBuffer, ivHex) {
  const iv = Buffer.from(ivHex, 'hex');
  const decipher = crypto.createDecipheriv('aes-256-cbc', AES_KEY, iv);
  return Buffer.concat([decipher.update(encryptedBuffer), decipher.final()]);
}

// ─── HMAC Trapdoor ───────────────────────────────────────────────────────────

function generateTrapdoor(keyword) {
  return crypto.createHmac('sha256', HMAC_SECRET)
    .update(keyword.toLowerCase().trim())
    .digest('hex');
}

// ─── MD5 Checksum ────────────────────────────────────────────────────────────

function md5(buffer) {
  return crypto.createHash('md5').update(buffer).digest('hex');
}

// ─── SHA-256 hash (for search log) ───────────────────────────────────────────

function sha256(str) {
  return crypto.createHash('sha256').update(str).digest('hex');
}

module.exports = {
  generateRSAKeyPair,
  encryptPrivateKey,
  decryptPrivateKey,
  signRSA,
  verifyRSA,
  encryptAES,
  decryptAES,
  generateTrapdoor,
  md5,
  sha256,
};