import { parseSnapshot } from '../../web/src/model.ts';
import type { Snapshot } from '../../web/src/model.ts';

// Fictional, locally administered identifiers. No data here is a real observation.
const rows = [
  ['Atlas-Core', '5 GHz', 36, 'WPA3', -42],
  ['Studio-5G', '5 GHz', 44, 'WPA2', -49],
  ['Atrium-Guest', '2.4 GHz', 6, 'Open', -56],
  ['Fieldwork-6E', '6 GHz', 37, 'WPA3', -47],
  ['Lab-Devices', '2.4 GHz', 11, 'WPA', -66],
  ['North-Relay', '5 GHz', 149, 'WPA2', -81],
  ['Atlas-Staff', '5 GHz', 40, 'WPA3', -54],
  ['Workshop', '2.4 GHz', 1, 'WPA2', -63],
  ['Studio-East', '5 GHz', 48, 'WPA2', -61],
  ['Media-Lab', '6 GHz', 53, 'WPA3', -70],
  ['Sensor-Hub', '2.4 GHz', 6, 'WPA2', -69],
  ['Annex-5G', '5 GHz', 153, 'WPA2', -73],
] as const;

export function demoSnapshot(revision = 1): Snapshot {
  const networks = rows.map(([ssid, band, channel, security, base], i) => ({
    ssid,
    bssid: `02:ac:00:00:00:${(i + 1).toString(16).padStart(2, '0')}`,
    band,
    channel,
    security,
    rssi: base + (revision === 1 ? 0 : Math.round(2 * Math.sin(revision + i))),
  }));
  return {
    kind: 'import',
    name: 'Atlas lab',
    revision,
    networks: parseSnapshot(JSON.stringify(networks)),
  };
}
