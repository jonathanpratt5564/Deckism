// Deckism's sound system. Everything is generated with the Web Audio API,
// so there are no audio files to host and no copyright to worry about.
//
//   sound effects -> sfx gain ---\
//                                  > speakers
//   background music -> music gain/
//
// Each channel has its own gain node, so the music slider never touches
// sound effects and the other way round.
import type { MatchAction } from "../../../shared/src/match";
import type { GameSettings } from "./gameSettings";

export type SoundChannel = "music" | "sfx";
export type SfxName =
  | "click"
  | "play"
  | "attack"
  | "phase"
  | "draw"
  | "victory"
  | "defeat";

type ContextFactory = () => AudioContext | null;

function browserContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  return Ctor ? new Ctor() : null;
}

// Notes for each sound effect: [frequency in Hz, start offset, length] in seconds.
const SFX: Record<SfxName, { wave: OscillatorType; notes: [number, number, number][] }> = {
  click: { wave: "square", notes: [[880, 0, 0.05]] },
  play: { wave: "triangle", notes: [[523, 0, 0.08], [784, 0.06, 0.12]] },
  attack: { wave: "sawtooth", notes: [[220, 0, 0.12], [147, 0.08, 0.18]] },
  phase: { wave: "sine", notes: [[660, 0, 0.1], [990, 0.08, 0.14]] },
  draw: { wave: "triangle", notes: [[1047, 0, 0.06]] },
  victory: { wave: "triangle", notes: [[523, 0, 0.15], [659, 0.15, 0.15], [784, 0.3, 0.15], [1047, 0.45, 0.4]] },
  defeat: { wave: "triangle", notes: [[392, 0, 0.2], [330, 0.2, 0.2], [262, 0.4, 0.5]] },
};

// A slow, quiet four-chord loop (A minor, F, C, G) for background music.
const MUSIC_CHORDS = [
  [220, 262, 330],
  [175, 220, 262],
  [131, 196, 262],
  [196, 247, 294],
];
const BAR_SECONDS = 2.4;

export class SoundManager {
  private context: AudioContext | null = null;
  private gains: Record<SoundChannel, GainNode> | null = null;
  private levels: Record<SoundChannel, { volume: number; muted: boolean }> = {
    music: { volume: 60, muted: false },
    sfx: { volume: 80, muted: false },
  };
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private musicBar = 0;
  private readonly createContext: ContextFactory;

  constructor(createContext: ContextFactory = browserContext) {
    this.createContext = createContext;
  }

  // The gain a channel should be at right now. Muted is always silent.
  channelGain(channel: SoundChannel) {
    const { volume, muted } = this.levels[channel];
    return muted ? 0 : volume / 100;
  }

  setChannel(channel: SoundChannel, volume: number, muted: boolean) {
    this.levels[channel] = {
      volume: Math.min(100, Math.max(0, volume)),
      muted,
    };
    if (this.gains) this.gains[channel].gain.value = this.channelGain(channel);
  }

  applySettings(settings: GameSettings) {
    this.setChannel("music", settings.musicVolume, settings.musicMuted);
    this.setChannel("sfx", settings.sfxVolume, settings.sfxMuted);
  }

  // Browsers only allow audio after the player has clicked or pressed a key.
  unlock() {
    const context = this.ensureContext();
    if (context?.state === "suspended") void context.resume().catch(() => {});
  }

  playSfx(name: SfxName) {
    if (this.channelGain("sfx") === 0) return;
    const context = this.ensureContext();
    if (!context || !this.gains) return;
    const { wave, notes } = SFX[name];
    for (const [frequency, offset, length] of notes) {
      this.tone(context, this.gains.sfx, wave, frequency, context.currentTime + offset, length, 0.35);
    }
  }

  get musicPlaying() {
    return this.musicTimer !== null;
  }

  startMusic() {
    if (this.musicTimer) return;
    const context = this.ensureContext();
    if (!context) return;
    this.musicBar = 0;
    this.playBar();
    this.musicTimer = setInterval(() => this.playBar(), BAR_SECONDS * 1000);
  }

  stopMusic() {
    if (this.musicTimer) clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  private playBar() {
    const context = this.context;
    if (!context || !this.gains) return;
    const chord = MUSIC_CHORDS[this.musicBar % MUSIC_CHORDS.length];
    this.musicBar += 1;
    const start = context.currentTime + 0.05;
    // A soft pad holding the chord, plus a gentle arpeggio on top.
    for (const frequency of chord) {
      this.tone(context, this.gains.music, "sine", frequency, start, BAR_SECONDS, 0.08);
    }
    chord.forEach((frequency, index) => {
      this.tone(context, this.gains!.music, "triangle", frequency * 2, start + index * 0.6, 0.5, 0.06);
    });
  }

  private tone(
    context: AudioContext,
    destination: AudioNode,
    wave: OscillatorType,
    frequency: number,
    start: number,
    length: number,
    peak: number,
  ) {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = wave;
    oscillator.frequency.value = frequency;
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(peak, start + 0.02);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + length);
    oscillator.connect(envelope);
    envelope.connect(destination);
    oscillator.start(start);
    oscillator.stop(start + length + 0.05);
  }

  private ensureContext() {
    if (this.context) return this.context;
    try {
      this.context = this.createContext();
    } catch {
      this.context = null;
    }
    if (!this.context) return null;
    const music = this.context.createGain();
    const sfx = this.context.createGain();
    music.connect(this.context.destination);
    sfx.connect(this.context.destination);
    this.gains = { music, sfx };
    music.gain.value = this.channelGain("music");
    sfx.gain.value = this.channelGain("sfx");
    return this.context;
  }
}

// Which sound a match action makes.
export function sfxForAction(action: MatchAction): SfxName {
  switch (action.type) {
    case "playCard":
    case "moveToFront":
    case "activateAbility":
      return "play";
    case "attack":
      return "attack";
    case "apDraw":
      return "draw";
    case "advancePhase":
      return "phase";
    default:
      return "click";
  }
}

// One shared sound system for the whole app.
export const soundManager = new SoundManager();
