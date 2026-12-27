# Web client

A single static page in [`web/`](../web): plain ES modules, no framework, no
build step, no runtime dependencies. Hosted on GitHub Pages at
https://jaansusi.github.io/flipper-bt-keyboard/.

## Modules

| File | Content |
|---|---|
| [`main.js`](../web/js/main.js) | Page wiring: connection UI, tabs, panels, settings, on-screen keys |
| [`ble.js`](../web/js/ble.js) | Web Bluetooth: choose device, connect, pair, reconnect |
| [`queue.js`](../web/js/queue.js) | Ordered send queue |
| [`report.js`](../web/js/report.js) | Building and validating key reports |
| [`keymap.js`](../web/js/keymap.js) | `KeyboardEvent.code` → HID usage |
| [`live.js`](../web/js/live.js) | Laptop live mode: keyboard state and platform quirks |
| [`textinput.js`](../web/js/textinput.js) | Phone live mode: typing in a text field |
| [`onscreen.js`](../web/js/onscreen.js) | On-screen key definitions and modifier modes |
| [`touchview.js`](../web/js/touchview.js) | Full-screen view: on-screen keyboard, trackpad, special keys popup |
| [`keyboard.js`](../web/js/keyboard.js) | Full-screen keyboard layouts and held-key state |
| [`trackpad.js`](../web/js/trackpad.js) | Trackpad gestures and movement to mouse reports |
| [`mouse.js`](../web/js/mouse.js) | Building and validating mouse reports |
| [`repeat.js`](../web/js/repeat.js) | Pressing a key at an interval |
| [`feedback.js`](../web/js/feedback.js) | Vibration and click sound for on-screen keys |
| [`install.js`](../web/js/install.js) | Installing the page as an app, handing over to Bluefy on iOS |
| [`wakelock.js`](../web/js/wakelock.js) | Keeping the screen on |
| [`compose.js`](../web/js/compose.js) | Compose mode: text to key presses |
| [`layouts.js`](../web/js/layouts.js) | Loading and validating layout tables |
| [`stats.js`](../web/js/stats.js) | Figures for the status strip and the text summary |
| [`constants.js`](../web/js/constants.js) | UUIDs, modifier bits, timing |
| [`sw.js`](../web/sw.js) | Service worker for offline use |

## Page layout

- **Wide windows** (at least 900 × 600 px): two columns that fill the window, input on
  the left, special keys and settings on the right. Each scrolls by itself, so the
  top bar stays visible.
- **Narrower:** one column. From 560 px a key group's heading sits beside its keys,
  below that above them.
- **Touch screens** (`pointer: coarse`): 44 px buttons and 16 px field text, as iOS
  zooms in on fields with smaller text. With a mouse, controls are 26 px high.

The top bar shows figures the page has or measures itself; nothing comes back
from the Flipper apart from write confirmations:

| Figure | Meaning |
|---|---|
| Up | Time since connecting |
| Link | Average time of the last 8 key writes, until confirmed |
| Queue | Reports waiting to be sent |
| Reports | Key and mouse reports written since connecting (a key press takes two) |
| Mouse | Whether the Flipper app has the Mouse Report characteristic |
| Modifiers | Those set to once or held, while there are any |

Below 1100 px only Link and the modifiers are shown, below 700 px neither. The
full-screen view shows the device name and Link in its bar from 700 px.

## Connecting

1. **Connect** (needs a user gesture) calls `navigator.bluetooth.requestDevice`
   filtered on the service UUID, then connects and gets the Key Report
   characteristic, and the Mouse Report characteristic if the Flipper app has
   one (v0.4 and later).
2. It writes one all-zero report. The Flipper has already asked for pairing on
   connect, so the OS shows the PIN prompt; if the write fails because pairing
   is not finished, it retries once after 3 seconds.
3. Once that write succeeds, the page shows "Connected".

On disconnect the queue is emptied, all local key state is reset, modifiers are
turned off, and the button changes to **Reconnect**, which reuses the same
device without the chooser.

If the browser has no Web Bluetooth, the page shows the supported browsers
instead of the Connect button; on iOS it links to Bluefy (see
[Installing](#installing-as-an-app)).

**Stale pairing.** After **Forget paired devices** on the Flipper, sources
still hold their old pairing keys, and connecting fails without asking
for a PIN (on iOS with Bluefy the error has no useful message). Remove the
Flipper in the device's Bluetooth settings (iOS: Settings → Bluetooth → ⓘ next to
the Flipper → Forget This Device), then connect again and enter the new PIN. The
page's connect error says this.

## Send queue

Web Bluetooth allows one GATT operation at a time, so every key and mouse report
goes through one queue ([`queue.js`](../web/js/queue.js)):

- one write with response at a time, awaited;
- when two or more key reports are waiting, the first two share a 16-byte write;
- key reports are never dropped, merged or reordered (merging would lose quick taps);
- mouse movement is added to the last waiting mouse report if it has the same
  buttons, up to the -127..127 limit; the rest goes into new reports. So
  movement piles up while a write is in flight instead of queueing dozens of
  tiny reports, and none is lost. A button change always starts a new report,
  so clicks are never merged;
- key and mouse reports keep their order;
- a failed write is retried once; if it fails again the queue is emptied and an
  all-zero key report (and, if the mouse has been used, an all-zero mouse
  report) is sent;
- a transform runs on every pushed key report: it adds the held modifiers (see below).

## Input modes

### Live keyboard on a laptop

The capture area forwards physical keys ([`live.js`](../web/js/live.js)):

- On `keydown`/`keyup` the page looks up `event.code` in the key map, updates the
  held modifiers and keys (at most 6), and queues the new state.
- Auto-repeat events are ignored; the target repeats held keys itself. IME
  composition and unknown keys are ignored. Handled events have their default
  action prevented, so browser shortcuts do not fire.
- When the capture area loses focus or the tab is hidden, everything is released.
- Platform quirks:

  | Platform | Quirk | Handling |
  |---|---|---|
  | macOS | Chrome reports Caps Lock turning on/off, not press/release | Either event sends a full Caps Lock tap |
  | macOS | No `keyup` for keys released while Cmd is held | Releasing Cmd also releases keys pressed while it was held |
  | Windows | AltGr sends a fake `ControlLeft` right before `AltRight` | Left Ctrl is removed if it went down within 2 ms of AltRight |

- **Fullscreen** (desktop Chrome/Edge) uses the Keyboard Lock API, so Alt+Tab,
  the Windows key and Ctrl+W go to the target too. Hold Esc to leave.

### Live keyboard on a phone

Phone keyboards only open for real text fields and report characters, not
physical keys. On touch devices (`pointer: coarse`) the live tab shows a text
field instead ([`textinput.js`](../web/js/textinput.js)):

- After every change, the field's new value is compared with the old one,
  assuming edits at the end. Removed characters are sent as Backspace, added
  characters are typed with the selected layout. This also handles autocorrect,
  word suggestions and Android's word composition, which edit whole words.
- The field is kept filled with invisible zero-width spaces, so Backspace always
  has something to delete and fires an event. It is reset after each change
  (but not during composition, which would break the keyboard's word editing).
- Enter is caught on `keydown`.
- Characters missing from the layout are skipped. The page says how many, never
  which, as the text may be a password.

### Type text (compose mode)

Type or paste text, then Send ([`compose.js`](../web/js/compose.js)):

1. The text is normalised (Unicode NFC, `\r\n` and `\r` become `\n`).
2. Each character is looked up in the selected layout; missing ones are skipped
   and counted.
3. Each stroke is sent as a press report and a release report. The page waits for
   the queue to drain, then waits the character delay before the next character.
   Above the text box the page shows the number of characters and lines, how many
   are not in the layout, and the time it will take: one write per stroke plus the
   delays. Before the first key write the link speed is unknown, so it says "at least".
4. The page shows progress, then "Sent N characters, skipped M". Stop empties the
   queue and releases everything.

The character delay defaults to 20 ms (16–1000 ms) and is set in Settings. 16 ms
is the minimum that keeps up with the Flipper's 8 ms per report.

The **password field** uses the same path. Its value is cleared before sending
and never stored. "Press Enter after the password" (on by default) appends Enter.

## On-screen keys and modifiers

Key groups ([`onscreen.js`](../web/js/onscreen.js)): Modifiers, Keys, Arrows,
Navigation, Combinations, F1–F12, Repeat a key. The arrows are laid out as on a
keyboard, ↑ above ← ↓ →. Each group is collapsible, and
the page remembers which are open. By default they and Settings are open in windows of
at least 560 × 600 px, and closed on phones. A key button sends its keys, then
releases. Arrow, Backspace, Delete and Page keys repeat while held (first repeat
after 400 ms, then every 50 ms).

Modifier buttons cycle through three modes on each tap:

| Mode | Behaviour |
|---|---|
| Off | — |
| Once | Added to the next key press (on-screen key or a character typed on a phone), then off |
| Held | Pressed on the target immediately and kept pressed until tapped again. The queue adds held modifiers to every report from every mode, including releases. |

Example: tap Alt twice (held), tap Tab as often as needed, tap Alt to release:
Alt+Tab window switching. The Modifiers heading shows the active modifiers even
when the section is collapsed.

Tapping a key or a section heading while the live typing area has focus does
not move focus away (the page cancels `pointerdown`). So the phone keyboard stays
open, and on a laptop held modifiers combine with live typing.

### Repeat a key

Presses one key right away and then every 0.1–3600 seconds (default 1) until
stopped ([`repeat.js`](../web/js/repeat.js)), e.g. Del or F2 to get into the BIOS:
start it, then restart the target. The Flipper drops keys while the target's USB is
off and types again once it is back, so nothing has to be timed.

- Each press is a normal press and release through the send queue. Held modifiers
  apply; once-modifiers are left for the next key you press yourself. As with the
  key buttons, the release also releases keys held at that moment on a keyboard.
- The key and the interval can be changed while it runs, and are remembered.
- It stops on a disconnect or a failed write. If more than a few reports are
  waiting in the queue, a press is skipped instead of piling up.
- The screen is kept on while it runs. Browsers slow down or stop timers in
  hidden pages, so the page has to stay open.
- The page and the full-screen popup each show the controls, with the same state.
  While it runs, the section heading and the **Special** button are marked.

### Button feedback

Settings has two switches, both off by default
([`feedback.js`](../web/js/feedback.js)). They apply to the special keys, the
full-screen keyboard and the mouse buttons.

- **Vibrate:** the Vibration API on Android. iPhones have none, but play a tick
  when a tap toggles an `<input type="checkbox" switch>` (iOS 18 and later). iOS
  26.5 and later ignore scripted toggles, so when a finger lifts from a key, an
  invisible label with a switch is put inside that key for the tap's click to
  land on. So on iPhones the tick comes when the finger lifts, once per tap, and
  not while several fingers are down. Hidden where neither works.
- **Click sound:** a short noise made with Web Audio; no audio file.

Keys that act on touch (repeating keys, the full-screen keyboard, mouse buttons)
give feedback on touch, the others when tapped. Auto-repeat gives none.

## Full-screen keyboard and trackpad

The **Full screen** tab opens a view that covers the whole page
([`touchview.js`](../web/js/touchview.js)), with the browser in fullscreen
where the Fullscreen API exists (Android Chrome; not iOS). It shows the
keyboard, the trackpad, or both; the bar at the top switches between them and
the choice is remembered. With both, the trackpad is above the keyboard, or
beside it on wide landscape screens.

- **Top bar:** a connection dot (green, amber, red), Keyboard / Both /
  Trackpad, **Special** (the special keys popup) and ✕ (exit). When not
  connected, a banner with a Connect/Reconnect button appears under it.
- **Back** closes the view instead of leaving the page: opening it adds a
  history entry.
- The screen is kept on (Screen Wake Lock API, where available).
- Held keys and mouse buttons are released when the view closes, when the
  page is hidden, and when the keyboard or trackpad is hidden.

### Keyboard

Physical keys with US labels ([`keyboard.js`](../web/js/keyboard.js)), sent as
key usages like a laptop keyboard in live mode, so the target applies its own
layout and the labels are only right for a US target layout. On phones the
keyboard has two pages, letters and **123** (digits, symbols, Esc, Del and arrows);
when the keyboard is at least 700 px wide (tablets, landscape) it shows one
full layout with all of them, Win and AltGr. The arrows form an inverted T in both.

- A key goes down when the finger touches it and up when it lifts, so holding
  a key makes the target auto-repeat it. Several fingers can hold several keys
  (at most 6).
- Shift, Ctrl, Alt, Win and AltGr are the same modifiers as on the page (off →
  once → held). While Shift is on, the keys show their shifted labels.
- Once-modifiers stay with the key they were used for until that key is
  released, e.g. Shift (once) + a held = Shift+a until the a is lifted.

### Trackpad

Gestures ([`trackpad.js`](../web/js/trackpad.js)):

| Gesture | Action |
|---|---|
| One finger moves | Move the pointer |
| Tap (at most 250 ms and 10 px) | Left click |
| Tap, then touch again within 300 ms and move | Drag: left button held until the finger lifts. A second tap instead of a move makes a double click. |
| Two-finger tap | Right click |
| Two fingers move | Scroll (vertical only; the USB mouse has no horizontal wheel) |
| Three-finger tap | Middle click |

- Once a second finger has touched, the pointer stays put until all fingers are
  up, so lifting fingers after scrolling does not move it.
- Movement is multiplied by the **Trackpad speed** setting (0.5–5, default 2);
  fractions carry over to the next move. The target's own pointer acceleration
  applies on top. Scrolling sends one wheel step per 20 px of finger travel.
- **Natural scrolling** (on by default): content follows the fingers. Off:
  fingers down scroll down, like a scroll bar.
- **Left / Middle / Right** buttons under the trackpad are held while pressed,
  e.g. hold Left with one finger and move with another to drag.
- With a Flipper app without the Mouse Report characteristic, the trackpad says
  so and sends nothing.

The mouse does not work while the target uses the USB boot protocol, e.g. in a
legacy BIOS (see [bluetooth-protocol.md](bluetooth-protocol.md#where-the-mouse-works)).

### Special keys popup

**Special** opens the same key groups as the page's Special keys card (with
their own open/closed state, open by default) as a sheet at the bottom of the
screen. It stays open while keys are tapped, so several can be pressed in a row.

## Layouts

Layouts are only used for text typed as characters (compose mode, phone typing).
A layout is a JSON file in [`web/layouts/`](../web/layouts):

```json
{
  "id": "us",
  "name": "English (US)",
  "map": {
    "a": [[0, 4]],
    "A": [[2, 4]],
    "\n": [[0, 40]]
  }
}
```

Each character maps to a list of strokes `[modifiers, usage]`, typed in order,
so characters that need a dead key can take two strokes. Files are validated on
load ([`layouts.js`](../web/js/layouts.js)).

`us.json` is generated by [`tools/gen_us_layout.py`](../tools/gen_us_layout.py);
after changing the script, regenerate it with `python3 tools/gen_us_layout.py`.

**To add a layout:**

1. Add `web/layouts/<id>.json`.
2. Add `{ "id": "<id>", "name": "…", "file": "<id>.json" }` to `web/layouts/index.json`.
3. Add `layouts/<id>.json` to the `PRECACHE` list in `web/sw.js` (a unit test
   fails if you forget).

## Offline support

[`sw.js`](../web/sw.js) caches every file on install and serves from the cache
first. Every deploy replaces `BUILD_ID` with the commit hash, which gives a new
cache name; on activation old caches are deleted. A browser with the old version
downloads the new one in the background and shows it on the next reload.
`web/test/precache.test.js` checks that the cache list matches the files in
`web/`. Bluefy on iOS may not support service workers; the page still works online.

## Installing as an app

[`install.js`](../web/js/install.js) shows an **Install as an app** card where it is
possible. **Not now** hides it for good; Settings then has a button to show it again.

| Where | What happens |
|---|---|
| Chrome, Edge (Android, desktop) | The page keeps the browser's `beforeinstallprompt` event; **Install** opens its dialog |
| Bluefy | Steps for adding the icon with Safari, since Bluefy cannot add home screen icons |
| Safari and other iOS browsers | No Bluetooth: **Open in Bluefy** and an App Store link |
| The home screen icon on iOS | Opens the page as a web app, which has no Bluetooth either, so it goes straight on to Bluefy; **Open in Bluefy** stays as a fallback |

The links to Bluefy are `bluefy://open?url=<encoded page address>`. Bluefy does not
document this format; other projects report that it works.

## Hosting and security

- Served over HTTPS from GitHub Pages; Web Bluetooth requires a secure context
  (`localhost` also counts, for development).
- A Content Security Policy in a `<meta>` tag (GitHub Pages cannot set headers):
  `default-src 'self'; connect-src 'self'; …`. `connect-src 'self'` lets the page
  fetch its own layout files; every other origin is blocked.
- No third-party scripts, fonts or analytics.
- `localStorage` holds only settings: selected layout, character delay, last tab,
  which key groups are open, the full-screen view's mode, trackpad speed and
  scroll direction, the key and interval to repeat, button feedback, and whether
  the install card was dismissed. Every access is wrapped in `try/catch`, so the
  page works without storage.

## Local development

```sh
python3 -m http.server -d web 8000   # http://localhost:8000
cd web && npm test                   # unit tests
```
