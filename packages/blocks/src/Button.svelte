<script lang="ts">
  import { mso, notMsoEnd, notMsoStart } from '@mail/core/outlook';
  import { useTheme } from './theme.ts';

  let {
    href,
    label,
    variant = 'primary',
    align = 'center',
    width = 200,
    height = 44,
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

  const theme = useTheme();
  const colors = () =>
    variant === 'primary'
      ? { fill: theme.colors.brand, text: theme.colors.onBrand, border: theme.colors.brand }
      : { fill: theme.colors.surface, text: theme.colors.brand, border: theme.colors.brand };
  // The shadow under a filled button, in the brand colour.
  const glow = () => {
    const value = Number.parseInt(theme.colors.brand.slice(1), 16);
    return `box-shadow: 0 4px 20px rgba(${value >> 16}, ${(value >> 8) & 255}, ${value & 255}, 0.3);`;
  };
  const arc = () => Math.round((theme.radius / height) * 100);
</script>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full border-collapse">
  <tbody>
    <tr>
      <td {align} class={className}>
        {@html mso`<v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${href}" style="height:${height}px;v-text-anchor:middle;width:${width}px;" arcsize="${arc()}%" strokecolor="${colors().border}" fillcolor="${colors().fill}"><w:anchorlock/><center style="color:${colors().text};font-family:Arial, sans-serif;font-size:14px;font-weight:bold;">${label}</center></v:roundrect>`}
        {@html notMsoStart}
        <a
          {href}
          class={[
            'inline-block rounded-theme font-sans text-[14px] font-semibold tracking-[0.2px] no-underline',
            variant === 'primary' ? 'bg-brand px-[32px] py-[13px] text-on-brand' : 'border border-brand bg-surface px-[31px] py-[12px] text-brand',
          ]}
          style={variant === 'primary' ? glow() : undefined}>{label}</a>
        {@html notMsoEnd}
      </td>
    </tr>
  </tbody>
</table>
