<script lang="ts">
  import type { Snippet } from 'svelte';

  const BOXES = {
    note: { space: 'mb-[30px]', box: 'rounded-[10px] bg-panel px-[20px] py-[16px] text-muted', align: 'left' },
    tint: { space: '', box: 'rounded-[10px] bg-support px-[20px] py-[16px] text-muted', align: 'left' },
    help: { space: 'mt-[30px]', box: 'rounded-[10px] bg-panel px-[20px] py-[16px] text-center text-muted', align: 'center' },
    danger: {
      space: 'mb-[25px]',
      box: 'rounded-tr-[12px] rounded-br-[12px] border border-l-4 border-danger-line border-l-danger bg-danger-surface px-[20px] py-[18px] text-danger-ink',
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

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class={['w-full', BOXES[variant].space]}>
  <tbody>
    <tr>
      <td align={BOXES[variant].align} class={['font-sans text-[13px] leading-[1.6]', BOXES[variant].box]}>
        {#if title && variant === 'danger'}<strong class="mb-[4px] block text-[11px] tracking-[0.8px] text-danger">{title}</strong>{:else if title && variant === 'help'}<strong>{title}</strong>{' '}{:else if title}<strong>{title}</strong><br />{/if}{@render children?.()}{#if href && linkLabel}{' '}<a {href} class="text-brand underline">{linkLabel}</a>.{/if}
        {#if extra || extraTitle}<div class={variant === 'tint' ? '' : 'pt-[20px]'}>{#if extraTitle}<strong>{extraTitle}</strong>{' '}{/if}{@render extra?.()}</div>{/if}
      </td>
    </tr>
  </tbody>
</table>
