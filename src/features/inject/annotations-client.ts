// The content script's client of `annotations/byFullNames` (T7.07). Stub: specified by
// annotations-client.test.ts.
import type { MessageResponse } from '@/shared/messaging/protocol';
import type { AnnotationSummary } from '@/shared/messaging/protocol-inject';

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

export const createAnnotationsClient: (deps?: AnnotationsClientDeps) => AnnotationsClient = () => ({
  get: () => Promise.resolve(null),
  invalidate: () => undefined,
});
