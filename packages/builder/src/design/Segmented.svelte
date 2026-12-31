<!-- A switch between two or three views: buttons of which one is pressed. -->
<script lang="ts" generics="T extends string">
  import { Button } from '$lib/components/ui/button/index.js';
  import { cn } from '$lib/utils.js';
  import Icon, { type IconName } from '../Icon.svelte';

  let {
    label,
    value,
    options,
    onchange,
    class: className,
  }: {
    label: string;
    value: T;
    options: { value: T; label: string; icon?: IconName }[];
    onchange: (value: T) => void;
    class?: string;
  } = $props();
</script>

<div role="group" aria-label={label} class={cn('inline-flex shrink-0 gap-0.5 rounded-lg bg-muted p-0.5', className)}>
  {#each options as option (option.value)}
    <Button
      variant="ghost"
      size="sm"
      class="text-muted-foreground max-sm:px-2 aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-sm"
      aria-pressed={value === option.value}
      onclick={() => onchange(option.value)}
    >
      {#if option.icon}<Icon name={option.icon} />{/if}
      {option.label}
    </Button>
  {/each}
</div>
