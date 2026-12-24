<!-- Saves, then writes the files an app can use. -->
<script lang="ts">
  import { api } from './api.ts';
  import type { Editor } from './editor.svelte.ts';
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
  let copied = $state('');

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

  async function copy(file: string) {
    await navigator.clipboard.writeText(exported!.files[file]!);
    copied = file;
  }

  function download(file: string) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([exported!.files[file]!], { type: 'text/plain' }));
    link.download = `${editor.name}-${target}-${file}`;
    link.click();
    URL.revokeObjectURL(link.href);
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
    {#each Object.entries(exported.files) as [file, content] (file)}
      <div class="export-file">
        <div class="export-head">
          <strong>{file}</strong>
          <button type="button" onclick={() => copy(file)}><Icon name={copied === file ? 'check' : 'copy'} size={14} /> {copied === file ? 'Copied' : 'Copy'}<span class="visually-hidden"> {file}</span></button>
          <button type="button" onclick={() => download(file)}><Icon name="download" size={14} /> Download<span class="visually-hidden"> {file}</span></button>
        </div>
        <textarea readonly aria-label={file} rows={file === 'email.html' ? 10 : 3} value={content}></textarea>
      </div>
    {/each}
  {/if}
</dialog>
