// What the account screens share. They ask Better Auth at its own endpoints, as a browser
// would, so that its limit on tries and its check of origins apply to a form too: calling
// `auth().api` skips both. The cookies it sets are passed on by `event.fetch`.
import type { RequestEvent } from '@sveltejs/kit';
import { z } from 'zod';
import { MIN_PASSWORD } from './auth.ts';

/** Better Auth's own limit, which `auth.ts` leaves as it is. */
const MAX_PASSWORD = 128;

export interface Answer {
  ok: boolean;
  status: number;
  /** Better Auth's name for what was wrong. */
  code: string | undefined;
}

export async function askAuth(event: RequestEvent, path: string, body: Record<string, string>): Promise<Answer> {
  const response = await event.fetch(`/api/auth${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'user-agent': event.request.headers.get('user-agent') ?? '',
      // Tries are counted by address. Without this, everyone's would be counted together.
      'x-forwarded-for': event.getClientAddress(),
    },
    body: JSON.stringify(body),
  });
  const found = (await response.json().catch(() => null)) as { code?: unknown } | null;
  return { ok: response.ok, status: response.status, code: typeof found?.code === 'string' ? found.code : undefined };
}

/** What to say when an answer is none of those a screen expects. */
export const problemFor = ({ status }: Answer) =>
  status === 429 ? 'Too many tries. Wait a minute, then try again.' : 'Something went wrong on our side. Try again.';

/** The fields of a form, each as text. */
export async function formFields(request: Request): Promise<(name: string) => string> {
  const data = await request.formData();
  return (name) => {
    const value = data.get(name);
    return typeof value === 'string' ? value : '';
  };
}

export const cleanEmail = (typed: string) => typed.trim().toLowerCase();

export const emailProblem = (email: string) =>
  z.email().safeParse(email).success ? undefined : 'Enter an email address, such as name@example.com.';

export function passwordProblem(password: string): string | undefined {
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (password.length > MAX_PASSWORD) return `Use at most ${MAX_PASSWORD} characters.`;
  return undefined;
}

/**
 * Where the link in a confirmation email comes back to. The sign-in page sends on who is now
 * signed in, and tells anyone else that the link was no good.
 */
export const afterConfirming = (next: string) => `/sign-in?next=${encodeURIComponent(next)}`;
