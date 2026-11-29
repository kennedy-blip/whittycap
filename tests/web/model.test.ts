import test from 'node:test';
import assert from 'node:assert/strict';
import { demoSnapshot } from '../fixtures/lab.ts';
import {
  findingsFor,
  makeReport,
  MAX_BYTES,
  MAX_NETWORKS,
  parseSnapshot,
  parseSnapshots,
  posture,
  summary,
} from '../../web/src/model.ts';

const cached = { ssid: 'Team lab', bssid: '02:00:00:00:00:AA', channel: 36 };
const parse = (v: unknown) => parseSnapshot(JSON.stringify(v));
test('recognizes a native cache record without inventing signal or encryption', () => {
  const [ap] = parse(cached);
  assert.deepEqual(ap, {
    id: 'AP-01',
    ...cached,
    bssid: cached.bssid.toLowerCase(),
    band: '5 GHz',
    security: 'Unknown',
    rssi: null,
  });
  assert.equal(posture(ap), 'unknown');
  assert.deepEqual(
    findingsFor([ap]).map((f) => f.rule),
    ['unverified'],
  );
  assert.equal(summary([ap]).avg, null);
});
test('native scan envelopes, lists, hidden SSIDs, and explicit 6 GHz are supported', () => {
  const n = {
    ...cached,
    ssid: '',
    security: 'WPA3 Personal AES',
    rssi: -54,
    band: '6GHz',
    channel: 5,
  };
  const aps = parse({ success: true, networks: [n], interface: 'not-retained' });
  assert.deepEqual(aps, parse([n]));
  assert.deepEqual(
    [aps[0].ssid, aps[0].band, aps[0].security, aps[0].rssi],
    ['', '6 GHz', 'WPA3', -54],
  );
  assert.equal(findingsFor(aps).length, 0);
  assert.deepEqual(parseSnapshot('\uFEFF' + JSON.stringify(n)), aps);
});
test('local demo frames have consistent identifiers, counts and distinct observations', () => {
  const s = demoSnapshot(),
    next = demoSnapshot(2);
  assert.deepEqual(summary(s.networks), {
    total: 12,
    modern: 10,
    avg: -61,
    measured: 12,
    bands: 3,
  });
  assert.deepEqual(
    findingsFor(s.networks).map((f) => f.rule),
    ['open', 'legacy', 'coverage'],
  );
  assert.notDeepEqual(
    s.networks.map((n) => n.rssi),
    next.networks.map((n) => n.rssi),
  );
  assert.deepEqual(
    s.networks.map((n) => n.id),
    next.networks.map((n) => n.id),
  );
});
test('recognizes conservative security modes without promoting free text or legacy ciphers', () => {
  const cases = Object.entries({
    Open: 'Open',
    none: 'Open',
    'WPA2 Enterprise AES': 'WPA2',
    'WPA2/WPA3': 'WPA2/3',
    WEP: 'WEP',
    'WPA Personal': 'WPA',
    'WPA2 Personal AES TKIP': 'TKIP',
    'WPA3 Enhanced Open AES': 'Enhanced open',
    'unverified WPA3': 'Unknown',
    '': 'Unknown',
  });
  for (const [security, expected] of cases)
    assert.equal(parse({ ...cached, security })[0].security, expected);
});
test('coverage threshold, multiple findings per AP, priority order and missing signals', () => {
  for (const [rssi, expected] of [
    [-75, 0],
    [-76, 1],
    [0, 0],
    [null, 0],
  ] as const) {
    const ns = parse({ ...cached, rssi, security: 'WPA2' });
    assert.equal(findingsFor(ns).length, expected);
    assert.equal(summary(ns).measured, rssi === null || rssi === 0 ? 0 : 1);
  }
  const ns = parse([
    { ...cached, rssi: -84, security: 'Open' },
    { ...cached, bssid: '02:00:00:00:00:02' },
  ]);
  assert.deepEqual(
    findingsFor(ns).map((f) => f.severity),
    ['High', 'Medium', 'Info'],
  );
  assert.equal(summary(ns).avg, -84);
});
for (const [name, v] of Object.entries({
  'empty list': [],
  'invalid envelope': { networks: 4 },
  'unsuccessful collection': { success: false, networks: [cached] },
  'device record': { address: cached.bssid, pcount: 18 },
  'absent id': { ssid: 'Example', channel: 6 },
  'invalid id': { ...cached, bssid: 'not an address' },
  'fractional channel': { ...cached, channel: 1.5 },
  'out of range channel': { ...cached, channel: 234 },
  'numeric string': { ...cached, channel: '6' },
  'band mismatch': { ...cached, band: '2.4 GHz' },
  'unsupported band': { ...cached, band: 'Other' },
  'positive RSSI': { ...cached, rssi: 12 },
  'wrong RSSI type': { ...cached, rssi: 'loud' },
  'invalid label': { ...cached, security: {} },
  'long SSID': { ...cached, ssid: 'é'.repeat(17) },
  'control characters': { ...cached, ssid: 'line\nbreak' },
  'duplicate ids': [cached, { ...cached, bssid: cached.bssid.toLowerCase() }],
  'one invalid row': [cached, 42],
}))
  test(`refuses ${name}`, () => assert.throws(() => parse(v)));
test('enforces limits on encoded bytes and count before analysis', () => {
  assert.throws(() => parseSnapshot(' '.repeat(MAX_BYTES + 1)), /256 KiB/);
  assert.throws(() => parseSnapshot('é'.repeat(MAX_BYTES / 2 + 1)), /256 KiB/);
  assert.throws(() => parseSnapshot('missing braces'), /valid JSON/);
  assert.throws(() => parse(Array(MAX_NETWORKS + 1).fill(cached)), /256 networks/);
  const boundary = Array.from({ length: MAX_NETWORKS }, (_, i) => ({
    ...cached,
    bssid: `02:11:01:01:01:${i.toString(16).padStart(2, '0')}`,
  }));
  assert.equal(parse(boundary).length, MAX_NETWORKS);
});
test('stores only expected fields and exports only redacted observations and review state', () => {
  const networks = parse({
    ...cached,
    ssid: '<Lab & QA>',
    rssi: -84,
    security: 'Open',
    note: 'private note',
  });
  assert.equal(networks[0].ssid, '<Lab & QA>');
  assert.ok(!('note' in networks[0]));
  const findings = findingsFor(networks);
  const report = makeReport(
    { networks, kind: 'import', name: 'private-file.json', revision: 20 },
    new Set([findings[0].id]),
  );
  const json = JSON.stringify(report);
  for (const privateText of [
    '<Lab & QA>',
    cached.bssid.toLowerCase(),
    'private-file.json',
    'private note',
    'ssid',
    'bssid',
  ])
    assert.ok(!json.includes(privateText));
  assert.equal(report.summary.findings, 2);
  assert.equal(report.summary.open, 1);
  assert.equal(report.findings[0].reviewed, true);
  assert.equal(report.findings[1].reviewed, false);
  assert.equal(report.findings[0].network, report.networks[0].id);
});

test('combines native cache files with unique report references and aggregate limits', () => {
  const first = JSON.stringify(cached),
    second = JSON.stringify([{ ...cached, bssid: '02:00:00:00:01:02' }]);
  assert.deepEqual(
    parseSnapshots([first, second]).map((n) => n.id),
    ['AP-01', 'AP-02'],
  );
  assert.throws(() => parseSnapshots([first, first]), /File 2:.*duplicate BSSID/);
  assert.throws(() => parseSnapshots([first.padEnd(MAX_BYTES, ' '), second]), /256 KiB/);
  assert.throws(() => parseSnapshots(Array(MAX_NETWORKS + 1).fill(first)), /256 JSON files/);
  assert.throws(() => parseSnapshots([first, 'unfinished']), /File 2:.*not valid JSON/);
});
