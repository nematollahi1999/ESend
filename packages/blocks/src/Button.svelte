<script lang="ts">
  import { outlookFont } from '@mail/core/design-system';
  import { mso, notMsoEnd, notMsoStart } from '@mail/core/outlook';
  import { useDesign } from './use-design.ts';

  const design = useDesign();
  const { colors, fonts } = design;
  const text = design.type.button;
  const style = design.components.button;
  const corner = design.shape.radius.button;
  const line = design.shape.border.button;

  let {
    href,
    label,
    variant = 'primary',
    align = 'center',
    width = style.outlookWidth,
    // The padding and one line of the label.
    height = 2 * style.y + Math.round(text.size * 1.3),
    class: className = '',
  }: {
    href: string;
    /** A string rather than children, because classic Outlook needs it inside its own markup. */
    label: string;
    variant?: 'primary' | 'secondary';
    align?: 'left' | 'center' | 'right';
    /** Size of the button in classic Outlook. */
    width?: number;
    height?: number;
    class?: string;
  } = $props();

  const painted = () =>
    variant === 'primary'
      ? { fill: colors.brand, text: colors.onBrand, border: colors.brand }
      : { fill: colors.surface, text: colors.brand, border: colors.brand };
  // The shadow under a filled button, in the brand colour.
  const glow = () => {
    if (style.shadow === 'none') return undefined;
    const value = Number.parseInt(colors.brand.slice(1), 16);
    const { y, blur, opacity } = style.shadow;
    return `box-shadow: 0 ${y}px ${blur}px rgba(${value >> 16}, ${(value >> 8) & 255}, ${value & 255}, ${opacity});`;
  };
  // Classic Outlook rounds by a share of the height, and half of it is a pill.
  const arc = () => Math.min(50, Math.round((corner / height) * 100));
  // An outlined button's line takes its room from the padding, so both kinds are one size.
  const inner = (space: number) => Math.max(0, space - line);
</script>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full border-collapse">
  <tbody>
    <tr>
      <td {align} class={className}>
        {@html mso`<v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${href}" style="height:${height}px;v-text-anchor:middle;width:${width}px;" arcsize="${arc()}%" strokecolor="${painted().border}" fillcolor="${painted().fill}"><w:anchorlock/><center style="color:${painted().text};font-family:${outlookFont(fonts.body)};font-size:${text.size}px;font-weight:${text.weight >= 600 ? 'bold' : 'normal'};">${label}</center></v:roundrect>`}
        {@html notMsoStart}
        <a
          {href}
          class={[
            'inline-block font-sans no-underline',
            `rounded-[${corner}px] text-[${text.size}px] font-[${text.weight}] tracking-[${text.tracking}px]`,
            variant === 'primary'
              ? `bg-brand px-[${style.x}px] py-[${style.y}px] text-on-brand`
              : `border-[${line}px] border-brand bg-surface px-[${inner(style.x)}px] py-[${inner(style.y)}px] text-brand`,
          ]}
          style={variant === 'primary' ? glow() : undefined}>{label}</a>
        {@html notMsoEnd}
      </td>
    </tr>
  </tbody>
</table>
