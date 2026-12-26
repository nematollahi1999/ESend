<!-- The sections saved in the email editor: what each looks like, and the way to delete it. -->
<script lang="ts">
  import { BLOCKS, STARTERS } from '@mail/blocks/design/model';
  import { onDestroy } from 'svelte';
  import { api, scoped } from '../api.ts';
  import type { Section, SectionsAnswer } from '../design-api.ts';
  import Icon from '../Icon.svelte';
  import { drawing } from '../queue.ts';
  import { insertSection } from '../sections.ts';
  import Thumbnail from '../Thumbnail.svelte';
  import type { Draft } from './draft.svelte.ts';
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

<div bind:this={panel}>
  <p class="hint">Save a group of blocks in the email editor (select a block, then “Save as section”), and insert it into other emails. Inserting makes a copy.</p>
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  {#if !sections}
    <p class="hint" aria-busy="true">Loading sections…</p>
  {:else if !sections.length}
    <p class="empty-note">No saved sections yet.</p>
  {:else}
    <ul class="section-cards" aria-label="Saved sections">
      {#each sections as section, i (section.id)}
        <li data-section={i}>
          <Thumbnail srcdoc={pictures[section.id]} title={`${section.name} preview`} />
          <span class="section-foot">
            <span class="row-words">
              <strong>{section.name}</strong>
              <span class="hint">{BLOCKS[section.node.block]?.label}</span>
            </span>
            <button type="button" class="icon-only ghost" aria-label={`Delete the section ${section.name}`} title="Delete" onclick={() => remove(section, i)}><Icon name="trash" size={14} /></button>
          </span>
        </li>
      {/each}
    </ul>
  {/if}
</div>
