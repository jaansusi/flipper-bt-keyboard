import { test } from "node:test";
import assert from "node:assert/strict";
import { formatDuration, LinkStats, typingTime } from "../js/stats.js";

test("counts reports per channel; only key writes count for the latency", () => {
  const stats = new LinkStats();
  assert.equal(stats.latency, null);
  stats.connect(1000);
  stats.wrote("key", 2, 20);
  stats.wrote("key", 1, 30);
  stats.wrote("mouse", 1, 0);
  assert.equal(stats.keyReports, 3);
  assert.equal(stats.mouseReports, 1);
  assert.equal(stats.latency, 25);
  assert.equal(stats.duration(5000), 4000);
});

test("latency is the average of the last 8 key writes", () => {
  const stats = new LinkStats();
  stats.connect(0);
  stats.wrote("key", 1, 1000);
  for (let i = 0; i < 8; i++) stats.wrote("key", 1, 10);
  assert.equal(stats.latency, 10);
});

test("disconnecting keeps the counts, connecting resets them", () => {
  const stats = new LinkStats();
  stats.connect(0);
  stats.wrote("key", 2, 20);
  stats.disconnect();
  assert.equal(stats.duration(100), null);
  assert.equal(stats.latency, null);
  assert.equal(stats.keyReports, 2);
  stats.connect(200);
  assert.equal(stats.keyReports, 0);
});

test("durations", () => {
  assert.equal(formatDuration(0), "0:00");
  assert.equal(formatDuration(65_999), "1:05");
  assert.equal(formatDuration(3_665_000), "1:01:05");
});

test("typing time: a write per stroke, a delay between characters", () => {
  const one = { strokes: [[0, 4]] };
  const two = { strokes: [[0, 4], [0, 5]] };
  assert.equal(typingTime([], 20, 25), 0);
  assert.equal(typingTime([one], 20, 25), 25);
  assert.equal(typingTime([one, two], 20, 25), 95);
});
