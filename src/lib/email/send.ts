// OWN server route handlers (never expose a generic /api/email route). Compose subject/html/text in
// the user-owned @/lib/email/templates, then: sendEmail({ to, ...welcomeEmail({ name }) }).

import 'server-only';
import { z } from 'zod';
import { env } from '@/lib/env';

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
  // Thread a reply onto a received message (its company_emails id, from the /api/proxy/email/inbox
  // feed). Genuine replies skip the cold-send cap. Omit to start a new thread.
  replyToEmailId?: string;
}

export interface SendEmailResult {
  // company_emails id of the stored outbound message. Empty string when the recipient was
  // suppressed (unsubscribed/bounced) — the proxy accepted the call but sent nothing.
  id: string;
}

export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const configured = env.ALMONER_MAIL_URL;
  if (!configured) throw new Error('Almoner email is not configured.');
  const url = new URL(configured);
  if (
    url.protocol !== 'https:' &&
    !(url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname))
  )
    throw new Error('Email delivery requires HTTPS.');
  const body =
    input.text ??
    input.html
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const res = await fetch(url, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
    headers: {
      'content-type': 'application/json',
      ...(env.ALMONER_MAIL_TOKEN ? { authorization: `Bearer ${env.ALMONER_MAIL_TOKEN}` } : {}),
    },
    body: JSON.stringify({
      to: input.to,
      subject: input.subject,
      body,
      html: input.html,
      ...(input.text ? { text: input.text } : {}),
      ...(input.replyToEmailId ? { reply_to_email_id: input.replyToEmailId } : {}),
    }),
  });
  if (!res.ok) throw new Error('Email delivery failed.');
  const parsed = z
    .object({ id: z.string().min(1).optional(), email_id: z.string().min(1).optional() })
    .safeParse(await res.json());
  return { id: parsed.success ? (parsed.data.id ?? parsed.data.email_id ?? '') : '' };
}
