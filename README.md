# Email template platform

Design an email once, in Svelte and Tailwind, and use it from any app. The requirements
are in [PRD.md](PRD.md). Built so far: the compiler, blocks, two templates, the command
line, and exports to Handlebars, Liquid and plain HTML. The WHMCS export is not available
yet: it waits for the answers in [spikes/whmcs/CHECKLIST.md](spikes/whmcs/CHECKLIST.md).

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
| `pnpm mail export <template> --target <handlebars\|liquid\|html>` | Writes it to `dist/exports/` |

`test-send` reads `.env` (copy `.env.example`). Without one it uses Mailpit on port 1025:

```sh
docker run --rm -p 127.0.0.1:1025:1025 -p 127.0.0.1:8025:8025 axllent/mailpit
```

## Exports

Each export is four files in `dist/exports/<workspace>/<template>/<target>/`: `email.html`,
`email.txt`, `subject.txt` and `preview.txt`. `--target html` fills the email with
`sample.json`, or with `--data <file.json>`.

To use an app's own field names, add `workspaces/<name>/workspace.ts` and pass
`--workspace <name>`:

```ts
import { defineWorkspace } from '@mail/core/workspace';

export default defineWorkspace({
  mappings: {
    invoice: {
      liquid: {
        'customer.firstName': 'client_first_name',
        'invoice.number': 'invoice_num',
        'invoice.total': 'invoice_total',
        'invoice.dueDate': 'due_date',
        'invoice.url': 'invoice_link',
        items: 'invoice_items',
        'items.description': 'label', // item fields keep their names unless mapped
        paid: { condition: 'status == "Paid"' }, // not for Handlebars
      },
    },
  },
});
```

With a workspace, every required field needs an entry.

An exported template runs inside your app, without the checks that `fill` makes. So:

- The app must supply every required field, send true/false fields as real booleans, and
  allow only `https:`, `mailto:` and `tel:` in links.
- A `field.html()` value is inserted as it is, and left out of the plain text.
- Only the Liquid export removes line breaks from the subject. With Handlebars, the app
  must send values without them.

## Writing a template

A template is a folder in `templates/`, named with small letters and hyphens, with four
files:

| File | Holds |
|---|---|
| `template.svelte` | The layout, built from `@mail/blocks` |
| `schema.ts` | The data it needs (Zod) |
| `sample.json` | Example data that matches the schema |
| `meta.ts` | Version (`1.0.0`), title, subject and preview text |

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

`pnpm test` needs Docker: the Smarty exports are rendered by real Smarty in a container
(`tests/smarty`).

```sh
pnpm test          # unit, snapshot and export tests
pnpm test:visual   # screenshots at 375 px and 700 px (first: pnpm exec playwright install chromium)
pnpm lint
pnpm typecheck
```

If a change to compiled output is intended, update the saved copies with `pnpm test -u`
and read the difference before committing.

The preview reloads templates and blocks. After changing `packages/core`, restart it.

`@mail` is a placeholder name. To rename it, replace `@mail/` across the repository and
run `pnpm install`.
