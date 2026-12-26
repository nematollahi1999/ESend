<!-- Every value of a workspace's design system, with the email it makes beside it. -->
<script lang="ts">
  import { untrack } from 'svelte';
  import type { BlockName } from '@mail/blocks/design/model';
  import Icon, { type IconName } from '../Icon.svelte';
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
  import { partOf } from './paths.ts';
  import Presets from './Presets.svelte';
  import Preview from './Preview.svelte';
  import SaveState from './SaveState.svelte';
  import SectionsPanel from './SectionsPanel.svelte';
  import SocialFields from './SocialFields.svelte';
  import StylesPanel from './StylesPanel.svelte';

  let { draft, part }: { draft: Draft; part: string } = $props();

  const SECTIONS: { id: string; title: string; icon: IconName; about: string }[] = [
    { id: 'brand', title: 'Brand and logos', icon: 'image', about: 'Your name, your logos and the pictures of the header.' },
    { id: 'footer', title: 'Links and footer', icon: 'Social', about: 'Social links and what stands at the foot of every email.' },
    { id: 'colors', title: 'Colours', icon: 'palette', about: 'Every colour your emails use.' },
    { id: 'fonts', title: 'Fonts', icon: 'Heading', about: 'The fonts of headings, text, labels and codes.' },
    { id: 'type', title: 'Text sizes', icon: 'Text', about: 'Sizes, weights and line heights.' },
    { id: 'spacing', title: 'Spacing', icon: 'Spacer', about: 'The width of the email and the room around things.' },
    { id: 'shape', title: 'Corners and edges', icon: 'Container', about: 'How round corners are and how thick edges are.' },
    { id: 'components', title: 'Parts', icon: 'Button', about: 'Buttons, cards, notices, tables and the rest.' },
    { id: 'styles', title: 'Block styles', icon: 'copy', about: 'Your own variations of single blocks.' },
    { id: 'sections', title: 'Saved sections', icon: 'Section', about: 'Groups of blocks to insert again.' },
    { id: 'images', title: 'Pictures', icon: 'image', about: 'The pictures uploaded to this workspace.' },
  ];

  const section = $derived(SECTIONS.find((item) => item.id === part) ?? SECTIONS[0]!);
  const marked = $derived(new Set([...draft.problems.keys()].map((path) => partOf(path).section)));
  let focus = $state.raw<{ block: BlockName; name: string }>();
  let view = $state<'edit' | 'preview'>('edit');
  let heading = $state<HTMLElement>();
  let page = $state<HTMLElement>();
  let shown = '';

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

<div class="designer page-view" bind:this={page}>
  <header class="designer-bar">
    <div class="group">
      <a class="button ghost" href={`#/${draft.workspace}`}><Icon name="back" /> Templates</a>
      <span class="rule" aria-hidden="true"></span>
      <h1>Design system<span class="hint"> {draft.name}</span></h1>
      <span class={['status', draft.dirty && 'unsaved']} role="status">{draft.saving ? 'Saving…' : draft.dirty ? 'Unsaved changes' : 'Saved'}</span>
    </div>
    <div class="group end">
      <span class="segmented narrow-only" role="group" aria-label="Show">
        <button type="button" aria-pressed={view === 'edit'} onclick={() => (view = 'edit')}>Settings</button>
        <button type="button" aria-pressed={view === 'preview'} onclick={() => (view = 'preview')}>Preview</button>
      </span>
      <a class="button ghost" href={`#/${draft.workspace}/~setup`}>Setup guide</a>
      <button type="button" class="primary" title="Save (Ctrl+S)" disabled={draft.saving} onclick={() => draft.save()}><Icon name="check" /> Save</button>
    </div>
  </header>

  <SaveState {draft} page="design" />

  <div class={['designer-body', 'with-nav', `show-${view}`]}>
    <nav class="designer-nav" aria-label="Design system">
      <ul>
        {#each SECTIONS as item (item.id)}
          <li>
            <a href={`#/${draft.workspace}/~design/${item.id}`} aria-current={item.id === section.id ? 'page' : undefined}>
              <Icon name={item.icon} />
              <span>{item.title}</span>
              {#if marked.has(item.id)}<span class="flag"><span class="visually-hidden">needs attention</span></span>{/if}
            </a>
          </li>
        {/each}
      </ul>
    </nav>
    <main class="designer-form">
      <header class="form-head">
        <h2 tabindex="-1" bind:this={heading}>{section.title}</h2>
        <p class="hint">{section.about}</p>
      </header>
      {#key section.id}
        {#if section.id === 'brand'}
          <NameFields {draft} accent />
          <LogoFields {draft} />
          <h3 class="sub">Header band</h3>
          <BannerFields {draft} />
          <h3 class="sub">Header pictures</h3>
          <ExtraPictures {draft} />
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
    </main>
    <Preview {draft} {focus} />
  </div>
</div>
