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
 * Verify a TOTP token against a stored base32 secret
 */
function verifyOTP(token, secret) {
  const result = speakeasy.totp.verify({
    secret,
    encoding: 'base32',
    token,
    window: 6, // allow 3 minutes tolerance for time drift
  });
  require('fs').appendFileSync('otp.log', `[OTP VERIFY] Time: ${new Date().toISOString()} Code: ${token} | Secret: ${secret} | Valid: ${result}\n`);
  console.log(`[OTP VERIFY] Code: ${token} | Valid: ${result}`);
  return result;
}

module.exports = { generateOTPSecret, generateQRCode, verifyOTP };
