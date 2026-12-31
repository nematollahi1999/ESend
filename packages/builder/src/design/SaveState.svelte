<!-- Why a save did not happen, with the way to what needs attention. -->
<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import type { Draft } from './draft.svelte.ts';
  import { describePath, partOf } from './paths.ts';

  let { draft, page }: { draft: Draft; page: 'setup' | 'design' } = $props();

  const BANNER = 'banner flex max-h-[30vh] shrink-0 items-start gap-3 overflow-auto border-b border-destructive/25 bg-destructive-soft px-4 py-3 text-sm text-destructive';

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

<!-- "banner" is what focus.ts brings into view. -->
{#if draft.conflict}
  <div class={BANNER} role="alert">
    <CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
    <div class="flex min-w-0 flex-1 flex-col gap-2">
      <p class="font-medium">Somebody else saved this design system while you were editing it, so yours was not saved.</p>
      <span class="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" class="text-foreground" onclick={theirs}>Load their version</Button>
        <Button variant="outline" size="sm" class="text-foreground" onclick={mine}>Save mine over it</Button>
      </span>
    </div>
  </div>
{:else if draft.saveError}
  <div class={BANNER} role="alert">
    <CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
    <div class="flex min-w-0 flex-1 flex-col gap-1">
      <p class="font-medium wrap-anywhere">Not saved: {draft.saveError}</p>
      {#if draft.problems.size}
        <ul class="flex list-disc flex-col gap-0.5 pl-4">
          {#each [...draft.problems] as [path, message] (path)}
            <li class="wrap-anywhere"><a class="rounded-sm font-medium underline underline-offset-4" href={hrefOf(path)} onclick={() => (draft.wanted = { path })}>{describePath(path, draft.variants, logos)}</a>: {message}</li>
          {/each}
        </ul>
      {/if}
    </div>
  </div>
{/if}
