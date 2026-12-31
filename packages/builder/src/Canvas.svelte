<!-- The email itself, in a frame that cannot run scripts, with one clickable area
     over each block. The areas are for the mouse; the structure list does the same. -->
<script lang="ts">
  import { BLOCKS, nodeAt } from '@mail/blocks/design/model';
  import { where, type Where } from './drop.ts';
  import type { Editor } from './editor.svelte.ts';

  let { editor, device }: { editor: Editor; device: 'desktop' | 'mobile' } = $props();

  interface Box {
    path: string;
    depth: number;
    top: number;
    left: number;
    width: number;
    height: number;
  }

  const WIDTHS = { desktop: 660, mobile: 375 };

  let frame = $state<HTMLIFrameElement>();
  let loaded = $state(false);
  let boxes = $state.raw<Box[]>([]);
  let height = $state(400);
  let hovered = $state('');
  let over = $state<{ path: string; position: Where }>();

  /** The area between a block's two marker comments. */
  function area(start: Node, end: Node): DOMRect | undefined {
    const found: DOMRect[] = [];
    for (let node = start.nextSibling; node && node !== end; node = node.nextSibling) {
      if (node.nodeType === Node.ELEMENT_NODE) found.push((node as Element).getBoundingClientRect());
      else if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
        const range = node.ownerDocument!.createRange();
        range.selectNodeContents(node);
        found.push(range.getBoundingClientRect());
      }
    }
    const seen = found.filter((r) => r.width && r.height);
    if (!seen.length) return undefined;
    const left = Math.min(...seen.map((r) => r.left));
    const top = Math.min(...seen.map((r) => r.top));
    return new DOMRect(left, top, Math.max(...seen.map((r) => r.right)) - left, Math.max(...seen.map((r) => r.bottom)) - top);
  }

  function measure() {
    const body = frame?.contentDocument?.body;
    if (!body) return;
    height = Math.max(200, body.scrollHeight);
    const starts = new Map<string, Node>();
    const next: Box[] = [];
    const walker = body.ownerDocument.createTreeWalker(body, NodeFilter.SHOW_COMMENT);
    for (let comment = walker.nextNode(); comment; comment = walker.nextNode()) {
      const [, closing, path] = /^(\/?)edit:(.*)$/.exec(comment.nodeValue ?? '') ?? [];
      if (path === undefined) continue;
      if (!closing) starts.set(path, comment);
      else {
        const rect = area(starts.get(path)!, comment);
        if (rect) next.push({ path, depth: path.split('.').length, top: rect.top, left: rect.left, width: rect.width, height: rect.height });
      }
    }
    // Inner blocks come last, so that they lie on top.
    boxes = next.toSorted((a, b) => a.depth - b.depth);
  }

  // The frame's content is replaced in place, which does not flicker.
  $effect(() => {
    const html = editor.rendered?.html;
    const document = loaded ? frame?.contentDocument : undefined;
    if (!html || !document) return;
    const next = new DOMParser().parseFromString(html, 'text/html');
    document.replaceChild(document.adoptNode(next.documentElement), document.documentElement);
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    return () => observer.disconnect();
  });

  $effect(() => {
    void device;
    const timer = window.setTimeout(measure, 50);
    return () => clearTimeout(timer);
  });

  const label = (path: string) => {
    const node = nodeAt(editor.design.root, path);
    return node ? BLOCKS[node.block].label : '';
  };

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

<div class="canvas relative mx-auto" style="width: {WIDTHS[device]}px">
  <iframe
    bind:this={frame}
    class="block w-full border-0 bg-white"
    title="Email preview"
    sandbox="allow-same-origin"
    srcdoc="<!doctype html><html><body></body></html>"
    style="height: {height}px"
    onload={() => (loaded = true)}
  ></iframe>
  <div class="overlay absolute inset-0 overflow-hidden">
    {#each editor.previewIsCurrent ? boxes : [] as box (box.path)}
      <div
        class={['box', (box.left < 3 || box.left + box.width > WIDTHS[device] - 3) && 'edge', editor.selected === box.path && 'selected', hovered === box.path && 'hovered', over?.path === box.path && `drop-${over.position}`]}
        data-box={box.path}
        style="top: {box.top}px; left: {box.left}px; width: {box.width}px; height: {box.height}px"
        role="button"
        tabindex="-1"
        aria-label={`Select ${label(box.path)}`}
        draggable={nodeAt(editor.design.root, box.path)?.block !== 'Column'}
        onclick={() => editor.select(box.path)}
        onkeydown={(event) => event.key === 'Enter' && editor.select(box.path)}
        onmouseenter={() => (hovered = box.path)}
        onmouseleave={() => (hovered = '')}
        ondragstart={(event) => {
          event.dataTransfer?.setData('text/plain', box.path);
          editor.dragged = { path: box.path };
        }}
        ondragend={() => ((editor.dragged = undefined), (over = undefined))}
        ondragover={(event) => dragover(event, box.path)}
        ondragleave={() => (over = undefined)}
        ondrop={(event) => drop(event, box.path)}
      >
        {#if editor.selected === box.path || hovered === box.path}<span class={['tag', box.top < 22 && 'under']}>{label(box.path)}</span>{/if}
      </div>
    {/each}
  </div>
</div>
