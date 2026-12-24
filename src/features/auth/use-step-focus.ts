// Review M3: each new step of a wizard moves the focus to its heading, since the button that led
// there is gone. The first step takes it only when the user came to it on purpose. D62: the
// onboarding and the restore wizard share it, and so does each answer of the restore's backup
// step, which replaces the button that asked.
import { useEffect, useRef, type RefObject } from 'react';

export function useStepFocus(
  step: string,
  content: RefObject<HTMLElement | null>,
  focusFirst: boolean,
): void {
  const shown = useRef<string | null>(focusFirst ? null : step);
  useEffect(() => {
    if (shown.current !== step) {
      shown.current = step;
      content.current?.querySelector<HTMLElement>('h1')?.focus();
    }
  }, [step, content]);
}
