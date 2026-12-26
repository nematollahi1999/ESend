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
  <fieldset class="controls">
    <legend>{section.title}</legend>
    {#each section.fields as info (info.path)}
      <Control {info} value={getIn(draft.system, info.path)} error={errorOf(info.path)} onchange={(value) => draft.set(info.path, value)} />
    {/each}
  </fieldset>
{/each}
