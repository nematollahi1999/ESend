<!-- The pictures a workspace has uploaded: add one, take one, delete one. -->
<script lang="ts">
  import { tick } from 'svelte';
  import { api, scoped } from '../api.ts';
  import type { Image, ImagesAnswer } from '../design-api.ts';
  import Icon from '../Icon.svelte';
  import { IMAGE_ACCEPT, uploadImage } from './images.ts';

  let {
    workspace,
    onpick,
    used = () => false,
  }: {
    workspace: string;
    /** When a picture is being chosen. */
    onpick?: (image: Image) => void;
    /** Whether the design system shows this picture. */
    used?: (ref: string) => boolean;
  } = $props();

  let images = $state.raw<Image[]>();
  let error = $state('');
  let busy = $state(false);
  let input: HTMLInputElement;
  let list = $state<HTMLElement>();
  let add = $state<HTMLButtonElement>();

  const size = (bytes: number) => (bytes < 1000 ? `${bytes} B` : `${Math.round(bytes / 1000)} KB`);

  // The library stays with one workspace for as long as it is shown.
  // svelte-ignore state_referenced_locally
  api<ImagesAnswer>('GET', scoped('/api/images', workspace)).then(
    (answer) => (images = answer.images),
    (problem: Error) => ((images = []), (error = problem.message)),
  );

  async function chosen() {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    error = '';
    busy = true;
    try {
      const image = await uploadImage(workspace, file);
      images = [image, ...(images ?? [])];
      onpick?.(image);
    } catch (problem) {
      error = (problem as Error).message;
    } finally {
      busy = false;
    }
  }

  async function remove(image: Image, index: number) {
    const warning = used(image.ref) ? ' The design system shows it, and would show a broken picture.' : ' Emails that show it would show a broken picture.';
    if (!confirm(`Delete the picture ${image.name}?${warning}`)) return;
    error = '';
    try {
      await api('DELETE', scoped(`/api/images/${image.id}`, workspace));
      images = images!.filter((other) => other.id !== image.id);
      await tick();
      // The keyboard stays in the list.
      const next = list?.querySelectorAll<HTMLButtonElement>('[data-delete]');
      (next?.[Math.min(index, next.length - 1)] ?? add)?.focus();
    } catch (problem) {
      error = (problem as Error).message;
    }
  }
</script>

<div class="library">
  <div class="library-head">
    <button type="button" class="primary" bind:this={add} disabled={busy} onclick={() => input.click()}>
      <Icon name="upload" /> {busy ? 'Uploading…' : 'Upload a picture'}
    </button>
    <span class="hint">PNG, JPEG or GIF, up to 2 MB. Email clients do not show SVG.</span>
    <input bind:this={input} type="file" accept={IMAGE_ACCEPT} hidden onchange={chosen} />
  </div>
  {#if error}<p role="alert" class="error">{error}</p>{/if}
  {#if !images}
    <p class="hint" aria-busy="true">Loading pictures…</p>
  {:else if !images.length}
    <p class="empty-note">No pictures yet. Upload your logo to begin.</p>
  {:else}
    <ul class="pictures" aria-label="Pictures" bind:this={list}>
      {#each images as image, i (image.id)}
        <li>
          <span class="picture-box"><img src={image.url} alt="" loading="lazy" /></span>
          <span class="picture-name" title={image.name}>{image.name}</span>
          <span class="hint">{image.width} × {image.height} px, {size(image.bytes)}</span>
          <span class="picture-actions">
            {#if onpick}
              <button type="button" onclick={() => onpick(image)}>Use<span class="visually-hidden"> {image.name}</span></button>
            {/if}
            <button type="button" class="icon-only ghost" data-delete aria-label={`Delete ${image.name}`} title="Delete" onclick={() => remove(image, i)}><Icon name="trash" size={14} /></button>
          </span>
        </li>
      {/each}
    </ul>
  {/if}
</div>
