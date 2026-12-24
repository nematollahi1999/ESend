<!-- A typed address, or one of the app's link fields. -->
<script lang="ts">
  import { IMAGE_LINK, LINK, looksLikeToken, type Link } from '@mail/blocks/design/model';

  let {
    value,
    fields,
    label,
    image = false,
    onchange,
  }: {
    value?: Link;
    fields: string[];
    label: string;
    image?: boolean;
    onchange: (value: Link | undefined) => void;
  } = $props();

  let error = $state('');
  const source = $derived(value && 'field' in value ? value.field : '');

  function typed(url: string) {
    error = '';
    if (!url) return onchange(undefined);
    if (!(image ? IMAGE_LINK : LINK).test(url) || looksLikeToken(url)) {
      error = image ? 'An image address starts with https://.' : 'A link starts with https://, mailto: or tel:.';
      return;
    }
    onchange({ url });
  }
</script>

<div class="field">
  <label>
    {label}
    <select
      value={source}
      onchange={(event) => {
        error = '';
        const field = event.currentTarget.value;
        onchange(field ? { field } : undefined);
      }}
    >
      <option value="">A web address</option>
      {#each fields as field (field)}<option value={field}>Field: {field}</option>{/each}
    </select>
  </label>
  {#if !source}
    <label>
      <span class="visually-hidden">{label} address</span>
      <input
        type="url"
        placeholder="https://"
        value={value && 'url' in value ? value.url : ''}
        onchange={(event) => typed(event.currentTarget.value.trim())}
      />
    </label>
  {/if}
  {#if error}<p role="alert" class="error">{error}</p>{/if}
</div>
