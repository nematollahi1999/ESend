<!-- The sections saved in the email editor: what each looks like, and the way to delete it. -->
<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import { Skeleton } from '$lib/components/ui/skeleton/index.js';
  import LayoutTemplate from '@lucide/svelte/icons/layout-template';
  import { BLOCKS, STARTERS } from '@mail/blocks/design/model';
  import { onDestroy } from 'svelte';
  import { api, scoped } from '../api.ts';
  import type { Section, SectionsAnswer } from '../design-api.ts';
  import Icon from '../Icon.svelte';
  import { drawing } from '../queue.ts';
  import { insertSection } from '../sections.ts';
  import Thumbnail from '../Thumbnail.svelte';
  import type { Draft } from './draft.svelte.ts';
  import Empty from './Empty.svelte';
  import FieldError from './FieldError.svelte';
  import { focusFirst } from './focus.ts';
  import { previewable } from './values.ts';

  let { draft }: { draft: Draft } = $props();

  let sections = $state.raw<Section[]>();
  let pictures = $state.raw<Record<string, string>>({});
  let error = $state('');
  let panel: HTMLElement;
  const leaving = new AbortController();
  onDestroy(() => leaving.abort());

  /** A section alone in an email, to draw it. */
  function draw(section: Section) {
    const blank = { ...STARTERS.blank.design, subject: [], preview: [], fields: [], root: { block: 'Container' as const, children: [] } };
    const { design, sample } = insertSection(blank, {}, '', section);
    const body = { name: 'section', design, sample, designSystem: previewable(draft.system), variants: draft.variants };
    drawing(() => api<{ html: string }>('POST', draft.address('/api/render'), body), leaving.signal).then(
      ({ html }) => (pictures = { ...pictures, [section.id]: html }),
      // Without a picture the section is still listed.
      () => {},
    );
  }

  // svelte-ignore state_referenced_locally
  api<SectionsAnswer>('GET', draft.address('/api/sections')).then(
    (answer) => {
      sections = answer.sections;
      for (const section of answer.sections) {
        try {
          draw(section);
        } catch {
          // A section that cannot stand alone has no picture.
        }
      }
    },
    (problem: Error) => ((sections = []), (error = problem.message)),
  );

  async function remove(section: Section, index: number) {
    if (!confirm(`Delete the saved section ${section.name}? Emails it was inserted into keep their copy.`)) return;
    error = '';
    try {
      await api('DELETE', scoped(`/api/sections/${section.id}`, draft.workspace));
      sections = sections!.filter((other) => other.id !== section.id);
      await focusFirst(panel, `[data-section="${Math.min(index, sections.length - 1)}"] button`);
    } catch (problem) {
      error = (problem as Error).message;
    }
  }
</script>

<div class="flex min-w-0 flex-col gap-4" bind:this={panel}>
  <p class="text-sm text-muted-foreground">Save a group of blocks in the email editor (select a block, then “Save as section”), and insert it into other emails. Inserting makes a copy.</p>
  {#if error}<FieldError message={error} />{/if}
  {#if !sections}
    <div aria-busy="true">
      <p class="sr-only">Loading sections…</p>
      <div class="grid grid-cols-2 gap-3">
        <Skeleton class="aspect-4/3 rounded-xl" />
        <Skeleton class="aspect-4/3 rounded-xl" />
      </div>
    </div>
  {:else if !sections.length}
    <Empty text="No saved sections yet.">
      {#snippet icon()}<LayoutTemplate aria-hidden="true" />{/snippet}
    </Empty>
  {:else}
    <ul class="grid grid-cols-[repeat(auto-fill,minmax(min(11rem,100%),1fr))] gap-3" aria-label="Saved sections">
      {#each sections as section, i (section.id)}
        <li class="min-w-0 overflow-hidden rounded-xl border bg-card shadow-xs" data-section={i}>
          <div class="border-b">
            <Thumbnail srcdoc={pictures[section.id]} title={`${section.name} preview`} />
          </div>
          <span class="flex min-w-0 items-center gap-2 p-2.5">
            <span class="flex min-w-0 flex-1 flex-col">
              <strong class="truncate text-sm font-semibold" title={section.name}>{section.name}</strong>
              <span class="truncate text-xs text-muted-foreground">{BLOCKS[section.node.block]?.label}</span>
            </span>
            <Button variant="ghost" size="icon-sm" class="hover:bg-destructive-soft hover:text-destructive" aria-label={`Delete the section ${section.name}`} title="Delete" onclick={() => remove(section, i)}><Icon name="trash" size={14} /></Button>
          </span>
        </li>
      {/each}
    </ul>
  {/if}
</div>
