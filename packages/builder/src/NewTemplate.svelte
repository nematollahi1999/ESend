<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import * as Dialog from '$lib/components/ui/dialog/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import { Label } from '$lib/components/ui/label/index.js';
  import { onDestroy, onMount } from 'svelte';
  import { api, scoped } from './api.ts';
  import { useHost } from './host.ts';
  import { drawing } from './queue.ts';
  import Thumbnail from './Thumbnail.svelte';
  import type { StartingPoint } from './templates.ts';

  let { workspace, starters, onclose }: { workspace: string; starters: StartingPoint[]; onclose: () => void } = $props();

  const host = useHost();
  let name = $state('');
  let starter = $state('blank');
  let error = $state('');
  let previews = $state<Record<string, string>>({});
  /** Pictures still waiting when the dialog closes are not asked for. */
  const closed = new AbortController();
  onDestroy(() => closed.abort());

  onMount(() => {
    for (const { id, design, sample } of starters) {
      // One after another: the server draws only a few at a time for one account.
      drawing(() => api<{ html: string }>('POST', scoped('/api/render', workspace), { name: id, design, sample }), closed.signal).then(
        (rendered) => (previews[id] = rendered.html),
        // Without a picture the choice still works.
        () => {},
      );
    }
  });

  async function create(event: SubmitEvent) {
    event.preventDefault();
    error = '';
    try {
      await api('POST', scoped('/api/designs', workspace), { name, starter });
      location.hash = `/${workspace}/${name}`;
    } catch (problem) {
      error = (problem as Error).message;
    }
  }
</script>

<Dialog.Root open onOpenChange={(open) => !open && onclose()}>
  <Dialog.Content class="max-h-[90dvh] gap-5 overflow-y-auto sm:max-w-3xl">
    <Dialog.Header>
      <Dialog.Title class="text-lg font-bold">New template</Dialog.Title>
      <Dialog.Description>Choose a starting point. You can change everything later.</Dialog.Description>
    </Dialog.Header>
    <form class="grid gap-5" onsubmit={create}>
      <div class="grid gap-2">
        <Label for="new-name">Name</Label>
        <Input id="new-name" bind:value={name} required pattern="[a-z0-9][a-z0-9\-]*" maxlength={64} placeholder="order-shipped" aria-describedby="new-name-hint" />
        <p class="text-xs text-muted-foreground" id="new-name-hint">{host.nameHint}</p>
      </div>
      <fieldset class="min-w-0">
        <legend class="mb-2 text-sm font-medium">Start from</legend>
        <div class="grid gap-3 sm:grid-cols-3">
          {#each starters as choice (choice.id)}
            <label class="flex cursor-pointer flex-col overflow-hidden rounded-xl border bg-card transition-[border-color,box-shadow] hover:border-ring/60 has-checked:border-foreground has-checked:ring-1 has-checked:ring-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
              <div class="border-b"><Thumbnail srcdoc={previews[choice.id]} title={`${choice.label} preview`} /></div>
              <span class="flex items-start gap-2.5 p-3">
                <input type="radio" class="mt-0.5 size-4 shrink-0 accent-foreground" bind:group={starter} value={choice.id} aria-label={choice.label} aria-describedby={`about-${choice.id}`} />
                <span class="grid gap-0.5">
                  <strong class="text-sm font-semibold">{choice.label}</strong>
                  <span class="text-xs text-muted-foreground" id={`about-${choice.id}`}>{choice.about}</span>
                </span>
              </span>
            </label>
          {/each}
        </div>
      </fieldset>
      {#if error}<p role="alert" class="text-sm whitespace-pre-wrap text-destructive">{error}</p>{/if}
      <!-- The buttons stay in view however many starting points there are. -->
      <Dialog.Footer class="sticky -bottom-6 -mx-6 -mb-6 border-t bg-popover px-6 py-4">
        <Button type="button" variant="outline" onclick={onclose}>Cancel</Button>
        <Button type="submit">Create template</Button>
      </Dialog.Footer>
    </form>
  </Dialog.Content>
</Dialog.Root>
