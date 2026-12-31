<!-- A small picture of an email: the email itself, scaled down. It cannot run
     scripts, take the pointer or be reached with the keyboard. -->
<script lang="ts">
  let { src, srcdoc, title }: { src?: string; srcdoc?: string; title: string } = $props();

  const EMAIL_WIDTH = 660;
  let width = $state(0);
</script>

<div class="thumb relative aspect-4/3 overflow-hidden bg-muted" bind:clientWidth={width} aria-hidden="true">
  {#if width && (src || srcdoc)}
    <iframe {title} {src} {srcdoc} class="pointer-events-none absolute top-0 left-0 h-[660px] origin-top-left border-0" sandbox="" loading="lazy" tabindex="-1" scrolling="no" style="width: {EMAIL_WIDTH}px; transform: scale({width / EMAIL_WIDTH})"></iframe>
  {/if}
</div>
