import nodemailer from 'nodemailer';
import { env } from '../../config/env.js';

export interface DeliveryResult {
  status: 'sent' | 'skipped_unconfigured';
  providerMessageId?: string;
  reason?: string;
}

async function getGmailAccessToken(): Promise<string> {
  const params = new URLSearchParams({
    client_id: env.GMAIL_CLIENT_ID,
    client_secret: env.GMAIL_CLIENT_SECRET,
    refresh_token: env.GMAIL_REFRESH_TOKEN,
    grant_type: 'refresh_token',
  });
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    throw new Error(`Gmail OAuth token refresh failed (${res.status})`);
  }
  const data = (await res.json()) as { access_token: string };
  return data.access_token;
}

export async function sendEmail(
  recipient: string,
  subject: string,
  html: string,
): Promise<DeliveryResult> {
  if (!recipient) {
    return { status: 'skipped_unconfigured', reason: 'ALERT_RECIPIENT_EMAIL not configured' };
  }

  if (env.EMAIL_PROVIDER === 'gmail') {
    if (!env.GMAIL_CLIENT_ID || !env.GMAIL_CLIENT_SECRET || !env.GMAIL_REFRESH_TOKEN) {
      return { status: 'skipped_unconfigured', reason: 'Gmail OAuth2 credentials not configured' };
    }
    const accessToken = await getGmailAccessToken();
    const rawMime = [
      `To: ${recipient}`,
      `Subject: ${subject}`,
      'MIME-Version: 1.0',
      'Content-Type: text/html; charset=utf-8',
      '',
      html,
    ].join('\r\n');
    const encoded = Buffer.from(rawMime).toString('base64url');
    const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw: encoded }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      const errBody = await res.text();
      throw new Error(`Gmail API send failed (${res.status}): ${errBody}`);
    }
    const data = (await res.json()) as { id?: string };
    return { status: 'sent', providerMessageId: data.id };
  }

  // SMTP provider
  if (!env.SMTP_USER || !env.SMTP_PASS) {
    return { status: 'skipped_unconfigured', reason: 'SMTP_USER/SMTP_PASS not configured' };
  }

  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  });

  const info = await transporter.sendMail({
    from: env.SMTP_FROM,
    to: recipient,
    subject,
    html,
  });
  return { status: 'sent', providerMessageId: info.messageId };
}

export async function sendWhatsApp(recipient: string, textBody: string): Promise<DeliveryResult> {
  if (!recipient) {
    return { status: 'skipped_unconfigured', reason: 'ALERT_RECIPIENT_WHATSAPP not configured' };
  }

  if (env.WHATSAPP_PROVIDER === 'twilio') {
    if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN || !env.TWILIO_WHATSAPP_FROM) {
      return { status: 'skipped_unconfigured', reason: 'Twilio WhatsApp credentials not configured' };
    }
    const auth = Buffer.from(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`).toString('base64');
    const body = new URLSearchParams({
      From: env.TWILIO_WHATSAPP_FROM,
      To: recipient.startsWith('whatsapp:') ? recipient : `whatsapp:${recipient}`,
      Body: textBody,
    });
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
        signal: AbortSignal.timeout(12_000),
      },
    );
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Twilio WhatsApp send failed (${res.status}): ${errText}`);
    }
    const data = (await res.json()) as { sid?: string };
    return { status: 'sent', providerMessageId: data.sid };
  }

  // Official Meta WhatsApp Business Cloud API
  if (!env.WHATSAPP_CLOUD_ACCESS_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID) {
    return {
      status: 'skipped_unconfigured',
      reason: 'WHATSAPP_CLOUD_ACCESS_TOKEN / WHATSAPP_PHONE_NUMBER_ID not configured',
    };
  }

  const toNumber = recipient.replace(/[^0-9]/g, '');
  const res = await fetch(
    `https://graph.facebook.com/v21.0/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.WHATSAPP_CLOUD_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: toNumber,
        type: 'text',
        text: { preview_url: true, body: textBody },
      }),
      signal: AbortSignal.timeout(12_000),
    },
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`WhatsApp Cloud API failed (${res.status}): ${errText}`);
  }
  const data = (await res.json()) as { messages?: Array<{ id: string }> };
  return { status: 'sent', providerMessageId: data.messages?.[0]?.id };
}
