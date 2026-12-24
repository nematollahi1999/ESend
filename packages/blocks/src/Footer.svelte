<script lang="ts">
  import type { Snippet } from 'svelte';
  import Wordmark from './Wordmark.svelte';
  import { useTheme } from './theme.ts';

  // `children` adds a line of its own under the address.
  let { children }: { children?: Snippet } = $props();

  const theme = useTheme();
</script>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full">
  <tbody>
    <tr>
      <td class="px-[20px] py-[15px] font-sans text-[12px] leading-[1.8] text-muted">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full">
          <tbody>
            <tr>
              <td align="left" valign="top" class="pt-[5px] font-sans text-[12px] leading-[1.8] text-muted">
                <strong class="text-[14px]"><Wordmark /></strong>
                {#each theme.footer?.lines ?? [] as line (line)}<br />{line}{/each}
              </td>
              {#if theme.footer?.social.length}
                <td align="right" valign="top" class="pt-[5px] leading-none whitespace-nowrap">
                  {#each theme.footer.social as social (social.url)}<a href={social.url} class="inline-block align-middle text-muted"><img src={social.icon} alt={social.label} width="24" class="border-0" style="width: 24px;" /></a>{' '}{/each}
                </td>
              {/if}
            </tr>
          </tbody>
        </table>
        {#if children}<div class="pt-[12px]">{@render children()}</div>{/if}
      </td>
    </tr>
  </tbody>
</table>
