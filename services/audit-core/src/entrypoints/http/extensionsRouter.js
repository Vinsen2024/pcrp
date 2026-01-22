import { mountExtensions } from "../../../server/src/extensions/index.js";

// Temporary bridge: entrypoints re-export server extensions without moving extension files yet.
export { mountExtensions };
export default mountExtensions;
