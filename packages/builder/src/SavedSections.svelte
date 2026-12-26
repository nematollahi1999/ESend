<!-- The saved sections, to insert where the selection is. Inserting copies. -->
<script lang="ts">
  import type { Section, SectionsAnswer } from './design-api.ts';
  import { api } from './api.ts';
  import type { Editor } from './editor.svelte.ts';

  let { editor }: { editor: Editor } = $props();

  let sections = $state.raw<Section[]>([]);
  let failed = $state('');
  /** What happened at the last insertion. */
  let note = $state('');

  $effect(() => {
    void editor.sectionsVersion;
    api<SectionsAnswer>('GET', editor.address('/api/sections')).then(
      (answer) => ((sections = answer.sections), (failed = '')),
      (problem: Error) => (failed = problem.message),
    );
  });

  function insert(section: Section) {
    try {
      const renamed = editor.insert(section);
      note = renamed.length
        ? `Inserted “${section.name}”. ${renamed.map(([from, to]) => `Its field “${from}” is called “${to}” here, as “${from}” is already something else.`).join(' ')}`
        : `Inserted “${section.name}”.`;
    } catch (problem) {
      note = (problem as Error).message;
    }
  }
</script>

{#if sections.length || failed}
  <h3>Saved sections</h3>
  {#if failed}<p class="hint error" role="alert">{failed}</p>{/if}
  <ul class="saved-sections" aria-label="Saved sections">
    {#each sections as section (section.id)}
      <li><button type="button" title={`Insert a copy of ${section.name}`} onclick={() => insert(section)}>{section.name}</button></li>
    {/each}
  </ul>
{/if}
<p class="hint" aria-live="polite">{note}</p>
