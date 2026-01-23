import fs from "fs";
import { getLocalFilePath, storeBuffer } from "./legacyStorageBridge.js";

export function createStorageService() {
  return {
    async storeBuffer({ buffer, fileName, mime }) {
      return storeBuffer({ buffer, fileName, mime });
    },
    getLocalFilePath({ localName }) {
      return getLocalFilePath(localName);
    },
    fileExists({ path }) {
      return fs.existsSync(path);
    }
  };
}
