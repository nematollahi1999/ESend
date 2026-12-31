<!-- The pictures a workspace has uploaded: add one, take one, delete one. -->
<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import { Skeleton } from '$lib/components/ui/skeleton/index.js';
  import Images from '@lucide/svelte/icons/images';
  import ImageUp from '@lucide/svelte/icons/image-up';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import { tick } from 'svelte';
  import { api, scoped } from '../api.ts';
  import type { Image, ImagesAnswer } from '../design-api.ts';
  import Icon from '../Icon.svelte';
  import Empty from './Empty.svelte';
  import FieldError from './FieldError.svelte';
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
  let add = $state<HTMLElement | null>(null);
  /** A file is being held over the library. */
  let over = $state(false);

  const size = (bytes: number) => (bytes < 1000 ? `${bytes} B` : `${Math.round(bytes / 1000)} KB`);

  // The library stays with one workspace for as long as it is shown.
  // svelte-ignore state_referenced_locally
  api<ImagesAnswer>('GET', scoped('/api/images', workspace)).then(
    (answer) => (images = answer.images),
    (problem: Error) => ((images = []), (error = problem.message)),
  );

  function chosen() {
    const file = input.files?.[0];
    input.value = '';
    if (file) void take(file);
  }

  // A file dropped on the library is uploaded like a chosen one.
  function hold(event: DragEvent) {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    over = true;
  }
  function leave(event: DragEvent & { currentTarget: Element }) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) over = false;
  }
  function drop(event: DragEvent) {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    over = false;
    const file = event.dataTransfer.files[0];
    if (file && !busy) void take(file);
  }

  async function take(file: File) {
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

<div class="flex min-w-0 flex-col gap-4" role="group" aria-label="Picture library" ondragenter={hold} ondragover={hold} ondragleave={leave} ondrop={drop}>
  <div class={['flex flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors', over ? 'border-foreground bg-primary/15' : 'bg-card']}>
    <span class={['grid size-10 place-items-center rounded-full', over ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground']} aria-hidden="true">
      <ImageUp class="size-5" />
    </span>
    <p class="text-sm font-medium">{over ? 'Drop to upload' : 'Drag a picture here, or'}</p>
    <Button variant={onpick ? 'default' : 'outline'} bind:ref={add} disabled={busy} onclick={() => input.click()}>
      {#if busy}<LoaderCircle class="animate-spin" aria-hidden="true" />{:else}<Icon name="upload" />{/if}
      {busy ? 'Uploading…' : 'Upload a picture'}
    </Button>
    <p class="text-xs text-balance text-muted-foreground">PNG, JPEG or GIF, up to 2 MB. Email clients do not show SVG.</p>
    <input bind:this={input} type="file" accept={IMAGE_ACCEPT} hidden onchange={chosen} />
  </div>
  {#if error}<FieldError message={error} />{/if}
  {#if !images}
    <div aria-busy="true">
      <p class="sr-only">Loading pictures…</p>
      <div class="grid grid-cols-[repeat(auto-fill,minmax(min(9rem,100%),1fr))] gap-3">
        <Skeleton class="aspect-square rounded-xl" />
        <Skeleton class="aspect-square rounded-xl" />
      </div>
    </div>
  {:else if !images.length}
    <Empty text="No pictures yet. Upload your logo to begin.">
      {#snippet icon()}<Images aria-hidden="true" />{/snippet}
    </Empty>
  {:else}
    <ul class="grid grid-cols-[repeat(auto-fill,minmax(min(9rem,100%),1fr))] gap-3" aria-label="Pictures" bind:this={list}>
      {#each images as image, i (image.id)}
        <li class="flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card shadow-xs">
          <span class="picture-box h-24 w-full rounded-none border-0 border-b"><img src={image.url} alt="" loading="lazy" /></span>
          <!-- Choosing has a row of its own; otherwise deleting stands beside the name. -->
          <span class={['flex min-w-0 flex-1 p-2.5', onpick ? 'flex-col gap-2' : 'items-center gap-1']}>
            <span class="flex min-w-0 flex-1 flex-col gap-0.5">
              <span class="truncate text-sm font-medium" title={image.name}>{image.name}</span>
              <span class="text-xs text-muted-foreground tabular-nums">{image.width} × {image.height} px, {size(image.bytes)}</span>
            </span>
            <span class="flex shrink-0 items-center justify-end gap-2">
              {#if onpick}
                <Button variant="outline" size="sm" class="flex-1" onclick={() => onpick(image)}>Use<span class="sr-only"> {image.name}</span></Button>
              {/if}
              <Button variant="ghost" size="icon-sm" class="text-muted-foreground hover:bg-destructive-soft hover:text-destructive" data-delete aria-label={`Delete ${image.name}`} title="Delete" onclick={() => remove(image, i)}><Icon name="trash" size={14} /></Button>
            </span>
          </span>
        </li>
      {/each}
    </ul>
  {/if}
</div>
