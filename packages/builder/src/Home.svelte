<script lang="ts">
  import { api } from './api.ts';

  interface List {
    templates: { name: string; visual: boolean }[];
    starters: { id: string; label: string }[];
  }

  let list = $state.raw<List>();
  let name = $state('');
  let starter = $state('blank');
  let error = $state('');

  api<List>('GET', '/api/templates').then(
    (found) => (list = found),
    (problem: Error) => (error = problem.message),
  );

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

<main class="home">
  <h1>Email builder</h1>

  <section aria-labelledby="new-template">
    <h2 id="new-template">New template</h2>
    <form onsubmit={create}>
      <label>
        Name
        <input bind:value={name} required pattern="[a-z0-9][a-z0-9\-]*" maxlength="64" placeholder="order-shipped" />
        <span class="hint">Lower-case letters, digits and hyphens. It is also the folder name.</span>
      </label>
      <fieldset>
        <legend>Start from</legend>
        {#each list?.starters ?? [] as choice (choice.id)}
          <label class="choice"><input type="radio" bind:group={starter} value={choice.id} /> {choice.label}</label>
        {/each}
      </fieldset>
      <button type="submit" class="primary">Create template</button>
      {#if error}<p role="alert" class="error">{error}</p>{/if}
    </form>
  </section>

  <section aria-labelledby="templates">
    <h2 id="templates">Templates</h2>
    {#if !list}
      <p>Loading…</p>
    {:else if !list.templates.length}
      <p>There are none yet.</p>
    {:else}
      <ul class="templates">
        {#each list.templates as template (template.name)}
          <li>
            <span class="template-name">{template.name}</span>
            {#if template.visual}
              <a class="button" href={`#/${template.name}`}>Edit<span class="visually-hidden"> {template.name}</span></a>
            {:else}
              <span class="hint">Written in code</span>
              <a class="button" href={`/preview?t=${encodeURIComponent(template.name)}`}>Preview<span class="visually-hidden"> {template.name}</span></a>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </section>
</main>
