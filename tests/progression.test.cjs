const { test } = require("node:test");
const assert = require("node:assert/strict");
const P = require("../web/progression");
const { Game, defaults, PETS, FISH_TYPES, clone } = require("../web/engine");
test("new player starts with 200 shells, no unlocks", () => {
  const p = P.newProfile("A");
  assert.equal(p.shells, 200);
  assert.equal(P.unlocked(p, defaults, "timeTrial", 0), false);
  assert(P.unlocked(p, defaults, "adventure", 0));
});
test("adventure win unlocks pet, next level; settlement is idempotent", () => {
  const p = P.newProfile("A"),
    g = new Game(defaults);
  g.runId = "test";
  g.status = "won";
  const reward = P.settle(p, defaults, g, PETS);
  assert.equal(reward.pet, "stinky");
  assert(P.unlocked(p, defaults, "adventure", 1));
  assert(P.settle(p, defaults, g, PETS).duplicate);
});
test("time trial unlocked by completing five tank levels", () => {
  const p = P.newProfile("A");
  p.completed = defaults.levels.slice(0, 5).map((l) => l.id);
  assert(P.unlocked(p, defaults, "timeTrial", 0));
  assert(!P.unlocked(p, defaults, "timeTrial", 1));
});
test("time trial transfers exactly 5% and records score", () => {
  const p = P.newProfile("A"),
    g = new Game(defaults, 0, 1, { mode: "timeTrial" });
  g.runId = "trial";
  g.status = "won";
  g.money = 1000;
  P.settle(p, defaults, g, PETS);
  assert.equal(p.shells, 250);
  assert.equal(p.scores.timeTrial[0], 1000);
  P.settle(p, defaults, g, PETS);
  assert.equal(p.shells, 250);
});
test("challenge reward uses tank and saves fastest time", () => {
  const p = P.newProfile("A"),
    g = new Game(defaults, 10, 1, { mode: "challenge" });
  g.runId = "challenge";
  g.status = "won";
  g.time = 100;
  P.settle(p, defaults, g, PETS);
  assert.equal(p.shells, 10200);
  assert.equal(p.scores.challenge[2], 100);
});
test("final boss grants 5000 shells without free bonus pet", () => {
  const p = P.newProfile("A"),
    g = new Game(defaults, 20);
  g.runId = "boss";
  g.status = "won";
  const s = P.settle(p, defaults, g, PETS);
  assert.equal(s.reward, 5000);
  assert.equal(s.pet, null);
});
test("fish purchase uses shells, persistent inventory and sold stock", () => {
  const p = P.newProfile("A"),
    o = P.offers(p, defaults, FISH_TYPES, PETS)[0];
  assert(P.purchase(p, o, "Fish"));
  assert.equal(p.inventory[0].name, "Fish");
  assert.equal(p.shells, 200 - o.price);
  assert(!P.purchase(p, o, "Duplicate"));
});
test("same-day fish sale refunds entire price", () => {
  const p = P.newProfile("A"),
    o = P.offers(p, defaults, FISH_TYPES, PETS)[0];
  P.purchase(p, o);
  assert(P.sellFish(p, p.inventory[0].uid));
  assert.equal(p.shells, 200);
});
test("paid reroll deducted once; deterministic daily stock", () => {
  const p = P.newProfile("A");
  const a = P.offers(p, defaults, FISH_TYPES, PETS);
  assert.deepEqual(a, P.offers(p, defaults, FISH_TYPES, PETS));
  assert(P.refreshShop(p, defaults));
  assert.equal(p.shells, 175);
});
test("background and slot upgrades are usable ownership", () => {
  const p = P.newProfile("A");
  p.shells = 99999;
  const list = P.offers(p, defaults, FISH_TYPES, PETS);
  P.purchase(
    p,
    list.find((o) => o.id === "background2"),
  );
  assert(p.backgrounds.includes("aquarium2"));
  P.purchase(
    p,
    list.find((o) => o.id === "virtualPetLimit"),
  );
  assert(p.upgrades.includes("virtualPetLimit"));
});
test("complete unlock enables four challenge tanks", () => {
  const p = P.newProfile("A");
  P.grantAll(p, defaults, PETS);
  for (let i = 0; i < 4; i++) assert(P.unlocked(p, defaults, "challenge", i));
  assert.equal(p.unlockedPets.length, 24);
});
test("old run remains settled beyond 500 subsequent runs", () => {
  const p = P.newProfile("A"),
    g = new Game(defaults);
  g.mode = "bonus";
  g.status = "won";
  g.shells = 1;
  for (let i = 0; i < 505; i++) {
    g.runId = "run" + i;
    P.settle(p, defaults, g, PETS);
  }
  const balance = p.shells;
  g.runId = "run0";
  assert(P.settle(p, defaults, g, PETS).duplicate);
  assert.equal(p.shells, balance);
});
test("store rejects negative, nonfinite prices and stale ownership", () => {
  const p = P.newProfile("A");
  p.shells = 10000;
  const offer = P.offers(p, defaults, FISH_TYPES, PETS).find(
    (o) => o.kind === "upgrade",
  );
  for (const price of [-10, NaN, Infinity, 1.2])
    assert(!P.purchase(p, { ...offer, price }));
  assert(P.purchase(p, offer));
  P.refreshShop(p, defaults);
  assert(!P.purchase(p, offer));
  assert.equal(p.upgrades.length, 1);
});
test("settlement rejects malformed winning balances", () => {
  const p = P.newProfile("A"),
    g = new Game(defaults, 0, 1, { mode: "timeTrial" });
  g.status = "won";
  g.runId = "bad";
  g.money = Infinity;
  assert(P.settle(p, defaults, g, PETS).invalid);
  assert.equal(p.shells, 200);
});
test("new purchased fish uses engine-compatible daily feeding fields", () => {
  const p = P.newProfile("A");
  P.purchase(p, P.offers(p, defaults, FISH_TYPES, PETS)[0]);
  assert.equal(p.inventory[0].feedCount, 0);
  assert.match(p.inventory[0].feedDay, /^\d{4}-\d{2}-\d{2}$/);
});
test("bubbulator increases real tank display capacity and show/hide all enforces it", () => {
  const p = P.newProfile("A");
  p.inventory = Array.from({ length: 25 }, (_, i) => ({
    uid: String(i),
    active: false,
  }));
  assert.equal(P.showAllFish(p, true), 10);
  p.upgrades.push("bubbulator");
  assert.equal(P.showAllFish(p, true), 20);
  assert.equal(P.showAllFish(p, false), 0);
});
test("backdrop sale keeps one backdrop and selects an owned fallback", () => {
  const p = P.newProfile("A");
  assert.equal(P.sellBackdrop(p, "aquarium1"), false);
  p.backgrounds.push("aquarium2");
  p.background = "aquarium2";
  assert(P.sellBackdrop(p, "aquarium2"));
  assert.equal(p.background, "aquarium1");
  assert.equal(p.shells, 325);
});
test("screensaver cumulative earnings settle only positive differences across active and archived profiles", () => {
  const p = P.newProfile("A"),
    db = { profiles: [p], archived: [] };
  const r = {
    version: 1,
    profileId: p.id,
    sessionId: "12345678-abcd",
    totalShells: 30,
  };
  assert.equal(P.collectScreenSaverEarnings(db, [r, r]), 30);
  assert.equal(p.shells, 230);
  assert.equal(
    P.collectScreenSaverEarnings(db, [{ ...r, totalShells: 45 }]),
    15,
  );
  assert.equal(
    P.collectScreenSaverEarnings(db, [{ ...r, totalShells: 10 }]),
    0,
  );
  assert.equal(
    P.collectScreenSaverEarnings(db, [{ ...r, totalShells: -1 }]),
    0,
  );
  assert.equal(
    P.collectScreenSaverEarnings(db, [
      { ...r, profileId: "missing", totalShells: 100 },
    ]),
    0,
  );
});
test("all five original named special fish are reachable across refreshes with recovered classes", () => {
  const p = P.newProfile("A");
  const seen = new Map();
  for (let i = 0; i < 5; i++) {
    p.shop.rerolls = i;
    const o = P.offers(p, defaults, FISH_TYPES, PETS).find((o) => o.special);
    seen.set(o.variant, o.type);
  }
  assert.equal(seen.size, 5);
  assert.equal(seen.get("rocky"), "guppy");
  assert.equal(seen.get("ludwig"), "carnivore");
  assert.equal(seen.get("cookie"), "beetlemuncher");
  assert.equal(seen.get("kilgore"), "ultravore");
});
