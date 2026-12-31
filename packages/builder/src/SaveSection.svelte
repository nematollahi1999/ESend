<!-- Saving the selected block, with everything in it, to insert into other emails. -->
<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import * as Dialog from '$lib/components/ui/dialog/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import { Label } from '$lib/components/ui/label/index.js';
  import { api } from './api.ts';
  import { commitTyping } from './commit.ts';
  import type { Editor } from './editor.svelte.ts';
  import Icon from './Icon.svelte';
  import { sectionFrom } from './sections.ts';

  let { editor, path }: { editor: Editor; path: string } = $props();

  const uid = $props.id();
  let naming = $state(false);
  let name = $state('');
  let error = $state('');
  let saving = $state(false);
  /** Forgotten when another block is selected. */
  let done = $derived<string>(editor.selected && '');

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    error = '';
    saving = true;
    try {
      commitTyping();
      await api('POST', editor.address('/api/sections'), sectionFrom(editor.design, editor.sample, path, name.trim()));
      editor.sectionsChanged();
      done = `Saved the section “${name.trim()}”. It is in the list under Add a block.`;
      name = '';
      naming = false;
    } catch (problem) {
      error = (problem as Error).message;
    } finally {
      saving = false;
    }
  }
</script>

<div class="grid justify-items-start gap-2 border-t pt-4">
  <Button variant="outline" size="sm" class="w-full" onclick={() => ((error = ''), (naming = true))}><Icon name="copy" /> Save as section</Button>
  <p class="text-xs text-muted-foreground" aria-live="polite">{done || 'Keeps a copy of this block to insert into other emails.'}</p>
</div>

{#if naming}
  <Dialog.Root open onOpenChange={(open) => !open && (naming = false)}>
    <Dialog.Content showCloseButton={false} class="max-h-[90dvh] grid-cols-[minmax(0,1fr)] gap-5 overflow-y-auto sm:max-w-md">
      <Dialog.Header>
        <Dialog.Title class="font-heading text-lg font-bold">Save as section</Dialog.Title>
        <Dialog.Description>A copy of this block, with the data fields it uses and their example values.</Dialog.Description>
      </Dialog.Header>
      <form class="grid gap-5" onsubmit={save}>
        <div class="grid gap-2">
          <Label for={`${uid}-name`}>Section name</Label>
          <Input id={`${uid}-name`} bind:value={name} required maxlength={60} placeholder="Payment details" />
        </div>
        {#if error}<p role="alert" class="text-sm text-destructive">{error}</p>{/if}
        <Dialog.Footer>
          <Button variant="outline" onclick={() => (naming = false)}>Cancel</Button>
          <Button type="submit" disabled={saving}>Save section</Button>
        </Dialog.Footer>
      </form>
    </Dialog.Content>
  </Dialog.Root>
{/if}
