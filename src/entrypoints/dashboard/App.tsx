import type { ReactElement } from 'react';
import { DashboardApp } from '@/features/dashboard-ui/DashboardApp';

// The dashboard entrypoint stays thin: the app, its routes and its screens live in
// src/features/dashboard-ui (covered by the unit tests and the coverage gate).
export function App(): ReactElement {
  return <DashboardApp />;
}
