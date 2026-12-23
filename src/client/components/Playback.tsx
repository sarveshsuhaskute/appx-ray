export const SPEEDS = { slow: 1800, normal: 900, fast: 300 } as const;
export type Speed = keyof typeof SPEEDS;

interface Props {
  readonly index: number;
  readonly last: number;
  readonly playing: boolean;
  readonly speed: Speed;
  readonly onMove: (index: number) => void;
  readonly onTogglePlay: () => void;
  readonly onSpeed: (speed: Speed) => void;
}

export function Playback({ index, last, playing, speed, onMove, onTogglePlay, onSpeed }: Props) {
  return (
    <div className="playback" role="group" aria-label="Playback">
      <button type="button" onClick={() => onMove(index - 1)} disabled={index === 0}>
        Back
      </button>
      <button type="button" className="play" onClick={onTogglePlay}>
        {playing ? "Pause" : index === last ? "Replay" : "Play"}
      </button>
      <button type="button" onClick={() => onMove(index + 1)} disabled={index === last}>
        Step
      </button>
      <input
        type="range"
        min={0}
        max={last}
        value={index}
        aria-label="Learning step"
        onChange={(event) => onMove(Number(event.target.value))}
      />
      <span className="step-count">
        Step {index + 1} of {last + 1}
      </span>
      <button type="button" onClick={() => onMove(last)} disabled={index === last}>
        Skip to end
      </button>
      <label>
        Speed
        <select value={speed} onChange={(event) => onSpeed(event.target.value as Speed)}>
          <option value="slow">Slow</option>
          <option value="normal">Normal</option>
          <option value="fast">Fast</option>
        </select>
      </label>
    </div>
  );
}
