import { describe, expect, it } from "vitest";
import { SoundManager, sfxForAction } from "../../../frontend/src/lib/sound";

// A fake AudioContext that records the gain nodes and every tone started.
function fakeAudio() {
  const gains: { gain: { value: number } }[] = [];
  const started: number[] = [];
  const param = () => ({
    value: 0,
    setValueAtTime() {},
    exponentialRampToValueAtTime() {},
  });
  const context = {
    currentTime: 0,
    state: "running",
    destination: {},
    resume: async () => {},
    createGain() {
      const node = { gain: param(), connect() {} };
      gains.push(node);
      return node;
    },
    createOscillator() {
      return {
        type: "sine",
        frequency: param(),
        connect() {},
        start: (time: number) => started.push(time),
        stop() {},
      };
    },
  };
  // The first two gains made are the music and sfx channels.
  const manager = new SoundManager(() => context as unknown as AudioContext);
  manager.unlock();
  return { manager, music: gains[0].gain, sfx: gains[1].gain, started };
}

describe("sound channels", () => {
  it("each slider changes only its own channel", () => {
    const { manager, music, sfx } = fakeAudio();
    const sfxBefore = sfx.value;
    manager.setChannel("music", 20, false);
    expect(music.value).toBeCloseTo(0.2);
    expect(sfx.value).toBe(sfxBefore);

    const musicBefore = music.value;
    manager.setChannel("sfx", 45, false);
    expect(sfx.value).toBeCloseTo(0.45);
    expect(music.value).toBe(musicBefore);
  });

  it("a muted channel stays silent when its volume changes until it is unmuted", () => {
    const { manager, music, sfx } = fakeAudio();
    manager.setChannel("music", 70, true);
    expect(music.value).toBe(0);
    manager.setChannel("music", 100, true);
    expect(music.value).toBe(0);
    expect(sfx.value).toBeGreaterThan(0);
    manager.setChannel("music", 100, false);
    expect(music.value).toBe(1);
  });

  it("does not play sound effects while sfx is muted", () => {
    const { manager, started } = fakeAudio();
    manager.setChannel("sfx", 80, true);
    manager.playSfx("attack");
    expect(started).toHaveLength(0);
    manager.setChannel("sfx", 80, false);
    manager.playSfx("attack");
    expect(started.length).toBeGreaterThan(0);
  });

  it("starts and stops background music", () => {
    const { manager, started } = fakeAudio();
    manager.startMusic();
    expect(manager.musicPlaying).toBe(true);
    expect(started.length).toBeGreaterThan(0);
    manager.stopMusic();
    expect(manager.musicPlaying).toBe(false);
  });

  it("picks a sound for each match action", () => {
    expect(sfxForAction({ type: "attack", instanceId: "a" })).toBe("attack");
    expect(sfxForAction({ type: "playCard", instanceId: "a" })).toBe("play");
    expect(sfxForAction({ type: "advancePhase" })).toBe("phase");
    expect(sfxForAction({ type: "apDraw" })).toBe("draw");
  });
});
