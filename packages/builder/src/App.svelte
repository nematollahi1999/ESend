<script lang="ts">
  import { commitTyping } from './commit.ts';
  import { Editor } from './editor.svelte.ts';
  import EditorView from './EditorView.svelte';
  import Home from './Home.svelte';

  // The address is #/<template> while a template is open.
  const fromHash = () => location.hash.replace(/^#\/?/, '');

  let name = $state(fromHash());
  let editor = $state.raw<Editor>();
  let error = $state('');

  $effect(() => {
    const wanted = name;
    error = '';
    if (!wanted) {
      editor = undefined;
      return;
    }
    Editor.open(wanted).then(
      (opened) => wanted === name && (editor = opened),
      (problem: Error) => (error = problem.message),
    );
  });

  function hashchange() {
    const next = fromHash();
    if (next === name) return;
    commitTyping();
    if (editor?.dirty && !confirm('You have unsaved changes. Leave without saving?')) {
      location.hash = `/${name}`;
      return;
    }
    editor = undefined;
    name = next;
  }
</script>

<svelte:window
  onhashchange={hashchange}
  onbeforeunload={(event) => (commitTyping(), editor?.dirty && event.preventDefault())}
/>

{#if !name}
  <Home />
{:else if error}
  <main class="state page">
    <p role="alert" class="error">{error}</p>
    <a class="button" href="#/">Back to templates</a>
  </main>
{:else if editor}
  <EditorView {editor} />
{:else}
  <main class="state page"><p>Opening {name}…</p></main>
{/if}
