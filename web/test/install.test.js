import { test } from "node:test";
import assert from "node:assert/strict";
import { vibrationMethod } from "../js/feedback.js";
import { bluefyLink, installMethod, isIOS } from "../js/install.js";

test("iOS is recognised, including iPads that present themselves as Macs", () => {
  assert.equal(isIOS({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", platform: "iPhone" }), true);
  assert.equal(isIOS({ userAgent: "Mozilla/5.0 (Macintosh)", platform: "MacIntel", maxTouchPoints: 5 }), true);
  assert.equal(isIOS({ userAgent: "Mozilla/5.0 (Macintosh)", platform: "MacIntel", maxTouchPoints: 0 }), false);
  assert.equal(isIOS({ userAgent: "Mozilla/5.0 (Linux; Android 15)", platform: "Linux armv8l", maxTouchPoints: 5 }), false);
});

test("the Bluefy link carries the encoded page address without its hash", () => {
  assert.equal(
    bluefyLink("https://example.com/keyboard/?a=1&b=2#x"),
    "bluefy://open?url=https%3A%2F%2Fexample.com%2Fkeyboard%2F%3Fa%3D1%26b%3D2",
  );
});

test("how the page can be installed", () => {
  const base = { ios: false, standalone: false, bluetooth: true, prompt: false };
  assert.equal(installMethod(base), null);
  assert.equal(installMethod({ ...base, prompt: true }), "prompt");
  assert.equal(installMethod({ ...base, ios: true }), "safari");
  assert.equal(installMethod({ ...base, ios: true, bluetooth: false }), null); // Safari: the Bluefy card says it
  assert.equal(installMethod({ ...base, prompt: true, standalone: true }), null);
});

test("how the browser can vibrate", () => {
  const base = { vibrate: false, touch: true, iPhone: false, switchInput: false };
  assert.equal(vibrationMethod({ ...base, vibrate: true }), "vibrate");
  assert.equal(vibrationMethod({ ...base, vibrate: true, touch: false }), null); // desktop Chrome
  assert.equal(vibrationMethod({ ...base, iPhone: true, switchInput: true }), "switch");
  assert.equal(vibrationMethod({ ...base, iPhone: true }), null); // before iOS 18
  assert.equal(vibrationMethod(base), null);
});
