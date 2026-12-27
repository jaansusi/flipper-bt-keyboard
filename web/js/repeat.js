// Press a key every few seconds, e.g. to catch the BIOS key (docs/web-client.md).

import { TIMING } from "./constants.js";

const single = (code, label = code) => ({ code, label });

/** Keys offered for repeating. Codes are looked up in CODE_TO_USAGE. */
export const REPEAT_KEYS = Object.freeze([
  {
    label: "BIOS and boot menus",
    keys: [single("Delete", "Del"), ...["F1", "F2", "F8", "F9", "F10", "F11", "F12"].map((k) => single(k)), single("Escape", "Esc")],
  },
  {
    label: "Other keys",
    keys: [
      single("Enter"),
      single("Space"),
      single("Tab"),
      single("Backspace", "Bksp"),
      single("Insert", "Ins"),
      single("Home"),
      single("End"),
      single("PageUp", "PgUp"),
      single("PageDown", "PgDn"),
      single("ArrowUp", "↑"),
      single("ArrowDown", "↓"),
      single("ArrowLeft", "←"),
      single("ArrowRight", "→"),
      ...["F3", "F4", "F5", "F6", "F7"].map((k) => single(k)),
    ],
  },
  {
    label: "Letters and digits",
    keys: [
      ...[..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((c) => single(`Key${c}`, c)),
      ...[..."1234567890"].map((d) => single(`Digit${d}`, d)),
    ],
  },
]);

const ALL_KEYS = REPEAT_KEYS.flatMap((group) => group.keys);

export function clampRepeatSeconds(value) {
  const seconds = Number.parseFloat(value);
  if (!Number.isFinite(seconds)) return TIMING.keyRepeatDefault;
  return Math.min(TIMING.keyRepeatMax, Math.max(TIMING.keyRepeatMin, seconds));
}

/**
 * Presses one key right away and then at a fixed interval until stopped.
 * Events: "change" when it starts, stops or presses, or the key or interval changes.
 */
export class KeyRepeater extends EventTarget {
  #press;
  #key = ALL_KEYS[0];
  #seconds = TIMING.keyRepeatDefault;
  #timer = null;
  #count = 0;

  /** @param {(code: string) => void} press  sends one press and release */
  constructor(press) {
    super();
    this.#press = press;
  }

  get code() {
    return this.#key.code;
  }

  get label() {
    return this.#key.label;
  }

  get seconds() {
    return this.#seconds;
  }

  get running() {
    return this.#timer !== null;
  }

  /** Presses since it was started. */
  get count() {
    return this.#count;
  }

  /** Change the key or the interval, also while running. Unknown keys are ignored. */
  configure({ code = this.code, seconds = this.#seconds }) {
    this.#key = ALL_KEYS.find((key) => key.code === code) ?? this.#key;
    const next = clampRepeatSeconds(seconds);
    if (next !== this.#seconds) {
      this.#seconds = next;
      if (this.running) this.#arm();
    }
    this.#changed();
  }

  start() {
    if (this.running) return;
    this.#count = 0;
    this.#arm();
    this.#tick();
  }

  stop() {
    if (!this.running) return;
    clearInterval(this.#timer);
    this.#timer = null;
    this.#changed();
  }

  #arm() {
    clearInterval(this.#timer);
    this.#timer = setInterval(() => this.#tick(), this.#seconds * 1000);
  }

  #tick() {
    this.#count++;
    this.#press(this.code);
    this.#changed();
  }

  #changed() {
    this.dispatchEvent(new Event("change"));
  }
}
