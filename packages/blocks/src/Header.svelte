<script lang="ts">
  import Wordmark from './Wordmark.svelte';
  import { useDesign } from './use-design.ts';

  // `title` replaces the brand name. `badge` is the label at the top right. `logo` names
  // one of the further logos; without it, or if there is none of that name, the main one.
  let { title, badge, logo }: { title?: string; badge?: string; logo?: string } = $props();

  const design = useDesign();
  const { brand, type, spacing, components } = design;
  const space = spacing.header;
  const corner = design.shape.radius.badge;
  const line = design.shape.border.badge;
  const chosen = () => brand.logos?.find((other) => other.name === logo) ?? brand.logo;
  // Where the logo stands without the name, its alternative text has to say it.
  const alone = () => brand.lockup === 'logo' && !!chosen() && !title;
</script>

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full">
  <tbody>
    <tr>
      <td class="px-[{space.x}px] pt-[{space.top}px] pb-[{space.bottom}px] font-sans max-sm:px-[{spacing.phoneX}px]">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="w-full">
          <tbody>
            <tr>
              <td align="left" valign="middle">
                <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                  <tbody>
                    <tr>
                      {#if chosen()}
                        <!-- Decoration, while the name stands beside it. -->
                        <td valign="middle" class="pr-[{alone() ? 0 : space.logoGap}px]"><a href={brand.homeUrl}><img src={chosen()!.src} alt={alone() ? chosen()!.alt || brand.name : ''} width={chosen()!.width} class="block border-0" style="width: {chosen()!.width}px;" /></a></td>
                      {/if}
                      {#if !alone()}
                        <td valign="middle"><a href={brand.homeUrl} class="no-underline"><span class="font-sans text-[{type.name.size}px] leading-[{type.name.line}] font-[{type.name.weight}]">{#if title}<span class="text-name">{title}</span>{:else}<Wordmark />{/if}</span></a></td>
                      {/if}
                    </tr>
                  </tbody>
                </table>
              </td>
              {#if badge}
                <td align="right" valign="middle" class="pl-[{space.badgeGap}px]">
                  <div class="inline-block rounded-[{corner}px] border-[{line}px] border-badge px-[{components.badge.x}px] py-[{components.badge.y}px] leading-none whitespace-nowrap"><span class="font-label text-[{type.badge.size}px] font-[{type.badge.weight}] text-badge">{badge}</span></div>
                </td>
              {/if}
            </tr>
          </tbody>
        </table>
      </td>
    </tr>
    {#if brand.divider}
      <tr>
        <td align="left" class="px-[{space.x}px] pb-[{space.bottom}px] max-sm:px-[{spacing.phoneX}px]"><img src={brand.divider.src} alt="" width={brand.divider.width} class="block border-0" style="width: 100%; max-width: {brand.divider.width}px; height: {brand.divider.height}px;" /></td>
      </tr>
    {/if}
  </tbody>
</table>
