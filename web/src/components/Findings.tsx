import { useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronRight,
  CircleHelp,
  KeyRound,
  LockKeyholeOpen,
  ShieldAlert,
  ShieldCheck,
  RadioTower,
} from 'lucide-react';
import { apName } from '../model.ts';
import type { AccessPoint, Finding, Severity } from '../model.ts';
import { EmptyState, SelectBox, SeverityTag } from './UI.tsx';
const icons = {
  open: LockKeyholeOpen,
  legacy: KeyRound,
  coverage: RadioTower,
  unverified: CircleHelp,
  owe: LockKeyholeOpen,
};
export function FindingIcon({ finding }: { finding: Finding }) {
  const Icon = icons[finding.rule];
  return (
    <span className={`finding-icon s-${finding.severity.toLowerCase()}`}>
      <Icon size={18} strokeWidth={1.65} />
    </span>
  );
}
export function PriorityPanel({
  open,
  inspect,
}: {
  open: Finding[];
  inspect: (ap: AccessPoint) => void;
}) {
  return (
    <section className="panel priority" aria-labelledby="priority-title">
      <div className="panel-head">
        <div className="panel-title">
          <ShieldAlert size={18} className="amber" />
          <h2 id="priority-title">Priority findings</h2>
        </div>
        <span className="count-pill">{open.length.toString().padStart(2, '0')} OPEN</span>
      </div>
      <div className="priority-list">
        {open.slice(0, 3).map((f) => (
          <button className="priority-row" key={f.id} onClick={() => inspect(f.ap)}>
            <FindingIcon finding={f} />
            <span className="row-copy">
              <strong>{f.title}</strong>
              <small>
                {apName(f.ap)} <b>·</b> CH {f.ap.channel}
              </small>
            </span>
            <SeverityTag value={f.severity} />
          </button>
        ))}
        {open.length === 0 && (
          <EmptyState success title="Queue clear">
            No unreviewed findings in this snapshot.
          </EmptyState>
        )}
      </div>
      <a className="panel-link" href="#findings">
        Review findings <ArrowRight size={15} />
      </a>
    </section>
  );
}
export type ReviewProps = {
  findings: Finding[];
  reviewed: ReadonlySet<string>;
  toggle: (finding: Finding) => void;
  inspect: (ap: AccessPoint) => void;
};
export function FindingsView({ findings, reviewed, toggle, inspect }: ReviewProps) {
  const [status, setStatus] = useState('open'),
    [severity, setSeverity] = useState('all');
  const visible = findings.filter(
    (f) =>
      (severity === 'all' || f.severity === severity) &&
      (status === 'all' || (status === 'reviewed') === reviewed.has(f.id)),
  );
  const counts = {
    open: findings.length - reviewed.size,
    reviewed: reviewed.size,
    all: findings.length,
  };
  return (
    <section className="panel finding-table">
      <div className="panel-head">
        <div className="panel-title">
          <ShieldAlert size={18} className="amber" />
          <h2>Review queue</h2>
        </div>
        <span className="small-index">REGISTER / 03</span>
      </div>
      <div className="list-toolbar">
        <div className="segments" aria-label="Review status">
          {(['open', 'reviewed', 'all'] as const).map((s) => (
            <button
              key={s}
              aria-pressed={status === s}
              className={status === s ? 'chosen' : ''}
              onClick={() => setStatus(s)}
            >
              {s[0].toUpperCase() + s.slice(1)} <span>{counts[s]}</span>
            </button>
          ))}
        </div>
        <SelectBox
          label="Filter severity"
          value={severity}
          change={setSeverity}
          options={['All severities', 'High', 'Medium', 'Info'].map((s, i) => [i ? s : 'all', s])}
        />
      </div>
      <div className="finding-cards">
        {visible.map((f) => (
          <article className="finding-card" key={f.id}>
            <FindingIcon finding={f} />
            <div className="finding-main">
              <div className="finding-title">
                <h3>{f.title}</h3>
                <SeverityTag value={f.severity as Severity} />
              </div>
              <button className="ap-link" onClick={() => inspect(f.ap)}>
                {apName(f.ap)} <ChevronRight size={12} />
              </button>
              <p>{f.advice}</p>
            </div>
            <button
              className={`btn small-btn ${reviewed.has(f.id) ? 'reviewed-btn' : ''}`}
              onClick={() => toggle(f)}
            >
              {reviewed.has(f.id) ? <ShieldCheck size={14} /> : <Check size={14} />}{' '}
              {reviewed.has(f.id) ? 'Reopen' : 'Mark reviewed'}
            </button>
          </article>
        ))}
        {!visible.length && (
          <EmptyState title="No matching findings" success={severity === 'all'}>
            Try another review status or severity. Reviews don’t change the network configuration.
          </EmptyState>
        )}
      </div>
      <div className="panel-footnote">
        Review status stays in this snapshot. Marking a finding reviewed does not remediate it.
      </div>
    </section>
  );
}
