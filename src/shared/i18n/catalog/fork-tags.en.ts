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
  // The flags of a card, a row and the details: the user's own fork, and a repository they forked.
  'card.ownFork': 'Your fork',
  'card.hasFork': 'You have a fork',
  // A tag an own fork shows from its original: the box of the details, and a sticker's title and
  // hidden prefix.
  'tags.fromOriginal': 'From the original',
  'tags.fromOriginal.prefix': 'From the original:',
  'tags.fromOriginal.title': 'From the original: {parent}',
  'tags.fromOriginal.list': 'Tags from the original',
  'tags.fromOriginal.body': 'These tags come from {parent} and change with it.',
  'tags.fromOriginal.edit': 'Edit in the original',
  'tags.onForks': 'These tags also show on your fork.',
  // Code review LOW-6 (Details.dc.html): the label of an own fork's tag field.
  'tags.picker.labelFork': 'Add a tag to the fork',
  // The fork's section opens its original; the original's section lists the user's own forks.
  'fork.openOriginal': 'Open the original',
  'fork.yourFork': 'Your fork',
  'fork.openFork': 'Open the fork',
} as const satisfies MessageCatalog;
