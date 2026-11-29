import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CHECK_PATH,
  MARKER,
  measure,
  stats,
  comparisonText,
  linkReport,
} from '../../web/src/live/probe.ts';
import type { Reading } from '../../web/src/live/probe.ts';

const body = (text: string, extra: ResponseInit = {}) =>
  new Response(text, { headers: { 'content-type': 'text/plain; charset=utf-8' }, ...extra });
const run = (response: Response) => measure(new AbortController().signal, async () => response);
test('the shipped first-party marker and exact no-credentials request contract', async () => {
  assert.equal(
    readFileSync(new URL('../../web/public/link-check.txt', import.meta.url), 'utf8'),
    MARKER,
  );
  let calls = 0;
  const signal = new AbortController().signal;
  const observed = await measure(signal, async (input, options) => {
    calls++;
    assert.equal(input, CHECK_PATH);
    assert.deepEqual(options, {
      method: 'GET',
      mode: 'same-origin',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      redirect: 'manual',
      signal,
    });
    return body(MARKER, {
      headers: {
        'content-type': 'text/plain',
        'content-security-policy': "default-src 'none'",
        'x-content-type-options': 'nosniff',
        'referrer-policy': 'no-referrer',
      },
    });
  });
  assert.equal(calls, 1);
  assert.equal(observed.outcome, 'verified');
  assert.equal(observed.status, 200);
  assert.ok(observed.headersMs !== null && observed.elapsedMs >= observed.headersMs);
  assert.deepEqual(observed.headers, { csp: true, nosniff: true, noReferrer: true });
});
test('a 200 alone is insufficient, and redirects and error responses are not followed or interpreted', async () => {
  for (const [response, expected] of [
    [body('Sign in first'), 'unexpected'],
    [body(MARKER + 'extra'), 'unexpected'],
    [body(''), 'unexpected'],
    [body(MARKER, { headers: { 'content-type': 'text/html' } }), 'unexpected'],
    [body('', { status: 302, headers: { location: '/a-different-page' } }), 'redirected'],
    [body('Unavailable', { status: 503 }), 'http-error'],
  ] as const) {
    const r = await run(response);
    assert.equal(r.outcome, expected);
    assert.equal(r.headers, null);
  }
});
test('verifies chunked responses and cancels a mismatched stream without collecting it', async () => {
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    start(c) {
      c.enqueue(enc.encode(MARKER.slice(0, 3)));
      c.enqueue(enc.encode(MARKER.slice(3)));
      c.close();
    },
  });
  const r = await run(new Response(stream, { headers: { 'content-type': 'text/plain' } }));
  assert.equal(r.outcome, 'verified');
  let canceled = false;
  const wrong = new ReadableStream({
    start(c) {
      c.enqueue(enc.encode('a different response'));
    },
    cancel() {
      canceled = true;
    },
  });
  const u = await run(new Response(wrong, { headers: { 'content-type': 'text/plain' } }));
  assert.equal(u.outcome, 'unexpected');
  assert.ok(canceled);
});
test('separates network errors, deadline, and intentional cancellation', async () => {
  const r = await measure(new AbortController().signal, async () => {
    throw new TypeError('private detail');
  });
  assert.equal(r.outcome, 'unreachable');
  assert.equal(r.status, null);
  assert.equal(r.headersMs, null);
  assert.ok(!JSON.stringify(r).includes('private detail'));
  const notCalled = async () => {
    throw new Error('should not request');
  };
  const timed = await measure(
    AbortSignal.abort(new DOMException('deadline', 'TimeoutError')),
    notCalled,
  );
  assert.equal(timed.outcome, 'timeout');
  await assert.rejects(measure(AbortSignal.abort(), notCalled), { name: 'AbortError' });
});
test('summary excludes unsuccessful timings, and comparison/report preserve both actual observations', () => {
  const base: Reading = {
    at: 1200,
    seq: 1,
    reason: 'before',
    outcome: 'unreachable',
    elapsedMs: 500,
    headersMs: null,
    status: null,
    headers: null,
  };
  const second: Reading = {
    ...base,
    at: 2400,
    seq: 2,
    reason: 'after',
    outcome: 'verified',
    elapsedMs: 20,
    headersMs: 16,
    status: 200,
  };
  const third: Reading = { ...second, seq: 3, elapsedMs: 40, reason: 'manual' };
  assert.equal(stats([]).medianMs, null);
  assert.equal(stats([base]).medianMs, null);
  assert.deepEqual(stats([base, second, third]), {
    attempted: 3,
    verified: 2,
    failed: 1,
    medianMs: 30,
  });
  const comparison = { before: base, after: second };
  assert.match(comparisonText(comparison), /only after/);
  const report = linkReport([third], comparison);
  assert.equal(report.format, 'whittycap.link.v1');
  assert.equal(report.comparison.before?.result, 'unreachable');
  assert.equal(report.comparison.after?.number, 2);
  assert.equal(report.checks.length, 1);
});

test('browser estimates are explicitly optional, zero is not silently invented or discarded', async () => {
  const { observeDevice } = await import('../../web/src/live/device.ts');
  const missing = observeDevice('opened', false);
  assert.equal(missing.effectiveClass, null);
  assert.equal(missing.estimatedRttMs, null);
  assert.equal(missing.estimatedDownlinkMbps, null);
  assert.equal(missing.online, false);
  const observation = observeDevice('change', true, { effectiveType: '4g', rtt: 0, downlink: 4.5 });
  assert.equal(observation.effectiveClass, '4g');
  assert.equal(observation.estimatedRttMs, 0);
  const invalid = observeDevice('change', true, {
    effectiveType: 'other',
    rtt: -1,
    downlink: Infinity,
  });
  assert.equal(invalid.effectiveClass, null);
  assert.equal(invalid.estimatedDownlinkMbps, null);
  assert.equal(invalid.estimatedRttMs, null);
  assert.equal(
    linkReport([], { before: null, after: null }, [observation]).browserObservations.length,
    1,
  );
});
