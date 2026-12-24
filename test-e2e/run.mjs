/* End-to-end-tester för Vägkanten (demokällor, riktig webbläsare via Playwright + Brave). */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createApp } from '../server/server.js';
import { createLookupService } from '../server/lookup.js';
import { createDemoSources } from '../server/sources/demo.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const AXE_PATH = path.join(ROOT, 'node_modules', 'axe-core', 'axe.min.js');

function findBrowser() {
  if (process.env.BROWSER_EXECUTABLE) return process.env.BROWSER_EXECUTABLE;
  const candidates = [
    '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium'
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

const executablePath = findBrowser();
if (!executablePath) {
  console.error('Hittade ingen Chromium-baserad webbläsare. Sätt BROWSER_EXECUTABLE.');
  process.exit(1);
}

// ---------- Demoserver ----------
const lookupService = createLookupService({ sources: createDemoSources(), now: () => new Date(), demo: true });
const serverErrors = [];
const logger = {
  info: () => {},
  error: (message) => serverErrors.push(String(message))
};
const app = createApp({ lookupService, publicDir: PUBLIC_DIR, version: '0.1.0', demo: true, logger });
const server = http.createServer(app);
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const BASE = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({
  headless: true,
  executablePath,
  args: ['--no-sandbox']
});

const VINGAKER = { latitude: 59.0433, longitude: 15.8733, accuracy: 15 };
const ALAND = { latitude: 60.2333, longitude: 20.08, accuracy: 6 };
const VAGGERYD = { latitude: 57.6, longitude: 14.15, accuracy: 20 };
const COPENHAGEN = { latitude: 55.6761, longitude: 12.5683, accuracy: 10 };
const FAIL_ZONE = { latitude: 62.2, longitude: 15.3, accuracy: 10 };
const MOBILE_VIEWPORT = { width: 390, height: 844 };

// ---------- Hjälpare ----------
function installStubs(options) {
  try {
    if (options.speech === 'stub') {
      const state = { spoken: [], cancelled: 0, last: null };
      class FakeUtterance {
        constructor(text) {
          this.text = text;
          this.lang = '';
          this.voice = null;
          this.rate = 1;
          this.pitch = 1;
          this.onstart = null;
          this.onend = null;
          this.onerror = null;
        }
      }
      const fakeSynth = {
        speaking: false,
        getVoices() {
          return [{ lang: 'sv-SE', name: 'Svensk röst' }];
        },
        addEventListener() {},
        speak(utterance) {
          state.spoken.push({ text: utterance.text, lang: utterance.lang });
          state.last = utterance;
          this.speaking = true;
          try {
            utterance.onstart?.();
          } catch {
            /* ignorera */
          }
        },
        cancel() {
          state.cancelled++;
          this.speaking = false;
          const last = state.last;
          state.last = null;
          if (last?.onerror) {
            try {
              last.onerror({ error: 'canceled', name: 'canceled' });
            } catch {
              /* ignorera */
            }
          }
        }
      };
      Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: FakeUtterance, configurable: true, writable: true });
      Object.defineProperty(window, 'speechSynthesis', { value: fakeSynth, configurable: true });
      window.__speech = state;
    } else if (options.speech === 'unsupported') {
      Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: undefined, configurable: true });
      Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true });
    }
  } catch (err) {
    window.__stubError = String(err);
  }

  if (options.share === 'none') {
    try {
      Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
      Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
    } catch {
      /* ignorera */
    }
  }
}

async function makeContext(options = {}) {
  const {
    geolocation = VINGAKER,
    permissions = ['geolocation'],
    speech = 'stub',
    share = 'none',
    axe = true,
    extraInit = null,
    extraInitArg = undefined,
    viewport = MOBILE_VIEWPORT,
    ...rest
  } = options;
  const contextOptions = {
    geolocation,
    locale: 'sv-SE',
    baseURL: BASE,
    viewport,
    ...rest
  };
  // Playwright tolkar "permissions: []" som att alla behörigheter nekas; utelämna då fältet
  // så att webbläsaren själv får svara "prompt" (första besöket).
  if (Array.isArray(permissions) && permissions.length > 0) contextOptions.permissions = permissions;
  const context = await browser.newContext(contextOptions);
  await context.addInitScript(installStubs, { speech, share });
  if (extraInit) await context.addInitScript(extraInit, extraInitArg);
  if (axe) await context.addInitScript({ path: AXE_PATH });
  return context;
}

function trackErrors(page, { ignoreNetwork = false } = {}) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error?.message || error}`));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    if (ignoreNetwork && /ERR_INTERNET_DISCONNECTED|ERR_FAILED|ERR_ABORTED|Failed to load resource|net::ERR/.test(text)) return;
    errors.push(`console: ${text}`);
  });
  return errors;
}

function assertNoErrors(errors, label) {
  assert.deepEqual(errors, [], `${label}: oväntade fel i konsolen/sidan: ${errors.join(' | ')}`);
}

async function newPage(context, { ignoreNetworkErrors = false } = {}) {
  const page = await context.newPage();
  const errors = trackErrors(page, { ignoreNetwork: ignoreNetworkErrors });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(
    () => {
      const start = document.getElementById('view-start');
      const card = document.getElementById('view-card');
      return (start && !start.hidden) || (card && !card.hidden);
    },
    null,
    { timeout: 10000 }
  );
  return { page, errors };
}

async function waitForView(page, view, { timeout = 5000 } = {}) {
  await page.waitForFunction(
    (name) => {
      const node = document.getElementById(name);
      return !!node && !node.hidden;
    },
    view,
    { timeout }
  );
}

async function askAndWait(page) {
  await page.locator('#view-start #btn-ask').click();
  await page.waitForSelector('#card-title', { timeout: 10000 });
}

async function actionTexts(page) {
  return (await page.locator('#view-card .card-actions .btn').allTextContents()).map((text) =>
    text.replace(/\s+/g, ' ').trim()
  );
}

async function waitForLive(page, text) {
  await page.waitForFunction((expected) => document.getElementById('live')?.textContent.includes(expected), text, {
    timeout: 3000
  });
}

async function runAxe(page, label) {
  const violations = await page.evaluate(async () => {
    if (!window.axe) return [{ id: 'axe-missing', impact: 'critical', help: 'axe saknas', nodes: [] }];
    const result = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }
    });
    return result.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.slice(0, 8).map((n) => ({ target: n.target, html: n.html.slice(0, 200), summary: n.failureSummary }))
    }));
  });
  if (violations.length > 0) {
    throw new Error(`axe-fel (${label}):\n${JSON.stringify(violations, null, 2)}`);
  }
}

async function assertNoHorizontalOverflow(page, label) {
  const ok = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  assert.ok(ok, `horisontell scroll på ${label}`);
}

async function assertTouchTargets(page, selectors, label) {
  const heights = await page.evaluate((list) => {
    const out = [];
    for (const selector of list) {
      for (const element of document.querySelectorAll(selector)) {
        if (!(element instanceof HTMLElement)) continue;
        const style = getComputedStyle(element);
        if (style.display === 'none' || style.visibility === 'hidden') continue;
        const rect = element.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) continue;
        out.push({ selector, height: rect.height, text: (element.textContent || '').trim().slice(0, 30) });
      }
    }
    return out;
  }, selectors);
  for (const item of heights) {
    assert.ok(item.height >= 43.5, `${label}: träffytan för ${item.selector} (${item.text}) är ${item.height}px`);
  }
}

async function assertMinimumFontSizes(page, label) {
  const tooSmall = await page.evaluate(() => {
    const selectors = '.fineprint, .meta, .source-tags, .chip-meta, .tag, .hit-counter, .site-footer, .masthead-tag, .nav-dot, .place-meta, .notice, .history-more, .summary';
    const out = [];
    for (const element of document.querySelectorAll(selectors)) {
      if (!(element instanceof HTMLElement)) continue;
      const style = getComputedStyle(element);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const size = parseFloat(style.fontSize);
      if (Number.isFinite(size) && size < 13) {
        out.push({ class: element.className, size, text: (element.textContent || '').slice(0, 40) });
      }
    }
    return out;
  });
  assert.deepEqual(tooSmall, [], `${label}: för små texter: ${JSON.stringify(tooSmall)}`);
}

let passed = 0;
let failed = 0;
const failures = [];

async function step(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`✔ ${name}`);
  } catch (err) {
    failed++;
    failures.push({ name, err });
    console.log(`✖ ${name}`);
    console.log(String(err?.stack || err).split('\n').slice(0, 14).join('\n'));
  }
}

// ---------- Tester ----------
try {
  await step('Första besöket: platsförklaring, platskort och axe', async () => {
    const context = await makeContext({ permissions: [] });
    let page;
    try {
      const opened = await newPage(context);
      page = opened.page;
      const errors = opened.errors;

      assert.equal(
        await page.evaluate(async () => (await navigator.permissions.query({ name: 'geolocation' })).state),
        'prompt'
      );
      const apiRequests = [];
      page.on('request', (request) => {
        if (request.url().includes('/api/')) apiRequests.push(request.url());
      });

      await page.locator('#view-start #btn-ask').click();
      await waitForView(page, 'view-permission');
      assert.equal(await page.locator('#permission-heading').textContent(), 'Platsåtkomst');
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'permission-heading');
      assert.equal(await page.locator('#btn-allow').isVisible(), true);
      await page.waitForTimeout(120);
      assert.equal(apiRequests.length, 0, 'inget API-anrop ska göras innan platsåtkomst har getts');
      await runAxe(page, 'platsåtkomst');
      await assertNoHorizontalOverflow(page, 'platsåtkomst');

      await context.grantPermissions(['geolocation'], { origin: BASE });
      await page.locator('#btn-allow').click();
      await page.waitForSelector('#card-title', { timeout: 10000 });

      assert.equal(await page.locator('#card-title').textContent(), 'Vingåker');
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'card-title');
      assert.equal(
        await page.locator('#view-card .anchor-line').textContent(),
        'Du är i Vingåker, Södermanlands län'
      );
      const anchorMeta = await page.locator('#view-card .anchor-meta').textContent();
      assert.match(anchorMeta, /Vingåkers kommun/);
      assert.match(anchorMeta, /Platsdata: © OpenStreetMap contributors \(ODbL 1\.0\)/);
      assert.equal(
        await page.locator('#view-card .anchor-meta a').getAttribute('href'),
        'https://www.openstreetmap.org/copyright'
      );
      await page.waitForSelector('#demo-banner:not([hidden])', { timeout: 5000 });

      const chips = page.locator('#view-card .chip');
      assert.equal(await chips.count(), 4);
      const chipTexts = (await chips.allTextContents()).map((text) => text.replace(/\s+/g, ' ').trim());
      assert.deepEqual(chipTexts, [
        'Vingåker Ort · 80 m',
        'Skräddartorget Torg · 30 m',
        'Vingåkers station Station · 140 m',
        'Sävstaholms slott Slott och borg · 650 m'
      ]);
      assert.match(await page.locator('#view-card .chip[aria-pressed="true"]').textContent(), /Vingåker/);
      assert.equal(await page.locator('#view-card .chip[aria-pressed="false"]').count(), 3);

      assert.match(await page.locator('#view-card #history-text').textContent(), /^Vingåker är en tätort/);
      const more = page.locator('#view-card [data-action="toggle-more"]');
      assert.equal(await more.count(), 1);
      assert.equal(await more.getAttribute('aria-expanded'), 'false');
      const historyTags = await page.locator('#view-card .history-block .source-tags').textContent();
      assert.match(historyTags, /\[Källa: Wikipedia\]/);
      assert.match(historyTags, /Uppdaterad 2025-10-01/);
      assert.match(historyTags, /Utdrag ur källan/);
      assert.equal(await page.locator('#view-card .today-list li').textContent(), 'Typ: tätort i Sverige');
      const todayTags = await page.locator('#view-card .today-block .source-tags').textContent();
      assert.match(todayTags, /\[Källa: Wikidata\]/);
      assert.match(todayTags, /Hämtad \d{4}-\d{2}-\d{2}/);

      assert.deepEqual(await actionTexts(page), ['LÄS UPP', 'SPARA', 'DELA', 'VISA PÅ KARTA', 'KÖRLÄGE']);
      assert.equal(
        await page.locator('#view-card .card-actions a.btn').getAttribute('href'),
        'https://www.openstreetmap.org/?mlat=59.04388889&mlon=15.8725#map=16/59.04388889/15.8725'
      );
      const credits = page.locator('#view-card details.credits');
      assert.equal(await credits.locator('summary').textContent(), 'Källor och licenser');
      await credits.locator('summary').click();
      const creditText = await credits.textContent();
      assert.match(creditText, /Wikipedia – ”Vingåker” – CC BY-SA 4\.0/);
      assert.match(creditText, /Wikidata – CC0/);
      assert.match(creditText, /© OpenStreetMap contributors – ODbL 1\.0/);
      assert.match(creditText, /Hämtat \d{4}-\d{2}-\d{2} \d{2}:\d{2}/);
      assert.equal(await page.locator('#view-card .notice').count(), 0);

      await runAxe(page, 'platskort');
      await assertNoHorizontalOverflow(page, 'platskort');
      await assertTouchTargets(page, ['#view-card .chip', '#view-card .card-actions .btn'], 'platskort');
      await assertMinimumFontSizes(page, 'platskort');

      // Inga konton eller lösenordsfält någonstans i startvyn.
      await page.locator('#view-card .topbar [data-action="back-to-start"]').click();
      await waitForView(page, 'view-start');
      assert.equal(await page.locator('#view-start input').count(), 0);
      assert.match(await page.locator('#view-start').textContent(), /Inga konton/);
      assert.equal(await page.locator('#start-last').evaluate((el) => el.hidden), false);
      assert.equal(
        await page.locator('#start-last [data-action="open-last"]').textContent(),
        'Senast: Vingåker ›'
      );

      assertNoErrors(errors, 'första besöket');
    } finally {
      await context.close();
    }
  });

  await step('Kandidatchips, Läs mer och fokus', async () => {
    const context = await makeContext();
    try {
      const { page, errors } = await newPage(context);
      await askAndWait(page);
      const initialHistory = await page.locator('#view-card #history-text').textContent();
      assert.equal(await page.locator('#card-title').textContent(), 'Vingåker');

      await page.locator('#view-card .chip[data-chip-id="507810"]').click();
      await page.waitForFunction(() => document.getElementById('card-title')?.textContent === 'Skräddartorget', null, {
        timeout: 5000
      });
      assert.equal(await page.locator('#view-card .chip[aria-pressed="true"]').getAttribute('data-chip-id'), '507810');
      assert.match(await page.locator('#view-card #history-text').textContent(), /^Skräddartorget är ett torg/);
      assert.equal(await page.locator('#view-card .today-list li').textContent(), 'Typ: torg');
      assert.equal(await page.locator('#view-card [data-action="toggle-more"]').count(), 0);
      assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-chip-id')), '507810');
      await runAxe(page, 'platskort med chip');

      await page.locator('#view-card .chip[data-chip-id="75861"]').click();
      await page.waitForFunction(() => document.getElementById('card-title')?.textContent === 'Vingåker', null, {
        timeout: 5000
      });
      assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-chip-id')), '75861');
      const more = page.locator('#view-card [data-action="toggle-more"]');
      assert.equal(await more.getAttribute('aria-expanded'), 'false');

      await more.click();
      await page.waitForFunction(
        () => document.getElementById('history-text')?.textContent.includes('handels- och pendlarort'),
        null,
        { timeout: 3000 }
      );
      const expandedHistory = await page.locator('#view-card #history-text').textContent();
      assert.ok(expandedHistory.length > initialHistory.length);
      const moreAfter = page.locator('#view-card [data-action="toggle-more"]');
      assert.equal(await moreAfter.getAttribute('aria-expanded'), 'true');
      assert.equal((await moreAfter.textContent()).trim(), 'Visa mindre');
      assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-action')), 'toggle-more');

      await moreAfter.click();
      await page.waitForFunction((initial) => document.getElementById('history-text')?.textContent === initial, initialHistory, {
        timeout: 3000
      });
      assert.equal(await page.locator('#view-card [data-action="toggle-more"]').getAttribute('aria-expanded'), 'false');
      assert.equal(await page.locator('#view-card #history-text.speaking').count(), 0);

      assertNoErrors(errors, 'chips');
    } finally {
      await context.close();
    }
  });

  await step('Spara, historik, ta bort och bekräftelsedialog', async () => {
    const context = await makeContext();
    try {
      const { page, errors } = await newPage(context);
      await askAndWait(page);

      await page.locator('#view-card [data-action="toggle-save"]').click();
      await page.waitForFunction(
        () => document.querySelector('#view-card [data-action="toggle-save"]')?.getAttribute('aria-pressed') === 'true'
      );
      assert.equal((await page.locator('#view-card [data-action="toggle-save"]').textContent()).trim(), 'SPARAD');
      await waitForLive(page, 'Platsen sparades.');

      await page.locator('#view-card .topbar [data-action="back-to-start"]').click();
      await waitForView(page, 'view-start');
      assert.equal(await page.locator('#saved-counter').textContent(), 'Du har sparat 1 plats.');
      assert.equal(
        await page.locator('#start-last [data-action="open-last"]').textContent(),
        'Senast: Vingåker ›'
      );

      await page.locator('#view-start [data-action="open-last"]').click();
      await page.waitForSelector('#view-card #card-title');
      assert.equal(await page.locator('#card-title').textContent(), 'Vingåker');
      assert.match(
        await page.locator('#view-card .notice').first().textContent(),
        /^Visas från enheten \(cachen\) – kan vara inaktuellt – senast uppdaterad /
      );
      await page.locator('#view-card .topbar [data-action="back-to-start"]').click();
      await waitForView(page, 'view-start');

      await page.locator('#view-start [data-action="open-saved"]').click();
      await waitForView(page, 'view-saved');
      assert.equal(await page.locator('#saved-empty').evaluate((el) => el.hidden), true);
      assert.deepEqual(await page.locator('#saved-list .place-title').allTextContents(), ['Vingåker']);
      assert.equal(await page.locator('#saved-count').textContent(), 'Du har sparat 1 plats.');
      await runAxe(page, 'sparade platser');

      await page.locator('#saved-list [data-open-saved-id]').first().click();
      await page.waitForSelector('#view-card #card-title');
      assert.equal(await page.locator('#card-title').textContent(), 'Vingåker');
      assert.match(await page.locator('#view-card .notice').first().textContent(), /^Sparat kort – hämtat /);
      assert.equal(await page.locator('#view-card [data-action="toggle-save"]').getAttribute('aria-pressed'), 'true');
      await page.locator('#view-card .topbar [data-action="back-to-start"]').click();
      await waitForView(page, 'view-start');

      await page.locator('#view-start [data-action="open-saved"]').click();
      await waitForView(page, 'view-saved');
      await page.locator('#saved-list [data-delete-saved-id]').first().click();
      await page.waitForSelector('#confirm-dialog[open]');
      assert.equal(await page.locator('#confirm-heading').textContent(), 'Ta bort sparad plats?');
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'confirm-cancel');
      await runAxe(page, 'bekräftelsedialog');
      await page.locator('#confirm-cancel').click();
      await page.waitForFunction(() => !document.getElementById('confirm-dialog').open);
      assert.deepEqual(await page.locator('#saved-list .place-title').allTextContents(), ['Vingåker']);

      await page.locator('#saved-list [data-delete-saved-id]').first().click();
      await page.waitForSelector('#confirm-dialog[open]');
      await page.locator('#confirm-ok').click();
      await page.waitForFunction(() => !document.getElementById('confirm-dialog').open);
      await page.waitForFunction(() => !document.getElementById('saved-empty').hidden);
      assert.equal(await page.locator('#saved-list .place-item').count(), 0);
      assert.equal(await page.locator('#saved-count').textContent(), '');
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'saved-heading');

      await page.locator('#view-saved .topbar [data-action="back-to-start"]').click();
      await waitForView(page, 'view-start');
      await page.locator('#view-start [data-action="open-history"]').click();
      await waitForView(page, 'view-history');
      assert.equal(await page.locator('#history-list .place-title').first().textContent(), 'Vingåker');
      await page.locator('#history-list [data-open-history-id]').first().click();
      await page.waitForSelector('#view-card #card-title');
      assert.match(
        await page.locator('#view-card .notice').first().textContent(),
        /^Sparat kort från historiken – hämtat /
      );
      assert.equal(await page.locator('#card-title').textContent(), 'Vingåker');

      await page.locator('#view-card .topbar [data-action="back-to-start"]').click();
      await page.locator('#view-start [data-action="open-history"]').click();
      await waitForView(page, 'view-history');
      await page.locator('#btn-clear-history').click();
      await page.waitForSelector('#confirm-dialog[open]');
      assert.equal(await page.locator('#confirm-heading').textContent(), 'Radera historiken?');
      await page.locator('#confirm-cancel').click();
      await page.waitForFunction(() => !document.getElementById('confirm-dialog').open);
      assert.ok((await page.locator('#history-list .place-item').count()) >= 1);

      await page.locator('#btn-clear-history').click();
      await page.waitForSelector('#confirm-dialog[open]');
      await page.locator('#confirm-ok').click();
      await page.waitForFunction(() => !document.getElementById('history-empty').hidden);
      assert.equal(await page.locator('#history-list .place-item').count(), 0);
      assert.equal(await page.locator('#btn-clear-history').isDisabled(), true);
      assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('vagkanten.v1.history') || '[]')), []);
      await runAxe(page, 'historik');

      assertNoErrors(errors, 'spara och historik');
    } finally {
      await context.close();
    }
  });

  await step('Dela: bild, text, nedladdning och kopiering', async () => {
    const context = await makeContext({ permissions: ['geolocation', 'clipboard-read', 'clipboard-write'] });
    try {
      const { page, errors } = await newPage(context);
      await askAndWait(page);
      await page.locator('#view-card [data-action="share"]').click();
      await page.waitForSelector('#share-dialog[open]', { timeout: 12000 });
      await page.waitForFunction(() => {
        const img = document.getElementById('share-preview');
        return img && !img.hidden && img.complete && img.naturalWidth > 0;
      });

      const preview = await page.locator('#share-preview').evaluate((img) => ({
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
        alt: img.alt,
        src: img.src.slice(0, 5)
      }));
      assert.equal(preview.naturalWidth, 1080);
      assert.ok(preview.naturalHeight > 500, `höjd ${preview.naturalHeight}`);
      assert.match(preview.alt, /Vingåker/);
      assert.equal(preview.src, 'blob:');

      const text = await page.locator('#share-text').inputValue();
      assert.match(text, /^Vingåker\nDu är i Vingåker, Södermanlands län\nVingåkers kommun/);
      assert.match(text, /Historia:\nVingåker är en tätort/);
      assert.match(text, /Idag:\n· Typ: tätort i Sverige/);
      assert.match(text, /Källor:\n· © OpenStreetMap contributors \(ODbL 1\.0\) – https:\/\/www\.openstreetmap\.org\/copyright/);
      assert.match(text, /· Wikipedia – ”Vingåker” \(CC BY-SA 4\.0\) – https:\/\/sv\.wikipedia\.org\/wiki\/Ving%C3%A5ker/);
      assert.match(text, /· Wikidata \(CC0\) – https:\/\/www\.wikidata\.org\/wiki\/Q777901/);
      await runAxe(page, 'delningsdialog');

      const downloadPromise = page.waitForEvent('download', { timeout: 5000 });
      await page.locator('#share-download').click();
      const download = await downloadPromise;
      assert.equal(download.suggestedFilename(), 'vagkanten-vingaker.png');
      assert.equal(await page.locator('#share-status').textContent(), 'Bilden har laddats ner.');

      await page.locator('#share-copy').click();
      await page.waitForFunction(() => document.getElementById('share-status')?.textContent === 'Texten kopierad.');
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), text);

      await page.locator('#share-close').click();
      await page.waitForFunction(() => !document.getElementById('share-dialog').open);
      assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-action')), 'share');

      assertNoErrors(errors, 'dela');
    } finally {
      await context.close();
    }
  });

  await step('Uppläsning och körläge', async () => {
    const context = await makeContext();
    try {
      const { page, errors } = await newPage(context);
      await askAndWait(page);
      assert.equal(await page.locator('#view-card [data-action="speak"]').count(), 1);

      await page.locator('#view-card [data-action="speak"]').click();
      await page.waitForFunction(() =>
        document.querySelector('#view-card [data-action="speak"]')?.textContent.includes('STOPPA UPPLÄSNING')
      );
      assert.equal(await page.locator('#view-card [data-action="speak"]').getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('#view-card #history-text.speaking').count(), 1);
      assert.equal(await page.locator('#view-card .today-list.speaking').count(), 1);
      assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-action')), 'speak');
      const spoken = await page.evaluate(() => window.__speech.spoken);
      assert.equal(spoken.length, 1);
      assert.equal(spoken[0].lang, 'sv-SE');
      assert.equal(spoken[0].text, 'Vingåker Du är i Vingåker, Södermanlands län Vingåkers kommun Historia. Vingåker är en tätort i Södermanland och centralort i Vingåkers kommun, Södermanlands län. Vingåkersån flyter genom Vingåker. Orten växte fram efter att Västra stambanan öppnades 1862. Vingåkers station ligger i ortens centrala del. Idag. Typ: tätort i Sverige.');

      await page.evaluate(() => window.__speech.last?.onend?.());
      await page.waitForFunction(() =>
        document.querySelector('#view-card [data-action="speak"]')?.textContent.includes('LÄS UPP')
      );
      assert.equal(await page.locator('#view-card [data-action="speak"]').getAttribute('aria-pressed'), 'false');
      assert.equal(await page.locator('#view-card #history-text.speaking').count(), 0);
      assert.equal(await page.locator('#view-card .today-list.speaking').count(), 0);

      await page.locator('#view-card [data-action="speak"]').click();
      await page.waitForFunction(() => window.__speech.spoken.length === 2);
      await page.locator('#view-card [data-action="speak"]').click();
      await page.waitForFunction(() =>
        document.querySelector('#view-card [data-action="speak"]')?.textContent.includes('LÄS UPP')
      );
      await waitForLive(page, 'Uppläsning stoppad.');
      const cancelled = await page.evaluate(() => window.__speech.cancelled);
      assert.ok(cancelled >= 1);
      assert.equal(await page.locator('#view-card #history-text.speaking').count(), 0);

      // Körläge – manuellt
      const rootFontBefore = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
      await page.locator('#view-card [data-action="enter-driving"]').click();
      await page.waitForFunction(() => document.documentElement.classList.contains('driving'));
      assert.deepEqual(await actionTexts(page), ['LÄS UPP', 'AVSLUTA KÖRLÄGE']);
      assert.equal(await page.locator('#view-card .chip').count(), 0);
      assert.equal(await page.locator('#view-card details.credits').count(), 0);
      assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-action')), 'speak');
      const rootFontDriving = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
      assert.ok(rootFontDriving > rootFontBefore * 1.2, `root font ${rootFontBefore} → ${rootFontDriving}`);
      const drivingButtonHeight = await page
        .locator('#view-card [data-action="speak"]')
        .evaluate((el) => el.getBoundingClientRect().height);
      assert.ok(drivingButtonHeight >= 100, `körlägesknappens höjd ${drivingButtonHeight}`);
      await waitForLive(page, 'Körläge aktiverat.');
      await runAxe(page, 'körläge');
      await assertNoHorizontalOverflow(page, 'körläge');

      await page.locator('#view-card [data-action="exit-driving"]').click();
      await page.waitForFunction(() => !document.documentElement.classList.contains('driving'));
      assert.equal(await page.locator('#view-card .chip').count(), 4);
      assert.deepEqual(await actionTexts(page), ['LÄS UPP', 'SPARA', 'DELA', 'VISA PÅ KARTA', 'KÖRLÄGE']);
      await waitForLive(page, 'Körläge avslutat.');
      assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-action')), 'enter-driving');
      const rootFontAfter = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
      assert.equal(rootFontAfter, rootFontBefore);

      assertNoErrors(errors, 'uppläsning och körläge');
    } finally {
      await context.close();
    }
  });

  await step('Uppläsning saknas: knappen döljs och reservtext visas', async () => {
    const context = await makeContext({ speech: 'unsupported' });
    try {
      const { page, errors } = await newPage(context);
      await askAndWait(page);
      assert.equal(await page.locator('#view-card [data-action="speak"]').count(), 0);
      assert.deepEqual(await actionTexts(page), ['SPARA', 'DELA', 'VISA PÅ KARTA', 'KÖRLÄGE']);
      await page.locator('#view-card .topbar [data-action="back-to-start"]').click();
      await waitForView(page, 'view-start');
      await page.locator('#view-start [data-action="open-settings"]').click();
      await waitForView(page, 'view-settings');
      assert.match(await page.locator('#tts-status').textContent(), /saknar stöd/);
      assert.equal(await page.locator('#btn-test-speech').evaluate((el) => el.hidden), true);
      await runAxe(page, 'inställningar utan röst');
      assertNoErrors(errors, 'utan uppläsning');
    } finally {
      await context.close();
    }
  });

  await step('Automatiskt körläge och hastighet/riktning skickas med', async () => {
    const speedInit = () => {
      window.__fakeSpeed = 10;
      window.__fakeHeading = 45;
      Object.defineProperty(navigator, 'geolocation', {
        configurable: true,
        value: {
          getCurrentPosition(success) {
            setTimeout(
              () =>
                success({
                  coords: {
                    latitude: 59.0433,
                    longitude: 15.8733,
                    accuracy: 12,
                    speed: window.__fakeSpeed,
                    heading: window.__fakeHeading
                  },
                  timestamp: Date.now()
                }),
              10
            );
          }
        }
      });
    };
    const context = await makeContext({ extraInit: speedInit, axe: false });
    try {
      const { page, errors } = await newPage(context);
      const lookupRequests = [];
      page.on('request', (request) => {
        if (request.url().includes('/api/lookup')) lookupRequests.push(new URL(request.url()));
      });

      const firstResponse = page.waitForResponse((response) => response.url().includes('/api/lookup'));
      await page.locator('#view-start #btn-ask').click();
      await firstResponse;
      await page.waitForSelector('#view-card #card-title');
      await page.waitForFunction(() => document.documentElement.classList.contains('driving'));
      assert.equal(lookupRequests.length, 1);
      assert.equal(lookupRequests[0].searchParams.get('speed'), '36');
      assert.equal(lookupRequests[0].searchParams.get('heading'), '45');
      assert.equal(lookupRequests[0].searchParams.get('accuracy'), '12');
      await waitForLive(page, 'Körläge aktiverat.');

      await page.locator('#view-card [data-action="exit-driving"]').click();
      await page.waitForFunction(() => !document.documentElement.classList.contains('driving'));
      await page.locator('#view-card .topbar [data-action="back-to-start"]').click();
      await waitForView(page, 'view-start');
      await page.evaluate(() => {
        window.__fakeSpeed = 2;
        window.__fakeHeading = null;
      });

      const secondResponse = page.waitForResponse((response) => response.url().includes('/api/lookup'));
      await page.locator('#view-start #btn-ask').click();
      await secondResponse;
      await page.waitForSelector('#view-card #card-title');
      assert.equal(lookupRequests.length, 2);
      assert.equal(lookupRequests[1].searchParams.get('speed'), '7.2');
      assert.equal(lookupRequests[1].searchParams.get('heading'), null);
      assert.equal(await page.evaluate(() => document.documentElement.classList.contains('driving')), false);
      assertNoErrors(errors, 'automatiskt körläge');
    } finally {
      await context.close();
    }
  });

  await step('Åland: samma flöde med Åland som region', async () => {
    const context = await makeContext({ geolocation: ALAND });
    try {
      const { page, errors } = await newPage(context);
      await askAndWait(page);
      assert.equal(await page.locator('#card-title').textContent(), 'Kastelholms slott');
      assert.equal(await page.locator('#view-card .anchor-line').textContent(), 'Du är i Sund, Åland');
      const anchorMeta = await page.locator('#view-card .anchor-meta').textContent();
      assert.match(anchorMeta, /^ca 3,1 km nordost om Sund \(tätorten\) · Platsdata: © OpenStreetMap contributors \(ODbL 1\.0\)$/);
      assert.match(await page.locator('#view-card #history-text').textContent(), /Kastelholms slott är en välbevarad slottsruin i Sunds kommun på Åland/);
      assert.equal(await page.locator('#view-card .today-list li').textContent(), 'Typ: borg, museum');
      assert.equal(await page.locator('#view-card .chip').count(), 0);
      assert.equal(await page.locator('#view-card .area-note').count(), 0);
      await runAxe(page, 'Åland');
      assertNoErrors(errors, 'Åland');
    } finally {
      await context.close();
    }
  });

  await step('Områdeskort utan träff', async () => {
    const context = await makeContext({ geolocation: VAGGERYD });
    try {
      const { page, errors } = await newPage(context);
      await askAndWait(page);
      assert.equal(await page.locator('#card-title').textContent(), 'Vaggeryd');
      assert.equal(await page.locator('#view-card .anchor-line').textContent(), 'Du är i Vaggeryds kommun, Jönköpings län');
      assert.match(await page.locator('#view-card .anchor-meta').textContent(), /^ca 11 km söder om Vaggeryd · Platsdata: /);
      assert.equal(
        await page.locator('#view-card .notice.area-note').textContent(),
        'Detta gäller området, inte en viss plats.'
      );
      assert.match(await page.locator('#view-card #history-text').textContent(), /^Vaggeryd är en tätort/);
      assert.equal(
        await page.locator('#view-card .today-block p.muted').textContent(),
        'Ingen nutidsinformation finns tillgänglig.'
      );
      assert.equal(await page.locator('#view-card .chip').count(), 0);
      await runAxe(page, 'områdeskort');
      assertNoErrors(errors, 'områdeskort');
    } finally {
      await context.close();
    }
  });

  await step('Utanför området, källfel och platsåtkomst nekad', async () => {
    {
      const context = await makeContext({ geolocation: COPENHAGEN });
      try {
        const { page, errors } = await newPage(context);
        await page.locator('#view-start #btn-ask').click();
        await waitForView(page, 'view-message');
        assert.equal(await page.locator('#message-heading').textContent(), 'Utanför området');
        assert.equal(await page.locator('#message-text').textContent(), 'Vägkanten täcker Sverige och Åland.');
        assert.deepEqual(await page.locator('#message-actions .btn').allTextContents(), ['TILLBAKA']);
        await runAxe(page, 'utanför området');
        await page.locator('#message-actions .btn').click();
        await waitForView(page, 'view-start');
        assertNoErrors(errors, 'utanför området');
      } finally {
        await context.close();
      }
    }

    {
      const context = await makeContext({ geolocation: FAIL_ZONE });
      try {
        const { page, errors } = await newPage(context);
        await page.locator('#view-start #btn-ask').click();
        await waitForView(page, 'view-message');
        assert.equal(await page.locator('#message-heading').textContent(), 'Kunde inte hämta platsen');
        assert.match(await page.locator('#message-text').textContent(), /Kunde inte hämta någon platsinformation just nu/);
        assert.deepEqual(await page.locator('#message-actions .btn').allTextContents(), ['FÖRSÖK IGEN', 'TILLBAKA']);
        await runAxe(page, 'källfel');
        await page.locator('#message-actions .btn').first().click();
        await page.waitForFunction(() => document.getElementById('message-heading')?.textContent === 'Kunde inte hämta platsen');
        assertNoErrors(errors, 'källfel');
      } finally {
        await context.close();
      }
    }

    {
      const geolocationErrorInit = () => {
        Object.defineProperty(navigator, 'geolocation', {
          configurable: true,
          value: {
            getCurrentPosition(success, error) {
              setTimeout(() => error({ code: 1, message: 'denied' }), 5);
            }
          }
        });
      };
      const context = await makeContext({ permissions: [], extraInit: geolocationErrorInit });
      try {
        const { page, errors } = await newPage(context);
        await page.locator('#view-start #btn-ask').click();
        await waitForView(page, 'view-permission');
        await page.locator('#btn-allow').click();
        await waitForView(page, 'view-message');
        assert.equal(await page.locator('#message-heading').textContent(), 'Platsåtkomst nekad');
        assert.match(await page.locator('#message-text').textContent(), /Tillåt plats/);
        assert.deepEqual(await page.locator('#message-actions .btn').allTextContents(), ['FÖRSÖK IGEN', 'TILLBAKA']);
        assert.equal(await page.evaluate(() => sessionStorage.getItem('vagkanten.permissionAck')), null);
        await runAxe(page, 'plats nekad');
        await page.locator('#message-actions .btn').last().click();
        await waitForView(page, 'view-start');
        assertNoErrors(errors, 'plats nekad');
      } finally {
        await context.close();
      }
    }
  });

  await step('Avbryt pågående uppslag', async () => {
    const context = await makeContext({ axe: false });
    try {
      const { page, errors } = await newPage(context, { ignoreNetworkErrors: true });
      await page.route('**/api/lookup**', async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 700));
        try {
          await route.continue();
        } catch {
          /* ignorera */
        }
      });
      await page.locator('#view-start #btn-ask').click();
      await waitForView(page, 'view-loading');
      assert.equal(await page.locator('#loading-text').textContent(), 'Söker efter platsen…');
      await page.locator('#btn-cancel-loading').click();
      await waitForView(page, 'view-start');
      assert.match(await page.locator('#start-note').textContent(), /^Avbrutet\./);
      await page.waitForTimeout(1000);
      assert.equal(await page.locator('#view-start').isVisible(), true);
      assert.equal(await page.locator('#card-title').count(), 0);
      assertNoErrors(errors, 'avbryt');
    } finally {
      await context.close();
    }
  });

  await step('Offline, service worker och PWA-skal', async () => {
    const context = await makeContext();
    try {
      const { page, errors } = await newPage(context, { ignoreNetworkErrors: true });
      await page.evaluate(async () => {
        await navigator.serviceWorker.ready;
      });
      let controlled = await page.evaluate(() => !!navigator.serviceWorker.controller);
      if (!controlled) {
        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 6000 });
        controlled = true;
      }
      assert.equal(controlled, true);
      await waitForView(page, 'view-start');

      const cacheInfo = await page.evaluate(async () => {
        const names = await caches.keys();
        const shell = names.find((name) => name.startsWith('vagkanten-shell'));
        if (!shell) return { names, paths: [] };
        const cache = await caches.open(shell);
        const requests = await cache.keys();
        return { names, paths: requests.map((request) => new URL(request.url).pathname) };
      });
      assert.ok(cacheInfo.names.some((name) => name.startsWith('vagkanten-shell')));
      for (const required of ['/index.html', '/styles.css', '/manifest.webmanifest', '/js/app.js', '/js/share.js', '/icons/icon-192.png']) {
        assert.ok(cacheInfo.paths.includes(required), `saknas i service worker-cachen: ${required}`);
      }
      assert.equal(cacheInfo.paths.some((path) => path.startsWith('/api/')), false, 'API-svar ska inte cachas i service workern');

      await askAndWait(page);
      assert.equal(await page.locator('#card-title').textContent(), 'Vingåker');
      const cachedEntries = await page.evaluate(() => JSON.parse(localStorage.getItem('vagkanten.v1.cache') || '[]'));
      assert.equal(cachedEntries.length, 1);
      assert.equal(cachedEntries[0].card.title, 'Vingåker');

      await page.locator('#view-card .topbar [data-action="back-to-start"]').click();
      await waitForView(page, 'view-start');
      await context.setOffline(true);
      await page.waitForFunction(() => navigator.onLine === false);
      await page.locator('#view-start #btn-ask').click();
      await page.waitForSelector('#view-card #card-title');
      assert.equal(await page.locator('#card-title').textContent(), 'Vingåker');
      assert.match(
        await page.locator('#view-card .notice').first().textContent(),
        /^Ingen täckning – visar ett sparat kort\. Visas från cachen, kan vara inaktuellt – senast uppdaterad /
      );
      assert.equal(await page.locator('#view-card .notice [data-action="retry-lookup"]').count(), 1);
      await runAxe(page, 'cachat kort');

      await context.setOffline(false);
      const retryResponse = page.waitForResponse((response) => response.url().includes('/api/lookup'));
      await page.locator('#view-card [data-action="retry-lookup"]').click();
      await retryResponse;
      await page.waitForFunction(
        () => {
          const view = document.getElementById('view-card');
          return (
            view &&
            !view.hidden &&
            !!document.getElementById('card-title') &&
            !document.querySelector('#view-card .notice')
          );
        },
        null,
        { timeout: 10000 }
      );
      assert.equal(await page.locator('#card-title').textContent(), 'Vingåker');

      await context.setOffline(true);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#view-card #card-title', { timeout: 10000 });
      assert.equal(await page.locator('#card-title').textContent(), 'Vingåker');
      assert.match(
        await page.locator('#view-card .notice').first().textContent(),
        /^Visas från enheten \(cachen\) – kan vara inaktuellt – senast uppdaterad /
      );
      await context.setOffline(false);
      assertNoErrors(errors, 'offline');
    } finally {
      await context.close();
    }
  });

  await step('Tillgänglighet (axe) på alla vyer, mörkt läge och mobil layout', async () => {
    const context = await makeContext();
    try {
      const { page, errors } = await newPage(context);
      await runAxe(page, 'start');
      await assertNoHorizontalOverflow(page, 'start');
      await assertTouchTargets(page, ['#view-start #btn-ask', '#view-start .link-button'], 'start');
      await assertMinimumFontSizes(page, 'start');
      assert.equal(await page.locator('#view-start #btn-ask').textContent(), 'VAR ÄR JAG?');
      const askHeight = await page.locator('#view-start #btn-ask').evaluate((el) => el.getBoundingClientRect().height);
      assert.ok(askHeight >= 84, `stora knappens höjd ${askHeight}`);

      await askAndWait(page);
      await page.locator('#view-card [data-action="toggle-save"]').click();
      await page.locator('#view-card .topbar [data-action="back-to-start"]').click();
      await waitForView(page, 'view-start');
      await page.locator('#view-start [data-action="open-saved"]').click();
      await waitForView(page, 'view-saved');
      await runAxe(page, 'sparade');
      await assertNoHorizontalOverflow(page, 'sparade');
      await page.locator('#view-saved .topbar [data-action="back-to-start"]').click();
      await waitForView(page, 'view-start');

      await page.locator('#view-start [data-action="open-history"]').click();
      await waitForView(page, 'view-history');
      await runAxe(page, 'historik');
      await assertNoHorizontalOverflow(page, 'historik');
      await page.locator('#view-history .topbar [data-action="back-to-start"]').click();
      await waitForView(page, 'view-start');

      await page.locator('#view-start [data-action="open-settings"]').click();
      await waitForView(page, 'view-settings');
      await runAxe(page, 'inställningar');
      await assertNoHorizontalOverflow(page, 'inställningar');
      await assertMinimumFontSizes(page, 'inställningar');
      assert.match(await page.locator('#permission-status').textContent(), /^Plats: Tillåten/);
      assert.equal(await page.locator('#btn-test-speech').evaluate((el) => el.hidden), false);
      await page.locator('#btn-test-speech').click();
      await page.waitForFunction(() => window.__speech.spoken.length === 1);
      assert.match(await page.evaluate(() => window.__speech.spoken[0].text), /Uppläsning fungerar/);

      await page.locator('#view-settings [data-action="open-about"]').click();
      await waitForView(page, 'view-about');
      await runAxe(page, 'om innehållet');
      await assertNoHorizontalOverflow(page, 'om innehållet');
      const aboutText = await page.locator('#view-about').textContent();
      assert.match(aboutText, /Inga texter är genererade av AI/);
      assert.match(aboutText, /CC BY-SA 4\.0/);
      assert.match(aboutText, /ODbL 1\.0/);
      await page.locator('#view-about .topbar [data-action="back-to-start"]').click();
      await waitForView(page, 'view-start');

      // Mörkt läge: "terminalläge"
      await page.emulateMedia({ colorScheme: 'dark' });
      await runAxe(page, 'start i mörkt läge');
      await askAndWait(page);
      await runAxe(page, 'platskort i mörkt läge');
      await assertNoHorizontalOverflow(page, 'platskort i mörkt läge');
      await page.emulateMedia({ colorScheme: 'light' });
      await page.locator('#view-card .topbar [data-action="back-to-start"]').click();
      await waitForView(page, 'view-start');

      assertNoErrors(errors, 'axe och mobil layout');
    } finally {
      await context.close();
    }
  });

  await step('Radera all data', async () => {
    const context = await makeContext();
    try {
      const { page, errors } = await newPage(context);
      await askAndWait(page);
      await page.locator('#view-card [data-action="toggle-save"]').click();
      await page.locator('#view-card .topbar [data-action="back-to-start"]').click();
      await waitForView(page, 'view-start');
      await page.locator('#view-start [data-action="open-settings"]').click();
      await waitForView(page, 'view-settings');
      await page.locator('#btn-delete-all').click();
      await page.waitForSelector('#confirm-dialog[open]');
      assert.equal(await page.locator('#confirm-heading').textContent(), 'Radera all data?');
      await page.locator('#confirm-cancel').click();
      await page.waitForFunction(() => !document.getElementById('confirm-dialog').open);
      assert.ok((await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('vagkanten.v1.')).length)) > 0);

      await page.locator('#btn-delete-all').click();
      await page.waitForSelector('#confirm-dialog[open]');
      await page.locator('#confirm-ok').click();
      await page.waitForFunction(() => !document.getElementById('confirm-dialog').open);
      await waitForView(page, 'view-start');
      assert.equal(
        await page.locator('#start-note').textContent(),
        'All data raderades från den här webbläsaren.'
      );
      await waitForLive(page, 'All data raderades.');
      assert.equal(await page.locator('#saved-counter').textContent(), '');
      assert.equal(await page.locator('#start-last').evaluate((el) => el.hidden), true);
      const leftover = await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('vagkanten.v1.')));
      assert.deepEqual(leftover, []);

      await page.locator('#view-start [data-action="open-history"]').click();
      await waitForView(page, 'view-history');
      assert.equal(await page.locator('#history-empty').evaluate((el) => el.hidden), false);
      assert.equal(await page.locator('#history-list .place-item').count(), 0);
      await page.locator('#view-history .topbar [data-action="back-to-start"]').click();
      await page.locator('#view-start [data-action="open-saved"]').click();
      await waitForView(page, 'view-saved');
      assert.equal(await page.locator('#saved-empty').evaluate((el) => el.hidden), false);
      assertNoErrors(errors, 'radera all data');
    } finally {
      await context.close();
    }
  });
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}

console.log('');
console.log(`Resultat: ${passed} godkända, ${failed} misslyckade.`);
if (serverErrors.length > 0) {
  console.log(`Serverfel loggade: ${serverErrors.join(' | ')}`);
}
if (failed > 0 || serverErrors.length > 0) {
  for (const failure of failures) {
    console.log(`\n--- ${failure.name} ---`);
    console.log(failure.err?.stack || failure.err);
  }
  process.exitCode = 1;
}
