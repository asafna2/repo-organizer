// The pull of a Gist sync (PRD 3.7, T8.06): `GET /gists/{id}`, then the whole text of every
// payload file (a file GitHub cut is read through its raw URL, gist-api.ts), then the payload
// checks (gist-payload.ts). A 404 is checked against the gist list: when the list answers, the
// gist was deleted; when it does not, the token lacks the Gists permission. A public gist is
// refused. Nothing is written here.
import {
  findGistByFile,
  getGist,
  readGistFile,
  type Gist,
  type RawReader,
} from '@/features/github-api/gist-api';
import type { GitHubClient } from '@/features/github-api/http-client';
import { err, ok, type Result } from '@/shared/result';
import {
  DELETED_FAILURE,
  PUBLIC_FAILURE,
  apiFailure,
  isNotFound,
  payloadFailure,
  type SyncFailure,
} from './gist-errors';
import { META_FILE, parsePayload, type ParsedPayload } from './gist-payload';
import { GIST_DESCRIPTION } from '@/features/github-api/gist-api';

export interface Pulled {
  readonly gist: Gist;
  /** The whole text of every payload file, by name. */
  readonly texts: ReadonlyMap<string, string>;
  readonly payload: ParsedPayload;
}

const PAYLOAD_FILE = /^repo-organizer\./u;

/** Why the gist is missing: deleted (the list answers) or out of the token's reach. */
async function missing(client: GitHubClient): Promise<SyncFailure> {
  const listed = await findGistByFile(client, META_FILE, GIST_DESCRIPTION);
  return listed.success ? DELETED_FAILURE : apiFailure(listed.error);
}

/** The gist, or why it cannot be read. */
export async function fetchGist(
  client: GitHubClient,
  id: string,
): Promise<Result<Gist, SyncFailure>> {
  const answer = await getGist(client, id);
  if (!answer.success) {
    return err(isNotFound(answer.error) ? await missing(client) : apiFailure(answer.error));
  }
  return answer.data.data.isPublic ? err(PUBLIC_FAILURE) : ok(answer.data.data);
}

async function readTexts(
  gist: Gist,
  raw: RawReader,
): Promise<Result<ReadonlyMap<string, string>, SyncFailure>> {
  let texts: ReadonlyMap<string, string> = new Map();
  for (const file of gist.files.values()) {
    if (PAYLOAD_FILE.test(file.filename)) {
      const text = await readGistFile(file, raw);
      if (!text.success) {
        // The raw host never sees the token: its failures say nothing about the permission.
        return err({ code: text.error.code, messageKey: text.error.messageKey, disable: false });
      }
      texts = new Map([...texts, [file.filename, text.data]]);
    }
  }
  return ok(texts);
}

export async function pullGist(
  client: GitHubClient,
  raw: RawReader,
  id: string,
): Promise<Result<Pulled, SyncFailure>> {
  const gist = await fetchGist(client, id);
  if (!gist.success) {
    return gist;
  }
  const texts = await readTexts(gist.data, raw);
  if (!texts.success) {
    return texts;
  }
  const payload = parsePayload(texts.data);
  return payload.success
    ? ok({ gist: gist.data, texts: texts.data, payload: payload.data })
    : err(payloadFailure(payload.error));
}
