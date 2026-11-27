import { useEffect, useState } from "react";
import {
  AudioLines,
  BookOpen,
  ChevronRight,
  Clock3,
  Compass,
  Flame,
  Gamepad2,
  Globe2,
  Layers3,
  Plus,
  Radio,
  Search,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { io } from "socket.io-client";
import type { LibraryQuiz, State, Session } from "./lib/types";
import { Modal } from "./components/Modal";
import { Join } from "./components/Join";
import { Editor } from "./components/Editor";
import { Game } from "./components/Game";
const socket = io(import.meta.env.VITE_GAME_SERVER_URL || undefined, {
  autoConnect: false,
});
function getSession(): Session | null {
  try {
    return JSON.parse(sessionStorage.getItem("arenaq-session") || "null");
  } catch {
    return null;
  }
}
function request(event: string, data: unknown = {}): Promise<any> {
  return new Promise((resolve, reject) => {
    if (!socket.connected)
      return reject(Error("Connection lost. Reconnecting…"));
    socket.timeout(6000).emit(event, data, (err: Error | null, result: any) => {
      if (err) reject(Error("The server did not respond. Please try again."));
      else if (!result?.ok) reject(Error(result?.error || "Request failed."));
      else resolve(result);
    });
  });
}
export function App() {
  const [joinCode] = useState(() => {
    const code = new URLSearchParams(window.location.search).get("join") ?? "";
    return /^\d{6}$/.test(code) ? code : "";
  });
  const [quizzes, setQuizzes] = useState<LibraryQuiz[]>([]),
    [session, setSession] = useState<Session | null>(getSession),
    [game, setGame] = useState<State | null>(null),
    [connected, setConnected] = useState(false),
    [connectionFailed, setConnectionFailed] = useState(false),
    [ready, setReady] = useState(false),
    [error, setError] = useState(""),
    [tab, setTab] = useState("Discover"),
    [search, setSearch] = useState(""),
    [category, setCategory] = useState("All quizzes"),
    [modal, setModal] = useState<"join" | "editor" | null>(() =>
      joinCode && !getSession() ? "join" : null,
    ),
    [selected, setSelected] = useState<LibraryQuiz | null>(null),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    socket.on("connect", async () => {
      setConnected(true);
      setConnectionFailed(false);
      setReady(false);
      try {
        setQuizzes((await request("library")).quizzes);
        const saved = getSession();
        if (saved) {
          try {
            const res = await request("resume", saved);
            setGame(res.state);
            setSession(saved);
          } catch (e) {
            sessionStorage.removeItem("arenaq-session");
            setSession(null);
            setGame(null);
            setError((e as Error).message);
          }
        }
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setReady(true);
      }
    });
    socket.on("connect_error", () => {
      setConnectionFailed(true);
      setConnected(false);
      setReady(false);
    });
    socket.on("disconnect", () => {
      setConnected(false);
      setReady(false);
    });
    socket.on("state", setGame);
    const end = (message: string) => {
      sessionStorage.removeItem("arenaq-session");
      setSession(null);
      setGame(null);
      setError(message);
    };
    socket.on("kicked", () => end("The host removed you from this game."));
    socket.on("replaced", () =>
      end("Your game was opened in another connection."),
    );
    socket.connect();
    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, []);
  async function act(event: string, data: unknown = {}) {
    setError("");
    setBusy(true);
    try {
      const res = await request(event, data);
      if (res.session) {
        sessionStorage.setItem("arenaq-session", JSON.stringify(res.session));
        setSession(res.session);
        setGame(res.state);
        setSelected(null);
        setModal(null);
      }
      return res;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  }
  async function leave() {
    if (await act("leave")) {
      sessionStorage.removeItem("arenaq-session");
      setSession(null);
      setGame(null);
    }
  }
  const filtered = quizzes.filter(
    (q) =>
      (category === "All quizzes" || q.category === category) &&
      `${q.title} ${q.category}`.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <>
      <header className="topbar">
        <button
          className="brand"
          onClick={() => {
            if (!game) {
              setTab("Discover");
              setCategory("All quizzes");
            }
          }}
        >
          <span className="brand-mark">
            <Zap size={23} fill="currentColor" />
          </span>
          Arena<span>Q</span>
        </button>
        <div className="top-right">
          <span className={"connection " + (connected ? "online" : "")}>
            {connected
              ? "Ready to play"
              : connectionFailed
                ? "Server unavailable"
                : "Connecting…"}
          </span>
          <span className="avatar">AQ</span>
        </div>
      </header>
      {!connected && (
        <div className="connection-banner" role="status">
          {connectionFailed
            ? "We can’t reach the game server. We’ll keep trying—please check back shortly."
            : session
              ? "Reconnecting to the arena. Your saved session will be restored if the game is still available."
              : "Connecting to the arena…"}
        </div>
      )}
      {error && (
        <div className="toast" role="alert">
          <span>{error}</span>
          <button aria-label="Dismiss error" onClick={() => setError("")}>
            <X size={18} />
          </button>
        </div>
      )}
      {game && session ? (
        <Game
          game={game}
          role={session.role}
          disabled={busy || !connected || !ready}
          act={act}
          leave={leave}
        />
      ) : (
        <div className="app-shell">
          <aside className="sidebar">
            <div className="nav-label">PLAY YOUR WAY</div>
            {(
              [
                ["Discover", Compass],
                ["My library", BookOpen],
                ["Solo practice", Gamepad2],
              ] as [string, LucideIcon][]
            ).map(([label, Icon]) => (
              <button
                key={label}
                className={"nav-item " + (tab === label ? "active" : "")}
                onClick={() => {
                  setTab(label);
                  setCategory("All quizzes");
                }}
              >
                <Icon size={20} />
                {label}
                {tab === label && <span className="nav-indicator" />}
              </button>
            ))}
            <div className="sidebar-divider" />
            <button className="nav-item" onClick={() => setModal("join")}>
              <Radio size={20} />
              Join a live game
            </button>
            <div className="sidebar-bottom">
              <div className="mini-icon">
                <Sparkles size={20} />
              </div>
              <strong>
                Good questions.
                <br />
                Great company.
              </strong>
              <p>Turn a little curiosity into a little competition.</p>
              <div className="version">ARENAQ / LET’S PLAY</div>
            </div>
          </aside>
          <main className="dashboard">
            <div className="page-heading">
              <div>
                <div className="eyebrow">
                  A LITTLE CURIOSITY. A LOT OF COMPETITION.
                </div>
                <h1>
                  {tab === "Discover"
                    ? "Your next “I knew that!”"
                    : tab === "My library"
                      ? "Great games start here."
                      : "Just you. And your curiosity."}
                </h1>
                <p>
                  {tab === "Solo practice"
                    ? "Find your rhythm, beat the clock, and build your streak."
                    : "Bring your people. Pick a quiz. Make it a game."}
                </p>
              </div>
              <button
                className="button light"
                onClick={() => setModal("editor")}
              >
                <Plus size={18} />
                Create a quiz
              </button>
            </div>
            <section className="hero">
              <div className="hero-copy">
                <div className="pill">
                  <span />
                  THE FLOOR IS YOURS
                </div>
                <h2>
                  Small questions.
                  <br />
                  <span>
                    Big main character
                    <br className="desktop-break" /> energy.
                  </span>
                </h2>
                <p>
                  Challenge your friends in real time.
                  <br />
                  One room. A race to the top. All the bragging rights.
                </p>
                <button
                  className="button lime"
                  onClick={() => setSelected(quizzes[0] ?? null)}
                  disabled={!ready || !quizzes.length}
                >
                  <Radio size={18} />
                  Host a live game
                </button>
                <div className="hero-foot">
                  <Users size={15} /> Up to 100 players <span>·</span> No player
                  accounts needed
                </div>
              </div>
              <div className="hero-art" aria-hidden="true">
                <div className="orbit orbit-one" />
                <div className="orbit orbit-two" />
                <span className="star star-one">✦</span>
                <span className="star star-two">✦</span>
                <div className="floating-chip chip-one">
                  <Zap size={16} fill="currentColor" /> QUICK THINKING
                </div>
                <div className="trophy-card">
                  <span className="card-stamp">THE WINNER’S CIRCLE</span>
                  <Trophy size={115} strokeWidth={1.4} />
                  <div className="trophy-line" />
                  <strong>Make your move.</strong>
                  <span>YOUR NEXT WIN STARTS HERE</span>
                </div>
                <div className="floating-chip chip-two">
                  <Flame size={18} fill="currentColor" /> ON A ROLL{" "}
                  <strong>+1,000</strong>
                </div>
                <span className="art-spark">+</span>
              </div>
            </section>
            <div className="quick-grid">
              <button className="quick-card" onClick={() => setModal("join")}>
                <span className="quick-icon purple">
                  <Radio />
                </span>
                <span>
                  <strong>Got a game code?</strong>
                  <small>Your crew is waiting. Jump right in.</small>
                </span>
                <ChevronRight size={20} />
              </button>
              <button
                className="quick-card"
                onClick={() => {
                  setTab("Solo practice");
                  setSelected(quizzes[0] ?? null);
                }}
              >
                <span className="quick-icon orange">
                  <Zap />
                </span>
                <span>
                  <strong>A little practice goes a long way.</strong>
                  <small>Play solo. Build a streak. Beat your best.</small>
                </span>
                <ChevronRight size={20} />
              </button>
            </div>
            <section className="library">
              <div className="section-heading">
                <div>
                  <h2>
                    {tab === "My library"
                      ? "Your quiz library"
                      : "Find your next challenge"}
                    <span className="count">{quizzes.length}</span>
                  </h2>
                  <p>
                    {tab === "My library"
                      ? "Ready to replay, whenever your people are."
                      : "Fresh perspectives. Familiar favorites. Something for every brain."}
                  </p>
                </div>
                <label className="search">
                  <Search size={18} />
                  <input
                    aria-label="Search quizzes"
                    placeholder="Search quizzes…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
              </div>
              <div className="filters">
                {[
                  "All quizzes",
                  ...new Set(quizzes.map((q) => q.category)),
                ].map((c) => (
                  <button
                    className={category === c ? "selected" : ""}
                    onClick={() => setCategory(c)}
                    key={c}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <div className="quiz-grid">
                {filtered.map((q, i) => (
                  <button
                    key={q.id}
                    className="quiz-card"
                    onClick={() => setSelected(q)}
                  >
                    <div className={"quiz-art art-" + (i % 3)}>
                      <span className="quiz-category">{q.category}</span>
                      <span className="quiz-visual">
                        {q.category === "Geography" ? (
                          <Globe2 />
                        ) : q.category === "Science" ? (
                          <Sparkles />
                        ) : (
                          <AudioLines />
                        )}
                      </span>
                      <span className="art-ring" />
                      <span className="art-dot" />
                      <span className="art-cross">✦</span>
                      <span className="quiz-tag">
                        {q.questions.length} QUESTIONS
                      </span>
                    </div>
                    <div className="quiz-info">
                      <h3>{q.title}</h3>
                      <p>{q.description}</p>
                      <div className="quiz-meta">
                        <span>
                          <Clock3 size={14} />
                          {Math.ceil(
                            q.questions.reduce((n, q) => n + q.seconds, 0) / 60,
                          )}{" "}
                          min
                        </span>
                        <span>
                          <Layers3 size={14} />
                          {q.questions.some((x) => x.type === "boolean")
                            ? "Mixed questions"
                            : "Multiple choice"}
                        </span>
                        <span className="card-go">
                          <ChevronRight size={18} />
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
              {!filtered.length && (
                <div className="empty">
                  <BookOpen />
                  <h3>
                    {ready ? "No quizzes found" : "Loading your library…"}
                  </h3>
                  <p>
                    {ready
                      ? "Try a different search or create something new."
                      : "Getting the arena ready."}
                  </p>
                </div>
              )}
            </section>
            <footer>
              <span>
                <Zap size={14} /> Made for curious minds.
              </span>
              <span>A little friendly competition never hurt.</span>
            </footer>
          </main>
        </div>
      )}
      {modal === "join" && (
        <Modal
          title="Step into the arena."
          subtitle="Enter the code on your host’s screen."
          close={() => setModal(null)}
        >
          <Join
            initialCode={joinCode}
            busy={busy || !ready}
            submit={(d) => act("join", d)}
          />
        </Modal>
      )}
      {modal === "editor" && (
        <Modal
          title="Make it your quiz."
          subtitle="Good questions make great games."
          close={() => setModal(null)}
          wide
        >
          <Editor
            busy={busy || !ready}
            save={async (q) => {
              const r = await act("saveQuiz", q);
              if (r) {
                setQuizzes((old) => [...old, r.quiz]);
                setModal(null);
                setSelected(r.quiz);
              }
            }}
          />
        </Modal>
      )}
      {selected && (
        <Modal
          title={selected.title}
          subtitle={selected.description}
          close={() => setSelected(null)}
        >
          <div className="quiz-summary">
            <span>
              <Layers3 />
              {selected.questions.length} questions
            </span>
            <span>
              <Clock3 />
              Speed-based points
            </span>
            <span>
              <Flame />
              Streak bonuses
            </span>
          </div>
          <button
            className="button lime full"
            disabled={busy || !ready}
            onClick={() =>
              act("create", {
                quizId: selected.id,
                mode: tab === "Solo practice" ? "solo" : "live",
              })
            }
          >
            {tab === "Solo practice" ? <Zap size={19} /> : <Radio size={19} />}{" "}
            {tab === "Solo practice"
              ? "Start solo practice"
              : "Open live lobby"}
          </button>
          <button
            className="button secondary full"
            disabled={busy || !ready}
            onClick={() =>
              act("create", {
                quizId: selected.id,
                mode: tab === "Solo practice" ? "live" : "solo",
              })
            }
          >
            {tab === "Solo practice"
              ? "Host a live game instead"
              : "Practice solo instead"}
          </button>
          <p className="modal-note">
            <ShieldCheck size={15} /> Scores and timers are managed by the
            server.
          </p>
        </Modal>
      )}
    </>
  );
}
