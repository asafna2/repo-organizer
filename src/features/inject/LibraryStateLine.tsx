// Round 3, D56 (the user's items 16 and 17; it reverses L-3 on the user's request): one line in a
// fixed place of the closed panel's head, and of the owner bar, that says what the library holds:
// "In your library" or "Not in your library", how the viewer's fork stands, or "You have a fork:
// ...", and on an owner page "In your library: N of M". The line is cut, never wrapped, and stays
// in its place while it is empty, so the box of the piece is the same whatever it says (the head
// and the bars have a fixed height, inject-styles.ts). A dot between the parts is drawn by CSS.
// D59 (try-out 2026-11-12): "In your library" is a chip of the active state, ink on the highlight
// with a check mark, so the panel says at a glance that the repository is already there. D63
// (GitHub.dc.html): "You have a fork: ..." links to the fork, in the same tab, once the answer
// names it (within the tab's budget of names); the address is built from that validated
// `owner/name` alone, whose ASCII shape needs no escaping (github-names.ts).
import type { ReactElement } from 'react';
import { forkStatusText } from '@/features/forks/fork-text';
import type { Translate } from '@/shared/i18n/translate';
import { useT } from '@/shared/i18n/use-t';
import { githubRepoAddress } from '@/shared/messaging/github-names';
import type { LibraryState } from '@/shared/messaging/protocol-inject';
import { CheckIcon } from '@/shared/ui/icons';
import type { OwnerCount } from './use-library-state';

interface Part {
  readonly text: string;
  /** D59: the chip of a repository in the library. */
  readonly active?: boolean;
  /** D63: the address the part links to. */
  readonly href?: string;
}

/** D63: the link to the viewer's fork; none for a name of another shape (security LOW-3). */
function linkTo(fullName: string | undefined): Pick<Part, 'href'> {
  const href = fullName === undefined ? null : githubRepoAddress(fullName);
  return href === null ? {} : { href };
}

function partsOf(t: Translate, state: LibraryState): readonly Part[] {
  const membership = state.inLibrary
    ? { text: t('inject.state.inLibrary'), active: true }
    : { text: t('inject.state.notInLibrary') };
  const fork = state.fork === null ? [] : [{ text: forkStatusText(t, state.fork) }];
  const mine = state.upstreamFork;
  const upstream =
    mine === null
      ? []
      : [
          {
            text: t('inject.state.yourFork', { status: forkStatusText(t, mine) }),
            ...linkTo(mine.fullName),
          },
        ];
  return [membership, ...fork, ...upstream];
}

function StateParts({ parts }: { readonly parts: readonly Part[] }): ReactElement {
  return (
    <span className="ro-state ro-muted">
      {parts.map((part) => (
        <span
          key={part.text}
          className="ro-state-part"
          data-state={part.active === true ? 'active' : undefined}
        >
          {part.active === true ? <CheckIcon className="ro-icon" /> : null}
          {part.href === undefined ? (
            part.text
          ) : (
            <a className="ro-state-link" href={part.href}>
              {part.text}
            </a>
          )}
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
  return <StateParts parts={[{ text }]} />;
}
