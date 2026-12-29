# Email template platform

Design transactional emails for each of your apps, each with its own look. The plan is in
[docs/PRD.md](docs/PRD.md); it [changed](docs/PRD-CHANGES.md) in December 2026.

Built so far: the compiler, blocks, exports to Handlebars, Liquid and plain HTML, the command
line, and the web app with accounts, workspaces and the visual builder, including what its
server keeps of a design system, its block styles, pictures and saved sections, publishing,
the API your apps call, and export downloads. Not built yet: the app sending your emails for you.
The WHMCS export is not available: it waits for the answers in
[spikes/whmcs/CHECKLIST.md](spikes/whmcs/CHECKLIST.md).

## Web app

Needs [Node.js](https://nodejs.org) 26, [pnpm](https://pnpm.io) 12,
[Go](https://go.dev/doc/install) 1.27 and Docker.

```sh
nvm install                        # reads .nvmrc
pnpm install
docker compose up -d --wait        # PostgreSQL, and Mailpit to catch the emails
cp apps/server/.env.example apps/server/.env
pnpm --filter @mail/web build
pnpm --filter @mail/web start      # http://localhost:3040
```

Then:

1. Open <http://localhost:3040> and sign up.
2. No email is really sent. Read it in Mailpit at <http://127.0.0.1:8125>, open its link and
   choose a password.
3. Create a workspace, and choose "Open builder".

To get a workspace with the look, merge fields and starting points of `workspaces/jump`, for an
account you have confirmed: `pnpm --filter @mail/web seed:jump you@example.com`.

After ten tries at the password of one address, from anywhere, sign-in for it waits for up to
15 minutes. Signing in, or setting a new password, starts the count over. It also means that
someone who knows an address can hold its owner out of signing in for that long.

It is made of two programs, which `start` runs together. A renderer that stops is started again,
and the server goes on answering meanwhile:

- **The server** (`apps/server`, Go) is the only one you open. Pages, accounts, the database,
  who may reach what, email, and the builder's API are all in it.
- **The renderer** (`apps/web`, Node) turns a design into an email with the TypeScript engine in
  `packages/`. It has no database or secrets and listens on this computer only.

To run it for others, see [Put it on a server](#put-it-on-a-server).

### Send a test

"Send test" in the builder emails what is in the editor, saved or not, filled with its sample
data and drawn with the saved design system. It goes to the address you sign in with and to no
other, with `[Test]` before the subject, at most ten times in ten minutes.

To see an email in real email clients, set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`,
`SMTP_PASSWORD` and `MAIL_FROM` in `apps/server/.env` to a mail server that delivers, then start
the app again. The app's own emails (sign-up, new password) go through it too. To try a second
mailbox, sign up with its address and add that account to the workspace.

### Publish, and ask for an email

"Publish" in the builder saves the template and keeps it, with the design system as it is, as a
version that never changes. Editing reaches no app until you publish again. The version number
says whether the data an app already sends still fits: removing, renaming or retyping a field,
or adding a required one, starts a new major version, and every field of the visual builder is
required. Publishing an older version again sends it as it was, under a new number.

An owner makes keys on the workspace's "API keys" page. A key is shown once. Your server then
asks for a published email with its data:

```sh
curl http://localhost:3040/api/v1/templates/receipt/render \
  -H "Authorization: Bearer $MAIL_API_KEY" -H "Content-Type: application/json" \
  -d '{"version": 1, "data": {"customer": {"firstName": "Sara"}}}'
```

It answers with `subject`, `preview`, `html`, `text` and `version`. Without `"version"`, the
newest one is used, so **name it in your app**: after a field is added, an app that names no
version is refused until it sends that field too.

| Request | Answers with |
|---|---|
| `POST /api/v1/templates/<name>/render` | The email, filled with `data` |
| `GET /api/v1/templates` | The published templates |
| `GET /api/v1/templates/<name>/schema` | JSON Schema of the data one takes (`?version=1` for an older major version) |

| Status | When |
|---|---|
| 401 | Key missing, wrong or revoked |
| 404 | No published template of this name and version in the key's workspace |
| 413 | Request over 1 MB |
| 422 | The data does not match the fields. `issues` lists each one |
| 429 | Over 600 requests a minute with one key, or over 32 waiting at once for one workspace. `Retry-After` says how long to wait |

[examples/send-receipt.mjs](examples/send-receipt.mjs) asks for a receipt and sends it to
Mailpit.

"Export" writes a published version as Handlebars, Liquid, or HTML filled with its sample data,
for a service that sends the email itself. Services accept different parts of these languages,
so try the files there before relying on them: the Handlebars files use `as |item|`, `@root`
and `lookup`.

### Pictures

A workspace can upload PNG, JPEG and GIF pictures of up to 2 MB, 5000 pixels a side and 16
million pixels, 100 of them or 50 MB in all. SVG and WebP are refused: not every email client shows them. A file
is judged by what it holds, never by its name.

What a camera or an editor wrote into it, such as where and when a photo was taken, is taken
out before it is kept, along with anything after the end of the picture. Nothing is drawn
again, so it looks as it did; the note of which way up a photo goes stays. Pictures uploaded
before this was added are as they were sent: upload one again to clean it.

Each is served to anyone who has its address, because whoever reads an email is signed in to
nothing. Without a public address for the store (below) that is `ORIGIN/images/<id>`, so
`ORIGIN` must be an address that readers of your emails can reach, and emails sent before it
changes lose their pictures.

They are kept in `apps/server/data/images`, or in the folder `IMAGE_DIR` names. To keep them
in an S3-compatible store instead, set `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`,
`S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY` (see `apps/server/.env.example`). Changing
where they are kept does not move the pictures already there. [Garage](https://garagehq.deuxfleurs.fr)
is one such store.

`S3_PREFIX` puts every file under a folder of its own, so that a bucket can be shared. Where
anyone can read the bucket, set `S3_PUBLIC_URL` to the address: emails then name each picture
there, `<S3_PUBLIC_URL>/<S3_PREFIX><id>`, and the built-in icons are copied there when the app
starts. A deleted picture can stay readable for as long as a CDN keeps its copy.

The icons for social links are drawn by `pnpm --filter @mail/web icons` and built into the
server, at `ORIGIN/icons/<name>.png`, and at the store's public address where it has one.

`pnpm test:web` tests it. It needs `docker compose up -d` and, once,
`pnpm --filter @mail/web exec playwright install chromium`. It empties the `mail_test`
database. To run it against an S3-compatible store instead of a folder, set `TEST_S3_ENDPOINT`,
`TEST_S3_BUCKET`, `TEST_S3_ACCESS_KEY_ID` and `TEST_S3_SECRET_ACCESS_KEY`, and if the store
wants them `TEST_S3_REGION` and `TEST_S3_PREFIX`.

## Put it on a server

`deploy/compose.yaml` runs the app and its database in Docker on one Linux server. You need
Docker with Compose, a domain name that leads to the server, and a mail server that delivers.

```sh
git clone https://github.com/nematollahi1999/ESend.git && cd ESend
cp deploy/.env.example deploy/.env && chmod 600 deploy/.env
# Fill in deploy/.env.
docker compose -f deploy/compose.yaml --profile https up -d --build
```

The `https` profile runs [Caddy](https://caddyserver.com), which gets the certificate for
`DOMAIN` and needs ports 80 and 443. If the server already has a proxy, leave out
`--profile https` (here and below) and have the proxy send the domain to
`http://127.0.0.1:3040`. It must append the visitor's address to `X-Forwarded-For`, or the
limits on tries count everyone together.

Then open your address and sign up. **Anyone who can reach it can sign up**, so where that
matters, limit who can reach it.

The app is one container: the server and the renderer, with the renderer reachable only from
inside it. The database and the uploaded pictures are in Docker volumes.

**Update** with the newest code. The database is brought up to date as the app starts, and an
older version of the app may not work with it afterwards, so back up first:

```sh
git pull
docker compose -f deploy/compose.yaml --profile https up -d --build
```

**Back up** the database and the pictures, and keep `deploy/.env` somewhere safe. With the
pictures in an S3-compatible store, back the store up instead of the folder.

```sh
docker compose -f deploy/compose.yaml exec -T postgres pg_dump -U mail -Fc mail > backup.dump
docker compose -f deploy/compose.yaml cp app:/data/images ./backup-images
```

**Restore** into a server that is running, which replaces what it holds:

```sh
docker compose -f deploy/compose.yaml stop app
docker compose -f deploy/compose.yaml exec -T postgres pg_restore -U mail -d mail --clean --if-exists < backup.dump
docker compose -f deploy/compose.yaml cp ./backup-images/. app:/data/images
docker compose -f deploy/compose.yaml run --rm --no-deps --user root app chown -R node:node /data/images
docker compose -f deploy/compose.yaml start app
```

`docker compose -f deploy/compose.yaml logs app` shows what the app says. To stop everything,
run `docker compose -f deploy/compose.yaml --profile https down`: without the profile, the
proxy would be left running. The data is kept, unless you add `-v`, which deletes it.

## Command line

Needs only Node.js and pnpm.

```sh
pnpm mail preview    # the builder over the files, at http://localhost:3030
```

## Visual builder

`pnpm mail preview` opens it. Create a template from a starting point (Blank, One-time code,
Invoice created, Server reinstall, an invoice with a list of items, or Password reset), add
blocks from the left, change them on the right, and press Save. Blocks can be dragged, or
moved from the structure list with the keyboard (Alt and the arrow keys, Delete). Data
fields are added under "Data fields" and put into a text or an address with the + button in it.

The Table block has any number of columns, each with its own heading, alignment and text
style. Its rows are typed by hand, or there is one for each entry of a list, such as the
lines of an invoice.

A visual template is a folder with `design.json` and `sample.json`. It uses the same
blocks and compiler as a coded one, so `build`, `check`, `export` and `test-send` work on
both. Commit these folders like any other source.

This builder works on the files in this repository: it has no sign-in, database or history, and
answers only to this computer. It does not yet do: converting a design to code, loops other than a
table's rows, bold or links inside a sentence, or renaming and deleting templates (rename or delete
the folder). It has no image upload or design system editing: those belong to the web app. Coded
templates are preview only.

## Workspaces

A workspace is one app: its design system, its templates and its saved styles. Choose it at the top
left of the builder. `jump` holds the OperaVPS emails.

```
workspaces/jump/
  workspace.ts          name, design system, saved styles, starting points, merge fields,
                        field mappings
  design-system.ts      brand, colours, fonts, type scale, spacing, shape, components
  images/               PNG copies of the SVG images, not yet hosted
  merge-fields.ts       data its app sends, besides a ready list such as WHMCS
  starters.ts           what "New template" offers besides the common ones
  templates/<name>/     this app's emails
  blocks/<Block>.svelte optional: its own version of a block
templates/<name>/       emails that several apps share
```

**Add a workspace.** A name is enough. The app gets a plain look.

```ts
// workspaces/qobly/workspace.ts
import { defineWorkspace } from '@mail/core/workspace';

export default defineWorkspace({ name: 'Qobly' });
```

**Its design system** holds every brand and visual value its emails are drawn with. Blocks
write no size, spacing or corner of their own. Set only what differs from the plain one; a
change reaches every template of the workspace and no other.

```ts
export default defineWorkspace({
  name: 'Qobly',
  designSystem: {
    brand: { logo: { src: 'https://qobly.example/logo.png', width: 40, alt: 'Qobly' } },
    colors: { brand: '#7c3aed' },
    fonts: { heading: ['Georgia', 'serif'] },
    spacing: { section: { x: 28 } },
    shape: { radius: { card: 4, button: 0 } },
  },
});
```

| Group | What it holds |
|---|---|
| `brand` | Name, logo, home address, backdrop and divider pictures, the band of colour behind the header, footer lines and social links |
| `colors` | Six hex digits for each colour role |
| `fonts` | Body, heading, label and code, each a list from an allowed set, ending in `sans-serif`, `serif` or `monospace` |
| `type` | Sizes, line heights and weights |
| `spacing` | The spacer's scale, the email's width, the card's padding and the space under blocks |
| `shape` | Corner radius and border widths |
| `components` | Card, button, badge, notice, table, code box, divider, link list and footer |

`packages/core/src/design-system.ts` lists every value and its limits, and the plain values.
A value outside them stops the build with a message that names it.

**Saved styles** change one block without code. The builder lists them under "Style".

```ts
  variants: [
    {
      block: 'Button',
      name: 'pill',
      label: 'Pill',
      base: 'secondary', // optional: the built-in style it starts from
      style: { shape: { radius: { button: 22 } } },
    },
  ],
```

A style can change `type`, `shape`, `components` and `spacing.gap`, `.header` and `.footer`,
for that block only. Colours, fonts and the email's width stay the workspace's. It can be
saved for Header, Footer, Heading, Text, Button, CodeBox, Table, Divider, Notice and Links.

**Own blocks**, for what data cannot say. A file in `blocks/` replaces the built-in block of
the same name in that workspace's visual templates. It takes the same properties as the one
in `packages/blocks/src`. These can be replaced: Container, Header, Section, Footer, Heading,
Text, Button, CodeBox, Notice, LinkList, LinkNote, Image, Divider and Spacer.

Not possible yet: a workspace block of a new kind, with its own entry in the builder's
panel, and replacing the parts of a table. Coded templates import `@mail/blocks` directly,
so a `blocks/` file does not reach them. These files are code that runs on your computer:
review them like any other source.

**Merge fields.** The data the workspace's app puts into an email when it sends it. In the
builder, every text and address that goes into the email has a **+** button. It opens a list
you can search: the template's own fields, then what the app sends. The chosen field appears
as a tag where the cursor was. A list table and a condition offer the app's lists and
true/false fields in their own drop-downs. A field is added to the template's data fields
when it is first used, under the name the app uses.

An address is either typed or one link field. It cannot mix the two, as in
`https://example.com/invoices/` followed by a number: the app has to send the whole address.

```ts
import { whmcsMergeFields } from '@mail/core/catalogs/whmcs';
import { defineWorkspace } from '@mail/core/workspace';

export default defineWorkspace({
  name: 'Shop',
  mergeFields: [
    ...whmcsMergeFields, // leave this out if the app is not a WHMCS
    { name: 'Orders', fields: [{ name: 'order_number', label: 'Order number', type: 'text', example: 'A-1001' }] },
  ],
});
```

A type is `text`, `url`, `boolean` or `list`, and a list also names the parts of its entries
in `fields`. The WHMCS list is in `packages/core/src/catalogs/whmcs.ts`. WHMCS publishes no
full one, so a field marked `?` comes from an old community list: check it under a template
in your WHMCS before you send. Fields that hold HTML and card details are left out. Picking
WHMCS fields does not give you a WHMCS export yet.

**Share a template.** Put it in `templates/` and name it in each workspace:
`shared: ['password-reset']`. It is built in each workspace's look.

## Commands

| Command | Does |
|---|---|
| `pnpm mail build [template]` | Writes `email.html`, `email.txt` and `compiled.json` to `dist/<workspace>/<template>/` |
| `pnpm mail preview [--port 3030]` | The visual builder, and at `/preview` coded templates with live reload |
| `pnpm mail check [template]` | Checks schemas, sample data, CSS and size |
| `pnpm mail test-send <template> --to <address>` | Sends it, filled with sample data |
| `pnpm mail export <template> --target <handlebars\|liquid\|html>` | Writes it to `dist/exports/` |

Name a template by itself or as `<workspace>/<name>`. `--workspace <name>` limits a command
to one app.

`test-send` reads `.env` (copy `.env.example`). Without one it uses Mailpit on port 1025:

```sh
docker run --rm -p 127.0.0.1:1025:1025 -p 127.0.0.1:8025:8025 axllent/mailpit
```

## Exports

Each export is four files in `dist/exports/<workspace>/<template>/<target>/`: `email.html`,
`email.txt`, `subject.txt` and `preview.txt`. `--target html` fills the email with
`sample.json`, or with `--data <file.json>`.

A workspace's own templates are exported with their field names as they are. A shared
template is exported for an app with `--workspace <name>`, and then every field it needs is
mapped to the app's name in `workspace.ts`:

```ts
import { defineWorkspace } from '@mail/core/workspace';

export default defineWorkspace({
  name: 'Shop',
  shared: ['invoice'],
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

A template is a folder in `workspaces/<name>/templates/` (or `templates/`, to share it),
named with small letters and hyphens, with four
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
pnpm test:visual   # browser tests of the emails and the builder (first: pnpm exec playwright install chromium)
pnpm lint
pnpm typecheck
```

If a change to compiled output is intended, update the saved copies with `pnpm test -u`
and read the difference before committing.

The preview reloads templates and blocks. After changing `packages/core`, the builder
(`packages/builder`) or the command line, restart it.

`@mail` is a placeholder name. To rename it, replace `@mail/` across the repository and
run `pnpm install`.

## License

[MIT](LICENSE)
