# Email template platform

Design an email once, in Svelte and Tailwind, and use it from any app. The requirements
are in [PRD.md](PRD.md). Built so far: the compiler, the blocks, the invoice template and
the command line (Phase 1). Exports to other template languages are Phase 2.

## Setup

Needs Node.js 26 and pnpm 12.

```sh
nvm install          # reads .nvmrc
pnpm install
pnpm mail preview    # http://localhost:3030
```

## Commands

| Command | Does |
|---|---|
| `pnpm mail build [template]` | Writes `email.html`, `email.txt` and `compiled.json` to `dist/<template>/` |
| `pnpm mail preview [--port 3030]` | Desktop and mobile widths, plain text and diagnostics, with live reload |
| `pnpm mail check [template]` | Checks schemas, sample data, CSS and size |
| `pnpm mail test-send <template> --to <address>` | Sends it, filled with sample data |

`test-send` reads `.env` (copy `.env.example`). Without one it uses Mailpit on port 1025:

```sh
docker run --rm -p 127.0.0.1:1025:1025 -p 127.0.0.1:8025:8025 axllent/mailpit
```

## Writing a template

A template is a folder in `templates/` with four files:

| File | Holds |
|---|---|
| `template.svelte` | The layout, built from `@mail/blocks` |
| `schema.ts` | The data it needs (Zod) |
| `sample.json` | Example data that matches the schema |
| `meta.ts` | Title, subject and preview text |

Customer data only arrives when the email is sent, so use these, not Svelte's `{#if}`
and `{#each}`:

```svelte
<Var name="customer.firstName" />
<If field="paid">Paid{#snippet otherwise()}Due{/snippet}</If>
<Each items="items" as="item"><Var name="item.amount" /></Each>
<a href={v('invoice.url')}>Open</a>
```

- Field types are text, true/false, `field.url()`, `field.html()` and lists of objects.
  `field.html()` is inserted **without escaping**.
- A value used as a link or image address must be `field.url()`.
- Dates and prices arrive as finished text.
- Loops go one level deep.
- A block's `class` replaces that block's default spacing and colour.
- Flexbox, grid, `gap`, positioning, transforms, filters, animations, `space-x/y` and CSS
  variables fail the build. Use `Row`, `Column` and `Spacer`.

## Development

```sh
pnpm test          # unit and snapshot tests
pnpm test:visual   # screenshots at 375 px and 700 px (first: pnpm exec playwright install chromium)
pnpm lint
pnpm typecheck
```

If a change to compiled output is intended, update the saved copies with `pnpm test -u`
and read the difference before committing.

The preview reloads templates and blocks. After changing `packages/core`, restart it.

`@mail` is a placeholder name. To rename it, replace `@mail/` across the repository and
run `pnpm install`.
