// The choices of the owner picker (T7.22, FR-19, OrgImport.dc.html), as pure functions: which rows
// are picked, the mode for all rows (save in the extension by default, D45) with an override per
// row, and whether the picked rows go into the new folder named after the owner (D47). Only rows
// that are new (not starred or saved yet) and shown (D46 hides forks and archived) are sent, and
// without Starring write every row is saved. The import route is `#/owner-import/<login>`.
import { isGitHubLogin } from '@/features/inject/page-detect';
import type { ImportChoiceInput, OwnerRepoRow } from '@/shared/messaging/protocol-owners';

export type ImportAction = ImportChoiceInput['action'];

export interface ImportChoices {
  readonly picked: ReadonlySet<number>;
  readonly mode: ImportAction;
  readonly overrides: ReadonlyMap<number, ImportAction>;
  readonly ownerFolder: boolean;
}

export const EMPTY_CHOICES: ImportChoices = {
  picked: new Set(),
  mode: 'save',
  overrides: new Map(),
  ownerFolder: true,
};

const ROUTE_PREFIX = '/owner-import/';

/** The owner of an import route, or null when the route names no GitHub login. */
export function ownerImportLoginOf(route: string): string | null {
  if (!route.startsWith(ROUTE_PREFIX)) {
    return null;
  }
  const login = route.slice(ROUTE_PREFIX.length);
  return isGitHubLogin(login) ? login : null;
}

export function withPick(choices: ImportChoices, id: number, on: boolean): ImportChoices {
  const picked = on
    ? new Set([...choices.picked, id])
    : new Set([...choices.picked].filter((each) => each !== id));
  return { ...choices, picked };
}

/** A new mode for all rows clears the overrides of single rows, as in the design. */
export function withMode(choices: ImportChoices, mode: ImportAction): ImportChoices {
  return { ...choices, mode, overrides: new Map() };
}

export function withOverride(
  choices: ImportChoices,
  id: number,
  action: ImportAction,
): ImportChoices {
  return { ...choices, overrides: new Map([...choices.overrides, [id, action]]) };
}

export function actionOf(choices: ImportChoices, id: number, canWriteStars: boolean): ImportAction {
  return canWriteStars ? (choices.overrides.get(id) ?? choices.mode) : 'save';
}

function chosenRows(choices: ImportChoices, shown: readonly OwnerRepoRow[]) {
  return shown.filter((row) => row.state === 'new' && choices.picked.has(row.id));
}

/** The items of `owner/import` for the picked new rows among `shown`. */
export function importItemsOf(
  choices: ImportChoices,
  shown: readonly OwnerRepoRow[],
  canWriteStars: boolean,
): readonly ImportChoiceInput[] {
  const target = choices.ownerFolder
    ? ({ kind: 'owner-folder' } as const)
    : ({ kind: 'none' } as const);
  return chosenRows(choices, shown).map((row) => ({
    id: row.id,
    action: actionOf(choices, row.id, canWriteStars),
    target,
  }));
}

/** None, some or all of the shown rows that can still be picked are picked. */
export type PickState = 'none' | 'some' | 'all';

/** Scaffold for the try-out fix: reads any pick as some. */
export function pickState(choices: ImportChoices, shown: readonly OwnerRepoRow[]): PickState {
  return shown.length > 0 && choices.picked.size > 0 ? 'some' : 'none';
}

/** Scaffold for the try-out fix: picks nothing yet. */
export function withAllPicked(
  choices: ImportChoices,
  shown: readonly OwnerRepoRow[],
  on: boolean,
): ImportChoices {
  return on ? choices : { ...choices, picked: new Set() };
}

export function choiceCounts(
  choices: ImportChoices,
  shown: readonly OwnerRepoRow[],
  canWriteStars: boolean,
): { readonly chosen: number; readonly stars: number; readonly saves: number } {
  const items = importItemsOf(choices, shown, canWriteStars);
  const stars = items.filter((item) => item.action === 'star').length;
  return { chosen: items.length, stars, saves: items.length - stars };
}
