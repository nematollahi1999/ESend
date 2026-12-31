<!-- The dashboard: every template, and the way to make a new one. -->
<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import * as Empty from '$lib/components/ui/empty/index.js';
  import * as InputGroup from '$lib/components/ui/input-group/index.js';
  import { Label } from '$lib/components/ui/label/index.js';
  import * as NativeSelect from '$lib/components/ui/native-select/index.js';
  import * as Sidebar from '$lib/components/ui/sidebar/index.js';
  import { Skeleton } from '$lib/components/ui/skeleton/index.js';
  import { api, scoped } from './api.ts';
  import Brand from './Brand.svelte';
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

  const GRID = 'grid grid-cols-[repeat(auto-fill,minmax(min(17rem,100%),1fr))] gap-5';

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

<Sidebar.Provider class="flex-col md:flex-row">
  <Sidebar.Root collapsible="none" class="h-auto w-full shrink-0 border-b md:sticky md:top-0 md:h-svh md:w-64 md:border-r md:border-b-0">
    <Sidebar.Header class="gap-4 p-4">
      <Brand />
    </Sidebar.Header>
    <Sidebar.Content class="gap-1 px-2">
      {#if list}
        <Sidebar.Group class="gap-1.5 py-1">
          <Label for="workspace" class="px-2 text-xs font-medium text-muted-foreground">Workspace</Label>
          <NativeSelect.Root id="workspace" class="w-full" value={list.workspace.id} onchange={(event: Event) => (location.hash = `/${(event.currentTarget as HTMLSelectElement).value}`)}>
            {#each list.workspaces as choice (choice.id)}<NativeSelect.Option value={choice.id}>{choice.name}</NativeSelect.Option>{/each}
          </NativeSelect.Root>
        </Sidebar.Group>
      {/if}
      <Sidebar.Group class="py-1">
        <Sidebar.Menu class="flex-row flex-wrap md:flex-col md:flex-nowrap">
          {#if list}
            {@render item(`#/${list.workspace.id}`, 'Templates', 'mail', true)}
            {#if host.designer}{@render item(`#/${list.workspace.id}/~design`, 'Design system', 'palette')}{/if}
            {#each host.links?.(list.workspace.id) ?? [] as link (link.href)}{@render item(link.href, link.label, link.icon)}{/each}
          {/if}
          {#if host.home}{@render item(host.home.href, host.home.label, 'grid')}{/if}
        </Sidebar.Menu>
      </Sidebar.Group>
      {#if host.codeTemplates}
        <Sidebar.Group class="py-1">
          <Sidebar.GroupLabel class="hidden md:flex">Show</Sidebar.GroupLabel>
          <nav aria-label="Filter templates">
            <Sidebar.Menu class="flex-row flex-wrap md:flex-col md:flex-nowrap">
              {#each FILTERS as filter (filter.id)}
                <Sidebar.MenuItem>
                  <Sidebar.MenuButton isActive={kind === filter.id} aria-pressed={kind === filter.id} onclick={() => (kind = filter.id)}>
                    <Icon name={filter.icon} />
                    <span>{filter.label}</span>
                    <span class="ml-auto pl-2 text-xs tabular-nums text-muted-foreground">{list ? ofKind(filter.id).length : ''}</span>
                  </Sidebar.MenuButton>
                </Sidebar.MenuItem>
              {/each}
            </Sidebar.Menu>
          </nav>
        </Sidebar.Group>
      {/if}
    </Sidebar.Content>
    <Sidebar.Footer class="hidden p-4 md:block">
      <p class="text-xs leading-relaxed text-muted-foreground">
        {host.note}
        {#if list && host.folder}Templates are saved in <code class="break-all">{host.folder(list.workspace.id)}</code>.{/if}
      </p>
    </Sidebar.Footer>
  </Sidebar.Root>

  <main class="min-w-0 flex-1 bg-muted/30">
    <div class="mx-auto w-full max-w-7xl px-4 py-6 md:px-8 md:py-10">
      <header class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 class="text-2xl font-bold tracking-tight md:text-3xl">Templates</h1>
          <p class="mt-1 text-sm text-muted-foreground">{host.intro}</p>
        </div>
        <Button size="lg" class="px-4" onclick={() => (creating = true)}><Icon name="plus" /> New template</Button>
      </header>

      <InputGroup.Root class="my-6 h-10 max-w-sm bg-background">
        <InputGroup.Input type="search" bind:value={query} aria-label="Search templates" placeholder="Search by name or subject" />
        <InputGroup.Addon><Icon name="search" /></InputGroup.Addon>
      </InputGroup.Root>

      {#if error}
        <Empty.Root class="border bg-card" role="alert">
          <Empty.Header>
            <Empty.Media variant="icon" class="bg-destructive-soft text-destructive"><Icon name="alert" /></Empty.Media>
            <Empty.Title>The templates could not be listed</Empty.Title>
            <Empty.Description>{error}</Empty.Description>
          </Empty.Header>
          <Empty.Content><Button variant="outline" onclick={() => location.reload()}>Try again</Button></Empty.Content>
        </Empty.Root>
      {:else if !list}
        <ul class={GRID} aria-busy="true" aria-label="Loading templates">
          {#each [0, 1, 2] as i (i)}
            <li class="overflow-hidden rounded-xl border bg-card">
              <Skeleton class="aspect-4/3 rounded-none" />
              <div class="space-y-2 p-4"><Skeleton class="h-4 w-1/2" /><Skeleton class="h-3 w-3/4" /></div>
            </li>
          {/each}
        </ul>
      {:else if !list.templates.length}
        <Empty.Root class="border border-dashed bg-card py-16">
          <Empty.Header>
            <Empty.Media variant="icon" class="bg-primary text-primary-foreground"><Icon name="mail" /></Empty.Media>
            <Empty.Title>No templates yet</Empty.Title>
            <Empty.Description>Start from a blank email, an invoice or a password reset.</Empty.Description>
          </Empty.Header>
          <Empty.Content class="flex-row flex-wrap justify-center gap-2">
            <Button onclick={() => (creating = true)}><Icon name="plus" /> New template</Button>
            {#if host.designer}
              <Button variant="outline" href={`#/${list.workspace.id}/~setup`}><Icon name="palette" /> Set up your brand</Button>
            {/if}
          </Empty.Content>
        </Empty.Root>
      {:else if !shown.length}
        <Empty.Root class="border border-dashed bg-card">
          <Empty.Header>
            <Empty.Media variant="icon"><Icon name="search" /></Empty.Media>
            <Empty.Title>{query ? `No template matches “${query}”` : 'There are no templates of this kind'}</Empty.Title>
          </Empty.Header>
          <Empty.Content>
            {#if query}
              <Button variant="outline" onclick={() => (query = '')}>Clear search</Button>
            {:else}
              <Button variant="outline" onclick={() => (kind = 'all')}>Show all templates</Button>
            {/if}
          </Empty.Content>
        </Empty.Root>
      {:else}
        <ul class={GRID} aria-label="Templates">
          {#each shown as template (template.name)}<TemplateCard {template} workspace={list.workspace.id} />{/each}
        </ul>
      {/if}
    </div>
  </main>
</Sidebar.Provider>

{#snippet item(href: string, label: string, icon: IconName, current = false)}
  <Sidebar.MenuItem>
    <Sidebar.MenuButton isActive={current}>
      {#snippet child({ props })}
        <a {...props} {href} aria-current={current ? 'page' : undefined}><Icon name={icon} /><span>{label}</span></a>
      {/snippet}
    </Sidebar.MenuButton>
  </Sidebar.MenuItem>
{/snippet}

{#if creating && list}<NewTemplate workspace={list.workspace.id} starters={list.starters} onclose={() => (creating = false)} />{/if}
