const mongoose = require('mongoose');

const encryptedIndexSchema = new mongoose.Schema({
  file_id:         { type: mongoose.Schema.Types.ObjectId, ref: 'File', required: true },
  trapdoor:        { type: String, required: true, index: true }, // HMAC-SHA256 hex
  keyword_shadow:  { type: String, required: true }, // plaintext for fuzzy matching only
  relevance_score: { type: Number, default: 0 },
  term_frequency:  { type: Number, default: 1 },
  total_terms:     { type: Number, default: 1 },
}, { timestamps: false });

// Compound index for fast file+trapdoor lookups
encryptedIndexSchema.index({ file_id: 1, trapdoor: 1 });

module.exports = mongoose.model('EncryptedIndex', encryptedIndexSchema);
