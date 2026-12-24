<script lang="ts">
  import { Container } from '../index.ts';
  import { CONTENT_WIDTH } from './registry.ts';
  import NodeView from './Node.svelte';
  import type { Design } from './types.ts';

  let { design, broken, marks }: { design: Design; broken: string[]; marks: boolean } = $props();

  const context = () => ({
    marks,
    broken: new Set(broken),
    links: new Set(design.fields.filter((f) => f.type === 'url').map((f) => f.name)),
  });
</script>

<Container>
  {#each design.root.children ?? [] as node, i (i)}<NodeView {node} path={`${i}`} width={CONTENT_WIDTH} context={context()} />{/each}
</Container>
