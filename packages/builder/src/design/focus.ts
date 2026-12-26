// Keeping the keyboard's place after a list is drawn again.
import { tick } from 'svelte';

/** Focuses the first of these that is there and can be used, once the page is drawn. */
export async function focusFirst(within: HTMLElement, ...selectors: string[]) {
  await tick();
  for (const selector of selectors) {
    const found = within.querySelector<HTMLButtonElement>(selector);
    if (found && !found.disabled) return found.focus();
  }
}
