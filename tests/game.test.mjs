import { strict as assert } from 'node:assert';
import { copyFile, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';

const output = new URL('../dist/', import.meta.url);
const offlineFile = new URL('offline.html', output);
const photos = '.scene-stage img';
const files = new Map();
const fixtures = new Map();
let browser, server, url;

before(async () => {
  for (const name of ['index.html', 'sw.js', ...(await readdir(new URL('assets/', output))).map(n => 'assets/' + n)]) {
    files.set(name, await readFile(new URL(name, output)));
  }
  server = createServer((req, res) => {
    const path = new URL(req.url, 'http://test.local').pathname;
    const fixture = fixtures.get(path);
    if (fixture) return fixture(req, res);
    const name = path.split('/').slice(2).join('/') || 'index.html';
    const body = files.get(name);
    if (!body) return res.writeHead(404).end();
    const type = name.endsWith('.js') ? 'text/javascript' : name.endsWith('.css') ? 'text/css'
      : name.endsWith('.svg') ? 'image/svg+xml' : 'text/html; charset=utf-8';
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store', 'Content-Security-Policy': "script-src 'self'" }).end(body);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  url = 'http://127.0.0.1:' + server.address().port + '/game/';
  browser = await chromium.launch({ channel: 'chromium',
    args: ['--host-resolver-rules=MAP midnight.test 127.0.0.1', '--no-proxy-server'] });
});

after(async () => {
  await browser?.close();
  if (server?.listening) await new Promise(resolve => server.close(resolve));
});

async function session(t, options = {}) {
  const context = await browser.newContext({ reducedMotion: 'reduce', serviceWorkers: 'block', ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  t.after(() => context.close());
  return { page, context };
}

const text = (p, sel) => p.locator(sel).textContent();
const ready = p => p.locator('.hotspot-button:enabled').first().waitFor({ state: 'attached' });
const domClick = (p, sel, i = 0) => p.locator(sel).nth(i).evaluate(el => el.click());
const start = async p => { await domClick(p, '.start-button'); await ready(p); };
const spot = (p, side, i) => domClick(p, '.scene-card:nth-child(' + side + ') .hotspot-button', i);

async function freeze(p) {
  await p.clock.install({ time: new Date('2030-01-01T00:00:00Z') });
  await p.clock.pauseAt(new Date('2030-01-01T00:00:05Z'));
}

async function win(p) {
  for (let i = 0; i < 3; i++) await spot(p, i % 2 + 1, i);
  await p.clock.runFor(750);
  await p.locator('.result-success').waitFor();
}

function fixture(t, path, handler) {
  fixtures.set(path, handler);
  t.after(() => fixtures.delete(path));
}

test('either photograph scores once; wrong clicks respect the floor', async t => {
  const { page: p } = await session(t);
  await p.goto(url); await start(p);
  const point = async (side, x, y) => {
    const layer = p.locator('.hotspot-layer').nth(side);
    await layer.scrollIntoViewIfNeeded();
    const box = await layer.boundingBox();
    await p.mouse.click(box.x + box.width * x / 480, box.y + box.height * y / 320);
  };
  await point(0, 260, 36);
  assert.equal(await text(p, '.score-stat strong'), '0');
  await point(0, 77, 58); await point(1, 77, 58);
  assert.equal(await text(p, '.score-stat strong'), '120');
  assert.equal(await text(p, '.progress-label strong'), '1 / 3');
  assert.equal(await p.locator('button[aria-pressed="true"].hotspot-button').count(), 2);
  await point(1, 260, 36);
  assert.equal(await text(p, '.score-stat strong'), '95');
  assert.equal(await text(p, '.score-delta'), '误点 2 次');
  await point(1, 407, 109); await point(0, 241, 276);
  await p.locator('.result-success').waitFor();
});

test('keyboard selection, page shortcuts, next and home honor the focused control', async t => {
  const { page: p } = await session(t);
  await p.goto(url);
  await p.locator('.level-option').nth(1).focus(); await p.keyboard.press('Space');
  assert.equal(await p.locator('.level-option').nth(1).getAttribute('aria-pressed'), 'true');
  await p.locator('.language-toggle').focus(); await p.keyboard.press('Enter');
  assert.equal(await p.locator('html').getAttribute('lang'), 'en');
  await p.reload(); assert.equal(await p.locator('html').getAttribute('lang'), 'en');
  await p.locator('.level-option').nth(1).click();
  await p.evaluate(() => document.activeElement.blur()); await p.keyboard.press('Enter');
  await ready(p); assert.match(await text(p, '.game-screen .eyebrow'), /CASE 01:05/);
  for (let i = 0; i < 3; i++) await spot(p, 1, i);
  await p.locator('.next-level-button').focus(); await p.keyboard.press('Enter');
  await ready(p); assert.match(await text(p, '.game-screen .eyebrow'), /CASE 02:05/);
  for (let i = 0; i < 3; i++) await spot(p, 2, i);
  await p.locator('.text-button').focus(); await p.keyboard.press('Space');
  await p.locator('.start-screen').waitFor();
});

test('one time snapshot determines reward and duration, including a last-second win', async t => {
  const { page: p } = await session(t);
  await freeze(p); await p.goto(url); await start(p);
  await p.clock.runFor(600); await win(p);
  assert.equal(await text(p, '.result-score strong'), '810');
  assert.equal(await text(p, '.summary-stats > div:nth-child(2) strong'), '0s');
  await domClick(p, '.secondary-button'); await ready(p);
  await p.clock.fastForward(44_999); await win(p);
  assert.equal(await text(p, '.result-score strong'), '370');
  assert.equal(await text(p, '.summary-stats > div:nth-child(2) strong'), '44s');
});

test('sleep expires the round; input at the deadline cannot beat a delayed timer', async t => {
  const { page: p } = await session(t);
  await freeze(p); await p.goto(url); await start(p);
  await spot(p, 1, 0); await p.clock.fastForward(60_000);
  await p.locator('.result-timeout').waitFor();
  assert.equal(await text(p, '.summary-stats > div:nth-child(2) strong'), '45s');
  assert.equal(await text(p, '.result-score strong'), '120');
  await domClick(p, '.secondary-button'); await ready(p);
  await spot(p, 1, 0); await spot(p, 1, 1);
  // Register the player's click before the final UI tick is scheduled. Real
  // monotonic time has expired even though the displayed second is still 1.
  await p.evaluate(() => setTimeout(() => {
    window.beforeDeadlineClick = document.querySelector('.timer-stat strong').textContent;
    document.querySelectorAll('.scene-card:nth-child(2) .hotspot-button')[2].click();
  }, 45_000));
  await p.clock.runFor(45_000);
  await p.locator('.result-timeout').waitFor();
  assert.equal(await p.evaluate(() => window.beforeDeadlineClick), '01s');
  assert.equal(await text(p, '.result-score strong'), '240');
  assert.equal(await text(p, '.summary-stats > div:first-child strong'), '2 / 3');
});

test('unavailable photos do not start the clock; retry begins with the full allowance', async t => {
  const { page: p } = await session(t);
  await freeze(p); await p.goto(url);
  await p.evaluate(() => {
    // Present a failed first photo delivery, then allow the same images to load on retry.
    function fail(e) {
      if (e.target instanceof HTMLImageElement && e.target.closest('.scene-stage')) {
        e.stopImmediatePropagation();
        e.target.dispatchEvent(new Event('error'));
      }
    }
    document.addEventListener('load', fail, true);
    window.restorePhotos = () => document.removeEventListener('load', fail, true);
  });
  await domClick(p, '.start-button'); await p.getByRole('button', { name: '重新载入' }).waitFor();
  await p.clock.fastForward(60_000); assert.equal(await text(p, '.timer-stat strong'), '—');
  assert.equal(await p.locator('.hotspot-button:enabled').count(), 0);
  await p.evaluate(() => window.restorePhotos()); await domClick(p, '.photo-status button'); await ready(p);
  assert.equal(await text(p, '.timer-stat strong'), '45s');
});

test('two tabs retain the larger score and a tied score earns no record badge', async t => {
  const { page: p, context } = await session(t); const q = await context.newPage();
  await freeze(p); // Playwright's clock is shared by every page in the context.
  for (const page of [p, q]) { await page.goto(url); await start(page); }
  await win(p); await p.locator('.best-score-row em').waitFor();
  assert.equal(await text(p, '.result-score strong'), '810');
  await spot(q, 1, 0); await domClick(q, '.scene-stage'); await win(q);
  assert.equal(await text(q, '.result-score strong'), '785');
  assert.equal(await text(q, '.best-score-row strong'), '810');
  assert.equal(await q.locator('.best-score-row em').count(), 0);
  await domClick(q, '.secondary-button'); await ready(q); await win(q);
  assert.equal(await text(q, '.result-score strong'), '810');
  assert.equal(await q.locator('.best-score-row em').count(), 0);
  await p.reload(); assert.equal(await text(p, '.personal-best strong'), '810');
});

test('denied or full storage leaves language, play and session scores usable', async t => {
  for (const failure of ['read', 'write']) {
    const { page: p } = await session(t); const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(mode => {
      if (mode === 'read') Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } });
      else Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
    }, failure);
    await freeze(p); await p.goto(url); await domClick(p, '.language-toggle'); await start(p); await win(p);
    await p.locator('.best-score-row em').waitFor();
    assert.equal(await text(p, '.best-score-row strong'), '810');
    await domClick(p, '.text-button');
    assert.equal(await text(p, '.personal-best strong'), '810');
    assert.equal(await p.locator('html').getAttribute('lang'), 'en');
    assert.deepEqual(errors, []);
  }
});

test('once open, all three scenes work offline even without a service worker', async t => {
  const { page: p, context } = await session(t);
  await p.goto(url); await context.setOffline(true); await start(p);
  for (const [i, code] of ['00:05', '01:05', '02:05'].entries()) {
    await ready(p); assert.ok((await text(p, '.game-screen .eyebrow')).includes(code));
    assert.deepEqual(await p.locator(photos).evaluateAll(imgs => imgs.map(i => i.naturalWidth)), [480, 480]);
    for (let j = 0; j < 3; j++) await spot(p, i % 2 + 1, j);
    await p.locator('.next-level-button').click();
  }
  assert.match(await text(p, '.game-screen .eyebrow'), /CASE 00:05/);
});

test('the hosted copy reloads offline, and the standalone HTML needs no server', async t => {
  const { page: p, context } = await session(t, { serviceWorkers: 'allow' });
  await p.goto(url);
  await p.waitForFunction(() => navigator.serviceWorker.controller !== null, { }, { timeout: 8000 });
  await context.setOffline(true); await p.reload(); await start(p);
  assert.deepEqual(await p.locator(photos).evaluateAll(imgs => imgs.map(i => i.naturalWidth)), [480, 480]);
  const { page: file, context: local } = await session(t);
  const folder = await mkdtemp(join(tmpdir(), 'midnight-offline-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const copy = pathToFileURL(join(folder, '巡查.html'));
  await copyFile(offlineFile, copy);
  const externalRequests = [];
  file.on('request', r => { if (r.url() !== copy.href && !r.url().startsWith('data:')) externalRequests.push(r.url()); });
  await local.setOffline(true); await file.goto(copy.href);
  await file.locator('.level-option').nth(2).click(); await start(file);
  assert.deepEqual(await file.locator(photos).evaluateAll(imgs => imgs.map(i => i.naturalWidth)), [480, 480]);
  assert.deepEqual(externalRequests, []);
});

test('on a small phone each screen starts at the top with focus on its heading', async t => {
  const { page: p } = await session(t, { viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true });
  await p.goto(url);
  const check = async id => {
    await p.locator('#' + id).waitFor();
    const state = await p.evaluate(() => [scrollY, document.activeElement.id, document.documentElement.scrollWidth]);
    assert.deepEqual(state, [0, id, 375]);
  };
  await p.locator('.start-button').tap(); await check('game-title'); await ready(p);
  for (let i = 0; i < 3; i++) await p.locator('.scene-card').nth(1).locator('.hotspot-button').nth(i).tap();
  await check('result-title'); await p.locator('.next-level-button').tap(); await check('game-title');
});

test('the last hit saves the win before returning home or reloading during the animation', async t => {
  for (const action of ['home', 'reload']) {
    const { page: p } = await session(t);
    await freeze(p); await p.goto(url); await start(p);
    await spot(p, 1, 0); await spot(p, 2, 1);
    if (action === 'home') {
      await spot(p, 1, 2); await p.clock.runFor(350);
      assert.equal(await text(p, '.progress-label strong'), '3 / 3');
      await domClick(p, '.brand'); await p.clock.runFor(1000);
      assert.equal(await text(p, '.personal-best strong'), '810');
      await p.reload();
    } else {
      const navigation = p.waitForEvent('domcontentloaded');
      await p.locator('.scene-card:first-child .hotspot-button').nth(2).evaluate(button => {
        button.click();
        location.reload(); // Same task as the winning click, before any timer or async write.
      });
      await navigation;
    }
    assert.equal(await text(p, '.personal-best strong'), '810');
  }
});

test('a backward wall-clock change never adds time, bonus or a second chance', async t => {
  const { page: p } = await session(t);
  await freeze(p); await p.goto(url); await start(p);
  await p.clock.runFor(20_000);
  assert.equal(await text(p, '.timer-stat strong'), '25s');
  const wall = await p.evaluate(() => Date.now());
  await p.clock.setSystemTime(wall - 10_000); await p.clock.runFor(1000);
  assert.equal(await text(p, '.timer-stat strong'), '24s');
  await win(p);
  assert.equal(await text(p, '.summary-stats > div:nth-child(2) strong'), '21s');
  assert.equal(await text(p, '.result-score strong'), '600');

  await domClick(p, '.secondary-button'); await ready(p);
  const startWall = await p.evaluate(() => Date.now());
  await p.evaluate(() => document.dispatchEvent(new Event('freeze')));
  await p.clock.setSystemTime(startWall + 30_000); // Sleep on a device whose monotonic clock stops.
  await p.evaluate(() => document.dispatchEvent(new Event('resume')));
  await spot(p, 1, 0);
  assert.equal(await text(p, '.timer-stat strong'), '15s');
  await p.clock.setSystemTime(startWall + 20_000); await p.clock.runFor(15_000);
  await p.locator('.result-timeout').waitFor();

  // A clock correction followed by a separate system sleep must not recover the lost ten seconds.
  await domClick(p, '.secondary-button'); await ready(p); await p.clock.runFor(20_000);
  const prior = await p.evaluate(() => Date.now());
  await p.clock.setSystemTime(prior - 10_000); await p.clock.runFor(1000);
  assert.equal(await text(p, '.timer-stat strong'), '24s');
  await p.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await p.clock.setSystemTime(prior - 9000 + 25_000);
  await p.evaluate(() => window.dispatchEvent(new Event('pageshow')));
  await p.locator('.result-timeout').waitFor();
  assert.equal(await text(p, '.result-score strong'), '0');
});

test('old single-key records are still read; a lower score or a tie cannot replace them', async t => {
  const { page: p } = await session(t);
  await freeze(p); await p.goto(url);
  await p.evaluate(() => localStorage.setItem('midnight-handover-best-score', '810'));
  await p.reload();
  assert.equal(await text(p, '.personal-best strong'), '810');
  await start(p); await win(p);
  assert.equal(await p.locator('.best-score-row em').count(), 0);
  await domClick(p, '.next-level-button'); await ready(p); await win(p);
  assert.equal(await text(p, '.best-score-row strong'), '860');
  assert.equal(await p.locator('.best-score-row em').count(), 1);
  await p.reload(); assert.equal(await text(p, '.personal-best strong'), '860');
});

test('overlapping finishes on ordinary HTTP keep the maximum, even when the lower score writes last', async t => {
  const { page: low, context } = await session(t);
  await freeze(low);
  const high = await context.newPage();
  const origin = 'http://midnight.test:' + server.address().port;
  for (const [p, level] of [[low, 0], [high, 2]]) {
    await p.goto(origin + '/no-lock/'); await domClick(p, '.level-option', level); await start(p);
    await spot(p, 1, 0); await spot(p, 1, 1);
  }
  assert.deepEqual(await low.evaluate(() => [isSecureContext, typeof navigator.locks]), [false, 'undefined']);

  // Suspend precisely between the low scorer's comparison and its real storage write.
  let atWrite, release;
  const entered = new Promise(resolve => { atWrite = resolve; });
  fixture(t, '/no-lock/hold', (_req, res) => {
    const watchdog = setTimeout(() => res.end(), 5000);
    release = () => { clearTimeout(watchdog); if (!res.writableEnded) res.end(); };
    atWrite();
  });
  await low.evaluate(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      Storage.prototype.setItem = original;
      const gate = new XMLHttpRequest();
      gate.open('GET', './hold', false); gate.send();
      return original.call(this, k, v);
    };
  });
  const pending = spot(low, 1, 2);
  try {
    await Promise.race([entered, pending]);
    assert.ok(release, 'lower score reached its write');
    await spot(high, 1, 2);
    assert.equal(await text(high, '.score-stat strong'), '910');
  } finally {
    release?.(); await pending;
  }
  await low.clock.runFor(750);
  assert.equal(await text(low, '.result-score strong'), '810');
  assert.equal(await text(low, '.best-score-row strong'), '910');
  assert.equal(await low.locator('.best-score-row em').count(), 0);
  const fresh = await context.newPage(); await fresh.goto(origin + '/no-lock/');
  assert.equal(await text(fresh, '.personal-best strong'), '910');
});

test('a script-src self host boots with external assets and accepts real input', async t => {
  const { page: p } = await session(t);
  await p.addInitScript(() => {
    window.policyViolations = [];
    document.addEventListener('securitypolicyviolation', e => window.policyViolations.push(e.effectiveDirective));
  });
  const response = await p.goto(url);
  assert.equal(response.headers()['content-security-policy'], "script-src 'self'");
  assert.equal(await p.locator('script:not([src])').count(), 0);
  await p.locator('.start-button').click(); await ready(p);
  await p.locator('.scene-card:first-child .hotspot-button').first().click();
  assert.equal(await text(p, '.score-stat strong'), '120');
  assert.deepEqual(await p.evaluate(() => window.policyViolations), []);
});

const maintenanceBody = '<!doctype html><title>临时维护</title><p>稍后再试</p>';
const maintenance = status => (_req, res) => res.writeHead(status, {
  'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'
}).end(maintenanceBody);

test('503, a 200 maintenance page and disconnection all serve the same verified hosted game', async t => {
  const { page: p, context } = await session(t, { serviceWorkers: 'allow' });
  const location = url.replace('/game/', '/maintenance/');
  await p.goto(location);
  await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  for (const status of [503, 200]) {
    fixture(t, '/maintenance/', maintenance(status));
    const response = await p.reload(); await start(p);
    assert.equal(response.status(), 200);
    assert.equal(response.headers()['content-security-policy'], "script-src 'self'");
    assert.equal(await text(p, '.progress-label strong'), '0 / 3');
  }
  await context.setOffline(true); await p.reload();
  await domClick(p, '.level-option', 2); await start(p);
  assert.deepEqual(await p.locator(photos).evaluateAll(imgs => imgs.map(i => i.naturalWidth)), [480, 480]);
  await context.setOffline(false);
  fixture(t, '/maintenance/', maintenance(403));
  assert.equal((await p.reload()).status(), 403); // A deliberate denial is not a temporary outage.
  assert.equal(await p.locator('.start-screen').count(), 0);
});

test('a first install rejects wrong bytes, missing assets, and correct bytes with incorrect MIME', async t => {
  for (const kind of ['entry', 'script', 'html-mime', 'js-mime', 'css-mime']) {
    const scope = '/bad-' + kind + '/';
    const script = [...files.keys()].find(n => n.startsWith('assets/') && n.endsWith('.js'));
    fixture(t, scope + 'probe.html', (_req, res) => res.writeHead(200, { 'Content-Type': 'text/html' }).end('<title>probe</title>'));
    const target = kind === 'entry' || kind === 'html-mime' ? 'index.html' :
      kind === 'css-mime' ? [...files.keys()].find(n => n.endsWith('.css')) : script;
    fixture(t, scope + target, kind.endsWith('mime')
      ? (_req, res) => res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }).end(files.get(target))
      : maintenance(kind === 'entry' ? 200 : 503));
    const { page: p } = await session(t, { serviceWorkers: 'allow' });
    await p.goto(new URL(scope + 'probe.html', url).href);
    const result = await p.evaluate(async () => {
      const reg = await navigator.serviceWorker.register('./sw.js');
      const worker = reg.installing || reg.waiting || reg.active;
      if (worker && !['activated', 'redundant'].includes(worker.state)) {
        await new Promise(resolve => worker.addEventListener('statechange', () => {
          if (['activated', 'redundant'].includes(worker.state)) resolve();
        }));
      }
      return [worker?.state ?? 'redundant', !!(await caches.match(new URL('index.html', reg.scope)))];
    });
    assert.deepEqual(result, ['redundant', false]);
  }
});

test('a failed worker update leaves the active edition playable offline', { timeout: 15000 }, async t => {
  const { page: p, context } = await session(t, { serviceWorkers: 'allow' });
  const scope = '/rollout/';
  const location = new URL(scope, url).href;
  await p.goto(location);
  await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  const script = [...files.keys()].find(n => n.startsWith('assets/') && n.endsWith('.js'));
  fixture(t, scope + 'sw.js', (_req, res) => res.writeHead(200, {
    'Content-Type': 'text/javascript', 'Cache-Control': 'no-store'
  }).end(files.get('sw.js').toString() + '\n// next worker revision\n'));
  fixture(t, scope + script, maintenance(503));

  const outcome = await p.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    const previous = registration.active;
    const attempt = new Promise(resolve => registration.addEventListener('updatefound', () => {
      const worker = registration.installing;
      const check = () => {
        if (['redundant', 'installed', 'activated'].includes(worker.state)) resolve(worker.state);
      };
      worker.addEventListener('statechange', check); check();
    }, { once: true }));
    await registration.update();
    return [await attempt, previous === registration.active];
  });
  assert.deepEqual(outcome, ['redundant', true]);
  await context.setOffline(true); await p.reload(); await start(p);
  assert.deepEqual(await p.locator(photos).evaluateAll(imgs => imgs.map(i => i.naturalWidth)), [480, 480]);
});

test('animated markers never change the hit area; visible key and moon edges are accepted', async t => {
  const { page: p } = await session(t, { reducedMotion: 'no-preference' });
  await p.goto(url); await start(p);
  const point = async (side, x, y) => {
    const layer = p.locator('.hotspot-layer').nth(side);
    await layer.scrollIntoViewIfNeeded(); const box = await layer.boundingBox();
    return [box.x + box.width*x/480, box.y + box.height*y/320];
  };
  const clockEdge = await point(0, 104, 58);
  await p.mouse.dblclick(...clockEdge, { delay: 20 });
  assert.equal(await text(p, '.score-stat strong'), '120');
  assert.equal(await text(p, '.score-delta'), '误点 0 次');
  await p.mouse.click(...await point(1, 372.5, 121.5));
  assert.equal(await text(p, '.progress-label strong'), '2 / 3');
  await domClick(p, '.brand'); await domClick(p, '.level-option', 2); await start(p);
  await p.mouse.click(...await point(1, 116.5, 82.5));
  assert.equal(await text(p, '.score-stat strong'), '120');
});

test('foreground time corrections in either direction do not change duration or reward', async t => {
  const { page: p } = await session(t);
  await freeze(p); await p.goto(url); await start(p); await p.clock.runFor(20_000);
  assert.equal(await p.evaluate(() => document.visibilityState), 'visible');
  const wall = await p.evaluate(() => Date.now());
  await p.clock.setSystemTime(wall+30_000); await p.clock.runFor(1000);
  assert.equal(await text(p, '.timer-stat strong'), '24s');
  await p.clock.setSystemTime(wall-30_000); await win(p);
  assert.equal(await text(p, '.summary-stats > div:nth-child(2) strong'), '21s');
  assert.equal(await text(p, '.result-score strong'), '600');
});

test('a recovered local store retries a memory-only best on a tie and on a lower finish', async t => {
  for (const wrong of [false,true]) {
    const { page: p } = await session(t);
    await p.addInitScript(() => Object.defineProperty(window, 'indexedDB', {get(){throw new DOMException('blocked','SecurityError')}}));
    await freeze(p); await p.goto(url);
    await p.evaluate(() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k,v) {
        if (k.startsWith('midnight-handover-best-score:') && window.full !== false) throw new DOMException('full','QuotaExceededError');
        return set.call(this,k,v);
      };
    });
    await start(p); await win(p); await p.locator('.best-score-row em').waitFor();
    assert.equal(await text(p, '.best-score-row em'), '本页新高');
    assert.equal(await p.evaluate(()=>Object.keys(localStorage).length), 0);
    await p.evaluate(()=>{window.full=false});
    await domClick(p, '.secondary-button'); await ready(p);
    if (wrong) {await spot(p,1,0);await domClick(p,'.scene-stage');}
    await win(p); assert.equal(await text(p,'.best-score-row strong'),'810');
    assert.equal(await p.locator('.best-score-row em').count(),0);
    await p.reload(); assert.equal(await text(p,'.personal-best strong'),'810');
  }
});

test('equal simultaneous wins award one stable record, also without Web Locks', {timeout:15000}, async t => {
  const {page: late, context}=await session(t);const first=await context.newPage();
  await context.addInitScript(()=>{Date.now=()=>1900000000000;performance.now=()=>1000;});
  const origin='http://midnight.test:'+server.address().port+'/equal/';
  for(const p of [late,first]){await p.goto(origin);await start(p);await spot(p,1,0);await spot(p,1,1);}
  assert.equal(await late.evaluate(()=>typeof navigator.locks),'undefined');
  let reached,release;
  const atWrite=new Promise(r=>{reached=r});
  fixture(t,'/equal/gate',(_req,res)=>{
    const watchdog=setTimeout(()=>res.end(),6500);
    release=()=>{clearTimeout(watchdog);if(!res.writableEnded)res.end()};reached();
  });
  await late.evaluate(()=>{
    const original=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k.startsWith('midnight-handover-best-score:')){
        Storage.prototype.setItem=original;
        const gate=new XMLHttpRequest();gate.open('GET','./gate',false);gate.send();
      }
      return original.call(this,k,v);
    };
  });
  const pending=spot(late,1,2);
  try {
    await Promise.race([atWrite,pending]);assert.ok(release);
    await spot(first,1,2);await first.locator('.best-score-row em').waitFor();
    assert.equal(await text(first,'.best-score-row em'),'新纪录');
  } finally {release?.();await pending;}
  await late.locator('.result-success').waitFor();
  assert.equal(await text(late,'.best-score-row strong'),'810');
  assert.equal(await late.locator('.best-score-row em').count(),0);
  assert.equal(await text(first,'.best-score-row em'),'新纪录');
});

test('verified copy has a bounded start even if response headers or body stall', {timeout:18000}, async t => {
  const {page:p}=await session(t,{serviceWorkers:'allow'}); const scope='/slow-navigation/';
  await p.goto(new URL(scope,url).href);await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  for(const partial of [false,true]){
    let held;
    fixture(t,scope,(_req,res)=>{
      held=res;
      if(partial){res.writeHead(200,{'Content-Type':'text/html'});res.write('<html>');}
    });
    try{
      const response=await p.reload({timeout:5200});assert.ok(held);
      assert.equal(response.status(),200);await start(p);
      assert.equal(await text(p,'.progress-label strong'),'0 / 3');
    } finally{if(held&&!held.destroyed&&!held.writableEnded)held.end();}
  }
});

test('one optional hint follows the next missing clue, translates and resets per case', async t => {
  const {page:p}=await session(t);await p.goto(url);await start(p);
  await spot(p,1,0);await p.locator('.hint-button').click();
  assert.match(await text(p,'.field-hint'),/猫/);
  assert.equal(await p.locator('.hint-button').isDisabled(),true);
  await domClick(p,'.language-toggle');assert.match(await text(p,'.field-hint'),/cat/i);
  assert.equal(await text(p,'.score-stat strong'),'120');
  assert.equal(await text(p,'.progress-label strong'),'1 / 3');
  await spot(p,2,1);await spot(p,1,2);await p.locator('.result-success').waitFor();
  assert.match(await text(p,'.result-hero p'),/prints/i);
  await domClick(p,'.next-level-button');await ready(p);
  assert.equal(await p.locator('.hint-button').isEnabled(),true);
  assert.equal(await p.locator('.field-hint').count(),0);
});

test('a real two-build rollout keeps A on bad script MIME and promotes the corrected B only after A closes', {timeout:25000}, async t => {
  const { build } = await import('vite');
  const folder = await mkdtemp(join(tmpdir(), 'midnight-second-edition-'));
  t.after(() => rm(folder,{recursive:true,force:true}));
  await build({logLevel:'error', build:{outDir:folder,emptyOutDir:true}, plugins:[{
    name:'test-edition-label',enforce:'pre',
    transform(code,id){if(id.endsWith('/src/App.tsx')) return code.replace("startButton: '开始巡查'", "startButton: '开始巡查 B'");}
  }]});
  const second=new Map();
  for(const name of ['index.html','sw.js',...(await readdir(join(folder,'assets'))).map(n=>'assets/'+n)]){
    second.set(name,await readFile(join(folder,name)));
  }
  const scope='/two-editions/', target=new URL(scope,url).href;
  const {page:p,context}=await session(t,{serviceWorkers:'allow'});
  await p.goto(target);await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
  let wrongMime=true;
  for(const [name,body] of second){
    const send=(_req,res)=>{
      const type=name.endsWith('.js') ? (wrongMime&&name.startsWith('assets/')?'text/plain':'text/javascript')
        : name.endsWith('.css')?'text/css':'text/html; charset=utf-8';
      res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',"Content-Security-Policy":"script-src 'self'"}).end(body);
    };
    fixture(t,scope+name,send);if(name==='index.html')fixture(t,scope,send);
  }
  const update=()=>p.evaluate(async()=>{
    const r=await navigator.serviceWorker.ready;
    if(r.waiting)return r.waiting.state;
    const next=new Promise(resolve=>r.addEventListener('updatefound',()=>{
      const w=r.installing;
      const check=()=>{if(['installed','activated','redundant'].includes(w.state))resolve(w.state)};
      w.addEventListener('statechange',check);check();
    },{once:true}));
    await r.update();return next;
  });
  assert.equal(await update(),'redundant');
  await context.setOffline(true);await p.reload();assert.equal(await text(p,'.start-button span:first-child'),'开始巡查');
  await context.setOffline(false);wrongMime=false;
  assert.equal(await update(),'installed');
  assert.equal(await text(p,'.start-button span:first-child'),'开始巡查');
  fixture(t,'/observer/probe.html',(_req,res)=>res.writeHead(200,{'Content-Type':'text/html'}).end('<title>observer</title>'));
  const observer=await context.newPage();await observer.goto(new URL('/observer/probe.html',url).href);
  const activation=observer.evaluate(async scope=>{
    const reg=await navigator.serviceWorker.getRegistration(scope);
    const w=reg.waiting||reg.active;
    if(w.state!=='activated')await new Promise(resolve=>{const check=()=>{if(w.state==='activated')resolve()};w.addEventListener('statechange',check);check()});
    return w.state;
  },target);
  await p.close();assert.equal(await activation,'activated');
  await context.setOffline(true);
  await observer.goto(target);assert.equal(await text(observer,'.start-button span:first-child'),'开始巡查 B');await start(observer);
  assert.deepEqual(await observer.locator(photos).evaluateAll(imgs=>imgs.map(i=>i.naturalWidth)),[480,480]);
});
