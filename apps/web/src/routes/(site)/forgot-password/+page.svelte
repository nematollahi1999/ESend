<script lang="ts">
  import Field from '#lib/ui/Field.svelte';
  import type { PageProps } from './$types';

  let { form }: PageProps = $props();
</script>

<svelte:head><title>{form?.sent ? 'Check your email' : 'Forgotten password'} · Email templates</title></svelte:head>

<main class="page narrow">
  <div class="card">
    {#if form?.sent}
      <h1>Check your email</h1>
      <p>
        If there is an account for <strong class="address">{form.email}</strong>, we have sent it a link to set a new password. The
        link works for one hour.
      </p>
      <p class="hint">Nothing there? Look in your spam folder, or <a href="/forgot-password">ask again</a>.</p>
    {:else}
      <h1>Forgotten your password?</h1>
      <p>Give your email address and we will send a link to set a new password.</p>
      {#if form?.problem}<p class="error" role="alert">{form.problem}</p>{/if}
      <form class="stack" method="post">
        <Field label="Email address" name="email" type="email" autocomplete="email" required value={form?.email ?? ''} error={form?.errors?.email} />
        <button class="primary" type="submit">Send the link</button>
      </form>
    {/if}
    <p class="hint"><a href="/sign-in">Back to sign in</a></p>
  </div>
</main>

<style>
  .address {
    overflow-wrap: anywhere;
  }
</style>
