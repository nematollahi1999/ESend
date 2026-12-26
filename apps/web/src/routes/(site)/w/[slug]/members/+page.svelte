<script lang="ts">
  import type { ActionData, PageData } from './$types';

  let { data, form }: { data: PageData; form: ActionData } = $props();

  const ROLES = [
    { value: 'editor', label: 'Editor' },
    { value: 'owner', label: 'Owner' },
  ];

  let adding = $derived(form && 'adding' in form ? form.adding : undefined);
  let done = $derived(form && 'done' in form ? form.done : undefined);
  let message = $derived(form && 'message' in form ? form.message : undefined);
  let about = $derived(form && 'member' in form ? form.member : undefined);
  /** A problem with a member who is not in the list, so has no row to say it in. */
  let elsewhere = $derived(about !== undefined && !data.members.some((member) => member.id === about));
</script>

<svelte:head><title>Members of {data.workspace.name}</title></svelte:head>

<main class="page">
  <p><a href="/">Your workspaces</a></p>
  <h1>Members of {data.workspace.name}</h1>

  {#if done}<p class="done" role="status">{done}</p>{/if}
  {#if elsewhere}<p class="error" role="alert">{message}</p>{/if}

  <ul class="card rows">
    {#each data.members as member (member.id)}
      <li data-member>
        <div class="who">
          <strong data-email>{member.email}</strong>
          {#if member.you}<span class="tag">You</span>{/if}
          {#if !member.joined}<span class="tag">Not used the app yet</span>{/if}
        </div>
        <div class="actions">
          <form class="actions" method="post" action="?/role">
            <input type="hidden" name="id" value={member.id} />
            <label class="role">
              <span>Role <span class="visually-hidden">of {member.email}</span></span>
              <select name="role">
                {#each ROLES as role (role.value)}
                  <option value={role.value} selected={role.value === member.role}>{role.label}</option>
                {/each}
              </select>
            </label>
            <button type="submit">Save <span class="visually-hidden">role of {member.email}</span></button>
          </form>
          <form method="post" action="?/remove">
            <input type="hidden" name="id" value={member.id} />
            <button type="submit" class="danger">
              {member.you ? 'Leave' : 'Remove'}
              <span class="visually-hidden">{member.you ? 'this workspace' : member.email}</span>
            </button>
          </form>
        </div>
        {#if about === member.id}<p class="error" role="alert">{message}</p>{/if}
      </li>
    {/each}
  </ul>

  <form class="card stack" method="post" action="?/add">
    <h2>Add a member</h2>
    <label class="field">
      Email address
      <input
        type="email"
        name="email"
        required
        maxlength="254"
        autocomplete="off"
        value={adding?.email ?? ''}
        aria-invalid={adding ? true : undefined}
        aria-describedby={adding ? 'add-problem' : undefined}
      />
    </label>
    {#if adding}<p class="error" id="add-problem" role="alert">{message}</p>{/if}
    <label class="field">
      Role
      <select name="role">
        {#each ROLES as role (role.value)}
          <option value={role.value} selected={role.value === adding?.role}>{role.label}</option>
        {/each}
      </select>
    </label>
    <p class="hint">
      Editors work on templates. Owners also manage members. A new member gets a short email, unless we have written to them lately. The
      workspace appears once they sign in, or sign up, with this address.
    </p>
    <div><button type="submit" class="primary">Add member</button></div>
  </form>
</main>

<style>
  /* A long address or name wraps instead of widening the page. */
  .page {
    grid-template-columns: minmax(0, 1fr);
  }
  h1,
  .done {
    overflow-wrap: anywhere;
  }
  ul.card {
    gap: 0;
    padding: 8px 24px;
  }
  .who {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .role {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    font-weight: 600;
  }
  li > .error {
    width: 100%;
  }
</style>
