import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCheck,
  CircleAlert,
  Download,
  FileJson,
  FolderOpen,
  HardDrive,
  LockKeyhole,
  Radar,
  Activity,
  ShieldCheck,
  Upload,
  Wifi,
} from 'lucide-react';
import { apName, MAX_BYTES, MAX_NETWORKS, parseSnapshots } from '../model.ts';
import type { AccessPoint, Finding } from '../model.ts';
import { FindingIcon } from './Findings.tsx';
import { Modal, SecurityTag, SeverityTag, SignalBars } from './UI.tsx';

export function ImportDialog({
  close,
  apply,
}: {
  close: () => void;
  apply: (aps: AccessPoint[], name: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null),
    generation = useRef(0);
  const [pending, setPending] = useState<{ networks: AccessPoint[]; name: string } | null>(null);
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [over, setOver] = useState(false);
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );
  async function choose(files: FileList | null) {
    if (!files?.length) return;
    const token = ++generation.current;
    setPending(null);
    setError('');
    setBusy(true);
    try {
      if (files.length > MAX_NETWORKS) throw new Error('Select no more than 256 JSON files.');
      const selected = Array.from(files);
      if (selected.reduce((sum, f) => sum + f.size, 0) > MAX_BYTES)
        throw new Error('The selection exceeds the 256 KiB limit.');
      const contents = await Promise.all(selected.map((f) => f.text()));
      if (token !== generation.current) return;
      const networks = parseSnapshots(contents);
      const name =
        selected.length === 1
          ? selected[0].name
              .slice(0, 80)
              .replace(
                /[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu,
                '',
              )
          : `${selected.length} local files`;
      setPending({ networks, name: name || 'Local snapshot' });
    } catch (e) {
      if (token === generation.current)
        setError(e instanceof Error ? e.message : 'The file could not be read.');
    } finally {
      if (token === generation.current) setBusy(false);
    }
  }
  return (
    <Modal eyebrow="LOCAL INGEST / JSON" title="Import snapshot" close={close}>
      <p className="dialog-intro">
        Inspect a wireless inventory you’re authorized to review. Selected files are read in this
        tab, not uploaded.
      </p>
      <input
        type="file"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-label="Snapshot JSON files"
        accept=".json,application/json"
        ref={input}
        onChange={(e) => {
          void choose(e.target.files);
          e.target.value = '';
        }}
      />
      <button
        className={`dropzone ${over ? 'over' : ''} ${pending ? 'ready' : ''}`}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void choose(e.dataTransfer.files);
        }}
      >
        <span className="drop-icon">{pending ? <FileJson size={25} /> : <Upload size={25} />}</span>
        <strong>
          {busy ? 'Checking snapshot…' : pending ? pending.name : 'Choose JSON files'}
        </strong>
        <span>
          {pending
            ? `${pending.networks.length} valid access point${pending.networks.length === 1 ? '' : 's'} · click to replace`
            : 'or drop them here · up to 256 KiB / 256 networks total'}
        </span>
      </button>
      {error && (
        <div className="form-error" role="alert">
          <CircleAlert size={16} />
          <span>{error} Your current snapshot is unchanged.</span>
        </div>
      )}
      <div className="format-info">
        <FileJson size={17} />
        <div>
          <strong>Supported formats</strong>
          <p>
            A single cached network, an array of networks, or a scan object containing a{' '}
            <code>networks</code> array. Select multiple cache files to combine them. Each record
            needs <code>ssid</code>, <code>bssid</code>, and <code>channel</code>.
          </p>
          <a className="text-link" href="/sample.json" download="whittycap-sample.json">
            <Download size={13} /> Download sample JSON
          </a>
        </div>
      </div>
      <p className="fine-print">
        <LockKeyhole size={13} /> Applying a snapshot replaces the current data and its review
        marks.
      </p>
      <div className="modal-actions">
        <button className="btn" onClick={close}>
          Cancel
        </button>
        <button
          className="btn primary"
          disabled={!pending || busy}
          onClick={() => pending && apply(pending.networks, pending.name)}
        >
          Apply snapshot <ArrowRight size={15} />
        </button>
      </div>
    </Modal>
  );
}
export function DetailDialog({
  ap,
  findings,
  reviewed,
  toggle,
  close,
}: {
  ap: AccessPoint;
  findings: Finding[];
  reviewed: ReadonlySet<string>;
  toggle: (f: Finding) => void;
  close: () => void;
}) {
  const localFindings = findings.filter((f) => f.ap.id === ap.id);
  return (
    <Modal eyebrow={`ACCESS POINT / ${ap.id}`} title={apName(ap)} close={close}>
      <div className="detail-identity">
        <Wifi size={14} />
        <code>{ap.bssid}</code>
        <span>Access point identifier</span>
      </div>
      <dl className="detail-grid">
        <div>
          <dt>Radio band</dt>
          <dd>{ap.band}</dd>
        </div>
        <div>
          <dt>Channel</dt>
          <dd>{ap.channel}</dd>
        </div>
        <div>
          <dt>Security mode</dt>
          <dd>
            <SecurityTag value={ap.security} />
          </dd>
        </div>
        <div>
          <dt>Signal</dt>
          <dd>
            <SignalBars value={ap.rssi} /> {ap.rssi === null ? 'Not reported' : `${ap.rssi} dBm`}
          </dd>
        </div>
      </dl>
      <h3 className="detail-section">
        Configuration findings <span className="mini-count">{localFindings.length}</span>
      </h3>
      {localFindings.length === 0 ? (
        <div className="clear-note">
          <ShieldCheck size={19} />
          <div>
            <strong>No rule matched</strong>
            <p>This is a snapshot check, not a guarantee of network security.</p>
          </div>
        </div>
      ) : (
        localFindings.map((f) => (
          <div className="detail-finding" key={f.id}>
            <div className="finding-title">
              <FindingIcon finding={f} />
              <h3>{f.title}</h3>
              <SeverityTag value={f.severity} />
            </div>
            <p>{f.advice}</p>
            <button
              className={`btn small-btn ${reviewed.has(f.id) ? 'reviewed-btn' : ''}`}
              onClick={() => toggle(f)}
            >
              {reviewed.has(f.id) ? <CheckCheck size={14} /> : <Check size={14} />}{' '}
              {reviewed.has(f.id) ? 'Reviewed · reopen' : 'Mark reviewed'}
            </button>
          </div>
        ))
      )}
      <p className="fine-print">
        <HardDrive size={14} /> Identifiers are excluded from exported reports. Reviews are local
        notes.
      </p>
    </Modal>
  );
}
export function GuideDialog({ close, openImport }: { close: () => void; openImport: () => void }) {
  return (
    <Modal eyebrow="FIELD MANUAL / 01" title="Workspace guide" close={close}>
      <p className="dialog-intro">
        Live connection checks only this app. Wireless inventory is a separate, local file import.
        No account or radio access is required.
      </p>
      <div className="guide-step">
        <Activity />
        <div>
          <h3>Measure a real connection</h3>
          <p>
            Live requests a fixed marker from this app every ten seconds. No cookies or target URLs
            are sent. Checks pause when you leave the view or hide the tab. Record a baseline, sign
            in normally if needed, then compare. A failed check alone does not identify a portal.
          </p>
        </div>
      </div>
      <div className="guide-step">
        <Radar />
        <div>
          <h3>Read the signal field</h3>
          <p>
            Inner rings indicate stronger reported signal. Angles are for layout, not location.
            Amber diamonds have findings. Select any point for its details. Up to 32 measured access
            points are plotted; the inventory includes them all.
          </p>
        </div>
      </div>
      <div className="guide-step">
        <FolderOpen />
        <div>
          <h3>Use your own inventory</h3>
          <p>
            Import an authorized JSON snapshot. Missing measurements stay unknown. Your imported
            data and review marks are cleared when you reload or replace the snapshot.
          </p>
        </div>
      </div>
      <div className="guide-step">
        <ShieldCheck />
        <div>
          <h3>Review and share</h3>
          <p>
            Inspect configuration and coverage findings, mark them reviewed, then export a JSON
            report from Networks or Findings. Reports use record numbers instead of SSIDs and
            BSSIDs.
          </p>
        </div>
      </div>
      <div className="modal-actions">
        <button className="btn" onClick={close}>
          Got it
        </button>
        <button className="btn primary" onClick={openImport}>
          <Upload size={15} /> Import snapshot
        </button>
      </div>
    </Modal>
  );
}
