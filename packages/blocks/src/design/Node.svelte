<script lang="ts">
  import type { Variant } from '@mail/core';
  import type { Component } from 'svelte';
  import * as built from '../index.ts';
  import { Cell, Column, Details, ItemList, Row, TableHead } from '../index.ts';
  import { isNarrow } from '../table.ts';
  import { If, v } from '@mail/core/tokens';
  import { columnWidths, widthsOf } from '../layout.ts';
  import { useDesign } from '../use-design.ts';
  import Self from './Node.svelte';
  import Placeholder from './Placeholder.svelte';
  import Rich from './Rich.svelte';
  import Styled from './Styled.svelte';
  import { BLOCKS, builtInStyles } from './registry.ts';
  import { joinPath, type Branch } from './tree.ts';
  import type { Link, NamedLink, Node, Words } from './types.ts';
  import { piecesOf } from './words.ts';

  interface Context {
    marks: boolean;
    /** The workspace's own blocks. */
    components: Record<string, Component>;
    /** The styles the workspace has saved. */
    variants: Variant[];
    /** Paths of blocks that are not finished. */
    broken: Set<string>;
    /** Names of link fields. */
    links: Set<string>;
  }

  let { node, path, width, context }: { node: Node; path: string; width: number; context: Context } = $props();

  // A workspace's own blocks stand in for the built-in ones of the same name. `parse`
  // has checked the names, and each takes the same properties as the one it replaces.
  const block = $derived({ ...built, ...context.components } as typeof built);

  const settings = () => node.props ?? {};

  // A saved style the block names, and the built-in style it is drawn with.
  const saved = $derived(context.variants.find((entry) => entry.block === node.block && entry.name === settings().variant));
  const style = $derived(
    saved ? saved.base : builtInStyles(node.block).find((s) => s.value === settings().variant)?.value,
  );
  const address = (link: Link) => ('url' in link ? link.url : v(link.field));
  // Blocks take strings, in which a field is its token.
  const written = (words?: Words) => piecesOf(words).map((p) => ('text' in p ? p.text : v(p.field))).join('');
  const target = (url: NamedLink['url']) => (typeof url === 'string' ? url : v(url.field));

  const columns = () => (settings().columns ?? []).map((column) => ({ ...column, label: written(column.label) }));
  const headed = () => columns().some((column) => column.label);

  const design = useDesign();
  const room = widthsOf(design).columns;
  const columnWidth = (i: number) => columnWidths(settings().layout ?? 'half', room)[i] ?? Math.floor(room / 3);

  // An unfinished block is left out. The build fails anyway, and the editor shows a
  // placeholder. A button with no link is still drawn there, so that it can be seen.
  const drawable = () => {
    if (!context.broken.has(path)) return true;
    if (node.block === 'Button') return context.marks && !!settings().label?.length;
    if (node.block === 'Image') return false;
    if (node.block === 'Table' || node.block === 'If') return false;
    // Unfinished, these would name a field or link that does not exist.
    if (node.block === 'Notice' || node.block === 'Links') return false;
    return true;
  };
</script>

{#snippet blocks(branch: Branch, inner: number)}
  {#each node[branch] ?? [] as child, i (i)}<Self node={child} path={joinPath(path, branch, i)} width={inner} {context} />{:else}{#if context.marks}<Placeholder label={`Empty ${BLOCKS[node.block].label.toLowerCase()}`} />{/if}{/each}
{/snippet}

{#snippet otherwise()}{@render blocks('otherwise', width)}{/snippet}

{#snippet extra()}<Rich pieces={settings().extra} links={context.links} />{/snippet}

{#snippet noteBody()}
  <block.LinkNote
    title={written(settings().noteTitle) || undefined}
    href={settings().noteLink && written(settings().noteLabel) ? address(settings().noteLink!) : undefined}
    linkLabel={written(settings().noteLabel) || undefined}><Rich pieces={settings().note} links={context.links} /></block.LinkNote>
{/snippet}

{#snippet linkNote()}
  {#if settings().field}<If field={settings().field!}>{@render noteBody()}</If>{:else}{@render noteBody()}{/if}
{/snippet}

{#snippet drawn()}
{#if !drawable()}
  {#if context.marks}<Placeholder label={`${BLOCKS[node.block].label}: not finished`} />{/if}
{:else if node.block === 'Header'}
  <block.Header title={written(settings().title) || undefined} badge={written(settings().badge) || undefined} logo={settings().logo} />
{:else if node.block === 'Section'}
  <block.Section>{@render blocks('children', width)}</block.Section>
{:else if node.block === 'Footer'}
  {#if settings().text?.length}
    <block.Footer><Rich pieces={settings().text} links={context.links} /></block.Footer>
  {:else}
    <block.Footer />
  {/if}
{:else if node.block === 'Row'}
  <Row>
    {#each node.children ?? [] as child, i (i)}
      {#if context.marks}{@html `<!--edit:${joinPath(path, 'children', i)}-->`}{/if}
      <Column width={columnWidth(i)} align={child.props?.align}>
        {#each child.children ?? [] as inner, j (j)}<Self node={inner} path={joinPath(joinPath(path, 'children', i), 'children', j)} width={columnWidth(i)} {context} />{:else}{#if context.marks}<Placeholder label="Empty column" />{/if}{/each}
      </Column>
      {#if context.marks}{@html `<!--/edit:${joinPath(path, 'children', i)}-->`}{/if}
    {/each}
  </Row>
{:else if node.block === 'If'}
  <If field={settings().field!} otherwise={node.otherwise?.length || context.marks ? otherwise : undefined}>
    {@render blocks('children', width)}
  </If>
{:else if node.block === 'Heading'}
  <block.Heading level={settings().level} align={settings().align}><Rich pieces={settings().text} links={context.links} accent /></block.Heading>
{:else if node.block === 'Text'}
  <block.Text variant={style as 'body' | 'tight' | 'strong' | 'total' | 'small' | undefined} align={settings().align}><Rich pieces={settings().text} links={context.links} /></block.Text>
{:else if node.block === 'Button'}
  <block.Button
    href={settings().link ? address(settings().link!) : 'https://example.invalid/'}
    label={written(settings().label)}
    variant={style as 'primary' | 'secondary' | undefined}
    align={settings().align}
    width={settings().width}
  />
{:else if node.block === 'Image'}
  <block.Image src={address(settings().src!)} alt={written(settings().alt)} width={Math.min(settings().width ?? width, width)} />
{:else if node.block === 'Divider'}
  <block.Divider />
{:else if node.block === 'Social'}
  <block.Social align={settings().align} />
{:else if node.block === 'Spacer'}
  <block.Spacer height={design.spacing.scale[settings().size ?? 's']} />
{:else if node.block === 'Table' && settings().source === 'list'}
  <ItemList title={written(settings().title) || undefined} items={settings().items!} columns={columns()} />
{:else if node.block === 'Table'}
  <Details title={written(settings().title) || undefined}>
    {#if headed()}<TableHead columns={columns()} />{/if}
    {#each settings().rows ?? [] as row, r (r)}
      <tr>
        {#each columns() as column, c (c)}
          {const cell = $derived(row.cells[c])}
          <Cell
            tone={cell?.tone ?? column.tone}
            align={column.align}
            href={cell?.link ? address(cell.link) : undefined}
            line={r > 0 || headed()}
            narrow={isNarrow(columns(), c)}><Rich pieces={cell?.value} links={context.links} /></Cell>
        {/each}
      </tr>
    {/each}
  </Details>
{:else if node.block === 'CodeBox'}
  <block.CodeBox caption={written(settings().caption) || undefined}><Rich pieces={settings().text} links={context.links} /></block.CodeBox>
{:else if node.block === 'Notice'}
  <block.Notice
    variant={style as 'note' | 'tint' | 'help' | 'danger' | undefined}
    title={written(settings().title) || undefined}
    extraTitle={written(settings().extraTitle) || undefined}
    href={settings().link && written(settings().linkLabel) ? address(settings().link!) : undefined}
    linkLabel={written(settings().linkLabel) || undefined}
    extra={settings().extra?.length ? extra : undefined}><Rich pieces={settings().text} links={context.links} /></block.Notice>
{:else if node.block === 'Links'}
  <block.LinkList
    links={(settings().links ?? []).map((link) => ({ label: written(link.label), href: target(link.url) }))}
    note={written(settings().noteTitle) || settings().note?.length || written(settings().noteLabel) ? linkNote : undefined}
  />
{/if}
{/snippet}

{#if context.marks}{@html `<!--edit:${path}-->`}{/if}
{#if saved}
  <Styled design={saved.design}>{@render drawn()}</Styled>
{:else}
  {@render drawn()}
{/if}
{#if context.marks}{@html `<!--/edit:${path}-->`}{/if}
