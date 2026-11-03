// The hourly REST budget for the header (Phase 2, step 6), read with the stored token. It is
// read again whenever `refreshKey` changes, for example after each sync. Failures show nothing.
import { useEffect, useState } from 'react';
import type { GitHubClient } from '@/features/github-api/http-client';
import { fetchRateBudget, type RateBudget } from '@/features/github-api/rate-budget';

export function useRateBudget(
  getClient: () => Promise<GitHubClient | null>,
  refreshKey: string,
): RateBudget | null {
  const [budget, setBudget] = useState<RateBudget | null>(null);

  useEffect(() => {
    let live = true;
    const load = async (): Promise<void> => {
      const client = await getClient();
      const result = client === null ? null : await fetchRateBudget(client);
      if (live && result?.success === true) {
        setBudget(result.data);
      }
    };
    void load();
    return () => {
      live = false;
    };
  }, [getClient, refreshKey]);

  return budget;
}
