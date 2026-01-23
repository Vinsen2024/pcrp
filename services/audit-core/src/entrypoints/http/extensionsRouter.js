import { mountExtensions } from "./extensions/index.js";

export function createExtensionsRouter({ createRequestDeps } = {}) {
  return mountExtensions({ createRequestDeps });
}

export default createExtensionsRouter;
