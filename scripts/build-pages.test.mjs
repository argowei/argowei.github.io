import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { createDemoState } from './src/app/demo/demo-data.ts';

const read = (file) => readFileSync(`dist/frontend/browser/${file}`, 'utf8');
const index = read('index.html');

test('direct views and seeded devices load the root bundle with the correct title', () => {
  const links = [
    ['topology', 'Network topology'],
    ['events', 'Timeline'],
    ['devices', 'Devices'],
    ...createDemoState(Date.now(), true).devices.map(({ id }) => [`devices/${id}`, 'Device details']),
  ];
  for (const [path, title] of links) {
    const expected = index.replace(
      '<title>Argowei Demo</title>',
      `<title>${title} · Argowei Demo</title>`,
    );
    assert.equal(read(`${path}/index.html`), expected, path);
  }
});

test('unrecognised URLs keep the router fallback', () => {
  assert.equal(read('404.html'), index);
});
