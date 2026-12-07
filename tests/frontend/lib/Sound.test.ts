import { describe, expect, it, vi } from "vitest";
import { SoundManager, sfxForAction } from "../../../frontend/src/lib/sound";

// A fake AudioContext that records the gain nodes and every tone started.
function fakeAudio() {
  const gains: { gain: { value: number } }[] = [];
  const started: number[] = [];
  const connectMedia = vi.fn();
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
    createMediaElementSource: () => ({ connect: connectMedia }),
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
  return { manager, music: gains[0].gain, sfx: gains[1].gain, started, musicNode: gains[0], connectMedia };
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

  it("switches from the menu track to the looping match track and stops it at the end", () => {
    const { manager, connectMedia } = fakeAudio();
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    const pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});

    try {
      manager.startMenuMusic();
      const audio = play.mock.contexts[0] as HTMLAudioElement;
      expect(audio.src).toContain("menu-theme.mp3");

      manager.startMusic();
      manager.stopMenuMusic();
      expect(manager.musicPlaying).toBe(true);
      expect(audio.src).toContain("match-theme.mp3");
      expect(audio.loop).toBe(true);
      expect(connectMedia).toHaveBeenCalledOnce();
      expect(pause).not.toHaveBeenCalled();

      manager.stopMusic();
      expect(manager.musicPlaying).toBe(false);
      expect(pause).toHaveBeenCalledOnce();
    } finally {
      play.mockRestore();
      pause.mockRestore();
    }
  });

  it("loops menu music through the music channel and retries blocked autoplay on interaction", () => {
    const { manager, music, sfx, musicNode, connectMedia } = fakeAudio();
    const play = vi.spyOn(HTMLMediaElement.prototype, "play")
      .mockRejectedValueOnce(new Error("Autoplay blocked"))
      .mockResolvedValue(undefined);
    const pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});

    try {
      manager.startMenuMusic();
      manager.unlock();
      expect(play).toHaveBeenCalledTimes(2);
      expect(play.mock.contexts[0]).toHaveProperty("loop", true);
      expect(connectMedia).toHaveBeenCalledOnce();
      expect(connectMedia).toHaveBeenCalledWith(musicNode);

      manager.setChannel("music", 30, false);
      expect(music.value).toBe(0.3);
      manager.setChannel("music", 30, true);
      expect(music.value).toBe(0);
      expect(sfx.value).toBe(0.8);

      manager.stopMenuMusic();
      manager.unlock();
      expect(pause).toHaveBeenCalledOnce();
      expect(play).toHaveBeenCalledTimes(2);
    } finally {
      play.mockRestore();
      pause.mockRestore();
    }
  });

  it("picks a sound for each match action", () => {
    expect(sfxForAction({ type: "attack", instanceId: "a" })).toBe("attack");
    expect(sfxForAction({ type: "playCard", instanceId: "a" })).toBe("play");
    expect(sfxForAction({ type: "advancePhase" })).toBe("phase");
    expect(sfxForAction({ type: "apDraw" })).toBe("draw");
  });
});
