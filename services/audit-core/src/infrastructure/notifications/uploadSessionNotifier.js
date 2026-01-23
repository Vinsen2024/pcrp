import { broadcastToSession } from "../../entrypoints/ws/ws.js";

export function createUploadSessionNotifier() {
  return {
    broadcastToSession({ sessionId, payload }) {
      return broadcastToSession(sessionId, payload);
    }
  };
}
