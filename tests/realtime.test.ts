import { test } from "node:test";
import assert from "node:assert/strict";
import { io, type Socket } from "socket.io-client";
import { createApp } from "../server/app";
import { seeds } from "../server/seeds";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
const call = (s: Socket, event: string, data: any = {}) =>
  new Promise<any>((resolve, reject) =>
    s
      .timeout(2000)
      .emit(event, data, (err: any, result: any) =>
        err ? reject(err) : resolve(result),
      ),
  );
const state = (s: Socket, predicate: (s: any) => boolean) =>
  new Promise<any>((resolve, reject) => {
    const listener = (v: any) => {
      if (predicate(v)) {
        clearTimeout(t);
        s.off("state", listener);
        resolve(v);
      }
    };
    const t = setTimeout(() => {
      s.off("state", listener);
      reject(Error("State timeout"));
    }, 3000);
    s.on("state", listener);
  });
async function client(port: number) {
  const s = io(`http://127.0.0.1:${port}`, {
    transports: ["websocket"],
    forceNew: true,
  });
  await new Promise<void>((resolve, reject) => {
    s.once("connect", resolve);
    s.once("connect_error", reject);
  });
  return s;
}
async function fixture() {
  const app = await createApp({ persist: false });
  await new Promise<void>((resolve) =>
    app.http.listen(0, "127.0.0.1", resolve),
  );
  const port = (app.http.address() as any).port;
  const clients: Socket[] = [];
  return {
    ...app,
    connect: async () => {
      const s = await client(port);
      clients.push(s);
      return s;
    },
    cleanup: async () => {
      clients.forEach((s) => s.disconnect());
      await app.close();
    },
  };
}
test("live clients synchronize; auth, pause, reconnect, duplicate submissions and kick work", async () => {
  const f = await fixture();
  try {
    const host = await f.connect(),
      player = await f.connect(),
      other = await f.connect();
    const created = await call(host, "create", {
      quizId: "world",
      mode: "live",
    });
    assert.equal(created.ok, true);
    const code = created.session.code;
    assert.equal(
      (await call(player, "join", { code: "000000", name: "Alex" })).ok,
      false,
    );
    const joined = await call(player, "join", { code, name: "Alex" });
    assert.equal(joined.ok, true);
    assert.equal((await call(other, "join", { code, name: "alex" })).ok, false);
    const second = await call(other, "join", { code, name: "Bo" });
    assert.equal(second.ok, true);
    assert.equal((await call(player, "next")).ok, false);
    assert.equal(
      (await call(other, "resume", { ...created.session, token: "forged" })).ok,
      false,
    );
    const active = state(player, (s) => s.phase === "question");
    await call(host, "next");
    const q = await active;
    assert.equal(q.question.correct, undefined);
    const paused = state(player, (s) => s.paused);
    await call(host, "pause");
    await paused;
    assert.equal((await call(player, "answer", { answer: 1 })).ok, false);
    await call(host, "pause");
    assert.equal(
      (await call(player, "answer", { answer: 1, score: 999999, time: 0 })).ok,
      true,
    );
    assert.equal((await call(player, "answer", { answer: 1 })).ok, false);
    const results = state(host, (s) => s.phase === "results");
    await call(other, "answer", { answer: 0 });
    const board = await results;
    assert.equal(board.question.correct, 1);
    assert.ok(board.players[0].score <= 1000);
    assert.ok(board.players[0].score >= 500);
    player.disconnect();
    const reconnected = await f.connect();
    const resumed = await call(reconnected, "resume", joined.session);
    assert.equal(resumed.ok, true);
    assert.equal(resumed.state.players.length, 2);
    assert.equal(resumed.state.me.answer, 1);
    assert.equal((await call(reconnected, "skip")).ok, false);
    const kicked = new Promise<void>((resolve) =>
      reconnected.once("kicked", resolve),
    );
    await call(host, "kick", { id: joined.state.me.id });
    await kicked;
    assert.equal((await call(reconnected, "resume", joined.session)).ok, false);
    await call(host, "next");
    const timeout = state(other, (s) => s.phase === "results");
    f.engine.get(code).deadline = Date.now() - 1;
    await timeout;
  } finally {
    await f.cleanup();
  }
});
test("solo uses the same engine; host resumes and malformed quizzes are rejected", async () => {
  const f = await fixture();
  try {
    const a = await f.connect();
    assert.equal((await call(a, "saveQuiz", { title: "Bad" })).ok, false);
    const made = await call(a, "create", { quizId: "science", mode: "solo" });
    assert.equal(made.state.phase, "question");
    assert.ok(made.state.me);
    a.disconnect();
    const b = await f.connect();
    const resume = await call(b, "resume", made.session);
    assert.equal(resume.ok, true);
    assert.equal((await call(b, "answer", { answer: 2 })).ok, true);
    assert.equal((await call(b, "next")).ok, true);
  } finally {
    await f.cleanup();
  }
});
test("saved quizzes survive restart; concurrent writes preserve both quizzes", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "arenaq-"));
  let app = await createApp({ dataDir: dir });
  const clients: Socket[] = [];
  try {
    await new Promise<void>((resolve) =>
      app.http.listen(0, "127.0.0.1", resolve),
    );
    const port = (app.http.address() as any).port;
    const a = await client(port),
      b = await client(port);
    clients.push(a, b);
    const results = await Promise.all([
      call(a, "saveQuiz", { ...seeds[0], title: "Custom one" }),
      call(b, "saveQuiz", { ...seeds[1], title: "Custom two" }),
    ]);
    assert.ok(results.every((r) => r.ok));
    assert.equal(
      JSON.parse(await readFile(path.join(dir, "quizzes.json"), "utf8")).length,
      5,
    );
    clients.forEach((s) => s.disconnect());
    await app.close();
    app = await createApp({ dataDir: dir });
    await new Promise<void>((resolve) =>
      app.http.listen(0, "127.0.0.1", resolve),
    );
    const c = await client((app.http.address() as any).port);
    clients.push(c);
    assert.equal((await call(c, "library")).quizzes.length, 5);
  } finally {
    clients.forEach((s) => s.disconnect());
    await app.close();
    await rm(dir, { recursive: true, force: true });
  }
});

test("room isolation, forged tokens and private library projections", async () => {
  const f = await fixture();
  try {
    const hostA = await f.connect();
    const hostB = await f.connect();
    const player = await f.connect();
    const attacker = await f.connect();
    const a = await call(hostA, "create", { quizId: "world", mode: "live" });
    const b = await call(hostB, "create", { quizId: "science", mode: "live" });
    const library = await call(attacker, "library");
    assert.equal(library.quizzes[0].questions[0].correct, undefined);
    assert.equal(
      (await call(attacker, "resume", { ...a.session, token: "forged" })).ok,
      false,
    );
    const p = await call(player, "join", {
      code: a.session.code,
      name: "Guest",
    });
    assert.equal(
      (await call(attacker, "resume", { ...p.session, token: "forged" })).ok,
      false,
    );
    assert.equal(
      (await call(player, "pause", { code: b.session.code })).ok,
      false,
    );
    assert.equal((await call(player, "kick", { id: p.state.me.id })).ok, false);
    let foreignState = false;
    hostB.on("state", (snapshot) => {
      if (snapshot.code !== b.session.code) foreignState = true;
    });
    await call(hostA, "next");
    assert.equal(
      (await call(attacker, "join", { code: a.session.code, name: "Late" })).ok,
      false,
    );
    const replaced = new Promise<void>((resolve) =>
      player.once("replaced", resolve),
    );
    const recovered = await call(attacker, "resume", p.session);
    await replaced;
    assert.equal(recovered.state.phase, "question");
    assert.equal((await call(player, "answer", { answer: 1 })).ok, false);
    await call(attacker, "answer", { answer: 1 });
    assert.equal(f.engine.get(b.session.code).phase, "lobby");
    assert.equal(foreignState, false);
  } finally {
    await f.cleanup();
  }
});

test("rate limiting rejects excess actions without crashing the connection", async () => {
  const f = await fixture();
  try {
    const c = await f.connect();
    for (let i = 0; i < 60; i++)
      assert.equal((await call(c, "library")).ok, true);
    const limited = await call(c, "library");
    assert.equal(limited.ok, false);
    assert.match(limited.error, /Too many requests/);
    assert.equal(c.connected, true);
  } finally {
    await f.cleanup();
  }
});

test("separate frontend origin connects by polling and WebSocket; other origins are rejected", async () => {
  const origin = "https://arenaq-ashy.vercel.app";
  const app = await createApp({ persist: false, allowedOrigins: [origin] });
  const clients: Socket[] = [];
  try {
    await new Promise<void>((resolve) =>
      app.http.listen(0, "127.0.0.1", resolve),
    );
    const url = `http://127.0.0.1:${(app.http.address() as { port: number }).port}`;
    const response = await fetch(`${url}/socket.io/?EIO=4&transport=polling`, {
      headers: { Origin: origin },
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("access-control-allow-origin"), origin);
    for (const transport of ["polling", "websocket"]) {
      const allowed = io(url, {
        transports: [transport],
        extraHeaders: { Origin: origin },
        reconnection: false,
      });
      clients.push(allowed);
      await new Promise<void>((resolve, reject) => {
        allowed.once("connect", resolve);
        allowed.once("connect_error", reject);
      });
      assert.equal((await call(allowed, "library")).quizzes.length, 3);
      const blocked = io(url, {
        transports: [transport],
        extraHeaders: { Origin: "https://untrusted.example" },
        reconnection: false,
      });
      clients.push(blocked);
      await new Promise<void>((resolve, reject) => {
        blocked.once("connect_error", () => resolve());
        blocked.once("connect", () =>
          reject(Error("Untrusted origin connected")),
        );
      });
      assert.equal(blocked.connected, false);
    }
  } finally {
    clients.forEach((client) => client.disconnect());
    await app.close();
  }
});
