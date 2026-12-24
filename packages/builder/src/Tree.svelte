<!-- Every block, as a list. This is how the email is arranged without a mouse. -->
<script lang="ts">
  import { tick } from 'svelte';
  import { BLOCKS, HOLDS_BLOCKS, joinPath, spotOf, type Branch, type Node, type Segment } from '@mail/blocks/design/model';
  import { where, type Where } from './drop.ts';
  import type { Editor } from './editor.svelte.ts';
  import Icon from './Icon.svelte';

  let { editor }: { editor: Editor } = $props();

  let list: HTMLElement;
  let over = $state<{ path: string; position: Where }>();

  const name = (node: Node) => BLOCKS[node.block].label;
  const written = (pieces: Segment[] = []) => pieces.map((p) => ('text' in p ? p.text : `{${p.field}}`)).join('');
  const hint = ({ block, props = {} }: Node) => {
    const value = written(props.text ?? props.label) || props.title || props.field || props.items || props.alt || '';
    return block === 'Column' ? '' : value;
  };

  /** The buttons are drawn again after a move, so the keyboard's place is put back. */
  async function keep(action: string) {
    await tick();
    const row = list.querySelector(`[data-row="${editor.selected}"]`);
    const wanted = row?.querySelector<HTMLButtonElement>(`[data-action="${action}"]`);
    (wanted && !wanted.disabled ? wanted : row?.querySelector<HTMLButtonElement>('.name'))?.focus();
  }

  const move = (path: string, by: -1 | 1, action: 'up' | 'down' | 'name') => {
    editor.shift(path, by);
    void keep(action);
  };
  const remove = (path: string) => {
    editor.remove(path);
    list.querySelector<HTMLButtonElement>('.name')?.focus();
  };

  function keys(event: KeyboardEvent, path: string, block: Node['block']) {
    if (block === 'Column') return;
    if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault();
      move(path, event.key === 'ArrowUp' ? -1 : 1, 'name');
    } else if (event.key === 'Delete') {
      event.preventDefault();
      remove(path);
    }
  }

  function position(event: DragEvent, path: string): Where | undefined {
    const node = editor.draggedNode();
    if (!node) return undefined;
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    return where(editor.design.root, path, node, event.clientY, box.top, box.height);
  }

  function dragover(event: DragEvent, path: string) {
    const at = position(event, path);
    if (!at || !editor.spotFor(path, at)) return (over = undefined);
    event.preventDefault();
    over = { path, position: at };
  }

  function drop(event: DragEvent, path: string) {
    event.preventDefault();
    const at = position(event, path);
    over = undefined;
    if (at) editor.drop(path, at);
  }
</script>

{#snippet branch(node: Node, path: string, which: Branch)}
  <ul>
    {#each node[which] ?? [] as child, i (i)}
      {@render item(child, joinPath(path, which, i), node[which]!.length)}
    {:else}
      <!-- An empty part is a target too: the only way into an empty "otherwise". -->
      <li>
        <button
          type="button"
          class={['empty', over?.path === `${path} ${which}` && 'drop-inside']}
          aria-current={editor.selected === path && editor.branch === which && path ? 'true' : undefined}
          onclick={() => editor.select(path, which)}
          ondragover={(event) => {
            if (!editor.canDropInto(path)) return;
            event.preventDefault();
            over = { path: `${path} ${which}`, position: 'inside' };
          }}
          ondragleave={() => (over = undefined)}
          ondrop={(event) => {
            event.preventDefault();
            over = undefined;
            editor.dropInto(path, which);
          }}
        >
          Empty<span class="visually-hidden">
            {node.block === 'If' ? `condition, ${which === 'otherwise' ? 'otherwise' : 'when true'}` : BLOCKS[node.block].label}</span>
        </button>
      </li>
    {/each}
  </ul>
{/snippet}

{#snippet item(node: Node, path: string, siblings: number)}
  <li>
    <div
      class={['row', editor.selected === path && 'selected', over?.path === path && `drop-${over.position}`]}
      data-row={path}
      role="presentation"
      draggable={node.block !== 'Column'}
      ondragstart={(event) => {
        event.stopPropagation();
        event.dataTransfer?.setData('text/plain', path);
        editor.dragged = { path };
      }}
      ondragend={() => ((editor.dragged = undefined), (over = undefined))}
      ondragover={(event) => dragover(event, path)}
      ondragleave={() => (over = undefined)}
      ondrop={(event) => drop(event, path)}
    >
      <button
        type="button"
        class="name"
        aria-current={editor.selected === path ? 'true' : undefined}
        onclick={() => editor.select(path)}
        onkeydown={(event) => keys(event, path, node.block)}
      >
        <Icon name={node.block} size={14} />
        <span class="name-label">{name(node)}</span> <span class="hint">{hint(node)}</span>
      </button>
      {#if editor.selected === path && node.block !== 'Column'}
                <span class="actions">
          <button type="button" data-action="up" aria-label={`Move ${name(node)} up`} title="Move up (Alt + up arrow)" disabled={spotOf(path).index === 0} onclick={() => move(path, -1, 'up')}><Icon name="up" size={14} /></button>
          <button type="button" data-action="down" aria-label={`Move ${name(node)} down`} title="Move down (Alt + down arrow)" disabled={spotOf(path).index === siblings - 1} onclick={() => move(path, 1, 'down')}><Icon name="down" size={14} /></button>
          <button type="button" aria-label={`Duplicate ${name(node)}`} title="Duplicate" onclick={() => (editor.duplicate(path), keep('name'))}><Icon name="copy" size={14} /></button>
          <button type="button" aria-label={`Delete ${name(node)}`} title="Delete" onclick={() => remove(path)}><Icon name="trash" size={14} /></button>
        </span>
      {/if}
    </div>
    {#if node.block === 'If'}
      <p class="branch">When true</p>
      {@render branch(node, path, 'children')}
      <p class="branch">Otherwise</p>
      {@render branch(node, path, 'otherwise')}
    {:else if HOLDS_BLOCKS.includes(node.block)}
      {@render branch(node, path, 'children')}
    {/if}
  </li>
{/snippet}

<div class="tree" bind:this={list}>
  {@render branch(editor.design.root, '', 'children')}
</div>
