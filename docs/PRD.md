# PRD: Email template platform

Version 2.0, 24 December 2026, with the backend changed to Go on 26 December 2026. Written for Claude Code to build from, and for the owner to review.

This replaces version 1.0, which described an internal staff tool. See [PRD-CHANGES.md](PRD-CHANGES.md).

## 1. How to work through this document

- Build **one milestone at a time**, in order. Do not start work from a later milestone early.
- A milestone is finished only when every item under **Done when** passes. Run the tests and show the results. Do not claim a pass you have not run.
- Each milestone ends with an **Owner check**. Stop there, list what the owner has to do, and wait for a clear go-ahead.
- If something here turns out to be wrong or impossible, stop and say so. Do not quietly build something else.
- Items marked **Default** are choices the owner has not confirmed. Follow them, and mention them at the next Owner check.

## 2. What we are building

A web app for transactional emails. A person signs in and creates a **workspace** for one of their websites or apps. The workspace has its own **design system** and starts with a full set of blocks and starter templates. They design emails visually, publish them, and their app sends them with its own data.

Two workspaces must be able to look like two different products, not one product in two colours.

| Step | What happens |
|---|---|
| Create a workspace | It gets a default design system, every built-in block and the starter templates |
| Set the design system | Brand, logo, colours, fonts, type sizes, spacing, corners, button and card styles |
| Design a template | Arrange blocks, insert data fields, preview with sample data |
| Publish | A version is compiled and stored, with placeholders for the data |
| Use it | Their app calls the API with data, or they download an export |

**Default:** anyone can sign up, and each account sees only its own workspaces. There is no billing yet.

### Goals

1. A workspace's design system changes the shape, spacing, sizes and colours of all its emails, from one place.
2. A new workspace can publish a good-looking email without writing code.
3. No workspace can read or change anything that belongs to another.
4. The same template and data produce the same email through the API and every export.
5. Emails display correctly in the clients listed in section 9.

### Not included

- Marketing campaigns, contact lists, open or click tracking.
- Running our own mail server.
- Billing.
- A free-form designer. Emails are built from blocks.
- Identical looks in every client. The layout must hold, and details such as shadows may be lost.

## 3. Key terms

| Term | Meaning |
|---|---|
| **Workspace** | One website or app: its design system, templates, images, members and API keys |
| **Design system** | A workspace's brand and visual values. In today's code this is the smaller `Theme` |
| **Block** | A Svelte email component with typed settings, such as Button or ItemList |
| **Variant** | A workspace's saved settings for a block, stored as data |
| **Template** | Blocks arranged for one purpose, such as a receipt, with its data fields |
| **Version** | A published, unchanging copy of a template and the design system it was built with |
| **Compiled template** | Email-safe HTML, subject and plain text, still holding placeholder tokens |
| **Fill** | Replacing tokens with real data |
| **Export** | Replacing tokens with another template language's syntax |

## 4. Stack

Current npm versions were checked on 22 December 2026. Use the newest patch of the same major version and commit the lockfile.

| Part | Choice | Version checked |
|---|---|---|
| Runtime | Node.js 26 LTS | 26 |
| Repository | pnpm workspaces | 12 |
| Language of the email engine and builder | TypeScript, strict mode | 7.1 |
| Language of the backend | Go | 1.27 |
| Templates | Svelte 5 server rendering | 5.63 |
| CSS | Tailwind 4 through `@tailwindcss/node` | 4.3 |
| CSS processing | `postcss`, `juice` | 8.5, 12.2 |
| Schemas | Zod | 4.6 |
| Plain text | `html-to-text` | 10.0 |
| Web app and API (Milestone 2) | A Go server: `net/http` and `html/template` | 1.27 |
| Database (Milestone 2) | PostgreSQL with `pgx`, migrations as SQL files | |
| Sign-in (Milestone 2) | Our own, in Go: argon2id from `golang.org/x/crypto`, sessions in the database | |
| Drawing emails for the server | A private Node service around `packages/core` | |
| Images (Milestone 3) | S3-compatible storage | |
| Code editor (later) | CodeMirror | 6 |
| Tests | Vitest, Playwright, Mailpit | 5.1, 1.66 |
| Hosting | Docker on a normal server, not serverless | |

Do not add Redis, a separate queue service (background jobs live in a PostgreSQL table), more services than the Go server and the Node renderer, a CSS framework other than Tailwind, or a ready-made email builder. Ask before adding any other significant dependency.

**Two processes, one public (26 December 2026).** The owner chose Go for the backend. The email engine is TypeScript and Svelte, so it stays in Node, as a renderer that only the Go server can reach. The renderer has no database and no secrets, and logs nothing it is sent. All accounts, data and access rules are in Go. The visual builder is built into static files that the Go server serves.

## 5. Repository layout

`@mail` is a placeholder name. Keep it in one place so that it is easy to rename.

```
packages/
  core/          compiler, fill, exports, schema helpers. No web or database code.
  blocks/        Svelte email components and the visual design format
  builder/       the visual editor
  cli/           build, preview, check, export, test-send
apps/server/     the Go server: pages, API, database, sign-in (from Milestone 2)
apps/web/        what the server needs from TypeScript: the renderer, the builder's page, browser tests
templates/       file templates that several file workspaces share
workspaces/      file workspaces, for development and tests
tests/smarty/    PHP container that runs real Smarty
```

**Rule:** `core` must not import from `cli` or `web`. The command line, the renderer and the editor all call the same `core` functions. The Go server asks the renderer; it does not reimplement them.

**Default:** the command line and file workspaces stay as developer tools and test fixtures. The web app keeps its data in the database. `workspaces/jump` becomes seed data.

## 6. Template language

Svelte's own `{#if}` and `{#each}` run when we compile. The customer's data only arrives later, when an app sends the email. So anything that depends on customer data uses these components:

| Purpose | Component |
|---|---|
| Value | `<Var name="customer.firstName" />` |
| Condition | `<If field="paid">…{#snippet otherwise()}…{/snippet}</If>` |
| Loop | `<Each items="items" as="item">…</Each>` |
| Value inside an attribute | `href={v('invoice.url')}` |

Svelte's `{#if}` and `{#each}` are allowed for layout only, never for customer data.

### Rules

- **Conditions take real true/false fields only.** The template languages disagree on whether `0`, `""` and empty lists count as true.
- **No formatting in templates.** Apps send dates and prices as finished text, such as `"$42.00"`.
- **Loops go one level deep.** No loop inside a loop. (Default)
- **Field types:** text, true/false, URL, and list of objects. A fifth type, `html`, is inserted without escaping and must be marked explicitly in the schema.
- **Compile fails** if a template uses a field that its schema does not define.
- **Missing data:** a missing required field is an error that names the field. A missing optional field becomes empty text.

### Tokens

Compiled templates hold neutral tokens, never a target's syntax:

| Token | Written as |
|---|---|
| Value | `[[v:customer.firstName]]` |
| Condition | `<!--tpl:if paid-->` `<!--tpl:else-->` `<!--tpl:/if-->` |
| Loop | `<!--tpl:each items item-->` `<!--tpl:/each-->` |

Conditions and loops are HTML comments because plain text between table rows is moved out of the table by HTML parsers. Keep the comment wrapper in the exported files too, for the same reason.

### What each export produces

```
WHMCS (Smarty)
  value       {$client_first_name|escape:'html'}
  condition   <!--{if $paid}--> … <!--{else}--> … <!--{/if}-->
  loop        <!--{foreach $invoice_items as $item}--> … <!--{/foreach}-->

Handlebars
  value       {{customer.firstName}}
  html value  {{{field}}}
  condition   <!--{{#if paid}}--> … <!--{{else}}--> … <!--{{/if}}-->
  loop        <!--{{#each items as |item|}}--> … <!--{{/each}}-->

Liquid
  value       {{ customer.firstName | escape }}
  html value  {{ field }}
  condition   <!--{% if paid %}--> … <!--{% else %}--> … <!--{% endif %}-->
  loop        <!--{% for item in items %}--> … <!--{% endfor %}-->
```

In Smarty, an `html` value is written without the escape modifier. Whether WHMCS allows that modifier is unconfirmed (the WHMCS export is parked).

## 7. Compile pipeline

`compile(template, theme)` in `core` runs these steps in this order. Each step is its own function with its own tests.

1. **Load** the template through Vite with the Svelte plugin (`ssrLoadModule`).
2. **Render** with `render()` from `svelte/server`.
3. **Remove Svelte's marker comments** while keeping `tpl:` tokens and Outlook comments.
4. **Collect classes** and build CSS with `compile()` from `@tailwindcss/node`, using the workspace's `@theme`.
5. **Flatten the CSS:** unwrap `@layer`, remove `@property` and `@supports`, and replace theme variables.
6. **Inline** with `juice`.
7. **Resolve what is left on each element:** `--tw-*` variables, `calc()`, `rem` to `px`, `oklch()` and `color-mix()` to hex, and logical properties such as `padding-inline` to left and right.
8. **Media queries:** move them to one `<style>` in the head, as described below.
9. **Check CSS** against the allowed list and report errors and warnings.
10. **Wrap** in a full HTML document with language, direction, `color-scheme`, and hidden preview text.
11. **Create the plain-text version.**

The result is `{ html, text, subject, preview, schema, diagnostics }`.

### Facts already tested

A prototype of steps 1 to 7 and all three exports was run on 22 December 2026 with Svelte 5.63.0, Tailwind 4.3.5, juice 12.2.9, Smarty 4.5.5, Handlebars 4.7.10 and LiquidJS 10.31.1. Treat these as known, and add a regression test for each:

1. **`juice` applies no styles, with no error, if step 5 is skipped.** Tailwind 4 wraps its CSS in `@layer`, and `juice` ignores it.
2. **`juice` can write `bgcolor="var(--color-white)"`.** Turn off its automatic table attributes (`applyAttributesTableElements`, `applyWidthAttributes`, `applyHeightAttributes`) and add `bgcolor` and `width` ourselves after step 7.
3. **`postcss-calc` left results such as `calc(16px)` and `calc(1.25 / .875)`.** Write a small evaluator, or unwrap the results.
4. **Handlebars escapes HTML by default. Smarty and Liquid do not.** The exports must add escaping, as shown in section 6.
5. **Compact CSS such as `{.a{color:red}}` crashes Smarty.** Wrap every `<style>` in `{literal}…{/literal}` in the Smarty export.
6. **Loop tags inside HTML comments worked in all three languages.**

Also known:

- Svelte removes HTML comments written by hand. Outlook comments must go through `{@html}`.
- Any setting placed inside `{@html}` must be escaped first. Provide one helper in `core`, and use nothing else.
- `juice` does not touch HTML inside Outlook comments, so blocks write those styles themselves.

### Media queries

- Convert `(width >= 40rem)` to `(min-width: 640px)`.
- Add `!important`, because inline styles win otherwise.
- Rename classes such as `sm:px-10` to simple names such as `r1`, and remove every class that is no longer used.
- The email must be readable with the whole `<style>` removed.

### Allowed CSS

- **Error:** flex, grid, `gap`, `position`, transforms, filters, animations, `space-x-*`, `space-y-*`, CSS variables. The message names the class and suggests a block to use.
- **Warning:** shadows, rounded corners, gradients, `hover:`, `dark:`, background images, custom fonts.
- Colours with opacity are mixed against white and give a warning. (Default)

### Plain text

`html-to-text` drops comments, which would lose every loop and condition. Convert `tpl:` comments to text markers before running it, and back to tokens after. Do not HTML-escape values in plain text or in the subject. Remove line breaks from subject values.

## 8. Security rules (all milestones)

- Every query is limited to a workspace the signed-in person or API key belongs to.
- Users supply data only: design systems, designs, text, images and field values. Never Svelte, CSS, classes or HTML.
- Never compile or run user-written Svelte in the web server process. `node:vm` is not a sandbox.
- Every design system value is validated: colours are six hex digits, fonts come from an allowed list, numbers have limits, and addresses are `https:`.
- Every value is escaped unless its schema type is `html`. Visual templates cannot declare `html` fields.
- URL fields accept `https:`, `mailto:` and `tel:` only.
- Previews are shown in a sandboxed iframe without scripts.
- Uploaded images are checked by content, not file name. SVG is refused.
- Secrets come from environment variables. Never commit or log them.
- API keys are stored as hashes and shown once.
- Application logs never hold template data, recipient addresses or full API keys.

## 9. Test plan

**Email clients to support** (Default): Gmail on web and Android, Outlook on the web, new Outlook for Windows, classic Outlook for Windows, and Apple Mail on Mac and iPhone. Check light and dark mode.

| Test | Tool | When |
|---|---|---|
| Each pipeline step | Vitest | Every change |
| Compiled output compared with a saved copy | Vitest snapshots | Every change |
| Output contains no `@layer`, `var(`, `calc(`, `oklch(`, `color-mix(`, `rem` or leftover tokens | Vitest | Every change |
| Same data through fill, Smarty, Handlebars and Liquid gives the same email | Vitest with a PHP container | Every change |
| Screenshots at 375 px and 700 px, in two different design systems | Playwright | Every change |
| One workspace cannot reach another's data | Vitest | Every change, from Milestone 2 |
| Real clients | Owner, using `test-send` | End of Milestones 1 and 3 |

Compare exports after parsing the HTML, not as strings, because each language writes escaped characters differently. The shared test data must include `<b>`, `&`, both quote marks, `{`, `}`, `$`, Persian text, an empty list, and a false condition.

## 10. Milestones

### Where the code is now

Built and tested: the compiler pipeline, `fill`, the blocks, Handlebars, Liquid and HTML exports, the command line, file workspaces, merge fields, and a local visual builder with no sign-in or database. A Smarty writer exists but `whmcs` is not offered as a target.

Never done: a check of any email in real clients.

### Milestone 1: Design system

No web app yet. This is the part that decides whether the product works.

**Build**

- Replace `Theme` with a design system that covers:

| Group | Values |
|---|---|
| Brand | Name, logo, home address, footer lines and social links |
| Colours | The current colour roles |
| Fonts | Body, heading, label and code fonts, each with a fallback |
| Type scale | Sizes, line heights and weights for headings, body and small text |
| Spacing | A spacing scale, card padding, gaps between blocks, content width |
| Shape | Corner radius for card, button, code box and notice; border widths |
| Components | Button, card, notice, table, divider and code box styles |

- Every block reads these values. No sizes, spacing or corners are written into a block.
- Nothing brand-specific stays in `packages/`. OperaVPS's backdrop, divider and name accent become optional settings.
- Variants: a workspace's saved block settings, stored as data. They replace `blocks/*.svelte` in the hosted app.
- A second file workspace whose look differs strongly from `jump`.
- PNG versions of the `jump` SVG images. **The owner supplies or approves them.** Gmail and classic Outlook do not show SVG.

**Done when**

- The two workspaces build the same template with different spacing, type sizes and shapes, not only colours.
- Changing one spacing or radius value changes every template in that workspace and no other.
- The `jump` emails look as they did before, apart from the image format.
- A test fails when a block has a hard-coded size, apart from a short, listed set of exceptions.
- An invalid design system fails with a message that names the value.

**Owner check:** compare the two workspaces side by side, and send both to the clients in section 9.

### Milestone 2: Web app, accounts and workspaces

**Build**

- A Go server with PostgreSQL and its own sign-in, a Node renderer beside it, plus Docker Compose for local use.
- Sign-up and sign-in with email and password, with email verification and password reset. Locally these go to Mailpit.
- Workspaces, members and roles. **Default:** Owner manages members and keys; Editor edits and publishes.
- Templates stored in the database, edited in the existing visual builder.
- Blocks are bundled when the app is built. The web app must not start a Vite server to draw a design, as `createLoader` does today.

**Done when**

- Tests prove that one account cannot read or change another's workspace, templates or images.
- A person can sign up, create a workspace, build an email and save it in the browser.
- Setup works from a clean copy by following the README.

**Owner check:** create two workspaces in the browser.

### Milestone 3: Design system editor and new-workspace set

**Build**

- A page to edit every design system value, with a live preview.
- A new workspace gets the default design system, all built-in blocks, and starters for verify email, password reset, one-time code, receipt and invitation.
- Image upload to S3-compatible storage.
- Saving variants from the editor.
- **Added on 26 December 2026 at the owner's request:**
  - A setup wizard after a workspace is created: logos, colours, fonts, shape and spacing, social links and footer, review. Every step can be skipped and changed later.
  - A main logo and further named logos, and a header that shows the logo with or without the name.
  - Social links as a block of their own, drawn as pictures or as buttons.
  - A palette worked out from one or two chosen colours, and ready-made choices for corners, spacing and fonts.
  - Saved sections: a group of blocks saved in the builder and inserted again. **Default:** inserting copies it, so changing a saved section leaves emails already made as they are.

**Done when**

- A new workspace has all five starters, and each compiles without errors.
- Changes to the design system show in the preview without a reload.
- Every action works with the keyboard alone.

**Owner check:** someone who does not write code sets up a brand and creates a template without help. Send it to the clients in section 9.

### Milestone 4: Publishing and the render API

**Build**

- Publish, version history, and going back to an older version.
- API keys for each workspace.
- The render API in section 11, and export downloads.

**Rules**

- A published version never changes. It keeps its design, a copy of the design system and the compiled output.
- A design system change never alters a live email until someone publishes.
- Going back publishes the old content as a new version.
- Renaming or removing a field, or adding a required one, creates a new major version. Apps stay on their major version until they choose to move.
- API requests only fill compiled templates. They never compile.

**Done when**

- Tests prove that one workspace's key cannot read another's templates.
- The render API answers within 300 ms for 95% of requests in a local load test with a 20-item receipt.
- A short example in `examples/` fetches an email and sends it to Mailpit.

**Owner check:** connect one real app on a test server.

### Milestone 5: Sending

**Build**

- The send API in section 11.
- Sending domains for each workspace, with the DNS records to add and a check that they are in place.
- A jobs table in PostgreSQL with retries, and a delivery log.
- A suppression list for bounces and complaints.

**Done when**

- The same request with the same idempotency key sends one email.
- A failed send is retried, and a permanent failure is recorded without retrying.
- A workspace cannot send from a domain it has not verified.
- Delivery records are visible only to their workspace and are deleted after 30 days (Default).

**Owner check:** send real emails from a verified test domain.

### Later, only if the owner asks

Do not build these or prepare for them.

- WHMCS export (the Phase 0 spike and checklist stay in `spikes/whmcs/`). Do not offer a `whmcs` target until `docs/whmcs-findings.md` exists.
- Translations and right-to-left layouts.
- A code editor for hand-written templates.
- Billing.
- An SDK that caches templates inside an app.

## 11. API (Milestones 4 and 5)

```http
POST /api/v1/templates/receipt/render
Authorization: Bearer <workspace key>
Content-Type: application/json

{
  "version": 1,
  "data": {
    "customer": { "firstName": "Sara" },
    "items": [{ "description": "Hosting", "amount": "$42.00" }]
  }
}
```

`version` is the major version. Without it, the newest one is used.

```json
{
  "subject": "Your receipt",
  "preview": "Hosting, $42.00",
  "html": "<!doctype html>…",
  "text": "Hi Sara, …",
  "version": "1.3.0"
}
```

`POST /api/v1/templates/{slug}/send` (Milestone 5) takes the same body plus `to`, and an `Idempotency-Key` header. It answers 202 with a delivery id.

| Status | When |
|---|---|
| 200 / 202 | Rendered, or accepted for sending |
| 401 | Key missing, wrong or revoked |
| 404 | Template not found in this workspace |
| 413 | Request larger than 1 MB (Default) |
| 422 | Data does not match the template's fields. Lists each field and its problem |
| 429 | Too many requests for this key |

Also provide `GET /api/v1/templates` and `GET /api/v1/templates/{slug}/schema`, which returns JSON Schema.

## 12. Data model

| Table | Main fields |
|---|---|
| `workspace` | name, slug, status |
| `member` | workspace, user, role |
| `design_system` | workspace, values |
| `variant` | workspace, block, name, settings |
| `template` | workspace, slug, title |
| `template_draft` | template, design, sample data, edited by |
| `template_version` | template, version, design, design system copy, schema, compiled html, text, subject, preview, published by, published at |
| `asset` | workspace, URL, width, height, alt text |
| `api_key` | workspace, name, first characters, hash, last used, revoked at |
| `sending_domain` | workspace, domain, DNS records, verified at |
| `job` | kind, payload, attempts, run after |
| `delivery` | workspace, version, recipient, status, provider id, timestamps |

The server keeps users, sessions and emailed one-time links in its own tables. Passwords, session tokens and link tokens are stored only as hashes. Images are kept for as long as any published version uses them, because sent emails keep pointing at them.

## 13. Open questions for the owner

None of these stops Milestone 1.

1. Will outside customers sign up, or only your own team? The Default above assumes anyone can.
2. Which sending provider: Amazon SES, Resend, Postmark or your own SMTP server? Needed by Milestone 5.
3. Which real app connects first?
4. Are translations and right-to-left layouts (Persian) still wanted, and when?
