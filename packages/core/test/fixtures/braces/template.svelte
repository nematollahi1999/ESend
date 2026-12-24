<script lang="ts">
  import { mso } from '@mail/core/outlook';
  import { If, Var } from '@mail/core/tokens';
</script>

<p title={'{t} {{u}}'}>{'a {b} {{c}} {% d %} }} {$e} {* f *}'}</p>
<p>{'{'}<Var name="name" />{'}'}</p>
<p>{'\\'}<Var name="name" /> {'\\\\'}<Var name="name" /></p>
<p><If field="on">{'{yes}'}</If></p>
{@html mso`<p>${'{outlook}'}</p>`}
