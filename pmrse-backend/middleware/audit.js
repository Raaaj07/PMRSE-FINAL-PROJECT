const AuditLog = require('../models/AuditLog');

/**
 * Auto-audit middleware: logs every request automatically.
 * Attach req.auditAction, req.auditTarget, req.auditDetail before calling next
 * to override defaults, or it will use method + path.
 */
const auditMiddleware = (action) => async (req, res, next) => {
  // Override res.json to capture response status
  const originalJson = res.json.bind(res);

  res.json = async (body) => {
    const status = res.statusCode;
    let logStatus = 'success';
    if (status >= 500) logStatus = 'failure';
    else if (status >= 400) logStatus = 'failure';
    else if (status === 201 || status === 200) logStatus = 'success';

    try {
      await AuditLog.create({
        user_id: req.user?._id || null,
        action: req.auditAction || action || `${req.method} ${req.route?.path || req.path}`,
        target: req.auditTarget || req.params?.fileId || req.params?.id || null,
        ip_address: req.ip || req.connection?.remoteAddress || null,
        status: logStatus,
        detail: req.auditDetail || (body?.error ? body.error : null),
      });
    } catch (err) {
      console.error('Audit log error:', err.message);
    }

    return originalJson(body);
  };

  next();
};

/**
 * Simple helper to log from inside a route handler without middleware wrapping
 */
const logAction = async ({ userId, action, target, ip, status, detail }) => {
  try {
    await AuditLog.create({
      user_id: userId || null,
      action,
      target: target || null,
      ip_address: ip || null,
      status: status || 'success',
      detail: detail || null,
    });
  } catch (err) {
    console.error('logAction error:', err.message);
  }
};

module.exports = { auditMiddleware, logAction };
