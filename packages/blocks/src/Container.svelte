<script lang="ts">
  import type { Snippet } from 'svelte';
  import { mso } from '@mail/core/outlook';

  let { children, width = 600 }: { children?: Snippet; width?: number } = $props();
</script>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full border-collapse bg-page">
  <tbody>
    <tr>
      <td align="center" class="px-2 py-6">
        {@html mso`<table role="presentation" width="${width}" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td>`}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full border-collapse bg-surface font-sans text-ink" style="max-width: {width}px; margin: 0 auto;">
          <tbody>
            <tr>
              <td align="left">{@render children?.()}</td>
            </tr>
          </tbody>
        </table>
        {@html mso`</td></tr></table>`}
      </td>
    </tr>
  </tbody>
</table>
