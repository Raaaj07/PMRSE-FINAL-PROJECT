const mongoose = require('mongoose');

const searchLogSchema = new mongoose.Schema({
  searcher_id:    { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  trapdoor_hash:  { type: String, required: true }, // SHA-256 of trapdoor — never the keyword
  results_count:  { type: Number, default: 0 },
  search_type:    { type: String, enum: ['single', 'multi', 'fuzzy'], default: 'single' },
  searched_at:    { type: Date, default: Date.now },
}, { timestamps: false });

module.exports = mongoose.model('SearchLog', searchLogSchema);
