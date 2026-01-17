import { WebSocketServer } from "ws";
import url from "url";

const sessionClients = new Map(); // sessionId -> Set(ws)

export function initWs(httpServer) {
  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });

  wss.on("connection", (ws, req) => {
    const { query } = url.parse(req.url, true);
    const sessionId = query.sessionId;
    if (!sessionId) {
      ws.close();
      return;
    }

    if (!sessionClients.has(sessionId)) sessionClients.set(sessionId, new Set());
    sessionClients.get(sessionId).add(ws);

    ws.on("close", () => {
      const set = sessionClients.get(sessionId);
      if (!set) return;
      set.delete(ws);
      if (set.size === 0) sessionClients.delete(sessionId);
    });
  });

  console.log("[ws] ready at /ws");
}

export function broadcastToSession(sessionId, payload) {
  const set = sessionClients.get(sessionId);
  if (!set) return;
  const msg = JSON.stringify(payload);
  for (const ws of set) {
    if (ws.readyState === ws.OPEN) ws.send(msg);
  }
}
