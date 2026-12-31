<!-- One value of the design system. What it takes comes from the schema, by way of
     designFields(), so the control cannot disagree with what is accepted. -->
<script lang="ts">
  import { Input } from '$lib/components/ui/input/index.js';
  import { Label } from '$lib/components/ui/label/index.js';
  import * as NativeSelect from '$lib/components/ui/native-select/index.js';
  import { FONTS, type FontName } from '@mail/core/design-system';
  import type { DesignFieldInfo } from '@mail/core/design-fields';
  import ColorField from './ColorField.svelte';
  import FieldError from './FieldError.svelte';
  import { fontStackFor } from './values.ts';

  let {
    info,
    value,
    error = '',
    onchange,
  }: { info: DesignFieldInfo; value: unknown; error?: string; onchange: (value: unknown) => void } = $props();

  const id = $props.id();
  const described = $derived(error ? `${id}-error` : undefined);
  const invalid = $derived(error ? true : undefined);

  const CHOICES: Record<string, string> = {
    solid: 'Solid',
    dashed: 'Dashed',
    icons: 'Pictures',
    filled: 'Filled buttons',
    outline: 'Outlined buttons',
    '400': 'Regular (400)',
    '500': 'Medium (500)',
    '600': 'Semibold (600)',
    '700': 'Bold (700)',
    '800': 'Extra bold (800)',
  };
  const fonts = (Object.keys(FONTS) as FontName[]).filter((name) => !['sans-serif', 'serif', 'monospace'].includes(name));

  const typedColor = (raw: string) => {
    const text = raw.trim();
    onchange(/^[0-9a-f]{6}$/i.test(text) ? `#${text}` : text);
  };

  const step = $derived(/tracking/i.test(info.path) ? 0.1 : 1);
  function typedNumber(input: HTMLInputElement) {
    // An emptied box keeps the value it had.
    if (input.value === '') input.value = String(value ?? '');
    else onchange(Number(input.value));
  }

  // A heading's line height may be left out.
  const optional = $derived(/^type\.h\d\.line$/.test(info.path));
  function typedLine(input: HTMLInputElement) {
    const text = input.value.trim().toLowerCase();
    if (!text) {
      if (optional) onchange(undefined);
      else input.value = String(value ?? '');
    } else onchange(Number.isNaN(Number(text)) ? text : Number(text));
  }

  type Shadow = { y: number; blur: number; opacity: number };
  const shadow = $derived(typeof value === 'object' && value !== null ? (value as Shadow) : undefined);
  const setShadow = (change: Partial<Shadow>) => onchange({ ...shadow!, ...change });

  const LABEL = 'control-label leading-snug';
</script>

<div class={['control flex min-w-0 flex-col gap-1.5', `control-${info.kind}`, info.kind === 'shadow' && 'col-span-full']} data-path={info.path}>
  {#if info.kind === 'color'}
    <Label class={LABEL} for={id}>{info.label}</Label>
    <ColorField {id} label={info.label} value={String(value ?? '')} {invalid} describedby={described} onpick={onchange} ontyped={typedColor} />
  {:else if info.kind === 'number'}
    <Label class={LABEL} for={id}>{info.label}</Label>
    <Input {id} type="number" min={info.min} max={info.max} {step} class="bg-background tabular-nums" value={(value as number) ?? ''} aria-invalid={invalid} aria-describedby={described} onchange={(event) => typedNumber(event.currentTarget)} />
  {:else if info.kind === 'choice'}
    <Label class={LABEL} for={id}>{info.label}</Label>
    <NativeSelect.Root {id} class="w-full" value={String(value)} aria-invalid={invalid} aria-describedby={described} onchange={(event) => onchange(info.options!.find((option) => String(option) === event.currentTarget.value))}>
      {#each info.options! as option (option)}<NativeSelect.Option value={String(option)}>{CHOICES[String(option)] ?? option}</NativeSelect.Option>{/each}
    </NativeSelect.Root>
  {:else if info.kind === 'font'}
    {const stack = $derived((value ?? []) as FontName[])}
    <Label class={LABEL} for={id}>{info.label}</Label>
    <NativeSelect.Root {id} class="w-full" value={stack[0]} aria-invalid={invalid} aria-describedby={`${id}-fallback`} onchange={(event) => onchange(fontStackFor(event.currentTarget.value as FontName))}>
      {#each fonts as font (font)}<NativeSelect.Option value={font}>{font}</NativeSelect.Option>{/each}
    </NativeSelect.Root>
    <span class="text-xs text-muted-foreground" id={`${id}-fallback`}>Where it is missing: {stack.slice(1).join(', ')}</span>
  {:else if info.kind === 'line'}
    <Label class={LABEL} for={id}>{info.label}</Label>
    <Input {id} class="bg-background" value={String(value ?? '')} placeholder={optional ? 'Automatic' : ''} aria-invalid={invalid} aria-describedby={described} title="A multiple of the text size, such as 1.5, or pixels such as 40px." onchange={(event) => typedLine(event.currentTarget)} />
  {:else}
    <span class={[LABEL, 'text-sm font-medium']} id={`${id}-shadow`}>{info.label}</span>
    <div class="flex flex-col gap-3" role="group" aria-labelledby={`${id}-shadow`} aria-describedby={described}>
      <label class="flex w-fit items-center gap-2 text-sm">
        <input type="checkbox" class="size-4 accent-foreground" checked={!!shadow} onchange={(event) => onchange(event.currentTarget.checked ? { y: 8, blur: 24, opacity: 0.15 } : 'none')} />
        Show a shadow
      </label>
      {#if shadow}
        <span class="grid grid-cols-3 gap-2">
          <label class="flex min-w-0 flex-col gap-1 text-xs font-medium">Down<Input type="number" min="0" max="60" class="bg-background" value={shadow.y} onchange={(event) => setShadow({ y: event.currentTarget.valueAsNumber || 0 })} /></label>
          <label class="flex min-w-0 flex-col gap-1 text-xs font-medium">Blur<Input type="number" min="0" max="80" class="bg-background" value={shadow.blur} onchange={(event) => setShadow({ blur: event.currentTarget.valueAsNumber || 0 })} /></label>
          <label class="flex min-w-0 flex-col gap-1 text-xs font-medium">Strength %<Input type="number" min="0" max="100" class="bg-background" value={Math.round(shadow.opacity * 100)} onchange={(event) => setShadow({ opacity: (event.currentTarget.valueAsNumber || 0) / 100 })} /></label>
        </span>
      {/if}
    </div>
  {/if}
  {#if error}<FieldError id={`${id}-error`} message={error} />{/if}
</div>
