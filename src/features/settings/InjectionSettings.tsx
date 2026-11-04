// T7.09 (PRD Phase 7 step 7): the switches of the injection on github.com, in the settings page:
// one for every page, one per surface, and how many pages the person hid with "Hide" (each comes
// back with the "Show Repo Organizer" button on that page). The settings page is an extension
// page, so it reads and writes `inject.v1` itself (inject-settings.ts); the content script only
// ever learns the switches of its own page from the background.
import { useEffect, useId, useMemo, useState, type ReactElement } from 'react';
import {
  createInjectSettingsStore,
  type InjectSettingsPatch,
  type InjectSettingsStore,
} from '@/features/inject/inject-settings';
import { useT } from '@/shared/i18n/use-t';
import {
  INJECT_SURFACES,
  type InjectSettings,
  type InjectSurface,
} from '@/shared/messaging/protocol-inject';

export interface InjectionSettingsProps {
  readonly store?: InjectSettingsStore;
}

const CHECK = 'size-4 accent-current';
const ROW = 'flex min-h-10 cursor-pointer items-center gap-3';

function useInjectSettings(store: InjectSettingsStore) {
  const [value, setValue] = useState<InjectSettings | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    void store.load().then((loaded) => {
      if (live) {
        setValue(loaded);
      }
    });
    return () => {
      live = false;
    };
  }, [store]);
  const save = async (patch: InjectSettingsPatch): Promise<void> => {
    try {
      setValue(await store.save(patch));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  };
  return { value, failed, save };
}

interface SurfacesProps {
  readonly value: InjectSettings;
  readonly onChange: (surface: InjectSurface, on: boolean) => void;
}

function Surfaces({ value, onChange }: SurfacesProps): ReactElement {
  const { t } = useT();
  return (
    <fieldset disabled={!value.enabled} className="flex flex-col ps-7 disabled:opacity-60">
      <legend className="sr-only">{t('settings.inject.surfaces')}</legend>
      {INJECT_SURFACES.map((surface) => (
        <label key={surface} className={ROW}>
          <input
            type="checkbox"
            className={CHECK}
            checked={value.surfaces[surface]}
            onChange={(event) => {
              onChange(surface, event.target.checked);
            }}
          />
          {t(`settings.inject.surface.${surface}`)}
        </label>
      ))}
    </fieldset>
  );
}

export function InjectionSettings({ store }: InjectionSettingsProps): ReactElement {
  const { t } = useT();
  const titleId = useId();
  const settings = useMemo(() => store ?? createInjectSettingsStore(), [store]);
  const { value, failed, save } = useInjectSettings(settings);
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-2">
      <h2 id={titleId} className="font-display text-[26px]">
        {t('settings.inject.title')}
      </h2>
      <p className="text-ink2">{t('settings.inject.intro')}</p>
      {value === null ? null : (
        <div className="flex flex-col border-b border-line pb-3">
          <label className={`${ROW} font-bold`}>
            <input
              type="checkbox"
              className={CHECK}
              checked={value.enabled}
              onChange={(event) => void save({ enabled: event.target.checked })}
            />
            {t('settings.inject.enabled')}
          </label>
          <Surfaces
            value={value}
            onChange={(surface, on) => void save({ surfaces: { [surface]: on } })}
          />
          {value.hiddenPages.length === 0 ? null : (
            <p className="text-ink2">
              {t('settings.inject.hidden', { count: value.hiddenPages.length })}
            </p>
          )}
        </div>
      )}
      {failed ? (
        <p role="alert" className="font-bold text-danger">
          {t('errors.settings.storage')}
        </p>
      ) : null}
    </section>
  );
}
