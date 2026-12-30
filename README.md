# Repo Organizer for GitHub

A browser extension that keeps every repository you starred and every repository you own in one
library, with your own tags, folders, notes, links and follow-up dates. There is no server and no
analytics: what you add stays in your browser, unless you turn on the sync through a Gist of your
own or export a file.

**[Download the latest version](../../releases/latest)** for Chrome or Edge, then follow the
[four steps to install it](#from-a-release). No tools are needed.

![The library: every tag at the top, the repositories as cards](docs/screenshots/library.png)

On github.com, a repository in your library shows its folders, tags, note and links at the top of
its page.

![The panel the extension adds to a repository page on github.com](docs/screenshots/github-panel.png)

## What it does

- **One library for your stars and your own repositories.** The first sync reads them straight
  from the GitHub API, with a token you create. Filter by starred, your own, forks or private, or
  save a repository in the extension without starring it.
- **Tags come first.** Every tag is in view at the top of the library, and one press shows its
  repositories. Rename a tag and every repository with it follows. If another tag already has the
  new name, the extension offers to merge the two, and the merge can be undone.
- **Share a tag.** Export one tag to a file, with its repositories, notes and links, and send it
  to anyone. They import it and have the same tag, notes and links in their library. Only public
  repositories go in: the extension asks GitHub at the moment of the export, and a private
  repository stays out, even one of your own, with the notes and links that name it. An import
  adds to what you have, never replaces it, and can be undone.
- **Folders, and a queue for the rest.** File repositories into folders. A repository with no tag
  and no folder is Unsorted, and triage takes you through those one at a time.
- **Notes, links and follow-ups.** Each repository has a note that saves as you type, a list of
  links, and a follow-up date with a reason. Follow-ups that are due show in the library, and
  browser notifications are optional.
- **Bulk actions with undo.** Select many repositories to tag them, file them, give them a
  follow-up, save, unsave or unstar them, with a preview first. The undo history keeps the last 20
  actions of the past 7 days.
- **Suggested tags.** For the repositories you select, the extension suggests tags from their
  GitHub topics and languages. Nothing is tagged until you accept a suggestion.
- **On github.com.** A repository's page shows the extension's panel, framed in light blue:
  whether the repository is in your library, its folders and tags, its note and links, and a way
  to edit them. Save a repository from there, and its tag field opens at once. Your stars and
  repositories tabs show badges, and a user's or an organization's page lets you pick
  repositories to star or save. You can hide it all on any page.
- **Save any page as a link.** From the toolbar button or the context menu, save the current page
  as a link on one of your repositories.
- **Your forks.** A fork of your own shows the tags of its original, and whether it is behind.
- **Your GitHub Lists, as folders.** Import your Lists once, and each becomes a folder. Reading
  Lists needs a classic token with the `user` scope, and the extension keeps one token, so for the
  import you connect such a token in place of the fine-grained one.
- **Search everything.** Names, descriptions, topics, tags, notes, and the titles and sites of
  links, from the keyboard (Ctrl K, or Cmd K on a Mac).
- **Sync between devices, if you want it.** Your tags, notes, folders, links, follow-ups and saved
  repositories can be kept in a secret Gist on your own GitHub account. There is also a JSON
  export and import, and a guided restore.
- **English and Hebrew**, right to left included, in a light and a dark theme.

## A closer look

**A tag's view.** Rename the tag, and every repository with it follows.

![A tag's view with its rename open](docs/screenshots/tag-rename.png)

**A repository's details**: GitHub's facts, then your tags, note, links, folders and follow-up.

![The details of a repository beside the library](docs/screenshots/details.png)

**On github.com**, **Show details** opens the rest of the panel: add or create tags, edit the note,
and add links or rename them, without leaving the page.

![The panel with its details open, on a repository page of github.com](docs/screenshots/github-panel-details.png)

**Triage** goes through the repositories that have no tag and no folder yet.

![Triage of the Unsorted repositories](docs/screenshots/triage.png)

**The dark theme**, which follows your system or your choice.

![The library in the dark theme](docs/screenshots/library-dark.png)

The screenshots show a demo library: well-known public repositories and a made-up account. They
are made by `pnpm screenshots` (see [tests/screenshots](tests/screenshots)).

## Install

The extension is not in the browser stores. Install it from a release, with no tools at all, or
build it from source.

### From a release

**With a coding agent**, the first two steps below take one request: give it the address of this
page and ask it to download the `-chrome.zip` of the latest release and unzip it into a folder you
will keep. Steps 3 and 4 stay with you, since they happen in your browser and the token is
yours to create.

1. Open the [latest release](../../releases/latest) and, under **Assets**, download the file whose
   name ends in `-chrome.zip`.
2. Unzip it into a folder you will keep, for example `Documents\Repo Organizer`. The folder holds
   `manifest.json` and the rest of the extension's files.
3. In Chrome, open `chrome://extensions` (in Edge, `edge://extensions`), turn on **Developer mode**,
   choose **Load unpacked** and pick that folder.
4. Click the extension's button in the toolbar (under the puzzle piece until you pin it) and choose
   **Open dashboard**. The setup there walks you through creating the token. The extension starts
   in English, and the language switch at the top changes it to Hebrew.

**To update**, download the new zip, unzip it into the same folder so that its files replace the
old ones, and press the reload button of the extension on `chrome://extensions`. Your data stays.
Do not remove the extension to update it: removing it deletes everything it stored. Keep the folder
where it is, too: the browser ties an extension loaded this way to its folder, and the same files
loaded from another folder start with an empty library.

### From source

1. Install [Node.js](https://nodejs.org/) 24.15 or later, and pnpm 10:
   `npm install -g pnpm@10.28.1` (or `corepack enable`, if your Node.js comes with Corepack).
2. Clone this repository, then run `pnpm install` in its folder.
3. Run `pnpm build`. The extension is written to `.output/chrome-mv3`.
4. In Chrome, open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and
   pick the `.output/chrome-mv3` folder.
5. Click the extension's button in the toolbar (under the puzzle piece until you pin it) and choose
   **Open dashboard**. The setup there walks you through creating the token. The extension starts
   in English, and the language switch at the top changes it to Hebrew.

**Edge** works the same way from `edge://extensions`: `pnpm build:all` also writes
`.output/edge-mv3`. **Firefox**: `pnpm build:all` writes `.output/firefox-mv3` too, which you can
load as a temporary add-on from `about:debugging`. The end-to-end tests cover Chromium only.

**To update**, pull the latest code, run `pnpm install` and `pnpm build` again, and press the
reload button of the extension on `chrome://extensions`. Your data stays. Do not remove the
extension to update it: removing it deletes everything it stored. Keep the folder where it is, too:
Chrome ties an extension loaded this way to its folder, and the same build loaded from another
folder starts with an empty library.

## The token

The extension reads GitHub with a fine-grained personal access token that only you create. The
setup shows the steps and checks the token before it is used.

![The setup step that asks for the token](docs/screenshots/setup-token.png)

| Permission        | On GitHub's form | Access                      | Used for                                                       |
| ----------------- | ---------------- | --------------------------- | -------------------------------------------------------------- |
| Repository access | Its own section  | All repositories            | Include your private repositories, not only the public ones    |
| Contents          | Repositories tab | Read-only                   | Asked for now, until a test shows whether private repos need it |
| Metadata          | Repositories tab | Read-only (added by itself) | See your repositories, private ones and forks included         |
| Starring          | Account tab      | Read-only                   | Read your stars and when you starred each one                  |
| Starring          | Account tab      | Read and write, optional    | Star and unstar in bulk, with a preview and undo               |
| Gists             | Account tab      | Read and write, optional    | Sync and back up across devices through a secret Gist of yours |

Choose an expiration of 90 days or less. When the token expires, the extension asks for a new one
and keeps your data.

## Privacy

- No server and no analytics. The extension talks only to `api.github.com`.
- Everything you add stays in this browser, unless you turn on the Gist sync or export a file.
- The token is stored only in this browser. It is hidden, not secret: it is obscured, but anyone
  with access to this browser profile can recover it. That is why the extension asks for few
  permissions and a short expiration.
- The token is never sent anywhere except `api.github.com`, never included in the JSON export or
  the Gist, and never available to the code the extension runs on `github.com`.

The details are in [PRIVACY.md](PRIVACY.md). To report a security problem, see
[SECURITY.md](SECURITY.md).

## Development

```sh
pnpm install
pnpm dev            # Chrome with the extension, rebuilt as you edit
pnpm test           # unit and component tests (Vitest)
pnpm e2e            # end-to-end tests in Chromium (Playwright), against a local mock of the GitHub API
pnpm lint           # ESLint
pnpm typecheck      # TypeScript
pnpm format:check   # Prettier
pnpm build:all      # Chrome, Edge and Firefox builds
pnpm screenshots    # the README screenshots, from a demo library
```

The first `pnpm e2e` needs Playwright's Chromium: `pnpm exec playwright install chromium`.

Built with [WXT](https://wxt.dev/) (Manifest V3), React, TypeScript in strict mode, Dexie
(IndexedDB), Zod, Tailwind CSS, Vitest and Playwright.

| Folder              | What is in it                                                                                         |
| ------------------- | ----------------------------------------------------------------------------------------------------- |
| `src/entrypoints`   | The background service worker, the dashboard, the options page, the popup and the github.com script   |
| `src/features`      | One folder per feature: tags, folders, follow-ups, gist-sync, inject and the rest                     |
| `src/shared`        | The database, messaging, the English and Hebrew catalogs, shared UI                                   |
| `tests/e2e`         | Playwright specs and the mock GitHub server they run against                                          |
| `tests/screenshots` | The README screenshots and their demo library                                                         |
| `spikes`            | Scripts written to test the GitHub API before the build, not run yet (see [spikes](spikes/README.md)) |
| `PRD.md`            | The implementation plan. Code comments cite its sections and ids (FR-, D, T, R)                       |

Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md).

## Not affiliated with GitHub

Repo Organizer for GitHub is an independent project. It is not affiliated with, endorsed by or
sponsored by GitHub, Inc. GitHub is a trademark of GitHub, Inc.

## License

[MIT](LICENSE). The bundled fonts are under the SIL Open Font License; their licenses are in
[public/licenses](public/licenses).
