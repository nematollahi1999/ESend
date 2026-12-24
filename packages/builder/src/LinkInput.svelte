<!-- A typed address, or one of the app's link fields. -->
<script lang="ts">
  import { IMAGE_LINK, LINK, looksLikeToken, type Link } from '@mail/blocks/design/model';
  import { getContext } from 'svelte';
  import type { Editor } from './editor.svelte.ts';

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

  const editor = getContext<Editor>('editor');
  const offered = $derived(editor.offered('url'));

  let error = $state('');
  const source = $derived(value && 'field' in value ? value.field : '');

  /** A field the template has, or one of the app's, which is then declared too. */
  function choose(field: string) {
    error = '';
    if (!field) return onchange(undefined);
    const merge = fields.includes(field) ? undefined : editor.mergeField(field);
    if (!merge) return onchange({ field });
    editor.together(() => editor.declare(merge) && onchange({ field }));
  }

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
      onchange={(event) => choose(event.currentTarget.value)}
    >
      <option value="">A web address</option>
      {#each fields as field (field)}<option value={field}>Field: {field}</option>{/each}
      {#each offered as group (group.name)}
        <optgroup label={group.name}>
          {#each group.fields as field (field.name)}<option value={field.name}>{field.label} ({field.name})</option>{/each}
        </optgroup>
      {/each}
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
