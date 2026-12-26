// The app's own emails: confirm an address, set a new password, added to a workspace.
// Locally they go to Mailpit. Nothing about them is logged but that sending failed.
import { MAIL_FROM, SMTP_HOST, SMTP_PASSWORD, SMTP_PORT, SMTP_SECURE, SMTP_USER } from '$app/env/private';
import nodemailer, { type Transporter } from 'nodemailer';
import { logProblem } from './log.ts';

let transport: Transporter | undefined;

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export interface Note {
  to: string;
  subject: string;
  /** Paragraphs. */
  text: string[];
  link?: { label: string; url: string };
}

/**
 * Sends without being waited for, so that the time an answer takes does not say whether an
 * account exists.
 */
export function sendNote({ to, subject, text, link }: Note): void {
  transport ??= nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT),
    secure: SMTP_SECURE === 'true',
    ...(SMTP_USER ? { auth: { user: SMTP_USER, pass: SMTP_PASSWORD } } : {}),
  });
  const plain = [...text, ...(link ? [`${link.label}: ${link.url}`] : [])].join('\n\n');
  const html = [
    ...text.map((line) => `<p>${escape(line)}</p>`),
    ...(link ? [`<p><a href="${escape(link.url)}">${escape(link.label)}</a></p>`] : []),
  ].join('\n');
  transport.sendMail({ from: MAIL_FROM, to, subject, text: plain, html }).catch((problem: unknown) => {
    logProblem(problem, 'sending an email');
  });
}
