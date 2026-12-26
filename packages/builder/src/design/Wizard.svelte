<!-- Setting up a new workspace's look, one question at a time. Every step can be passed
     over, and all of it can be changed later on the design system page. -->
<script lang="ts">
  import { untrack } from 'svelte';
  import Icon from '../Icon.svelte';
  import ColorPick from './ColorPick.svelte';
  import Controls from './Controls.svelte';
  import type { Draft } from './draft.svelte.ts';
  import { showWanted } from './focus.ts';
  import { saveKey } from './save-key.ts';
  import LogoFields from './LogoFields.svelte';
  import NameFields from './NameFields.svelte';
  import { partOf } from './paths.ts';
  import Presets from './Presets.svelte';
  import Preview from './Preview.svelte';
  import Review from './Review.svelte';
  import SaveState from './SaveState.svelte';
  import SocialFields from './SocialFields.svelte';
  import { stable } from './values.ts';

  let { draft, part }: { draft: Draft; part: string } = $props();

  const STEPS = [
    { id: 'logos', title: 'Logos', about: 'Your main logo, and any others you use.' },
    { id: 'colours', title: 'Colours', about: 'Pick one or two. The rest are worked out from them.' },
    { id: 'fonts', title: 'Fonts', about: 'How headings and text are written.' },
    { id: 'shape', title: 'Corners and spacing', about: 'How round and how roomy your emails are.' },
    { id: 'footer', title: 'Links and footer', about: 'Social links and what stands at the foot of every email.' },
    { id: 'review', title: 'Review', about: 'Check what you chose. Everything can be changed later.' },
  ];

  const index = $derived(Math.max(0, STEPS.findIndex((step) => step.id === part)));
  const step = $derived(STEPS[index]!);
  const last = $derived(index === STEPS.length - 1);
  const next = $derived(STEPS[index + 1]);

  /** The design system as it was when this step was opened. */
  let before = $state('');
  let heading = $state<HTMLElement>();
  let page = $state<HTMLElement>();
  let view = $state<'edit' | 'preview'>('edit');
  $effect(() => {
    void step.id;
    before = untrack(() => stable(draft.system));
    view = 'edit';
    heading?.focus({ preventScroll: true });
    // The form scrolls by itself on a wide screen, the page on a narrow one.
    heading?.closest('.designer-form')?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  });
  $effect(() => {
    if (!draft.wanted || !page) return;
    const here = step.id;
    untrack(() => {
      view = 'edit';
      // The review has no controls: what is wrong is listed above it.
      void showWanted(draft, page!, (path) => here !== 'review' && partOf(path).step === here);
    });
  });
  const changed = $derived(stable(draft.system) !== before);

  const go = (id: string) => (location.hash = `/${draft.workspace}/~setup/${id}`);

  async function forward() {
    // Skipping a step saves nothing, so what is unfinished elsewhere cannot stop it.
    if ((changed || last) && !(await draft.save())) return;
    if (next) go(next.id);
    else location.hash = `/${draft.workspace}`;
  }
</script>

<svelte:window onkeydown={(event) => saveKey(event, draft)} />

<div class="designer wizard" bind:this={page}>
  <header class="designer-bar">
    <div class="group">
      <span class="mark"><Icon name="mail" size={18} /></span>
      <h1>Set up {draft.name}</h1>
      <span class={['status', draft.dirty && 'unsaved']} role="status">{draft.saving ? 'Saving…' : draft.dirty ? 'Unsaved changes' : 'Saved'}</span>
    </div>
    <div class="group end">
      <span class="segmented narrow-only" role="group" aria-label="Show">
        <button type="button" aria-pressed={view === 'edit'} onclick={() => (view = 'edit')}>Settings</button>
        <button type="button" aria-pressed={view === 'preview'} onclick={() => (view = 'preview')}>Preview</button>
      </span>
      <a class="button ghost" href={`#/${draft.workspace}`}>Finish later</a>
    </div>
  </header>

  <nav class="steps" aria-label="Setup steps">
    <ol>
      {#each STEPS as item, i (item.id)}
        <li>
          <a href={`#/${draft.workspace}/~setup/${item.id}`} aria-current={i === index ? 'step' : undefined} class={{ done: i < index }}>
            <span class="step-number" aria-hidden="true">{#if i < index}<Icon name="check" size={12} />{:else}{i + 1}{/if}</span>
            <span class="step-title">{item.title}</span>
          </a>
        </li>
      {/each}
    </ol>
  </nav>

  <SaveState {draft} page="setup" />

  <div class={['designer-body', `show-${view}`]}>
    <main class="designer-form">
      <header class="form-head">
        <p class="hint">Step {index + 1} of {STEPS.length}</p>
        <h2 tabindex="-1" bind:this={heading}>{step.title}</h2>
        <p class="hint">{step.about}</p>
      </header>

      {#key step.id}
        {#if step.id === 'logos'}
          <LogoFields {draft} />
        {:else if step.id === 'colours'}
          <ColorPick {draft} immediate />
        {:else if step.id === 'fonts'}
          <Presets {draft} kind="fonts" />
          <details class="exact">
            <summary>Choose each font</summary>
            <Controls {draft} group="fonts" />
          </details>
        {:else if step.id === 'shape'}
          <Presets {draft} kind="shape" />
          <Presets {draft} kind="density" />
          <details class="exact">
            <summary>Exact corner values</summary>
            <Controls {draft} group="shape" />
          </details>
          <details class="exact">
            <summary>Exact spacing values</summary>
            <Controls {draft} group="spacing" />
          </details>
        {:else if step.id === 'footer'}
          <NameFields {draft} />
          <SocialFields {draft} />
        {:else}
          <Review {draft} />
        {/if}
      {/key}

      <footer class="wizard-foot">
        {#if index > 0}
          <button type="button" onclick={() => go(STEPS[index - 1]!.id)}><Icon name="back" /> Back</button>
        {/if}
        <button type="button" class="primary large" disabled={draft.saving} onclick={forward}>
          {#if last}<Icon name="check" /> Finish setup{:else if changed}Save and continue{:else}Skip this step{/if}
        </button>
        {#if last}<a href={`#/${draft.workspace}/~design`}>Fine-tune every value</a>{/if}
      </footer>
    </main>
    <Preview {draft} />
  </div>
</div>
