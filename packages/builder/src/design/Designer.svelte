<!-- The design system of a workspace: loads it once, for the wizard and the page. -->
<script lang="ts">
  import type { DesignerProps } from '../host.ts';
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
  <main class="state page">
    <p role="alert" class="error">{error}</p>
    <a class="button" href={`#/${workspace}`}>Back to templates</a>
  </main>
{:else if !draft}
  <main class="state page"><p>Opening the design system…</p></main>
{:else if page === 'setup'}
  <Wizard {draft} {part} />
{:else}
  <DesignPage {draft} {part} />
{/if}
