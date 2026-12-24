// The syntax of each template language (PRD section 6). The only place that writes it.

export type Language = 'smarty' | 'handlebars' | 'liquid';

/** `html` is escaped. `line` is the subject or preview text, which has no line breaks. */
export type Mode = 'html' | 'text' | 'line';

export interface Reference {
  path: string;
  /** Starts with a loop variable. */
  local: boolean;
  inLoop: boolean;
}

export interface Writer {
  label: string;
  /** Template text, written so that the language does not read it as its own syntax. */
  literal(text: string, mode: Mode): string;
  /** A whole <style> element. */
  style(css: string): string;
  value(ref: Reference, isHtml: boolean, mode: Mode): string;
  openIf(ref: Reference): string;
  openExpression(expression: string): string;
  otherwise: string;
  closeIf: string;
  openEach(items: Reference, as: string): string;
  closeEach: string;
  /** Names the language reads as something other than a field. */
  reserved: ReadonlySet<string>;
}

const ENTITY: Record<string, string> = { '{': '&#123;', '}': '&#125;' };
const braceEntities = (text: string) => text.replace(/[{}]/g, (c) => ENTITY[c]!);
const spaceBraces = (css: string) => css.replace(/\{(?=[{%])/g, '{ ');

const smartyValue = (ref: Reference) => `$${ref.path}`;

const smarty: Writer = {
  label: 'Smarty',
  literal: (text, mode) => (mode === 'html' ? braceEntities(text) : text.replaceAll('{', '{ldelim}')),
  style: (css) => `{literal}${css}{/literal}`,
  value: (ref, isHtml, mode) => (mode === 'html' && !isHtml ? `{${smartyValue(ref)}|escape:'html'}` : `{${smartyValue(ref)}}`),
  openIf: (ref) => `{if ${smartyValue(ref)}}`,
  openExpression: (expression) => `{if ${expression}}`,
  otherwise: '{else}',
  closeIf: '{/if}',
  openEach: (items, as) => `{foreach ${smartyValue(items)} as $${as}}`,
  closeEach: '{/foreach}',
  reserved: new Set(['smarty']),
};

/** Words that Handlebars would run instead of looking up. */
const HELPERS = new Set(['if', 'unless', 'each', 'with', 'log', 'lookup', 'helperMissing', 'blockHelperMissing', 'else', 'this']);

function handlebarsPath({ path, local, inLoop }: Reference): string {
  if (local) return path;
  // Inside a loop a bare name is looked for in the current item.
  if (inLoop) return `@root.${path}`;
  return HELPERS.has(path.split('.')[0]!) ? `this.${path}` : path;
}

const handlebars: Writer = {
  label: 'Handlebars',
  literal(text, mode) {
    if (mode === 'html') return braceEntities(text);
    // A brace next to a tag stops the template compiling, so none is written as it is.
    // A backslash right before a tag would disable it, unless there is one more.
    return text.replace(
      /(\\*)([{}])/g,
      (_, slashes: string, brace: string) => `${slashes}${slashes ? '\\' : ''}{{{lookup "${brace}" 0}}}`,
    );
  },
  style: spaceBraces,
  value: (ref, isHtml, mode) =>
    mode === 'html' && !isHtml ? `{{${handlebarsPath(ref)}}}` : `{{{${handlebarsPath(ref)}}}}`,
  openIf: (ref) => `{{#if ${handlebarsPath(ref)}}}`,
  openExpression() {
    throw new Error('Handlebars has no condition expressions.');
  },
  otherwise: '{{else}}',
  closeIf: '{{/if}}',
  openEach: (items, as) => `{{#each ${handlebarsPath(items)} as |${as}|}}`,
  closeEach: '{{/each}}',
  reserved: new Set(),
};

const liquid: Writer = {
  label: 'Liquid',
  literal: (text, mode) => (mode === 'html' ? braceEntities(text) : text.replaceAll('{', "{{ '{' }}")),
  style: spaceBraces,
  value(ref, isHtml, mode) {
    const filter = isHtml || mode === 'text' ? '' : mode === 'html' ? ' | escape' : ' | strip_newlines';
    return `{{ ${ref.path}${filter} }}`;
  },
  openIf: (ref) => `{% if ${ref.path} %}`,
  openExpression: (expression) => `{% if ${expression} %}`,
  otherwise: '{% else %}',
  closeIf: '{% endif %}',
  openEach: (items, as) => `{% for ${as} in ${items.path} %}`,
  closeEach: '{% endfor %}',
  reserved: new Set(['true', 'false', 'nil', 'null', 'empty', 'blank']),
};

export const WRITERS: Record<Language, Writer> = { smarty, handlebars, liquid };
