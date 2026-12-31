<!-- A card of related values, with its heading. -->
<script lang="ts">
  import { cn } from '$lib/utils.js';
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';

  let {
    title,
    about,
    class: className,
    children,
    ...rest
  }: HTMLAttributes<HTMLDivElement> & { title?: string; about?: string; children: Snippet } = $props();
</script>

<div class={cn('flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-4 shadow-xs', className as string)} {...rest}>
  {#if title}
    <div class="flex flex-col gap-1">
      <h3 class="text-sm font-semibold">{title}</h3>
      {#if about}<p class="text-xs text-muted-foreground">{about}</p>{/if}
    </div>
  {/if}
  {@render children()}
</div>
