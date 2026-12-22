<script lang="ts">
  import { v } from './v.ts';

  let { name }: { name: string } = $props();
</script>

{v(name)}
