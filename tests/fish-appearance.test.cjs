const { test } = require("node:test");
const assert = require("node:assert/strict");
const V = require("../web/fish-appearance");
test("guppy layer compositor preserves alpha and eyes while coloring separate masks", () => {
  const base = new Uint8ClampedArray([
      0, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 0,
    ]),
    fin = new Uint8ClampedArray([
      255, 255, 255, 255, 0, 0, 0, 255, 255, 255, 255, 255,
    ]),
    body = new Uint8ClampedArray(12);
  const p = { fin: [10, 90, 200], body: [100, 200, 0] };
  assert.deepEqual(
    [...V.composeRGBA(base, fin, body, p)],
    [10, 90, 200, 255, 255, 255, 255, 255, 10, 90, 200, 0],
  );
});
test("palette stable across sessions and validated", () => {
  assert.deepEqual(V.appearanceFor("fish-a"), V.appearanceFor("fish-a"));
  assert(V.validAppearance(V.appearanceFor("fish-a")));
  assert(!V.validAppearance({ body: [1000, 0, 0], fin: [0, 0, 0] }));
});
test("metadata retains existing custom user fish data", () => {
  const f = V.metadataFor({
    uid: "saved",
    type: "guppy",
    name: "Name",
    trait: "musical",
  });
  assert.equal(f.trait, "musical");
  assert.equal(f.name, "Name");
  assert(f.appearance);
});
test("Canvas pixel-read layers embed exact original PNG bytes rather than a replacement palette art", () => {
  const fs = require("fs"),
    crypto = require("crypto"),
    path = require("path");
  global.window = {};
  require("../web/fish-layers");
  const files = window.FISH_LAYER_DATA;
  assert.equal(Object.keys(files).length, 13);
  for (const [key, uri] of Object.entries(files)) {
    const original = fs.readFileSync(
      path.join(__dirname, "../web/assets", key + ".png"),
    );
    assert.deepEqual(Buffer.from(uri.split(",")[1], "base64"), original);
  }
});
