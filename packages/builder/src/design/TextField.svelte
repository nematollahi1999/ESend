<!-- A line of words or an address of the brand, with what is wrong under it. -->
<script lang="ts">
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

<div class="control" data-path={path}>
  <label class="control-label" for={id}>{label}</label>
  <input
    {id}
    {type}
    {value}
    {placeholder}
    {maxlength}
    aria-invalid={error ? true : undefined}
    aria-describedby={[hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined}
    oninput={(event) => onchange(event.currentTarget.value)}
  />
  {#if hint}<span class="hint" id={`${id}-hint`}>{hint}</span>{/if}
  {#if error}<p class="error" id={`${id}-error`} role="alert">{error}</p>{/if}
</div>
