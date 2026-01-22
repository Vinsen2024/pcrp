import { initWs } from "../../../server/src/ws.js";

// Temporary bridge: entrypoints re-export websocket init without moving ws module yet.
export { initWs };
export default initWs;
