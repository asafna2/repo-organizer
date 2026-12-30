# Privacy

Repo Organizer for GitHub has no server and no analytics. It talks only to the GitHub API
(`api.github.com`), with a token that you create, and everything you add stays in your browser
unless you choose to copy it somewhere: to a file you export, or to a Gist of your own.

## What the extension stores, and where

Everything is stored in your browser profile, in the extension's own storage (IndexedDB and
`chrome.storage.local`). Other websites and other extensions cannot read it.

- **What GitHub says about your repositories**: the repositories you starred and the ones you own,
  with their names, descriptions, topics, languages, star counts and dates, private ones included.
- **What you add**: tags, folders, notes and their earlier versions, links, follow-up dates,
  repositories saved in the extension, and your settings.
- **Its own records**: the undo history (the last 20 actions of the past 7 days), the copies it
  takes before a restore or an import, and the state of the Gist sync when it is on.
- **Your token**, and the login of the GitHub account it belongs to.

## Your token

- It is stored only in this browser, encrypted with a key that the extension keeps in its own
  database, in the same browser profile. That makes the token hidden, not secret: anyone with
  access to this browser profile can recover it. This is why the extension asks for few permissions and a short
  expiration (90 days or less).
- It is sent to no server except `api.github.com`.
- It is never written into the JSON export or the Gist.
- The code the extension runs on `github.com` pages cannot read it. The build checks that the
  token's storage keys never appear in that code.
- You can revoke it at any time on GitHub, in
  [Settings, Personal access tokens](https://github.com/settings/personal-access-tokens).

## What goes over the network

- **To `api.github.com`**, with your token:
  - reading your profile, your stars, your repositories and the repositories you ask about;
  - starring and unstarring, only when you do it and only if the token allows it;
  - reading your GitHub Lists, only when you import them;
  - looking through your gists for an earlier backup of the extension, read only, after you
    connect a token and on the restore screens;
  - reading and writing the extension's own Gist, while the Gist sync is on.
- **On `github.com` pages**, the extension reads the page you are on to find the repository links
  it marks and the place for its panel. Two things from a page go to `api.github.com`, and
  nothing goes anywhere else: on a user's or an organization's page, its name, to show how many
  of its public repositories are in your library; and when you save a repository from its page,
  that repository's name, to read its details.
- **Nothing else.** The fonts are bundled with the extension, and there are no trackers, no error
  reports and no usage statistics.

## The Gist sync

The Gist sync is off until you turn it on. When it is on, your tags, notes, folders, links,
follow-ups and saved repositories are kept in a secret Gist on your own GitHub account, so your
other browsers can show the same library.

A secret Gist is not private: anyone who has its address can read it, and GitHub keeps every
earlier version of it until you delete the Gist. A device that knows a repository is private
leaves its name, and the links that point to it, out of the Gist. Everything else goes as you
wrote it: tag and folder names (folders made from your GitHub Lists included), notes, link titles
and follow-up reasons.

## The export file

An exported file holds your tags, notes, folders, links, follow-ups and saved repositories, the
names of your private repositories, and the address of every link, including share links that
anyone who has them can open. It never holds your token. Keep the file private.

## A tag's file

A tag's file is made to be shared. It holds the tag's name and color, and the names of its
repositories that GitHub says are public at the moment of the export, with the notes and links you
choose to include. Before the file is made, the extension asks `api.github.com` about each
repository of the tag, and about every GitHub repository its notes and links lead to. A private
repository stays out, and so does a note or a link that names one, or that leads to a repository
GitHub does not confirm as public. A tag whose own name names one makes no file. The file never
holds your token, your folders or anything of your other tags.

GitHub cannot tell whether a name written on another site belongs to someone's private repository,
and a note can hold something you wrote only for yourself. So the form lists the notes and links
that go in, and lets you leave them out.

## Notifications

Browser notifications for follow-ups are optional. The extension asks for the permission only
when you turn them on.

## Removing your data

Removing the extension from the browser deletes everything it stored in that browser. If the Gist
sync was on, delete the Gist on GitHub as well, and revoke the token there.
