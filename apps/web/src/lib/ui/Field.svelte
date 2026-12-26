<!-- One labelled input of a form, with its hint and what is wrong with it beside it. -->
<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements';

  type Props = HTMLInputAttributes & { label: string; name: string; hint?: string; error?: string | undefined };
  let { label, name, hint, error, ...input }: Props = $props();

  const described = $derived([hint && `${name}-hint`, error && `${name}-error`].filter(Boolean).join(' ') || undefined);
</script>

<div>
  <label for={name}>{label}</label>
  <input {...input} id={name} {name} aria-invalid={error ? 'true' : undefined} aria-describedby={described} />
  {#if hint}<p class="hint" id="{name}-hint">{hint}</p>{/if}
  {#if error}<p class="wrong" id="{name}-error">{error}</p>{/if}
</div>

<style>
  div {
    display: grid;
    gap: 4px;
  }
  label {
    font-size: 13px;
    font-weight: 600;
  }
  input[aria-invalid='true'] {
    border-color: var(--danger);
  }
  .wrong {
    font-size: 13px;
    color: var(--danger);
  }
</style>
