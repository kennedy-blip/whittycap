import { useCallback, useEffect, useRef, useState } from 'react';
import { DEADLINE_MS, measure, PERIOD_MS, WINDOW_SIZE } from './probe.ts';
import type { Comparison, Reading, Reason } from './probe.ts';
import { observeDevice } from './device.ts';
import type { DeviceReading, DeviceSource, NetworkHints } from './device.ts';

/** Keep evidence in tab memory across views, but never run checks on an inventory screen. */
export function useLink(active: boolean) {
  const [readings, setReadings] = useState<Reading[]>([]);
  const [comparison, setComparison] = useState<Comparison>({ before: null, after: null });
  const [automatic, setAutomatic] = useState(true),
    [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(() => !document.hidden);
  const hints = (navigator as Navigator & { connection?: NetworkHints }).connection;
  const [device, setDevice] = useState<DeviceReading[]>(() => [
    observeDevice('opened', navigator.onLine, hints),
  ]);
  const online = device[0].online;
  const job = useRef<{ controller: AbortController; reason: Reason } | null>(null),
    seq = useRef(0);
  const http =
    (location.protocol === 'https:' || location.protocol === 'http:') &&
    !document.querySelector('meta[name="whittycap-mode"][content="portable"]');
  const eligible = active && visible && http;
  useEffect(() => {
    const visibility = () => setVisible(!document.hidden);
    const connectivity = (e: Event) => {
      const sample = observeDevice(e.type as DeviceSource, navigator.onLine, hints);
      setDevice((prev) => [sample, ...prev].slice(0, 8));
    };
    hints?.addEventListener('change', connectivity);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('online', connectivity);
    window.addEventListener('offline', connectivity);
    return () => {
      hints?.removeEventListener('change', connectivity);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('online', connectivity);
      window.removeEventListener('offline', connectivity);
    };
  }, [hints]);
  const cancel = useCallback(() => {
    if (!job.current) return;
    const { controller } = job.current;
    job.current = null;
    controller.abort();
    setBusy(false);
  }, []);
  const check = useCallback(
    async (reason: Reason) => {
      if (!eligible || document.hidden || job.current) return;
      const controller = new AbortController();
      job.current = { controller, reason };
      setBusy(true);
      const timer = window.setTimeout(
        () => controller.abort(new DOMException('Check deadline', 'TimeoutError')),
        DEADLINE_MS,
      );
      try {
        const measurement = await measure(controller.signal);
        if (job.current?.controller !== controller) return;
        const sample: Reading = { ...measurement, seq: ++seq.current, reason };
        setReadings((prev) => [...prev, sample].slice(-WINDOW_SIZE));
        if (reason === 'before') setComparison({ before: sample, after: null });
        if (reason === 'after')
          setComparison((prev) => (prev.before ? { ...prev, after: sample } : prev));
      } catch (error) {
        if (!controller.signal.aborted) throw error;
      } finally {
        window.clearTimeout(timer);
        if (job.current?.controller === controller) {
          job.current = null;
          setBusy(false);
        }
      }
    },
    [eligible],
  );
  useEffect(() => {
    return cancel;
  }, [eligible, cancel]);
  useEffect(() => {
    if (!eligible || !online || !automatic) return;
    const tick = () => {
      if (navigator.onLine) void check('automatic');
    };
    const first = window.setTimeout(tick, 0),
      timer = window.setInterval(tick, PERIOD_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      if (job.current?.reason === 'automatic') cancel();
    };
  }, [automatic, online, eligible, check, cancel]);
  return {
    readings,
    comparison,
    busy,
    automatic,
    online,
    http,
    eligible,
    visible,
    check,
    device,
    toggle: () => setAutomatic((v) => !v),
    resetPair: () => setComparison({ before: null, after: null }),
  };
}
export type LinkSession = ReturnType<typeof useLink>;
