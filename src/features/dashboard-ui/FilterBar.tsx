import type { ReactElement } from 'react';
import type { LanguageFacet, RepoFilters } from '@/features/search/filters';

export interface FilterBarProps {
  readonly filters: RepoFilters;
  readonly languages: readonly LanguageFacet[];
  readonly canClear: boolean;
  readonly onChange: (filters: RepoFilters) => void;
  readonly onClear: () => void;
}

export function FilterBar(props: FilterBarProps): ReactElement {
  throw new Error(`not implemented: ${typeof props}`);
}
