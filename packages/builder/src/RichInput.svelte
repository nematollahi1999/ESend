<!-- A line of text in which data fields are fixed pieces, like the tags of a mention.
     They are chosen from a list, so nobody types a token. -->
<script lang="ts">
  import { looksLikeToken, type Segment } from '@mail/blocks/design/model';
  import { getContext } from 'svelte';
  import type { Editor } from './editor.svelte.ts';
  import FieldPicker from './FieldPicker.svelte';

  let {
    value = [],
    label,
    bare = false,
    placeholder = '',
    hint = '',
    onchange,
  }: {
    value?: Segment[];
    label: string;
    /** No visible label: the place it stands in already says what it is. */
    bare?: boolean;
    placeholder?: string;
    hint?: string;
    onchange: (value: Segment[]) => void;
  } = $props();

  const editor = getContext<Editor>('editor');

  let box: HTMLDivElement;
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
      // The old cursor went with the old pieces. The end is where it is least surprising.
      caret = document.createRange();
      caret.selectNodeContents(box);
      caret.collapse(false);
      if (document.activeElement === box) {
        getSelection()?.removeAllRanges();
        getSelection()?.addRange(caret.cloneRange());
      }
    }
  });

  const emit = () => onchange(read(box));

  function remember() {
    const selection = getSelection();
    if (selection?.rangeCount && box.contains(selection.anchorNode)) caret = selection.getRangeAt(0).cloneRange();
  }

  function insert(node: Node) {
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

  /** Formatting and new lines are refused. Undo from a menu is the builder's too. */
  function beforeinput(event: InputEvent) {
    const { inputType } = event;
    if (!/^(format|history|insertParagraph|insertLineBreak)/.test(inputType)) return;
    event.preventDefault();
    if (inputType === 'historyUndo') editor.undo();
    if (inputType === 'historyRedo') editor.redo();
  }

  function paste(event: ClipboardEvent) {
    event.preventDefault();
    const text = event.clipboardData?.getData('text/plain').replace(/\s*[\r\n]+\s*/g, ' ');
    remember();
    if (text) insert(document.createTextNode(text));
  }

  const typedToken = $derived(value.some((p) => 'text' in p && looksLikeToken(p.text)));
</script>

<div class="field grid min-w-0 gap-2">
  {#if !bare}<span class="text-sm leading-snug font-medium" aria-hidden="true">{label}</span>{/if}
  <!-- The + button sits inside the box, at its top right. -->
  <div class="relative min-w-0">
    <div
      bind:this={box}
      class="rich pr-10"
      contenteditable="true"
      role="textbox"
      tabindex="0"
      aria-label={label}
      data-placeholder={value.length ? undefined : placeholder}
      oninput={() => (remember(), emit())}
      onkeyup={remember}
      onmouseup={remember}
      onblur={remember}
      onkeydown={(event) => event.key === 'Enter' && event.preventDefault()}
      onbeforeinput={beforeinput}
      onpaste={paste}
      ondrop={(event) => event.preventDefault()}
    ></div>
    <FieldPicker {label} types={['text', 'url']} onpick={(name) => insert(chip(name))} />
  </div>
  {#if typedToken}<p class="text-xs text-destructive">Use the + button to add a field, instead of typing [[v: or &lt;!--tpl:.</p>{/if}
  {#if hint}<p class="text-xs text-muted-foreground">{hint}</p>{/if}
</div>
