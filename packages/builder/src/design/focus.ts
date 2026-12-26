// Keeping the keyboard's place after a list is drawn again.
import { tick } from 'svelte';
import type { Draft } from './draft.svelte.ts';

/** Focuses the first of these that is there and can be used, once the page is drawn. */
export async function focusFirst(within: HTMLElement, ...selectors: string[]) {
  await tick();
  for (const selector of selectors) {
    const found = within.querySelector<HTMLButtonElement>(selector);
    if (found && !found.disabled) return found.focus();
  }
}

/** The element marked with this path, or else with the nearest one above it. */
function holderOf(within: Element, path: string) {
  for (let at = path; at; at = at.slice(0, Math.max(0, at.lastIndexOf('.')))) {
    const found = within.querySelector<HTMLElement>(`[data-path="${CSS.escape(at)}"]`);
    if (found) return found;
  }
  return undefined;
}

/** Scrolls to the control of a value and gives it the keyboard, opening what hides it. */
function reveal(form: Element, path: string) {
  const holder = holderOf(form, path);
  const control =
    holder?.querySelector<HTMLElement>('[aria-invalid="true"]') ??
    holder?.querySelector<HTMLElement>('input:not([type="color"], [type="file"]), select, textarea, button') ??
    form.querySelector<HTMLElement>('[aria-invalid="true"]');
  if (!control) return false;
  for (let closed = control.closest('details'); closed; closed = closed.parentElement?.closest('details') ?? null) closed.open = true;
  control.focus({ preventScroll: true });
  control.scrollIntoView({ block: 'center' });
  return true;
}

/**
 * Takes the person to the value they asked for, or, after a save that failed, to the first wrong
 * value on this screen. With none here, the message saying why is brought into view.
 */
export async function showWanted(draft: Draft, page: HTMLElement, here: (path: string) => boolean) {
  await tick();
  const wanted = draft.wanted;
  if (!wanted) return;
  const path = wanted.path ?? [...draft.problems.keys()].find(here);
  // A value on another screen is shown when that screen is.
  if (wanted.path && !here(wanted.path)) return;
  draft.wanted = undefined;
  const form = page.querySelector('.designer-form');
  if (path && form && reveal(form, path)) return;
  if (!wanted.path) page.querySelector('.banner')?.scrollIntoView({ block: 'nearest' });
}
