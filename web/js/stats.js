// Figures for the status strip and the text summary (docs/web-client.md). No DOM access.

const LATENCY_SAMPLES = 8;

/** Counts what was written since connecting, and how long key writes took. */
export class LinkStats {
  #connectedAt = null;
  #latencies = [];
  keyReports = 0;
  mouseReports = 0;

  get connected() {
    return this.#connectedAt !== null;
  }

  /** Average time in ms of the last key writes, or null before the first one. */
  get latency() {
    if (this.#latencies.length === 0) return null;
    return this.#latencies.reduce((sum, ms) => sum + ms, 0) / this.#latencies.length;
  }

  /** Time in ms since connecting, or null when not connected. */
  duration(now) {
    return this.connected ? now - this.#connectedAt : null;
  }

  connect(now) {
    this.#connectedAt = now;
    this.#latencies = [];
    this.keyReports = this.mouseReports = 0;
  }

  /** The counts stay until the next connect, to show what got through. */
  disconnect() {
    this.#connectedAt = null;
    this.#latencies = [];
  }

  /**
   * A write that succeeded. Only key writes count for the latency: mouse
   * writes may go without a response.
   * @param {"key" | "mouse"} channel
   */
  wrote(channel, reports, ms) {
    if (channel === "mouse") {
      this.mouseReports += reports;
      return;
    }
    this.keyReports += reports;
    this.#latencies.push(ms);
    if (this.#latencies.length > LATENCY_SAMPLES) this.#latencies.shift();
  }
}

/** 65000 → "1:05", 3665000 → "1:01:05" */
export function formatDuration(ms) {
  const total = Math.floor(ms / 1000);
  const pad = (n) => String(n).padStart(2, "0");
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  const seconds = pad(total % 60);
  return hours > 0 ? `${hours}:${pad(minutes)}:${seconds}` : `${minutes}:${seconds}`;
}

/**
 * Time in ms to type text: one write per stroke, and the delay between characters.
 * @param {{ strokes: number[][] }[]} chars  from textToStrokes()
 */
export function typingTime(chars, interval, latency) {
  if (chars.length === 0) return 0;
  const strokes = chars.reduce((sum, char) => sum + char.strokes.length, 0);
  return strokes * latency + (chars.length - 1) * interval;
}
