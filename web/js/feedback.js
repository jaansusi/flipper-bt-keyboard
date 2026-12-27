// Vibration and click sound for on-screen keys (docs/web-client.md).

const KEYS = ".keys button, button.tk-key, .mouse-buttons button";
const VIBRATE_MS = 12;
const RELAY_LIFETIME = 700; // ms to wait for the click after a finger lifts

/**
 * How this browser can vibrate:
 *   "vibrate": Vibration API (Android)
 *   "switch": iPhones have no such API, but play a tick when a tap toggles an
 *     <input type="checkbox" switch> (iOS 18 and later)
 *   null: not at all
 */
export function vibrationMethod({ vibrate, touch, iPhone, switchInput }) {
  if (!touch) return null; // desktop browsers have the API but no motor
  if (vibrate) return "vibrate";
  return iPhone && switchInput ? "switch" : null;
}

function detectVibration() {
  return vibrationMethod({
    vibrate: typeof navigator.vibrate === "function",
    touch: matchMedia("(any-pointer: coarse)").matches,
    iPhone: /iPhone|iPod/.test(`${navigator.userAgent} ${navigator.platform}`),
    switchInput: "switch" in HTMLInputElement.prototype,
  });
}

/**
 * iOS 26.5 and later only play the tick for the user's own tap, not for a
 * scripted one. So when a finger lifts from a key, an invisible label with a
 * switch is put inside that key: the tap's click lands on the label, toggles
 * the switch and bubbles on to the key as usual.
 */
class SwitchRelay {
  #label = document.createElement("label");
  #input = document.createElement("input");
  #pointers = new Set();
  #timer = null;

  constructor() {
    this.#label.className = "haptic-relay";
    this.#label.setAttribute("aria-hidden", "true");
    this.#input.type = "checkbox";
    this.#input.setAttribute("switch", "");
    this.#input.hidden = true;
    this.#label.append(this.#input);
  }

  /** The second click, which the label sends to its switch: not a key press. */
  owns(target) {
    return target === this.#input;
  }

  down(event) {
    if (event.isPrimary) this.#pointers.clear();
    this.#pointers.add(event.pointerId);
    // The finger may be on the label: keep it, or the key would miss the release
    clearTimeout(this.#timer);
  }

  /** @param {Element | null} key  the key to tick for, if any */
  up(event, key) {
    this.#pointers.delete(event.pointerId);
    if (this.#pointers.size > 0) return; // several fingers: iOS sends no click
    if (key && event.pointerType !== "mouse") key.append(this.#label);
    this.#removeAfter(RELAY_LIFETIME);
  }

  clicked() {
    // After the click's default action, which is what toggles the switch
    if (this.#pointers.size === 0) this.#removeAfter(0);
  }

  #removeAfter(ms) {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => this.#label.remove(), ms);
  }
}

/** A short, soft key click: decaying noise. */
function makeClick(context) {
  const length = Math.round(context.sampleRate * 0.018);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    samples[i] = (Math.random() * 2 - 1) * Math.exp((-7 * i) / length) * 0.3;
  }
  return buffer;
}

/**
 * Watches every on-screen key on the page. Keys that act when touched, not
 * when tapped, carry data-on-press and give feedback at that moment.
 */
export class ButtonFeedback {
  vibrate = false;
  sound = false;
  #method = detectVibration();
  #relay = this.#method === "switch" ? new SwitchRelay() : null;
  #context = null;
  #click = null;

  constructor() {
    const listen = (type, handler) => document.addEventListener(type, handler, { capture: true, passive: true });
    const keyOf = (event) => {
      const key = event.target.closest?.(KEYS);
      return key && !key.disabled ? key : null;
    };

    listen("pointerdown", (event) => {
      this.#relay?.down(event);
      const key = keyOf(event);
      if (key && event.button === 0 && "onPress" in key.dataset) this.play();
    });
    listen("pointerup", (event) => {
      this.#relay?.up(event, this.vibrate ? keyOf(event) : null);
      this.#resumeSound();
    });
    listen("pointercancel", (event) => this.#relay?.up(event, null));
    listen("click", (event) => {
      if (this.#relay?.owns(event.target)) {
        event.stopPropagation();
        return;
      }
      this.#relay?.clicked();
      const key = keyOf(event);
      // Detail 0: pressed with Enter or Space on a physical keyboard
      if (key && (!("onPress" in key.dataset) || event.detail === 0)) this.play();
    });
  }

  get canVibrate() {
    return this.#method !== null;
  }

  get canPlaySound() {
    return typeof AudioContext === "function";
  }

  /** Feedback for one press. On iPhones the relay does the vibration. */
  play() {
    if (this.vibrate && this.#method === "vibrate") navigator.vibrate(VIBRATE_MS);
    if (this.sound) this.#playSound();
  }

  #playSound() {
    if (!this.canPlaySound) return;
    if (!this.#context) {
      this.#context = new AudioContext({ latencyHint: "interactive" });
      this.#click = makeClick(this.#context);
    }
    this.#resumeSound();
    const source = this.#context.createBufferSource();
    source.buffer = this.#click;
    source.connect(this.#context.destination);
    source.start();
  }

  // Browsers only start sound from a completed tap, and iOS stops it in the background
  #resumeSound() {
    if (this.sound && this.#context && this.#context.state !== "running") {
      this.#context.resume().catch(() => {});
    }
  }
}
