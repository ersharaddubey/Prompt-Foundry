import nodemailer from 'nodemailer';

// Works with any SMTP provider (Gmail app password, Brevo, Zoho, SES...).
//   SMTP_HOST, SMTP_PORT (465 = SSL, 587 = STARTTLS), SMTP_USER, SMTP_PASS, MAIL_FROM (optional)
export const isMailConfigured = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

let transport;
function getTransport() {
  if (!transport) {
    const port = Number(process.env.SMTP_PORT) || 465;
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transport;
}

export async function sendPasswordResetOtp(to, name, otp, minutes) {
  const from = process.env.MAIL_FROM || `Prompt Foundry <${process.env.SMTP_USER}>`;
  const safeName = String(name || 'there').replace(/[<>&"]/g, '');
  await getTransport().sendMail({
    from,
    to,
    subject: `${otp} is your Prompt Foundry password reset code`,
    text: `Hi ${safeName},\n\nYour Prompt Foundry password reset code is ${otp}.\nIt is valid for ${minutes} minutes. Do not share it with anyone.\n\nIf you did not ask for this, you can ignore this email.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:420px;margin:auto;padding:24px;border:1px solid #e7e7e7;border-radius:14px">
<h2 style="margin:0 0 8px;color:#111">Reset your password</h2>
<p style="color:#444">Hi ${safeName}, use this code to reset your Prompt Foundry password:</p>
<p style="font-size:34px;letter-spacing:8px;font-weight:700;color:#111;margin:18px 0">${otp}</p>
<p style="color:#666;font-size:13px">This code is valid for ${minutes} minutes. Do not share it with anyone.<br>If you did not ask for this, you can ignore this email.</p>
</div>`,
  });
}
