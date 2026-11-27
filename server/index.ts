import { createApp } from "./app";
const { http, close } = await createApp();
const port = Number(process.env.PORT) || 3001;
http.listen(port, "0.0.0.0", () =>
  console.log(`ArenaQ server listening on http://localhost:${port}`),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    void close().then(() => process.exit(0));
  });
