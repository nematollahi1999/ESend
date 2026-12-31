<!-- Whether what is on the screen is what is stored. -->
<script lang="ts">
  import type { Draft } from './draft.svelte.ts';

  let { draft }: { draft: Draft } = $props();
</script>

<span
  class={[
    'inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap',
    draft.saving ? 'bg-muted text-muted-foreground' : draft.dirty ? 'bg-warning-soft text-warning' : 'bg-success-soft text-success',
  ]}
  role="status"><span class="size-1.5 rounded-full bg-current" aria-hidden="true"></span>{draft.saving ? 'Saving…' : draft.dirty ? 'Unsaved changes' : 'Saved'}</span>
