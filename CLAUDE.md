# Email template platform

Internal tool. Staff design emails in Svelte and Tailwind, and other apps use them through exports or a render API.

**Read `docs/PRD.md` before any work.** It holds the phases, rules and acceptance tests. This file is only a summary.

## Working rules

- Work on one phase at a time. Stop at each Owner check and wait for a go-ahead.
- Current phase: **2, without the WHMCS export** (the owner allowed this exception to the PRD order on 24 December 2026). Still outstanding: the Phase 0 WHMCS answers and the Phase 1 check in real email clients. The owner also allowed, on 24 December 2026, a local-only visual builder ahead of Phase 6 (no web app, database or sign-in); the Phase 0 to 2 checks are still open. On 24 December 2026 the owner also asked for workspaces early (the theme and file parts of Phase 3; not translations or right-to-left) and for a list of merge fields to insert in the builder. Do not offer a `whmcs` export target until `docs/whmcs-findings.md` exists. (Update this line when the owner approves a phase.)
- Write the test from "Done when" before the feature. Never weaken a test to make it pass.
- Report failures and skipped checks plainly.
- Ask before adding a significant dependency or changing the stack.
- Keep commits small, with the phase in the message, such as `phase 1: inline resolved css`.

## Architecture

- `packages/core` has the compiler, fill and exports. It never imports from `cli` or `web`.
- The command line, API and editors are thin layers over `core`.
- Compiled templates hold neutral tokens. Only an export writes Smarty, Handlebars or Liquid.
- API requests fill compiled templates. They never compile.
- One app is one folder, `workspaces/<name>/`: `workspace.ts`, `templates/` and optionally `blocks/`. Root `templates/` is for templates several apps share. Nothing brand-specific goes in `packages/`.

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

## For the WHMCS export (not built yet)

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
- Never log template data, recipient addresses or API keys.
- Never test against the live WHMCS.
