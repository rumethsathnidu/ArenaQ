import { Flame, Trophy, X } from "lucide-react";
import type { State } from "../lib/types";
export function Leaderboard({
  game: g,
  host,
  disabled,
  act,
}: {
  game: State;
  host: boolean;
  disabled: boolean;
  act: (e: string, d?: unknown) => Promise<any>;
}) {
  return (
    <section className="leaderboard">
      <div className="section-heading">
        <h2>
          <Trophy size={21} />
          Leaderboard
        </h2>
        <span className="muted">{g.players.length} players</span>
      </div>
      {g.players.map((p, i) => (
        <div
          className={"leader-row " + (p.id === g.me?.id ? "is-me" : "")}
          key={p.id}
        >
          <span className={"rank rank-" + i}>{i + 1}</span>
          <strong>
            {p.name}
            {p.id === g.me?.id && <small>YOU</small>}
            {!p.connected && <small>OFFLINE</small>}
          </strong>
          <span className="streak">
            {(p.streak ?? 0) > 1 && (
              <>
                <Flame size={16} />
                {p.streak}
              </>
            )}
          </span>
          <span className="round-points">+{p.points ?? 0}</span>
          <b>{(p.score ?? 0).toLocaleString()}</b>
          {host && (
            <button
              aria-label={`Remove ${p.name}`}
              disabled={disabled}
              onClick={() => act("kick", { id: p.id })}
            >
              <X size={16} />
            </button>
          )}
        </div>
      ))}
    </section>
  );
}
