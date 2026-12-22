// Step 4, first half: which classes does the email use?
import { decodeAttribute, parseHtml } from './dom.ts';

export function collectClasses(html: string): string[] {
  const $ = parseHtml(html);
  const classes = new Set<string>();
  $('[class]').each((_, element) => {
    for (const name of decodeAttribute($(element).attr('class') ?? '').split(/\s+/)) {
      if (name) classes.add(name);
    }
  });
  return [...classes];
}
