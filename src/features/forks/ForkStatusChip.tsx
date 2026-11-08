// Round 3, the user's item 17: how an own fork stands, on its card and row. Not written yet.
import type { RepoView } from '@/features/search/repo-view';

export function ForkStatusChip(props: { readonly repo: RepoView }) {
  return props.repo.forkStatus === null ? null : null;
}
