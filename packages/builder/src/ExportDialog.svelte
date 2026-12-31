<!-- Saves, then writes the files an app can use. -->
<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import * as Dialog from '$lib/components/ui/dialog/index.js';
  import { Label } from '$lib/components/ui/label/index.js';
  import * as NativeSelect from '$lib/components/ui/native-select/index.js';
  import { api } from './api.ts';
  import type { Editor } from './editor.svelte.ts';
  import ExportedFiles from './ExportedFiles.svelte';
  import Icon from './Icon.svelte';

  let { editor, onclose }: { editor: Editor; onclose: () => void } = $props();

  interface Exported {
    directory: string;
    notes: string[];
    files: Record<string, string>;
  }

  let target = $state('handlebars');
  let exported = $state.raw<Exported>();
  let error = $state('');
  let busy = $state(false);

  const uid = $props.id();

  async function run(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    error = '';
    exported = undefined;
    try {
      if (!(await editor.save())) throw new Error(editor.saveError);
      exported = await api<Exported>('POST', editor.address(`/api/designs/${editor.name}/export`), { target });
    } catch (problem) {
      error = (problem as Error).message;
    } finally {
      busy = false;
    }
  }
</script>

<Dialog.Root open onOpenChange={(open) => !open && onclose()}>
  <Dialog.Content showCloseButton={false} class="max-h-[90dvh] grid-cols-[minmax(0,1fr)] gap-4 overflow-y-auto sm:max-w-xl">
    <Dialog.Header>
      <Dialog.Title class="font-heading text-lg leading-snug font-bold wrap-anywhere">Export {editor.name}</Dialog.Title>
      <Dialog.Description>Saves the template, then writes the files an app can use. A WHMCS export is not available yet.</Dialog.Description>
    </Dialog.Header>
    <form class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4" onsubmit={run}>
      <div class="grid gap-2">
        <Label for={`${uid}-format`}>Format</Label>
        <NativeSelect.Root id={`${uid}-format`} class="w-full" bind:value={target} onchange={() => (exported = undefined)}>
          <NativeSelect.Option value="handlebars">Handlebars</NativeSelect.Option>
          <NativeSelect.Option value="liquid">Liquid</NativeSelect.Option>
          <NativeSelect.Option value="html">Plain HTML, filled with the example values</NativeSelect.Option>
        </NativeSelect.Root>
      </div>
      <Dialog.Footer>
        <Button variant="outline" onclick={onclose}>Close</Button>
        <Button type="submit" disabled={busy}><Icon name="share" /> {busy ? 'Exporting…' : 'Save and export'}</Button>
      </Dialog.Footer>
    </form>
    {#if error}<pre role="alert" class="min-w-0 rounded-lg bg-destructive-soft px-3 py-2.5 font-sans text-sm wrap-anywhere whitespace-pre-wrap text-destructive">{error}</pre>{/if}
    {#if exported}
      <p class="flex items-start gap-2.5 rounded-lg bg-success-soft px-3 py-2.5 text-sm text-success"><span class="mt-0.5"><Icon name="check" /></span> <span class="min-w-0">Written to <code class="font-mono text-xs break-all">{exported.directory}</code></span></p>
      {#each exported.notes as note (note)}<p class="text-xs wrap-anywhere text-muted-foreground">{note}</p>{/each}
      <ExportedFiles files={exported.files} prefix={`${editor.name}-${target}`} />
    {/if}
  </Dialog.Content>
</Dialog.Root>
