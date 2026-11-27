const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  Game,
  defaults,
  clone,
  PETS,
  FISH_TYPES,
  validate,
} = require("../web/engine.js");
const create = (mode = "adventure", options = {}, level = 0) =>
  new Game(defaults, level, 1, { mode, ...options });
const advance = (g, seconds) => {
  for (let i = 0; i < Math.ceil(seconds / 0.05); i++) g.step(0.05);
};
test("campaign has 20 stages and a real boss", () => {
  assert.equal(defaults.levels.length, 21);
  const g = create("adventure", {}, 20);
  assert.equal(g.aliens[0].behavior, "boss");
  assert(!g.shopKeys().includes("egg"));
  g.damage(g.aliens[0], 100000);
  assert.equal(g.status, "won");
});
test("time trial tank durations are 300 then 600 seconds", () => {
  assert.equal(create("timeTrial").timeLeft, 300);
  assert.equal(create("timeTrial", {}, 5).timeLeft, 600);
});
test("time trial has no eggs, awards five percent and ends once", () => {
  const g = create("timeTrial");
  g.money = 12345;
  g.timeLeft = 0.01;
  assert(!g.buy("egg"));
  g.step(0.05);
  assert.equal(g.status, "won");
  assert.equal(g.shells, 617);
  g.step(0.05);
  assert.equal(g.shells, 617);
});
test("time trial buys only previously unlocked helper pets", () => {
  const g = create("timeTrial", { unlockedPets: ["zorf"] });
  g.money = 50000;
  assert(g.buy("pet"));
  assert.equal(g.pets[0].id, "zorf");
  assert.equal(create("timeTrial").buy("pet"), false);
});
test("challenge prices inflate and egg resets non-egg price clock", () => {
  const g = create("challenge");
  g.money = 100000;
  g.priceAge = 90;
  g.eggAge = 90;
  const egg = g.price("egg"),
    fish = g.price("fish");
  assert(g.buy("egg"));
  assert(g.price("fish") < fish);
  assert.equal(g.price("egg"), egg);
});
test("challenge completion awards correct shell tiers", () => {
  for (let t = 0; t < 4; t++) {
    const g = create("challenge", {}, t * 5);
    g.money = 100000;
    for (let n = 0; n < 3; n++) assert(g.buy("egg"));
    assert.equal(g.shells, [2000, 5000, 10000, 20000][t]);
  }
});
test("bonus has falling shells and same-type combo", () => {
  const g = create("bonus");
  assert.equal(g.fish.length, 0);
  advance(g, 0.3);
  assert(g.coins.length);
  g.coins = [];
  g.drop(100, 100, 2, 1, { kind: "shell" });
  g.click(100, 100);
  g.drop(100, 100, 2, 1, { kind: "shell" });
  g.click(100, 100);
  assert.equal(g.shells, 6);
  g.timeLeft = 0.01;
  g.step(0.05);
  assert.equal(g.status, "won");
});
test("virtual does not grant fish, food is free, fish never starve to death", () => {
  assert.equal(create("virtual").fish.length, 0);
  const g = create("virtual", {
    virtualFish: [{ uid: "v1", name: "Bubbles", type: "guppy", hunger: 10000 }],
  });
  const cash = g.money;
  g.click(100, 100);
  assert.equal(g.money, cash);
  g.step(0.05);
  assert.equal(g.fish.length, 1);
  assert.equal(g.fish[0].name, "Bubbles");
  assert.equal(g.status, "playing");
});
test("virtual hungry fish stop shells and fed fish drop persistent shells", () => {
  const g = create("virtual", { virtualFish: [{ uid: "v1", type: "guppy" }] });
  g.fish[0].coin = 999;
  g.step(0.01);
  assert.equal(g.coins[0].kind, "shell");
  const c = g.coins[0];
  g.click(c.x, c.y);
  assert.equal(g.shells, 1);
  g.coins = [];
  g.fish[0].hunger = 999;
  g.fish[0].coin = 999;
  g.step(0.01);
  assert.equal(g.coins.length, 0);
});
test("virtual shell toggle is honored", () => {
  const g = create("virtual", {
    virtualFish: [{ type: "guppy" }],
    virtualOptions: { dropShells: false },
  });
  g.fish[0].coin = 999;
  g.step(0.01);
  assert.equal(g.coins.length, 0);
});
test("food monster resists laser and loses HP by consuming pellets", () => {
  const g = create();
  const a = g.spawnAlien("gus"),
    hp = a.hp;
  g.click(a.x, a.y);
  assert.equal(a.hp, hp);
  g.step(0.01);
  assert(a.hp < hp);
});
test("armored monster takes reduced frontal damage", () => {
  const g = create();
  const a = g.spawnAlien("ulysses");
  a.behavior = "armored";
  g.click(a.x + 1, a.y);
  assert.equal(a.hp, a.maxHP - 2);
  g.click(a.x - 1, a.y);
  assert.equal(a.hp, a.maxHP - 12);
});
test("split monster creates two weaker children", () => {
  const g = create();
  const a = g.spawnAlien("psychosquid");
  a.behavior = "split";
  g.damage(a, 10000);
  assert.equal(g.aliens.length, 2);
  assert(g.aliens.every((a) => a.child && a.behavior === "chase"));
});
test("missile monster emits destructible projectile", () => {
  const g = create();
  const a = g.spawnAlien("destructor");
  a.shot = 5;
  g.step(0.01);
  assert.equal(g.projectiles.length, 1);
  g.projectiles[0].x = 100;
  g.projectiles[0].y = 100;
  assert.equal(g.click(100, 100), "hit");
  assert.equal(g.projectiles.length, 0);
});
test("fish food chains consume prey and produce higher-value currency", () => {
  const g = create();
  g.fish = [];
  const prey = g.addFish("guppy", { x: 100, y: 100 });
  const f = g.addFish("carnivore", { x: 100, y: 100, hunger: 30, coin: 999 });
  g.step(0.01);
  assert(!g.fish.includes(prey));
  assert(f.hunger < 10);
  assert(g.coins.some((c) => c.value === 200));
});
test("breeder gives birth and advanced guppies generate stars", () => {
  const g = create();
  g.fish = [];
  g.addFish("breeder", { coin: 999 });
  g.step(0.01);
  assert.equal(g.fish.length, 2);
  g.fish[1].starred = true;
  g.fish[1].coin = 999;
  g.step(0.01);
  assert(g.coins.some((c) => c.foodType === "star"));
});
test("zorf feeds and prego breeds on real timers", () => {
  const g = create("adventure", { pets: ["zorf", "prego"] });
  g.pets.forEach((p) => (p.timer = 40));
  g.step(0.01);
  assert(g.food.length);
  assert.equal(g.fish.length, 4);
});
test("collecting pets actually collect currency", () => {
  const g = create("adventure", { pets: ["clyde"] });
  const p = g.pets[0];
  g.drop(p.x, p.y, 35);
  g.step(0.01);
  assert.equal(g.money, 285);
});
test("attack pets damage aliens", () => {
  const g = create("adventure", { pets: ["itchy"] });
  const a = g.spawnAlien("sylv");
  Object.assign(g.pets[0], { x: a.x, y: a.y, timer: 2 });
  g.step(0.01);
  assert.equal(a.hp, 60);
});
test("angie revives dead fish", () => {
  const g = create("adventure", { pets: ["angie"] });
  g.deadFish.push({ ...g.fish[0] });
  g.pets[0].timer = 30;
  g.step(0.01);
  assert.equal(g.fish.length, 4);
});
test("wadsworth protects young guppies from bites", () => {
  const g = create("adventure", { pets: ["wadsworth"] });
  const a = g.spawnAlien("sylv");
  Object.assign(a, { x: g.fish[0].x, y: g.fish[0].y, bite: 100 });
  g.step(0.01);
  assert.equal(g.fish.length, 3);
});
test("amp discharge creates diamonds and preserves last fish", () => {
  const g = create("adventure", { pets: ["amp"] });
  const p = g.pets[0];
  g.click(p.x, p.y);
  g.step(0.01);
  assert.equal(g.fish.length, 1);
  assert.equal(g.coins.length, 2);
  assert.equal(p.cooldown > 0, true);
});
test("walter triggers nearby pet timers", () => {
  const g = create("adventure", { pets: ["walter", "zorf"] });
  g.pets[1].x = g.pets[0].x;
  g.pets[1].y = g.pets[0].y;
  g.click(g.pets[0].x, g.pets[0].y);
  g.step(0.01);
  assert(g.food.length);
});
test("all 24 pet entries expose actual documented abilities", () => {
  assert.equal(PETS.length, 24);
  assert.equal(new Set(PETS.map((p) => p.id)).size, 24);
  assert(PETS.every((p) => p.descriptionZh && p.descriptionEn && p.ability));
  assert.equal(Object.keys(FISH_TYPES).length, 7);
});
test("all modes restore exact clock and shell balances", () => {
  for (const mode of [
    "adventure",
    "timeTrial",
    "challenge",
    "virtual",
    "bonus",
  ]) {
    const g = create(mode, { pets: ["zorf"] });
    g.shells = 123;
    g.time = 45;
    const restored = Game.restore(defaults, g.serialize());
    assert.equal(restored.mode, mode);
    assert.equal(restored.shells, 123);
    assert.equal(restored.time, 45);
    assert.equal(restored.pets[0].id, "zorf");
  }
});
test("psychosquid heals from shots during blue phase", () => {
  const g = create();
  const a = g.spawnAlien("psychosquid");
  a.hp = 50;
  a.blue = true;
  g.click(a.x, a.y);
  assert.equal(a.hp, 60);
  a.blue = false;
  g.click(a.x, a.y);
  assert.equal(a.hp, 50);
});
test("presto accepts only unlocked transformations and uses selected ability", () => {
  const g = create("adventure", { pets: ["presto"], unlockedPets: ["zorf"] });
  assert(!g.setPetForm("itchy"));
  assert(g.setPetForm("zorf"));
  g.pets[0].timer = 10;
  g.step(0.01);
  assert(g.food.length);
  assert(g.hasPet("zorf"));
});
test("virtual three daily feeds remove hunger for that day", () => {
  const day = new Date().toISOString().slice(0, 10);
  const g = create("virtual", {
    virtualFish: [{ type: "guppy", feedCount: 3, feedDay: day, hunger: 40 }],
  });
  g.step(0.01);
  assert.equal(g.fish[0].hunger, 0);
  g.fish[0].feedDay = "2000-01-01";
  g.step(0.01);
  assert.equal(g.fish[0].feedCount, 0);
  assert(g.fish[0].hunger > 0);
});
test("star potion changes adults, is lethal for juveniles", () => {
  const g = create("adventure", {}, 5);
  g.money = 10000;
  assert(g.buy("starPotion"));
  g.fish[0].grown = 2;
  const f = g.fish[0];
  f.hunger = 20;
  g.click(f.x, f.y);
  assert(!f.starred);
  g.step(0.01);
  assert(f.starred);
  assert(g.buy("starPotion"));
  const baby = g.fish[1];
  baby.hunger = 20;
  g.click(baby.x, baby.y);
  g.step(0.01);
  assert(!g.fish.includes(baby));
});
test("blip reveals imminent invasion", () => {
  const g = create("adventure", { pets: ["blip"] });
  assert(!g.invasionWarning);
  g.wave = g.stage.waveSeconds - 5;
  assert(g.invasionWarning);
});
test("shrapnel bombs are collected safely but detonate on fish contact", () => {
  const g = create();
  g.drop(50, 50, 150, 1, { bomb: true });
  g.click(50, 50);
  assert.equal(g.money, 400);
  const f = g.fish[0];
  g.drop(f.x, f.y, 150, 1, { bomb: true });
  g.step(0.01);
  g.step(0.01);
  assert(!g.fish.includes(f));
});
test("nimbus bounces both food and currency", () => {
  const g = create("adventure", { pets: ["nimbus"] });
  g.food.push({ x: 100, y: 540, life: 10 });
  g.drop(200, 550, 15);
  g.step(0.01);
  assert(g.food[0].y < 500);
  assert(g.coins[0].y < 500);
});
test("virtual special diets require their feed and never eat purchased tankmates", () => {
  for (const [type, feed] of [
    ["carnivore", "guppy"],
    ["starcatcher", "star"],
    ["beetlemuncher", "beetle"],
    ["ultravore", "carnivore"],
  ]) {
    const g = create("virtual", {
      virtualFish: [
        { type, x: 100, y: 100, hunger: 40 },
        { type: "guppy", x: 100, y: 100, hunger: 40 },
      ],
    });
    const f = g.fish[0];
    assert(g.setFeedType(feed));
    g.click(100, 100);
    g.step(0.01);
    assert(f.hunger < 20, type + " consumes " + feed);
    assert.equal(g.fish.length, 2);
    assert.equal(g.food[0].foodType, feed);
    assert.equal(g.food[0].life, 0);
  }
});
test("virtual wrong food remains uneaten by special fish", () => {
  const g = create("virtual", {
    virtualFish: [{ type: "carnivore", x: 100, y: 100, hunger: 40 }],
  });
  assert.equal(g.setFeedType("invalid"), false);
  g.click(100, 100);
  g.step(0.01);
  assert(g.fish[0].hunger >= 40);
  assert(g.food[0].life > 0);
});
test("virtual food selection and daily feed metadata survive save/restore", () => {
  const day = new Date().toISOString().slice(0, 10);
  const g = create("virtual", {
    virtualFish: [{ type: "carnivore", feedCount: 3, feedDay: day, hunger: 0 }],
  });
  g.setFeedType("guppy");
  const r = Game.restore(defaults, g.serialize());
  r.step(0.01);
  assert.equal(r.feedType, "guppy");
  assert.equal(r.fish[0].feedCount, 3);
  assert.equal(r.fish[0].hunger, 0);
});
test("presto forms inherit interactive electric abilities", () => {
  const g = create("adventure", { pets: ["presto"], unlockedPets: ["amp"] });
  g.setPetForm("amp");
  const p = g.pets[0];
  assert.equal(g.click(p.x, p.y), "pet");
  assert.equal(g.coins.length, 2);
  assert(p.cooldown > 0);
});
test("timed mode final partial frame consumes no more time than remains and settles once", () => {
  for (const mode of ["timeTrial", "bonus"]) {
    const g = create(mode);
    g.timeLeft = 0.01;
    g.shells = 7;
    g.money = 1000;
    g.step(0.05);
    assert.equal(g.time, 0.01);
    assert.equal(g.timeLeft, 0);
    assert.equal(g.status, "won");
    const balance = g.shells;
    g.step(0.05);
    assert.equal(g.shells, balance);
    assert.equal(g.events.filter((e) => e === "win").length, 1);
  }
});
test("final boss fires hostile projectiles with real pet impact", () => {
  const g = create("adventure", {}, 20),
    a = g.aliens[0];
  a.shot = 4.1;
  g.step(0.01);
  const p = g.projectiles[0];
  assert(p && p.hostile);
  const f = g.pets[0];
  p.x = f.x;
  p.y = f.y;
  g.step(0.01);
  assert(!g.pets.includes(f));
  assert(g.deadPets.some((p) => p.id === f.id));
  assert(!g.projectiles.includes(p));
});
test("authored default campaign actually includes every configured alien", () => {
  const ids = new Set(defaults.levels.map((l) => l.monster));
  for (const m of defaults.monsters)
    assert(ids.has(m.id) || m.summonOnly, m.id);
});
test("restore rejects broken monster health and numeric state", () => {
  const g = create();
  g.spawnAlien();
  for (const edit of [
    (s) => (s.money = -1),
    (s) => (s.difficulty = 0),
    (s) => (s.aliens[0].maxHP = 0),
    (s) => (s.aliens[0].hp = -1),
    (s) => (s.fish[0].x = NaN),
    (s) => (s.virtualOptions = null),
  ]) {
    const s = g.serialize();
    edit(s);
    assert.throws(() => Game.restore(defaults, s));
  }
});
test("restore ignores unknown keys, protects methods and normalizes legacy fish", () => {
  const g = create(),
    s = g.serialize();
  delete s.mode;
  delete s.fish[0].type;
  delete s.projectiles;
  delete s.pets;
  delete s.stock.pet;
  s.step = "not a function";
  s.__proto__ = { bad: true };
  const r = Game.restore(defaults, s);
  assert.equal(typeof r.step, "function");
  assert.equal(r.fish[0].type, "guppy");
  assert.equal(r.stock.pet, 99);
  r.step(0.01);
});
test("restored monster uses configured reward instead of forged entity amount", () => {
  const g = create();
  g.spawnAlien();
  const s = g.serialize();
  s.aliens[0].reward = 1e11;
  const r = Game.restore(defaults, s);
  assert.equal(r.aliens[0].reward, defaults.monsters[0].reward);
});
