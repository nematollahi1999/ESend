# Note for Claude: the PRD changed on 24 December 2026

**[PRD.md](PRD.md) version 2.0 is the only plan.** Where anything else disagrees with it (old commits, code comments, test names or your memory of this repository), version 2.0 wins. The old version is for history only: `git show b590af4:PRD.md`.

## 26 December 2026: the backend is Go

The owner chose Go for the backend, instead of SvelteKit, Drizzle and Better Auth. PRD section 4 describes the result: a Go server that does everything about accounts and data, and a private Node renderer around the TypeScript email engine. Nothing else about the product changed. The SvelteKit version of Milestone 2 is on the branch `m2-sveltekit`, for reference only.

## Why

The owner said the project was not going the way they wanted. Version 1.0 described an internal tool for staff. The owner wants a web app where a person signs in, creates a workspace for a website, gives it its own design system, and designs transactional emails from ready-made blocks.

## What changed

| Before | Now |
|---|---|
| Internal staff tool, no outside customers | Accounts with isolated workspaces (Default, see open question 1) |
| Phases 0 to 7 | Milestones 1 to 5 |
| Theme: colours, fonts, one radius | Design system: also type scale, spacing, sizes, shapes and component styles |
| Workspaces and templates as files | Database rows. Files remain for development and tests |
| A workspace replaces blocks with its own Svelte | Variants stored as data |
| No sending for other apps | Send API in Milestone 5, with a jobs table in PostgreSQL |
| Never log recipient addresses | Still true for application logs. Delivery records hold them, with a retention limit |
| WHMCS first | Parked |
| Translations, right-to-left, code editor | Parked |

## What still holds

- The compiler, `fill`, neutral tokens, exports and their tests (PRD sections 6, 7 and 9 keep their numbers, because code comments cite them).
- The visual design format and the builder. They move into the web app.
- The stack, the known traps and the security habits in `CLAUDE.md`.

"Phase N" in tests, comments and commit messages means version 1.0. Do not rename them just for tidiness.

## Where to start

Milestone 1, the design system. Nothing in it has been built. The blocks in `packages/blocks/src` have sizes and spacing written into them, in the OperaVPS style.

## Known on 24 December 2026

- `pnpm typecheck` passed. `pnpm test` had 342 of 343 tests passing. The failure came from `workspaces/jump/templates/test/`, an uncommitted template of the owner's with a table that has no list chosen. Leave the owner's uncommitted templates alone.
- The browser tests (`pnpm test:visual`) were not run.
- No email has been checked in a real client.
