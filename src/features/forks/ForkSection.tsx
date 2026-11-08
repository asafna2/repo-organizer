// Round 3, the user's item 17: the upstream section of an own fork's details. Not written yet.
import type { RepoView } from '@/features/search/repo-view';

export function ForkSection(props: { readonly repo: RepoView; readonly now: number }) {
  return props.repo.forkStatus === null || props.now < 0 ? null : null;
}
