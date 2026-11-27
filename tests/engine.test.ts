import { test } from "node:test";
import assert from "node:assert/strict";
import { Engine, pointsFor } from "../server/engine";
import { seeds } from "../server/seeds";
import { quizSchema, joinSchema } from "../server/schema";
test("speed scoring clamps time and caps streak bonuses", () => {
  assert.equal(pointsFor(true, 0, 20000, 0), 1000);
  assert.equal(pointsFor(true, 10000, 20000, 0), 750);
  assert.equal(pointsFor(true, 20000, 20000, 0), 500);
  assert.equal(pointsFor(true, -1000, 20000, 0), 1000);
  assert.equal(pointsFor(true, 30000, 20000, 0), 500);
  assert.equal(pointsFor(true, 0, 20000, 8), 1500);
  assert.equal(pointsFor(false, 0, 20000, 3), 0);
});
test("full game transitions, duplicate answers and streak reset", () => {
  const e = new Engine(),
    r = e.create(seeds[0]),
    p = e.join(r, "Alex"),
    b = e.join(r, "Bo");
  assert.throws(() => e.next({ ...r, players: [] }));
  e.next(r, 1000);
  assert.equal(r.phase, "question");
  assert.throws(() => e.next(r, 1001));
  e.answer(r, p, 1, 1000);
  assert.equal(p.score, 1000);
  assert.equal(p.streak, 1);
  assert.throws(() => e.answer(r, p, 1, 1001), /already/);
  e.answer(r, b, 0, 1001);
  assert.equal(r.phase, "results");
  e.next(r, 30000);
  e.answer(r, p, 2, 30000);
  assert.equal(p.score, 2100);
  assert.equal(p.streak, 2);
  e.finish(r);
  e.next(r, 60000);
  e.answer(r, p, 0, 60000);
  assert.equal(p.streak, 0);
  e.finish(r);
  while (r.index < r.quiz.questions.length) {
    e.next(r, 90000);
    if (r.phase === "question") e.finish(r);
  }
  assert.equal(r.phase, "final");
  assert.throws(() => e.next(r));
});
test("pause excludes paused time and timeout resets unanswered streaks", () => {
  const e = new Engine(),
    r = e.create(seeds[0]),
    p = e.join(r, "Alex");
  p.streak = 3;
  e.next(r, 1000);
  e.pause(r, 6000);
  assert.equal(r.remaining, 15000);
  assert.throws(() => e.answer(r, p, 1, 7000), /closed/);
  e.tick(20000);
  assert.equal(r.phase, "question");
  e.pause(r, 30000);
  assert.equal(r.deadline, 45000);
  e.answer(r, p, 1, 30000);
  assert.equal(p.points, 1175);
  e.next(r, 50000);
  assert.throws(() => e.answer(r, p, 2, 70000), /closed/);
  e.tick(70000);
  assert.equal(r.phase, "results");
  assert.equal(p.streak, 0);
});
test("public active state hides answer key, tokens, and other player answers", () => {
  const e = new Engine(),
    r = e.create(seeds[0]),
    p = e.join(r, "Alex");
  e.join(r, "Bo");
  e.next(r);
  e.answer(r, p, 1);
  const state = e.view(r);
  assert.equal("correct" in state.question!, false);
  assert.equal("answer" in state.players[0], false);
  assert.equal(JSON.stringify(state).includes(p.token), false);
  assert.equal(JSON.stringify(state).includes(r.hostToken), false);
  e.finish(r);
  assert.equal(e.view(r).question?.correct, 1);
});
test("duplicate names, late joins, invalid answers and input are rejected", () => {
  const e = new Engine(),
    r = e.create(seeds[0]),
    p = e.join(r, "Alex");
  assert.throws(() => e.join(r, "alex"), /taken/);
  e.next(r);
  assert.throws(() => e.join(r, "New"), /started/);
  assert.throws(() => e.answer(r, p, 8), /Invalid/);
  assert.equal(
    quizSchema.safeParse({ title: "x", questions: [] }).success,
    false,
  );
  assert.equal(
    joinSchema.safeParse({ code: "abcd", name: "A" }).success,
    false,
  );
  assert.equal(
    quizSchema.safeParse({
      ...seeds[0],
      questions: [
        {
          text: "True?",
          type: "boolean",
          options: ["A", "B"],
          correct: 0,
          seconds: 20,
        },
      ],
    }).success,
    false,
  );
});
