<!-- What is not a block: the subject line and the rest of the envelope. -->
<script lang="ts">
  import { Input } from '$lib/components/ui/input/index.js';
  import { Label } from '$lib/components/ui/label/index.js';
  import { useHost } from './host.ts';
  import { looksLikeToken, type Design } from '@mail/blocks/design/model';
  import type { Editor } from './editor.svelte.ts';
  import RichInput from './RichInput.svelte';

  let { editor }: { editor: Editor } = $props();
  const host = useHost();
  const uid = $props.id();

  const set = <K extends keyof Design>(key: K, value: Design[K]) => editor.change({ design: { ...editor.design, [key]: value } }, key);
  let badVersion = $state(false);
</script>

<div class="grid grid-cols-[minmax(0,1fr)] gap-4 p-4">
  <h2 class="text-sm font-semibold">Email</h2>
  <RichInput label="Subject" value={editor.design.subject} onchange={(next) => set('subject', next)} />
  <div class="grid gap-2">
    <RichInput label="Preview text" value={editor.design.preview} onchange={(next) => set('preview', next)} />
    <p class="text-xs text-muted-foreground">Inboxes show the preview text next to the subject.</p>
  </div>
  <div class="grid gap-2">
    <Label for={`${uid}-title`}>Template name in lists</Label>
    <Input id={`${uid}-title`} value={editor.design.title} oninput={(event) => !looksLikeToken(event.currentTarget.value) && set('title', event.currentTarget.value)} />
  </div>
  <!-- Where templates are published, the server numbers the versions. -->
  {#if !host.publishDialog}
    <div class="grid gap-2">
      <Label for={`${uid}-version`}>Version</Label>
      <Input
        id={`${uid}-version`}
        value={editor.design.version}
        onchange={(event) => {
          badVersion = !/^\d+\.\d+\.\d+$/.test(event.currentTarget.value);
          if (!badVersion) set('version', event.currentTarget.value);
        }}
      />
      {#if badVersion}<p role="alert" class="text-xs text-destructive">The version looks like 1.0.0.</p>{/if}
      <p class="text-xs text-muted-foreground">Raise the version when you change what apps receive.</p>
    </div>
  {/if}
</div>
