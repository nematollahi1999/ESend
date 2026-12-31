<!-- Said where a list has nothing in it yet. -->
<script lang="ts">
  import * as Empty from '$lib/components/ui/empty/index.js';
  import type { Snippet } from 'svelte';

  let { text, icon }: { text: string; icon: Snippet } = $props();
</script>

<Empty.Root class="flex-none gap-3 rounded-xl border bg-card px-4 py-8">
  <Empty.Header>
    <Empty.Media variant="icon">{@render icon()}</Empty.Media>
    <Empty.Description>{text}</Empty.Description>
  </Empty.Header>
</Empty.Root>
