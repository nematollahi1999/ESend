<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import * as Empty from '$lib/components/ui/empty/index.js';
  import { Skeleton } from '$lib/components/ui/skeleton/index.js';
  import { whenUnreachable } from './api.ts';
  import { commitTyping } from './commit.ts';
  import { Editor } from './editor.svelte.ts';
  import EditorView from './EditorView.svelte';
  import Home from './Home.svelte';
  import Icon from './Icon.svelte';
  import { provideHost, type Host } from './host.ts';

  let { host }: { host: Host } = $props();
  // The host stays the same for as long as the builder is on the page.
  // svelte-ignore state_referenced_locally
  provideHost(host);
  // svelte-ignore state_referenced_locally
  whenUnreachable(host.unreachable);

  // The address is #/<workspace>, #/<workspace>/<template> while one is open, or
  // #/<workspace>/~design/<section> and #/<workspace>/~setup/<step>. No template's name
  // starts with ~.
  const fromHash = () => {
    const [workspace = '', name = '', part = ''] = location.hash.replace(/^#\/?/, '').split('/');
    return { workspace, name, part };
  };
  const hashOf = ({ workspace, name, part }: ReturnType<typeof fromHash>) =>
    `/${workspace}${name ? `/${name}` : ''}${part ? `/${part}` : ''}`;
  /** Which of the designer's pages an address is for, if the host has them. */
  const designPage = (name: string) =>
    host.designer && (name === '~setup' || name === '~design') ? (name.slice(1) as 'setup' | 'design') : undefined;

  let route = $state.raw(fromHash());
  let editor = $state.raw<Editor>();
  let error = $state('');
  /** Set by the designer while it is open. */
  let designUnsaved = () => false;
  const page = $derived(designPage(route.name));
  const home = $derived(!route.name || (route.name.startsWith('~') && !page));
  // Only another template opens anew. A step of the wizard does not.
  const opened = $derived(route.name.startsWith('~') ? '' : `${route.workspace}/${route.name}`);

  $effect(() => {
    const wanted = opened;
    error = '';
    const [workspace = '', name = ''] = wanted.split('/');
    if (!name) {
      editor = undefined;
      return;
    }
    Editor.open(workspace, name, !!host.designer).then(
      (found) => wanted === opened && (editor = found),
      (problem: Error) => (error = problem.message),
    );
  });

  function hashchange() {
    const next = fromHash();
    if (hashOf(next) === hashOf(route)) return;
    commitTyping();
    const stays = next.workspace === route.workspace && next.name === route.name;
    // The wizard and the design system page share what is being edited.
    const between = next.workspace === route.workspace && !!page && !!designPage(next.name);
    const question = stays || between
      ? ''
      : editor?.dirty
        ? 'You have unsaved changes. Leave without saving?'
        : page && designUnsaved()
          ? 'You have unsaved changes to the design system. Leave without saving?'
          : '';
    if (question && !confirm(question)) {
      location.hash = hashOf(route);
      return;
    }
    if (!stays && !between) {
      editor = undefined;
      designUnsaved = () => false;
    }
    route = next;
  }
</script>

<svelte:window
  onhashchange={hashchange}
  onbeforeunload={(event) => (commitTyping(), (editor?.dirty || (page && designUnsaved())) && event.preventDefault())}
/>

{#if home}
  {#key route.workspace}<Home workspace={route.workspace} />{/key}
{:else if page && host.designer}
  {#key route.workspace}
    <host.designer workspace={route.workspace} {page} part={route.part} onunsaved={(check) => (designUnsaved = check)} />
  {/key}
{:else if error}
  <main class="grid min-h-dvh place-items-center bg-muted/30 p-4">
    <Empty.Root class="max-w-md flex-none border border-solid bg-card py-10">
      <Empty.Header>
        <Empty.Media variant="icon" class="bg-destructive-soft text-destructive"><Icon name="alert" /></Empty.Media>
        <Empty.Title>This template could not be opened</Empty.Title>
        <Empty.Description><span role="alert" class="wrap-anywhere whitespace-pre-wrap">{error}</span></Empty.Description>
      </Empty.Header>
      <Empty.Content><Button variant="outline" href={`#/${route.workspace}`}><Icon name="back" /> Back to templates</Button></Empty.Content>
    </Empty.Root>
  </main>
{:else if editor}
  <EditorView {editor} />
{:else}
  <!-- The shape of the editor, while the template is fetched. -->
  <main class="flex h-dvh flex-col" aria-busy="true">
    <div class="flex h-14 shrink-0 items-center gap-3 border-b px-3">
      <p class="truncate text-sm font-medium text-muted-foreground">Opening {route.name}…</p>
      <Skeleton class="ml-auto h-9 w-20 motion-reduce:animate-none" />
      <Skeleton class="h-9 w-20 motion-reduce:animate-none" />
    </div>
    <div class="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] min-[901px]:grid-cols-[13.5rem_minmax(0,1fr)_17rem] min-[1101px]:grid-cols-[15rem_minmax(0,1fr)_18.5rem] min-[1341px]:grid-cols-[17rem_minmax(0,1fr)_20rem]">
      <div class="hidden content-start gap-3 overflow-hidden border-r p-3 min-[901px]:grid">
        <Skeleton class="h-4 w-24 motion-reduce:animate-none" />
        <div class="grid grid-cols-3 gap-1.5">{#each Array.from({ length: 12 }, (_, i) => i) as i (i)}<Skeleton class="h-16 motion-reduce:animate-none" />{/each}</div>
      </div>
      <div class="min-w-0 overflow-hidden bg-canvas px-4 pt-5">
        <div class="mx-auto grid max-w-[662px] gap-4">
          <Skeleton class="h-16 bg-card motion-reduce:animate-none" />
          <Skeleton class="h-96 bg-card motion-reduce:animate-none" />
        </div>
      </div>
      <div class="hidden content-start gap-3 border-l p-3 min-[901px]:grid">
        <Skeleton class="h-9 motion-reduce:animate-none" />
        <Skeleton class="h-4 w-20 motion-reduce:animate-none" />
        <Skeleton class="h-9 motion-reduce:animate-none" />
        <Skeleton class="h-4 w-28 motion-reduce:animate-none" />
        <Skeleton class="h-9 motion-reduce:animate-none" />
      </div>
    </div>
  </main>
{/if}
