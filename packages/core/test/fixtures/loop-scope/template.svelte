<script lang="ts">
  import { Each, If, Var } from '@mail/core/tokens';
</script>

<p><Var name="log" /></p>
<table><tbody>
  <Each items="rows" as="row">
    <tr><td><Var name="row.title" /> for <Var name="customer.firstName" />, <Var name="log" />
      <If field="flag">flagged{#snippet otherwise()}plain{/snippet}</If>
      <If field="row.done">done{#snippet otherwise()}open{/snippet}</If></td></tr>
  </Each>
</tbody></table>
