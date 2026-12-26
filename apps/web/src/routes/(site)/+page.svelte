<script lang="ts">
  import type { ActionData, PageData } from './$types';

  let { data, form }: { data: PageData; form: ActionData } = $props();

  const ROLES = { owner: 'Owner', editor: 'Editor' };
</script>

<svelte:head><title>{data.person ? 'Your workspaces' : 'Email templates'}</title></svelte:head>

{#if !data.person}
  <main class="page narrow">
    <div class="card">
      <h1>Design your app's emails</h1>
      <p>Make a workspace for your website, give it its own look, and build emails such as receipts and password resets from ready-made blocks.</p>
      <p class="actions">
        <a class="button primary" href="/sign-up">Sign up</a>
        <a class="button" href="/sign-in">Sign in</a>
      </p>
    </div>
  </main>
{:else}
  <main class="page">
    <h1>Your workspaces</h1>

    {#if data.workspaces.length}
      <ul class="card rows">
        {#each data.workspaces as workspace (workspace.slug)}
          <li data-workspace>
            <div class="what">
              <h2>{workspace.name}</h2>
              <span class="tag">{ROLES[workspace.role]}</span>
            </div>
            <div class="actions">
              <a class="button primary" href="/builder#/{workspace.slug}" data-sveltekit-reload>
                Open builder <span class="visually-hidden">for {workspace.name}</span>
              </a>
              {#if workspace.role === 'owner'}
                <a class="button" href="/w/{workspace.slug}/members">Members <span class="visually-hidden">of {workspace.name}</span></a>
              {/if}
            </div>
          </li>
        {/each}
      </ul>
    {:else}
      <p>You have no workspaces yet. Create one for each website that sends email.</p>
    {/if}

    <form class="card stack" method="post" action="?/create">
      <h2>Create a workspace</h2>
      <label class="field">
        Name
        <input
          name="name"
          required
          maxlength="60"
          value={form?.name ?? ''}
          aria-invalid={form?.message ? true : undefined}
          aria-describedby={form?.message ? 'name-problem' : 'name-hint'}
        />
      </label>
      {#if form?.message}
        <p class="error" id="name-problem" role="alert">{form.message}</p>
      {/if}
      <p class="hint" id="name-hint">Usually the name of your website, up to 60 characters. Your emails show it.</p>
      <div><button type="submit" class="primary">Create workspace</button></div>
    </form>
  </main>
{/if}

<style>
  /* A long name wraps instead of widening the page. */
  .page {
    grid-template-columns: minmax(0, 1fr);
  }
  .what {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  ul.card {
    gap: 0;
    padding: 8px 24px;
  }
</style>
