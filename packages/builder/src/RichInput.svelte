<!-- A line of text in which data fields are fixed pieces. They are inserted from a
     list, so nobody types a token. -->
<script lang="ts">
  import { looksLikeToken, type Segment } from '@mail/blocks/design/model';
  import { getContext } from 'svelte';
  import type { Editor } from './editor.svelte.ts';

  let {
    value = [],
    fields,
    label,
    onchange,
  }: { value?: Segment[]; fields: string[]; label: string; onchange: (value: Segment[]) => void } = $props();

  const editor = getContext<Editor>('editor');
  const offered = $derived(editor.offered('text', 'url'));

  let box: HTMLDivElement;
  let menu = $state<HTMLDetailsElement>();
  let caret: Range | undefined;

  const chip = (field: string) => {
    const element = document.createElement('span');
    element.className = 'chip';
    element.contentEditable = 'false';
    element.dataset.field = field;
    element.textContent = field;
    return element;
  };

  function read(node: Node, into: Segment[] = []): Segment[] {
    for (const child of node.childNodes) {
      const field = (child as HTMLElement).dataset?.field;
      if (field) into.push({ field });
      else if (child.nodeType === Node.TEXT_NODE) {
        const text = child.textContent!.replace(/\u00a0/g, ' ').replace(/[\r\n]+/g, ' ');
        const last = into.at(-1);
        if (last && 'text' in last) last.text += text;
        else if (text) into.push({ text });
      } else read(child, into);
    }
    return into;
  }

  // Only rewrites the box when the value came from elsewhere, such as undo. While
  // someone types, the box already holds the value, and the cursor stays put.
  $effect(() => {
    if (JSON.stringify(read(box)) !== JSON.stringify(value)) {
      box.replaceChildren(...value.map((p) => ('text' in p ? document.createTextNode(p.text) : chip(p.field))));
    }
  });

  const emit = () => onchange(read(box));

  function remember() {
    const selection = getSelection();
    if (selection?.rangeCount && box.contains(selection.anchorNode)) caret = selection.getRangeAt(0).cloneRange();
  }

  function insert(node: Node) {
    // Where the cursor is now, if it is in the box; else where it last was.
    remember();
    let range = caret && box.contains(caret.startContainer) ? caret : undefined;
    if (!range) {
      range = document.createRange();
      range.selectNodeContents(box);
      range.collapse(false);
    }
    range.deleteContents();
    range.insertNode(node);
    range.setStartAfter(node);
    range.collapse(true);
    box.focus();
    getSelection()?.removeAllRanges();
    getSelection()?.addRange(range);
    caret = range.cloneRange();
    emit();
  }

  // The list of merge fields puts them into the box that last had the cursor.
  const receiver = { insert: (field: string) => insert(chip(field)) };
  $effect(() => () => {
    if (editor.target === receiver) editor.target = undefined;
  });

  /** A merge field the template does not have yet is declared and inserted as one step. */
  function insertMerge(name: string) {
    const merge = editor.mergeField(name)!;
    editor.together(() => editor.declare(merge) && insert(chip(name)));
  }

  function paste(event: ClipboardEvent) {
    event.preventDefault();
    const text = event.clipboardData?.getData('text/plain').replace(/\s*[\r\n]+\s*/g, ' ');
    remember();
    if (text) insert(document.createTextNode(text));
  }

  const typedToken = $derived(value.some((p) => 'text' in p && looksLikeToken(p.text)));
</script>

<div class="field">
  <span class="label" aria-hidden="true">{label}</span>
  <div
    bind:this={box}
    class="rich"
    contenteditable="true"
    role="textbox"
    tabindex="0"
    aria-label={label}
    oninput={() => (remember(), emit())}
    onkeyup={remember}
    onmouseup={remember}
    onblur={remember}
    onfocus={() => (editor.target = receiver)}
    onkeydown={(event) => event.key === 'Enter' && event.preventDefault()}
    onbeforeinput={(event) => /^(format|insertParagraph|insertLineBreak)/.test(event.inputType) && event.preventDefault()}
    onpaste={paste}
    ondrop={(event) => event.preventDefault()}
  ></div>
  {#if typedToken}<p class="error">Use "Insert field" instead of typing [[v: or &lt;!--tpl:.</p>{/if}
  <details bind:this={menu} class="insert">
    <summary>Insert field<span class="visually-hidden"> into {label}</span></summary>
    {#if fields.length}
      <ul>
        {#each fields as field (field)}
          <li>
            <button type="button" onclick={() => (menu!.open = false, insert(chip(field)))}>{field}</button>
          </li>
        {/each}
      </ul>
    {:else if !offered.length}
      <p class="hint">No fields yet. Add one under Data fields.</p>
    {/if}
    {#if offered.length}
      <div class="more-fields">
        {#each offered as group (group.name)}
          <p class="hint">{group.name}</p>
          <ul>
            {#each group.fields as field (field.name)}
              <li><button type="button" title={field.label} onclick={() => (menu!.open = false, insertMerge(field.name))}>{field.name}</button></li>
            {/each}
          </ul>
        {/each}
      </div>
    {/if}
  </details>
</div>
