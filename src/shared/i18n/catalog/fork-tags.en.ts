// D63 (the user's request of 2026-12-25): the original's tags on the user's own forks, in the
// settings, on the dashboard and in the injected UI on github.com. Wording follows the design
// canvas of that day.
import type { MessageCatalog } from '../types';

export const forkTagsEn = {
  'settings.forks.title': 'Forks',
  'settings.forks.intro': "The forks you made of other people's repositories.",
  'settings.forks.tags': "Show the original's tags on my forks",
  'settings.forks.tagsHint':
    'A tag you add to the original also shows on the fork, with a dashed border, and search and the tag filter find the fork. When this is off, each fork shows only its own tags.',
} as const satisfies MessageCatalog;
