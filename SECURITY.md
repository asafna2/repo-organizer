# Security

## Reporting a problem

Please do not report security problems in a public issue. Report them privately through GitHub:
open the **Security** tab of this repository and choose **Report a vulnerability**.

Include what you found, how to reproduce it, and what an attacker could do with it. You will get a
reply as soon as the report has been read, and credit in the fix if you want it.

## Supported versions

Only the latest version on the `main` branch gets fixes.

## What matters most

The extension keeps a GitHub token and a user's private data in the browser, and it runs code on
`github.com`. The areas below matter most:

- **The token**: how it is stored (encrypted with a key kept in the same browser profile: hidden,
  not secret), that it never reaches a host other than `api.github.com`, and that the code that
  runs on `github.com` pages cannot read it.
- **The code on `github.com` pages**: its UI lives in closed shadow roots, which the page's own
  scripts cannot reach, and it acts only on real clicks, never on events a script dispatched.
- **The Gist sync and the export file**: what they contain, and what a device that knows a
  repository is private leaves out of the Gist.
- **Messages between the parts of the extension**: the background checks the sender and the
  payload of every message with Zod before a handler sees it, and each github.com tab has a budget
  of requests.

How the extension is meant to keep these safe is written down in `PRD.md`, section 3.10.

## Your own token

If you think your token was exposed, revoke it on GitHub at once in
[Settings, Personal access tokens](https://github.com/settings/personal-access-tokens), then
connect a new one in the extension. Your library stays as it is.
