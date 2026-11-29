// Only these fields cross the import boundary. Never merge an imported object into state.
export const MAX_BYTES = 256 * 1024;
export const MAX_NETWORKS = 256;
export type Band = '2.4 GHz' | '5 GHz' | '6 GHz' | 'Unknown';
export type Security =
  'WPA3' | 'WPA2/3' | 'WPA2' | 'WPA' | 'WEP' | 'TKIP' | 'Open' | 'Enhanced open' | 'Unknown';
export type AccessPoint = {
  id: string;
  ssid: string;
  bssid: string;
  channel: number;
  band: Band;
  security: Security;
  rssi: number | null;
};
export type Snapshot = {
  kind: 'import';
  name: string;
  revision: number;
  networks: AccessPoint[];
};
export type Posture = 'modern' | 'review' | 'unknown';
export type Severity = 'High' | 'Medium' | 'Info';
export type Rule = 'open' | 'legacy' | 'coverage' | 'unverified' | 'owe';
export type Finding = {
  id: string;
  ap: AccessPoint;
  rule: Rule;
  severity: Severity;
  title: string;
  advice: string;
};
const rules: Record<Rule, Pick<Finding, 'severity' | 'title' | 'advice'>> = {
  open: {
    severity: 'High',
    title: 'Open authentication',
    advice:
      'Confirm this guest network is intentional. Isolate guests from internal services and enable a modern encrypted wireless mode where supported.',
  },
  legacy: {
    severity: 'High',
    title: 'Legacy encryption',
    advice:
      'Review the access point configuration. Retire WEP, first-generation WPA, and TKIP; prefer WPA3 or WPA2 with AES on supported equipment.',
  },
  coverage: {
    severity: 'Medium',
    title: 'Weak signal coverage',
    advice:
      'The reported signal is below −75 dBm. Verify coverage at the intended work area and review access point placement.',
  },
  unverified: {
    severity: 'Info',
    title: 'Security not reported',
    advice:
      'The snapshot does not identify a recognized security mode. Check the controller configuration rather than assuming the network is open or protected.',
  },
  owe: {
    severity: 'Info',
    title: 'Unauthenticated encryption',
    advice:
      'Enhanced Open encrypts the wireless link but does not authenticate the access point. Confirm this mode is intended for a guest network.',
  },
};
const rank: Record<Severity, number> = { High: 0, Medium: 1, Info: 2 };
export const apName = (ap: AccessPoint) => ap.ssid || 'Hidden network';
export const apId = (index: number) => `AP-${String(index + 1).padStart(2, '0')}`;
export const posture = (ap: AccessPoint): Posture =>
  ['WPA2', 'WPA2/3', 'WPA3'].includes(ap.security)
    ? 'modern'
    : ap.security === 'Unknown'
      ? 'unknown'
      : 'review';
export function findingsFor(networks: AccessPoint[]): Finding[] {
  return networks
    .flatMap((ap) => {
      const codes: Rule[] = [];
      if (ap.security === 'Open') codes.push('open');
      if (['WPA', 'WEP', 'TKIP'].includes(ap.security)) codes.push('legacy');
      if (ap.security === 'Unknown') codes.push('unverified');
      if (ap.security === 'Enhanced open') codes.push('owe');
      if (ap.rssi !== null && ap.rssi < -75) codes.push('coverage');
      return codes.map((rule) => ({ id: `${ap.id}:${rule}`, ap, rule, ...rules[rule] }));
    })
    .sort((a, b) => rank[a.severity] - rank[b.severity]);
}
export function summary(networks: AccessPoint[]) {
  const signals = networks.flatMap((n) => (n.rssi === null ? [] : [n.rssi]));
  return {
    total: networks.length,
    modern: networks.filter((n) => posture(n) === 'modern').length,
    avg: signals.length ? Math.round(signals.reduce((a, b) => a + b, 0) / signals.length) : null,
    measured: signals.length,
    bands: new Set(networks.map((n) => n.band).filter((b) => b !== 'Unknown')).size,
  };
}
const plain = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);
const fail = (s: string): never => {
  throw new Error(s);
};
const unsafeText = /[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/u;
const textBytes = new TextEncoder();

function normalizeSecurity(raw: string): Security {
  const s = raw.trim().toUpperCase();
  if (['OPEN', 'NONE', 'NO SECURITY'].includes(s)) return 'Open';
  if (/\bWEP\b/.test(s)) return 'WEP';
  if (/\bTKIP\b/.test(s)) return 'TKIP';
  if (/\bWPA(?:1)?\b/.test(s)) return 'WPA';
  if (['OWE', 'ENHANCED OPEN', 'WPA3 ENHANCED OPEN', 'WPA3 ENHANCED OPEN AES'].includes(s))
    return 'Enhanced open';
  // Recognize affirmative, known forms; don't infer safety from arbitrary free text.
  const mode = s.match(
    /^(WPA2\/WPA3|WPA2\/3|WPA2|WPA3)(?:[ -]+(?:PERSONAL|ENTERPRISE|AES|CCMP|SAE|PSK|802\.1X))*$/,
  );
  if (!mode) return 'Unknown';
  return mode[1].includes('/') ? 'WPA2/3' : (mode[1] as Security);
}
function readAP(value: unknown, i: number): AccessPoint {
  const bad = (field: string) => fail(`Record ${i + 1}: ${field}.`);
  if (!plain(value)) return bad('expected a network object');
  const { ssid, bssid, channel, rssi, security, band } = value;
  if (typeof ssid !== 'string' || unsafeText.test(ssid) || textBytes.encode(ssid).length > 32)
    return bad('SSID must be at most 32 bytes without control characters');
  if (
    typeof bssid !== 'string' ||
    bssid.length !== 17 ||
    !/^(?:[a-f0-9]{2}:){5}[a-f0-9]{2}$/i.test(bssid)
  )
    return bad('expected a colon-separated BSSID');
  if (typeof channel !== 'number' || !Number.isInteger(channel) || channel < 1 || channel > 233)
    return bad('channel must be an integer from 1 to 233');
  if (
    rssi != null &&
    (typeof rssi !== 'number' || !Number.isInteger(rssi) || rssi < -127 || rssi > 0)
  )
    return bad('RSSI must be a whole number from −127 to 0 dBm');
  if (
    security != null &&
    (typeof security !== 'string' || security.length > 80 || unsafeText.test(security))
  )
    return bad('invalid security label');
  let radioBand: Band;
  if (band == null || band === '') {
    // The original cache only covers 2.4/5 GHz. Require an explicit band for 6 GHz.
    radioBand = channel <= 14 ? '2.4 GHz' : channel >= 32 && channel <= 177 ? '5 GHz' : 'Unknown';
  } else {
    const match = typeof band === 'string' && band.trim().match(/^(2\.4|5|6)\s*ghz$/i);
    if (!match) return bad('band must be 2.4 GHz, 5 GHz, or 6 GHz');
    radioBand = `${match[1]} GHz` as Band;
    if (radioBand === '5 GHz' && (channel < 32 || channel > 196))
      return bad('channel is outside the 5 GHz range');
    if (radioBand === '2.4 GHz' && channel > 14) return bad('channel exceeds the 2.4 GHz range');
  }
  return {
    id: apId(i),
    ssid,
    bssid: bssid.toLowerCase(),
    channel,
    band: radioBand,
    security: normalizeSecurity(security ?? ''),
    rssi: rssi === 0 || rssi == null ? null : rssi,
  };
}
export function parseSnapshots(texts: readonly string[]): AccessPoint[] {
  if (!texts.length || texts.length > MAX_NETWORKS)
    return fail('Choose between 1 and 256 JSON files.');
  let remaining = MAX_BYTES;
  const result: AccessPoint[] = [],
    seen = new Set<string>();
  for (const [index, text] of texts.entries()) {
    const fileError = (message: string) =>
      fail(texts.length === 1 ? message : `File ${index + 1}: ${message}`);
    if (text.length > remaining || (remaining -= textBytes.encode(text).length) < 0)
      return fail('The selection exceeds the 256 KiB limit.');
    let data: unknown;
    try {
      data = JSON.parse(text.replace(/^\uFEFF/, ''));
    } catch {
      return fileError('This file is not valid JSON.');
    }
    if (plain(data) && data.success === false)
      return fileError('This snapshot reports an unsuccessful collection.');
    const rows: unknown = Array.isArray(data)
      ? data
      : plain(data) && Object.hasOwn(data, 'networks')
        ? data.networks
        : [data];
    if (!Array.isArray(rows) || !rows.length || result.length + rows.length > MAX_NETWORKS)
      return fileError('Include between 1 and 256 networks across the selection.');
    for (const row of rows) {
      const ap = readAP(row, result.length);
      if (seen.has(ap.bssid))
        return fileError(
          `Record ${result.length + 1}: duplicate BSSID. Include one record per access point.`,
        );
      seen.add(ap.bssid);
      result.push(ap);
    }
  }
  return result;
}
export const parseSnapshot = (text: string) => parseSnapshots([text]);
export function makeReport(snapshot: Snapshot, reviewed: ReadonlySet<string>) {
  const findings = findingsFor(snapshot.networks);
  // Allowlist report fields instead of copying records and trying to redact afterward.
  return {
    format: 'whittycap.report.v1',
    source: snapshot.kind,
    generatedAt: new Date().toISOString(),
    summary: {
      ...summary(snapshot.networks),
      findings: findings.length,
      open: findings.filter((f) => !reviewed.has(f.id)).length,
    },
    networks: snapshot.networks.map(({ id, security, band, channel, rssi }) => ({
      id,
      security,
      band,
      channel,
      rssi,
    })),
    findings: findings.map((f) => ({
      network: f.ap.id,
      rule: f.rule,
      severity: f.severity,
      title: f.title,
      advice: f.advice,
      reviewed: reviewed.has(f.id),
    })),
  };
}
