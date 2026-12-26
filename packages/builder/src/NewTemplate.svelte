<script lang="ts">
  import { api, scoped } from './api.ts';
  import { useHost } from './host.ts';
  import Thumbnail from './Thumbnail.svelte';
  import type { StartingPoint } from './templates.ts';

  let { workspace, starters, onclose }: { workspace: string; starters: StartingPoint[]; onclose: () => void } = $props();

  const host = useHost();
  let dialog: HTMLDialogElement;
  let name = $state('');
  let starter = $state('blank');
  let error = $state('');
  let previews = $state<Record<string, string>>({});

  function open(element: HTMLDialogElement) {
    dialog = element;
    element.showModal();
    for (const { id, design, sample } of starters) {
      api<{ html: string }>('POST', scoped('/api/render', workspace), { name: id, design, sample }).then(
        (rendered) => (previews[id] = rendered.html),
        // Without a picture the choice still works.
        () => {},
      );
    }
  }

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

<dialog {@attach open} {onclose} class="modal wide" aria-labelledby="new-title">
  <header class="modal-head">
    <h2 id="new-title">New template</h2>
    <p class="hint">Choose a starting point. You can change everything later.</p>
  </header>
  <form onsubmit={create}>
    <label>
      Name
      <input bind:value={name} required pattern="[a-z0-9][a-z0-9\-]*" maxlength="64" placeholder="order-shipped" />
      <span class="hint">{host.nameHint}</span>
    </label>
    <fieldset class="starters">
      <legend>Start from</legend>
      {#each starters as choice (choice.id)}
        <label class="starter">
          <Thumbnail srcdoc={previews[choice.id]} title={`${choice.label} preview`} />
          <span class="starter-foot">
            <input type="radio" bind:group={starter} value={choice.id} aria-label={choice.label} aria-describedby={`about-${choice.id}`} />
            <span>
              <strong>{choice.label}</strong>
              <span class="hint" id={`about-${choice.id}`}>{choice.about}</span>
            </span>
          </span>
        </label>
      {/each}
    </fieldset>
    {#if error}<p role="alert" class="error">{error}</p>{/if}
    <footer class="modal-foot">
      <button type="button" onclick={() => dialog.close()}>Cancel</button>
      <button type="submit" class="primary">Create template</button>
    </footer>
  </form>
</dialog>
