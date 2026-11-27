# ArenaQ

A complete React + TypeScript quiz game with live multiplayer, solo practice, a persistent quiz library, and a responsive dark arena interface. No service accounts, API keys, database setup, or paid services required.

## Run locally

Use Node.js 22.12+ and npm.

```sh
npm ci
npm run dev
```

Open **http://localhost:5173**. Vite serves React on port 5173 and proxies the game server on port 3001. Both listen on all interfaces for phone play.

For phones: connect to the same Wi-Fi and open the **Network URL printed by Vite**, such as `http://192.168.1.8:5173`. Allow the local server through your firewall if necessary. `localhost` on a phone refers to that phone, not the host computer. The host opens a lobby; players select **Got a game code?** and enter the six-digit code and a unique nickname.

For multiple players on one computer, use separate browser tabs; each tab has its own session. A duplicate tab can inherit session storage, so use the library URL in a fresh tab or a private window.

## Build and run the production bundle

```sh
npm run build
npm start
```

Open **http://localhost:3001**. The Node server serves the built application and Socket.IO on one origin. Set `PORT` to change the production server port. Development expects the server on 3001; update the Vite proxy if changing that port during development.

For a small deployment, run one Node process behind an HTTPS reverse proxy that supports WebSocket upgrades and persistent connections, and mount the `data/` directory on persistent storage. This is a long-running server, not a serverless function or static-only site.

## Tests and checks

```sh
npm test            # Unit tests plus actual Socket.IO client/server integration tests
npm run build      # Strict TypeScript check and production build
npm run format     # Format source, tests, styles and configuration
npm audit          # Check locked dependencies for known vulnerabilities
```

Tests use isolated random ports and temporary storage. They cover:

- Speed points, negative/late elapsed time clamping, streak increments, bonus cap, and reset on incorrect/missing answers.
- Lobby → question → results → final transitions, pause/resume, server timeout, duplicate/late/invalid answers, and duplicate nicknames.
- Hidden answer keys and credentials, invalid codes, host-only controls, forged session tokens, isolation between rooms, reconnecting players and hosts, removal of players, and the solo flow.
- Client/server quiz validation, concurrent quiz writes, and persistence across server restarts.

Browser QA also exercised a complete five-question solo game through the final podium and the library at a 390px mobile viewport.

## Playing and creating

1. Pick one of the three starter quizzes, or use **Create a quiz** to add your own.
2. Add multiple-choice (four options) or true/false questions. Choose each correct answer and a 5–90 second timer, then save.
3. Select **Open live lobby** and share the six-digit code, or choose **Practice solo instead**.
4. The host starts the game. Players answer once per question. A round ends when all players answer or the server timer expires.
5. Review the answer and leaderboard after every round. The host advances to the next question and reveals the final podium.

Hosts can pause/resume, end a question early, and remove players in the lobby, during a question under **Manage players**, or on the round leaderboard. Ending a question preserves points already earned; unanswered players receive zero and lose their streak. Equal scores use stable join order as the tie-breaker.

## Scoring

For a correct answer:

```text
round(500 + 500 × remaining_active_time / question_duration)
  + min(previous_correct_streak, 5) × 100
```

A correct answer earns 500–1,000 base points, with up to 500 additional streak points. The first correct answer has no streak bonus; the next consecutive correct answer adds 100. Wrong or missing answers earn zero and reset the streak. Time at or beyond the deadline is rejected. Paused time is excluded. The server receipt time determines points; network latency is not compensated. Clients cannot submit scores or authoritative timestamps.

## Structure

```text
src/
  App.tsx                 Library, navigation, session lifecycle, socket requests
  main.tsx                React entry point
  components/
    Editor.tsx            Validated quiz creation
    Join.tsx              Code and nickname form
    Modal.tsx             Keyboard-accessible modal
    Game.tsx              Lobby, active round, results and podium
    Leaderboard.tsx        Rankings and player removal
    Timer.tsx             Isolated local countdown display
  lib/types.ts            Shared client types
  style.css               Responsive visual system and game styles
server/
  app.ts                  Socket authorization, events, persistence and HTTP server
  engine.ts               Game state machine and scoring
  schema.ts               Shared Zod validation
  seeds.ts                Three ready-to-play quizzes
  index.ts                Server entry point and shutdown handling
tests/
  engine.test.ts          Deterministic game logic tests
  realtime.test.ts        Real client/server and persistence tests
data/                     Runtime quiz storage (generated, ignored by Git)
```

## Decisions and operating limits

- **React/Vite + Express/Socket.IO:** straightforward local setup and a dedicated authoritative real-time process. Next.js is unnecessary for this app's client-driven game screens.
- **Single server, shared library:** saved quizzes are available to everyone using this instance. There are no user accounts or private libraries. New quizzes append to the library; editing/deleting saved quizzes is outside this version's scope. Quizzes are saved atomically to `data/quizzes.json` with serialized writes. Back this file up. Invalid existing storage stops startup rather than silently overwriting data.
- **Authoritative state:** question deadlines, correct answers, submitted answers, scores, streaks, and transitions belong to the server. Public library responses and active-round snapshots exclude correct answers. Host actions require a socket bound to a valid host capability.
- **Reconnection:** random 192-bit host/player tokens are kept in tab-scoped `sessionStorage`. Refreshing or reconnecting restores the same identity and score. A second connection with the same token replaces the first. Wrong tokens and removed players cannot resume. Names are unique case-insensitively within a room; late new players cannot enter a running game. A disconnected player remains in the roster; timers keep running until the host pauses. Deliberately leaving clears the saved session. Closing the tab can lose that token.
- **Game lifetime:** rooms are in memory and expire after six hours without a phase transition. A server restart ends active games but preserves quizzes. The scope is one server with up to 100 players per room, not horizontally scaled infrastructure. Disconnected players can delay an all-answered round until timeout; the host can remove them or end the question.
- **Bounded inputs:** 40 questions per quiz, 500 library entries, bounded string lengths, 64 KB socket messages, and 60 acknowledged actions per connection per 10 seconds. React renders user input as text. These basic limits are not an internet-scale anti-abuse system; a public deployment should add identity and IP-level throttling at its ingress if needed.
- **Lightweight sync:** broadcast snapshots only when state changes; no timer broadcasts every second. Each client animates a local countdown adjusted from the server snapshot, while the server alone decides when answers close. The countdown component updates independently from the rest of the screen.
- **Solo uses the same engine:** practice has the same timers and scoring; it requires the running local server and is not an offline mode. Results are session-based, without a persistent personal-best history.
- **Visual/accessibility choices:** dark neutral surfaces, lime actions, pastel answer tiles, responsive grids, visible keyboard focus, text plus shape markers, modal focus containment, and reduced-motion support. Google Fonts enhance the display type, with local sans-serif fallbacks when offline.

No deployment was created; the deliverable is the complete runnable project in this folder.

## Fixing “Connecting…” after a Vercel deployment

The Vite build contains the website only. It does **not** run `server/index.ts`. Without a deployed game server, `/socket.io/` returns 404 and the quiz library cannot load. The development proxy in `vite.config.ts` only works while running Vite locally.

You can keep the frontend on Vercel and run this existing engine on one continuously running Node web service. This approach preserves its in-memory room model; simply wrapping it in a function does not provide shared state across instances.

### Deploy the game server (Render example)

First push these source changes to your repository. In Render, create a **Web Service** connected to the same repository (not a Static Site):

| Setting                               | Value                                   |
| ------------------------------------- | --------------------------------------- |
| Runtime                               | Node                                    |
| Build command                         | `npm ci --include=dev && npm run build` |
| Start command                         | `npm start`                             |
| Health check                          | `/api/health`                           |
| Instances                             | One                                     |
| `CLIENT_ORIGINS` environment variable | `https://arenaq-ashy.vercel.app`        |

Use your actual frontend origin if it changes; no trailing slash. Multiple trusted frontend origins can be comma-separated. Set variables in the server host's dashboard; the Node entry point does not automatically read `.env` files. The platform supplies `PORT`.

For durable quizzes, attach persistent storage and set `DATA_DIR` to a directory on that disk, for example `/var/data/arenaq` for a disk mounted at `/var/data`. Render persistent disks require a paid service; without a disk, custom quizzes can be lost on a redeploy/restart. Choose the service plan yourself; this project does not create a service or incur charges automatically. Keep one instance because live games are in memory, and expect active games to end on restarts.

See [Render's Node deployment guide](https://render.com/docs/deploy-node-express-app), [WebSocket support](https://render.com/docs/websocket), and [persistent disk documentation](https://render.com/docs/disks).

### Connect Vercel to that server

1. Wait for the backend deployment to finish and copy its HTTPS URL.
2. Open that URL with `/api/health` appended. It should return `{"ok":true}`.
3. In the Vercel project's environment variables, set **`VITE_GAME_SERVER_URL`** to that backend URL, for example `https://YOUR-SERVICE.onrender.com` (no `/socket.io` path). This URL is public configuration, not a secret.
4. Apply it to the Production environment and **redeploy the frontend**. Vite embeds this value at build time, so saving it without redeploying is not enough.
5. Reload the website. The status should say **Ready to play**, and the starter quizzes should appear. Test a live lobby from two devices.

Leave `VITE_GAME_SERVER_URL` unset for the original single-server/local setup. Do not set it to `localhost` on a public website: visitors would connect to their own devices. For preview deployments, explicitly add the intended preview origin to `CLIENT_ORIGINS`; do not allow every Vercel site with a wildcard.

### Join by QR code

Each live lobby shows both its six-digit code and a QR code. Scanning the QR opens the current frontend website with `?join=123456`, opens the join form, and fills the game code. Players still choose their nickname and submit to join. QR images are generated locally in the browser, without sending the room URL to an external QR service. The QR contains only the website address and room code, never a host/player session token.

For local phone testing, the host must open the lobby using the computer's Wi-Fi/network URL printed by Vite, rather than `localhost`. The QR uses that page's origin. Online, use the public frontend URL. A QR link does not bypass room validation: invalid, expired, full, or already-started rooms are handled by the existing join rules.
