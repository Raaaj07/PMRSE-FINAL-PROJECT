const mongoose = require('mongoose');

const fileShareSchema = new mongoose.Schema({
  file_id:     { type: mongoose.Schema.Types.ObjectId, ref: 'File', required: true },
  shared_by:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  shared_with: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  can_download:{ type: Boolean, default: true },
  expires_at:  { type: Date, default: null },
  created_at:  { type: Date, default: Date.now },
}, { timestamps: false });

module.exports = mongoose.model('FileShare', fileShareSchema);
