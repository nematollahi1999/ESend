// PRD, Milestone 1: the type scale holds the sizes, line heights and weights of
// headings, body and small text.
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { changeDesignSystem, compile, defaultDesignSystem, type DesignSystemChanges } from '@mail/core';
import { createLoader, type Loader } from '@mail/core/loader';

const root = join(import.meta.dirname, '../../..');
let loader: Loader;
beforeAll(async () => {
  loader = await createLoader(root);
});
afterAll(() => loader.close());

const words = (text: string) => [{ text }];
const design = {
  version: '1.0.0',
  title: 'Weights',
  subject: words('Weights'),
  preview: words('Weights'),
  fields: [],
  root: {
    block: 'Container',
    children: [
      {
        block: 'Section',
        children: [
          { block: 'Text', props: { text: words('Running words') } },
          { block: 'Text', props: { text: words('Small words'), variant: 'small' } },
          { block: 'Text', props: { text: words('Strong words'), variant: 'strong' } },
          { block: 'Notice', props: { text: words('Noted words') } },
          { block: 'Notice', props: { title: 'Alarm', text: words('Warned words'), variant: 'danger' } },
        ],
      },
    ],
  },
};

/** The weight written on the element whose own text starts with these words. */
async function weights(changes: DesignSystemChanges) {
  const template = await loader.design('weights', design, {});
  const { html } = await compile(template, changeDesignSystem(defaultDesignSystem, changes));
  return (text: string) => {
    const style = new RegExp(`style="([^"]*)"[^>]*>(?:<!--[^>]*-->|\\s)*${text}`).exec(html)?.[1];
    expect(style, text).toBeDefined();
    return /font-weight: (\d+)/.exec(style!)?.[1];
  };
}

describe('the weights of the type scale', () => {
  it('reach body text, small text and the titles of warnings', async () => {
    const of = await weights({ type: { body: { weight: 500 }, small: { weight: 600 }, caption: { weight: 800 } } });
    expect(of('Running words')).toBe('500');
    expect(of('Small words')).toBe('600');
    expect(of('Noted words')).toBe('600');
    expect(of('Alarm')).toBe('800');
    // Bold text stays bold.
    expect(of('Strong words')).toBe('700');
  });
});
