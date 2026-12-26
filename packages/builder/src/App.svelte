<script lang="ts">
  import { whenUnreachable } from './api.ts';
  import { commitTyping } from './commit.ts';
  import { Editor } from './editor.svelte.ts';
  import EditorView from './EditorView.svelte';
  import Home from './Home.svelte';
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
  <main class="state page">
    <p role="alert" class="error">{error}</p>
    <a class="button" href={`#/${route.workspace}`}>Back to templates</a>
  </main>
{:else if editor}
  <EditorView {editor} />
{:else}
  <main class="state page"><p>Opening {route.name}…</p></main>
{/if}
