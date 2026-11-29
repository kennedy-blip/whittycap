# Whittycap · Signal Console

A browser-only connection monitor and wireless inventory reviewer. The landing page measures the **real HTTP path from the current browser to this instance of Whittycap**. No lab networks, signal values, or readings are generated at startup. Overview, Networks, and Findings stay empty until you import a snapshot.

**Judges:** [Start with the checklist](https://whittycap-console.vercel.app/judges.html) or [open the live console](https://whittycap-console.vercel.app/). No account is needed. The checklist also identifies the unchanged native revision for separate source review.

## Run the contest build

Requires Node.js **22.18+** and npm. From the repository root:

```sh
npm ci
npm test
npm run build
npm run preview
```

The preview serves the built `dist/` directory on port **4173**. In Arena, open the **Whittycap console** live preview. For development with hot reload, use `npm run dev` instead; don't publish the development server.

## Use it on a real connection

1. **Live** (`/` or `/#live`) requests the app’s own `/link-check.txt`. **Verified** means a `200 text/plain` reply matched the shipped 18-byte marker exactly. See elapsed time, time to headers, body check time, the median of verified checks, response headers, and a timestamped history. These are application-level timings, not ICMP, Internet-wide uptime, or radio measurements.
2. **Check now** takes one reading. Automatic checks run every 10 seconds while Live is visible. Pause/resume, switch views, or open a dialog to control collection. One request at a time, five-second deadline, latest 60 completed checks kept. Redirects are not followed; error statuses, different content, timeouts, and network failures have separate outcomes. A canceled check is not counted as a network failure.
3. **Sign-in comparison:** open the page before joining your team’s hotspot if sign-in may block loading it. Record **Before sign-in**, use the network’s usual sign-in, then record **After sign-in** in the same tab. Retaking the baseline clears the second observation. The two observations establish whether _this app_ was reachable, not whether a portal caused a change. If the page itself never loads, it cannot perform a browser-side check.
4. **Browser observations** shows the actual online/offline hint and, where the browser supports it, rounded connection estimates. A `4G` effective class does **not** identify a cellular connection. Unreported fields remain unavailable. The last eight device events are retained. **Export session** downloads link observations and the comparison; no IPs, SSIDs, filenames, credentials, or hostnames are included.
5. **Wireless inventory** is separate. Import a snapshot you are authorized to review. Inspect points on the relative-signal plot, search/filter/sort the inventory, mark findings reviewed, and export a redacted field report. The browser does not read a Wi-Fi adapter, discover clients, or change a network. The downloadable sample JSON is explicitly fictional and is never loaded automatically.

Measurements, inventory, and review marks live only in tab memory. Reloading clears them. No database, account, analytics, or third-party asset service is required. The hosting provider may see ordinary page and fixed marker requests; file contents are never uploaded.

**If the Arena gateway is unavailable:** `npm run preview:file` creates `build/Whittycap-preview.html`. Download and open that file in a browser. The portable edition shows real device-reported events and supports local import/export. It disables HTTP checks and sign-in comparisons because it has no hosted measurement endpoint. Its content policy forbids all network connections. Running the full site on loopback instead only measures a path on that machine, not Internet access.

## Input contract

Accepted: one cached network (the shape of the original `store/networks/*.json`), an array of networks, or an object with a `networks` array. An envelope with `success: false` is rejected. Select multiple JSON cache files together to combine them. Client/device captures and binary packet data are not supported; do not include passwords or other secrets.

```json
{
  "networks": [
    {
      "ssid": "Team-Staff",
      "bssid": "02:00:00:00:01:01",
      "channel": 36,
      "band": "5 GHz",
      "rssi": -48,
      "security": "WPA3 Personal"
    }
  ]
}
```

| Field      | Rules                                                                                                                                                                                                                                                     |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ssid`     | Required UTF-8 name, ≤32 bytes. Empty means hidden. Control and directional override characters are rejected.                                                                                                                                             |
| `bssid`    | Required, six colon-separated hex octets, unique per snapshot (case-insensitive).                                                                                                                                                                         |
| `channel`  | Required integer 1–233. A band-specific range is checked when supplied; this is not a regulatory channel validator.                                                                                                                                       |
| `band`     | Optional `2.4 GHz`, `5 GHz`, or `6 GHz` (spaces optional). Without a band, legacy channels 1–14 are treated as 2.4 GHz and 32–177 as 5 GHz; others are unknown. Always specify the band for 6 GHz.                                                        |
| `rssi`     | Optional integer −127…0 dBm. Missing, null, or zero means **not measured** and is excluded from the average and plot.                                                                                                                                     |
| `security` | Optional label, ≤80 characters. Recognized WPA2/WPA3 modes count as modern; open, legacy modes/TKIP, Enhanced Open, and unrecognized/missing values get distinct review rules. RSSI below −75 dBm triggers a coverage finding, not an encryption finding. |

Maximum **256 KiB** and **256 access points** across the entire selection; empty inventories and duplicate records are rejected. Import validates the whole file before replacing anything. Unknown fields are ignored, not stored. The [sample fixture](web/public/sample.json) contains fictional identifiers. The redacted report is a separate output format, not a restorable backup.

## Tests and deployment

```sh
npm test                            # parser, rule, request-contract and privacy tests
npm run build                       # type-check app/tests, then produce a static site
npx playwright install chromium     # install a test browser once
npm run test:e2e                    # Chromium tests against the production build
```

On Linux CI, use `npx playwright install --with-deps chromium`. For an already-installed compatible Chromium, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` instead. The browser suite starts a preview if one isn't running. [CI](.github/workflows/web.yml) runs these checks without cloud credentials.

**Production is a web-only static build.** Deploy the tested web revision, not the native CLI. Use the repository root, Vite preset, Node 22.x (22.18+), `npm ci`, `npm run build`, and output `dist`. Do not select `src/` or publish the repository root as the output. `vercel.json` sets the build and production response headers. No Supabase project or secrets are required. The judge checklist is served at `/judges.html` and linked from the console. See [the contest handoff](docs/contest.md) for verification steps.

## Separation from the original project

`web/` contains the dashboard. `src/` contains the pre-existing macOS Go/Swift CLI; its native operations require local hardware and privileges and are **not part of the web build, public routes, or web tests**. The original root shell scripts are for that legacy CLI, not for the dashboard. No command bridge, capture, association, credential testing, or address-changing functionality is exposed by the console.
