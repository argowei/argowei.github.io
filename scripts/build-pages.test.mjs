import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { createDemoState } from './src/app/demo/demo-data.ts';
import { pageNames } from './src/app/page-titles.ts';

const read = (file) => readFileSync(`dist/frontend/browser/${file}`, 'utf8');
const index = read('index.html');

// Keep the expected titles independent of the page generator.
const links = [
  ['overview', 'Network overview'],
  ['devices', 'Devices'],
  ['alerts', 'Alerts'],
  ['events', 'Timeline'],
  ['schedules', 'Schedules'],
  ['discovery', 'Discovery'],
  ['topology', 'Network topology'],
  ['login', 'Sign in'],
  ['setup', 'Set up Argowei'],
  ...createDemoState(Date.now(), true).devices.map(({ id }) => [`devices/${id}`, 'Device details']),
];

test('direct-link cases cover every view of the pinned dashboard', () => {
  const patterns = links.map(([path]) => path.replace(/^devices\/\d+$/, 'devices/:id'));
  assert.deepEqual(new Set(patterns), new Set(pageNames.keys()));
});

for (const [path, title] of links) {
  test(`/${path}/ loads the root bundle with the correct title`, () => {
    const expected = index.replace(
      '<title>Argowei Demo</title>',
      `<title>${title} · Argowei Demo</title>`,
    );
    assert.equal(read(`${path}/index.html`), expected, path);
  });
}

test('404.html keeps the router fallback for unrecognised URLs', () => {
  assert.equal(read('404.html'), index);
});
