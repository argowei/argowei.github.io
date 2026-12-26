import { routes } from '../app.routes';

describe('demo page titles', () => {
  it('identifies the simulation on every view, including device profiles', () => {
    for (const route of routes.filter((route) => route.redirectTo === undefined)) {
      expect(route.title).toMatch(/ · Argowei Demo$/);
    }
    expect(routes.find((route) => route.path === 'devices/:id')?.title).toBe(
      'Device details · Argowei Demo',
    );
  });
});
