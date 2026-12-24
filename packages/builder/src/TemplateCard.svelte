<script lang="ts">
  import { scoped } from './api.ts';
  import Icon from './Icon.svelte';
  import Thumbnail from './Thumbnail.svelte';
  import { ago, type Summary } from './templates.ts';

  let { template, workspace }: { template: Summary; workspace: string } = $props();

  const preview = $derived(scoped(`/preview?t=${encodeURIComponent(template.name)}`, workspace));
</script>

<li class="card">
  <Thumbnail src={scoped(`/email?t=${encodeURIComponent(template.name)}`, workspace)} title={`${template.name} thumbnail`} />
  <div class="card-body">
    <h2 class="card-title">{template.name}</h2>
    <p class={['card-subject', template.subject === null && 'hint']}>{template.subject ?? 'This template cannot be read.'}</p>
    <div class="card-foot">
      <span class={['badge', template.visual ? 'visual' : 'code']}>
        <Icon name={template.visual ? 'pointer' : 'code'} size={12} />
        {template.visual ? 'Visual' : 'Code'}
      </span>
      {#if template.shared}<span class="badge" title="In templates/. A change shows in every workspace that uses it.">Shared</span>{/if}
      <span class="hint" title={new Date(template.updated).toLocaleString()}>Changed {ago(template.updated)}</span>
      <!-- The link stretches over the whole card. -->
      <a class="card-link" href={template.visual ? `#/${workspace}/${template.name}` : preview}>
        {template.visual ? 'Edit' : 'Preview'}<span class="visually-hidden"> {template.name}</span>
      </a>
    </div>
  </div>
</li>
