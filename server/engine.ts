import { randomBytes, randomInt } from "node:crypto";
import type { Quiz } from "./schema";
export type Player = {
  id: string;
  token: string;
  name: string;
  score: number;
  streak: number;
  connected: boolean;
  answer?: number;
  points: number;
};
export type Room = {
  code: string;
  hostToken: string;
  quiz: Quiz;
  mode: "live" | "solo";
  phase: "lobby" | "question" | "results" | "final";
  index: number;
  players: Player[];
  deadline: number;
  remaining: number;
  paused: boolean;
  updated: number;
};
export const token = () => randomBytes(24).toString("hex");
export function pointsFor(
  correct: boolean,
  elapsed: number,
  duration: number,
  streak: number,
) {
  return correct
    ? Math.round(
        500 + 500 * (1 - Math.min(1, Math.max(0, elapsed / duration))),
      ) +
        Math.min(streak, 5) * 100
    : 0;
}
export class Engine {
  rooms = new Map<string, Room>();
  create(quiz: Quiz, mode: "live" | "solo" = "live") {
    let code: string;
    do {
      code = String(randomInt(100000, 1000000));
    } while (this.rooms.has(code));
    const r: Room = {
      code,
      hostToken: token(),
      quiz: structuredClone(quiz),
      mode,
      phase: "lobby",
      index: -1,
      players: [],
      deadline: 0,
      remaining: 0,
      paused: false,
      updated: Date.now(),
    };
    this.rooms.set(code, r);
    return r;
  }
  get(code: string) {
    const r = this.rooms.get(code);
    if (!r) throw Error("Game not found. Check your six-digit code.");
    return r;
  }
  join(r: Room, name: string) {
    if (r.phase !== "lobby") throw Error("This game has already started.");
    if (r.players.length >= 100) throw Error("This room is full.");
    if (r.players.some((p) => p.name.toLowerCase() === name.toLowerCase()))
      throw Error("That nickname is taken. Try another.");
    const p: Player = {
      id: token(),
      token: token(),
      name,
      score: 0,
      streak: 0,
      connected: true,
      points: 0,
    };
    r.players.push(p);
    return p;
  }
  next(r: Room, now = Date.now()) {
    if (r.phase !== "lobby" && r.phase !== "results")
      throw Error("Finish this question first.");
    if (!r.players.length) throw Error("Wait for at least one player.");
    r.index++;
    r.paused = false;
    r.updated = now;
    if (r.index >= r.quiz.questions.length) {
      r.phase = "final";
      return;
    }
    r.phase = "question";
    r.remaining = r.quiz.questions[r.index].seconds * 1000;
    r.deadline = now + r.remaining;
    r.players.forEach((p) => {
      p.answer = undefined;
      p.points = 0;
    });
  }
  finish(r: Room) {
    if (r.phase !== "question") throw Error("No active question.");
    for (const p of r.players) if (p.answer === undefined) p.streak = 0;
    r.phase = "results";
    r.paused = false;
    r.updated = Date.now();
  }
  answer(r: Room, p: Player, answer: number, now = Date.now()) {
    if (r.phase !== "question" || r.paused || now >= r.deadline)
      throw Error("Answers are closed.");
    const q = r.quiz.questions[r.index];
    if (!Number.isInteger(answer) || answer < 0 || answer >= q.options.length)
      throw Error("Invalid answer.");
    if (p.answer !== undefined) throw Error("Answer already locked in.");
    p.answer = answer;
    const correct = answer === q.correct;
    const elapsed = q.seconds * 1000 - (r.deadline - now);
    p.points = pointsFor(correct, elapsed, q.seconds * 1000, p.streak);
    p.score += p.points;
    p.streak = correct ? p.streak + 1 : 0;
    if (r.players.every((x) => x.answer !== undefined)) this.finish(r);
  }
  pause(r: Room, now = Date.now()) {
    if (r.phase !== "question") throw Error("No active question.");
    if (!r.paused && now >= r.deadline) {
      this.finish(r);
      return;
    }
    if (r.paused) {
      r.deadline = now + r.remaining;
      r.paused = false;
    } else {
      r.remaining = r.deadline - now;
      r.paused = true;
    }
  }
  tick(now = Date.now()) {
    const changed: Room[] = [];
    for (const [code, r] of this.rooms) {
      if (now - r.updated > 6 * 60 * 60 * 1000) {
        this.rooms.delete(code);
        continue;
      }
      if (r.phase === "question" && !r.paused && now >= r.deadline) {
        this.finish(r);
        changed.push(r);
      }
    }
    return changed;
  }
  view(r: Room, playerId?: string) {
    const q = r.quiz.questions[r.index];
    const reveal = r.phase === "results" || r.phase === "final";
    return {
      code: r.code,
      title: r.quiz.title,
      mode: r.mode,
      phase: r.phase,
      index: r.index,
      total: r.quiz.questions.length,
      deadline: r.deadline,
      serverNow: Date.now(),
      remaining: r.remaining,
      paused: r.paused,
      question: q
        ? {
            text: q.text,
            type: q.type,
            options: q.options,
            seconds: q.seconds,
            ...(reveal ? { correct: q.correct } : {}),
          }
        : null,
      players: r.players
        .map((p) => ({
          id: p.id,
          name: p.name,
          score: reveal || r.phase === "lobby" ? p.score : undefined,
          connected: p.connected,
          answered: p.answer !== undefined,
          ...(reveal
            ? { answer: p.answer, points: p.points, streak: p.streak }
            : {}),
        }))
        .sort((a, b) => (b.score ?? 0) - (a.score ?? 0)),
      me: playerId
        ? r.players
            .filter((p) => p.id === playerId)
            .map((p) => ({
              id: p.id,
              answer: p.answer,
              score: p.score,
              streak: p.streak,
            }))[0]
        : null,
    };
  }
}
