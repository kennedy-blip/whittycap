import { useState } from 'react';
import {
  Activity,
  ArrowDown,
  ChevronDown,
  ArrowRight,
  Braces,
  Check,
  CircleHelp,
  Clock3,
  FileInput,
  Globe2,
  ListChecks,
  LockKeyhole,
  Monitor,
  Pause,
  Play,
  Radar,
  RotateCcw,
  Route,
  ScanLine,
  ShieldCheck,
  Timer,
  Unplug,
  WifiOff,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import {
  CHECK_PATH,
  comparisonText,
  outcomeLabel,
  PERIOD_MS,
  reasonLabel,
  stats,
  WINDOW_SIZE,
} from './probe.ts';
import type { Reading } from './probe.ts';
import type { LinkSession } from './useLink.ts';
import './live.css';

const time = (at: number) =>
  new Date(at).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
const verified = (r: Reading) => r.outcome === 'verified';
function ResultTag({ reading }: { reading: Reading }) {
  return (
    <span className={`result-tag ${verified(reading) ? 'good' : 'warn'}`}>
      <i />
      {outcomeLabel[reading.outcome]}
    </span>
  );
}
function Stat({
  icon: Icon,
  title,
  value,
  note,
  unit,
  tone,
}: {
  icon: LucideIcon;
  title: string;
  value: string;
  note: string;
  unit?: string;
  tone: string;
}) {
  return (
    <article className={`link-stat ${tone}`}>
      <div className="metric-label">
        <Icon size={15} />
        {title}
      </div>
      <strong>
        {value}
        {unit && <small>{unit}</small>}
      </strong>
      <span>{note}</span>
    </article>
  );
}
function Trace({ session }: { session: LinkSession }) {
  const { readings, automatic, busy, online, http } = session,
    last = readings.at(-1);
  const [range, setRange] = useState(60);
  // Time axis is anchored at the most recent observation, not at a fabricated 'now'.
  const end = last?.at ?? Date.now(),
    cutoff = end - range * 1000;
  const data = readings.filter((r) => r.at >= cutoff);
  // Fit the actual observed span, up to the selected window. No invented backfill.
  const start = Math.max(cutoff, Math.min(data[0]?.at ?? end, end - 1000));
  const ceiling = Math.max(
    25,
    Math.ceil(Math.max(0, ...data.filter(verified).map((r) => r.elapsedMs)) / 25) * 25,
  );
  const x = (r: Reading) => 3 + (94 * (r.at - start)) / (end - start);
  const y = (r: Reading) => (verified(r) ? 82 - (70 * r.elapsedMs) / ceiling : 94);
  let path = '',
    previous: Reading | undefined;
  for (const r of data) {
    if (verified(r))
      path += `${previous && verified(previous) && r.at - previous.at <= 2 * PERIOD_MS ? 'L' : 'M'}${x(r)} ${y(r)} `;
    previous = r;
  }
  return (
    <section className="panel scope-panel" aria-label="Response trace">
      <div className="panel-head">
        <div className="panel-title">
          <Activity className="lime" size={18} />
          <h2>Response trace</h2>
        </div>
        <div className="scope-range" aria-label="Trace time window">
          {[60, 300].map((s) => (
            <button key={s} aria-pressed={range === s} onClick={() => setRange(s)}>
              {s / 60} min
            </button>
          ))}
        </div>
      </div>
      <div className="path-strip">
        <span>
          <Monitor size={14} /> This browser
        </span>
        <i />
        <code>GET {CHECK_PATH}</code>
        <i />
        <span>
          <Globe2 size={14} /> Whittycap
        </span>
      </div>
      <div className="scope-canvas">
        <div className="scope-kicker">
          <span>
            <i className={http && automatic && online ? 'on' : ''} />
            {!http
              ? 'FILE VIEW'
              : !online
                ? 'OFFLINE HINT'
                : automatic
                  ? 'AUTO • 10 SEC'
                  : 'AUTO PAUSED'}
          </span>
          <span>HTTP ELAPSED / ms</span>
        </div>
        <div
          className="scope-graph"
          role="img"
          aria-label={`${data.length} real checks in the selected window. Failed checks are crosses, not zero-millisecond responses.`}
        >
          <div className="scope-axis">
            <span>{ceiling}</span>
            <span>{Math.round(ceiling / 2)}</span>
            <span>0</span>
          </div>
          <svg
            className="trace-svg"
            viewBox="0 0 1000 145"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d={path}
              transform="scale(10 1.45)"
              fill="none"
              stroke="#bcf46d"
              strokeWidth="1.7"
              vectorEffect="non-scaling-stroke"
            />
            {data.map((r) => {
              const px = x(r) * 10,
                py = y(r) * 1.45;
              return verified(r) ? (
                <g key={r.seq}>
                  <circle cx={px} cy={py} r="7" fill="#bcf46d" opacity=".16" />
                  <path
                    d={`M${px} ${py}h.01`}
                    stroke="#ceff98"
                    strokeWidth="5"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              ) : (
                <path
                  key={r.seq}
                  d={`M${px - 4} ${py - 4}l8 8m0-8-8 8`}
                  fill="none"
                  stroke="#ffb68a"
                  strokeWidth="2"
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
          </svg>
          {data.length < 2 && (
            <div className="first-reading">
              <ScanLine size={17} />
              <span>
                {data.length === 1
                  ? 'First observation recorded'
                  : http
                    ? 'Awaiting a measurement'
                    : 'Open the hosted page to measure'}
                <small>
                  {data.length === 1
                    ? 'The trace grows with each real check.'
                    : 'No synthetic readings are used.'}
                </small>
              </span>
            </div>
          )}
        </div>
        <div className="scope-ticks">
          <span>{last ? time(start) : '—'}</span>
          <span>{last ? time(end) : '—'}</span>
        </div>
      </div>
      {last && (
        <div className="phase-readout">
          <span>Last request</span>
          <span>
            Headers <b>{last.headersMs === null ? '—' : `${last.headersMs} ms`}</b>
          </span>
          <span>
            Body check{' '}
            <b>
              {verified(last) && last.headersMs !== null
                ? `${Math.max(0, last.elapsedMs - last.headersMs)} ms`
                : '—'}
            </b>
          </span>
        </div>
      )}
      <div className="trace-controls">
        <div>
          <span className="legend">
            <i className="plot-dot" />
            Verified
          </span>
          <span className="legend">
            <b>×</b>Not verified
          </span>
        </div>
        <button
          className="btn small-btn"
          disabled={!http}
          aria-pressed={!automatic}
          onClick={session.toggle}
        >
          {automatic ? <Pause size={13} /> : <Play size={13} />}{' '}
          {automatic ? 'Pause auto' : 'Resume auto'}
        </button>
      </div>
      <div className="panel-footnote trace-note">
        {!http
          ? 'No HTTP origin in file view. Import an inventory to review it offline.'
          : !online
            ? 'Your browser reports offline. Auto checks are paused; on-demand checks are still available.'
            : busy
              ? 'Checking the first-party marker…'
              : automatic
                ? 'One check every 10 seconds while this view is visible.'
                : 'Scheduled checks paused. Check now takes a single measurement.'}
      </div>
    </section>
  );
}
function ComparisonPanel({ session: s }: { session: LinkSession }) {
  return (
    <section className="panel pair-panel">
      <div className="panel-head">
        <div className="panel-title">
          <Route className="lime" size={18} />
          <h2>Sign-in comparison</h2>
        </div>
        <span className="small-index">A / B</span>
      </div>
      <p className="pair-intro">
        Keep this tab open on your team’s hotspot. Measure before and after completing normal
        sign-in.
      </p>
      {(['before', 'after'] as const).map((step, i) => {
        const r = s.comparison[step];
        return (
          <div className="pair-step" key={step}>
            <div className={`step-letter ${r ? 'recorded' : ''}`}>{i ? 'B' : 'A'}</div>
            <div className="pair-body">
              <strong>{i ? 'After sign-in' : 'Before sign-in'}</strong>
              <small>
                {r ? `${outcomeLabel[r.outcome]} · ${time(r.at)}` : 'No observation yet'}
              </small>
            </div>
            <button
              className="btn small-btn"
              aria-label={`Measure ${step} sign-in`}
              disabled={!s.eligible || s.busy || (step === 'after' && !s.comparison.before)}
              onClick={() => void s.check(step)}
            >
              {r ? 'Retake' : 'Measure'}
              <ArrowRight size={12} />
            </button>
          </div>
        );
      })}
      <div className="pair-summary">
        <CircleHelp size={15} />
        <p>{comparisonText(s.comparison)}</p>
      </div>
      {s.comparison.before && (
        <button className="text-action reset-pair" disabled={s.busy} onClick={s.resetPair}>
          <RotateCcw size={12} /> Clear comparison
        </button>
      )}
    </section>
  );
}
function Evidence({ last, openImport }: { last: Reading | undefined; openImport: () => void }) {
  const flags = last?.headers;
  const explanation =
    !last || verified(last)
      ? null
      : {
          redirected: 'This host suggested a redirect. Whittycap did not follow it.',
          unexpected: 'The reply did not match the expected marker. Its content was not displayed.',
          'http-error': `The app or its gateway returned HTTP ${last.status}. This is not a verified link.`,
          unreachable:
            'The browser did not receive a usable response. Network, DNS, TLS, or gateway issues are possible.',
          timeout: 'The five-second check deadline expired.',
          verified: '',
        }[last.outcome];
  return (
    <section className="panel evidence">
      <div className="panel-head">
        <div className="panel-title">
          <ShieldCheck className="lime" size={18} />
          <h2>Path evidence</h2>
        </div>
      </div>
      <dl className="evidence-rows">
        <div>
          <dt>
            <Globe2 size={14} />
            Destination
          </dt>
          <dd className="origin-name" title={location.host}>
            {location.host || 'No HTTP origin'}
          </dd>
        </div>
        <div>
          <dt>
            <LockKeyhole size={14} />
            Page transport
          </dt>
          <dd>
            {location.protocol === 'https:'
              ? 'HTTPS'
              : location.protocol === 'http:'
                ? 'HTTP'
                : 'Local file'}
          </dd>
        </div>
        <div>
          <dt>
            <Braces size={14} />
            Check response
          </dt>
          <dd>{last?.status ? `HTTP ${last.status}` : 'Not observed'}</dd>
        </div>
        <div>
          <dt>
            <ShieldCheck size={14} />
            CSP header
          </dt>
          <dd>{flags ? (flags.csp ? 'Present' : 'Not present') : 'Not verified'}</dd>
        </div>
        <div>
          <dt>
            <Check size={14} />
            Content-type protection
          </dt>
          <dd>{flags ? (flags.nosniff ? 'nosniff' : 'Not observed') : 'Not verified'}</dd>
        </div>
      </dl>
      {explanation && (
        <p className="outcome-explanation">
          {explanation} A failed check alone does not identify a captive portal.
        </p>
      )}
      <div className="radio-limit">
        <Radar size={16} />
        <div>
          <strong>Radio data is separate</strong>
          <p>
            A browser cannot read SSID, channel, or signal strength. Use your own inventory for
            those readings.
          </p>
          <button className="text-action" onClick={openImport}>
            <FileInput size={13} /> Import snapshot
          </button>
        </div>
      </div>
    </section>
  );
}
function DevicePanel({ session: s }: { session: LinkSession }) {
  const latest = s.device[0];
  return (
    <details className="panel device-panel" open={!s.http || undefined}>
      <summary>
        <span className="device-title">
          <Monitor size={16} /> Browser observations
        </span>
        <span className="device-hint">
          <i />
          {latest.online ? 'Reports online' : 'Reports offline'}
        </span>
        <ChevronDown size={14} />
      </summary>
      <div className="device-content">
        <p>
          These are device-reported hints, not HTTP results. A link class is an estimate of
          performance, not your Wi-Fi band or cellular technology.
        </p>
        <dl className="device-numbers">
          <div>
            <dt>Effective class</dt>
            <dd>{latest.effectiveClass?.toUpperCase() ?? 'Not reported'}</dd>
          </div>
          <div>
            <dt>Estimated round trip</dt>
            <dd>
              {latest.estimatedRttMs === null ? 'Not reported' : `${latest.estimatedRttMs} ms`}
            </dd>
          </div>
          <div>
            <dt>Estimated downlink</dt>
            <dd>
              {latest.estimatedDownlinkMbps === null
                ? 'Not reported'
                : `${latest.estimatedDownlinkMbps} Mb/s`}
            </dd>
          </div>
        </dl>
        <ol className="device-events" aria-label="Last eight device observations">
          {s.device.map((d, i) => (
            <li key={`${d.at}-${i}`}>
              <time>{time(d.at)}</time>{' '}
              {d.source === 'opened'
                ? 'Tab opened'
                : d.source === 'change'
                  ? 'Estimates updated'
                  : 'Connectivity event'}{' '}
              · browser reported {d.online ? 'online' : 'offline'}
            </li>
          ))}
        </ol>
      </div>
    </details>
  );
}
export function LiveView({
  session: s,
  openImport,
}: {
  session: LinkSession;
  openImport: () => void;
}) {
  const last = s.readings.at(-1),
    summary = stats(s.readings);
  const [expanded, setExpanded] = useState(false);
  const records = [...s.readings].reverse().slice(0, expanded ? WINDOW_SIZE : 5);
  if (!s.http)
    return (
      <>
        <DevicePanel session={s} />
        <section className="empty-inventory">
          <Unplug size={26} />
          <h2>No hosted path in file view</h2>
          <p>
            The observations above update from your browser. Round trips and sign-in comparisons
            need the hosted Live view; this file does not send HTTP probes.
          </p>
          <button className="btn" onClick={openImport}>
            <FileInput size={15} />
            Import snapshot
          </button>
        </section>
      </>
    );
  return (
    <>
      <section className="link-stats" aria-label="Live connection metrics">
        <Stat
          title="Last outcome"
          icon={last && !verified(last) ? Unplug : ShieldCheck}
          value={last ? (verified(last) ? 'Verified' : 'Not verified') : '—'}
          note={last ? `${outcomeLabel[last.outcome]} at ${time(last.at)}` : 'No completed check'}
          tone={last && !verified(last) ? 'tone-warn' : 'tone-link'}
        />
        <Stat
          title="Last round trip"
          icon={Timer}
          value={last && verified(last) ? String(last.elapsedMs) : '—'}
          unit={last && verified(last) ? 'ms' : undefined}
          note="Full verified HTTP request"
          tone="tone-time"
        />
        <Stat
          title="Median round trip"
          icon={Clock3}
          value={summary.medianMs === null ? '—' : String(summary.medianMs)}
          unit={summary.medianMs === null ? undefined : 'ms'}
          note={`${summary.verified} verified measurement${summary.verified === 1 ? '' : 's'}`}
          tone="tone-median"
        />
        <Stat
          title="Checks verified"
          icon={ListChecks}
          value={summary.attempted ? `${summary.verified} / ${summary.attempted}` : '—'}
          note={`Last ${WINDOW_SIZE} completed checks kept`}
          tone="tone-count"
        />
      </section>
      <DevicePanel session={s} />
      <div className="live-grid">
        <Trace session={s} />
        <ComparisonPanel session={s} />
      </div>
      <div className="live-grid">
        <section className="panel history-panel">
          <div className="panel-head">
            <div className="panel-title">
              <Activity size={18} className="lime" />
              <h2>Check history</h2>
              <span className="mini-count">{s.readings.length}</span>
            </div>
            <span className="small-index">NEWEST FIRST</span>
          </div>
          {records.length ? (
            <div className="history-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Time</th>
                    <th>Trigger</th>
                    <th>Outcome</th>
                    <th>Elapsed</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((r) => (
                    <tr key={r.seq}>
                      <td>
                        <time dateTime={new Date(r.at).toISOString()}>{time(r.at)}</time>
                      </td>
                      <td>{reasonLabel[r.reason]}</td>
                      <td>
                        <ResultTag reading={r} />
                      </td>
                      <td>{r.elapsedMs} ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state">
              <WifiOff size={22} />
              <strong>No checks recorded</strong>
              <p>Completed checks appear here, including failed ones.</p>
            </div>
          )}
          <div className="panel-footnote">
            {s.readings.length > 5 ? (
              <button className="text-action" onClick={() => setExpanded((v) => !v)}>
                {expanded ? 'Show latest five' : `Show all ${s.readings.length}`}{' '}
                <ArrowDown size={13} />
              </button>
            ) : (
              <span>Measurements stay in this tab.</span>
            )}
          </div>
        </section>
        <Evidence last={last} openImport={openImport} />
      </div>
    </>
  );
}
