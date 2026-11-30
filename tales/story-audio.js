import { mermaidSoundProfile } from "../mermaid/scene-audio.js?v=5";

const profiles = {
  mermaid: mermaidSoundProfile,
  cinderella: {
    music: "score",
    scenes: ["hearth", "garden", null, "ballroom", "slipper", "wedding"],
    prompt: "particles",
    entry: "particles",
    cues: { "0:1": "sisters-laugh", "1:2": "bird", "2:1": "bird", "4:1": "bird", "4:2": "chime", "5:1": "wedding-bird-and-screams" },
    actions: { 1: ["cloth", "chime"] },
  },
  snowwhite: {
    entry: "chime",
    music: "score",
    actions: { 0: ["mirror-rub"] },
    scenes: ["mirror", "woods", null, "apple", "glass", "iron"],
    cues: { "0:1": "chime", "1:0": "run", "2:0": "witch-greeting", "3:1": "apple-bite-and-laugh", "4:0": "dwarfs-walk", "4:1": "coffin-rattle", "5:1": "metal", "5:2": "queen-scream" },
  },
  redridinghood: {
    music: "score",
    scenes: ["fire", "forest", "door", "breath", "fire", "village"],
    actions: { 0: ["cloth"], 1: ["wolf-howl"], 2: ["knock"], 3: ["cloth"], 4: ["door-open", "wood", "metal"], 5: ["light"] },
  },
};

const soundKind = name => name === "ballroom" || name === "score" ? "music" : "effects";

export function createStoryAudio(stage, story) {
  const profile = profiles[story];
  const tracks = new Map([...document.querySelectorAll("[data-reader-sound]")]
    .map(track => [track.dataset.readerSound, track]));
  const enabled = { music: true, effects: true };
  const pending = new Set();
  const playedCues = new Set();
  let scene = -1;

  function stopExcept(...keep) {
    for (const [name, track] of tracks) {
      if (keep.includes(name)) continue;
      track.pause();
      pending.delete(name);
    }
  }

  function playTrack(name, retry = false) {
    const track = tracks.get(name);
    if (!track || !enabled[soundKind(name)]) return;
    const index = scene;
    track.play().catch(error => {
      if (retry && error.name === "NotAllowedError" && (scene === index || name === baseMusicFor(scene)) &&
          enabled[soundKind(name)]) pending.add(name);
    });
  }

  function effect(name, retry = false) {
    const track = tracks.get(name);
    if (!track || !enabled.effects) return;
    track.currentTime = 0;
    playTrack(name, retry);
  }

  function baseMusicFor(index) {
    return soundKind(profile.scenes[index]) === "music" ? undefined : profile.music;
  }

  function setScene(index) {
    const baseMusic = baseMusicFor(index);
    const keepTransition = !(story === "mermaid" && index === 0);
    stopExcept(baseMusic, keepTransition ? "transition" : undefined);
    scene = index;
    playedCues.clear();
    const name = profile.scenes[index];
    if (name) {
      tracks.get(name).currentTime = 0;
      playTrack(name, true);
    }
    if (baseMusic && tracks.get(baseMusic).paused && !pending.has(baseMusic)) {
      playTrack(baseMusic, true);
    }
  }

  function updateEnabled(kind, next) {
    if (enabled[kind] === next) return;
    enabled[kind] = next;
    if (!next) {
      for (const [name, track] of tracks) {
        if (soundKind(name) !== kind) continue;
        pending.delete(name);
        track.pause();
      }
      return;
    }
    if (scene < 0) return;
    for (const name of [baseMusicFor(scene), profile.scenes[scene]]) {
      if (name && soundKind(name) === kind && !tracks.get(name).ended) playTrack(name);
    }
  }

  window.bindFairyTaleVolume(document.querySelector(".reader-audio-controls"), volume => {
    for (const [name, track] of tracks) track.volume = volume[soundKind(name)];
    updateEnabled("music", volume.music > 0);
    updateEnabled("effects", volume.effects > 0);
  });

  document.addEventListener("click", () => {
    for (const name of pending) playTrack(name);
    pending.clear();
  }, { capture: true });

  stage.addEventListener("fairytale:story-sound", event => {
    const cue = event.detail;
    const name = typeof cue === "string" ? cue : cue?.name;
    if (!profile.actions?.[scene]?.includes(name)) return;
    if (cue?.playing === false) tracks.get(name)?.pause();
    else effect(name);
  });

  if (profile.frameEffects) {
    window.addEventListener("message", event => {
      if (event.data?.type !== "mermaid-scene-sound") return;
      const frame = stage.querySelector(".mermaid-revised-scene");
      if (!frame || event.source !== frame.contentWindow) return;
      const name = event.data.sound;
      const allowed = profile.frameEffects[scene];
      if (allowed?.includes(name)) effect(name);
    });
    stage.addEventListener("mermaid:foam-lift", () => {
      if (scene === 5) effect("light");
    });
    stage.addEventListener("mermaid:foam-dissolve", () => {
      if (scene === 5) effect("bubbles");
    });
  }

  window.addEventListener("pagehide", () => stopExcept());
  window.addEventListener("pageshow", event => {
    if (event.persisted && scene >= 0) setScene(scene);
  });

  return {
    setScene,
    enter(index) {
      setScene(index);
      if (profile.entry !== profile.scenes[index]) effect(profile.entry, true);
    },
    beginTransition() {
      stopExcept(profile.music);
      scene = -1;
      effect("transition");
    },
    prompt() {
      effect(profile.prompt);
    },
    cue(paragraph) {
      if (scene >= 0) effect("subtitle");
      const key = scene + ":" + paragraph;
      const name = profile.cues?.[key];
      if (!name || playedCues.has(key)) return;
      playedCues.add(key);
      effect(name);
    },
  };
}
