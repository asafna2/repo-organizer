// Round 3, D56 (the user's items 16 and 17; it reverses L-3 on the user's request): one line in a
// fixed place of the closed panel's head, and of the owner bar, that says what the library holds:
// "In your library" or "Not in your library", how the viewer's fork stands, or "You have a fork:
// ...", and on an owner page "In your library: N of M". The line is cut, never wrapped, and stays
// in its place while it is empty, so the box of the piece is the same whatever it says (the head
// and the bars have a fixed height, inject-styles.ts). A dot between the parts is drawn by CSS.
import type { ReactElement } from 'react';
import { forkStatusText } from '@/features/forks/fork-text';
import type { Translate } from '@/shared/i18n/translate';
import { useT } from '@/shared/i18n/use-t';
import type { LibraryState } from '@/shared/messaging/protocol-inject';
import type { OwnerCount } from './use-library-state';

function partsOf(t: Translate, state: LibraryState): readonly string[] {
  const membership = t(state.inLibrary ? 'inject.state.inLibrary' : 'inject.state.notInLibrary');
  const fork = state.fork === null ? [] : [forkStatusText(t, state.fork)];
  const upstream =
    state.upstreamFork === null
      ? []
      : [t('inject.state.yourFork', { status: forkStatusText(t, state.upstreamFork) })];
  return [membership, ...fork, ...upstream];
}

function StateParts({ parts }: { readonly parts: readonly string[] }): ReactElement {
  return (
    <span className="ro-state ro-muted">
      {parts.map((part) => (
        <span key={part} className="ro-state-part">
          {part}
        </span>
      ))}
    </span>
  );
}

/** The closed panel's line: membership and fork status, empty until the answer. */
export function LibraryStateLine({ state }: { readonly state: LibraryState | null }) {
  const { t } = useT();
  return <StateParts parts={state === null ? [] : partsOf(t, state)} />;
}

/**
 * The owner bar's line: "In your library: N of M", or N alone, empty until the answer. Code review
 * L3 (round 3): N alone also when it is above M (saves without a row, a repository made private).
 */
export function OwnerCountLine({ count }: { readonly count: OwnerCount | null }) {
  const { t } = useT();
  if (count === null) {
    return <StateParts parts={[]} />;
  }
  const { inLibrary, publicRepos } = count;
  const text =
    publicRepos === null || inLibrary > publicRepos
      ? t('inject.owner.countOnly', { count: inLibrary })
      : t('inject.owner.count', { count: inLibrary, total: publicRepos });
  return <StateParts parts={[text]} />;
}
