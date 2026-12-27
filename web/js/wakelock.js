// Keeps the screen on (Screen Wake Lock API, where available).

export class ScreenWakeLock {
  #wanted = false;
  #lock = null;

  constructor() {
    // The browser drops the lock when the page is hidden
    document.addEventListener("visibilitychange", () => {
      if (this.#wanted && document.visibilityState === "visible") this.#request();
    });
  }

  on() {
    if (this.#wanted) return;
    this.#wanted = true;
    this.#request();
  }

  off() {
    this.#wanted = false;
    this.#lock?.release().catch(() => {});
    this.#lock = null;
  }

  async #request() {
    try {
      const lock = await navigator.wakeLock?.request("screen");
      // Turned off while the request was under way
      if (!this.#wanted) lock?.release().catch(() => {});
      else this.#lock = lock ?? null;
    } catch {
      // Not allowed (e.g. battery saver); the screen may turn off.
    }
  }
}
