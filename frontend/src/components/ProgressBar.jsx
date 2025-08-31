import { STAGES } from "../lib/stages";

export function ProgressBar({ stage }) {
  const idx = STAGES.findIndex((s) =>
    stage.toLowerCase().includes(s.split(" ")[0].toLowerCase())
  );
  const pct = Math.round(((idx + 1) / STAGES.length) * 100);

  return (
    <div>
      <div className="progress">
        <div className="progress__bar" style={{ width: `${pct}%` }} />
      </div>
      <div className="meta">{pct}% • {stage}</div>
    </div>
  );
}
