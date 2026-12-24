<script lang="ts">
  import { v } from '@mail/core/tokens';
  import type { Segment } from './types.ts';

  let { pieces = [], links }: { pieces?: Segment[]; links: Set<string> } = $props();
</script>

<!-- One line, so that no space creeps in between the pieces. A link field stays clickable. -->
{#each pieces as piece, i (i)}{#if 'text' in piece}{piece.text}{:else if links.has(piece.field)}<a href={v(piece.field)} class="break-all text-brand">{v(piece.field)}</a>{:else}{v(piece.field)}{/if}{/each}
