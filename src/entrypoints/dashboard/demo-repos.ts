// Sample data for the Phase 1 demo screen (T1.11): synthetic owners and names only, never real
// accounts. Phase 2 replaces it with the synced repositories (T2.15).
import type { MessageKey } from '@/shared/i18n/en';
import type { StickerTone } from '@/shared/ui/theme/tokens';

export interface DemoTag {
  readonly label: MessageKey;
  readonly tone: StickerTone;
}

export interface DemoFolder {
  readonly callNumber: string;
  readonly name: MessageKey;
}

export interface DemoRepo {
  readonly owner: string;
  readonly name: string;
  readonly description: MessageKey;
  readonly folder?: DemoFolder;
  readonly tags: readonly DemoTag[];
  readonly starredDaysAgo: number;
  readonly selected?: boolean;
  readonly dueToday?: boolean;
}

export const DEMO_REPOS: readonly DemoRepo[] = [
  {
    owner: 'example-org',
    name: 'repo-organizer',
    description: 'demo.repo.organizer',
    folder: { callNumber: '01', name: 'demo.folder.research' },
    tags: [
      { label: 'demo.tag.extension', tone: 'lilac' },
      { label: 'demo.tag.toTry', tone: 'butter' },
    ],
    starredDaysAgo: 6,
    selected: true,
  },
  {
    owner: 'example-user',
    name: 'dotfiles',
    description: 'demo.repo.dotfiles',
    tags: [{ label: 'demo.tag.selfHosted', tone: 'mint' }],
    starredDaysAgo: 2,
    dueToday: true,
  },
  {
    owner: 'example-org',
    name: 'design-tokens',
    description: 'demo.repo.tokens',
    folder: { callNumber: '02', name: 'demo.folder.tools' },
    tags: [
      { label: 'demo.tag.ui', tone: 'orchid' },
      { label: 'demo.tag.toTry', tone: 'butter' },
    ],
    starredDaysAgo: 1,
  },
];
