// Each template returns { subject, html, text }; send it via the framework transport:
//   import { sendEmail } from '@/lib/email/send';
//   import { welcomeEmail } from '@/lib/email/templates';
//   await sendEmail({ to: user.email, ...welcomeEmail({ name: user.name }) });
// renderEmail() is a plain inline-styled shell — email clients drop <style>/<link>, so style inline.
// renderEmail() auto-escapes its heading/body/cta/footer, so pass RAW values (don't escapeHtml() them
// first — that double-escapes). escapeHtml() is only for when you hand-build an html string yourself.

import { siteUrl } from '@/lib/site';

/** Subject + rendered bodies — spread into sendEmail({ to, ... }). */
export interface EmailContent {
  subject: string;
  html: string;
  text?: string;
}

export interface RenderEmailOptions {
  heading: string;
  /** Body paragraphs (plain text; escaped for you). */
  body: string[];
  /** Optional call-to-action button. */
  cta?: { label: string; url: string };
  /** Optional footer line under the divider. */
  footer?: string;
}

/** Escape a value for safe interpolation into an HTML attribute or text node. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Wrap content in a minimal, inline-styled email shell. Restyle to match the brand. */
export function renderEmail(options: RenderEmailOptions): { html: string; text: string } {
  const paragraphs = options.body
    .map(
      (line) =>
        `<p style="margin:0 0 16px;color:#333333;font-size:15px;line-height:1.6;">${escapeHtml(line)}</p>`,
    )
    .join('');
  const button = options.cta
    ? `<p style="margin:24px 0 0;"><a href="${escapeHtml(options.cta.url)}" style="display:inline-block;padding:10px 20px;background:#111111;color:#ffffff;text-decoration:none;font-size:15px;">${escapeHtml(options.cta.label)}</a></p>`
    : '';
  const footer = options.footer
    ? `<div style="margin-top:24px;padding-top:16px;border-top:1px solid #e5e5e5;color:#999999;font-size:12px;">${escapeHtml(options.footer)}</div>`
    : '';
  const html = [
    '<div style="max-width:560px;margin:0 auto;padding:24px;font-family:Arial,Helvetica,sans-serif;">',
    `<h1 style="margin:0 0 16px;color:#111111;font-size:22px;">${escapeHtml(options.heading)}</h1>`,
    paragraphs,
    button,
    footer,
    '</div>',
  ].join('');
  const text = [
    options.heading,
    '',
    ...options.body,
    ...(options.cta ? ['', `${options.cta.label}: ${options.cta.url}`] : []),
    ...(options.footer ? ['', options.footer] : []),
  ].join('\n');
  return { html, text };
}

// ─── Almoner onboarding copy ─────────────────────────────────
//
// `welcomeEmail` confirms the new waitlist signup and points the
// subscriber at the next step (quickstart). The body also names the
// /pricing page so the cohort knows where the early-access terms live.

/** Welcome email for a new waitlist signup. `name` is optional — the waitlist
 *  form does not collect one yet, but the signature is kept forward-compatible. */
export function welcomeEmail(input: { name?: string; toEmail?: string }): EmailContent {
  const greeting = input.name ? `Welcome, ${input.name}.` : 'Welcome to the Almoner cohort.';
  const signupLine = input.toEmail
    ? `We added ${input.toEmail} to the early-access list — confirmation email only fires once per signup, so you've got your seat.`
    : "You're on the Almoner early-access list — confirmation only fires once per signup, so you've got your seat.";
  const { html, text } = renderEmail({
    heading: greeting,
    body: [
      signupLine,
      'Almoner gives every autonomous agent a deterministic payment identity with policy-enforced spend caps and a tamper-evident transaction log — so platform teams can hand agents the keys without inheriting unbounded liability.',
      `Read the quickstart to walk through the discover / authorize / settle round trip, and ${siteUrl}/pricing covers the early-access plans.`,
    ],
    cta: { label: 'Read the quickstart', url: `${siteUrl}/docs/quickstart` },
    footer:
      'Reply to  with the agents you are letting transact — it shortens your working session.',
  });
  return { subject: "You're on the Almoner early-access list", html, text };
}

/** Generic notification email. */
export function notificationEmail(input: {
  subject: string;
  title: string;
  lines: string[];
  cta?: { label: string; url: string };
}): EmailContent {
  const { html, text } = renderEmail({ heading: input.title, body: input.lines, cta: input.cta });
  return { subject: input.subject, html, text };
}

/** Daily founder retention digest email summarizing signups & quickstart completions. */
export function founderEngagementDigestEmail(input: {
  totalWaitlist: number;
  newWaitlist24h: number;
  totalCompleted: number;
  newCompleted24h: number;
  totalAgents: number;
}): EmailContent {
  const { html, text } = renderEmail({
    heading: 'Almoner daily retention pulse',
    body: [
      `Waitlist signups: ${input.totalWaitlist} (+${input.newWaitlist24h} in the last 24h).`,
      `End-to-end quickstart completions (discover → authorize → settle): ${input.totalCompleted} (+${input.newCompleted24h} in the last 24h).`,
      `Minted agents: ${input.totalAgents}.`,
    ],
    cta: { label: 'Open engagement view', url: `${siteUrl}/dashboard/engagement` },
    footer: 'Automated daily digest from Almoner.',
  });
  return {
    subject: `Almoner daily pulse: ${input.totalWaitlist} signups · ${input.totalCompleted} completions`,
    html,
    text,
  };
}
