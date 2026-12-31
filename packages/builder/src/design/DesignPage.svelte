<!-- Every value of a workspace's design system, with the email it makes beside it. -->
<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import ALargeSmall from '@lucide/svelte/icons/a-large-small';
  import Blocks from '@lucide/svelte/icons/blocks';
  import Images from '@lucide/svelte/icons/images';
  import LayoutTemplate from '@lucide/svelte/icons/layout-template';
  import Palette from '@lucide/svelte/icons/palette';
  import Ruler from '@lucide/svelte/icons/ruler';
  import Share2 from '@lucide/svelte/icons/share-2';
  import Shapes from '@lucide/svelte/icons/shapes';
  import SquareRoundCorner from '@lucide/svelte/icons/square-round-corner';
  import SwatchBook from '@lucide/svelte/icons/swatch-book';
  import Type from '@lucide/svelte/icons/type';
  import { untrack } from 'svelte';
  import type { BlockName } from '@mail/blocks/design/model';
  import Icon from '../Icon.svelte';
  import ColorPick from './ColorPick.svelte';
  import Controls from './Controls.svelte';
  import type { Draft } from './draft.svelte.ts';
  import { showWanted } from './focus.ts';
  import BannerFields from './BannerFields.svelte';
  import { saveKey } from './save-key.ts';
  import ExtraPictures from './ExtraPictures.svelte';
  import ImageLibrary from './ImageLibrary.svelte';
  import LogoFields from './LogoFields.svelte';
  import NameFields from './NameFields.svelte';
  import Panel from './Panel.svelte';
  import { partOf } from './paths.ts';
  import Presets from './Presets.svelte';
  import Preview from './Preview.svelte';
  import SaveState from './SaveState.svelte';
  import SaveStatus from './SaveStatus.svelte';
  import SectionsPanel from './SectionsPanel.svelte';
  import Segmented from './Segmented.svelte';
  import SocialFields from './SocialFields.svelte';
  import StylesPanel from './StylesPanel.svelte';

  let { draft, part }: { draft: Draft; part: string } = $props();

  const SECTIONS = [
    { id: 'brand', group: 'Brand', title: 'Brand and logos', icon: Shapes, about: 'Your name, your logos and the pictures of the header.' },
    { id: 'footer', group: 'Brand', title: 'Links and footer', icon: Share2, about: 'Social links and what stands at the foot of every email.' },
    { id: 'colors', group: 'Look', title: 'Colours', icon: Palette, about: 'Every colour your emails use.' },
    { id: 'fonts', group: 'Look', title: 'Fonts', icon: Type, about: 'The fonts of headings, text, labels and codes.' },
    { id: 'type', group: 'Look', title: 'Text sizes', icon: ALargeSmall, about: 'Sizes, weights and line heights.' },
    { id: 'spacing', group: 'Look', title: 'Spacing', icon: Ruler, about: 'The width of the email and the room around things.' },
    { id: 'shape', group: 'Look', title: 'Corners and edges', icon: SquareRoundCorner, about: 'How round corners are and how thick edges are.' },
    { id: 'components', group: 'Look', title: 'Parts', icon: Blocks, about: 'Buttons, cards, notices, tables and the rest.' },
    { id: 'styles', group: 'Library', title: 'Block styles', icon: SwatchBook, about: 'Your own variations of single blocks.' },
    { id: 'sections', group: 'Library', title: 'Saved sections', icon: LayoutTemplate, about: 'Groups of blocks to insert again.' },
    { id: 'images', group: 'Library', title: 'Pictures', icon: Images, about: 'The pictures uploaded to this workspace.' },
  ];

  const section = $derived(SECTIONS.find((item) => item.id === part) ?? SECTIONS[0]!);
  const marked = $derived(new Set([...draft.problems.keys()].map((path) => partOf(path).section)));
  let focus = $state.raw<{ block: BlockName; name: string }>();
  let view = $state<'edit' | 'preview'>('edit');
  let heading = $state<HTMLElement>();
  let page = $state<HTMLElement>();
  let list = $state<HTMLElement>();
  let shown = '';

  // In the narrow strip, the section that is open is kept in sight.
  $effect(() => {
    void section.id;
    const link = list?.querySelector<HTMLElement>('[aria-current]');
    if (link) list!.scrollLeft = link.offsetLeft - (list!.clientWidth - link.offsetWidth) / 2;
  });

  // Following a link to a section takes the keyboard there.
  $effect(() => {
    const id = section.id;
    if (shown && shown !== id) {
      view = 'edit';
      heading?.focus({ preventScroll: true });
      heading?.closest('.designer-form')?.scrollTo(0, 0);
    }
    shown = id;
  });

  $effect(() => {
    if (!draft.wanted || !page) return;
    const here = section.id;
    untrack(() => {
      view = 'edit';
      void showWanted(draft, page!, (path) => partOf(path).section === here);
    });
  });

  const used = (ref: string) => JSON.stringify(draft.system.brand).includes(ref);
</script>

<svelte:window onkeydown={(event) => saveKey(event, draft)} />

<div class="flex min-h-dvh flex-col bg-muted/30 min-[901px]:h-dvh min-[901px]:min-h-0" bind:this={page}>
  <header class="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b bg-background px-3 py-2.5 sm:px-4">
    <div class="flex min-w-0 items-center gap-2 max-[901px]:w-full min-[901px]:flex-1 min-[901px]:gap-3">
      <Button variant="ghost" class="max-sm:size-9 max-sm:px-0" href={`#/${draft.workspace}`}><Icon name="back" /> <span class="max-sm:sr-only">Templates</span></Button>
      <span class="h-6 w-px shrink-0 bg-border max-sm:hidden" aria-hidden="true"></span>
      <h1 class="min-w-0 leading-tight max-[901px]:flex-1">
        <span class="block truncate text-sm font-semibold">Design system</span><span class="block truncate font-sans text-xs font-normal text-muted-foreground"> {draft.name}</span>
      </h1>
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
      <Button variant="outline" href={`#/${draft.workspace}/~setup`}>Setup guide</Button>
      <Button title="Save (Ctrl+S)" class="sm:px-4" disabled={draft.saving} onclick={() => draft.save()}><Icon name="check" /> Save</Button>
    </div>
  </header>

  <SaveState {draft} page="design" />

  <div class="flex-1 min-[901px]:grid min-[901px]:min-h-0 min-[901px]:grid-cols-[12.5rem_minmax(21rem,24rem)_minmax(0,1fr)] min-[901px]:grid-rows-[minmax(0,1fr)] min-[1181px]:grid-cols-[14rem_minmax(24rem,30rem)_minmax(0,1fr)]">
    <nav class={['min-w-0 border-b bg-background min-[901px]:overflow-y-auto min-[901px]:border-r min-[901px]:border-b-0', view === 'preview' && 'max-[901px]:hidden']} aria-label="Design system">
      <!-- A strip on a narrow screen, a list beside the settings on a wide one. -->
      <ul class="relative flex gap-1 overflow-x-auto p-2 min-[901px]:flex-col min-[901px]:gap-0.5 min-[901px]:overflow-x-visible min-[901px]:p-3" bind:this={list}>
        {#each SECTIONS as item, i (item.id)}
          {#if item.group !== SECTIONS[i - 1]?.group}
            <li class={['px-2.5 pb-1 text-xs font-medium text-muted-foreground max-[901px]:hidden', i > 0 && 'pt-4']} aria-hidden="true">{item.group}</li>
          {/if}
          <li class="shrink-0">
            <a
              class="flex min-h-9 items-center gap-2 rounded-md px-2.5 py-1.5 text-sm whitespace-nowrap outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=page]:bg-primary/15 aria-[current=page]:font-medium max-[901px]:border max-[901px]:aria-[current=page]:border-foreground/25 min-[901px]:whitespace-normal"
              href={`#/${draft.workspace}/~design/${item.id}`}
              aria-current={item.id === section.id ? 'page' : undefined}
            >
              <item.icon class={['size-4 shrink-0', item.id !== section.id && 'text-muted-foreground']} aria-hidden="true" />
              <span>{item.title}</span>
              {#if marked.has(item.id)}<span class="ml-auto size-2 shrink-0 rounded-full bg-destructive"><span class="sr-only">needs attention</span></span>{/if}
            </a>
          </li>
        {/each}
      </ul>
    </nav>
    <!-- "designer-form" is what scrolls, and where focus.ts looks for a value. -->
    <main class={['designer-form relative min-w-0 px-3 pt-5 pb-12 sm:px-4 min-[901px]:overflow-y-auto min-[1181px]:px-5 min-[901px]:border-r', view === 'preview' && 'max-[901px]:hidden']}>
      <div class="mx-auto flex w-full max-w-2xl min-w-0 flex-col gap-4">
        <header class="flex flex-col gap-1">
          <h2 class="text-xl font-bold tracking-tight outline-none" tabindex="-1" bind:this={heading}>{section.title}</h2>
          <p class="text-sm text-muted-foreground">{section.about}</p>
        </header>
        {#key section.id}
          {#if section.id === 'brand'}
            <NameFields {draft} accent />
            <LogoFields {draft} />
            <Panel title="Header band">
              <BannerFields {draft} />
            </Panel>
            <Panel title="Header pictures">
              <ExtraPictures {draft} />
            </Panel>
          {:else if section.id === 'footer'}
            <SocialFields {draft} />
          {:else if section.id === 'colors'}
            <ColorPick {draft} />
            <Controls {draft} group="colors" />
          {:else if section.id === 'fonts'}
            <Presets {draft} kind="fonts" />
            <Controls {draft} group="fonts" />
          {:else if section.id === 'type'}
            <Controls {draft} group="type" />
          {:else if section.id === 'spacing'}
            <Presets {draft} kind="density" />
            <Controls {draft} group="spacing" />
          {:else if section.id === 'shape'}
            <Presets {draft} kind="shape" />
            <Controls {draft} group="shape" />
          {:else if section.id === 'components'}
            <Controls {draft} group="components" />
          {:else if section.id === 'styles'}
            <StylesPanel {draft} onfocus={(next) => (focus = next)} />
          {:else if section.id === 'sections'}
            <SectionsPanel {draft} />
          {:else}
            <ImageLibrary workspace={draft.workspace} {used} />
          {/if}
        {/key}
      </div>
    </main>
    <Preview {draft} {focus} class={['max-[901px]:h-[calc(100dvh-7rem)] max-[901px]:min-h-96', view === 'edit' && 'max-[901px]:hidden'].filter(Boolean).join(' ')} />
  </div>
</div>
