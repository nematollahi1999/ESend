<script lang="ts">
  import Field from '#lib/ui/Field.svelte';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();

  const token = $derived(form?.badLink ? '' : (form?.token ?? data.token));
</script>

<svelte:head><title>Set a new password · Email templates</title></svelte:head>

<main class="page narrow">
  <div class="card">
    <h1>Set a new password</h1>
    {#if token}
      {#if form?.problem}<p class="error" role="alert">{form.problem}</p>{/if}
      <form class="stack" method="post">
        <input type="hidden" name="token" value={token} />
        <Field
          label="New password"
          name="password"
          type="password"
          autocomplete="new-password"
          required
          minlength={data.minPassword}
          hint="At least {data.minPassword} characters. You will be signed out everywhere."
          error={form?.errors?.password}
        />
        <button class="primary" type="submit">Set the password</button>
      </form>
    {:else}
      <p class="error" role="alert">This link has expired or has been used.</p>
      <a class="button primary" href="/forgot-password">Ask for a new link</a>
    {/if}
  </div>
</main>
