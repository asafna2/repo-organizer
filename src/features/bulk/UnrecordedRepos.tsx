// Phase 6 UI review M2: the part of a run's report about the repositories it changed on GitHub but
// could not record in this browser. It names them and says where they stand: after an unstar
// they are outside Undo, and the next sync takes them out of the library unless they are saved;
// after the undo of an unstar they stay in the undo entry. One button records them now: "Save
// these in the extension" for a run that keeps them saved (D49), "Record these here" otherwise.
import type { ReactElement } from 'react';
import { SECONDARY } from '@/features/folders/folder-ui';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import type { StarRunMode } from './use-star-run';

export function Names({
  ids,
  nameOf,
}: {
  readonly ids: readonly number[];
  readonly nameOf: (id: number) => string;
}) {
  const named = ids.map(nameOf).filter((name) => name !== '');
  return named.length === 0 ? null : (
    <ul className="flex flex-col font-mono text-[13px]">
      {named.map((name) => (
        <li key={name}>
          <bdi dir="ltr">{name}</bdi>
        </li>
      ))}
    </ul>
  );
}

export interface UnrecordedReposProps {
  readonly mode: StarRunMode;
  readonly keepSaved: boolean;
  readonly ids: readonly number[];
  readonly nameOf: (id: number) => string;
  /** Records them now; absent when there is no way to (a lone report). */
  readonly onRecord?: (() => void) | undefined;
  /** A record is being written. */
  readonly recording?: boolean;
  /** Why the last record failed, translated; null when it did not. */
  readonly error?: string | null;
}

function messageOf(mode: StarRunMode, keepSaved: boolean): MessageKey {
  if (mode === 'restar') {
    return 'bulk.report.unrecorded.restar';
  }
  return keepSaved ? 'bulk.report.unrecorded.keep' : 'bulk.report.unrecorded.remove';
}

export function UnrecordedRepos(props: UnrecordedReposProps): ReactElement | null {
  const { t } = useT();
  const { mode, keepSaved, ids, onRecord, error = null } = props;
  if (ids.length === 0) {
    return null;
  }
  const save = mode === 'unstar' && keepSaved;
  return (
    <section className="flex flex-col gap-1.5">
      <p className="font-bold text-danger">
        {t(messageOf(mode, keepSaved), { count: ids.length })}
      </p>
      <Names ids={ids} nameOf={props.nameOf} />
      {onRecord === undefined ? null : (
        <button
          type="button"
          disabled={props.recording === true}
          onClick={onRecord}
          className={`${SECONDARY} self-start disabled:cursor-default disabled:opacity-60`}
        >
          {t(save ? 'bulk.report.record.keep' : 'bulk.report.record')}
        </button>
      )}
      {error === null ? null : (
        <p role="alert" className="font-bold text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
