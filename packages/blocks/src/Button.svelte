<script lang="ts">
  import { mso, notMsoEnd, notMsoStart } from '@mail/core/outlook';
  import { useTheme } from './theme.ts';

  let {
    href,
    label,
    variant = 'primary',
    align = 'left',
    width = 200,
    height = 44,
    class: className = 'py-2',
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
  const arc = () => Math.round((theme.radius / height) * 100);
</script>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full border-collapse">
  <tbody>
    <tr>
      <td {align} class={className}>
        {@html mso`<v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${href}" style="height:${height}px;v-text-anchor:middle;width:${width}px;" arcsize="${arc()}%" strokecolor="${colors().border}" fillcolor="${colors().fill}"><w:anchorlock/><center style="color:${colors().text};font-family:${theme.fontFamily};font-size:16px;font-weight:bold;">${label}</center></v:roundrect>`}
        {@html notMsoStart}
        <a
          {href}
          class={[
            'inline-block rounded-theme border border-brand px-6 py-3 font-sans text-base leading-5 font-bold no-underline',
            variant === 'primary' ? 'bg-brand text-on-brand' : 'bg-surface text-brand',
          ]}>{label}</a>
        {@html notMsoEnd}
      </td>
    </tr>
  </tbody>
</table>
