// D64: the one switch between the looks, the same button wherever it sits: the brand row's menu of
// the new look, the header of the original one and the appearance section of the settings. It
// names the other look ("Back to the original look", "Switch to the new look") and only changes
// the `look` setting, never any data. It asks for the focus to follow it into the other look.
import type { ReactElement, ReactNode } from 'react';
import { useT } from '@/shared/i18n/use-t';
import type { Look } from './look';
import { requestLookFocus, type LookPlace } from './look-focus';

export interface LookSwitchProps {
  readonly look: Look;
  readonly onChange: (look: Look) => void;
  /** Where it sits, so the focus can follow it into the other look. */
  readonly place: LookPlace;
  readonly className?: string;
  /** In the brand row's menu it is one of the menu's items. */
  readonly role?: 'menuitem';
  /** Drawn before the label (the menu's icon). */
  readonly icon?: ReactNode;
  /** A line under the label (the menu says that the data stays). */
  readonly detail?: ReactNode;
}

export function LookSwitch(props: LookSwitchProps): ReactElement {
  const { look, onChange, place } = props;
  const { t } = useT();
  const next: Look = look === 'new' ? 'original' : 'new';
  return (
    <button
      type="button"
      role={props.role}
      data-look-focus={place}
      onClick={() => {
        requestLookFocus(place);
        onChange(next);
      }}
      className={props.className}
    >
      {props.icon}
      <span className={props.detail === undefined ? undefined : 'flex flex-col gap-0.5'}>
        <span>{t(next === 'original' ? 'look.switch.toOriginal' : 'look.switch.toNew')}</span>
        {props.detail}
      </span>
    </button>
  );
}
