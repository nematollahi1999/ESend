<!-- Choosing a picture, from the library or from this computer. -->
<script lang="ts">
  import type { Image } from '../design-api.ts';
  import ImageLibrary from './ImageLibrary.svelte';

  let {
    workspace,
    used,
    onpick,
    onclose,
  }: { workspace: string; used?: (ref: string) => boolean; onpick: (image: Image) => void; onclose: () => void } = $props();

  let dialog: HTMLDialogElement;
  function open(element: HTMLDialogElement) {
    dialog = element;
    element.showModal();
  }
</script>

<dialog {@attach open} {onclose} class="modal wide" aria-labelledby="pictures-title">
  <header class="modal-head">
    <h2 id="pictures-title">Choose a picture</h2>
  </header>
  <ImageLibrary {workspace} {used} onpick={(image) => (onpick(image), dialog.close())} />
  <footer class="modal-foot">
    <button type="button" onclick={() => dialog.close()}>Cancel</button>
  </footer>
</dialog>
