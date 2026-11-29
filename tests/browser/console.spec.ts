import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { demoSnapshot } from '../fixtures/lab.ts';

const privateAP = {
  ssid: 'Studio <A&B>',
  bssid: '02:00:00:01:03:04',
  channel: 11,
  rssi: -79,
  security: 'Open',
};
const file = (body: string, name = 'group-private.json') => ({
  name,
  mimeType: 'application/json',
  buffer: Buffer.from(body),
});
async function importData(page: Page, data: unknown) {
  await page.getByRole('button', { name: 'Import snapshot', exact: true }).click();
  await page.getByLabel('Snapshot JSON files').setInputFiles(file(JSON.stringify(data)));
  await page.getByRole('button', { name: 'Apply snapshot' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

test('imported band selection, keyboard map inspection, triage, and redacted reports', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/#overview');
  await importData(page, demoSnapshot().networks);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Network overview');
  await expect(page.locator('.metric-value')).toHaveText(['12', '10', '3', '−61dBm']);
  await page.getByLabel('Signal field band').selectOption('2.4 GHz');
  await expect(page.locator('.plot-count')).toHaveText('4 / 4 APs plotted');
  await page.getByRole('button', { name: 'Inspect Atrium-Guest, -56 dBm' }).press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toHaveAccessibleName('Atrium-Guest');
  await dialog.getByRole('button', { name: 'Mark reviewed' }).click();
  await expect(dialog.getByRole('button', { name: 'Reviewed · reopen' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.m-2 .metric-value')).toHaveText('2');
  await page.getByRole('link', { name: 'Review findings' }).click();
  await page.getByRole('button', { name: 'Reviewed 1', exact: true }).click();
  await expect(page.locator('.finding-card')).toHaveCount(1);
  await page.getByRole('button', { name: 'Reopen', exact: true }).click();
  await expect(page.locator('.m-2 .metric-value')).toHaveText('3');
  await page.getByRole('link', { name: 'Overview', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Export report' })).toBeEnabled();
  expect(errors).toEqual([]);
});

test('inventory supports pagination, combinations of filters, sorting, search and empty states', async ({
  page,
}) => {
  await page.goto('/#overview');
  await importData(page, demoSnapshot().networks);
  await page.getByRole('link', { name: 'Networks', exact: true }).click();
  const rows = page.locator('tbody tr');
  await expect(rows).toHaveCount(10);
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(rows).toHaveCount(2);
  await page.getByRole('button', { name: 'Previous page' }).click();
  await page.getByLabel('Sort networks').selectOption('name');
  await expect(rows.first()).toContainText('Annex-5G');
  await page.getByLabel('Sort networks').selectOption('signal');
  await expect(rows.first()).toContainText('Atlas-Core');
  await page.getByLabel('Inventory band').selectOption('6 GHz');
  await expect(rows).toHaveCount(2);
  await page.getByLabel('Encryption filter').selectOption('review');
  await expect(page.getByText('No matching access points')).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await page.getByRole('searchbox').fill('02:ac:00:00:00:03');
  await expect(rows).toHaveCount(1);
  await rows.first().getByRole('button').click();
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Atrium-Guest');
});

test('import, review and redacted download send no inventory or probe requests', async ({
  page,
}) => {
  await page.goto('/#overview', { waitUntil: 'networkidle' });
  const requests: { url: string; method: string; body: string | null }[] = [];
  page.on('request', (r) => {
    if (/^https?:/.test(r.url()))
      requests.push({ url: r.url(), method: r.method(), body: r.postData() });
  });
  await importData(page, { networks: [privateAP] });
  await expect(page.locator('.source-name')).toHaveText('group-private.json');
  await expect(page.locator('.metric-value')).toHaveText(['1', '0', '2', '−79dBm']);
  await page.getByRole('link', { name: /^Findings/ }).click();
  await page.getByLabel('Filter severity').selectOption('High');
  await expect(page.locator('.finding-card')).toHaveCount(1);
  await page.getByRole('button', { name: 'Mark reviewed', exact: true }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export report' }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe('whittycap-field-report.json');
  const text = await readFile((await download.path())!, 'utf8');
  expect(text).not.toContain(privateAP.ssid);
  expect(text).not.toContain(privateAP.bssid);
  expect(text).not.toContain('group-private');
  const report = JSON.parse(text);
  expect(report.summary.open).toBe(1);
  expect(report.networks[0].id).toBe('AP-01');
  expect(report.findings[0].reviewed).toBe(true);
  // A first-ever map render may load its fixed decorative background. Nothing else is sent.
  for (const req of requests)
    expect(req).toEqual({
      url: new URL('/terrain.svg', page.url()).href,
      method: 'GET',
      body: null,
    });
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'No wireless inventory loaded' })).toBeVisible();
  await expect(page.locator('.m-2 .metric-value')).toHaveCount(0);
});

test('validating a replacement is atomic and rejects malformed and oversized files', async ({
  page,
}) => {
  await page.goto('/#overview');
  await importData(page, demoSnapshot().networks);
  await page.getByRole('button', { name: 'Import snapshot' }).click();
  const picker = page.getByLabel('Snapshot JSON files'),
    apply = page.getByRole('button', { name: 'Apply snapshot' });
  await picker.setInputFiles(file(JSON.stringify(privateAP)));
  await expect(apply).toBeEnabled();
  await picker.setInputFiles(file('not JSON'));
  await expect(page.getByRole('alert')).toContainText('not valid JSON');
  await expect(apply).toBeDisabled();
  await picker.setInputFiles(file(JSON.stringify([privateAP, privateAP])));
  await expect(page.getByRole('alert')).toContainText('duplicate BSSID');
  await picker.setInputFiles(file(' '.repeat(256 * 1024 + 1)));
  await expect(page.getByRole('alert')).toContainText('256 KiB');
  await expect(apply).toBeDisabled();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.locator('.m-0 .metric-value')).toHaveText('12');
  await expect(page.locator('.source-name')).toHaveText('group-private.json');
});

test('legacy cache import, unavailable measurements, and explicit replacement with a new import', async ({
  page,
}) => {
  await page.goto('/#networks');
  await importData(page, { ssid: '', bssid: privateAP.bssid, channel: 11 });
  await expect(page).toHaveURL(/#overview$/);
  await expect(page.locator('.metric-value')).toHaveText(['1', '0', '1', '—dBm']);
  await expect(page.locator('.plot-empty')).toBeVisible();
  await page.getByRole('button', { name: /Hidden network .*open details/ }).click();
  await expect(page.getByRole('dialog')).toContainText('Not reported');
  await expect(page.getByRole('dialog')).toContainText('Security not reported');
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await importData(page, privateAP);
  await expect(page.locator('.plot-empty')).toHaveCount(0);
  await expect(page.locator('.source-name')).toHaveText('group-private.json');
});

test('guide, downloadable sample and keyboard dismissal work on a narrow screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  const guide = page.getByRole('button', { name: 'Open workspace guide' });
  await guide.click();
  await expect(page.getByRole('dialog')).toHaveAccessibleName('Workspace guide');
  await page.keyboard.press('Escape');
  await expect(guide).toBeFocused();
  await guide.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Import snapshot' }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download sample JSON' }).click();
  const sample = await pending;
  await page.getByLabel('Snapshot JSON files').setInputFiles((await sample.path())!);
  await page.getByRole('button', { name: 'Apply snapshot' }).click();
  await expect(page.locator('.m-0 .metric-value')).toHaveText('2');
  for (const view of ['Overview', 'Networks', 'Findings']) {
    await page
      .getByRole('navigation')
      .getByRole('link', { name: new RegExp('^' + view) })
      .click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
});

test('public preview serves the static app and sample, not the native project or private store', async ({
  request,
}) => {
  const root = await request.get('/');
  expect(root.status()).toBe(200);
  const h = root.headers();
  expect(h['content-security-policy']).toContain("connect-src 'self'");
  expect(h['x-content-type-options']).toBe('nosniff');
  expect((await (await request.get('/sample.json')).json()).networks.length).toBe(2);
  for (const name of ['src/main.go', 'README.md', 'store/networks/example.json', 'package.json'])
    expect((await request.get('/' + name)).status()).toBe(404);
});

test('dropping multiple cache files combines records; field stays bounded and inventory remains complete', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Import snapshot' }).click();
  const files = await page.evaluateHandle(() => {
    const transfer = new DataTransfer();
    for (let i = 0; i < 33; i++) {
      const record = {
        ssid: `Lab ${i + 1}`,
        bssid: `02:00:00:00:01:${i.toString(16).padStart(2, '0')}`,
        channel: 6,
        rssi: -54,
        security: 'WPA2',
      };
      transfer.items.add(
        new File([JSON.stringify(record)], `cache-${i}.json`, { type: 'application/json' }),
      );
    }
    return transfer;
  });
  await page.locator('.dropzone').dispatchEvent('drop', { dataTransfer: files });
  await files.dispose();
  await expect(page.getByRole('dialog')).toContainText('33 valid access points');
  await page.getByRole('button', { name: 'Apply snapshot' }).click();
  await expect(page.locator('.plot-count')).toHaveText('32 / 33 APs plotted');
  await page.getByRole('link', { name: 'Networks', exact: true }).click();
  // Both views have a search box. Wait for the full inventory before typing.
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Network inventory');
  await page.getByRole('searchbox').fill('AP-33');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr')).toContainText('Lab 33');
});

test('judges can open a script-free checklist and download the matching fixture', async ({
  page,
  request,
}) => {
  await page.goto('/#overview');
  const checklist = page.getByRole('link', { name: 'Judge checklist' });
  await expect(checklist).toHaveAttribute('href', '/judges.html');
  const guidePromise = page.waitForEvent('popup');
  await checklist.click();
  const guide = await guidePromise;
  await expect(guide.getByRole('heading', { level: 1 })).toHaveText('Judge checklist');
  await expect(guide.getByRole('heading', { name: 'Original macOS component' })).toBeVisible();
  const task = guide.getByRole('checkbox').first();
  await task.check();
  await expect(task).toBeChecked();
  await expect(guide.getByRole('link', { name: 'Open live console' })).toHaveAttribute(
    'href',
    '/#live',
  );
  const fixture = await guide
    .getByRole('link', { name: 'Download sample JSON' })
    .getAttribute('href');
  expect((await (await request.get(fixture!)).json()).networks).toHaveLength(2);
  await guide.close();
  await expect(page).toHaveURL(/#overview$/);
});
