import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowDownToLine,
  Check,
  CircleHelp,
  ClipboardList,
  HardDrive,
  LayoutGrid,
  Radar,
  RadioTower,
  ScanLine,
  ArrowRight,
  ShieldAlert,
  Upload,
  X,
} from 'lucide-react';
import { LiveView } from './live/LiveView.tsx';
import { useLink } from './live/useLink.ts';
import { linkReport } from './live/probe.ts';
import { findingsFor, makeReport } from './model.ts';
import type { AccessPoint, Finding, Snapshot } from './model.ts';
import { downloadReport } from './download.ts';
import { Brand } from './components/UI.tsx';
import { DetailDialog, GuideDialog, ImportDialog } from './components/Dialogs.tsx';
import { Metrics } from './components/Metrics.tsx';
import { SignalField } from './components/SignalField.tsx';
import { FindingsView, PriorityPanel } from './components/Findings.tsx';
import { Inventory } from './components/Inventory.tsx';

type View = 'live' | 'overview' | 'networks' | 'findings';
type Dialog = null | 'guide' | 'import' | { ap: AccessPoint };
const readView = (): View => {
  const hash = location.hash.slice(1);
  return hash === 'overview' || hash === 'networks' || hash === 'findings' ? hash : 'live';
};
const views = {
  live: {
    title: 'Live connection',
    subtitle: 'Real measurements from this browser to Whittycap. No simulated readings.',
    icon: Activity,
    label: 'Live',
  },
  overview: {
    title: 'Network overview',
    subtitle: 'Wireless telemetry and security posture at a glance.',
    icon: LayoutGrid,
    label: 'Overview',
  },
  networks: {
    title: 'Network inventory',
    subtitle: 'Explore radio bands, encryption modes, and individual access points.',
    icon: RadioTower,
    label: 'Networks',
  },
  findings: {
    title: 'Security findings',
    subtitle: 'Triage configuration and coverage issues in the current snapshot.',
    icon: ShieldAlert,
    label: 'Findings',
  },
};

export function App() {
  const [view, setView] = useState<View>(readView),
    [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [reviewed, setReviewed] = useState<Set<string>>(new Set()),
    [dialog, setDialog] = useState<Dialog>(null);
  const [toast, setToast] = useState<{ message: string } | null>(null);
  const session = useLink(view === 'live' && dialog === null);
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    const change = () => {
      setView(readView());
      setDialog(null);
      window.scrollTo(0, 0);
      main.current?.focus({ preventScroll: true });
    };
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  useEffect(() => {
    document.title = `${views[view].title} · Whittycap`;
  }, [view]);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4600);
    return () => window.clearTimeout(id);
  }, [toast]);
  const findings = useMemo(() => (snapshot ? findingsFor(snapshot.networks) : []), [snapshot]);
  const open = findings.filter((f) => !reviewed.has(f.id));
  const inspect = (ap: AccessPoint) => setDialog({ ap });
  const close = () => setDialog(null);
  const toggle = (f: Finding) => {
    const checked = reviewed.has(f.id);
    setReviewed((prev) => {
      const next = new Set(prev);
      if (checked) next.delete(f.id);
      else next.add(f.id);
      return next;
    });
    setToast({
      message: checked ? 'Finding reopened.' : 'Finding marked reviewed in this snapshot.',
    });
  };
  function apply(aps: AccessPoint[], name: string) {
    setSnapshot((prev) => ({
      kind: 'import',
      networks: aps,
      name,
      revision: (prev?.revision ?? 0) + 1,
    }));
    setReviewed(new Set());
    setDialog(null);
    if (view !== 'overview') {
      setView('overview');
      location.hash = 'overview';
    }
    setToast({
      message: `Snapshot applied · ${aps.length} access point${aps.length === 1 ? '' : 's'} loaded locally.`,
    });
  }
  function exportReport() {
    if (view === 'live') {
      downloadReport(
        linkReport(session.readings, session.comparison, session.device),
        'whittycap-link-report.json',
      );
      setToast({ message: 'Link measurements exported without addresses or network names.' });
      return;
    }
    if (!snapshot) return;
    downloadReport(makeReport(snapshot, reviewed));
    setToast({ message: 'Redacted report exported without network names or addresses.' });
  }
  return (
    <div className="app-shell">
      <a
        className="skip-link"
        href="#main-content"
        onClick={(e) => {
          e.preventDefault();
          main.current?.focus();
        }}
      >
        Skip to content
      </a>
      <header className="topbar">
        <div className="topbar-inner">
          <a href="#live" className="brand-link" aria-label="Whittycap live connection">
            <Brand />
          </a>
          <nav className="nav" aria-label="Workspace navigation">
            {(Object.keys(views) as View[]).map((v) => {
              const { icon: Icon, label } = views[v];
              return (
                <a
                  href={`#${v}`}
                  key={v}
                  className={view === v ? 'active' : ''}
                  aria-current={view === v ? 'page' : undefined}
                >
                  <Icon size={16} strokeWidth={1.8} />
                  {label}
                  {v === 'findings' && snapshot && <span className="nav-count">{open.length}</span>}
                </a>
              );
            })}
          </nav>
          <div className="topbar-tools">
            <span className="local-indicator">
              <i />
              Local session
            </span>
            <span className="top-divider" />
            <button
              className="help-button"
              aria-label="Open workspace guide"
              title="Workspace guide"
              onClick={() => setDialog('guide')}
            >
              <CircleHelp size={19} />
            </button>
          </div>
        </div>
      </header>
      <main className="workspace" id="main-content" tabIndex={-1} ref={main}>
        <header className="page-header">
          <div className="heading-copy">
            <div className="workspace-trail">
              <span className="trail-mark" />
              SIGNAL CONSOLE <b>/</b>{' '}
              <span className="source-name">
                {view === 'live' ? 'Browser session' : (snapshot?.name ?? 'No snapshot')}
              </span>
            </div>
            <h1>{views[view].title}</h1>
            <p>
              {view === 'live' && !session.http
                ? 'Live browser-reported connectivity. The hosted view also measures the path to Whittycap.'
                : views[view].subtitle}
            </p>
          </div>
          <div className="page-actions">
            {view === 'live' ? (
              <>
                <button className="btn" onClick={exportReport}>
                  <ArrowDownToLine size={16} /> Export session
                </button>
                <button
                  className="btn primary"
                  disabled={!session.eligible || session.busy}
                  onClick={() => void session.check('manual')}
                >
                  <ScanLine size={17} /> {session.busy ? 'Checking…' : 'Check now'}
                </button>
              </>
            ) : (
              <>
                <button className="btn" onClick={() => setDialog('import')}>
                  <Upload size={16} />
                  Import snapshot
                </button>
                {snapshot && (
                  <button className="btn primary" onClick={exportReport}>
                    <ArrowDownToLine size={16} /> Export report
                  </button>
                )}
              </>
            )}
          </div>
        </header>
        {view === 'live' ? (
          <LiveView session={session} openImport={() => setDialog('import')} />
        ) : !snapshot ? (
          <section className="empty-inventory">
            <Radar size={30} />
            <h2>No wireless inventory loaded</h2>
            <p>
              This view only shows records you import. For live measurements without a radio or a
              snapshot, use the browser connection test.
            </p>
            <a href="#live" className="btn primary">
              Open live connection <ArrowRight size={15} />
            </a>
          </section>
        ) : (
          <>
            <Metrics aps={snapshot.networks} open={open} />
            {view === 'overview' ? (
              <>
                <div className="monitor-grid">
                  <SignalField
                    key={`${snapshot.kind}-${snapshot.revision}`}
                    snapshot={snapshot}
                    findings={findings}
                    inspect={inspect}
                  />
                  <PriorityPanel open={open} inspect={inspect} />
                </div>
                <Inventory
                  key={`overview-${snapshot.revision}`}
                  compact
                  aps={snapshot.networks}
                  findings={findings}
                  inspect={inspect}
                />
              </>
            ) : view === 'networks' ? (
              <Inventory
                key={`inventory-${snapshot.revision}`}
                aps={snapshot.networks}
                findings={findings}
                inspect={inspect}
              />
            ) : (
              <FindingsView
                key={snapshot.revision}
                findings={findings}
                reviewed={reviewed}
                toggle={toggle}
                inspect={inspect}
              />
            )}
          </>
        )}
        <footer className="app-footer">
          <span>
            <Activity size={14} /> WHITTYCAP <b>/</b> SIGNAL CONSOLE
          </span>
          {session.http && (
            <a className="text-link" href="/judges.html" target="_blank" rel="noopener noreferrer">
              <ClipboardList size={14} /> Judge checklist
            </a>
          )}
          <span>
            <HardDrive size={13} /> Snapshot data stays in this tab
          </span>
        </footer>
      </main>
      {dialog === 'import' && <ImportDialog close={close} apply={apply} />}
      {dialog === 'guide' && <GuideDialog close={close} openImport={() => setDialog('import')} />}
      {dialog && typeof dialog === 'object' && (
        <DetailDialog
          ap={dialog.ap}
          findings={findings}
          reviewed={reviewed}
          toggle={toggle}
          close={close}
        />
      )}
      <div className="toast-region" role="status" aria-live="polite" aria-atomic="true">
        {toast && (
          <div className="toast">
            <Check size={16} />
            <span>{toast.message}</span>
            <button aria-label="Dismiss notification" onClick={() => setToast(null)}>
              <X size={14} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
