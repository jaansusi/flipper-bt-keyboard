# Testing

## Unit tests

| What | Command | Covers |
|---|---|---|
| Flipper report logic (C) | `make -C flipper/test test` | Key and mouse report validation, write validation, press/release diff order. Built with the host compiler, AddressSanitizer and UBSan. |
| Web client (JavaScript) | `cd web && npm test` | Key and mouse reports, send queue (pairing, mouse merging and splitting, order), live-mode state and platform quirks, phone text diffing, on-screen keys and modifier modes, full-screen keyboard layouts and held keys, trackpad gestures, repeating a key, install and vibration detection, compose mode, layouts, offline cache list |

Both run in CI on every push (see [releasing.md](releasing.md)).

## Protocol tests with the Python client

[`tools/rk_test.py`](../tools/rk_test.py) talks to a real Flipper over
Bluetooth LE, independently of any browser, so Flipper bugs and browser bugs
can be told apart.

```sh
python3 -m venv .venv && .venv/bin/pip install -r tools/requirements.txt
.venv/bin/python tools/rk_test.py scan                   # find the Flipper
.venv/bin/python tools/rk_test.py type "hello"           # type with the US layout
.venv/bin/python tools/rk_test.py send 0500 4c00 0000 0000   # raw bytes (Ctrl+Alt+Del)
.venv/bin/python tools/rk_test.py mouse 200 -50 --click left # move, then click
.venv/bin/python tools/rk_test.py mouse --wheel -3           # scroll down 3 steps
.venv/bin/python tools/rk_test.py mouse --raw 08000000       # invalid button bit: dropped
.venv/bin/python tools/rk_test.py mouse --raw 01000000 01140000 00000000  # drag right
.venv/bin/python tools/rk_test.py mouse --raw 01000000 --hold 2  # hold left; released at disconnect
.venv/bin/python tools/rk_test.py suite --host-ssh user@testhost
```

The typed keys land in whatever has focus on the target. For `suite`, a Linux
target runs `cat >> /tmp/rk_out.txt` on its console, and the script reads that
file over SSH to check what was typed. Without `--host-ssh` it asks you instead.

| # | Test | Expected |
|---|---|---|
| T1 | Writes of 0, 7, 9, 15 and 24 bytes | All dropped; nothing typed |
| T2 | Report with the reserved byte set | Dropped |
| T3 | Modifier usage in a key slot | Dropped |
| T4 | Same usage twice | Dropped |
| T5 | 16-byte write with one invalid half | Whole write dropped |
| T6 | Write from an unpaired client | Rejected; nothing typed (manual) |
| T7 | 600 reports sent as fast as possible | Typed text is an exact prefix of what was sent, at least 256 characters; no stuck key |
| T8 | Hold a key, then disconnect | Key released at the disconnect (manual check) |
| T9 | Hold a key, then press Back on the Flipper | Key released, app exits, USB back to serial (manual) |
| T10 | Unplug and replug USB, then type | Typing works; Bluetooth stayed connected |

## Verified on hardware

Flipper Zero on official firmware 1.4.3, later 1.5.1:

| Check | Result |
|---|---|
| USB: app running → the target sees a boot protocol keyboard; Back → serial port returns | Works |
| Advertising with the custom service UUID and a 5-character name | Works (longer names stop advertising entirely) |
| PIN pairing, bond saved to the app's key file, write-only characteristic, 8- and 16-byte writes | Works |
| macOS, Python client (CoreBluetooth) | PIN prompt on connect; first write completes after the PIN |
| iPhone, Bluefy, web client from GitHub Pages | Connect, PIN pairing and typing work |
| Debug logging on 1.5.1 (then a build-time flag, same logging code), Python client from macOS | Reports and resulting key actions logged in order; invalid write logged as dropped; keys released on disconnect; existing pairing reused |

Not yet verified: macOS/Windows/Linux Chrome or Edge, Android Chrome, the
protocol test suite, and real-target scenarios (BIOS/UEFI setup, disk-encryption
unlock at boot, layout checks, typing latency).

The mouse (Flipper app v0.4) has not been tested on hardware yet: the Mouse
Report characteristic, pointer movement, clicks, drag and scroll on a target
running an operating system, the mouse in a UEFI setup screen, and that keys
still work and clicks only cost a log warning where the target uses the boot
protocol. The web client's full-screen view was checked in headless Chrome with
phone and tablet emulation and a fake Bluetooth device (below), not on a
real phone.

Repeat a key, button feedback and the install card were checked the same way.
Not yet tried on real devices: catching a BIOS key on a restarting target, the
vibration on an iPhone, and opening Bluefy from a home screen icon.

## Browser checks without a Flipper

The page can be loaded in headless Chrome with a fake `navigator.bluetooth`
injected before the page's scripts (via the DevTools protocol's
`Page.addScriptToEvaluateOnNewDocument`). The fake records every write, so the
exact bytes produced by typing, buttons and modifiers can be checked, including
with phone emulation (`Emulation.setTouchEmulationEnabled`).
