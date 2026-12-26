<script lang="ts">
  import Field from '#lib/ui/Field.svelte';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();

  const next = $derived(form?.next ?? data.next);
  const onward = $derived(next === '/' ? '' : `?next=${encodeURIComponent(next)}`);
</script>

<svelte:head><title>Sign in · Email templates</title></svelte:head>

<main class="page narrow">
  <div class="card">
    <h1>Sign in</h1>

    {#if form?.resent}
      <p class="done" role="status">If this address is waiting to be confirmed, we have sent it a new link.</p>
    {:else if form?.unconfirmed}
      <div class="error" role="alert">
        <p>Confirm your email address first. We have just sent you a new link.</p>
        <form method="post" action="?/resend">
          <input type="hidden" name="email" value={form.email} />
          <input type="hidden" name="next" value={next} />
          <button type="submit">Send it again</button>
        </form>
      </div>
    {:else if form?.problem}
      <p class="error" role="alert">{form.problem}</p>
    {:else if !form && data.badLink}
      <p class="error" role="alert">
        That link has expired or is not valid. Sign in with your password: if your address still needs confirming, we will send a
        new link.
      </p>
    {:else if !form && data.passwordSet}
      <p class="done" role="status">Your new password is set. Sign in with it.</p>
    {/if}

    <form class="stack" method="post" action="?/signIn">
      <input type="hidden" name="next" value={next} />
      <Field label="Email address" name="email" type="email" autocomplete="email" required value={form?.email ?? ''} error={form?.errors?.email} />
      <Field label="Password" name="password" type="password" autocomplete="current-password" required error={form?.errors?.password} />
      <button class="primary" type="submit">Sign in</button>
    </form>

    <p class="hint"><a href="/forgot-password">Forgotten your password?</a></p>
    <p class="hint">No account yet? <a href="/sign-up{onward}">Create one</a></p>
  </div>
</main>

<style>
  .error form {
    margin-top: 8px;
  }
</style>
