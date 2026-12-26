<!-- Saving the selected block, with everything in it, to insert into other emails. -->
<script lang="ts">
  import { api } from './api.ts';
  import { commitTyping } from './commit.ts';
  import type { Editor } from './editor.svelte.ts';
  import Icon from './Icon.svelte';
  import { sectionFrom } from './sections.ts';

  let { editor, path }: { editor: Editor; path: string } = $props();

  let dialog = $state<HTMLDialogElement>();
  let naming = $state(false);
  let name = $state('');
  let error = $state('');
  let saving = $state(false);
  /** Forgotten when another block is selected. */
  let done = $derived<string>(editor.selected && '');

  function open(element: HTMLDialogElement) {
    dialog = element;
    element.showModal();
  }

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
      dialog?.close();
    } catch (problem) {
      error = (problem as Error).message;
    } finally {
      saving = false;
    }
  }
</script>

<div class="save-section">
  <button type="button" onclick={() => ((error = ''), (naming = true))}><Icon name="copy" size={14} /> Save as section</button>
  <p class="hint" aria-live="polite">{done || 'Keeps a copy of this block to insert into other emails.'}</p>
</div>

{#if naming}
  <dialog {@attach open} onclose={() => (naming = false)} class="modal" aria-labelledby="section-title">
    <header class="modal-head">
      <h2 id="section-title">Save as section</h2>
      <p class="hint">A copy of this block, with the data fields it uses and their example values.</p>
    </header>
    <form onsubmit={save}>
      <label>
        Section name
        <input bind:value={name} required maxlength="60" placeholder="Payment details" />
      </label>
      {#if error}<p role="alert" class="error">{error}</p>{/if}
      <footer class="modal-foot">
        <button type="button" onclick={() => dialog?.close()}>Cancel</button>
        <button type="submit" class="primary" disabled={saving}>Save section</button>
      </footer>
    </form>
  </dialog>
{/if}
