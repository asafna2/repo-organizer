// D63 (the user's request of 2026-12-25): the forks section of the settings, right after the
// appearance (Settings.dc.html): one switch, `forkTags` of settings.v1, that lets the user's own
// forks show their original's tags. Its text says what it does, and is tied to the switch with
// aria-describedby. The switch saves at once through the settings hook, as the appearance does,
// so a failed save shows `errors.settings.storage` with the others (SettingsSaveError).
import { useId, type ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';

export interface ForkSettingsProps {
  readonly forkTags: boolean;
  readonly onChange: (forkTags: boolean) => void;
}

// The look of the switches of InjectionSettings.
const CHECK = 'size-4 accent-current';
const ROW = 'flex min-h-10 cursor-pointer items-center gap-3';

export function ForkSettings({ forkTags, onChange }: ForkSettingsProps): ReactElement {
  const { t } = useT();
  const titleId = useId();
  const hintId = useId();
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-2">
      <h2 id={titleId} className="font-display text-[26px]">
        {t('settings.forks.title')}
      </h2>
      <p className="text-ink2">{t('settings.forks.intro')}</p>
      <div className="flex flex-col gap-0.5 border-b border-line pb-3">
        <label className={`${ROW} font-bold`}>
          <input
            type="checkbox"
            className={CHECK}
            checked={forkTags}
            aria-describedby={hintId}
            onChange={(event) => {
              onChange(event.target.checked);
            }}
          />
          {t('settings.forks.tags')}
        </label>
        <p id={hintId} className="ps-7 text-ink2">
          {t('settings.forks.tagsHint')}
        </p>
      </div>
    </section>
  );
}
