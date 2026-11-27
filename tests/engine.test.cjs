const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Game, defaults, validate, clone } = require("../web/engine.js");
global.window = {};
require("../web/assets.js");
const assets = window.BASE_ASSETS;
test("default configuration is valid", () =>
  assert.equal(validate(defaults, assets), true));
test("invalid reference rejected", () => {
  const c = clone(defaults);
  c.levels[0].monster = "missing";
  assert.throws(() => validate(c, assets));
});
test("invalid numeric values rejected", () => {
  const c = clone(defaults);
  c.settings.coinInterval = 0;
  assert.throws(() => validate(c, assets));
});
test("duplicate IDs rejected", () => {
  const c = clone(defaults);
  c.monsters.push(clone(c.monsters[0]));
  assert.throws(() => validate(c, assets));
});
test("shop purchase costs coins and adds fish", () => {
  const g = new Game(defaults),
    cost = g.price("fish");
  assert.equal(g.buy("fish"), true);
  assert.equal(g.fish.length, 4);
  assert.equal(g.money, 250 - cost);
});
test("poor player cannot buy", () => {
  const g = new Game(defaults);
  g.money = 0;
  assert.equal(g.buy("fish"), false);
  assert.equal(g.fish.length, 3);
});
test("feeding costs money and is eaten", () => {
  const g = new Game(defaults);
  g.fish = [{ x: 200, y: 200, dir: 1, hunger: 30, age: 0, coin: 0, grown: 0 }];
  g.click(200, 200);
  g.step(0.01);
  assert.equal(g.money, 245);
  assert(g.fish[0].hunger < 10);
  assert(g.fish[0].grown > 0);
});
test("coins generated and collected", () => {
  const g = new Game(defaults);
  g.fish[0].coin = 100;
  g.step(0.01);
  const c = g.coins[0];
  assert(c);
  const old = g.money;
  assert.equal(g.click(c.x, c.y), "coin");
  assert.equal(g.money, old + c.value);
});
test("waves spawn configured monsters and weapons kill them", () => {
  const c = clone(defaults);
  c.monsters[0].hp = 10;
  c.monsters[0].reward = 777;
  const g = new Game(c);
  g.wave = 999;
  g.step(0.01);
  assert.equal(g.aliens.length, 1);
  const a = g.aliens[0];
  g.click(a.x, a.y);
  assert.equal(g.aliens.length, 0);
  assert.equal(g.money, 1027);
});
test("starvation causes loss", () => {
  const g = new Game(defaults);
  g.fish.forEach((f) => (f.hunger = 999));
  g.step(0.01);
  assert.equal(g.status, "lost");
});
test("egg pieces win the level", () => {
  const g = new Game(defaults);
  g.money = 100000;
  for (let i = 0; i < 3; i++) g.buy("egg");
  assert.equal(g.status, "won");
});
test("restock is paid, replenishes, and resets timer", () => {
  const g = new Game(defaults);
  g.stock.fish = 0;
  g.refreshIn = 1;
  assert.equal(g.refresh(true), true);
  assert.equal(g.stock.fish, 5);
  assert.equal(g.money, 230);
  assert.equal(g.refreshIn, 45);
});
test("save restore preserves gameplay", () => {
  const g = new Game(defaults);
  g.buy("fish");
  const restored = Game.restore(defaults, g.serialize());
  assert.equal(restored.money, g.money);
  assert.equal(restored.fish.length, 4);
});
test("custom level and monster feed real runtime", () => {
  const c = clone(defaults);
  c.monsters.push({ ...c.monsters[0], id: "custom", hp: 300 });
  c.levels.push({
    ...c.levels[0],
    id: "customlevel",
    monster: "custom",
    startFish: 7,
  });
  validate(c, assets);
  const g = new Game(c, c.levels.length - 1);
  g.wave = 100;
  g.step(0.01);
  assert.equal(g.fish.length, 7);
  assert.equal(g.aliens[0].hp, 300);
});
test("auto restock runs on simulation time", () => {
  const g = new Game(defaults);
  g.stock.fish = 0;
  g.refreshIn = 0.01;
  g.step(0.02);
  assert.equal(g.stock.fish, 5);
});
