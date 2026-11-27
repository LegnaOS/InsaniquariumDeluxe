/* Mechanical Ocean: authored expansion content, independent of the classic campaign. */
(function (root) {
  "use strict";
  const copy = (x) => JSON.parse(JSON.stringify(x));
  const assets = {};
  for (const id of ["mech_harbor", "mech_reactor"])
    assets[id] = {
      src: `assets/expansion/${id}.png`,
      cols: 1,
      rows: 1,
      width: 960,
      height: 600,
    };
  for (const id of ["rivet", "lumen", "copperfin", "voltfin", "vaultfin"])
    assets[id] = {
      src: `assets/expansion/${id}.png`,
      cols: 4,
      rows: ["copperfin", "voltfin", "vaultfin"].includes(id) ? 3 : 1,
      width: 512,
      height: ["copperfin", "voltfin", "vaultfin"].includes(id) ? 384 : 128,
    };
  assets.mech_currency = {
    src: "assets/expansion/mech_currency.png",
    cols: 1,
    rows: 4,
    width: 128,
    height: 512,
  };
  const fish = {
    copperfin: {
      zh: "铜鳍鱼",
      en: "Copperfin",
      asset: "copperfin",
      price: 160,
      diet: "food",
      value: 25,
      row: 0,
      mechanical: true,
      baseTier: 0,
      metabolism: 0.8,
      production: 1,
      growth: 0.28,
      descriptionZh: "普通饲料；低耗能，成长后铸造更高级齿币。",
      descriptionEn:
        "Eats pellets; low energy use, higher coin tiers as it grows.",
    },
    voltfin: {
      zh: "电鳍鱼",
      en: "Voltfin",
      asset: "voltfin",
      price: 450,
      diet: "food",
      value: 75,
      row: 0,
      mechanical: true,
      baseTier: 1,
      metabolism: 1.4,
      production: 1.4,
      growth: 0.22,
      descriptionZh: "普通饲料；产币快 40%，饥饿也快 40%。",
      descriptionEn:
        "Eats pellets; produces 40% faster but gets hungry 40% faster.",
    },
    vaultfin: {
      zh: "金库鱼",
      en: "Vaultfin",
      asset: "vaultfin",
      price: 1000,
      diet: "food",
      value: 200,
      row: 0,
      mechanical: true,
      baseTier: 2,
      metabolism: 1,
      production: 0.65,
      growth: 0.15,
      descriptionZh: "普通饲料；产币慢、面额高，成长较慢。",
      descriptionEn:
        "Eats pellets; slower growth and production, high-value currency.",
    },
  };
  const pets = [
    {
      id: "rivet",
      zh: "铆钉",
      en: "Rivet",
      asset: "rivet",
      ability: "magnet",
      descriptionZh: "磁力钳快速追踪并收集附近掉落货币。",
      descriptionEn: "Magnetic claws chase and collect nearby currency.",
    },
    {
      id: "lumen",
      zh: "流明",
      en: "Lumen",
      asset: "lumen",
      ability: "repair",
      descriptionZh: "每 12 秒为最饥饿的鱼补充能量，并消除一枚敌方弹丸。",
      descriptionEn:
        "Every 12 seconds restores the hungriest fish and removes one hostile projectile.",
    },
  ];
  const names = [
    ["港口试航", "Harbor shakedown"],
    ["磁力回收站", "Magnetic salvage"],
    ["湍流输送带", "Turbine current"],
    ["反应堆点火", "Reactor ignition"],
    ["过载警报", "Overload alarm"],
    ["深海能源中心", "Deep power hub"],
  ];
  const levels = names.map(([zh, en], i) => ({
    id: "mech_" + (i + 1),
    zh,
    en,
    chapter: "mechanical",
    tank: i < 3 ? 1 : 3,
    background: i < 3 ? "mech_harbor" : "mech_reactor",
    startFish: 3,
    initialFish: "copperfin",
    monster: [
      "sylv",
      "destructor",
      "destructor",
      "psychosquid",
      "ulysses",
      "bilaterus",
    ][i],
    waveSeconds: [65, 60, 48, 55, 45, 40][i],
    eggPieces: 3,
    priceMultiplier: [1, 1.3, 1.6, 1.8, 2.1, 2.5][i],
    flow: i === 2 ? 18 : i === 5 ? -12 : 0,
    metabolism: i === 4 ? 1.3 : 1,
    rewardShells: [150, 200, 300, 350, 450, 600][i],
    rewardPet: i === 1 ? "rivet" : i === 3 ? "lumen" : "",
    rewardBackground: i === 0 ? "mech_harbor" : i === 5 ? "mech_reactor" : "",
  }));
  const settings = {
    currencyValues: [25, 75, 200, 500],
    repairSeconds: 12,
    magnetSpeed: 130,
    fish: copy(fish),
  };
  function normalizeHabitat(p) {
    const h = p.habitat || {};
    p.habitat = {};
    for (const k of ["capacity", "filter", "reactor"])
      p.habitat[k] = Number.isInteger(h[k])
        ? Math.max(0, Math.min(3, h[k]))
        : 0;
    return p.habitat;
  }
  function habitatCost(p, k) {
    return ["capacity", "filter", "reactor"].includes(k) &&
      normalizeHabitat(p)[k] < 3
      ? 200 * (p.habitat[k] + 1) ** 2
      : Infinity;
  }
  function upgrade(p, k) {
    const cost = habitatCost(p, k);
    if (
      !Number.isSafeInteger(p.shells) ||
      p.shells < cost ||
      !Number.isFinite(cost)
    )
      return false;
    p.shells -= cost;
    p.habitat[k]++;
    return true;
  }
  function migrate(c) {
    if (c.mechanicalRevision === 1) return false;
    for (const l of levels)
      if (!c.levels.some((v) => v.id === l.id)) c.levels.push(copy(l));
    c.mechanical = {
      ...copy(settings),
      ...(c.mechanical || {}),
      fish: { ...copy(settings.fish), ...(c.mechanical?.fish || {}) },
    };
    c.mechanicalRevision = 1;
    return true;
  }
  function validate(c) {
    for (const l of c.levels) {
      if (l.chapter !== "mechanical") continue;
      for (const [k, a, b] of [
        ["flow", -60, 60],
        ["metabolism", 0.1, 3],
        ["rewardShells", 0, 10000],
      ])
        if (
          typeof l[k] !== "number" ||
          !Number.isFinite(l[k]) ||
          l[k] < a ||
          l[k] > b
        )
          throw Error("Invalid expansion level " + k);
      if (
        !Number.isInteger(l.rewardShells) ||
        !fish[l.initialFish] ||
        (l.rewardPet && !pets.some((p) => p.id === l.rewardPet)) ||
        (l.rewardBackground &&
          !["mech_harbor", "mech_reactor"].includes(l.rewardBackground))
      )
        throw Error("Invalid expansion rewards or fish");
    }
    if (!c.mechanical) return;
    const m = c.mechanical,
      range = (n, a, b) =>
        typeof n === "number" && Number.isFinite(n) && n >= a && n <= b;
    if (
      !Array.isArray(m.currencyValues) ||
      m.currencyValues.length !== 4 ||
      m.currencyValues.some(
        (n) => !Number.isSafeInteger(n) || n < 1 || n > 100000,
      )
    )
      throw Error("Invalid mechanical currency values");
    if (!range(m.repairSeconds, 1, 120) || !range(m.magnetSpeed, 10, 400))
      throw Error("Invalid mechanical pet settings");
    for (const id of Object.keys(fish)) {
      const f = m.fish?.[id];
      if (
        !f ||
        !range(f.price, 1, 100000) ||
        !range(f.metabolism, 0.1, 3) ||
        !range(f.production, 0.1, 3) ||
        !range(f.growth, 0.01, 1)
      )
        throw Error("Invalid mechanical fish: " + id);
    }
  }
  function growthStage(fish) {
    return Math.max(
      0,
      Math.min(2, Math.floor(Number.isFinite(fish.grown) ? fish.grown : 0)),
    );
  }
  const api = {
    growthStage,
    assets,
    fish,
    pets,
    levels,
    settings,
    normalizeHabitat,
    habitatCost,
    upgrade,
    migrate,
    validate,
  };
  root.Mechanical = api;
  if (root.BASE_ASSETS) Object.assign(root.BASE_ASSETS, assets);
  if (root.Aqua) {
    Object.assign(root.Aqua.FISH_TYPES, copy(fish));
    for (const p of pets)
      if (!root.Aqua.PETS.some((v) => v.id === p.id))
        root.Aqua.PETS.push(copy(p));
    migrate(root.Aqua.defaults);
  }
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
