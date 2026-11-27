(function (root) {
  "use strict";
  // Coordinates are in the original Store.jpg 640 × 480 canvas. Art, price,
  // status and hit target belong to the same slot, then scale as one scene.
  const WIDTH = 640,
    HEIGHT = 480;
  const TOP = [
    { x: 176, y: 18, w: 110, h: 158 },
    { x: 297, y: 18, w: 105, h: 158 },
    { x: 416, y: 18, w: 105, h: 158 },
    { x: 532, y: 18, w: 106, h: 158 },
  ];
  const SIDE = [
    { x: 0, y: 5, w: 106, h: 137 },
    { x: 0, y: 149, w: 106, h: 137 },
    { x: 0, y: 292, w: 110, h: 137 },
  ];
  const BACKDROP = { x: 489, y: 329, w: 150, h: 121 };
  function fit(width, height) {
    const scale = Math.min(
      1.5,
      Math.max(0.5, Math.min(width / WIDTH, height / HEIGHT)),
    );
    return { scale, width: WIDTH * scale, height: HEIGHT * scale };
  }
  function view(offers, category = "fish", page = 0) {
    const side = offers.filter(
      (o) =>
        o.kind === "upgrade" &&
        ["bubbulator", "attractor", "petLimit"].includes(o.id),
    );
    const backdrop =
      offers.find((o) => o.kind === "background" && !o.owned) ||
      offers.find((o) => o.kind === "background");
    const items =
      category === "backgrounds"
        ? offers.filter((o) => o.kind === "background" && o.id !== backdrop?.id)
        : category === "rewards"
          ? offers.filter(
              (o) =>
                o.kind === "pet" ||
                (o.kind === "upgrade" && !side.some((s) => s.id === o.id)),
            )
          : offers.filter((o) => o.kind === "fish");
    const pages = Math.max(1, Math.ceil(items.length / 4)),
      index = Math.min(Math.max(0, page), pages - 1);
    return {
      top: items.slice(index * 4, index * 4 + 4),
      side,
      backdrop,
      index,
      pages,
      total: items.length,
    };
  }
  root.ShopLayout = { WIDTH, HEIGHT, TOP, SIDE, BACKDROP, fit, view };
  if (typeof module !== "undefined") module.exports = root.ShopLayout;
})(typeof window !== "undefined" ? window : globalThis);
