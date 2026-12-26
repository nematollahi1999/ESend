// Draws a design with the blocks the renderer was built with. No Vite server runs here:
// the command line's loader, which starts one, is never imported.
import { designTemplate } from '@mail/blocks/design';
import type { Design } from '@mail/blocks/design/model';
import type { LoadedTemplate, Variant } from '@mail/core';
import type { Component } from 'svelte';
import { render } from 'svelte/server';

export const drawWith =
  (variants: Variant[]) =>
  (name: string, design: Design, sample: unknown): LoadedTemplate => {
    const template = designTemplate(design, { marks: true, variants });
    // The component's own properties are what `props` holds.
    return { ...template, component: template.component as unknown as Component, name, sample, render };
  };
