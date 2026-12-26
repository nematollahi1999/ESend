<script lang="ts">
  import type { Snippet } from 'svelte';
  import { mso } from '@mail/core/outlook';
  import { useDesign } from './use-design.ts';

  const design = useDesign();
  // `footer` sits under the white card, on the page.
  let { children, footer, width = design.spacing.emailWidth }: { children?: Snippet; footer?: Snippet; width?: number } = $props();

  const { page } = design.spacing;
  const corner = design.shape.radius.card;
  const edge = design.shape.border.card;
  const { shadow } = design.components.card;
  const { backdrop } = design.brand;
  const behind = backdrop
    ? `background-image: url('${backdrop.src}'); background-repeat: no-repeat; background-position: center ${backdrop.offsetY}px; background-size: ${backdrop.width}px auto;`
    : undefined;
</script>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full bg-page">
  <tbody>
    <tr>
      <td align="center" class="px-[{page.x}px] pt-[{page.top}px] pb-[{page.bottom}px]" style={behind}>
        {@html mso`<table role="presentation" width="${width}" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td>`}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full" style="max-width: {width}px; margin: 0 auto;">
          <tbody>
            <tr>
              <!-- A narrow cell gives the card a tinted edge. No border-collapse, or the corners turn square. -->
              <td class="rounded-[{corner}px] bg-card-edge p-[{edge}px]">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full rounded-[{Math.max(0, corner - edge)}px] bg-surface font-sans text-ink" style={shadow === 'none' ? undefined : `box-shadow: 0 ${shadow.y}px ${shadow.blur}px rgba(0, 0, 0, ${shadow.opacity});`}>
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
