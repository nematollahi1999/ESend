<!-- Writes the files of a published version, for a service that sends the email itself. -->
<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import * as Dialog from '$lib/components/ui/dialog/index.js';
  import { Label } from '$lib/components/ui/label/index.js';
  import * as NativeSelect from '$lib/components/ui/native-select/index.js';
  import { api } from './api.ts';
  import type { Editor } from './editor.svelte.ts';
  import ExportedFiles from './ExportedFiles.svelte';
  import Icon from './Icon.svelte';
  import { versionsOf, type PublishedVersion } from './published.ts';

  let { editor, onclose }: { editor: Editor; onclose: () => void } = $props();

  interface Exported {
    version: string;
    files: Record<string, string>;
    notes: string[];
  }

  let versions = $state.raw<PublishedVersion[]>();
  let version = $state('');
  let target = $state('handlebars');
  let exported = $state.raw<Exported & { target: string }>();
  let error = $state('');
  let busy = $state(false);

  const uid = $props.id();

  async function load() {
    try {
      versions = await versionsOf(editor);
      version = versions[0]?.version ?? '';
    } catch (problem) {
      error = (problem as Error).message;
    }
  }
  void load();

  async function run(event: SubmitEvent) {
    event.preventDefault();
    busy = true;
    error = '';
    exported = undefined;
    const chosen = target;
    try {
      const made = await api<Exported>('POST', editor.address(`/api/designs/${editor.name}/export`), { target: chosen, version });
      exported = { ...made, target: chosen };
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
      <Dialog.Description>Files of a published version, for a service that sends the email itself. To send from your own app, ask the API instead.</Dialog.Description>
    </Dialog.Header>
    {#if versions && !versions.length}
      <p class="rounded-lg border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">Publish this template first: an export is of a published version.</p>
    {/if}
    <form class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4" onsubmit={run}>
      {#if versions?.length}
        <div class="grid min-w-0 gap-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
          <div class="grid gap-2">
            <Label for={`${uid}-version`}>Version</Label>
            <NativeSelect.Root id={`${uid}-version`} class="w-full" bind:value={version} onchange={() => (exported = undefined)}>
              {#each versions as each, index (each.version)}<NativeSelect.Option value={each.version}>{each.version}{index ? '' : ' (newest)'}</NativeSelect.Option>{/each}
            </NativeSelect.Root>
          </div>
          <div class="grid min-w-0 gap-2">
            <Label for={`${uid}-format`}>Format</Label>
            <NativeSelect.Root id={`${uid}-format`} class="w-full" bind:value={target} onchange={() => (exported = undefined)}>
              <NativeSelect.Option value="handlebars">Handlebars</NativeSelect.Option>
              <NativeSelect.Option value="liquid">Liquid</NativeSelect.Option>
              <NativeSelect.Option value="html">Plain HTML, filled with the example values</NativeSelect.Option>
            </NativeSelect.Root>
          </div>
        </div>
        <p class="text-xs leading-relaxed text-muted-foreground">Services differ in what they accept of a template language: try the files there before you rely on them. A WHMCS export is not available yet.</p>
      {/if}
      <Dialog.Footer>
        <Button variant="outline" onclick={onclose}>Close</Button>
        {#if versions?.length}<Button type="submit" disabled={busy}><Icon name="share" /> {busy ? 'Exporting…' : 'Export'}</Button>{/if}
      </Dialog.Footer>
    </form>
    {#if error}<pre role="alert" class="min-w-0 rounded-lg bg-destructive-soft px-3 py-2.5 font-sans text-sm wrap-anywhere whitespace-pre-wrap text-destructive">{error}</pre>{/if}
    {#if exported}
      {#each exported.notes as note (note)}<p class="text-xs wrap-anywhere text-muted-foreground">{note}</p>{/each}
      <ExportedFiles files={exported.files} prefix={`${editor.name}-${exported.version}-${exported.target}`} />
    {/if}
  </Dialog.Content>
</Dialog.Root>
