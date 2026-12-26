<!-- Why a save did not happen, with the way to what needs attention. -->
<script lang="ts">
  import type { Draft } from './draft.svelte.ts';
  import { describePath, partOf } from './paths.ts';

  let { draft, page }: { draft: Draft; page: 'setup' | 'design' } = $props();

  const logos = $derived((draft.system.brand.logos ?? []).map((logo) => logo.name));
  /** To where the value is edited. The wizard has no step for some values, the design page has all. */
  function hrefOf(path: string) {
    const { section, step } = partOf(path);
    return page === 'setup' && step !== 'review' ? `#/${draft.workspace}/~setup/${step}` : `#/${draft.workspace}/~design/${section}`;
  }

  async function theirs() {
    if (!confirm('Load what is stored now? Your unsaved changes will be lost.')) return;
    try {
      await draft.reload();
    } catch (problem) {
      draft.saveError = (problem as Error).message;
    }
  }
  async function mine() {
    try {
      await draft.overwrite();
    } catch (problem) {
      draft.saveError = (problem as Error).message;
    }
  }
</script>

{#if draft.conflict}
  <div class="banner error" role="alert">
    <p>Somebody else saved this design system while you were editing it, so yours was not saved.</p>
    <span class="banner-actions">
      <button type="button" onclick={theirs}>Load their version</button>
      <button type="button" onclick={mine}>Save mine over it</button>
    </span>
  </div>
{:else if draft.saveError}
  <div class="banner error" role="alert">
    <p>Not saved: {draft.saveError}</p>
    {#if draft.problems.size}
      <ul>
        {#each [...draft.problems] as [path, message] (path)}
          <li><a href={hrefOf(path)} onclick={() => (draft.wanted = { path })}>{describePath(path, draft.variants, logos)}</a>: {message}</li>
        {/each}
      </ul>
    {/if}
  </div>
{/if}
