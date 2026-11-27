let adminProfileDraft;
let draft,
  tab = "settings",
  beforeAdmin = false;
$("manage").onclick = () => {
  beforeAdmin = paused;
  draft = clone(config);
  adminProfileDraft = { shells: profile().shells };
  $("adminStatus").textContent = "";
  $("admin").showModal();
  renderEditor();
};
$("closeAdmin").onclick = () => $("admin").close();
$("admin").addEventListener("close", () => {
  paused = beforeAdmin;
  header();
  if (screen === "page" && $("shopScene")) storePage();
});
async function checkCustomImages(c) {
  await Promise.all(
    Object.entries(c.assets).map(
      ([id, a]) =>
        new Promise((resolve, reject) => {
          const im = new Image();
          im.onload = () => {
            if (
              im.width > 8192 ||
              im.height > 8192 ||
              im.width % a.cols ||
              im.height % a.rows
            )
              reject(Error("Invalid sprite grid: " + id));
            else resolve();
          };
          im.onerror = () => reject(Error("Invalid image: " + id));
          im.src = a.src;
        }),
    ),
  );
}
function field(parent, obj, key, options) {
  const label = el("label", t(key));
  let input;
  if (typeof obj[key] === "boolean") {
    input = el("input");
    input.type = "checkbox";
    input.checked = obj[key];
  } else if (options) {
    input = el("select");
    for (const value of options) {
      const opt = el("option", value);
      opt.value = value;
      input.append(opt);
    }
    input.value = obj[key];
  } else {
    input = el("input");
    input.type = typeof obj[key] === "number" ? "number" : "text";
    input.value = obj[key];
    if (input.type === "number") input.step = "any";
  }
  input.dataset.field = key;
  input.oninput = () =>
    (obj[key] =
      input.type === "checkbox"
        ? input.checked
        : input.type === "number"
          ? Number(input.value)
          : input.value);
  label.append(input);
  parent.append(label);
}
function renderEditor() {
  const tabs = $("tabs");
  tabs.replaceChildren();
  for (const key of [
    "settings",
    "modes",
    "mechanical",
    "monsters",
    "levels",
    "assets",
    "players",
  ])
    tabs.append(
      btn(
        t(key),
        () => {
          tab = key;
          renderEditor();
        },
        key === tab ? "active" : "",
      ),
    );
  const ed = $("editor");
  ed.replaceChildren();
  if (tab === "settings") {
    const fields = el("div", undefined, "fields");
    for (const k of Object.keys(defaults.settings))
      field(fields, draft.settings, k);
    ed.append(fields);
    return;
  }
  if (tab === "modes") {
    const fields = el("div", undefined, "fields");
    for (const key of Object.keys(draft.modes)) {
      if (Array.isArray(draft.modes[key])) {
        const group = el("div", undefined, "record");
        group.append(el("h3", t(key)));
        const f = el("div", undefined, "fields");
        draft.modes[key].forEach((v, i) => {
          const lab = el("label", t("tank") + " " + (i + 1)),
            input = el("input");
          input.type = "number";
          input.min = "1";
          input.value = v;
          input.oninput = () => (draft.modes[key][i] = Number(input.value));
          lab.append(input);
          f.append(lab);
        });
        group.append(f);
        ed.append(group);
      } else field(fields, draft.modes, key);
    }
    ed.append(fields);
    return;
  }
  if (tab === "mechanical") {
    const fields = el("div", undefined, "fields");
    field(fields, draft.mechanical, "repairSeconds");
    field(fields, draft.mechanical, "magnetSpeed");
    ed.append(fields);
    const currencies = el("div", undefined, "fields");
    draft.mechanical.currencyValues.forEach((v, i) => {
      const label = el("label", t("currency" + i)),
        input = el("input");
      input.type = "number";
      input.value = v;
      input.oninput = () =>
        (draft.mechanical.currencyValues[i] = Number(input.value));
      label.append(input);
      currencies.append(label);
    });
    ed.append(currencies);
    for (const [id, spec] of Object.entries(draft.mechanical.fish)) {
      const card = el("div", undefined, "record");
      card.append(el("h3", FISH_TYPES[id][lang]));
      const fields = el("div", undefined, "fields");
      for (const key of ["price", "metabolism", "production", "growth"])
        field(fields, spec, key);
      card.append(fields);
      ed.append(card);
    }
    return;
  }
  if (tab === "players") {
    paragraph(ed, t("profileHint"));
    const fields = el("div", undefined, "fields");
    field(fields, adminProfileDraft, "shells");
    ed.append(
      fields,
      btn(t("savePlayer"), () => {
        if (
          !Number.isSafeInteger(adminProfileDraft.shells) ||
          adminProfileDraft.shells < 0
        ) {
          $("adminStatus").textContent = t("invalid") + "shells";
          return;
        }
        profile().shells = adminProfileDraft.shells;
        persist();
        header();
        $("adminStatus").textContent = t("saveDone");
      }),
      btn(t("unlockAll"), () => {
        if (confirm(t("unlockConfirm"))) {
          P.grantAll(profile(), config, PETS);
          persist();
          header();
          $("adminStatus").textContent = t("saveDone");
        }
      }),
      btn(t("players"), () => {
        $("admin").close();
        profiles();
      }),
    );
    return;
  }
  if (tab === "assets") {
    paragraph(ed, t("assetHint"));
    const upload = el("input");
    upload.type = "file";
    upload.accept = "image/png,image/jpeg,image/webp";
    upload.onchange = async () => {
      const f = upload.files[0];
      if (!f) return;
      if (f.size > 1000000) {
        $("adminStatus").textContent = "Image > 1 MB";
        return;
      }
      const src = await new Promise((resolve) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.readAsDataURL(f);
      });
      const im = new Image();
      im.onload = () => {
        if (im.width > 8192 || im.height > 8192) {
          $("adminStatus").textContent = "Image > 8192 px";
          return;
        }
        draft.assets["custom_" + Date.now()] = {
          src,
          cols: 1,
          rows: 1,
          width: im.width,
          height: im.height,
        };
        renderEditor();
      };
      im.onerror = () => ($("adminStatus").textContent = "Invalid image");
      im.src = src;
    };
    ed.append(upload);
    const filter = el("input");
    filter.placeholder = lang === "zh" ? "筛选素材 ID" : "Filter asset ID";
    ed.append(filter);
    const list = el("div");
    ed.append(list);
    const show = () => {
      list.replaceChildren();
      for (const [id, a] of Object.entries({
        ...BASE_ASSETS,
        ...draft.assets,
      }).filter(([id]) => id.includes(filter.value.toLowerCase()))) {
        const card = el("div", undefined, "record");
        card.append(el("h3", id + " · " + a.cols + "×" + a.rows));
        const im = el("img", undefined, "assetpreview");
        im.src = a.src;
        im.loading = "lazy";
        card.append(im);
        if (draft.assets[id]) {
          const fields = el("div", undefined, "fields");
          field(fields, a, "cols");
          field(fields, a, "rows");
          card.append(
            fields,
            btn(t("remove"), () => {
              delete draft.assets[id];
              show();
            }),
          );
        }
        list.append(card);
      }
    };
    filter.oninput = show;
    show();
    return;
  }
  const list = draft[tab];
  list.forEach((obj, i) => {
    const card = el("div", undefined, "record");
    card.append(el("h3", i + 1 + " · " + obj[lang]));
    const fields = el("div", undefined, "fields");
    for (const k of Object.keys(obj)) {
      let options;
      if (["asset", "background"].includes(k))
        options = Object.keys({ ...BASE_ASSETS, ...draft.assets });
      if (k === "monster") options = draft.monsters.map((m) => m.id);
      if (k === "behavior")
        options = [
          "chase",
          "food",
          "missile",
          "armored",
          "split",
          "twin",
          "reflector",
          "psycho",
          "boss",
        ];
      field(fields, obj, k, options);
    }
    card.append(
      fields,
      btn(
        t("remove"),
        () => {
          list.splice(i, 1);
          renderEditor();
        },
        "delete",
      ),
    );
    ed.append(card);
  });
  ed.append(
    btn("+ " + t("add"), () => {
      list.push({
        ...clone(defaults[tab][0]),
        id: tab + "_" + Date.now(),
        zh: tab === "levels" ? "新水域" : "新怪物",
        en: tab === "levels" ? "New tank" : "New monster",
      });
      renderEditor();
    }),
  );
}
$("saveConfig").onclick = async () => {
  try {
    validate(draft, BASE_ASSETS);
    for (const key of ["storeRefreshHours", "storeRefreshPrice"])
      if (
        !Number.isFinite(draft.modes[key]) ||
        draft.modes[key] < 1 ||
        draft.modes[key] > 10000
      )
        throw Error(key);
    if (
      !Number.isSafeInteger(adminProfileDraft.shells) ||
      adminProfileDraft.shells < 0
    )
      throw Error("shells");
    await checkCustomImages(draft);
    if (!confirm(t("confirmSave"))) return;
    persist();
    localStorage.setItem("aqua.config.backup", JSON.stringify(config));
    localStorage.setItem("aqua.config", JSON.stringify(draft));
    config = clone(draft);
    profile().shells = adminProfileDraft.shells;
    await loadAssets();
    beforeAdmin = false;
    $("admin").close();
    game = null;
    for (const p of db.profiles) {
      p.previousConfigSaves = p.saves;
      p.saves = {};
    }
    persist();
    home();
    toast(t("saved"));
  } catch (e) {
    $("adminStatus").textContent = t("invalid") + e.message;
  }
};
$("export").onclick = () => {
  try {
    validate(draft, BASE_ASSETS);
    downloadJSON(draft, "coral-workshop-config.json");
  } catch (e) {
    $("adminStatus").textContent = t("invalid") + e.message;
  }
};
$("import").onchange = async (e) => {
  try {
    const f = e.target.files[0];
    if (!f) return;
    if (f.size > 4000000) throw Error("File > 4 MB");
    const c = JSON.parse(await f.text());
    validate(c, BASE_ASSETS);
    c.modes = {
      ...clone(defaults.modes),
      storeRefreshHours: 24,
      storeRefreshPrice: 25,
      ...c.modes,
    };
    Mechanical.migrate(c);
    draft = c;
    renderEditor();
    $("adminStatus").textContent = t("imported");
  } catch (e) {
    $("adminStatus").textContent = t("invalid") + e.message;
  }
  e.target.value = "";
};
