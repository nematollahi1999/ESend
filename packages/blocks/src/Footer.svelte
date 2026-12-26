<script lang="ts">
  import type { Snippet } from 'svelte';
  import Wordmark from './Wordmark.svelte';
  import { useDesign } from './use-design.ts';

  // `children` adds a line of its own under the address.
  let { children }: { children?: Snippet } = $props();

  const design = useDesign();
  const { brand, type } = design;
  const space = design.spacing.footer;
  const icon = design.components.footer.icon;
  const words = `font-sans text-[${type.footer.size}px] leading-[${type.footer.line}] text-muted`;
</script>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full">
  <tbody>
    <tr>
      <td class="px-[{space.x}px] py-[{space.y}px] {words}">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full">
          <tbody>
            <tr>
              <td align="left" valign="top" class="pt-[{space.nameTop}px] {words}">
                <strong class="text-[{type.footerName.size}px]"><Wordmark /></strong>
                {#each brand.footer?.lines ?? [] as line (line)}<br />{line}{/each}
              </td>
              {#if brand.footer?.social.length}
                <td align="right" valign="top" class="pt-[{space.nameTop}px] leading-none whitespace-nowrap">
                  {#each brand.footer.social as social (social.url)}<a href={social.url} class="inline-block align-middle text-muted"><img src={social.icon} alt={social.label} width={icon} class="border-0" style="width: {icon}px;" /></a>{' '}{/each}
                </td>
              {/if}
            </tr>
          </tbody>
        </table>
        {#if children}<div class="pt-[{space.extraTop}px]">{@render children()}</div>{/if}
      </td>
    </tr>
  </tbody>
</table>
