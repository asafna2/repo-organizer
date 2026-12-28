# Spikes

These scripts were written before the extension, to test the GitHub API behaviors its design
depends on (PRD.md, "Phase 0 — Spikes"). They have not been run yet: tasks T0.12 to T0.17 of the
PRD are still open, and its spikes log says "Not run yet" with the default the design took for
each. The extension does not use this code.

| Script                                | What it checks                                                                 |
| ------------------------------------- | ------------------------------------------------------------------------------ |
| `s1-lists-token-permissions.ts`       | Which token types can read and write GitHub Lists                              |
| `s2-lists-autostar-replace-all.ts`    | How Lists mutations interact with stars and `starred_at`                       |
| `s3-lists-secondary-limit.ts`         | Whether Lists mutations count against GitHub's secondary rate limit            |
| `s4-user-repos-private-permission.ts` | Which fine-grained setup returns private repositories (read only)              |
| `s5-graphql-overlimit.ts`             | GraphQL `starredRepositories.isOverLimit` against the REST count (read only)  |
| `s6-rest-fields-etag.ts`              | REST fields, ETags and conditional requests (read only)                        |
| `s7-gist-limits.ts`                   | How large a secret Gist can be and still read back whole                       |
| `cleanup.ts`                          | Deletes the Lists and Gists the spikes create (names start with `zz-spike`)    |

Some of them change your GitHub account: S1 to S3 create and change Lists and stars, and S7
creates and deletes secret Gists. Each checks its preconditions and stops before a change it
cannot undo. To run one, copy `.env.example` to `.env` and fill in the tokens it describes (short-lived
ones, revoked afterwards). `node --env-file=.env spikes/<script>.ts` is a dry run that prints the
plan and sends nothing; add `--confirm` to execute it.
