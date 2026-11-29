import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { MARKER, CHECK_PATH } from '../../web/src/live/probe.ts';

// No interception: this test exercises the actual built site and HTTP server.
test('default is a real first-party observation; produces a portable before/after report', async ({
  page,
}) => {
  const calls: string[] = [];
  page.on('request', (r) => {
    if (r.resourceType() === 'fetch') calls.push(new URL(r.url()).pathname);
  });
  const response = page.waitForResponse((r) => new URL(r.url()).pathname === CHECK_PATH);
  await page.goto('/');
  const marker = await response;
  expect(marker.status()).toBe(200);
  expect(await marker.text()).toBe(MARKER);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Live connection');
  await expect(page.locator('.history-scroll .result-tag').first()).toHaveText('Verified');
  await page.getByRole('button', { name: 'Pause auto' }).click();
  await expect(page.getByRole('button', { name: 'Measure after sign-in' })).toBeDisabled();
  await page.getByRole('button', { name: 'Measure before sign-in' }).click();
  await page.getByRole('button', { name: 'Measure after sign-in' }).click();
  await expect(page.locator('.pair-summary')).toContainText('reachable in both checks');
  await page.getByRole('button', { name: 'Check now', exact: true }).click();
  await expect(page.locator('.history-scroll tbody tr').first()).toContainText('On demand');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export session' }).click();
  const f = await download;
  expect(f.suggestedFilename()).toBe('whittycap-link-report.json');
  const text = await readFile((await f.path())!, 'utf8'),
    report = JSON.parse(text);
  expect(report.format).toBe('whittycap.link.v1');
  expect(report.checks.length).toBeGreaterThanOrEqual(4);
  expect(report.comparison.before.trigger).toBe('before');
  expect(report.comparison.after.result).toBe('verified');
  expect(text).not.toContain(new URL(page.url()).host);
  expect(calls.every((path) => path === CHECK_PATH)).toBe(true);
  await page.getByRole('button', { name: 'Clear comparison' }).click();
  await expect(page.getByRole('button', { name: 'Measure after sign-in' })).toBeDisabled();
  await page.getByRole('link', { name: 'Networks', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'No wireless inventory loaded' })).toBeVisible();
  await page.getByRole('link', { name: 'Live', exact: true }).click();
  await expect(page.locator('.history-scroll tbody tr')).toHaveCount(report.checks.length);
});

test('before/after records a real failed browser request while offline, then recovery', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await expect(page.locator('.history-scroll .result-tag').first()).toHaveText('Verified');
  await page.getByRole('button', { name: 'Pause auto' }).click();
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Measure before sign-in' }).click();
  await expect(page.locator('.pair-step').first()).toContainText('No response');
  await context.setOffline(false);
  await page.getByRole('button', { name: 'Measure after sign-in' }).click();
  await expect(page.locator('.pair-summary')).toContainText('only after');
});

test('scheduling stops when paused, in a dialog and on other views', async ({ page }) => {
  await page.clock.install();
  let requests = 0;
  page.on('request', (r) => {
    if (new URL(r.url()).pathname === CHECK_PATH) requests++;
  });
  await page.goto('/');
  await expect(page.locator('.history-scroll tbody tr')).toHaveCount(1);
  await page.clock.fastForward(10_100);
  await expect(page.locator('.history-scroll tbody tr')).toHaveCount(2);
  await page.getByRole('button', { name: 'Pause auto' }).click();
  await page.clock.fastForward(30_000);
  expect(requests).toBe(2);
  await page.getByRole('button', { name: 'Resume auto' }).click();
  await expect(page.locator('.history-scroll tbody tr')).toHaveCount(3);
  await page.getByRole('button', { name: 'Import snapshot', exact: true }).click();
  await page.clock.fastForward(30_000);
  expect(requests).toBe(3);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.getByRole('link', { name: 'Overview', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'No wireless inventory loaded' })).toBeVisible();
  const before = requests;
  await page.clock.fastForward(30_000);
  expect(requests).toBe(before);
});

test('redirect, non-marker reply and gateway error never count as a verified link', async ({
  page,
}) => {
  let n = 0,
    destinationRequests = 0;
  page.on('request', (r) => {
    if (r.url().endsWith('/different-page')) destinationRequests++;
  });
  await page.route('**/link-check.txt', (r) => {
    n++;
    return n === 1
      ? r.fulfill({ status: 302, headers: { location: '/different-page' } })
      : n === 2
        ? r.fulfill({ status: 200, contentType: 'text/html', body: 'Sign-in page' })
        : r.fulfill({ status: 502, contentType: 'text/plain', body: 'Bad gateway' });
  });
  await page.goto('/');
  await expect(page.locator('.history-scroll .result-tag').first()).toHaveText('Redirected');
  await page.getByRole('button', { name: 'Pause auto' }).click();
  await page.getByRole('button', { name: 'Check now' }).click();
  await expect(page.locator('.history-scroll .result-tag').first()).toHaveText('Unexpected reply');
  await page.getByRole('button', { name: 'Check now' }).click();
  await expect(page.locator('.history-scroll .result-tag').first()).toHaveText('HTTP error');
  await expect(page.locator('.link-stat').nth(3)).toContainText('0 / 3');
  expect(destinationRequests).toBe(0);
});

test('one in-flight check at a time; timeout is visible rather than an invented response', async ({
  page,
}) => {
  await page.clock.install();
  let calls = 0;
  await page.route('**/link-check.txt', () => {
    calls++;
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect.poll(() => calls).toBe(1);
  await expect(page.getByRole('button', { name: 'Checking…', exact: true })).toBeDisabled();
  await page.clock.fastForward(5_100);
  await expect(page.locator('.history-scroll .result-tag').first()).toHaveText('Timed out');
  expect(calls).toBe(1);
});

test('single-file fallback observes real browser state but never attempts an HTTP path check', async ({
  page,
  context,
}) => {
  const { execFileSync } = await import('node:child_process');
  const { resolve } = await import('node:path');
  const { pathToFileURL } = await import('node:url');
  execFileSync(process.execPath, ['scripts/portable.mjs']);
  const calls: string[] = [],
    errors: string[] = [];
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) calls.push(r.url());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(pathToFileURL(resolve('build/Whittycap-preview.html')).href);
  await expect(page.getByRole('heading', { name: 'No hosted path in file view' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Check now' })).toBeDisabled();
  await context.setOffline(true);
  await expect(page.locator('.device-hint')).toHaveText('Reports offline');
  await context.setOffline(false);
  await expect(page.locator('.device-hint')).toHaveText('Reports online');
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export session' }).click();
  const report = JSON.parse(await readFile((await (await pending).path())!, 'utf8'));
  expect(report.checks).toEqual([]);
  expect(report.browserObservations.map((d: { event: string }) => d.event)).toContain('offline');
  expect(calls).toEqual([]);
  expect(errors).toEqual([]);
});
