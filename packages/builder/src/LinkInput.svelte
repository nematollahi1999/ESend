<!-- An address: typed in full, or one link field, shown as a tag. -->
<script lang="ts">
  import { IMAGE_LINK, LINK, looksLikeToken, type Link } from '@mail/blocks/design/model';
  import { tick } from 'svelte';
  import FieldPicker from './FieldPicker.svelte';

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

  function typed(url: string) {
    error = '';
    if (!url) return onchange(undefined);
    if (!(image ? IMAGE_LINK : LINK).test(url) || looksLikeToken(url)) {
      error = image ? 'An image address starts with https://.' : 'A link starts with https://, mailto: or tel:.';
      return;
    }
    onchange({ url });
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
    {#if field}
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
  {#if error}<p role="alert" class="error">{error}</p>{/if}
</div>
