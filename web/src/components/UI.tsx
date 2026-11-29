import { useLayoutEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';
import { Check, ChevronDown, CircleHelp, LockKeyhole, SearchX, X } from 'lucide-react';
import type { Band, Severity } from '../model.ts';

export function Brand() {
  return (
    <span className="brand">
      <img src="/mark.svg" width="35" height="35" alt="" />
      <span>Whittycap</span>
    </span>
  );
}
export function SeverityTag({ value }: { value: Severity }) {
  return (
    <span className={`tag severity s-${value.toLowerCase()}`}>
      <i />
      {value}
    </span>
  );
}
export function SecurityTag({ value }: { value: string }) {
  const healthy = ['WPA2', 'WPA3', 'WPA2/3'].includes(value);
  const Icon = healthy ? LockKeyhole : value === 'Unknown' ? CircleHelp : null;
  return (
    <span
      className={`security-tag ${healthy ? 'modern' : value === 'Unknown' ? 'unknown' : 'weak'}`}
    >
      {Icon ? <Icon size={11} /> : <i />}
      {value}
    </span>
  );
}
export function SignalBars({ value }: { value: number | null }) {
  const level = value === null ? 0 : value >= -50 ? 4 : value >= -65 ? 3 : value >= -75 ? 2 : 1;
  return (
    <svg
      className={`signal-bars level-${level}`}
      viewBox="0 0 20 17"
      width="18"
      height="17"
      aria-hidden="true"
    >
      {[0, 1, 2, 3].map((i) => (
        <rect
          key={i}
          x={1 + i * 5}
          y={12 - 3 * i}
          width="3"
          height={3 + 3 * i}
          rx="0.8"
          className={i < level ? 'lit' : 'unlit'}
        />
      ))}
    </svg>
  );
}
export function SelectBox({
  label,
  value,
  options,
  change,
  icon,
  small = false,
}: {
  label: string;
  value: string;
  options: readonly (readonly [string, string])[];
  change: (value: string) => void;
  icon?: ReactNode;
  small?: boolean;
}) {
  return (
    <label className={`select-box ${small ? 'small' : ''}`}>
      {icon}
      <select aria-label={label} value={value} onChange={(e) => change(e.target.value)}>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
      <ChevronDown size={13} aria-hidden="true" />
    </label>
  );
}
export const bandOptions = (bands: Band[]) =>
  [
    ['all', 'All bands'],
    ...['2.4 GHz', '5 GHz', '6 GHz', 'Unknown']
      .filter((b) => bands.includes(b as Band))
      .map((b) => [b, b === 'Unknown' ? 'Unknown band' : b]),
  ] as [string, string][];
export function EmptyState({
  title,
  children,
  success,
}: {
  title: string;
  children: ReactNode;
  success?: boolean;
}) {
  const Icon = success ? Check : SearchX;
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon size={23} />
      </span>
      <strong>{title}</strong>
      <p>{children}</p>
    </div>
  );
}
export function Modal({
  title,
  eyebrow,
  children,
  close,
  wide = false,
}: {
  title: string;
  eyebrow: string;
  children: ReactNode;
  close: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useLayoutEffect(() => {
    const trigger = document.activeElement;
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (
        (trigger instanceof HTMLElement || trigger instanceof SVGElement) &&
        trigger.isConnected
      ) {
        trigger.focus({ preventScroll: true });
      }
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className={`modal ${wide ? 'modal-wide' : ''}`}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="modal-inner">
        <div className="modal-header">
          <div>
            <span className="eyebrow">{eyebrow}</span>
            <h2 id={titleId}>{title}</h2>
          </div>
          <button className="icon-button" aria-label="Close dialog" onClick={close}>
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
