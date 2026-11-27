import { useEffect, useState } from "react";
import { Clock3 } from "lucide-react";
import type { State } from "../lib/types";
export function Timer({ game }: { game: State }) {
  const [now, setNow] = useState(Date.now());
  const [offset, setOffset] = useState(() => game.serverNow - Date.now());
  useEffect(() => {
    setOffset(game.serverNow - Date.now());
    setNow(Date.now());
  }, [game.serverNow]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(
    0,
    game.paused ? game.remaining : game.deadline - (now + offset),
  );
  const seconds = Math.ceil(left / 1000);
  return (
    <div className={"timer " + (seconds <= 5 ? "urgent" : "")}>
      <div className="timer-track">
        <div
          style={{
            width: `${(left / ((game.question?.seconds ?? 20) * 1000)) * 100}%`,
          }}
        />
      </div>
      <span>
        <Clock3 size={19} />
        {game.paused ? "Paused" : `${seconds}s`}
      </span>
    </div>
  );
}
