<!-- One picture of the design system: what it shows now, and the ways to change it. -->
<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import Images from '@lucide/svelte/icons/images';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import { PICTURE } from '@mail/core/design-system';
  import { resolveImage, type ImageBases } from '@mail/core/images';
  import Icon from '../Icon.svelte';
  import type { Image } from '../design-api.ts';
  import FieldError from './FieldError.svelte';
  import ImageDialog from './ImageDialog.svelte';
  import { IMAGE_ACCEPT, uploadImage } from './images.ts';

  let {
    workspace,
    bases,
    label,
    value,
    error = '',
    used,
    onchange,
    path,
  }: {
    workspace: string;
    bases: ImageBases;
    /** Says which picture this is, such as "Main logo". */
    label: string;
    value?: string;
    error?: string;
    used?: (ref: string) => boolean;
    /** `image` is given when it came from the library. */
    onchange: (src?: string, image?: Image) => void;
    path: string;
  } = $props();

  const id = $props.id();
  let input: HTMLInputElement;
  let upload = $state<HTMLElement | null>(null);
  let choosing = $state(false);
  let busy = $state(false);
  let failed = $state('');
  const shown = $derived(value && PICTURE.test(value) ? resolveImage(value, bases) : '');
  const typed = $derived(value?.startsWith('asset:') || value?.startsWith('icon:') ? '' : (value ?? ''));

  async function chosen() {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    failed = '';
    busy = true;
    try {
      const image = await uploadImage(workspace, file);
      onchange(image.ref, image);
    } catch (problem) {
      failed = (problem as Error).message;
    } finally {
      busy = false;
    }
  }
</script>

<div class="flex min-w-0 flex-col gap-2" data-path={path} role="group" aria-labelledby={`${id}-label`} aria-describedby={error ? `${id}-error` : undefined}>
  <span class="text-sm font-medium" id={`${id}-label`}>{label}</span>
  <div class="flex flex-wrap items-center gap-3">
    <span class={['picture-box', error && 'border-destructive ring-3 ring-destructive/20']}>
      {#if shown}<img src={shown} alt={`${label} now`} />{:else}<Icon name="image" size={22} />{/if}
    </span>
    <span class="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="sm" bind:ref={upload} disabled={busy} onclick={() => input.click()}>
        {#if busy}<LoaderCircle class="size-3.5 animate-spin" aria-hidden="true" />{:else}<Icon name="upload" size={14} />{/if}
        {busy ? 'Uploading…' : 'Upload'}<span class="sr-only"> {label}</span>
      </Button>
      <Button variant="outline" size="sm" onclick={() => (choosing = true)}><Images class="size-3.5" aria-hidden="true" /> Library<span class="sr-only">: choose {label}</span></Button>
      {#if value}
        <Button variant="ghost" size="sm" class="text-muted-foreground" onclick={() => (onchange(undefined), upload?.focus())}>Remove<span class="sr-only"> {label}</span></Button>
      {/if}
    </span>
    <input bind:this={input} type="file" accept={IMAGE_ACCEPT} hidden onchange={chosen} aria-label={`${label} file`} />
  </div>
  <details>
    <summary class="w-fit cursor-pointer rounded-sm text-xs font-medium text-muted-foreground hover:text-foreground">Use a web address instead</summary>
    <Input type="url" class="mt-2 bg-background" aria-label={`${label} web address`} placeholder="https://" value={typed} onchange={(event) => onchange(event.currentTarget.value.trim() || undefined)} />
  </details>
  {#if failed}<FieldError message={failed} />{/if}
  {#if error}<FieldError id={`${id}-error`} message={error} />{/if}
</div>

{#if choosing}
  <ImageDialog {workspace} {used} onpick={(image) => onchange(image.ref, image)} onclose={() => (choosing = false)} />
{/if}
