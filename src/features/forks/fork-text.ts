// Round 3, the user's item 17 (T11.06 brought forward): the words for how a fork stands against
// its upstream, in GitHub's compare terms: up to date, behind by N, ahead by N, or diverged (N
// ahead, M behind). One helper for the dashboard's cards, rows and details and for the injected
// UI on github.com, so both say the same; it reaches no database or API code (the content script
// imports it).
import type { Translate } from '@/shared/i18n/translate';
import type { ForkView } from '@/shared/messaging/protocol-inject';

export function forkStatusText(t: Translate, fork: ForkView): string {
  switch (fork.state) {
    case 'identical':
      return t('fork.identical');
    case 'behind':
      return t('fork.behind', { count: fork.behindBy });
    case 'ahead':
      return t('fork.ahead', { count: fork.aheadBy });
    case 'diverged':
      return t('fork.diverged', {
        ahead: t('fork.divergedAhead', { count: fork.aheadBy }),
        behind: t('fork.divergedBehind', { count: fork.behindBy }),
      });
  }
}
