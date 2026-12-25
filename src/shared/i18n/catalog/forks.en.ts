// Round 3, the user's item 17 (T11.06 brought forward): how one of the user's forks stands
// against its upstream, on the dashboard and in the injected UI on github.com (both bundle it).
import type { MessageCatalog } from '../types';

export const forksEn = {
  'fork.identical': 'Up to date',
  'fork.behind': { one: 'Behind by 1 commit', other: 'Behind by {count} commits' },
  'fork.ahead': { one: 'Ahead by 1 commit', other: 'Ahead by {count} commits' },
  'fork.diverged': 'Diverged: {ahead}, {behind}',
  'fork.divergedAhead': { one: '1 ahead', other: '{count} ahead' },
  'fork.divergedBehind': { one: '1 behind', other: '{count} behind' },
  'fork.of': 'Fork of {parent}',
  'fork.checked': 'Checked {time}',
  'fork.never': 'Not checked yet',
  'fork.uncompared': "GitHub couldn't compare it with its upstream",
  'fork.checkNow': 'Check now',
  'fork.checkAll': 'Check all forks now',
  'fork.checking': 'Checking…',
  // Code review L4 (round 3): what a check could not do.
  'fork.checkFailed': {
    one: 'One fork could not be checked; the next check tries it again.',
    other: '{count} forks could not be checked; the next check tries them again.',
  },
  'fork.checkStopped': 'The check stopped early; the next check goes on from there.',
  // D63: the section of an own fork names its original.
  'fork.title': 'Original',
  'filters.forkBehind': 'Forks behind their upstream',
} as const satisfies MessageCatalog;
