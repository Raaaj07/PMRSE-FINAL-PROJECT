const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true, trim: true, minlength: 3, maxlength: 50 },
  email:    { type: String, required: true, unique: true, lowercase: true, trim: true },
  password_hash: { type: String, required: true },
  role: { type: String, enum: ['owner', 'searcher', 'admin'], default: 'searcher' },
  public_key:  { type: String, default: null },
  private_key: { type: String, default: null }, // AES-wrapped
  otp_secret:  { type: String, default: null },
  otp_enabled: { type: Boolean, default: false },
  is_active:   { type: Boolean, default: true },
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);
