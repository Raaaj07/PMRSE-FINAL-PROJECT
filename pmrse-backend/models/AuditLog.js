const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema({
  user_id:    { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  action:     { type: String, required: true },
  target:     { type: String, default: null },
  ip_address: { type: String, default: null },
  status:     { type: String, enum: ['success', 'failure', 'warning'], default: 'success' },
  detail:     { type: String, default: null },
  created_at: { type: Date, default: Date.now },
}, { timestamps: false });

auditLogSchema.index({ created_at: -1 });
auditLogSchema.index({ user_id: 1, created_at: -1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);
