const mongoose = require('mongoose');

const fileSchema = new mongoose.Schema({
  owner_id:       { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  original_name:  { type: String, required: true },
  file_type:      { type: String, default: 'application/octet-stream' },
  original_size:  { type: Number, required: true },
  compressed_size:{ type: Number, required: true },
  encrypted_data: { type: Buffer, required: false },
  s3_key:         { type: String, required: false },
  supabase_path:  { type: String, required: false },
  iv:             { type: String, required: true }, // hex
  checksum:       { type: String, required: true }, // MD5 hex of original plaintext
  rsa_signature:  { type: String, required: true }, // base64
  is_shared:      { type: Boolean, default: false },
  uploaded_at:    { type: Date, default: Date.now },
}, { timestamps: true });

module.exports = mongoose.model('File', fileSchema);
