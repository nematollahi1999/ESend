<!-- The values of one group of the design system, under their headings. -->
<script lang="ts">
  import type { DesignFieldInfo } from '@mail/core/design-fields';
  import Control from './Control.svelte';
  import type { Draft } from './draft.svelte.ts';
  import { designValues } from './paths.ts';
  import { getIn } from './values.ts';

  let { draft, group }: { draft: Draft; group: DesignFieldInfo['group'] } = $props();

  const sections = $derived.by(() => {
    const fields = designValues().filter((field) => field.group === group);
    return [...new Set(fields.map((field) => field.section))].map((title) => ({ title, fields: fields.filter((field) => field.section === title) }));
  });

  // A shadow's problem is named by the part of it that is wrong.
  const errorOf = (path: string) =>
    draft.problems.get(path) ?? [...draft.problems].find(([at]) => at.startsWith(`${path}.`))?.[1] ?? '';
</script>

{#each sections as section (section.title)}
  <fieldset class="min-w-0 rounded-xl border bg-card p-4 shadow-xs">
    <!-- Floated, so that the heading stands inside the card rather than on its edge. -->
    <legend class="float-left mb-4 w-full font-heading text-sm font-semibold">{section.title}</legend>
    <div class="clear-both grid grid-cols-[repeat(auto-fill,minmax(min(8.5rem,100%),1fr))] items-start gap-x-3 gap-y-4">
      {#each section.fields as info (info.path)}
        <Control {info} value={getIn(draft.system, info.path)} error={errorOf(info.path)} onchange={(value) => draft.set(info.path, value)} />
      {/each}
    </div>
  </fieldset>
{/each}
