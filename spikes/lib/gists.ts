// Naming and matching of the S7 test gists, shared by S7 and cleanup, so the cleanup
// selection cannot drift from what S7 creates (LOW-8).

import { isRecord, SpikeError } from './gh.ts';

export const GIST_DESCRIPTION_PREFIX = 'zz-spike S7 ';
export const GIST_FILE_PREFIX = 'zz-spike-';
const GIST_ID = /^[0-9a-f]{1,64}$/i;

export const gistDescription = (runId: string, label: string): string => `${GIST_DESCRIPTION_PREFIX}${runId} ${label}`;
export const gistFileName = (label: string): string => `${GIST_FILE_PREFIX}${label}.txt`;

export const isGistId = (value: unknown): value is string => typeof value === 'string' && GIST_ID.test(value);

// REST path of one gist. Anything but a plain hex gist id is refused before a request is built.
export function gistPath(id: string): string {
  if (!isGistId(id)) throw new SpikeError('Refused: not a valid gist id.');
  return `/gists/${id}`;
}

export type SpikeGist = { readonly id: string; readonly description: string };

// Selected only if all hold: a valid id, the S7 description prefix, secret (public is
// false), and at least one file, every file name starting with zz-spike-.
export function toSpikeGist(item: unknown): SpikeGist | null {
  if (!isRecord(item)) return null;
  const { id, description, files } = item;
  if (!isGistId(id) || typeof description !== 'string' || !description.startsWith(GIST_DESCRIPTION_PREFIX)) return null;
  if (item.public !== false || !isRecord(files)) return null;
  const names = Object.keys(files);
  return names.length > 0 && names.every((name) => name.startsWith(GIST_FILE_PREFIX)) ? { id, description } : null;
}
