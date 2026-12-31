<!-- The saved sections, to insert where the selection is. Inserting copies. -->
<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import type { Section, SectionsAnswer } from './design-api.ts';
  import { api } from './api.ts';
  import type { Editor } from './editor.svelte.ts';
  import Icon from './Icon.svelte';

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
  <h3 class="mt-3 mb-2 text-xs font-medium text-muted-foreground">Saved sections</h3>
  {#if failed}<p class="mb-2 text-xs text-destructive" role="alert">{failed}</p>{/if}
  <ul class="grid grid-cols-[minmax(0,1fr)] gap-1.5" aria-label="Saved sections">
    {#each sections as section (section.id)}
      <li class="min-w-0">
        <Button variant="outline" size="sm" class="w-full justify-start" title={`Insert a copy of ${section.name}`} onclick={() => insert(section)}>
          <Icon name="copy" /> <span class="truncate">{section.name}</span>
        </Button>
      </li>
    {/each}
  </ul>
{/if}
<p class={note ? 'mt-2 text-xs text-muted-foreground' : 'sr-only'} aria-live="polite">{note}</p>
