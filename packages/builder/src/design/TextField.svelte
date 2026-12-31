<!-- A line of words or an address of the brand, with what is wrong under it. -->
<script lang="ts">
  import { Input } from '$lib/components/ui/input/index.js';
  import { Label } from '$lib/components/ui/label/index.js';
  import FieldError from './FieldError.svelte';

  let {
    label,
    value = '',
    type = 'text',
    hint = '',
    error = '',
    placeholder = '',
    maxlength,
    onchange,
    path,
  }: {
    label: string;
    value?: string;
    type?: 'text' | 'url';
    hint?: string;
    error?: string;
    placeholder?: string;
    maxlength?: number;
    onchange: (value: string) => void;
    /** The value of the design system, so that a problem with it can be gone to. */
    path: string;
  } = $props();

  const id = $props.id();
</script>

<div class="flex min-w-0 flex-col gap-1.5" data-path={path}>
  <Label class="leading-snug" for={id}>{label}</Label>
  <Input
    {id}
    {type}
    {value}
    {placeholder}
    {maxlength}
    class="bg-background"
    aria-invalid={error ? true : undefined}
    aria-describedby={[hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined}
    oninput={(event) => onchange(event.currentTarget.value)}
  />
  {#if hint}<span class="text-xs text-muted-foreground" id={`${id}-hint`}>{hint}</span>{/if}
  {#if error}<FieldError id={`${id}-error`} message={error} />{/if}
</div>
