const speakeasy = require('speakeasy');
const QRCode = require('qrcode');

/**
 * Generate a new TOTP secret for a user
 */
function generateOTPSecret(username) {
  const secret = speakeasy.generateSecret({
    name: `PMRSE:${username.replace(/\s+/g, '')}`,
    issuer: 'PMRSE',
    length: 20,
  });
  return {
    secret: secret.base32,
    otpauthUrl: secret.otpauth_url,
  };
}

/**
 * Generate a QR code data URL from an otpauth URL
 */
async function generateQRCode(otpauthUrl) {
  return await QRCode.toDataURL(otpauthUrl);
}

/**
 * Verify a TOTP token against a stored base32 secret.
 *
 * SECURITY FIX: this used to append every OTP code + the raw TOTP secret
 * to a plaintext otp.log file on every verification. That file is a
 * direct 2FA bypass for anyone with filesystem access, and it undermines
 * the "zero plaintext leakage" guarantee the rest of the app is built
 * around. Nothing sensitive is logged here anymore.
 *
 * window: 2 allows ~1 minute of clock drift (2 steps of 30s each side),
 * which is a safer default than the previous window of 6 (~3 minutes).
 */
function verifyOTP(token, secret) {
  const result = speakeasy.totp.verify({
    secret,
    encoding: 'base32',
    token,
    window: 2,
  });
  return result;
}

module.exports = { generateOTPSecret, generateQRCode, verifyOTP };