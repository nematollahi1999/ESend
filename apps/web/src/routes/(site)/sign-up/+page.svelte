<script lang="ts">
  import Field from '#lib/ui/Field.svelte';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();

  const next = $derived(form?.next ?? data.next);
  const onward = $derived(next === '/' ? '' : `?next=${encodeURIComponent(next)}`);
</script>

<svelte:head><title>{form?.sent ? 'Check your email' : 'Create an account'} · Email templates</title></svelte:head>

<main class="page narrow">
  {#if form?.sent}
    <div class="card">
      <h1>Check your email</h1>
      <p>
        If <strong class="address">{form.email}</strong> can be used for a new account, we have sent it a link. Open the link to
        confirm the address.
      </p>
      <form class="stack" method="post" action="/sign-in?/resend">
        <input type="hidden" name="email" value={form.email} />
        <input type="hidden" name="next" value={next} />
        <p class="hint">Nothing there? Look in your spam folder, or have it sent again.</p>
        <button type="submit">Send it again</button>
      </form>
      <p class="hint">
        Already have an account with this address? <a href="/sign-in{onward}">Sign in</a> or
        <a href="/forgot-password">set a new password</a>.
      </p>
    </div>
  {:else}
    <div class="card">
      <h1>Create an account</h1>
      {#if form?.problem}<p class="error" role="alert">{form.problem}</p>{/if}
      <form class="stack" method="post">
        <input type="hidden" name="next" value={next} />
        <Field label="Your name" name="name" autocomplete="name" required maxlength={100} value={form?.name ?? ''} error={form?.errors?.name} />
        <Field label="Email address" name="email" type="email" autocomplete="email" required value={form?.email ?? ''} error={form?.errors?.email} />
        <Field
          label="Password"
          name="password"
          type="password"
          autocomplete="new-password"
          required
          minlength={data.minPassword}
          hint="At least {data.minPassword} characters."
          error={form?.errors?.password}
        />
        <button class="primary" type="submit">Create account</button>
      </form>
      <p class="hint">Already have an account? <a href="/sign-in{onward}">Sign in</a></p>
    </div>
  {/if}
</main>

<style>
  .address {
    overflow-wrap: anywhere;
  }
</style>
