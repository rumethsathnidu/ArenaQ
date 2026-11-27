import { createApp } from "./app";
const allowedOrigins = process.env.CLIENT_ORIGINS?.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
for (const origin of allowedOrigins ?? []) {
  const url = new URL(origin);
  if (!["http:", "https:"].includes(url.protocol) || url.origin !== origin) {
    throw Error(
      "CLIENT_ORIGINS must contain exact HTTP(S) origins without paths or trailing slashes.",
    );
  }
}
const { http, close } = await createApp({
  dataDir: process.env.DATA_DIR,
  allowedOrigins,
});
const port = Number(process.env.PORT) || 3001;
http.listen(port, "0.0.0.0", () =>
  console.log(`ArenaQ server listening on http://localhost:${port}`),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    void close().then(() => process.exit(0));
  });
