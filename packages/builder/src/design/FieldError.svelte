<!-- What is wrong with a value, said beside it. -->
<script lang="ts">
  import CircleAlert from '@lucide/svelte/icons/circle-alert';

  let { message, id }: { message: string; id?: string } = $props();
</script>

<p class="flex items-start gap-1.5 text-xs font-medium text-destructive" {id} role="alert">
  <CircleAlert class="mt-px size-3.5 shrink-0" aria-hidden="true" />
  <span class="min-w-0 wrap-anywhere">{message}</span>
</p>
