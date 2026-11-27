const { test } = require("node:test"),
  assert = require("node:assert/strict");
const L = require("../web/shop-layout"),
  P = require("../web/progression"),
  { defaults, FISH_TYPES, PETS } = require("../web/engine");
test("all original shop slots stay inside the 640x480 scene and never overlap", () => {
  const slots = [...L.TOP, ...L.SIDE, L.BACKDROP];
  for (const r of slots) {
    assert(r.x >= 0 && r.y >= 0 && r.x + r.w <= 640 && r.y + r.h <= 480);
  }
  for (let i = 0; i < slots.length; i++)
    for (let j = i + 1; j < slots.length; j++) {
      const a = slots[i],
        b = slots[j];
      assert(
        !(
          a.x < b.x + b.w &&
          a.x + a.w > b.x &&
          a.y < b.y + b.h &&
          a.y + a.h > b.y
        ),
        "overlap " + i + " " + j,
      );
    }
});
test("scene scales in one uniform ratio at 900,1240,1692 and narrow widths", () => {
  for (const [w, h] of [
    [820, 510],
    [1160, 650],
    [1600, 800],
    [500, 360],
  ]) {
    const s = L.fit(w, h);
    assert.equal(s.width / 640, s.height / 480);
    assert(s.width <= w && s.height <= h);
  }
});
test("category paging reaches every sale item with no duplicate visible offer IDs", () => {
  const p = P.newProfile("QA"),
    offers = P.offers(p, defaults, FISH_TYPES, PETS),
    seen = new Set();
  for (const c of ["fish", "backgrounds", "rewards"])
    for (let page = 0; page < 4; page++) {
      const m = L.view(offers, c, page),
        visible = [...m.top, ...m.side, m.backdrop].filter(Boolean);
      assert.equal(new Set(visible.map((o) => o.id)).size, visible.length);
      visible.forEach((o) => seen.add(o.id));
    }
  assert.deepEqual([...seen].sort(), offers.map((o) => o.id).sort());
});
