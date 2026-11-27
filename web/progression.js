(function (root) {
  "use strict";
  const copy = (x) => JSON.parse(JSON.stringify(x));
  const uid = () =>
    Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
  function newProfile(name) {
    return {
      id: uid(),
      name: String(name).trim().slice(0, 24) || "Player",
      shells: 200,
      completed: [],
      unlockedPets: [],
      selectedPets: [],
      scores: { timeTrial: {}, challenge: {} },
      saves: {},
      settled: [],
      bonusClaimed: [],
      inventory: [],
      backgrounds: ["aquarium1"],
      background: "aquarium1",
      upgrades: [],
      virtualOptions: {
        showNames: true,
        showBubbulator: true,
        showAttractor: false,
        dropShells: true,
        showHungry: true,
        rotateBackdrops: false,
        darken: false,
        showCollected: true,
      },
      shop: { cycle: -1, rerolls: 0, purchased: [] },
      createdAt: Date.now(),
    };
  }
  function tankOf(config, index) {
    return Math.min(4, Math.floor(index / 5) + 1);
  }
  function adventureComplete(p, c) {
    const canonical = c.levels.filter(
      (l) => l.id === "final_boss" || /^tank[1-4]_[1-5]$/.test(l.id),
    );
    return (canonical.length === 21 ? canonical : c.levels).every((l) =>
      p.completed.includes(l.id),
    );
  }
  function unlocked(p, c, mode, index = 0) {
    if (mode === "virtual" || (mode === "adventure" && index === 0))
      return true;
    if (mode === "adventure")
      return (
        p.completed.includes(c.levels[index - 1]?.id) ||
        p.completed.includes(c.levels[index]?.id)
      );
    if (mode === "challenge") return adventureComplete(p, c);
    if (mode === "timeTrial")
      return (
        c.levels.slice(index * 5, index * 5 + 5).length === 5 &&
        c.levels
          .slice(index * 5, index * 5 + 5)
          .every((l) => p.completed.includes(l.id))
      );
    return false;
  }
  function settle(p, c, g, pets) {
    if (
      typeof g.runId !== "string" ||
      !g.runId ||
      !["won", "lost"].includes(g.status) ||
      !Number.isInteger(g.level) ||
      !c.levels[g.level] ||
      p.settled.includes(g.runId) ||
      g.status === "playing" ||
      g.mode === "virtual"
    )
      return { duplicate: true, reward: 0 };
    for (const value of [g.money, g.time, g.shells || 0])
      if (!Number.isFinite(value) || value < 0 || value > 1e12)
        return { invalid: true, reward: 0 };
    let reward = 0,
      pet = null,
      bonus = false;
    const mode = g.mode || "adventure";
    if (g.status === "won") {
      if (mode === "adventure") {
        if (c.levels[g.level].boss) reward = 5000;
        const id = c.levels[g.level].id,
          first = !p.completed.includes(id);
        if (first) {
          p.completed.push(id);
          const spec = g.level < 20 ? pets[g.level] : null;
          if (spec && !p.unlockedPets.includes(spec.id)) {
            p.unlockedPets.push(spec.id);
            pet = spec.id;
          }
        }
        const key = String(g.level);
        bonus =
          adventureComplete(p, c) ||
          (g.level < 19 &&
            (g.level + 1) % 5 === 0 &&
            !p.bonusClaimed.includes(key));
        if (bonus) p.bonusClaimed.push(key);
      }
      if (mode === "timeTrial") {
        reward = Math.floor(g.money * 0.05);
        const tank = Math.min(3, Math.floor(g.level / 5));
        p.scores.timeTrial[tank] = Math.max(
          p.scores.timeTrial[tank] || 0,
          g.money,
        );
      }
      if (mode === "challenge") {
        const tank = Math.min(3, Math.floor(g.level / 5));
        reward = (c.modes?.challengeRewards || [2000, 5000, 10000, 20000])[
          tank
        ];
        p.scores.challenge[tank] = Math.min(
          p.scores.challenge[tank] || Infinity,
          g.time,
        );
      }
      if (mode === "bonus") reward = g.shells || 0;
    }
    p.shells += reward;
    p.settled.push(g.runId);
    // Retain run IDs: dropping old IDs would make an old save payable twice.
    return { reward, pet, bonus };
  }
  function syncShop(p, c, now = Date.now()) {
    const hours = c.modes?.storeRefreshHours || 24,
      cycle = Math.floor(now / (hours * 3600000));
    if (cycle > p.shop.cycle) {
      p.shop = { cycle, rerolls: 0, purchased: [] };
    }
    return (p.shop.cycle + 1) * hours * 3600000 - now;
  }
  function offers(p, c, fishTypes, pets, now = Date.now()) {
    syncShop(p, c, now);
    const available = Object.keys(fishTypes);
    let seed = (p.shop.cycle * 31 + p.shop.rerolls * 13) >>> 0;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const result = [];
    for (let i = 0; i < 4; i++) {
      const type = available[Math.floor(random() * available.length)];
      result.push({
        id: "fish" + i,
        kind: "fish",
        type,
        asset: fishTypes[type].asset,
        price: 80 + i * 60,
        zh: fishTypes[type].zh,
        en: fishTypes[type].en,
      });
    }
    for (let i = 2; i <= 6; i++)
      result.push({
        id: "background" + i,
        kind: "background",
        asset: "aquarium" + i,
        price: 250 * (i - 1),
        zh: "水箱背景 " + i,
        en: "Tank backdrop " + i,
        owned: p.backgrounds.includes("aquarium" + i),
      });
    for (const [id, price, zh, en, asset] of [
      ["bubbulator", 500, "气泡机", "Bubbulator", "bubbulator"],
      ["attractor", 1000, "外星人吸引器", "Alien attractor", "aatop1"],
      ["petLimit", 5000, "四宠物携带位", "Fourth pet slot", "petlimitegg"],
      [
        "virtualPetLimit",
        10000,
        "虚拟水箱七宠物位",
        "Seven virtual pet slots",
        "petlimitegg",
      ],
    ])
      result.push({
        id,
        kind: "upgrade",
        price,
        zh,
        en,
        asset,
        owned: p.upgrades.includes(id),
      });
    for (const pet of pets.slice(20, 24))
      result.push({
        id: "pet_" + pet.id,
        pet: pet.id,
        kind: "pet",
        asset: pet.asset,
        price: 10000 + (pets.indexOf(pet) - 20) * 5000,
        zh: pet.zh,
        en: pet.en,
        owned: p.unlockedPets.includes(pet.id),
      });
    return result.map((o) => ({ ...o, sold: p.shop.purchased.includes(o.id) }));
  }
  function purchase(p, offer, name) {
    if (
      !offer ||
      !Number.isSafeInteger(offer.price) ||
      offer.price <= 0 ||
      offer.price > 1e9 ||
      !["fish", "background", "upgrade", "pet"].includes(offer.kind) ||
      typeof offer.id !== "string" ||
      (offer.kind === "background" && p.backgrounds.includes(offer.asset)) ||
      (offer.kind === "upgrade" && p.upgrades.includes(offer.id)) ||
      (offer.kind === "pet" && p.unlockedPets.includes(offer.pet)) ||
      offer.owned ||
      offer.sold ||
      p.shells < offer.price ||
      p.shop.purchased.includes(offer.id)
    )
      return false;
    p.shells -= offer.price;
    p.shop.purchased.push(offer.id);
    if (offer.kind === "fish")
      p.inventory.push({
        uid: uid(),
        type: offer.type,
        name: String(name || offer.zh).slice(0, 24),
        price: offer.price,
        boughtDay: new Date().toDateString(),
        active: p.inventory.filter((f) => f.active).length < 10,
        hunger: 0,
        grown: 0,
        feedCount: 0,
        feedDay: new Date().toISOString().slice(0, 10),
      });
    if (offer.kind === "background") p.backgrounds.push(offer.asset);
    if (offer.kind === "upgrade") p.upgrades.push(offer.id);
    if (offer.kind === "pet" && !p.unlockedPets.includes(offer.pet))
      p.unlockedPets.push(offer.pet);
    return true;
  }
  function refreshShop(p, c) {
    const price = c.modes?.storeRefreshPrice || 25;
    if (!Number.isSafeInteger(price) || price < 1 || p.shells < price)
      return false;
    p.shells -= price;
    p.shop.rerolls++;
    p.shop.purchased = [];
    return true;
  }
  function sellFish(p, id) {
    const i = p.inventory.findIndex((f) => f.uid === id);
    if (i < 0) return false;
    const fish = p.inventory[i];
    if (!Number.isSafeInteger(fish.price) || fish.price < 0 || fish.price > 1e9)
      return false;
    p.inventory.splice(i, 1);
    p.shells +=
      fish.boughtDay === new Date().toDateString()
        ? fish.price
        : Math.floor(fish.price / 2);
    return true;
  }
  function grantAll(p, c, pets) {
    p.completed = c.levels.map((l) => l.id);
    p.unlockedPets = pets.map((p) => p.id);
  }
  const api = {
    newProfile,
    tankOf,
    unlocked,
    adventureComplete,
    settle,
    syncShop,
    offers,
    purchase,
    refreshShop,
    sellFish,
    grantAll,
    uid,
    copy,
  };
  root.Progression = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
