<!-- An email that shows every block, drawn with the design system as it is now, saved or not. -->
<script lang="ts">
  import { SPECIMEN, type BlockName } from '@mail/blocks/design/model';
  import { onDestroy, untrack } from 'svelte';
  import { api } from '../api.ts';
  import type { PreviewRequest } from '../design-api.ts';
  import { createQueue } from '../queue.ts';
  import { blockDesign } from './block-design.ts';
  import type { Draft } from './draft.svelte.ts';
  import { latestOnly } from './latest.ts';
  import Segmented from './Segmented.svelte';
  import { previewable, serverProblems } from './values.ts';

  let {
    draft,
    focus,
    class: className = '',
  }: {
    draft: Draft;
    class?: string;
    /** A block style being edited, shown instead of the whole email. */
    focus?: { block: BlockName; name: string };
  } = $props();

  // On a phone, the desktop email would be too small to read.
  let device = $state<'desktop' | 'phone'>(window.innerWidth < 600 ? 'phone' : 'desktop');
  let html = $state.raw('');
  let failed = $state('');
  let waiting = $state(true);
  let frame = $state<HTMLIFrameElement>();
  let loaded = $state(false);
  let height = $state(400);
  let room = $state(0);

  const width = $derived(
    device === 'phone' ? 375 : Math.max(660, (draft.system.spacing.emailWidth || 0) + 2 * (draft.system.spacing.page.x || 0)),
  );
  /** How wide the email really is, which can be more than the screen it is shown for. */
  let content = $state(0);
  // As a phone's email app does, one that does not fit is shown smaller, all of it.
  const shownWidth = $derived(Math.max(width, content));
  const scale = $derived(room ? Math.min(1, room / shownWidth) : 1);

  const body = $derived.by((): PreviewRequest | undefined => {
    const designSystem = previewable(draft.system);
    if (!designSystem) return undefined;
    const wrong = [...draft.problems.keys()];
    const variants = draft.variants.filter((_, i) => !wrong.some((path) => path === `variants.${i}` || path.startsWith(`variants.${i}.`)));
    const shown = focus ? blockDesign(focus.block, focus.name) : SPECIMEN;
    return { name: 'specimen', design: shown.design, sample: shown.sample, designSystem, variants };
  });

  // Its own queue, for asking again when the server is busy with other pictures.
  const queue = createQueue();
  const preview = latestOnly(
    (request: PreviewRequest) => queue(() => api<{ html: string }>('POST', draft.address('/api/render'), request)),
    ({ output, error }) => {
      waiting = false;
      failed = error?.message ?? '';
      if (output) html = output.html;
      // A value the server names is shown beside that value too.
      if (error && serverProblems(error.message).length) draft.refuse(error.message);
    },
  );
  onDestroy(preview.stop);

  // Asked only when the question changes, not when the answer marks a value.
  let asked = '';
  $effect(() => {
    const next = body;
    const question = next && JSON.stringify(next);
    if (!next || question === asked) return;
    asked = question!;
    waiting = true;
    untrack(() => preview.ask(next));
  });

  // The frame's content is replaced in place, which does not flicker.
  $effect(() => {
    const document = loaded ? frame?.contentDocument : undefined;
    if (!html || !document) return;
    const next = new DOMParser().parseFromString(html, 'text/html');
    document.replaceChild(document.adoptNode(next.documentElement), document.documentElement);
    const screen = width;
    const observer = new ResizeObserver(() => {
      // Measured at the width of the screen, so that a fix is noticed too.
      const element = frame!;
      const before = element.style.width;
      element.style.width = `${screen}px`;
      content = document.documentElement.scrollWidth;
      element.style.width = before;
      height = Math.max(200, document.body.scrollHeight);
    });
    observer.observe(document.body);
    return () => observer.disconnect();
  });
</script>

<section class="design-canvas flex min-h-0 min-w-0 flex-col gap-3 p-3 sm:p-4 {className}" aria-label="Preview">
  <header class="flex flex-wrap items-center justify-between gap-2">
    <h2 class="text-sm font-semibold">Preview</h2>
    <Segmented
      label="Preview width"
      class="border bg-card"
      value={device}
      options={[{ value: 'desktop', label: 'Desktop', icon: 'desktop' }, { value: 'phone', label: 'Phone', icon: 'mobile' }]}
      onchange={(next) => (device = next)}
    />
  </header>
  {#if failed}
    <p class="rounded-md bg-destructive-soft px-3 py-2 text-xs text-destructive" role="alert">The preview shows the last version that could be drawn. {failed}</p>
  {:else if !body}
    <p class="rounded-md bg-destructive-soft px-3 py-2 text-xs text-destructive" role="alert">The preview waits until the marked values are right.</p>
  {/if}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex: it is scrolled with the arrow keys -->
  <div class="min-h-0 flex-1 overflow-auto rounded-xl p-px" role="region" aria-label="Email preview, scrolls with the arrow keys" tabindex="0" aria-busy={waiting}>
    <div class="w-full" bind:clientWidth={room}>
      <div class="mx-auto overflow-hidden rounded-xl bg-white shadow-md ring-1 ring-border" style:width={`${shownWidth * scale}px`} style:height={`${height * scale}px`}>
        <!-- The email is to be looked at: its links are not to be clicked or tabbed to. -->
        <iframe
          bind:this={frame}
          title="Design preview"
          class="block origin-top-left border-0"
          sandbox="allow-same-origin"
          inert
          srcdoc="<!doctype html><html><body></body></html>"
          style:width={`${shownWidth}px`}
          style:height={`${height}px`}
          style:transform={`scale(${scale})`}
          onload={() => (loaded = true)}
        ></iframe>
      </div>
    </div>
  </div>
  {#if device === 'phone' && content > width}
    <p class="rounded-md bg-warning-soft px-3 py-2 text-xs text-warning">This email is wider than a phone screen. A narrower logo, or “Logo only”, helps.</p>
  {/if}
  <p class="text-center text-xs text-muted-foreground">This is a browser, not an email client.</p>
</section>
