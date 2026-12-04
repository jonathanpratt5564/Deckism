// The SOUND and GAMEPLAY cards on the Settings screen.
// Every change applies right away and is saved to the account.
import { useGameSettings, type GameSettings } from "../lib/gameSettings";
import { soundManager, type SoundChannel } from "../lib/sound";
import "./GameSettingsPanel.css";

type ToggleKey = "confirmEndPhase" | "confirmEndTurn" | "confirmAttack" | "confirmPlayCard";

const CONFIRMATIONS: { key: ToggleKey; label: string; hint: string }[] = [
  { key: "confirmEndTurn", label: "End turn", hint: "Ask before ending your turn." },
  { key: "confirmEndPhase", label: "End phase / Skip AP Draw", hint: "Ask before leaving the Draw, Movement, Main or Attack Phase." },
  { key: "confirmAttack", label: "Attack and Snipe", hint: "Ask before declaring an attack." },
  { key: "confirmPlayCard", label: "Play card and Raid", hint: "Ask before paying to play a card." },
];

function ChannelControl({
  channel,
  label,
  volume,
  muted,
  onChange,
}: {
  channel: SoundChannel;
  label: string;
  volume: number;
  muted: boolean;
  onChange: (changes: Partial<GameSettings>) => void;
}) {
  const volumeKey = channel === "music" ? "musicVolume" : "sfxVolume";
  const mutedKey = channel === "music" ? "musicMuted" : "sfxMuted";
  const id = `settings-${channel}-volume`;
  return (
    <div className="sound-channel">
      <div className="sound-channel-row">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id} aria-live="polite">{muted ? "MUTED" : `${volume}%`}</output>
      </div>
      <div className="sound-channel-row">
        <input
          id={id}
          type="range"
          min={0}
          max={100}
          step={1}
          value={volume}
          onChange={(event) => onChange({ [volumeKey]: Number(event.target.value) })}
          onPointerUp={() => { if (channel === "sfx") soundManager.playSfx("click"); }}
        />
        <button
          type="button"
          className={"sound-mute" + (muted ? " on" : "")}
          aria-pressed={muted}
          aria-label={`${muted ? "Unmute" : "Mute"} ${label.toLowerCase()}`}
          onClick={() => onChange({ [mutedKey]: !muted })}
        >
          {muted ? "UNMUTE" : "MUTE"}
        </button>
      </div>
    </div>
  );
}

function GameSettingsPanel() {
  const { settings, loaded, saveError, updateSettings } = useGameSettings();

  return (
    <>
      <section className="settings-card" aria-labelledby="sound-settings-title">
        <div className="settings-card-heading">
          <h2 id="sound-settings-title">SOUND</h2>
          <p>Music and sound effects have separate volumes. Changes play right away.</p>
        </div>
        <div className="settings-form">
          <ChannelControl channel="music" label="MUSIC" volume={settings.musicVolume} muted={settings.musicMuted} onChange={updateSettings} />
          <ChannelControl channel="sfx" label="SOUND EFFECTS" volume={settings.sfxVolume} muted={settings.sfxMuted} onChange={updateSettings} />
          <div className="sound-test-row">
            <button type="button" onClick={() => soundManager.playSfx("attack")}>TEST EFFECTS</button>
            <button
              type="button"
              onClick={() => {
                if (soundManager.musicPlaying) soundManager.stopMusic();
                else soundManager.startMusic();
              }}
            >
              PLAY / STOP MUSIC
            </button>
          </div>
        </div>
      </section>

      <section className="settings-card" aria-labelledby="gameplay-settings-title">
        <div className="settings-card-heading">
          <h2 id="gameplay-settings-title">GAMEPLAY</h2>
          <p>Turn off the prompts you don't need to play faster.</p>
        </div>
        <div className="settings-form">
          <fieldset className="gameplay-group">
            <legend>CONFIRMATION PROMPTS</legend>
            {CONFIRMATIONS.map(({ key, label, hint }) => (
              <label key={key} className="gameplay-toggle">
                <input type="checkbox" checked={settings[key]} onChange={(event) => updateSettings({ [key]: event.target.checked })} />
                <span>
                  <strong>{label}</strong>
                  <small>{hint}</small>
                </span>
              </label>
            ))}
            <label className="gameplay-toggle locked">
              <input type="checkbox" checked disabled readOnly />
              <span>
                <strong>Concede</strong>
                <small>Always asks first, so you never concede by accident.</small>
              </span>
            </label>
          </fieldset>
          <fieldset className="gameplay-group">
            <legend>PHASES</legend>
            <label className="gameplay-toggle">
              <input type="checkbox" checked={settings.autoPhase} onChange={(event) => updateSettings({ autoPhase: event.target.checked })} />
              <span>
                <strong>Automatic phase change</strong>
                <small>Move to the next phase on your turn when you have no legal actions left.</small>
              </span>
            </label>
          </fieldset>
          {!loaded && !saveError && <p className="settings-message" role="status">Loading your saved settings...</p>}
          {saveError && <p className="settings-message error" role="alert">{saveError}</p>}
        </div>
      </section>
    </>
  );
}

export default GameSettingsPanel;

