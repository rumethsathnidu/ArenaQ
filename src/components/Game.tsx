import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Check,
  Compass,
  Copy,
  Flame,
  LogOut,
  Pause,
  Play,
  Radio,
  SkipForward,
  Trophy,
  Users,
  X,
} from "lucide-react";
import type { State } from "../lib/types";
import { Timer } from "./Timer";
import { Modal } from "./Modal";
import { Leaderboard } from "./Leaderboard";
const symbols = ["◆", "●", "▲", "■"];
export function Game({
  game: g,
  role,
  disabled,
  act,
  leave,
}: {
  game: State;
  role: string;
  disabled: boolean;
  act: (e: string, d?: unknown) => Promise<any>;
  leave: () => void;
}) {
  const host = role === "host",
    solo = g.mode === "solo",
    q = g.question;
  const [copied, setCopied] = useState(false),
    [confirmLeave, setConfirmLeave] = useState(false);
  const joinUrl = new URL(window.location.pathname, window.location.origin);
  joinUrl.searchParams.set("join", g.code);
  const localOnly = ["localhost", "127.0.0.1", "[::1]"].includes(
    window.location.hostname,
  );
  const answered = g.me?.answer !== undefined;
  const canAnswer = !!g.me;
  const rank = g.players.findIndex((p) => p.id === g.me?.id) + 1;
  return (
    <main className="game-shell">
      <div className="game-top">
        <div>
          <div className="eyebrow">
            {solo ? "SOLO PRACTICE" : host ? "HOST’S ARENA" : "LIVE ARENA"}
          </div>
          <strong>{g.title}</strong>
        </div>
        <button
          className="button secondary small"
          onClick={() => setConfirmLeave(true)}
        >
          <LogOut size={16} />
          Leave
        </button>
      </div>
      {g.phase === "lobby" && (
        <>
          <div className="lobby-intro">
            <div className="pill">
              <Radio size={14} />
              LOBBY IS OPEN
            </div>
            <h1>Get the crew together.</h1>
            <p>Scan the QR code, or open this site and enter the game code.</p>
            <div className="join-code">
              <small>GAME CODE</small>
              <strong>
                {g.code.slice(0, 3)} {g.code.slice(3)}
              </strong>
              <button
                aria-label="Copy game code"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(g.code);
                    setCopied(true);
                  } catch {
                    setCopied(false);
                  }
                }}
              >
                {copied ? <Check /> : <Copy />}
              </button>
            </div>
            <figure className="lobby-qr">
              <div className="lobby-qr-image">
                <QRCodeSVG
                  value={joinUrl.toString()}
                  size={196}
                  level="M"
                  marginSize={4}
                  title={`Scan to join ArenaQ game ${g.code}`}
                  role="img"
                  aria-label={`Scan to join ArenaQ game ${g.code}`}
                />
              </div>
              <figcaption>Scan to join. Just add your nickname.</figcaption>
            </figure>
            {localOnly && (
              <p className="qr-local-note">
                Playing on phones? Open this lobby using your computer’s Wi-Fi
                address instead of localhost, so the QR code works on other
                devices.
              </p>
            )}
            <p className="join-address">
              {window.location.host} · Same Wi-Fi when playing locally
            </p>
          </div>
          <section className="lobby-players">
            <div className="section-heading">
              <h2>
                <Users size={22} />
                Players <span className="count">{g.players.length}</span>
              </h2>
              <span className="muted">
                {host ? "Your room, your rules." : "You’re in. Get ready!"}
              </span>
            </div>
            <div className="player-grid">
              {g.players.map((p, i) => (
                <div
                  className="player-chip"
                  key={p.id}
                  style={{ "--i": i } as React.CSSProperties}
                >
                  <span className={"player-avatar color-" + (i % 4)}>
                    {p.name.slice(0, 2).toUpperCase()}
                  </span>
                  <strong>
                    {p.name}
                    <small>
                      {p.connected ? "Ready to play" : "Reconnecting…"}
                    </small>
                  </strong>
                  {host && (
                    <button
                      aria-label={`Remove ${p.name}`}
                      onClick={() => act("kick", { id: p.id })}
                      disabled={disabled}
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>
              ))}
              {!g.players.length && (
                <div className="empty">
                  <Users />
                  <h3>The best games start with good company.</h3>
                  <p>Share the code and watch your players arrive.</p>
                </div>
              )}
            </div>
          </section>
          <div className="game-bottom">
            {host ? (
              <button
                className="button lime"
                disabled={disabled || !g.players.length}
                onClick={() => act("next")}
              >
                <Play size={18} fill="currentColor" />
                Start game
              </button>
            ) : (
              <p className="waiting">
                <span />
                Waiting for the host to start…
              </p>
            )}
            <p>{g.total} questions · Speed points · Streak bonuses</p>
          </div>
        </>
      )}
      {g.phase === "question" && q && (
        <>
          <div className="question-progress">
            <span>
              QUESTION {g.index + 1} <span className="muted">/ {g.total}</span>
            </span>
            <span>
              <Users size={16} />
              {g.players.filter((p) => p.answered).length} / {g.players.length}{" "}
              answered
            </span>
          </div>
          <Timer game={g} />
          <div className="question-heading">
            <span className="pill">
              {q.type === "boolean" ? "TRUE OR FALSE" : "MULTIPLE CHOICE"}
            </span>
            <h1>{q.text}</h1>
            {g.paused ? (
              <p>The host paused the game. Take a breath.</p>
            ) : answered ? (
              <p className="locked">
                <Check size={19} />
                Answer locked in. Let’s see how you did.
              </p>
            ) : (
              <p>
                {canAnswer
                  ? "Think fast. Every second counts."
                  : "Answers are coming in. The clock is ticking."}
              </p>
            )}
          </div>
          <div className="answers">
            {q.options.map((o, i) => (
              <button
                key={i}
                className={`answer color-${i} ${g.me?.answer === i ? "chosen" : ""}`}
                disabled={disabled || !canAnswer || answered || g.paused}
                onClick={() => act("answer", { answer: i })}
              >
                <span className="answer-symbol">{symbols[i]}</span>
                <strong>{o}</strong>
                {g.me?.answer === i && <Check />}
              </button>
            ))}
          </div>
          {host && !solo && (
            <details className="roster">
              <summary>Manage players</summary>
              <div className="player-grid">
                {g.players.map((p) => (
                  <div className="player-chip" key={p.id}>
                    <strong>{p.name}</strong>
                    <button
                      disabled={disabled}
                      aria-label={`Remove ${p.name}`}
                      onClick={() => act("kick", { id: p.id })}
                    >
                      <X size={16} />
                    </button>
                  </div>
                ))}
              </div>
            </details>
          )}
          <div className="game-bottom">
            {host && (
              <div className="control-row">
                <button
                  className="button secondary"
                  disabled={disabled}
                  onClick={() => act("pause")}
                >
                  {g.paused ? <Play size={18} /> : <Pause size={18} />}{" "}
                  {g.paused ? "Resume" : "Pause"}
                </button>
                <button
                  className="button secondary"
                  disabled={disabled}
                  onClick={() => act("skip")}
                >
                  <SkipForward size={18} />
                  End question
                </button>
              </div>
            )}
            {g.me && (
              <p className="score-strip">
                <Trophy size={17} />
                {g.me.score.toLocaleString()} points <span>·</span>
                <Flame size={17} />
                {g.me.streak} streak
              </p>
            )}
          </div>
        </>
      )}
      {g.phase === "results" && q && (
        <>
          <div className="result-heading">
            <div className="eyebrow">
              ROUND {g.index + 1} / {g.total} COMPLETE
            </div>
            <h1>
              {g.me
                ? g.me.answer === q.correct
                  ? "That’s the one!"
                  : "On to the next one."
                : "The results are in."}
            </h1>
            <p>
              Correct answer: <strong>{q.options[q.correct ?? 0]}</strong>
            </p>
            {g.me && (
              <div className="result-points">
                +{g.players.find((p) => p.id === g.me?.id)?.points ?? 0}
                <span>points this round</span>
              </div>
            )}
          </div>
          <Leaderboard
            game={g}
            host={host && !solo}
            disabled={disabled}
            act={act}
          />
          <div className="game-bottom">
            {host ? (
              <button
                className="button lime"
                disabled={disabled}
                onClick={() => act("next")}
              >
                {g.index === g.total - 1 ? (
                  <Trophy size={18} />
                ) : (
                  <Play size={18} />
                )}{" "}
                {g.index === g.total - 1
                  ? "Reveal the podium"
                  : "Next question"}
              </button>
            ) : (
              <p className="waiting">
                <span />
                Waiting for the next round…
              </p>
            )}
          </div>
        </>
      )}
      {g.phase === "final" && (
        <>
          <div className="result-heading">
            <div className="eyebrow">THAT’S A WRAP</div>
            <h1>{solo ? "Look at you go." : "A round of applause."}</h1>
            <p>
              {solo
                ? `${g.me?.score.toLocaleString()} points. One curious mind. Ready for another?`
                : `${g.players[0]?.name ?? "Everyone"} takes the crown! What a game.`}
            </p>
          </div>
          <div className="podium">
            {(solo ? [0] : [1, 0, 2]).map(
              (i) =>
                g.players[i] && (
                  <div key={i} className={`podium-place place-${i}`}>
                    <div className="podium-avatar">
                      {i === 0 ? (
                        <Trophy size={40} />
                      ) : (
                        g.players[i].name.slice(0, 2).toUpperCase()
                      )}
                    </div>
                    <strong>{g.players[i].name}</strong>
                    <span>{g.players[i].score?.toLocaleString()} pts</span>
                    <div className="podium-block">
                      {i + 1}
                      <small>
                        {i === 0
                          ? "THE CHAMPION"
                          : i === 1
                            ? "SO CLOSE"
                            : "NICE WORK"}
                      </small>
                    </div>
                  </div>
                ),
            )}
          </div>
          {!solo && (
            <Leaderboard game={g} host={false} disabled={disabled} act={act} />
          )}
          <div className="game-bottom">
            {!!g.me && !solo && (
              <p>
                You finished #{rank} with {g.me.score.toLocaleString()} points.
              </p>
            )}
            <button className="button lime" disabled={disabled} onClick={leave}>
              <Compass size={18} />
              Back to the library
            </button>
          </div>
        </>
      )}
      {confirmLeave && (
        <Modal
          title="Leave this game?"
          subtitle={
            host
              ? "Your room stays available for up to six hours, but leaving here removes your saved host session."
              : "Your score stays in the room, but leaving here removes your saved player session."
          }
          close={() => setConfirmLeave(false)}
        >
          <button
            className="button lime full"
            onClick={() => setConfirmLeave(false)}
          >
            Keep playing
          </button>
          <button
            className="button secondary full"
            disabled={disabled}
            onClick={leave}
          >
            Leave game
          </button>
        </Modal>
      )}
    </main>
  );
}
