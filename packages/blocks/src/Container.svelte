<script lang="ts">
  import type { Snippet } from 'svelte';
  import { mso } from '@mail/core/outlook';
  import { EMAIL_WIDTH } from './layout.ts';
  import { useTheme } from './theme.ts';

  // `footer` sits under the white card, on the page.
  let { children, footer, width = EMAIL_WIDTH }: { children?: Snippet; footer?: Snippet; width?: number } = $props();

  const theme = useTheme();
  const backdrop = () =>
    theme.backdrop
      ? `background-image: url('${theme.backdrop}'); background-repeat: no-repeat; background-position: center -1600px; background-size: 2800px auto;`
      : undefined;
</script>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full bg-page">
  <tbody>
    <tr>
      <td align="center" class="px-[10px] pt-[20px] pb-[60px]" style={backdrop()}>
        {@html mso`<table role="presentation" width="${width}" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td>`}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full" style="max-width: {width}px; margin: 0 auto;">
          <tbody>
            <tr>
              <!-- A 1px cell gives the card a tinted edge. No border-collapse, or the corners turn square. -->
              <td class="rounded-[24px] bg-card-edge p-px">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full rounded-[23px] bg-surface font-sans text-ink" style="box-shadow: 0 15px 35px rgba(0, 0, 0, 0.05);">
                  <tbody>
                    <tr>
                      <td align="left">{@render children?.()}</td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>
            {#if footer}
              <tr>
                <td align="left">{@render footer()}</td>
              </tr>
            {/if}
          </tbody>
        </table>
        {@html mso`</td></tr></table>`}
      </td>
    </tr>
  </tbody>
</table>
