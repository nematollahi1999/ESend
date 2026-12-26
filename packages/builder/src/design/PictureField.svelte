<!-- One picture of the design system: what it shows now, and the ways to change it. -->
<script lang="ts">
  import { PICTURE } from '@mail/core/design-system';
  import { resolveImage, type ImageBases } from '@mail/core/images';
  import Icon from '../Icon.svelte';
  import type { Image } from '../design-api.ts';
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
  let upload: HTMLButtonElement;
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

<div class="picture-field" data-path={path} role="group" aria-labelledby={`${id}-label`} aria-describedby={error ? `${id}-error` : undefined}>
  <span class="control-label" id={`${id}-label`}>{label}</span>
  <div class="picture-row">
    <span class="picture-box">
      {#if shown}<img src={shown} alt={`${label} now`} />{:else}<Icon name="image" size={22} />{/if}
    </span>
    <span class="picture-buttons">
      <button type="button" bind:this={upload} disabled={busy} onclick={() => input.click()}>
        <Icon name="upload" size={14} /> {busy ? 'Uploading…' : 'Upload'}<span class="visually-hidden"> {label}</span>
      </button>
      <button type="button" onclick={() => (choosing = true)}>Library<span class="visually-hidden">: choose {label}</span></button>
      {#if value}
        <button type="button" class="ghost" onclick={() => (onchange(undefined), upload.focus())}>Remove<span class="visually-hidden"> {label}</span></button>
      {/if}
    </span>
    <input bind:this={input} type="file" accept={IMAGE_ACCEPT} hidden onchange={chosen} aria-label={`${label} file`} />
  </div>
  <details class="more">
    <summary>Use a web address instead</summary>
    <input type="url" aria-label={`${label} web address`} placeholder="https://" value={typed} onchange={(event) => onchange(event.currentTarget.value.trim() || undefined)} />
  </details>
  {#if failed}<p role="alert" class="error">{failed}</p>{/if}
  {#if error}<p class="error" id={`${id}-error`} role="alert">{error}</p>{/if}
</div>

{#if choosing}
  <ImageDialog {workspace} {used} onpick={(image) => onchange(image.ref, image)} onclose={() => (choosing = false)} />
{/if}
