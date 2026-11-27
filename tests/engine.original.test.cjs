const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Game, defaults, clone } = require("../web/engine");
test("original readme silver and adult gold values", () => {
  const g = new Game(defaults);
  g.fish = g.fish.slice(0, 1);
  const f = g.fish[0];
  f.coin = 99;
  g.step(0.01);
  assert.equal(g.coins[0].value, 15);
  g.coins = [];
  f.grown = 2;
  f.coin = 99;
  g.step(0.01);
  assert.equal(g.coins[0].value, 35);
  g.coins = [];
  f.king = true;
  f.coin = 99;
  g.step(0.01);
  assert.equal(g.coins[0].value, 200);
});
test("readme adjacent laser click repels vertically without feeding", () => {
  const g = new Game(defaults),
    a = g.spawnAlien();
  const y = a.y,
    m = g.money;
  assert.equal(g.click(a.x, a.y - 90), "deflect");
  assert(a.y > y);
  assert.equal(g.money, m);
  assert.equal(g.food.length, 0);
});
test("Ulysses launches reflectable missile which returns damage", () => {
  const g = new Game(defaults),
    a = g.spawnAlien("ulysses");
  a.shot = 5;
  g.step(0.01);
  const p = g.projectiles[0];
  assert(p.reflectable);
  p.x = 400;
  p.y = 100;
  g.click(p.x, p.y);
  assert.equal(p.hostile, false);
  p.x = a.x;
  p.y = a.y;
  const hp = a.hp;
  g.step(0.01);
  assert(a.hp < hp);
});
test("Cyrax summons real MiniSylvester with independent hit points", () => {
  const g = new Game(defaults, 20);
  g.aliens[0].summon = 13;
  g.step(0.01);
  assert(g.aliens.some((a) => a.id === "smallsylv"));
  assert(g.visuals.some((v) => v.type === "warp"));
});
test("Bilaterus has two attackable head target positions", () => {
  const g = new Game(defaults),
    a = g.spawnAlien("bilaterus");
  assert.equal(g.alienTargets(a).length, 2);
  const head = g.alienTargets(a)[0],
    hp = a.hp;
  g.click(head.x, head.y);
  assert(a.hp < hp);
});
test("star potion drops and only transforms after being eaten", () => {
  const g = new Game(defaults, 5);
  g.fish = g.fish.slice(0, 1);
  const f = g.fish[0];
  f.grown = 2;
  f.hunger = 25;
  g.potionCharges = 1;
  g.click(f.x, f.y);
  assert(!f.starred);
  assert.equal(g.food[0].foodType, "potion");
  g.step(0.01);
  assert(f.starred);
});
test("death, growth and hatch expose timed visual state", () => {
  const g = new Game(defaults);
  g.fish[0].hunger = 999;
  g.step(0.01);
  assert(g.visuals.some((v) => v.type === "death"));
  g.money = 10000;
  g.buy("egg");
  g.buy("egg");
  g.buy("egg");
  assert(g.visuals.some((v) => v.type === "hatch"));
  for (let i = 0; i < 50; i++) g.step(0.05);
  assert.equal(g.visuals.length, 0);
});
test("virtual fish supports supplied exotic diet and keeps metadata on restore", () => {
  const g = new Game(defaults, 0, 1, {
    mode: "virtual",
    virtualFish: [
      {
        type: "guppy",
        name: "Example",
        variant: "custom",
        customDiet: "pizza",
        hunger: 30,
        x: 300,
        y: 200,
      },
    ],
  });
  assert(g.setFeedType("pizza"));
  g.click(300, 200);
  g.step(0.01);
  assert(g.fish[0].hunger < 10);
  const r = Game.restore(defaults, g.serialize());
  assert.equal(r.fish[0].customDiet, "pizza");
  assert.equal(r.fish[0].variant, "custom");
});
test("right click scare changes virtual fish state, not mortality", () => {
  const g = new Game(defaults, 0, 1, {
    mode: "virtual",
    virtualFish: [{ type: "guppy", x: 300, y: 200 }],
  });
  assert(g.scareFish(250, 200));
  assert.equal(g.fish[0].mood, "scared");
  assert(g.fish[0].scaredUntil > 0);
});
test("virtual fast and voracious traits affect motion and hunger", () => {
  const a = new Game(defaults, 0, 1, {
      mode: "virtual",
      virtualFish: [{ type: "guppy", x: 300, y: 200, dir: 1, hunger: 10 }],
    }),
    b = new Game(defaults, 0, 1, {
      mode: "virtual",
      virtualFish: [
        { type: "guppy", x: 300, y: 200, dir: 1, hunger: 10, trait: "fast" },
      ],
    });
  a.step(0.05);
  b.step(0.05);
  assert(b.fish[0].x - a.fish[0].x > 1);
  b.fish[0].trait = "voracious";
  const before = b.fish[0].hunger;
  b.step(0.05);
  assert(b.fish[0].hunger - before > 0.09);
});
test("Cookie feeds exotic fish using their actual custom diet", () => {
  const g = new Game(defaults, 0, 1, {
    mode: "virtual",
    virtualFish: [
      {
        type: "beetlemuncher",
        variant: "cookie",
        x: 100,
        y: 100,
        abilityTimer: 13,
      },
      { type: "guppy", customDiet: "icecream", x: 500, y: 300, hunger: 30 },
    ],
  });
  g.step(0.01);
  assert(g.food.some((f) => f.foodType === "icecream"));
});
test("guppy king is reachable through configured adult age and real meals", () => {
  const c = clone(defaults);
  c.modes.kingAgeSeconds = 1;
  c.modes.kingMeals = 1;
  const g = new Game(c);
  g.fish = g.fish.slice(0, 1);
  const f = g.fish[0];
  f.grown = 2;
  f.hunger = 20;
  g.click(f.x, f.y);
  g.step(0.01);
  assert.equal(f.lifetimeMeals, 1);
  for (let i = 0; i < 22; i++) g.step(0.05);
  assert.equal(f.king, true);
  assert(g.visuals.some((v) => v.type === "growth"));
  f.coin = 99;
  g.step(0.01);
  assert(g.coins.some((c) => c.value === 200));
});
test("king eligibility does not convert juveniles, star fish, or fish without sufficient meals", () => {
  const c = clone(defaults);
  c.modes.kingAgeSeconds = 1;
  c.modes.kingMeals = 2;
  for (const state of [
    { grown: 1, lifetimeMeals: 9 },
    { grown: 2, lifetimeMeals: 1 },
    { grown: 2, lifetimeMeals: 9, starred: true },
  ]) {
    const g = new Game(c);
    Object.assign(g.fish[0], state, { adultAge: 5 });
    g.step(0.01);
    assert(!g.fish[0].king);
  }
});
test("king age and meal counters survive save restore", () => {
  const g = new Game(defaults);
  g.fish[0].adultAge = 599;
  g.fish[0].lifetimeMeals = 20;
  g.fish[0].grown = 2;
  const r = Game.restore(defaults, g.serialize());
  for (let i = 0; i < 22; i++) r.step(0.05);
  assert(r.fish[0].king);
});
test("combined traits and Rocky ultravore diet survive engine roundtrip", () => {
  const g = new Game(defaults, 0, 1, {
    mode: "virtual",
    virtualFish: [
      {
        type: "guppy",
        variant: "rocky",
        traits: ["voracious", "musical"],
        customDiet: "ultravore",
        x: 300,
        y: 200,
        hunger: 30,
      },
    ],
  });
  assert(g.hasFishTrait(g.fish[0], "musical"));
  assert(g.setFeedType("ultravore"));
  g.click(300, 200);
  g.step(0.01);
  assert(g.fish[0].hunger < 10);
  assert.equal(g.fish.length, 1);
  const r = Game.restore(defaults, g.serialize());
  assert.deepEqual(r.fish[0].traits, ["voracious", "musical"]);
  assert.equal(r.feedType, "ultravore");
});
test("default final battle is pet survival and explicitly excludes Angie", () => {
  const g = new Game(defaults, 20);
  assert(g.bossSurvival);
  assert.equal(g.pets.length, 19);
  assert(!g.pets.some((p) => p.id === "angie"));
  assert.equal(g.fish.length, 0);
  g.step(0.01);
  assert.equal(g.status, "playing");
  assert.deepEqual(g.shopKeys(), ["weapon"]);
});
test("boss bite kills pets and final pet death loses the battle", () => {
  const g = new Game(defaults, 20);
  const p = g.pets[0];
  for (const other of [...g.pets].slice(1)) g.damagePet(other);
  const a = g.aliens[0];
  a.x = p.x;
  a.y = p.y;
  a.bite = 99;
  g.step(0.01);
  assert.equal(g.status, "lost");
  assert.equal(g.pets.length, 0);
  assert.equal(g.deadPets.length, 19);
  assert(g.deadPets.every((p) => p.alive === false && p.health === 0));
});
test("custom boss levels keep their original fish-survival rules", () => {
  const c = clone(defaults);
  c.levels[20].id = "custom_boss";
  const g = new Game(c, 20);
  assert(!g.bossSurvival);
  assert.equal(g.fish.length, 8);
  g.fish = [];
  g.step(0.01);
  assert.equal(g.status, "lost");
});
test("boss survivors and dead pets survive save restore and do not resurrect", () => {
  const g = new Game(defaults, 20);
  g.damagePet(g.pets[0]);
  const r = Game.restore(defaults, g.serialize());
  assert.equal(r.pets.length, 18);
  assert.equal(r.deadPets.length, 1);
  assert(r.bossSurvival);
});
