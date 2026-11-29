import { Antenna, RadioTower, ShieldCheck, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { summary } from '../model.ts';
import type { AccessPoint, Finding } from '../model.ts';

function Spark({
  kind,
  aps,
  high,
  count,
}: {
  kind: number;
  aps: AccessPoint[];
  high: number;
  count: number;
}) {
  const source = kind === 3 ? aps.filter((ap) => ap.rssi !== null) : aps;
  const values = source
    .slice(0, 18)
    .map((ap) => Math.min(1, Math.max(0, (100 + (ap.rssi ?? -100)) / 70)));
  const pct = count / Math.max(1, aps.length);
  let art: ReactNode;
  if (kind === 0) {
    art = values.map((v, i) => (
      <rect
        key={i}
        x={3 + (i * 77) / values.length}
        y={40 - v * 35}
        width={Math.max(1, 77 / values.length - 2)}
        height={v * 35 || 1}
        rx="1.3"
        fill="currentColor"
        opacity={0.38 + 0.55 * v}
      />
    ));
  } else if (kind === 1) {
    art = Array.from({ length: 44 }, (_, i) => (
      <rect
        key={i}
        x={6 + (i % 11) * 6.7}
        y={10 + Math.floor(i / 11) * 7}
        width="4"
        height="4"
        rx="1"
        fill="currentColor"
        opacity={(i % 11) * 4 + Math.floor(i / 11) < Math.round(44 * pct) ? 0.8 : 0.16}
      />
    ));
  } else if (kind === 2) {
    art = (
      <g transform="translate(2,0)">
        {Array.from({ length: 12 }, (_, i) => (
          <path
            key={i}
            d={`M${6 + i * 6} 36 l7 -22`}
            stroke="currentColor"
            strokeWidth="3.7"
            opacity={
              i < Math.ceil(pct * 12) ? (i < Math.ceil((high / aps.length) * 12) ? 1 : 0.65) : 0.18
            }
          />
        ))}
      </g>
    );
  } else {
    if (!values.length)
      return (
        <svg className="spark" viewBox="0 0 84 44" aria-hidden="true">
          <path d="M4 30h72" fill="none" stroke="currentColor" strokeDasharray="3 4" opacity=".4" />
        </svg>
      );
    const line = values
      .map((v, i) => `${3 + (i * 74) / Math.max(1, values.length - 1)},${36 - v * 34}`)
      .join(' ');
    art = (
      <>
        <polygon points={`3,41 ${line} 77,41`} fill="currentColor" opacity=".08" />
        <polyline
          points={line}
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinejoin="round"
          fill="none"
        />
        <circle
          cx={values.length > 1 ? 77 : 3}
          cy={36 - values[values.length - 1] * 34}
          r="2.5"
          fill="currentColor"
        />
      </>
    );
  }
  return (
    <svg className="spark" viewBox="0 0 84 44" aria-hidden="true">
      {art}
    </svg>
  );
}
export function Metrics({ aps, open }: { aps: AccessPoint[]; open: Finding[] }) {
  const s = summary(aps),
    high = open.filter((f) => f.severity === 'High').length;
  const items = [
    {
      label: 'Access points',
      value: s.total,
      icon: RadioTower,
      note: `Across ${s.bands} reported band${s.bands === 1 ? '' : 's'}`,
      count: s.total,
    },
    {
      label: 'Modern encryption',
      value: s.modern,
      icon: ShieldCheck,
      note: 'Using WPA2 or WPA3',
      count: s.modern,
    },
    {
      label: 'Open findings',
      value: open.length,
      icon: TriangleAlert,
      note: `${high} high priority`,
      count: new Set(open.map((f) => f.ap.id)).size,
    },
    {
      label: 'Average signal',
      value: s.avg ?? '—',
      icon: Antenna,
      note: `${s.measured} measured access point${s.measured === 1 ? '' : 's'}`,
      count: s.measured,
    },
  ];
  return (
    <section className="metrics" aria-label="Snapshot metrics">
      {items.map(({ label, value, icon: Icon, note, count }, i) => (
        <article className={`metric m-${i}`} key={label}>
          <div className="metric-label">
            <span className="metric-icon">
              <Icon size={15} strokeWidth={1.8} />
            </span>
            {label}
          </div>
          <div className="metric-value">
            {typeof value === 'number' && value < 0 ? `−${Math.abs(value)}` : value}
            {i === 3 && <span className="unit">dBm</span>}
          </div>
          <span className="metric-note">{note}</span>
          <Spark kind={i} aps={aps} high={high} count={count} />
        </article>
      ))}
    </section>
  );
}
