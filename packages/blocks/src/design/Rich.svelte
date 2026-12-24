<script lang="ts">
  import { v } from '@mail/core/tokens';
  import type { Segment } from './types.ts';

  // `accent` shows field values in the brand colour, as headings do.
  let { pieces = [], links, accent = false }: { pieces?: Segment[]; links: Set<string>; accent?: boolean } = $props();
</script>

<!-- One line, so that no space creeps in between the pieces. A link field stays clickable. -->
{#each pieces as piece, i (i)}{#if 'text' in piece}{piece.text}{:else if links.has(piece.field)}<a href={v(piece.field)} class="break-all text-brand">{v(piece.field)}</a>{:else if accent}<span class="text-brand">{v(piece.field)}</span>{:else}{v(piece.field)}{/if}{/each}
