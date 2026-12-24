<script lang="ts">
  import Wordmark from './Wordmark.svelte';
  import { useTheme } from './theme.ts';

  // `title` replaces the brand name. `badge` is the label at the top right.
  let { title, badge }: { title?: string; badge?: string } = $props();

  const theme = useTheme();
</script>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full">
  <tbody>
    <tr>
      <td class="px-[35px] pt-[40px] pb-[30px] font-sans max-sm:px-[20px]">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full">
          <tbody>
            <tr>
              <td align="left" valign="middle">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                  <tbody>
                    <tr>
                      {#if theme.logo}
                        <!-- Decoration: the name stands beside it. -->
                        <td valign="middle" class="pr-[12px]"><a href={theme.homeUrl}><img src={theme.logo.src} alt="" width={theme.logo.width} class="block border-0" style="width: {theme.logo.width}px;" /></a></td>
                      {/if}
                      <td valign="middle"><a href={theme.homeUrl} class="no-underline"><span class="font-sans text-[22px] leading-[40px] font-bold">{#if title}<span class="text-name">{title}</span>{:else}<Wordmark />{/if}</span></a></td>
                    </tr>
                  </tbody>
                </table>
              </td>
              {#if badge}
                <td align="right" valign="middle" class="pl-[12px]">
                  <div class="inline-block rounded-[6px] border border-badge px-[12px] py-[4px] leading-none whitespace-nowrap"><span class="font-label text-[11px] font-medium text-badge">{badge}</span></div>
                </td>
              {/if}
            </tr>
          </tbody>
        </table>
      </td>
    </tr>
    {#if theme.divider}
      <tr>
        <td align="left" class="px-[35px] pb-[30px] max-sm:px-[20px]"><img src={theme.divider.src} alt="" width={theme.divider.width} class="block border-0" style="width: 100%; max-width: {theme.divider.width}px; height: {theme.divider.height}px;" /></td>
      </tr>
    {/if}
  </tbody>
</table>
