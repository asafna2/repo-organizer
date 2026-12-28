// The user data of the README screenshots' demo library: the tags, folders, notes, links and
// follow-ups a user might add to the repositories of demo-repos.ts. It is nobody's library.
import type { Worker } from '@playwright/test';

const HOUR = 3_600_000;

const MINE = (name: string): string => `example-user/${name}`;

/** Each tag and the repositories that have it. */
export const DEMO_TAGS: Readonly<Record<string, readonly string[]>> = {
  frontend: [
    'react/react',
    'vitejs/vite',
    'tailwindlabs/tailwindcss',
    'sveltejs/svelte',
    'withastro/astro',
    MINE('blog'),
  ],
  'build-tools': ['vitejs/vite', 'oven-sh/bun', 'denoland/deno'],
  typescript: ['microsoft/TypeScript', 'vitejs/vite', 'withastro/astro', 'denoland/deno'],
  cli: [
    'BurntSushi/ripgrep',
    'junegunn/fzf',
    'jesseduffield/lazygit',
    MINE('notes-cli'),
    MINE('dotfiles'),
  ],
  terminal: ['starship/starship', 'jesseduffield/lazygit', MINE('dotfiles')],
  rust: ['BurntSushi/ripgrep', 'starship/starship', 'pola-rs/polars', MINE('advent-of-code')],
  ai: ['ollama/ollama', 'ggml-org/llama.cpp', 'pytorch/pytorch', 'huggingface/transformers'],
  'local-llm': ['ollama/ollama', 'ggml-org/llama.cpp'],
  data: ['duckdb/duckdb', 'pola-rs/polars'],
  python: ['fastapi/fastapi', 'pytorch/pytorch', 'huggingface/transformers', 'home-assistant/core'],
  'self-hosted': [
    'immich-app/immich',
    'home-assistant/core',
    'caddyserver/caddy',
    'ollama/ollama',
    MINE('homelab'),
  ],
  devops: ['kubernetes/kubernetes', 'hashicorp/terraform', 'caddyserver/caddy', MINE('homelab')],
  design: ['excalidraw/excalidraw', 'tailwindlabs/tailwindcss'],
  'read-later': ['sindresorhus/awesome', 'huggingface/transformers', 'kubernetes/kubernetes'],
};

/**
 * Each folder and its repositories. A repository in no folder and with no tag is Unsorted:
 * neovim, bat, tldr and alacritty, which the triage screenshot shows.
 */
export const DEMO_FOLDERS: Readonly<Record<string, readonly string[]>> = {
  Work: [
    'react/react',
    'vitejs/vite',
    'microsoft/TypeScript',
    'tailwindlabs/tailwindcss',
    'fastapi/fastapi',
    'kubernetes/kubernetes',
    'hashicorp/terraform',
  ],
  'Side projects': [
    'withastro/astro',
    'sveltejs/svelte',
    'excalidraw/excalidraw',
    'oven-sh/bun',
    'denoland/deno',
    MINE('blog'),
    MINE('recipes'),
  ],
  Homelab: [
    'immich-app/immich',
    'home-assistant/core',
    'caddyserver/caddy',
    'ollama/ollama',
    MINE('homelab'),
  ],
  Learning: [
    'pytorch/pytorch',
    'huggingface/transformers',
    'ggml-org/llama.cpp',
    'pola-rs/polars',
    'duckdb/duckdb',
    'sindresorhus/awesome',
    MINE('advent-of-code'),
  ],
};

export const DEMO_NOTES: Readonly<Record<string, string>> = {
  'vitejs/vite':
    'Use it for the dashboard rewrite. Read the plugin API before writing the SVG loader.',
  'ollama/ollama': 'Runs on the home server. Compare the small models for code review.',
  'immich-app/immich':
    'Could replace the photo backup on the NAS. Try it on a copy of the library first.',
  'duckdb/duckdb': 'Query the CSV exports in place, no import step.',
  'excalidraw/excalidraw': 'Diagrams for the architecture doc.',
};

export const DEMO_LINKS: Readonly<
  Record<string, readonly { readonly url: string; readonly title: string }[]>
> = {
  'vitejs/vite': [
    { url: 'https://vite.dev/guide/api-plugin', title: 'Plugin API' },
    { url: 'https://vite.dev/guide/migration', title: 'Migration guide' },
  ],
  'duckdb/duckdb': [{ url: 'https://duckdb.org/docs/', title: 'Documentation' }],
};

/** Follow-ups, in days from the moment of the seed; none is late, so no reminder leads the grid. */
export const DEMO_FOLLOW_UPS: readonly {
  readonly fullName: string;
  readonly inDays: number;
  readonly reason: string;
}[] = [
  { fullName: 'hashicorp/terraform', inDays: 2, reason: 'Upgrade the provider versions' },
  { fullName: 'immich-app/immich', inDays: 3, reason: 'Try it on a copy of the photo library' },
  { fullName: 'ollama/ollama', inDays: 10, reason: 'Compare the new models' },
];

/** 09:00 local time on the day of `time`, so the cards read the same hour on every run. */
function atNine(time: number): string {
  const day = new Date(time);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), 9).toISOString();
}

interface StorageScope {
  readonly chrome: {
    readonly storage: { readonly local: { readonly set: (items: object) => Promise<void> } };
  };
}

interface Seed {
  readonly lastExportAt: string;
  readonly tags: Readonly<Record<string, readonly string[]>>;
  readonly folders: Readonly<Record<string, readonly string[]>>;
  readonly notes: Readonly<Record<string, string>>;
  readonly links: typeof DEMO_LINKS;
  readonly followUps: readonly {
    readonly fullName: string;
    readonly dueAt: string;
    readonly reason: string;
  }[];
}

/**
 * Writes the demo's user data straight into the extension's database from its service worker,
 * as the dashboard would have saved it (tests/e2e/seed-user-data.ts does the same for one
 * repository), and an export two days old, so the library shows no reminder to export. The
 * library must hold every repository it names; reload the page after it.
 */
export async function seedDemo(worker: Worker, now: number = Date.now()): Promise<void> {
  const seed: Seed = {
    lastExportAt: new Date(now - 2 * 24 * HOUR).toISOString(),
    tags: DEMO_TAGS,
    folders: DEMO_FOLDERS,
    notes: DEMO_NOTES,
    links: DEMO_LINKS,
    followUps: DEMO_FOLLOW_UPS.map(({ fullName, inDays, reason }) => ({
      fullName,
      dueAt: atNine(now + inDays * 24 * HOUR),
      reason,
    })),
  };
  const result = await worker.evaluate(async (data: Seed) => {
    const settled = (request: IDBRequest | IDBTransaction, done: string) =>
      new Promise<unknown>((resolve, reject) => {
        request.addEventListener(done, () => {
          resolve('result' in request ? request.result : undefined);
        });
        request.addEventListener('error', () => {
          reject(new Error('IndexedDB refused the seed.'));
        });
      });
    const db = (await settled(indexedDB.open('repo-organizer'), 'success')) as IDBDatabase;
    const rows = (await settled(
      db.transaction(['repos'], 'readonly').objectStore('repos').getAll(),
      'success',
    )) as readonly { readonly id: number; readonly fullName: string }[];
    const ids = new Map(rows.map((row) => [row.fullName, row.id]));
    const named = [
      ...Object.values(data.tags).flat(),
      ...Object.values(data.folders).flat(),
      ...Object.keys(data.notes),
      ...Object.keys(data.links),
      ...data.followUps.map((followUp) => followUp.fullName),
    ];
    const missing = named.filter((name) => !ids.has(name));
    if (missing.length > 0) {
      db.close();
      return `not in the library: ${missing.join(', ')}`;
    }
    const idOf = (name: string): number => ids.get(name) ?? -1;
    const stamp = new Date().toISOString();
    const meta = { updatedAt: stamp, deletedAt: null, deviceId: 'device-demo' };
    const stores = ['tags', 'repoTags', 'folders', 'folderItems', 'notes', 'links', 'followUps'];
    const write = db.transaction(stores, 'readwrite');
    Object.entries(data.tags).forEach(([name, repos], index) => {
      const id = `demo-tag-${String(index)}`;
      write
        .objectStore('tags')
        .put({ id, name, normalized: name.toLowerCase(), color: null, ...meta });
      repos.forEach((repo) => {
        write
          .objectStore('repoTags')
          .put({ repoId: idOf(repo), tagId: id, origin: 'manual', ...meta });
      });
    });
    Object.entries(data.folders).forEach(([name, repos], index) => {
      const id = `demo-folder-${String(index)}`;
      const folder = { id, parentId: null, name, description: null, githubList: null };
      write.objectStore('folders').put({ ...folder, position: 1024 * (index + 1), ...meta });
      repos.forEach((repo) => {
        write.objectStore('folderItems').put({ folderId: id, repoId: idOf(repo), ...meta });
      });
    });
    Object.entries(data.notes).forEach(([repo, body]) => {
      write.objectStore('notes').put({ repoId: idOf(repo), body, ...meta });
    });
    Object.entries(data.links).forEach(([repo, links]) => {
      links.forEach(({ url, title }, index) => {
        const id = `demo-link-${String(idOf(repo))}-${String(index)}`;
        const place = { position: 1024 * (index + 1), createdAt: stamp };
        write
          .objectStore('links')
          .put({ id, repoId: idOf(repo), folderId: null, url, title, ...place, ...meta });
      });
    });
    data.followUps.forEach(({ fullName, dueAt, reason }) => {
      const due = { dueAt, snoozedUntil: null, nextFireAt: dueAt, reason, status: 'open' };
      write
        .objectStore('followUps')
        .put({ repoId: idOf(fullName), ...due, lastNotifiedAt: null, ...meta });
    });
    await settled(write, 'complete');
    db.close();
    const { chrome } = globalThis as unknown as StorageScope;
    await chrome.storage.local.set({ 'backup.lastExportAt': data.lastExportAt });
    return 'seeded';
  }, seed);
  if (result !== 'seeded') {
    throw new Error(`The demo seed failed: ${result}.`);
  }
}
