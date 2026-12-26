<!-- One value of the design system. What it takes comes from the schema, by way of
     designFields(), so the control cannot disagree with what is accepted. -->
<script lang="ts">
  import { FONTS, type FontName } from '@mail/core/design-system';
  import type { DesignFieldInfo } from '@mail/core/design-fields';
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

  const hex = $derived(typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : '#000000');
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
</script>

<div class={['control', `control-${info.kind}`]} data-path={info.path}>
  {#if info.kind === 'color'}
    <label class="control-label" for={id}>{info.label}</label>
    <span class="color-row">
      <input type="color" aria-label={`${info.label}, colour picker`} value={hex} oninput={(event) => onchange(event.currentTarget.value)} />
      <input {id} class="hex" value={String(value ?? '')} maxlength="7" spellcheck="false" aria-invalid={invalid} aria-describedby={described} onchange={(event) => typedColor(event.currentTarget.value)} />
    </span>
  {:else if info.kind === 'number'}
    <label class="control-label" for={id}>{info.label}</label>
    <input {id} type="number" min={info.min} max={info.max} {step} value={(value as number) ?? ''} aria-invalid={invalid} aria-describedby={described} onchange={(event) => typedNumber(event.currentTarget)} />
  {:else if info.kind === 'choice'}
    <label class="control-label" for={id}>{info.label}</label>
    <select {id} value={String(value)} aria-invalid={invalid} aria-describedby={described} onchange={(event) => onchange(info.options!.find((option) => String(option) === event.currentTarget.value))}>
      {#each info.options! as option (option)}<option value={String(option)}>{CHOICES[String(option)] ?? option}</option>{/each}
    </select>
  {:else if info.kind === 'font'}
    {const stack = $derived((value ?? []) as FontName[])}
    <label class="control-label" for={id}>{info.label}</label>
    <select {id} value={stack[0]} aria-invalid={invalid} aria-describedby={`${id}-fallback`} onchange={(event) => onchange(fontStackFor(event.currentTarget.value as FontName))}>
      {#each fonts as font (font)}<option value={font}>{font}</option>{/each}
    </select>
    <span class="hint" id={`${id}-fallback`}>Where it is missing: {stack.slice(1).join(', ')}</span>
  {:else if info.kind === 'line'}
    <label class="control-label" for={id}>{info.label}</label>
    <input {id} value={String(value ?? '')} placeholder={optional ? 'Automatic' : ''} aria-invalid={invalid} aria-describedby={described} title="A multiple of the text size, such as 1.5, or pixels such as 40px." onchange={(event) => typedLine(event.currentTarget)} />
  {:else}
    <span class="control-label" id={`${id}-shadow`}>{info.label}</span>
    <div role="group" aria-labelledby={`${id}-shadow`} aria-describedby={described}>
      <label class="choice">
        <input type="checkbox" checked={!!shadow} onchange={(event) => onchange(event.currentTarget.checked ? { y: 8, blur: 24, opacity: 0.15 } : 'none')} />
        Show a shadow
      </label>
      {#if shadow}
        <span class="shadow-parts">
          <label>Down<input type="number" min="0" max="60" value={shadow.y} onchange={(event) => setShadow({ y: event.currentTarget.valueAsNumber || 0 })} /></label>
          <label>Blur<input type="number" min="0" max="80" value={shadow.blur} onchange={(event) => setShadow({ blur: event.currentTarget.valueAsNumber || 0 })} /></label>
          <label>Strength %<input type="number" min="0" max="100" value={Math.round(shadow.opacity * 100)} onchange={(event) => setShadow({ opacity: (event.currentTarget.valueAsNumber || 0) / 100 })} /></label>
        </span>
      {/if}
    </div>
  {/if}
  {#if error}<p class="error" id={`${id}-error`} role="alert">{error}</p>{/if}
</div>
