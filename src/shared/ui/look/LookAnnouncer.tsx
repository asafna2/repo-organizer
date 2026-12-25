// D64: says which look is on after a switch, in a live region that is on the page before the
// switch (one the switch mounts would not be heard), and then moves the focus to the matching
// control of the other look (look-focus.ts). The first look of the page is not announced.
import { useEffect, useState, type ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import type { Look } from './look';
import { moveLookFocus } from './look-focus';

export function LookAnnouncer({ look }: { readonly look: Look }): ReactElement {
  const { t } = useT();
  const [seen, setSeen] = useState(look);
  const [text, setText] = useState('');
  if (seen !== look) {
    setSeen(look);
    setText(t(look === 'new' ? 'look.switched.new' : 'look.switched.original'));
  }
  useEffect(() => {
    moveLookFocus();
  }, [look]);
  return (
    <p role="status" className="sr-only">
      {text}
    </p>
  );
}
