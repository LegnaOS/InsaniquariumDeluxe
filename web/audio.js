(function (root) {
  "use strict";
  // Actual audio is decoded from the user's original MO3 files. Scene routing is
  // separately configurable: asset fidelity does not establish binary-exact routing.
  const DEFAULT_ROUTES = {
    menu: "insaniq2-4",
    tanks: ["insaniq2-0", "insaniq2-1", "insaniq2-2", "insaniq2-3"],
    bonus: "insaniq2-7",
    bonusEnd: "insaniq2-5",
    boss: "alien-1",
    virtual: null,
    hatch: "insaniq2-5",
    story: "insaniq2-6",
    interlude: "lullaby-0",
    invasion: "alien-1",
    warning: "alien-0",
  };
  class OriginalAudioSystem {
    constructor({
      manifest = root.ORIGINAL_MUSIC,
      audioFactory = (src) => new root.Audio(src),
      routes = {},
    } = {}) {
      this.manifest = manifest || { tracks: {} };
      this.audioFactory = audioFactory;
      this.routes = { ...DEFAULT_ROUTES, ...routes };
      this.context = {
        screen: "home",
        mode: "adventure",
        tank: 1,
        invasion: false,
        paused: false,
        volume: 0.25,
      };
      this.cache = new Map();
      this.active = null;
      this.track = null;
      this.selection = null;
      this.unlocked = false;
      this.blocked = false;
      this.lastError = null;
      this.playGeneration = 0;
    }
    resolve(context = this.context) {
      const r = this.routes;
      if (context.phase === "hatch") return r.hatch;
      if (context.screen === "story" || context.phase === "story")
        return r.story;
      if (context.screen === "interlude" || context.phase === "interlude")
        return r.interlude;
      if (context.screen !== "game") return r.menu;
      if (context.mode === "bonus")
        return context.outcome === "won" ? r.bonusEnd : r.bonus;
      if (context.invasion) return r.invasion;
      if (context.warning) return r.warning;
      if (context.mode === "virtual") return r.virtual;
      if (context.tank >= 5) return r.boss;
      return r.tanks[Math.max(0, Math.min(3, (context.tank || 1) - 1))];
    }
    setRoutes(routes) {
      this.routes = { ...this.routes, ...routes };
      this.setContext({});
    }
    unlock() {
      this.unlocked = true;
      this.blocked = false;
      return this.sync();
    }
    setContext(update = {}) {
      this.context = { ...this.context, ...update };
      const volume = Number(this.context.volume);
      this.context.volume = Number.isFinite(volume)
        ? Math.min(1, Math.max(0, volume))
        : 0;
      return this.sync();
    }
    getAudio(key) {
      if (this.cache.has(key)) return this.cache.get(key);
      const meta = this.manifest.tracks[key];
      if (!meta) return null;
      const a = this.audioFactory(meta.src);
      a.preload = "auto";
      a.loop = false;
      a.addEventListener("ended", () => this.onEnded(key));
      a.addEventListener("error", () => {
        this.lastError = "Audio decode/load failed: " + key;
      });
      this.cache.set(key, a);
      return a;
    }
    sync() {
      const key = this.resolve();
      if (key === null) {
        this.active?.pause();
        this.active = null;
        this.track = null;
        this.selection = null;
        this.lastError = null;
        return Promise.resolve(false);
      }
      if (key !== this.selection) {
        this.selection = key;
        this.active?.pause();
        this.playGeneration++;
        this.track = key;
        this.active = this.getAudio(key);
        if (!this.active) {
          this.lastError = "Missing original track: " + key;
          return Promise.resolve(false);
        }
      }
      if (!this.active) return Promise.resolve(false);
      this.active.volume =
        this.context.volume * (this.fishSong?.playing ? 0.3 : 1);
      if (!this.unlocked || this.context.paused || this.context.volume === 0) {
        this.active.pause();
        return Promise.resolve(false);
      }
      if (!this.active.paused) return Promise.resolve(true);
      const generation = this.playGeneration;
      return Promise.resolve(this.active.play()).then(
        () => {
          if (generation !== this.playGeneration) this.cache.get(key)?.pause();
          this.blocked = false;
          return true;
        },
        (e) => {
          this.blocked = true;
          this.lastError = String(e?.message || e);
          return false;
        },
      );
    }
    onEnded(key) {
      if (this.track !== key) return;
      const meta = this.manifest.tracks[key];
      let target = key;
      let position = meta.restartSeconds || 0;
      if (meta.restartOrder < meta.startOrder) {
        const sourceTracks = Object.entries(this.manifest.tracks)
          .filter(
            ([, t]) =>
              t.source === meta.source && t.startOrder <= meta.restartOrder,
          )
          .sort((a, b) => b[1].startOrder - a[1].startOrder);
        if (sourceTracks[0]) {
          target = sourceTracks[0][0];
          position = 0;
        }
      }
      if (target !== key) {
        this.active?.pause();
        this.active = this.getAudio(target);
        this.track = target;
      }
      if (!this.active) return;
      this.active.currentTime = Math.max(
        0,
        Math.min(
          position,
          (this.manifest.tracks[target].moduleDuration || 0) - 0.05,
        ),
      );
      if (this.unlocked && !this.context.paused && this.context.volume > 0)
        Promise.resolve(this.active.play()).catch((e) => {
          this.blocked = true;
          this.lastError = String(e);
        });
    }
    pause() {
      return this.setContext({ paused: true });
    }
    resume() {
      return this.setContext({ paused: false });
    }
    stop() {
      this.stopFishSong();
      this.playGeneration++;
      for (const a of this.cache.values()) a.pause();
      this.active = null;
      this.track = null;
      this.selection = null;
    }
    getState() {
      return {
        track: this.track,
        playing: !!this.active && !this.active.paused,
        position: this.active?.currentTime || 0,
        volume: this.context.volume,
        unlocked: this.unlocked,
        blocked: this.blocked,
        error: this.lastError,
        originalSource: this.manifest.tracks[this.track]?.source || null,
        routingVerified: Boolean(
          this.manifest.routingVerifiedFromOriginalBinary,
        ),
      };
    }
  }
  OriginalAudioSystem.prototype.playFishSong = async function (id) {
    this.stopFishSong();
    const score = root.ORIGINAL_FISH_SONGS;
    const song = score?.songs?.[String(id).replace(/\.txt$/i, "")];
    if (!song) {
      this.lastError = "Unknown original fish score: " + id;
      return false;
    }
    const generation = (this.fishGeneration || 0) + 1;
    this.fishGeneration = generation;
    try {
      if (!this.fishContext)
        this.fishContext = new (root.AudioContext || root.webkitAudioContext)();
      const ctx = this.fishContext;
      await ctx.resume();
      if (!this.fishBuffer) {
        const raw = root.atob(score.sampleData.split(",")[1]);
        const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
        this.fishBuffer = await ctx.decodeAudioData(bytes.buffer);
      }
      if (generation !== this.fishGeneration) return false;
      this.fishSong = {
        id: song.id,
        title: song.attributes.title || song.id,
        playing: true,
        warnings: song.warnings.length,
      };
      this.fishSources = new Set();
      let index = 0;
      const start = ctx.currentTime + 0.05;
      const schedule = () => {
        if (generation !== this.fishGeneration) return;
        if (this.context.paused) {
          this.stopFishSong();
          return;
        }
        while (
          index < song.events.length &&
          start + song.events[index].at < ctx.currentTime + 0.6
        ) {
          const note = song.events[index++],
            source = ctx.createBufferSource(),
            gain = ctx.createGain();
          source.buffer = this.fishBuffer;
          source.playbackRate.value = Math.pow(
            2,
            (note.midi - score.sampleBaseMidi) / 12,
          );
          source.connect(gain);
          gain.connect(ctx.destination);
          const when = Math.max(ctx.currentTime, start + note.at);
          gain.gain.value =
            Math.min(1, note.volume) * this.context.volume * 0.7;
          source.start(when);
          source.stop(when + Math.min(2, Math.max(0.1, note.duration + 0.05)));
          this.fishSources.add(source);
          source.onended = () => this.fishSources.delete(source);
        }
        if (ctx.currentTime > start + song.duration) this.stopFishSong();
      };
      schedule();
      this.fishTimer = setInterval(schedule, 120);
      this.sync();
      return true;
    } catch (e) {
      this.lastError = "Fish score playback failed: " + String(e);
      this.stopFishSong();
      return false;
    }
  };
  OriginalAudioSystem.prototype.stopFishSong = function () {
    this.fishGeneration = (this.fishGeneration || 0) + 1;
    clearInterval(this.fishTimer);
    for (const source of this.fishSources || [])
      try {
        source.stop();
      } catch {}
    this.fishSources?.clear();
    if (this.fishSong) this.fishSong.playing = false;
    if (this.active) this.active.volume = this.context.volume;
  };
  OriginalAudioSystem.prototype.getFishSongState = function () {
    return this.fishSong ? { ...this.fishSong } : null;
  };

  root.OriginalAudioSystem = OriginalAudioSystem;
  root.AudioSystem = new OriginalAudioSystem();
  if (typeof module !== "undefined")
    module.exports = { OriginalAudioSystem, DEFAULT_ROUTES };
})(typeof window !== "undefined" ? window : globalThis);
