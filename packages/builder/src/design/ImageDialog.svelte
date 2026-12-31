<!-- Choosing a picture, from the library or from this computer. -->
<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import * as Dialog from '$lib/components/ui/dialog/index.js';
  import type { Image } from '../design-api.ts';
  import ImageLibrary from './ImageLibrary.svelte';

  let {
    workspace,
    used,
    onpick,
    onclose,
  }: { workspace: string; used?: (ref: string) => boolean; onpick: (image: Image) => void; onclose: () => void } = $props();

  let open = $state(true);
  // Where the keyboard goes back to when the dialog is closed.
  const opener = document.activeElement as HTMLElement | null;
</script>

<Dialog.Root bind:open onOpenChangeComplete={(shown) => !shown && onclose()}>
  <Dialog.Content
    class="max-h-[90dvh] grid-cols-[minmax(0,1fr)] gap-4 overflow-y-auto sm:max-w-3xl"
    onCloseAutoFocus={(event) => {
      event.preventDefault();
      opener?.focus();
    }}
  >
    <Dialog.Header>
      <Dialog.Title class="text-lg font-bold">Choose a picture</Dialog.Title>
      <Dialog.Description>From this workspace’s library, or from this computer.</Dialog.Description>
    </Dialog.Header>
    <ImageLibrary {workspace} {used} onpick={(image) => (onpick(image), (open = false))} />
    <Dialog.Footer class="sticky -bottom-6 -mx-6 -mb-6 border-t bg-popover px-6 py-4">
      <Button variant="outline" onclick={() => (open = false)}>Cancel</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
