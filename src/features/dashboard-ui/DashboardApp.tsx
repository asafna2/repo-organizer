// The dashboard page (PRD 3.1, 3.11): the settings (language, theme and view mode, T2.19) wrap
// every route; the route comes from the URL hash. Routes now: `/` the library (onboarding while
// no token is connected), `/onboarding`, `/settings`, `/history` (P6), `/capture` and
// `/owner-import/<login>` (P7), `/conflicts`, the notes Gist sync left to review (P8), and
// `/onboarding/renew`, renewing the token (D62), and `/settings/tags`, the settings at their tags
// (round 29). Every page sits inside the bulk run provider of the shell.
import { useEffect, type ReactElement } from 'react';
import { useAuthStatus, type AuthStatus } from '@/features/auth/use-auth-status';
import { OnboardingRoute } from '@/features/auth/OnboardingRoute';
import { NoteConflictsPage } from '@/features/gist-ui/NoteConflictsPage';
import { RenewPage } from '@/features/restore/RenewPage';
import { RENEW_ROUTE } from '@/features/restore/restore-routes';
import { BulkRunProvider } from '@/features/bulk/BulkRunProvider';
import { UndoHistoryRoute } from '@/features/bulk/UndoHistoryPage';
import { SyncStatus } from '@/features/corpus/SyncStatus';
import { CaptureRoute } from '@/features/links/CapturePage';
import { libraryPageOf } from '@/features/folders/folder-routes';
import { lookMenuOf } from '@/features/new-look/library/look-menu-props';
import { LookScreen } from '@/features/new-look/library/LookScreen';
import { OwnerImportRoute } from '@/features/owners/OwnerImportRoute';
import { useSyncStatus } from '@/features/corpus/use-sync-status';
import {
  isSettingsRoute,
  SETTINGS_ROUTE,
  SETTINGS_TAGS_ROUTE,
} from '@/features/settings/settings-routes';
import { SettingsPage } from '@/features/settings/SettingsPage';
import type { Settings, SettingsPatch } from '@/features/settings/settings-schema';
import { SettingsSaveError } from '@/features/settings/SettingsSaveError';
import { useSettings } from '@/features/settings/use-settings';
import type { MessageKey } from '@/shared/i18n/en';
import { nextLocale } from '@/shared/i18n/locale';
import { useDocumentLocale } from '@/shared/i18n/use-document-locale';
import { I18nProvider } from '@/shared/i18n/use-t';
import { useNow } from '@/shared/time/use-now';
import { LookAnnouncer } from '@/shared/ui/look/LookAnnouncer';
import { useLook } from '@/shared/ui/look/use-look';
import { useTheme } from '@/shared/ui/theme/use-theme';
import { DashboardFooter, DashboardHeader } from './DashboardHeader';
import { LibraryRoute } from './LibraryRoute';
import { useHashState } from './use-hash-state';
import { showTagInLibrary } from '@/features/tag-share/TagImportSection';

export const ROUTES = {
  library: '/',
  onboarding: '/onboarding',
  /** The token step of the onboarding, to replace a token (review L7). */
  onboardingToken: '/onboarding/token',
  /** D62: renewing the token, from the library's alerts and the token banner. */
  onboardingRenew: RENEW_ROUTE,
  settings: SETTINGS_ROUTE,
  /** Round 29: the settings at their tags, from the tags' shelf's "Manage the tags". */
  settingsTags: SETTINGS_TAGS_ROUTE,
  /** Phase 6: the undo history (D21, T6.08). */
  history: '/history',
  /** T7.18: the context menu's capture of a tab. */
  capture: '/capture',
  /** T7.22: the import from an owner page, `#/owner-import/<login>`. */
  ownerImport: '/owner-import/',
  /** T8.09: the notes Gist sync left to review. */
  conflicts: '/conflicts',
} as const;

type Page =
  | 'loading'
  | 'library'
  | 'onboarding'
  | 'renew'
  | 'settings'
  | 'history'
  | 'capture'
  | 'owner-import'
  | 'conflicts';

/** The pages of Phase 7 that need a token: the tab capture and the owner import. */
function connectedPageFor(route: string): Page {
  if (route === ROUTES.capture) {
    return 'capture';
  }
  return route.startsWith(ROUTES.ownerImport) ? 'owner-import' : 'library';
}

function pageFor(route: string, auth: AuthStatus): Page {
  if (route === ROUTES.conflicts) {
    return 'conflicts';
  }
  if (isSettingsRoute(route) || route === ROUTES.history) {
    return route === ROUTES.history ? 'history' : 'settings';
  }
  if (route === ROUTES.onboarding || route === ROUTES.onboardingToken) {
    return 'onboarding';
  }
  if (route === ROUTES.onboardingRenew) {
    return 'renew';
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

/**
 * Phase 7: the context menu's tab capture (T7.18) and the import from an owner page (T7.22). Code
 * review M5: each visit mark of `#/capture` mounts the page anew, so it reads the new capture;
 * M-B: a mark this tab read already reads nothing and goes to the library instead.
 */
function PhaseSevenPages(props: {
  readonly page: Page;
  readonly route: string;
  readonly navigate: ReturnType<typeof useHashState>['navigate'];
  readonly forkTags: boolean;
}): ReactElement | null {
  const { visit } = useHashState();
  if (props.page === 'capture') {
    return (
      <CaptureRoute
        key={visit ?? ''}
        visit={visit}
        navigate={props.navigate}
        forkTags={props.forkTags}
      />
    );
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
  const authStatus = auth.status;
  const canWrite = auth.profile?.canWriteStars === true;
  useOnboardingRedirect(auth.status, route, navigate);

  return (
    // Phase 6 UI review H1: the runs on GitHub and the bulk status outlive a route change.
    <BulkRunProvider canWriteStars={canWrite}>
      <ShellPage
        {...{ settings, update, error, route, navigate, page, canWrite, sync, now, authStatus }}
        lost={auth.lost}
      />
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
  readonly authStatus: AuthStatus;
  /** D62: the stored token can no longer be read back (useAuthStatus). */
  readonly lost: boolean;
}

/** The onboarding's routes; a change of route starts the wizard anew. */
function OnboardingPage(props: {
  readonly route: string;
  readonly navigate: ReturnType<typeof useHashState>['navigate'];
  readonly auth: AuthStatus;
  readonly lost: boolean;
  readonly sync: ReturnType<typeof useSyncStatus>;
}): ReactElement {
  const { route, navigate } = props;
  return (
    <OnboardingRoute
      key={route}
      atToken={route === ROUTES.onboardingToken}
      auth={props.auth}
      lost={props.lost}
      sync={props.sync}
      onDone={() => {
        navigate(ROUTES.library);
      }}
      onOpenSettings={() => {
        navigate(ROUTES.settings);
      }}
      onRenew={() => {
        navigate(ROUTES.onboardingRenew, { replace: true });
      }}
      onAlreadyDone={() => {
        navigate(ROUTES.library, { replace: true });
      }}
    />
  );
}

/**
 * D64: the routes the new look draws: the library and its views, folders and repositories. The
 * triage queue and the follow-up list, like every other page, stay today's (inside .rn-legacy).
 */
function drawsNewLook(settings: Settings, page: Page, route: string): boolean {
  const kind = libraryPageOf(route).kind;
  return settings.look === 'new' && page === 'library' && kind !== 'triage' && kind !== 'due';
}

const SHELL = 'flex min-h-screen flex-col bg-bg text-ink';

/** The page's frame: the new look's page, today's page in the new look, or today's page. */
function frameClass(look: Settings['look'], drawsNew: boolean): string {
  if (drawsNew) {
    return 'rn-page';
  }
  return look === 'new' ? `rn-legacy ${SHELL}` : SHELL;
}

/** Today's header, with the switch between the looks (D64). */
function ShellHeader(props: ShellPageProps): ReactElement {
  const { settings, update, route, page, sync, now } = props;
  return (
    <DashboardHeader
      route={route}
      theme={settings.theme}
      look={settings.look}
      onLookChange={(look) => {
        update({ look });
      }}
      onThemeChange={(theme) => {
        update({ theme });
      }}
      onToggleLocale={() => {
        update({ locale: nextLocale(settings.locale) });
      }}
      status={page === 'library' ? <SyncStatus now={now} sync={sync} /> : null}
    />
  );
}

/**
 * The library in either look (LookScreen.tsx). Review B: it keeps its place in the tree for every
 * library route and both looks, so a trip to the triage queue or the follow-up list, or a switch
 * of the look, keeps the user data, the repositories and the screen's state, and starts no sync.
 */
function LibraryPage(props: ShellPageProps & { readonly drawsNew: boolean }): ReactElement {
  const { settings, update, navigate, canWrite, sync, now } = props;
  const menu = props.drawsNew ? lookMenuOf(settings, update, navigate) : null;
  return (
    <LibraryRoute
      listMode={settings.listMode}
      forkTags={settings.forkTags}
      onListModeChange={(listMode) => {
        update({ listMode });
      }}
      canWriteStars={canWrite}
      {...{ sync, now, onNavigate: navigate }}
      renderScreen={(screen) => <LookScreen {...screen} menu={menu} />}
    />
  );
}

/** Every page in one frame; the new look's library draws its own head and foot. */
function ShellPage(props: ShellPageProps): ReactElement {
  const { settings, update, error, route, navigate, page, canWrite, sync, now, authStatus } = props;
  const drawsNew = drawsNewLook(settings, page, route);
  return (
    <div className={frameClass(settings.look, drawsNew)}>
      {drawsNew ? null : <ShellHeader {...props} />}
      <SettingsSaveError error={error} />
      {page === 'library' ? <LibraryPage {...props} drawsNew={drawsNew} /> : null}
      {page === 'onboarding' ? (
        <OnboardingPage {...{ route, navigate, sync }} auth={authStatus} lost={props.lost} />
      ) : null}
      {page === 'renew' ? (
        <RenewPage
          onDone={() => {
            navigate(ROUTES.library);
          }}
        />
      ) : null}
      {page === 'settings' ? (
        <SettingsPage
          {...{ settings, onChange: update, onNavigate: navigate, onShowTag: showTagInLibrary }}
          {...(route === ROUTES.settingsTags ? { section: 'tags' as const } : {})}
        />
      ) : null}
      {page === 'history' ? <UndoHistoryRoute canWriteStars={canWrite} now={now} /> : null}
      {page === 'conflicts' ? <NoteConflictsPage onNavigate={navigate} /> : null}
      <PhaseSevenPages page={page} route={route} navigate={navigate} forkTags={settings.forkTags} />
      {drawsNew ? null : <DashboardFooter />}
    </div>
  );
}

export function DashboardApp(): ReactElement | null {
  const { settings, ready, error, update } = useSettings();
  useDocumentLocale(settings.locale);
  useTheme(settings.theme);
  useLook(settings.look);
  if (!ready) {
    return null;
  }
  return (
    <I18nProvider locale={settings.locale}>
      <Shell settings={settings} update={update} error={error} />
      <LookAnnouncer look={settings.look} />
    </I18nProvider>
  );
}
