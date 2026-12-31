<!-- Every block, as a list. This is how the email is arranged without a mouse. -->
<script lang="ts">
  import { tick } from 'svelte';
  import { BLOCKS, HOLDS_BLOCKS, joinPath, spelled, spotOf, type Branch, type Node } from '@mail/blocks/design/model';
  import { where, type Where } from './drop.ts';
  import type { Editor } from './editor.svelte.ts';
  import Icon from './Icon.svelte';

  let { editor }: { editor: Editor } = $props();

  let list: HTMLElement;
  let over = $state<{ path: string; position: Where }>();

  const ACTION =
    'grid size-6 cursor-pointer place-items-center rounded-sm text-muted-foreground outline-none hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent';
  const name = (node: Node) => BLOCKS[node.block].label;
  const hint = ({ block, props = {} }: Node) => {
    const value = spelled(props.text ?? props.label) || spelled(props.title) || props.field || props.items || spelled(props.alt);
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
  <ul class={['grid min-w-0 grid-cols-[minmax(0,1fr)]', path && 'ml-3 border-l pl-1.5']}>
    {#each node[which] ?? [] as child, i (i)}
      {@render item(child, joinPath(path, which, i), node[which]!.length)}
    {:else}
      <!-- An empty part is a target too: the only way into an empty "otherwise". -->
      <li>
        <button
          type="button"
          class={['empty my-0.5 ml-1 h-7 cursor-pointer rounded-sm px-3 text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50', (editor.selected === path && editor.branch === which && path) || over?.path === `${path} ${which}` ? 'text-foreground' : 'text-muted-foreground', over?.path === `${path} ${which}` && 'drop-inside']}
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
          Empty<span class="sr-only">
            {node.block === 'If' ? `condition, ${which === 'otherwise' ? 'otherwise' : 'when true'}` : BLOCKS[node.block].label}</span>
        </button>
      </li>
    {/each}
  </ul>
{/snippet}

{#snippet item(node: Node, path: string, siblings: number)}
  <li class="min-w-0">
    <div
      class={['row flex min-w-0 items-center', editor.selected === path && 'selected', over?.path === path && `drop-${over.position}`]}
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
        class={['name flex h-7 cursor-pointer items-center gap-2 overflow-hidden rounded-sm px-1.5 text-left text-[0.8125rem] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset', editor.selected === path ? 'max-w-full flex-[1_0_auto]' : 'min-w-0 flex-1']}
        aria-current={editor.selected === path ? 'true' : undefined}
        onclick={() => editor.select(path)}
        onkeydown={(event) => keys(event, path, node.block)}
      >
        <span class={editor.selected === path ? 'text-foreground' : 'text-muted-foreground'}><Icon name={node.block} size={14} /></span>
        <span class="shrink-0 font-medium">{name(node)}</span> <span class="hint min-w-0 truncate text-xs text-muted-foreground">{hint(node)}</span>
      </button>
      {#if editor.selected === path && node.block !== 'Column'}
        <span class="actions ml-auto flex shrink-0 pr-0.5">
          <button type="button" class={ACTION} data-action="up" aria-label={`Move ${name(node)} up`} title="Move up (Alt + up arrow)" disabled={spotOf(path).index === 0} onclick={() => move(path, -1, 'up')}><Icon name="up" size={14} /></button>
          <button type="button" class={ACTION} data-action="down" aria-label={`Move ${name(node)} down`} title="Move down (Alt + down arrow)" disabled={spotOf(path).index === siblings - 1} onclick={() => move(path, 1, 'down')}><Icon name="down" size={14} /></button>
          <button type="button" class={ACTION} aria-label={`Duplicate ${name(node)}`} title="Duplicate" onclick={() => (editor.duplicate(path), keep('name'))}><Icon name="copy" size={14} /></button>
          <button type="button" class={[ACTION, 'hover:text-destructive']} aria-label={`Delete ${name(node)}`} title="Delete" onclick={() => remove(path)}><Icon name="trash" size={14} /></button>
        </span>
      {/if}
    </div>
    {#if node.block === 'If'}
      <p class="mt-1 mb-0.5 ml-5 text-xs font-medium text-muted-foreground">When true</p>
      {@render branch(node, path, 'children')}
      <p class="mt-1 mb-0.5 ml-5 text-xs font-medium text-muted-foreground">Otherwise</p>
      {@render branch(node, path, 'otherwise')}
    {:else if HOLDS_BLOCKS.includes(node.block)}
      {@render branch(node, path, 'children')}
    {/if}
  </li>
{/snippet}

<div class="tree min-w-0" bind:this={list}>
  {@render branch(editor.design.root, '', 'children')}
</div>
