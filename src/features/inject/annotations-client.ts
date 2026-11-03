// The content script's client of `annotations/byFullNames` (T7.07, PRD Phase 7 step 5). Cards
// ask one by one; every name asked in the same task goes to the background together, at most 200
// per message (PRD 3.2), so the 30 cards of a page make one request. Answers stay cached for the
// page without case, "not in the library" (null) included; a failed request is not cached, so
// the next ask tries again. `invalidate` drops names after an edit, or all of them.
import { sendContentMessage } from './content-send';
import type { MessageResponse } from '@/shared/messaging/protocol';
import { ANNOTATION_NAMES_MAX, type AnnotationSummary } from '@/shared/messaging/protocol-inject';

export type SendNames = (
  fullNames: readonly string[],
) => Promise<MessageResponse<{ readonly items: readonly AnnotationSummary[] }>>;

export interface AnnotationsClientDeps {
  readonly send?: SendNames;
}

export interface AnnotationsClient {
  readonly get: (fullName: string) => Promise<AnnotationSummary | null>;
  readonly invalidate: (fullNames?: readonly string[]) => void;
}

type Resolve = (answer: AnnotationSummary | null) => void;

interface Pending {
  readonly fullName: string;
  readonly waiting: readonly Resolve[];
}

const sendByDefault: SendNames = (fullNames) =>
  sendContentMessage('annotations/byFullNames', { fullNames });

function chunks<T>(items: readonly T[], size: number): readonly (readonly T[])[] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );
}

async function answersFor(
  send: SendNames,
  names: readonly string[],
): Promise<ReadonlyMap<string, AnnotationSummary> | null> {
  try {
    const answer = await send(names);
    return answer.success
      ? new Map(answer.data.items.map((item) => [item.fullName.toLowerCase(), item]))
      : null;
  } catch {
    return null;
  }
}

function withWaiting(
  pending: ReadonlyMap<string, Pending>,
  fullName: string,
  resolve: Resolve,
): ReadonlyMap<string, Pending> {
  const key = fullName.toLowerCase();
  const known = pending.get(key);
  const waiting = [...(known?.waiting ?? []), resolve];
  return new Map([...pending, [key, { fullName: known?.fullName ?? fullName, waiting }]]);
}

function withoutNames<T>(
  cache: ReadonlyMap<string, T>,
  fullNames: readonly string[] | undefined,
): ReadonlyMap<string, T> {
  if (fullNames === undefined) {
    return new Map();
  }
  const drop = new Set(fullNames.map((name) => name.toLowerCase()));
  return new Map([...cache].filter(([key]) => !drop.has(key)));
}

export function createAnnotationsClient(deps: AnnotationsClientDeps = {}): AnnotationsClient {
  const send = deps.send ?? sendByDefault;
  let cache: ReadonlyMap<string, AnnotationSummary | null> = new Map();
  let pending: ReadonlyMap<string, Pending> = new Map();

  const sendChunk = async (batch: readonly Pending[]): Promise<void> => {
    const answers = await answersFor(
      send,
      batch.map((item) => item.fullName),
    );
    batch.forEach((item) => {
      const key = item.fullName.toLowerCase();
      const answer = answers?.get(key) ?? null;
      if (answers !== null) {
        cache = new Map([...cache, [key, answer]]);
      }
      item.waiting.forEach((resolve) => {
        resolve(answer);
      });
    });
  };
  const flush = (): void => {
    const batch = [...pending.values()];
    pending = new Map();
    chunks(batch, ANNOTATION_NAMES_MAX).forEach((chunk) => {
      void sendChunk(chunk);
    });
  };

  return {
    get: (fullName) => {
      const key = fullName.toLowerCase();
      const cached = cache.get(key);
      if (cached !== undefined) {
        return Promise.resolve(cached);
      }
      return new Promise((resolve) => {
        if (pending.size === 0) {
          queueMicrotask(flush);
        }
        pending = withWaiting(pending, fullName, resolve);
      });
    },
    invalidate: (fullNames) => {
      cache = withoutNames(cache, fullNames);
    },
  };
}
