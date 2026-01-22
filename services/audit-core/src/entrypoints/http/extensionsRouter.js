import { mountExtensions } from "./extensions/index.js";

// Temporary bridge: entrypoints re-export extensions without moving router wiring yet.
export { mountExtensions };
export default mountExtensions;
