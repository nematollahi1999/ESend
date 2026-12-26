<!-- An address: typed in full, or one link field, shown as a tag. -->
<script lang="ts">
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
  let input = $state<HTMLInputElement>();
  const field = $derived(value && 'field' in value ? value.field : '');
  const editor = getContext<Editor>('editor');
  // Only where there is a library of pictures, which the command line has none of.
  const host = useHost();
  const library = $derived(image && host.designer ? editor?.brand : undefined);
  const uploaded = $derived(value && 'url' in value && value.url.startsWith('asset:') ? value.url : '');
  let choosing = $state(false);
  let choose = $state<HTMLButtonElement>();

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

<div class="field">
  {#if !bare}<span class="label" aria-hidden="true">{label}</span>{/if}
  <div class="field-box">
    {#if uploaded}
      <div class="rich asset">
        <span class="picture-box small">{#if library}<img src={resolveImage(uploaded, library.imageBases)} alt="" />{/if}</span>
        <span class="hint">A picture from the library</span>
        <button type="button" class="remove" aria-label={`Remove the picture from ${label}`} onclick={removePicture}>×</button>
      </div>
    {:else if field}
      <div class="rich">
        <span class="chip">{field}</span>
        <button type="button" class="remove" aria-label={`Remove ${field} from ${label}`} onclick={remove}>×</button>
      </div>
    {:else}
      <input
        bind:this={input}
        type="url"
        aria-label={`${label} address`}
        placeholder="https://"
        value={value && 'url' in value ? value.url : ''}
        onchange={(event) => typed(event.currentTarget.value.trim())}
      />
    {/if}
    <FieldPicker {label} types={['url']} onpick={(name) => ((error = ''), onchange({ field: name }))} />
  </div>
  {#if library}
    <button type="button" class="pick-picture" bind:this={choose} onclick={() => (choosing = true)}><Icon name="image" size={14} /> Choose from library</button>
  {/if}
  {#if error}<p role="alert" class="error">{error}</p>{/if}
</div>

{#if choosing && editor}
  <ImageDialog workspace={editor.workspace} onpick={(picture) => ((error = ''), onchange({ url: picture.ref }))} onclose={() => (choosing = false)} />
{/if}
