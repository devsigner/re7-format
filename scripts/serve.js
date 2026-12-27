// Serves dist/ under /re7-format/, like GitHub Pages. Used in development and by the tests of the page.

import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';

const DIST = new URL('../dist/', import.meta.url);
const BASE = '/re7-format/';
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
};

export const serve = async (port = 0) => {
  const server = createServer(async (request, response) => {
    // The URL parser refuses some addresses, and resolves « .. », so the path cannot leave dist/
    try {
      const { pathname } = new URL(request.url, 'http://localhost');
      if (!pathname.startsWith(BASE)) throw new Error('outside the site');
      const file = new URL(`./${pathname.slice(BASE.length) || 'index.html'}`, DIST);
      if (!file.href.startsWith(DIST.href)) throw new Error('outside the site');
      const content = await readFile(file);
      response.writeHead(200, { 'Content-Type': TYPES[extname(file.pathname)] ?? 'application/octet-stream' }).end(content);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}${BASE}`, close: () => server.close() };
};
