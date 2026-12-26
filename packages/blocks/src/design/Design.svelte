<script lang="ts">
  import type { Variant } from '@mail/core';
  import type { Component } from 'svelte';
  import { Container } from '../index.ts';
  import { widthsOf } from '../layout.ts';
  import { useDesign } from '../use-design.ts';
  import NodeView from './Node.svelte';
  import type { Design } from './types.ts';

  let {
    design,
    broken,
    marks,
    components = {},
    variants = [],
  }: { design: Design; broken: string[]; marks: boolean; components?: Record<string, Component>; variants?: Variant[] } = $props();

  const { content } = widthsOf(useDesign());

  // A workspace's own blocks stand in for the built-in ones of the same name.
  const Card = $derived((components.Container ?? Container) as typeof Container);

  const context = () => ({
    marks,
    components,
    variants,
    broken: new Set(broken),
    links: new Set(design.fields.filter((f) => f.type === 'url').map((f) => f.name)),
  });
</script>

{#snippet part(footers: boolean)}
  <!-- The path is the place in the design, whichever side of the card the block is drawn on. -->
  {#each design.root.children ?? [] as node, i (i)}{#if (node.block === 'Footer') === footers}<NodeView {node} path={`${i}`} width={content} context={context()} />{/if}{/each}
{/snippet}

{#snippet footer()}{@render part(true)}{/snippet}

<Card footer={design.root.children?.some((node) => node.block === 'Footer') ? footer : undefined}>{@render part(false)}</Card>
