import { routes } from '../app.routes';
import { demoRoutes, pageNames, pageTitle } from './demo-pages';

describe('demo page titles', () => {
  it('covers exactly the routable views of the pinned dashboard', () => {
    const paths = routes
      .filter((route) => route.redirectTo === undefined)
      .map((route) => route.path);
    expect([...pageNames.keys()].sort()).toEqual(paths.sort());
  });

  it('matches static titles on client navigation and preserves redirects and guards', () => {
    const configured = demoRoutes(routes);
    for (const [index, route] of routes.entries()) {
      if (route.redirectTo !== undefined) {
        expect(configured[index]).toBe(route);
      } else {
        expect(configured[index]).toEqual({ ...route, title: pageTitle(route.path!) });
      }
    }
    expect(pageTitle('events')).toBe('Timeline · Argowei Demo');
    expect(pageTitle('devices/:id')).toBe('Device details · Argowei Demo');
  });
});
