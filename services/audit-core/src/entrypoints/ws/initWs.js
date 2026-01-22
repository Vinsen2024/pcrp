import { initWs } from "./ws.js";

// Temporary bridge: entrypoints re-export websocket init without moving module wiring yet.
export { initWs };
export default initWs;
