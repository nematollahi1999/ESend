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

  // The address is #/<workspace>, or #/<workspace>/<template> while one is open.
  const fromHash = () => {
    const [workspace = '', name = ''] = location.hash.replace(/^#\/?/, '').split('/');
    return { workspace, name };
  };
  const hashOf = ({ workspace, name }: ReturnType<typeof fromHash>) => `/${workspace}${name ? `/${name}` : ''}`;

  let route = $state.raw(fromHash());
  let editor = $state.raw<Editor>();
  let error = $state('');

  $effect(() => {
    const wanted = route;
    error = '';
    if (!wanted.name) {
      editor = undefined;
      return;
    }
    Editor.open(wanted.workspace, wanted.name).then(
      (opened) => wanted === route && (editor = opened),
      (problem: Error) => (error = problem.message),
    );
  });

  function hashchange() {
    const next = fromHash();
    if (next.workspace === route.workspace && next.name === route.name) return;
    commitTyping();
    if (editor?.dirty && !confirm('You have unsaved changes. Leave without saving?')) {
      location.hash = hashOf(route);
      return;
    }
    editor = undefined;
    route = next;
  }
</script>

<svelte:window
  onhashchange={hashchange}
  onbeforeunload={(event) => (commitTyping(), editor?.dirty && event.preventDefault())}
/>

{#if !route.name}
  {#key route.workspace}<Home workspace={route.workspace} />{/key}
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
