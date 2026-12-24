<script lang="ts">
  import { BLOCK_NAMES, BLOCKS } from '@mail/blocks/design/model';
  import Canvas from './Canvas.svelte';
  import DataPanel from './DataPanel.svelte';
  import type { Editor } from './editor.svelte.ts';
  import EmailPanel from './EmailPanel.svelte';
  import ExportDialog from './ExportDialog.svelte';
  import Settings from './Settings.svelte';
  import Tree from './Tree.svelte';

  let { editor }: { editor: Editor } = $props();

  type Tab = 'block' | 'email' | 'data';
  let tab = $state<Tab>('email');
  let device = $state<'desktop' | 'mobile'>('desktop');
  let exporting = $state(false);

  // Selecting a block shows its settings. Losing the selection shows the email's.
  $effect(() => {
    if (editor.selected) tab = 'block';
    else if (tab === 'block') tab = 'email';
  });

  // A short wait, so that typing does not build the email on every key.
  $effect(() => {
    void editor.design;
    void editor.sample;
    const timer = window.setTimeout(() => editor.render(), 200);
    return () => clearTimeout(timer);
  });

  const addable = BLOCK_NAMES.filter((name) => name !== 'Container' && name !== 'Column');
  const groups = [
    { title: 'Layout', names: addable.filter((name) => BLOCKS[name].group === 'layout') },
    { title: 'Content', names: addable.filter((name) => BLOCKS[name].group === 'content') },
  ];

  function keydown(event: KeyboardEvent) {
    if (!(event.ctrlKey || event.metaKey)) return;
    const key = event.key.toLowerCase();
    if (key === 's') {
      event.preventDefault();
      editor.save();
      return;
    }
    // A text box has its own undo.
    if ((event.target as HTMLElement).closest('input, textarea, [contenteditable]')) return;
    if (key === 'z' || key === 'y') {
      event.preventDefault();
      if (key === 'y' || event.shiftKey) editor.redo();
      else editor.undo();
    }
  }

  const problems = $derived(editor.rendered?.problems ?? []);
  const errors = $derived(editor.rendered?.diagnostics.filter((d) => d.severity === 'error') ?? []);
  const warnings = $derived(editor.rendered?.diagnostics.filter((d) => d.severity === 'warning') ?? []);
  const TABS: [Tab, string][] = [
    ['block', 'Block'],
    ['email', 'Email'],
    ['data', 'Data fields'],
  ];
</script>

<svelte:window onkeydown={keydown} />

<div class="editor">
  <header class="toolbar">
    <a href="#/">← Templates</a>
    <h1>{editor.name}</h1>
    <span class="status" role="status">{editor.saving ? 'Saving…' : editor.dirty ? 'Unsaved changes' : 'Saved'}</span>
    <span class="spacer"></span>
    <button type="button" onclick={() => editor.undo()} disabled={!editor.past.length}>Undo</button>
    <button type="button" onclick={() => editor.redo()} disabled={!editor.future.length}>Redo</button>
    <span class="segmented" role="group" aria-label="Preview width">
      <button type="button" aria-pressed={device === 'desktop'} onclick={() => (device = 'desktop')}>Desktop</button>
      <button type="button" aria-pressed={device === 'mobile'} onclick={() => (device = 'mobile')}>Mobile</button>
    </span>
    <button type="button" onclick={() => (exporting = true)}>Export</button>
    <button type="button" class="primary" onclick={() => editor.save()} disabled={editor.saving}>Save</button>
  </header>

  {#if editor.saveError}<p role="alert" class="banner error">Not saved: {editor.saveError}</p>{/if}

  <div class="columns">
    <aside class="left" aria-label="Blocks">
      <h2>Add a block</h2>
      {#each groups as group (group.title)}
        <h3>{group.title}</h3>
        <div class="palette">
          {#each group.names as name (name)}
            <button
              type="button"
              title={BLOCKS[name].description}
              draggable="true"
              ondragstart={(event) => {
                event.dataTransfer?.setData('text/plain', name);
                editor.dragged = { block: name };
              }}
              ondragend={() => (editor.dragged = undefined)}
              onclick={() => editor.add(name)}>{BLOCKS[name].label}</button>
          {/each}
        </div>
      {/each}
      <h2>Structure</h2>
      <Tree {editor} />
    </aside>

    <main class="middle">
      <div class="inbox">
        <p><span class="hint">Subject</span> <strong data-testid="subject">{editor.rendered?.subject ?? ''}</strong></p>
        <p><span class="hint">Preview text</span> <span data-testid="preview-text">{editor.rendered?.preview ?? ''}</span></p>
      </div>
      {#if editor.renderError}<p role="alert" class="banner error">{editor.renderError}</p>{/if}
      {#if problems.length || errors.length}
        <ul class="problems" aria-label="Things to fix">
          {#each problems as problem (problem.path + problem.message)}
            <li>
              {#if problem.path && problem.path !== 'subject' && problem.path !== 'preview'}
                <button type="button" class="link" onclick={() => (editor.selected = problem.path)}>{problem.message}</button>
              {:else}
                {problem.message}
              {/if}
            </li>
          {/each}
          {#each errors as diagnostic (diagnostic.message)}<li>{diagnostic.message}</li>{/each}
        </ul>
      {/if}
      <Canvas {editor} {device} />
      {#if editor.rendered}
        <details class="notes">
          <summary>{(editor.rendered.size / 1024).toFixed(1)} KB, {warnings.length} {warnings.length === 1 ? 'note' : 'notes'} about email clients</summary>
          <ul>
            {#each warnings as diagnostic (diagnostic.message)}<li>{diagnostic.message}</li>{/each}
          </ul>
          <p class="hint">Gmail cuts off emails over 100 KB. This preview is a browser, not an email client: send a test to check.</p>
        </details>
      {/if}
    </main>

    <aside class="right" aria-label="Settings">
      <div class="tabs" role="group" aria-label="Settings for">
        {#each TABS as [id, label] (id)}
          <button type="button" aria-pressed={tab === id} onclick={() => (tab = id)}>{label}</button>
        {/each}
      </div>
      {#if tab === 'block'}
        <Settings {editor} />
      {:else if tab === 'email'}
        <EmailPanel {editor} />
      {:else}
        <DataPanel {editor} />
      {/if}
    </aside>
  </div>
</div>

{#if exporting}<ExportDialog {editor} onclose={() => (exporting = false)} />{/if}
