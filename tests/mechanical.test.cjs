const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
function setup() {
  const root = {};
  root.window = root;
  vm.createContext(root);
  for (const f of ["assets", "engine", "mechanical", "progression"])
    vm.runInContext(
      fs.readFileSync(`${__dirname}/../web/${f}.js`, "utf8"),
      root,
    );
  return root;
}
function tick(g, seconds) {
  for (let i = 0; i < seconds * 20; i++) g.step(0.05);
}
test("expansion adds six valid independent levels, three fish and two pets", () => {
  const w = setup(),
    c = w.Aqua.clone(w.Aqua.defaults);
  assert.equal(c.levels.length, 27);
  assert.equal(w.Aqua.PETS.length, 26);
  assert.equal(Object.keys(w.Aqua.FISH_TYPES).length, 10);
  assert(w.Aqua.validate(c, w.BASE_ASSETS));
  const p = w.Progression.newProfile("test");
  assert(w.Progression.unlocked(p, c, "adventure", 21));
  assert(!w.Progression.unlocked(p, c, "adventure", 22));
  assert(!w.Progression.unlocked(p, c, "challenge"));
});
test("append-only migration preserves custom level indexes and existing settings", () => {
  const w = setup(),
    c = w.Aqua.clone(w.Aqua.defaults);
  c.levels = c.levels.slice(0, 21);
  c.levels.push({ ...c.levels[0], id: "mine" });
  delete c.mechanicalRevision;
  delete c.mechanical;
  c.settings.coinValue = 47;
  assert(w.Mechanical.migrate(c));
  assert.equal(c.levels[21].id, "mine");
  assert.equal(c.levels[22].id, "mech_1");
  assert.equal(c.settings.coinValue, 47);
  assert(!w.Mechanical.migrate(c));
  assert.equal(c.levels.length, 28);
});
test("first-clear rewards grant pets and backgrounds once, no bonus crossover", () => {
  const w = setup(),
    c = w.Aqua.defaults,
    p = w.Progression.newProfile("test");
  let total = 200;
  for (let i = 21; i < 27; i++) {
    const g = new w.Aqua.Game(c, i);
    g.runId = "clear" + i;
    g.status = "won";
    const r = w.Progression.settle(p, c, g, w.Aqua.PETS);
    total += c.levels[i].rewardShells;
    assert.equal(r.bonus, false);
    assert.equal(p.shells, total);
    assert(w.Progression.settle(p, c, g, w.Aqua.PETS).duplicate);
    g.runId += "repeat";
    assert.equal(w.Progression.settle(p, c, g, w.Aqua.PETS).reward, 0);
  }
  assert(p.unlockedPets.includes("rivet"));
  assert(p.unlockedPets.includes("lumen"));
  assert(p.backgrounds.includes("mech_harbor"));
  assert(p.backgrounds.includes("mech_reactor"));
  assert(!w.Progression.adventureComplete(p, c));
});
test("all generated PNGs have declared grids and nonempty frame bytes", () => {
  const w = setup();
  for (const [id, a] of Object.entries(w.Mechanical.assets)) {
    const b = fs.readFileSync(`${__dirname}/../web/${a.src}`);
    assert.equal(b.subarray(1, 4).toString(), "PNG");
    assert.equal(b.readUInt32BE(16), a.width, id);
    assert.equal(b.readUInt32BE(20), a.height, id);
    assert.equal(a.width % a.cols, 0);
    assert.equal(a.height % a.rows, 0);
  }
});
test("all four mechanical currencies are actual collectible in-run money", () => {
  const w = setup(),
    c = w.Aqua.clone(w.Aqua.defaults);
  c.settings.coinInterval = 1;
  c.levels[21].waveSeconds = 3600;
  for (let tier = 0; tier < 4; tier++) {
    const g = new w.Aqua.Game(c, 21);
    g.fish = [];
    g.addFish("copperfin", { grown: tier, hunger: 0, coin: 2 });
    g.step(0.05);
    const coin = g.coins[0];
    assert(coin);
    assert.equal(coin.currencyAsset, "mech_currency");
    assert.equal(coin.value, c.mechanical.currencyValues[tier]);
    const old = g.money;
    g.collect(coin);
    assert.equal(g.money - old, c.mechanical.currencyValues[tier]);
    assert.equal(g.shells, 0);
  }
});
test("fish stats affect metabolism, growth and production; editor price reaches shop", () => {
  const w = setup(),
    c = w.Aqua.clone(w.Aqua.defaults);
  c.mechanical.fish.copperfin.price = 321;
  c.mechanical.fish.copperfin.growth = 0.8;
  const g = new w.Aqua.Game(c, 21);
  g.fish = [];
  const f = g.addFish("copperfin", { hunger: 15, x: 300, y: 200 });
  g.food.push({ x: 300, y: 200, foodType: "food", life: 10 });
  g.step(0.05);
  assert.equal(f.grown, 0.8);
  assert.equal(g.price("copperfin"), 321);
  assert(g.shopKeys().includes("voltfin"));
  const h = new w.Aqua.Game(c, 21);
  h.fish = [];
  const a = h.addFish("copperfin", { hunger: 0 }),
    b = h.addFish("voltfin", { hunger: 0 });
  tick(h, 1);
  assert(b.hunger > a.hunger * 1.5);
});
test("Rivet collects and Lumen actually repairs fish and intercepts hostile shots", () => {
  const w = setup(),
    g = new w.Aqua.Game(w.Aqua.defaults, 21, 1, { pets: ["rivet", "lumen"] });
  g.coins = [];
  const r = g.pets.find((p) => p.id === "rivet");
  g.drop(r.x, r.y, 75);
  const money = g.money;
  g.petStep(0.05);
  assert.equal(g.money, money + 75);
  const l = g.pets.find((p) => p.id === "lumen");
  l.timer = 12;
  g.fish[0].hunger = 50;
  g.projectiles.push({ hostile: true });
  g.petStep(0.05);
  assert.equal(g.fish[0].hunger, 28);
  assert.equal(g.projectiles.length, 0);
});
test("habitat upgrades debit once, cap at three and apply only to virtual economy", () => {
  const w = setup(),
    p = w.Progression.newProfile("test");
  assert(w.Mechanical.upgrade(p, "capacity"));
  assert.equal(p.shells, 0);
  assert.equal(w.Progression.displayCapacity(p), 14);
  assert(!w.Mechanical.upgrade(p, "capacity"));
  p.shells = 20000;
  for (let i = 0; i < 3; i++) assert(w.Mechanical.upgrade(p, "reactor"));
  assert(!w.Mechanical.upgrade(p, "reactor"));
  assert(!w.Mechanical.upgrade(p, "unknown"));
  const c = w.Aqua.clone(w.Aqua.defaults);
  c.modes.virtualShellInterval = 2;
  const g = new w.Aqua.Game(c, 0, 1, {
    mode: "virtual",
    habitat: { capacity: 0, reactor: 3, filter: 3 },
    virtualFish: [{ type: "copperfin", hunger: 0, coin: 0 }],
  });
  tick(g, 1.5);
  assert.equal(g.coins.length, 1);
  assert.equal(g.coins[0].kind, "shell");
  assert(g.fish[0].hunger < 1);
  const roundtrip = w.Aqua.Game.restore(c, g.serialize());
  assert.equal(roundtrip.habitat.reactor, 3);
  const classic = new w.Aqua.Game(c, 0, 1, {
    habitat: { capacity: 0, reactor: 3, filter: 3 },
  });
  tick(classic, 1);
  assert(classic.fish[0].hunger >= 10.99);
});
test("mechanical fish stay available in shop and inventory through serialized profile", () => {
  const w = setup(),
    c = w.Aqua.defaults,
    p = w.Progression.newProfile("test");
  p.shells = 5000;
  const offers = w.Progression.offers(
    p,
    c,
    w.Aqua.FISH_TYPES,
    w.Aqua.PETS,
    100000000,
  );
  for (const id of ["copperfin", "voltfin", "vaultfin"]) {
    const o = offers.find((o) => o.id === "mech_" + id);
    assert(o);
    assert(w.Progression.purchase(p, o, id));
  }
  const saved = JSON.parse(JSON.stringify(p));
  assert.equal(saved.inventory.length, 3);
  assert(saved.inventory.every((f) => f.active));
});
test("invalid tuning, rewards and habitat save inputs are rejected", () => {
  const w = setup();
  for (const mutate of [
    (c) => (c.mechanical.currencyValues[0] = -1),
    (c) => (c.mechanical.repairSeconds = 0),
    (c) => (c.mechanical.fish.copperfin.production = Infinity),
    (c) => (c.levels[21].rewardShells = 1e9),
  ]) {
    const c = w.Aqua.clone(w.Aqua.defaults);
    mutate(c);
    assert.throws(() => w.Aqua.validate(c, w.BASE_ASSETS));
  }
  const g = new w.Aqua.Game(w.Aqua.defaults, 21);
  const s = g.serialize();
  s.habitat.reactor = 100;
  assert.throws(() => w.Aqua.Game.restore(w.Aqua.defaults, s));
});
test("six expansion levels can settle by buying objectives through the actual shop", () => {
  const w = setup(),
    c = w.Aqua.defaults;
  for (let level = 21; level < 27; level++) {
    const g = new w.Aqua.Game(c, level);
    g.money = 100000;
    for (let i = 0; i < g.stage.eggPieces; i++) assert(g.buy("egg"));
    assert.equal(g.status, "won");
    assert.equal(g.eggs, 3);
  }
});
test("normal-difficulty expansion clears using only feed, collect, attack and shop inputs", () => {
  const report = [];
  for (const seed of [17, 2026, 731]) {
    const w = setup();
    let state = seed;
    w.Math = Object.create(Math);
    w.Math.random = () =>
      (state = (1664525 * state + 1013904223) >>> 0) / 4294967296;
    for (let level = 21; level < 27; level++) {
      const g = new w.Aqua.Game(w.Aqua.defaults, level, 1);
      let step = 0;
      while (g.status === "playing" && g.time < 600) {
        if (step % 20 === 0) {
          for (const a of [...g.aliens])
            for (let hit = 0; hit < 12 && g.aliens.includes(a); hit++)
              g.click(a.x, a.y);
          for (const coin of [...g.coins]) g.click(coin.x, coin.y);
          if (g.money >= g.price("egg")) g.buy("egg");
        }
        if (step % 40 === 0)
          for (const f of g.fish.filter((f) => f.hunger > 12))
            g.click(f.x, Math.max(35, f.y - 8));
        g.step(0.05);
        step++;
      }
      assert.equal(g.status, "won", `${g.stage.id} seed ${seed}`);
      report.push({
        level: g.stage.id,
        seed,
        difficulty: 1,
        time: +g.time.toFixed(2),
        money: g.money,
        survivors: g.fish.length,
        status: g.status,
      });
    }
  }
  fs.writeFileSync(
    `${__dirname}/mechanical-playthrough.json`,
    JSON.stringify(
      {
        note: "Automated high-frequency input controller; not human playtime or difficulty evidence",
        runs: report,
      },
      null,
      2,
    ) + "\n",
  );
});

test('feeding crosses two visually distinct growth rows and survives save restoration',()=>{
 const w=setup(),c=w.Aqua.defaults;
 for(const type of ['copperfin','voltfin','vaultfin']){
  const g=new w.Aqua.Game(c,21);g.fish=[];const f=g.addFish(type,{grown:.99,hunger:15,x:400,y:200});
  assert.equal(w.Mechanical.growthStage(f),0);
  g.food.push({x:f.x,y:f.y,foodType:'food',life:14});g.step(.05);assert.equal(w.Mechanical.growthStage(f),1);
  f.grown=1.99;f.hunger=15;g.food.push({x:f.x,y:f.y,foodType:'food',life:14});g.step(.05);assert.equal(w.Mechanical.growthStage(f),2);
  const restored=w.Aqua.Game.restore(c,g.serialize());assert.equal(w.Mechanical.growthStage(restored.fish[0]),2);assert.equal(w.BASE_ASSETS[type].rows,3);assert.equal(w.BASE_ASSETS[type].cols,4);
 }
});
