import type { DeviceReading } from './device.ts';
/** Only Whittycap's own small marker may be requested. No target, payload, URL parameters,
 * credentials, redirect following, or radio operation is accepted by this interface. */
export const CHECK_PATH = '/link-check.txt';
export const MARKER = 'whittycap:link:v1\n';
export const PERIOD_MS = 10_000;
export const DEADLINE_MS = 5_000;
export const WINDOW_SIZE = 60;
const expected = new TextEncoder().encode(MARKER);

export type Outcome =
  'verified' | 'unexpected' | 'http-error' | 'redirected' | 'unreachable' | 'timeout';
export type Reason = 'automatic' | 'manual' | 'before' | 'after';
export type Measurement = {
  at: number;
  elapsedMs: number;
  headersMs: number | null;
  outcome: Outcome;
  status: number | null;
  headers: { csp: boolean; nosniff: boolean; noReferrer: boolean } | null;
};
export type Reading = Measurement & { seq: number; reason: Reason };
export type Comparison = { before: Reading | null; after: Reading | null };
export const outcomeLabel: Record<Outcome, string> = {
  verified: 'Verified',
  unexpected: 'Unexpected reply',
  'http-error': 'HTTP error',
  redirected: 'Redirected',
  unreachable: 'No response',
  timeout: 'Timed out',
};
export const reasonLabel: Record<Reason, string> = {
  automatic: 'Scheduled',
  manual: 'On demand',
  before: 'Before sign-in',
  after: 'After sign-in',
};

// Compare bytes incrementally. A gateway might return an entire login page; don't read,
// retain, parse, or render it. Cancel as soon as the response cannot be our marker.
async function matches(response: Response, signal: AbortSignal) {
  const reader = response.body?.getReader();
  if (!reader) return false;
  let offset = 0,
    ended = false;
  try {
    for (;;) {
      signal.throwIfAborted();
      const { done, value } = await reader.read();
      if (done) {
        ended = true;
        return offset === expected.length;
      }
      if (value.length > expected.length - offset) return false;
      for (const byte of value) if (byte !== expected[offset++]) return false;
    }
  } finally {
    if (!ended) void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
export async function measure(
  signal: AbortSignal,
  request: typeof fetch = fetch,
): Promise<Measurement> {
  const started = performance.now();
  let status: number | null = null,
    headersMs: number | null = null;
  const finish = (outcome: Outcome, headers: Measurement['headers'] = null): Measurement => ({
    at: Date.now(),
    elapsedMs: Math.max(0, Math.round(performance.now() - started)),
    outcome,
    status,
    headers,
    headersMs,
  });
  try {
    signal.throwIfAborted();
    const r = await request(CHECK_PATH, {
      method: 'GET',
      mode: 'same-origin',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      redirect: 'manual',
      signal,
    });
    signal.throwIfAborted();
    headersMs = Math.max(0, Math.round(performance.now() - started));
    status = r.status || null;
    let rejected: Outcome | null = null;
    if (r.type === 'opaqueredirect' || (r.status >= 300 && r.status < 400)) rejected = 'redirected';
    else if (r.status !== 200) rejected = 'http-error';
    else if (r.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'text/plain')
      rejected = 'unexpected';
    if (rejected) {
      void r.body?.cancel().catch(() => {});
      return finish(rejected);
    }
    const valid = await matches(r, signal);
    signal.throwIfAborted();
    return valid
      ? finish('verified', {
          csp: !!r.headers.get('content-security-policy'),
          nosniff: r.headers.get('x-content-type-options')?.toLowerCase() === 'nosniff',
          noReferrer: r.headers.get('referrer-policy')?.toLowerCase() === 'no-referrer',
        })
      : finish('unexpected');
  } catch (e) {
    if (signal.aborted) {
      if (signal.reason?.name === 'TimeoutError') return finish('timeout');
      throw e; // leaving the view / pausing is not a failed network observation
    }
    return finish('unreachable');
  }
}
export function stats(readings: readonly Reading[]) {
  const times = readings
    .filter((r) => r.outcome === 'verified')
    .map((r) => r.elapsedMs)
    .sort((a, b) => a - b);
  const n = times.length,
    mid = Math.floor(n / 2);
  return {
    attempted: readings.length,
    verified: n,
    failed: readings.length - n,
    medianMs: n ? (n % 2 ? times[mid] : Math.round((times[mid - 1] + times[mid]) / 2)) : null,
  };
}
export function comparisonText({ before, after }: Comparison) {
  if (!before) return 'Record a baseline before using the network’s normal sign-in.';
  if (!after) return 'Baseline saved. Complete normal sign-in if required, then measure again.';
  const a = before.outcome === 'verified',
    b = after.outcome === 'verified';
  if (!a && b)
    return 'This app was verified only after sign-in. The cause of the change is not established.';
  if (a && !b)
    return 'This app was verified before, but not after. Check the latest outcome below.';
  return a
    ? 'This app was reachable in both checks. This does not prove other sites are reachable.'
    : 'Neither check verified this app. The results alone cannot identify a captive portal.';
}
export function linkReport(
  readings: Reading[],
  comparison: Comparison,
  device: DeviceReading[] = [],
) {
  const record = (r: Reading | null) =>
    r && {
      number: r.seq,
      checkedAt: new Date(r.at).toISOString(),
      trigger: r.reason,
      result: r.outcome,
      elapsedMs: r.elapsedMs,
      timeToHeadersMs: r.headersMs,
      httpStatus: r.status,
      observedHeaders: r.headers,
    };
  return {
    format: 'whittycap.link.v1',
    generatedAt: new Date().toISOString(),
    scope: 'Browser observations and the path to this app only',
    browserObservations: device.map((d) => ({
      observedAt: new Date(d.at).toISOString(),
      event: d.source,
      browserOnlineHint: d.online,
      effectiveClass: d.effectiveClass,
      estimatedRttMs: d.estimatedRttMs,
      estimatedDownlinkMbps: d.estimatedDownlinkMbps,
    })),
    retention: WINDOW_SIZE,
    summary: stats(readings),
    checks: readings.map(record),
    comparison: { before: record(comparison.before), after: record(comparison.after) },
  };
}
