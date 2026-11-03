// The dashboard page (PRD 3.1, 3.11): the settings (language, theme and view mode, T2.19) wrap
// every route; the route comes from the URL hash. Routes now: `/` the library (onboarding while
// no token is connected), `/onboarding` and `/settings`. Later phases add their own routes here,
// for example the unsorted queue (P4) and follow-ups (P5).
import { useEffect, type ReactElement } from 'react';
import { useAuthStatus, type AuthStatus } from '@/features/auth/use-auth-status';
import { OnboardingWizard } from '@/features/auth/OnboardingWizard';
import { BulkRunProvider } from '@/features/bulk/BulkRunProvider';
import { UndoHistoryRoute } from '@/features/bulk/UndoHistoryPage';
import { SyncStatus } from '@/features/corpus/SyncStatus';
import { useSyncStatus } from '@/features/corpus/use-sync-status';
import { SettingsPage } from '@/features/settings/SettingsPage';
import type { Settings, SettingsPatch } from '@/features/settings/settings-schema';
import { SettingsSaveError } from '@/features/settings/SettingsSaveError';
import { useSettings } from '@/features/settings/use-settings';
import type { MessageKey } from '@/shared/i18n/en';
import { nextLocale } from '@/shared/i18n/locale';
import { useDocumentLocale } from '@/shared/i18n/use-document-locale';
import { I18nProvider } from '@/shared/i18n/use-t';
import { useNow } from '@/shared/time/use-now';
import { useTheme } from '@/shared/ui/theme/use-theme';
import { DashboardFooter, DashboardHeader } from './DashboardHeader';
import { LibraryRoute } from './LibraryRoute';
import { useHashState } from './use-hash-state';

export const ROUTES = {
  library: '/',
  onboarding: '/onboarding',
  /** The token step of the onboarding, to replace a token (review L7). */
  onboardingToken: '/onboarding/token',
  settings: '/settings',
  /** Phase 6: the undo history (D21, T6.08). */
  history: '/history',
} as const;

type Page = 'loading' | 'library' | 'onboarding' | 'settings' | 'history';

function pageFor(route: string, auth: AuthStatus): Page {
  if (route === ROUTES.settings || route === ROUTES.history) {
    return route === ROUTES.settings ? 'settings' : 'history';
  }
  if (route === ROUTES.onboarding || route === ROUTES.onboardingToken) {
    return 'onboarding';
  }
  return auth === 'connected' ? 'library' : auth === 'missing' ? 'onboarding' : 'loading';
}

interface ShellProps {
  readonly settings: Settings;
  readonly update: (patch: SettingsPatch) => void;
  /** The last failed save of a setting (review M7). */
  readonly error: MessageKey | null;
}

/**
 * Without a token the library route shows onboarding on its own route, so connecting a token
 * does not swap the page under the wizard before its last step.
 */
function useOnboardingRedirect(
  auth: AuthStatus,
  route: string,
  navigate: ReturnType<typeof useHashState>['navigate'],
): void {
  useEffect(() => {
    if (auth === 'missing' && route === ROUTES.library) {
      navigate(ROUTES.onboarding, { replace: true });
    }
  }, [auth, route, navigate]);
}

function Shell({ settings, update, error }: ShellProps): ReactElement {
  const { route, navigate } = useHashState();
  const auth = useAuthStatus();
  const sync = useSyncStatus(auth.status === 'connected');
  const now = useNow();
  const page = pageFor(route, auth.status);
  const canWrite = auth.profile?.canWriteStars === true;
  useOnboardingRedirect(auth.status, route, navigate);

  return (
    // Phase 6 UI review H1: the runs on GitHub and the bulk status outlive a route change.
    <BulkRunProvider canWriteStars={canWrite}>
      <ShellPage {...{ settings, update, error, route, navigate, page, canWrite, sync, now }} />
    </BulkRunProvider>
  );
}

interface ShellPageProps extends ShellProps {
  readonly route: string;
  readonly navigate: ReturnType<typeof useHashState>['navigate'];
  readonly page: Page;
  readonly canWrite: boolean;
  readonly sync: ReturnType<typeof useSyncStatus>;
  readonly now: number;
}

function ShellPage(props: ShellPageProps): ReactElement {
  const { settings, update, error, route, navigate, page, canWrite, sync, now } = props;
  return (
    <div className="flex min-h-screen flex-col bg-bg text-ink">
      <DashboardHeader
        route={route}
        theme={settings.theme}
        onThemeChange={(theme) => {
          update({ theme });
        }}
        onToggleLocale={() => {
          update({ locale: nextLocale(settings.locale) });
        }}
        status={page === 'library' ? <SyncStatus now={now} sync={sync} /> : null}
      />
      <SettingsSaveError error={error} />
      {page === 'library' ? (
        <LibraryRoute
          listMode={settings.listMode}
          onListModeChange={(listMode) => {
            update({ listMode });
          }}
          canWriteStars={canWrite}
          {...{ sync, now, onNavigate: navigate }}
        />
      ) : null}
      {page === 'onboarding' ? (
        <OnboardingWizard
          key={route}
          initialStep={route === ROUTES.onboardingToken ? 'token' : 'welcome'}
          onDone={() => {
            navigate(ROUTES.library);
          }}
        />
      ) : null}
      {page === 'settings' ? (
        <SettingsPage settings={settings} onChange={update} onNavigate={navigate} />
      ) : null}
      {page === 'history' ? <UndoHistoryRoute canWriteStars={canWrite} now={now} /> : null}
      <DashboardFooter />
    </div>
  );
}

export function DashboardApp(): ReactElement | null {
  const { settings, ready, error, update } = useSettings();
  useDocumentLocale(settings.locale);
  useTheme(settings.theme);
  if (!ready) {
    return null;
  }
  return (
    <I18nProvider locale={settings.locale}>
      <Shell settings={settings} update={update} error={error} />
    </I18nProvider>
  );
}
