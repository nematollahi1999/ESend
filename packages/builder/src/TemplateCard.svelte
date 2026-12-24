<script lang="ts">
  import Icon from './Icon.svelte';
  import Thumbnail from './Thumbnail.svelte';
  import { ago, type Summary } from './templates.ts';

  let { template }: { template: Summary } = $props();

  const preview = $derived(`/preview?t=${encodeURIComponent(template.name)}`);
</script>

<li class="card">
  <Thumbnail src={`/email?t=${encodeURIComponent(template.name)}`} title={`${template.name} thumbnail`} />
  <div class="card-body">
    <h2 class="card-title">{template.name}</h2>
    <p class={['card-subject', template.subject === null && 'hint']}>{template.subject ?? 'This template cannot be read.'}</p>
    <div class="card-foot">
      <span class={['badge', template.visual ? 'visual' : 'code']}>
        <Icon name={template.visual ? 'pointer' : 'code'} size={12} />
        {template.visual ? 'Visual' : 'Code'}
      </span>
      <span class="hint" title={new Date(template.updated).toLocaleString()}>Changed {ago(template.updated)}</span>
      <!-- The link stretches over the whole card. -->
      <a class="card-link" href={template.visual ? `#/${template.name}` : preview}>
        {template.visual ? 'Edit' : 'Preview'}<span class="visually-hidden"> {template.name}</span>
      </a>
    </div>
  </div>
</li>
