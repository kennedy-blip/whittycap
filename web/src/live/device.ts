// Network Information is optional. Its coarse performance class is NOT the radio type.
export type NetworkHints = EventTarget & {
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
};
export type DeviceSource = 'opened' | 'online' | 'offline' | 'change';
export type DeviceReading = {
  at: number;
  source: DeviceSource;
  online: boolean;
  effectiveClass: string | null;
  estimatedRttMs: number | null;
  estimatedDownlinkMbps: number | null;
};
export function observeDevice(
  source: DeviceSource,
  online: boolean,
  hints?: Pick<NetworkHints, 'effectiveType' | 'downlink' | 'rtt'>,
): DeviceReading {
  const number = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
  const type = hints?.effectiveType;
  return {
    at: Date.now(),
    source,
    online,
    effectiveClass: type && ['slow-2g', '2g', '3g', '4g'].includes(type) ? type : null,
    estimatedRttMs: number(hints?.rtt),
    estimatedDownlinkMbps: number(hints?.downlink),
  };
}
