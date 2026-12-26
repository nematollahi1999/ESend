// The note to someone who was added to a workspace. It is the same whether or not the
// address has an account, and nothing tells the owner whether it was sent.
import { ORIGIN } from '$app/env/private';
import type { Scope } from './access.ts';
import { sendNote } from './mail.ts';
import { noteLimits } from './note-limits.ts';

const mayWrite = noteLimits();

/** `by` is the confirmed address of the person who added: a name can be any text. */
export function tellAdded(scope: Scope, by: string, to: string): void {
  if (!mayWrite({ from: scope.userId, to, workspace: scope.workspaceId })) return;
  // On one line, so that a name cannot write paragraphs of its own into the email.
  const name = scope.name.replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ');
  sendNote({
    to,
    subject: 'You were added to a workspace',
    text: [`${by} added you to the workspace "${name}".`, 'To open it, sign in with this email address, or sign up with it.'],
    link: { label: 'Open the site', url: ORIGIN },
  });
}
