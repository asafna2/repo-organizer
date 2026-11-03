// The dashboard page (PRD 3.1, 3.11): the settings (language, theme and view mode, T2.19) wrap
// every route; the route comes from the URL hash. Routes now: `/` the library (onboarding while
// no token is connected), `/onboarding` and `/settings`. Later phases add their own routes here,
// for example the unsorted queue (P4) and follow-ups (P5).
import { useEffect, type ReactElement } from 'react';
import { useAuthStatus, type AuthStatus } from '@/features/auth/use-auth-status';
import { OnboardingWizard } from '@/features/auth/OnboardingWizard';
import { SyncStatus } from '@/features/corpus/SyncStatus';
import { CapturePage } from '@/features/links/CapturePage';
import { OwnerImportRoute } from '@/features/owners/OwnerImportRoute';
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
  /** T7.18: the context menu's capture of a tab. */
  capture: '/capture',
  /** T7.22: the import from an owner page, `#/owner-import/<login>`. */
  ownerImport: '/owner-import/',
} as const;

type Page = 'loading' | 'library' | 'onboarding' | 'settings' | 'capture' | 'owner-import';

/** The pages of Phase 7 that need a token: the tab capture and the owner import. */
function connectedPageFor(route: string): Page {
  if (route === ROUTES.capture) {
    return 'capture';
  }
  return route.startsWith(ROUTES.ownerImport) ? 'owner-import' : 'library';
}

function pageFor(route: string, auth: AuthStatus): Page {
  if (route === ROUTES.settings) {
    return 'settings';
  }
  if (route === ROUTES.onboarding || route === ROUTES.onboardingToken) {
    return 'onboarding';
  }
  if (auth !== 'connected') {
    return auth === 'missing' ? 'onboarding' : 'loading';
  }
  return connectedPageFor(route);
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

/** Phase 7: the context menu's tab capture (T7.18) and the import from an owner page (T7.22). */
function PhaseSevenPages(props: {
  readonly page: Page;
  readonly route: string;
  readonly navigate: (route: string) => void;
}): ReactElement | null {
  if (props.page === 'capture') {
    return <CapturePage onNavigate={props.navigate} />;
  }
  if (props.page !== 'owner-import') {
    return null;
  }
  const login = props.route.slice(ROUTES.ownerImport.length);
  return <OwnerImportRoute key={login} login={login} onNavigate={props.navigate} />;
}

function Shell({ settings, update, error }: ShellProps): ReactElement {
  const { route, navigate } = useHashState();
  const auth = useAuthStatus();
  const sync = useSyncStatus(auth.status === 'connected');
  const now = useNow();
  const page = pageFor(route, auth.status);
  useOnboardingRedirect(auth.status, route, navigate);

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
          canWriteStars={auth.profile?.canWriteStars === true}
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
      <PhaseSevenPages page={page} route={route} navigate={navigate} />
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
