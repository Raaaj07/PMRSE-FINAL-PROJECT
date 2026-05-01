const nodemailer = require('nodemailer');

function createTransporter() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.SMTP_PORT || '587'),
    secure: false,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

/**
 * Send a generic email
 */
async function sendEmail({ to, subject, html, text }) {
  try {
    const transporter = createTransporter();
    await transporter.sendMail({
      from: `"P-MRSE System" <${process.env.SMTP_USER}>`,
      to,
      subject,
      html,
      text,
    });
    return { success: true };
  } catch (err) {
    console.error('Email send error:', err.message);
    return { success: false, error: err.message };
  }
}

/**
 * Send a welcome email after registration
 */
async function sendWelcomeEmail(email, username, role) {
  return sendEmail({
    to: email,
    subject: 'Welcome to P-MRSE Secure Storage',
    html: `
      <div style="font-family:sans-serif;max-width:600px;margin:auto;background:#0f1117;color:#f1f5f9;padding:32px;border-radius:12px;">
        <h1 style="color:#6366f1;">Welcome to P-MRSE</h1>
        <p>Hi <strong>${username}</strong>,</p>
        <p>Your account has been created with role: <strong>${role}</strong>.</p>
        <p>P-MRSE uses end-to-end encryption — your files are always secure.</p>
        <p style="color:#94a3b8;font-size:12px;">This is an automated message. Do not reply.</p>
      </div>
    `,
  });
}

/**
 * Send file share notification
 */
async function sendShareNotification(email, sharedByUsername, filename) {
  return sendEmail({
    to: email,
    subject: `${sharedByUsername} shared a file with you on P-MRSE`,
    html: `
      <div style="font-family:sans-serif;max-width:600px;margin:auto;background:#0f1117;color:#f1f5f9;padding:32px;border-radius:12px;">
        <h2 style="color:#06b6d4;">File Shared</h2>
        <p><strong>${sharedByUsername}</strong> shared <em>${filename}</em> with you.</p>
        <p>Log in to P-MRSE to view and download the file.</p>
      </div>
    `,
  });
}

module.exports = { sendEmail, sendWelcomeEmail, sendShareNotification };
