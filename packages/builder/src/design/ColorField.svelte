<!-- A colour: the browser's picker beside its six hex digits. -->
<script lang="ts">
  import { Input } from '$lib/components/ui/input/index.js';

  let {
    id,
    label,
    value,
    invalid,
    describedby,
    onpick,
    ontyped,
  }: {
    id: string;
    label: string;
    value: string;
    invalid?: boolean;
    describedby?: string;
    onpick: (hex: string) => void;
    ontyped: (text: string) => void;
  } = $props();

  const hex = $derived(/^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : '#000000');
</script>

<span class="flex min-w-0 items-center gap-2">
  <input type="color" class="color-swatch" aria-label={`${label}, colour picker`} value={hex} oninput={(event) => onpick(event.currentTarget.value)} />
  <Input
    {id}
    class="max-w-40 bg-background font-mono"
    {value}
    maxlength={7}
    spellcheck={false}
    aria-invalid={invalid}
    aria-describedby={describedby}
    onchange={(event) => ontyped(event.currentTarget.value)}
  />
</span>
