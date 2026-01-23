/**
 * @typedef {Object} StorageService
 * @property {(args: { buffer: Buffer, fileName: string, mime: string }) => Promise<{ cosKey: string, url: string, size: number }>} storeBuffer
 * @property {(args: { localName: string }) => string} getLocalFilePath
 * @property {(args: { path: string }) => boolean} fileExists
 */

/** @type {StorageService} */
export const storageService = {};
