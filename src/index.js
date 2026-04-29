import { Hono } from "hono";
import { createNodeWebSocket } from "@hono/node-ws";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";

const app = new Hono();

// State server
let isSessionActive = false;
let currentQuestion = -1;
let sessionAnswered = false;
let scores = {};

// Map: socket -> { ws, username, role }
const clients = new Map();

const { injectWebSocket, upgradeWebSocket } = createNodeWebSocket({ app });

// Serve static client
app.use("/", serveStatic({ path: "./public/index.html" }));
app.use("/client", serveStatic({ path: "./public/index.html" }));

// WebSocket endpoint
app.get(
  "/ws",
  upgradeWebSocket(() => {
    return {
      onOpen(_, ws) {
        clients.set(ws.raw, { ws, username: "Anonymous", role: "player" });
        console.log(`[WS] Client terhubung. Total: ${clients.size}`);
      },

      onMessage(event, ws) {
        const client = clients.get(ws.raw);
        if (!client) return;

        let data;
        try {
          data = JSON.parse(event.data);
        } catch {
          return;
        }

        // JOIN: daftarkan username & role
        if (data.type === "JOIN") {
          client.username = data.username;
          client.role = data.role; // "host" atau "player"
          if (scores[client.username] === undefined)
            scores[client.username] = 0;

          console.log(`[JOIN] ${client.username} sebagai ${client.role}`);

          broadcast({
            type: "JOIN",
            username: client.username,
            role: client.role,
          });
          // Tambahkan variabel untuk melacak apakah sudah ada host
          let hostExists = false;

          if (data.type === "JOIN") {
            if (data.role === "host") {
              if (hostExists) {
                ws.send(
                  JSON.stringify({
                    type: "ERROR",
                    message:
                      "Sudah ada host di sesi ini. Silakan masuk sebagai Player.",
                  }),
                );
                return;
              }
              hostExists = true;
            }
          }
        }

        // START_SESSION: hanya host yang boleh
        if (data.type === "START_SESSION") {
          if (client.role !== "host") {
            ws.send(
              JSON.stringify({
                type: "ERROR",
                message: "Hanya host yang bisa memulai sesi.",
              }),
            );
            return;
          }
          isSessionActive = true;
          currentQuestion = 0;
          sessionAnswered = false;
          Object.keys(scores).forEach((k) => (scores[k] = 0));

          console.log("[SESSION] Sesi dimulai oleh host:", client.username);
          broadcast({ type: "SESSION_STARTED", message: "MULAI!" });
        }

        // BUZZ: hanya player yang boleh
        if (data.type === "BUZZ") {
          if (client.role !== "player") return;
          if (!isSessionActive || sessionAnswered) return;

          sessionAnswered = true;
          const isCorrect = data.choice === data.correctAnswer;
          if (isCorrect)
            scores[client.username] = (scores[client.username] || 0) + 100;

          console.log(
            `[BUZZ] ${client.username} menjawab: ${data.choice} — ${isCorrect ? "BENAR" : "SALAH"}`,
          );

          broadcast({
            type: "BUZZ_RESULT",
            username: client.username,
            choice: data.choice,
            correct: isCorrect,
            scores,
          });
        }

        // NEXT_QUESTION: host yang kontrol
        if (data.type === "NEXT_QUESTION") {
          if (client.role !== "host") return;
          sessionAnswered = false;
          currentQuestion = data.qIdx;
          broadcast({ type: "NEXT", qIdx: data.qIdx });
        }

        // END_SESSION
        if (data.type === "END_SESSION") {
          if (client.role !== "host") return;
          isSessionActive = false;
          broadcast({ type: "SESSION_ENDED", scores });
        }

        // RESET
        if (data.type === "RESET") {
          if (client.role !== "host") return;
          isSessionActive = false;
          currentQuestion = -1;
          sessionAnswered = false;
          Object.keys(scores).forEach((k) => (scores[k] = 0));
          broadcast({ type: "RESET" });
          console.log("[RESET] Sesi direset oleh host:", client.username);
        }
      },

      onClose(_, ws) {
        const client = clients.get(ws.raw);
        if (client) {
          console.log(
            `[WS] ${client.username} disconnect. Sisa: ${clients.size - 1}`,
          );
        }
        clients.delete(ws.raw);
      },

      onError(error, ws) {
        console.error("[WS Error]", error);
        clients.delete(ws.raw);
      },
    };
  }),
);

// Broadcast ke semua client
function broadcast(data) {
  const payload = JSON.stringify(data);
  for (const [, client] of clients) {
    try {
      client.ws.send(payload);
    } catch (e) {
      // skip client yang sudah disconnect
    }
  }
}

// REST: lihat skor saat ini
app.get("/api/scores", (c) => {
  return c.json({
    scores,
    totalPlayers: clients.size,
    isActive: isSessionActive,
  });
});

// Jalankan server
const server = serve({ fetch: app.fetch, port: 3000 }, (info) => {
  console.log("╔════════════════════════════════════╗");
  console.log(`║  AniQuiz Server Running             ║`);
  console.log(`║  http://localhost:${info.port}/client        ║`);
  console.log(`║  ws://localhost:${info.port}/ws              ║`);
  console.log("╚════════════════════════════════════╝");
});

injectWebSocket(server);
