<!-- Setting up a new workspace's look, one question at a time. Every step can be passed
     over, and all of it can be changed later on the design system page. -->
<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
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
  import SaveStatus from './SaveStatus.svelte';
  import Segmented from './Segmented.svelte';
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

<div class="flex min-h-dvh flex-col bg-muted/30 min-[901px]:h-dvh min-[901px]:min-h-0" bind:this={page}>
  <header class="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b bg-background px-3 py-2.5 sm:px-4">
    <div class="flex min-w-0 items-center gap-2.5 max-[901px]:w-full min-[901px]:flex-1">
      <span class="grid size-8 shrink-0 place-items-center rounded-[10px] bg-primary text-primary-foreground"><Icon name="mail" size={18} /></span>
      <h1 class="min-w-0 truncate text-base font-bold tracking-tight max-[901px]:flex-1">Set up {draft.name}</h1>
      <SaveStatus {draft} />
    </div>
    <div class="ml-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
      <Segmented
        label="Show"
        class="min-[901px]:hidden"
        value={view}
        options={[{ value: 'edit', label: 'Settings' }, { value: 'preview', label: 'Preview' }]}
        onchange={(next) => (view = next)}
      />
      <Button variant="ghost" href={`#/${draft.workspace}`}>Finish later</Button>
    </div>
  </header>

  <nav class="shrink-0 border-b bg-background px-1 sm:px-4" aria-label="Setup steps">
    <ol class="mx-auto flex max-w-6xl">
      {#each STEPS as item, i (item.id)}
        <li class="relative min-w-0 flex-1">
          <!-- The line from the step before. -->
          {#if i > 0}<span class={['absolute top-5 -left-1/2 h-px w-full max-[1181px]:block min-[1181px]:hidden', i <= index ? 'bg-foreground/40' : 'bg-border']} aria-hidden="true"></span>{/if}
          <a
            class="group relative z-10 flex min-h-14 max-[560px]:min-h-10 flex-col items-center justify-start gap-1 border-b-2 border-transparent px-1 py-2 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset aria-[current=step]:border-foreground aria-[current=step]:font-semibold aria-[current=step]:text-foreground min-[1181px]:min-h-12 min-[1181px]:flex-row min-[1181px]:justify-center min-[1181px]:gap-2 min-[1181px]:text-sm"
            href={`#/${draft.workspace}/~setup/${item.id}`}
            aria-current={i === index ? 'step' : undefined}
          >
            <span
              class={[
                'relative grid size-6 shrink-0 place-items-center rounded-full border text-xs font-semibold',
                i === index ? 'border-primary bg-primary text-primary-foreground' : i < index ? 'border-transparent bg-foreground text-background' : 'bg-background group-hover:border-ring',
              ]}
              aria-hidden="true">{#if i < index}<Icon name="check" size={12} />{:else}{i + 1}{/if}</span>
            <span class="max-w-full truncate max-[560px]:sr-only">{item.title}</span>
          </a>
        </li>
      {/each}
    </ol>
  </nav>

  <SaveState {draft} page="setup" />

  <div class="flex flex-1 flex-col min-[901px]:grid min-[901px]:min-h-0 min-[901px]:grid-cols-[minmax(22.5rem,28rem)_minmax(0,1fr)] min-[901px]:grid-rows-[minmax(0,1fr)] min-[1181px]:grid-cols-[minmax(26rem,34rem)_minmax(0,1fr)]">
    <!-- "designer-form" is what scrolls, and where focus.ts looks for a value. -->
    <main class={['designer-form relative flex min-w-0 flex-1 flex-col min-[901px]:scroll-pb-32 min-[901px]:overflow-y-auto min-[901px]:border-r', view === 'preview' && 'max-[901px]:hidden']}>
      <div class="mx-auto flex w-full max-w-2xl min-w-0 flex-1 flex-col gap-4 px-3 pt-5 pb-6 sm:px-6">
        <header class="flex flex-col gap-1">
          <p class="text-xs font-medium text-muted-foreground">Step {index + 1} of {STEPS.length}</p>
          <h2 class="text-xl font-bold tracking-tight outline-none" tabindex="-1" bind:this={heading}>{step.title}</h2>
          <p class="text-sm text-muted-foreground">{step.about}</p>
        </header>

        {#key step.id}
          {#if step.id === 'logos'}
            <LogoFields {draft} />
          {:else if step.id === 'colours'}
            <ColorPick {draft} immediate />
          {:else if step.id === 'fonts'}
            <Presets {draft} kind="fonts" />
            {@render exact('Choose each font', ['fonts'])}
          {:else if step.id === 'shape'}
            <Presets {draft} kind="shape" />
            <Presets {draft} kind="density" />
            {@render exact('Exact corner values', ['shape'])}
            {@render exact('Exact spacing values', ['spacing'])}
          {:else if step.id === 'footer'}
            <NameFields {draft} />
            <SocialFields {draft} />
          {:else}
            <Review {draft} />
          {/if}
        {/key}
      </div>

      <footer class="shrink-0 border-t bg-background min-[901px]:sticky min-[901px]:bottom-0">
        <div class="mx-auto flex w-full max-w-2xl flex-wrap items-center gap-3 px-3 py-3 sm:px-6">
          {#if index > 0}
            <Button variant="outline" size="lg" class="px-3.5" onclick={() => go(STEPS[index - 1]!.id)}><Icon name="back" /> Back</Button>
          {/if}
          <Button size="lg" class="ml-auto px-4" disabled={draft.saving} onclick={forward}>
            {#if last}<Icon name="check" /> Finish setup{:else if changed}Save and continue{:else}Skip this step{/if}
          </Button>
          {#if last}<a class="w-full rounded-sm text-right text-sm font-medium text-link underline-offset-4 hover:underline" href={`#/${draft.workspace}/~design`}>Fine-tune every value</a>{/if}
        </div>
      </footer>
    </main>
    <Preview {draft} class={['max-[901px]:h-[calc(100dvh-8rem)] max-[901px]:min-h-96', view === 'edit' && 'max-[901px]:hidden'].filter(Boolean).join(' ')} />
  </div>
</div>

{#snippet exact(title: string, groups: ('fonts' | 'shape' | 'spacing')[])}
  <details class="exact group min-w-0 rounded-xl border bg-card shadow-xs">
    <summary class="flex cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-4 py-3 text-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
      {title}
      <ChevronDown class="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
    </summary>
    <div class="flex min-w-0 flex-col gap-3 border-t bg-muted/30 p-3">
      {#each groups as group (group)}<Controls {draft} {group} />{/each}
    </div>
  </details>
{/snippet}
