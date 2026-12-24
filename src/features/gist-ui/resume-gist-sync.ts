// Review F3: after a token save, a Gist sync that is on runs at once with the new token, so the
// backup goes on without waiting for its next trigger (which runs again anyway once a token was
// saved since GitHub refused one, gist-scheduler.ts). Nothing more is asked while it is off. The
// sync's own answer is not waited for: the page that saved the token goes on at once. Review round
// 2 L4: when a run is under way (perhaps with the old token), the background answers `busy` and
// runs this one once that run is over.
import { sendMessage } from '@/shared/messaging/client';

export async function resumeGistSync(): Promise<void> {
  const gist = await sendMessage('gist/status', {});
  if (gist.success && gist.data.status.enabled) {
    void sendMessage('gist/syncNow', {});
  }
}
