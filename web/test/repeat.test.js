import { test } from "node:test";
import assert from "node:assert/strict";
import { CODE_TO_USAGE } from "../js/keymap.js";
import { clampRepeatSeconds, KeyRepeater, REPEAT_KEYS } from "../js/repeat.js";

function setup(t) {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const pressed = [];
  return { pressed, repeater: new KeyRepeater((code) => pressed.push(code)), tick: (ms) => t.mock.timers.tick(ms) };
}

test("every key offered is known, and offered once", () => {
  const codes = REPEAT_KEYS.flatMap((group) => group.keys).map((key) => key.code);
  assert.equal(new Set(codes).size, codes.length);
  for (const code of codes) assert.ok(code in CODE_TO_USAGE, code);
});

test("presses at once, then at the interval, until stopped", (t) => {
  const { pressed, repeater, tick } = setup(t);
  repeater.configure({ code: "F2", seconds: 2 });
  repeater.start();
  assert.deepEqual(pressed, ["F2"]);
  tick(1999);
  assert.equal(pressed.length, 1);
  tick(4001);
  assert.equal(pressed.length, 4);
  assert.equal(repeater.count, 4);
  repeater.stop();
  assert.equal(repeater.running, false);
  tick(10000);
  assert.equal(pressed.length, 4);
});

test("starting twice does not press twice as often; the count starts over", (t) => {
  const { pressed, repeater, tick } = setup(t);
  repeater.start();
  repeater.start();
  tick(1000);
  assert.equal(pressed.length, 2);
  repeater.stop();
  repeater.start();
  assert.equal(repeater.count, 1);
});

test("key and interval can change while running", (t) => {
  const { pressed, repeater, tick } = setup(t);
  repeater.start();
  repeater.configure({ code: "F12" });
  tick(1000);
  assert.deepEqual(pressed, ["Delete", "F12"]);
  repeater.configure({ seconds: 0.5 });
  tick(1000);
  assert.equal(pressed.length, 4);
});

test("unknown keys are ignored; intervals are clamped", (t) => {
  const { repeater } = setup(t);
  repeater.configure({ code: "Nope" });
  assert.equal(repeater.code, "Delete");
  assert.equal(clampRepeatSeconds("0"), 0.1);
  assert.equal(clampRepeatSeconds("2.5"), 2.5);
  assert.equal(clampRepeatSeconds("99999"), 3600);
  assert.equal(clampRepeatSeconds(""), 1);
});
