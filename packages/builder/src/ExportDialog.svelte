<!-- Saves, then writes the files an app can use. -->
<script lang="ts">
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

  const open = (dialog: HTMLDialogElement) => dialog.showModal();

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

<dialog {@attach open} {onclose} class="modal" aria-labelledby="export-title">
  <header class="modal-head">
    <h2 id="export-title">Export {editor.name}</h2>
    <p class="hint">Saves the template, then writes the files an app can use. A WHMCS export is not available yet.</p>
  </header>
  <form onsubmit={run}>
    <label>
      Format
      <select bind:value={target} onchange={() => (exported = undefined)}>
        <option value="handlebars">Handlebars</option>
        <option value="liquid">Liquid</option>
        <option value="html">Plain HTML, filled with the example values</option>
      </select>
    </label>
    <footer class="modal-foot">
      <button type="button" onclick={onclose}>Close</button>
      <button type="submit" class="primary" disabled={busy}><Icon name="share" /> {busy ? 'Exporting…' : 'Save and export'}</button>
    </footer>
  </form>
  {#if error}<pre role="alert" class="notice error">{error}</pre>{/if}
  {#if exported}
    <p class="written"><Icon name="check" /> <span>Written to <code>{exported.directory}</code></span></p>
    {#each exported.notes as note (note)}<p class="hint">{note}</p>{/each}
    <ExportedFiles files={exported.files} prefix={`${editor.name}-${target}`} />
  {/if}
</dialog>
