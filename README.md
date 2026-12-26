# TabQuota

A lightweight, dependency-free Chrome extension that enforces a configurable tab limit using least-recently-used (LRU) eviction. All settings and history stay local; no network requests or telemetry.

## Install

1. Download `TabQuota-1.0.0.zip` from the [latest release](https://github.com/barraka007-coder/TabQuota/releases/latest).
2. Extract the archive to a permanent directory.
3. Open `chrome://extensions` in Chrome 121 or newer.
4. Enable **Developer mode**, click **Load unpacked**, and select the extracted `extension` folder (the one containing `manifest.json`).
5. Pin TabQuota from the extensions menu and open the popup to configure it.

**Warning:** TabQuota starts enforcing a global limit of 20 tabs immediately after installation. Save important tabs and unsaved work first. A separate test profile is recommended.

## Features

- Configurable limit of 1–999 tabs, applied per profile or separately to each normal window.
- Least-recently-used eviction based on last access, not tab creation time.
- Always protects the active tab in every window; optionally protects pinned and audible tabs.
- Domain allowlist includes subdomains. Protection takes precedence over the limit.
- Pause enforcement for 30 minutes or disable it completely.
- Local history of up to 100 automatically closed tabs, with URL restoration.
- English and Czech interface.

## Privacy and limitations

TabQuota uses only the Chrome `tabs`, `storage` and `alarms` permissions. It has no host permissions, content scripts, external services or telemetry. History may contain sensitive URLs and titles; it can be cleared at any time.

Restoring a tab reopens its URL, not unsaved forms, navigation history, scroll position or application state. Restoring may evict another tab; pause before restoring multiple tabs. The extension cannot detect unsaved work or downloads. Unsupported or unknown URLs are protected. Incognito mode is disabled. Browser event races mean enforcement is best-effort, not instantaneous. The limit is not shared across profiles. History is not a backup.

## Development and testing

The extension uses Chrome Manifest V3 and plain JavaScript modules.

- `extension/`: installable extension, popup, icons and locales.
- `tests/`: Node.js unit tests and mocked Chrome API integration tests.

Run the existing test suite with Node.js 20+:

```sh
node --test tests/*.test.mjs
```

The 19 automated tests pass locally. Integration tests use a mocked Chrome API; they do not replace a real-browser end-to-end installation test.

## License

[MIT](LICENSE)

[Original Czech and English installation documentation](README.cs.md)
