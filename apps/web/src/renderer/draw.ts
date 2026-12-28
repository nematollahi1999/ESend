// Draws a design with the blocks the renderer was built with. No Vite server runs here:
// the command line's loader, which starts one, is never imported.
import { designTemplate } from '@mail/blocks/design';
import { resolveDesignImages, type Design } from '@mail/blocks/design/model';
import { resolveImages, type DesignSystem, type ImageBases, type LoadedTemplate, type Variant } from '@mail/core';
import { DESIGN_KEY } from '@mail/core/design-system';
import type { Component } from 'svelte';
import { render } from 'svelte/server';

/**
 * A design system and a design name an uploaded picture or an icon by reference. Both are
 * checked as such, and only what the blocks are handed to draw holds addresses.
 */
export const drawWith =
  // `marks` are the comments the editor finds blocks by. An email that is sent has none.
  (variants: Variant[], bases: ImageBases, { marks = true } = {}) =>
  (name: string, design: Design, sample: unknown): LoadedTemplate => {
    const template = designTemplate(design, {
      marks,
      // A block with a saved style is drawn from the design system of that style.
      variants: variants.map((variant) => ({ ...variant, design: resolveImages(variant.design, bases) })),
    });
    return {
      ...template,
      // The component's own properties are what `props` holds.
      component: template.component as unknown as Component,
      props: { ...template.props, design: resolveDesignImages(template.props.design, bases) },
      name,
      sample,
      render: ((component: Component, options: { context: Map<string, DesignSystem> }) => {
        const context = new Map(options.context);
        context.set(DESIGN_KEY, resolveImages(context.get(DESIGN_KEY)!, bases));
        return render(component, { ...options, context } as never);
      }) as typeof render,
    };
  };
