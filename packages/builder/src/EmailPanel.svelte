<!-- What is not a block: the subject line and the rest of the envelope. -->
<script lang="ts">
  import { useHost } from './host.ts';
  import { looksLikeToken, type Design } from '@mail/blocks/design/model';
  import type { Editor } from './editor.svelte.ts';
  import RichInput from './RichInput.svelte';

  let { editor }: { editor: Editor } = $props();
  const host = useHost();

  const set = <K extends keyof Design>(key: K, value: Design[K]) => editor.change({ design: { ...editor.design, [key]: value } }, key);
  let badVersion = $state(false);
</script>

<h2>Email</h2>
<RichInput label="Subject" value={editor.design.subject} onchange={(next) => set('subject', next)} />
<RichInput label="Preview text" value={editor.design.preview} onchange={(next) => set('preview', next)} />
<p class="hint">Inboxes show the preview text next to the subject.</p>
<label>
  Template name in lists
  <input value={editor.design.title} oninput={(event) => !looksLikeToken(event.currentTarget.value) && set('title', event.currentTarget.value)} />
</label>
<!-- Where templates are published, the server numbers the versions. -->
{#if !host.publishDialog}
  <label>
    Version
    <input
      value={editor.design.version}
      onchange={(event) => {
        badVersion = !/^\d+\.\d+\.\d+$/.test(event.currentTarget.value);
        if (!badVersion) set('version', event.currentTarget.value);
      }}
    />
  </label>
  {#if badVersion}<p role="alert" class="error">The version looks like 1.0.0.</p>{/if}
  <p class="hint">Raise the version when you change what apps receive.</p>
{/if}
