<!-- Gives the block inside it the design system of a saved style. -->
<script lang="ts">
  import { setContext, untrack, type Snippet } from 'svelte';
  import { DESIGN_KEY, type DesignSystem } from '@mail/core/design-system';

  let { design, children }: { design: DesignSystem; children: Snippet } = $props();

  // A block reads its design system once, as it is drawn.
  setContext(DESIGN_KEY, untrack(() => design));
</script>

{@render children()}
