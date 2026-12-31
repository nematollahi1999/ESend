<!-- The design system of a workspace: loads it once, for the wizard and the page. -->
<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import type { DesignerProps } from '../host.ts';
  import Icon from '../Icon.svelte';
  import DesignPage from './DesignPage.svelte';
  import { Draft } from './draft.svelte.ts';
  import Wizard from './Wizard.svelte';

  let { workspace, page, part, onunsaved }: DesignerProps = $props();

  let draft = $state.raw<Draft>();
  let error = $state('');

  // The page is drawn again for another workspace, so this is asked once.
  // svelte-ignore state_referenced_locally
  Draft.load(workspace).then(
    (loaded) => (draft = loaded),
    (problem: Error) => (error = problem.message),
  );
  // svelte-ignore state_referenced_locally
  onunsaved(() => !!draft?.dirty);
</script>

{#if error}
  <main class="grid min-h-dvh place-items-center bg-muted/30 p-6">
    <div class="flex w-full max-w-sm flex-col items-center gap-4 rounded-xl border bg-card p-8 text-center shadow-xs">
      <span class="grid size-10 place-items-center rounded-full bg-destructive-soft text-destructive"><Icon name="alert" size={20} /></span>
      <p role="alert" class="text-sm text-destructive">{error}</p>
      <Button variant="outline" href={`#/${workspace}`}>Back to templates</Button>
    </div>
  </main>
{:else if !draft}
  <main class="grid min-h-dvh place-items-center bg-muted/30 p-6">
    <p class="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle class="size-4 animate-spin" aria-hidden="true" /> Opening the design system…</p>
  </main>
{:else if page === 'setup'}
  <Wizard {draft} {part} />
{:else}
  <DesignPage {draft} {part} />
{/if}
