// Round 27: the field of a long tags' shelf (TagShelf.tsx), today's search pill in its head. What
// is typed narrows the tags; Enter picks the first one left. The first Escape, or the x, empties
// the field; with the field empty Escape is the page's (the details' modal closes on it).
import { useId, useRef, type KeyboardEvent, type ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { Icon } from './icons';

/** The field's x: it shows every tag again and puts the focus back in the field. */
function FindClear(props: { readonly onClear: () => void }): ReactElement {
  const { t } = useT();
  return (
    <button type="button" className="rn-head-button" onClick={props.onClear}>
      <Icon name="x" size={16} />
      <span className="sr-only">{t('look.shelf.findClear')}</span>
    </button>
  );
}

export function FindField(props: {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onPick: () => void;
}): ReactElement {
  const { t } = useT();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    // An Enter or an Escape that ends a composition (an input method's) is the field's own.
    if (event.nativeEvent.isComposing) {
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      props.onPick();
    } else if (event.key === 'Escape' && props.value !== '') {
      event.preventDefault();
      props.onChange('');
    }
  };
  return (
    <div className="rn-search rn-shelf-find">
      <label htmlFor={id} className="sr-only">
        {t('look.shelf.find')}
      </label>
      <Icon name="search" size={17} />
      <input
        ref={input}
        id={id}
        type="text"
        role="searchbox"
        value={props.value}
        placeholder={t('look.shelf.find')}
        onChange={(event) => {
          props.onChange(event.target.value);
        }}
        onKeyDown={onKeyDown}
        className="rn-search-input"
      />
      {props.value === '' ? null : (
        <FindClear
          onClear={() => {
            props.onChange('');
            input.current?.focus();
          }}
        />
      )}
    </div>
  );
}
