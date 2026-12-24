/**
 * Some boxes keep what is typed until they are left, so that a half-written address
 * is never used. This leaves the box and comes back, before saving or closing.
 */
export function commitTyping() {
  const box = document.activeElement;
  if (!(box instanceof HTMLInputElement)) return;
  box.blur();
  box.focus();
}
