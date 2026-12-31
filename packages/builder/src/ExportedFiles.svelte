<!-- The files of an export, each to read, copy or download. -->
<script lang="ts">
  import { Button } from '$lib/components/ui/button/index.js';
  import { Textarea } from '$lib/components/ui/textarea/index.js';
  import Icon from './Icon.svelte';

  /** `prefix` starts the name of a downloaded file. */
  let { files, prefix }: { files: Record<string, string>; prefix: string } = $props();
  let copied = $state('');

  async function copy(file: string) {
    await navigator.clipboard.writeText(files[file]!);
    copied = file;
  }

  function download(file: string) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([files[file]!], { type: 'text/plain' }));
    link.download = `${prefix}-${file}`;
    link.click();
    URL.revokeObjectURL(link.href);
  }
</script>

{#each Object.entries(files) as [file, content] (file)}
  <div class="min-w-0 overflow-hidden rounded-lg border">
    <div class="flex flex-wrap items-center gap-1 border-b bg-muted/50 py-1.5 pr-1.5 pl-3">
      <strong class="mr-auto min-w-0 font-mono text-xs font-semibold wrap-anywhere">{file}</strong>
      <Button variant="ghost" size="sm" onclick={() => copy(file)}><Icon name={copied === file ? 'check' : 'copy'} /> {copied === file ? 'Copied' : 'Copy'}<span class="sr-only"> {file}</span></Button>
      <Button variant="ghost" size="sm" onclick={() => download(file)}><Icon name="download" /> Download<span class="sr-only"> {file}</span></Button>
    </div>
    <Textarea
      readonly
      aria-label={file}
      rows={file === 'email.html' ? 10 : 3}
      value={content}
      class="field-sizing-fixed min-h-0 resize-y rounded-none border-0 font-mono text-xs leading-relaxed shadow-none focus-visible:ring-inset md:text-xs"
    />
  </div>
{/each}
