// Step 3: removes Svelte's own comments. Only tokens and Outlook comments stay.
const KEEP = /^(tpl:|\[if [^\]]*\]>|<!\[endif\]$)/;

export function removeMarkerComments(html: string): string {
  return html.replace(/<!--([\s\S]*?)-->/g, (comment, inner: string) => (KEEP.test(inner) ? comment : ''));
}
