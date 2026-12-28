<!-- The files of an export, each to read, copy or download. -->
<script lang="ts">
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
  <div class="export-file">
    <div class="export-head">
      <strong>{file}</strong>
      <button type="button" onclick={() => copy(file)}><Icon name={copied === file ? 'check' : 'copy'} size={14} /> {copied === file ? 'Copied' : 'Copy'}<span class="visually-hidden"> {file}</span></button>
      <button type="button" onclick={() => download(file)}><Icon name="download" size={14} /> Download<span class="visually-hidden"> {file}</span></button>
    </div>
    <textarea readonly aria-label={file} rows={file === 'email.html' ? 10 : 3} value={content}></textarea>
  </div>
{/each}
