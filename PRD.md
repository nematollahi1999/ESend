# PRD: Email template platform

Version 1.0, 22 December 2026. Written for Claude Code to build from, and for the owner to review.

## 1. How to work through this document

- Build **one phase at a time**, in order. Do not start work from a later phase early.
- A phase is finished only when every item under **Done when** passes. Run the tests and show the results. Do not claim a pass you have not run.
- Each phase ends with an **Owner check**. Stop there, list what the owner has to do, and wait for a clear go-ahead.
- Phase 0 needs the owner's WHMCS. While waiting for its result you may build Phase 1, but not Phase 2.
- If something here turns out to be wrong or impossible, stop and say so. Do not quietly build something else.
- Items marked **Default** are choices the owner has not confirmed. Follow them, and mention them at the next Owner check.

## 2. What we are building

An internal platform where our staff design an email template once, in Svelte and Tailwind, and use it from any app.

| App (example workspace) | How it gets the email | Who sends it |
|---|---|---|
| Online shop (Laravel + Vue) | Render API returns finished HTML | The shop's own mailer |
| CRM (Go + Svelte) | Render API returns finished HTML | The CRM's own mailer |
| WHMCS 9.1 | Smarty export, pasted into WHMCS | WHMCS |
| Anything else | Copy or download HTML, Handlebars or Liquid | Wherever it is pasted |

### Goals

1. One template serves two or more apps without being rebuilt by hand.
2. A brand change is made in one place and reaches every template that uses it.
3. The same template and data produce the same email through every export.
4. Emails display correctly in the clients listed in section 9.

### Not included

- Marketing campaigns, contact lists, open or click tracking.
- Running our own mail server.
- Public sign-up, billing, or outside customers.
- Identical looks in every client. The layout must hold, and details such as shadows may be lost.
- Sending emails for other apps. See Phase 7.

## 3. Key terms

| Term | Meaning |
|---|---|
| **Theme** | A workspace's colours, fonts, logo and spacing |
| **Block** | A Svelte email component with typed settings, such as Button or ItemList |
| **Template** | Blocks arranged for one purpose, such as an invoice, with one data schema |
| **Field mapping** | How one app's field names fill a template's schema |
| **Workspace** | One app: its theme, mappings, keys, and the templates it uses |
| **Compiled template** | Email-safe HTML, subject and plain text, still holding placeholder tokens |
| **Fill** | Replacing tokens with real data |
| **Export** | Replacing tokens with another template language's syntax |

## 4. Stack

Current npm versions were checked on 22 December 2026. Use the newest patch of the same major version and commit the lockfile.

| Part | Choice | Version checked |
|---|---|---|
| Runtime | Node.js 26 LTS | 26 |
| Repository | pnpm workspaces | 12 |
| Language | TypeScript, strict mode | 7.1 (SvelteKit accepts 6.0+ or 7.1+) |
| Templates | Svelte 5 server rendering | 5.63 |
| CSS | Tailwind 4 through `@tailwindcss/node` | 4.3 |
| CSS processing | `postcss`, `juice` | 8.5, 12.2 |
| Schemas | Zod | 4.6 |
| Plain text | `html-to-text` | 10.0 |
| Web app and API (Phase 4) | SvelteKit with `adapter-node` | 3.6 |
| Database (Phase 4) | PostgreSQL with Drizzle | 0.45 stable |
| Sign-in (Phase 4) | Better Auth | 1.7 |
| Images (Phase 4) | S3-compatible storage | |
| Code editor (Phase 5) | CodeMirror | 6 |
| Tests | Vitest, Playwright, Mailpit | 5.1, 1.66 |
| Hosting | Docker on a normal server, not serverless | |

Do not add Redis, a job queue, microservices, a CSS framework other than Tailwind, or a ready-made email builder. Ask before adding any other significant dependency.

If Drizzle 1.0 is stable when Phase 4 starts, use it. Otherwise use the stable 0.45 line, not a release candidate.

## 5. Repository layout

`@mail` is a placeholder name. Keep it in one place so that it is easy to rename.

```
packages/
  core/          compiler, fill, exports, schema helpers. No web or database code.
  blocks/        Svelte email components
  cli/           build, preview, check, export, test-send
templates/
  invoice/
    template.svelte
    schema.ts        Zod schema
    sample.json      sample data, valid against the schema
    meta.ts          title, subject, preview text
workspaces/
  shop/workspace.ts      theme and mappings
  whmcs/workspace.ts
apps/web/        SvelteKit app (from Phase 4)
addons/whmcs/    PHP addon (Phase 7 only)
spikes/whmcs/    Phase 0 files
tests/smarty/    PHP container that runs real Smarty
```

**Rule:** `core` must not import from `cli` or `web`. The command line, the API and both editors all call the same `core` functions.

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

In Smarty, an `html` value is written without the escape modifier. Phase 0 confirms whether WHMCS allows that modifier.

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

## 8. Security rules (all phases)

- Every value is escaped unless its schema type is `html`.
- URL fields accept `https:`, `mailto:` and `tel:` only.
- Secrets come from environment variables. Never commit or log them.
- API keys are stored as hashes and shown once.
- Never compile or run user-written Svelte in the web server process. `node:vm` is not a sandbox.
- Logs never hold template data, recipient addresses or full API keys.

## 9. Test plan

**Email clients to support** (Default): Gmail on web and Android, Outlook on the web, new Outlook for Windows, classic Outlook for Windows, and Apple Mail on Mac and iPhone. Check light and dark mode.

| Test | Tool | When |
|---|---|---|
| Each pipeline step | Vitest | Every change |
| Compiled output compared with a saved copy | Vitest snapshots | Every change |
| Output contains no `@layer`, `var(`, `calc(`, `oklch(`, `color-mix(`, `rem` or leftover tokens | Vitest | Every change |
| Same data through fill, Smarty, Handlebars and Liquid gives the same email | Vitest with a PHP container | Every change, from Phase 2 |
| Screenshots at 375 px and 700 px | Playwright | Every change |
| Real clients | Owner, using `test-send` | End of Phases 1, 2 and 3 |

Compare exports after parsing the HTML, not as strings, because each language writes escaped characters differently. The shared test data must include `<b>`, `&`, both quote marks, `{`, `}`, `$`, Persian text, an empty list, and a false condition.

## 10. Phases

### Phase 0: Prove WHMCS works

**Why first:** the WHMCS export is the part we control least. A WHMCS user has reported that switching its editor between visual and HTML view moved loop tags out of a table. WHMCS also blocks some Smarty code by default.

**Build**

- `spikes/whmcs/invoice.html`: a hand-written invoice email with an item loop inside a table, one condition, one Outlook button, and one `<style>` in `{literal}`.
- `spikes/whmcs/CHECKLIST.md`: short steps for the owner, with space to record each result.

**Owner check** (on a test copy of WHMCS 9.1, never the live one)

| Question | Why it matters |
|---|---|
| Does the email survive paste, save, reopen, visual view, HTML view and save again? | Decides how exports are wrapped |
| Do loop tags inside HTML comments stay in the table? | Decides the loop syntax |
| Is the `escape:'html'` modifier allowed by WHMCS's security policy? | If not, escaping needs another method |
| Do fields arrive already escaped, or holding HTML? | Prevents double or missing escaping |
| Are the names `$client_first_name`, `$invoice_items`, `$item.description` and `$item.amount` correct? | Needed for mappings |
| Does WHMCS add its own header, footer or CSS around the email? | Prevents a double layout |
| Do Outlook comments survive? | Needed for buttons |

**Done when** every question has a recorded answer in `docs/whmcs-findings.md`. If loops cannot survive, stop and discuss alternatives, such as passing finished item HTML through the `EmailPreSend` hook.

### Phase 1: Compiler and first template

**Build**

- The repository, strict TypeScript, linting, tests, and a CI workflow.
- `core`: the pipeline in section 7, the token components in section 6, and `fill(compiled, data)`.
- `blocks`: Container, Section, Row, Column, Heading, Text, Button, Image, Divider, Spacer, ItemList, Header, Footer. Row, Column and Button include Outlook fallbacks. Image requires `alt` and `width`.
- `templates/invoice`, filled with sample data.
- `cli`:

| Command | Does |
|---|---|
| `build [template]` | Writes compiled files to `dist/` |
| `preview` | Local page with live reload, desktop and mobile widths, plain text, and diagnostics |
| `check` | Checks schemas, sample data, CSS and size |
| `test-send <template> --to <address>` | Sends through the SMTP server in `.env`, with Mailpit as the default |

**Done when**

- All tests in section 9 for this phase pass, including one for each tested fact in section 7.
- A template with `class="flex"` fails with a helpful message.
- An unknown field name fails the build and names the field.
- The filled invoice is under 100 KB with 20 items. Gmail clips larger emails.

**Owner check:** send the invoice to each client in section 9 and approve how it looks.

### Phase 2: Exports

**Build**

- Exports for WHMCS (Smarty), Handlebars, Liquid, and plain filled HTML.
- `export <template> --target <name> [--workspace <name>]` in the command line.
- Field mappings in `workspaces/<name>/workspace.ts`, including conditions that need an expression in the target app. Phase 3 adds themes to the same file.

```ts
whmcs: {
  'customer.firstName': 'client_first_name',
  'items': 'invoice_items',
  'paid': { condition: '$invoice_status eq "Paid"' },
}
```

- `templates/password-reset`, to prove that the blocks are reusable.
- A comment in each export with the template name and version, so that old copies can be recognised.
- `tests/smarty`: a container that renders exports with real Smarty.

**Done when**

- The test that compares all exports passes for both templates.
- Exporting fails if a mapping is missing a required field, and names it.
- The WHMCS export follows every finding in `docs/whmcs-findings.md`.

**Owner check:** paste both exports into the test WHMCS, send them, and confirm that real data appears.

### Phase 3: Workspaces and languages, as files

**Build**

- `workspaces/<name>/workspace.ts` with a theme, mappings, and the list of templates used. Invalid files fail with a clear message.
- One shared template built with several themes.
- Translations: wording in `messages/<locale>.json` beside each template, chosen at compile time.
- Right-to-left layouts: the compiler sets `dir="rtl"` and turns start/end spacing and alignment into the correct side.
- Example workspaces: `shop` and `whmcs`.

**Done when**

- Changing one colour in a theme changes every template in that workspace and no other.
- The invoice builds in English and Persian, and the Persian version is correctly mirrored. (Default: these two languages)
- A missing translation fails `check` and names the key.

**Owner check:** the platform is now usable from the command line. Use it for a real email, then decide whether to go on to the web app and whether anything in Phases 4 to 6 should change.

### Phase 4: Web app and render API

**Build**

- `apps/web` with SvelteKit 3, PostgreSQL, Drizzle and Better Auth, plus Docker Compose for local use.
- Staff sign-in with email and password. New accounts are created by an admin. (Default)
- Two roles: **Admin** manages workspaces, keys and people. **Editor** creates and publishes templates. (Default)
- Pages: workspaces, templates, template detail with preview and exports, versions, API keys, images.
- `publish` in the command line, which uploads compiled templates from Git.
- Publishing, version history, and going back to an older version.
- The render API in section 11.

**Rules**

- A template belongs either to Git or to the web app, never both. Git templates are read-only in the web app.
- Published versions never change. Going back publishes the old content as a new version.
- Renaming or removing a field, or adding a required one, creates a new major version. Apps stay on their major version until they choose to move.
- API requests only fill compiled templates. They never compile.

**Done when**

- Tests prove that one workspace's key cannot read another workspace's private templates.
- The render API answers within 300 ms for 95% of requests in a local load test with the 20-item invoice.
- Short examples in `examples/` show Laravel and Go fetching an email and sending it to Mailpit with their own mailers.
- Setup works from a clean copy by following the README.

**Owner check:** connect one real app on a test server.

### Phase 5: Code editor

**Build**

- CodeMirror with Svelte and Tailwind support, live preview, sample data, and diagnostics shown on the right line.
- Drafts with autosave, kept separate from published versions.
- A separate compile service in its own container, with no network, no secrets, no database access, a read-only file system, and limits on time and memory.
- Previews in a sandboxed iframe without scripts.

**Done when**

- Tests prove that template code cannot read environment variables, reach the network, read other templates, or run past its time limit.
- An endless loop in a template does not slow down the web app or the render API.
- Imports other than our blocks and token components are refused.

**Owner check:** a developer creates and publishes one template using only the browser.

### Phase 6: Visual editor

**Build**

- Arrange blocks by dragging, and with the keyboard. Edit settings in a side panel generated from each block's schema.
- Insert fields from the template's schema with a picker. Nobody types tokens by hand.
- Designs saved as JSON: `{ "block": "Button", "props": {…}, "children": [] }`. The same blocks and compiler turn it into an email.
- "Convert to code", which creates a separate Svelte copy.

**Rules**

- This is not a free-form designer. If a design needs something new, a developer adds a block.
- Hand-written Svelte cannot be opened in the visual editor.

**Done when**

- The invoice can be rebuilt visually, and its output matches the code version apart from the version comment.
- A converted copy compiles to the same output as the visual design.
- Every action works with the keyboard alone.

**Owner check:** someone who does not write code creates and publishes a template without help.

### Phase 7: Later, only if the owner asks

Do not build these or prepare for them.

- **Send API** with a queue, retries, delivery log and SMTP settings for each workspace. Only needed if an app has no mailer of its own.
- **WHMCS addon** that fetches published templates automatically. WHMCS documents an API to list email templates, but we found none to update them.
- **SDK** that caches templates inside an app, so that emails still work if the platform is down.

## 11. Render API (Phase 4)

```http
POST /api/v1/templates/invoice/render
Authorization: Bearer <workspace key>
Content-Type: application/json

{
  "version": 1,
  "locale": "en",
  "data": {
    "customer": { "firstName": "Sara" },
    "items": [{ "description": "Hosting", "amount": "$42.00" }],
    "paid": false,
    "invoice": { "url": "https://example.com/invoices/1" }
  }
}
```

`version` is the major version. Without it, the newest one is used.

```json
{
  "subject": "Your invoice is ready",
  "preview": "Hosting, $42.00",
  "html": "<!doctype html>…",
  "text": "Hi Sara, …",
  "version": "1.3.0"
}
```

| Status | When |
|---|---|
| 200 | Rendered |
| 401 | Key missing, wrong or revoked |
| 404 | Template not found, or not available to this workspace |
| 413 | Request larger than 1 MB (Default) |
| 422 | Data does not match the schema. Lists each field and its problem |
| 429 | Too many requests for this key |

Also provide `GET /api/v1/templates` and `GET /api/v1/templates/{slug}/schema`, which returns JSON Schema.

## 12. Data model (Phase 4)

| Table | Main fields |
|---|---|
| `workspace` | name, slug, theme, status |
| `template` | slug, title, owner (`git` or `web`), workspace (empty means shared) |
| `workspace_template` | workspace, template, major version, field mapping |
| `template_draft` | template, kind (`code` or `visual`), source, edited by |
| `template_version` | template, version, source, schema, published by, published at |
| `compiled_output` | version, workspace, locale, html, text, subject, preview |
| `api_key` | workspace, name, first characters, hash, last used, revoked at |
| `asset` | workspace, URL, width, height, alt text |

Better Auth manages the user and session tables. Images are kept for as long as any published version uses them, because sent emails keep pointing at them.

## 13. Open questions for the owner

None of these stops Phase 0 or Phase 1.

1. Which languages do we need besides English? Persian is assumed.
2. Is email and password sign-in enough, or is single sign-on needed?
3. Which real app connects first in Phase 4?
4. Is a test copy of WHMCS 9.1 available? Phase 0 depends on it.
