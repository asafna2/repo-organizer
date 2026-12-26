// D64: the brand row's menu of the new look, wired to the settings and the routes: the theme, the
// language and the look change the settings; the settings page and the undo history are routes.
import { HISTORY_ROUTE } from '@/features/bulk/UndoStatus';
import type { Settings, SettingsPatch } from '@/features/settings/settings-schema';
import type { LookMenuProps } from './LookMenu';

export function lookMenuOf(
  settings: Settings,
  update: (patch: SettingsPatch) => void,
  navigate: (route: string) => void,
): LookMenuProps {
  return {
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
}
