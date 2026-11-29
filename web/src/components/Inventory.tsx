import { useState } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ListFilter,
  RadioTower,
  Search,
  Wifi,
  X,
} from 'lucide-react';
import { apName, posture } from '../model.ts';
import type { AccessPoint, Finding } from '../model.ts';
import { bandOptions, EmptyState, SecurityTag, SelectBox, SignalBars } from './UI.tsx';

export function Inventory({
  aps,
  findings,
  inspect,
  compact = false,
}: {
  aps: AccessPoint[];
  findings: Finding[];
  inspect: (n: AccessPoint) => void;
  compact?: boolean;
}) {
  const [query, setQuery] = useState(''),
    [band, setBand] = useState('all'),
    [policy, setPolicy] = useState('all');
  const [order, setOrder] = useState('record'),
    [page, setPage] = useState(0);
  const q = query.trim().toLowerCase();
  const rows = aps.filter(
    (ap) =>
      (band === 'all' || ap.band === band) &&
      (policy === 'all' || posture(ap) === policy) &&
      [apName(ap), ap.bssid, ap.id].some((s) => s.toLowerCase().includes(q)),
  );
  if (order === 'signal') rows.sort((a, b) => (b.rssi ?? -Infinity) - (a.rssi ?? -Infinity));
  if (order === 'name') rows.sort((a, b) => apName(a).localeCompare(apName(b)));
  if (order === 'channel') rows.sort((a, b) => a.channel - b.channel);
  const length = compact ? 5 : 10;
  const currentPage = Math.min(page, Math.max(0, Math.ceil(rows.length / length) - 1));
  const start = currentPage * length,
    visible = rows.slice(start, start + length);
  const flagged = new Set(findings.map((f) => f.ap.id));
  const reset = () => {
    setQuery('');
    setBand('all');
    setPolicy('all');
    setOrder('record');
    setPage(0);
  };
  const search = (
    <label className="search-box">
      <Search size={14} />
      <input
        type="search"
        aria-label="Search networks"
        placeholder="Search networks…"
        maxLength={80}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setPage(0);
        }}
      />
      {query && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            setQuery('');
            setPage(0);
          }}
        >
          <X size={12} />
        </button>
      )}
    </label>
  );
  return (
    <section className="panel inventory" aria-label="Network inventory">
      <div className="panel-head">
        <div className="panel-title">
          <RadioTower size={18} className="lime" />
          <h2>Network inventory</h2>
          <span className="mini-count">{aps.length}</span>
        </div>
        {compact ? (
          <div className="inline-search">{search}</div>
        ) : (
          <span className="small-index">REGISTER / 02</span>
        )}
      </div>
      {!compact && (
        <div className="list-toolbar inv-tools">
          {search}
          <SelectBox
            label="Inventory band"
            value={band}
            change={(v) => {
              setBand(v);
              setPage(0);
            }}
            options={bandOptions(aps.map((n) => n.band))}
          />
          <SelectBox
            label="Encryption filter"
            icon={<ListFilter size={14} />}
            value={policy}
            change={(v) => {
              setPolicy(v);
              setPage(0);
            }}
            options={[
              ['all', 'All encryption'],
              ['modern', 'Modern'],
              ['review', 'Needs review'],
              ['unknown', 'Unknown'],
            ]}
          />
          <SelectBox
            label="Sort networks"
            icon={<ArrowUpDown size={14} />}
            value={order}
            change={(v) => {
              setOrder(v);
              setPage(0);
            }}
            options={[
              ['record', 'Record order'],
              ['signal', 'Strongest signal'],
              ['name', 'Name: A–Z'],
              ['channel', 'Channel'],
            ]}
          />
        </div>
      )}
      {visible.length ? (
        <div
          className="table-scroll"
          tabIndex={0}
          role="region"
          aria-label="Scrollable network records"
        >
          <table>
            <thead>
              <tr>
                <th scope="col">Access point</th>
                <th scope="col">Band</th>
                <th scope="col">Channel</th>
                <th scope="col">Security</th>
                <th scope="col">Signal</th>
                <th scope="col">Posture</th>
                <th scope="col">
                  <span className="sr-only">Inspect</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((ap) => (
                <tr key={ap.id} onClick={() => inspect(ap)}>
                  <td>
                    <button className="network-cell" type="button">
                      <span className={`wifi-tile ${flagged.has(ap.id) ? 'flagged' : ''}`}>
                        <Wifi size={17} />
                      </span>
                      <span>
                        <strong>{apName(ap)}</strong>
                        <small>{ap.bssid}</small>
                        <span className="sr-only"> — open details</span>
                      </span>
                    </button>
                  </td>
                  <td>
                    <span className="band-chip">{ap.band}</span>
                  </td>
                  <td className="mono">{ap.channel.toString().padStart(2, '0')}</td>
                  <td>
                    <SecurityTag value={ap.security} />
                  </td>
                  <td>
                    <span className="signal-cell">
                      <SignalBars value={ap.rssi} />
                      <span>{ap.rssi === null ? '—' : `−${Math.abs(ap.rssi)}`}</span>
                      {ap.rssi !== null && <small>dBm</small>}
                    </span>
                  </td>
                  <td>
                    <span className={`posture-chip ${flagged.has(ap.id) ? 'flagged' : ''}`}>
                      <i />
                      {flagged.has(ap.id) ? 'Flagged' : 'No finding'}
                    </span>
                  </td>
                  <td>
                    <ChevronRight size={14} className="row-arrow" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState title="No matching access points">
          Try a different name, BSSID, or filter.{' '}
          <button className="text-action" onClick={reset}>
            Clear filters
          </button>
        </EmptyState>
      )}
      <div className="inventory-foot">
        <span>
          {rows.length
            ? `Showing ${start + 1}–${start + visible.length} of ${rows.length}`
            : '0 matches'}
          {rows.length > 0 ? ' access points' : ''}
        </span>
        {compact ? (
          <a href="#networks" className="text-link">
            Full inventory <ArrowRight size={14} />
          </a>
        ) : (
          <div className="page-controls">
            <button
              className="icon-button"
              aria-label="Previous page"
              disabled={currentPage === 0}
              onClick={() => setPage(currentPage - 1)}
            >
              <ChevronLeft size={15} />
            </button>
            <span>
              {currentPage + 1} / {Math.max(1, Math.ceil(rows.length / length))}
            </span>
            <button
              className="icon-button"
              aria-label="Next page"
              disabled={start + length >= rows.length}
              onClick={() => setPage(currentPage + 1)}
            >
              <ChevronRight size={15} />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
