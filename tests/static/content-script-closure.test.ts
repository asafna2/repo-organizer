// Security review L2: the content script runs on github.com and must never reach the token, the
// GitHub API client, the corpus sync, or the extension database (Dexie would open "repo-organizer"
// in github.com's origin, where GitHub's own scripts can read it). The ESLint rule sees direct
// imports only, so this follows the whole runtime import closure of the entry. The modules the UI
// half will add (the messaging client, the annotations client) are held to the same rule now.
// Review L1: no module of the closure touches browser storage; the content script asks the
// background for everything, so storage.local can be limited to trusted contexts.
import { describe, expect, it } from 'vitest';
import { importClosure, storageAccesses } from '../helpers/import-closure';

const CONTENT_ENTRY = 'src/entrypoints/github.content/index.ts';
/** Content-side modules the UI half will import (PRD 3.11: messaging/client, inject/*-client). */
const PLANNED_CONTENT_ROOTS = [
  'src/shared/messaging/client.ts',
  'src/features/inject/annotations-client.ts',
  'src/features/inject/content-routes.ts',
  'src/features/inject/github-color-mode.ts',
] as const;

const FORBIDDEN_DIRS = ['src/features/auth/', 'src/features/github-api/', 'src/features/corpus/'];
const FORBIDDEN_FILES = ['src/shared/db/db.ts'];
const FORBIDDEN_PACKAGES = ['dexie'];

function forbiddenIn(entry: string): readonly string[] {
  const closure = importClosure(entry);
  return [
    ...closure.files.filter(
      (file) =>
        FORBIDDEN_DIRS.some((dir) => file.startsWith(dir)) || FORBIDDEN_FILES.includes(file),
    ),
    ...closure.packages.filter((name) => FORBIDDEN_PACKAGES.includes(name)),
  ];
}

describe('the import closure of the content script', () => {
  it.each([CONTENT_ENTRY, ...PLANNED_CONTENT_ROOTS])(
    'from %s reaches no auth, API, corpus or database code',
    (entry) => {
      const closure = importClosure(entry);

      expect(closure.unresolved).toEqual([]);
      expect(closure.files).toContain(entry);
      expect(forbiddenIn(entry)).toEqual([]);
    },
  );

  it.each([CONTENT_ENTRY, ...PLANNED_CONTENT_ROOTS])(
    'from %s never touches browser storage (review L1)',
    (entry) => {
      expect(importClosure(entry).files.flatMap(storageAccesses)).toEqual([]);
    },
  );

  // The check must be able to fail: a background handler reaches all of it.
  it('finds the way of a background module to auth code, the database and Dexie', () => {
    const found = forbiddenIn('src/features/inject/annotation-handlers.ts');

    expect(found).toContain('src/shared/db/db.ts');
    expect(found).toContain('dexie');
    expect(found.some((file) => file.startsWith('src/features/auth/'))).toBe(true);
    expect(storageAccesses('src/features/inject/inject-settings.ts')).not.toEqual([]);
  });

  it('leaves type-only imports out, as the build does', () => {
    const closure = importClosure('src/shared/db/schema.ts');

    expect(closure.packages).toEqual(['zod']);
  });

  // The injected UI sends through inject/content-send.ts: the dashboard part of the protocol
  // carries the database schemas, whose meta entries name the token store's key entry.
  it('reaches neither the database schemas nor the whole protocol', () => {
    const files = importClosure(CONTENT_ENTRY).files;

    expect(files).toContain('src/features/inject/content-send.ts');
    expect(files).not.toContain('src/shared/db/schema.ts');
    expect(files).not.toContain('src/shared/messaging/protocol.ts');
    expect(importClosure('src/shared/messaging/client.ts').files).toContain(
      'src/shared/db/schema.ts',
    );
  });
});
