<!-- Writes the files of a published version, for a service that sends the email itself. -->
<script lang="ts">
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

  const open = (dialog: HTMLDialogElement) => dialog.showModal();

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

<dialog {@attach open} {onclose} class="modal" aria-labelledby="export-title">
  <header class="modal-head">
    <h2 id="export-title">Export {editor.name}</h2>
    <p class="hint">Files of a published version, for a service that sends the email itself. To send from your own app, ask the API instead.</p>
  </header>
  {#if versions && !versions.length}
    <p class="notice">Publish this template first: an export is of a published version.</p>
  {/if}
  <form onsubmit={run}>
    {#if versions?.length}
      <label>
        Version
        <select bind:value={version} onchange={() => (exported = undefined)}>
          {#each versions as each, index (each.version)}<option value={each.version}>{each.version}{index ? '' : ' (newest)'}</option>{/each}
        </select>
      </label>
      <label>
        Format
        <select bind:value={target} onchange={() => (exported = undefined)}>
          <option value="handlebars">Handlebars</option>
          <option value="liquid">Liquid</option>
          <option value="html">Plain HTML, filled with the example values</option>
        </select>
      </label>
      <p class="hint">Services differ in what they accept of a template language: try the files there before you rely on them. A WHMCS export is not available yet.</p>
    {/if}
    <footer class="modal-foot">
      <button type="button" onclick={onclose}>Close</button>
      {#if versions?.length}<button type="submit" class="primary" disabled={busy}><Icon name="share" /> {busy ? 'Exporting…' : 'Export'}</button>{/if}
    </footer>
  </form>
  {#if error}<pre role="alert" class="notice error">{error}</pre>{/if}
  {#if exported}
    {#each exported.notes as note (note)}<p class="hint">{note}</p>{/each}
    <ExportedFiles files={exported.files} prefix={`${editor.name}-${exported.version}-${exported.target}`} />
  {/if}
</dialog>
