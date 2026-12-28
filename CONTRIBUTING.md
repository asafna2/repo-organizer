# Contributing

Thank you for wanting to help. Bug reports, ideas and pull requests are all welcome.

## Before you start

- **A bug**: open an issue with the steps to reproduce it, what you expected and what happened.
  Include your browser and its version. Never paste a token, even an expired one.
- **A feature or a larger change**: open an issue first, so we can agree on the shape of it before
  you spend time on the code.
- **A security problem**: do not open an issue. Follow [SECURITY.md](SECURITY.md).

## Setting up

You need Node.js 24.15 or later and pnpm 10: `npm install -g pnpm@10.28.1`, or `corepack enable`
if your Node.js comes with Corepack.

```sh
pnpm install
pnpm exec playwright install chromium   # once, for the end-to-end tests
pnpm dev                                # Chrome with the extension, rebuilt as you edit
```

`pnpm dev` talks to the real GitHub API, so it needs a token of your own: create one as the setup
describes, with a short expiration. The end-to-end tests never touch GitHub: they run against a
local mock server (`tests/e2e/mock-github-server.ts`).

## Making a change

1. Work on a branch. The git hooks refuse commits and pushes to `main`.
2. Write the test first, watch it fail, then make it pass. Unit and component tests sit next to
   the code they test (`*.test.ts`, `*.test.tsx`); end-to-end tests are in `tests/e2e`.
3. Keep the code in the shape it has: a folder per feature under `src/features`, small functions
   and files, immutable data, input checked with Zod, and errors returned as `Result` values where
   the code around it does so.
4. Before you push, run the checks CI runs (CI also scans for secrets with gitleaks):

   ```sh
   pnpm lint
   pnpm typecheck
   pnpm format:check
   pnpm test:coverage
   pnpm build:all
   pnpm exec web-ext lint --source-dir .output/firefox-mv3 --no-config-discovery
   pnpm e2e
   ```

5. Commit with [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`,
   `docs:`, `test:`, `refactor:` and so on). Commitlint checks the message, and every line of it
   stays within 100 characters.
6. Open a pull request that says what changed, why, and how you tested it.

## Text in the interface

Every piece of text the extension shows comes from the catalogs in `src/shared/i18n/catalog`:
one English file (`*.en.ts`) and one Hebrew file (`*.he.ts`) per area. TypeScript makes sure both
languages have every key. If you do not write Hebrew, put your English text in the Hebrew file as
well and say so in the pull request, and it will be translated before the merge.

The extension's name, description and toolbar title are the exception: they come from
`public/_locales/en` and `public/_locales/he`.

Check your change in both languages: Hebrew runs right to left, so the layout has to hold in both
directions.

## The plan behind the code

`PRD.md` is the implementation plan. Code comments cite its sections ("PRD 3.7") and its ids:
functional requirements (FR-), decisions (D), tasks (T), risks (R) and assumptions (A). When a
comment cites one, the PRD says why the code is the way it is.

## Screenshots

If your change alters what the README screenshots show, run `pnpm screenshots` and commit the new
images in `docs/screenshots`. The library in them is a demo (`tests/screenshots`), never anyone's
real library. One of them loads a public repository page of github.com, so the run needs network
access.

## License

By contributing, you agree that your contribution is licensed under the [MIT License](LICENSE).
