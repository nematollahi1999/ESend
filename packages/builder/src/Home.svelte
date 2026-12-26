<!-- The dashboard: every template, and the way to make a new one. -->
<script lang="ts">
  import { api, scoped } from './api.ts';
  import { useHost } from './host.ts';
  import Icon, { type IconName } from './Icon.svelte';
  import NewTemplate from './NewTemplate.svelte';
  import TemplateCard from './TemplateCard.svelte';
  import type { Summary, TemplateList } from './templates.ts';

  type Kind = 'all' | 'visual' | 'code';

  let { workspace }: { workspace: string } = $props();
  const host = useHost();

  let list = $state.raw<TemplateList>();
  let kind = $state<Kind>('all');
  let query = $state('');
  let creating = $state(false);
  let error = $state('');

  // The page is drawn again for another workspace, so this is asked once.
  // svelte-ignore state_referenced_locally
  api<TemplateList>('GET', scoped('/api/templates', workspace)).then(
    (found) => (list = found),
    (problem: Error) => {
      // An address from before there were workspaces, or of one that is gone.
      if (problem.message === 'There is no such workspace.') location.hash = '/';
      else error = problem.message;
    },
  );

  const FILTERS: { id: Kind; label: string; icon: IconName }[] = [
    { id: 'all', label: 'All templates', icon: 'grid' },
    { id: 'visual', label: 'Visual', icon: 'pointer' },
    { id: 'code', label: 'Written in code', icon: 'code' },
  ];
  const ofKind = (which: Kind): Summary[] =>
    (list?.templates ?? []).filter((t) => which === 'all' || t.visual === (which === 'visual'));

  const shown = $derived.by(() => {
    const wanted = query.trim().toLowerCase();
    return ofKind(kind).filter((t) => `${t.name}\n${t.subject ?? ''}`.toLowerCase().includes(wanted));
  });
</script>

<div class="dashboard">
  <aside class="sidebar">
    <p class="brand"><span class="mark"><Icon name="mail" size={18} /></span> Email builder</p>
    {#if host.home}
      <a class="home" href={host.home.href}><Icon name="back" /> {host.home.label}</a>
    {/if}
    {#if list}
      <label class="switch">
        Workspace
        <select value={list.workspace.id} onchange={(event) => (location.hash = `/${event.currentTarget.value}`)}>
          {#each list.workspaces as choice (choice.id)}<option value={choice.id}>{choice.name}</option>{/each}
        </select>
      </label>
      {#if host.designer}
        <a class="home" href={`#/${list.workspace.id}/~design`}><Icon name="palette" /> Design system</a>
      {/if}
    {/if}
    {#if host.codeTemplates}
      <nav aria-label="Filter templates">
        {#each FILTERS as filter (filter.id)}
          <button type="button" aria-pressed={kind === filter.id} onclick={() => (kind = filter.id)}>
            <Icon name={filter.icon} />
            <span>{filter.label}</span>
            <span class="count">{list ? ofKind(filter.id).length : ''}</span>
          </button>
        {/each}
      </nav>
    {/if}
    <p class="sidebar-note">
      {host.note}
      {#if list && host.folder}Templates are saved in <code>{host.folder(list.workspace.id)}</code>.{/if}
    </p>
  </aside>

  <main class="content">
    <header class="page-head">
      <div>
        <h1>Templates</h1>
        <p>{host.intro}</p>
      </div>
      <button type="button" class="primary large" onclick={() => (creating = true)}><Icon name="plus" /> New template</button>
    </header>

    <div class="search">
      <Icon name="search" />
      <input type="search" bind:value={query} aria-label="Search templates" placeholder="Search by name or subject" />
    </div>

    {#if error}
      <div class="state" role="alert">
        <Icon name="alert" size={28} />
        <p><strong>The templates could not be listed</strong></p>
        <p class="hint">{error}</p>
        <button type="button" onclick={() => location.reload()}>Try again</button>
      </div>
    {:else if !list}
      <ul class="grid" aria-busy="true" aria-label="Loading templates">
        {#each [0, 1, 2] as i (i)}<li class="card skeleton"><div class="thumb"></div><div class="card-body"></div></li>{/each}
      </ul>
    {:else if !list.templates.length}
      <div class="state">
        <Icon name="mail" size={32} />
        <p><strong>No templates yet</strong></p>
        <p class="hint">Start from a blank email, an invoice or a password reset.</p>
        <button type="button" class="primary" onclick={() => (creating = true)}><Icon name="plus" /> New template</button>
        {#if host.designer}
          <a class="button ghost" href={`#/${list.workspace.id}/~setup`}><Icon name="palette" /> Set up your brand</a>
        {/if}
      </div>
    {:else if !shown.length}
      <div class="state">
        <Icon name="search" size={28} />
        {#if query}
          <p><strong>No template matches “{query}”</strong></p>
          <button type="button" onclick={() => (query = '')}>Clear search</button>
        {:else}
          <p><strong>There are no templates of this kind</strong></p>
          <button type="button" onclick={() => (kind = 'all')}>Show all templates</button>
        {/if}
      </div>
    {:else}
      <ul class="grid" aria-label="Templates">
        {#each shown as template (template.name)}<TemplateCard {template} workspace={list.workspace.id} />{/each}
      </ul>
    {/if}
  </main>
</div>

{#if creating && list}<NewTemplate workspace={list.workspace.id} starters={list.starters} onclose={() => (creating = false)} />{/if}
