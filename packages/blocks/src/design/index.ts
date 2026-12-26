// Turns a design into something the compiler can build, the same way it builds a
// coded template. The design is data: no Svelte is ever written or compiled from it.
import type { Variant } from '@mail/core';
import type { Component } from 'svelte';
import { checkDesign } from './check.ts';
import Design from './Design.svelte';
import { designSchema, parseDesign } from './parse.ts';
import { designMeta } from './meta.ts';

/**
 * `marks` adds comments around each block, so that the editor can find it in the email.
 * `components` are a workspace's own blocks, drawn in place of the built-in ones.
 * `variants` are the styles it has saved.
 */
export function designTemplate(
  input: unknown,
  { marks = false, components = {} as Record<string, Component>, variants = [] as Variant[] } = {},
) {
  const design = parseDesign(input);
  const problems = checkDesign(design, variants);
  return {
    component: Design,
    props: { design, broken: problems.map((p) => p.path), marks, components, variants },
    schema: designSchema(design.fields),
    meta: designMeta(design),
    problems: problems.map((p) => p.message),
  };
}
