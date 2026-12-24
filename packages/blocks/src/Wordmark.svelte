<!-- The brand name, in two colours when the theme asks for it. Not a block of its own. -->
<script lang="ts">
  import { useTheme } from './theme.ts';

  const theme = useTheme();
  const accent = () => (theme.brandAccent && theme.brandName.endsWith(theme.brandAccent) ? theme.brandAccent : '');
</script>

{#if accent()}<span class="text-name">{theme.brandName.slice(0, -accent().length)}</span><span class="text-brand">{accent()}</span>{:else}<span class="text-brand">{theme.brandName}</span>{/if}
