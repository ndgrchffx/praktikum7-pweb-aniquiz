import { Hono } from "hono";
import { createNodeWebSocket } from "@hono/node-ws";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";

const app = new Hono();

// ── State server ───────────────────────────────────────
let isSessionActive = false;
let sessionAnswered = false;
let scores = {};
const clients = new Map(); // socket -> { ws, username, role }

const { injectWebSocket, upgradeWebSocket } = createNodeWebSocket({ app });

// ── Static file ────────────────────────────────────────
app.use("/", serveStatic({ path: "./public/index.html" }));
app.use("/client", serveStatic({ path: "./public/index.html" }));
app.use("/img/*", serveStatic({ root: "./public" }));

// ── WebSocket ──────────────────────────────────────────
app.get(
  "/ws",
  upgradeWebSocket(() => ({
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

      // JOIN
      // JOIN
      if (data.type === "JOIN") {
        if (isSessionActive) {
          ws.send(
            JSON.stringify({
              type: "ERROR",
              message: "Sesi sudah berjalan. Tunggu sesi berikutnya.",
            }),
          );
          return;
        }
        client.username = data.username;
        client.role = data.role;
        // Host tidak masuk leaderboard
        if (client.role === "player" && scores[client.username] === undefined) {
          scores[client.username] = 0;
        }
        console.log(`[JOIN] ${client.username} sebagai ${client.role}`);
        broadcast({
          type: "JOIN",
          username: client.username,
          role: client.role,
        });
      }

      // START_SESSION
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
        sessionAnswered = false;
        // Reset hanya skor player, bukan semua key (termasuk kemungkinan host lama)
        Object.keys(scores).forEach((k) => (scores[k] = 0));
        console.log(`[START] Dimulai oleh: ${client.username}`);
        broadcast({ type: "SESSION_STARTED" });
      }

      // BUZZ — player jawab soal
      if (data.type === "BUZZ") {
        if (client.role !== "player") return;
        if (!isSessionActive || sessionAnswered) return;

        sessionAnswered = true;
        const isCorrect = data.choice === data.correctAnswer;
        // Hanya update jika memang terdaftar sebagai player
        if (scores[client.username] !== undefined) {
          if (isCorrect) scores[client.username] += 100;
        }

        console.log(
          `[BUZZ] ${client.username}: "${data.choice}" — ${isCorrect ? "BENAR" : "SALAH"}`,
        );
        broadcast({
          type: "BUZZ_RESULT",
          username: client.username,
          choice: data.choice,
          correct: isCorrect,
          scores: { ...scores },
        });
      }

      // NEXT_QUESTION — host pindah soal
      if (data.type === "NEXT_QUESTION") {
        if (client.role !== "host") return;
        sessionAnswered = false;
        console.log(`[NEXT] Pindah ke soal ${data.qIdx + 1}`);
        broadcast({ type: "NEXT", qIdx: data.qIdx });
      }

      // END_SESSION — semua soal selesai
      if (data.type === "END_SESSION") {
        if (client.role !== "host") return;
        isSessionActive = false;
        console.log(`[END] Quiz selesai`);
        broadcast({ type: "SESSION_ENDED", scores: { ...scores } });
      }

      // RESET
      if (data.type === "RESET") {
        if (client.role !== "host") return;
        isSessionActive = false;
        sessionAnswered = false;
        Object.keys(scores).forEach((k) => (scores[k] = 0));
        console.log(`[RESET] Direset oleh: ${client.username}`);
        broadcast({ type: "RESET" });
      }
    },

    onClose(_, ws) {
      const client = clients.get(ws.raw);
      if (client)
        console.log(
          `[WS] ${client.username} disconnect. Sisa: ${clients.size - 1}`,
        );
      clients.delete(ws.raw);
    },

    onError(err, ws) {
      console.error("[WS Error]", err);
      clients.delete(ws.raw);
    },
  })),
);

// ── Broadcast ke semua client ──────────────────────────
function broadcast(data) {
  const payload = JSON.stringify(data);
  for (const [, client] of clients) {
    try {
      client.ws.send(payload);
    } catch {}
  }
}

// ── REST API ───────────────────────────────────────────
app.get("/api/scores", (c) =>
  c.json({ scores, totalPlayers: clients.size, isActive: isSessionActive }),
);

// ── Start server ───────────────────────────────────────
const server = serve({ fetch: app.fetch, port: 3000 }, (info) => {
  console.log("╔════════════════════════════════════╗");
  console.log(`║  AniQuiz  →  http://localhost:${info.port}/client ║`);
  console.log("╚════════════════════════════════════╝");
});

injectWebSocket(server);
