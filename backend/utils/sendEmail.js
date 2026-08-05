const nodemailer = require('nodemailer');

/**
 * Sends transactional email (used for password reset flow).
 * Configure SMTP_* env vars for your provider (Gmail, SendGrid, SES, etc).
 *
 * Gmail note: you cannot use your normal Gmail password here. Gmail requires
 * an "App Password" (16 characters, no spaces) generated from
 * https://myaccount.google.com/apppasswords — this only works if 2-Step
 * Verification is enabled on the account. Using the regular account password
 * fails with a cryptic "Invalid login: 535-5.7.8" error from Google.
 */
const sendEmail = async ({ to, subject, html, text }) => {
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  try {
    await transporter.sendMail({
      from: process.env.EMAIL_FROM || process.env.SMTP_USER,
      to,
      subject,
      text,
      html,
    });
  } catch (err) {
    if (err.responseCode === 535 || /invalid login/i.test(err.message)) {
      throw new Error(
        'SMTP authentication failed. If using Gmail, make sure SMTP_PASS is an App Password (not your regular Gmail password) — generate one at https://myaccount.google.com/apppasswords.'
      );
    }
    if (err.code === 'ECONNECTION' || err.code === 'ETIMEDOUT' || err.code === 'ENOTFOUND') {
      throw new Error(`Could not connect to SMTP host "${process.env.SMTP_HOST}". Check SMTP_HOST/SMTP_PORT.`);
    }
    throw err;
  }
};

module.exports = sendEmail;
