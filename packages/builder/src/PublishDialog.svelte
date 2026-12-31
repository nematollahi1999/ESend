<!-- Publishes the template, lists what was published, and goes back to an older version. -->
<script lang="ts">
  import { Badge } from '$lib/components/ui/badge/index.js';
  import { Button } from '$lib/components/ui/button/index.js';
  import * as Dialog from '$lib/components/ui/dialog/index.js';
  import { api } from './api.ts';
  import { commitTyping } from './commit.ts';
  import type { Editor } from './editor.svelte.ts';
  import Icon from './Icon.svelte';
  import { versionsOf, type PublishedVersion } from './published.ts';

  let { editor, onclose }: { editor: Editor; onclose: () => void } = $props();

  let versions = $state.raw<PublishedVersion[]>();
  let published = $state('');
  /** Whether what was just published is a new major version. */
  let major = $state(false);
  /** The older version that was asked for, until it is confirmed. */
  let asked = $state('');
  let error = $state('');
  let busy = $state(false);

  const majorOf = (version: string) => version.split('.')[0]!;
  const when = (time: string) => new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  const renderAddress = $derived(`${location.origin}/api/v1/templates/${editor.name}/render`);

  async function load() {
    try {
      versions = await versionsOf(editor);
    } catch (problem) {
      error = (problem as Error).message;
    }
  }
  void load();

  async function publish(path: string, save: boolean) {
    busy = true;
    error = published = asked = '';
    const newest = versions?.[0]?.version;
    try {
      if (save && !(await editor.save())) throw new Error(`Not saved: ${editor.saveError}`);
      published = (await api<{ version: string }>('POST', editor.address(`/api/designs/${editor.name}/${path}`), {})).version;
      major = !!newest && majorOf(newest) !== majorOf(published);
      await load();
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
      <Dialog.Title class="font-heading text-lg leading-snug font-bold wrap-anywhere">Publish {editor.name}</Dialog.Title>
      <Dialog.Description>Publishing saves the template and makes a new version of it with the saved design system. Nothing you edit reaches your app until you publish.</Dialog.Description>
    </Dialog.Header>

    <div class={published ? 'min-w-0' : 'sr-only'} aria-live="polite">
      {#if published}
        <p class="flex items-start gap-2.5 rounded-lg bg-success-soft px-3 py-2.5 text-sm text-success"><span class="mt-0.5"><Icon name="check" /></span> <span>Published {published}.{#if major} This is a new major version: an app that asks for an older one is still sent that one.{/if}</span></p>
      {/if}
    </div>
    {#if error}<p role="alert" class="rounded-lg bg-destructive-soft px-3 py-2.5 text-sm wrap-anywhere whitespace-pre-wrap text-destructive">{error}</p>{/if}

    {#if versions && !versions.length}<p class="rounded-lg border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">Not published yet.</p>{/if}
    {#if versions?.length}
      <ul class="min-w-0 divide-y rounded-lg border" aria-label="Published versions">
        {#each versions as each, index (each.version)}
          <li class="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
            <span class="flex items-center gap-2"><strong class="text-sm font-semibold tabular-nums">{each.version}</strong>{#if !index} <Badge class="bg-success-soft text-success">Live</Badge>{/if}</span>
            <span class="min-w-0 flex-[1_1_11rem] text-xs wrap-anywhere text-muted-foreground">{when(each.publishedAt)}{each.publishedBy ? ` by ${each.publishedBy}` : ''}</span>
            {#if index}
              {#if asked === each.version}
                <span class="flex flex-wrap gap-2">
                  <Button size="sm" disabled={busy} onclick={() => publish(`versions/${each.version}/restore`, false)}>Yes, publish {each.version} again</Button>
                  <Button variant="ghost" size="sm" onclick={() => (asked = '')}>Cancel</Button>
                </span>
              {:else}
                <Button variant="outline" size="sm" disabled={busy} onclick={() => (asked = each.version)}>Publish {each.version} again</Button>
              {/if}
            {/if}
          </li>
        {/each}
      </ul>
      <div class="grid min-w-0 gap-2 text-xs leading-relaxed text-muted-foreground">
        <p>Publishing an older version again sends it as it was. What you are editing is not changed.</p>
        <p>Your app asks for the email at <code class="rounded-sm bg-muted px-1 py-0.5 font-mono wrap-anywhere text-foreground">{renderAddress}</code> with a key that an owner of the workspace makes on <a class="font-medium text-link underline underline-offset-2" href={`/w/${editor.workspace}/keys`}>the API keys page</a>.</p>
      </div>
    {/if}

    <Dialog.Footer class="sticky -bottom-6 -mx-6 -mb-6 border-t bg-popover px-6 py-4">
      <Button variant="outline" onclick={onclose}>Close</Button>
      <!-- One main action at a time: going back has its own while it asks. -->
      <Button variant={asked ? 'outline' : 'default'} disabled={busy || !versions} onclick={() => (commitTyping(), publish('publish', true))}>
        <Icon name="share" /> {busy ? 'Publishing…' : 'Save and publish'}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
