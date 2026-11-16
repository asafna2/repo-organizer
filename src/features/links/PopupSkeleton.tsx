// Code review P-L1: the text-free frame of the popup while its language is not known yet, the same
// box as the skeleton of popup.html (keep the two in step). React empties #root on its first render
// even when it draws nothing, so on a first open without a mirrored language (use-settings.ts
// `primed`) the popup keeps this frame until the settings come, never an empty popup.
import type { ReactElement } from 'react';

export function PopupSkeleton(): ReactElement {
  return (
    <div
      aria-hidden="true"
      className="flex w-[400px] max-w-full flex-col border-2 border-frame bg-card"
    >
      <div className="flex min-h-11 items-center border-b border-line ps-3.5 pe-1.5">
        <span className="block size-6 bg-inv" />
      </div>
      <div className="px-4 pt-3.5 pb-4">
        <span className="block h-5 w-40 bg-soft" />
      </div>
    </div>
  );
}
