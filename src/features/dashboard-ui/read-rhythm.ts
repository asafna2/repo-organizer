// How often the library reads its live data again (reviews M2 of Phase 2 and M8 of the Phase 3
// UI review). While a sync writes page after page, the repositories and the user data are read at
// most once per SYNC_READ_INTERVAL_MS (use-library-screen.ts). Outside a sync the user data is read
// at most once per USER_DATA_READ_INTERVAL_MS: each read rebuilds the index and the 10,000 views,
// about 100 ms with long notes (search/user-data-rebuild-perf.test.ts), and a note autosaves
// every 800 ms while the user types. The open note reads its own record live (use-note-draft.ts).
export const USER_DATA_READ_INTERVAL_MS = 1000;
