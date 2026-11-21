// Unsaved drafts of the panel note, per repository, in the content script's memory (security
// review M-1, code review L1). A save can wait, fail or be refused (a blank note needs the button),
// so a draft must outlive the field: closing the panel, a re-render or GitHub swapping the header
// keeps what the person typed, as `rememberUnsaved` does in the dashboard. Nothing is stored
// anywhere else, and a reload ends it.

export interface NoteDrafts {
  readonly get: (fullName: string) => string | undefined;
  readonly set: (fullName: string, draft: string) => void;
  readonly forget: (fullName: string) => void;
}

export function createNoteDrafts(): NoteDrafts {
  let drafts: ReadonlyMap<string, string> = new Map();
  const keyOf = (fullName: string) => fullName.toLowerCase();
  return {
    get: (fullName) => drafts.get(keyOf(fullName)),
    set: (fullName, draft) => {
      drafts = new Map([...drafts, [keyOf(fullName), draft]]);
    },
    forget: (fullName) => {
      const key = keyOf(fullName);
      drafts = new Map([...drafts].filter(([known]) => known !== key));
    },
  };
}
