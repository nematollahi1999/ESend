// Step 11: the plain-text version. html-to-text drops comments, so loops and
// conditions travel through it as elements and come out as tokens again.
import { compile, type FormatCallback } from 'html-to-text';

const marker: FormatCallback = (element, _walk, builder) => {
  builder.openBlock({ leadingLineBreaks: 1 });
  builder.addLiteral(`<!--tpl:${String(element.attribs?.['data-token'])}-->`);
  builder.closeBlock({ trailingLineBreaks: 1 });
};

const cell: FormatCallback = (element, walk, builder) => {
  walk(element.children, builder);
  builder.addLiteral('  ');
};

interface Part {
  type: string;
  name?: string;
  data?: string;
  attribs?: Record<string, string>;
  children?: Part[];
}

/** Whether anything of a link can be read. A linked logo with alt="" cannot. */
const says = (part: Part): boolean =>
  part.type === 'text' ? !!part.data?.trim() : part.name === 'img' ? !!part.attribs?.alt : !!part.children?.some(says) || part.name === 'tpl-marker';

/** The typed words inside something, without comments. */
const words = (part: Part): string => (part.type === 'text' ? (part.data ?? '') : (part.children ?? []).map(words).join(''));

const link: FormatCallback = (element, walk, builder) => {
  if (!says(element as unknown as Part)) return;
  walk(element.children, builder);
  const address = element.attribs?.href?.replace(/^(mailto|tel):/, '');
  // A link whose words are its address has given it already.
  if (address && words(element as unknown as Part).trim() !== address) builder.addInline(` ${address}`);
};

const image: FormatCallback = (element, _walk, builder) => {
  if (element.attribs?.alt) builder.addInline(element.attribs.alt);
};

const convert = compile({
  wordwrap: false,
  formatters: { marker, cell, plainLink: link, altText: image },
  selectors: [
    { selector: 'tpl-marker', format: 'marker' },
    { selector: 'a', format: 'plainLink' },
    { selector: 'img', format: 'altText' },
    { selector: 'td', format: 'cell' },
    { selector: 'th', format: 'cell' },
    { selector: 'tr', format: 'block', options: { leadingLineBreaks: 1, trailingLineBreaks: 1 } },
    { selector: 'p', format: 'paragraph', options: { leadingLineBreaks: 2, trailingLineBreaks: 2 } },
    // html-to-text capitalises headings by default, which would break tokens.
    ...['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].map((selector) => ({ selector, format: 'heading', options: { uppercase: false } })),
  ],
});

export function toPlainText(body: string): string {
  const marked = body.replace(/<!--tpl:([^>]*?)-->/g, '<tpl-marker data-token="$1"></tpl-marker>');
  return convert(marked)
    // Only from the first of a run: tried from each blank of it, a long run takes its square.
    .replace(/(?<![ \t\u00a0])[ \t\u00a0]+$/gm, '')
    .replace(/^[ \t\u00a0]+/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
