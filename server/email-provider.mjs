import nodemailer from "nodemailer";

export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function smtpConfigFromEnv() {
  const host = (process.env.SMTP_HOST || "").trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const user = (process.env.SMTP_USER || "").trim();
  const pass = (process.env.SMTP_PASS || "").trim();
  const from = (process.env.SMTP_FROM || user || "").trim();
  const secure = process.env.SMTP_SECURE === "true" || port === 465;
  return { host, port: Number.isFinite(port) && port > 0 ? port : 587, secure, user, pass, from };
}

export function isEmailConfigured() {
  const cfg = smtpConfigFromEnv();
  return Boolean(cfg.host && cfg.from && ((cfg.user && cfg.pass) || process.env.SMTP_ALLOW_ANONYMOUS === "true"));
}

function roleLabelForEmail(role) {
  const map = {
    admin: "Owner",
    manager: "Manager",
    trainer: "Trainer",
    frontdesk: "Front Desk",
    accountant: "Accountant",
    member: "Member Portal",
  };
  return map[role] || "Staff";
}

function safeInviteUrl(url) {
  try {
    const parsed = new URL(String(url));
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      throw new Error("Invalid invite URL protocol.");
    }
    return parsed.toString();
  } catch {
    throw new Error("Invalid invite URL.");
  }
}

export async function sendInviteEmail({ to, role, gymName, inviteUrl, expiresAt, recipientName }) {
  if (!isEmailConfigured()) {
    return { sent: false, status: "not_configured", error: "SMTP email sending is not configured on the server." };
  }
  const cfg = smtpConfigFromEnv();
  const cleanUrl = safeInviteUrl(inviteUrl);
  const safeGym = String(gymName || "Black Demon Fitness").slice(0, 100);
  const label = roleLabelForEmail(role);
  const greeting = recipientName && String(recipientName).trim()
    ? `Hi ${String(recipientName).trim().slice(0, 80)},`
    : "Hello,";
  const expiryText = expiresAt ? new Date(expiresAt).toUTCString() : "48 hours from now";

  const subject = `You're invited to ${safeGym} (${label})`;
  const text = [
    greeting,
    "",
    `You have been invited to join ${safeGym} as ${label}.`,
    "",
    "Open this one-time link within 48 hours to set your password or sign in with Google:",
    cleanUrl,
    "",
    `This link expires on: ${expiryText}`,
    "If you were not expecting this invitation, you can ignore this email.",
  ].join("\n");

  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#111111;color:#f5f5f5;border-radius:12px;">
      <div style="font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:#e32636;font-weight:700;">${escapeHtml(safeGym)}</div>
      <h1 style="margin:10px 0 12px;font-size:22px;color:#ffffff;">Invitation to join as ${escapeHtml(label)}</h1>
      <p style="margin:0 0 14px;font-size:14px;line-height:1.5;color:#d4d4d8;">${escapeHtml(greeting)}</p>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.5;color:#d4d4d8;">
        Click the button below to accept your one-time invitation. You can set a password or sign in with Google using this email address.
      </p>
      <a href="${escapeHtml(cleanUrl)}" style="display:inline-block;padding:12px 22px;background:#e32636;color:#ffffff;text-decoration:none;font-weight:700;border-radius:8px;font-size:14px;">
        Accept Invitation
      </a>
      <p style="margin:20px 0 8px;font-size:12px;color:#a1a1aa;word-break:break-all;">
        Or copy this link into your browser:<br />${escapeHtml(cleanUrl)}
      </p>
      <p style="margin:16px 0 0;font-size:12px;color:#71717a;">
        Expires: ${escapeHtml(expiryText)} · Keep this link private.
      </p>
    </div>
  `;

  try {
    const transportOpts = {
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
    };
    if (cfg.user && cfg.pass) {
      transportOpts.auth = { user: cfg.user, pass: cfg.pass };
    }
    const transporter = nodemailer.createTransport(transportOpts);
    const info = await transporter.sendMail({
      from: cfg.from,
      to,
      subject,
      text,
      html,
    });
    const accepted = Array.isArray(info.accepted) && info.accepted.length > 0;
    return accepted
      ? { sent: true, status: "sent", messageId: info.messageId || null }
      : { sent: false, status: "failed", error: "Email server did not accept the recipient address." };
  } catch (err) {
    return {
      sent: false,
      status: "failed",
      error: err instanceof Error ? err.message.slice(0, 180) : "Could not send invite email.",
    };
  }
}

export async function sendDpdpNoticeEmail({ to, subject, heading, bodyLines, gymName }) {
  if (!isEmailConfigured()) {
    return { sent: false, status: "not_configured", error: "SMTP email sending is not configured on the server." };
  }
  const cfg = smtpConfigFromEnv();
  const safeGym = String(gymName || "Black Demon Fitness").slice(0, 100);
  const safeSubject = String(subject || `${safeGym} Privacy Notice`).slice(0, 180);
  const safeHeading = String(heading || "Privacy Notice").slice(0, 160);
  const lines = Array.isArray(bodyLines)
    ? bodyLines.map((l) => String(l ?? "").slice(0, 1000)).filter(Boolean)
    : [];
  const text = [...lines, "", `— ${safeGym} Privacy & Grievance Desk`].join("\n");
  const htmlBody = lines
    .map((line) => `<p style="margin:0 0 12px;font-size:14px;line-height:1.55;color:#d4d4d8;">${escapeHtml(line)}</p>`)
    .join("");
  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#111111;color:#f5f5f5;border-radius:12px;">
      <div style="font-size:12px;letter-spacing:0.14em;text-transform:uppercase;color:#e32636;font-weight:700;">${escapeHtml(safeGym)} · DPDP Notice</div>
      <h1 style="margin:10px 0 14px;font-size:20px;color:#ffffff;">${escapeHtml(safeHeading)}</h1>
      ${htmlBody}
      <p style="margin:18px 0 0;font-size:12px;color:#71717a;">Sent in line with India's Digital Personal Data Protection (DPDP) Act &amp; Rules.</p>
    </div>
  `;

  try {
    const transportOpts = { host: cfg.host, port: cfg.port, secure: cfg.secure };
    if (cfg.user && cfg.pass) transportOpts.auth = { user: cfg.user, pass: cfg.pass };
    const transporter = nodemailer.createTransport(transportOpts);
    const info = await transporter.sendMail({
      from: cfg.from,
      to,
      subject: safeSubject,
      text,
      html,
    });
    const accepted = Array.isArray(info.accepted) && info.accepted.length > 0;
    return accepted
      ? { sent: true, status: "sent", messageId: info.messageId || null }
      : { sent: false, status: "failed", error: "Email server did not accept the recipient address." };
  } catch (err) {
    return {
      sent: false,
      status: "failed",
      error: err instanceof Error ? err.message.slice(0, 180) : "Could not send DPDP notice email.",
    };
  }
}
