const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
async function boot(seed = {}) {
  const { Window } = await import("happy-dom");
  const w = new Window({
    url: "https://coral.local",
    settings: {
      disableCSSFileLoading: true,
      disableJavaScriptFileLoading: true,
      enableJavaScriptEvaluation: true,
    },
  });
  w.document.write(
    fs.readFileSync(path.join(__dirname, "../web/index.html"), "utf8"),
  );
  w.HTMLCanvasElement.prototype.getContext = () =>
    new Proxy(
      {},
      {
        get: (o, k) => o[k] || (() => {}),
        set: (o, k, v) => ((o[k] = v), true),
      },
    );
  w.Image = class {
    width = 800;
    height = 400;
    set src(v) {
      this._src = v;
      queueMicrotask(() => this.onload?.());
    }
    get src() {
      return this._src;
    }
  };
  w.Audio = class extends w.EventTarget {
    paused = true;
    currentTime = 0;
    play() {
      this.paused = false;
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
    }
  };
  w.requestAnimationFrame = () => 0;
  w.confirm = () => true;
  for (const [key, value] of Object.entries(seed))
    w.localStorage.setItem(key, JSON.stringify(value));
  w.__context = vm.createContext(w);
  for (const name of [
    "assets",
    "music/manifest",
    "music/fishsongs",
    "audio",
    "engine",
    "mechanical",
    "fish-layers",
    "fish-appearance",
    "progression",
    "shop-layout",
    "locale",
    "app",
    "workshop",
  ])
    vm.runInContext(
      fs.readFileSync(path.join(__dirname, "../web/" + name + ".js"), "utf8"),
      w.__context,
    );
  await new Promise((r) => setTimeout(r, 30));
  return w;
}
const run = (w, s) => vm.runInContext(s, w.__context);
test("menu exposes four modes; adventure chooser and pet selection launch actual game", async () => {
  const w = await boot();
  assert.equal(w.document.querySelectorAll("[data-mode]").length, 4);
  w.document.querySelector('[data-mode="adventure"]').click();
  assert(
    w.document.querySelector("#pageContent").textContent.includes("水族箱 1"),
  );
  w.document.querySelector("#pageContent .card button").click();
  assert(w.document.querySelector("#pageTitle").textContent.includes("宠物"));
  w.document.querySelector("#pageContent .toolbar button").click();
  assert.equal(run(w, "game.mode"), "adventure");
  assert.equal(w.document.querySelector("#gameScreen").hidden, false);
  w.happyDOM.abort();
});
test("language updates home, mode and editor", async () => {
  const w = await boot();
  const s = w.document.querySelector("#language");
  s.value = "en";
  s.dispatchEvent(new w.Event("change"));
  assert.equal(
    w.document.querySelector('[data-mode="challenge"]').textContent,
    "Challenge",
  );
  w.document.querySelector("#manage").click();
  assert(w.document.querySelector("#tabs").textContent.includes("Mode rules"));
  w.happyDOM.abort();
});
test("all four modes and bonus render distinct runtime and settle rewards", async () => {
  const w = await boot();
  for (const mode of [
    "adventure",
    "timeTrial",
    "challenge",
    "virtual",
    "bonus",
  ]) {
    run(w, `startGame('${mode}',0)`);
    assert.equal(run(w, "game.mode"), mode);
    assert.equal(w.document.querySelector("#gameScreen").hidden, false);
    if (mode === "timeTrial") assert.equal(run(w, "game.timeLeft"), 300);
    if (mode === "virtual")
      assert.equal(w.document.querySelector("#virtualBar").hidden, false);
  }
  run(w, "game.shells=45; game.status='won';hud()");
  assert.equal(run(w, "profile().shells"), 245);
  w.happyDOM.abort();
});
test("shop purchase and fish ownership feed virtual tank", async () => {
  const w = await boot();
  run(
    w,
    "const testOffer=P.offers(profile(),config,FISH_TYPES,PETS)[0];P.purchase(profile(),testOffer,'Bubbles');openVirtual()",
  );
  assert.equal(run(w, "game.fish.length"), 1);
  assert.equal(run(w, "game.fish[0].name"), "Bubbles");
  run(w, "fishPage()");
  assert(
    w.document.querySelector("#pageContent").textContent.includes("Bubbles"),
  );
  w.happyDOM.abort();
});
test("editor modes fields and monster behavior are bound", async () => {
  const w = await boot();
  w.document.querySelector("#manage").click();
  run(w, "tab='modes';renderEditor()");
  assert(w.document.querySelector("#editor").textContent.includes("限时秒数"));
  run(w, "tab='monsters';renderEditor()");
  assert(w.document.querySelector('[data-field="behavior"]'));
  w.happyDOM.abort();
});
test("profile backups roundtrip and corrupted schema rejected", async () => {
  const w = await boot();
  run(
    w,
    "checkBackup({format:'coral-workshop-save',version:2,db:clone(db),config:clone(config)})",
  );
  assert.throws(() => run(w, "checkBackup({format:'wrong'})"));
  w.happyDOM.abort();
});

test("v0.1 config with extra custom level upgrades to full campaign without losing custom content", async () => {
  const { defaults, clone } = require("../web/engine");
  const c = clone(defaults);
  c.levels = ["reef", "ruins", "deep", "custom_user"].map((id) => ({
    ...c.levels[0],
    id,
  }));
  c.monsters.push({ ...c.monsters[0], id: "my_alien" });
  const w = await boot({ "aqua.config": c });
  assert.equal(run(w, "config.levels.length"), 28);
  assert.equal(run(w, "config.levels[27].id"), "custom_user");
  assert(run(w, "config.monsters.some(m=>m.id==='my_alien')"));
  w.happyDOM.abort();
});
test("language switch translates virtual toolbar and settled result without double reward", async () => {
  const w = await boot();
  run(w, "startGame('virtual',0)");
  const s = w.document.querySelector("#language");
  s.value = "en";
  s.dispatchEvent(new w.Event("change"));
  assert(
    w.document
      .querySelector("#virtualBar")
      .textContent.includes("Fish Emporium"),
  );
  run(w, "startGame('bonus',0);game.shells=20;game.status='won';hud()");
  const old = run(w, "profile().shells");
  s.value = "zh";
  s.dispatchEvent(new w.Event("change"));
  assert.equal(run(w, "profile().shells"), old);
  assert.equal(w.document.querySelector("#result").textContent, "水域守护成功");
  w.happyDOM.abort();
});
test("bonus invitation survives menu and final boss bonus returns to first adventure level", async () => {
  const w = await boot();
  run(
    w,
    "profile().completed=config.levels.slice(0,20).map(l=>l.id);startGame('adventure',20);game.status='won';hud();home();modePage('adventure')",
  );
  assert(
    w.document.querySelector("#pageContent").textContent.includes("进入奖励关"),
  );
  assert.equal(run(w, "profile().pendingBonus.level"), 0);
  run(w, "startGame('bonus',profile().pendingBonus.level)");
  assert.equal(run(w, "game.level"), 0);
  assert.equal(run(w, "profile().pendingBonus"), null);
  w.happyDOM.abort();
});
test("two-player menu opens during live virtual session", async () => {
  const w = await boot();
  run(
    w,
    "const other=P.newProfile('QA');db.profiles.push(other);db.active=other.id;startGame('virtual',0)",
  );
  w.document.querySelector("#profile").click();
  assert.equal(w.document.querySelector("#modal").open, true);
  assert(
    w.document.querySelector("#modalBody").textContent.includes("转赠贝壳"),
  );
  w.happyDOM.abort();
});
test("fish details expose original metadata fields and 72 musical scores", async () => {
  const w = await boot();
  run(
    w,
    "fishDetails({uid:'test',type:'guppy',name:'Musician',trait:'musical',price:100,birthDate:'2026-11-27',songId:'furelise'})",
  );
  assert.equal(
    w.document.querySelector("#modalBody select").options.length,
    72,
  );
  assert(
    w.document.querySelector("#modalBody").textContent.includes("出生日期"),
  );
  w.happyDOM.abort();
});
test("screensaver snapshot includes active owner, fish palette and purchase-gated devices", async () => {
  const w = await boot();
  run(
    w,
    "profile().inventory.push({uid:'color',type:'guppy',active:true,appearance:{body:[1,2,3],fin:[3,2,1]}});profile().virtualOptions.showAttractor=true",
  );
  assert.equal(run(w, "screenSaverSnapshot().fish.length"), 1);
  assert.equal(run(w, "screenSaverSnapshot().options.alienAttractor"), false);
  assert.equal(
    run(w, "screenSaverSnapshot().profileId"),
    run(w, "profile().id"),
  );
  w.happyDOM.abort();
});
test("shop has one scene only; each visible offer is its own real purchase target", async () => {
  const w = await boot();
  run(w, "profile().shells=1000;storePage()");
  assert.equal(
    w.document.querySelectorAll("#pageContent .grid,#pageContent .card").length,
    0,
  );
  const buttons = [
    ...w.document.querySelectorAll("#shopScene [data-offer-id]"),
  ];
  assert.equal(
    new Set(buttons.map((b) => b.dataset.offerId)).size,
    buttons.length,
  );
  const fish = buttons.find((b) => b.dataset.offerId === "fish0");
  fish.click();
  assert.equal(w.document.querySelector("#modal").open, true);
  const input = w.document.querySelector("#modalBody input");
  input.value = "Slot purchase";
  w.document.querySelector("#modalBody button").click();
  assert.equal(run(w, "profile().inventory.at(-1).name"), "Slot purchase");
  assert(
    w.document
      .querySelector('[data-offer-id="fish0"]')
      .classList.contains("sold"),
  );
  w.happyDOM.abort();
});
test("unaffordable shop slots remain readable and clicking them never opens a buy dialog", async () => {
  const w = await boot();
  run(w, "profile().shells=0;storePage()");
  const b = w.document.querySelector('[data-offer-id="fish0"]');
  assert.equal(b.disabled, false);
  assert(b.classList.contains("poor"));
  b.click();
  assert.equal(w.document.querySelector("#modal").open, false);
  assert.equal(run(w, "profile().inventory.length"), 0);
  w.happyDOM.abort();
});

test("mechanical chapter UI launches its real map and expansion supply slots", async () => {
  const w = await boot();
  run(w, "modePage('adventure','mechanical')");
  assert.equal(w.document.querySelectorAll("#pageContent .card").length, 6);
  const b = w.document.querySelector("#pageContent .card button");
  assert.equal(b.disabled, false);
  b.click();
  w.document.querySelector("#pageContent .toolbar button").click();
  assert.equal(run(w, "game.stage.id"), "mech_1");
  assert.equal(run(w, "game.fish[0].type"), "copperfin");
  assert(w.document.querySelector("#shop").textContent.includes("电鳍鱼"));
  w.happyDOM.abort();
});
test("habitat UI upgrades persist, debit shared shells and reflect capacity in virtual tank", async () => {
  const w = await boot();
  run(w, "habitatPage()");
  w.document.querySelector('[data-habitat="capacity"]').click();
  assert.equal(run(w, "profile().shells"), 0);
  assert.equal(run(w, "profile().habitat.capacity"), 1);
  assert(w.document.querySelector("#pageContent").textContent.includes("14"));
  run(w, "openVirtual()");
  assert.equal(run(w, "game.habitat.capacity"), 1);
  const data = JSON.parse(w.localStorage.getItem("aqua.library.v2"));
  assert.equal(data.profiles[0].habitat.capacity, 1);
  w.happyDOM.abort();
});
test("mechanical workshop values save and affect next game; English paths localize", async () => {
  const w = await boot();
  w.document.querySelector("#manage").click();
  run(w, "tab='mechanical';renderEditor()");
  const input = w.document.querySelector('[data-field="magnetSpeed"]');
  input.value = "210";
  input.dispatchEvent(new w.Event("input"));
  w.document.querySelector("#saveConfig").click();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(run(w, "config.mechanical.magnetSpeed"), 210);
  run(w, "lang='en';habitatPage()");
  assert(
    w.document
      .querySelector("#pageTitle")
      .textContent.includes("Aquarium development"),
  );
  assert(
    !w.document.querySelector("#pageContent").textContent.includes("贝壳"),
  );
  w.happyDOM.abort();
});
test("v0.3 migration appends expansion without moving a custom level or its saved index", async () => {
  const { defaults, clone } = require("../web/engine");
  const c = clone(defaults);
  c.levels.push({ ...c.levels[0], id: "custom_v03" });
  c.contentRevision = 3;
  const w = await boot({ "aqua.config": c });
  assert.equal(run(w, "config.levels[21].id"), "custom_v03");
  assert.equal(run(w, "config.levels[22].id"), "mech_1");
  assert(w.localStorage.getItem("aqua.config.v03"));
  w.happyDOM.abort();
});
test('mechanical fish details and catalog expose three actual growth stages',async()=>{
 const w=await boot();run(w,"fishDetails({type:'voltfin',name:'Growth QA',grown:1.4,price:450,trait:'normal'})");assert(w.document.querySelector('#modal').textContent.includes('成长期'));assert.equal(w.document.querySelectorAll('#modal .growthPhase').length,3);assert.equal(w.document.querySelector('#modal .growthPhase.active small').textContent,'成长期');run(w,"$('modal').close();habitatPage()");assert.equal(w.document.querySelectorAll('#pageContent .growthGallery').length,3);w.happyDOM.abort();
});
