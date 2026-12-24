<script lang="ts">
  import { STARTERS, type StarterName } from '@mail/blocks/design/model';
  import { api } from './api.ts';
  import Thumbnail from './Thumbnail.svelte';
  import type { TemplateList } from './templates.ts';

  let { starters, onclose }: { starters: TemplateList['starters']; onclose: () => void } = $props();

  const ABOUT: Record<string, string> = {
    blank: 'A header, a heading, some text and a footer.',
    otp: 'A large code, login details and two notices.',
    'invoice-created': 'A billing summary, the items and a pay button.',
    reinstall: 'Server details, warnings and tutorial links.',
    invoice: 'Line items, a total and a paid notice.',
    'password-reset': 'A button and a link to copy.',
  };

  let dialog: HTMLDialogElement;
  let name = $state('');
  let starter = $state('blank');
  let error = $state('');
  let previews = $state<Record<string, string>>({});

  function open(element: HTMLDialogElement) {
    dialog = element;
    element.showModal();
    for (const id of Object.keys(STARTERS) as StarterName[]) {
      const { design, sample } = STARTERS[id];
      api<{ html: string }>('POST', '/api/render', { name: id, design, sample }).then(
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
      await api('POST', '/api/designs', { name, starter });
      location.hash = `/${name}`;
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
      <span class="hint">Lower-case letters, digits and hyphens. It is also the folder name.</span>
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
              <span class="hint" id={`about-${choice.id}`}>{ABOUT[choice.id]}</span>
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
