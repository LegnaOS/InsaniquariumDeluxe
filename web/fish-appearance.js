(function (root) {
  "use strict";
  // The three guppy source atlases are silhouette/eyes, fin light-map, body light-map.
  // Their geometry is shipped art; palette selection below is local deterministic styling.
  const palettes = [
    { body: [255, 193, 56], fin: [250, 53, 106] },
    { body: [107, 219, 232], fin: [62, 111, 218] },
    { body: [221, 146, 236], fin: [103, 65, 198] },
    { body: [137, 219, 139], fin: [36, 139, 129] },
    { body: [249, 147, 116], fin: [228, 64, 92] },
    { body: [232, 232, 218], fin: [241, 167, 56] },
    { body: [152, 169, 244], fin: [232, 131, 215] },
    { body: [245, 191, 220], fin: [204, 75, 166] },
    { body: [197, 234, 109], fin: [100, 169, 74] },
    { body: [249, 220, 125], fin: [106, 178, 214] },
    { body: [139, 222, 207], fin: [126, 89, 190] },
    { body: [239, 132, 74], fin: [99, 48, 83] },
  ];
  const traits = {
    normal: {
      zh: "悠闲",
      en: "Easygoing",
      descriptionZh: "普通饮食与游速。",
      descriptionEn: "Regular diet and swimming speed.",
    },
    fast: {
      zh: "飞鱼性格",
      en: "Speedy",
      descriptionZh: "比普通鱼游得更快。",
      descriptionEn: "Swims faster than regular fish.",
    },
    reverse: {
      zh: "倒着游",
      en: "Backwards swimmer",
      descriptionZh: "保持倒游的独特习惯。",
      descriptionEn: "Swims backwards.",
    },
    musical: {
      zh: "音乐家",
      en: "Musical",
      descriptionZh: "点击鱼或曲目按钮演奏原版随附鱼谱。",
      descriptionEn:
        "Click the fish or its song button to play a shipped fish score.",
    },
    exotic: {
      zh: "异食爱好者",
      en: "Exotic appetite",
      descriptionZh: "只吃信息卡标注的特殊食物。",
      descriptionEn: "Eats the special food shown on its information card.",
    },
    voracious: {
      zh: "大胃口",
      en: "Voracious",
      descriptionZh: "饥饿速度更快；当天喂饱后仍可安心休息。",
      descriptionEn: "Gets hungry faster until its daily meals are complete.",
    },
  };
  const hash = (seed) => {
    let n = 2166136261;
    for (const c of String(seed)) {
      n ^= c.charCodeAt(0);
      n = Math.imul(n, 16777619);
    }
    return n >>> 0;
  };
  function appearanceFor(seed) {
    return JSON.parse(JSON.stringify(palettes[hash(seed) % palettes.length]));
  }
  function validAppearance(p) {
    return (
      p &&
      ["body", "fin"].every(
        (k) =>
          Array.isArray(p[k]) &&
          p[k].length === 3 &&
          p[k].every((v) => Number.isInteger(v) && v >= 0 && v <= 255),
      )
    );
  }
  function composeRGBA(base, fin, body, palette) {
    if (
      !validAppearance(palette) ||
      base.length !== fin.length ||
      base.length !== body.length ||
      base.length % 4
    )
      throw Error("Invalid fish layer data");
    const out = new Uint8ClampedArray(base.length);
    for (let i = 0; i < base.length; i += 4) {
      for (let k = 0; k < 3; k++)
        out[i + k] = Math.min(
          255,
          base[i + k] +
            (fin[i + k] * palette.fin[k]) / 255 +
            (body[i + k] * palette.body[k]) / 255,
        );
      out[i + 3] = base[i + 3];
    }
    return out;
  }
  const cache = new Map();
  function atlas(images, state, appearance) {
    if (!validAppearance(appearance)) return null;
    const key = state + ":" + JSON.stringify(appearance);
    if (cache.has(key)) return cache.get(key);
    const base = images["guppy_" + state + "1"],
      fin = images["guppy_" + state + "2"],
      body = images["guppy_" + state + "3"];
    if (!base || !fin || !body || !root.document) return null;
    try {
      const c = root.document.createElement("canvas");
      c.width = base.width;
      c.height = base.height;
      const x = c.getContext("2d", { willReadFrequently: true });
      const read = (im) => {
        x.clearRect(0, 0, c.width, c.height);
        x.drawImage(im, 0, 0);
        return x.getImageData(0, 0, c.width, c.height);
      };
      const b = read(base),
        f = read(fin),
        g = read(body);
      if (!b?.data || !f?.data || !g?.data) return null;
      const out = x.createImageData(c.width, c.height);
      out.data.set(composeRGBA(b.data, f.data, g.data, appearance));
      x.putImageData(out, 0, 0);
      if (cache.size >= 64) cache.delete(cache.keys().next().value);
      cache.set(key, c);
      return c;
    } catch {
      return null;
    }
  }
  function carnivoreAtlas(images, state, palette) {
    if (!validAppearance(palette)) return null;
    const key = "carnivore:" + state + ":" + JSON.stringify(palette);
    if (cache.has(key)) return cache.get(key);
    const sheet = images.simcarnivore,
      mask =
        images[
          state === "eat"
            ? "smalleat"
            : state === "turn"
              ? "smallturn"
              : "smallswim"
        ];
    if (!sheet || !mask || !root.document) return null;
    try {
      const c = root.document.createElement("canvas");
      c.width = sheet.width;
      c.height = sheet.height / 12;
      const x = c.getContext("2d", { willReadFrequently: true }),
        block = state === "eat" ? 4 : state === "turn" ? 8 : 0;
      const read = (im, row, sh) => {
        x.clearRect(0, 0, c.width, c.height);
        x.drawImage(im, 0, row * sh, im.width, sh, 0, 0, c.width, c.height);
        return x.getImageData(0, 0, c.width, c.height).data;
      };
      const base = read(sheet, block + 3, c.height),
        parts = [
          read(sheet, block, c.height),
          read(sheet, block + 1, c.height),
          read(sheet, block + 2, c.height),
        ],
        alpha = read(mask, 4, mask.height / 5),
        colors = [palette.body, palette.fin, palette.accent || palette.body];
      if (!base || !alpha) return null;
      const out = x.createImageData(c.width, c.height);
      for (let i = 0; i < base.length; i += 4) {
        for (let k = 0; k < 3; k++)
          out.data[i + k] = Math.min(
            255,
            base[i + k] +
              parts.reduce(
                (sum, p, j) => sum + (p[i + k] * colors[j][k]) / 255,
                0,
              ),
          );
        out.data[i + 3] = alpha[i + 3];
      }
      x.putImageData(out, 0, 0);
      if (cache.size >= 64) cache.delete(cache.keys().next().value);
      cache.set(key, c);
      return c;
    } catch {
      return null;
    }
  }
  function draw(ctx, fish, images, x, y, w, h, time = 0) {
    if (
      !["guppy", "carnivore"].includes(fish.type) ||
      fish.king ||
      !fish.appearance
    )
      return false;
    const state = ["eat", "turn"].includes(fish.animation)
        ? fish.animation
        : "swim",
      sheet =
        fish.type === "carnivore"
          ? carnivoreAtlas(images, state, fish.appearance)
          : atlas(images, state, fish.appearance);
    if (!sheet) return false;
    const row =
        fish.type === "carnivore"
          ? 0
          : Math.min(2, Math.floor(fish.grown || 0)),
      frame = Math.floor(time * 10) % 10,
      sw = sheet.width / 10,
      sh = sheet.height / (fish.type === "carnivore" ? 1 : 3);
    ctx.save();
    ctx.translate(x, y);
    if (fish.dir > 0 !== (fish.trait === "reverse")) ctx.scale(-1, 1);
    ctx.drawImage(sheet, frame * sw, row * sh, sw, sh, -w / 2, -h / 2, w, h);
    ctx.restore();
    return true;
  }
  function metadataFor(fish) {
    const seed = hash(fish.uid || fish.name),
      towns = [
        ["旧金山", "San Francisco"],
        ["西雅图", "Seattle"],
        ["圣地亚哥", "San Diego"],
        ["盐湖城", "Salt Lake City"],
      ],
      town = towns[seed % towns.length];
    return {
      appearance:
        fish.type === "guppy" ? appearanceFor(fish.uid || fish.name) : null,
      trait: "normal",
      hometownZh: town[0],
      hometownEn: town[1],
      birthDate: fish.boughtDay || null,
      notesZh: "来自水族商店的新伙伴。",
      notesEn: "A resident from the Fish Emporium.",
      ...fish,
    };
  }
  root.FishAppearance = {
    palettes,
    traits,
    hash,
    appearanceFor,
    validAppearance,
    composeRGBA,
    atlas,
    carnivoreAtlas,
    draw,
    metadataFor,
  };
  if (typeof module !== "undefined") module.exports = root.FishAppearance;
})(typeof window !== "undefined" ? window : globalThis);
