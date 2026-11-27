const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const manifest = require("../web/music/manifest.json");
const { OriginalAudioSystem } = require("../web/audio.js");
class FakeAudio {
  constructor(src) {
    this.src = src;
    this.paused = true;
    this.currentTime = 0;
    this.handlers = {};
    this.starts = 0;
  }
  addEventListener(k, fn) {
    this.handlers[k] = fn;
  }
  play() {
    this.paused = false;
    this.starts++;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
}
const system = () =>
  new OriginalAudioSystem({
    manifest,
    audioFactory: (src) => new FakeAudio(src),
  });
test("11 original MO3 subsongs exist, retain source hashes, have finite exact render duration and non-silent PCM", () => {
  assert.equal(Object.keys(manifest.sources).length, 3);
  assert.equal(Object.keys(manifest.tracks).length, 11);
  for (const t of Object.values(manifest.tracks)) {
    assert(t.rms > 0.001 && t.peak > 0.1);
    assert(Math.abs(t.renderedDuration - t.moduleDuration) < 0.001);
    const bytes = fs.readFileSync(path.join(__dirname, "../web", t.src));
    assert.equal(
      crypto.createHash("sha256").update(bytes).digest("hex"),
      t.sha256,
    );
    assert.equal(bytes.subarray(4, 8).toString(), "ftyp");
  }
});
test("autoplay locked until gesture; volume and pause are actual audio state", async () => {
  const a = system();
  await a.setContext({ volume: 0.4 });
  assert.equal(a.getState().playing, false);
  await a.unlock();
  assert(a.getState().playing);
  assert.equal(a.active.volume, 0.4);
  await a.pause();
  assert(!a.getState().playing);
  await a.resume();
  assert(a.getState().playing);
  await a.setContext({ volume: 0 });
  assert(!a.getState().playing);
});
test("invasion switches original source then resumes original tank position", async () => {
  const a = system();
  await a.unlock();
  await a.setContext({ screen: "game", tank: 2 });
  a.active.currentTime = 12;
  const tank = a.active;
  await a.setContext({ invasion: true });
  assert.equal(a.getState().originalSource, "Alien.mo3");
  assert(tank.paused);
  await a.setContext({ invasion: false });
  assert.equal(a.active, tank);
  assert.equal(a.active.currentTime, 12);
});
test("repeat HUD calls do not restart playing music", async () => {
  const a = system();
  await a.unlock();
  for (let i = 0; i < 100; i++) await a.setContext({ volume: 0.3 });
  assert.equal(a.active.starts, 1);
});
test("loop resumes module restart instead of replaying intro", async () => {
  const a = system();
  await a.unlock();
  await a.setContext({ screen: "game", tank: 1 });
  a.active.handlers.ended();
  assert.equal(
    a.active.currentTime,
    manifest.tracks["insaniq2-0"].restartSeconds,
  );
});
test("static routes use original menu/bonus orders; virtual is silent and interlude uses lullaby", async () => {
  const a = system();
  await a.unlock();
  assert.equal(a.track, "insaniq2-4");
  await a.setContext({ screen: "game", mode: "bonus" });
  assert.equal(a.track, "insaniq2-7");
  await a.setContext({ mode: "virtual" });
  assert.equal(a.track, null);
  assert.equal(a.getState().error, null);
  await a.setContext({ phase: "interlude" });
  assert.equal(a.track, "lullaby-0");
  await a.setContext({ phase: "hatch" });
  assert.equal(a.track, "insaniq2-5");
  await a.setContext({ phase: "story" });
  assert.equal(a.track, "insaniq2-6");
  await a.setContext({ volume: NaN });
  assert.equal(a.active.volume, 0);
});

test("72 original musical-fish scores preserve source metadata and playable note events", () => {
  const data = require("../web/music/fishsongs.json");
  assert.equal(Object.keys(data.songs).length, 72);
  let count = 0;
  for (const song of Object.values(data.songs)) {
    assert(song.events.length > 0);
    assert(song.duration > 0);
    assert(song.sha256.length === 64);
    for (const e of song.events) {
      assert(Number.isFinite(e.at) && e.at >= 0);
      assert(Number.isFinite(e.midi));
      count++;
    }
  }
  assert(count > 45000);
  assert.equal(data.tempoVerified, false);
  assert(data.sampleData.startsWith("data:audio/wav;base64,"));
});
