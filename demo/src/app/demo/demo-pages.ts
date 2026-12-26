import type { Routes } from '@angular/router';

// The Pages build and Angular navigation share the same browser titles.
export const pageNames: ReadonlyMap<string, string> = new Map([
  ['overview', 'Network overview'],
  ['devices', 'Devices'],
  ['devices/:id', 'Device details'],
  ['alerts', 'Alerts'],
  ['events', 'Timeline'],
  ['schedules', 'Schedules'],
  ['discovery', 'Discovery'],
  ['topology', 'Network topology'],
  ['login', 'Sign in'],
  ['setup', 'Set up Argowei'],
]);

export function pageTitle(path: string): string {
  const name = pageNames.get(path);
  if (!name) throw new Error(`Missing demo page for ${path}`);
  return `${name} · Argowei Demo`;
}

export function demoRoutes(routes: Routes): Routes {
  return routes.map((route) =>
    route.redirectTo === undefined ? { ...route, title: pageTitle(route.path ?? '') } : route,
  );
}
