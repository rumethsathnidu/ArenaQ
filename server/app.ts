import express from "express";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { Engine, type Room } from "./engine";
import { joinSchema, quizSchema, type Quiz } from "./schema";
import { seeds } from "./seeds";
export async function createApp(
  options: {
    persist?: boolean;
    dataDir?: string;
    allowedOrigins?: string[];
  } = {},
) {
  const app = express(),
    http = createServer(app),
    io = new Server(http, {
      maxHttpBufferSize: 64_000,
      ...(options.allowedOrigins?.length
        ? {
            cors: { origin: options.allowedOrigins, methods: ["GET", "POST"] },
            // CORS protects polling; explicitly enforce origins for WebSockets too.
            allowRequest: (request, callback) => {
              const origin = request.headers.origin;
              callback(
                null,
                !origin || options.allowedOrigins!.includes(origin),
              );
            },
          }
        : {}),
    }),
    engine = new Engine();
  const dataDir = options.dataDir ?? path.resolve("data");
  let quizzes: Quiz[] = structuredClone(seeds);
  let saving = Promise.resolve();
  if (options.persist !== false) {
    await mkdir(dataDir, { recursive: true });
    try {
      const raw = JSON.parse(
        await readFile(path.join(dataDir, "quizzes.json"), "utf8"),
      );
      quizzes = z.array(quizSchema.extend({ id: z.string() })).parse(raw);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT")
        throw Error(
          "Cannot load quiz library. Check data/quizzes.json before restarting.",
        );
    }
  }
  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "same-origin");
    next();
  });
  app.get("/api/health", (_req, res) => res.json({ ok: true }));
  // One browser session controls one role. Tokens are opaque capabilities, never public state.
  const bindings = new Map<
    string,
    { code: string; role: "host" | "player"; playerId?: string }
  >();
  const broadcast = (r: Room) => {
    for (const [id, b] of bindings)
      if (b.code === r.code)
        io.to(id).emit("state", engine.view(r, b.playerId));
  };
  io.on("connection", (socket) => {
    let count = 0,
      windowStart = Date.now();
    const handle = (
      event: string,
      fn: (data: any) => unknown | Promise<unknown>,
    ) =>
      socket.on(event, async (data, ack) => {
        if (typeof ack !== "function") return;
        try {
          if (Date.now() - windowStart > 10000) {
            count = 0;
            windowStart = Date.now();
          }
          if (++count > 60)
            throw Error("Too many requests. Please wait a moment.");
          const result = await fn(data);
          ack({ ok: true, ...(result ?? {}) });
        } catch (e) {
          ack({
            ok: false,
            error:
              e instanceof z.ZodError
                ? e.issues[0].message
                : e instanceof Error
                  ? e.message
                  : "Something went wrong.",
          });
        }
      });
    const binding = () => {
      const b = bindings.get(socket.id);
      if (!b) throw Error("Reconnect to the game first.");
      return { b, r: engine.get(b.code) };
    };
    const host = () => {
      const { b, r } = binding();
      if (b.role !== "host") throw Error("Only the host can do that.");
      return r;
    };
    const free = () => {
      if (bindings.has(socket.id))
        throw Error("Leave your current game first.");
    };
    handle("library", () => ({
      quizzes: quizzes.map((q) => ({
        ...q,
        questions: q.questions.map(({ correct, ...question }) => question),
      })),
    }));
    handle("saveQuiz", async (data) => {
      const quiz = { ...quizSchema.parse(data), id: randomUUID() };
      const task = saving.then(async () => {
        if (quizzes.length >= 500) throw Error("Quiz library is full.");
        const next = [...quizzes, quiz];
        if (options.persist !== false) {
          const file = path.join(dataDir, "quizzes.json");
          await writeFile(file + ".tmp", JSON.stringify(next, null, 2));
          await rename(file + ".tmp", file);
        }
        quizzes = next;
      });
      saving = task.catch(() => {});
      await task;
      return { quiz };
    });
    handle("create", (data) => {
      free();
      const { quizId, mode } = z
        .object({ quizId: z.string(), mode: z.enum(["live", "solo"]) })
        .parse(data);
      const quiz = quizzes.find((q) => q.id === quizId);
      if (!quiz) throw Error("Quiz not found.");
      const r = engine.create(quiz, mode);
      let p;
      if (mode === "solo") p = engine.join(r, "You");
      bindings.set(socket.id, { code: r.code, role: "host", playerId: p?.id });
      if (mode === "solo") engine.next(r);
      broadcast(r);
      return {
        session: { code: r.code, token: r.hostToken, role: "host" },
        state: engine.view(r, p?.id),
      };
    });
    handle("join", (data) => {
      free();
      const { code, name } = joinSchema.parse(data);
      const r = engine.get(code);
      if (r.mode === "solo") throw Error("This is a solo game.");
      const p = engine.join(r, name);
      bindings.set(socket.id, { code, role: "player", playerId: p.id });
      broadcast(r);
      return {
        session: { code, token: p.token, role: "player" },
        state: engine.view(r, p.id),
      };
    });
    handle("resume", (data) => {
      free();
      const d = z
        .object({
          code: z.string(),
          token: z.string(),
          role: z.enum(["host", "player"]),
        })
        .parse(data);
      const r = engine.get(d.code);
      const p =
        d.role === "player"
          ? r.players.find((p) => p.token === d.token)
          : r.mode === "solo"
            ? r.players[0]
            : undefined;
      if (d.role === "host" ? d.token !== r.hostToken : !p)
        throw Error("This session is no longer valid. Join again.");
      for (const [id, b] of bindings)
        if (
          b.code === r.code &&
          (d.role === "host" ? b.role === "host" : b.playerId === p?.id)
        ) {
          bindings.delete(id);
          io.to(id).emit("replaced");
        }
      if (p) p.connected = true;
      bindings.set(socket.id, { code: r.code, role: d.role, playerId: p?.id });
      broadcast(r);
      return { state: engine.view(r, p?.id) };
    });
    handle("answer", (data) => {
      const { b, r } = binding();
      const p = r.players.find((p) => p.id === b.playerId);
      if (!p) throw Error("Hosts cannot answer live questions.");
      const { answer } = z.object({ answer: z.number().int() }).parse(data);
      engine.answer(r, p, answer);
      broadcast(r);
    });
    handle("next", () => {
      const r = host();
      engine.next(r);
      broadcast(r);
    });
    handle("pause", () => {
      const r = host();
      engine.pause(r);
      broadcast(r);
    });
    handle("skip", () => {
      const r = host();
      engine.finish(r);
      broadcast(r);
    });
    handle("kick", (data) => {
      const r = host();
      const { id } = z.object({ id: z.string() }).parse(data);
      if (r.mode === "solo") throw Error("Cannot remove a solo player.");
      r.players = r.players.filter((p) => p.id !== id);
      for (const [sid, b] of bindings)
        if (b.code === r.code && b.playerId === id) {
          bindings.delete(sid);
          io.to(sid).emit("kicked");
        }
      broadcast(r);
    });
    const detach = () => {
      const b = bindings.get(socket.id);
      bindings.delete(socket.id);
      if (b) {
        const r = engine.rooms.get(b.code);
        const p = r?.players.find((p) => p.id === b.playerId);
        if (p) p.connected = false;
        if (r) broadcast(r);
      }
    };
    handle("leave", () => {
      detach();
    });
    socket.on("disconnect", detach);
  });
  const interval = setInterval(() => engine.tick().forEach(broadcast), 100);
  interval.unref();
  app.use(express.static(path.resolve("dist")));
  app.get("/{*path}", (_req, res) =>
    res.sendFile(path.resolve("dist/index.html")),
  );
  return {
    app,
    http,
    io,
    engine,
    close: async () => {
      clearInterval(interval);
      await new Promise<void>((resolve) => io.close(() => resolve()));
    },
  };
}
