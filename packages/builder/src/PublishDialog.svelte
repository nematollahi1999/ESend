<!-- Publishes the template, lists what was published, and goes back to an older version. -->
<script lang="ts">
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

  const open = (dialog: HTMLDialogElement) => dialog.showModal();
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

<dialog {@attach open} {onclose} class="modal" aria-labelledby="publish-title">
  <header class="modal-head">
    <h2 id="publish-title">Publish {editor.name}</h2>
    <p class="hint">Publishing saves the template and makes a new version of it with the saved design system. Nothing you edit reaches your app until you publish.</p>
  </header>

  <div aria-live="polite">
    {#if published}
      <p class="written"><Icon name="check" /> <span>Published {published}.{#if major} This is a new major version: an app that asks for an older one is still sent that one.{/if}</span></p>
    {/if}
  </div>
  {#if error}<p role="alert" class="notice error">{error}</p>{/if}

  {#if versions && !versions.length}<p class="notice">Not published yet.</p>{/if}
  {#if versions?.length}
    <ul class="versions" aria-label="Published versions">
      {#each versions as each, index (each.version)}
        <li>
          <span><strong>{each.version}</strong>{#if !index} <span class="status">Live</span>{/if}</span>
          <span class="hint">{when(each.publishedAt)}{each.publishedBy ? ` by ${each.publishedBy}` : ''}</span>
          {#if index}
            {#if asked === each.version}
              <span class="group">
                <button type="button" class="primary" disabled={busy} onclick={() => publish(`versions/${each.version}/restore`, false)}>Yes, publish {each.version} again</button>
                <button type="button" onclick={() => (asked = '')}>Cancel</button>
              </span>
            {:else}
              <button type="button" disabled={busy} onclick={() => (asked = each.version)}>Publish {each.version} again</button>
            {/if}
          {/if}
        </li>
      {/each}
    </ul>
    <p class="hint">Publishing an older version again sends it as it was. What you are editing is not changed.</p>
    <p class="hint">Your app asks for the email at <code class="address">{renderAddress}</code> with a key that an owner of the workspace makes on <a href={`/w/${editor.workspace}/keys`}>the API keys page</a>.</p>
  {/if}

  <footer class="modal-foot">
    <button type="button" onclick={onclose}>Close</button>
    <button type="button" class="primary" disabled={busy || !versions} onclick={() => (commitTyping(), publish('publish', true))}>
      <Icon name="share" /> {busy ? 'Publishing…' : 'Save and publish'}
    </button>
  </footer>
</dialog>
