# Email template platform

> **The PRD changed on 24 December 2026.** Read [docs/PRD-CHANGES.md](docs/PRD-CHANGES.md) first. This is no longer an internal staff tool.

A web app for transactional emails. Each workspace has its own design system, and its emails are built from blocks and used through an API or exports.

**Read [docs/PRD.md](docs/PRD.md) before any work.** It holds the milestones, rules and acceptance tests. This file is only a summary.

## Working rules

- Work on one milestone at a time. Stop at each Owner check and wait for a go-ahead.
- Current milestone: **2, web app, accounts and workspaces. In progress.** Milestone 1 is approved. (Update this line when the owner approves a milestone.)
- Write the test from "Done when" before the feature. Never weaken a test to make it pass.
- Report failures and skipped checks plainly.
- Ask before adding a significant dependency or changing the stack.
- Keep commits small, with the milestone in the message, such as `m1: add spacing scale`.

## Architecture

- `packages/core` has the compiler, fill and exports. It never imports from `cli` or `web`.
- The command line, API and editors are thin layers over `core`.
- Compiled templates hold neutral tokens. Only an export writes Smarty, Handlebars or Liquid.
- API requests fill compiled templates. They never compile.
- Users of the web app supply data, never Svelte, CSS or HTML.
- File workspaces (`workspaces/<name>/`) and `templates/` are for development and tests. Nothing brand-specific goes in `packages/`.

## Known traps

- **Tailwind 4 with `juice`:** unwrap `@layer` first, or no styles are applied and no error appears.
- **`juice` table attributes:** turn them off. They can write `bgcolor="var(--…)"`.
- **Escaping:** Handlebars escapes by default. Smarty and Liquid do not, so exports must add it.
- **Smarty and CSS:** wrap `<style>` in `{literal}`.
- **Tokens between table rows** must be HTML comments, or parsers move them out of the table.
- **Svelte removes HTML comments.** Send Outlook comments through `{@html}`, using the escaping helper in `core`.
- **`html-to-text` drops comments.** Protect loop and condition tokens first.
- **Svelte's `{#if}` and `{#each}`** run at compile time. Use `<If>` and `<Each>` for customer data.
- **Svelte's custom renderer** is experimental and not needed. Use `render()` from `svelte/server`.

## For the WHMCS export (parked, see the PRD)

- In Smarty, a missing optional field renders empty but raises PHP warnings.
- The button address needs two fields (`$whmcs_url` and `$invoice_id`, to be confirmed). A field mapping cannot express that yet.

## SvelteKit 3 (not 2)

- There is no `svelte.config.js`. Settings go in the `sveltekit()` plugin in the Vite config.
- `#lib` replaces `$lib`.
- `$app/stores` is gone. Use `$app/state`.
- Use Svelte 5 runes and snippets, never `export let` or slots.
- When unsure, read the current docs at https://svelte.dev/docs instead of relying on memory.

## Security

- Never run user-written Svelte in the web process. `node:vm` is not a sandbox.
- Never put template data, recipient addresses or API keys in application logs.
- Every query is limited to the caller's workspace.
- Never test against the live WHMCS.
