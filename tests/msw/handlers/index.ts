import type { AnyHandler } from 'msw';

// Default handlers shared by every test. Feature tests add their own with `server.use(...)`.
// Synthetic hosts only: tests never reach api.github.com or github.com.
export const handlers: readonly AnyHandler[] = [];
