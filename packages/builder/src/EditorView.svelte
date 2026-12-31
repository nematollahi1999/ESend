<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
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
  const SEGMENT =
    'inline-flex h-7 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2.5 text-[0.8125rem] font-medium whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-xs';
  const NOTICE = 'mx-auto mb-4 flex max-w-[662px] items-start gap-2.5 rounded-lg border border-destructive/20 bg-destructive-soft px-4 py-3 text-sm text-destructive';
  const TABS: [Tab, string][] = [
    ['block', 'Block'],
    ['email', 'Email'],
    ['data', 'Data fields'],
  ];
</script>

<svelte:window onkeydown={keydown} />

<div class="editor flex flex-col bg-background min-[901px]:h-dvh">
  <header class="flex flex-wrap items-center gap-x-3 gap-y-2 border-b bg-card px-3 py-2.5 min-[1280px]:grid min-[1280px]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
    <div class="flex min-w-0 items-center gap-2">
      <Button variant="ghost" size="sm" class="text-muted-foreground" href={`#/${editor.workspace}`}><Icon name="back" /> <span class="max-sm:sr-only">Templates</span></Button>
      <span class="h-5 w-px shrink-0 bg-border" aria-hidden="true"></span>
      <h1 class="truncate text-sm font-semibold" title={editor.name}>{editor.name}</h1>
      <span
        class={['inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap before:size-1.5 before:rounded-full before:bg-current', editor.dirty ? 'bg-warning-soft text-warning' : 'bg-success-soft text-success']}
        role="status">{editor.saving ? 'Saving…' : editor.dirty ? 'Unsaved changes' : 'Saved'}</span>
    </div>
    <div class="flex items-center gap-1">
      <Button variant="ghost" size="icon-sm" aria-label="Undo" title="Undo (Ctrl+Z)" onclick={() => editor.undo()} disabled={!editor.past.length}><Icon name="undo" /></Button>
      <Button variant="ghost" size="icon-sm" aria-label="Redo" title="Redo (Ctrl+Shift+Z)" onclick={() => editor.redo()} disabled={!editor.future.length}><Icon name="redo" /></Button>
      <span class="mx-1.5 h-5 w-px bg-border" aria-hidden="true"></span>
      <span class="inline-flex gap-0.5 rounded-lg bg-muted p-[3px]" role="group" aria-label="Preview width">
        <button type="button" class={SEGMENT} title="Desktop width" aria-pressed={device === 'desktop'} onclick={() => (device = 'desktop')}><Icon name="desktop" /> <span class="max-[1279px]:sr-only">Desktop</span></button>
        <button type="button" class={SEGMENT} title="Mobile width" aria-pressed={device === 'mobile'} onclick={() => (device = 'mobile')}><Icon name="mobile" /> <span class="max-[1279px]:sr-only">Mobile</span></button>
      </span>
    </div>
    <div class="ml-auto flex flex-wrap items-center justify-end gap-2 max-sm:w-full max-sm:justify-start">
      {#if host.sendTest}
        <Button variant="ghost" title="Email this draft, filled with its sample data, to the address you sign in with" onclick={sendTest} disabled={sending}><Icon name="mail" /> <span class="max-sm:sr-only">{sending ? 'Sending…' : 'Send test'}</span></Button>
      {/if}
      {#if host.exportDialog}
        <Button variant="outline" onclick={() => (exporting = true)}><Icon name="download" /> Export</Button>
      {/if}
      {#if host.publishDialog}
        <Button variant="outline" onclick={() => (publishing = true)}><Icon name="share" /> Publish</Button>
      {/if}
      <Button class="px-4 max-sm:ml-auto" title="Save (Ctrl+S)" onclick={() => editor.save()} disabled={editor.saving}><Icon name="check" /> Save</Button>
    </div>
  </header>

  {#if editor.saveError}<p role="alert" class="border-b bg-destructive-soft px-4 py-2 text-sm wrap-anywhere text-destructive">Not saved: {editor.saveError}</p>{/if}
  {#if sendError}<p role="alert" class="border-b bg-destructive-soft px-4 py-2 text-sm wrap-anywhere text-destructive">Not sent: {sendError}</p>{/if}
  <!-- There before there is anything to say, so that it is read out when there is. -->
  <div aria-live="polite">{#if sentTo}<p class="flex items-center gap-2 border-b bg-success-soft px-4 py-2 text-sm text-success"><Icon name="check" /> <span class="min-w-0 wrap-anywhere">Test email sent to {sentTo}.</span></p>{/if}</div>

  <!-- The panels are positioned, so that hidden words inside scroll with them and do not stretch the page. -->
  <div class="grid flex-1 grid-cols-[minmax(0,1fr)] min-[901px]:min-h-0 min-[901px]:grid-cols-[13.5rem_minmax(0,1fr)_17rem] min-[901px]:grid-rows-[minmax(0,1fr)] min-[1101px]:grid-cols-[15rem_minmax(0,1fr)_18.5rem] min-[1341px]:grid-cols-[17rem_minmax(0,1fr)_20rem]">
    <aside class="relative min-w-0 overflow-auto border-b bg-card px-3 pt-4 pb-10 min-[901px]:border-r min-[901px]:border-b-0" aria-label="Blocks">
      <h2 class="text-sm font-semibold">Add a block</h2>
      {#each groups as group (group.title)}
        <h3 class="mt-3 mb-2 text-xs font-medium text-muted-foreground">{group.title}</h3>
        <div class="palette grid grid-cols-3 gap-1.5 max-[900px]:grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))]">
          {#each group.names as name (name)}
            <button
              type="button"
              class="group flex min-h-16 min-w-0 cursor-grab flex-col items-center justify-center gap-1.5 rounded-md border bg-card px-0.5 py-2 text-[0.6875rem] leading-tight font-medium shadow-xs transition-colors outline-none hover:border-chart-4/50 hover:bg-primary/10 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing"
              title={BLOCKS[name].description}
              draggable="true"
              ondragstart={(event) => {
                event.dataTransfer?.setData('text/plain', name);
                editor.dragged = { block: name };
              }}
              ondragend={() => (editor.dragged = undefined)}
              onclick={() => editor.add(name)}><span class="text-muted-foreground group-hover:text-foreground"><Icon {name} size={18} /></span><span>{BLOCKS[name].label}</span></button>
          {/each}
        </div>
      {/each}
      {#if host.designer}<SavedSections {editor} />{/if}
      <h2 class="mt-5 mb-2 border-t pt-4 text-sm font-semibold">Structure</h2>
      <Tree {editor} />
    </aside>

    <main class="editor-canvas relative min-w-0 overflow-auto px-4 pt-5 pb-12">
      <div class="mx-auto mb-4 flex max-w-[662px] items-start gap-3 rounded-lg border bg-card px-4 py-3 shadow-xs">
        <span class="grid size-9 shrink-0 place-items-center rounded-full bg-primary/20 text-primary-foreground"><Icon name="mail" size={18} /></span>
        <dl class="min-w-0 flex-1 text-sm">
          <div class="flex gap-3"><dt class="w-20 shrink-0 text-xs leading-5 text-muted-foreground">Subject</dt><dd class="min-w-0 font-semibold wrap-anywhere" data-testid="subject">{editor.rendered?.subject ?? ''}</dd></div>
          <div class="flex gap-3"><dt class="w-20 shrink-0 text-xs leading-5 text-muted-foreground">Preview text</dt><dd class="min-w-0 wrap-anywhere text-muted-foreground" data-testid="preview-text">{editor.rendered?.preview ?? ''}</dd></div>
        </dl>
      </div>
      {#if editor.renderError}<p role="alert" class={[NOTICE, 'wrap-anywhere whitespace-pre-wrap']}>{editor.renderError}</p>{/if}
      {#if problems.length || errors.length}
        <div class={NOTICE}>
          <span class="mt-0.5"><Icon name="alert" /></span>
          <ul class="min-w-0 space-y-0.5" aria-label="Things to fix">
            {#each problems as problem (problem.path + problem.message)}
              <li>
                {#if problem.path && problem.path !== 'subject' && problem.path !== 'preview'}
                  <button type="button" class="cursor-pointer text-left underline underline-offset-2 hover:no-underline" onclick={() => editor.select(problem.path)}>{problem.message}</button>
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
      <div class="mx-auto w-max overflow-hidden rounded-lg border bg-card shadow-sm">
        <div class="flex h-9 items-center justify-between gap-3 border-b bg-muted/50 px-3 text-xs font-medium text-muted-foreground" aria-hidden="true">
          <span class="flex gap-1.5">{#each [0, 1, 2] as i (i)}<i class="size-2.5 rounded-full bg-foreground/10"></i>{/each}</span>
          <span>{device === 'desktop' ? 'Desktop · 660 px' : 'Mobile · 375 px'}</span>
        </div>
        <Canvas {editor} {device} />
      </div>
      {#if editor.rendered}
        <details class="mx-auto mt-3 max-w-[662px] text-xs text-muted-foreground">
          <summary class="w-fit cursor-pointer rounded-full border bg-card px-3 py-1.5 font-medium shadow-xs hover:text-foreground">{(editor.rendered.size / 1024).toFixed(1)} KB, {warnings.length} {warnings.length === 1 ? 'note' : 'notes'} about email clients</summary>
          <div class="mt-2 rounded-lg border bg-card p-4 leading-relaxed shadow-xs">
            {#if warnings.length}
              <ul class="mb-3 list-outside list-disc space-y-1 pl-4">
                {#each warnings as diagnostic (diagnostic.message)}<li class="wrap-anywhere">{diagnostic.message}</li>{/each}
              </ul>
            {/if}
            <p>Gmail cuts off emails over 100 KB. {host.previewNote}</p>
          </div>
        </details>
      {/if}
    </main>

    <aside class="relative min-w-0 overflow-auto border-t bg-card pb-10 min-[901px]:border-t-0 min-[901px]:border-l" aria-label="Settings">
      <div class="sticky top-0 z-10 border-b bg-card px-3 py-2.5">
        <div class="flex gap-0.5 rounded-lg bg-muted p-[3px]" role="group" aria-label="Settings for">
          {#each TABS as [id, label] (id)}
            <button type="button" class={[SEGMENT, 'flex-auto']} aria-pressed={editor.tab === id} onclick={() => (editor.tab = id)}>{label}</button>
          {/each}
        </div>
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
