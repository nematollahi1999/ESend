<script lang="ts">
  import type { Snippet } from 'svelte';
  import { mso } from '@mail/core/outlook';

  let { children }: { children?: Snippet } = $props();
</script>

<!-- Columns sit side by side while they fit and stack when they do not, with no media query.
     Classic Outlook cannot do that, so it gets a real table. -->
{@html mso`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>`}
<div class="text-[0px]">{@render children?.()}</div>
{@html mso`</tr></table>`}
