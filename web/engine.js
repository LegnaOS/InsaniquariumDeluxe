(function (root) {
  const defaults = {
    version: 1,
    settings: {
      initialMoney: 250,
      fishPrice: 100,
      foodPrice: 5,
      foodNutrition: 28,
      hungerSeconds: 65,
      coinInterval: 9,
      coinValue: 15,
      eggPrice: 300,
      weaponPrice: 200,
      weaponDamage: 10,
      refreshSeconds: 45,
      refreshPrice: 20,
      stock: 5,
    },
    monsters: [
      {
        id: "sylv",
        zh: "蓝色入侵者",
        en: "Blue intruder",
        asset: "sylv",
        hp: 70,
        speed: 28,
        reward: 100,
        biteSeconds: 8,
      },
      {
        id: "balrog",
        zh: "烈焰怪",
        en: "Flame beast",
        asset: "balrog",
        hp: 120,
        speed: 34,
        reward: 180,
        biteSeconds: 6,
      },
      {
        id: "gus",
        zh: "深海巨怪",
        en: "Deep sea giant",
        asset: "gus",
        hp: 180,
        speed: 20,
        reward: 260,
        biteSeconds: 5,
      },
    ],
    levels: [
      {
        id: "reef",
        zh: "珊瑚初遇",
        en: "Coral beginnings",
        background: "aquarium1",
        startFish: 3,
        monster: "sylv",
        waveSeconds: 55,
        eggPieces: 3,
        priceMultiplier: 1,
      },
      {
        id: "ruins",
        zh: "沉船遗迹",
        en: "Sunken ruins",
        background: "aquarium2",
        startFish: 3,
        monster: "balrog",
        waveSeconds: 45,
        eggPieces: 3,
        priceMultiplier: 1.4,
      },
      {
        id: "deep",
        zh: "深海守望",
        en: "Deep blue watch",
        background: "aquarium3",
        startFish: 4,
        monster: "gus",
        waveSeconds: 38,
        eggPieces: 3,
        priceMultiplier: 1.8,
      },
    ],
    assets: {},
  };
  const clone = (x) => JSON.parse(JSON.stringify(x));
  function validate(c, base) {
    if (
      !c ||
      c.version !== 1 ||
      !c.settings ||
      !Array.isArray(c.monsters) ||
      !Array.isArray(c.levels) ||
      !c.assets ||
      typeof c.assets !== "object"
    )
      throw Error("Invalid configuration structure");
    if (
      !c.levels.length ||
      !c.monsters.length ||
      c.levels.length > 100 ||
      c.monsters.length > 100
    )
      throw Error("Require 1–100 levels and monsters");
    const assets = { ...base, ...c.assets };
    for (const [k, a] of Object.entries(c.assets)) {
      if (
        !/^[a-zA-Z0-9_-]{1,64}$/.test(k) ||
        !a ||
        !/^data:image\/(png|jpeg|webp);base64,/.test(a.src) ||
        a.src.length > 1500000 ||
        !Number.isInteger(a.cols) ||
        a.cols < 1 ||
        a.cols > 100 ||
        !Number.isInteger(a.rows) ||
        a.rows < 1 ||
        a.rows > 100
      )
        throw Error("Invalid asset: " + k);
    }
    function num(v, min, max, label) {
      if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max)
        throw Error(label + ": " + min + "–" + max);
    }
    for (const k of Object.keys(defaults.settings))
      num(
        c.settings[k],
        k === "initialMoney" ? 0 : 1,
        k === "stock" ? 100 : 100000,
        k,
      );
    num(c.settings.refreshSeconds, 5, 3600, "refreshSeconds");
    num(c.settings.hungerSeconds, 10, 3600, "hungerSeconds");
    num(c.settings.coinInterval, 1, 3600, "coinInterval");
    if (!Number.isInteger(c.settings.stock))
      throw Error("stock must be integer");
    for (const group of [c.monsters, c.levels]) {
      const ids = new Set();
      for (const v of group) {
        if (!/^[a-zA-Z0-9_-]{1,64}$/.test(v.id) || ids.has(v.id))
          throw Error("Duplicate/invalid ID: " + v.id);
        ids.add(v.id);
        if (!v.zh || !v.en || v.zh.length > 60 || v.en.length > 60)
          throw Error("Both language names required");
      }
    }
    for (const m of c.monsters) {
      if (
        m.behavior &&
        ![
          "chase",
          "food",
          "missile",
          "armored",
          "split",
          "psycho",
          "reflector",
          "twin",
          "boss",
        ].includes(m.behavior)
      )
        throw Error("Invalid monster behavior");
      if (!assets[m.asset]) throw Error("Unknown sprite: " + m.asset);
      for (const k of ["hp", "speed", "reward", "biteSeconds"])
        num(m[k], 1, 10000, k);
    }
    for (const l of c.levels) {
      if (l.tank !== undefined) {
        num(l.tank, 1, 5, "tank");
        if (!Number.isInteger(l.tank)) throw Error("tank must be integer");
      }
      if (l.boss !== undefined && typeof l.boss !== "boolean")
        throw Error("boss must be boolean");
      if (!assets[l.background] || !c.monsters.some((m) => m.id === l.monster))
        throw Error("Invalid level asset/monster: " + l.id);
      num(l.startFish, 1, 50, "startFish");
      num(l.waveSeconds, 5, 3600, "waveSeconds");
      num(l.eggPieces, 1, 20, "eggPieces");
      num(l.priceMultiplier, 0.1, 100, "priceMultiplier");
      if (!Number.isInteger(l.startFish) || !Number.isInteger(l.eggPieces))
        throw Error("Counts must be integers");
    }
    if (c.modes) {
      for (const k of ["timeTrialSeconds", "challengeRewards"]) {
        if (!Array.isArray(c.modes[k]) || c.modes[k].length !== 4)
          throw Error("Invalid mode setting: " + k);
        for (const v of c.modes[k]) num(v, 1, 100000, k);
      }
      num(c.modes.bonusSeconds, 1, 600, "bonusSeconds");
      num(c.modes.virtualShellInterval, 1, 3600, "virtualShellInterval");
      if (c.modes.kingAgeSeconds !== undefined)
        num(c.modes.kingAgeSeconds, 1, 86400, "kingAgeSeconds");
      if (c.modes.kingMeals !== undefined) {
        num(c.modes.kingMeals, 1, 1000, "kingMeals");
        if (!Number.isInteger(c.modes.kingMeals))
          throw Error("kingMeals must be integer");
      }
    }
    if (JSON.stringify(c).length > 3500000)
      throw Error("Configuration exceeds 3.5 MB");
    root.Mechanical?.validate(c);
    return true;
  }
  // Reconstructed mechanics; timing/balance values are local tuning, not binary-exact claims.
  const PETS = [
    [
      "stinky",
      "蜗牛史汀奇",
      "Stinky",
      "collect",
      "沿缸底收集金币",
      "Collects coins along the bottom",
    ],
    [
      "niko",
      "珍珠蚌尼可",
      "Niko",
      "pearl",
      "定期产出珍珠",
      "Produces pearls periodically",
    ],
    [
      "itchy",
      "剑鱼伊奇",
      "Itchy",
      "attack",
      "主动攻击入侵怪物",
      "Attacks invading aliens",
    ],
    [
      "prego",
      "鱼妈妈普蕾歌",
      "Prego",
      "breed",
      "定期生下小鱼",
      "Gives birth to guppies",
    ],
    [
      "zorf",
      "海马佐夫",
      "Zorf",
      "feed",
      "自动投放饲料",
      "Drops food automatically",
    ],
    [
      "clyde",
      "水母克莱德",
      "Clyde",
      "collect",
      "游动收集金币",
      "Swims to collect coins",
    ],
    [
      "vert",
      "骷髅鱼维特",
      "Vert",
      "gold",
      "定期产出金币",
      "Produces gold coins",
    ],
    [
      "rufus",
      "螃蟹鲁弗斯",
      "Rufus",
      "attack",
      "攻击靠近缸底的怪物",
      "Attacks aliens near the bottom",
    ],
    [
      "meryl",
      "美人鱼梅丽尔",
      "Meryl",
      "song",
      "歌唱时提高鱼群产币速度",
      "Singing accelerates fish income",
    ],
    [
      "wadsworth",
      "鲸鱼沃兹沃斯",
      "Wadsworth",
      "protect",
      "入侵时保护小鱼免遭吞食",
      "Protects young guppies from aliens",
    ],
    [
      "seymour",
      "海龟西摩",
      "Seymour",
      "slow",
      "减缓金币下落并延长停留",
      "Slows falling coins and extends their lifetime",
    ],
    [
      "shrapnel",
      "机器鱼榴弹",
      "Shrapnel",
      "bomb",
      "产出高价值炸弹，接触鱼时爆炸，点击可收取",
      "Produces valuable bombs: collect by clicking before they touch fish",
    ],
    [
      "gumbo",
      "灯笼鱼甘波",
      "Gumbo",
      "lure",
      "吸引鱼群远离怪物",
      "Lures fish away from aliens",
    ],
    [
      "blip",
      "海豚布利普",
      "Blip",
      "radar",
      "提前预警入侵并显示鱼群饥饿",
      "Warns of invasions and reveals fish hunger",
    ],
    [
      "rhubarb",
      "寄居蟹大黄",
      "Rhubarb",
      "herd",
      "将底部鱼群赶往上层",
      "Herds fish away from the bottom",
    ],
    [
      "nimbus",
      "蝠鲼尼姆布斯",
      "Nimbus",
      "bounce",
      "将底部金币弹回水中",
      "Bounces coins upward from the bottom",
    ],
    [
      "amp",
      "电鳗安普",
      "Amp",
      "shock",
      "点击释放电击，将鱼转化为钻石",
      "Click to discharge and turn fish into diamonds",
    ],
    [
      "gash",
      "鲨鱼加什",
      "Gash",
      "shark",
      "吞食小鱼维持生命并攻击怪物",
      "Eats guppies and attacks aliens",
    ],
    [
      "angie",
      "天使鱼安吉",
      "Angie",
      "revive",
      "定期复活一条死亡的鱼",
      "Periodically revives a dead fish",
    ],
    [
      "presto",
      "变身蝌蚪普雷斯托",
      "Presto",
      "transform",
      "可选择变身为已解锁的其他宠物",
      "Choose another unlocked pet to transform into",
    ],
    [
      "brink",
      "彩鱼布林克利",
      "Brinkley",
      "convert",
      "吃下饲料后吐出宝物",
      "Converts food into treasure",
    ],
    [
      "nostradamus",
      "鼻子鱼诺斯特拉达姆斯",
      "Nostradamus",
      "delay",
      "延缓怪物入侵并定期产币",
      "Delays invasions and produces coins",
    ],
    [
      "stanley",
      "海蛇斯坦利",
      "Stanley",
      "projectile",
      "发射弹丸攻击怪物",
      "Fires projectiles at aliens",
    ],
    [
      "walter",
      "企鹅沃尔特",
      "Walter",
      "boost",
      "点击激励附近宠物立即发动能力",
      "Click to trigger nearby pets sooner",
    ],
  ].map(([id, zh, en, ability, descriptionZh, descriptionEn]) => ({
    id,
    zh,
    en,
    asset: id,
    ability,
    descriptionZh,
    descriptionEn,
  }));
  const FISH_TYPES = {
    guppy: {
      zh: "小鱼",
      en: "Guppy",
      asset: "smallswim",
      price: 100,
      diet: "food",
      value: 25,
      row: 0,
    },
    carnivore: {
      zh: "食肉鱼",
      en: "Carnivore",
      asset: "smallswim",
      price: 1000,
      diet: "guppy",
      value: 200,
      row: 4,
    },
    starcatcher: {
      zh: "星星捕手",
      en: "Starcatcher",
      asset: "starcatcher",
      price: 750,
      diet: "star",
      value: 200,
      row: 0,
    },
    guppycruncher: {
      zh: "食鱼虫",
      en: "Guppycruncher",
      asset: "grubgrubber",
      price: 750,
      diet: "guppy",
      value: 150,
      row: 0,
    },
    beetlemuncher: {
      zh: "甲虫吞食者",
      en: "Beetlemuncher",
      asset: "gekko",
      price: 2000,
      diet: "beetle",
      value: 200,
      row: 0,
    },
    breeder: {
      zh: "繁殖鱼",
      en: "Breeder",
      asset: "breeder",
      price: 200,
      diet: "food",
      value: 0,
      row: 0,
    },
    ultravore: {
      zh: "巨型食肉鱼",
      en: "Ultravore",
      asset: "ultravore",
      price: 10000,
      diet: "carnivore",
      value: 2000,
      row: 0,
    },
  };
  const extraMonsters = [
    ["destructor", "机械毁灭者", "Destructor", "missile", 160],
    ["ulysses", "独眼巨兽", "Ulysses", "reflector", 220],
    ["psychosquid", "精神乌贼", "Psychosquid", "psycho", 170],
    ["boss", "终极怪物", "Final boss", "boss", 1000],
    ["bilaterus", "双头巨兽", "Bilaterus", "twin", 260],
    ["smallsylv", "小型入侵者", "MiniSylvester", "chase", 30],
  ];
  defaults.monsters[0].behavior = "chase";
  defaults.monsters[1].behavior = "chase";
  defaults.monsters[2].behavior = "food";
  for (const [id, zh, en, behavior, hp] of extraMonsters)
    defaults.monsters.push({
      id,
      zh,
      en,
      asset: id,
      behavior,
      hp,
      speed: 25,
      reward: hp * 2,
      biteSeconds: 6,
    });
  defaults.monsters.find((m) => m.id === "smallsylv").summonOnly = true;
  defaults.levels = Array.from({ length: 20 }, (_, i) => {
    const tank = Math.floor(i / 5) + 1,
      n = (i % 5) + 1;
    return {
      id: `tank${tank}_${n}`,
      zh: `水族箱 ${tank} · ${n}`,
      en: `Tank ${tank} · ${n}`,
      tank,
      background: "aquarium" + tank,
      startFish: 3,
      // Authored rotation to exercise each shipped alien; exact original schedule remains unverified.
      monster: [
        ["sylv", "sylv", "balrog", "sylv", "balrog"],
        ["gus", "sylv", "gus", "balrog", "gus"],
        [
          "destructor",
          "psychosquid",
          "destructor",
          "psychosquid",
          "destructor",
        ],
        ["ulysses", "psychosquid", "bilaterus", "destructor", "ulysses"],
      ][tank - 1][n - 1],
      waveSeconds: 60 - n * 5,
      eggPieces: 3,
      priceMultiplier: 1 + (tank - 1) * 0.7 + (n - 1) * 0.2,
    };
  });
  defaults.levels.push({
    id: "final_boss",
    zh: "最终决战",
    en: "Final battle",
    tank: 5,
    background: "aquarium5",
    startFish: 8,
    monster: "boss",
    waveSeconds: 30,
    eggPieces: 3,
    priceMultiplier: 5,
    boss: true,
  });
  defaults.modes = {
    timeTrialSeconds: [300, 600, 600, 600],
    challengeRewards: [2000, 5000, 10000, 20000],
    bonusSeconds: 20,
    virtualShellInterval: 30,
    kingAgeSeconds: 600,
    kingMeals: 20,
  };
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const nearest = (a, list) =>
    list.reduce(
      (best, b) => (!best || distance(a, b) < distance(a, best) ? b : best),
      null,
    );
  class Game {
    constructor(config, level = 0, difficulty = 1, options = {}) {
      this.config = clone(config);
      this.level = Math.max(0, Math.min(level, config.levels.length - 1));
      this.difficulty = difficulty;
      this.mode = options.mode || "adventure";
      this.money = config.settings.initialMoney;
      this.fish = [];
      this.food = [];
      this.coins = [];
      this.aliens = [];
      this.effects = [];
      this.projectiles = [];
      this.deadFish = [];
      this.visuals = [];
      this.pets = [];
      this.deadPets = [];
      this.bossSurvival =
        this.mode === "adventure" && this.stage.id === "final_boss";
      this.feedType = "food";
      this.time = 0;
      this.wave = 0;
      this.eggs = 0;
      this.weapon = 1;
      this.nutrition = 0;
      this.timeLeft =
        this.mode === "timeTrial"
          ? this.modeSettings.timeTrialSeconds[this.tankIndex]
          : this.mode === "bonus"
            ? this.modeSettings.bonusSeconds
            : 0;
      this.shells = 0;
      this.collected = 0;
      this.totalEarned = 0;
      this.priceAge = 0;
      this.eggAge = 0;
      this.combo = 0;
      this.lastShell = -1;
      this.bonusSpawn = 0;
      this.virtualOptions = { dropShells: true, ...options.virtualOptions };
      this.habitat = { capacity: 0, filter: 0, reactor: 0, ...options.habitat };
      this.unlockedPets = options.unlockedPets || [];
      this.refreshIn = config.settings.refreshSeconds;
      this.stock = {};
      this.discount = "fish";
      this.status = "playing";
      this.events = [];
      this.refresh();
      this.discount = "fish";
      for (const p of this.bossSurvival
        ? PETS.slice(0, 20)
            .filter((p) => p.id !== "angie")
            .map((p) => p.id)
        : options.pets || [])
        this.addPet(typeof p === "string" ? p : p.id);
      this.totalBossPets = this.bossSurvival ? this.pets.length : 0;
      if (this.mode === "virtual") {
        for (const f of options.virtualFish || [])
          this.addFish(f.type || "guppy", f);
      } else if (this.mode !== "bonus" && !this.bossSurvival) {
        for (let i = 0; i < this.stage.startFish; i++)
          this.addFish(
            FISH_TYPES[this.stage.initialFish]
              ? this.stage.initialFish
              : this.stage.tank === 4
                ? "breeder"
                : "guppy",
          );
      }
      if (this.stage.boss && this.mode === "adventure") this.spawnAlien("boss");
    }
    get stage() {
      return this.config.levels[this.level];
    }
    get settings() {
      return this.config.settings;
    }
    get modeSettings() {
      return { ...defaults.modes, ...this.config.modes };
    }
    get tankIndex() {
      return Math.min(
        3,
        Math.max(0, (this.stage.tank || Math.floor(this.level / 5) + 1) - 1),
      );
    }
    emit(e) {
      this.events.push(e);
    }
    hasPet(id) {
      return this.pets.some(
        (p) => p.id === id || (p.id === "presto" && p.form === id),
      );
    }
    get invasionWarning() {
      return (
        this.hasPet("blip") &&
        this.mode !== "virtual" &&
        this.stage.waveSeconds / this.difficulty - this.wave <= 10
      );
    }
    hasFishTrait(f, trait) {
      return (
        f.trait === trait ||
        (Array.isArray(f.traits) && f.traits.includes(trait))
      );
    }
    setFeedType(type) {
      if (
        ![
          "food",
          "guppy",
          "star",
          "beetle",
          "carnivore",
          "ultravore",
          "pizza",
          "chicken",
          "icecream",
        ].includes(type)
      )
        return false;
      this.feedType = type;
      return true;
    }
    petIdentity(p) {
      return p.id === "presto" && p.form ? p.form : p.id;
    }
    finishTimed() {
      if (
        this.timeLeft <= 0 &&
        this.status === "playing" &&
        ["timeTrial", "bonus"].includes(this.mode)
      ) {
        this.status = "won";
        if (this.mode === "timeTrial")
          this.shells += Math.floor(this.money * 0.05);
        this.emit("win");
      }
    }
    setPetForm(id) {
      if (
        id === "presto" ||
        !this.unlockedPets.includes(id) ||
        !PETS.some((p) => p.id === id)
      )
        return false;
      const p = this.pets.find((p) => p.id === "presto");
      if (!p) return false;
      p.form = id;
      p.timer = 0;
      return true;
    }
    addFish(type = "guppy", extra = {}) {
      const f = {
        type,
        asset: FISH_TYPES[type]?.asset || "smallswim",
        x: 130 + Math.random() * 650,
        y: 100 + Math.random() * 350,
        dir: Math.random() < 0.5 ? -1 : 1,
        hunger: 10,
        age: 0,
        coin: Math.random() * 5,
        grown: 0,
        adultAge: 0,
        lifetimeMeals: 0,
        feedCount: 0,
        ...extra,
      };
      this.fish.push(f);
      return f;
    }
    addPet(id) {
      if (!PETS.some((p) => p.id === id)) return false;
      this.pets.push({
        id,
        x: 80 + Math.random() * 800,
        y: id === "stinky" ? 550 : 120 + Math.random() * 350,
        dir: 1,
        timer: 0,
        cooldown: 0,
        alive: true,
        health: 100,
        maxHealth: 100,
      });
      return true;
    }
    damagePet(p, amount = 100) {
      if (!this.bossSurvival || !this.pets.includes(p) || p.alive === false)
        return false;
      p.health = Math.max(0, (p.health ?? 100) - amount);
      if (p.health <= 0) {
        p.alive = false;
        this.pets = this.pets.filter((v) => v !== p);
        this.deadPets.push({ ...p });
        this.visual("death", p.x, p.y, { asset: p.id, dir: p.dir });
        this.emit("die");
      }
      if (!this.pets.length && this.status === "playing") {
        this.status = "lost";
        this.emit("lost");
      }
      return true;
    }
    shopKeys() {
      if (this.bossSurvival) return ["weapon"];
      if (this.mode === "bonus" || this.mode === "virtual") return [];
      const keys = ["fish", "food", "weapon"];
      if (this.stage.chapter === "mechanical") {
        keys.push("copperfin", "voltfin", "vaultfin");
        if (this.mode === "timeTrial") keys.push("pet");
        else keys.push("egg");
        return keys;
      }
      const tank = this.stage.tank || 1;
      if (tank === 1) keys.push("carnivore");
      if (tank === 2) keys.push("starPotion", "starcatcher");
      if (tank === 3) keys.push("guppycruncher", "beetlemuncher");
      if (tank >= 4) keys.push("breeder", "carnivore", "ultravore");
      if (this.mode === "timeTrial") keys.push("pet");
      else if (!this.stage.boss) keys.push("egg");
      return keys;
    }
    price(k) {
      let v =
        {
          fish: this.settings.fishPrice,
          food: 100 * (1 + this.nutrition),
          weapon: this.settings.weaponPrice * this.weapon,
          egg: this.settings.eggPrice * this.stage.priceMultiplier,
          starPotion: 250,
          pet: 500 * Math.pow(2, this.pets.length),
        }[k] ??
        this.config.mechanical?.fish?.[k]?.price ??
        FISH_TYPES[k]?.price ??
        Infinity;
      if (this.mode === "challenge")
        v *= 1 + (k === "egg" ? this.eggAge : this.priceAge) / 90;
      return Math.ceil(v * (this.discount === k ? 0.85 : 1));
    }
    buy(k) {
      if (
        this.status !== "playing" ||
        !this.shopKeys().includes(k) ||
        this.stock[k] <= 0 ||
        this.money < this.price(k) ||
        (k === "pet" && !this.unlockedPets.length)
      )
        return false;
      this.money -= this.price(k);
      this.stock[k]--;
      if (k === "starPotion")
        this.potionCharges = (this.potionCharges || 0) + 1;
      if (k === "fish") this.addFish();
      if (FISH_TYPES[k]) this.addFish(k);
      if (k === "food") this.nutrition++;
      if (k === "weapon") this.weapon++;
      if (k === "pet")
        this.addPet(
          this.unlockedPets[
            Math.floor(Math.random() * this.unlockedPets.length)
          ],
        );
      if (k === "egg") {
        this.eggs++;
        this.priceAge = 0;
        if (this.eggs >= this.stage.eggPieces) {
          this.status = "won";
          this.visual("hatch", 480, 270, {
            asset: "hatchanimation",
            life: 2,
            duration: 2,
          });
          this.emit("hatch");
          if (this.mode === "challenge")
            this.shells += this.modeSettings.challengeRewards[this.tankIndex];
          this.emit("win");
        }
      }
      this.emit("buy");
      return true;
    }
    refresh(paid = false) {
      if (paid) {
        if (
          this.status !== "playing" ||
          this.money < this.settings.refreshPrice
        )
          return false;
        this.money -= this.settings.refreshPrice;
      }
      this.stock = {
        fish: this.settings.stock,
        food: 3,
        weapon: 3,
        egg: 99,
        pet: 99,
        starPotion: 99,
      };
      for (const k of Object.keys(FISH_TYPES))
        this.stock[k] = this.settings.stock;
      this.discount = ["fish", "food", "weapon"][Math.floor(Math.random() * 3)];
      this.refreshIn = this.settings.refreshSeconds;
      return true;
    }
    spawnAlien(id = this.stage.monster) {
      const m = this.config.monsters.find((m) => m.id === id);
      if (!m) return null;
      const scale =
        this.difficulty * (this.mode === "challenge" ? 1 + this.time / 120 : 1);
      const a = {
        ...m,
        hp: m.hp * scale,
        maxHP: m.hp * scale,
        x: 850,
        y: 250,
        bite: 0,
        shot: 0,
        dir: -1,
      };
      this.aliens.push(a);
      this.emit("awooga");
      return a;
    }
    drop(x, y, value, row = 0, extra = {}) {
      this.coins.push({
        x,
        y,
        value,
        row,
        kind: this.mode === "virtual" ? "shell" : "money",
        life: 18,
        ...extra,
      });
    }
    collect(c) {
      if (!this.coins.includes(c)) return;
      this.coins = this.coins.filter((v) => v !== c);
      if (c.kind === "shell") {
        let value = c.value;
        if (this.mode === "bonus") {
          this.combo = c.row === this.lastShell ? this.combo + 1 : 1;
          this.lastShell = c.row;
          value *= Math.min(10, this.combo);
        }
        this.shells += value;
      } else this.money += c.value;
      this.totalEarned += c.value;
      this.collected++;
      this.emit("points");
    }
    visual(type, x, y, extra = {}) {
      this.visuals.push({ type, x, y, life: 1.1, duration: 1.1, ...extra });
    }
    alienTargets(a) {
      return a.behavior === "twin"
        ? [
            { x: a.x - 48, y: a.y - 24 },
            { x: a.x + 48, y: a.y + 24 },
          ]
        : [{ x: a.x, y: a.y }];
    }
    scareFish(x, y) {
      if (this.mode !== "virtual") return false;
      for (const f of this.fish)
        if (distance(f, { x, y }) < 180) {
          f.dir = f.x >= x ? 1 : -1;
          f.scaredUntil = this.time + 2;
          f.mood = "scared";
        }
      return true;
    }
    damage(a, value) {
      if (a.behavior === "psycho" && a.blue) {
        a.hp = Math.min(a.maxHP, a.hp + value);
        return;
      }
      a.hp -= value;
      if (a.hp > 0) return;
      this.aliens = this.aliens.filter((v) => v !== a);
      this.visual("explosion", a.x, a.y, { asset: "explosion" });
      this.money += a.reward;
      this.totalEarned += a.reward;
      if (a.behavior === "split" && !a.child) {
        for (let i = 0; i < 2; i++)
          this.aliens.push({
            ...a,
            hp: a.maxHP * 0.25,
            maxHP: a.maxHP * 0.25,
            child: true,
            behavior: "chase",
            x: a.x + i * 30,
            speed: a.speed * 1.5,
          });
      }
      if (a.behavior === "boss" && this.stage.boss) {
        this.status = "won";
        this.emit("win");
      }
    }
    click(x, y) {
      if (this.status !== "playing") return;
      const point = { x, y };
      const c = this.coins.find((c) => distance(c, point) < 30);
      if (c) {
        this.collect(c);
        return "coin";
      }
      const pet = this.pets.find(
        (p) =>
          ["amp", "walter"].includes(this.petIdentity(p)) &&
          distance(p, point) < 35,
      );
      if (pet && pet.cooldown <= 0) {
        pet.cooldown = 25;
        if (this.petIdentity(pet) === "amp") {
          for (const f of this.fish.slice(
            0,
            Math.max(0, this.fish.length - 1),
          )) {
            this.drop(f.x, f.y, 200, 3);
            if (this.mode !== "virtual")
              f.hunger = this.settings.hungerSeconds + 1;
          }
        } else
          for (const p of this.pets)
            if (p !== pet && distance(p, pet) < 240) p.timer += 25;
        return "pet";
      }
      if (this.potionCharges > 0) {
        this.potionCharges--;
        this.food.push({ x, y, life: 14, foodType: "potion" });
        this.emit("dropfood");
        return "potion";
      }
      const a = this.aliens.find((a) =>
        this.alienTargets(a).some((t) => distance(t, point) < 65),
      );
      if (a) {
        if (a.behavior === "food") {
          if (
            this.food.length < 20 &&
            (this.mode === "virtual" || this.money >= this.settings.foodPrice)
          ) {
            if (this.mode !== "virtual") this.money -= this.settings.foodPrice;
            this.food.push({
              x,
              y,
              life: 14,
              foodType: this.mode === "virtual" ? this.feedType : "food",
            });
            this.emit("dropfood");
          }
          return "food";
        }
        let damage = this.settings.weaponDamage * this.weapon;
        if (a.behavior === "armored" && x > a.x) damage *= 0.2;
        this.damage(a, damage);
        const pushX = a.x - x,
          pushY = a.y - y,
          d = Math.hypot(pushX, pushY) || 1;
        a.x = Math.max(70, Math.min(890, a.x + (pushX / d) * 15));
        a.y = Math.max(70, Math.min(530, a.y + (pushY / d) * 15));
        this.effects.push({ x, y, life: 0.25 });
        this.emit("hit");
        return "hit";
      }
      const missile = this.projectiles.find(
        (p) => p.hostile && distance(p, point) < 25,
      );
      if (missile) {
        if (missile.reflectable) {
          missile.hostile = false;
          missile.reflected = true;
          missile.life = 6;
        } else this.projectiles = this.projectiles.filter((p) => p !== missile);
        this.emit("hit");
        return "hit";
      }
      const nearby = this.aliens.find((a) => distance(a, point) < 120);
      if (nearby) {
        const dx = nearby.x - x,
          dy = nearby.y - y,
          d = Math.hypot(dx, dy) || 1;
        nearby.x = Math.max(50, Math.min(910, nearby.x + (dx / d) * 20));
        nearby.y = Math.max(50, Math.min(550, nearby.y + (dy / d) * 20));
        this.effects.push({ x, y, life: 0.25 });
        this.emit("hit");
        return "deflect";
      }
      if (this.bossSurvival) {
        this.effects.push({ x, y, life: 0.25 });
        this.emit("hit");
        return "hit";
      }
      if (this.mode === "bonus") return;
      if (
        (this.mode === "virtual" || this.money >= this.settings.foodPrice) &&
        this.food.length < 20
      ) {
        if (this.mode !== "virtual") this.money -= this.settings.foodPrice;
        this.food.push({
          x,
          y,
          life: 14,
          foodType: this.mode === "virtual" ? this.feedType : "food",
        });
        this.emit("dropfood");
        return "food";
      }
    }
    moveTo(entity, target, speed, dt) {
      const dx = target.x - entity.x,
        dy = target.y - entity.y,
        d = Math.hypot(dx, dy);
      entity.dir = dx > 0 ? 1 : -1;
      entity.x += (dx / (d || 1)) * Math.min(speed * dt, d);
      entity.y += (dy / (d || 1)) * Math.min(speed * dt, d);
      return d;
    }
    petStep(dt) {
      for (const p of this.pets) {
        const identity = this.petIdentity(p);
        p.timer += dt;
        p.cooldown = Math.max(0, p.cooldown - dt);
        let ability = PETS.find((v) => v.id === p.id).ability;
        if (ability === "transform")
          ability = PETS.find((v) => v.id === p.form)?.ability || "none";
        if (ability === "magnet") {
          const target = nearest(p, this.coins);
          if (
            target &&
            this.moveTo(
              p,
              target,
              this.config.mechanical?.magnetSpeed || 130,
              dt,
            ) < 55
          )
            this.collect(target);
        } else if (
          ability === "repair" &&
          p.timer >= (this.config.mechanical?.repairSeconds || 12)
        ) {
          p.timer = 0;
          const f = [...this.fish].sort((a, b) => b.hunger - a.hunger)[0];
          if (f) {
            f.hunger = Math.max(0, f.hunger - 22);
            this.visual("growth", f.x, f.y, { asset: "sparkle" });
          }
          const shot = this.projectiles.find((v) => v.hostile);
          if (shot) this.projectiles.splice(this.projectiles.indexOf(shot), 1);
        } else if (ability === "collect") {
          const target = nearest(p, this.coins);
          if (target) {
            const d = this.moveTo(
              p,
              identity === "stinky" ? { x: target.x, y: 550 } : target,
              60,
              dt,
            );
            if (d < 30 && (identity !== "stinky" || target.y > 500))
              this.collect(target);
          }
        } else if (["attack", "shark", "projectile"].includes(ability)) {
          const a = nearest(p, this.aliens);
          if (a) {
            this.moveTo(p, a, 70, dt);
            if (p.timer > 1.2 && (identity !== "rufus" || a.y > 400)) {
              p.timer = 0;
              if (ability === "projectile")
                this.projectiles.push({
                  x: p.x,
                  y: p.y,
                  target: a.id,
                  hostile: false,
                  life: 4,
                });
              else if (distance(p, a) < 90)
                this.damage(a, ability === "shark" ? 25 : 10);
            }
          }
          if (ability === "shark") p.hungerTimer = (p.hungerTimer || 0) + dt;
          if (ability === "shark" && p.hungerTimer > 30) {
            const f = this.fish.find((f) => f.type === "guppy");
            if (f && this.fish.length > 1 && this.mode !== "virtual")
              f.hunger = this.settings.hungerSeconds + 1;
            p.hungerTimer = 0;
          }
        } else if (ability === "feed" && p.timer > 8) {
          p.timer = 0;
          this.food.push({ x: p.x, y: p.y, life: 14, foodType: "food" });
        } else if (
          ability === "breed" &&
          p.timer > 35 &&
          this.fish.length < 100 &&
          this.mode !== "virtual"
        ) {
          p.timer = 0;
          this.addFish();
        } else if (
          ["gold", "pearl", "bomb", "delay"].includes(ability) &&
          p.timer > (ability === "pearl" ? 25 : 15)
        ) {
          p.timer = 0;
          this.drop(
            p.x,
            p.y,
            this.mode === "virtual"
              ? 5
              : ability === "pearl"
                ? 250
                : ability === "bomb"
                  ? 150
                  : 35,
            ability === "pearl" ? 3 : 1,
            { bomb: ability === "bomb" },
          );
        } else if (
          ability === "revive" &&
          p.timer > 25 &&
          this.deadFish.length
        ) {
          p.timer = 0;
          const f = this.deadFish.pop();
          this.addFish(f.type, { ...f, hunger: 0 });
        } else if (ability === "bounce") {
          for (const c of [...this.coins, ...this.food])
            if (c.y > 535 && !c.bounced) {
              c.y -= 130;
              c.bounced = true;
            }
        } else if (ability === "convert") {
          const f = nearest(
            p,
            this.food.filter((f) => f.life > 0),
          );
          if (f && this.moveTo(p, f, 45, dt) < 20) {
            f.life = 0;
            this.drop(p.x, p.y, this.mode === "virtual" ? 5 : 150, 3);
          }
        }
        if (
          !["collect", "attack", "shark", "projectile", "convert"].includes(
            ability,
          )
        ) {
          p.x += Math.sin(this.time * 0.3 + p.y) * 12 * dt;
          p.x = Math.max(40, Math.min(920, p.x));
        }
      }
    }
    step(dt) {
      for (const v of this.visuals) {
        v.life -= Math.min(0.05, Math.max(0, dt));
        if (v.type === "death") v.y -= 15 * dt;
      }
      this.visuals = this.visuals.filter((v) => v.life > 0);
      if (this.status !== "playing") return;
      dt = Math.min(0.05, Math.max(0, dt));
      if (["timeTrial", "bonus"].includes(this.mode))
        dt = Math.min(dt, this.timeLeft);
      this.time += dt;
      this.priceAge += dt;
      this.eggAge += dt;
      if (this.mode === "timeTrial" || this.mode === "bonus")
        this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (this.mode === "bonus") {
        this.bonusSpawn += dt;
        if (this.bonusSpawn > 0.23) {
          this.bonusSpawn = 0;
          const row = Math.floor(Math.random() * 4);
          this.drop(40 + Math.random() * 880, -20, [1, 2, 3, 5][row], row, {
            kind: "shell",
            life: 7,
          });
        }
        for (const c of this.coins) {
          c.y += 90 * dt;
          c.life -= dt;
        }
        this.coins = this.coins.filter((c) => c.y < 600 && c.life > 0);
        this.finishTimed();
        return;
      }
      this.refreshIn -= dt;
      if (this.refreshIn <= 0) this.refresh();
      this.wave += dt * (this.hasPet("nostradamus") ? 0.7 : 1);
      if (
        (this.mode !== "virtual" || this.virtualOptions.alienAttractor) &&
        !this.stage.boss &&
        this.wave >=
          this.stage.waveSeconds /
            this.difficulty /
            (this.mode === "challenge" ? 1 + this.time / 180 : 1)
      ) {
        this.wave = 0;
        this.spawnAlien();
      }
      this.petStep(dt);
      for (const p of this.food) {
        p.y += 28 * dt;
        p.life -= dt;
      }
      this.food = this.food.filter((p) => p.y < 565 && p.life > 0);
      for (const f of this.fish) {
        f.type = f.type || "guppy";
        f.age += dt;
        if (f.grown >= 2) f.adultAge = (f.adultAge || 0) + dt;
        // Reachable authored rule pending recovery of the original random growth condition.
        if (
          this.mode !== "virtual" &&
          f.type === "guppy" &&
          !f.starred &&
          !f.king &&
          f.grown >= 2 &&
          (f.adultAge || 0) >= this.modeSettings.kingAgeSeconds &&
          (f.lifetimeMeals || 0) >= this.modeSettings.kingMeals
        ) {
          f.king = true;
          this.visual("growth", f.x, f.y, {
            asset: "sparkle",
            life: 1.5,
            duration: 1.5,
          });
          this.emit("grow");
        }
        const day = new Date().toISOString().slice(0, 10);
        if (this.mode === "virtual" && f.feedDay !== day) {
          f.feedDay = day;
          f.feedCount = 0;
        }
        if (this.mode === "virtual" && f.feedCount >= 3) f.hunger = 0;
        else
          f.hunger +=
            ((dt *
              this.difficulty *
              (this.config.mechanical?.fish?.[f.type]?.metabolism || 1) *
              (this.stage.metabolism || 1)) /
              (this.mode === "virtual" ? 1 + 0.2 * this.habitat.filter : 1)) *
            (this.mode === "virtual" && this.hasFishTrait(f, "voracious")
              ? 2
              : 1);
        f.coin += dt * (this.hasPet("meryl") && this.time % 30 < 10 ? 2 : 1);
        if (this.mode === "virtual" && f.variant === "cookie") {
          f.abilityTimer = (f.abilityTimer || 0) + dt;
          if (f.abilityTimer >= 12) {
            const hungry = this.fish.find(
              (other) =>
                other !== f &&
                other.hunger > 8 &&
                other.customDiet &&
                other.customDiet !== "food",
            );
            if (hungry) {
              this.food.push({
                x: hungry.x,
                y: Math.max(30, hungry.y - 25),
                life: 14,
                foodType: hungry.customDiet,
              });
              f.abilityTimer = 0;
              this.emit("dropfood");
            }
          }
        }
        const def = {
          ...(FISH_TYPES[f.type] || FISH_TYPES.guppy),
          ...this.config.mechanical?.fish?.[f.type],
        };
        let diet =
          this.mode === "virtual" && f.customDiet ? f.customDiet : def.diet;
        let targets = this.food.filter(
          (p) =>
            p.life > 0 &&
            (this.mode !== "virtual" || (p.foodType || "food") === diet),
        );
        if (this.mode !== "virtual" && ["guppy", "carnivore"].includes(diet))
          targets = this.fish.filter(
            (v) =>
              v !== f &&
              v.type === diet &&
              v.hunger < this.settings.hungerSeconds,
          );
        if (this.mode !== "virtual" && ["star", "beetle"].includes(diet))
          targets = this.coins.filter((c) => c.foodType === diet);
        const target = nearest(f, targets);
        if (target && f.hunger > 8) {
          if (
            this.moveTo(
              f,
              target,
              65 *
                (this.mode === "virtual" && this.hasFishTrait(f, "fast")
                  ? 2
                  : 1),
              dt,
            ) < 15
          ) {
            if (this.mode === "virtual" || diet === "food") target.life = 0;
            else if (["guppy", "carnivore"].includes(diet))
              target.hunger = this.settings.hungerSeconds + 1;
            else this.coins = this.coins.filter((c) => c !== target);
            f.hunger = Math.max(
              0,
              f.hunger -
                this.settings.foodNutrition * (1 + this.nutrition * 0.35),
            );
            const oldGrowth = Math.floor(f.grown);
            if (target.foodType === "potion" && this.mode !== "virtual") {
              if (f.type === "guppy" && f.grown >= 2) f.starred = true;
              else {
                f.hunger = this.settings.hungerSeconds + 1;
                continue;
              }
            }
            f.grown = Math.min(3, f.grown + (def.growth || 0.22));
            if (Math.floor(f.grown) > oldGrowth) {
              this.visual("growth", f.x, f.y, { asset: "sparkle" });
              this.emit("grow");
            }
            f.feedCount = (f.feedCount || 0) + 1;
            f.lifetimeMeals = (f.lifetimeMeals || 0) + 1;
            if (this.mode === "virtual") {
              f.feedDay = new Date().toISOString().slice(0, 10);
              if (f.feedCount >= 3) f.hunger = 0;
            }
            f.animation = "eat";
            f.animUntil = this.time + 0.5;
          }
        } else {
          f.x +=
            f.dir *
            (f.scaredUntil > this.time ? 90 : 24) *
            (this.mode === "virtual" && this.hasFishTrait(f, "fast") ? 2 : 1) *
            dt;
          f.y += Math.sin(f.age * 0.65 + f.x * 0.01) * 9 * dt;
          if (f.x < 40 || f.x > 920) {
            f.dir *= -1;
            f.animation = "turn";
            f.animUntil = this.time + 0.5;
          }
        }
        if (this.hasPet("gumbo") && this.aliens.length) {
          const a = nearest(f, this.aliens);
          if (distance(f, a) < 220)
            this.moveTo(f, { x: a.x < 480 ? 850 : 100, y: 180 }, 40, dt);
        }
        if (this.hasPet("rhubarb") && f.y > 450) f.y -= 40 * dt;
        if (this.mode !== "virtual") f.x += (this.stage.flow || 0) * dt;
        f.x = Math.max(35, Math.min(925, f.x));
        f.y = Math.max(40, Math.min(545, f.y));
        if (f.animUntil < this.time) f.animation = "swim";
        if (this.mode === "virtual")
          f.hunger = Math.min(f.hunger, this.settings.hungerSeconds);
        const interval =
          this.mode === "virtual"
            ? this.modeSettings.virtualShellInterval
            : this.settings.coinInterval;
        const rate =
          (def.production || 1) *
          (this.mode === "virtual" ? 1 + 0.15 * this.habitat.reactor : 1);
        if (
          f.coin > interval / rate &&
          f.hunger < this.settings.hungerSeconds * 0.7
        ) {
          f.coin = 0;
          if (this.mode === "virtual") {
            if (this.virtualOptions.dropShells)
              this.drop(
                f.x,
                f.y,
                1 + Math.floor(f.grown),
                Math.floor(f.grown),
                { kind: "shell" },
              );
          } else if (def.mechanical) {
            const tier = Math.min(3, def.baseTier + Math.floor(f.grown));
            this.drop(
              f.x,
              f.y,
              (this.config.mechanical?.currencyValues || [25, 75, 200, 500])[
                tier
              ],
              tier,
              { currencyAsset: "mech_currency" },
            );
          } else if (f.type === "breeder") {
            if (this.fish.length < 100) this.addFish();
          } else {
            let value =
                f.type === "guppy"
                  ? Math.round(
                      this.settings.coinValue *
                        (f.king ? 200 / 15 : f.grown >= 2 ? 35 / 15 : 1),
                    )
                  : def.value,
              row =
                f.type === "guppy" ? (f.king ? 3 : f.grown >= 2 ? 1 : 0) : 3,
              foodType;
            if (f.type === "guppy" && f.starred) {
              value = 40;
              row = 2;
              foodType = "star";
            }
            if (f.type === "guppycruncher") {
              foodType = "beetle";
              row = 5;
            }
            this.drop(f.x, f.y, value, row, { foodType });
          }
        }
      }
      for (const a of [...this.aliens]) {
        if (a.behavior === "psycho")
          a.blue = Math.floor(this.time / 6) % 2 === 1;
        a.shot = (a.shot || 0) + dt;
        a.bite += dt;
        if (a.behavior === "food") {
          const food = nearest(
            a,
            this.food.filter((f) => f.life > 0),
          );
          if (food && this.moveTo(a, food, a.speed * 2, dt) < 30) {
            food.life = 0;
            this.damage(a, 30);
            continue;
          }
        }
        if (
          ["missile", "reflector", "boss"].includes(a.behavior) &&
          a.shot > 4
        ) {
          a.shot = 0;
          this.projectiles.push({
            x: a.x,
            y: a.y,
            hostile: true,
            life: 6,
            source: a.id,
            reflectable: a.behavior === "reflector",
          });
        }
        if (a.behavior === "boss") {
          a.summon = (a.summon || 0) + dt;
          if (a.summon > 12 && this.aliens.length < 8) {
            a.summon = 0;
            const child = this.spawnAlien("smallsylv");
            if (child) {
              child.x = a.x;
              child.y = a.y;
              this.visual("warp", a.x, a.y, { asset: "warphole" });
            }
          }
        }
        const target = nearest(
          a,
          this.bossSurvival
            ? this.pets
            : this.fish.filter(
                (f) =>
                  !this.hasPet("wadsworth") ||
                  f.type !== "guppy" ||
                  f.grown >= 2,
              ),
        );
        if (target) {
          const d = this.moveTo(a, target, a.speed, dt);
          if (
            this.alienTargets(a).some((head) => distance(head, target) < 45) &&
            a.bite > a.biteSeconds / this.difficulty
          ) {
            if (this.bossSurvival) this.damagePet(target);
            else if (this.mode !== "virtual")
              target.hunger = this.settings.hungerSeconds + 1;
            else target.hunger = this.settings.hungerSeconds;
            a.bite = 0;
            this.emit("die");
          }
        }
      }
      for (const p of this.projectiles) {
        p.life -= dt;
        const target = nearest(
          p,
          p.hostile ? (this.bossSurvival ? this.pets : this.fish) : this.aliens,
        );
        if (target && this.moveTo(p, target, 110, dt) < 20) {
          if (p.hostile) {
            if (this.bossSurvival) this.damagePet(target);
            else if (this.mode !== "virtual")
              target.hunger = this.settings.hungerSeconds + 1;
          } else this.damage(target, p.reflected ? 40 : 15);
          p.life = 0;
        }
      }
      this.projectiles = this.projectiles.filter((p) => p.life > 0);
      if (this.mode !== "virtual") {
        const dead = this.fish.filter(
          (f) => f.hunger >= this.settings.hungerSeconds,
        );
        for (const f of dead)
          this.visual("death", f.x, f.y, {
            asset:
              f.type === "guppy" || f.type === "carnivore"
                ? "smalldie"
                : f.asset,
            row: f.type === "carnivore" ? 4 : Math.min(2, Math.floor(f.grown)),
            dir: f.dir,
          });
        this.deadFish.push(...dead);
        this.deadFish = this.deadFish.slice(-20);
        this.fish = this.fish.filter(
          (f) => f.hunger < this.settings.hungerSeconds,
        );
        if (dead.length) this.emit("die");
        if (!this.fish.length && !this.bossSurvival) {
          this.status = "lost";
          this.emit("lost");
        }
      }
      for (const c of this.coins) {
        if (c.bomb && this.mode !== "virtual") {
          const f = this.fish.find((f) => distance(c, f) < 25);
          if (f) {
            f.hunger = this.settings.hungerSeconds + 1;
            c.life = 0;
          }
        }
        c.y = Math.min(555, c.y + (this.hasPet("seymour") ? 10 : 30) * dt);
        c.life -= dt * (this.hasPet("seymour") ? 0.5 : 1);
      }
      this.coins = this.coins.filter((c) => c.life > 0);
      for (const e of this.effects) e.life -= dt;
      this.effects = this.effects.filter((e) => e.life > 0);
      this.finishTimed();
    }
    serialize() {
      const o = { ...this };
      delete o.config;
      o.events = [];
      return clone(o);
    }
    static restore(c, s) {
      const fail = () => {
        throw Error("Invalid save");
      };
      const number = (v, min = 0, max = 1e12) =>
        typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
      if (
        !s ||
        typeof s !== "object" ||
        !Number.isInteger(s.level) ||
        s.level < 0 ||
        s.level >= c.levels.length ||
        !Array.isArray(s.fish) ||
        !["playing", "won", "lost"].includes(s.status)
      )
        fail();
      if (
        s.mode !== undefined &&
        !["adventure", "timeTrial", "challenge", "virtual", "bonus"].includes(
          s.mode,
        )
      )
        fail();
      if (s.difficulty !== undefined && !number(s.difficulty, 0.1, 10)) fail();
      for (const key of [
        "money",
        "time",
        "timeLeft",
        "shells",
        "collected",
        "totalEarned",
        "wave",
        "eggs",
        "nutrition",
        "priceAge",
        "eggAge",
        "potionCharges",
        "combo",
        "bonusSpawn",
      ])
        if (s[key] !== undefined && !number(s[key])) fail();
      if (
        s.habitat !== undefined &&
        (!s.habitat ||
          ["capacity", "filter", "reactor"].some(
            (k) =>
              !Number.isInteger(s.habitat[k]) ||
              s.habitat[k] < 0 ||
              s.habitat[k] > 3,
          ))
      )
        fail();
      if (s.weapon !== undefined && !number(s.weapon, 1, 1e6)) fail();
      if (s.refreshIn !== undefined && !number(s.refreshIn, 0, 1e6)) fail();
      if (
        s.runId !== undefined &&
        (typeof s.runId !== "string" || s.runId.length > 128)
      )
        fail();
      if (
        s.feedType !== undefined &&
        ![
          "food",
          "guppy",
          "star",
          "beetle",
          "carnivore",
          "ultravore",
          "pizza",
          "chicken",
          "icecream",
        ].includes(s.feedType)
      )
        fail();
      for (const key of [
        "fish",
        "food",
        "coins",
        "aliens",
        "effects",
        "projectiles",
        "deadFish",
        "deadPets",
        "pets",
        "visuals",
      ]) {
        if (s[key] === undefined) continue;
        if (!Array.isArray(s[key]) || s[key].length > 10000) fail();
        for (const entity of s[key]) {
          if (
            !entity ||
            typeof entity !== "object" ||
            !number(entity.x, -10000, 10000) ||
            !number(entity.y, -10000, 10000)
          )
            fail();
          for (const field of [
            "age",
            "coin",
            "grown",
            "timer",
            "cooldown",
            "feedCount",
            "adultAge",
            "lifetimeMeals",
          ])
            if (entity[field] !== undefined && !number(entity[field])) fail();
          if (
            key === "fish" &&
            (!number(entity.hunger) ||
              (entity.type !== undefined && !FISH_TYPES[entity.type]))
          )
            fail();
          if (
            ["pets", "deadPets"].includes(key) &&
            (!PETS.some((p) => p.id === entity.id) ||
              (entity.form !== undefined &&
                !PETS.some((p) => p.id === entity.form)))
          )
            fail();
          if (
            key === "aliens" &&
            (!number(entity.hp, Number.MIN_VALUE) ||
              !number(entity.maxHP, Number.MIN_VALUE) ||
              entity.hp > entity.maxHP ||
              !c.monsters.some((m) => m.id === entity.id))
          )
            fail();
          if (["pets", "deadPets"].includes(key)) {
            if (
              entity.health !== undefined &&
              !number(entity.health, 0, 100000)
            )
              fail();
            if (
              entity.maxHealth !== undefined &&
              !number(entity.maxHealth, 1, 100000)
            )
              fail();
            if (
              entity.health !== undefined &&
              entity.maxHealth !== undefined &&
              entity.health > entity.maxHealth
            )
              fail();
          }
          if (key === "coins" && !number(entity.value)) fail();
          if (
            ["coins", "food", "effects", "projectiles"].includes(key) &&
            !number(entity.life, -1, 1e6)
          )
            fail();
        }
      }
      if (
        s.virtualOptions !== undefined &&
        (!s.virtualOptions ||
          typeof s.virtualOptions !== "object" ||
          Array.isArray(s.virtualOptions) ||
          Object.values(s.virtualOptions).some((v) => typeof v !== "boolean"))
      )
        fail();
      if (s.stock !== undefined) {
        if (!s.stock || typeof s.stock !== "object" || Array.isArray(s.stock))
          fail();
        for (const v of Object.values(s.stock))
          if (!number(v, 0, 1e6) || !Number.isInteger(v)) fail();
      }
      if (
        s.unlockedPets !== undefined &&
        (!Array.isArray(s.unlockedPets) ||
          s.unlockedPets.some((id) => !PETS.some((p) => p.id === id)))
      )
        fail();
      const g = new Game(c, s.level, s.difficulty || 1, {
        mode: s.mode || "adventure",
      });
      const stock = { ...g.stock, ...s.stock };
      // Never copy arbitrary JSON keys onto an object with executable prototype methods.
      const allowed = new Set([...Object.keys(g), "runId", "potionCharges"]);
      for (const key of Object.keys(s))
        if (allowed.has(key) && key !== "config" && key !== "events")
          g[key] = clone(s[key]);
      g.bossSurvival = g.mode === "adventure" && g.stage.id === "final_boss";
      g.stock = stock;
      g.config = clone(c);
      g.events = [];
      // 0.1 saves predate fish types, independent timers, and expansion stock keys.
      for (const f of g.fish) {
        f.type = f.type || "guppy";
        f.asset = FISH_TYPES[f.type].asset;
        f.feedCount = f.feedCount || 0;
        f.age = f.age || 0;
        f.coin = f.coin || 0;
        f.grown = f.grown || 0;
        f.dir = f.dir === -1 ? -1 : 1;
      }
      g.totalBossPets = g.bossSurvival ? g.pets.length + g.deadPets.length : 0;
      for (const p of g.pets) {
        p.alive = true;
        p.health = p.health ?? 100;
        p.maxHealth = p.maxHealth ?? 100;
        p.timer = p.timer || 0;
        p.cooldown = p.cooldown || 0;
        p.dir = p.dir === -1 ? -1 : 1;
      }
      for (const a of g.aliens) {
        const m = c.monsters.find((m) => m.id === a.id);
        for (const key of [
          "asset",
          "behavior",
          "speed",
          "reward",
          "biteSeconds",
        ])
          a[key] = m[key];
        a.bite = a.bite || 0;
        a.shot = a.shot || 0;
        if (a.child) {
          a.behavior = "chase";
          a.speed = m.speed * 1.5;
        }
      }
      return g;
    }
  }
  root.Aqua = { defaults, validate, Game, clone, PETS, FISH_TYPES };
  if (typeof module !== "undefined") module.exports = root.Aqua;
})(typeof window !== "undefined" ? window : globalThis);
