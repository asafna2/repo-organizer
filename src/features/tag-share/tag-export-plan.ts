// D66: what goes into the file of a tag, and what stays out. A repository goes in only when GitHub
// just said it is public and is the same repository (the same id), under the name GitHub gives it
// now: a private one stays out with its note and links, and so does one GitHub did not find or did
// not answer for. The rule fails closed for the rest too (code and security review, 2026-12-30):
// every GitHub repository a link or a note leads to (github.com/owner/name anywhere in the text, so
// also inside the address of another site, the hosts of GitHub's raw files and API, and a search's
// `repo:` qualifier) is asked about, and a link or a note stays out unless each of them came back
// public. A name that did not come back public, or that this device knows as private (`isPrivate`),
// also keeps out a link whose address or title names it and a note that names it as a whole word;
// an address is read as written and with its %-escapes decoded. A tag whose own name names one makes
// no file. A name GitHub cannot see (the private repository of an organization, written without
// github.com on another site) cannot be told apart from any other text, so the form also lists the
// notes and the links that go in.
import type { IsoDateTime, Tag } from '@/shared/db/types';
import type { RepoCheck, RepoChecks } from './github-check';
import {
  isRepoName,
  TAG_FILE_FORMAT,
  TAG_FILE_VERSION,
  type TagFile,
  type TagFileRepo,
} from './tag-file-schema';

export interface ExportLink {
  readonly url: string;
  readonly title: string;
}

/** A repository of the tag, with what the library holds on it. */
export interface ExportCandidate {
  readonly id: number;
  readonly fullName: string;
  /** The person owns it: its settings on GitHub are theirs to open. */
  readonly owned: boolean;
  readonly note: string | null;
  readonly links: readonly ExportLink[];
}

/** A public repository, under GitHub's name for it, with the note and the links that may go. */
export interface SharedRepo {
  readonly fullName: string;
  readonly note: string | null;
  readonly links: readonly ExportLink[];
}

export interface TagExportPlan {
  readonly shared: readonly SharedRepo[];
  readonly private: readonly ExportCandidate[];
  /** GitHub found no such repository, or another one has its name now. */
  readonly missing: readonly ExportCandidate[];
  /** The notes and the links of the shared repositories that may go. */
  readonly notes: number;
  readonly links: number;
  /** The notes and the links of shared repositories kept out by a name not confirmed public. */
  readonly heldNotes: number;
  readonly heldLinks: number;
  /** The tag's own name names such a repository: no file is made. */
  readonly tagNameHeld: boolean;
}

export interface ExportChoice {
  readonly notes: boolean;
  readonly links: boolean;
}

const NAME_CHAR = /[a-z0-9_-]/u;

/** Whether `text` names `name` (lower case) as a whole: not inside a longer name. */
export function mentionsRepo(text: string, name: string): boolean {
  const haystack = text.toLowerCase();
  let at = haystack.indexOf(name);
  while (at >= 0) {
    const before = haystack[at - 1];
    const after = haystack[at + name.length];
    const edge = (char: string | undefined) => char === undefined || !NAME_CHAR.test(char);
    if (edge(before) && edge(after)) {
      return true;
    }
    at = haystack.indexOf(name, at + 1);
  }
  return false;
}

/** Decodes each run of valid %-escapes, and leaves a stray `%` as it is. */
function decodeEscapes(text: string): string {
  return text.replace(/(?:%[0-9a-f]{2})+/giu, (run) => {
    try {
      return decodeURIComponent(run);
    } catch {
      return run;
    }
  });
}

/** `text` as written and decoded, up to three times (an escape inside an escape). */
function textForms(text: string): readonly string[] {
  let forms = [text.toLowerCase()];
  let current = text;
  for (let round = 0; round < 3; round += 1) {
    const next = decodeEscapes(current);
    if (next === current) {
      break;
    }
    forms = [...forms, next.toLowerCase()];
    current = next;
  }
  return forms;
}

/** Paths of github.com that are GitHub's own pages, not `owner/name` (github.com/settings/tokens). */
const GITHUB_PAGES: ReadonlySet<string> = new Set(
  (
    'about account apps codespaces collections contact copilot customer-stories dashboard ' +
    'discussions enterprise events explore features github-copilot home issues join login ' +
    'logout marketplace new notifications orgs organizations pricing pulls readme search ' +
    'security settings signup site sponsors stars team topics trending users watching'
  ).split(' '),
);

/** A GitHub repository's address in any text: `[owner, name, whether the owner may be a page]`. */
const GITHUB_REFERENCES: readonly (readonly [RegExp, boolean])[] = [
  [/(?:^|[^a-z0-9.-])(?:www\.)?github\.(?:com|dev)\/([\w.-]+)\/([\w.-]+)/gu, true],
  [/raw\.githubusercontent\.com\/([\w.-]+)\/([\w.-]+)/gu, false],
  [/codeload\.github\.com\/([\w.-]+)\/([\w.-]+)/gu, false],
  [/api\.github\.com\/repos\/([\w.-]+)\/([\w.-]+)/gu, false],
  [/(?:^|[^a-z0-9_-])repo:([\w.-]+)\/([\w.-]+)/gu, false],
];

function repoName(owner: string, name: string): string | null {
  const bare = name
    .replace(/\.+$/u, '')
    .replace(/\.git$/u, '')
    .replace(/\.+$/u, '');
  const full = `${owner}/${bare}`;
  return isRepoName(full) ? full : null;
}

/** The GitHub repositories `text` (lower case) leads to, in lower case. */
function githubTargets(text: string): readonly string[] {
  return GITHUB_REFERENCES.flatMap(([pattern, pages]) =>
    [...text.matchAll(pattern)].flatMap((match) => {
      const [, owner = '', name = ''] = match;
      const page = pages && GITHUB_PAGES.has(owner);
      return page ? [] : (repoName(owner, name) ?? []);
    }),
  );
}

/** Every GitHub repository a text leads to, read as written and decoded. */
function targetsOf(text: string): readonly string[] {
  return textForms(text).flatMap(githubTargets);
}

/** Every name to ask GitHub about: the repositories, where their links and notes lead, the tag. */
export function namesToCheck(
  candidates: readonly ExportCandidate[],
  tagName = '',
): readonly string[] {
  const own = candidates.map((candidate) => candidate.fullName.toLowerCase());
  const targets = candidates.flatMap((candidate) => [
    ...candidate.links.flatMap((link) => [...targetsOf(link.url), ...targetsOf(link.title)]),
    ...targetsOf(candidate.note ?? ''),
  ]);
  return [...new Set([...own, ...targets, ...targetsOf(tagName)])];
}

type Verdict = 'public' | 'private' | 'missing';

function verdictOf(candidate: ExportCandidate, check: RepoCheck | undefined): Verdict {
  if (check?.kind !== 'found' || check.repo.id !== candidate.id) {
    return 'missing';
  }
  return check.repo.isPrivate ? 'private' : 'public';
}

/** What GitHub and this device say: the names confirmed public, and the names held back. */
interface Knowledge {
  readonly isPublic: (name: string) => boolean;
  readonly held: ReadonlySet<string>;
}

function knowledgeOf(checks: RepoChecks, known: ReadonlySet<string>): Knowledge {
  const isPublic = (name: string): boolean => {
    const check = checks.get(name);
    return check?.kind === 'found' && !check.repo.isPrivate;
  };
  const fromGitHub = [...checks].flatMap(([name, check]) => [
    ...(isPublic(name) ? [] : [name]),
    ...(check.kind === 'found' && check.repo.isPrivate ? [check.repo.fullName.toLowerCase()] : []),
  ]);
  return { isPublic, held: new Set([...known, ...fromGitHub]) };
}

/** Whether `text` leads to a repository not confirmed public, or names one held back. */
function textHeld(text: string, knowledge: Knowledge): boolean {
  const forms = textForms(text);
  const leads = forms.flatMap(githubTargets).some((name) => !knowledge.isPublic(name));
  return (
    leads || forms.some((form) => [...knowledge.held].some((name) => mentionsRepo(form, name)))
  );
}

function shareOf(candidate: ExportCandidate, fullName: string, knowledge: Knowledge) {
  const links = candidate.links.filter(
    (link) => !textHeld(link.url, knowledge) && !textHeld(link.title, knowledge),
  );
  const text = candidate.note?.trim() === '' ? null : candidate.note;
  const noteHeld = text !== null && textHeld(text, knowledge);
  const repo: SharedRepo = { fullName, note: noteHeld ? null : text, links };
  return { repo, noteHeld, linksHeld: candidate.links.length - links.length };
}

/** GitHub's name for a repository it found, else the library's. */
function githubName(candidate: ExportCandidate, check: RepoCheck | undefined): string {
  return check?.kind === 'found' ? check.repo.fullName : candidate.fullName;
}

/**
 * What goes into the file of the tag named `tagName`: GitHub's answers in `checks`, and the
 * `known` private names of this device.
 */
export function planTagExport(
  candidates: readonly ExportCandidate[],
  checks: RepoChecks,
  known: ReadonlySet<string>,
  tagName = '',
): TagExportPlan {
  const verdicts = candidates.map((candidate) => {
    const check = checks.get(candidate.fullName.toLowerCase());
    return { candidate, check, verdict: verdictOf(candidate, check) };
  });
  const pick = (verdict: Verdict) => verdicts.filter((each) => each.verdict === verdict);
  const knowledge = knowledgeOf(checks, known);
  const shares = pick('public').map(({ candidate, check }) =>
    shareOf(candidate, githubName(candidate, check), knowledge),
  );
  const shared = shares.map((share) => share.repo);
  return {
    shared,
    private: pick('private').map((each) => each.candidate),
    missing: pick('missing').map((each) => each.candidate),
    notes: shared.filter((repo) => repo.note !== null).length,
    links: shared.reduce((sum, repo) => sum + repo.links.length, 0),
    heldNotes: shares.filter((share) => share.noteHeld).length,
    heldLinks: shares.reduce((sum, share) => sum + share.linksHeld, 0),
    tagNameHeld: textHeld(tagName, knowledge),
  };
}

function fileRepoOf(repo: SharedRepo, choice: ExportChoice): TagFileRepo {
  const links = repo.links.map(({ url, title }) => ({ url, title }));
  return {
    name: repo.fullName,
    ...(choice.notes && repo.note !== null ? { note: repo.note } : {}),
    ...(choice.links && links.length > 0 ? { links } : {}),
  };
}

/** The file of the plan's public repositories, with the notes and links chosen. */
export function buildTagFile(
  plan: TagExportPlan,
  tag: Tag,
  choice: ExportChoice,
  exportedAt: IsoDateTime,
): TagFile {
  return {
    format: TAG_FILE_FORMAT,
    schemaVersion: TAG_FILE_VERSION,
    exportedAt,
    tag: { name: tag.name, color: tag.color },
    repos: plan.shared.map((repo) => fileRepoOf(repo, choice)),
  };
}

const SLUG_MAX = 40;

/** `repo-organizer-tag-<name>.json`: letters and digits of any script, the rest a dash. */
export function tagFileName(tagName: string): string {
  const dashed = tagName
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-');
  const slug = Array.from(dashed)
    .slice(0, SLUG_MAX)
    .join('')
    .replace(/^-+|-+$/gu, '');
  return slug === '' ? 'repo-organizer-tag.json' : `repo-organizer-tag-${slug}.json`;
}

/** The file as text: JSON, two spaces, a line break at the end. */
export function serializeTagFile(file: TagFile): string {
  return `${JSON.stringify(file, null, 2)}\n`;
}
