import { describe, expect, it } from 'vitest';
import type { Tag } from '@/shared/db/types';
import { repoFields } from '../../../tests/fixtures/corpus';
import type { RepoCheck } from './github-check';
import {
  buildTagFile,
  mentionsRepo,
  namesToCheck,
  planTagExport,
  tagFileName,
  type ExportCandidate,
} from './tag-export-plan';
import { parseTagFile } from './tag-file-schema';

const GODOT: ExportCandidate = {
  id: 1,
  fullName: 'godotengine/godot',
  owned: false,
  note: 'Our engine.',
  links: [
    { url: 'https://docs.godotengine.org/en/stable/', title: 'Godot docs' },
    { url: 'https://github.com/me/game-prototype/wiki', title: 'How the prototype uses it' },
  ],
};
const OLLAMA: ExportCandidate = {
  id: 2,
  fullName: 'ollama/ollama',
  owned: false,
  note: 'Runs the model. Compare with me/game-prototype.',
  links: [],
};
const PROTO: ExportCandidate = {
  id: 3,
  fullName: 'me/game-prototype',
  owned: true,
  note: 'Private until the demo.',
  links: [{ url: 'https://example.com/plan', title: 'Plan' }],
};
const GONE: ExportCandidate = { id: 4, fullName: 'old/gone', owned: false, note: null, links: [] };

function found(candidate: ExportCandidate, isPrivate = false, id = candidate.id): RepoCheck {
  return { kind: 'found', repo: repoFields({ id, fullName: candidate.fullName, isPrivate }) };
}

const CHECKS = new Map<string, RepoCheck>([
  ['godotengine/godot', found(GODOT)],
  ['ollama/ollama', found(OLLAMA)],
  ['me/game-prototype', found(PROTO, true)],
  ['old/gone', { kind: 'missing' }],
]);

const TAG: Tag = {
  id: 'tag-1',
  name: 'AI Game Studio',
  normalized: 'ai game studio',
  color: 'sky',
  updatedAt: '2026-12-01T10:00:00.000Z',
  deletedAt: null,
  deviceId: 'device-test',
};

describe('planTagExport', () => {
  it('puts the public repositories in, and leaves the private and the missing out', () => {
    const plan = planTagExport([GODOT, OLLAMA, PROTO, GONE], CHECKS, new Set());

    expect(plan.shared.map((repo) => repo.fullName)).toEqual([
      'godotengine/godot',
      'ollama/ollama',
    ]);
    expect(plan.private.map((repo) => repo.fullName)).toEqual(['me/game-prototype']);
    expect(plan.missing.map((repo) => repo.fullName)).toEqual(['old/gone']);
  });

  it('leaves out a link and a note that name a private repository', () => {
    const plan = planTagExport([GODOT, OLLAMA, PROTO], CHECKS, new Set());

    expect(plan.shared[0]?.links.map((link) => link.title)).toEqual(['Godot docs']);
    expect(plan.shared[1]?.note).toBeNull();
    expect(plan).toMatchObject({ heldLinks: 1, heldNotes: 1, notes: 1, links: 1 });
  });

  it('knows a private repository from this device too, outside the tag', () => {
    const plan = planTagExport([GODOT, OLLAMA], CHECKS, new Set(['me/game-prototype']));

    expect(plan.private).toEqual([]);
    expect(plan).toMatchObject({ heldLinks: 1, heldNotes: 1 });
  });

  it('trusts GitHub over this device: a repository made public goes in', () => {
    const plan = planTagExport(
      [PROTO],
      new Map([['me/game-prototype', found(PROTO)]]),
      new Set(['me/game-prototype']),
    );

    expect(plan.shared.map((repo) => repo.fullName)).toEqual(['me/game-prototype']);
  });

  it('leaves out a repository whose name another repository has now', () => {
    const checks = new Map([['godotengine/godot', found(GODOT, false, 999)]]);

    const plan = planTagExport([GODOT], checks, new Set());

    expect(plan.missing.map((repo) => repo.id)).toEqual([1]);
  });

  it('leaves out a repository GitHub was not asked about', () => {
    expect(planTagExport([GODOT], new Map(), new Set()).missing).toHaveLength(1);
  });
});

describe('mentionsRepo', () => {
  it('finds a name as a whole, in a sentence or an address, in any case', () => {
    expect(mentionsRepo('See ME/App.', 'me/app')).toBe(true);
    expect(mentionsRepo('https://github.com/me/app/issues', 'me/app')).toBe(true);
    expect(mentionsRepo('me/app', 'me/app')).toBe(true);
    expect(mentionsRepo('home/apples', 'me/app')).toBe(false);
    expect(mentionsRepo('me/app-two', 'me/app')).toBe(false);
    expect(mentionsRepo('nothing here', 'me/app')).toBe(false);
  });
});

describe('namesToCheck', () => {
  it('asks about the repositories and the GitHub repositories their links and notes lead to', () => {
    const names = namesToCheck([GODOT, OLLAMA]);

    expect(names).toEqual(['godotengine/godot', 'ollama/ollama', 'me/game-prototype']);
  });

  it('finds an address in a note', () => {
    const note = 'Docs at https://github.com/Octo/Docs-Site/tree/main and www.github.com/a/b.';
    const names = namesToCheck([{ ...GONE, note }]);

    expect(names).toEqual(['old/gone', 'octo/docs-site', 'a/b']);
  });
});

describe('buildTagFile', () => {
  const plan = planTagExport([GODOT, OLLAMA, PROTO, GONE], CHECKS, new Set());
  const at = '2026-12-30T10:00:00.000Z';

  it('writes the tag and its public repositories with what was chosen, as the import reads it', () => {
    const file = buildTagFile(plan, TAG, { notes: true, links: true }, at);

    expect(file).toEqual({
      format: 'repo-organizer-tag',
      schemaVersion: 1,
      exportedAt: at,
      tag: { name: 'AI Game Studio', color: 'sky' },
      repos: [
        {
          name: 'godotengine/godot',
          note: 'Our engine.',
          links: [{ url: 'https://docs.godotengine.org/en/stable/', title: 'Godot docs' }],
        },
        { name: 'ollama/ollama' },
      ],
    });
    expect(parseTagFile(JSON.parse(JSON.stringify(file)))).toEqual({ success: true, data: file });
  });

  it('leaves the notes or the links out when they were not chosen', () => {
    const file = buildTagFile(plan, TAG, { notes: false, links: false }, at);

    expect(file.repos).toEqual([{ name: 'godotengine/godot' }, { name: 'ollama/ollama' }]);
  });
});

describe('tagFileName', () => {
  it('names the file after the tag, in any script, without signs a file name cannot have', () => {
    expect(tagFileName('AI Game Studio')).toBe('repo-organizer-tag-ai-game-studio.json');
    expect(tagFileName('משחקים / AI')).toBe('repo-organizer-tag-משחקים-ai.json');
    expect(tagFileName('a:b*c?"<>|')).toBe('repo-organizer-tag-a-b-c.json');
    expect(tagFileName('???')).toBe('repo-organizer-tag.json');
    expect(tagFileName('x'.repeat(80))).toBe(`repo-organizer-tag-${'x'.repeat(40)}.json`);
  });
});

// Code and security review (2026-12-30): the rule fails closed for links and notes too.
describe('planTagExport: links and notes fail closed', () => {
  const PUBLIC: ExportCandidate = {
    id: 10,
    fullName: 'acme/open',
    owned: false,
    note: null,
    links: [],
  };
  const checksWith = (extra: readonly (readonly [string, RepoCheck])[]) =>
    new Map<string, RepoCheck>([['acme/open', found(PUBLIC)], ...extra]);
  const withLinks = (links: ExportCandidate['links']): ExportCandidate => ({ ...PUBLIC, links });
  const withNote = (note: string): ExportCandidate => ({ ...PUBLIC, note });
  const sharedOf = (
    candidate: ExportCandidate,
    extra: readonly (readonly [string, RepoCheck])[] = [],
    known: ReadonlySet<string> = new Set(),
  ) => planTagExport([candidate], checksWith(extra), known);

  it('holds a link or a note that leads to a repository GitHub did not find', () => {
    const missing = [['acme-corp/payments', { kind: 'missing' }]] as const;
    const links = withLinks([
      { url: 'https://github.com/acme-corp/payments/pull/42', title: 'The fix' },
      { url: 'https://example.com/x', title: 'Docs' },
    ]);

    expect(sharedOf(links, missing).shared[0]?.links).toEqual([
      { url: 'https://example.com/x', title: 'Docs' },
    ]);
    expect(sharedOf(links, missing).heldLinks).toBe(1);
    const note = sharedOf(withNote('Ported to github.com/acme-corp/payments.'), missing);
    expect(note.shared[0]?.note).toBeNull();
    expect(note.heldNotes).toBe(1);
    expect(
      sharedOf(withNote('Ported from acme-corp/payments.'), missing).shared[0]?.note,
    ).toBeNull();
  });

  it('finds a held name inside the address of another site, encoded, or in a search', () => {
    const known = new Set(['me/secret']);
    const urls = [
      'https://gitpod.io/#https://github.com/me/secret',
      'https://deepwiki.com/me/secret',
      'https://github.com/search?q=repo:me/secret+todo&type=code',
      'https://github.com/me/%73ecret',
      'https://pkg.go.dev/github.com/me/%2573ecret',
      'https://raw.githubusercontent.com/me/secret/main/README.md',
      'https://api.github.com/repos/me/secret/issues',
    ];

    for (const url of urls) {
      const plan = sharedOf(withLinks([{ url, title: 'Docs' }]), [], known);
      expect(plan.shared[0]?.links, url).toEqual([]);
    }
  });

  it('asks GitHub about every repository a link, a title or a note leads to', () => {
    const names = namesToCheck(
      [
        withLinks([
          { url: 'https://pkg.go.dev/github.com/Acme/Lib', title: 'see github.com/acme/tool' },
          { url: 'https://github.com/settings/tokens', title: 'Tokens' },
        ]),
        { ...withNote('Uses https://raw.githubusercontent.com/acme/data/main/a.json'), id: 11 },
      ],
      'github.com/acme/tag-name',
    );

    expect(names).toEqual(['acme/open', 'acme/lib', 'acme/tool', 'acme/data', 'acme/tag-name']);
  });

  it('keeps a link to one of GitHub’s own pages, and one confirmed public', () => {
    const lib = { kind: 'found', repo: repoFields({ id: 99, fullName: 'acme/lib' }) } as const;
    const links = withLinks([
      { url: 'https://github.com/settings/tokens', title: 'Tokens' },
      { url: 'https://github.com/acme/lib/issues/3', title: 'The bug' },
    ]);

    expect(sharedOf(links, [['acme/lib', lib]]).shared[0]?.links).toHaveLength(2);
  });

  it('makes no file when the tag’s name names a held repository', () => {
    const known = new Set(['me/secret']);

    expect(planTagExport([PUBLIC], checksWith([]), known, 'me/secret deps').tagNameHeld).toBe(true);
    expect(planTagExport([PUBLIC], checksWith([]), known, 'Game tools').tagNameHeld).toBe(false);
  });

  it('writes the name GitHub gives the repository now', () => {
    const renamed = {
      kind: 'found',
      repo: repoFields({ id: 10, fullName: 'acme/open-engine' }),
    } as const;

    const plan = planTagExport([PUBLIC], new Map([['acme/open', renamed]]), new Set());

    expect(plan.shared.map((repo) => repo.fullName)).toEqual(['acme/open-engine']);
  });

  it('cuts a long name of the file between letters, never inside one', () => {
    expect(tagFileName(`${'a'.repeat(39)}\u{20000}x`)).toBe(
      `repo-organizer-tag-${'a'.repeat(39)}\u{20000}.json`,
    );
  });
});
