// Step 3: removes Svelte's own comments. Tokens, Outlook comments and the editor's
// block markers stay. Typed text cannot make any of them, because it is escaped.
const KEEP = /^(tpl:|\/?edit:|\[if [^\]]*\]>|<!\[endif\]$)/;

export function removeMarkerComments(html: string): string {
  return html.replace(/<!--([\s\S]*?)-->/g, (comment, inner: string) => (KEEP.test(inner) ? comment : ''));
}
