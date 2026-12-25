// D64: the dashboard's library route in the new look: today's library route (the live user data
// and the services) drawing the new screen, with the settings the brand row's menu changes. A
// setting that fails to save says so above it, as on today's pages.
import type { ReactElement } from 'react';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import { HISTORY_ROUTE } from '@/features/bulk/UndoStatus';
import { LibraryRoute } from '@/features/dashboard-ui/LibraryRoute';
import type { Settings, SettingsPatch } from '@/features/settings/settings-schema';
import { SettingsSaveError } from '@/features/settings/SettingsSaveError';
import type { MessageKey } from '@/shared/i18n/en';
import type { LookMenuProps } from './LookMenu';
import { NewLibraryScreen } from './NewLibraryScreen';

export interface NewLibraryPageProps {
  readonly settings: Settings;
  readonly update: (patch: SettingsPatch) => void;
  readonly error: MessageKey | null;
  readonly navigate: (route: string) => void;
  readonly canWrite: boolean;
  readonly sync: SyncStatusState;
  readonly now: number;
}

export function NewLibraryPage(props: NewLibraryPageProps): ReactElement {
  const { settings, update, navigate } = props;
  const menu: LookMenuProps = {
    theme: settings.theme,
    locale: settings.locale,
    look: settings.look,
    onThemeChange: (theme) => {
      update({ theme });
    },
    onLocaleChange: (locale) => {
      update({ locale });
    },
    onLookChange: (look) => {
      update({ look });
    },
    onHistory: () => {
      navigate(HISTORY_ROUTE);
    },
    onSettings: () => {
      navigate('/settings');
    },
  };
  return (
    <div className="rn-page">
      <SettingsSaveError error={props.error} />
      <LibraryRoute
        listMode={settings.listMode}
        forkTags={settings.forkTags}
        onListModeChange={(listMode) => {
          update({ listMode });
        }}
        canWriteStars={props.canWrite}
        sync={props.sync}
        now={props.now}
        onNavigate={navigate}
        renderScreen={(screen) => <NewLibraryScreen {...screen} menu={menu} />}
      />
    </div>
  );
}
