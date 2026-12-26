<script lang="ts">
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

<li class="card" {@attach seen}>
  <Thumbnail {src} {srcdoc} title={`${template.name} thumbnail`} />
  <div class="card-body">
    <h2 class="card-title">{template.name}</h2>
    <p class={['card-subject', template.subject === null && 'hint']}>{template.subject ?? 'This template cannot be read.'}</p>
    <div class="card-foot">
      {#if host.codeTemplates}
        <span class={['badge', template.visual ? 'visual' : 'code']}>
          <Icon name={template.visual ? 'pointer' : 'code'} size={12} />
          {template.visual ? 'Visual' : 'Code'}
        </span>
      {/if}
      {#if template.shared}<span class="badge" title="In templates/. A change shows in every workspace that uses it.">Shared</span>{/if}
      <span class="hint" title={new Date(template.updated).toLocaleString()}>Changed {ago(template.updated)}</span>
      <!-- The link stretches over the whole card. -->
      <a class="card-link" href={template.visual ? `#/${workspace}/${template.name}` : preview}>
        {template.visual ? 'Edit' : 'Preview'}<span class="visually-hidden"> {template.name}</span>
      </a>
    </div>
  </div>
</li>
