import { useEffect, useRef, useState } from 'react';
import { Crosshair } from 'lucide-react';
import { apName } from '../model.ts';
import type { AccessPoint, Finding, Snapshot } from '../model.ts';
import { bandOptions, SelectBox } from './UI.tsx';

const bearings = [-134, 55, -35, 130, -163, 28, 85, -83, 166, -106, -62, 145];
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

export function SignalField({
  snapshot,
  findings,
  inspect,
}: {
  snapshot: Snapshot;
  findings: Finding[];
  inspect: (ap: AccessPoint) => void;
}) {
  const [band, setBand] = useState('all');
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(760);
  useEffect(() => {
    if (!container.current) return;
    const observer = new ResizeObserver(([e]) => setWidth(Math.max(1, e.contentRect.width)));
    observer.observe(container.current);
    return () => observer.disconnect();
  }, []);
  const aps = snapshot.networks.filter((n) => band === 'all' || n.band === band);
  const known = aps.filter((n) => n.rssi !== null);
  const plotted = known.slice(0, 32);
  const flagged = new Set(findings.map((f) => f.ap.id));
  const height = 250,
    cx = width * 0.49,
    cy = height * 0.54,
    rx = Math.min(width * 0.405, height * 0.89),
    ry = height * 0.5;
  const xy = (a: number, r: number) => [
    cx + Math.cos((a * Math.PI) / 180) * rx * r,
    cy + Math.sin((a * Math.PI) / 180) * ry * r,
  ];
  const sector = (a: number, b: number) => {
    const [x1, y1] = xy(a, 1),
      [x2, y2] = xy(b, 1);
    return `M${cx} ${cy} L${x1} ${y1} A${rx} ${ry} 0 0 1 ${x2} ${y2} Z`;
  };
  return (
    <section className="panel field-panel" aria-labelledby="field-title">
      <div className="panel-head">
        <div className="panel-title">
          <Crosshair size={18} className="lime" />
          <h2 id="field-title">Signal field</h2>
        </div>
        <SelectBox
          label="Signal field band"
          small
          value={band}
          options={bandOptions(snapshot.networks.map((n) => n.band))}
          change={setBand}
        />
      </div>
      <div className="field" ref={container}>
        <div className="field-terrain" />
        <div className="field-grid" />
        <span className="field-stamp">
          <i />
          IMPORTED SNAPSHOT
        </span>
        <span className="fig-label">FIG. 01 / RF</span>
        <svg
          role="group"
          className="radar"
          viewBox={`0 0 ${width} ${height}`}
          aria-label="Relative signal field. Nodes are access points, not geographic positions."
        >
          <defs>
            <radialGradient id="ring-wash">
              <stop offset="0" stopColor="#9cf16d" stopOpacity=".19" />
              <stop offset="1" stopColor="#76a748" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="url(#ring-wash)" />
          <g className="radar-grid" aria-hidden="true">
            {[0.25, 0.46, 0.67, 0.88, 1.08].map((r, i) => (
              <ellipse
                key={r}
                cx={cx}
                cy={cy}
                rx={rx * r}
                ry={ry * r}
                strokeOpacity={i === 4 ? 0.23 : 0.58}
                strokeDasharray={i === 4 ? '2 5' : undefined}
              />
            ))}
            {[0, 45, 90, 135].map((a) => {
              const [x1, y1] = xy(a, 1.2),
                [x2, y2] = xy(a + 180, 1.2);
              return (
                <line
                  key={a}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  strokeDasharray="3 6"
                  strokeOpacity=".25"
                />
              );
            })}
            {Array.from({ length: 96 }, (_, i) => {
              const [x1, y1] = xy(i * 3.75, 0.88),
                [x2, y2] = xy(i * 3.75, i % 8 === 0 ? 0.916 : 0.896);
              return (
                <path
                  key={i}
                  d={`M${x1} ${y1}L${x2} ${y2}`}
                  strokeOpacity={i % 8 === 0 ? 0.6 : 0.28}
                />
              );
            })}
          </g>
          <g aria-hidden="true" className="sweep">
            {Array.from({ length: 36 }, (_, i) => (
              <path
                key={i}
                d={sector(-94 + 2 * i, -91.9 + 2 * i)}
                fill="#b0f365"
                opacity={0.008 + 0.24 * (i / 35) ** 1.2}
              />
            ))}
            <path
              d={`M${cx} ${cy}L${xy(-22, 1).join(' ')}`}
              stroke="#b7ff74"
              strokeWidth="1.35"
              opacity=".78"
            />
          </g>
          <g aria-hidden="true" className="origin">
            <circle cx={cx} cy={cy} r="14" fill="#b4f26c" opacity=".09" />
            <circle cx={cx} cy={cy} r="7" fill="none" stroke="#b4f26c" opacity=".55" />
            <circle cx={cx} cy={cy} r="3" fill="#d8ffb0" />
          </g>
          {plotted.map((ap, i) => {
            const index = Number(ap.id.slice(3)) - 1;
            const [x, y] = xy(
              bearings[index] ?? index * 137.508 - 134,
              clamp((Math.abs(ap.rssi!) - 25) / 70, 0.16, 1),
            );
            const flaggedAp = flagged.has(ap.id),
              color = flaggedAp ? '#ffbd77' : '#c2ff81';
            const label =
              index === 0 ||
              index === 2 ||
              (index === 5 && width > 490) ||
              (plotted.length < 4 && i === 0);
            const name = apName(ap),
              displayName = name.length > 15 ? name.slice(0, 14) + '…' : name;
            const labelW = displayName.length * 6.25 + 16;
            const dir = x < cx ? -1 : 1,
              by = clamp(y + (y < cy ? -17 : 16), 40, height - 22);
            const bx = clamp(x + dir * 20 - (dir < 0 ? labelW : 0), 4, width - labelW - 4);
            return (
              <g
                className="map-node"
                role="button"
                tabIndex={0}
                aria-label={`Inspect ${name}, ${ap.rssi} dBm`}
                key={ap.id}
                onClick={() => inspect(ap)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    inspect(ap);
                  }
                }}
              >
                <title>{`${name} · ${ap.band} · ${ap.rssi} dBm`}</title>
                {label && (
                  <g className="node-label" aria-hidden="true">
                    <path
                      d={`M${x} ${y} L${x + dir * 10} ${by} H${dir < 0 ? bx + labelW : bx}`}
                      stroke={color}
                      strokeOpacity=".68"
                      fill="none"
                    />
                    <rect
                      x={bx}
                      y={by - 10}
                      width={labelW}
                      height="20"
                      rx="3"
                      stroke={color}
                      strokeOpacity=".34"
                      fill="#172216"
                    />
                    <text x={bx + 8} y={by + 3.4} fill={color}>
                      {displayName}
                    </text>
                  </g>
                )}
                <circle cx={x} cy={y} r="13" fill="transparent" />
                <circle
                  className="node-halo"
                  cx={x}
                  cy={y}
                  r="7.3"
                  fill={color}
                  fillOpacity=".13"
                  stroke={color}
                  strokeOpacity=".2"
                />
                {flaggedAp ? (
                  <path d={`M${x} ${y - 3.8}l3.8 3.8 -3.8 3.8 -3.8-3.8z`} fill={color} />
                ) : (
                  <circle cx={x} cy={y} r="3" fill={color} />
                )}
              </g>
            );
          })}
        </svg>
        {!known.length && <div className="plot-empty">No signal measurements in this band</div>}
        <span className="field-axis">RELATIVE RSSI</span>
        <span className="field-scale">
          <i />
          dBm
        </span>
      </div>
      <div className="field-footer">
        <span className="legend">
          <i className="plot-dot" /> No finding
        </span>
        <span className="legend">
          <i className="plot-diamond" /> Flagged
        </span>
        <span className="plot-count">
          {plotted.length} / {aps.length} APs plotted
        </span>
      </div>
    </section>
  );
}
