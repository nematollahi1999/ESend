<script lang="ts">
  import { BLOCK_NAMES, BLOCKS } from '@mail/blocks/design/model';
  import { setContext } from 'svelte';
  import { commitTyping } from './commit.ts';
  import Canvas from './Canvas.svelte';
  import DataPanel from './DataPanel.svelte';
  import type { Editor, Tab } from './editor.svelte.ts';
  import EmailPanel from './EmailPanel.svelte';
  import { useHost } from './host.ts';
  import Icon from './Icon.svelte';
  import SavedSections from './SavedSections.svelte';
  import Settings from './Settings.svelte';
  import Tree from './Tree.svelte';

  let { editor }: { editor: Editor } = $props();
  // For the inputs, which offer the app's merge fields. The view is made anew for each template.
  // svelte-ignore state_referenced_locally
  setContext('editor', editor);

  const host = useHost();
  let device = $state<'desktop' | 'mobile'>('desktop');
  let exporting = $state(false);
  let publishing = $state(false);

  // What became of the last test email.
  let sending = $state(false);
  let sentTo = $state('');
  let sendError = $state('');
  async function sendTest() {
    commitTyping();
    sending = true;
    sentTo = sendError = '';
    try {
      sentTo = (await host.sendTest!(editor)).to;
    } catch (problem) {
      sendError = (problem as Error).message;
    } finally {
      sending = false;
    }
  }

  // A short wait, so that typing does not build the email on every key.
  $effect(() => {
    void editor.design;
    void editor.sample;
    // What was said about a test was said about the email as it then was.
    sentTo = sendError = '';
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
      commitTyping();
      editor.save();
      return;
    }
    // A plain input has its own undo. A box with field tags does not: the browser's
    // would not know about a tag, so the builder's undo serves there too.
    if ((event.target as HTMLElement).closest('input, textarea')) return;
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
    <div class="group">
      <a class="button ghost" href={`#/${editor.workspace}`}><Icon name="back" /> Templates</a>
      <span class="rule" aria-hidden="true"></span>
      <h1>{editor.name}</h1>
      <span class={['status', editor.dirty && 'unsaved']} role="status">{editor.saving ? 'Saving…' : editor.dirty ? 'Unsaved changes' : 'Saved'}</span>
    </div>
    <div class="group">
      <button type="button" class="icon-only ghost" aria-label="Undo" title="Undo (Ctrl+Z)" onclick={() => editor.undo()} disabled={!editor.past.length}><Icon name="undo" /></button>
      <button type="button" class="icon-only ghost" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" onclick={() => editor.redo()} disabled={!editor.future.length}><Icon name="redo" /></button>
      <span class="rule" aria-hidden="true"></span>
      <span class="segmented" role="group" aria-label="Preview width">
        <button type="button" aria-pressed={device === 'desktop'} onclick={() => (device = 'desktop')}><Icon name="desktop" /> Desktop</button>
        <button type="button" aria-pressed={device === 'mobile'} onclick={() => (device = 'mobile')}><Icon name="mobile" /> Mobile</button>
      </span>
    </div>
    <div class="group end">
      {#if host.sendTest}
        <button type="button" title="Email this draft, filled with its sample data, to the address you sign in with" onclick={sendTest} disabled={sending}><Icon name="mail" /> {sending ? 'Sending…' : 'Send test'}</button>
      {/if}
      {#if host.exportDialog}
        <button type="button" onclick={() => (exporting = true)}><Icon name="download" /> Export</button>
      {/if}
      {#if host.publishDialog}
        <button type="button" onclick={() => (publishing = true)}><Icon name="share" /> Publish</button>
      {/if}
      <button type="button" class="primary" title="Save (Ctrl+S)" onclick={() => editor.save()} disabled={editor.saving}><Icon name="check" /> Save</button>
    </div>
  </header>

  {#if editor.saveError}<p role="alert" class="banner error">Not saved: {editor.saveError}</p>{/if}
  {#if sendError}<p role="alert" class="banner error">Not sent: {sendError}</p>{/if}
  <!-- There before there is anything to say, so that it is read out when there is. -->
  <div aria-live="polite">{#if sentTo}<p class="banner done">Test email sent to {sentTo}.</p>{/if}</div>

  <div class="columns">
    <aside class="panel left" aria-label="Blocks">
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
              onclick={() => editor.add(name)}><Icon {name} size={18} /><span>{BLOCKS[name].label}</span></button>
          {/each}
        </div>
      {/each}
      {#if host.designer}<SavedSections {editor} />{/if}
      <h2 class="divided">Structure</h2>
      <Tree {editor} />
    </aside>

    <main class="workspace">
      <div class="inbox">
        <span class="inbox-icon"><Icon name="mail" size={18} /></span>
        <dl>
          <div><dt>Subject</dt><dd class="subject" data-testid="subject">{editor.rendered?.subject ?? ''}</dd></div>
          <div><dt>Preview text</dt><dd data-testid="preview-text">{editor.rendered?.preview ?? ''}</dd></div>
        </dl>
      </div>
      {#if editor.renderError}<p role="alert" class="notice error">{editor.renderError}</p>{/if}
      {#if problems.length || errors.length}
        <div class="notice">
          <Icon name="alert" />
          <ul aria-label="Things to fix">
            {#each problems as problem (problem.path + problem.message)}
              <li>
                {#if problem.path && problem.path !== 'subject' && problem.path !== 'preview'}
                  <button type="button" class="link" onclick={() => editor.select(problem.path)}>{problem.message}</button>
                {:else}
                  {problem.message}
                {/if}
              </li>
            {/each}
            {#each errors as diagnostic (diagnostic.message)}<li>{diagnostic.message}</li>{/each}
          </ul>
        </div>
      {/if}
      <!-- The frame goes around the canvas, never inside it, so the click areas stay true. -->
      <div class="device">
        <div class="device-bar" aria-hidden="true">
          <span class="dots"><i></i><i></i><i></i></span>
          <span>{device === 'desktop' ? 'Desktop · 660 px' : 'Mobile · 375 px'}</span>
        </div>
        <Canvas {editor} {device} />
      </div>
      {#if editor.rendered}
        <details class="notes">
          <summary>{(editor.rendered.size / 1024).toFixed(1)} KB, {warnings.length} {warnings.length === 1 ? 'note' : 'notes'} about email clients</summary>
          <ul>
            {#each warnings as diagnostic (diagnostic.message)}<li>{diagnostic.message}</li>{/each}
          </ul>
          <p>Gmail cuts off emails over 100 KB. {host.previewNote}</p>
        </details>
      {/if}
    </main>

    <aside class="panel right" aria-label="Settings">
      <div class="tabs" role="group" aria-label="Settings for">
        {#each TABS as [id, label] (id)}
          <button type="button" aria-pressed={editor.tab === id} onclick={() => (editor.tab = id)}>{label}</button>
        {/each}
      </div>
      {#if editor.tab === 'block'}
        <Settings {editor} />
      {:else if editor.tab === 'email'}
        <EmailPanel {editor} />
      {:else}
        <DataPanel {editor} />
      {/if}
    </aside>
  </div>
</div>

{#if exporting && host.exportDialog}<host.exportDialog {editor} onclose={() => (exporting = false)} />{/if}
{#if publishing && host.publishDialog}<host.publishDialog {editor} onclose={() => (publishing = false)} />{/if}
