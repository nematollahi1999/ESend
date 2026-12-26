// Ctrl+S, or Cmd+S, on the wizard and the design system page.
import { commitTyping } from '../commit.ts';
import type { Draft } from './draft.svelte.ts';

export function saveKey(event: KeyboardEvent, draft: Draft) {
  if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 's') return;
  event.preventDefault();
  // Some boxes keep what is typed until they are left.
  commitTyping();
  void draft.save();
}
