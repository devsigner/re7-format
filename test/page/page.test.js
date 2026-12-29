// Tests of the built page, in real browsers. Run `npm run test:page`, which builds it first.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { chromium, webkit } from 'playwright';
import { serve } from '../../scripts/serve.js';
import { validate } from '../../src/node.js';
import { PAGE_FR } from '../../site/texts.js';
import { ACCEPTED, ERRORS, WARNINGS } from '../cases.js';
import { loadExample, readText, zipOf } from '../helpers.js';

const TIMEOUT = 10_000;

let site;
before(async () => { site = await serve(); });
after(() => site.close());

for (const browserType of [chromium, webkit]) {
  describe(`page in ${browserType.name()}`, () => {
    let browser;
    before(async () => { browser = await browserType.launch(); });
    after(() => browser.close());

    /** Runs a test in a fresh page, then checks that nothing went wrong or outside. */
    const withPage = (run, options = {}) => async () => {
      const context = await browser.newContext({ locale: 'en-US', ...options });
      const page = await context.newPage();
      page.setDefaultTimeout(TIMEOUT);
      const problems = [];
      const requests = [];
      page.on('pageerror', (error) => problems.push(String(error)));
      page.on('console', (message) => { if (message.type() === 'error') problems.push(message.text()); });
      // « blob: » is the chosen file, read from memory: WebKit lists it as a request
      context.on('request', (request) => { if (!request.url().startsWith('blob:')) requests.push(request.url()); });
      try {
        await page.goto(site.url);
        await run(page, requests);
        assert.deepEqual(problems, []);
        assert.deepEqual(requests.filter((url) => !url.startsWith(site.url)), []);
      } finally {
        await context.close();
      }
    };

    const choose = (page, bytes, name = 'file.re7') =>
      page.setInputFiles('#file', { name, mimeType: 'application/octet-stream', buffer: Buffer.from(bytes) });
    const outcome = (page, expected) => page.waitForSelector(`#status[data-outcome="${expected}"]`);

    it('links the name of the author in the footer', withPage(async (page) => {
      const author = page.locator('footer').getByRole('link', { name: 'Cedric Darricau', exact: true });
      assert.equal(await author.getAttribute('href'), 'https://darricau.dev/');
    }));

    it('validates the example', withPage(async (page) => {
      await page.click('#sample');
      await outcome(page, 'valid');
      assert.equal(await page.textContent('#status'), 'recipe-share.re7 is valid.');
      assert.match(await page.innerText('.summary'), /Recipes\s+1/);
    }));

    it('explains what is wrong, without any request', withPage(async (page, requests) => {
      const files = loadExample('recipe-share');
      Object.assign(files['recipes.json'].recipes[0], { servings: 0, id: 'crepes' });
      await page.waitForSelector('#form');
      const known = requests.length;
      await choose(page, zipOf(files));
      await outcome(page, 'invalid');
      assert.equal(await page.textContent('#status'), 'file.re7 is not valid: 1 error.');
      assert.equal(await page.textContent('.issues.error .location'), 'recipes.json#/recipes/0/servings');
      assert.equal(await page.locator('.issues.warning li').count(), 1);
      assert.deepEqual(requests.slice(known).filter((url) => !url.endsWith('/worker.js')), []);
    }));

    it('shows the content of a file as text', withPage(async (page) => {
      const html = '<img src=x onerror=alert(1)>';
      const files = loadExample('recipe-share');
      files['recipes.json'].recipes[0].course = html;
      await choose(page, zipOf(files), `${html}.re7`);
      await outcome(page, 'invalid');
      assert.ok((await page.textContent('.issues.error')).includes(html));
      assert.equal(await page.locator('#validate ~ * img').count(), 0);
    }));

    it('keeps the file chosen while the example is downloading', withPage(async (page) => {
      let release;
      const released = new Promise((resolve) => { release = resolve; });
      await page.route('**/recipe-share.re7', async (route) => { await released; await route.continue(); });
      await page.click('#sample');
      await choose(page, new Uint8Array(), 'mine.re7');
      await outcome(page, 'invalid');
      const downloaded = page.waitForEvent('requestfinished');
      release();
      await downloaded;
      await page.waitForTimeout(300);
      assert.match(await page.textContent('#status'), /^mine\.re7/);
    }));

    it('checks the same file again after a correction', withPage(async (page) => {
      await choose(page, new Uint8Array());
      await outcome(page, 'invalid');
      await choose(page, zipOf(loadExample('recipe-share')));
      await outcome(page, 'valid');
    }));

    it('accepts a file dropped anywhere', withPage(async (page) => {
      const bytes = [...zipOf(loadExample('recipe-share'))];
      await page.waitForSelector('#form');
      await page.evaluate((content) => {
        const transfer = new DataTransfer();
        transfer.items.add(new File([new Uint8Array(content)], 'dropped.re7'));
        document.body.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }));
      }, bytes);
      await outcome(page, 'valid');
      assert.match(await page.textContent('#status'), /^dropped\.re7/);
    }));

    it('refuses a file that is too large, from its size', withPage(async (page) => {
      await page.waitForSelector('#form');
      await page.evaluate(() => {
        const transfer = new DataTransfer();
        transfer.items.add(new File([new Uint8Array(31 * 1024 * 1024)], 'large.json'));
        document.body.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }));
      });
      await outcome(page, 'invalid');
      assert.match(await page.textContent('#report'), /30 MB/);
    }));

    it('switches to French, report included, and remembers it', withPage(async (page) => {
      await page.click('#sample');
      await outcome(page, 'valid');
      await page.click('[data-language="fr"]');
      assert.equal(await page.textContent('#status'), 'recipe-share.re7 est conforme.');
      assert.equal(await page.getAttribute('html', 'lang'), 'fr');
      assert.equal(await page.title(), PAGE_FR.title);
      await page.reload();
      await page.waitForSelector('html[lang="fr"]');
      await page.click('[data-language="en"]');
      assert.equal(await page.textContent('#about'), 'One file, whole recipes');
    }));

    it('follows the language of the browser', withPage(async (page) => {
      await page.waitForSelector('html[lang="fr"]');
      assert.equal(await page.textContent('#validate'), PAGE_FR.validateTitle);
    }, { locale: 'fr-CA' }));

    it('never scrolls sideways, whatever the width', withPage(async (page) => {
      await page.waitForSelector('#form');
      await page.click('[data-language="fr"]');
      for (const width of [320, 390, 640, 641, 1100]) {
        await page.setViewportSize({ width, height: 800 });
        const content = await page.evaluate(() => document.documentElement.scrollWidth);
        assert.ok(content <= width, `${content} > ${width}`);
      }
    }));

    it('says so when the validator cannot be loaded', async () => {
      const context = await browser.newContext({ locale: 'en-US' });
      const page = await context.newPage();
      page.setDefaultTimeout(TIMEOUT);
      await page.route('**/worker.js', (route) => route.abort());
      await page.goto(site.url);
      // A slow disk: the failure of the worker arrives first
      await page.evaluate(() => {
        const read = Blob.prototype.arrayBuffer;
        Blob.prototype.arrayBuffer = async function () {
          await new Promise((resolve) => { setTimeout(resolve, 300); });
          return read.call(this);
        };
      });
      await choose(page, zipOf(loadExample('recipe-share')));
      await outcome(page, 'failed');
      await context.close();
    });

    it('reads without JavaScript', async () => {
      const context = await browser.newContext({ javaScriptEnabled: false });
      const page = await context.newPage();
      await page.goto(site.url);
      assert.equal(await page.isVisible('noscript .notice'), true);
      assert.equal(await page.isVisible('#form'), false);
      assert.match(await page.textContent('.tree'), /manifest\.json/);
      await context.close();
    });

    it('finds the same problems as Node', withPage(async (page) => {
      for (const [name, build] of [...ERRORS, ...WARNINGS].map((entry) => [entry[0], entry[3]]).concat(ACCEPTED)) {
        const bytes = build();
        const report = await page.evaluate(async (content) => {
          const worker = new Worker('worker.js');
          const answer = new Promise((resolve) => worker.addEventListener('message', ({ data }) => resolve(data.report)));
          worker.postMessage(new Blob([Uint8Array.from(atob(content), (char) => char.charCodeAt(0))]));
          const result = await answer;
          worker.terminate();
          return result;
        }, Buffer.from(bytes).toString('base64'));
        const expected = await validate(bytes);
        assert.deepEqual(report, JSON.parse(JSON.stringify(expected)), name);
      }
    }));
  });
}

describe('page texts', () => {
  it('translates every text of the page, and nothing else', () => {
    const keys = [...readText('site/index.html').matchAll(/data-text="(\w+)"/g)].map(([, key]) => key);
    assert.deepEqual([...new Set(keys), 'title'].sort(), Object.keys(PAGE_FR).sort());
  });

  it('includes the notice of every bundled package', () => {
    assert.match(readFileSync(new URL('../../dist/third-party.txt', import.meta.url), 'utf8'), /^ajv\n\nThe MIT License/);
  });
});
