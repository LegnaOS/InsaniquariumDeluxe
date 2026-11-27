"use strict";
const $ = (id) => document.getElementById(id),
  { Game, defaults, validate, clone, PETS, FISH_TYPES } = Aqua,
  P = Progression;
let lang = localStorage.getItem("aqua.lang") || "zh";
if (!words[lang]) lang = "zh";
const t = (k) => words[lang][k] || k;
const el = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};
const btn = (text, fn, cls) => {
  const b = el("button", text, cls);
  b.onclick = fn;
  return b;
};
let legacyMigrated = false;
let legacyLevelMap = [];
let config = clone(defaults),
  db,
  prefs = { music: 0.25, sfx: 0.4, difficulty: 1, customCursor: true },
  game = null,
  screen = "home",
  pageRoute = null,
  paused = false,
  images = {},
  pendingStart = null,
  showcase = false,
  settlement = null,
  virtualBanked = 0;
try {
  const saved = JSON.parse(localStorage.getItem("aqua.config"));
  if (saved) {
    validate(saved, BASE_ASSETS);
    config = saved;
    config.modes = { ...clone(defaults.modes), ...config.modes };
    if (config.levels.some((l) => ["reef", "ruins", "deep"].includes(l.id))) {
      legacyMigrated = true;
      localStorage.setItem("aqua.config.v01", JSON.stringify(config));
      const originalLevels = config.levels;
      const custom = originalLevels.filter(
        (l) => !["reef", "ruins", "deep"].includes(l.id),
      );
      legacyLevelMap = originalLevels.map((l) =>
        ["reef", "ruins", "deep"].includes(l.id)
          ? { reef: 0, ruins: 5, deep: 10 }[l.id]
          : 21 + custom.indexOf(l),
      );
      config.levels = [...clone(defaults.levels), ...custom];
      const old = new Map(config.monsters.map((m) => [m.id, m]));
      config.monsters = clone(defaults.monsters).map((m) => ({
        ...m,
        ...old.get(m.id),
        behavior: m.behavior,
      }));
      for (const [id, m] of old)
        if (!config.monsters.some((n) => n.id === id)) config.monsters.push(m);
      localStorage.setItem("aqua.config", JSON.stringify(config));
    }
  }
} catch (e) {
  console.error(e);
}
config.modes = {
  ...clone(defaults.modes),
  storeRefreshHours: 24,
  storeRefreshPrice: 25,
  ...config.modes,
};
try {
  const saved = JSON.parse(localStorage.getItem("aqua.library.v2"));
  if (saved && Array.isArray(saved.profiles) && saved.profiles.length)
    db = saved;
} catch (e) {
  console.error(e);
}
if (db && legacyMigrated) {
  const ids = { reef: "tank1_1", ruins: "tank2_1", deep: "tank3_1" };
  for (const p of [...db.profiles, ...(db.archived || [])]) {
    p.completed = p.completed.map((id) => ids[id] || id);
    for (const save of Object.values(p.saves))
      save.level = legacyLevelMap[save.level] ?? save.level;
  }
}
if (!db) {
  const p = P.newProfile(lang === "zh" ? "玩家一" : "Player 1");
  db = { version: 2, active: p.id, profiles: [p], archived: [] };
  try {
    const old = JSON.parse(localStorage.getItem("aqua.save"));
    if (old) {
      localStorage.setItem("aqua.save.v01", JSON.stringify(old));
      old.level = legacyLevelMap[old.level] ?? [0, 5, 10][old.level] ?? 0;
      old.mode = "adventure";
      p.saves.adventure = old;
      if (old.status === "won") {
        p.completed.push(config.levels[old.level].id);
        if (PETS[old.level]) p.unlockedPets.push(PETS[old.level].id);
      }
    }
  } catch {}
}
if (!db.profiles.some((p) => p.id === db.active)) db.active = db.profiles[0].id;
db.archived = db.archived || [];
try {
  Object.assign(prefs, JSON.parse(localStorage.getItem("aqua.prefs")) || {});
} catch {}
const profile = () => db.profiles.find((p) => p.id === db.active);
function toast(message) {
  $("toast").textContent = message;
  $("toast").style.display = "block";
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => ($("toast").style.display = "none"), 3500);
}
function syncVirtual() {
  if (!game || game.mode !== "virtual") return;
  const p = profile(),
    earned = Math.max(0, game.shells - virtualBanked);
  p.shells += earned;
  virtualBanked = game.shells;
  for (const fish of game.fish) {
    const owned = p.inventory.find((f) => f.uid === fish.uid);
    if (owned) {
      for (const key of [
        "hunger",
        "grown",
        "feedCount",
        "feedDay",
        "x",
        "y",
        "dir",
        "age",
        "coin",
      ])
        if (fish[key] !== undefined) owned[key] = fish[key];
    }
  }
}
function persist() {
  try {
    if (game) {
      syncVirtual();
      if (game.mode !== "virtual")
        profile().saves[game.mode] = game.serialize();
    }
    localStorage.setItem("aqua.library.v2", JSON.stringify(db));
    localStorage.setItem("aqua.prefs", JSON.stringify(prefs));
    localStorage.setItem("aqua.lang", lang);
  } catch (e) {
    toast(t("saveFail") + e.message);
  }
}
function assets() {
  return { ...BASE_ASSETS, ...config.assets };
}
async function loadAssets() {
  await Promise.all(
    Object.entries(assets()).map(
      ([id, a]) =>
        new Promise((resolve, reject) => {
          const im = new Image();
          im.onload = () => {
            images[id] = im;
            resolve();
          };
          im.onerror = () => reject(Error(id));
          im.src = a.src;
        }),
    ),
  );
}
function sprite(ctx, key, x, y, w, h, row = 0, flip = false, frame = 0) {
  const a = assets()[key],
    im = images[key];
  if (!a || !im) return;
  const sw = im.width / a.cols,
    sh = im.height / a.rows;
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(
    im,
    Math.floor(frame % a.cols) * sw,
    Math.floor(row % a.rows) * sh,
    sw,
    sh,
    -w / 2,
    -h / 2,
    w,
    h,
  );
  ctx.restore();
}
function icon(key, row = 0) {
  const c = document.createElement("canvas");
  c.width = 120;
  c.height = 96;
  sprite(c.getContext("2d"), key, 60, 48, 90, 90, row);
  return c;
}
function preview(key) {
  const im = el("img", undefined, "bgpreview");
  im.src = assets()[key]?.src || "";
  im.alt = key;
  return im;
}
const audio = {};
let musicCtx = null,
  musicTimer = null;
function sound(key) {
  if (!prefs.sfx) return;
  const aliases = { win: "points", lost: "die", coin: "points" };
  key = aliases[key] || key;
  if (
    ![
      "buy",
      "dropfood",
      "points",
      "hit",
      "die",
      "awooga",
      "bubbles",
      "splash",
      "laser",
      "chomp",
      "gulp",
      "hatch",
      "bonus",
      "roar",
      "explosion",
    ].includes(key)
  )
    return;
  try {
    if (!audio[key]) audio[key] = new Audio("assets/" + key + ".wav");
    audio[key].volume = prefs.sfx;
    audio[key].currentTime = 0;
    audio[key].play().catch(() => {});
  } catch {}
}
// Lightweight generated ambient score; effects use the original local assets.
function music() {
  if (!musicCtx) {
    try {
      musicCtx = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      return;
    }
  }
  if (musicCtx.state === "suspended") musicCtx.resume();
  if (musicTimer) return;
  let note = 0;
  const notes = [196, 246.94, 293.66, 369.99, 329.63, 293.66, 246.94, 220];
  musicTimer = setInterval(() => {
    if (!prefs.music || document.hidden) return;
    const now = musicCtx.currentTime,
      o = musicCtx.createOscillator(),
      g = musicCtx.createGain();
    o.type = "sine";
    o.frequency.value =
      notes[note++ % notes.length] * (game?.aliens.length ? 0.5 : 1);
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(prefs.music * 0.08, now + 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);
    o.connect(g);
    g.connect(musicCtx.destination);
    o.start(now);
    o.stop(now + 1.6);
  }, 750);
}
document.addEventListener("pointerdown", music, { once: true });
function header() {
  document.querySelectorAll("[data-t]").forEach((n) => {
    const value = t(n.dataset.t);
    if (n.textContent !== value) n.textContent = value;
  });
  $("language").value = lang;
  if ($("profile").textContent !== profile().name)
    $("profile").textContent = profile().name;
  $("shellBalance").textContent =
    "◈ " + profile().shells.toLocaleString() + " " + t("shells");
  $("welcomeName").textContent = t("welcome") + profile().name;
  $("welcomeProgress").textContent =
    t("adventure") +
    " " +
    profile().completed.length +
    " / " +
    config.levels.length;
  $("tank").style.cursor = prefs.customCursor ? "crosshair" : "default";
}
function showScreen(name) {
  for (const s of ["home", "page", "game"]) $(s + "Screen").hidden = s !== name;
  screen = name;
  header();
}
function leaveGame() {
  persist();
  paused = true;
  showcase = false;
  document.body.classList.remove("showcase");
  $("showcaseExit").hidden = true;
}
function home() {
  leaveGame();
  pageRoute = null;
  showScreen("home");
}
function page(title, render) {
  leaveGame();
  showScreen("page");
  $("pageTitle").textContent = title;
  $("pageCounter").textContent = "";
  $("pageContent").replaceChildren();
  pageRoute = render;
  render($("pageContent"));
}
function modal(title, render) {
  $("modalTitle").textContent = title;
  $("modalBody").replaceChildren();
  render($("modalBody"));
  if (!$("modal").open) $("modal").showModal();
}
function paragraph(parent, text, cls) {
  const p = el("p", text, cls);
  parent.append(p);
  return p;
}
$("closeModal").onclick = () => $("modal").close();
$("home").onclick = home;
$("resultHome").onclick = home;
document.querySelector(".back").onclick = home;
$("language").onchange = () => {
  lang = $("language").value;
  persist();
  header();
  if (screen === "page" && pageRoute) {
    $("pageContent").replaceChildren();
    pageRoute($("pageContent"));
  }
  if (game) {
    renderShop();
    virtualToolbar();
    hud();
    if (game.status !== "playing") settleGame();
    fitGame();
  }
  if ($("admin").open) renderEditor();
  if ($("modal").open) $("modal").close();
};
function modePage(mode) {
  const render = (body) => {
    $("pageTitle").textContent = t(mode);
    paragraph(
      body,
      t(mode === "timeTrial" ? "trialInfo" : mode + "Info"),
      "notice",
    );
    const p = profile();
    if (mode === "adventure") {
      if (p.saves.bonus?.status === "playing")
        body.append(
          btn(t("resumeGame") + " · " + t("bonus"), () => resume("bonus")),
        );
      else if (p.pendingBonus)
        body.append(
          btn(t("playBonus"), () => startGame("bonus", p.pendingBonus.level)),
        );
    }
    if (p.saves[mode]?.status === "playing") {
      body.append(btn(t("resumeGame"), () => resume(mode)));
    }
    const grid = el("div", undefined, "grid");
    body.append(grid);
    const indices =
      mode === "adventure"
        ? config.levels.map((_, i) => i)
        : [0, 5, 10, 15].filter((i) => i < config.levels.length);
    for (const index of indices) {
      const tank = Math.floor(index / 5);
      const stage = config.levels[index],
        ok = P.unlocked(p, config, mode, mode === "adventure" ? index : tank),
        card = el("div", undefined, "card" + (ok ? "" : " locked"));
      card.append(
        preview(stage.background),
        el(
          "h3",
          mode === "adventure" ? stage[lang] : t("tank") + " " + (tank + 1),
        ),
      );
      if (mode === "adventure")
        paragraph(
          card,
          p.completed.includes(stage.id)
            ? "✓ " + t("completed")
            : stage.boss
              ? t("completeAll")
              : t("egg") + " × " + stage.eggPieces,
        );
      else if (mode === "timeTrial")
        paragraph(
          card,
          Math.floor(config.modes.timeTrialSeconds[tank] / 60) +
            " min · " +
            t("bestMoney") +
            ": " +
            (p.scores.timeTrial[tank] || "—"),
        );
      else
        paragraph(
          card,
          t("shellReward") + ": " + config.modes.challengeRewards[tank],
        );
      const b = btn(ok ? t("choosePets") : t("locked"), () =>
        choosePets({ mode, level: index }),
      );
      b.disabled = !ok;
      card.append(b);
      grid.append(card);
    }
    if (mode !== "adventure")
      paragraph(
        body,
        t(mode === "challenge" ? "unlockChallenge" : "unlockTrial"),
      );
  };
  page(t(mode), render);
}
document
  .querySelectorAll("[data-mode]")
  .forEach(
    (b) =>
      (b.onclick = () =>
        b.dataset.mode === "virtual"
          ? openVirtual()
          : modePage(b.dataset.mode)),
  );
function petLimit(mode) {
  const p = profile();
  return mode === "virtual" && p.upgrades.includes("virtualPetLimit")
    ? 7
    : p.upgrades.includes("petLimit")
      ? 4
      : 3;
}
function choosePets(start, collectionOnly = false) {
  pendingStart = start;
  const mode = start?.mode || "adventure";
  const render = (body) => {
    $("pageTitle").textContent = t(
      collectionOnly ? "petCollection" : "choosePets",
    );
    const p = profile(),
      selected = p.selectedPets
        .filter((id) => p.unlockedPets.includes(id))
        .slice(0, petLimit(mode));
    const bar = el("div", undefined, "toolbar"),
      count = el("strong");
    const refresh = () => {
      count.textContent =
        t("petCount") + ": " + selected.length + " / " + petLimit(mode);
    };
    refresh();
    bar.append(count);
    if (!collectionOnly)
      bar.append(
        btn(t("start"), () => {
          p.selectedPets = [...selected];
          persist();
          startGame(start.mode, start.level);
        }),
      );
    body.append(bar);
    paragraph(body, t(p.unlockedPets.length ? "petHint" : "noPets"), "notice");
    const grid = el("div", undefined, "grid petgrid");
    body.append(grid);
    for (const pet of PETS) {
      const unlocked = p.unlockedPets.includes(pet.id),
        card = el(
          "div",
          undefined,
          "card" +
            (unlocked ? "" : " locked") +
            (selected.includes(pet.id) ? " selected" : ""),
        );
      card.append(icon(pet.asset), el("h3", pet[lang]));
      paragraph(card, pet[lang === "zh" ? "descriptionZh" : "descriptionEn"]);
      const b = btn(
        unlocked
          ? selected.includes(pet.id)
            ? "✓ " + t("petCount")
            : t("add")
          : t("locked"),
        () => {
          const i = selected.indexOf(pet.id);
          if (i >= 0) selected.splice(i, 1);
          else if (selected.length < petLimit(mode)) selected.push(pet.id);
          else return;
          card.classList.toggle("selected", selected.includes(pet.id));
          b.textContent = selected.includes(pet.id)
            ? "✓ " + t("petCount")
            : t("add");
          p.selectedPets = [...selected];
          refresh();
          persist();
        },
      );
      b.disabled = !unlocked;
      card.append(b);
      grid.append(card);
    }
  };
  page(t("choosePets"), render);
}
function startGame(mode, level = 0) {
  leaveGame();
  const p = profile(),
    virtualOptions = {
      ...p.virtualOptions,
      alienAttractor:
        p.upgrades.includes("attractor") && p.virtualOptions.showAttractor,
    };
  game = new Game(config, level, prefs.difficulty, {
    mode,
    pets: p.selectedPets.slice(0, petLimit(mode)),
    unlockedPets: p.unlockedPets,
    virtualFish: p.inventory.filter((f) => f.active),
    virtualOptions,
  });
  game.runId = P.uid();
  if (mode === "bonus") p.pendingBonus = null;
  if (mode === "virtual") {
    game.config.levels[level].background = p.background;
    game.wave = 0;
  }
  settlement = null;
  virtualBanked = 0;
  paused = false;
  showScreen("game");
  renderShop();
  virtualToolbar();
  hud();
  fitGame();
  persist();
}
function resume(mode) {
  leaveGame();
  try {
    game = Game.restore(config, profile().saves[mode]);
    game.runId = game.runId || P.uid();
    paused = false;
    settlement = null;
    showScreen("game");
    renderShop();
    virtualToolbar();
    hud();
    fitGame();
  } catch (e) {
    toast(e.message);
  }
}
function openVirtual() {
  startGame("virtual", 0);
}
function virtualToolbar() {
  const bar = $("virtualBar");
  bar.hidden = game?.mode !== "virtual";
  bar.replaceChildren();
  if (game?.mode === "virtual") {
    const feed = el("select");
    for (const [value, label] of [
      ["food", "feed"],
      ["guppy", "feedGuppy"],
      ["star", "feedStar"],
      ["beetle", "feedBeetle"],
      ["carnivore", "carnivore"],
    ]) {
      const o = el("option", t(label));
      o.value = value;
      feed.append(o);
    }
    feed.value = game.feedType;
    feed.onchange = () => {
      game.setFeedType(feed.value);
      persist();
    };
    bar.append(feed);
    bar.append(
      btn(t("store"), storePage),
      btn(t("fishCollection"), fishPage),
      btn(t("choosePets"), () => choosePets({ mode: "virtual", level: 0 })),
      btn(t("tankOptions"), tankOptions),
      btn(t("showcase"), () => {
        showcase = true;
        document.body.classList.add("showcase");
        $("showcaseExit").hidden = false;
        toast(t("showcaseHint"));
      }),
    );
    if (!game.fish.length) toast(t("noFish"));
  }
}
$("showcaseExit").querySelector("button").onclick = () => {
  showcase = false;
  document.body.classList.remove("showcase");
  $("showcaseExit").hidden = true;
};
function renderShop() {
  const shop = $("shop");
  shop.replaceChildren();
  if (!game) return;
  const keys = game.shopKeys();
  shop.hidden = !keys.length;
  for (const key of keys) {
    const asset =
      key === "fish"
        ? "smallswim"
        : key === "food"
          ? "food"
          : key === "weapon"
            ? "lazergunz"
            : key === "egg"
              ? "eggpieces"
              : key === "pet"
                ? "stinky"
                : key === "starPotion"
                  ? "food"
                  : FISH_TYPES[key]?.asset;
    const row =
      key === "food" ? 1 : key === "starPotion" ? 2 : FISH_TYPES[key]?.row || 0;
    const b = btn(
      "",
      () => {
        if (paused) return;
        if (!game.buy(key)) toast(t("noMoney"));
        if (key === "pet") renderShop();
        hud();
        persist();
      },
      "shopitem",
    );
    b.dataset.buy = key;
    b.append(
      icon(asset, row),
      el("b", t(key === "egg" ? "eggBuy" : key)),
      el("em"),
      el("small"),
    );
    shop.append(b);
  }
  $("petTray").replaceChildren();
  for (const p of game.pets) {
    const info = PETS.find((pet) => pet.id === p.id);
    const n =
      p.id === "presto"
        ? btn(info[lang], () => prestoPicker())
        : el("span", info[lang]);
    n.title = info[lang === "zh" ? "descriptionZh" : "descriptionEn"];
    $("petTray").append(n);
  }
}
function prestoPicker() {
  modal(t("prestoTransform"), (body) => {
    const grid = el("div", undefined, "grid petgrid");
    body.append(grid);
    for (const id of profile().unlockedPets.filter((id) => id !== "presto")) {
      const pet = PETS.find((p) => p.id === id);
      if (!pet) continue;
      const b = btn(pet[lang], () => {
        game.setPetForm(id);
        $("modal").close();
        persist();
      });
      b.prepend(icon(pet.asset));
      grid.append(b);
    }
  });
}
function hud() {
  if (!game) return;
  const balance = "◈ " + profile().shells.toLocaleString() + " " + t("shells");
  if ($("shellBalance").textContent !== balance)
    $("shellBalance").textContent = balance;
  $("modeName").textContent = t(game.mode);
  $("levelName").textContent =
    game.mode === "virtual" ? profile().name : game.stage[lang];
  $("money").textContent =
    game.mode === "virtual"
      ? "◈ " + profile().shells + " " + t("shells")
      : game.mode === "bonus"
        ? "◈ " + game.shells
        : "◉ " + Math.floor(game.money).toLocaleString();
  $("eggCount").textContent =
    ["adventure", "challenge"].includes(game.mode) && !game.stage.boss
      ? t("egg") + " " + game.eggs + "/" + game.stage.eggPieces
      : game.mode === "bonus"
        ? "× " + game.combo
        : game.mode === "timeTrial"
          ? t("shellReward") + " " + Math.floor(game.money * 0.05)
          : "";
  $("wave").textContent =
    game.mode === "virtual"
      ? t("total") + " " + game.shells + " ◈"
      : game.mode === "bonus"
        ? t("bonusHint")
        : t("wave") +
          " " +
          Math.max(
            0,
            Math.ceil(game.stage.waveSeconds / game.difficulty - game.wave),
          ) +
          "s";
  $("gameTime").textContent = formatTime(
    game.mode === "timeTrial" || game.mode === "bonus"
      ? game.timeLeft
      : game.time,
  );
  $("pause").textContent = t(paused ? "resume" : "pause");
  $("refresh").hidden = ["virtual", "bonus"].includes(game.mode);
  $("refresh").textContent =
    t("refresh") +
    " " +
    game.settings.refreshPrice +
    " · " +
    Math.ceil(game.refreshIn) +
    "s";
  $("hint").textContent =
    game.mode === "bonus"
      ? t("bonusHint")
      : game.potionCharges
        ? t("starPotion") + " × " + game.potionCharges + " · " + t("hint")
        : t("hint");
  document.querySelectorAll("[data-buy]").forEach((b) => {
    const key = b.dataset.buy;
    b.querySelector("em").textContent = game.price(key).toLocaleString();
    b.querySelector("small").textContent = "×" + game.stock[key];
    b.disabled =
      paused ||
      game.status !== "playing" ||
      game.money < game.price(key) ||
      game.stock[key] <= 0;
  });
  $("banner").style.display =
    paused || game.aliens.length || game.invasionWarning ? "block" : "none";
  $("banner").textContent = t(
    paused ? "paused" : game.aliens.length ? "attack" : "radar",
  );
  $("overlay").hidden = game.status === "playing";
  if (game.status !== "playing" && !settlement) settleGame();
}
function settleGame() {
  if (!settlement) {
    settlement = P.settle(profile(), config, game, PETS);
    if (settlement.bonus)
      profile().pendingBonus = {
        level: game.stage.boss
          ? 0
          : Math.min(config.levels.length - 1, game.level + 1),
        sourceRunId: game.runId,
      };
    profile().saves[game.mode] = game.serialize();
    persist();
  }
  const won = game.status === "won";
  $("result").textContent = t(
    won
      ? game.mode === "adventure" && game.stage.boss
        ? "completeAll"
        : "win"
      : "lost",
  );
  $("resultDetail").textContent =
    game.mode === "timeTrial"
      ? t("bestMoney") + " " + game.money
      : game.mode === "challenge"
        ? formatTime(game.time)
        : t(won ? "winDetail" : "lostDetail");
  $("reward").replaceChildren();
  if (settlement.reward)
    paragraph($("reward"), "◈ " + t("shellReward") + " " + settlement.reward);
  if (settlement.pet) {
    const pet = PETS.find((p) => p.id === settlement.pet);
    $("reward").append(icon(pet.asset));
    paragraph($("reward"), t("petReward") + " · " + pet[lang]);
  }
  $("continue").textContent = !won
    ? t("retry")
    : settlement.bonus
      ? t("playBonus")
      : game.mode === "adventure" && game.level < config.levels.length - 1
        ? t("nextLevel")
        : t("home");
  $("continue").onclick = () => {
    if (!won) {
      startGame(game.mode, game.level);
      return;
    }
    if (settlement.bonus) {
      const next =
        profile().pendingBonus?.level ??
        (game.stage.boss
          ? 0
          : Math.min(config.levels.length - 1, game.level + 1));
      startGame("bonus", next);
      return;
    }
    if (game.mode === "bonus") {
      choosePets({ mode: "adventure", level: game.level });
      return;
    }
    if (game.mode === "adventure" && game.level < config.levels.length - 1)
      choosePets({ mode: "adventure", level: game.level + 1 });
    else home();
  };
  header();
}
function formatTime(n) {
  n = Math.max(0, Math.floor(n));
  return Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
}
$("pause").onclick = () => {
  paused = !paused;
  hud();
  persist();
};
$("refresh").onclick = () => {
  if (!paused && !game.refresh(true)) toast(t("noMoney"));
  hud();
  persist();
};
$("gameMenu").onclick = () => {
  paused = true;
  hud();
  modal(t("menu"), (body) => {
    paragraph(body, t("pauseInfo"));
    const bar = el("div", undefined, "toolbar");
    bar.append(
      btn(t("resume"), () => {
        paused = false;
        $("modal").close();
        hud();
      }),
      btn(t("options"), options),
      btn(t("help"), help),
      btn(t("restart"), () => {
        if (confirm(t("restartConfirm"))) {
          $("modal").close();
          startGame(game.mode, game.level);
        }
      }),
      btn(t("home"), () => {
        $("modal").close();
        home();
      }),
    );
    body.append(bar);
  });
};
$("tank").onpointerdown = (e) => {
  if (!game || paused || $("modal").open || $("admin").open) return;
  const r = $("tank").getBoundingClientRect();
  game.click(
    ((e.clientX - r.left) * 960) / r.width,
    ((e.clientY - r.top) * 600) / r.height,
  );
  syncVirtual();
  hud();
};
function storePage() {
  const render = (body) => {
    $("pageTitle").textContent = t("store");
    const p = profile();
    const banner = el("div", undefined, "storebanner");
    banner.append(el("h2", t("store")));
    paragraph(banner, t("storeInfo"));
    body.append(banner);
    const bar = el("div", undefined, "toolbar");
    bar.append(
      btn(t("virtual"), openVirtual),
      btn(t("fishCollection"), fishPage),
      btn(
        t("refreshStore") + " · " + config.modes.storeRefreshPrice + " ◈",
        () => {
          if (P.refreshShop(p, config)) {
            persist();
            storePage();
          } else toast(t("noMoney"));
        },
      ),
      el(
        "span",
        t("restockIn") + " " + Math.ceil(P.syncShop(p, config) / 3600000) + "h",
      ),
    );
    body.append(bar);
    const grid = el("div", undefined, "grid");
    body.append(grid);
    for (const offer of P.offers(p, config, FISH_TYPES, PETS)) {
      const card = el("div", undefined, "card");
      card.append(
        offer.kind === "background"
          ? preview(offer.asset)
          : icon(offer.asset, FISH_TYPES[offer.type]?.row || 0),
        el("h3", offer[lang]),
        el("div", offer.price + " ◈", "price"),
      );
      const buy = btn(
        offer.owned ? t("owned") : offer.sold ? t("sold") : t("purchase"),
        () => {
          const commit = (name) => {
            if (P.purchase(p, offer, name)) {
              sound("buy");
              persist();
              storePage();
            } else toast(t("noMoney"));
          };
          if (offer.kind === "fish") {
            modal(t("fishName"), (body) => {
              const input = el("input");
              input.value = offer[lang];
              input.maxLength = 24;
              body.append(
                input,
                btn(t("purchase"), () => {
                  if (!input.value.trim()) return;
                  $("modal").close();
                  commit(input.value.trim());
                }),
              );
            });
          } else commit();
        },
      );
      buy.disabled = offer.owned || offer.sold || p.shells < offer.price;
      card.append(buy);
      grid.append(card);
    }
    header();
  };
  page(t("store"), render);
}
function fishPage() {
  const render = (body) => {
    $("pageTitle").textContent = t("fishCollection");
    const p = profile(),
      bar = el("div", undefined, "toolbar");
    bar.append(btn(t("virtual"), openVirtual), btn(t("store"), storePage));
    body.append(bar);
    if (!p.inventory.length) paragraph(body, t("noFish"), "empty");
    const grid = el("div", undefined, "grid");
    body.append(grid);
    for (const fish of p.inventory) {
      const spec = FISH_TYPES[fish.type] || FISH_TYPES.guppy,
        card = el("div", undefined, "card");
      card.append(icon(spec.asset, spec.row), el("h3", fish.name));
      paragraph(
        card,
        spec[lang] + " · " + (fish.active ? t("showFish") : t("hideFish")),
      );
      const input = el("input");
      input.value = fish.name;
      input.maxLength = 24;
      input.setAttribute("aria-label", t("fishName"));
      card.append(
        input,
        btn(t("rename"), () => {
          if (input.value.trim()) {
            fish.name = input.value.trim();
            persist();
            fishPage();
          }
        }),
        btn(t(fish.active ? "hideFish" : "showFish"), () => {
          if (
            !fish.active &&
            p.inventory.filter((f) => f.active).length >= 10
          ) {
            toast(t("capacity"));
            return;
          }
          fish.active = !fish.active;
          persist();
          fishPage();
        }),
        btn(
          t("sell") +
            " · " +
            (fish.boughtDay === new Date().toDateString()
              ? fish.price
              : Math.floor(fish.price / 2)) +
            " ◈",
          () => {
            if (confirm(t("confirmSell"))) {
              P.sellFish(p, fish.uid);
              persist();
              fishPage();
            }
          },
        ),
      );
      grid.append(card);
    }
  };
  page(t("fishCollection"), render);
}
function toggleRow(body, label, obj, key, changed) {
  const row = el("div", undefined, "optionrow"),
    l = el("label", label),
    input = el("input");
  input.type = "checkbox";
  input.checked = Boolean(obj[key]);
  input.setAttribute("aria-label", label);
  input.onchange = () => {
    obj[key] = input.checked;
    changed?.();
    persist();
  };
  l.append(input);
  row.append(l);
  body.append(row);
  return input;
}
function tankOptions() {
  modal(t("tankOptions"), (body) => {
    const p = profile(),
      bar = el("div", undefined, "toolbar");
    for (const key of p.backgrounds) {
      const b = btn("", () => {
        p.background = key;
        if (game?.mode === "virtual")
          game.config.levels[game.level].background = key;
        persist();
        tankOptions();
      });
      b.append(preview(key));
      b.style.width = "140px";
      if (key === p.background) b.style.borderColor = "#aaffbc";
      bar.append(b);
    }
    body.append(bar);
    for (const key of [
      "showNames",
      "showBubbulator",
      "showAttractor",
      "dropShells",
      "showHungry",
      "rotateBackdrops",
      "darken",
      "showCollected",
    ]) {
      const input = toggleRow(body, t(key), p.virtualOptions, key, () => {
        if (game?.mode === "virtual")
          game.virtualOptions = {
            ...p.virtualOptions,
            alienAttractor:
              p.upgrades.includes("attractor") &&
              p.virtualOptions.showAttractor,
          };
      });
      if (
        (key === "showBubbulator" && !p.upgrades.includes("bubbulator")) ||
        (key === "showAttractor" && !p.upgrades.includes("attractor"))
      )
        input.disabled = true;
    }
    body.append(
      btn(t("store"), () => {
        $("modal").close();
        storePage();
      }),
    );
  });
}
function options() {
  modal(t("options"), (body) => {
    for (const key of ["music", "sfx"]) {
      const row = el("div", undefined, "optionrow");
      row.append(el("label", t(key === "music" ? "musicVolume" : "sfxVolume")));
      const input = el("input");
      input.type = "range";
      input.min = 0;
      input.max = 1;
      input.step = 0.05;
      input.value = prefs[key];
      input.setAttribute(
        "aria-label",
        t(key === "music" ? "musicVolume" : "sfxVolume"),
      );
      input.oninput = () => {
        prefs[key] = Number(input.value);
        music();
        persist();
      };
      row.append(input);
      body.append(row);
    }
    toggleRow(body, t("customCursor"), prefs, "customCursor", header);
    const diff = el("select");
    for (const [value, key] of [
      [0.7, "easy"],
      [1, "normal"],
      [1.5, "hard"],
    ]) {
      const o = el("option", t(key));
      o.value = value;
      diff.append(o);
    }
    diff.value = prefs.difficulty;
    diff.onchange = () => {
      prefs.difficulty = Number(diff.value);
      if (game) game.difficulty = prefs.difficulty;
      persist();
    };
    const row = el("div", undefined, "optionrow");
    row.append(el("label", t("difficulty")), diff);
    body.append(row);
    paragraph(body, t("difficultyHint"));
    body.append(
      btn(t("fullscreen"), () => {
        if (window.webkit?.messageHandlers?.fullscreen)
          window.webkit.messageHandlers.fullscreen.postMessage(true);
        else if (document.fullscreenElement) document.exitFullscreen();
        else document.documentElement.requestFullscreen?.();
      }),
    );
    paragraph(
      body,
      lang === "zh"
        ? "背景音乐为重制环境旋律；原版 MO3 音乐尚未转换。"
        : "Background music is a generated ambient score; original MO3 music is not yet converted.",
    );
  });
}
function help() {
  modal(t("help"), (body) => {
    paragraph(body, t("helpText"));
    for (const mode of ["adventure", "trial", "challenge", "virtual"]) {
      body.append(el("h3", t(mode === "trial" ? "timeTrial" : mode)));
      paragraph(body, t(mode + "Info"));
    }
    body.append(
      btn(t("petCollection"), () => {
        $("modal").close();
        choosePets(null, true);
      }),
    );
  });
}
function scores() {
  page(t("scores"), (body) => {
    $("pageTitle").textContent = t("scores");
    paragraph(
      body,
      t("adventure") +
        ": " +
        profile().completed.length +
        " / " +
        config.levels.length,
      "notice",
    );
    const table = el("table", undefined, "scores");
    const head = el("tr");
    for (const title of ["tank", "bestMoney", "bestTime"])
      head.append(el("th", t(title)));
    table.append(head);
    for (let i = 0; i < 4; i++) {
      const row = el("tr");
      row.append(
        el("td", t("tank") + " " + (i + 1)),
        el(
          "td",
          profile().scores.timeTrial[i]?.toLocaleString() || t("notPlayed"),
        ),
        el(
          "td",
          profile().scores.challenge[i]
            ? formatTime(profile().scores.challenge[i])
            : t("notPlayed"),
        ),
      );
      table.append(row);
    }
    body.append(
      table,
      btn(t("petCollection"), () => choosePets(null, true)),
    );
  });
}
$("scoresButton").onclick = scores;
$("optionsButton").onclick = options;
$("helpButton").onclick = help;
$("creditsButton").onclick = () =>
  modal(t("credits"), (body) => paragraph(body, t("creditsText")));
function profiles() {
  modal(t("players"), (body) => {
    paragraph(body, t("profileHint"));
    for (const p of db.profiles) {
      const row = el("div", undefined, "profileRow");
      row.append(
        el(
          "span",
          (p.id === db.active ? "✓ " : "") + p.name + " · " + p.shells + " ◈",
        ),
        btn(t("start"), () => {
          leaveGame();
          game = null;
          db.active = p.id;
          persist();
          $("modal").close();
          home();
        }),
        btn(t("rename"), () =>
          nameDialog(t("rename"), p.name, (name) => {
            p.name = name;
            persist();
            profiles();
            header();
          }),
        ),
      );
      if (db.profiles.length > 1)
        row.append(
          btn(t("archive"), () => {
            if (confirm(t("confirmArchive"))) {
              leaveGame();
              game = null;
              db.profiles = db.profiles.filter((v) => v !== p);
              db.archived.push(p);
              if (db.active === p.id) db.active = db.profiles[0].id;
              persist();
              home();
              profiles();
              header();
            }
          }),
        );
      body.append(row);
    }
    body.append(
      btn(t("newProfile"), () =>
        nameDialog(t("newProfile"), "", (name) => {
          leaveGame();
          game = null;
          const p = P.newProfile(name);
          db.profiles.push(p);
          db.active = p.id;
          persist();
          $("modal").close();
          home();
        }),
      ),
    );
    if (db.archived.length) {
      body.append(el("h3", t("archive")));
      for (const p of db.archived) {
        const row = el("div", undefined, "profileRow");
        row.append(
          el("span", p.name),
          btn(t("restore"), () => {
            db.archived = db.archived.filter((v) => v !== p);
            db.profiles.push(p);
            persist();
            profiles();
          }),
        );
        body.append(row);
      }
    }
    if (db.profiles.length > 1) {
      body.append(el("h3", t("transfer")));
      const select = el("select");
      for (const p of db.profiles.filter((p) => p.id !== db.active)) {
        const o = el("option", p.name);
        o.value = p.id;
        select.append(o);
      }
      const input = el("input");
      input.type = "number";
      input.min = 1;
      input.step = 1;
      input.placeholder = t("amount");
      const row = el("div", undefined, "profileRow");
      row.append(
        select,
        input,
        btn(t("transfer"), () => {
          const amount = Number(input.value),
            target = db.profiles.find((p) => p.id === select.value);
          if (
            !target ||
            !Number.isSafeInteger(amount) ||
            amount < 1 ||
            amount > profile().shells
          ) {
            toast(t("noMoney"));
            return;
          }
          profile().shells -= amount;
          target.shells += amount;
          persist();
          profiles();
          header();
        }),
      );
      body.append(row);
    }
    body.append(el("h3", t("saveBackup")));
    paragraph(body, t("backupHint"));
    const importLabel = el("label", t("importBackup"), "filebutton"),
      file = el("input");
    file.type = "file";
    file.accept = ".json,application/json";
    file.onchange = async () => {
      try {
        const f = file.files[0];
        if (!f) return;
        if (f.size > 15000000) throw Error("15 MB");
        const backup = JSON.parse(await f.text());
        checkBackup(backup);
        await checkCustomImages(backup.config);
        if (!confirm(t("confirmImport"))) return;
        persist();
        localStorage.setItem(
          "aqua.restore.backup",
          JSON.stringify({ db, config }),
        );
        localStorage.setItem("aqua.config", JSON.stringify(backup.config));
        game = null;
        config = backup.config;
        db = backup.db;
        if (backup.prefs) prefs = { ...prefs, ...backup.prefs };
        await loadAssets();
        persist();
        $("modal").close();
        home();
        toast(t("saveDone"));
      } catch (e) {
        toast(t("backupInvalid") + ": " + e.message);
      }
    };
    importLabel.append(file);
    const bar = el("div", undefined, "toolbar");
    bar.append(
      btn(t("saveBackup"), () => {
        persist();
        downloadJSON(
          { format: "coral-workshop-save", version: 2, db, config, prefs },
          "coral-workshop-save.json",
        );
      }),
      importLabel,
    );
    body.append(bar);
  });
}
function nameDialog(title, value, fn) {
  modal(title, (body) => {
    const input = el("input");
    input.maxLength = 24;
    input.value = value;
    input.placeholder = t("profileName");
    body.append(
      input,
      btn(t("save"), () => {
        if (input.value.trim()) fn(input.value.trim());
      }),
    );
    input.focus();
  });
}
function checkBackup(backup) {
  if (
    backup?.format !== "coral-workshop-save" ||
    backup.version !== 2 ||
    !backup.db ||
    !Array.isArray(backup.db.profiles) ||
    !backup.db.profiles.length ||
    backup.db.profiles.length > 100
  )
    throw Error("schema");
  validate(backup.config, BASE_ASSETS);
  if (backup.prefs) {
    for (const key of ["music", "sfx"])
      if (
        !Number.isFinite(backup.prefs[key]) ||
        backup.prefs[key] < 0 ||
        backup.prefs[key] > 1
      )
        throw Error("volume");
    if (![0.7, 1, 1.5].includes(backup.prefs.difficulty))
      throw Error("difficulty");
  }
  const ids = new Set();
  for (const p of [...backup.db.profiles, ...(backup.db.archived || [])]) {
    if (
      typeof p.id !== "string" ||
      ids.has(p.id) ||
      typeof p.name !== "string" ||
      !Number.isSafeInteger(p.shells) ||
      p.shells < 0 ||
      !Array.isArray(p.inventory) ||
      p.inventory.length > 1000 ||
      !Array.isArray(p.completed) ||
      !Array.isArray(p.unlockedPets) ||
      !Array.isArray(p.selectedPets) ||
      !p.saves ||
      !p.scores ||
      !p.scores.timeTrial ||
      !p.scores.challenge ||
      !Array.isArray(p.settled) ||
      !Array.isArray(p.bonusClaimed) ||
      !p.virtualOptions ||
      !p.shop ||
      !Array.isArray(p.shop.purchased) ||
      !Array.isArray(p.backgrounds) ||
      !Array.isArray(p.upgrades)
    )
      throw Error("profile");
    ids.add(p.id);
    for (const f of p.inventory)
      if (
        typeof f.uid !== "string" ||
        typeof f.name !== "string" ||
        !FISH_TYPES[f.type] ||
        !Number.isFinite(f.price)
      )
        throw Error("fish");
    for (const s of Object.values(p.saves)) Game.restore(backup.config, s);
  }
  if (!backup.db.profiles.some((p) => p.id === backup.db.active))
    throw Error("active player");
}
function downloadJSON(data, name) {
  const contents = JSON.stringify(data, null, 2);
  if (window.webkit?.messageHandlers?.exportConfig) {
    window.webkit.messageHandlers.exportConfig.postMessage({ name, contents });
    return;
  }
  const a = el("a");
  a.href = URL.createObjectURL(
    new Blob([contents], { type: "application/json" }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast(t("exported"));
}
window.exportResult = (ok) => {
  if (ok) toast(t("exported"));
};
$("profile").onclick = profiles;
const ctx = $("tank").getContext("2d");
function draw() {
  if (!game) return;
  let bgKey = game.stage.background;
  if (showcase && profile().virtualOptions.rotateBackdrops)
    bgKey =
      profile().backgrounds[
        Math.floor(game.time / 20) % profile().backgrounds.length
      ];
  const bg = images[bgKey];
  ctx.clearRect(0, 0, 960, 600);
  if (bg) ctx.drawImage(bg, 0, 0, 960, 600);
  const frame = Math.floor(game.time * 10),
    virtual = game.mode === "virtual",
    v = profile().virtualOptions;
  const bubbles =
    !virtual || (profile().upgrades.includes("bubbulator") && v.showBubbulator);
  if (bubbles)
    for (let i = 0; i < 18; i++) {
      const x = (i * 127 + Math.sin(game.time + i) * 10) % 960,
        y = 600 - ((game.time * (13 + (i % 3) * 5) + i * 71) % 650);
      ctx.beginPath();
      ctx.strokeStyle = "#d9faff55";
      ctx.lineWidth = 1.2;
      ctx.arc(x, y, 3 + (i % 4), 0, Math.PI * 2);
      ctx.stroke();
    }
  if (virtual && profile().upgrades.includes("bubbulator") && v.showBubbulator)
    sprite(ctx, "bubbulator", 880, 550, 65, 90, frame);
  if (virtual && profile().upgrades.includes("attractor") && v.showAttractor)
    sprite(ctx, "aatop1", 75, 60, 100, 100);
  for (const p of game.pets) {
    let pet = PETS.find((pet) => pet.id === (p.form || p.id));
    if (!pet) pet = PETS.find((pet) => pet.id === p.id);
    sprite(
      ctx,
      pet.asset,
      p.x,
      p.y,
      game.petIdentity(p) === "wadsworth" ? 140 : 80,
      game.petIdentity(p) === "wadsworth" ? 140 : 80,
      0,
      p.dir > 0,
      frame,
    );
    if (["amp", "walter"].includes(game.petIdentity(p)) && p.cooldown <= 0) {
      ctx.strokeStyle = "#b4f9ff99";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 40, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  for (const f of game.fish) {
    const def = FISH_TYPES[f.type] || FISH_TYPES.guppy;
    let row =
      f.type === "guppy"
        ? f.starred
          ? 3
          : Math.min(2, Math.floor(f.grown))
        : def.row || 0;
    const size = f.type === "ultravore" ? 125 : f.type === "breeder" ? 100 : 75;
    let key = def.asset;
    if (key === "smallswim" && ["eat", "turn"].includes(f.animation))
      key = f.animation === "eat" ? "smalleat" : "smallturn";
    if (f.hunger > game.settings.hungerSeconds * 0.65 && key === "smallswim")
      key = "hungryswim";
    sprite(ctx, key, f.x, f.y, size, size, row, f.dir > 0, frame);
    if (
      ((!virtual || v.showHungry) &&
        f.hunger > game.settings.hungerSeconds * 0.65) ||
      (game.hasPet("blip") && f.hunger > game.settings.hungerSeconds * 0.45)
    ) {
      ctx.fillStyle = "#ffe29a";
      ctx.font = "bold 18px system-ui";
      ctx.textAlign = "center";
      ctx.fillText("!", f.x, f.y - 28);
    }
    if (virtual && v.showNames) {
      ctx.font = "13px system-ui";
      ctx.textAlign = "center";
      ctx.strokeStyle = "#12354f";
      ctx.lineWidth = 3;
      ctx.strokeText(f.name || def[lang], f.x, f.y + 32);
      ctx.fillStyle = "#fff1c5";
      ctx.fillText(f.name || def[lang], f.x, f.y + 32);
    }
  }
  for (const food of game.food) {
    const type = food.foodType || "food";
    sprite(
      ctx,
      ["guppy", "carnivore"].includes(type)
        ? "smallswim"
        : type === "food"
          ? "food"
          : "money",
      food.x,
      food.y,
      type === "food" ? 30 : 42,
      type === "food" ? 30 : 42,
      type === "food"
        ? Math.min(4, 1 + game.nutrition)
        : type === "carnivore"
          ? 4
          : type === "star"
            ? 2
            : type === "beetle"
              ? 5
              : 0,
      false,
      frame,
    );
  }
  for (const c of game.coins) {
    ctx.globalAlpha = Math.min(1, c.life / 2);
    sprite(
      ctx,
      c.kind === "shell" ? "shells" : "money",
      c.x,
      c.y,
      45,
      45,
      c.row,
      false,
      frame,
    );
    ctx.globalAlpha = 1;
  }
  for (const a of game.aliens) {
    ctx.save();
    if (a.blue) ctx.filter = "hue-rotate(150deg) saturate(1.5)";
    sprite(
      ctx,
      a.asset,
      a.x,
      a.y,
      a.behavior === "boss" ? 210 : 140,
      a.behavior === "boss" ? 210 : 140,
      0,
      a.dir > 0,
      frame,
    );
    ctx.restore();
    ctx.fillStyle = "#122a36";
    ctx.fillRect(a.x - 40, a.y - 65, 80, 7);
    ctx.fillStyle = a.blue ? "#80d7ff" : "#ff9370";
    ctx.fillRect(a.x - 40, a.y - 65, 80 * Math.max(0, a.hp / a.maxHP), 7);
  }
  for (const p of game.projectiles)
    sprite(
      ctx,
      p.hostile ? "missile" : "energyball",
      p.x,
      p.y,
      34,
      34,
      0,
      false,
      frame,
    );
  for (const e of game.effects) {
    ctx.strokeStyle = "#b9f7ff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(e.x, e.y, 12 + (1 - e.life / 0.25) * 30, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (showcase && v.darken && game.time % 60 > 50) {
    ctx.fillStyle = "#000a";
    ctx.fillRect(0, 0, 960, 600);
  }
  if (showcase && v.showCollected) {
    ctx.fillStyle = "#fff3c4";
    ctx.font = "18px system-ui";
    ctx.textAlign = "left";
    ctx.fillText("◈ " + game.shells, 25, 35);
  }
}
function fitGame() {
  if (screen !== "game" || showcase) return;
  const box = $("gameScreen"),
    canvas = $("tank");
  for (let pass = 0; pass < 3; pass++) {
    const width = box.getBoundingClientRect().width,
      canvasBox = canvas.getBoundingClientRect();
    if (!width || !canvasBox.height) return;
    const reserved =
      document.querySelector(".appbar").getBoundingClientRect().height +
      box.scrollHeight -
      canvasBox.height +
      16;
    const available = Math.max(230, window.innerHeight - reserved);
    box.style.minWidth = "0";
    box.style.maxWidth =
      Math.min(1120, available * 1.6 + width - canvasBox.width) + "px";
  }
}
window.addEventListener("resize", fitGame);
let last = 0,
  saveAt = 0,
  hudAt = 0;
function loop(now) {
  const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
  last = now;
  if (game && screen === "game") {
    if (!paused && !$("modal").open && !$("admin").open && !document.hidden)
      game.step(dt);
    for (const event of game.events.splice(0)) sound(event);
    draw();
    if (now - hudAt > 100) {
      syncVirtual();
      hud();
      hudAt = now;
    }
  }
  if (now - saveAt > 5000) {
    persist();
    saveAt = now;
  }
  requestAnimationFrame(loop);
}
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && showcase) {
    $("showcaseExit").querySelector("button").click();
    return;
  }
  if (
    e.code === "Space" &&
    screen === "game" &&
    !$("modal").open &&
    !$("admin").open &&
    !["INPUT", "SELECT", "TEXTAREA", "BUTTON"].includes(
      document.activeElement.tagName,
    )
  ) {
    e.preventDefault();
    $("pause").click();
  }
});
window.addEventListener("pagehide", persist);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (game) paused = true;
    persist();
  }
});
loadAssets()
  .then(() => {
    header();
    home();
    requestAnimationFrame(loop);
  })
  .catch((e) => toast("Asset loading error: " + e.message));

window.addEventListener("error", (e) =>
  toast((lang === "zh" ? "界面错误：" : "UI error: ") + e.message),
);
