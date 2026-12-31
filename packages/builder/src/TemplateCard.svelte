<script lang="ts">
  import { Badge } from '$lib/components/ui/badge/index.js';
  import { scoped } from './api.ts';
  import { useHost } from './host.ts';
  import Icon from './Icon.svelte';
  import Thumbnail from './Thumbnail.svelte';
  import { ago, type Summary } from './templates.ts';

  let { template, workspace }: { template: Summary; workspace: string } = $props();

  const host = useHost();
  // Only a template written in code is opened here, and only the command line has those.
  const preview = $derived(scoped(`/preview?t=${encodeURIComponent(template.name)}`, workspace));
  const src = $derived('src' in host.thumbnail ? host.thumbnail.src(template.name, workspace) : undefined);
  let srcdoc = $state.raw<string>();

  /** A picture that has to be drawn is drawn when it is first about to be seen. */
  function seen(card: Element) {
    const picture = host.thumbnail;
    if (!('html' in picture)) return;
    const watch = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      watch.disconnect();
      // Without a picture the card still works.
      picture.html(template.name, workspace).then((html) => (srcdoc = html), () => {});
    });
    watch.observe(card);
    return () => watch.disconnect();
  }
</script>

<li
  class="card group relative flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card shadow-xs transition-[box-shadow,border-color,translate] duration-200 hover:-translate-y-0.5 hover:border-ring/60 hover:shadow-lg has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/40"
  {@attach seen}
>
  <!-- The email sits on the card like a sheet of paper, cut off at its foot. -->
  <div class="border-b bg-muted/60 px-4 pt-4">
    <div class="overflow-hidden rounded-t-lg border border-b-0 bg-background shadow-sm">
      <Thumbnail {src} {srcdoc} title={`${template.name} thumbnail`} />
    </div>
  </div>
  <div class="card-body flex flex-col gap-1 p-4">
    <h2 class="truncate text-[15px] font-semibold tracking-tight">{template.name}</h2>
    <p class={['truncate text-sm text-muted-foreground', template.subject === null && 'italic']}>{template.subject ?? 'This template cannot be read.'}</p>
    <div class="mt-3 flex items-center gap-2">
      {#if host.codeTemplates}
        <Badge variant="secondary">
          <Icon name={template.visual ? 'pointer' : 'code'} size={12} />
          {template.visual ? 'Visual' : 'Code'}
        </Badge>
      {/if}
      {#if template.shared}<Badge variant="outline" title="In templates/. A change shows in every workspace that uses it.">Shared</Badge>{/if}
      <span class="truncate text-xs text-muted-foreground" title={new Date(template.updated).toLocaleString()}>Changed {ago(template.updated)}</span>
      <!-- The link stretches over the whole card. -->
      <a class="ml-auto shrink-0 text-sm font-semibold text-link outline-none after:absolute after:inset-0 group-hover:underline" href={template.visual ? `#/${workspace}/${template.name}` : preview}>
        {template.visual ? 'Edit' : 'Preview'}<span class="sr-only">{' '}{template.name}</span>
      </a>
    </div>
  </div>
</li>
