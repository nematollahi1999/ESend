// No sizes, spacing or corners are written into a block: they come from the workspace's design
// system. The block sources are read as text, so nothing here has to compile.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

interface Finding {
  file: string;
  line: number;
  /** The text that writes a size. */
  match: string;
  /** The utility, attribute or CSS property that takes it. */
  property: string;
  value: string;
}

// A number standing by itself, with the `%` or `/n` that makes it a share. Not the 1 of `h1`,
// but each of those in `0_4px`, where Tailwind writes `_` for a space.
const NUMBER = /(?<![A-Za-z0-9$.])(?:\d*\.)?\d+(?:%|\/\d+)?/g;
const numbersIn = (value: string) => value.match(NUMBER) ?? [];

const WIDTHS = ['w', 'min-w', 'max-w', 'width', 'min-width', 'max-width'];

/** The only sizes a block may write. Each one must still be in use. */
const EXCEPTIONS: { name: string; reason: string; allows: (finding: Finding) => boolean }[] = [
  {
    name: 'zero',
    reason: 'A zero (m-0, border-0, cellpadding="0", text-[0px]) removes a default and sets no size.',
    allows: ({ value }) => numbersIn(value).length > 0 && numbersIn(value).every((n) => Number.parseFloat(n) === 0),
  },
  {
    name: 'percentage width',
    reason: 'A share of the room, which itself follows from the design system.',
    allows: ({ property, value }) => WIDTHS.includes(property) && numbersIn(value).length > 0 && numbersIn(value).every((n) => /[%/]/.test(n)),
  },
  {
    name: 'leading-none in Header and Footer',
    reason: 'A line as tall as its text adds no space, so the design system sizes and padding alone set the height.',
    allows: ({ file, match }) => (file === 'Header.svelte' || file === 'Footer.svelte') && match === 'leading-none',
  },
  {
    name: 'the editor placeholder',
    reason: 'design/Placeholder.svelte is drawn only in the editor (context.marks), never in a sent email.',
    allows: ({ file }) => file === 'design/Placeholder.svelte',
  },
];

/** Removes comments and keeps the line numbers. Outlook's `<!--[if` comments are markup, so they stay. */
function withoutComments(source: string, file: string): string {
  const blank = (comment: string) => comment.replace(/[^\n]/g, ' ');
  // Only in .svelte: a .ts file may hold "<!--" in a string, with nothing to close it.
  const markup = file.endsWith('.svelte') ? source.replace(/<!--(?!\[if|<!\[)[\s\S]*?-->/g, blank) : source;
  return markup.replace(/(?<=^|\s)\/\*[\s\S]*?\*\//gm, blank).replace(/(?<=^|\s)\/\/.*$/gm, blank);
}

/**
 * Puts `§` in place of each value worked out from a name, such as `${x}` or `{box.x}`. A brace
 * holding a quote, `:`, `;`, `=` or a number to fall back on is left alone, so that a size written
 * inside it is still read.
 */
const withoutValues = (source: string) =>
  source.replace(/\$?\{(?=[^{}\n]*[A-Za-z_])(?![^{}\n]*(?:\?|\|\|)\s*[1-9])[^{}\n'"`:;=]*\}/g, '§');

// Tailwind utilities that take a size.
const SIDE = '(?:-(?:[trblxyse]|tl|tr|bl|br|ss|se|es|ee))?';
const SPACING = String.raw`[pm][xytrblse]?|w|h|size|min-w|min-h|max-w|max-h|gap(?:-[xy])?|space-[xy]|inset(?:-[xy])?|top|right|bottom|left|basis|indent`;
const LINES = `rounded${SIDE}|border${SIDE}|divide-[xy]|outline(?:-offset)?|ring(?:-offset)?|underline-offset|decoration|stroke`;
const UTILITY = `${SPACING}|${LINES}|leading|tracking|text|translate-[xy]|shadow|drop-shadow|blur`;
// The ways to write how much: a number, a fraction, `px`, or a value in brackets with a number in it.
const AMOUNT = String.raw`\d+(?:\.\d+)?(?:\/\d+)?|px|\[(?!#|rgb|hsl)[^\]\s'"]*\d[^\]\s'"]*\]`;
const STEPS = '2xs|xs|sm|md|lg|xl|[2-9]xl';
const NAMED = [
  `(text)-(xs|sm|base|lg|xl|[2-9]xl)`,
  `(rounded${SIDE})-(${STEPS}|full)`,
  `(leading)-(none|tight|snug|normal|relaxed|loose)`,
  `(tracking)-(tighter|tight|wide|wider|widest)`,
  `(shadow|drop-shadow|blur)-(${STEPS}|inner)`,
  `(w|h|size|min-w|min-h|max-w|max-h|basis)-(3xs|${STEPS}|prose)`,
];
const CLASSES = [`(${UTILITY})-(${AMOUNT})`, ...NAMED].map((pattern) => new RegExp(String.raw`(?<![\w-])-?${pattern}(?![\w[/-]|\.\d)`, 'g'));
// Classes that are a size with no amount. These words are only classes inside a string.
const BARE = new RegExp(`^(?:rounded${SIDE}|border${SIDE}|shadow|ring|outline|drop-shadow|blur)$`);

const LENGTH = /(?<![A-Za-z0-9.#§])((?:\d*\.)?\d+)(px|pt|em|rem)(?![A-Za-z0-9-])/g;
// A number inside the braces that a unit follows, as in `${box.x + 4}px`.
const SUM = /\{([^{}\n]*)\}(?:px|pt|em|rem)(?![A-Za-z0-9-])/g;
// A share that is not a width, such as `border-radius: 50%`. The exception decides on widths.
const SHARE = /(?<![\w-])((?:min-|max-)?(?:width|height)|border(?:-[a-z]+)*-radius|(?:padding|margin)(?:-[a-z]+)?|font-size|line-height|gap)\s*:[^;:"'`{}\n]*?((?:\d*\.)?\d+%)/g;
// Sizes kept in a list, such as `widths: [299, 299]`.
const LIST = /\b\w*(widths|heights|sizes)\s*[:=]\s*(\[[^\]\n]*\])/g;
const ATTRIBUTE = /(?<![\w$.-])(?:style:)?(width|height|border|cellpadding|cellspacing|hspace|vspace|size|arcsize|strokeweight|inset|coordsize)=("[^"\n]*"|'[^'\n]*'|\{[^{}\n]*\}|[^\s>"'{]+)/g;
// The same attributes spread from an object, as in `{...{ width: '35%' }}`.
const SPREAD = /(?<![\w$.-])(width|height|border|cellpadding|cellspacing)['"]?\s*:\s*(['"]?(?:\d*\.)?\d+%?)/g;
// A CSS line height with no unit, which LENGTH does not see.
const LINE_HEIGHT = /(line-height)\s*:\s*((?:\d*\.)?\d+)(?![\w.%])/g;
// A default or fallback for a size, such as `let { width = 200 }`. A sum is not matched.
const DEFAULT = /\b\w*(width|height|size|radius|corner|padding|margin|gap|space|indent|thickness)s?(?:\[[^\]\n]*\])?\s*(?:=|\?\?|\|\|)\s*(['"]?(?:\d*\.)?\d+%?['"]?)(?=\s*(?:[,;})]|$))/gi;

/** Every size written in a source, allowed or not. */
function scan(source: string, file: string): Finding[] {
  const written = withoutComments(source, file);
  // Line for line the same as `written`, which still shows what is inside the braces.
  const lines = written.split('\n');
  return withoutValues(written).split('\n').flatMap((content, index) => {
    const raw = lines[index] ?? '';
    const found: Finding[] = [];
    const add = (match: string, property: string, value: string) => found.push({ file, line: index + 1, match, property, value });
    const each = (pattern: RegExp, take: (groups: RegExpMatchArray) => void, line = content) => {
      for (const groups of line.matchAll(pattern)) take(groups);
    };

    for (const pattern of CLASSES) each(pattern, ([match, property = '', value = '']) => add(match, property, value));
    each(/"([^"\n]*)"|'([^'\n]*)'|`([^`\n]*)`/g, ([, double, single, back]) => {
      for (const word of (double ?? single ?? back ?? '').split(/\s+/)) {
        const name = word.slice(word.lastIndexOf(':') + 1);
        if (BARE.test(name)) add(word, name, '');
      }
    });
    each(LENGTH, ([match, value = '']) => add(match, 'length', value));
    const addNumbers = ([match, property = '', value = '']: RegExpMatchArray) => {
      if (numbersIn(value).length) add(match, property, value);
    };
    each(ATTRIBUTE, addNumbers, raw);
    each(LIST, addNumbers, raw);
    each(SUM, ([match, value = '']) => {
      if (numbersIn(value).length) add(match, 'length', value);
    }, raw);
    each(SHARE, ([match, property = '', value = '']) => add(match, property, value));
    each(LINE_HEIGHT, ([match, property = '', value = '']) => add(match, property, value));
    each(DEFAULT, ([match, property = '', value = '']) => add(match, property.toLowerCase(), value));
    if (file.endsWith('.svelte')) each(SPREAD, ([match, property = '', value = '']) => add(match, property, value));
    return found;
  });
}

const violations = (source: string, file = 'Planted.svelte') =>
  scan(source, file)
    .filter((finding) => !EXCEPTIONS.some((exception) => exception.allows(finding)))
    .map(({ line, match }) => `${file}:${line}  ${match}`);

const src = join(import.meta.dirname, '../src');
const sources = readdirSync(src, { recursive: true, encoding: 'utf8' })
  .filter((name) => name.endsWith('.svelte') || name.endsWith('.ts'))
  .map((name) => relative(src, join(src, name)))
  .toSorted()
  .map((file) => ({ file, source: readFileSync(join(src, file), 'utf8') }));

describe('the block sources', () => {
  it('are all read', () => {
    expect(sources.map(({ file }) => file)).toEqual(expect.arrayContaining(['Button.svelte', 'Column.svelte', 'table.ts', 'design/Node.svelte']));
  });

  it.each(sources)('$file writes no size of its own', ({ file, source }) => {
    expect(violations(source, file)).toEqual([]);
  });

  it.each(EXCEPTIONS)('still need the exception for $name', (exception) => {
    expect(sources.some(({ file, source }) => scan(source, file).some(exception.allows))).toBe(true);
  });
});

describe('the scanner catches a planted size', () => {
  it.each([
    // Tailwind classes
    '<td class="p-4">',
    '<div class="shadow-[0_4px_20px_#000]">',
    '<div class="p-[0_12px]">',
    '<td class="px-[${box.x + 4}px]">',
    '<td class="p-[${big ? 24 : 12}px]">',
    '<td class="mb-[${gap.block ?? 30}px]">',
    '<td height={size + 12}>',
    '<div style="border-radius: 50%">',
    '<div style="padding: 0 5%">',
    "const ROW = { half: { widths: [299, 299] } };",
    '<td class="py-[13px]">',
    '<td class="rounded-lg">',
    '<td class="border-l-4">',
    '<p class="text-base">',
    '<div class="flex gap-2">',
    '<td class="max-sm:px-5">',
    '<td class="-mt-2">',
    '<td class="!pb-px">',
    '<td class="rounded">',
    '<td class="rounded-tr">',
    '<table class="w-full border">',
    '<td class="border-t border-line">',
    '<div class="shadow-md">',
    '<div class="max-w-md">',
    '<div class="leading-[1.5]">',
    '<div class="leading-tight">',
    '<div class="tracking-wide">',
    '<td class="h-[50%]">',
    "<td class={['font-sans', 'pb-8']}>",
    "const box = { space: 'mb-6', align: 'left' };",
    'const usual = `text-[15px] leading-[${body.line}]`;',
    "const size = big ? 'p-8' : `p-[${x}px]`;",
    // style attributes and strings
    '<div style="margin: 4px;">',
    '<div style="padding: 0 12px">',
    '<div style="max-width: {width}px; font-size: 13px;">',
    '<div style="line-height: 1.4">',
    "style={tone ? 'border-radius: 6px' : undefined}",
    'return `box-shadow: 0 4px ${blur}px black;`;',
    '<div style:padding="1em">',
    // HTML attributes
    '<img width="200">',
    '<img height=40>',
    '<table border="1">',
    '<table cellpadding="8">',
    '<table cellspacing={4}>',
    '<td height="100%">',
    '<Spacer height={20} />',
    "<td width={narrow ? '200' : undefined}>",
    "<th {...narrow ? { width: '180' } : {}}>",
    'let { width = 600 }: { width?: number } = $props();',
    'const corner = 8;',
    '<Column width={wanted ?? 300}>',
    'const column = (i: number) => layout.widths[i] ?? 199;',
    // VML and mso
    '{@html mso`<v:rect style="height:40px;width:${width}px;">`}',
    '{@html mso`<v:roundrect arcsize="10%">`}',
    '{@html mso`<v:rect strokeweight="2">`}',
    '{@html mso`<v:textbox inset="0,10,0,0">`}',
    '{@html mso`<td width="600">`}',
    '{@html mso`<center style="font-size:14px;">`}',
    '<td style="mso-padding-alt: 12pt 0;">',
    "{@html '<!--[if mso]><table width=\"600\"><![endif]-->'}",
  ])('in %s', (planted) => {
    expect(violations(planted)).not.toEqual([]);
  });

  it('and says which line it is on', () => {
    expect(violations('<!-- a comment\n  over two lines -->\n<td class="p-4">')).toEqual(['Planted.svelte:3  p-4']);
  });

  it('keeps leading-none to the files that are listed', () => {
    expect(violations('<div class="leading-none">', 'Text.svelte')).not.toEqual([]);
  });

  it.each([
    "`rounded-[${corner}px] text-[${text.size}px] font-[${text.weight}] tracking-[${text.tracking}px]`,",
    ": `border-[${line}px] border-brand bg-surface px-[${inner(style.x)}px] py-[${inner(style.y)}px] text-brand`,",
    '<table class="w-full rounded-[{Math.max(0, corner - edge)}px] bg-surface font-sans text-ink">',
    'return `box-shadow: 0 ${y}px ${blur}px rgba(${value >> 16}, ${(value >> 8) & 255}, ${value & 255}, ${opacity});`;',
    'height = 2 * style.y + Math.round(text.size * 1.3),',
    '<table width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full border-collapse">',
    '<td class="border-t-[{divider.thickness}px] border-line text-[0px] leading-[0px]">&nbsp;</td>',
    '<td class={[narrow && \'w-[35%]\', `p-[${cell}px]`]} width={narrow ? \'35%\' : undefined}>',
    '<img class="block border-0" style="width: 100%; max-width: {width}px; height: auto;">',
    '<table style="max-width: {width}px; margin: 0 auto;">',
    '<ul class="m-0 pl-[{box.indent}px] text-copy rounded-theme">',
    'if (!Number.isInteger(width) || width <= 0) throw new Error();',
    '<!-- text-[16px] is the usual size -->',
  ])('and lets %s through', (line) => {
    expect(violations(line)).toEqual([]);
  });
});
