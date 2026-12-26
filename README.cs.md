# TabQuota 1.0.0

A local Chrome Manifest V3 extension that enforces a configurable tab limit using
least-recently-used (LRU) eviction. No dependencies, network requests or telemetry.

## Instalace (CZ)

1. Rozbalte celý ZIP do trvalé složky (např. `C:\Extensions\TabQuota`).
2. V Chrome otevřete `chrome://extensions`.
3. Zapněte **Režim pro vývojáře** (vpravo nahoře).
4. Klikněte na **Načíst rozbalené** a vyberte podsložku **extension**,
   ve které se nachází soubor `manifest.json`.
5. Připněte TabQuota přes nabídku rozšíření (ikona puzzle) a otevřete jeho nastavení.

**Pozor:** po instalaci je ochrana aktivní a limit je 20 karet v celém profilu.
Pokud již máte více karet, rozšíření začne nechráněné neaktivní karty zavírat.
Před instalací si případné důležité karty nebo rozpracovanou práci uložte.
Pro první vyzkoušení doporučujeme samostatný testovací profil Chrome.

### Použití

- Limit je 1–999 karet. Globální režim počítá normální okna aktuálního profilu.
  Režim „Každé okno“ uplatňuje limit samostatně.
- LRU podle poslední aktivace/použití, nikoli doby otevření.
- Aktivní karta každého okna je vždy chráněná; volitelně také připnuté karty
  a karty, které právě přehrávají zvuk.
- Chráněná doména zahrnuje i její subdomény. Například `example.com` chrání
  `www.example.com`, ale nikoli `notexample.com`.
- Domény, nastavení limitu a jazyka se projeví po uložení.
- Pauza na 30 minut se sama ukončí; úplné vypnutí je samostatný přepínač.
- Pokud nelze splnit limit bez zavření chráněných karet, limit se překročí.
  Číslo v odznaku ikony označuje přebytek, „II“ pozastavení/vypnutí.
- Historie obsahuje až 100 automaticky zavřených karet (nikoli ručně zavřené).
  Obnovení znovu otevře URL, pokud možno v původním okně a na původní pozici.
  Obnovení může způsobit zavření jiné karty. Před obnovováním více karet použijte pauzu.
- Nastavení i historie jsou lokální; historie může obsahovat citlivé URL a názvy stránek.
  Lze ji kdykoli vymazat.

### Omezení

Vyžaduje Chrome 121+; anonymní režim je v manifestu zakázaný.
Neobnovuje rozpracované formuláře, scroll, historii navigace ani stav aplikace;
nedetekuje neuložené formuláře nebo probíhající stahování. Karty s nepodporovanými
či neznámými URL z bezpečnostních důvodů nezavírá. Chrome může odmítnout otevření
některých interních adres i při obnově. Automatické zavírání probíhá po krátké
prodlevě a periodická kontrola běží přibližně jednou za minutu, nikoli v tvrdém
reálném čase. Při souběhu událostí Chrome nelze zaručit atomické ověření aktivity
a zavření. Limit nesdílí více profilů Chrome. Historie není záloha.

## Installation (EN)

Unzip to a permanent directory. Open `chrome://extensions`, enable Developer
mode, click **Load unpacked**, and select the **extension** subdirectory.
Pin TabQuota using the extensions menu. Chrome 121+ is required.

**Important:** cleaning is enabled immediately with a default global cap of 20.
Save important or unsaved work before installation, or use a test profile.

Configure a global or per-window limit, optional pinned/audible protection and
protected domains. Active tabs in every window are always protected. Domain
rules include subdomains. Protection takes precedence over the limit. The icon
badge shows excess tabs, or II while disabled/paused. Pause for 30 minutes or
disable completely. The last 100 automatic closures are kept locally; restoring
reopens the URL (not page state, form data, scroll position or navigation history)
and may evict another tab. Unsupported URLs are protected. Incognito is disabled.
TabQuota does not detect unsaved work or downloads. Chrome may reject reopening
some internal URLs. The service worker debounces events and uses a periodic alarm
for recovery. There is no cross-profile tracking or telemetry.

## Source and tests

- `extension/manifest.json`: permissions and extension registration.
- `extension/core.mjs`: pure settings, hostname protection and LRU selection.
- `extension/worker.mjs`: serialized event handling, storage, enforcement, restoration.
- `extension/popup.*`: localized popup.
- `tests/`: Node.js unit and mocked Chrome API integration tests.

Run with Node.js 20+ from this directory:

```sh
node --test tests/*.test.mjs
```

All 19 automated tests passed in the build environment. The integration tests
use a mocked Chrome API; no actual Chrome instance was available for an end-to-end
installation test. Test the unpacked extension in a separate Chrome profile first.

## Permissions

- tabs: read URL/title/last access, enumerate, close and reopen cards.
- storage: persist settings and history; session activity tracking.
- alarms: periodic safety checks and recovery after worker suspension.

No host permissions, content scripts, downloads permission or external services.
