// Runs in the prepared frontend after Angular has emitted the browser bundle.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { createDemoState } from './src/app/demo/demo-data.ts';
import { pageNames, pageTitle } from './src/app/page-titles.ts';

const output = 'dist/frontend/browser';
const index = join(output, 'index.html');
const shell = readFileSync(index, 'utf8');
const marker = '<title>Argowei Demo</title>';
if (!shell.includes(marker) || !shell.includes('<base href="/">')) {
  throw new Error('Expected the demo title and a site-root base URL in the built index');
}

// Unknown URLs still boot the client router with an HTTP 404 status.
copyFileSync(index, join(output, '404.html'));

function publish(path, pattern) {
  if (!/^[a-z][a-z0-9-]*(\/[1-9]\d*)?$/.test(path)) {
    throw new Error(`Unsupported demo page path: ${path}`);
  }
  const title = pageTitle(pattern).replaceAll('&', '&amp;').replaceAll('<', '&lt;');
  const html = shell.replace(marker, () => `<title>${title}</title>`);
  const directory = join(output, path);
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, 'index.html'), html);
}

for (const pattern of pageNames.keys()) {
  if (pattern === 'devices/:id') {
    for (const device of createDemoState(Date.now(), true).devices) {
      publish(`devices/${device.id}`, pattern);
    }
  } else {
    publish(pattern, pattern);
  }
}
