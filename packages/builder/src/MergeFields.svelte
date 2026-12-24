<!-- The data the workspace's app can send. A click puts a field where the cursor is,
     and declares it in the template under the name the app uses. -->
<script lang="ts">
  import type { Editor } from './editor.svelte.ts';

  let { editor }: { editor: Editor } = $props();

  let query = $state('');
  const wanted = $derived(query.trim().toLowerCase());
  const groups = $derived(
    editor.mergeFields
      .map((group) => ({ name: group.name, fields: group.fields.filter((f) => `${f.name}\n${f.label}`.toLowerCase().includes(wanted)) }))
      .filter((group) => group.fields.length),
  );
  const unconfirmed = $derived(editor.mergeFields.some((group) => group.fields.some((f) => f.unconfirmed)));
</script>

<h2>Merge fields</h2>
{#if !editor.mergeFields.length}
  <p class="hint">This workspace offers none. List what its app sends under mergeFields in workspace.ts.</p>
{:else}
  <p class="hint">Click a text, then a field. The app puts its own value there.</p>
  <input type="search" bind:value={query} aria-label="Search merge fields" placeholder="Search, such as due date" />
  <p class="hint merge-note" aria-live="polite">{editor.note}</p>
  {#each groups as group (group.name)}
    <details open={!!wanted}>
      <summary>{group.name} <span class="count">{group.fields.length}</span></summary>
      <ul>
        {#each group.fields as field (field.name)}
          <li>
            <!-- The mouse must not take the cursor out of the text it is in. -->
            <button
              type="button"
              title={[field.source, field.note].filter(Boolean).join('. ')}
              onmousedown={(event) => event.preventDefault()}
              onclick={() => editor.useMerge(field)}
            >
              <span class="merge-label">{field.label}</span>
              <code>{field.name}</code>
              {#if field.type !== 'text'}<span class="badge">{field.type === 'url' ? 'Link' : field.type === 'list' ? 'List' : 'True/false'}</span>{/if}
              {#if field.unconfirmed}<span class="unsure" aria-hidden="true">?</span><span class="visually-hidden">not confirmed</span>{/if}
            </button>
          </li>
        {/each}
      </ul>
    </details>
  {:else}
    <p class="hint">No field matches “{query}”.</p>
  {/each}
  {#if unconfirmed}<p class="hint"><span class="unsure" aria-hidden="true">?</span> Not confirmed: check it in your app before you send.</p>{/if}
{/if}
