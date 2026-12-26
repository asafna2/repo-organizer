// D64: the new look of the dashboard: the switch between the looks, the brand row's menu, the
// head's numbers, the sidebar's search and backup line, the tags' shelf at the top of the library
// (round 26), the filter bar and the details sheet.
// The parts the new look shares with today's take today's messages.
import type { MessageCatalog } from '../types';

export const lookEn = {
  'look.switch.toOriginal': 'Back to the original look',
  'look.switch.toNew': 'Switch to the new look',
  'look.switch.keeps': 'Your tags and notes stay as they are',
  'look.switched.new': 'The new look is on',
  'look.switched.original': 'The original look is on',
  'look.settings.label': 'Look',
  'look.settings.body':
    'The look applies to the dashboard. Your tags, notes, folders and all other data stay as they are, and you can switch between the looks at any time.',
  'look.menu.label': 'Menu: settings, look and language',
  'look.head.repos': 'Repositories',
  'look.head.tagged': 'Tagged',
  'look.head.unsorted': 'Unsorted',
  'look.head.week': '{change} this week',
  'look.head.weeks': 'Repositories added each week, the last 12 weeks',
  'look.head.share': '{percent}% of the repositories shown',
  'look.side.search': 'Search library',
  'look.side.gist.off': 'Gist sync is off',
  'look.shelf.manage': 'Manage the tags',
  'look.shelf.group': 'Filter by tag',
  'look.shelf.find': 'Find a tag',
  'look.shelf.findClear': 'Clear the search',
  'look.shelf.found': '{count} of {total}',
  'look.shelf.matches': {
    one: '1 of {total} tags matches',
    other: '{count} of {total} tags match',
  },
  'look.shelf.none': 'No tag by that name',
  'look.bar.language': 'Language:',
  'look.bar.sort': 'Sort:',
  'look.bar.add': 'Save a repo',
  'look.sheet.topics': 'Topics on GitHub',
  'look.sheet.copy': 'Copy the address',
  'look.sheet.copied': 'The address was copied',
  'look.card.stars': 'Stars on GitHub: {count}',
  'look.card.note': 'Has a note',
  'look.card.followUp': 'Follow-up:',
  'look.card.actions': 'Actions for {name}',
  'look.card.tags': 'Edit the tags',
  'look.card.more': 'More actions',
  'look.card.details': 'Open the details',
  'look.card.copyFailed': 'The address could not be copied',
  'look.dialog.close': 'Close',
} as const satisfies MessageCatalog;
