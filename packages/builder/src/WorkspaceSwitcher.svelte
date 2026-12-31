<!-- Which workspace is open, and the way to another one. -->
<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
  import ChevronsUpDown from '@lucide/svelte/icons/chevrons-up-down';
  import type { Workspace } from './templates.ts';

  let { current, workspaces }: { current: Workspace; workspaces: Workspace[] } = $props();
  const id = $props.id();
</script>

<span id={`${id}-label`} class="px-2 text-xs font-medium text-muted-foreground">Workspace</span>
<DropdownMenu.Root>
  <DropdownMenu.Trigger>
    {#snippet child({ props })}
      <!-- Named by the words above it and the name in it. -->
      <Button {...props} variant="outline" class="w-full justify-between gap-2 bg-background px-2" aria-labelledby={`${id}-label ${id}-name`}>
        <span class="grid size-6 shrink-0 place-items-center rounded-md bg-muted text-xs font-semibold uppercase" aria-hidden="true">{current.name.slice(0, 1)}</span>
        <span id={`${id}-name`} class="min-w-0 flex-1 truncate text-left">{current.name}</span>
        <ChevronsUpDown class="text-muted-foreground" aria-hidden="true" />
      </Button>
    {/snippet}
  </DropdownMenu.Trigger>
  <DropdownMenu.Content>
    <DropdownMenu.RadioGroup value={current.id} onValueChange={(chosen) => (location.hash = `/${chosen}`)}>
      {#each workspaces as choice (choice.id)}
        <DropdownMenu.RadioItem value={choice.id} closeOnSelect>
          <span class="min-w-0 truncate">{choice.name}</span>
        </DropdownMenu.RadioItem>
      {/each}
    </DropdownMenu.RadioGroup>
  </DropdownMenu.Content>
</DropdownMenu.Root>
