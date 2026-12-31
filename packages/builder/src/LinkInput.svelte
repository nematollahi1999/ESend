<!-- An address: typed in full, or one link field, shown as a tag. -->
<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import { Input } from '$lib/components/ui/input/index.js';
  import { IMAGE_LINK, LINK, looksLikeToken, type Link } from '@mail/blocks/design/model';
  import { resolveImage } from '@mail/core/images';
  import { getContext, tick } from 'svelte';
  import ImageDialog from './design/ImageDialog.svelte';
  import type { Editor } from './editor.svelte.ts';
  import FieldPicker from './FieldPicker.svelte';
  import { useHost } from './host.ts';
  import Icon from './Icon.svelte';

  let {
    value,
    label,
    image = false,
    bare = false,
    onchange,
  }: { value?: Link; label: string; image?: boolean; bare?: boolean; onchange: (value?: Link) => void } = $props();

  let error = $state('');
  let input = $state<HTMLInputElement | null>(null);
  const field = $derived(value && 'field' in value ? value.field : '');
  const editor = getContext<Editor>('editor');
  // Only where there is a library of pictures, which the command line has none of.
  const host = useHost();
  const library = $derived(image && host.designer ? editor?.brand : undefined);
  const uploaded = $derived(value && 'url' in value && value.url.startsWith('asset:') ? value.url : '');
  let choosing = $state(false);
  let choose = $state<HTMLButtonElement | HTMLAnchorElement | null>(null);

  function typed(url: string) {
    error = '';
    if (!url) return onchange(undefined);
    if (!(image ? IMAGE_LINK : LINK).test(url) || looksLikeToken(url)) {
      error = image ? 'An image address starts with https://.' : 'A link starts with https://, mailto: or tel:.';
      return;
    }
    onchange({ url });
  }

  async function removePicture() {
    onchange(undefined);
    await tick();
    choose?.focus();
  }

  async function remove() {
    onchange(undefined);
    await tick();
    input?.focus();
  }
</script>

<div class="field grid min-w-0 gap-2">
  {#if !bare}<span class="text-sm leading-snug font-medium" aria-hidden="true">{label}</span>{/if}
  <div class="relative min-w-0">
    {#if uploaded}
      <div class="rich flex items-center gap-2 pr-10">
        <span class="block h-6 w-8 shrink-0 overflow-hidden rounded-sm border bg-muted">
          {#if library}<img class="size-full object-contain" src={resolveImage(uploaded, library.imageBases)} alt="" />{/if}
        </span>
        <span class="min-w-0 flex-1 text-xs text-muted-foreground">A picture from the library</span>
        <Button variant="ghost" size="icon-xs" class="shrink-0 text-muted-foreground" aria-label={`Remove the picture from ${label}`} onclick={removePicture}>
          <Icon name="close" />
        </Button>
      </div>
    {:else if field}
      <div class="rich flex items-center gap-1 pr-10">
        <span class="chip">{field}</span>
        <Button variant="ghost" size="icon-xs" class="text-muted-foreground" aria-label={`Remove ${field} from ${label}`} onclick={remove}>
          <Icon name="close" />
        </Button>
      </div>
    {:else}
      <Input
        bind:ref={input}
        type="url"
        class="pr-10"
        aria-label={`${label} address`}
        placeholder="https://"
        value={value && 'url' in value ? value.url : ''}
        onchange={(event) => typed(event.currentTarget.value.trim())}
      />
    {/if}
    <FieldPicker {label} types={['url']} onpick={(name) => ((error = ''), onchange({ field: name }))} />
  </div>
  {#if library}
    <Button variant="outline" size="sm" class="justify-self-start" bind:ref={choose} onclick={() => (choosing = true)}>
      <Icon name="image" /> Choose from library
    </Button>
  {/if}
  {#if error}<p role="alert" class="text-xs text-destructive">{error}</p>{/if}
</div>

{#if choosing && editor}
  <ImageDialog workspace={editor.workspace} onpick={(picture) => ((error = ''), onchange({ url: picture.ref }))} onclose={() => (choosing = false)} />
{/if}
