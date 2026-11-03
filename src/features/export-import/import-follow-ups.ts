// Follow-ups in an import (T5.08, Phase 5 review M1). `lastNotifiedAt` is bookkeeping of the device
// that showed the notification, not a stamp, so the future-stamp check does not cover it. A mark
// after the import time (a hand-edited file, or a device whose clock ran ahead) would mute the
// item's reminder here, so the import writes it as none. A mark before the import time stays: the
// item was notified for that fire time already.
import type { FollowUp } from '@/shared/db/types';

/** The follow-up without a notification mark after `now`. */
export function withoutFutureNotification(followUp: FollowUp, now: number): FollowUp {
  return followUp.lastNotifiedAt !== null && Date.parse(followUp.lastNotifiedAt) > now
    ? { ...followUp, lastNotifiedAt: null }
    : followUp;
}

/** Every follow-up of an import, with no notification mark after the import time. */
export function importedFollowUps(
  followUps: readonly FollowUp[],
  now: number,
): readonly FollowUp[] {
  return followUps.map((followUp) => withoutFutureNotification(followUp, now));
}
