<script lang="ts">
  import type { Snippet } from 'svelte';
  import { useDesign } from './use-design.ts';

  const design = useDesign();
  const notice = design.components.notice;
  const { gap } = design.spacing;
  const corner = design.shape.radius.notice;
  const warning = design.shape.radius.warning;
  const { small, caption } = design.type;
  const plain = `rounded-[${corner}px] px-[${notice.x}px] py-[${notice.y}px] text-muted`;

  const BOXES = {
    note: { space: `mb-[${gap.block}px]`, box: `${plain} bg-panel`, align: 'left' },
    tint: { space: '', box: `${plain} bg-support`, align: 'left' },
    help: { space: `mt-[${gap.block}px]`, box: `${plain} bg-panel text-center`, align: 'center' },
    danger: {
      space: `mb-[${gap.table}px]`,
      box: `rounded-tr-[${warning}px] rounded-br-[${warning}px] border-[${design.shape.border.box}px] border-l-[${notice.warningBar}px] border-danger-line border-l-danger bg-danger-surface px-[${notice.x}px] py-[${notice.warningY}px] text-danger-ink`,
      align: 'left',
    },
  } as const;

  let {
    children,
    extra,
    variant = 'note',
    title,
    extraTitle,
    href,
    linkLabel,
  }: {
    children?: Snippet;
    /** A second paragraph. */
    extra?: Snippet;
    variant?: keyof typeof BOXES;
    title?: string;
    extraTitle?: string;
    /** A link that ends the first paragraph. */
    href?: string;
    linkLabel?: string;
  } = $props();
</script>

<!-- The warning's title is in a block of its own. The plain-text version is made without the
     styles, and classic Outlook ignores `display: block` on a bold run. -->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class={['w-full', BOXES[variant].space]}>
  <tbody>
    <tr>
      <td align={BOXES[variant].align} class={[`font-sans text-[${small.size}px] leading-[${small.line}]`, small.weight !== 400 && `font-[${small.weight}]`, BOXES[variant].box]}>
        {#if title && variant === 'danger'}<div class="mb-[{notice.titleGap}px] text-[{caption.size}px] tracking-[{notice.titleTracking}px] text-danger"><strong class={caption.weight === 700 ? undefined : `font-[${caption.weight}]`}>{title}</strong></div>{:else if title && variant === 'help'}<strong>{title}</strong>{' '}{:else if title}<strong>{title}</strong><br />{/if}{@render children?.()}{#if href && linkLabel}{' '}<a {href} class="text-brand underline">{linkLabel}</a>.{/if}
        {#if extra || extraTitle}<div class={variant === 'tint' ? '' : `pt-[${notice.paragraphGap}px]`}>{#if extraTitle}<strong>{extraTitle}</strong>{' '}{/if}{@render extra?.()}</div>{/if}
      </td>
    </tr>
  </tbody>
</table>
