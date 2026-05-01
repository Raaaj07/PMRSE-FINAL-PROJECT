const mongoose = require('mongoose');

const fileAccessRequestSchema = new mongoose.Schema({
  file_id: { type: mongoose.Schema.Types.ObjectId, ref: 'File', required: true },
  requester_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  owner_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  authorised_code: { type: String, required: false }, // Generated on accept
  generated_private_key: { type: String, required: false }, // Generated on accept
  status: { type: String, enum: ['pending', 'accepted', 'rejected'], default: 'pending' },
  created_at: { type: Date, default: Date.now },
}, { timestamps: false });

module.exports = mongoose.model('FileAccessRequest', fileAccessRequestSchema);
