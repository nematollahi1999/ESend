<script lang="ts">
  import { Button, Column, Divider, Footer, Header, Heading, Image, ItemList, Row, Section, Spacer, Text } from '../index.ts';
  import { If, v } from '@mail/core/tokens';
  import Self from './Node.svelte';
  import Placeholder from './Placeholder.svelte';
  import Rich from './Rich.svelte';
  import { BLOCKS, ROW_LAYOUTS } from './registry.ts';
  import { joinPath, type Branch } from './tree.ts';
  import type { Link, Node, Segment } from './types.ts';

  interface Context {
    marks: boolean;
    /** Paths of blocks that are not finished. */
    broken: Set<string>;
    /** Names of link fields. */
    links: Set<string>;
  }

  let { node, path, width, context }: { node: Node; path: string; width: number; context: Context } = $props();

  const settings = () => node.props ?? {};
  const address = (link: Link) => ('url' in link ? link.url : v(link.field));
  const written = (pieces: Segment[] = []) => pieces.map((p) => ('text' in p ? p.text : v(p.field))).join('');

  const columnWidth = (i: number) => ROW_LAYOUTS[settings().layout ?? 'half'].widths[i] ?? 179;

  // An unfinished block is left out. The build fails anyway, and the editor shows a
  // placeholder. A button with no link is still drawn there, so that it can be seen.
  const drawable = () => {
    if (!context.broken.has(path)) return true;
    if (node.block === 'Button') return context.marks && !!settings().label?.length;
    if (node.block === 'Image') return false;
    if (node.block === 'ItemList' || node.block === 'If') return false;
    return true;
  };
</script>

{#snippet blocks(branch: Branch, inner: number)}
  {#each node[branch] ?? [] as child, i (i)}<Self node={child} path={joinPath(path, branch, i)} width={inner} {context} />{:else}{#if context.marks}<Placeholder label={`Empty ${BLOCKS[node.block].label.toLowerCase()}`} />{/if}{/each}
{/snippet}

{#snippet otherwise()}{@render blocks('otherwise', width)}{/snippet}

{#if context.marks}{@html `<!--edit:${path}-->`}{/if}
{#if !drawable()}
  {#if context.marks}<Placeholder label={`${BLOCKS[node.block].label}: not finished`} />{/if}
{:else if node.block === 'Header'}
  <Header title={settings().title || undefined} />
{:else if node.block === 'Section'}
  <Section>{@render blocks('children', width)}</Section>
{:else if node.block === 'Footer'}
  {#if settings().text?.length}
    <Footer><Rich pieces={settings().text} links={context.links} /></Footer>
  {:else}
    <Footer />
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
  <Heading level={settings().level} align={settings().align}><Rich pieces={settings().text} links={context.links} /></Heading>
{:else if node.block === 'Text'}
  <Text variant={settings().variant as 'body' | 'strong' | 'total' | 'small' | undefined} align={settings().align}><Rich pieces={settings().text} links={context.links} /></Text>
{:else if node.block === 'Button'}
  <Button
    href={settings().link ? address(settings().link!) : 'https://example.invalid/'}
    label={written(settings().label)}
    variant={settings().variant as 'primary' | 'secondary' | undefined}
    align={settings().align}
    width={settings().width}
  />
{:else if node.block === 'Image'}
  <Image src={address(settings().src!)} alt={settings().alt ?? ''} width={Math.min(settings().width ?? width, width)} />
{:else if node.block === 'Divider'}
  <Divider />
{:else if node.block === 'Spacer'}
  <Spacer height={settings().height} />
{:else if node.block === 'ItemList'}
  <ItemList items={settings().items!} columns={settings().columns ?? []} />
{/if}
{#if context.marks}{@html `<!--/edit:${path}-->`}{/if}
