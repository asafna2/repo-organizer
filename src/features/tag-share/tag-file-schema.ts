// The file of one tag (D66): what "Export" in the head of a tag's view writes and "Import a tag"
// reads. It holds the tag's name and color and, for each public repository of the tag, its
// `owner/name`, and its note and links when the person chose them: never an id, a stamp, another
// tag, a folder or a follow-up. The limits are the library's (a tag name, a note, the links of one
// repository), so whatever a file brings fits. A file of the full export, of another format or of
// a newer version is told apart, so the import can say what to do with it.
import { z } from 'zod';
import { EXPORT_FORMAT } from '@/features/export-import/export-file-schema';
import { LINK_TITLE_MAX, LINK_URL_MAX, normalizeLinkUrl } from '@/features/links/link-schema';
import { cleanTagName, parseTagName } from '@/features/tags/tag-normalize';
import { tagColorSchema, USER_DATA_LIMITS } from '@/shared/db/user-schema';
import { err, ok, type Result } from '@/shared/result';

export const TAG_FILE_FORMAT = 'repo-organizer-tag';
export const TAG_FILE_VERSION = 1;

export const TAG_FILE_LIMITS = {
  /** The largest file the import reads, in bytes. */
  bytes: 16 * 1024 * 1024,
  /** The most repositories one file holds. */
  repos: 2000,
} as const;

/** `owner/name` as GitHub gives them: ASCII letters, digits, `_`, `.` and `-`. */
const REPO_NAME = /^[\w.-]{1,39}\/[\w.-]{1,100}$/u;

/** Whether `value` is a repository name the import may look up on GitHub. */
export function isRepoName(value: string): boolean {
  if (!REPO_NAME.test(value)) {
    return false;
  }
  return value.split('/').every((part) => part !== '.' && part !== '..');
}

const fileLinkSchema = z.strictObject({
  url: z
    .string()
    .max(LINK_URL_MAX)
    .refine((url) => normalizeLinkUrl(url).success),
  title: z.string().max(LINK_TITLE_MAX),
});

const fileRepoSchema = z.strictObject({
  name: z.string().refine(isRepoName),
  note: z.string().max(USER_DATA_LIMITS.noteBody).optional(),
  links: z.array(fileLinkSchema).max(USER_DATA_LIMITS.linksPerOwner).optional(),
});

const fileTagSchema = z.strictObject({
  name: z
    .string()
    .max(USER_DATA_LIMITS.tagName * 4)
    .refine((name) => parseTagName(name).success)
    // Security review L7: the name as the library would keep it, so no control or bidi character
    // of the file reaches the preview.
    .transform(cleanTagName),
  color: tagColorSchema.nullable().optional(),
});

/** No repository twice, in any case (GitHub's names ignore it). */
function distinctNames(repos: readonly { readonly name: string }[]): boolean {
  return new Set(repos.map((repo) => repo.name.toLowerCase())).size === repos.length;
}

const tagFileSchema = z.strictObject({
  format: z.literal(TAG_FILE_FORMAT),
  schemaVersion: z.literal(TAG_FILE_VERSION),
  exportedAt: z.iso.datetime(),
  tag: fileTagSchema,
  repos: z.array(fileRepoSchema).min(1).max(TAG_FILE_LIMITS.repos).refine(distinctNames),
});

export type TagFile = z.infer<typeof tagFileSchema>;
export type TagFileRepo = TagFile['repos'][number];
export type TagFileLink = NonNullable<TagFileRepo['links']>[number];

/** Why a value is not a tag file this version reads. */
export type TagFileIssue = 'not-tag-file' | 'full-export' | 'newer' | 'invalid';

const headSchema = z.looseObject({ format: z.unknown(), schemaVersion: z.unknown() });

/** The tag file in `value` (parsed JSON), or why it is not one. */
export function parseTagFile(value: unknown): Result<TagFile, TagFileIssue> {
  const head = headSchema.safeParse(value);
  if (!head.success) {
    return err('not-tag-file');
  }
  const { format, schemaVersion } = head.data;
  if (format === EXPORT_FORMAT) {
    return err('full-export');
  }
  if (format !== TAG_FILE_FORMAT) {
    return err('not-tag-file');
  }
  if (typeof schemaVersion === 'number' && schemaVersion > TAG_FILE_VERSION) {
    return err('newer');
  }
  const parsed = tagFileSchema.safeParse(value);
  return parsed.success ? ok(parsed.data) : err('invalid');
}
